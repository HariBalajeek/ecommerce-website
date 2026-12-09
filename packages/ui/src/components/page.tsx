import type { ComponentProps, ReactNode } from "react";
import { cn } from "../lib/utils";

export const buttonClass =
  "inline-flex min-h-(--control-height) items-center justify-center gap-2 rounded-md border bg-card px-3 py-1.5 text-sm font-medium hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50";
export const primaryClass =
  "border-transparent bg-primary text-primary-foreground hover:bg-primary/90";
export const iconButtonClass = cn(
  buttonClass,
  "size-9 shrink-0 border-transparent bg-transparent p-0 text-muted-foreground",
);
export const fieldClass =
  "min-h-(--control-height) w-full min-w-0 rounded-md border bg-card px-3 py-1.5 text-sm disabled:opacity-50 aria-invalid:border-error";

export function Button({
  className,
  type = "button",
  ...props
}: ComponentProps<"button">) {
  return (
    <button type={type} className={cn(buttonClass, className)} {...props} />
  );
}

export function PageContainer({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-(--content-width) grid-cols-1 gap-6 px-4 py-6 sm:px-7 lg:px-8">
      {children}
    </div>
  );
}

export function PageActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && <PageActions>{actions}</PageActions>}
    </header>
  );
}

export function SectionHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        {description && (
          <p className="mt-1 text-xs text-muted-foreground">{description}</p>
        )}
      </div>
      {actions}
    </header>
  );
}

export function ContentCard({
  className,
  ...props
}: ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "min-w-0 rounded-lg border bg-card p-5 text-card-foreground",
        className,
      )}
      {...props}
    />
  );
}

export type StatusTone = "neutral" | "success" | "warning" | "error" | "info";
const tones: Record<StatusTone, string> = {
  neutral: "bg-muted text-muted-foreground",
  success: "bg-success-surface text-success",
  warning: "bg-warning-surface text-warning",
  error: "bg-error-surface text-error",
  info: "bg-info-surface text-info",
};

export function StatusBadge({
  tone = "neutral",
  children,
}: {
  tone?: StatusTone;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function MetricCard({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string;
  detail?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <ContentCard className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">{label}</h2>
        {icon && (
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground">
            {icon}
          </span>
        )}
      </div>
      <p className="text-2xl font-semibold tracking-tight tabular-nums">
        {value}
      </p>
      {detail}
    </ContentCard>
  );
}

type StateProps = {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
};
export function EmptyState({ title, description, icon, action }: StateProps) {
  return (
    <div className="grid justify-items-center gap-3 px-4 py-12 text-center">
      {icon && (
        <span className="grid size-10 place-items-center rounded-md bg-accent text-accent-foreground">
          {icon}
        </span>
      )}
      <div>
        <p className="font-semibold">{title}</p>
        {description && (
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

export function ErrorState(props: StateProps) {
  return (
    <div role="alert" className="text-error">
      <EmptyState {...props} />
    </div>
  );
}

export function LoadingSkeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("h-4 rounded bg-muted", className)} />
  );
}

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="grid gap-3 p-4 text-sm text-muted-foreground">
      {label}
      <LoadingSkeleton />
      <LoadingSkeleton className="w-3/4" />
    </div>
  );
}
