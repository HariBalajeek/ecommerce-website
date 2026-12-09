import { Search, Upload } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "../lib/utils";
import { Button, fieldClass, primaryClass } from "./page";

export function SearchInput({
  label,
  className,
  ...props
}: ComponentProps<"input"> & { label: string }) {
  return (
    <label className={cn("relative block min-w-0", className)}>
      <span className="sr-only">{label}</span>
      <Search
        size={16}
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
      />
      <input type="search" className={cn(fieldClass, "pl-9")} {...props} />
    </label>
  );
}

export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-end gap-2">{children}</div>;
}

export type DateRange = { from: string; to: string };
export function DateRangePicker({
  value,
  onChange,
}: {
  value: DateRange;
  onChange: (range: DateRange) => void;
}) {
  return (
    <fieldset className="flex min-w-0 flex-wrap items-end gap-2">
      <legend className="sr-only">Date range</legend>
      <InputField
        label="From"
        type="date"
        value={value.from}
        max={value.to || undefined}
        onChange={(e) => onChange({ ...value, from: e.target.value })}
      />
      <InputField
        label="To"
        type="date"
        value={value.to}
        min={value.from || undefined}
        onChange={(e) => onChange({ ...value, to: e.target.value })}
      />
    </fieldset>
  );
}

type FieldLabel = { label: string; error?: string };
function Field({
  label,
  error,
  id,
  children,
}: FieldLabel & { id: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {error && (
        <ValidationMessage id={`${id}-error`}>{error}</ValidationMessage>
      )}
    </div>
  );
}

export function ValidationMessage({
  id,
  children,
}: {
  id?: string;
  children: ReactNode;
}) {
  return (
    <p id={id} role="alert" className="text-xs text-error">
      {children}
    </p>
  );
}

function validation(id: string, error?: string) {
  return {
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? `${id}-error` : undefined,
  };
}

export function InputField({
  label,
  error,
  id: suppliedId,
  className,
  ...props
}: ComponentProps<"input"> & FieldLabel) {
  const generated = useId();
  const id = suppliedId ?? generated;
  return (
    <Field label={label} id={id} error={error}>
      <input
        id={id}
        className={cn(fieldClass, className)}
        {...validation(id, error)}
        {...props}
      />
    </Field>
  );
}

export function NumberField(props: ComponentProps<"input"> & FieldLabel) {
  return <InputField {...props} type="number" />;
}

export function CurrencyField({
  currency,
  label,
  ...props
}: ComponentProps<"input"> & FieldLabel & { currency: string }) {
  return (
    <NumberField
      min="0"
      step="0.01"
      {...props}
      label={`${label} (${currency})`}
      inputMode="decimal"
    />
  );
}

export function TextareaField({
  label,
  error,
  id: suppliedId,
  ...props
}: ComponentProps<"textarea"> & FieldLabel) {
  const generated = useId();
  const id = suppliedId ?? generated;
  return (
    <Field label={label} id={id} error={error}>
      <textarea
        id={id}
        className={fieldClass}
        {...validation(id, error)}
        {...props}
      />
    </Field>
  );
}

export type SelectOption = { value: string; label: string };
export function SelectField({
  label,
  error,
  id: suppliedId,
  options,
  ...props
}: Omit<ComponentProps<"select">, "children"> &
  FieldLabel & { options: SelectOption[] }) {
  const generated = useId();
  const id = suppliedId ?? generated;
  return (
    <Field label={label} id={id} error={error}>
      <select
        id={id}
        className={fieldClass}
        {...validation(id, error)}
        {...props}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function MultiSelectField(props: Parameters<typeof SelectField>[0]) {
  return (
    <SelectField
      size={Math.max(2, Math.min(4, props.options.length))}
      {...props}
      multiple
    />
  );
}

export function CheckboxField({
  label,
  error,
  role,
  ...props
}: Omit<ComponentProps<"input">, "type"> & FieldLabel) {
  const id = useId();
  return (
    <div>
      <label className="inline-flex min-h-8 items-center gap-2 text-sm">
        <input
          type="checkbox"
          role={role}
          className="size-4 accent-primary disabled:opacity-50"
          {...validation(id, error)}
          {...props}
        />
        {label}
      </label>
      {error && (
        <ValidationMessage id={`${id}-error`}>{error}</ValidationMessage>
      )}
    </div>
  );
}

export function SwitchField({
  label,
  error,
  ...props
}: Omit<ComponentProps<"input">, "type" | "role"> & FieldLabel) {
  const id = useId();
  return (
    <div>
      <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          role="switch"
          className="peer sr-only"
          {...validation(id, error)}
          {...props}
        />
        <span
          aria-hidden="true"
          className="relative h-5 w-9 rounded-full border bg-muted after:absolute after:top-0.5 after:left-0.5 after:size-3.5 after:rounded-full after:bg-muted-foreground peer-checked:border-primary peer-checked:bg-primary peer-checked:after:translate-x-4 peer-checked:after:bg-primary-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:opacity-50"
        />
        {label}
      </label>
      {error && (
        <ValidationMessage id={`${id}-error`}>{error}</ValidationMessage>
      )}
    </div>
  );
}

export function RadioGroup({
  label,
  error,
  options,
  input,
}: FieldLabel & {
  options: SelectOption[];
  input: Omit<ComponentProps<"input">, "type" | "value">;
}) {
  const id = useId();
  return (
    <fieldset
      className="flex flex-wrap gap-x-4 gap-y-1"
      {...validation(id, error)}
    >
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className="inline-flex min-h-8 items-center gap-2 text-sm"
        >
          <input
            {...input}
            value={option.value}
            type="radio"
            className="size-4 accent-primary"
          />
          {option.label}
        </label>
      ))}
      {error && (
        <ValidationMessage id={`${id}-error`}>{error}</ValidationMessage>
      )}
    </fieldset>
  );
}

export function DatePicker(props: ComponentProps<"input"> & FieldLabel) {
  return <InputField {...props} type="date" />;
}

export function ImageUpload({
  label,
  disabled,
  onChange,
  inputRef,
  name,
  onBlur,
}: FieldLabel & {
  disabled?: boolean;
  onChange: (file: File | undefined) => void;
  inputRef?: ComponentProps<"input">["ref"];
  name?: string;
  onBlur?: ComponentProps<"input">["onBlur"];
}) {
  return (
    <label className="grid min-w-0 gap-2 rounded-md border border-dashed bg-background p-4 text-sm">
      <span className="flex items-center gap-2 font-medium">
        <Upload size={16} />
        {label}
      </span>
      <span className="text-xs text-muted-foreground">
        Choose a local image for preview.
      </span>
      <input
        ref={inputRef}
        name={name}
        onBlur={onBlur}
        className="max-w-full text-xs"
        type="file"
        accept="image/*"
        disabled={disabled}
        onChange={(event) => onChange(event.target.files?.[0])}
      />
    </label>
  );
}

export function FormSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="grid min-w-0 gap-4">
      <legend className="mb-3 text-base font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

export function FormActions({
  onCancel,
  pending,
  disabled,
  submitLabel = "Submit",
}: {
  onCancel: () => void;
  pending?: boolean;
  disabled?: boolean;
  submitLabel?: string;
}) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button onClick={onCancel} disabled={pending}>
        Cancel
      </Button>
      <Button
        type="submit"
        className={primaryClass}
        disabled={pending || disabled}
      >
        {pending ? "Submitting…" : submitLabel}
      </Button>
    </div>
  );
}
