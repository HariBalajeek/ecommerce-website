# Roles and permissions

The central registry defines stable `module.action` identifiers. Effective permissions are the union of the registered keys on active roles assigned to an active user. The API derives them from MongoDB on each request. UI route guards, navigation, and action availability consume those permissions. Server-side middleware and object filters independently enforce access.

| Default role        | Initial grants, in addition to `dashboard.read`                                                                                              |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Super Administrator | All registered keys                                                                                                                          |
| Store Manager       | `products.read`, `orders.read`, `inventory.read`, `customers.read`, `marketing.read`, `storefront.read`, `operations.read`, `analytics.read` |
| Product Manager     | `products.read/create/update`, `inventory.read`                                                                                              |
| Inventory Manager   | `products.read`, `inventory.read/adjust/transfer`                                                                                            |
| Order Manager       | `orders.read/update/cancel`, `customers.read`                                                                                                |
| Marketing Manager   | `marketing.read`, `storefront.read`, `analytics.read`                                                                                        |
| Customer Support    | `orders.read`, `customers.read`                                                                                                              |
| Accountant          | `orders.read`, `operations.read`, `analytics.read`                                                                                           |
| Read-only Analyst   | `analytics.read`, `products.read`, `orders.read`, `inventory.read`                                                                           |

Abbreviated grants in the table expand to individual registry keys. Future feature permissions control their placeholder routes and reserve API authorization identifiers. They do not implement those modules.

Role creation, updates, duplication, and staff assignment require their respective delegation permissions and a subset check against the actor's own current grants. Updates also check prior role permissions. Staff changes check the target's assigned permissions, including inactive roles. Protected administrator membership is bootstrap-managed, and the protected role and its staff records cannot be modified by the ordinary staff and role APIs. System roles cannot be deleted. A custom role must be unassigned before deletion. Staff are deactivated to preserve identity and activity history.
