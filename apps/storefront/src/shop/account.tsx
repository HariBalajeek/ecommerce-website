import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import type { ShopAddress, ShopOrder } from "@ecommerce/types";
import {
  Button,
  ContentCard,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
  primaryClass,
} from "@ecommerce/ui/components/page";
import { InputField, ValidationMessage } from "@ecommerce/ui/components/fields";
import { minorMoney } from "@ecommerce/ui/components/shop-sections";
import { ShopPage } from "./catalogue";
import { shop } from "./client";
import { AddressFields, useShopper, type Shopper } from "./checkout";

function Credentials() {
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const cache = useQueryClient();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const login = { email: form.get("email"), password: form.get("password") };
    try {
      if (register)
        await shop("/account/register", {
          method: "POST",
          body: {
            ...login,
            firstName: form.get("firstName"),
            lastName: form.get("lastName"),
          },
        });
      const profile = await shop<Shopper>("/account/login", {
        method: "POST",
        body: login,
      });
      cache.setQueryData(["shop-account"], profile);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <ContentCard className="mx-auto grid w-full max-w-md gap-4">
      <h2 className="text-lg font-semibold">
        {register ? "Create an account" : "Customer sign-in"}
      </h2>
      <form onSubmit={submit} className="grid gap-3">
        {register && (
          <div className="grid gap-3 sm:grid-cols-2">
            <InputField
              label="First name"
              name="firstName"
              required
              autoComplete="given-name"
            />
            <InputField
              label="Last name"
              name="lastName"
              required
              autoComplete="family-name"
            />
          </div>
        )}
        <InputField
          label="Email"
          name="email"
          type="email"
          autoComplete="username"
          required
        />
        <InputField
          label="Password"
          name="password"
          type="password"
          autoComplete={register ? "new-password" : "current-password"}
          minLength={register ? 12 : undefined}
          maxLength={128}
          required
        />
        {error && <ValidationMessage>{error}</ValidationMessage>}
        <Button className={primaryClass} disabled={busy} type="submit">
          {busy ? "Working…" : register ? "Register" : "Sign in"}
        </Button>
      </form>
      <Button
        onClick={() => {
          setRegister(!register);
          setError("");
        }}
        disabled={busy}
      >
        {register ? "Return to sign-in" : "Create customer account"}
      </Button>
    </ContentCard>
  );
}
function Profile({ customer }: { customer: Shopper }) {
  const [firstName, setFirst] = useState(customer.firstName),
    [lastName, setLast] = useState(customer.lastName);
  const [addresses, setAddresses] = useState(customer.addresses);
  const [working, setWorking] = useState(false),
    [message, setMessage] = useState("");
  const cache = useQueryClient();
  const orders = useQuery({
    queryKey: ["shop-orders", customer.id],
    queryFn: ({ signal }) => shop<ShopOrder[]>("/orders", { signal }),
  });
  function run(action: () => Promise<unknown>) {
    setWorking(true);
    setMessage("");
    void action()
      .catch((error) => setMessage(error.message))
      .finally(() => setWorking(false));
  }
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
      <ContentCard className="grid gap-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-semibold">Personal details</h2>
            <p className="text-sm text-muted-foreground">{customer.email}</p>
          </div>
          <Button
            disabled={working}
            onClick={() =>
              run(async () => {
                await shop("/account/logout", { method: "POST" });
                cache.setQueryData(["shop-account"], null);
                cache.removeQueries({ queryKey: ["shop-orders"] });
                cache.removeQueries({ queryKey: ["shop-order"] });
              })
            }
          >
            Sign out
          </Button>
        </div>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            run(async () => {
              const saved = await shop<Shopper>("/account/me", {
                method: "PUT",
                body: { firstName, lastName, addresses },
              });
              cache.setQueryData(["shop-account"], saved);
              setMessage("Profile saved.");
            });
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <InputField
              label="First name"
              value={firstName}
              onChange={(event) => setFirst(event.target.value)}
              required
            />
            <InputField
              label="Last name"
              value={lastName}
              onChange={(event) => setLast(event.target.value)}
              required
            />
          </div>
          <h3 className="font-semibold">Saved addresses</h3>
          {addresses.map((item, index) => (
            <fieldset key={index} className="grid gap-3 rounded-lg border p-3">
              <legend className="px-2 text-sm">Address {index + 1}</legend>
              <AddressFields
                value={item}
                update={(next) =>
                  setAddresses((items) =>
                    items.map((item, i) => (i === index ? next : item)),
                  )
                }
              />
              <Button
                className="justify-self-start"
                onClick={() =>
                  setAddresses((items) => items.filter((_, i) => i !== index))
                }
              >
                Remove address
              </Button>
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={addresses.length >= 15}
              onClick={() =>
                setAddresses((items) => [
                  ...items,
                  {
                    name: `${firstName} ${lastName}`,
                    line: "",
                    city: "",
                    region: "",
                    postalCode: "",
                    country: "IN",
                    phone: "",
                  } as ShopAddress,
                ])
              }
            >
              Add address
            </Button>
            <Button type="submit" className={primaryClass} disabled={working}>
              Save profile
            </Button>
          </div>
          {message && (
            <p role="status" className="text-sm">
              {message}
            </p>
          )}
        </form>
      </ContentCard>
      <ContentCard>
        <h2 className="mb-3 font-semibold">Order history</h2>
        {orders.isPending ? (
          <LoadingState />
        ) : orders.isError ? (
          <ErrorState
            title="Order history unavailable"
            description={orders.error.message}
          />
        ) : !orders.data.length ? (
          <EmptyState title="No orders yet" />
        ) : (
          <ul className="divide-y">
            {orders.data.map((order) => (
              <li key={order.id} className="grid gap-1 py-3 text-sm">
                <Link
                  className="font-medium text-primary underline"
                  to={`/orders/${order.number}`}
                >
                  {order.number}
                </Link>
                <div className="flex justify-between gap-2">
                  <StatusBadge>{order.status}</StatusBadge>
                  <span>{minorMoney(order.total, order.currency)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </ContentCard>
    </div>
  );
}
export function CustomerAccount() {
  const current = useShopper();
  return (
    <ShopPage title="My account">
      {current.isPending ? (
        <LoadingState />
      ) : current.isError ? (
        <ErrorState
          title="Account unavailable"
          description={current.error.message}
        />
      ) : current.data ? (
        <Profile key={current.data.id} customer={current.data} />
      ) : (
        <Credentials />
      )}
    </ShopPage>
  );
}
