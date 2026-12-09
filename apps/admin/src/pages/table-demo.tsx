import { Fragment, useState } from "react";
import {
  Button,
  ContentCard,
  PageContainer,
  PageHeader,
  StatusBadge,
} from "@ecommerce/ui/components/page";
import { DataTable, type ColumnDef } from "@ecommerce/ui/components/data-table";
import { Drawer, Modal } from "@ecommerce/ui/components/overlays";
import {
  currency,
  orderTones,
  sampleOrders,
  type SampleOrder,
} from "../dashboard/sample-data";
import { usePreferences } from "../state/preferences-provider";
import { pageSizes } from "../state/preferences";

const columns: ColumnDef<SampleOrder>[] = [
  { accessorKey: "id", header: "Order", size: 130, enableHiding: false },
  { accessorKey: "customer", header: "Customer", size: 165 },
  { accessorKey: "date", header: "Date", size: 115 },
  {
    accessorKey: "status",
    header: "Status",
    size: 127,
    filterFn: "equalsString",
    cell: ({ row }) => (
      <StatusBadge tone={orderTones[row.original.status]}>
        {row.original.status}
      </StatusBadge>
    ),
  },
  {
    accessorKey: "amount",
    header: "Amount",
    size: 95,
    cell: ({ row }) => currency.format(row.original.amount),
  },
];
const statusOptions = Object.keys(orderTones).map((status) => ({
  value: status,
  label: status,
}));
const emptyTablePreferences = { columnVisibility: {}, columnSizing: {} };

export function TableDemoPage({ embedded = false }: { embedded?: boolean }) {
  const { preferences, update } = usePreferences();
  const [details, setDetails] = useState<SampleOrder>();
  const Container = embedded ? Fragment : PageContainer;
  return (
    <Container>
      {!embedded && (
        <PageHeader
          title="Data table demo"
          description="Explore sorting, filtering, selection, and column controls with sample order records."
          actions={<StatusBadge tone="info">Sample data</StatusBadge>}
        />
      )}
      <ContentCard>
        <DataTable
          label="sample orders"
          data={sampleOrders}
          columns={columns}
          getRowId={(row) => row.id}
          filters={[
            { column: "status", label: "Order status", options: statusOptions },
          ]}
          selectable
          density={preferences.density}
          defaultPageSize={preferences.pageSize}
          onPageSizeChange={(size) => {
            const sizeOption = pageSizes.find((option) => option === size);
            if (sizeOption) update((old) => ({ ...old, pageSize: sizeOption }));
          }}
          preferences={preferences.tables.sampleOrders ?? emptyTablePreferences}
          onPreferencesChange={(table) =>
            update((old) => ({
              ...old,
              tables: { ...old.tables, sampleOrders: table },
            }))
          }
          bulkActions={(ids) => (
            <Modal
              title="Selected sample records"
              description="Review the selected rows."
              trigger={<Button>Review selected</Button>}
            >
              <ul className="grid gap-1 text-sm">
                {ids.map((id) => (
                  <li key={id}>{id}</li>
                ))}
              </ul>
            </Modal>
          )}
          rowActions={(row) => [
            { label: "View sample record", run: () => setDetails(row) },
          ]}
        />
      </ContentCard>
      <Drawer
        title="Sample order details"
        description="Illustrative record from this table demonstration."
        open={Boolean(details)}
        onOpenChange={(open) => {
          if (!open) setDetails(undefined);
        }}
      >
        {details && (
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <dt>Order</dt>
            <dd>{details.id}</dd>
            <dt>Customer</dt>
            <dd>{details.customer}</dd>
            <dt>Date</dt>
            <dd>{details.date}</dd>
            <dt>Status</dt>
            <dd>{details.status}</dd>
            <dt>Amount</dt>
            <dd>{currency.format(details.amount)}</dd>
          </dl>
        )}
      </Drawer>
    </Container>
  );
}
