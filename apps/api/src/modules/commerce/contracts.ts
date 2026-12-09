import { z } from "zod";
import { emailSchema, idSchema } from "../../shared/http.js";

export const title = z.string().trim().min(1).max(140);
export const slug = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(100);
export const amount = z.number().int().min(0).max(1_000_000_000);
export const quantity = z.number().int().min(1).max(1000);
export const sku = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9_.-]{0,63}$/);
export const image = z
  .string()
  .regex(/^\/api\/v1\/shop\/media\/[a-f0-9]{64}\.(png|jpg|webp)$/);
export const paragraph = z.string().trim().max(12_000);
export const value = z.union([
  z.string().max(300),
  z.boolean(),
  z.number().finite(),
  z.array(z.string().max(100)).max(40),
]);
export const values = z.record(
  z
    .string()
    .regex(/^[a-z][a-z0-9_-]{0,63}$/)
    .refine((key) => !["constructor", "prototype"].includes(key)),
  value,
);
export const variant = z
  .object({
    sku,
    name: title,
    price: amount.optional(),
    image: image.optional(),
    options: z.record(
      z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/),
      z.string().min(1).max(100),
    ),
  })
  .strict();
export const productInput = z
  .object({
    name: title,
    slug,
    sku,
    barcode: z.string().trim().max(80).default(""),
    type: z.enum(["simple", "variable", "digital"]).default("simple"),
    status: z.enum(["draft", "active", "archived"]).default("draft"),
    shortDescription: z.string().max(500).default(""),
    description: paragraph.default(""),
    price: amount,
    salePrice: amount.nullable().default(null),
    cost: amount.default(0),
    taxClass: z.string().max(80).default("standard"),
    category: idSchema.nullable().default(null),
    brand: idSchema.nullable().default(null),
    collections: z.array(idSchema).max(40).default([]),
    tags: z.array(idSchema).max(40).default([]),
    attributes: values.default({}),
    customFields: values.default({}),
    images: z.array(image).max(12).default([]),
    variants: z.array(variant).max(120).default([]),
    weight: z.number().int().min(0).max(2_000_000).default(0),
    dimensions: z
      .object({ length: amount, width: amount, height: amount })
      .strict()
      .default({ length: 0, width: 0, height: 0 }),
    seoTitle: z.string().max(160).default(""),
    seoDescription: z.string().max(300).default(""),
    featured: z.boolean().default(false),
    publishAt: z.iso.datetime().nullable().default(null),
  })
  .strict()
  .superRefine((product, ctx) => {
    if (product.salePrice !== null && product.salePrice > product.price)
      ctx.addIssue({
        code: "custom",
        message: "Sale price must not exceed regular price.",
      });
    if ((product.type === "variable") !== product.variants.length > 0)
      ctx.addIssue({
        code: "custom",
        message: "Only variable products must have variants.",
      });
    const skus = [product.sku, ...product.variants.map((item) => item.sku)];
    if (new Set(skus).size !== skus.length)
      ctx.addIssue({ code: "custom", message: "Each SKU must be distinct." });
    const combinations = product.variants.map((item) =>
      JSON.stringify(Object.entries(item.options).sort()),
    );
    if (new Set(combinations).size !== combinations.length)
      ctx.addIssue({
        code: "custom",
        message: "Variant combinations must be distinct.",
      });
  });
export type ProductInput = z.infer<typeof productInput>;

const named = {
  name: title,
  slug,
  active: z.boolean().default(true),
  description: paragraph.default(""),
};
const optionalImage = image.nullable().default(null);
export const taxonomyInputs = {
  categories: z
    .object({
      ...named,
      parent: idSchema.nullable().default(null),
      image: optionalImage,
      attributes: z.array(idSchema).max(50).default([]),
    })
    .strict(),
  brands: z.object({ ...named, image: optionalImage }).strict(),
  collections: z.object({ ...named, image: optionalImage }).strict(),
  tags: z.object(named).strict(),
  attributes: z
    .object({
      ...named,
      type: z.enum([
        "text",
        "number",
        "select",
        "multi-select",
        "boolean",
        "colour",
      ]),
      options: z.array(z.string().trim().min(1).max(100)).max(60).default([]),
    })
    .strict(),
  warehouses: z
    .object({ ...named, address: z.string().max(600).default("") })
    .strict(),
  suppliers: z
    .object({
      ...named,
      email: z.union([emailSchema, z.literal("")]).default(""),
      phone: z.string().max(40).default(""),
    })
    .strict(),
  "blog-categories": z.object(named).strict(),
  pages: z
    .object({
      ...named,
      content: paragraph,
      seoTitle: z.string().max(160).default(""),
      seoDescription: z.string().max(300).default(""),
    })
    .strict(),
  blog: z
    .object({
      ...named,
      content: paragraph,
      category: idSchema.nullable().default(null),
      seoTitle: z.string().max(160).default(""),
      seoDescription: z.string().max(300).default(""),
      image: optionalImage,
    })
    .strict(),
} as const;
export type Taxonomy = keyof typeof taxonomyInputs;
export const address = z
  .object({
    name: title,
    line: z.string().trim().min(1).max(200),
    city: title,
    region: title,
    postalCode: z.string().trim().min(1).max(20),
    country: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/),
    phone: z.string().trim().max(40).default(""),
  })
  .strict();
export type Address = z.infer<typeof address>;
export const currency = z.enum(["INR", "USD", "EUR", "GBP"]);
const shippingRule = z
  .object({
    key: slug,
    label: title,
    countries: z
      .array(z.string().regex(/^[A-Z]{2}$/))
      .max(80)
      .default([]),
    type: z.enum(["flat", "weight", "value", "pickup"]),
    price: amount,
    minimum: amount.default(0),
    freeAbove: amount.nullable().default(null),
    perKg: amount.default(0),
    estimate: z.string().max(100).default(""),
  })
  .strict();
const safeColour = z.string().regex(/^#[a-fA-F0-9]{6}$/);
const safeLink = z
  .string()
  .max(250)
  .refine(
    (link) =>
      /^\/(?![/\\])[^\\]*$/.test(link) || /^https:\/\/[^\s]+$/.test(link),
    "Use an internal path or HTTPS link.",
  );
export const link = z.object({ label: title, href: safeLink }).strict();
export const brandingInput = z
  .object({
    name: title,
    logo: optionalImage,
    favicon: optionalImage,
    primary: safeColour,
    secondary: safeColour,
    typography: z.enum(["sans", "serif", "mono"]),
    radius: z.number().int().min(0).max(24),
    announcement: z.string().max(160).default(""),
    contact: z.string().max(300).default(""),
    header: z.enum(["inline", "stacked"]).default("inline"),
    footer: z.enum(["columns", "compact"]).default("columns"),
    card: z.enum(["outlined", "soft"]).default("outlined"),
    button: z.enum(["solid", "outline"]).default("solid"),
    navigation: z.array(link).max(15).default([]),
    footerLinks: z.array(link).max(20).default([]),
    social: z.array(link).max(10).default([]),
  })
  .strict();
export const defaultBranding: z.infer<typeof brandingInput> = {
  name: "Commerce",
  logo: null,
  favicon: null,
  primary: "#285b47",
  secondary: "#e8f2e9",
  typography: "sans",
  radius: 12,
  announcement: "",
  contact: "",
  header: "inline",
  footer: "columns",
  card: "outlined",
  button: "solid",
  navigation: [{ label: "Shop", href: "/catalogue" }],
  footerLinks: [
    { label: "About", href: "/pages/about" },
    { label: "Contact", href: "/pages/contact" },
    { label: "FAQ", href: "/pages/faq" },
  ],
  social: [],
};
export const settingsInput = z
  .object({
    currency,
    timeZone: z
      .string()
      .max(100)
      .refine((zone) => {
        try {
          new Intl.DateTimeFormat("en", { timeZone: zone });
          return true;
        } catch {
          return false;
        }
      }),
    orderPrefix: z.string().regex(/^[A-Z0-9-]{1,12}$/),
    taxInclusive: z.boolean(),
    taxes: z
      .array(
        z
          .object({
            key: slug,
            label: title,
            basisPoints: z.number().int().min(0).max(10_000),
          })
          .strict(),
      )
      .max(30),
    shipping: z.array(shippingRule).max(30),
    paymentMethods: z
      .array(z.enum(["mock", "cod"]))
      .min(1)
      .max(2),
    maintenance: z.boolean(),
    allowBackorder: z.boolean(),
    enableReviews: z.boolean(),
    allowGuest: z.boolean(),
    seoTitle: z.string().max(160).default(""),
    seoDescription: z.string().max(300).default(""),
  })
  .strict()
  .refine(
    (config) =>
      new Set(config.taxes.map((tax) => tax.key)).size ===
        config.taxes.length &&
      new Set(config.shipping.map((method) => method.key)).size ===
        config.shipping.length,
    "Tax and shipping keys must be unique.",
  );
export type Settings = z.infer<typeof settingsInput>;
export const defaultSettings: Settings = {
  currency: "INR",
  timeZone: "Asia/Kolkata",
  orderPrefix: "ORD",
  taxInclusive: false,
  taxes: [],
  shipping: [
    {
      key: "standard",
      label: "Standard delivery",
      countries: [],
      type: "flat",
      price: 6000,
      minimum: 0,
      freeAbove: 500000,
      perKg: 0,
      estimate: "3–5 business days",
    },
  ],
  paymentMethods: ["mock", "cod"],
  maintenance: false,
  allowBackorder: false,
  enableReviews: true,
  allowGuest: true,
  seoTitle: "",
  seoDescription: "",
};
export const promotionInput = z
  .object({
    name: title,
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{2,32}$/),
    type: z.enum(["percentage", "fixed", "shipping", "buy-x-get-y"]),
    value: amount,
    minimum: amount.default(0),
    limit: quantity.nullable().default(null),
    start: z.iso.datetime().nullable().default(null),
    end: z.iso.datetime().nullable().default(null),
    products: z.array(idSchema).max(100).default([]),
    categories: z.array(idSchema).max(50).default([]),
    groups: z.array(title).max(30).default([]),
    active: z.boolean().default(true),
    stackable: z.boolean().default(false),
    buy: quantity.default(1),
    rewardUnits: quantity.default(1),
  })
  .strict()
  .refine(
    (promo) =>
      (promo.type !== "percentage" || promo.value <= 10_000) &&
      (!promo.start || !promo.end || promo.start < promo.end),
    "Check discount basis points and dates.",
  );
export type PromotionInput = z.infer<typeof promotionInput>;

export const sectionTypes = [
  "hero",
  "carousel",
  "categories",
  "featured",
  "best-sellers",
  "new-arrivals",
  "promotions",
  "image-text",
  "testimonials",
  "brands",
  "newsletter",
  "faq",
  "rich-text",
] as const;
export const section = z
  .object({
    id: z.uuid(),
    type: z.enum(sectionTypes),
    heading: z.string().max(160),
    description: paragraph.default(""),
    visible: z.boolean().default(true),
    desktop: z.boolean().default(true),
    mobile: z.boolean().default(true),
    image: optionalImage,
    slides: z.array(image).max(10).default([]),
    button: link.nullable().default(null),
    products: z.array(idSchema).max(24).default([]),
    categories: z.array(idSchema).max(24).default([]),
    columns: z.number().int().min(1).max(6).default(3),
    mobileColumns: z.number().int().min(1).max(3).default(1),
    background: safeColour.nullable().default(null),
    spacing: z.number().int().min(8).max(100).default(36),
    items: z
      .array(z.object({ title, text: z.string().max(1200) }).strict())
      .max(20)
      .default([]),
  })
  .strict();
export const pageSections = z
  .array(section)
  .max(40)
  .refine(
    (sections) =>
      new Set(sections.map((item) => item.id)).size === sections.length,
    "Section identifiers must be unique.",
  );
export type Section = z.infer<typeof section>;
