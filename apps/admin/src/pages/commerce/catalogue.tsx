import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { useState, type FormEvent } from "react";
import type {
  PageResult,
  ShopProduct,
  ShopTaxonomy,
  ShopVariant,
} from "@ecommerce/types";
import type { ColumnDef } from "@ecommerce/ui/components/data-table";
import {
  InputField,
  MultiSelectField,
  SelectField,
  TextareaField,
  ValidationMessage,
} from "@ecommerce/ui/components/fields";
import { Drawer, NotificationToast } from "@ecommerce/ui/components/overlays";
import {
  Button,
  ContentCard,
  EmptyState,
  ErrorState,
  LoadingState,
  PageContainer,
  PageHeader,
  StatusBadge,
  primaryClass,
} from "@ecommerce/ui/components/page";
import { useCan } from "../../auth/context";
import { downloadFile } from "../../auth/client";
import {
  assetUrl,
  commerce,
  CommerceList,
  Fields,
  itemOptions,
  options,
  RecordForm,
  useCommerce,
  useTaxonomy,
  withNone,
  type Draft,
  type Field,
} from "./shared";

type Product = Omit<ShopProduct, "available"> & {
  status: string;
  cost: number;
  publishAt: string | null;
  barcode: string;
  tags: string[];
  weight: number;
  dimensions: { length: number; width: number; height: number };
  taxClass: string;
};
const defaults: Draft = {
  name: "",
  slug: "",
  sku: "",
  barcode: "",
  type: "simple",
  status: "draft",
  shortDescription: "",
  description: "",
  price: 0,
  salePrice: null,
  cost: 0,
  taxClass: "standard",
  category: null,
  brand: null,
  collections: [],
  tags: [],
  attributes: {},
  customFields: {},
  images: [],
  variants: [],
  weight: 0,
  dimensions: { length: 0, width: 0, height: 0 },
  seoTitle: "",
  seoDescription: "",
  featured: false,
  publishAt: null,
};
const columns: ColumnDef<Product>[] = [
  { accessorKey: "name", header: "Product", size: 220 },
  { accessorKey: "sku", header: "SKU", size: 135, enableSorting: false },
  { accessorKey: "type", header: "Type", size: 95, enableSorting: false },
  {
    accessorKey: "status",
    header: "Status",
    size: 110,
    enableSorting: false,
    cell: ({ row }) => (
      <StatusBadge
        tone={row.original.status === "active" ? "success" : "neutral"}
      >
        {row.original.status}
      </StatusBadge>
    ),
  },
  { accessorKey: "price", header: "Price (minor units)", size: 155 },
];
const statuses = options(["draft", "active", "archived"]);
const imageValue = (value: unknown) => (typeof value === "string" ? value : "");
const tabs = [
  "General",
  "Pricing",
  "Inventory",
  "Variants",
  "Media",
  "SEO",
  "Advanced",
] as const;
type TabName = (typeof tabs)[number];

function VariantEditor({
  seed,
  variants,
  attributes,
  change,
}: {
  seed: string;
  variants: ShopVariant[];
  attributes: ShopTaxonomy[];
  change: (value: ShopVariant[]) => void;
}) {
  const [selected, choose] = useState<Record<string, string[]>>({});
  const [error, setError] = useState("");
  const configured = attributes.filter((item) =>
    ["select", "multi-select"].includes(item.data.type ?? ""),
  );
  function generate() {
    const input = Object.entries(selected).filter(
      ([, values]) => values.length,
    );
    const count = input.reduce((size, [, values]) => size * values.length, 1);
    if (
      !input.length ||
      count > 120 ||
      !/^[A-Z0-9][A-Z0-9_.-]{0,63}$/.test(seed)
    ) {
      setError(
        "Select options and enter a base SKU. The limit is 120 combinations.",
      );
      return;
    }
    setError("");
    const combinations = input.reduce<Record<string, string>[]>(
      (previous, [key, values]) =>
        previous.flatMap((row) =>
          values.map((value) => ({ ...row, [key]: value })),
        ),
      [{}],
    );
    const used = new Set(variants.map((item) => item.sku));
    let index = 0;
    change(
      combinations.map((options) => {
        const old = variants.find(
          (item) =>
            JSON.stringify(Object.entries(item.options).sort()) ===
            JSON.stringify(Object.entries(options).sort()),
        );
        if (old) return old;
        let sku = `${seed.slice(0, 55)}-V${++index}`;
        while (used.has(sku)) sku = `${seed.slice(0, 55)}-V${++index}`;
        used.add(sku);
        return { name: Object.values(options).join(" / "), sku, options };
      }),
    );
  }
  return (
    <div className="grid gap-3">
      {configured.length ? (
        configured.map((item) => (
          <MultiSelectField
            key={item.id}
            label={item.name}
            value={selected[item.slug] ?? []}
            options={options(item.data.options ?? [])}
            onChange={(event) =>
              choose((current) => ({
                ...current,
                [item.slug]: Array.from(
                  event.target.selectedOptions,
                  (option) => option.value,
                ),
              }))
            }
          />
        ))
      ) : (
        <p className="text-sm text-muted-foreground">
          Create a select attribute and assign it to the category to generate
          variants.
        </p>
      )}
      <Button className="justify-self-start" onClick={generate}>
        Generate combinations
      </Button>
      {error && <ValidationMessage>{error}</ValidationMessage>}
      {variants.map((variant, index) => (
        <div key={index} className="grid gap-2 rounded-md border p-3">
          <p className="text-xs font-medium">
            {Object.entries(variant.options)
              .map(([key, value]) => `${key}: ${value}`)
              .join(" · ")}
          </p>
          <InputField
            label="Variant SKU"
            value={variant.sku}
            onChange={(event) =>
              change(
                variants.map((item, i) =>
                  i === index ? { ...item, sku: event.target.value } : item,
                ),
              )
            }
          />
          <InputField
            label="Variant name"
            value={variant.name}
            onChange={(event) =>
              change(
                variants.map((item, i) =>
                  i === index ? { ...item, name: event.target.value } : item,
                ),
              )
            }
          />
          <InputField
            type="number"
            label="Variant price override (minor units)"
            value={variant.price ?? ""}
            onChange={(event) =>
              change(
                variants.map((item, i) =>
                  i === index
                    ? {
                        ...item,
                        price:
                          event.target.value === ""
                            ? undefined
                            : Number(event.target.value),
                      }
                    : item,
                ),
              )
            }
          />
          <InputField
            label="Variant media path"
            value={variant.image ?? ""}
            onChange={(event) =>
              change(
                variants.map((item, i) =>
                  i === index
                    ? { ...item, image: event.target.value || undefined }
                    : item,
                ),
              )
            }
          />
          <Button
            className="justify-self-start"
            onClick={() => change(variants.filter((_, i) => i !== index))}
          >
            Remove variant
          </Button>
        </div>
      ))}
    </div>
  );
}
function ProductEditor({
  original,
  save,
}: {
  original?: Product;
  save: (value: Draft) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Draft>(() => ({
    ...defaults,
    ...Object.fromEntries(
      Object.keys(defaults)
        .filter((key) => original && key in original)
        .map((key) => [key, original?.[key as keyof Product]]),
    ),
  }));
  const [tab, setTab] = useState<TabName>("General");
  const [invalid, setInvalid] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const categories = useTaxonomy("categories"),
    brands = useTaxonomy("brands"),
    collections = useTaxonomy("collections"),
    tags = useTaxonomy("tags"),
    attributes = useTaxonomy("attributes");
  const media = useCommerce<
    PageResult<{ id: string; name: string; url: string }>
  >("/media?pageSize=100");
  const selectedCategory = categories.data?.items.find(
    (item) => item.id === draft.category,
  );
  const allowed = (attributes.data?.items ?? []).filter(
    (item) =>
      item.active &&
      (!selectedCategory?.data.attributes?.length ||
        selectedCategory.data.attributes.includes(item.id)),
  );
  const update = (key: string, value: unknown) =>
    setDraft((previous) => ({ ...previous, [key]: value }));
  const fieldMap: Record<TabName, Field[]> = {
    General: [
      { key: "name", label: "Product name", required: true },
      { key: "slug", label: "Slug", required: true },
      { key: "sku", label: "SKU", required: true },
      { key: "barcode", label: "Barcode" },
      {
        key: "type",
        label: "Product type",
        type: "select",
        options: options(["simple", "variable", "digital"]),
        required: true,
      },
      {
        key: "status",
        label: "Publication status",
        type: "select",
        options: statuses,
        required: true,
      },
      {
        key: "category",
        label: "Category",
        type: "select",
        options: withNone(itemOptions(categories.data?.items)),
      },
      {
        key: "brand",
        label: "Brand",
        type: "select",
        options: withNone(itemOptions(brands.data?.items)),
      },
      { key: "shortDescription", label: "Summary", type: "textarea" },
      { key: "description", label: "Description", type: "textarea" },
    ],
    Pricing: [
      {
        key: "price",
        label: "Regular price (minor units)",
        type: "number",
        required: true,
      },
      { key: "salePrice", label: "Sale price (minor units)", type: "number" },
      {
        key: "cost",
        label: "Unit cost (minor units)",
        type: "number",
        required: true,
      },
      { key: "taxClass", label: "Tax class key" },
    ],
    Inventory: [
      {
        key: "weight",
        label: "Weight (grams)",
        type: "number",
        required: true,
      },
      {
        key: "dimensions",
        label: "Dimensions (mm)",
        type: "json",
        help: "Keys: length, width, height.",
      },
    ],
    Variants: [],
    Media: [],
    SEO: [
      { key: "seoTitle", label: "SEO title" },
      { key: "seoDescription", label: "SEO description", type: "textarea" },
    ],
    Advanced: [
      { key: "featured", label: "Featured product", type: "boolean" },
      { key: "publishAt", label: "Publish date (UTC)", type: "datetime-local" },
      {
        key: "customFields",
        label: "Additional fields",
        type: "json",
        help: "Use lowercase keys and text, numbers, true/false or arrays of text.",
      },
    ],
  };
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await save({
        ...draft,
        variants: draft.type === "variable" ? draft.variants : [],
      });
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Product could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <nav
        aria-label="Product editor sections"
        className="flex flex-wrap gap-1 border-b pb-2"
      >
        {tabs.map((name) => (
          <Button
            key={name}
            aria-pressed={tab === name}
            className={tab === name ? primaryClass : undefined}
            onClick={() => setTab(name)}
          >
            {name}
          </Button>
        ))}
      </nav>
      <fieldset disabled={saving} className="grid min-w-0 gap-4">
        <Fields
          key={tab}
          fields={fieldMap[tab]}
          values={draft}
          update={update}
          setValid={(key, valid) =>
            setInvalid((old) => ({ ...old, [key]: !valid }))
          }
        />
        {tab === "General" && (
          <>
            {[
              ["collections", "Collections", collections.data?.items],
              ["tags", "Tags", tags.data?.items],
            ].map(([field, label, items]) => (
              <MultiSelectField
                key={String(field)}
                label={String(label)}
                options={itemOptions(items as ShopTaxonomy[])}
                value={(draft[String(field)] ?? []) as string[]}
                onChange={(event) =>
                  update(
                    String(field),
                    Array.from(
                      event.target.selectedOptions,
                      (option) => option.value,
                    ),
                  )
                }
              />
            ))}
          </>
        )}
        {tab === "Advanced" &&
          allowed.map((item) => {
            const all = draft.attributes as Draft;
            const value = all[item.slug];
            function change(value: unknown) {
              const next = { ...all };
              if (value === "" || value === null) delete next[item.slug];
              else next[item.slug] = value;
              update("attributes", next);
            }
            const type = item.data.type;
            return type === "multi-select" ? (
              <MultiSelectField
                key={item.id}
                label={item.name}
                options={options(item.data.options ?? [])}
                value={Array.isArray(value) ? (value as string[]) : []}
                onChange={(event) =>
                  change(
                    Array.from(
                      event.target.selectedOptions,
                      (option) => option.value,
                    ),
                  )
                }
              />
            ) : (
              <Fields
                key={item.id}
                fields={[
                  {
                    key: item.slug,
                    label: item.name,
                    type:
                      type === "colour"
                        ? "color"
                        : type === "number"
                          ? "number"
                          : type === "boolean"
                            ? "boolean"
                            : type === "select"
                              ? "select"
                              : "text",
                    options: withNone(options(item.data.options ?? [])),
                  },
                ]}
                values={all}
                update={(_key, value) => change(value)}
              />
            );
          })}
        {tab === "Inventory" && (
          <Link
            className="text-sm font-medium text-primary underline"
            to="/inventory"
          >
            Open warehouse inventory after saving the product
          </Link>
        )}
        {tab === "Variants" &&
          (draft.type === "variable" ? (
            <VariantEditor
              seed={String(draft.sku).toUpperCase()}
              variants={draft.variants as ShopVariant[]}
              attributes={allowed}
              change={(value) => update("variants", value)}
            />
          ) : (
            <p className="text-sm">
              Choose the variable product type to configure variants.
            </p>
          ))}
        {tab === "Media" && (
          <>
            <MultiSelectField
              label="Product images"
              value={draft.images as string[]}
              options={(media.data?.items ?? []).map((item) => ({
                value: item.url,
                label: item.name,
              }))}
              onChange={(event) =>
                update(
                  "images",
                  Array.from(
                    event.target.selectedOptions,
                    (option) => option.value,
                  ),
                )
              }
            />
            <div className="flex flex-wrap gap-2">
              {(draft.images as string[]).map((path) => (
                <img
                  key={path}
                  src={assetUrl(path)}
                  alt=""
                  className="size-16 rounded object-cover"
                />
              ))}
            </div>
            <Link
              className="text-sm text-primary underline"
              to="/media-library"
            >
              Manage media library
            </Link>
          </>
        )}
      </fieldset>
      {error && <ValidationMessage>{error}</ValidationMessage>}
      <Button
        type="submit"
        className={primaryClass + " justify-self-start"}
        disabled={saving || Object.values(invalid).some(Boolean)}
      >
        {saving ? "Saving…" : "Save product"}
      </Button>
    </form>
  );
}

export function ProductsPage() {
  const query = useQueryClient();
  const create = useCan("products.create"),
    edit = useCan("products.update"),
    exportAllowed = useCan("products.export", "products.read");
  const [editor, setEditor] = useState<false | Product | true>(false);
  const [importing, setImporting] = useState(false);
  const [csv, setCsv] = useState("");
  const [notice, setNotice] = useState("");
  const [status, setStatus] = useState("");
  const refresh = () => query.invalidateQueries({ queryKey: ["commerce"] });
  async function action(run: () => Promise<unknown>, message: string) {
    try {
      await run();
      await refresh();
      setNotice(message);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Action failed.");
    }
  }
  return (
    <>
      <CommerceList<Product>
        title="Products"
        path="/products"
        columns={columns}
        filter={status ? `status=${status}` : ""}
        selectable={edit}
        tools={
          <SelectField
            label="Publication status"
            options={[{ label: "All statuses", value: "" }, ...statuses]}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          />
        }
        actions={
          <>
            {create && (
              <>
                <Button onClick={() => setImporting(true)}>Import CSV</Button>
                <Button
                  className={primaryClass}
                  onClick={() => setEditor(true)}
                >
                  Create product
                </Button>
              </>
            )}
            {exportAllowed && (
              <Button
                onClick={() =>
                  void action(
                    () =>
                      downloadFile("/commerce/products/export", "products.csv"),
                    "Export downloaded.",
                  )
                }
              >
                Export CSV
              </Button>
            )}
          </>
        }
        rowActions={
          edit || create
            ? (product) => [
                ...(edit
                  ? [{ label: "Edit product", run: () => setEditor(product) }]
                  : []),
                ...(create
                  ? [
                      {
                        label: "Duplicate product",
                        run: () =>
                          void action(
                            () =>
                              commerce(`/products/${product.id}/duplicate`, {
                                method: "POST",
                              }),
                            "Draft copy created.",
                          ),
                      },
                    ]
                  : []),
              ]
            : undefined
        }
        bulkActions={(ids, clear) => (
          <>
            <Button
              onClick={() =>
                void action(async () => {
                  await commerce("/products/bulk", {
                    method: "POST",
                    body: { ids, status: "active" },
                  });
                  clear();
                }, "Products activated.")
              }
            >
              Activate selected
            </Button>
            <Button
              onClick={() =>
                void action(async () => {
                  await commerce("/products/bulk", {
                    method: "POST",
                    body: { ids, status: "archived" },
                  });
                  clear();
                }, "Products archived.")
              }
            >
              Archive selected
            </Button>
          </>
        )}
      />
      <Drawer
        title={editor === true ? "Create product" : "Edit product"}
        open={Boolean(editor)}
        onOpenChange={(open) => {
          if (!open) setEditor(false);
        }}
      >
        {editor && (
          <ProductEditor
            key={editor === true ? "new" : editor.id}
            original={editor === true ? undefined : editor}
            save={async (value) => {
              await commerce(
                editor === true ? "/products" : `/products/${editor.id}`,
                { method: editor === true ? "POST" : "PUT", body: value },
              );
              await refresh();
              setEditor(false);
              setNotice("Product saved.");
            }}
          />
        )}
      </Drawer>
      <Drawer
        title="Import products"
        description="Import up to 100 simple products. Prices use minor units."
        open={importing}
        onOpenChange={setImporting}
      >
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void action(async () => {
              await commerce("/products/import", {
                method: "POST",
                body: { csv },
              });
              setImporting(false);
              setCsv("");
            }, "Products imported.");
          }}
        >
          <TextareaField
            label="CSV data"
            placeholder="name,slug,sku,price,status"
            rows={10}
            value={csv}
            onChange={(event) => setCsv(event.target.value)}
            required
          />
          <Button className={primaryClass} type="submit">
            Import products
          </Button>
        </form>
      </Drawer>
      {notice && (
        <NotificationToast message={notice} onDismiss={() => setNotice("")} />
      )}
    </>
  );
}

const titles: Record<string, string> = {
  categories: "Categories",
  brands: "Brands",
  collections: "Collections",
  tags: "Tags",
  attributes: "Product attributes",
  warehouses: "Warehouses",
  suppliers: "Suppliers",
  pages: "Pages",
  blog: "Blog posts",
  "blog-categories": "Blog categories",
};
const taxonomyColumns: ColumnDef<ShopTaxonomy>[] = [
  { accessorKey: "name", header: "Name", size: 220, enableSorting: false },
  { accessorKey: "slug", header: "Slug", size: 180, enableSorting: false },
  {
    accessorKey: "active",
    header: "Status",
    size: 115,
    enableSorting: false,
    cell: ({ row }) => (
      <StatusBadge tone={row.original.active ? "success" : "neutral"}>
        {row.original.active ? "Active" : "Hidden"}
      </StatusBadge>
    ),
  },
];
export function TaxonomyPage({ kind }: { kind: string }) {
  const authGroup =
    kind === "warehouses"
      ? "inventory.manage"
      : kind === "suppliers"
        ? "operations.manage"
        : ["pages", "blog", "blog-categories"].includes(kind)
          ? "storefront.update"
          : "products.update";
  const mayEdit = useCan(authGroup),
    mayCreate = useCan(
      authGroup === "products.update" ? "products.create" : authGroup,
    );
  const query = useQueryClient();
  const [editor, setEditor] = useState<ShopTaxonomy | boolean>(false);
  const categories = useCommerce<PageResult<ShopTaxonomy>>(
    kind === "categories" ? "/taxonomy/categories?pageSize=100" : undefined,
  );
  const blogCategories = useCommerce<PageResult<ShopTaxonomy>>(
    kind === "blog" ? "/taxonomy/blog-categories?pageSize=100" : undefined,
  );
  const current = typeof editor === "object" ? editor : undefined;
  const fields: Field[] = [
    { key: "name", label: "Name", required: true },
    { key: "slug", label: "Slug", required: true },
    { key: "active", label: "Active / published", type: "boolean" },
    { key: "description", label: "Description", type: "textarea" },
  ];
  const initial: Draft = { name: "", slug: "", active: true, description: "" };
  if (["categories", "brands", "collections", "blog"].includes(kind)) {
    fields.push({
      key: "image",
      label: "Media path (clear with null)",
      type: "json",
    });
    initial.image = null;
  }
  if (kind === "categories") {
    fields.push(
      {
        key: "parent",
        label: "Parent category",
        type: "select",
        options: withNone(
          itemOptions(
            categories.data?.items.filter((item) => item.id !== current?.id),
          ),
        ),
      },
      {
        key: "attributes",
        label: "Assigned attribute IDs",
        type: "json",
        help: "Enter a JSON array of IDs from the Product attributes table.",
      },
    );
    initial.parent = null;
    initial.attributes = [];
  }
  if (kind === "attributes") {
    fields.push(
      {
        key: "type",
        label: "Attribute type",
        type: "select",
        options: options([
          "text",
          "number",
          "select",
          "multi-select",
          "boolean",
          "colour",
        ]),
        required: true,
      },
      {
        key: "options",
        label: "Selection options",
        type: "json",
        help: "Use a JSON array of option labels.",
      },
    );
    initial.type = "text";
    initial.options = [];
  }
  if (kind === "warehouses") {
    fields.push({
      key: "address",
      label: "Warehouse address",
      type: "textarea",
    });
    initial.address = "";
  }
  if (kind === "suppliers") {
    fields.push(
      { key: "email", label: "Supplier email" },
      { key: "phone", label: "Phone" },
    );
    initial.email = "";
    initial.phone = "";
  }
  if (["pages", "blog"].includes(kind)) {
    fields.push(
      { key: "content", label: "Body text", type: "textarea" },
      { key: "seoTitle", label: "SEO title" },
      { key: "seoDescription", label: "SEO description", type: "textarea" },
    );
    Object.assign(initial, { content: "", seoTitle: "", seoDescription: "" });
  }
  if (kind === "blog") {
    fields.push({
      key: "category",
      label: "Blog category",
      type: "select",
      options: withNone(itemOptions(blogCategories.data?.items)),
    });
    initial.category = null;
  }
  return (
    <>
      <CommerceList
        title={titles[kind] ?? kind}
        path={`/taxonomy/${kind}`}
        columns={
          kind === "attributes"
            ? [
                ...taxonomyColumns,
                {
                  accessorKey: "id",
                  header: "Attribute ID",
                  enableSorting: false,
                  size: 220,
                },
              ]
            : taxonomyColumns
        }
        actions={
          mayCreate && (
            <Button className={primaryClass} onClick={() => setEditor(true)}>
              Create record
            </Button>
          )
        }
        rowActions={
          mayEdit
            ? (row) => [{ label: "Edit record", run: () => setEditor(row) }]
            : undefined
        }
      />
      <Drawer
        title={current ? "Edit record" : "Create record"}
        open={Boolean(editor)}
        onOpenChange={(open) => {
          if (!open) setEditor(false);
        }}
      >
        {editor && (
          <RecordForm
            key={current?.id ?? "new"}
            fields={fields}
            initial={{ ...initial, ...current?.data }}
            save={async (value) => {
              await commerce(
                `/taxonomy/${kind}${current ? `/${current.id}` : ""}`,
                { method: current ? "PUT" : "POST", body: value },
              );
              await query.invalidateQueries({ queryKey: ["commerce"] });
              setEditor(false);
            }}
          />
        )}
      </Drawer>
    </>
  );
}
export function MediaPage() {
  const query = useQueryClient();
  const data = useCommerce<
    PageResult<{
      id: string;
      name: string;
      url: string;
      mime: string;
      size: number;
    }>
  >("/media?pageSize=100");
  const mayUpload = useCan("storefront.update");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function upload(file: File) {
    setError("");
    setBusy(true);
    try {
      if (file.size > 2_000_000) throw new Error("Choose a file up to 2 MB.");
      const reader = new FileReader();
      const content = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      await commerce("/media", {
        method: "POST",
        body: { name: file.name, data: content.split(",")[1] },
      });
      await query.invalidateQueries({ queryKey: ["commerce"] });
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not upload image.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <PageContainer>
      <PageHeader
        title="Media library"
        description="Upload reusable PNG, JPEG or WebP images."
      />
      {mayUpload && (
        <ContentCard>
          <InputField
            label="Upload image"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file);
            }}
          />
        </ContentCard>
      )}
      {error && <ValidationMessage>{error}</ValidationMessage>}
      {data.isPending ? (
        <LoadingState />
      ) : data.isError ? (
        <ErrorState
          title="Unable to load media"
          description={data.error.message}
        />
      ) : !data.data.items.length ? (
        <EmptyState title="No images uploaded" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {data.data.items.map((item) => (
            <ContentCard key={item.id} className="grid gap-2">
              <img
                src={assetUrl(item.url)}
                alt=""
                className="aspect-square w-full rounded-md object-cover"
              />
              <p className="truncate text-sm font-medium">{item.name}</p>
              <InputField
                label="Media path"
                value={imageValue(item.url)}
                readOnly
              />
            </ContentCard>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
