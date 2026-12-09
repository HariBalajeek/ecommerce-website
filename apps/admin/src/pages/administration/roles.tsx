import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useBeforeUnload, useBlocker } from "react-router";
import type { RoleRecord } from "@ecommerce/types";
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
  CheckboxField,
  InputField,
  SearchInput,
  TextareaField,
  ValidationMessage,
} from "@ecommerce/ui/components/fields";
import {
  Modal,
  NotificationToast,
  menuItemClass,
  DropdownItem,
  DropdownMenu,
} from "@ecommerce/ui/components/overlays";
import { adminApi, errorMessage } from "../../auth/client";
import { useAuth, useCan } from "../../auth/context";

type Permission = { key: string; module: string; action: string };
type RoleInput = Pick<
  RoleRecord,
  "name" | "description" | "permissions" | "active"
>;
const categories = [
  {
    title: "Workspace access",
    modules: [
      "dashboard",
      "staff",
      "roles",
      "permissions",
      "sessions",
      "audit",
      "settings",
    ],
  },
  {
    title: "Commerce operations",
    modules: ["products", "inventory", "orders", "customers", "operations"],
  },
  {
    title: "Growth and storefront",
    modules: ["marketing", "analytics", "storefront"],
  },
];
const actionLabels: Record<string, string> = { read: "View", update: "Edit" };

function PermissionMatrix({
  entries,
  selected,
  granted,
  readOnly,
  onChange,
}: {
  entries: Permission[];
  selected: string[];
  granted: string[];
  readOnly: boolean;
  onChange: (keys: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const chosen = new Set(selected);
  const current = entries.filter((item) =>
    item.key.includes(search.trim().toLowerCase()),
  );
  function set(items: Permission[], checked: boolean) {
    const keys = new Set(chosen);
    for (const item of items.filter((item) => granted.includes(item.key))) {
      if (checked) keys.add(item.key);
      else keys.delete(item.key);
    }
    onChange([...keys]);
  }
  const actions = [...new Set(current.map((item) => item.action))];
  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SearchInput
          label="Search permissions"
          placeholder="Search module or action…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <StatusBadge>{selected.length} selected</StatusBadge>
      </div>
      {!readOnly && actions.length > 0 && (
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">
            Select by action
          </summary>
          <div className="mt-2 flex flex-wrap gap-3">
            {actions.map((action) => {
              const items = current.filter(
                (item) => item.action === action && granted.includes(item.key),
              );
              return (
                <CheckboxField
                  key={action}
                  label={`All ${actionLabels[action] ?? action}`}
                  checked={
                    Boolean(items.length) &&
                    items.every((item) => chosen.has(item.key))
                  }
                  disabled={!items.length}
                  onChange={(event) => set(items, event.target.checked)}
                />
              );
            })}
          </div>
        </details>
      )}
      {!current.length && <EmptyState title="No matching permissions" />}
      {categories.map((group) => {
        const rows = current.filter((item) =>
          group.modules.includes(item.module),
        );
        if (!rows.length) return null;
        const modules = [...new Set(rows.map((item) => item.module))];
        const columns = [...new Set(rows.map((item) => item.action))];
        return (
          <details key={group.title} open className="rounded-md border">
            <summary className="cursor-pointer p-3 text-sm font-medium">
              {group.title}
            </summary>
            <div
              role="region"
              aria-label={`${group.title} permission matrix`}
              tabIndex={0}
              className="relative overflow-x-auto"
            >
              <table className="w-full border-t text-left text-xs">
                <thead className="bg-muted">
                  <tr>
                    <th scope="col" className="p-2">
                      Module
                    </th>
                    {columns.map((action) => (
                      <th key={action} scope="col" className="p-2 capitalize">
                        {actionLabels[action] ?? action}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {modules.map((module) => {
                    const options = rows.filter(
                      (item) =>
                        item.module === module && granted.includes(item.key),
                    );
                    return (
                      <tr key={module} className="border-t">
                        <th scope="row" className="p-2 capitalize">
                          {readOnly ? (
                            module
                          ) : (
                            <CheckboxField
                              label={module}
                              checked={
                                Boolean(options.length) &&
                                options.every((item) => chosen.has(item.key))
                              }
                              disabled={!options.length}
                              onChange={(event) =>
                                set(options, event.target.checked)
                              }
                            />
                          )}
                        </th>
                        {columns.map((action) => {
                          const permission = rows.find(
                            (item) =>
                              item.module === module && item.action === action,
                          );
                          return (
                            <td key={action} className="p-2">
                              {permission ? (
                                <input
                                  type="checkbox"
                                  aria-label={permission.key}
                                  className="size-4 accent-primary"
                                  checked={chosen.has(permission.key)}
                                  disabled={
                                    readOnly ||
                                    !granted.includes(permission.key)
                                  }
                                  onChange={(event) =>
                                    set([permission], event.target.checked)
                                  }
                                />
                              ) : (
                                "—"
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>
        );
      })}
    </section>
  );
}

export function RolesPage() {
  const { user } = useAuth();
  const mayCreate = useCan("roles.create"),
    mayEdit = useCan("roles.update"),
    mayDelete = useCan("roles.delete"),
    mayReadPermissions = useCan("permissions.read");
  const [editing, setEditing] = useState<{
    role?: RoleRecord;
    duplicate?: boolean;
  }>();
  const [draft, setDraft] = useState<RoleInput>({
    name: "",
    description: "",
    permissions: [],
    active: true,
  });
  const [changed, setChanged] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [confirm, setConfirm] = useState<"save" | "delete">();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      changed && currentLocation.pathname !== nextLocation.pathname,
  );
  useBeforeUnload((event) => {
    if (!changed) return;
    event.preventDefault();
    event.returnValue = "";
  });
  const roles = useQuery({
    queryKey: ["admin", user?.id, "roles"],
    queryFn: ({ signal }) => adminApi<RoleRecord[]>("/roles", { signal }),
  });
  const registry = useQuery({
    queryKey: ["admin", user?.id, "permissions"],
    enabled: mayReadPermissions,
    queryFn: ({ signal }) => adminApi<Permission[]>("/permissions", { signal }),
  });
  const granted = user?.permissions ?? [];
  const withinScope = (role: RoleRecord) =>
    !role.protected && role.permissions.every((key) => granted.includes(key));
  const readOnly = editing?.role
    ? editing.duplicate
      ? !mayCreate || !withinScope(editing.role)
      : !mayEdit || !withinScope(editing.role)
    : !mayCreate;

  function open(role?: RoleRecord, duplicate = false) {
    setEditing({ role, duplicate });
    setDraft({
      name: duplicate ? `${role?.name ?? ""} copy` : (role?.name ?? ""),
      description: role?.description ?? "",
      permissions: role?.permissions ?? [],
      active: role?.active ?? true,
    });
    setChanged(duplicate);
    setError("");
  }
  function update<K extends keyof RoleInput>(key: K, value: RoleInput[K]) {
    setDraft((old) => ({ ...old, [key]: value }));
    setChanged(true);
  }
  function requestSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!readOnly) setConfirm("save");
  }
  function close() {
    setEditing(undefined);
    setChanged(false);
    setDiscard(false);
  }
  async function save() {
    setConfirm(undefined);
    setError("");
    setPending(true);
    try {
      const role = editing?.role;
      if (role && editing.duplicate)
        await adminApi(`/roles/${role.id}/duplicate`, {
          method: "POST",
          body: { name: draft.name },
        });
      else if (role)
        await adminApi(`/roles/${role.id}`, { method: "PATCH", body: draft });
      else await adminApi("/roles", { method: "POST", body: draft });
      close();
      setNotice("Role saved.");
      void roles.refetch();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="Roles and permissions"
        description="Define what staff can view and change."
        actions={
          mayCreate && (
            <Button className={primaryClass} onClick={() => open()}>
              Create role
            </Button>
          )
        }
      />
      {roles.isPending ? (
        <LoadingState />
      ) : roles.isError ? (
        <ErrorState
          title="Roles unavailable"
          description={errorMessage(roles.error)}
          action={<Button onClick={() => void roles.refetch()}>Retry</Button>}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {roles.data.map((role) => (
            <ContentCard key={role.id} className="grid gap-2">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold">{role.name}</h2>
                <StatusBadge tone={role.active ? "success" : "neutral"}>
                  {role.protected
                    ? "Protected"
                    : role.active
                      ? "Active"
                      : "Inactive"}
                </StatusBadge>
              </div>
              {role.description && (
                <p className="text-sm text-muted-foreground">
                  {role.description}
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                {role.permissions.length} permissions · {role.assignedCount}{" "}
                assigned staff
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => open(role)}>
                  {mayEdit && withinScope(role) ? "Edit role" : "View role"}
                </Button>
                {withinScope(role) && (mayCreate || mayDelete) && (
                  <DropdownMenu
                    trigger={
                      <Button aria-label={`Actions for ${role.name}`}>
                        Actions
                      </Button>
                    }
                  >
                    {mayCreate && (
                      <DropdownItem
                        className={menuItemClass}
                        onSelect={() => open(role, true)}
                      >
                        Duplicate
                      </DropdownItem>
                    )}
                    {mayDelete && !role.system && role.assignedCount === 0 && (
                      <DropdownItem
                        className={menuItemClass}
                        onSelect={() => {
                          setEditing({ role });
                          setError("");
                          setConfirm("delete");
                        }}
                      >
                        Delete
                      </DropdownItem>
                    )}
                  </DropdownMenu>
                )}
              </div>
            </ContentCard>
          ))}
        </div>
      )}
      <Modal
        title={
          editing?.duplicate
            ? "Duplicate role"
            : editing?.role
              ? editing.role.name
              : "Create role"
        }
        description={
          editing?.role?.assignedCount
            ? `Changes to this role affect ${editing.role.assignedCount} staff accounts.`
            : "Configure workspace access for this role."
        }
        open={Boolean(editing && confirm !== "delete")}
        onOpenChange={(open) => {
          if (!open && !pending) {
            if (changed) setDiscard(true);
            else close();
          }
        }}
      >
        <form className="grid gap-4" onSubmit={requestSave}>
          <InputField
            label="Role name"
            value={draft.name}
            onChange={(event) => update("name", event.target.value)}
            disabled={readOnly || pending}
            required
            minLength={2}
            maxLength={100}
          />
          {!editing?.duplicate && (
            <>
              <TextareaField
                label="Description"
                value={draft.description}
                onChange={(event) => update("description", event.target.value)}
                disabled={readOnly || pending}
                maxLength={400}
              />
              <CheckboxField
                label="Active role"
                checked={draft.active}
                onChange={(event) => update("active", event.target.checked)}
                disabled={readOnly || pending}
              />
              {mayReadPermissions && registry.isPending ? (
                <LoadingState label="Loading permissions…" />
              ) : mayReadPermissions && registry.isError ? (
                <ErrorState
                  title="Permission registry unavailable"
                  description={errorMessage(registry.error)}
                />
              ) : (
                <PermissionMatrix
                  entries={
                    registry.data ??
                    draft.permissions.map((key) => {
                      const [module = "", action = ""] = key.split(".");
                      return { key, module, action };
                    })
                  }
                  selected={draft.permissions}
                  granted={granted}
                  readOnly={readOnly || pending || !mayReadPermissions}
                  onChange={(permissions) => update("permissions", permissions)}
                />
              )}
            </>
          )}
          {error && <ValidationMessage>{error}</ValidationMessage>}
          {changed && (
            <p role="status" className="text-xs text-warning">
              Unsaved changes
            </p>
          )}
          {!readOnly && (
            <Button type="submit" className={primaryClass} disabled={pending}>
              {pending ? "Saving…" : "Review changes"}
            </Button>
          )}
        </form>
      </Modal>
      <Modal
        title={confirm === "save" ? "Confirm role changes" : "Delete role?"}
        description={
          confirm === "save"
            ? "Permission changes take effect for assigned staff immediately."
            : "A role can be deleted only if it has no staff assignments and is not a system role."
        }
        open={Boolean(confirm)}
        onOpenChange={(open) => {
          if (!open) {
            setConfirm(undefined);
            if (confirm === "delete") close();
          }
        }}
      >
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            onClick={() => {
              setConfirm(undefined);
              if (confirm === "delete") close();
            }}
          >
            Cancel
          </Button>
          <Button
            className={primaryClass}
            onClick={() => {
              if (confirm === "save" || !editing?.role) {
                void save();
                return;
              }
              setConfirm(undefined);
              void adminApi(`/roles/${editing.role.id}`, { method: "DELETE" })
                .then(() => {
                  close();
                  setNotice("Role deleted.");
                  void roles.refetch();
                })
                .catch((failure) => {
                  close();
                  setNotice(errorMessage(failure));
                });
            }}
          >
            {confirm === "save" ? "Save changes" : "Delete role"}
          </Button>
        </div>
      </Modal>
      <Modal
        title="Discard unsaved changes?"
        description="Changes made to this role will be lost."
        open={discard || blocker.state === "blocked"}
        onOpenChange={(open) => {
          if (!open) {
            setDiscard(false);
            if (blocker.state === "blocked") blocker.reset();
          }
        }}
      >
        <div className="flex gap-2">
          <Button
            onClick={() => {
              setDiscard(false);
              if (blocker.state === "blocked") blocker.reset();
            }}
          >
            Keep editing
          </Button>
          <Button
            className={primaryClass}
            onClick={() => {
              close();
              if (blocker.state === "blocked") blocker.proceed();
            }}
          >
            Discard changes
          </Button>
        </div>
      </Modal>
      {notice && (
        <NotificationToast message={notice} onDismiss={() => setNotice("")} />
      )}
    </PageContainer>
  );
}
