import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { ShopAddress, ShopOrder, ShopQuote } from "@ecommerce/types";
import {
  Button,
  ContentCard,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
  buttonClass,
  primaryClass,
} from "@ecommerce/ui/components/page";
import {
  CheckboxField,
  InputField,
  SelectField,
  TextareaField,
  ValidationMessage,
} from "@ecommerce/ui/components/fields";
import { minorMoney } from "@ecommerce/ui/components/shop-sections";
import { ProductImage, ShopPage } from "./catalogue";
import {
  checkoutAttempt,
  clearCheckoutAttempt,
  orderProof,
  purchaseIdentity,
  shop,
  ShopError,
} from "./client";
import { useShop } from "./state";

export interface Shopper {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  addresses: ShopAddress[];
}
const blankAddress: ShopAddress = {
  name: "",
  line: "",
  city: "",
  region: "",
  postalCode: "",
  country: "IN",
  phone: "",
};
const addressLabels: Record<keyof ShopAddress, string> = {
  name: "Full name",
  line: "Street address",
  city: "City",
  region: "State or region",
  postalCode: "Postal code",
  country: "Country code",
  phone: "Phone (optional)",
};
export function AddressFields({
  value,
  update,
}: {
  value: ShopAddress;
  update: (value: ShopAddress) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {(Object.keys(addressLabels) as (keyof ShopAddress)[]).map((field) => (
        <InputField
          key={field}
          label={addressLabels[field]}
          value={value[field]}
          onChange={(event) =>
            update({ ...value, [field]: event.target.value })
          }
          required={field !== "phone"}
          maxLength={
            field === "country"
              ? 2
              : field === "postalCode"
                ? 20
                : field === "phone"
                  ? 40
                  : 140
          }
          pattern={field === "country" ? "[A-Za-z]{2}" : undefined}
        />
      ))}
    </div>
  );
}
export function useShopper() {
  return useQuery({
    queryKey: ["shop-account"],
    retry: false,
    queryFn: async ({ signal }) => {
      try {
        return await shop<Shopper>("/account/me", { signal });
      } catch (error) {
        if (error instanceof ShopError && error.status === 401) return null;
        throw error;
      }
    },
  });
}
export function CartPage() {
  const { cart, quantity, config } = useShop();
  return (
    <ShopPage title="Shopping cart">
      {!cart.length ? (
        <EmptyState
          title="Your cart is empty"
          action={
            <Link className={buttonClass} to="/catalogue">
              Find products
            </Link>
          }
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
          <ContentCard>
            <ul className="divide-y">
              {cart.map((item) => (
                <li
                  key={item.sku}
                  className="grid grid-cols-[auto_1fr] items-center gap-3 py-3 sm:grid-cols-[auto_1fr_auto_auto]"
                >
                  <ProductImage
                    source={item.image}
                    className="size-16 rounded-md object-cover"
                  />
                  <div>
                    <Link
                      className="font-semibold"
                      to={`/products/${item.slug}`}
                    >
                      {item.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {item.variant} ·{" "}
                      {minorMoney(item.price, config?.currency)}
                    </p>
                  </div>
                  <div className="w-24">
                    <InputField
                      label={`Quantity for ${item.name}`}
                      type="number"
                      min={1}
                      max={100}
                      value={item.quantity}
                      onChange={(event) => {
                        if (event.target.value)
                          quantity(
                            item.sku,
                            Math.max(1, Math.floor(Number(event.target.value))),
                          );
                      }}
                    />
                  </div>
                  <Button
                    onClick={() => quantity(item.sku, 0)}
                    className="justify-self-start"
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          </ContentCard>
          <ContentCard className="grid h-fit gap-3">
            <h2 className="font-semibold">Cart subtotal</h2>
            <p className="text-2xl font-semibold">
              {minorMoney(
                cart.reduce(
                  (total, item) => total + item.price * item.quantity,
                  0,
                ),
                config?.currency,
              )}
            </p>
            <p className="text-sm text-muted-foreground">
              Final prices, discounts, tax, and shipping are calculated at
              checkout.
            </p>
            <Link className={buttonClass + " " + primaryClass} to="/checkout">
              Checkout
            </Link>
          </ContentCard>
        </div>
      )}
    </ShopPage>
  );
}

function Totals({
  quote,
}: {
  quote: Pick<
    ShopQuote,
    "subtotal" | "discount" | "tax" | "shipping" | "total" | "currency"
  >;
}) {
  return (
    <dl className="grid grid-cols-2 gap-2 text-sm">
      <dt>Merchandise</dt>
      <dd className="text-right">
        {minorMoney(quote.subtotal, quote.currency)}
      </dd>
      <dt>Discount</dt>
      <dd className="text-right">
        {minorMoney(quote.discount, quote.currency)}
      </dd>
      <dt>Tax</dt>
      <dd className="text-right">{minorMoney(quote.tax, quote.currency)}</dd>
      <dt>Shipping</dt>
      <dd className="text-right">
        {minorMoney(quote.shipping, quote.currency)}
      </dd>
      <dt className="border-t pt-2 font-semibold">Total</dt>
      <dd className="border-t pt-2 text-right font-semibold">
        {minorMoney(quote.total, quote.currency)}
      </dd>
    </dl>
  );
}
function CheckoutForm({ shopper }: { shopper: Shopper | null }) {
  const { cart, clear, config } = useShop();
  const navigate = useNavigate();
  const query = useQueryClient();
  const [address, setAddress] = useState(
    shopper?.addresses[0] ??
      (shopper
        ? { ...blankAddress, name: `${shopper.firstName} ${shopper.lastName}` }
        : blankAddress),
  );
  const [email, setEmail] = useState(shopper?.email ?? ""),
    [code, setCode] = useState("");
  const [quote, setQuote] = useState<ShopQuote>(),
    [ship, setShip] = useState("");
  const [method, setMethod] = useState<"cod" | "mock">("mock"),
    [failure, setFailure] = useState(false);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const pending = useRef<{
    signature: string;
    credentials: ReturnType<typeof purchaseIdentity>;
  }>(undefined);
  const body = {
    items: cart.map(({ sku, quantity }) => ({ sku, quantity })),
    address,
    codes: code
      .split(",")
      .map((text) => text.trim())
      .filter(Boolean),
    ...(ship && { shipping: ship }),
  };
  function invalidate() {
    setQuote(undefined);
    setError("");
  }
  async function preview() {
    const result = await shop<ShopQuote>("/quote", { method: "POST", body });
    setQuote(result);
    setShip(ship || result.shippingOptions[0]?.key || "");
    if (!result.methods.includes(method)) setMethod(result.methods[0] ?? "cod");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (!quote) {
        await preview();
        return;
      }
      const details = {
        ...body,
        email,
        method,
        simulateFailure: method === "mock" && failure,
      };
      const signature = JSON.stringify({
        ...details,
        shopper: shopper?.id ?? null,
      });
      if (pending.current?.signature !== signature)
        pending.current = { signature, credentials: purchaseIdentity() };
      const attempt = await checkoutAttempt(
        signature,
        pending.current.credentials,
      );
      const order = await shop<ShopOrder>("/checkout", {
        method: "POST",
        body: { ...details, ...attempt },
      });
      if (!shopper) orderProof.write(order.number, attempt.proof);
      clearCheckoutAttempt();
      clear();
      void query.invalidateQueries({ queryKey: ["shop-orders"] });
      void navigate(`/orders/${order.number}`);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Checkout could not be completed.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (!cart.length)
    return (
      <EmptyState
        title="Your cart is empty"
        action={
          <Link className={buttonClass} to="/catalogue">
            Continue shopping
          </Link>
        }
      />
    );
  if (!shopper && config && !config.allowGuest)
    return (
      <EmptyState
        title="Sign in to checkout"
        action={
          <Link to="/account" className={buttonClass}>
            Customer account
          </Link>
        }
      />
    );
  return (
    <form
      className="grid items-start gap-5 lg:grid-cols-[1fr_22rem]"
      onSubmit={submit}
    >
      <ContentCard className="grid gap-4">
        <h2 className="text-lg font-semibold">Delivery details</h2>
        <fieldset className="grid gap-3" disabled={busy}>
          {!shopper && (
            <InputField
              label="Email address"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          )}
          {!!shopper?.addresses.length && (
            <SelectField
              label="Saved addresses"
              value=""
              options={[
                { label: "Select a saved address", value: "" },
                ...shopper.addresses.map((item, index) => ({
                  label: `${item.name} · ${item.line}`,
                  value: String(index),
                })),
              ]}
              onChange={(event) => {
                const value = shopper.addresses[Number(event.target.value)];
                if (event.target.value !== "" && value) {
                  setAddress(value);
                  setShip("");
                  invalidate();
                }
              }}
            />
          )}
          <AddressFields
            value={address}
            update={(next) => {
              setAddress(next);
              setShip("");
              invalidate();
            }}
          />
          <InputField
            label="Coupon code"
            placeholder="Separate multiple codes with commas"
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
              invalidate();
            }}
          />
          {quote && (
            <SelectField
              label="Shipping method"
              value={ship}
              options={quote.shippingOptions.map((option) => ({
                value: option.key,
                label: `${option.label} · ${minorMoney(option.price, quote.currency)}${option.estimate ? ` · ${option.estimate}` : ""}`,
              }))}
              onChange={(event) => {
                const value = event.target.value;
                setShip(value);
                setBusy(true);
                setError("");
                void shop<ShopQuote>("/quote", {
                  method: "POST",
                  body: { ...body, shipping: value },
                })
                  .then(setQuote)
                  .catch((error) => {
                    setError(error.message);
                    setQuote(undefined);
                  })
                  .finally(() => setBusy(false));
              }}
            />
          )}
        </fieldset>
      </ContentCard>
      <ContentCard className="grid gap-3">
        <h2 className="text-lg font-semibold">Order summary</h2>
        {quote ? (
          <>
            <ul className="divide-y text-sm">
              {quote.lines.map((item) => (
                <li className="flex justify-between gap-2 py-2" key={item.sku}>
                  <span>
                    {item.name} {item.variant} × {item.quantity}
                  </span>
                  <span>{minorMoney(item.merchandise, quote.currency)}</span>
                </li>
              ))}
            </ul>
            <Totals quote={quote} />
            <SelectField
              label="Payment method"
              options={quote.methods.map((value) => ({
                value,
                label:
                  value === "mock" ? "Mock online payment" : "Cash on delivery",
              }))}
              value={method}
              disabled={busy}
              onChange={(event) =>
                setMethod(event.target.value === "cod" ? "cod" : "mock")
              }
            />
            {method === "mock" && (
              <CheckboxField
                label="Simulate a failed payment"
                checked={failure}
                disabled={busy}
                onChange={(event) => setFailure(event.target.checked)}
              />
            )}
            <p className="text-xs text-muted-foreground">
              Demonstration checkout. No payment card details are collected.
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            Review delivery and pricing before placing your order.
          </p>
        )}
        {error && <ValidationMessage>{error}</ValidationMessage>}
        <Button type="submit" className={primaryClass} disabled={busy}>
          {busy
            ? "Working…"
            : quote
              ? "Place order"
              : "Review order and apply coupon"}
        </Button>
      </ContentCard>
    </form>
  );
}
export function CheckoutPage() {
  const account = useShopper();
  return (
    <ShopPage title="Checkout">
      {account.isPending ? (
        <LoadingState label="Checking your account…" />
      ) : account.isError ? (
        <ErrorState
          title="Checkout unavailable"
          description={account.error.message}
        />
      ) : (
        <CheckoutForm
          key={account.data?.id ?? "guest"}
          shopper={account.data}
        />
      )}
    </ShopPage>
  );
}
export function OrderPage() {
  const { number = "" } = useParams();
  const proof = orderProof.read(number);
  const result = useQuery({
    queryKey: ["shop-order", number, proof],
    retry: false,
    queryFn: ({ signal }) =>
      shop<ShopOrder>(`/orders/${number}`, { proof, signal }),
  });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [requesting, setRequesting] = useState(false);
  const retryKey = useRef<string>(undefined);
  const order = result.data;
  async function action(suffix: "retry" | "returns", body: unknown) {
    setBusy(true);
    setError("");
    try {
      await shop(`/orders/${number}/${suffix}`, {
        method: "POST",
        proof,
        body,
      });
      await result.refetch();
      setRequesting(false);
      if (suffix === "retry") retryKey.current = undefined;
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not update this order.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <ShopPage
      title={
        order?.paymentStatus === "failed"
          ? "Payment requires attention"
          : "Order details"
      }
      description={order ? `Order ${order.number}` : undefined}
    >
      {result.isPending ? (
        <LoadingState />
      ) : !order ? (
        <ErrorState
          title="Order unavailable"
          description="Sign in or return to the tab used to place the order."
          action={
            <Link className={buttonClass} to="/account">
              Customer account
            </Link>
          }
        />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[1fr_22rem]">
          <ContentCard className="grid gap-4">
            <div className="flex flex-wrap gap-2">
              <StatusBadge tone="info">{order.status}</StatusBadge>
              <StatusBadge
                tone={order.paymentStatus === "failed" ? "warning" : "neutral"}
              >
                {order.paymentStatus}
              </StatusBadge>
            </div>
            {order.tracking && (
              <p className="text-sm">
                <strong>Shipment tracking</strong> {order.tracking}
              </p>
            )}
            <p className="text-sm">
              {order.shippingLabel} · {order.address.line}, {order.address.city}
            </p>
            {proof && !order.customer && (
              <p className="text-xs text-muted-foreground">
                Keep this tab to look up this guest order.
              </p>
            )}
            <ul className="divide-y">
              {order.lines.map((line) => (
                <li
                  className="flex items-center justify-between gap-3 py-3 text-sm"
                  key={line.sku}
                >
                  <span>
                    {line.name} {line.variant} × {line.quantity}
                  </span>
                  <span>{minorMoney(line.merchandise, order.currency)}</span>
                </li>
              ))}
            </ul>
            <h2 className="font-semibold">Order timeline</h2>
            <ol className="grid gap-2 border-l pl-3 text-sm">
              {order.timeline.map((event, index) => (
                <li key={index}>
                  <strong>{event.status}</strong> ·{" "}
                  {new Date(event.at).toLocaleString()}
                </li>
              ))}
            </ol>
            {order.returns?.map((item) => (
              <p key={item.id} className="text-sm">
                Return {item.status} · {item.reason}
              </p>
            ))}
            {order.status === "delivered" &&
              order.lines.some((line) => line.physical) &&
              (requesting ? (
                <form
                  className="grid gap-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    void action("returns", {
                      reason: data.get("reason"),
                      lines: [
                        {
                          sku: data.get("sku"),
                          quantity: Number(data.get("quantity")),
                        },
                      ],
                    });
                  }}
                >
                  <SelectField
                    label="Return item"
                    name="sku"
                    options={order.lines
                      .filter((line) => line.physical)
                      .map((line) => ({ value: line.sku, label: line.name }))}
                  />
                  <InputField
                    label="Return quantity"
                    name="quantity"
                    type="number"
                    min={1}
                    defaultValue={1}
                    required
                  />
                  <TextareaField
                    label="Return reason"
                    name="reason"
                    minLength={3}
                    maxLength={300}
                    required
                  />
                  <Button type="submit" disabled={busy}>
                    Request return
                  </Button>
                </form>
              ) : (
                <Button
                  className="justify-self-start"
                  onClick={() => setRequesting(true)}
                >
                  Request a return
                </Button>
              ))}
          </ContentCard>
          <ContentCard className="grid gap-4">
            <h2 className="font-semibold">Payment summary</h2>
            <Totals quote={order} />
            {order.refunded > 0 && (
              <p className="text-sm">
                Refunded {minorMoney(order.refunded, order.currency)}
              </p>
            )}
            {order.paymentStatus === "failed" && order.status === "pending" && (
              <>
                <p className="text-sm text-muted-foreground">
                  No stock was reserved. Retry to confirm the order using mock
                  payment.
                </p>
                <Button
                  className={primaryClass}
                  disabled={busy}
                  onClick={() => {
                    retryKey.current ??= crypto.randomUUID();
                    void action("retry", { key: retryKey.current });
                  }}
                >
                  Retry mock payment
                </Button>
              </>
            )}
            {error && <ValidationMessage>{error}</ValidationMessage>}
          </ContentCard>
        </div>
      )}
    </ShopPage>
  );
}
