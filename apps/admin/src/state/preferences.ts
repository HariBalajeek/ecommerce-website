import { z } from "zod";

export const themes = ["light", "dark", "system"] as const;
export const motions = ["system", "reduce", "full"] as const;
export const densities = ["comfortable", "compact"] as const;
export const widgetIds = [
  "metrics",
  "revenue",
  "status",
  "orders",
  "activity",
  "stock",
  "actions",
] as const;
export type WidgetId = (typeof widgetIds)[number];
export const pageSizes = [5, 10, 20, 50] as const;

const tableSchema = z.object({
  columnVisibility: z.record(z.string(), z.boolean()).catch({}),
  columnSizing: z
    .record(z.string(), z.number().finite().min(48).max(600))
    .catch({}),
});

export const defaultPreferences = {
  theme: "system",
  motion: "system",
  sidebar: "expanded",
  density: "comfortable",
  pageSize: 10,
  tables: {},
  widgets: { order: [...widgetIds], hidden: [] },
} satisfies Preferences;

const schema = z.object({
  theme: z.enum(themes).catch("system"),
  motion: z.enum(motions).catch("system"),
  sidebar: z.enum(["expanded", "collapsed"]).catch("expanded"),
  density: z.enum(densities).catch("comfortable"),
  pageSize: z
    .union([z.literal(5), z.literal(10), z.literal(20), z.literal(50)])
    .catch(10),
  tables: z.record(z.string(), tableSchema).catch({}),
  widgets: z
    .object({
      order: z.array(z.enum(widgetIds)).catch([...widgetIds]),
      hidden: z.array(z.enum(widgetIds)).catch([]),
    })
    .catch({ order: [...widgetIds], hidden: [] }),
});

export type Preferences = z.infer<typeof schema>;
export type Theme = Preferences["theme"];
export type TablePreferences = z.infer<typeof tableSchema>;
export const storageKey = "ecommerce.admin.preferences.v1";

export function parsePreferences(raw: string | null): Preferences {
  try {
    const result = schema.safeParse(JSON.parse(raw ?? "{}") as unknown);
    if (!result.success) return defaultPreferences;
    const value = result.data;
    return {
      ...value,
      widgets: {
        order: [...new Set([...value.widgets.order, ...widgetIds])],
        hidden: [...new Set(value.widgets.hidden)],
      },
    };
  } catch {
    return defaultPreferences;
  }
}

export function moveWidget(order: WidgetId[], id: WidgetId, offset: -1 | 1) {
  const index = order.indexOf(id);
  const other = order[index + offset];
  if (index < 0 || !other) return order;
  const next = [...order];
  next[index] = other;
  next[index + offset] = id;
  return next;
}
