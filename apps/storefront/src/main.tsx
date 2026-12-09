import { StrictMode, useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  Outlet,
  Route,
  Routes,
  useNavigate,
  useParams,
} from "react-router";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { Heart, Layers3, ShoppingBag, UserRound } from "lucide-react";
import type { PageResult, ShopProduct, ShopTaxonomy } from "@ecommerce/types";
import {
  Button,
  ContentCard,
  EmptyState,
  ErrorState,
  LoadingState,
  buttonClass,
  primaryClass,
} from "@ecommerce/ui/components/page";
import {
  InputField,
  SearchInput,
  ValidationMessage,
} from "@ecommerce/ui/components/fields";
import {
  ShopSections,
  themeStyle,
} from "@ecommerce/ui/components/shop-sections";
import {
  Catalogue,
  CategoryCard,
  ProductCard,
  ProductGrid,
  ProductPage,
  SavedProducts,
  ShopPage,
} from "./shop/catalogue";
import { CartPage, CheckoutPage, OrderPage } from "./shop/checkout";
import { CustomerAccount } from "./shop/account";
import { mediaUrl, shop } from "./shop/client";
import { ShopProvider, useShop, useShopConfig } from "./shop/state";
import "@ecommerce/ui/styles.css";
import "./branding.css";

const client = new QueryClient();
function SearchBar() {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const query = search.trim();
  const suggestions = useQuery({
    queryKey: ["suggestions", query],
    enabled: open && query.length > 1,
    queryFn: ({ signal }) =>
      shop<PageResult<ShopProduct>>(
        `/products?${new URLSearchParams({ search: query, pageSize: "5" })}`,
        { signal },
      ),
  });
  return (
    <form
      className="relative min-w-0 flex-1 sm:max-w-sm"
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onSubmit={(event) => {
        event.preventDefault();
        setOpen(false);
        void navigate(`/catalogue?${new URLSearchParams({ search: query })}`);
      }}
    >
      <SearchInput
        label="Search the store"
        placeholder="Search the store…"
        value={search}
        maxLength={100}
        onChange={(event) => setSearch(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
      />
      {open && !!suggestions.data?.items.length && (
        <ul
          aria-label="Search suggestions"
          className="absolute top-full z-30 mt-1 grid w-full gap-1 rounded-md border bg-card p-2 text-sm shadow-overlay"
        >
          {suggestions.data.items.map((item) => (
            <li key={item.id}>
              <Link
                to={`/products/${item.slug}`}
                className="block rounded px-2 py-1.5 hover:bg-accent"
                onClick={() => setOpen(false)}
              >
                {item.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
function StoreLayout() {
  const { config, cart } = useShop();
  const theme = config?.theme;
  const name = theme?.name ?? "Commerce";
  const categories = config?.categories ?? [];
  const roots = categories.filter((item) => !item.data.parent);
  useEffect(() => {
    document.title = config?.seoTitle || name;
    if (!theme?.favicon) return;
    const icon = document.createElement("link");
    icon.rel = "icon";
    icon.href = mediaUrl(theme.favicon);
    document.head.appendChild(icon);
    return () => icon.remove();
  }, [config?.seoTitle, name, theme?.favicon]);
  return (
    <div
      className="storefront flex min-h-dvh min-w-0 flex-col bg-background font-sans text-foreground"
      style={themeStyle(theme)}
    >
      <a
        href="#storefront-content"
        className="sr-only z-60 rounded-md bg-card p-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      {theme?.announcement && (
        <p className="bg-primary px-4 py-2 text-center text-xs font-medium text-primary-foreground">
          {theme.announcement}
        </p>
      )}
      <header className="sticky top-0 z-20 border-b bg-card">
        <div
          className={`mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8 ${theme?.header === "stacked" ? "sm:py-5" : ""}`}
        >
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2 font-semibold tracking-tight"
            aria-label={`${name} home`}
          >
            {theme?.logo ? (
              <img
                src={mediaUrl(theme.logo)}
                alt=""
                className="size-9 rounded-md object-contain"
              />
            ) : (
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
                <Layers3 size={18} />
              </span>
            )}
            <span className="truncate">{name}</span>
          </Link>
          <div className="order-last flex w-full min-w-0 sm:order-0 sm:w-auto sm:flex-1 sm:justify-center">
            <SearchBar />
          </div>
          <nav
            className="flex items-center gap-2 sm:gap-4"
            aria-label="Customer shortcuts"
          >
            <Link
              className="rounded-md p-1.5 hover:text-primary"
              aria-label="Wishlist"
              to="/wishlist"
            >
              <Heart size={18} />
            </Link>
            <Link
              className="rounded-md p-1.5 hover:text-primary"
              aria-label="Customer account"
              to="/account"
            >
              <UserRound size={18} />
            </Link>
            <Link
              className="flex items-center gap-1.5 rounded-md p-1.5 hover:text-primary"
              aria-label={`Cart, ${cart.reduce((quantity, item) => quantity + item.quantity, 0)} items`}
              to="/cart"
            >
              <ShoppingBag size={18} />
              {cart.length > 0 && (
                <span className="text-xs font-semibold">
                  {cart.reduce((quantity, item) => quantity + item.quantity, 0)}
                </span>
              )}
            </Link>
          </nav>
        </div>
        <nav
          aria-label="Store navigation"
          className="relative mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-2 px-5 pb-3 text-xs font-medium sm:px-8 sm:text-sm"
        >
          {(theme?.navigation.length
            ? theme.navigation
            : [{ label: "Shop", href: "/catalogue" }]
          ).map((link) => (
            <StoreLink key={link.href} {...link} />
          ))}
          {roots.length > 0 && (
            <details className="group">
              <summary className="cursor-pointer hover:text-primary">
                Categories
              </summary>
              <div className="absolute inset-x-3 top-full z-30 grid max-h-[55dvh] gap-4 overflow-auto rounded-lg border bg-card p-4 shadow-overlay sm:grid-cols-3 md:grid-cols-4">
                {roots.map((root) => (
                  <div key={root.id} className="grid content-start gap-1.5">
                    <Link
                      className="font-semibold text-primary"
                      to={`/categories/${root.slug}`}
                      onClick={(event) =>
                        event.currentTarget
                          .closest("details")
                          ?.removeAttribute("open")
                      }
                    >
                      {root.name}
                    </Link>
                    {categories
                      .filter((item) => item.data.parent === root.id)
                      .map((item) => (
                        <Link
                          key={item.id}
                          to={`/categories/${item.slug}`}
                          onClick={(event) =>
                            event.currentTarget
                              .closest("details")
                              ?.removeAttribute("open")
                          }
                        >
                          {item.name}
                        </Link>
                      ))}
                  </div>
                ))}
              </div>
            </details>
          )}
          <Link to="/collections" className="hover:text-primary">
            Collections
          </Link>
          <Link to="/compare" className="hover:text-primary">
            Compare
          </Link>
          <Link to="/blog" className="hover:text-primary">
            Journal
          </Link>
        </nav>
      </header>
      <main id="storefront-content" tabIndex={-1} className="min-w-0 flex-1">
        {config?.maintenance ? (
          <ShopPage title="We’ll be back shortly">
            <p className="text-sm">
              The store is currently undergoing maintenance.
            </p>
          </ShopPage>
        ) : (
          <Outlet />
        )}
      </main>
      <footer className="border-t bg-card">
        <div
          className={`mx-auto grid max-w-7xl gap-4 px-5 py-8 text-sm sm:px-8 ${theme?.footer === "columns" ? "sm:grid-cols-3" : ""}`}
        >
          <div>
            <p className="font-semibold">{name}</p>
            {theme?.contact && (
              <p className="mt-1 whitespace-pre-line text-muted-foreground">
                {theme.contact}
              </p>
            )}
          </div>
          <nav aria-label="Footer navigation" className="flex flex-wrap gap-3">
            {(theme?.footerLinks ?? []).map((link) => (
              <StoreLink key={link.href} {...link} />
            ))}
          </nav>
          {Boolean(theme?.social.length) && (
            <nav aria-label="Social links" className="flex flex-wrap gap-3">
              {theme?.social.map((link) => (
                <StoreLink key={link.href} {...link} />
              ))}
            </nav>
          )}
        </div>
      </footer>
    </div>
  );
}
function StoreLink({ href, label }: { href: string; label: string }) {
  return href.startsWith("/") ? (
    <Link className="hover:text-primary hover:underline" to={href}>
      {label}
    </Link>
  ) : (
    <a className="hover:text-primary hover:underline" href={href}>
      {label}
    </a>
  );
}
function Newsletter() {
  const [notice, setNotice] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await shop("/newsletter", {
        method: "POST",
        body: { email: new FormData(event.currentTarget).get("email") },
      });
      setNotice("Subscription saved.");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not save subscription.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="flex max-w-lg flex-wrap items-end gap-3" onSubmit={submit}>
      <InputField
        name="email"
        type="email"
        label="Email for store updates"
        required
      />
      <Button type="submit" className={primaryClass} disabled={busy}>
        Subscribe
      </Button>
      {notice && (
        <p role="status" className="basis-full text-sm">
          {notice}
        </p>
      )}
      {error && <ValidationMessage>{error}</ValidationMessage>}
    </form>
  );
}
function Home() {
  const query = useShopConfig();
  if (query.isPending) return <LoadingState label="Loading storefront…" />;
  if (query.isError)
    return (
      <ShopPage title="Store unavailable">
        <ErrorState
          title="Couldn't load the store"
          description={query.error.message}
          action={<Button onClick={() => void query.refetch()}>Retry</Button>}
        />
      </ShopPage>
    );
  const data = query.data;
  return data.sections.length ? (
    <ShopSections
      sections={data.sections}
      config={data}
      media={mediaUrl}
      card={(product) => <ProductCard key={product.id} product={product} />}
      category={(item) => <CategoryCard key={item.id} item={item} />}
      newsletter={<Newsletter />}
    />
  ) : (
    <ShopPage title={data.theme.name} description="Browse the latest products.">
      <Link
        className={buttonClass + " " + primaryClass + " justify-self-start"}
        to="/catalogue"
      >
        Shop all products
      </Link>
      {data.newest.length ? (
        <ProductGrid items={data.newest} />
      ) : (
        <EmptyState title="Products will appear when published" />
      )}
    </ShopPage>
  );
}
function ContentIndex({ kind }: { kind: "blog" | "collections" }) {
  const query = useQuery({
    queryKey: ["shop-content", kind],
    queryFn: ({ signal }) =>
      shop<ShopTaxonomy[]>(`/content/${kind}`, { signal }),
  });
  return (
    <ShopPage title={kind === "blog" ? "Journal" : "Collections"}>
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState title="Could not load this page" />
      ) : !query.data.length ? (
        <EmptyState title="Nothing published yet" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {query.data.map((item) => (
            <ContentCard className="grid gap-2" key={item.id}>
              {item.data.image && (
                <img
                  className="aspect-[3/2] rounded-md object-cover"
                  src={mediaUrl(item.data.image)}
                  alt=""
                />
              )}
              <Link
                className="font-semibold text-primary hover:underline"
                to={`/${kind}/${item.slug}`}
              >
                {item.name}
              </Link>
              <p className="text-sm text-muted-foreground">
                {item.data.description}
              </p>
            </ContentCard>
          ))}
        </div>
      )}
    </ShopPage>
  );
}
function ContentPage({ kind }: { kind: "pages" | "blog" }) {
  const { slug } = useParams();
  const query = useQuery({
    queryKey: ["shop-content", kind, slug],
    retry: false,
    queryFn: ({ signal }) =>
      shop<ShopTaxonomy>(`/content/${kind}/${slug}`, { signal }),
  });
  return (
    <ShopPage title={query.data?.name ?? "Store information"}>
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState title="This page is unavailable" />
      ) : (
        <article className="max-w-3xl space-y-4 break-words">
          {query.data.data.image && (
            <img
              className="max-h-96 w-full rounded-md object-cover"
              src={mediaUrl(query.data.data.image)}
              alt=""
            />
          )}
          <p className="text-lg text-muted-foreground">
            {query.data.data.description}
          </p>
          <p className="leading-8 whitespace-pre-line">
            {query.data.data.content}
          </p>
        </article>
      )}
    </ShopPage>
  );
}
const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");
createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <ShopProvider>
          <Routes>
            <Route element={<StoreLayout />}>
              <Route index element={<Home />} />
              <Route path="catalogue" element={<Catalogue />} />
              <Route
                path="categories/:slug"
                element={<Catalogue kind="categories" />}
              />
              <Route
                path="collections/:slug"
                element={<Catalogue kind="collections" />}
              />
              <Route
                path="collections"
                element={<ContentIndex kind="collections" />}
              />
              <Route path="products/:slug" element={<ProductPage />} />
              <Route path="cart" element={<CartPage />} />
              <Route path="checkout" element={<CheckoutPage />} />
              <Route path="orders/:number" element={<OrderPage />} />
              <Route path="account" element={<CustomerAccount />} />
              <Route path="wishlist" element={<SavedProducts />} />
              <Route path="compare" element={<SavedProducts comparison />} />
              <Route path="blog" element={<ContentIndex kind="blog" />} />
              <Route path="blog/:slug" element={<ContentPage kind="blog" />} />
              <Route
                path="pages/:slug"
                element={<ContentPage kind="pages" />}
              />
              <Route
                path="*"
                element={
                  <ShopPage title="Page unavailable">
                    <Link to="/" className="text-primary underline">
                      Return to the store
                    </Link>
                  </ShopPage>
                }
              />
            </Route>
          </Routes>
        </ShopProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
