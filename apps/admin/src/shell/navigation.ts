import {
  Activity,
  Archive,
  BarChart3,
  Bell,
  Boxes,
  Building2,
  ChartNoAxesCombined,
  ClipboardList,
  FileText,
  FolderTree,
  Gauge,
  Images,
  LayoutTemplate,
  List,
  Megaphone,
  Package,
  Palette,
  Percent,
  ReceiptText,
  RotateCcw,
  Settings,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Tags,
  TicketPercent,
  Truck,
  UserRound,
  Users,
  Warehouse,
  Zap,
  CreditCard,
  PanelsTopLeft,
  type LucideIcon,
} from "lucide-react";

type NavigationDefinition = {
  path: string;
  label: string;
  icon: LucideIcon;
  order: number;
  requiredPermissions?: readonly string[];
  featureFlag?: string;
  visible?: boolean;
  badge?: string;
};
type GroupDefinition = {
  id: string;
  label: string;
  icon: LucideIcon;
  order: number;
  items: NavigationDefinition[];
};
export type NavigationItem = NavigationDefinition & {
  parentGroup: string;
  groupLabel: string;
};

const item = (
  path: string,
  label: string,
  icon: LucideIcon,
  order: number,
): NavigationDefinition => ({ path, label, icon, order });

export const navigation: GroupDefinition[] = [
  {
    id: "overview",
    label: "Overview",
    icon: Gauge,
    order: 10,
    items: [
      item("/", "Dashboard", Gauge, 10),
      item("/activity", "Activity", Activity, 20),
    ],
  },
  {
    id: "commerce",
    label: "Commerce",
    icon: ShoppingBag,
    order: 20,
    items: [
      item("/products", "Products", Package, 10),
      item("/categories", "Categories", FolderTree, 20),
      item("/collections", "Collections", Archive, 30),
      item("/brands", "Brands", Tags, 40),
      item("/tags", "Tags", Tags, 45),
      item("/attributes", "Attributes", SlidersHorizontal, 50),
      item("/inventory", "Inventory", Boxes, 60),
      item("/warehouses", "Warehouses", Warehouse, 70),
      item("/orders", "Orders", ReceiptText, 80),
      item("/returns", "Returns", RotateCcw, 90),
      item("/customers", "Customers", Users, 100),
    ],
  },
  {
    id: "marketing",
    label: "Marketing",
    icon: Megaphone,
    order: 30,
    items: [
      item("/discounts", "Discounts", Percent, 10),
      item("/coupons", "Coupons", TicketPercent, 20),
      item("/campaigns", "Campaigns", Megaphone, 30),
      item("/promotions", "Promotions", Tags, 40),
    ],
  },
  {
    id: "storefront",
    label: "Storefront",
    icon: PanelsTopLeft,
    order: 40,
    items: [
      item("/page-builder", "Page builder", LayoutTemplate, 10),
      item("/themes", "Themes", Palette, 20),
      item("/navigation-menus", "Navigation menus", List, 30),
      item("/pages", "Pages", FileText, 40),
      item("/blog", "Blog", FileText, 50),
      item("/blog-categories", "Blog categories", FolderTree, 55),
      item("/media-library", "Media library", Images, 60),
    ],
  },
  {
    id: "operations",
    label: "Operations",
    icon: Truck,
    order: 50,
    items: [
      item("/payments", "Payments", CreditCard, 10),
      item("/shipping", "Shipping", Truck, 20),
      item("/taxes", "Taxes", ReceiptText, 30),
      item("/suppliers", "Suppliers", Building2, 40),
      item("/purchase-orders", "Purchase orders", ClipboardList, 50),
      item("/tasks", "Operational tasks", ClipboardList, 60),
    ],
  },
  {
    id: "intelligence",
    label: "Intelligence",
    icon: ChartNoAxesCombined,
    order: 60,
    items: [
      item("/analytics", "Analytics", ChartNoAxesCombined, 10),
      item("/reports", "Reports", BarChart3, 20),
      item("/automation", "Automation", Zap, 30),
    ],
  },
  {
    id: "administration",
    label: "Administration",
    icon: Settings,
    order: 70,
    items: [
      item("/staff", "Staff", UserRound, 10),
      item("/access", "Roles and permissions", Shield, 20),
      item("/audit-logs", "Audit logs", ClipboardList, 30),
      item("/notifications", "Notifications", Bell, 40),
      item("/settings", "Settings", Settings, 50),
      item("/settings/appearance", "Appearance", Palette, 60),
    ],
  },
];

const overrides: Record<string, string[]> = {
  "/automation": ["automation.read"],
  "/notifications": ["operations.read"],
  "/payments": ["settings.read"],
  "/shipping": ["settings.read"],
  "/taxes": ["settings.read"],

  "/inventory": ["inventory.read"],
  "/warehouses": ["inventory.read"],
  "/orders": ["orders.read"],
  "/returns": ["orders.read"],
  "/customers": ["customers.read"],
  "/staff": ["staff.read"],
  "/access": ["roles.read"],
  "/audit-logs": ["audit.read"],
  "/settings/appearance": [],
};
const groupPermissions: Record<string, string> = {
  overview: "dashboard.read",
  commerce: "products.read",
  marketing: "marketing.read",
  storefront: "storefront.read",
  operations: "operations.read",
  intelligence: "analytics.read",
  administration: "settings.read",
};
function required(entry: NavigationDefinition, groupId: string) {
  return (
    entry.requiredPermissions ??
    overrides[entry.path] ?? [groupPermissions[groupId] ?? "settings.read"]
  );
}

export function discoverNavigation(context?: {
  permissions: ReadonlySet<string>;
  flags: ReadonlySet<string>;
}) {
  return [...navigation]
    .sort((a, b) => a.order - b.order)
    .map((group) => ({
      ...group,
      items: [...group.items]
        .filter(
          (entry) =>
            entry.visible !== false &&
            (!context ||
              ((!entry.featureFlag || context.flags.has(entry.featureFlag)) &&
                required(entry, group.id).every((permission) =>
                  context.permissions.has(permission),
                ))),
        )
        .sort((a, b) => a.order - b.order)
        .map((entry) => ({
          ...entry,
          requiredPermissions: required(entry, group.id),
          parentGroup: group.id,
          groupLabel: group.label,
        })),
    }))
    .filter((group) => group.items.length > 0);
}

export const navigationGroups = discoverNavigation();
export const pages = navigationGroups.flatMap((group) => group.items);
export const demoPages = [
  {
    path: "/demos/table",
    label: "Data table demo",
    icon: ClipboardList,
    groupLabel: "UI examples",
  },
  {
    path: "/demos/form",
    label: "Form demo",
    icon: FileText,
    groupLabel: "UI examples",
  },
  ...(import.meta.env.DEV
    ? [
        {
          path: "/dev/components",
          label: "Component showcase",
          icon: LayoutTemplate,
          groupLabel: "UI examples",
        },
      ]
    : []),
];
