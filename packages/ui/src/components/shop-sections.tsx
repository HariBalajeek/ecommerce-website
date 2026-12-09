import type { CSSProperties, ReactNode } from "react";
import type {
  ShopConfig,
  ShopProduct,
  ShopSection,
  ShopTaxonomy,
  ShopTheme,
} from "@ecommerce/types";

export function minorMoney(amount: number, currency = "INR") {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en", {
    style: "currency",
    currency,
  }).format(amount / 100);
}
export function themeStyle(theme?: ShopTheme) {
  if (!theme) return undefined;
  return {
    "--primary": theme.primary,
    "--secondary": theme.secondary,
    "--accent": theme.secondary,
    "--radius": `${theme.radius}px`,
    "--design-font":
      theme.typography === "serif"
        ? "Georgia, serif"
        : theme.typography === "mono"
          ? "ui-monospace, monospace"
          : "Inter, ui-sans-serif, system-ui, sans-serif",
    "--primary-foreground": contrast(theme.primary),
    "--accent-foreground": contrast(theme.secondary),
  } as CSSProperties;
}
function contrast(colour: string) {
  const parts = [1, 3, 5]
    .map((index) => Number.parseInt(colour.slice(index, index + 2), 16) / 255)
    .map((part) =>
      part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4,
    );
  const light =
    (parts[0] ?? 0) * 0.2126 +
    (parts[1] ?? 0) * 0.7152 +
    (parts[2] ?? 0) * 0.0722;
  return light > 0.179 ? "#151515" : "#ffffff";
}

export function ShopSections({
  sections,
  config,
  card,
  media,
  category,
  newsletter,
  preview = false,
  mobilePreview = false,
}: {
  sections: ShopSection[];
  config: Pick<
    ShopConfig,
    "featured" | "products" | "best" | "newest" | "categories" | "brands"
  >;
  card: (product: ShopProduct) => ReactNode;
  media: (path: string) => string;
  category: (item: ShopTaxonomy) => ReactNode;
  newsletter?: ReactNode;
  preview?: boolean;
  mobilePreview?: boolean;
}) {
  return sections
    .filter((section) => preview || section.visible)
    .map((section) => {
      const selected = section.products.length
        ? section.products.flatMap((id) => {
            const item = config.products.find((product) => product.id === id);
            return item ? [item] : [];
          })
        : section.type === "best-sellers"
          ? config.best
          : section.type === "new-arrivals"
            ? config.newest
            : config.featured;
      const categories = section.categories.length
        ? config.categories.filter((item) =>
            section.categories.includes(item.id),
          )
        : config.categories;
      const type = section.type;
      const text = (
        <div className="grid content-center gap-4">
          {section.heading &&
            (type === "hero" ? (
              <h1
                className={
                  mobilePreview
                    ? "text-3xl leading-tight font-semibold tracking-tight"
                    : "text-4xl leading-tight font-semibold tracking-tight md:text-6xl"
                }
              >
                {section.heading}
              </h1>
            ) : (
              <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
                {section.heading}
              </h2>
            ))}
          {section.description && (
            <p className="max-w-2xl text-sm leading-7 whitespace-pre-line opacity-80 md:text-base">
              {section.description}
            </p>
          )}
          {section.button && (
            <a
              className="justify-self-start rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
              href={preview ? undefined : section.button.href}
            >
              {section.button.label}
            </a>
          )}
        </div>
      );
      const grid =
        "grid gap-4 [grid-template-columns:repeat(var(--mobile-cols),minmax(0,1fr))] md:[grid-template-columns:repeat(var(--desktop-cols),minmax(0,1fr))]";
      return (
        <section
          key={section.id}
          style={
            {
              "--desktop-cols": section.columns,
              "--mobile-cols": section.mobileColumns,
              paddingBlock: section.spacing,
              backgroundColor:
                section.background ??
                (type === "hero" ? "var(--secondary)" : undefined),
              color: section.background
                ? contrast(section.background)
                : type === "hero"
                  ? "var(--accent-foreground)"
                  : undefined,
            } as CSSProperties
          }
          className={
            preview
              ? ""
              : !section.mobile && !section.desktop
                ? "hidden"
                : !section.mobile
                  ? "hidden md:block"
                  : !section.desktop
                    ? "md:hidden"
                    : ""
          }
        >
          <div
            className={`mx-auto grid w-full max-w-7xl gap-6 px-5 sm:px-8 ${!mobilePreview && (type === "hero" || type === "image-text") ? "md:grid-cols-2 md:items-center" : ""}`}
          >
            {text}
            {(type === "hero" || type === "image-text") && section.image && (
              <img
                className="aspect-[4/3] w-full rounded-lg object-cover"
                src={media(section.image)}
                alt=""
              />
            )}
            {type === "carousel" && (
              <div
                className="flex snap-x snap-mandatory gap-4 overflow-x-auto rounded-lg"
                tabIndex={0}
                aria-label="Featured images"
              >
                {section.slides.map((path, index) => (
                  <img
                    key={path + index}
                    className="aspect-[3/2] w-[85%] shrink-0 snap-start rounded-lg object-cover sm:w-[55%]"
                    src={media(path)}
                    alt={`Slide ${index + 1}`}
                    loading="lazy"
                  />
                ))}
              </div>
            )}
            {type === "categories" && (
              <div className={grid}>{categories.map(category)}</div>
            )}
            {["featured", "best-sellers", "new-arrivals"].includes(type) && (
              <div className={grid}>{selected.map(card)}</div>
            )}
            {type === "brands" && (
              <div className={grid}>
                {config.brands.map((brand) => (
                  <div
                    key={brand.id}
                    className="grid place-items-center rounded-md border bg-card p-4 text-card-foreground"
                  >
                    {brand.data.image ? (
                      <img
                        src={media(brand.data.image)}
                        className="h-12 w-auto object-contain"
                        alt={brand.name}
                      />
                    ) : (
                      brand.name
                    )}
                  </div>
                ))}
              </div>
            )}
            {["promotions", "testimonials"].includes(type) && (
              <div className={grid}>
                {section.items.map((item, index) => (
                  <div
                    key={index}
                    className="rounded-lg border bg-card p-5 text-card-foreground"
                  >
                    <h3 className="font-semibold">{item.title}</h3>
                    <p className="mt-2 text-sm whitespace-pre-line text-muted-foreground">
                      {item.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
            {type === "faq" && (
              <div className="grid divide-y rounded-lg border px-4">
                {section.items.map((item, index) => (
                  <details key={index} className="py-3">
                    <summary className="cursor-pointer font-medium">
                      {item.title}
                    </summary>
                    <p className="pt-2 text-sm whitespace-pre-line">
                      {item.text}
                    </p>
                  </details>
                ))}
              </div>
            )}
            {type === "newsletter" && newsletter}
          </div>
        </section>
      );
    });
}
