import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnFiltersState,
  type OnChangeFn,
  type PaginationState,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
  type ColumnSizingState,
  type Updater,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  Columns3,
  Ellipsis,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "../lib/utils";
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  fieldClass,
  iconButtonClass,
} from "./page";
import {
  DropdownCheckbox,
  DropdownItem,
  DropdownMenu,
  menuItemClass,
} from "./overlays";
import { FilterBar, InputField, SearchInput, SelectField } from "./fields";

export type { ColumnDef } from "@tanstack/react-table";

export interface TableQuery {
  globalFilter: string;
  columnFilters: ColumnFiltersState;
  sorting: SortingState;
  pagination: PaginationState;
}

export interface DataTableProps<T> {
  label: string;
  data: T[];
  columns: ColumnDef<T>[];
  getRowId: (row: T) => string;
  mode?: {
    query: TableQuery;
    onQueryChange: OnChangeFn<TableQuery>;
    rowCount: number;
  };
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  selectable?: boolean;
  selection?: {
    value: RowSelectionState;
    onChange: OnChangeFn<RowSelectionState>;
  };
  filters?: {
    column: string;
    label: string;
    options?: { label: string; value: string }[];
  }[];
  rowActions?: (row: T) => { label: string; run: () => void }[];
  bulkActions?: (ids: string[], clear: () => void) => ReactNode;
  density?: "comfortable" | "compact";
  defaultPageSize?: number;
  onPageSizeChange?: (size: number) => void;
  preferences?: {
    columnVisibility: VisibilityState;
    columnSizing: ColumnSizingState;
  };
  onPreferencesChange?: (value: {
    columnVisibility: VisibilityState;
    columnSizing: ColumnSizingState;
  }) => void;
}

function resolve<T>(value: T, updater: Updater<T>): T {
  return typeof updater === "function"
    ? (updater as (prior: T) => T)(value)
    : updater;
}

function SelectionBox({
  checked,
  mixed = false,
  onChange,
  label,
}: {
  checked: boolean;
  mixed?: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = mixed;
  }, [mixed]);
  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
      className="size-4 accent-primary"
    />
  );
}

export function Pagination({
  page,
  pageCount,
  pageSize,
  onPage,
  onPageSize,
}: {
  page: number;
  pageCount: number;
  pageSize: number;
  onPage: (page: number) => void;
  onPageSize: (pageSize: number) => void;
}) {
  return (
    <nav
      aria-label="Table pagination"
      className="flex flex-wrap items-center justify-between gap-3 text-sm"
    >
      <label className="flex items-center gap-2 text-muted-foreground">
        Rows per page
        <select
          className={cn(fieldClass, "w-auto")}
          value={pageSize}
          onChange={(event) => onPageSize(Number(event.target.value))}
        >
          {[...new Set([5, 10, 20, 50, pageSize])]
            .sort((a, b) => a - b)
            .map((size) => (
              <option key={size}>{size}</option>
            ))}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs text-muted-foreground">
          Page {pageCount ? page + 1 : 0} of {pageCount}
        </span>
        <Button
          aria-label="Previous page"
          disabled={page <= 0}
          onClick={() => onPage(page - 1)}
        >
          Previous
        </Button>
        <Button
          aria-label="Next page"
          disabled={page + 1 >= pageCount}
          onClick={() => onPage(page + 1)}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}

export function DataTable<T>({
  label,
  data,
  columns,
  getRowId,
  mode,
  loading,
  error,
  onRetry,
  selectable,
  selection,
  filters = [],
  rowActions,
  bulkActions,
  density = "comfortable",
  defaultPageSize = 10,
  onPageSizeChange,
  preferences,
  onPreferencesChange,
}: DataTableProps<T>) {
  const [internal, setInternal] = useState<TableQuery>({
    globalFilter: "",
    columnFilters: [],
    sorting: [],
    pagination: { pageIndex: 0, pageSize: defaultPageSize },
  });
  const [internalSelection, setInternalSelection] = useState<RowSelectionState>(
    {},
  );
  const [internalPreferences, setInternalPreferences] = useState({
    columnVisibility: {} as VisibilityState,
    columnSizing: {} as ColumnSizingState,
  });
  const query = mode?.query ?? internal;
  const setQuery = mode?.onQueryChange ?? setInternal;
  const rowSelection = selection?.value ?? internalSelection;
  const setRowSelection = selection?.onChange ?? setInternalSelection;
  const layout = preferences ?? internalPreferences;
  const setLayout = onPreferencesChange ?? setInternalPreferences;

  function changeQuery<K extends keyof TableQuery>(
    key: K,
    updater: Updater<TableQuery[K]>,
  ) {
    setQuery((old) => ({
      ...old,
      pagination: { ...old.pagination, pageIndex: 0 },
      [key]: resolve(old[key], updater),
    }));
  }

  const table = useReactTable({
    data,
    columns,
    getRowId,
    state: { ...query, ...layout, rowSelection },
    onSortingChange: (next) => changeQuery("sorting", next),
    onGlobalFilterChange: (next) => changeQuery("globalFilter", next),
    onColumnFiltersChange: (next) => changeQuery("columnFilters", next),
    onPaginationChange: (next) => changeQuery("pagination", next),
    onColumnVisibilityChange: (next) =>
      setLayout({
        ...layout,
        columnVisibility: resolve(layout.columnVisibility, next),
      }),
    onColumnSizingChange: (next) =>
      setLayout({
        ...layout,
        columnSizing: resolve(layout.columnSizing, next),
      }),
    onRowSelectionChange: setRowSelection,
    enableRowSelection: selectable,
    defaultColumn: { minSize: 48, maxSize: 600 },
    columnResizeMode: "onEnd",
    manualSorting: Boolean(mode),
    manualFiltering: Boolean(mode),
    manualPagination: Boolean(mode),
    rowCount: mode?.rowCount,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: false,
  });
  const visible = table.getVisibleLeafColumns();
  const chosen = Object.keys(rowSelection).filter((id) => rowSelection[id]);
  const pageCount = table.getPageCount();
  const pageIndex = Math.min(
    query.pagination.pageIndex,
    Math.max(0, pageCount - 1),
  );
  useEffect(() => {
    if (!mode && pageIndex !== internal.pagination.pageIndex) {
      setInternal((old) => ({
        ...old,
        pagination: { ...old.pagination, pageIndex },
      }));
    }
  }, [mode, pageIndex, internal.pagination.pageIndex]);

  const cellPadding = density === "compact" ? "px-3 py-1.5" : "px-3 py-2.5";

  return (
    <div className="grid min-w-0 grid-cols-1 gap-3">
      <FilterBar>
        <SearchInput
          label={`Search ${label}`}
          placeholder="Search rows…"
          value={query.globalFilter}
          onChange={(event) => table.setGlobalFilter(event.target.value)}
        />
        {filters.map((filter) => {
          const column = table.getColumn(filter.column);
          const value = String(column?.getFilterValue() ?? "");
          if (!column?.getCanFilter()) return null;
          const control = {
            label: filter.label,
            value,
            onChange: (
              event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
            ) => column.setFilterValue(event.target.value),
          };
          return filter.options ? (
            <SelectField
              key={filter.column}
              {...control}
              options={[{ label: "All", value: "" }, ...filter.options]}
            />
          ) : (
            <InputField key={filter.column} {...control} />
          );
        })}
        <DropdownMenu
          label="Column visibility"
          trigger={
            <Button>
              <Columns3 size={15} />
              Columns
            </Button>
          }
        >
          {table
            .getAllLeafColumns()
            .filter((column) => column.getCanHide())
            .map((column) => (
              <DropdownCheckbox
                key={column.id}
                className={menuItemClass}
                checked={column.getIsVisible()}
                disabled={visible.length === 1 && column.getIsVisible()}
                onSelect={(event) => event.preventDefault()}
                onCheckedChange={(value) => column.toggleVisibility(value)}
              >
                <span aria-hidden="true" className="inline-block w-4">
                  {column.getIsVisible() ? "✓" : ""}
                </span>
                {typeof column.columnDef.header === "string"
                  ? column.columnDef.header
                  : column.id}
              </DropdownCheckbox>
            ))}
        </DropdownMenu>
      </FilterBar>
      {chosen.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground">
          <span role="status">{chosen.length} selected</span>
          {bulkActions?.(chosen, () => setRowSelection({}))}
          <Button onClick={() => setRowSelection({})}>Clear selection</Button>
        </div>
      )}
      {loading ? (
        <LoadingState label={`Loading ${label}…`} />
      ) : error ? (
        <ErrorState
          title={`Unable to load ${label}`}
          description={error}
          action={onRetry && <Button onClick={onRetry}>Retry</Button>}
        />
      ) : (
        <div
          role="region"
          aria-label={`${label} table scroll area`}
          tabIndex={0}
          className="relative max-w-full overflow-x-auto rounded-md border"
        >
          <table
            className="w-full table-fixed text-left text-sm"
            style={{
              minWidth:
                table.getTotalSize() +
                (selectable ? 44 : 0) +
                (rowActions ? 48 : 0),
            }}
          >
            <caption className="sr-only">{label}</caption>
            <colgroup>
              {selectable && <col style={{ width: 44 }} />}
              {visible.map((column) => (
                <col key={column.id} style={{ width: column.getSize() }} />
              ))}
              {rowActions && <col style={{ width: 48 }} />}
            </colgroup>
            <thead className="bg-muted text-muted-foreground">
              {table.getHeaderGroups().map((group, level, groups) => (
                <tr key={group.id}>
                  {selectable && level === 0 && (
                    <th
                      scope="col"
                      rowSpan={groups.length}
                      className={cellPadding}
                    >
                      <SelectionBox
                        label="Select all rows on this page"
                        checked={table.getIsAllPageRowsSelected()}
                        mixed={table.getIsSomePageRowsSelected()}
                        onChange={(checked) =>
                          table.toggleAllPageRowsSelected(checked)
                        }
                      />
                    </th>
                  )}
                  {group.headers.map((header) => {
                    const sort = header.column.getIsSorted();
                    const leaf = header.subHeaders.length === 0;
                    const name =
                      typeof header.column.columnDef.header === "string"
                        ? header.column.columnDef.header
                        : header.column.id;
                    const SortIcon =
                      sort === "asc"
                        ? ArrowUp
                        : sort === "desc"
                          ? ArrowDown
                          : ArrowDownUp;
                    const contents = flexRender(
                      header.column.columnDef.header,
                      header.getContext(),
                    );
                    return (
                      <th
                        key={header.id}
                        scope={leaf ? "col" : "colgroup"}
                        colSpan={header.colSpan}
                        aria-sort={
                          sort === "asc"
                            ? "ascending"
                            : sort === "desc"
                              ? "descending"
                              : undefined
                        }
                        className={cn(cellPadding, "relative font-medium")}
                      >
                        {!header.isPlaceholder &&
                          (leaf && header.column.getCanSort() ? (
                            <button
                              type="button"
                              className="flex max-w-full items-center gap-1.5 rounded-sm pr-1 text-left"
                              onClick={header.column.getToggleSortingHandler()}
                            >
                              {contents}
                              <SortIcon size={13} className="shrink-0" />
                            </button>
                          ) : (
                            contents
                          ))}
                        {!header.isPlaceholder &&
                          leaf &&
                          header.column.getCanResize() && (
                            <div
                              role="separator"
                              aria-label={`Resize ${name}`}
                              aria-orientation="vertical"
                              tabIndex={0}
                              aria-valuemin={
                                header.column.columnDef.minSize ?? 48
                              }
                              aria-valuemax={
                                header.column.columnDef.maxSize ?? 600
                              }
                              aria-valuenow={Math.round(header.getSize())}
                              className="absolute inset-y-0 right-0 w-2 cursor-col-resize touch-none hover:bg-primary/35"
                              onMouseDown={header.getResizeHandler()}
                              onTouchStart={header.getResizeHandler()}
                              onDoubleClick={() => header.column.resetSize()}
                              onKeyDown={(event) => {
                                if (
                                  event.key !== "ArrowLeft" &&
                                  event.key !== "ArrowRight"
                                )
                                  return;
                                event.preventDefault();
                                const min =
                                  header.column.columnDef.minSize ?? 48;
                                const max =
                                  header.column.columnDef.maxSize ?? 600;
                                const width =
                                  header.getSize() +
                                  (event.key === "ArrowLeft" ? -10 : 10);
                                table.setColumnSizing((old) => ({
                                  ...old,
                                  [header.column.id]: Math.max(
                                    min,
                                    Math.min(max, width),
                                  ),
                                }));
                              }}
                            />
                          )}
                      </th>
                    );
                  })}
                  {rowActions && level === 0 && (
                    <th scope="col" rowSpan={groups.length}>
                      <span className="sr-only">Actions</span>
                    </th>
                  )}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  className={cn(
                    "border-t",
                    row.getIsSelected() && "bg-accent/60",
                  )}
                >
                  {selectable && (
                    <td className={cellPadding}>
                      <SelectionBox
                        label={`Select row ${row.id}`}
                        checked={row.getIsSelected()}
                        onChange={(checked) => row.toggleSelected(checked)}
                      />
                    </td>
                  )}
                  {row.getVisibleCells().map((cell) => (
                    <td
                      key={cell.id}
                      className={cn(cellPadding, "break-words")}
                    >
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext(),
                      )}
                    </td>
                  ))}
                  {rowActions && (
                    <td>
                      <DropdownMenu
                        trigger={
                          <Button
                            className={iconButtonClass}
                            aria-label={`Actions for ${row.id}`}
                          >
                            <Ellipsis size={16} />
                          </Button>
                        }
                      >
                        {rowActions(row.original).map((action) => (
                          <DropdownItem
                            key={action.label}
                            className={menuItemClass}
                            onSelect={action.run}
                          >
                            {action.label}
                          </DropdownItem>
                        ))}
                      </DropdownMenu>
                    </td>
                  )}
                </tr>
              ))}
              {!table.getRowModel().rows.length && (
                <tr>
                  <td
                    colSpan={
                      visible.length +
                      Number(Boolean(selectable)) +
                      Number(Boolean(rowActions))
                    }
                  >
                    <EmptyState
                      title="No matching rows"
                      description="Change your search or filters to see more results."
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <Pagination
        page={pageIndex}
        pageCount={pageCount}
        pageSize={query.pagination.pageSize}
        onPage={(page) => table.setPageIndex(page)}
        onPageSize={(size) => {
          table.setPagination({ pageIndex: 0, pageSize: size });
          onPageSizeChange?.(size);
        }}
      />
    </div>
  );
}
