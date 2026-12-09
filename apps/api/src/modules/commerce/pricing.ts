import { z } from "zod";
import type { ClientSession } from "mongoose";
import { conflict, idSchema } from "../../shared/http.js";
import { address, sku, type Settings } from "./contracts.js";
import { Product, Promotion, type OrderLine } from "./models.js";
import { visibleProduct } from "./shared.js";

export const cartItems = z
  .array(z.object({ sku, quantity: z.number().int().min(1).max(100) }).strict())
  .min(1)
  .max(40)
  .refine(
    (items) => new Set(items.map((item) => item.sku)).size === items.length,
    "Cart items must have distinct SKUs.",
  );
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_-]{2,32}$/);
const methods = z.enum(["mock", "cod"]);
export const quoteInput = z
  .object({
    items: cartItems,
    address: address,
    codes: z.array(code).max(3).default([]),
    shipping: z.string().max(100).optional(),
  })
  .strict();
export const checkoutInput = quoteInput
  .extend({
    email: z.email().trim().toLowerCase().max(254),
    method: methods,
    simulateFailure: z.boolean().default(false),
    key: z.uuid(),
    proof: z.string().regex(/^[a-zA-Z0-9_-]{43}$/),
  })
  .strict();
export const manualOrderInput = checkoutInput.extend({
  customer: idSchema.optional(),
});

export async function catalogueLines(
  items: z.infer<typeof cartItems>,
  session?: ClientSession,
  publicOnly = true,
): Promise<OrderLine[]> {
  const keys = items.map((item) => item.sku);
  const products = await Product.find({
    $and: [
      publicOnly ? visibleProduct() : { status: { $ne: "archived" } },
      { $or: [{ sku: { $in: keys } }, { "variants.sku": { $in: keys } }] },
    ],
  }).session(session ?? null);
  return items.map((item) => {
    const product = products.find(
      (product) =>
        product.sku === item.sku ||
        product.variants.some((variant) => variant.sku === item.sku),
    );
    const variant = product?.variants.find(
      (variant) => variant.sku === item.sku,
    );
    if (!product || (product.type === "variable" && !variant))
      throw conflict(
        "A cart item is unavailable. Update the cart and try again.",
      );
    const unitPrice = variant?.price ?? product.salePrice ?? product.price;
    return {
      product: product.id,
      category: product.category ?? null,
      sku: item.sku,
      name: product.name,
      variant: variant?.name ?? "",
      image: variant?.image ?? product.images[0] ?? null,
      quantity: item.quantity,
      unitPrice,
      unitCost: product.cost,
      merchandise: unitPrice * item.quantity,
      taxClass: product.taxClass,
      physical: product.type !== "digital",
      weight: product.weight,
      allocations: [],
    };
  });
}

export function applicableShipping(
  config: Settings,
  country: string,
  subtotal: number,
  lines: OrderLine[],
) {
  if (!lines.some((line) => line.physical))
    return [{ key: "digital", label: "Digital order", price: 0, estimate: "" }];
  const grams = lines.reduce(
    (sum, line) => sum + (line.physical ? line.weight * line.quantity : 0),
    0,
  );
  return config.shipping
    .filter(
      (rule) =>
        (!rule.countries.length || rule.countries.includes(country)) &&
        subtotal >= rule.minimum,
    )
    .map((rule) => ({
      key: rule.key,
      label: rule.label,
      estimate: rule.estimate,
      price:
        (rule.freeAbove !== null && subtotal >= rule.freeAbove) ||
        rule.type === "pickup"
          ? 0
          : rule.price +
            (rule.type === "weight" ? Math.ceil(grams / 1000) * rule.perKg : 0),
    }));
}

function roundRatio(value: number, factor: number, divisor: number) {
  const denominator = BigInt(divisor);
  return Number(
    (BigInt(value) * BigInt(factor) + denominator / 2n) / denominator,
  );
}

export async function calculateQuote(
  lines: OrderLine[],
  input: Pick<z.infer<typeof quoteInput>, "codes" | "shipping" | "address">,
  config: Settings,
  groups: string[],
  session?: ClientSession,
) {
  const subtotal = lines.reduce((sum, line) => sum + line.merchandise, 0);
  const shippingOptions = applicableShipping(
    config,
    input.address.country,
    subtotal,
    lines,
  );
  const shippingMethod = input.shipping
    ? shippingOptions.find((option) => option.key === input.shipping)
    : shippingOptions[0];
  if (!shippingMethod)
    throw conflict("No eligible shipping option for this address.");
  const codes = [...new Set(input.codes)];
  if (codes.length !== input.codes.length)
    throw conflict("Coupon codes must be distinct.");
  const now = new Date().toISOString();
  const discounts = lines.map(() => 0);
  let freeShip = false;
  for (const code of codes) {
    const promotion = await Promotion.findOne({ code, active: true }).session(
      session ?? null,
    );
    if (
      !promotion ||
      (promotion.start && promotion.start > now) ||
      (promotion.end && promotion.end <= now) ||
      (promotion.limit !== null && promotion.uses >= promotion.limit) ||
      subtotal < promotion.minimum ||
      (codes.length > 1 && !promotion.stackable) ||
      (promotion.groups.length > 0 &&
        !promotion.groups.some((group) => groups.includes(group)))
    )
      throw conflict(`Coupon ${code} is not eligible.`);
    const eligible = lines
      .map((line, index) => ({ line, index }))
      .filter(
        ({ line }) =>
          (!promotion.products.length ||
            promotion.products.includes(line.product)) &&
          (!promotion.categories.length ||
            (line.category !== null &&
              promotion.categories.includes(line.category))),
      );
    if (!eligible.length)
      throw conflict(`Coupon ${code} does not apply to this cart.`);
    if (promotion.type === "shipping") {
      freeShip = true;
      continue;
    }
    if (promotion.type === "buy-x-get-y") {
      const units = eligible.reduce((sum, { line }) => sum + line.quantity, 0);
      let free =
        Math.floor(units / (promotion.buy + promotion.rewardUnits)) *
        promotion.rewardUnits;
      if (!free) throw conflict(`Coupon ${code} requires more eligible units.`);
      for (const { line, index } of eligible.sort(
        (a, b) => a.line.unitPrice - b.line.unitPrice,
      )) {
        const count = Math.min(free, line.quantity);
        discounts[index] = Math.min(
          line.merchandise,
          (discounts[index] ?? 0) + count * line.unitPrice,
        );
        free -= count;
        if (!free) break;
      }
      continue;
    }
    let eligibleTotal = eligible.reduce(
      (sum, { index, line }) =>
        sum + line.merchandise - (discounts[index] ?? 0),
      0,
    );
    let remaining =
      promotion.type === "fixed"
        ? Math.min(eligibleTotal, promotion.value)
        : roundRatio(eligibleTotal, promotion.value, 10_000);
    for (const { index, line } of eligible) {
      const net = line.merchandise - (discounts[index] ?? 0);
      const share = eligibleTotal
        ? Number((BigInt(net) * BigInt(remaining)) / BigInt(eligibleTotal))
        : 0;
      discounts[index] = (discounts[index] ?? 0) + share;
      eligibleTotal -= net;
      remaining -= share;
    }
  }
  const discount = discounts.reduce((sum, value) => sum + value, 0);
  const tax = lines.reduce((sum, line, index) => {
    const rate =
      config.taxes.find((rule) => rule.key === line.taxClass)?.basisPoints ?? 0;
    const net = line.merchandise - (discounts[index] ?? 0);
    return (
      sum + roundRatio(net, rate, config.taxInclusive ? 10_000 + rate : 10_000)
    );
  }, 0);
  const shipping = freeShip ? 0 : shippingMethod.price;
  const total =
    subtotal - discount + shipping + (config.taxInclusive ? 0 : tax);
  if (!Number.isSafeInteger(total) || total > 1_000_000_000_000)
    throw conflict("Order total exceeds the checkout limit.");
  return {
    subtotal,
    discount,
    tax,
    shipping,
    total,
    currency: config.currency,
    shippingLabel: shippingMethod.label,
    shippingOptions,
    codes,
  };
}

export async function claimCoupons(codes: string[], session: ClientSession) {
  for (const code of codes) {
    const result = await Promotion.updateOne(
      {
        code,
        active: true,
        $or: [{ limit: null }, { $expr: { $lt: ["$uses", "$limit"] } }],
      },
      { $inc: { uses: 1 } },
    ).session(session);
    if (!result.matchedCount)
      throw conflict(`Coupon ${code} is no longer available.`);
  }
}

export interface PaymentProvider {
  authorize(input: { simulateFailure: boolean }): "paid" | "failed" | "unpaid";
}
export const paymentProviders: Record<"mock" | "cod", PaymentProvider> = {
  mock: {
    authorize: ({ simulateFailure }) => (simulateFailure ? "failed" : "paid"),
  },
  cod: { authorize: () => "unpaid" },
};
