import {
  ArrowUpRight,
  Command,
  Monitor,
  Moon,
  Search,
  Sun,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Button, fieldClass } from "@ecommerce/ui/components/page";
import { Modal } from "@ecommerce/ui/components/overlays";
import { cn } from "@ecommerce/ui/lib/utils";
import { usePreferences } from "../state/preferences-provider";
import { themes } from "../state/preferences";
import { demoPages, discoverNavigation } from "./navigation";
import { useAuth, useCan } from "../auth/context";

export type PaletteCommand = {
  id: string;
  label: string;
  category: string;
  action: () => void;
};
const themeIcons = { light: Sun, dark: Moon, system: Monitor };

export function CommandPalette({
  commands = [],
}: {
  commands?: PaletteCommand[];
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const navigate = useNavigate();
  const { update } = usePreferences();
  const activeRef = useRef<HTMLLIElement | null>(null);
  const { user } = useAuth();
  const demoAccess = useCan("dashboard.read");
  const pages = discoverNavigation({
    permissions: new Set(user?.permissions),
    flags: new Set(),
  }).flatMap((group) => group.items);
  const entries = [
    ...[...pages, ...(demoAccess ? demoPages : [])].map((page) => ({
      id: page.path,
      label: page.label,
      category: page.groupLabel,
      Icon: page.icon,
      action: () => navigate(page.path),
    })),
    ...themes.map((theme) => ({
      id: `theme-${theme}`,
      label: `Use ${theme} theme`,
      category: "Appearance",
      Icon: themeIcons[theme],
      action: () => update((current) => ({ ...current, theme })),
    })),
    ...commands.map((command) => ({ ...command, Icon: Command })),
  ].filter((entry) =>
    query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((word) =>
        `${entry.label} ${entry.category}`.toLowerCase().includes(word),
      ),
  );

  function changeOpen(value: boolean) {
    if (value) {
      setQuery("");
      setIndex(0);
    }
    setOpen(value);
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        changeOpen(true);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest" });
  }, [index, open]);

  function select(action: () => void) {
    setOpen(false);
    action();
  }

  return (
    <div className="relative">
      <Modal
        title="Command palette"
        description="Find pages and run workspace commands."
        open={open}
        onOpenChange={changeOpen}
        trigger={
          <Button
            aria-label="Search navigation"
            aria-keyshortcuts="Control+K Meta+K"
            className="h-9 min-w-9 justify-start gap-2 p-2 text-muted-foreground sm:w-56 sm:px-3"
          >
            <Search size={16} />
            <span className="hidden flex-1 text-left sm:inline">
              Search navigation
            </span>
          </Button>
        }
      >
        <input
          autoFocus
          role="combobox"
          aria-label="Search commands"
          aria-expanded="true"
          aria-controls="command-results"
          aria-activedescendant={
            entries[index] ? `command-option-${index}` : undefined
          }
          aria-autocomplete="list"
          placeholder="Search pages or commands…"
          value={query}
          className={fieldClass}
          onChange={(event) => {
            setQuery(event.target.value);
            setIndex(0);
          }}
          onKeyDown={(event) => {
            if (!entries.length) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setIndex(
                (index +
                  (event.key === "ArrowDown" ? 1 : -1) +
                  entries.length) %
                  entries.length,
              );
            }
            const entry = entries[index];
            if (event.key === "Enter" && entry) {
              event.preventDefault();
              select(entry.action);
            }
          }}
        />
        <ul
          id="command-results"
          role="listbox"
          aria-label="Matching commands"
          className="mt-2 max-h-[min(45dvh,22rem)] overflow-auto"
        >
          {entries.map(({ id, label, category, Icon, action }, position) => (
            <li
              key={id}
              id={`command-option-${position}`}
              ref={position === index ? activeRef : undefined}
              role="option"
              aria-selected={position === index}
              onPointerMove={() => setIndex(position)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => select(action)}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm",
                position === index && "bg-accent text-accent-foreground",
              )}
            >
              <Icon size={16} className="shrink-0" />
              <span>{label}</span>
              <span className="ml-auto text-xs text-muted-foreground">
                {category}
              </span>
              <ArrowUpRight size={14} className="shrink-0" />
            </li>
          ))}
        </ul>
        {!entries.length && (
          <p role="status" className="py-4 text-sm text-muted-foreground">
            No matching commands.
          </p>
        )}
        <p className="mt-3 border-t pt-2 text-xs text-muted-foreground">
          ↑ ↓ Move · Enter Select · Esc Close
        </p>
      </Modal>
      <kbd
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 rounded border bg-background px-1.5 text-xs text-muted-foreground sm:inline"
      >
        ⌘ K
      </kbd>
    </div>
  );
}
