import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import type { PageResult, ShopTaxonomy } from "@ecommerce/types";
import {
  DataTable,
  type ColumnDef,
  type TableQuery,
} from "@ecommerce/ui/components/data-table";
import {
  CheckboxField,
  InputField,
  SelectField,
  TextareaField,
  ValidationMessage,
} from "@ecommerce/ui/components/fields";
import {
  Button,
  ContentCard,
  PageContainer,
  PageHeader,
  primaryClass,
} from "@ecommerce/ui/components/page";
import { useAuth } from "../../auth/context";
import { adminApi } from "../../auth/client";
import { usePreferences } from "../../state/preferences-provider";

declare const __DEFAULT_API_PORT__: string;
const api =
  import.meta.env.VITE_API_BASE_URL ||
  `http://localhost:${__DEFAULT_API_PORT__}/api/v1`;
export const assetUrl = (path: string) => new URL(path, api).href;
export const commerce = <T,>(
  path: string,
  options?: Parameters<typeof adminApi>[1],
) => adminApi<T>(`/commerce${path}`, options);
export function useCommerce<T>(path?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["commerce", user?.id, path],
    enabled: Boolean(path),
    queryFn: ({ signal }) => commerce<T>(path ?? "", { signal }),
  });
}
export const useTaxonomy = (kind: string) =>
  useCommerce<PageResult<ShopTaxonomy>>(`/taxonomy/${kind}?pageSize=100`);
export type Draft = Record<string, unknown>;
export type Field = {
  key: string;
  label: string;
  type?:
    | "text"
    | "textarea"
    | "number"
    | "boolean"
    | "select"
    | "json"
    | "datetime-local"
    | "color";
  options?: { value: string; label: string }[];
  required?: boolean;
  help?: string;
};

function JsonField({
  field,
  value,
  onChange,
  onValid,
}: {
  field: Field;
  value: unknown;
  onChange: (value: unknown) => void;
  onValid: (valid: boolean) => void;
}) {
  const [draft, update] = useState(() =>
    JSON.stringify(value === undefined ? {} : value, null, 2),
  );
  const [invalid, setInvalid] = useState(false);
  return (
    <TextareaField
      label={field.label}
      rows={4}
      spellCheck={false}
      value={draft}
      error={invalid ? "Enter valid JSON." : undefined}
      onChange={(event) => {
        const next = event.target.value;
        update(next);
        try {
          onChange(JSON.parse(next) as unknown);
          setInvalid(false);
          onValid(true);
        } catch {
          setInvalid(true);
          onValid(false);
        }
      }}
    />
  );
}

export function Fields({
  fields,
  values,
  update,
  setValid,
}: {
  fields: Field[];
  values: Draft;
  update: (key: string, value: unknown) => void;
  setValid?: (key: string, valid: boolean) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {fields.map((field) => {
        const value = values[field.key];
        const text = value === null || value === undefined ? "" : String(value);
        const control =
          field.type === "json" ? (
            <JsonField
              field={field}
              value={value}
              onChange={(next) => update(field.key, next)}
              onValid={(ok) => setValid?.(field.key, ok)}
            />
          ) : field.type === "textarea" ? (
            <TextareaField
              label={field.label}
              rows={4}
              required={field.required}
              value={text}
              onChange={(event) => update(field.key, event.target.value)}
            />
          ) : field.type === "boolean" ? (
            <CheckboxField
              label={field.label}
              checked={value === true}
              onChange={(event) => update(field.key, event.target.checked)}
            />
          ) : field.type === "select" ? (
            <SelectField
              label={field.label}
              required={field.required}
              options={field.options ?? []}
              value={text}
              onChange={(event) =>
                update(
                  field.key,
                  event.target.value || (field.required ? "" : null),
                )
              }
            />
          ) : (
            <InputField
              label={field.label}
              type={field.type ?? "text"}
              required={field.required}
              value={field.type === "datetime-local" ? text.slice(0, 16) : text}
              onChange={(event) => {
                const raw = event.target.value;
                update(
                  field.key,
                  field.type === "number"
                    ? raw === ""
                      ? null
                      : Number(raw)
                    : field.type === "datetime-local"
                      ? raw
                        ? new Date(`${raw}Z`).toISOString()
                        : null
                      : raw,
                );
              }}
            />
          );
        return (
          <div
            key={field.key}
            className={
              field.type === "json" || field.type === "textarea"
                ? "sm:col-span-2"
                : ""
            }
          >
            {control}
            {field.help && (
              <p className="mt-1 text-xs text-muted-foreground">{field.help}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function RecordForm({
  fields,
  initial,
  save,
  label = "Save",
}: {
  fields: Field[];
  initial: Draft;
  save: (value: Draft) => Promise<unknown>;
  label?: string;
}) {
  const [data, setData] = useState(initial);
  const [invalid, setInvalid] = useState<Record<string, boolean>>({});
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    setWorking(true);
    setError("");
    setNotice("");
    try {
      await save(data);
      setNotice("Saved.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to save.");
    } finally {
      setWorking(false);
    }
  }
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <fieldset className="min-w-0" disabled={working}>
        <Fields
          fields={fields}
          values={data}
          update={(key, value) =>
            setData((current) => ({ ...current, [key]: value }))
          }
          setValid={(key, valid) =>
            setInvalid((current) => ({ ...current, [key]: !valid }))
          }
        />
      </fieldset>
      {error && <ValidationMessage>{error}</ValidationMessage>}
      {notice && (
        <p role="status" className="text-sm text-success">
          {notice}
        </p>
      )}
      <Button
        type="submit"
        className={primaryClass + " justify-self-start"}
        disabled={working || Object.values(invalid).some(Boolean)}
      >
        {working ? "Saving…" : label}
      </Button>
    </form>
  );
}

export function CommerceList<T extends { id: string }>({
  title,
  path,
  columns,
  filter = "",
  actions,
  tools,
  rowActions,
  bulkActions,
  selectable,
}: {
  title: string;
  path: string;
  columns: ColumnDef<T>[];
  filter?: string;
  actions?: ReactNode;
  tools?: ReactNode;
  rowActions?: (item: T) => { label: string; run: () => void }[];
  bulkActions?: (
    ids: string[],
    clear: () => void,
    refresh: () => void,
  ) => ReactNode;
  selectable?: boolean;
}) {
  const { preferences, update } = usePreferences();
  const [query, setQuery] = useState<TableQuery>({
    globalFilter: "",
    columnFilters: [],
    sorting: [],
    pagination: { pageIndex: 0, pageSize: preferences.pageSize },
  });
  const params = new URLSearchParams(filter);
  params.set("search", query.globalFilter);
  params.set("page", String(query.pagination.pageIndex + 1));
  params.set("pageSize", String(query.pagination.pageSize));
  const sort = query.sorting[0];
  if (sort) {
    params.set("sort", sort.id);
    params.set("direction", sort.desc ? "desc" : "asc");
  }
  const result = useCommerce<PageResult<T>>(`${path}?${params}`);
  return (
    <PageContainer>
      <PageHeader title={title} actions={actions} />
      <ContentCard className="grid grid-cols-1 gap-4">
        {tools}
        <DataTable
          label={title}
          data={result.data?.items ?? []}
          columns={columns}
          getRowId={(row) => row.id}
          mode={{
            query,
            onQueryChange: setQuery,
            rowCount: result.data?.total ?? 0,
          }}
          rowActions={rowActions}
          selectable={selectable}
          loading={result.isPending}
          error={result.error?.message}
          onRetry={() => void result.refetch()}
          bulkActions={
            bulkActions &&
            ((ids, clear) =>
              bulkActions(ids, clear, () => void result.refetch()))
          }
          density={preferences.density}
          preferences={
            preferences.tables[path.slice(1).replaceAll("/", "-")] ?? {
              columnVisibility: {},
              columnSizing: {},
            }
          }
          onPreferencesChange={(value) =>
            update((old) => ({
              ...old,
              tables: {
                ...old.tables,
                [path.slice(1).replaceAll("/", "-")]: value,
              },
            }))
          }
        />
      </ContentCard>
    </PageContainer>
  );
}
export const options = (values: string[]) =>
  values.map((value) => ({ label: value, value }));
export const itemOptions = (items: ShopTaxonomy[] = []) =>
  items.map((item) => ({ label: item.name, value: item.id }));
export const withNone = (items: { label: string; value: string }[]) => [
  { label: "None", value: "" },
  ...items,
];
