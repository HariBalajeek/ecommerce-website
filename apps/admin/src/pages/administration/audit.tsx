import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { PageResult } from "@ecommerce/types";
import {
  Button,
  ContentCard,
  ErrorState,
  PageContainer,
  PageHeader,
  StatusBadge,
} from "@ecommerce/ui/components/page";
import {
  DataTable,
  type ColumnDef,
  type TableQuery,
} from "@ecommerce/ui/components/data-table";
import {
  FilterBar,
  InputField,
  SelectField,
  ValidationMessage,
} from "@ecommerce/ui/components/fields";
import { adminApi, downloadAudit, errorMessage } from "../../auth/client";
import { useAuth, useCan } from "../../auth/context";
import { usePreferences } from "../../state/preferences-provider";

type AuditEntry = {
  id: string;
  action: string;
  timestamp: string;
  actor: string | null;
  resource: string;
  resourceId: string | null;
  correlationId: string;
  outcome: string;
  summary: string;
};
const columns = (
  [
    {
      accessorKey: "timestamp",
      header: "Time",
      size: 165,
      cell: ({ row }) => new Date(row.original.timestamp).toLocaleString(),
    },
    { accessorKey: "action", header: "Action", size: 170, enableHiding: false },
    { accessorKey: "resource", header: "Resource", size: 100 },
    {
      accessorKey: "outcome",
      header: "Outcome",
      size: 100,
      cell: ({ row }) => (
        <StatusBadge
          tone={row.original.outcome === "success" ? "success" : "warning"}
        >
          {row.original.outcome}
        </StatusBadge>
      ),
    },
    { accessorKey: "actor", header: "Actor ID", size: 170 },
    { accessorKey: "summary", header: "Summary", size: 180 },
    { accessorKey: "correlationId", header: "Request ID", size: 190 },
  ] satisfies ColumnDef<AuditEntry>[]
).map((column) => ({ ...column, enableSorting: false }));

export function AuditPage() {
  const { user } = useAuth();
  const mayExport = useCan("audit.export");
  const { preferences } = usePreferences();
  const [query, setQuery] = useState<TableQuery>({
    globalFilter: "",
    columnFilters: [],
    sorting: [],
    pagination: { pageIndex: 0, pageSize: preferences.pageSize },
  });
  const [resource, setResource] = useState("");
  const [action, setAction] = useState("");
  const [exportError, setExportError] = useState("");
  const filter = new URLSearchParams({
    search: query.globalFilter,
    ...(resource && { resource }),
    ...(action && { action }),
  });
  const params = new URLSearchParams(filter);
  params.set("page", String(query.pagination.pageIndex + 1));
  params.set("pageSize", String(query.pagination.pageSize));
  const audit = useQuery({
    queryKey: ["admin", user?.id, "audit", params.toString()],
    queryFn: ({ signal }) =>
      adminApi<PageResult<AuditEntry>>(`/audit?${params}`, { signal }),
    placeholderData: (old) => old,
  });
  const reset = () =>
    setQuery((old) => ({
      ...old,
      pagination: { ...old.pagination, pageIndex: 0 },
    }));

  return (
    <PageContainer>
      <PageHeader
        title="Audit logs"
        description="Review recorded administrative actions. Export includes up to 5,000 matching entries."
        actions={
          mayExport && (
            <Button
              onClick={() => {
                setExportError("");
                void downloadAudit(`/audit/export?${filter}`).catch((failure) =>
                  setExportError(errorMessage(failure)),
                );
              }}
            >
              Export CSV
            </Button>
          )
        }
      />
      <ContentCard className="grid grid-cols-1 gap-4">
        <FilterBar>
          <SelectField
            label="Resource"
            value={resource}
            options={[
              { label: "All", value: "" },
              ...["user", "role", "session"].map((value) => ({
                label: value,
                value,
              })),
            ]}
            onChange={(event) => {
              setResource(event.target.value);
              reset();
            }}
          />
          <InputField
            label="Exact action"
            value={action}
            maxLength={100}
            onChange={(event) => {
              setAction(event.target.value);
              reset();
            }}
          />
        </FilterBar>
        {exportError && <ValidationMessage>{exportError}</ValidationMessage>}
        {audit.isError ? (
          <ErrorState
            title="Audit log unavailable"
            description={errorMessage(audit.error)}
            action={<Button onClick={() => void audit.refetch()}>Retry</Button>}
          />
        ) : (
          <DataTable
            label="audit logs"
            columns={columns}
            getRowId={(row) => row.id}
            data={audit.data?.items ?? []}
            mode={{
              query,
              onQueryChange: setQuery,
              rowCount: audit.data?.total ?? 0,
            }}
            loading={audit.isPending}
            density={preferences.density}
          />
        )}
      </ContentCard>
    </PageContainer>
  );
}
