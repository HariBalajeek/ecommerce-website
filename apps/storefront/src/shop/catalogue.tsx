import { useQuery } from "@tanstack/react-query";
import { Heart, Images, Package, ShoppingBag } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import type { PageResult, ShopProduct, ShopTaxonomy } from "@ecommerce/types";
import {
  Button,
  ContentCard,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  buttonClass,
  primaryClass,
} from "@ecommerce/ui/components/page";
import {
  InputField,
  SearchInput,
  SelectField,
  TextareaField,
  ValidationMessage,
} from "@ecommerce/ui/components/fields";
import { minorMoney } from "@ecommerce/ui/components/shop-sections";
import { mediaUrl, shop } from "./client";
import { useShop } from "./state";

export function ShopPage({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-7 px-5 py-9 sm:px-8 md:py-12">
      <PageHeader title={title} description={description} />
      {children}
    </div>
  );
}

export function ProductImage({
  source,
  alt = "",
  className = "",
}: {
  source?: string | null;
  alt?: string;
  className?: string;
}) {
  return source ? (
    <img
      src={mediaUrl(source)}
      alt={alt}
      className={className}
      loading="lazy"
    />
  ) : (
    <div
      className={`grid place-items-center bg-secondary text-accent-foreground ${className}`}
    >
      <Images aria-hidden="true" size={36} strokeWidth={1} />
    </div>
  );
}
export function ProductCard({ product }: { product: ShopProduct }) {
  const { config, wish, toggleWish } = useShop();
  const wished = wish.some((item) => item.id === product.id);
  const price = product.salePrice ?? product.price;
  return (
    <article
      className={`group min-w-0 overflow-hidden rounded-lg ${config?.theme.card === "soft" ? "bg-secondary/45" : "border bg-card"}`}
    >
      <div className="relative">
        <Link to={`/products/${product.slug}`} aria-label={product.name}>
          <ProductImage
            source={product.images[0]}
            className="aspect-square w-full object-cover"
          />
        </Link>
        <Button
          aria-label={
            wished
              ? `Remove ${product.name} from wishlist`
              : `Save ${product.name} to wishlist`
          }
          aria-pressed={wished}
          className="absolute top-2 right-2 size-9 rounded-full p-0"
          onClick={() => toggleWish(product)}
        >
          <Heart size={16} fill={wished ? "currentColor" : "none"} />
        </Button>
      </div>
      <div className="grid gap-1.5 p-3 sm:p-4">
        <Link
          className="line-clamp-2 font-semibold hover:text-primary"
          to={`/products/${product.slug}`}
        >
          {product.name}
        </Link>
        <div className="flex flex-wrap gap-2 text-sm">
          <span>
            {product.type === "variable" ? "From " : ""}
            {minorMoney(price, config?.currency)}
          </span>
          {product.salePrice !== null && (
            <s className="text-muted-foreground">
              {minorMoney(product.price, config?.currency)}
            </s>
          )}
        </div>
        {product.available === 0 && !config?.allowBackorder && (
          <span className="text-xs text-muted-foreground">Out of stock</span>
        )}
      </div>
    </article>
  );
}

export function CategoryCard({ item }: { item: ShopTaxonomy }) {
  return (
    <Link
      className="group overflow-hidden rounded-lg border bg-card text-card-foreground hover:border-primary"
      to={`/categories/${item.slug}`}
    >
      <ProductImage
        source={item.data.image}
        className="aspect-[16/10] w-full object-cover"
      />
      <div className="p-4">
        <p className="font-semibold">{item.name}</p>
        {item.data.description && (
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
            {item.data.description}
          </p>
        )}
      </div>
    </Link>
  );
}
export function ProductGrid({ items }: { items: ShopProduct[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-5 xl:grid-cols-4">
      {items.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

export function Catalogue({ kind }: { kind?: "categories" | "collections" }) {
  const { slug } = useParams();
  const { config } = useShop();
  const [search, update] = useSearchParams();
  const taxonomy = useQuery({
    queryKey: ["shop-category", kind, slug],
    enabled: Boolean(kind && slug),
    queryFn: ({ signal }) =>
      shop<ShopTaxonomy>(`/content/${kind}/${slug}`, { signal }),
  });
  const page = Math.max(1, Number(search.get("page")) || 1);
  const q = search.get("search") ?? "";
  const [sort = "createdAt", direction = "desc"] = (
    search.get("sort") ?? "createdAt:desc"
  ).split(":");
  const params = new URLSearchParams({
    page: String(page),
    pageSize: "16",
    search: q,
    sort,
    direction,
  });
  if (taxonomy.data)
    params.set(
      kind === "categories" ? "category" : "collection",
      taxonomy.data.id,
    );
  const brand = search.get("brand"),
    limit = search.get("max");
  if (brand) params.set("brand", brand);
  if (limit && Number.isFinite(Number(limit)))
    params.set("max", String(Math.round(Number(limit) * 100)));
  const products = useQuery({
    queryKey: ["catalogue", params.toString()],
    enabled: !kind || Boolean(taxonomy.data),
    queryFn: ({ signal }) =>
      shop<PageResult<ShopProduct>>(`/products?${params}`, { signal }),
  });
  function change(key: string, value: string) {
    update((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== "page") next.delete("page");
      return next;
    });
  }
  return (
    <ShopPage
      title={taxonomy.data?.name ?? "Shop all products"}
      description={taxonomy.data?.data.description}
    >
      <form
        className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4"
        key={`${q}:${limit}`}
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          update((current) => {
            const next = new URLSearchParams(current);
            next.delete("page");
            for (const key of ["search", "max"]) {
              const value = String(data.get(key) ?? "");
              if (value) next.set(key, value);
              else next.delete(key);
            }
            return next;
          });
        }}
      >
        <SearchInput
          name="search"
          label="Search products"
          placeholder="Search products"
          defaultValue={q}
        />
        <InputField
          name="max"
          label="Maximum price"
          type="number"
          min={0}
          step="0.01"
          defaultValue={limit ?? ""}
        />
        <SelectField
          label="Brand"
          value={brand ?? ""}
          options={[
            { label: "All brands", value: "" },
            ...(config?.brands ?? []).map((item) => ({
              label: item.name,
              value: item.id,
            })),
          ]}
          onChange={(event) => change("brand", event.target.value)}
        />
        <Button type="submit" className={primaryClass}>
          Apply filters
        </Button>
      </form>
      <div className="flex flex-wrap items-end justify-between gap-3 border-t pt-3">
        <span className="text-sm text-muted-foreground">
          {products.data?.total ?? 0} products
        </span>
        <SelectField
          label="Sort by"
          value={search.get("sort") ?? "createdAt:desc"}
          options={[
            { label: "Newest", value: "createdAt:desc" },
            { label: "Price: low to high", value: "price:asc" },
            { label: "Price: high to low", value: "price:desc" },
            { label: "Name A–Z", value: "name:asc" },
          ]}
          onChange={(event) => change("sort", event.target.value)}
        />
      </div>
      {taxonomy.isError || products.isError ? (
        <ErrorState
          title="Unable to load this catalogue"
          description={(taxonomy.error ?? products.error)?.message}
        />
      ) : products.isPending ? (
        <LoadingState label="Loading products…" />
      ) : !products.data.items.length ? (
        <EmptyState
          title="No matching products"
          description="Try a different search or filter."
          icon={<Package size={20} />}
        />
      ) : (
        <>
          <ProductGrid items={products.data.items} />
          <nav aria-label="Product pages" className="flex justify-center gap-2">
            <Button
              disabled={page <= 1}
              onClick={() => change("page", String(page - 1))}
            >
              Previous
            </Button>
            <Button
              disabled={page * products.data.pageSize >= products.data.total}
              onClick={() => change("page", String(page + 1))}
            >
              Next
            </Button>
          </nav>
        </>
      )}
    </ShopPage>
  );
}

type Review = { id: string; author: string; rating: number; text: string };
function ProductDetail({
  data,
  refetch,
}: {
  data: { product: ShopProduct; related: ShopProduct[]; reviews: Review[] };
  refetch: () => void;
}) {
  const { product, related, reviews } = data;
  const { config, add, comparison, toggleCompare, recent, viewed } = useShop();
  const [sku, setSku] = useState(product.variants[0]?.sku ?? product.sku);
  const [selectedImage, selectImage] = useState<string>();
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const variant = product.variants.find((item) => item.sku === sku);
  const available = variant ? variant.available : product.available;
  const price = variant?.price ?? product.salePrice ?? product.price;
  const image = selectedImage ?? variant?.image ?? product.images[0];
  const compare = comparison.some((item) => item.id === product.id);
  const canAdd =
    available === null ||
    Boolean(available && available >= quantity) ||
    config?.allowBackorder;
  useEffect(() => {
    viewed(product);
  }, [product, viewed]);
  useEffect(() => {
    const previous = document.title;
    document.title = product.seoTitle || product.name;
    return () => {
      document.title = previous;
    };
  }, [product]);
  async function saveReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    const form = new FormData(event.currentTarget);
    try {
      await shop(`/products/${product.id}/reviews`, {
        method: "POST",
        body: { rating: Number(form.get("rating")), text: form.get("text") },
      });
      setMessage("Review saved.");
      setReviewing(false);
      refetch();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Review could not be saved.",
      );
    } finally {
      setSubmitting(false);
    }
  }
  return (
    <ShopPage title={product.name}>
      <div className="grid items-start gap-7 md:grid-cols-2">
        <section className="grid min-w-0 gap-3" aria-label="Product images">
          <ProductImage
            source={image}
            alt={product.name}
            className="aspect-square w-full rounded-lg object-cover"
          />
          <div className="flex flex-wrap gap-2">
            {[
              ...new Set([
                ...product.images,
                ...(variant?.image ? [variant.image] : []),
              ]),
            ].map((item, index) => (
              <button
                type="button"
                key={item}
                className="rounded-md border"
                aria-label={`Show image ${index + 1}`}
                aria-pressed={item === image}
                onClick={() => selectImage(item)}
              >
                <ProductImage
                  source={item}
                  className="size-14 rounded-md object-cover"
                />
              </button>
            ))}
          </div>
        </section>
        <section className="grid min-w-0 gap-5">
          <p className="text-3xl font-semibold">
            {minorMoney(price, config?.currency)}
          </p>
          <p className="text-muted-foreground">{product.shortDescription}</p>
          {!!product.variants.length && (
            <SelectField
              label="Variant"
              options={product.variants.map((item) => ({
                value: item.sku,
                label: `${item.name}${item.available === 0 && !config?.allowBackorder ? " · out of stock" : ""}`,
              }))}
              value={sku}
              onChange={(event) => {
                setSku(event.target.value);
                selectImage(undefined);
                setQuantity(1);
              }}
            />
          )}
          <p className="text-sm">
            {available === null
              ? "Digital product"
              : available && available > 0
                ? `${available} in stock`
                : config?.allowBackorder
                  ? "Available on backorder"
                  : "Out of stock"}
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-24">
              <InputField
                label="Quantity"
                type="number"
                min={1}
                max={100}
                value={quantity}
                onChange={(event) =>
                  setQuantity(
                    Math.max(
                      1,
                      Math.min(
                        100,
                        Math.floor(Number(event.target.value) || 1),
                      ),
                    ),
                  )
                }
              />
            </div>
            <Button
              className={
                config?.theme.button === "outline" ? undefined : primaryClass
              }
              disabled={!canAdd}
              onClick={() => {
                add({
                  sku,
                  name: product.name,
                  slug: product.slug,
                  variant: variant?.name ?? "",
                  image: image ?? null,
                  price,
                  quantity,
                });
                setMessage("Added to cart.");
              }}
            >
              <ShoppingBag size={17} />
              Add to cart
            </Button>
            <Button
              aria-pressed={compare}
              onClick={() => toggleCompare(product)}
            >
              {compare ? "Remove from comparison" : "Compare"}
            </Button>
          </div>
          {message && (
            <p role="status" className="text-sm text-success">
              {message}{" "}
              <Link to="/cart" className="underline">
                View cart
              </Link>
            </p>
          )}
          <p className="leading-7 whitespace-pre-line">{product.description}</p>
          {Object.keys(product.attributes).length > 0 && (
            <dl className="grid grid-cols-2 gap-2 text-sm">
              {Object.entries(product.attributes).map(([key, value]) => (
                <div key={key} className="contents">
                  <dt className="text-muted-foreground capitalize">{key}</dt>
                  <dd>
                    {Array.isArray(value) ? value.join(", ") : String(value)}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      </div>
      <ContentCard className="grid gap-4">
        <h2 className="text-lg font-semibold">Customer reviews</h2>
        {!reviews.length && (
          <p className="text-sm text-muted-foreground">No reviews yet.</p>
        )}
        {reviews.map((review) => (
          <div key={review.id} className="border-b py-2">
            <p className="font-medium">
              {review.author} · {review.rating}/5
            </p>
            <p className="text-sm whitespace-pre-line">{review.text}</p>
          </div>
        ))}
        {!reviewing ? (
          <Button
            className="justify-self-start"
            onClick={() => setReviewing(true)}
          >
            Write a review
          </Button>
        ) : (
          <form onSubmit={saveReview} className="grid gap-3">
            <SelectField
              name="rating"
              label="Rating"
              options={[5, 4, 3, 2, 1].map((value) => ({
                value: String(value),
                label: String(value),
              }))}
            />
            <TextareaField
              name="text"
              label="Review"
              required
              minLength={3}
              maxLength={1500}
            />
            {error && <ValidationMessage>{error}</ValidationMessage>}
            <Button
              className="justify-self-start"
              disabled={submitting}
              type="submit"
            >
              Save review
            </Button>
          </form>
        )}
      </ContentCard>
      {related.length > 0 && (
        <section className="grid gap-3">
          <h2 className="text-xl font-semibold">Related products</h2>
          <ProductGrid items={related} />
        </section>
      )}
      {recent.some((item) => item.id !== product.id) && (
        <section className="grid gap-3">
          <h2 className="text-xl font-semibold">Recently viewed</h2>
          <ProductGrid
            items={recent.filter((item) => item.id !== product.id).slice(0, 4)}
          />
        </section>
      )}
    </ShopPage>
  );
}
export function ProductPage() {
  const { slug } = useParams();
  const result = useQuery({
    queryKey: ["shop-product", slug],
    queryFn: ({ signal }) =>
      shop<{ product: ShopProduct; related: ShopProduct[]; reviews: Review[] }>(
        `/products/${slug}`,
        { signal },
      ),
    retry: false,
  });
  return result.isPending ? (
    <LoadingState label="Loading product…" />
  ) : result.isError ? (
    <ShopPage title="Product unavailable">
      <ErrorState
        title={result.error.message}
        action={
          <Link className={buttonClass} to="/catalogue">
            Browse products
          </Link>
        }
      />
    </ShopPage>
  ) : (
    <ProductDetail
      key={result.data.product.id}
      data={result.data}
      refetch={() => void result.refetch()}
    />
  );
}
export function SavedProducts({
  comparison = false,
}: {
  comparison?: boolean;
}) {
  const { wish, comparison: compare, toggleCompare, config } = useShop();
  const items = comparison ? compare : wish;
  return (
    <ShopPage title={comparison ? "Compare products" : "Wishlist"}>
      {!items.length ? (
        <EmptyState
          title="No saved products"
          action={
            <Link className={buttonClass} to="/catalogue">
              Browse products
            </Link>
          }
        />
      ) : comparison ? (
        <div className="overflow-auto rounded-lg border">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead>
              <tr>
                <th scope="col" className="p-3">
                  Product
                </th>
                {items.map((product) => (
                  <th scope="col" className="p-3" key={product.id}>
                    <Link to={`/products/${product.slug}`}>{product.name}</Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-t">
                <th scope="row" className="p-3">
                  Price
                </th>
                {items.map((product) => (
                  <td key={product.id} className="p-3">
                    {minorMoney(
                      product.salePrice ?? product.price,
                      config?.currency,
                    )}
                  </td>
                ))}
              </tr>
              {[
                ...new Set(
                  items.flatMap((product) => Object.keys(product.attributes)),
                ),
              ].map((key) => (
                <tr className="border-t" key={key}>
                  <th scope="row" className="p-3 capitalize">
                    {key}
                  </th>
                  {items.map((product) => (
                    <td className="p-3" key={product.id}>
                      {String(product.attributes[key] ?? "—")}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-t">
                <th scope="row" className="p-3">
                  Actions
                </th>
                {items.map((product) => (
                  <td className="p-3" key={product.id}>
                    <Button onClick={() => toggleCompare(product)}>
                      Remove
                    </Button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <ProductGrid items={items} />
      )}
    </ShopPage>
  );
}
