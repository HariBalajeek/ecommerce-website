import {
  ContentCard,
  EmptyState,
  SectionHeader,
} from "@ecommerce/ui/components/page";

export function RevenueChart({
  points,
  currency = "USD",
}: {
  points: { date: string; revenue: number }[];
  currency?: string;
}) {
  const highest = Math.max(1, ...points.map((point) => point.revenue));
  const step = 10 ** Math.max(0, Math.floor(Math.log10(highest)) - 1);
  const max = Math.ceil(highest / step) * step;
  const formatted = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  });
  const coordinates = points.map(
    (point, index) =>
      [
        (index / Math.max(1, points.length - 1)) * 600,
        150 - (point.revenue / max) * 150,
      ] as const,
  );
  return (
    <ContentCard className="grid gap-4">
      <SectionHeader
        title="Revenue over time"
        description={`Revenue in ${currency}`}
      />
      {points.length ? (
        <>
          <div className="flex min-w-0 gap-3" aria-hidden="true">
            <div className="flex shrink-0 flex-col justify-between pb-1 text-right text-xs text-muted-foreground">
              {[1, 0.75, 0.5, 0.25, 0].map((mark) => (
                <span key={mark}>
                  {max * mark >= 1000
                    ? `${Number(((max * mark) / 1000).toFixed(1))}k`
                    : max * mark}
                </span>
              ))}
            </div>
            <div className="min-w-0 flex-1">
              <svg
                viewBox="0 0 600 150"
                preserveAspectRatio="none"
                className="h-40 w-full overflow-visible"
              >
                {[0, 37.5, 75, 112.5, 150].map((y) => (
                  <line
                    key={y}
                    x1="0"
                    x2="600"
                    y1={y}
                    y2={y}
                    stroke="var(--border)"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
                <polygon
                  points={`0,150 ${coordinates.map((pair) => pair.join(",")).join(" ")} ${coordinates.at(-1)?.[0] ?? 0},150`}
                  fill="var(--accent)"
                />
                <polyline
                  points={coordinates.map((pair) => pair.join(",")).join(" ")}
                  fill="none"
                  stroke="var(--primary)"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
                {coordinates.map(([x, y], index) => (
                  <circle
                    key={index}
                    cx={x}
                    cy={y}
                    r="3"
                    fill="var(--primary)"
                  />
                ))}
              </svg>
            </div>
          </div>
          <div
            className="flex justify-between gap-1 pl-8 text-xs text-muted-foreground"
            aria-hidden="true"
          >
            {points
              .filter(
                (_, index) =>
                  index === 0 ||
                  index === points.length - 1 ||
                  (index % Math.max(2, Math.ceil(points.length / 4)) === 0 &&
                    index < points.length - 2),
              )
              .map((point) => (
                <span key={point.date}>
                  {new Intl.DateTimeFormat("en-US", {
                    month: "short",
                    day: "numeric",
                    timeZone: "UTC",
                  }).format(new Date(point.date))}
                </span>
              ))}
          </div>
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer">View chart data</summary>
            <ul className="mt-2 grid grid-cols-2 gap-2">
              {points.map((point) => (
                <li key={point.date}>
                  {point.date} · {formatted.format(point.revenue)}
                </li>
              ))}
            </ul>
          </details>
        </>
      ) : (
        <EmptyState title="No revenue in this range" />
      )}
    </ContentCard>
  );
}

export function OrderStatusChart({
  statuses,
  total,
}: {
  statuses: { name: string; percent: number; color: string }[];
  total: number;
}) {
  let offset = 0;
  const stops = statuses.map((status) => {
    const start = offset;
    offset += status.percent;
    return `${status.color} ${start}% ${offset}%`;
  });
  return (
    <ContentCard className="grid gap-4">
      <SectionHeader
        title="Order status"
        description="Fulfilment status distribution"
      />
      {total > 0 && stops.length > 0 ? (
        <>
          <div
            className="mx-auto grid size-32 place-items-center rounded-full sm:size-36"
            style={{ background: `conic-gradient(${stops.join(", ")})` }}
          >
            <div className="grid size-[76%] place-content-center rounded-full bg-card text-center">
              <span className="text-2xl font-semibold tabular-nums">
                {total}
              </span>
              <span className="text-xs text-muted-foreground">Orders</span>
            </div>
          </div>
          <ul className="grid gap-1.5 text-xs">
            {statuses.map((status) => (
              <li key={status.name} className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: status.color }}
                />
                <span className="text-muted-foreground">{status.name}</span>
                <span className="ml-auto font-medium">{status.percent}%</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <EmptyState title="No orders in this range" />
      )}
    </ContentCard>
  );
}
