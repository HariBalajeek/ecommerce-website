import {
  ContentCard,
  PageContainer,
  PageHeader,
  SectionHeader,
} from "@ecommerce/ui/components/page";
import { SelectField } from "@ecommerce/ui/components/fields";
import { usePreferences } from "../state/preferences-provider";
import {
  densities,
  motions,
  pageSizes,
  themes,
  type Preferences,
} from "../state/preferences";

function options(values: readonly (string | number)[]) {
  return values.map((value) => ({
    value: String(value),
    label:
      typeof value === "number"
        ? String(value)
        : value[0]?.toUpperCase() + value.slice(1),
  }));
}

export function AppearancePage() {
  const { preferences, update } = usePreferences();
  function set<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    update((current) => ({ ...current, [key]: value }));
  }
  return (
    <PageContainer>
      <PageHeader
        title="Appearance"
        description="Choose how this admin workspace looks on this browser."
      />
      <ContentCard className="grid max-w-3xl gap-5">
        <SectionHeader title="Interface" />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Theme"
            options={options(themes)}
            value={preferences.theme}
            onChange={(event) => {
              const value = themes.find(
                (theme) => theme === event.target.value,
              );
              if (value) set("theme", value);
            }}
          />
          <SelectField
            label="Motion"
            options={[
              { value: "system", label: "Follow system" },
              { value: "reduce", label: "Reduce motion" },
              { value: "full", label: "Allow motion" },
            ]}
            value={preferences.motion}
            onChange={(event) => {
              const value = motions.find(
                (motion) => motion === event.target.value,
              );
              if (value) set("motion", value);
            }}
          />
          <SelectField
            label="Desktop sidebar"
            options={options(["expanded", "collapsed"])}
            value={preferences.sidebar}
            onChange={(event) =>
              set(
                "sidebar",
                event.target.value === "collapsed" ? "collapsed" : "expanded",
              )
            }
          />
        </div>
      </ContentCard>
      <ContentCard className="grid max-w-3xl gap-5">
        <SectionHeader title="Tables" />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Table density"
            options={options(densities)}
            value={preferences.density}
            onChange={(event) =>
              set(
                "density",
                event.target.value === "compact" ? "compact" : "comfortable",
              )
            }
          />
          <SelectField
            label="Default page size"
            options={options(pageSizes)}
            value={preferences.pageSize}
            onChange={(event) => {
              const value = pageSizes.find(
                (size) => size === Number(event.target.value),
              );
              if (value) set("pageSize", value);
            }}
          />
        </div>
      </ContentCard>
    </PageContainer>
  );
}
