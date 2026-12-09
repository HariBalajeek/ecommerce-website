import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useBlocker, useBeforeUnload } from "react-router";
import { z } from "zod";
import {
  CheckboxField,
  CurrencyField,
  DatePicker,
  FormActions,
  FormSection,
  ImageUpload,
  InputField,
  MultiSelectField,
  NumberField,
  RadioGroup,
  SelectField,
  SwitchField,
  TextareaField,
  ValidationMessage,
} from "@ecommerce/ui/components/fields";
import {
  Button,
  ContentCard,
  PageContainer,
  PageHeader,
  StatusBadge,
  primaryClass,
} from "@ecommerce/ui/components/page";
import { Modal, NotificationToast } from "@ecommerce/ui/components/overlays";

const channels = [
  { value: "web", label: "Web" },
  { value: "mobile", label: "Mobile" },
  { value: "internal", label: "Internal" },
];
const schema = z.object({
  name: z.string().trim().min(1, "Enter a display name."),
  seats: z
    .number({ error: "Enter a seat count." })
    .int()
    .min(1, "Use at least one seat."),
  budget: z
    .number({ error: "Enter a budget." })
    .min(0, "Budget must be zero or greater."),
  note: z.string().max(300, "Use 300 characters or fewer."),
  region: z.string().min(1, "Choose a region."),
  channels: z.array(z.string()).min(1, "Choose at least one channel."),
  review: z.string().min(1, "Choose a review mode."),
  updates: z.boolean(),
  preview: z.boolean(),
  start: z.iso.date({ error: "Choose a valid start date." }),
});

type DemoValues = z.infer<typeof schema>;
const defaults: DemoValues = {
  name: "",
  seats: 1,
  budget: 0,
  note: "",
  region: "",
  channels: [],
  review: "manual",
  updates: false,
  preview: false,
  start: "",
};

export function FormDemoPage() {
  const form = useForm<DemoValues>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  });
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty, isSubmitting },
    reset,
  } = form;
  const [file, setFile] = useState<File>();
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [fileError, setFileError] = useState("");
  const [cancel, setCancel] = useState(false);
  const [toast, setToast] = useState("");
  const imageInput = useRef<HTMLInputElement>(null);
  const dirty = isDirty || Boolean(file || fileError);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty &&
      !isSubmitting &&
      currentLocation.pathname !== nextLocation.pathname,
  );

  useBeforeUnload((event) => {
    if (!dirty || isSubmitting) return;
    event.preventDefault();
    event.returnValue = "";
  });

  useEffect(() => {
    const url = file ? URL.createObjectURL(file) : undefined;
    setPreviewUrl(url);
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  function clearForm(values: DemoValues = defaults) {
    reset(values);
    setFile(undefined);
    setFileError("");
    if (imageInput.current) imageInput.current.value = "";
  }

  return (
    <PageContainer>
      <PageHeader
        title="Form demo"
        description="Practice editing and validating sample workspace settings."
        actions={<StatusBadge tone="info">Local preview</StatusBadge>}
      />
      <ContentCard className="w-full max-w-4xl">
        <form
          noValidate
          aria-busy={isSubmitting}
          className="grid gap-6"
          onSubmit={handleSubmit(async (values) => {
            if (fileError) return;
            await new Promise((resolve) => setTimeout(resolve, 250));
            clearForm(values);
            setToast("Validation passed. This demo did not save any records.");
          })}
        >
          <fieldset disabled={isSubmitting} className="grid min-w-0 gap-6">
            <FormSection title="Workspace details">
              <InputField
                label="Display name"
                required
                placeholder="Example workspace"
                error={errors.name?.message}
                {...register("name")}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <NumberField
                  label="Seats"
                  required
                  min={1}
                  error={errors.seats?.message}
                  {...register("seats", { valueAsNumber: true })}
                />
                <CurrencyField
                  label="Monthly budget"
                  currency="USD"
                  required
                  error={errors.budget?.message}
                  {...register("budget", { valueAsNumber: true })}
                />
                <SelectField
                  label="Region"
                  required
                  options={[
                    { value: "", label: "Select a region" },
                    { value: "am", label: "Americas" },
                    { value: "eu", label: "Europe" },
                    { value: "ap", label: "Asia Pacific" },
                  ]}
                  error={errors.region?.message}
                  {...register("region")}
                />
                <DatePicker
                  label="Start date"
                  required
                  error={errors.start?.message}
                  {...register("start")}
                />
              </div>
              <TextareaField
                label="Notes"
                rows={3}
                error={errors.note?.message}
                {...register("note")}
              />
            </FormSection>
            <FormSection title="Preferences and preview">
              <MultiSelectField
                label="Channels"
                required
                options={channels}
                error={errors.channels?.message}
                {...register("channels")}
              />
              <RadioGroup
                label="Review mode"
                error={errors.review?.message}
                input={register("review")}
                options={[
                  { value: "manual", label: "Manual" },
                  { value: "automatic", label: "Automatic" },
                ]}
              />
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                <CheckboxField label="Show updates" {...register("updates")} />
                <SwitchField label="Enable preview" {...register("preview")} />
              </div>
              <ImageUpload
                label="Preview image"
                inputRef={imageInput}
                onChange={(image) => {
                  const invalid =
                    image &&
                    (!image.type.startsWith("image/") ||
                      image.size > 5 * 1024 * 1024);
                  setFileError(
                    invalid ? "Choose an image smaller than 5 MB." : "",
                  );
                  setFile(invalid ? undefined : image);
                }}
              />
              {fileError && <ValidationMessage>{fileError}</ValidationMessage>}
              {previewUrl && (
                <img
                  className="max-h-36 max-w-full rounded-md border object-contain"
                  src={previewUrl}
                  alt="Selected image preview"
                />
              )}
            </FormSection>
          </fieldset>
          {dirty && (
            <p role="status" className="text-xs text-warning">
              Unsaved changes
            </p>
          )}
          <FormActions
            submitLabel="Validate demo form"
            pending={isSubmitting}
            onCancel={() => {
              if (dirty) setCancel(true);
              else clearForm();
            }}
          />
        </form>
      </ContentCard>
      <Modal
        title="Discard unsaved changes?"
        description="Your edits to this demo form will be lost."
        open={cancel || blocker.state === "blocked"}
        onOpenChange={(open) => {
          if (!open) {
            setCancel(false);
            if (blocker.state === "blocked") blocker.reset();
          }
        }}
      >
        <div className="flex justify-end gap-2">
          <Button
            onClick={() => {
              setCancel(false);
              if (blocker.state === "blocked") blocker.reset();
            }}
          >
            Keep editing
          </Button>
          <Button
            className={primaryClass}
            onClick={() => {
              if (blocker.state === "blocked") blocker.proceed();
              else {
                clearForm();
                setCancel(false);
              }
            }}
          >
            Discard changes
          </Button>
        </div>
      </Modal>
      {toast && (
        <NotificationToast message={toast} onDismiss={() => setToast("")} />
      )}
    </PageContainer>
  );
}
