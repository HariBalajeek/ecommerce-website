import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import type { PageResult, RoleRecord, StaffProfile } from "@ecommerce/types";
import {
  DataTable,
  type ColumnDef,
  type TableQuery,
} from "@ecommerce/ui/components/data-table";
import {
  Button,
  ContentCard,
  EmptyState,
  ErrorState,
  LoadingState,
  PageContainer,
  PageHeader,
  StatusBadge,
  primaryClass,
} from "@ecommerce/ui/components/page";
import {
  InputField,
  MultiSelectField,
  SelectField,
  ValidationMessage,
} from "@ecommerce/ui/components/fields";
import {
  ConfirmDialog,
  Drawer,
  NotificationToast,
} from "@ecommerce/ui/components/overlays";
import { adminApi, errorMessage } from "../../auth/client";
import { useAuth, useCan } from "../../auth/context";
import { usePreferences } from "../../state/preferences-provider";

const initialQuery: TableQuery = {
  globalFilter: "",
  columnFilters: [],
  sorting: [],
  pagination: { pageIndex: 0, pageSize: 10 },
};
const columns: ColumnDef<StaffProfile>[] = [
  {
    accessorKey: "firstName",
    header: "Name",
    enableHiding: false,
    size: 165,
    cell: ({ row }) => (
      <span className="font-medium">
        {row.original.firstName} {row.original.lastName}
      </span>
    ),
  },
  { accessorKey: "email", header: "Email", size: 205 },
  {
    accessorKey: "department",
    header: "Department",
    size: 135,
    enableSorting: false,
  },
  {
    accessorKey: "status",
    header: "Status",
    size: 110,
    cell: ({ row }) => (
      <StatusBadge
        tone={
          row.original.status === "active"
            ? "success"
            : row.original.status === "invited"
              ? "info"
              : "warning"
        }
      >
        {row.original.status}
      </StatusBadge>
    ),
  },
  {
    accessorKey: "lastLogin",
    header: "Last login",
    size: 154,
    cell: ({ row }) =>
      row.original.lastLogin
        ? new Date(row.original.lastLogin).toLocaleString()
        : "—",
  },
];
const statuses = [
  { value: "", label: "All statuses" },
  ...["active", "invited", "disabled"].map((value) => ({
    value,
    label: value,
  })),
];
const emptyPreferences = { columnVisibility: {}, columnSizing: {} };
type EditorMode = "create" | "invite" | "edit";

function StaffEditor({
  mode,
  staff,
  roles,
  allowAssign,
  onSaved,
}: {
  mode: EditorMode;
  staff?: StaffProfile;
  roles: RoleRecord[];
  allowAssign: boolean;
  onSaved: (message: string) => void;
}) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const profile = Object.fromEntries(
      [
        "firstName",
        "lastName",
        "phone",
        "jobTitle",
        "department",
        "imageRef",
      ].map((key) => [key, fields.get(key)]),
    );
    const identity = {
      email: fields.get("email"),
      roles: fields.getAll("roles"),
    };
    setSaving(true);
    setError("");
    try {
      if (mode === "edit") {
        await adminApi(`/staff/${staff?.id}`, {
          method: "PATCH",
          body: profile,
        });
        onSaved("Staff profile saved.");
      } else if (mode === "invite") {
        const result = await adminApi<{ delivery: string }>(
          "/staff/invitations",
          { method: "POST", body: { ...profile, ...identity } },
        );
        onSaved(
          result.delivery === "failed"
            ? "Invitation was created, but delivery failed."
            : "Invitation issued.",
        );
      } else {
        await adminApi("/staff", {
          method: "POST",
          body: { ...profile, ...identity, password: fields.get("password") },
        });
        onSaved("Staff account created.");
      }
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setSaving(false);
    }
  }
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <fieldset className="grid min-w-0 gap-3" disabled={saving}>
        <div className="grid gap-3 sm:grid-cols-2">
          <InputField
            name="firstName"
            label="First name"
            defaultValue={staff?.firstName}
            required
            maxLength={80}
          />
          <InputField
            name="lastName"
            label="Last name"
            defaultValue={staff?.lastName}
            required
            maxLength={80}
          />
        </div>
        {mode !== "edit" && (
          <InputField
            name="email"
            label="Email"
            type="email"
            autoComplete="off"
            required
            maxLength={254}
          />
        )}
        {mode === "create" && (
          <InputField
            name="password"
            label="Initial password"
            type="password"
            minLength={12}
            maxLength={128}
            required
            autoComplete="new-password"
          />
        )}
        <InputField
          name="phone"
          label="Phone"
          type="tel"
          defaultValue={staff?.phone}
          maxLength={40}
        />
        <InputField
          name="jobTitle"
          label="Job title"
          defaultValue={staff?.jobTitle}
          maxLength={100}
        />
        <InputField
          name="department"
          label="Department"
          defaultValue={staff?.department}
          maxLength={100}
        />
        <InputField
          name="imageRef"
          label="Profile image reference"
          defaultValue={staff?.imageRef}
          maxLength={250}
        />
        {mode !== "edit" && allowAssign && (
          <MultiSelectField
            name="roles"
            label="Assigned roles"
            options={roles
              .filter((role) => role.active && !role.protected)
              .map((role) => ({ value: role.id, label: role.name }))}
          />
        )}
      </fieldset>
      {error && <ValidationMessage>{error}</ValidationMessage>}
      <Button type="submit" className={primaryClass} disabled={saving}>
        {saving
          ? "Saving…"
          : mode === "invite"
            ? "Issue invitation"
            : "Save staff"}
      </Button>
    </form>
  );
}

function StaffDetails({
  id,
  roles,
  onSaved,
}: {
  id: string;
  roles: RoleRecord[];
  onSaved: (message: string) => void;
}) {
  const { user } = useAuth();
  const assign = useCan("roles.assign", "roles.read");
  const changeStatus = useCan("staff.deactivate");
  const revoke = useCan("sessions.revoke");
  const invite = useCan("staff.invite");
  const readAudit = useCan("audit.read");
  const activity = useQuery({
    queryKey: ["admin", user?.id, "staff-activity", id],
    enabled: readAudit,
    queryFn: ({ signal }) =>
      adminApi<{ id: string; timestamp: string; action: string }[]>(
        `/staff/${id}/activity`,
        { signal },
      ),
  });
  const details = useQuery({
    queryKey: ["admin", user?.id, "staff-details", id],
    queryFn: ({ signal }) => adminApi<StaffProfile>(`/staff/${id}`, { signal }),
  });
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const staff = details.data;
  async function modify(
    path: string,
    method: string,
    body: unknown,
    message: string,
  ) {
    setPending(true);
    setError("");
    try {
      await adminApi(`/staff/${id}${path}`, { method, body });
      await details.refetch();
      onSaved(message);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }
  if (details.isPending) return <LoadingState />;
  if (!staff)
    return (
      <ErrorState
        title="Could not load staff"
        description={errorMessage(details.error)}
        action={<Button onClick={() => void details.refetch()}>Retry</Button>}
      />
    );
  const protectedAccount = roles.some(
    (role) => role.protected && staff.roles.includes(role.id),
  );
  const activeRoles = roles.filter((role) => role.active && !role.protected);
  const delegated = activeRoles.filter((role) =>
    role.permissions.every((key) => user?.permissions.includes(key)),
  );
  return (
    <div className="grid gap-5">
      <div>
        <h2 className="font-semibold">
          {staff.firstName} {staff.lastName}
        </h2>
        <p className="break-all text-sm text-muted-foreground">{staff.email}</p>
      </div>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <dt>Status</dt>
        <dd>{staff.status}</dd>
        <dt>Invitation</dt>
        <dd>{staff.invitationStatus}</dd>
        <dt>Roles</dt>
        <dd className="break-words">
          {staff.roles.length
            ? staff.roles
                .map(
                  (id) =>
                    roles.find((role) => role.id === id)?.name ??
                    "Restricted role",
                )
                .join(", ")
            : "None"}
        </dd>
        <dt>Image reference</dt>
        <dd className="break-all">{staff.imageRef || "—"}</dd>
        <dt>Department</dt>
        <dd>{staff.department || "—"}</dd>
        <dt>Job title</dt>
        <dd>{staff.jobTitle || "—"}</dd>
        <dt>Phone</dt>
        <dd>{staff.phone || "—"}</dd>
        <dt>Last login</dt>
        <dd>
          {staff.lastLogin ? new Date(staff.lastLogin).toLocaleString() : "—"}
        </dd>
        <dt>Created</dt>
        <dd>{new Date(staff.createdAt).toLocaleDateString()}</dd>
        <dt>Updated</dt>
        <dd>{new Date(staff.updatedAt).toLocaleDateString()}</dd>
      </dl>
      {assign &&
        !protectedAccount &&
        staff.roles.every((id) =>
          roles.some(
            (role) =>
              role.id === id &&
              role.permissions.every((key) => user?.permissions.includes(key)),
          ),
        ) && (
          <form
            key={staff.roles.join(",")}
            className="grid gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void modify(
                "/roles",
                "PUT",
                { roles: new FormData(event.currentTarget).getAll("roles") },
                "Role assignments updated.",
              );
            }}
          >
            <MultiSelectField
              label="Assigned roles"
              name="roles"
              defaultValue={staff.roles}
              options={delegated.map((role) => ({
                value: role.id,
                label: role.name,
              }))}
              disabled={pending}
            />
            <Button type="submit" disabled={pending}>
              Save role assignments
            </Button>
          </form>
        )}
      <div className="flex flex-wrap gap-2">
        {changeStatus &&
          !protectedAccount &&
          staff.id !== user?.id &&
          staff.status !== "invited" && (
            <ConfirmDialog
              title={
                staff.status === "active"
                  ? "Deactivate this account?"
                  : "Activate this account?"
              }
              description="Deactivation revokes the staff member’s sessions."
              trigger={
                <Button disabled={pending}>
                  {staff.status === "active" ? "Deactivate" : "Activate"}
                </Button>
              }
              onConfirm={() =>
                void modify(
                  "/status",
                  "PUT",
                  { status: staff.status === "active" ? "disabled" : "active" },
                  "Account status updated.",
                )
              }
            />
          )}
        {invite && !protectedAccount && staff.status === "invited" && (
          <Button
            disabled={pending}
            onClick={() => {
              setPending(true);
              setError("");
              void adminApi<{ delivery: string }>(`/staff/${id}/invitation`, {
                method: "POST",
              })
                .then((result) =>
                  onSaved(
                    result.delivery === "failed"
                      ? "Invitation was reissued, but delivery failed."
                      : "Invitation reissued.",
                  ),
                )
                .catch((failure) => setError(errorMessage(failure)))
                .finally(() => setPending(false));
            }}
          >
            Reissue invitation
          </Button>
        )}
        {revoke && !protectedAccount && (
          <ConfirmDialog
            title="Revoke staff sessions?"
            description="The staff member will need to sign in again."
            trigger={<Button disabled={pending}>Revoke sessions</Button>}
            onConfirm={() =>
              void modify(
                "/sessions/revoke",
                "POST",
                undefined,
                "Staff sessions revoked.",
              )
            }
          />
        )}
      </div>
      {error && <ValidationMessage>{error}</ValidationMessage>}
      {readAudit && (
        <section>
          <h3 className="font-semibold">Activity</h3>
          {activity.isPending ? (
            <LoadingState />
          ) : activity.isError ? (
            <ErrorState title="Activity unavailable" />
          ) : activity.data.length ? (
            <ul className="mt-2 divide-y">
              {activity.data.map((entry) => (
                <li key={entry.id} className="py-2 text-sm">
                  {entry.action}
                  <span className="block text-xs text-muted-foreground">
                    {new Date(entry.timestamp).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No activity recorded" />
          )}
        </section>
      )}
    </div>
  );
}

export function StaffPage() {
  const { user } = useAuth();
  const mayCreate = useCan("staff.create"),
    mayInvite = useCan("staff.invite"),
    mayEdit = useCan("staff.update");
  const mayReadRoles = useCan("roles.read"),
    mayAssign = useCan("roles.assign");
  const { preferences, update } = usePreferences();
  const [query, setQuery] = useState<TableQuery>({
    ...initialQuery,
    pagination: { ...initialQuery.pagination, pageSize: preferences.pageSize },
  });
  const [status, setStatus] = useState("");
  const [role, setRole] = useState("");
  const [editor, setEditor] = useState<{
    mode: EditorMode;
    staff?: StaffProfile;
  }>();
  const [detail, setDetail] = useState<string>();
  const [notice, setNotice] = useState("");
  const params = new URLSearchParams({
    page: String(query.pagination.pageIndex + 1),
    pageSize: String(query.pagination.pageSize),
    search: query.globalFilter,
  });
  const sort = query.sorting[0];
  if (sort) {
    params.set("sort", sort.id);
    params.set("direction", sort.desc ? "desc" : "asc");
  }
  if (status) params.set("status", status);
  if (role) params.set("role", role);

  const data = useQuery({
    queryKey: ["admin", user?.id, "staff", params.toString()],
    queryFn: ({ signal }) =>
      adminApi<PageResult<StaffProfile>>(`/staff?${params}`, { signal }),
    placeholderData: (previous) => previous,
  });
  const roles = useQuery({
    queryKey: ["admin", user?.id, "roles"],
    enabled: mayReadRoles,
    queryFn: ({ signal }) => adminApi<RoleRecord[]>("/roles", { signal }),
  });
  const allRoles = roles.data ?? [];
  const delegable = allRoles.filter((item) =>
    item.permissions.every((key) => user?.permissions.includes(key)),
  );
  function resetPage() {
    setQuery((old) => ({
      ...old,
      pagination: { ...old.pagination, pageIndex: 0 },
    }));
  }
  function saved(message: string) {
    setEditor(undefined);
    setNotice(message);
    void data.refetch();
  }
  return (
    <PageContainer>
      <PageHeader
        title="Staff"
        description="Manage staff accounts, access and invitations."
        actions={
          <>
            {mayInvite && (
              <Button onClick={() => setEditor({ mode: "invite" })}>
                Invite staff
              </Button>
            )}
            {mayCreate && (
              <Button
                className={primaryClass}
                onClick={() => setEditor({ mode: "create" })}
              >
                Create staff
              </Button>
            )}
          </>
        }
      />
      <ContentCard className="grid grid-cols-1 gap-4">
        <div className="grid gap-2 sm:grid-cols-2">
          <SelectField
            label="Account status"
            options={statuses}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              resetPage();
            }}
          />
          {mayReadRoles && (
            <SelectField
              label="Filter by role"
              value={role}
              options={[
                { value: "", label: "All roles" },
                ...allRoles.map((item) => ({
                  value: item.id,
                  label: item.name,
                })),
              ]}
              onChange={(event) => {
                setRole(event.target.value);
                resetPage();
              }}
            />
          )}
        </div>
        <DataTable
          label="staff"
          data={data.data?.items ?? []}
          columns={columns}
          getRowId={(row) => row.id}
          mode={{
            query,
            onQueryChange: setQuery,
            rowCount: data.data?.total ?? 0,
          }}
          loading={data.isPending}
          error={data.isError ? errorMessage(data.error) : undefined}
          onRetry={() => void data.refetch()}
          density={preferences.density}
          preferences={preferences.tables.staff ?? emptyPreferences}
          onPreferencesChange={(value) =>
            update((old) => ({
              ...old,
              tables: { ...old.tables, staff: value },
            }))
          }
          rowActions={(row) => [
            { label: "View staff details", run: () => setDetail(row.id) },
            ...(mayEdit &&
            !allRoles.some(
              (role) => role.protected && row.roles.includes(role.id),
            )
              ? [
                  {
                    label: "Edit staff profile",
                    run: () => setEditor({ mode: "edit", staff: row }),
                  },
                ]
              : []),
          ]}
        />
      </ContentCard>
      <Drawer
        title={
          editor?.mode === "invite"
            ? "Invite staff"
            : editor?.mode === "edit"
              ? "Edit staff"
              : "Create staff"
        }
        open={Boolean(editor)}
        onOpenChange={(open) => {
          if (!open) setEditor(undefined);
        }}
      >
        {editor && (
          <StaffEditor
            key={editor.mode + (editor.staff?.id ?? "")}
            {...editor}
            roles={delegable}
            allowAssign={mayAssign && mayReadRoles}
            onSaved={saved}
          />
        )}
      </Drawer>
      <Drawer
        title="Staff details"
        open={Boolean(detail)}
        onOpenChange={(open) => {
          if (!open) setDetail(undefined);
        }}
      >
        {detail && (
          <StaffDetails id={detail} roles={allRoles} onSaved={saved} />
        )}
      </Drawer>
      {notice && (
        <NotificationToast message={notice} onDismiss={() => setNotice("")} />
      )}
    </PageContainer>
  );
}
