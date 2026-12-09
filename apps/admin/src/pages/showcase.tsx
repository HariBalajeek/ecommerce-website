import { Inbox } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import {
  Button,
  ContentCard,
  EmptyState,
  ErrorState,
  LoadingState,
  PageContainer,
  PageHeader,
  SectionHeader,
  StatusBadge,
  buttonClass,
  primaryClass,
} from "@ecommerce/ui/components/page";
import {
  ConfirmDialog,
  Drawer,
  NotificationToast,
  Tabs,
} from "@ecommerce/ui/components/overlays";
import { InputField, SearchInput } from "@ecommerce/ui/components/fields";
import { RevenueChart } from "../dashboard/charts";
import { TableDemoPage } from "./table-demo";
import { sampleDays } from "../dashboard/sample-data";

export default function ShowcasePage() {
  const [toast, setToast] = useState("");
  const tokens = [
    "background",
    "card",
    "primary",
    "secondary",
    "muted",
    "border",
    "success",
    "warning",
    "error",
    "info",
  ];
  return (
    <PageContainer>
      <PageHeader
        title="Component showcase"
        description="Internal reference for the commerce design system."
        actions={<StatusBadge>Development</StatusBadge>}
      />
      <Tabs
        label="Design system sections"
        items={[
          {
            id: "tokens",
            label: "Tokens",
            content: (
              <ContentCard className="grid gap-4">
                <SectionHeader title="Typography and color" />
                <p className="text-2xl font-semibold">Page title · 24 px</p>
                <p className="text-base font-medium">Body · 16 px</p>
                <p className="text-sm">Control text · 14 px</p>
                <p className="text-xs text-muted-foreground">
                  Supporting text · 12 px
                </p>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {tokens.map((token) => (
                    <li key={token} className="grid gap-1 text-xs">
                      <span
                        className="h-10 rounded-md border"
                        style={{ backgroundColor: `var(--${token})` }}
                      />
                      {token}
                    </li>
                  ))}
                </ul>
              </ContentCard>
            ),
          },
          { id: "table", label: "Table", content: <TableDemoPage embedded /> },
          {
            id: "form",
            label: "Form",
            content: (
              <ContentCard className="grid gap-4">
                <SectionHeader title="Sample form" />
                <form
                  className="grid max-w-md gap-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    setToast("Sample form validated");
                  }}
                >
                  <InputField label="Example field" required />
                  <Button type="submit" className="justify-self-start">
                    Validate example
                  </Button>
                </form>
                <Link
                  to="/demos/form"
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Open full form demo
                </Link>
              </ContentCard>
            ),
          },
          {
            id: "components",
            label: "Components",
            content: (
              <div className="grid gap-4">
                <ContentCard className="grid gap-4">
                  <SectionHeader title="Controls and overlays" />
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      className={primaryClass}
                      onClick={() => setToast("Preview notification")}
                    >
                      Show toast
                    </Button>
                    <Button disabled>Disabled button</Button>
                    <ConfirmDialog
                      trigger={<Button>Open dialog</Button>}
                      title="Confirm example?"
                      description="Preview the confirmation component."
                      onConfirm={() => setToast("Example confirmed")}
                    />
                    <Drawer
                      title="Drawer preview"
                      trigger={<Button>Open drawer</Button>}
                    >
                      <p className="text-sm text-muted-foreground">
                        Use this space for contextual details.
                      </p>
                    </Drawer>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <StatusBadge tone="success">Success</StatusBadge>
                    <StatusBadge tone="warning">Warning</StatusBadge>
                    <StatusBadge tone="error">Error</StatusBadge>
                    <StatusBadge tone="info">Information</StatusBadge>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <InputField label="Text input" placeholder="Type here" />
                    <SearchInput label="Example search" placeholder="Search…" />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link className={buttonClass} to="/demos/form">
                      Interactive form
                    </Link>
                    <Link className={buttonClass} to="/demos/table">
                      Interactive table
                    </Link>
                  </div>
                </ContentCard>
                <ContentCard>
                  <LoadingState label="Sample loading state" />
                  <EmptyState
                    title="Sample empty state"
                    icon={<Inbox size={18} />}
                  />
                  <ErrorState
                    title="Sample error state"
                    description="An example of a failed request."
                  />
                </ContentCard>
                <RevenueChart points={sampleDays} />
              </div>
            ),
          },
        ]}
      />
      {toast && (
        <NotificationToast message={toast} onDismiss={() => setToast("")} />
      )}
    </PageContainer>
  );
}
