import { CalendarDays, CircleHelp } from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  ContentCard,
  EmptyState,
  LoadingState,
  ErrorState,
  PageContainer,
  PageHeader,
  StatusBadge,
  Button,
} from "@ecommerce/ui/components/page";
import { Modal } from "@ecommerce/ui/components/overlays";
import { DateRangePicker } from "@ecommerce/ui/components/fields";
import { OrderStatusChart, RevenueChart } from "./charts";
import { CustomizeDashboard } from "./customize";
import type { SalesReport } from "@ecommerce/types";
import { useCommerce } from "../pages/commerce/shared";
import {
  LowStock,
  Metrics,
  QuickActions,
  RecentActivity,
  RecentOrders,
} from "./widgets";
import { useApiHealth } from "../lib/api-health";
import { usePreferences } from "../state/preferences-provider";
import type { WidgetId } from "../state/preferences";

const formatDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
export function reportingRange() {
  const today = new Date();
  const start = new Date(today.getTime() - 29 * 86_400_000);
  return {
    from: start.toISOString().slice(0, 10),
    to: today.toISOString().slice(0, 10),
  };
}
const colours = [
  "var(--primary)",
  "var(--chart-secondary)",
  "var(--chart-tertiary)",
  "var(--chart-quaternary)",
  "var(--info)",
  "var(--error)",
];
const spans: Record<WidgetId, string> = {
  metrics: "xl:col-span-12",
  revenue: "xl:col-span-8",
  status: "xl:col-span-4",
  orders: "xl:col-span-8",
  activity: "xl:col-span-4",
  stock: "xl:col-span-6",
  actions: "xl:col-span-6",
};

export function DashboardPage() {
  const health = useApiHealth();
  const { preferences } = usePreferences();
  const [range, setRange] = useState(reportingRange);
  const valid = Boolean(range.from && range.to && range.from <= range.to);
  const report = useCommerce<SalesReport>(
    valid ? `/dashboard?${new URLSearchParams(range)}` : undefined,
  );
  const data = report.data;
  const orderTotal = data?.current.orders ?? 0;
  const panels: Record<WidgetId, ReactNode> = {
    metrics: <Metrics report={data} />,
    revenue: (
      <RevenueChart
        currency={data?.currency}
        points={
          data?.trends.map((day) => ({
            date: day._id,
            revenue: day.revenue / 100,
          })) ?? []
        }
      />
    ),
    status: (
      <OrderStatusChart
        total={orderTotal}
        statuses={
          data?.statuses.map((row, index) => ({
            name: row._id,
            percent: orderTotal ? (row.count / orderTotal) * 100 : 0,
            color: colours[index % colours.length] ?? "var(--primary)",
          })) ?? []
        }
      />
    ),
    orders: <RecentOrders orders={data?.recent ?? []} />,
    activity: <RecentActivity entries={data?.activity ?? []} />,
    stock: <LowStock items={data?.low ?? []} />,
    actions: <QuickActions />,
  };
  const visible = preferences.widgets.order.filter(
    (id) => !preferences.widgets.hidden.includes(id),
  );
  return (
    <PageContainer>
      <PageHeader
        title="Dashboard"
        description="Welcome to your commerce workspace."
        actions={
          <>
            <Modal
              title="Dashboard date range"
              description="Filters database-backed metrics, revenue and recent orders."
              trigger={
                <Button>
                  <CalendarDays size={16} />
                  {range.from && range.to && range.from <= range.to
                    ? formatDate.formatRange(
                        new Date(range.from),
                        new Date(range.to),
                      )
                    : "Date range"}
                </Button>
              }
            >
              <DateRangePicker value={range} onChange={setRange} />
              {range.from && range.to && range.from > range.to && (
                <p role="alert" className="mt-2 text-sm text-error">
                  Choose an end date on or after the start date.
                </p>
              )}
              <Button
                className="mt-4"
                onClick={() => setRange(reportingRange())}
              >
                Reset dates
              </Button>
            </Modal>
            <CustomizeDashboard />
          </>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-info-surface px-3 py-2.5 text-sm text-info">
        <span className="flex items-center gap-2">
          <CircleHelp size={16} className="shrink-0" />
          <span>
            {data
              ? `${data.customers} customers · ${data.newCustomers} new in this period`
              : "Store performance"}
          </span>
        </span>
        <StatusBadge
          tone={
            health.isPending
              ? "neutral"
              : health.isError
                ? "warning"
                : "success"
          }
        >
          <span role="status">
            {health.isPending
              ? "Checking API…"
              : health.isError
                ? "API unavailable"
                : "API connected"}
          </span>
        </StatusBadge>
      </div>
      {valid && report.isError && (
        <ErrorState
          title="Analytics unavailable"
          description={report.error.message}
          action={<Button onClick={() => void report.refetch()}>Retry</Button>}
        />
      )}
      {valid && report.isPending && (
        <LoadingState label="Loading store analytics…" />
      )}
      <section
        aria-label="Dashboard widgets"
        className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-12"
      >
        {visible.map((id) => (
          <div
            key={id}
            data-widget={id}
            className={`grid min-w-0 ${spans[id]}`}
          >
            {id === "actions" || data || !valid ? (
              panels[id]
            ) : (
              <ContentCard>
                {report.isPending ? (
                  <LoadingState />
                ) : (
                  <EmptyState title="No data available" />
                )}
              </ContentCard>
            )}
          </div>
        ))}
        {visible.length === 0 && (
          <ContentCard className="xl:col-span-12">
            <EmptyState
              title="No widgets visible"
              description="Open Customize to restore or show widgets."
            />
          </ContentCard>
        )}
      </section>
    </PageContainer>
  );
}
