# Components

## Page primitives

- `PageContainer` owns readable maximum width and responsive padding.
- `PageHeader` needs a `title` and accepts `description` and `actions`. `PageActions` wraps action controls. `SectionHeader` supplies subordinate headings.
- `ContentCard` accepts native section properties. `MetricCard` accepts a `label`, formatted `value`, optional `detail` and `icon`.
- `StatusBadge` accepts `tone` and visible content. `EmptyState` and `ErrorState` accept a `title` and optional `description`, `icon`, and `action`. `LoadingState` accepts a `label` and `LoadingSkeleton` accepts a sizing class.

## Interactive controls

- `Modal` and `Drawer` accept a title, optional description, trigger, and optional controlled `open` and `onOpenChange`. `ConfirmDialog` accepts a trigger and `onConfirm`. Use these for focused flows and leave dismissal available.
- `DropdownMenu` accepts a trigger and Radix-backed items. `Tooltip` accepts a labeled trigger. Icon-only controls also need an accessible name. `Tabs` takes labeled items with stable IDs.
- `NotificationToast` presents a local status message and accepts `onDismiss`. `FilterBar` lays out filter controls. `SearchInput` accepts native input props and a label. `DateRangePicker` receives an ISO date pair and `onChange`.

## Tables

`DataTable<T>` requires `label`, `data`, `columns`, and a stable `getRowId`. A column can use a custom cell renderer or a TanStack filter function. The table supports accessible sortable headers, resizable columns, visible-column controls, row and page selection, custom row and bulk actions, pagination, filtering, horizontal scrolling, and request states.

Pass `mode={{ query, onQueryChange, rowCount }}` for server operations. Build a request from the query, pass the returned page as `data`, and set loading or error values. Page selection covers the currently displayed page. Supply controlled `selection` to manage selected IDs externally. Use `preferences` and `onPreferencesChange` to persist widths and visibility. The demo stores these per table, per browser. `Pagination` can also be used on its own.

## Forms

`InputField`, `NumberField`, `CurrencyField`, `TextareaField`, `SelectField`, `MultiSelectField`, `CheckboxField`, `RadioGroup`, `SwitchField`, and `DatePicker` expose typed native props or explicit option contracts. Field errors render through `ValidationMessage`. `ImageUpload` returns a selected file to the caller for validation or local preview. `FormSection` groups inputs and `FormActions` provides submit and cancel controls and pending feedback.

The form demo spreads React Hook Form registration into the controls and uses Zod to validate data. Use a router blocker for same-app navigation and a before-unload handler when leaving the page with edits. The sample form shows a validation result in a toast and exercises a local image preview. File transfer requires a future media backend.
