import { useState } from "react";
import type {
  PageResult,
  ShopTheme,
  ShopProduct,
  ShopLink,
} from "@ecommerce/types";
import {
  Button,
  ContentCard,
  EmptyState,
  ErrorState,
  LoadingState,
  PageContainer,
  PageHeader,
  SectionHeader,
  StatusBadge,
  primaryClass,
} from "@ecommerce/ui/components/page";
import { Drawer, ConfirmDialog } from "@ecommerce/ui/components/overlays";
import {
  CheckboxField,
  InputField,
  SelectField,
  ValidationMessage,
} from "@ecommerce/ui/components/fields";
import { minorMoney, themeStyle } from "@ecommerce/ui/components/shop-sections";
import { useCan } from "../../auth/context";
import {
  assetUrl,
  commerce,
  Fields,
  options,
  RecordForm,
  useCommerce,
  withNone,
  type Draft,
  type Field,
} from "./shared";

const settingsFields: Field[] = [
  {
    key: "currency",
    label: "Store currency",
    type: "select",
    options: options(["INR", "USD", "EUR", "GBP"]),
    required: true,
  },
  {
    key: "timeZone",
    label: "Business time zone",
    required: true,
    help: "Use an IANA time zone such as Asia/Kolkata.",
  },
  { key: "orderPrefix", label: "Order number prefix", required: true },
  { key: "taxInclusive", label: "Prices include tax", type: "boolean" },
  { key: "maintenance", label: "Storefront maintenance mode", type: "boolean" },
  {
    key: "allowBackorder",
    label: "Allow negative stock / backorders",
    type: "boolean",
  },
  { key: "allowGuest", label: "Enable guest checkout", type: "boolean" },
  {
    key: "enableReviews",
    label: "Enable verified purchase reviews",
    type: "boolean",
  },
  { key: "seoTitle", label: "Default SEO title" },
  { key: "seoDescription", label: "Default SEO description", type: "textarea" },
];
type Tax = { key: string; label: string; basisPoints: number };
type Shipping = {
  key: string;
  label: string;
  countries: string[];
  type: string;
  price: number;
  minimum: number;
  freeAbove: number | null;
  perKg: number;
  estimate: string;
};
const taxFields: Field[] = [
  { key: "key", label: "Tax class key", required: true },
  { key: "label", label: "Tax label", required: true },
  {
    key: "basisPoints",
    label: "Rate (basis points)",
    type: "number",
    required: true,
    help: "Example: 1800 means 18%.",
  },
];
const shippingFields: Field[] = [
  { key: "key", label: "Shipping key", required: true },
  { key: "label", label: "Method label", required: true },
  {
    key: "type",
    label: "Rate type",
    type: "select",
    options: options(["flat", "weight", "value", "pickup"]),
    required: true,
  },
  {
    key: "price",
    label: "Base rate (minor units)",
    type: "number",
    required: true,
  },
  {
    key: "minimum",
    label: "Minimum order value",
    type: "number",
    required: true,
  },
  { key: "freeAbove", label: "Free above (minor units)", type: "number" },
  {
    key: "perKg",
    label: "Rate per kg (minor units)",
    type: "number",
    required: true,
  },
  { key: "estimate", label: "Delivery estimate" },
];
function BusinessEditor({
  initial,
  section,
}: {
  initial: Draft;
  section: "general" | "shipping" | "taxes" | "payments";
}) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [pending, setPending] = useState(false);
  const mayEdit = useCan("settings.update");
  const update = (key: string, value: unknown) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const taxes = draft.taxes as Tax[],
    shipping = draft.shipping as Shipping[],
    methods = draft.paymentMethods as string[];
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setPending(true);
        setError("");
        setNotice("");
        void commerce("/settings", { method: "PUT", body: draft })
          .then(() => setNotice("Business settings saved."))
          .catch((error) => setError(error.message))
          .finally(() => setPending(false));
      }}
    >
      <fieldset disabled={!mayEdit || pending} className="grid min-w-0 gap-4">
        {section === "general" && (
          <>
            <Fields fields={settingsFields} values={draft} update={update} />
            <p className="text-sm text-muted-foreground">
              Store name, logo, and contact information are managed in Themes.
            </p>
          </>
        )}
        {section === "taxes" && (
          <>
            <div className="flex flex-wrap justify-between gap-2">
              <CheckboxField
                label="Prices include tax"
                checked={draft.taxInclusive === true}
                onChange={(event) =>
                  update("taxInclusive", event.target.checked)
                }
              />
              <Button
                onClick={() =>
                  update("taxes", [
                    ...taxes,
                    {
                      key: "standard",
                      label: "GST demonstration",
                      basisPoints: 1800,
                    },
                  ])
                }
              >
                Add tax class
              </Button>
            </div>
            {!taxes.length && (
              <EmptyState
                title="No tax classes"
                description="Add a tax class and assign its key to products."
              />
            )}
            {taxes.map((item, index) => (
              <ContentCard key={index} className="grid gap-3">
                <Fields
                  fields={taxFields}
                  values={{ ...item }}
                  update={(key, value) =>
                    update(
                      "taxes",
                      taxes.map((record, i) =>
                        i === index ? { ...record, [key]: value } : record,
                      ),
                    )
                  }
                />
                <Button
                  className="justify-self-start"
                  onClick={() =>
                    update(
                      "taxes",
                      taxes.filter((_, i) => i !== index),
                    )
                  }
                >
                  Remove tax class
                </Button>
              </ContentCard>
            ))}
            <p className="text-xs text-muted-foreground">
              Rates are configurable demonstration settings. They do not
              determine statutory tax treatment.
            </p>
          </>
        )}
        {section === "shipping" && (
          <>
            <Button
              className="justify-self-start"
              onClick={() =>
                update("shipping", [
                  ...shipping,
                  {
                    key: "",
                    label: "",
                    countries: [],
                    type: "flat",
                    price: 0,
                    minimum: 0,
                    freeAbove: null,
                    perKg: 0,
                    estimate: "",
                  },
                ])
              }
            >
              Add shipping method
            </Button>
            {!shipping.length && (
              <EmptyState
                title="No shipping methods"
                description="Physical checkouts need at least one eligible shipping method."
              />
            )}
            {shipping.map((item, index) => (
              <ContentCard key={index} className="grid gap-3">
                <Fields
                  fields={shippingFields}
                  values={{ ...item }}
                  update={(key, value) =>
                    update(
                      "shipping",
                      shipping.map((record, i) =>
                        i === index ? { ...record, [key]: value } : record,
                      ),
                    )
                  }
                />
                <CountryCodes
                  values={item.countries}
                  change={(countries) =>
                    update(
                      "shipping",
                      shipping.map((record, i) =>
                        i === index ? { ...record, countries } : record,
                      ),
                    )
                  }
                />
                <Button
                  className="justify-self-start"
                  onClick={() =>
                    update(
                      "shipping",
                      shipping.filter((_, i) => i !== index),
                    )
                  }
                >
                  Remove method
                </Button>
              </ContentCard>
            ))}
          </>
        )}
        {section === "payments" && (
          <div className="grid gap-2">
            {[
              { key: "mock", label: "Mock online payment" },
              { key: "cod", label: "Cash on delivery" },
            ].map((item) => (
              <CheckboxField
                key={item.key}
                label={item.label}
                checked={methods.includes(item.key)}
                onChange={(event) =>
                  update(
                    "paymentMethods",
                    event.target.checked
                      ? [...methods, item.key]
                      : methods.filter((value) => value !== item.key),
                  )
                }
              />
            ))}
            <p className="text-sm text-muted-foreground">
              Mock online payments can be failed and retried at checkout. Card
              data is never requested.
            </p>
          </div>
        )}
      </fieldset>
      {error && <ValidationMessage>{error}</ValidationMessage>}
      {notice && (
        <p role="status" className="text-sm text-success">
          {notice}
        </p>
      )}
      {mayEdit && (
        <Button
          type="submit"
          className={primaryClass + " justify-self-start"}
          disabled={pending}
        >
          {pending ? "Saving…" : "Save settings"}
        </Button>
      )}
    </form>
  );
}
function CountryCodes({
  values,
  change,
}: {
  values: string[];
  change: (countries: string[]) => void;
}) {
  const [draft, setDraft] = useState(values.join(", "));
  return (
    <InputField
      label="Country codes (blank means all)"
      value={draft}
      onChange={(event) => {
        setDraft(event.target.value);
        change(
          event.target.value
            .split(",")
            .map((value) => value.trim().toUpperCase())
            .filter(Boolean),
        );
      }}
    />
  );
}
export function SettingsPage({
  section = "general",
}: {
  section?: "general" | "shipping" | "taxes" | "payments";
}) {
  const result = useCommerce<Draft>("/settings");
  const label = {
    general: "Business settings",
    shipping: "Shipping",
    taxes: "Taxes",
    payments: "Payments",
  }[section];
  return (
    <PageContainer>
      <PageHeader title={label} />
      {result.isPending ? (
        <LoadingState />
      ) : result.isError ? (
        <ErrorState
          title="Settings unavailable"
          description={result.error.message}
        />
      ) : (
        <ContentCard className="max-w-4xl">
          <BusinessEditor
            key={section}
            initial={result.data}
            section={section}
          />
        </ContentCard>
      )}
    </PageContainer>
  );
}

function LinkEditor({
  title,
  value,
  change,
}: {
  title: string;
  value: ShopLink[];
  change: (items: ShopLink[]) => void;
}) {
  return (
    <section className="grid gap-3">
      <SectionHeader
        title={title}
        actions={
          <Button onClick={() => change([...value, { label: "", href: "/" }])}>
            Add link
          </Button>
        }
      />
      {value.map((link, index) => (
        <div
          key={index}
          className="grid gap-2 rounded-md border p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        >
          <InputField
            label="Link label"
            value={link.label}
            required
            onChange={(event) =>
              change(
                value.map((item, i) =>
                  i === index ? { ...item, label: event.target.value } : item,
                ),
              )
            }
          />
          <InputField
            label="Link destination"
            value={link.href}
            required
            onChange={(event) =>
              change(
                value.map((item, i) =>
                  i === index ? { ...item, href: event.target.value } : item,
                ),
              )
            }
          />
          <Button onClick={() => change(value.filter((_, i) => i !== index))}>
            Remove
          </Button>
        </div>
      ))}
    </section>
  );
}
function ThemeEditor({
  initial,
  presets,
  navigationOnly,
}: {
  initial: ShopTheme;
  presets: Record<string, Partial<ShopTheme>>;
  navigationOnly: boolean;
}) {
  const [theme, setTheme] = useState(initial);
  const [mobile, setMobile] = useState(false),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const data = useCommerce<PageResult<{ name: string; url: string }>>(
    "/media?pageSize=100",
  );
  const products = useCommerce<PageResult<ShopProduct>>("/products?pageSize=1");
  const edit = useCan("storefront.update");
  const update = (key: string, value: unknown) =>
    setTheme((current) => ({ ...current, [key]: value }));
  const fields: Field[] = [
    { key: "name", label: "Store name", required: true },
    {
      key: "logo",
      label: "Store logo",
      type: "select",
      options: withNone(
        data.data?.items.map((item) => ({
          label: item.name,
          value: item.url,
        })) ?? [],
      ),
    },
    {
      key: "favicon",
      label: "Favicon",
      type: "select",
      options: withNone(
        data.data?.items.map((item) => ({
          label: item.name,
          value: item.url,
        })) ?? [],
      ),
    },
    { key: "primary", label: "Primary colour", type: "color" },
    { key: "secondary", label: "Secondary colour", type: "color" },
    { key: "radius", label: "Corner radius", type: "number", required: true },
    {
      key: "typography",
      label: "Typography",
      type: "select",
      options: options(["sans", "serif", "mono"]),
      required: true,
    },
    {
      key: "button",
      label: "Button style",
      type: "select",
      options: options(["solid", "outline"]),
      required: true,
    },
    {
      key: "header",
      label: "Header layout",
      type: "select",
      options: options(["inline", "stacked"]),
      required: true,
    },
    {
      key: "footer",
      label: "Footer layout",
      type: "select",
      options: options(["columns", "compact"]),
      required: true,
    },
    {
      key: "card",
      label: "Product card style",
      type: "select",
      options: options(["outlined", "soft"]),
      required: true,
    },
    { key: "announcement", label: "Announcement bar" },
    { key: "contact", label: "Contact details", type: "textarea" },
  ];
  const product = products.data?.items[0];
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <ContentCard>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            setBusy(true);
            setError("");
            setNotice("");
            void commerce("/branding", { method: "PUT", body: theme })
              .then(() => setNotice("Storefront branding published."))
              .catch((error) => setError(error.message))
              .finally(() => setBusy(false));
          }}
        >
          <fieldset disabled={!edit || busy} className="grid min-w-0 gap-4">
            {navigationOnly ? (
              <>
                <LinkEditor
                  title="Header menu"
                  value={theme.navigation}
                  change={(value) => update("navigation", value)}
                />
                <LinkEditor
                  title="Footer menu"
                  value={theme.footerLinks}
                  change={(value) => update("footerLinks", value)}
                />
                <LinkEditor
                  title="Social links"
                  value={theme.social}
                  change={(value) => update("social", value)}
                />
              </>
            ) : (
              <>
                <SelectField
                  label="Apply an industry style preset"
                  value=""
                  options={[
                    { label: "Choose a preset", value: "" },
                    ...options(Object.keys(presets)),
                  ]}
                  onChange={(event) => {
                    const preset = presets[event.target.value];
                    if (preset)
                      setTheme((current) => ({ ...current, ...preset }));
                  }}
                />
                <Fields fields={fields} values={{ ...theme }} update={update} />
              </>
            )}
          </fieldset>
          {error && <ValidationMessage>{error}</ValidationMessage>}
          {notice && (
            <p role="status" className="text-sm text-success">
              {notice}
            </p>
          )}
          {edit && (
            <Button
              type="submit"
              className={primaryClass + " justify-self-start"}
              disabled={busy}
            >
              Publish {navigationOnly ? "menus" : "branding"}
            </Button>
          )}
        </form>
      </ContentCard>
      <ContentCard className="h-fit">
        <SectionHeader
          title="Brand preview"
          actions={
            <Button aria-pressed={mobile} onClick={() => setMobile(!mobile)}>
              {mobile ? "Desktop" : "Mobile"} preview
            </Button>
          }
        />
        <div
          className={`mx-auto mt-3 grid min-w-0 overflow-hidden rounded-lg border bg-card font-sans ${mobile ? "max-w-[390px]" : ""}`}
          style={themeStyle(theme)}
        >
          {theme.announcement && (
            <p className="bg-primary p-2 text-xs text-primary-foreground">
              {theme.announcement}
            </p>
          )}
          <div
            className={`flex items-center gap-2 border-b p-3 ${theme.header === "stacked" ? "flex-col" : ""}`}
          >
            {theme.logo && (
              <img
                className="size-8 object-contain"
                src={assetUrl(theme.logo)}
                alt=""
              />
            )}
            <p className="font-semibold">{theme.name}</p>
          </div>
          <div className="grid gap-3 bg-accent p-4 text-accent-foreground">
            <p className="text-xl font-semibold">{theme.name}</p>
            <p className="flex flex-wrap gap-3 text-sm">
              {theme.navigation.map((link, index) => (
                <span key={index}>{link.label}</span>
              ))}
            </p>
            {product && (
              <div
                className={`w-fit rounded-lg border bg-card p-2 text-card-foreground ${theme.card === "soft" ? "border-transparent" : ""}`}
              >
                {product.images[0] && (
                  <img
                    src={assetUrl(product.images[0])}
                    className="size-20 rounded object-cover"
                    alt=""
                  />
                )}
                <p className="text-sm">{product.name}</p>
                <p className="text-xs">{minorMoney(product.price)}</p>
              </div>
            )}
            <span
              className={`w-fit rounded-md border px-3 py-1.5 text-sm ${theme.button === "solid" ? "bg-primary text-primary-foreground" : "border-primary text-primary"}`}
            >
              Shop now
            </span>
          </div>
          <div className="flex flex-wrap gap-2 border-t p-3 text-xs">
            {theme.footerLinks.map((link, index) => (
              <span key={index}>{link.label}</span>
            ))}
          </div>
        </div>
      </ContentCard>
    </div>
  );
}
export function BrandingPage({
  navigationOnly = false,
}: {
  navigationOnly?: boolean;
}) {
  const result = useCommerce<{
    theme: ShopTheme;
    presets: Record<string, Partial<ShopTheme>>;
  }>("/branding");
  return (
    <PageContainer>
      <PageHeader
        title={navigationOnly ? "Navigation menus" : "Themes"}
        description="Preview and publish storefront branding independently of admin appearance."
      />
      {result.isPending ? (
        <LoadingState />
      ) : result.isError ? (
        <ErrorState
          title="Branding unavailable"
          description={result.error.message}
        />
      ) : (
        <ThemeEditor
          key={String(navigationOnly)}
          initial={result.data.theme}
          presets={result.data.presets}
          navigationOnly={navigationOnly}
        />
      )}
    </PageContainer>
  );
}

type Promo = {
  id: string;
  name: string;
  code: string;
  type: string;
  value: number;
  minimum: number;
  limit: number | null;
  start: string | null;
  end: string | null;
  products: string[];
  categories: string[];
  groups: string[];
  active: boolean;
  stackable: boolean;
  buy: number;
  rewardUnits: number;
  uses: number;
};
const promoFields: Field[] = [
  { key: "name", label: "Promotion name", required: true },
  { key: "code", label: "Coupon code", required: true },
  {
    key: "type",
    label: "Promotion type",
    type: "select",
    options: options(["percentage", "fixed", "shipping", "buy-x-get-y"]),
    required: true,
  },
  {
    key: "value",
    label: "Value",
    type: "number",
    required: true,
    help: "Percentage in basis points, fixed discount in minor units. Use 0 for free shipping or Buy X Get Y.",
  },
  {
    key: "minimum",
    label: "Minimum purchase (minor units)",
    type: "number",
    required: true,
  },
  { key: "limit", label: "Total redemption limit", type: "number" },
  { key: "buy", label: "Buy quantity", type: "number", required: true },
  {
    key: "rewardUnits",
    label: "Free quantity",
    type: "number",
    required: true,
  },
  { key: "start", label: "Starts at (UTC)", type: "datetime-local" },
  { key: "end", label: "Ends at (UTC)", type: "datetime-local" },
  { key: "active", label: "Promotion active", type: "boolean" },
  { key: "stackable", label: "Allow stacking", type: "boolean" },
  {
    key: "products",
    label: "Eligible products",
    type: "json",
    help: "Product ID array. Empty applies to all.",
  },
  {
    key: "categories",
    label: "Eligible categories",
    type: "json",
    help: "Category ID array. Empty applies to all.",
  },
  { key: "groups", label: "Eligible customer groups", type: "json" },
];
const newPromo = {
  name: "",
  code: "",
  type: "percentage",
  value: 1000,
  minimum: 0,
  limit: null,
  start: null,
  end: null,
  products: [],
  categories: [],
  groups: [],
  active: true,
  stackable: false,
  buy: 1,
  rewardUnits: 1,
};
export function PromotionsPage() {
  const listing = useCommerce<Promo[]>("/promotions");
  const write = useCan("marketing.manage");
  const [editor, setEditor] = useState<Promo | boolean>(false);
  const current = typeof editor === "object" ? editor : undefined;
  const initial = current
    ? Object.fromEntries(
        Object.keys(newPromo).map((key) => [key, current[key as keyof Promo]]),
      )
    : newPromo;
  return (
    <PageContainer>
      <PageHeader
        title="Promotions"
        description="Manage coupons, eligibility and stacking."
        actions={
          write && (
            <Button className={primaryClass} onClick={() => setEditor(true)}>
              Create promotion
            </Button>
          )
        }
      />
      {listing.isPending ? (
        <LoadingState />
      ) : listing.isError ? (
        <ErrorState
          title="Promotions unavailable"
          description={listing.error.message}
        />
      ) : !listing.data.length ? (
        <EmptyState title="No promotions" />
      ) : (
        <div className="grid gap-3 lg:grid-cols-3">
          {listing.data.map((item) => (
            <ContentCard key={item.id} className="grid gap-2">
              <SectionHeader
                title={item.name}
                description={`${item.code} · ${item.type}`}
                actions={
                  <StatusBadge tone={item.active ? "success" : "neutral"}>
                    {item.active ? "Active" : "Inactive"}
                  </StatusBadge>
                }
              />
              <p className="text-sm">
                {item.uses} redemptions{item.limit ? ` / ${item.limit}` : ""}
              </p>
              {write && (
                <Button
                  className="justify-self-start"
                  onClick={() => setEditor(item)}
                >
                  Edit promotion
                </Button>
              )}
            </ContentCard>
          ))}
        </div>
      )}
      <Drawer
        title={current ? "Edit promotion" : "Create promotion"}
        open={Boolean(editor)}
        onOpenChange={(open) => {
          if (!open) setEditor(false);
        }}
      >
        {editor && (
          <RecordForm
            key={current?.id ?? "new"}
            fields={promoFields}
            initial={initial}
            save={async (body) => {
              await commerce(`/promotions${current ? `/${current.id}` : ""}`, {
                method: current ? "PUT" : "POST",
                body,
              });
              await listing.refetch();
              setEditor(false);
            }}
          />
        )}
      </Drawer>
    </PageContainer>
  );
}

type Rule = {
  id: string;
  name: string;
  trigger: string;
  active: boolean;
  condition: unknown;
  action: { type: string; message: string };
};
export function AutomationPage() {
  const data = useCommerce<{
    rules: Rule[];
    runs: { id: string; event: string; status: string; message: string }[];
  }>("/automation");
  const mayEdit = useCan("automation.manage");
  const [editing, setEdit] = useState<Rule | boolean>(false);
  const rule = typeof editing === "object" ? editing : undefined;
  return (
    <PageContainer>
      <PageHeader
        title="Automation"
        actions={
          mayEdit && (
            <Button className={primaryClass} onClick={() => setEdit(true)}>
              Create rule
            </Button>
          )
        }
      />
      {data.isPending ? (
        <LoadingState />
      ) : data.isError ? (
        <ErrorState
          title="Automation unavailable"
          description={data.error.message}
        />
      ) : (
        <>
          <div className="grid gap-3 lg:grid-cols-3">
            {!data.data.rules.length && (
              <EmptyState title="No automation rules" />
            )}
            {data.data.rules.map((rule) => (
              <ContentCard className="grid gap-2" key={rule.id}>
                <SectionHeader
                  title={rule.name}
                  description={rule.trigger}
                  actions={
                    <StatusBadge>
                      {rule.active ? "Active" : "Inactive"}
                    </StatusBadge>
                  }
                />
                <p className="text-sm">
                  {rule.action.type} · {rule.action.message}
                </p>
                {mayEdit && (
                  <Button
                    className="justify-self-start"
                    onClick={() => setEdit(rule)}
                  >
                    Edit rule
                  </Button>
                )}
              </ContentCard>
            ))}
          </div>
          <ContentCard>
            <SectionHeader title="Execution history" />
            {!data.data.runs.length ? (
              <EmptyState title="No rule executions" />
            ) : (
              <ul className="mt-2 divide-y">
                {data.data.runs.map((run) => (
                  <li
                    className="flex flex-wrap justify-between gap-2 py-2 text-sm"
                    key={run.id}
                  >
                    <span>
                      {run.event} · {run.message}
                    </span>
                    <StatusBadge>{run.status}</StatusBadge>
                  </li>
                ))}
              </ul>
            )}
          </ContentCard>
        </>
      )}
      <Drawer
        title={rule ? "Edit rule" : "Create rule"}
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) setEdit(false);
        }}
      >
        {editing && (
          <RecordForm
            key={rule?.id ?? "new"}
            fields={[
              { key: "name", label: "Rule name", required: true },
              {
                key: "trigger",
                label: "Trigger",
                type: "select",
                options: options([
                  "order-created",
                  "order-status-changed",
                  "payment-completed",
                  "customer-registered",
                  "stock-low",
                  "return-requested",
                ]),
                required: true,
              },
              {
                key: "condition",
                label: "Condition (optional)",
                type: "json",
                help: 'Use null or an object with field, operator, and value. Example: {"field":"amount","operator":"at-least","value":250000}.',
              },
              {
                key: "type",
                label: "Action",
                type: "select",
                options: options([
                  "notification",
                  "order-tag",
                  "customer-tag",
                  "task",
                  "review",
                  "template",
                ]),
                required: true,
              },
              { key: "message", label: "Action text", required: true },
              { key: "active", label: "Rule active", type: "boolean" },
            ]}
            initial={{
              name: rule?.name ?? "",
              trigger: rule?.trigger ?? "order-created",
              condition: rule?.condition ?? null,
              type: rule?.action.type ?? "notification",
              message: rule?.action.message ?? "",
              active: rule?.active ?? true,
            }}
            save={async ({ type, message, ...body }) => {
              await commerce(`/automation${rule ? `/${rule.id}` : ""}`, {
                method: rule ? "PUT" : "POST",
                body: { ...body, action: { type, message } },
              });
              await data.refetch();
              setEdit(false);
            }}
          />
        )}
      </Drawer>
    </PageContainer>
  );
}

export function TasksPage({
  notifications = false,
}: {
  notifications?: boolean;
}) {
  const data = useCommerce<
    {
      id: string;
      subject: string;
      kind: string;
      message: string;
      done: boolean;
    }[]
  >(notifications ? "/tasks?kind=notification" : "/tasks");
  const manage = useCan("operations.manage");
  const [error, setError] = useState("");
  return (
    <PageContainer>
      <PageHeader
        title={notifications ? "Notifications" : "Operational tasks"}
      />
      {error && <ValidationMessage>{error}</ValidationMessage>}
      {data.isPending ? (
        <LoadingState />
      ) : data.isError ? (
        <ErrorState
          title="Tasks unavailable"
          description={data.error.message}
        />
      ) : data.data.length === 0 ? (
        <EmptyState title="No tasks" />
      ) : (
        <ContentCard>
          <ul className="divide-y">
            {data.data.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div>
                  <p className="text-sm font-medium">{item.message}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.kind} · {item.subject}
                  </p>
                </div>
                {manage && !item.done ? (
                  <ConfirmDialog
                    title="Mark this task completed?"
                    trigger={<Button>Complete task</Button>}
                    onConfirm={() => {
                      void commerce(`/tasks/${item.id}`, {
                        method: "PUT",
                        body: { done: true },
                      })
                        .then(() => data.refetch())
                        .catch((error) => setError(error.message));
                    }}
                  />
                ) : (
                  <StatusBadge>{item.done ? "Completed" : "Open"}</StatusBadge>
                )}
              </li>
            ))}
          </ul>
        </ContentCard>
      )}
    </PageContainer>
  );
}
