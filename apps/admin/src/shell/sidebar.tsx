import { ChevronDown, Layers3 } from "lucide-react";
import { useId, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import {
  DropdownItem,
  DropdownMenu,
  Tooltip,
  menuItemClass,
} from "@ecommerce/ui/components/overlays";
import { cn } from "@ecommerce/ui/lib/utils";
import { discoverNavigation, demoPages } from "./navigation";
import { useAuth, useCan } from "../auth/context";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      to="/"
      aria-label={compact ? "Commerce administration home" : undefined}
      className={cn(
        "flex shrink-0 items-center gap-2.5 rounded-md",
        compact && "justify-center",
      )}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
        <Layers3 size={19} />
      </span>
      {!compact && (
        <span className="leading-tight">
          <span className="block text-sm font-semibold">Commerce</span>
          <span className="block text-xs text-muted-foreground">
            Administration
          </span>
        </span>
      )}
    </Link>
  );
}

const linkClass =
  "flex min-h-9 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground";
const activeClass =
  "bg-accent font-semibold text-accent-foreground hover:bg-accent hover:text-accent-foreground";

export function SidebarNav({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const { pathname } = useLocation();
  const id = useId();
  const { user } = useAuth();
  const demoAccess = useCan("dashboard.read");
  const navigationGroups = discoverNavigation({
    permissions: new Set(user?.permissions),
    flags: new Set(),
  });
  return (
    <nav aria-label="Main navigation" className="grid gap-1">
      {navigationGroups.map((group) => {
        const active = group.items.some((item) => item.path === pathname);
        const isOpen = opened[group.id] ?? (active || group.id === "overview");
        const contentId = `${id}-${group.id}`;
        const Icon = group.icon;
        return (
          <div key={group.id}>
            {collapsed ? (
              <DropdownMenu
                label={group.label}
                tooltip={group.label}
                trigger={
                  <button
                    type="button"
                    aria-label={group.label}
                    className={cn(
                      linkClass,
                      "mx-auto min-w-10 justify-center p-2",
                      active && activeClass,
                    )}
                  >
                    <Icon size={18} />
                  </button>
                }
              >
                {group.items.map((item) => (
                  <DropdownItem
                    asChild
                    key={item.path}
                    className={cn(
                      menuItemClass,
                      pathname === item.path && activeClass,
                    )}
                  >
                    <NavLink to={item.path} end onClick={onNavigate}>
                      <item.icon size={16} />
                      {item.label}
                    </NavLink>
                  </DropdownItem>
                ))}
              </DropdownMenu>
            ) : (
              <>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={contentId}
                  onClick={() =>
                    setOpened((current) => ({
                      ...current,
                      [group.id]: !isOpen,
                    }))
                  }
                  className={cn(
                    linkClass,
                    "w-full font-medium",
                    active && "text-foreground",
                  )}
                >
                  <Icon size={17} />
                  {group.label}
                  <ChevronDown
                    size={14}
                    className={cn("ml-auto", isOpen && "rotate-180")}
                  />
                </button>
                <ul
                  id={contentId}
                  hidden={!isOpen}
                  className="my-1 ml-4 space-y-0.5 border-l pl-2"
                >
                  {group.items.map((item) => (
                    <li key={item.path}>
                      <NavLink
                        to={item.path}
                        end
                        onClick={onNavigate}
                        className={({ isActive }) =>
                          cn(linkClass, isActive && activeClass)
                        }
                      >
                        <item.icon size={15} className="shrink-0" />
                        <span>{item.label}</span>
                        {item.badge && (
                          <span className="ml-auto rounded bg-muted px-1.5 text-xs">
                            {item.badge}
                          </span>
                        )}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        );
      })}
      <div className="mt-3 grid gap-1 border-t pt-3">
        {!collapsed && (
          <p className="px-2.5 pb-1 text-xs font-semibold text-muted-foreground">
            UI examples
          </p>
        )}
        {(demoAccess ? demoPages : []).map((item) => {
          const link = (
            <NavLink
              key={item.path}
              to={item.path}
              end
              aria-label={collapsed ? item.label : undefined}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  linkClass,
                  collapsed && "mx-auto min-w-10 justify-center p-2",
                  isActive && activeClass,
                )
              }
            >
              <item.icon size={16} className="shrink-0" />
              {!collapsed && item.label}
            </NavLink>
          );
          return collapsed ? (
            <Tooltip key={item.path} side="right" label={item.label}>
              {link}
            </Tooltip>
          ) : (
            link
          );
        })}
      </div>
    </nav>
  );
}
