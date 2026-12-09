import type { StatusTone } from "@ecommerce/ui/components/page";

export const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
export const sampleDates = [
  "2026-04-01",
  "2026-04-05",
  "2026-04-09",
  "2026-04-13",
  "2026-04-17",
  "2026-04-21",
  "2026-04-25",
  "2026-04-30",
];

const revenue = [3250, 4820, 4070, 6630, 5830, 7540, 6780, 9230];
const orders = [61, 83, 71, 102, 94, 121, 116, 136];
export const sampleDays = sampleDates.map((date, index) => ({
  date,
  revenue: revenue[index] ?? 0,
  orders: orders[index] ?? 0,
  visits: (orders[index] ?? 0) * 24 + 210,
}));

export const sampleStatuses = [
  { name: "Fulfilled", percent: 62, color: "var(--primary)" },
  { name: "Processing", percent: 23, color: "var(--chart-secondary)" },
  { name: "On hold", percent: 10, color: "var(--chart-tertiary)" },
  { name: "Returned", percent: 5, color: "var(--chart-quaternary)" },
];

export interface SampleOrder {
  id: string;
  customer: string;
  date: string;
  status: "Fulfilled" | "Processing" | "On hold" | "Returned";
  amount: number;
}
export const orderTones: Record<SampleOrder["status"], StatusTone> = {
  Fulfilled: "success",
  Processing: "info",
  "On hold": "warning",
  Returned: "neutral",
};
const names = [
  "Jordan Lee",
  "Sam Rivera",
  "Morgan Blake",
  "Taylor Ellis",
  "Jamie Park",
  "Alex Quinn",
  "Riley Jones",
  "Avery Chen",
  "Casey Lane",
  "Drew Hall",
  "Skyler Reed",
  "Charlie Shaw",
];
const statuses = [
  "Fulfilled",
  "Processing",
  "Fulfilled",
  "On hold",
  "Returned",
] as const;
export const sampleOrders: SampleOrder[] = names.map((customer, index) => ({
  id: `DEMO-${1048 - index}`,
  customer,
  date: `2026-04-${30 - index * 2}`,
  status: statuses[index % statuses.length] ?? "Fulfilled",
  amount: [248, 132, 386, 84, 196, 314][index % 6] ?? 0,
}));

export const sampleActivity = [
  {
    title: "Order DEMO-1048 fulfilled",
    time: "Apr 30 · 11:20",
    tone: "success",
  },
  {
    title: "Low-stock threshold reached",
    time: "Apr 29 · 15:05",
    tone: "warning",
  },
  { title: "Order DEMO-1047 received", time: "Apr 28 · 09:40", tone: "info" },
] as const;

export const sampleStock = [
  { name: "Canvas tote", sku: "DEMO-TOTE", count: 3 },
  { name: "Desk organizer", sku: "DEMO-DESK", count: 5 },
  { name: "Insulated bottle", sku: "DEMO-BOTTLE", count: 7 },
];
