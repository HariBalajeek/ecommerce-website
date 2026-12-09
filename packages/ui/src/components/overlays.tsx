import * as Dialog from "@radix-ui/react-dialog";
import * as Menu from "@radix-ui/react-dropdown-menu";
import * as Tip from "@radix-ui/react-tooltip";
import * as Tab from "@radix-ui/react-tabs";
import { X } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { cn } from "../lib/utils";
import { Button, iconButtonClass, primaryClass } from "./page";

export type OverlayProps = {
  title: string;
  description?: string;
  trigger?: ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
};

export function Modal({
  title,
  description,
  trigger,
  open,
  onOpenChange,
  children,
  side,
}: OverlayProps & { side?: "left" | "right" }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-foreground/35" />
        <Dialog.Content
          className={cn(
            "fixed z-50 overflow-auto border bg-card p-5 text-card-foreground shadow-overlay",
            side
              ? "inset-y-0 w-[min(24rem,100%)]"
              : "top-1/2 left-1/2 max-h-[85dvh] w-[min(34rem,calc(100%-2rem))] -translate-1/2 rounded-lg",
            side === "left" && "left-0",
            side === "right" && "right-0",
          )}
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="pt-1 text-lg font-semibold">
                {title}
              </Dialog.Title>
              <Dialog.Description
                className={cn(
                  "mt-1 text-sm text-muted-foreground",
                  !description && "sr-only",
                )}
              >
                {description ?? title}
              </Dialog.Description>
            </div>
            <Dialog.Close aria-label="Close" className={iconButtonClass}>
              <X size={17} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Drawer(props: OverlayProps & { side?: "left" | "right" }) {
  return <Modal {...props} side={props.side ?? "right"} />;
}

export function ConfirmDialog({
  title,
  description,
  trigger,
  onConfirm,
  confirmLabel = "Confirm",
}: Pick<OverlayProps, "title" | "description"> & {
  trigger: ReactElement;
  onConfirm: () => void;
  confirmLabel?: string;
}) {
  return (
    <Modal title={title} description={description} trigger={trigger}>
      <div className="flex justify-end gap-2">
        <Dialog.Close asChild>
          <Button>Cancel</Button>
        </Dialog.Close>
        <Dialog.Close asChild>
          <Button className={primaryClass} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </Dialog.Close>
      </div>
    </Modal>
  );
}

export function DropdownMenu({
  trigger,
  children,
  label,
  tooltip,
}: {
  trigger: ReactElement;
  children: ReactNode;
  label?: string;
  tooltip?: string;
}) {
  const control = <Menu.Trigger asChild>{trigger}</Menu.Trigger>;
  return (
    <Menu.Root>
      {tooltip ? (
        <Tooltip label={tooltip} side="right">
          {control}
        </Tooltip>
      ) : (
        control
      )}
      <Menu.Portal>
        <Menu.Content
          align="end"
          sideOffset={6}
          className="z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-44 overflow-auto rounded-lg border bg-popover p-1.5 text-popover-foreground shadow-overlay"
        >
          {label && (
            <Menu.Label className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
              {label}
            </Menu.Label>
          )}
          {children}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

export const menuItemClass =
  "flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:opacity-50";
export const DropdownItem = Menu.Item;
export const DropdownCheckbox = Menu.CheckboxItem;

export function Tooltip({
  children,
  label,
  side = "bottom",
}: {
  children: ReactElement;
  label: string;
  side?: "bottom" | "right";
}) {
  return (
    <Tip.Root>
      <Tip.Trigger asChild>{children}</Tip.Trigger>
      <Tip.Portal>
        <Tip.Content
          side={side}
          sideOffset={7}
          className="z-50 rounded-md border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-overlay"
        >
          {label}
        </Tip.Content>
      </Tip.Portal>
    </Tip.Root>
  );
}

export const TooltipProvider = Tip.Provider;

export function Tabs({
  label,
  items,
}: {
  label: string;
  items: { id: string; label: string; content: ReactNode }[];
}) {
  return (
    <Tab.Root defaultValue={items[0]?.id}>
      <Tab.List
        aria-label={label}
        className="mb-4 flex flex-wrap gap-2 border-b"
      >
        {items.map((item) => (
          <Tab.Trigger
            key={item.id}
            value={item.id}
            className="border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground data-[state=active]:border-primary data-[state=active]:text-primary"
          >
            {item.label}
          </Tab.Trigger>
        ))}
      </Tab.List>
      {items.map((item) => (
        <Tab.Content key={item.id} value={item.id}>
          {item.content}
        </Tab.Content>
      ))}
    </Tab.Root>
  );
}

export function NotificationToast({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss: () => void;
}) {
  return (
    <div className="fixed right-4 bottom-4 z-50 flex max-w-[calc(100%-2rem)] items-center gap-2 rounded-lg border bg-card p-2 pl-4 text-sm shadow-overlay">
      <span role="status">{message}</span>
      <Button
        aria-label="Dismiss notification"
        className={iconButtonClass}
        onClick={onDismiss}
      >
        <X size={16} />
      </Button>
    </div>
  );
}
