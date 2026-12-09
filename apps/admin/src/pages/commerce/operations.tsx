import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { PageResult, ShopOrder, ShopAddress } from "@ecommerce/types";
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
  primaryClass,
} from "@ecommerce/ui/components/page";
import {
  InputField,
  SelectField,
  ValidationMessage,
} from "@ecommerce/ui/components/fields";
import { ConfirmDialog, Drawer } from "@ecommerce/ui/components/overlays";
import type { ColumnDef } from "@ecommerce/ui/components/data-table";
import { minorMoney } from "@ecommerce/ui/components/shop-sections";
import { downloadFile } from "../../auth/client";
import { useCan } from "../../auth/context";
import {
  commerce,
  CommerceList,
  itemOptions,
  options,
  RecordForm,
  useCommerce,
  useTaxonomy,
  withNone,
  type Draft,
  type Field,
} from "./shared";

type InventoryRow = {
  id: string;
  sku: string;
  warehouse: string;
  onHand: number;
  reserved: number;
  available: number;
  low: number;
};
type Movement = {
  id: string;
  sku: string;
  quantity: number;
  type: string;
  createdAt: string;
  warehouse: string;
};
const inventoryColumns: ColumnDef<InventoryRow>[] = [
  { accessorKey: "sku", header: "SKU" },
  { accessorKey: "warehouse", header: "Warehouse" },
  { accessorKey: "onHand", header: "On hand" },
  { accessorKey: "reserved", header: "Reserved" },
  {
    accessorKey: "available",
    header: "Available",
    cell: ({ row }: { row: { original: InventoryRow } }) => (
      <StatusBadge
        tone={
          row.original.available <= row.original.low ? "warning" : "neutral"
        }
      >
        {row.original.available}
      </StatusBadge>
    ),
  },
].map((item) => ({
  ...item,
  enableSorting: false,
})) as ColumnDef<InventoryRow>[];
export function InventoryPage() {
  const query = useQueryClient();
  const warehouse = useTaxonomy("warehouses");
  const warehouseOptions = itemOptions(warehouse.data?.items);
  const [form, setForm] = useState<"adjust" | "transfer" | "bulk">();
  const [selected, setSelected] = useState<InventoryRow>();
  const [filter, setFilter] = useState("");
  const [low, setLow] = useState(false);
  const [history, setHistory] = useState("");
  const [notice, setNotice] = useState("");
  const mayAdjust = useCan("inventory.adjust"),
    mayTransfer = useCan("inventory.transfer");
  const changes = useCommerce<PageResult<Movement>>(
    history
      ? `/movements?sku=${encodeURIComponent(history)}&pageSize=50`
      : undefined,
  );
  const columns = inventoryColumns.map((column) =>
    "accessorKey" in column && column.accessorKey === "warehouse"
      ? {
          ...column,
          cell: ({ row }: { row: { original: InventoryRow } }) =>
            warehouseOptions.find(
              (item) => item.value === row.original.warehouse,
            )?.label ?? row.original.warehouse,
        }
      : column,
  );
  const warehouses = withNone(warehouseOptions);
  const fields: Field[] =
    form === "bulk"
      ? [
          {
            key: "batch",
            label: "Adjustments",
            type: "json",
            help: "Array of objects with SKU (sku), warehouse ID (warehouse), quantity, and optional low and note.",
          },
        ]
      : [
          { key: "sku", label: "Sellable SKU", required: true },
          ...(form === "transfer"
            ? [
                {
                  key: "from",
                  label: "From warehouse",
                  type: "select",
                  options: warehouses,
                  required: true,
                } as const,
                {
                  key: "to",
                  label: "To warehouse",
                  type: "select",
                  options: warehouses,
                  required: true,
                } as const,
              ]
            : [
                {
                  key: "warehouse",
                  label: "Warehouse",
                  type: "select",
                  options: warehouses,
                  required: true,
                } as const,
              ]),
          {
            key: "quantity",
            label:
              form === "transfer"
                ? "Units to transfer"
                : "Adjustment (+ or − units)",
            type: "number",
            required: true,
          },
          ...(form === "transfer"
            ? []
            : [
                {
                  key: "low",
                  label: "Low-stock threshold",
                  type: "number",
                } as const,
                { key: "note", label: "Reason" },
              ]),
        ];
  return (
    <>
      <CommerceList
        title="Inventory"
        path="/stock"
        columns={columns}
        filter={new URLSearchParams({
          ...(filter && { warehouse: filter }),
          ...(low && { low: "true" }),
        }).toString()}
        actions={
          <>
            {mayAdjust && (
              <>
                <Button
                  onClick={() => {
                    setSelected(undefined);
                    setForm("bulk");
                  }}
                >
                  Bulk adjustments
                </Button>
                <Button
                  className={primaryClass}
                  onClick={() => {
                    setSelected(undefined);
                    setForm("adjust");
                  }}
                >
                  Adjust stock
                </Button>
              </>
            )}
            {mayTransfer && (
              <Button
                onClick={() => {
                  setSelected(undefined);
                  setForm("transfer");
                }}
              >
                Transfer stock
              </Button>
            )}
          </>
        }
        tools={
          <div className="flex flex-wrap items-end gap-3">
            <SelectField
              label="Warehouse filter"
              options={[
                { label: "All warehouses", value: "" },
                ...warehouseOptions,
              ]}
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
            <Button aria-pressed={low} onClick={() => setLow(!low)}>
              {low ? "Show all stock" : "Low stock only"}
            </Button>
          </div>
        }
        rowActions={(row) => [
          { label: "Movement history", run: () => setHistory(row.sku) },
          ...(mayAdjust
            ? [
                {
                  label: "Adjust stock",
                  run: () => {
                    setSelected(row);
                    setForm("adjust");
                  },
                },
              ]
            : []),
          ...(mayTransfer
            ? [
                {
                  label: "Transfer stock",
                  run: () => {
                    setSelected(row);
                    setForm("transfer");
                  },
                },
              ]
            : []),
        ]}
      />
      <Drawer
        title={form === "transfer" ? "Transfer stock" : "Adjust stock"}
        open={Boolean(form)}
        onOpenChange={(open) => {
          if (!open) setForm(undefined);
        }}
      >
        {form && (
          <RecordForm
            key={form + selected?.id}
            fields={fields}
            initial={
              form === "bulk"
                ? { batch: [] }
                : form === "transfer"
                  ? {
                      sku: selected?.sku ?? "",
                      from: selected?.warehouse ?? "",
                      to: "",
                      quantity: 1,
                    }
                  : {
                      sku: selected?.sku ?? "",
                      warehouse: selected?.warehouse ?? "",
                      quantity: 0,
                      ...(selected && { low: selected.low }),
                      note: "",
                    }
            }
            save={async (value) => {
              const clean = Object.fromEntries(
                Object.entries(value).filter(([, value]) => value !== null),
              );
              await commerce(
                form === "transfer" ? "/stock/transfer" : "/stock/adjust",
                { method: "POST", body: form === "bulk" ? value.batch : clean },
              );
              await query.invalidateQueries({ queryKey: ["commerce"] });
              setForm(undefined);
              setNotice("Stock updated.");
            }}
          />
        )}
      </Drawer>
      <Drawer
        title={`Movements · ${history}`}
        open={Boolean(history)}
        onOpenChange={(open) => {
          if (!open) setHistory("");
        }}
      >
        {changes.isPending ? (
          <LoadingState />
        ) : changes.isError ? (
          <ErrorState
            title="Could not load movements"
            description={changes.error.message}
          />
        ) : !changes.data.items.length ? (
          <EmptyState title="No movements" />
        ) : (
          <ul className="divide-y">
            {changes.data.items.map((item) => (
              <li
                className="flex justify-between gap-2 py-3 text-sm"
                key={item.id}
              >
                <span>
                  {item.type} · {new Date(item.createdAt).toLocaleString()}
                </span>
                <span>
                  {item.quantity > 0 ? "+" : ""}
                  {item.quantity}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Drawer>
      {notice && (
        <p role="status" className="mx-6 mb-4 text-sm text-success">
          {notice}
        </p>
      )}
    </>
  );
}

export function PurchaseOrdersPage() {
  const records = useCommerce<
    {
      id: string;
      number: string;
      supplier: string;
      warehouse: string;
      status: string;
      note: string;
      lines: { sku: string; quantity: number }[];
    }[]
  >("/purchase-orders");
  const supplier = useTaxonomy("suppliers"),
    warehouse = useTaxonomy("warehouses");
  const manage = useCan("operations.manage"),
    receive = useCan("operations.manage", "inventory.adjust");
  const [newOrder, setNew] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <PageContainer>
      <PageHeader
        title="Purchase orders"
        actions={
          manage && (
            <Button className={primaryClass} onClick={() => setNew(true)}>
              Create purchase order
            </Button>
          )
        }
      />
      {records.isPending ? (
        <LoadingState />
      ) : records.isError ? (
        <ErrorState
          title="Unable to load purchase orders"
          description={records.error.message}
        />
      ) : !records.data.length ? (
        <EmptyState title="No purchase orders" />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {records.data.map((item) => (
            <ContentCard className="grid gap-2" key={item.id}>
              <SectionHeader
                title={item.number}
                actions={<StatusBadge>{item.status}</StatusBadge>}
              />
              <p className="text-sm">
                {supplier.data?.items.find((row) => row.id === item.supplier)
                  ?.name ?? item.supplier}
              </p>
              <ul className="text-sm text-muted-foreground">
                {item.lines.map((line, index) => (
                  <li key={index}>
                    {line.sku} × {line.quantity}
                  </li>
                ))}
              </ul>
              {receive && item.status === "open" && (
                <ConfirmDialog
                  title="Receive all purchase stock?"
                  trigger={
                    <Button className="justify-self-start">
                      Receive stock
                    </Button>
                  }
                  onConfirm={() => {
                    void commerce(`/purchase-orders/${item.id}/receive`, {
                      method: "POST",
                    })
                      .then(() => records.refetch())
                      .then(() => setMessage("Stock received."))
                      .catch((error) => setMessage(error.message));
                  }}
                />
              )}
            </ContentCard>
          ))}
        </div>
      )}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      <Drawer
        title="Create purchase order"
        open={newOrder}
        onOpenChange={setNew}
      >
        {newOrder && (
          <RecordForm
            fields={[
              {
                key: "supplier",
                label: "Supplier",
                type: "select",
                options: withNone(itemOptions(supplier.data?.items)),
                required: true,
              },
              {
                key: "warehouse",
                label: "Warehouse",
                type: "select",
                options: withNone(itemOptions(warehouse.data?.items)),
                required: true,
              },
              {
                key: "lines",
                label: "Purchase lines",
                type: "json",
                help: "Enter objects with sku and quantity.",
              },
              { key: "note", label: "Note", type: "textarea" },
            ]}
            initial={{
              supplier: "",
              warehouse: "",
              note: "",
              lines: [{ sku: "", quantity: 1 }],
            }}
            save={async (body) => {
              await commerce("/purchase-orders", { method: "POST", body });
              await records.refetch();
              setNew(false);
            }}
          />
        )}
      </Drawer>
    </PageContainer>
  );
}

export const emptyAddress: ShopAddress = {
  name: "",
  line: "",
  city: "",
  region: "",
  postalCode: "",
  country: "IN",
  phone: "",
};
export function checkoutIdentity() {
  return {
    key: crypto.randomUUID(),
    proof: btoa(
      String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))),
    )
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, ""),
  };
}
const orderColumns: ColumnDef<ShopOrder>[] = [
  { accessorKey: "number", header: "Order", size: 220, enableSorting: false },
  { accessorKey: "email", header: "Email", size: 200, enableSorting: false },
  {
    accessorKey: "status",
    header: "Fulfilment",
    enableSorting: false,
    cell: ({ row }) => (
      <StatusBadge
        tone={row.original.status === "delivered" ? "success" : "info"}
      >
        {row.original.status}
      </StatusBadge>
    ),
  },
  {
    accessorKey: "paymentStatus",
    header: "Payment",
    enableSorting: false,
    cell: ({ row }) => <StatusBadge>{row.original.paymentStatus}</StatusBadge>,
  },
  {
    accessorKey: "total",
    header: "Total",
    enableSorting: false,
    cell: ({ row }) => minorMoney(row.original.total, row.original.currency),
  },
];
const nextStatus: Record<string, string> = {
  confirmed: "processing",
  processing: "packed",
  packed: "shipped",
  shipped: "delivered",
};

function printOrder(order: ShopOrder, invoice: boolean) {
  const popup = window.open("", "_blank");
  if (!popup) throw new Error("Allow pop-ups to print.");
  popup.opener = null;
  const document = popup.document;
  document.title = invoice
    ? `Invoice ${order.number}`
    : `Packing slip ${order.number}`;
  const add = (tag: string, text: string) => {
    const element = document.createElement(tag);
    element.textContent = text;
    document.body.append(element);
  };
  add("h1", document.title);
  add(
    "p",
    [
      order.address.name,
      order.address.line,
      order.address.city,
      order.address.region,
      order.address.postalCode,
      order.address.country,
    ].join(", "),
  );
  for (const item of order.lines)
    add(
      "p",
      `${item.quantity} × ${item.name} ${item.variant} (${item.sku})${invoice ? ` — ${minorMoney(item.merchandise, order.currency)}` : ""}`,
    );
  if (invoice) {
    add(
      "p",
      `Discount ${minorMoney(order.discount, order.currency)} · Tax ${minorMoney(order.tax, order.currency)} · Shipping ${minorMoney(order.shipping, order.currency)}`,
    );
    add(
      "p",
      `Total ${minorMoney(order.total, order.currency)} · Payment ${order.paymentStatus}`,
    );
  }
  popup.focus();
  popup.print();
}

function OrderDetail({ id }: { id: string }) {
  const refundAttempt = useRef<{ amount: unknown; key: string }>(undefined);
  const result = useCommerce<ShopOrder>(`/orders/${id}`);
  const mayUpdate = useCan("orders.update"),
    mayCancel = useCan("orders.cancel"),
    mayRefund = useCan("orders.refund");
  const [tracking, setTracking] = useState(""),
    [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const query = useQueryClient();
  async function action(path: string, body?: unknown) {
    setPending(true);
    setMessage("");
    try {
      await commerce(`/orders/${id}${path}`, { method: "POST", body });
      await query.invalidateQueries({ queryKey: ["commerce"] });
      setMessage("Order updated.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Order update failed.",
      );
    } finally {
      setPending(false);
    }
  }
  if (result.isPending) return <LoadingState />;
  if (result.isError)
    return (
      <ErrorState
        title="Unable to load order"
        description={result.error.message}
      />
    );
  const order = result.data;
  const next = nextStatus[order.status];
  return (
    <div className="grid gap-5">
      <SectionHeader
        title={order.number}
        description={order.email}
        actions={<StatusBadge>{order.status}</StatusBadge>}
      />
      <div className="grid gap-1 text-sm">
        <p>
          {order.address.name} · {order.address.line}, {order.address.city}
        </p>
        <p>Payment: {order.paymentStatus}</p>
        <p>Tracking: {order.tracking || "—"}</p>
        {order.flagged && (
          <StatusBadge tone="warning">Review requested</StatusBadge>
        )}
        {Boolean(order.tags?.length) && <p>{order.tags?.join(", ")}</p>}
      </div>
      <ul className="divide-y text-sm">
        {order.lines.map((item) => (
          <li className="flex justify-between gap-2 py-2" key={item.sku}>
            <span>
              {item.name} {item.variant} × {item.quantity}
            </span>
            <span>{minorMoney(item.merchandise, order.currency)}</span>
          </li>
        ))}
      </ul>
      <p className="font-semibold">
        Total {minorMoney(order.total, order.currency)}
      </p>
      {mayUpdate && next && (
        <div className="grid gap-2">
          {next === "shipped" && (
            <InputField
              label="Tracking reference"
              value={tracking}
              onChange={(event) => setTracking(event.target.value)}
            />
          )}
          <Button
            disabled={
              pending ||
              (next === "shipped" &&
                order.lines.some((line) => line.physical) &&
                !tracking.trim())
            }
            className={primaryClass}
            onClick={() =>
              void action("/transition", { status: next, tracking })
            }
          >
            Mark {next}
          </Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {mayCancel &&
          ["pending", "confirmed", "processing", "packed"].includes(
            order.status,
          ) && (
            <ConfirmDialog
              title="Cancel this order?"
              description="Stock reservations are released and a paid balance is refunded in the demonstration ledger."
              trigger={<Button disabled={pending}>Cancel order</Button>}
              onConfirm={() => void action("/cancel")}
            />
          )}
        <Button
          onClick={() => {
            try {
              printOrder(order, true);
            } catch (error) {
              setMessage((error as Error).message);
            }
          }}
        >
          Print invoice
        </Button>
        <Button
          onClick={() => {
            try {
              printOrder(order, false);
            } catch (error) {
              setMessage((error as Error).message);
            }
          }}
        >
          Packing slip
        </Button>
      </div>
      {mayUpdate && (
        <RecordForm
          key={order.notes}
          fields={[
            { key: "notes", label: "Internal order notes", type: "textarea" },
          ]}
          initial={{ notes: order.notes ?? "" }}
          save={async (body) => {
            await commerce(`/orders/${id}/notes`, { method: "PUT", body });
            await result.refetch();
          }}
        />
      )}
      {mayRefund &&
        ["paid", "partially-refunded"].includes(order.paymentStatus) &&
        order.total > order.refunded && (
          <RecordForm
            fields={[
              {
                key: "amount",
                label: "Refund amount (minor units)",
                type: "number",
                required: true,
              },
            ]}
            initial={{ amount: order.total - order.refunded }}
            label="Record refund"
            save={async (body) => {
              if (
                !refundAttempt.current ||
                refundAttempt.current.amount !== body.amount
              )
                refundAttempt.current = {
                  amount: body.amount,
                  key: crypto.randomUUID(),
                };
              await commerce(`/orders/${id}/refunds`, {
                method: "POST",
                body: { ...body, key: refundAttempt.current.key },
              });
              refundAttempt.current = undefined;
              await result.refetch();
            }}
          />
        )}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      <section>
        <h3 className="mb-2 font-semibold">Timeline</h3>
        <ol className="grid gap-2 border-l pl-3 text-sm">
          {order.timeline.map((event, index) => (
            <li key={index}>
              <strong>{event.status}</strong> ·{" "}
              {new Date(event.at).toLocaleString()}
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h3 className="mb-2 font-semibold">Payment records</h3>
        {order.payments?.map((payment) => (
          <p key={payment.id} className="text-sm">
            {payment.kind} · {payment.status} ·{" "}
            {minorMoney(payment.amount, order.currency)}
          </p>
        ))}
      </section>
    </div>
  );
}

export function OrdersPage() {
  const [selected, setSelected] = useState("");
  const [status, setStatus] = useState("");
  const [creating, setCreating] = useState(false);
  const canCreate = useCan("orders.create");
  const query = useQueryClient();
  const manualAttempt = useRef<{
    signature: string;
    identity: ReturnType<typeof checkoutIdentity>;
  }>(undefined);
  return (
    <>
      <CommerceList
        title="Orders"
        path="/orders"
        columns={orderColumns}
        filter={status ? `status=${status}` : ""}
        tools={
          <SelectField
            label="Fulfilment status"
            options={[
              { label: "All statuses", value: "" },
              ...options([
                "pending",
                "confirmed",
                "processing",
                "packed",
                "shipped",
                "delivered",
                "cancelled",
              ]),
            ]}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          />
        }
        actions={
          canCreate && (
            <Button className={primaryClass} onClick={() => setCreating(true)}>
              Create manual order
            </Button>
          )
        }
        rowActions={(row) => [
          { label: "View order", run: () => setSelected(row.id) },
        ]}
      />
      <Drawer
        title="Order detail"
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected("");
        }}
      >
        {selected && <OrderDetail key={selected} id={selected} />}
      </Drawer>
      <Drawer title="Manual order" open={creating} onOpenChange={setCreating}>
        {creating && (
          <RecordForm
            fields={[
              { key: "email", label: "Order email", required: true },
              { key: "customer", label: "Customer ID (optional)" },
              {
                key: "items",
                label: "Order lines",
                type: "json",
                help: "Use sku and quantity keys.",
              },
              { key: "address", label: "Shipping address", type: "json" },
              { key: "codes", label: "Coupon codes", type: "json" },
              {
                key: "method",
                label: "Payment",
                type: "select",
                options: options(["mock", "cod"]),
                required: true,
              },
            ]}
            initial={{
              email: "",
              items: [{ sku: "", quantity: 1 }],
              codes: [],
              address: emptyAddress,
              method: "cod",
              customer: "",
            }}
            save={async ({ customer, ...body }) => {
              const details = {
                ...body,
                ...(typeof customer === "string" && customer
                  ? { customer }
                  : {}),
              };
              const signature = JSON.stringify(details);
              if (manualAttempt.current?.signature !== signature)
                manualAttempt.current = {
                  signature,
                  identity: checkoutIdentity(),
                };
              const result = await commerce<ShopOrder>("/orders", {
                method: "POST",
                body: { ...details, ...manualAttempt.current.identity },
              });
              manualAttempt.current = undefined;
              setCreating(false);
              setSelected(result.id);
              await query.invalidateQueries({ queryKey: ["commerce"] });
            }}
          />
        )}
      </Drawer>
    </>
  );
}
export function ReturnsPage() {
  const result = useCommerce<NonNullable<ShopOrder["returns"]>>("/returns");
  const allowed = useCan("orders.update", "inventory.adjust");
  const [error, setError] = useState("");
  return (
    <PageContainer>
      <PageHeader title="Returns" />
      {error && <ValidationMessage>{error}</ValidationMessage>}
      {result.isPending ? (
        <LoadingState />
      ) : result.isError ? (
        <ErrorState
          title="Unable to load returns"
          description={result.error.message}
        />
      ) : !result.data.length ? (
        <EmptyState title="No return requests" />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {result.data.map((item) => (
            <ContentCard key={item.id} className="grid gap-3">
              <SectionHeader
                title={item.reason}
                description={item.order}
                actions={<StatusBadge>{item.status}</StatusBadge>}
              />
              <p className="text-sm">
                {item.lines
                  .map((line) => `${line.sku} × ${line.quantity}`)
                  .join(" · ")}
              </p>
              {allowed && item.status === "requested" && (
                <div className="flex gap-2">
                  {["received", "rejected"].map((status) => (
                    <ConfirmDialog
                      key={status}
                      title={`Mark return ${status}?`}
                      trigger={<Button className="capitalize">{status}</Button>}
                      onConfirm={() => {
                        setError("");
                        void commerce(`/returns/${item.id}/resolve`, {
                          method: "POST",
                          body: { status },
                        })
                          .then(() => result.refetch())
                          .catch((error) => setError(error.message));
                      }}
                    />
                  ))}
                </div>
              )}
            </ContentCard>
          ))}
        </div>
      )}
    </PageContainer>
  );
}

type Customer = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  active: boolean;
  addresses: ShopAddress[];
  notes?: string;
  tags: string[];
  groups: string[];
};
const customers: ColumnDef<Customer>[] = [
  { accessorKey: "firstName", header: "First name", enableSorting: false },
  { accessorKey: "lastName", header: "Last name", enableSorting: false },
  { accessorKey: "email", header: "Email", size: 220, enableSorting: false },
  {
    accessorKey: "active",
    header: "Status",
    enableSorting: false,
    cell: ({ row }) => (
      <StatusBadge>{row.original.active ? "Active" : "Disabled"}</StatusBadge>
    ),
  },
];
function CustomerDetail({ id }: { id: string }) {
  const detail = useCommerce<{
    customer: Customer;
    orders: ShopOrder[];
    lifetime: { currency: string; net: number }[];
  }>(`/customers/${id}`);
  const update = useCan("customers.update");
  const query = useQueryClient();
  if (detail.isPending) return <LoadingState />;
  if (detail.isError)
    return (
      <ErrorState
        title="Unable to load customer"
        description={detail.error.message}
      />
    );
  const { customer, orders, lifetime } = detail.data;
  const fields: Field[] = [
    { key: "firstName", label: "First name", required: true },
    { key: "lastName", label: "Last name", required: true },
    { key: "active", label: "Active account", type: "boolean" },
    { key: "notes", label: "Internal notes", type: "textarea" },
    { key: "tags", label: "Tags", type: "json" },
    { key: "groups", label: "Groups", type: "json" },
    { key: "addresses", label: "Addresses", type: "json" },
  ];
  const initial: Draft = {
    firstName: customer.firstName,
    lastName: customer.lastName,
    active: customer.active,
    notes: customer.notes ?? "",
    tags: customer.tags,
    groups: customer.groups,
    addresses: customer.addresses,
  };
  return (
    <div className="grid gap-4">
      <SectionHeader
        title={`${customer.firstName} ${customer.lastName}`}
        description={customer.email}
      />
      {update && (
        <RecordForm
          fields={fields}
          initial={initial}
          save={async (body) => {
            await commerce(`/customers/${id}`, { method: "PUT", body });
            await query.invalidateQueries({ queryKey: ["commerce"] });
          }}
        />
      )}
      <SectionHeader
        title="Purchase history"
        description={
          lifetime.length
            ? lifetime
                .map((item) => minorMoney(item.net, item.currency))
                .join(" · ")
            : "No settled purchases"
        }
      />
      <ul className="divide-y text-sm">
        {orders.map((order) => (
          <li key={order.id} className="py-2">
            {order.number} · {order.status} ·{" "}
            {minorMoney(order.total, order.currency)}
          </li>
        ))}
      </ul>
    </div>
  );
}
export function CustomersPage() {
  const [selected, setSelected] = useState("");
  const [active, setActive] = useState("");
  const [group, setGroup] = useState("");
  const mayExport = useCan("customers.export"),
    [error, setError] = useState("");
  return (
    <>
      <CommerceList
        title="Customers"
        path="/customers"
        columns={customers}
        filter={new URLSearchParams({
          ...(active && { active }),
          ...(group && { group }),
        }).toString()}
        tools={
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField
              label="Status"
              options={[
                { label: "All", value: "" },
                { label: "Active", value: "true" },
                { label: "Disabled", value: "false" },
              ]}
              value={active}
              onChange={(event) => setActive(event.target.value)}
            />
            <InputField
              label="Group"
              value={group}
              onChange={(event) => setGroup(event.target.value)}
            />
            {error && <ValidationMessage>{error}</ValidationMessage>}
          </div>
        }
        actions={
          mayExport && (
            <Button
              onClick={() =>
                void downloadFile(
                  "/commerce/customers/export",
                  "customers.csv",
                ).catch((error) => setError(error.message))
              }
            >
              Export CSV
            </Button>
          )
        }
        rowActions={(row) => [
          { label: "View customer", run: () => setSelected(row.id) },
        ]}
      />
      <Drawer
        title="Customer profile"
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected("");
        }}
      >
        {selected && <CustomerDetail key={selected} id={selected} />}
      </Drawer>
    </>
  );
}
