import { useState } from "react";
import type { SalesReport } from "@ecommerce/types";
import {
  Button,
  ContentCard,
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
  PageContainer,
  PageHeader,
  SectionHeader,
} from "@ecommerce/ui/components/page";
import {
  DateRangePicker,
  ValidationMessage,
} from "@ecommerce/ui/components/fields";
import { minorMoney } from "@ecommerce/ui/components/shop-sections";
import { downloadFile } from "../../auth/client";
import { useCan } from "../../auth/context";
import { reportingRange } from "../../dashboard/dashboard-page";
import { RevenueChart } from "../../dashboard/charts";
import { useCommerce } from "./shared";

export function ReportsPage() {
  const [range, setRange] = useState(reportingRange);
  const [error, setError] = useState("");
  const canExport = useCan("analytics.export");
  const path = `?${new URLSearchParams(range)}`;
  const enabled = Boolean(range.from && range.to && range.from <= range.to);
  const result = useCommerce<SalesReport>(
    enabled ? `/analytics${path}` : undefined,
  );
  const data = result.data;
  return (
    <PageContainer>
      <PageHeader
        title="Sales reports"
        description="Compare settled revenue and activity over time."
        actions={
          canExport && (
            <Button
              disabled={!data}
              onClick={() => {
                setError("");
                void downloadFile(
                  `/commerce/analytics/export${path}`,
                  "sales-report.csv",
                ).catch((error) => setError(error.message));
              }}
            >
              Export daily sales CSV
            </Button>
          )
        }
      />
      <DateRangePicker value={range} onChange={setRange} />
      {error && <ValidationMessage>{error}</ValidationMessage>}
      {!enabled ? (
        <ValidationMessage>Choose a valid date range.</ValidationMessage>
      ) : result.isPending ? (
        <LoadingState />
      ) : result.isError ? (
        <ErrorState
          title="Reports unavailable"
          description={result.error.message}
        />
      ) : (
        data && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard
                label="Customers"
                value={String(data.customers)}
                detail={`${data.newCustomers} new · ${data.returning} returning in the period`}
              />
              <MetricCard
                label="Inventory valuation"
                value={minorMoney(data.valuation, data.currency)}
              />
              <MetricCard
                label="Refunds"
                value={minorMoney(data.current.refunds, data.currency)}
              />
              <MetricCard
                label="Settled revenue"
                value={minorMoney(data.current.revenue, data.currency)}
                detail={`Prior period ${minorMoney(data.previous.revenue, data.currency)}`}
              />
            </div>
            <RevenueChart
              currency={data.currency}
              points={data.trends.map((item) => ({
                date: item._id,
                revenue: item.revenue / 100,
              }))}
            />
            <div className="grid gap-4 lg:grid-cols-2">
              {[
                {
                  title: "Best-selling products",
                  entries: data.products.map((item) => [
                    item._id,
                    `${item.units} units · ${minorMoney(item.revenue, data.currency)}`,
                  ]),
                },
                {
                  title: "Sales by category",
                  entries: data.categories.map((item) => [
                    item._id,
                    minorMoney(item.revenue, data.currency),
                  ]),
                },
                {
                  title: "Sales by payment method",
                  entries: data.methods.map((item) => [
                    item._id,
                    minorMoney(item.revenue, data.currency),
                  ]),
                },
                {
                  title: "Coupon activity",
                  entries: data.coupons.map((item) => [
                    item._id,
                    `${item.orders} orders`,
                  ]),
                },
              ].map((group) => (
                <ContentCard key={group.title}>
                  <SectionHeader title={group.title} />
                  {!group.entries.length ? (
                    <EmptyState title="No records in this range" />
                  ) : (
                    <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                      {group.entries.map(([label, value], index) => (
                        <div className="contents" key={index}>
                          <dt>{label}</dt>
                          <dd className="text-right">{value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </ContentCard>
              ))}
            </div>
          </>
        )
      )}
    </PageContainer>
  );
}
