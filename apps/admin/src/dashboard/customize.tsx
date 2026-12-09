import { ArrowDown, ArrowUp, SlidersHorizontal } from "lucide-react";
import { Button, iconButtonClass } from "@ecommerce/ui/components/page";
import { ConfirmDialog, Drawer } from "@ecommerce/ui/components/overlays";
import { CheckboxField } from "@ecommerce/ui/components/fields";
import {
  defaultPreferences,
  moveWidget,
  type WidgetId,
} from "../state/preferences";
import { usePreferences } from "../state/preferences-provider";

export const widgetLabels: Record<WidgetId, string> = {
  metrics: "Key metrics",
  revenue: "Revenue over time",
  status: "Order status",
  orders: "Recent orders",
  activity: "Recent activity",
  stock: "Low stock alerts",
  actions: "Quick actions",
};

export function CustomizeDashboard() {
  const { preferences, update } = usePreferences();
  const { order, hidden } = preferences.widgets;
  function move(id: WidgetId, offset: -1 | 1) {
    update((old) => ({
      ...old,
      widgets: {
        ...old.widgets,
        order: moveWidget(old.widgets.order, id, offset),
      },
    }));
  }
  return (
    <Drawer
      title="Customize dashboard"
      description="Choose which widgets appear and change their order."
      trigger={
        <Button>
          <SlidersHorizontal size={16} />
          Customize
        </Button>
      }
    >
      <ol className="mb-4 grid gap-2">
        {order.map((id, index) => (
          <li
            key={id}
            className="flex items-center justify-between gap-2 rounded-md border p-2"
          >
            <CheckboxField
              label={widgetLabels[id]}
              checked={!hidden.includes(id)}
              onChange={(event) => {
                const show = event.target.checked;
                update((old) => ({
                  ...old,
                  widgets: {
                    ...old.widgets,
                    hidden: show
                      ? old.widgets.hidden.filter((widget) => widget !== id)
                      : [...old.widgets.hidden, id],
                  },
                }));
              }}
            />
            <div className="flex shrink-0">
              <Button
                className={iconButtonClass}
                aria-label={`Move ${widgetLabels[id]} up`}
                disabled={index === 0}
                onClick={() => move(id, -1)}
              >
                <ArrowUp size={16} />
              </Button>
              <Button
                className={iconButtonClass}
                aria-label={`Move ${widgetLabels[id]} down`}
                disabled={index === order.length - 1}
                onClick={() => move(id, 1)}
              >
                <ArrowDown size={16} />
              </Button>
            </div>
          </li>
        ))}
      </ol>
      <ConfirmDialog
        title="Reset dashboard layout?"
        description="Restore the default widget order and visibility."
        trigger={<Button>Reset to default</Button>}
        confirmLabel="Reset layout"
        onConfirm={() =>
          update((old) => ({ ...old, widgets: defaultPreferences.widgets }))
        }
      />
    </Drawer>
  );
}
