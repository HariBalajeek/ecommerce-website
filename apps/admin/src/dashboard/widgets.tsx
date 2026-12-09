import {
  Activity,
  ArrowUpRight,
  Boxes,
  ClipboardList,
  Package,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import { Link } from "react-router";
import type { SalesReport } from "@ecommerce/types";
import {
  ContentCard,
  EmptyState,
  MetricCard,
  SectionHeader,
  StatusBadge,
  buttonClass,
} from "@ecommerce/ui/components/page";
import { minorMoney } from "@ecommerce/ui/components/shop-sections";
import { useCan } from "../auth/context";

export function Metrics({ report }: { report?: SalesReport }) {
  const current = report?.current;
  const money = (value = 0) => minorMoney(value, report?.currency);
  const previous = report?.previous;
  const metrics = [
    {
      label: "Total revenue",
      value: money(current?.revenue),
      icon: Wallet,
      detail: previous
        ? `Previous period ${money(previous.revenue)}`
        : "Net settled payments",
    },
    {
      label: "Orders",
      value: (current?.orders ?? 0).toLocaleString(),
      icon: ShoppingBag,
      detail: `${report?.pending ?? 0} pending`,
    },
    {
      label: "Average order value",
      value: money(report?.average),
      icon: Boxes,
      detail: "Per settled order",
    },
    {
      label: "Estimated gross profit",
      value: money(current?.profit),
      icon: Activity,
      detail: "After item costs, tax and shipping",
    },
  ];
  return (
    <div className="grid grid-cols-1 gap-3 min-[370px]:grid-cols-2 xl:grid-cols-4">
      {metrics.map((metric) => (
        <MetricCard
          key={metric.label}
          label={metric.label}
          value={metric.value}
          icon={<metric.icon size={17} />}
          detail={
            <span className="text-xs text-muted-foreground">
              {metric.detail}
            </span>
          }
        />
      ))}
    </div>
  );
}

const day = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
export function RecentOrders({ orders }: { orders: SalesReport["recent"] }) {
  const canRead = useCan("orders.read");
  return (
    <ContentCard className="grid gap-4">
      <SectionHeader
        title="Recent orders"
        description="Orders submitted in this period"
        actions={
          canRead && (
            <Link className={buttonClass} to="/orders">
              View orders <ArrowUpRight size={14} />
            </Link>
          )
        }
      />
      {!orders.length ? (
        <EmptyState title="No orders in this range" />
      ) : (
        <div
          role="region"
          tabIndex={0}
          aria-label="Recent orders scroll area"
          className="relative overflow-x-auto"
        >
          <table className="w-full min-w-[30rem] text-left text-sm">
            <caption className="sr-only">Recent orders</caption>
            <thead className="border-b text-xs text-muted-foreground">
              <tr>
                {["Order", "Customer", "Date", "Status", "Amount"].map(
                  (label) => (
                    <th
                      key={label}
                      scope="col"
                      className="px-2 py-2 font-medium last:text-right"
                    >
                      {label}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id} className="border-b last:border-0">
                  <td className="px-2 py-2.5 font-medium">{order.number}</td>
                  <td className="px-2 py-2.5">{order.customer}</td>
                  <td className="px-2 py-2.5 text-muted-foreground">
                    {day.format(new Date(order.date))}
                  </td>
                  <td className="px-2 py-2.5">
                    <StatusBadge
                      tone={
                        order.status === "delivered"
                          ? "success"
                          : order.status === "cancelled"
                            ? "warning"
                            : "info"
                      }
                    >
                      {order.status}
                    </StatusBadge>
                  </td>
                  <td className="px-2 py-2.5 text-right tabular-nums">
                    {minorMoney(order.total, order.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </ContentCard>
  );
}
export function RecentActivity({
  entries,
}: {
  entries: SalesReport["activity"];
}) {
  return (
    <ContentCard>
      <SectionHeader
        title="Recent activity"
        description="Administrative audit events"
      />
      {!entries.length ? (
        <EmptyState title="No activity in this range" />
      ) : (
        <ul className="mt-3 divide-y">
          {entries.map((entry, index) => (
            <li key={index} className="flex items-start gap-2 py-3">
              <StatusBadge tone="info">
                <Activity size={13} aria-hidden="true" />
              </StatusBadge>
              <div>
                <p className="text-sm">{entry.title}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(entry.time).toLocaleString()}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </ContentCard>
  );
}
export function LowStock({ items }: { items: SalesReport["low"] }) {
  return (
    <ContentCard>
      <SectionHeader
        title="Low stock alerts"
        description="Warehouse availability against thresholds"
      />
      {!items.length ? (
        <EmptyState title="No low stock alerts" />
      ) : (
        <ul className="mt-3 divide-y">
          {items.map((item) => (
            <li
              key={item.sku}
              className="flex items-center justify-between gap-2 py-3"
            >
              <p className="text-sm font-medium">{item.sku}</p>
              <StatusBadge tone="warning">
                {item.available} available
              </StatusBadge>
            </li>
          ))}
        </ul>
      )}
    </ContentCard>
  );
}
export function QuickActions() {
  const products = useCan("products.read"),
    orders = useCan("orders.read"),
    builder = useCan("storefront.read");
  const actions = [
    {
      show: products,
      path: "/products",
      label: "Manage products",
      icon: Package,
    },
    {
      show: orders,
      path: "/orders",
      label: "Review orders",
      icon: ClipboardList,
    },
    {
      show: builder,
      path: "/page-builder",
      label: "Open page builder",
      icon: Boxes,
    },
  ].filter((item) => item.show);
  return (
    <ContentCard>
      <SectionHeader title="Quick actions" />
      {!actions.length ? (
        <EmptyState title="No module shortcuts available" />
      ) : (
        <ul className="mt-3 divide-y">
          {actions.map((item) => (
            <li key={item.path}>
              <Link
                to={item.path}
                className="flex items-center gap-2 rounded-md px-1 py-3 text-sm hover:text-primary"
              >
                <item.icon size={16} />
                {item.label}
                <ArrowUpRight size={14} className="ml-auto" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </ContentCard>
  );
}
