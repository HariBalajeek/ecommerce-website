export const permissionGroups = {
  dashboard: ["read"],
  staff: ["read", "create", "update", "deactivate", "invite"],
  roles: ["read", "create", "update", "delete", "assign"],
  permissions: ["read"],
  sessions: ["read", "revoke"],
  audit: ["read", "export"],
  settings: ["read", "update"],
  products: ["read", "create", "update", "delete", "export"],
  orders: ["read", "create", "update", "cancel", "refund"],
  inventory: ["read", "adjust", "transfer", "manage"],
  customers: ["read", "update", "export"],
  marketing: ["read", "manage"],
  analytics: ["read", "export"],
  storefront: ["read", "update", "publish"],
  operations: ["read", "manage"],
  automation: ["read", "manage"],
} as const;

export const registry = Object.entries(permissionGroups).flatMap(
  ([module, actions]) =>
    actions.map((action) => ({ key: `${module}.${action}`, module, action })),
);
export const permissionKeys = new Set(registry.map((row) => row.key));
export const superKey = "super-administrator";
export const defaultRoles = [
  {
    key: superKey,
    name: "Super Administrator",
    permissions: [...permissionKeys],
  },
  {
    key: "store-manager",
    name: "Store Manager",
    permissions: [
      "products.read",
      "orders.read",
      "inventory.read",
      "customers.read",
      "marketing.read",
      "storefront.read",
      "operations.read",
      "analytics.read",
    ],
  },
  {
    key: "product-manager",
    name: "Product Manager",
    permissions: [
      "products.read",
      "products.create",
      "products.update",
      "inventory.read",
    ],
  },
  {
    key: "inventory-manager",
    name: "Inventory Manager",
    permissions: [
      "products.read",
      "inventory.read",
      "inventory.adjust",
      "inventory.transfer",
    ],
  },
  {
    key: "order-manager",
    name: "Order Manager",
    permissions: [
      "orders.read",
      "orders.update",
      "orders.cancel",
      "customers.read",
    ],
  },
  {
    key: "marketing-manager",
    name: "Marketing Manager",
    permissions: ["marketing.read", "storefront.read", "analytics.read"],
  },
  {
    key: "customer-support",
    name: "Customer Support",
    permissions: ["orders.read", "customers.read"],
  },
  {
    key: "accountant",
    name: "Accountant",
    permissions: ["orders.read", "operations.read", "analytics.read"],
  },
  {
    key: "analyst",
    name: "Read-only Analyst",
    permissions: [
      "analytics.read",
      "products.read",
      "orders.read",
      "inventory.read",
    ],
  },
];
