import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  GripVertical,
  Monitor,
  Plus,
  Smartphone,
  Trash2,
} from "lucide-react";
import type {
  PageResult,
  SectionType,
  ShopConfig,
  ShopProduct,
  ShopSection,
  ShopTaxonomy,
  ShopTheme,
} from "@ecommerce/types";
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
import { ConfirmDialog } from "@ecommerce/ui/components/overlays";
import {
  CheckboxField,
  InputField,
  MultiSelectField,
  SelectField,
  TextareaField,
  ValidationMessage,
} from "@ecommerce/ui/components/fields";
import {
  minorMoney,
  ShopSections,
  themeStyle,
} from "@ecommerce/ui/components/shop-sections";
import { useCan } from "../../auth/context";
import {
  assetUrl,
  commerce,
  itemOptions,
  useCommerce,
  useTaxonomy,
  withNone,
} from "./shared";

const labels: Record<SectionType, string> = {
  hero: "Hero banner",
  carousel: "Image carousel",
  categories: "Category grid",
  featured: "Featured products",
  "best-sellers": "Best sellers",
  "new-arrivals": "New arrivals",
  promotions: "Promotional cards",
  "image-text": "Image and text",
  testimonials: "Testimonials",
  brands: "Brand logos",
  newsletter: "Newsletter",
  faq: "FAQ",
  "rich-text": "Rich text",
};
const types = Object.entries(labels).map(([value, label]) => ({
  value,
  label,
}));
function createSection(type: SectionType): ShopSection {
  return {
    id: crypto.randomUUID(),
    type,
    heading: labels[type],
    description: "",
    visible: true,
    desktop: true,
    mobile: true,
    image: null,
    slides: [],
    button: null,
    products: [],
    categories: [],
    columns: 3,
    mobileColumns: 1,
    background: null,
    spacing: 36,
    items: [],
  };
}
interface BuilderRecord {
  draft: ShopSection[];
  published: ShopSection[];
  revision: number;
  draftVersion: number;
  versions: { id: string; revision: number; createdAt: string }[];
}
interface PreviewData {
  theme?: ShopTheme;
  products: ShopProduct[];
  categories: ShopTaxonomy[];
  brands: ShopTaxonomy[];
}
const selectedValues = (event: React.ChangeEvent<HTMLSelectElement>) =>
  Array.from(event.target.selectedOptions, (option) => option.value);

function Inspector({
  section,
  change,
  categories,
  products,
  media,
  disabled,
}: {
  section: ShopSection;
  change: (value: Partial<ShopSection>) => void;
  categories: ShopTaxonomy[];
  products: ShopProduct[];
  media: { name: string; url: string }[];
  disabled: boolean;
}) {
  const type = section.type;
  const images = media.map((item) => ({ label: item.name, value: item.url }));
  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-3">
      <InputField
        label="Heading"
        maxLength={160}
        value={section.heading}
        onChange={(event) => change({ heading: event.target.value })}
      />
      <TextareaField
        label="Description"
        rows={3}
        value={section.description}
        onChange={(event) => change({ description: event.target.value })}
      />
      <div className="grid gap-1">
        <CheckboxField
          label="Show section"
          checked={section.visible}
          onChange={(event) => change({ visible: event.target.checked })}
        />
        <CheckboxField
          label="Desktop visibility"
          checked={section.desktop}
          onChange={(event) => change({ desktop: event.target.checked })}
        />
        <CheckboxField
          label="Mobile visibility"
          checked={section.mobile}
          onChange={(event) => change({ mobile: event.target.checked })}
        />
      </div>
      {["hero", "image-text"].includes(type) && (
        <SelectField
          label="Section image"
          value={section.image ?? ""}
          options={withNone(images)}
          onChange={(event) => change({ image: event.target.value || null })}
        />
      )}
      {type === "carousel" && (
        <MultiSelectField
          label="Carousel images"
          value={section.slides}
          options={images}
          onChange={(event) => change({ slides: selectedValues(event) })}
        />
      )}
      {type === "categories" && (
        <MultiSelectField
          label="Selected categories"
          options={itemOptions(categories)}
          value={section.categories}
          onChange={(event) => change({ categories: selectedValues(event) })}
        />
      )}
      {["featured", "best-sellers", "new-arrivals"].includes(type) && (
        <MultiSelectField
          label="Selected products"
          options={products.map((item) => ({
            label: item.name,
            value: item.id,
          }))}
          value={section.products}
          onChange={(event) => change({ products: selectedValues(event) })}
        />
      )}
      <div className="grid grid-cols-2 gap-2">
        <InputField
          label="Desktop columns"
          type="number"
          min={1}
          max={6}
          value={section.columns}
          onChange={(event) => change({ columns: Number(event.target.value) })}
        />
        <InputField
          label="Mobile columns"
          type="number"
          min={1}
          max={3}
          value={section.mobileColumns}
          onChange={(event) =>
            change({ mobileColumns: Number(event.target.value) })
          }
        />
      </div>
      <InputField
        label="Vertical spacing (px)"
        type="number"
        min={8}
        max={100}
        value={section.spacing}
        onChange={(event) => change({ spacing: Number(event.target.value) })}
      />
      <div className="flex items-end gap-2">
        <InputField
          label="Custom background"
          type="color"
          value={section.background ?? "#ffffff"}
          onChange={(event) => change({ background: event.target.value })}
        />
        {section.background && (
          <Button onClick={() => change({ background: null })}>Clear</Button>
        )}
      </div>
      <InputField
        label="Button label"
        value={section.button?.label ?? ""}
        onChange={(event) =>
          change({
            button: event.target.value
              ? {
                  label: event.target.value,
                  href: section.button?.href || "/catalogue",
                }
              : null,
          })
        }
      />
      {section.button && (
        <InputField
          label="Button link"
          value={section.button.href}
          onChange={(event) =>
            change({
              button: {
                label: section.button?.label ?? "",
                href: event.target.value,
              },
            })
          }
        />
      )}
      {["promotions", "testimonials", "faq"].includes(type) && (
        <div className="grid gap-2">
          {section.items.map((item, index) => (
            <div key={index} className="grid gap-2 rounded-md border p-2">
              <InputField
                label={`Item ${index + 1} title`}
                value={item.title}
                onChange={(event) =>
                  change({
                    items: section.items.map((item, i) =>
                      i === index
                        ? { ...item, title: event.target.value }
                        : item,
                    ),
                  })
                }
              />
              <TextareaField
                label={`Item ${index + 1} text`}
                value={item.text}
                onChange={(event) =>
                  change({
                    items: section.items.map((item, i) =>
                      i === index
                        ? { ...item, text: event.target.value }
                        : item,
                    ),
                  })
                }
              />
              <Button
                onClick={() =>
                  change({ items: section.items.filter((_, i) => i !== index) })
                }
              >
                Remove item
              </Button>
            </div>
          ))}
          <Button
            disabled={section.items.length >= 20}
            onClick={() =>
              change({
                items: [...section.items, { title: "New item", text: "" }],
              })
            }
          >
            Add item
          </Button>
        </div>
      )}
    </fieldset>
  );
}

function Workspace({
  record,
  preview,
  media,
  refresh,
}: {
  record: BuilderRecord;
  preview: PreviewData;
  media: { name: string; url: string }[];
  refresh: () => void;
}) {
  const edit = useCan("storefront.update"),
    publish = useCan("storefront.publish");
  const [sections, setSections] = useState(record.draft);
  const [version, setVersion] = useState(record.draftVersion);
  const [requested, setRequested] = useState<SectionType>("hero");
  const [selected, setSelected] = useState(record.draft[0]?.id ?? "");
  const [mobile, setMobile] = useState(false);
  const [busy, setBusy] = useState(false),
    [dirty, setDirty] = useState(false);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const current = sections.find((item) => item.id === selected);
  const [restoreVersion, setRestore] = useState("");
  function change(data: ShopSection[]) {
    setSections(data);
    setDirty(true);
    setNotice("");
  }
  function move(id: string, index: number) {
    const moving = sections.find((item) => item.id === id);
    if (!moving || index < 0 || index >= sections.length) return;
    const next = sections.filter((item) => item.id !== id);
    next.splice(index, 0, moving);
    change(next);
  }
  function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    setNotice("");
    void action()
      .catch((error) =>
        setError(
          error instanceof Error ? error.message : "Builder operation failed.",
        ),
      )
      .finally(() => setBusy(false));
  }
  const config: Pick<
    ShopConfig,
    "featured" | "products" | "best" | "newest" | "categories" | "brands"
  > = {
    products: preview.products,
    featured: preview.products.filter((item) => item.featured),
    best: preview.products.slice(0, 8),
    newest: preview.products.slice(0, 8),
    categories: preview.categories,
    brands: preview.brands,
  };
  return (
    <PageContainer>
      <PageHeader
        title="Page builder"
        description={`Homepage · published revision ${record.revision}`}
        actions={
          <>
            {dirty && <StatusBadge tone="warning">Unsaved draft</StatusBadge>}
            {edit && (
              <Button
                disabled={busy || !dirty}
                onClick={() =>
                  run(async () => {
                    const result = await commerce<{ draftVersion: number }>(
                      "/builder/draft",
                      {
                        method: "PUT",
                        body: { sections, draftVersion: version },
                      },
                    );
                    setVersion(result.draftVersion);
                    setDirty(false);
                    setNotice("Draft saved.");
                    refresh();
                  })
                }
              >
                Save draft
              </Button>
            )}
            {publish && (
              <ConfirmDialog
                title="Publish homepage?"
                description="The saved draft will become visible to shoppers."
                trigger={
                  <Button
                    className={primaryClass}
                    disabled={busy || dirty || !version}
                  >
                    Publish
                  </Button>
                }
                onConfirm={() =>
                  run(async () => {
                    const result = await commerce<{ revision: number }>(
                      "/builder/publish",
                      { method: "POST", body: { draftVersion: version } },
                    );
                    setNotice(`Revision ${result.revision} published.`);
                    refresh();
                  })
                }
              />
            )}
          </>
        }
      />
      {notice && (
        <p role="status" className="text-sm text-success">
          {notice}
        </p>
      )}
      {error && <ValidationMessage>{error}</ValidationMessage>}
      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_minmax(0,17rem)]">
        <ContentCard
          className="grid content-start gap-3 p-3"
          aria-label="Sections"
        >
          <h2 className="font-semibold">Sections</h2>
          <ol className="grid gap-2">
            {sections.map((item, index) => (
              <li
                key={item.id}
                draggable={edit && !busy}
                onDragStart={(event) =>
                  event.dataTransfer.setData("text/plain", item.id)
                }
                onDragOver={(event) => {
                  if (edit) event.preventDefault();
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (edit && !busy)
                    move(event.dataTransfer.getData("text/plain"), index);
                }}
                className={`grid min-w-0 gap-1 rounded-md border p-2 ${item.id === selected ? "border-primary bg-accent/50" : ""}`}
              >
                <button
                  type="button"
                  aria-pressed={selected === item.id}
                  onClick={() => setSelected(item.id)}
                  className="flex items-start gap-1.5 rounded text-left text-sm"
                >
                  <GripVertical
                    size={14}
                    className="shrink-0 text-muted-foreground"
                  />
                  <span className="min-w-0 break-words">
                    {item.heading || labels[item.type]}
                  </span>
                </button>
                {!item.visible && (
                  <span className="pl-5 text-xs text-muted-foreground">
                    Hidden
                  </span>
                )}
                {edit && (
                  <div className="flex flex-wrap gap-1">
                    <Button
                      className="size-7 p-0"
                      aria-label={`Move ${item.heading} up`}
                      disabled={index === 0 || busy}
                      onClick={() => move(item.id, index - 1)}
                    >
                      <ArrowUp size={13} />
                    </Button>
                    <Button
                      className="size-7 p-0"
                      aria-label={`Move ${item.heading} down`}
                      disabled={index === sections.length - 1 || busy}
                      onClick={() => move(item.id, index + 1)}
                    >
                      <ArrowDown size={13} />
                    </Button>
                    <Button
                      className="size-7 p-0"
                      aria-label={`Duplicate ${item.heading}`}
                      disabled={sections.length >= 40 || busy}
                      onClick={() => {
                        const copy = {
                          ...structuredClone(item),
                          id: crypto.randomUUID(),
                        };
                        const next = [...sections];
                        next.splice(index + 1, 0, copy);
                        change(next);
                        setSelected(copy.id);
                      }}
                    >
                      <Copy size={13} />
                    </Button>
                    <Button
                      className="size-7 p-0"
                      aria-label={`Remove ${item.heading}`}
                      disabled={busy}
                      onClick={() => {
                        change(
                          sections.filter((section) => section.id !== item.id),
                        );
                        if (selected === item.id) setSelected("");
                      }}
                    >
                      <Trash2 size={13} />
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ol>
          {edit && (
            <>
              <SelectField
                label="Section type"
                value={requested}
                options={types}
                onChange={(event) =>
                  setRequested(event.target.value as SectionType)
                }
              />
              <Button
                disabled={sections.length >= 40 || busy}
                onClick={() => {
                  const next = createSection(requested);
                  change([...sections, next]);
                  setSelected(next.id);
                }}
              >
                <Plus size={15} />
                Add section
              </Button>
            </>
          )}
          {edit && !!record.versions.length && (
            <div className="grid gap-2 border-t pt-3">
              <SelectField
                label="Published versions"
                options={withNone(
                  record.versions.map((item) => ({
                    label: `Revision ${item.revision}`,
                    value: String(item.revision),
                  })),
                )}
                value={restoreVersion}
                onChange={(event) => setRestore(event.target.value)}
              />
              <ConfirmDialog
                title="Load this version into the draft?"
                description="The current draft will be replaced. The published homepage remains unchanged."
                trigger={
                  <Button disabled={!restoreVersion || busy}>
                    Restore as draft
                  </Button>
                }
                onConfirm={() =>
                  run(async () => {
                    const result = await commerce<{
                      draft: ShopSection[];
                      draftVersion: number;
                    }>("/builder/restore", {
                      method: "POST",
                      body: {
                        revision: Number(restoreVersion),
                        draftVersion: version,
                      },
                    });
                    setSections(result.draft);
                    setVersion(result.draftVersion);
                    setDirty(false);
                    setSelected(result.draft[0]?.id ?? "");
                    setNotice("Version restored to draft.");
                    refresh();
                  })
                }
              />
            </div>
          )}
        </ContentCard>
        <ContentCard className="min-w-0 p-3" aria-label="Storefront preview">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Live preview</h2>
            <div className="flex gap-1">
              <Button
                aria-pressed={!mobile}
                aria-label="Desktop preview"
                onClick={() => setMobile(false)}
              >
                <Monitor size={16} />
              </Button>
              <Button
                aria-pressed={mobile}
                aria-label="Mobile preview"
                onClick={() => setMobile(true)}
              >
                <Smartphone size={16} />
              </Button>
            </div>
          </div>
          <div
            className={`mx-auto min-w-0 overflow-hidden rounded-lg border bg-background font-sans ${mobile ? "max-w-[390px]" : ""}`}
            style={themeStyle(preview.theme)}
          >
            {sections.length ? (
              <ShopSections
                sections={sections
                  .filter((item) => (mobile ? item.mobile : item.desktop))
                  .map((item) =>
                    mobile ? { ...item, columns: item.mobileColumns } : item,
                  )}
                config={config}
                media={assetUrl}
                preview
                mobilePreview={mobile}
                card={(item) => (
                  <div
                    key={item.id}
                    className="min-w-0 overflow-hidden rounded-md border bg-card p-2 text-xs text-card-foreground"
                  >
                    {item.images[0] && (
                      <img
                        src={assetUrl(item.images[0])}
                        className="mb-2 aspect-square w-full rounded-md object-cover"
                        alt=""
                      />
                    )}
                    <p className="break-words font-medium">{item.name}</p>
                    <p>{minorMoney(item.salePrice ?? item.price)}</p>
                  </div>
                )}
                category={(item) => (
                  <div
                    key={item.id}
                    className="rounded-md border bg-card p-2 text-xs text-card-foreground"
                  >
                    {item.name}
                  </div>
                )}
                newsletter={
                  <p className="rounded-md border bg-card p-3 text-sm text-card-foreground">
                    Newsletter sign-up
                  </p>
                }
              />
            ) : (
              <EmptyState
                title="Start with a section"
                description="Add a section to see your homepage preview."
              />
            )}
          </div>
        </ContentCard>
        <ContentCard className="p-3" aria-label="Section settings">
          <h2 className="mb-3 font-semibold">Section settings</h2>
          {current ? (
            <Inspector
              section={current}
              disabled={!edit || busy}
              products={preview.products}
              categories={preview.categories}
              media={media}
              change={(value) =>
                change(
                  sections.map((item) =>
                    item.id === selected ? { ...item, ...value } : item,
                  ),
                )
              }
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              Select a section to edit its content and layout.
            </p>
          )}
        </ContentCard>
      </div>
    </PageContainer>
  );
}
export function BuilderPage() {
  const data = useCommerce<BuilderRecord>("/builder");
  const theme = useCommerce<{ theme: ShopTheme }>("/branding");
  const products = useCommerce<PageResult<ShopProduct>>(
    "/products?pageSize=100",
  );
  const categories = useTaxonomy("categories"),
    brands = useTaxonomy("brands");
  const media = useCommerce<
    PageResult<{ id: string; name: string; url: string }>
  >("/media?pageSize=100");
  return data.isPending ? (
    <PageContainer>
      <LoadingState label="Loading the page builder…" />
    </PageContainer>
  ) : data.isError ? (
    <PageContainer>
      <ErrorState
        title="Page builder unavailable"
        description={data.error.message}
        action={<Button onClick={() => void data.refetch()}>Retry</Button>}
      />
    </PageContainer>
  ) : (
    <Workspace
      record={data.data}
      preview={{
        theme: theme.data?.theme,
        products: products.data?.items ?? [],
        categories: categories.data?.items ?? [],
        brands: brands.data?.items ?? [],
      }}
      media={media.data?.items ?? []}
      refresh={() => void data.refetch()}
    />
  );
}
