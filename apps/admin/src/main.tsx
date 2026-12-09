import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Link, RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Boxes } from "lucide-react";
import {
  ContentCard,
  EmptyState,
  LoadingState,
  PageContainer,
  PageHeader,
  StatusBadge,
  buttonClass,
} from "@ecommerce/ui/components/page";
import { AdminShell } from "./shell/admin-shell";
import { pages } from "./shell/navigation";
import { DashboardPage } from "./dashboard/dashboard-page";
import { AppearancePage } from "./pages/appearance";
import { AuthProvider, Require, SignedIn } from "./auth/context";
import { AuthPage } from "./auth/pages";
import { StaffPage } from "./pages/administration/staff";
import { RolesPage } from "./pages/administration/roles";
import { AuditPage } from "./pages/administration/audit";
import {
  AccountPage,
  AccountSecurityPage,
} from "./pages/administration/account";
import {
  ProductsPage,
  TaxonomyPage,
  MediaPage,
} from "./pages/commerce/catalogue";
import {
  InventoryPage,
  PurchaseOrdersPage,
  OrdersPage,
  ReturnsPage,
  CustomersPage,
} from "./pages/commerce/operations";
import {
  SettingsPage,
  BrandingPage,
  PromotionsPage,
  AutomationPage,
  TasksPage,
} from "./pages/commerce/settings";
import { BuilderPage } from "./pages/commerce/builder";
import { ReportsPage } from "./pages/commerce/reports";
import "@ecommerce/ui/styles.css";

const TableDemoPage = lazy(() =>
  import("./pages/table-demo").then((module) => ({
    default: module.TableDemoPage,
  })),
);
const FormDemoPage = lazy(() =>
  import("./pages/form-demo").then((module) => ({
    default: module.FormDemoPage,
  })),
);
const ShowcasePage = import.meta.env.DEV
  ? lazy(() => import("./pages/showcase"))
  : null;
const queryClient = new QueryClient();

function Placeholder({ title, group }: { title: string; group: string }) {
  return (
    <PageContainer>
      <PageHeader
        title={title}
        description={group}
        actions={<StatusBadge>Not implemented</StatusBadge>}
      />
      <ContentCard>
        <EmptyState
          title={`${title} is not implemented`}
          description="This route is reserved for a future module."
          icon={<Boxes size={20} />}
          action={
            <Link to="/" className={buttonClass}>
              Back to dashboard
            </Link>
          }
        />
      </ContentCard>
    </PageContainer>
  );
}

const modulePages = {
  "/products": <ProductsPage />,
  "/categories": <TaxonomyPage key="categories" kind="categories" />,
  "/collections": <TaxonomyPage key="collections" kind="collections" />,
  "/brands": <TaxonomyPage key="brands" kind="brands" />,
  "/tags": <TaxonomyPage key="tags" kind="tags" />,
  "/attributes": <TaxonomyPage key="attributes" kind="attributes" />,
  "/inventory": <InventoryPage />,
  "/warehouses": <TaxonomyPage key="warehouses" kind="warehouses" />,
  "/orders": <OrdersPage />,
  "/returns": <ReturnsPage />,
  "/customers": <CustomersPage />,
  "/discounts": <PromotionsPage />,
  "/coupons": <PromotionsPage />,
  "/promotions": <PromotionsPage />,
  "/page-builder": <BuilderPage />,
  "/themes": <BrandingPage />,
  "/navigation-menus": <BrandingPage navigationOnly />,
  "/pages": <TaxonomyPage key="pages" kind="pages" />,
  "/blog": <TaxonomyPage key="blog" kind="blog" />,
  "/blog-categories": (
    <TaxonomyPage key="blog-categories" kind="blog-categories" />
  ),
  "/media-library": <MediaPage />,
  "/payments": <SettingsPage section="payments" />,
  "/shipping": <SettingsPage section="shipping" />,
  "/taxes": <SettingsPage section="taxes" />,
  "/suppliers": <TaxonomyPage key="suppliers" kind="suppliers" />,
  "/purchase-orders": <PurchaseOrdersPage />,
  "/tasks": <TasksPage />,
  "/notifications": <TasksPage notifications />,
  "/analytics": <ReportsPage />,
  "/reports": <ReportsPage />,
  "/automation": <AutomationPage />,
  "/settings": <SettingsPage />,

  "/settings/appearance": <AppearancePage />,
  "/staff": <StaffPage />,
  "/access": <RolesPage />,
  "/audit-logs": <AuditPage />,
} as Record<string, React.ReactNode>;

const routes: Parameters<typeof createBrowserRouter>[0] = [
  { path: "/login", element: <AuthPage key="login" mode="login" /> },
  {
    path: "/forgot-password",
    element: <AuthPage key="forgot" mode="forgot" />,
  },
  { path: "/reset-password", element: <AuthPage key="reset" mode="reset" /> },
  {
    path: "/accept-invitation",
    element: <AuthPage key="invite" mode="invite" />,
  },
  {
    element: <SignedIn />,
    children: [
      {
        element: <AdminShell />,
        children: [
          {
            index: true,
            element: (
              <Require permissions={["dashboard.read"]}>
                <DashboardPage />
              </Require>
            ),
          },
          { path: "/account", element: <AccountPage /> },
          { path: "/account/security", element: <AccountSecurityPage /> },
          ...pages
            .filter((page) => page.path !== "/")
            .map((page) => ({
              path: page.path,
              element: (
                <Require permissions={page.requiredPermissions}>
                  {modulePages[page.path] ?? (
                    <Placeholder title={page.label} group={page.groupLabel} />
                  )}
                </Require>
              ),
            })),
          {
            path: "/demos/table",
            element: (
              <Require permissions={["dashboard.read"]}>
                <Suspense fallback={<LoadingState />}>
                  <TableDemoPage />
                </Suspense>
              </Require>
            ),
          },
          {
            path: "/demos/form",
            element: (
              <Require permissions={["dashboard.read"]}>
                <Suspense fallback={<LoadingState />}>
                  <FormDemoPage />
                </Suspense>
              </Require>
            ),
          },
          ...(ShowcasePage
            ? [
                {
                  path: "/dev/components",
                  element: (
                    <Require permissions={["dashboard.read"]}>
                      <Suspense fallback={<LoadingState />}>
                        <ShowcasePage />
                      </Suspense>
                    </Require>
                  ),
                },
              ]
            : []),
          {
            path: "*",
            element: (
              <PageContainer>
                <PageHeader title="Page unavailable" />
                <Link className={buttonClass + " justify-self-start"} to="/">
                  Back to dashboard
                </Link>
              </PageContainer>
            ),
          },
        ],
      },
    ],
  },
];

const router = createBrowserRouter(routes, {
  basename: import.meta.env.BASE_URL.replace(/\/$/, "") || "/",
});

const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");

createRoot(root).render(
  <StrictMode>
    <AuthProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </AuthProvider>
  </StrictMode>,
);
