import {
  Bell,
  Bolt,
  ChevronRight,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  UserRound,
} from "lucide-react";
import { useState } from "react";
import { Link, Outlet, useLocation } from "react-router";
import {
  Button,
  EmptyState,
  iconButtonClass,
} from "@ecommerce/ui/components/page";
import {
  Drawer,
  DropdownItem,
  DropdownMenu,
  Tooltip,
  TooltipProvider,
  menuItemClass,
} from "@ecommerce/ui/components/overlays";
import { cn } from "@ecommerce/ui/lib/utils";
import { Brand, SidebarNav } from "./sidebar";
import { CommandPalette } from "./command-palette";
import { demoPages, discoverNavigation, pages } from "./navigation";
import { useCommerce } from "../pages/commerce/shared";
import { useAuth, useCan } from "../auth/context";
import { errorMessage, signOut } from "../auth/client";
import { usePreferences } from "../state/preferences-provider";
import { themes } from "../state/preferences";

const themeIcons = { light: Sun, dark: Moon, system: Monitor };

function Breadcrumbs() {
  const { pathname } = useLocation();
  const page = [...pages, ...demoPages].find((page) => page.path === pathname);
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
        <li className="hidden sm:block">
          <Link to="/" className="hover:text-primary">
            Workspace
          </Link>
        </li>
        <li aria-hidden="true" className="hidden sm:block">
          <ChevronRight size={13} />
        </li>
        {page && page.path !== "/" && (
          <>
            <li className="hidden xl:block">{page.groupLabel}</li>
            <li aria-hidden="true" className="hidden xl:block">
              <ChevronRight size={13} />
            </li>
          </>
        )}
        <li
          aria-current="page"
          className="truncate font-medium text-foreground"
        >
          {page?.label ?? "Page unavailable"}
        </li>
      </ol>
    </nav>
  );
}

export function AdminShell() {
  const { preferences, update } = usePreferences();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useAuth();
  const demoAccess = useCan("dashboard.read");
  const maySeeNotifications = useCan("operations.read");
  const [notificationOpen, setNotificationOpen] = useState(false);
  const notifications = useCommerce<
    { id: string; message: string; done: boolean }[]
  >(
    maySeeNotifications && notificationOpen
      ? "/tasks?kind=notification"
      : undefined,
  );
  const [sessionError, setSessionError] = useState("");
  const quick = discoverNavigation({
    permissions: new Set(user?.permissions),
    flags: new Set(),
  })
    .flatMap((group) => group.items)
    .filter((page) => ["/orders", "/inventory"].includes(page.path));
  const collapsed = preferences.sidebar === "collapsed";
  const ThemeIcon = themeIcons[preferences.theme];
  return (
    <TooltipProvider delayDuration={250}>
      <a
        href="#main-content"
        className="sr-only z-60 rounded-md bg-card p-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <div
        className={cn(
          "min-h-dvh lg:grid",
          collapsed
            ? "lg:grid-cols-[var(--sidebar-compact)_minmax(0,1fr)]"
            : "lg:grid-cols-[var(--sidebar-width)_minmax(0,1fr)]",
        )}
      >
        <aside className="sticky top-0 hidden h-dvh flex-col border-r bg-card lg:flex">
          <div
            className={cn(
              "flex h-(--header-height) shrink-0 items-center border-b",
              collapsed ? "justify-center" : "px-4",
            )}
          >
            <Brand compact={collapsed} />
          </div>
          <div className="overflow-y-auto p-2">
            <SidebarNav collapsed={collapsed} />
          </div>
        </aside>
        <div className="min-w-0">
          <header className="sticky top-0 z-20 flex min-h-(--header-height) items-center justify-between gap-2 border-b bg-card px-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
              <div className="hidden lg:block">
                <Tooltip
                  label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                >
                  <Button
                    className={iconButtonClass}
                    aria-label={
                      collapsed ? "Expand sidebar" : "Collapse sidebar"
                    }
                    onClick={() =>
                      update((old) => ({
                        ...old,
                        sidebar: collapsed ? "expanded" : "collapsed",
                      }))
                    }
                  >
                    {collapsed ? (
                      <PanelLeftOpen size={18} />
                    ) : (
                      <PanelLeftClose size={18} />
                    )}
                  </Button>
                </Tooltip>
              </div>
              <div className="lg:hidden">
                <Drawer
                  side="left"
                  title="Navigation"
                  open={mobileOpen}
                  onOpenChange={setMobileOpen}
                  trigger={
                    <Button
                      className={iconButtonClass}
                      aria-label="Open navigation"
                    >
                      <Menu size={19} />
                    </Button>
                  }
                >
                  <SidebarNav onNavigate={() => setMobileOpen(false)} />
                </Drawer>
              </div>
              <Breadcrumbs />
            </div>
            <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
              <CommandPalette />
              <DropdownMenu
                label="Quick navigation"
                trigger={
                  <Button
                    aria-label="Quick navigation"
                    className={iconButtonClass}
                  >
                    <Bolt size={18} />
                  </Button>
                }
              >
                {[...quick, ...(demoAccess ? demoPages.slice(0, 2) : [])].map(
                  (page) => (
                    <DropdownItem
                      key={page.path}
                      asChild
                      className={menuItemClass}
                    >
                      <Link to={page.path}>{page.label}</Link>
                    </DropdownItem>
                  ),
                )}
              </DropdownMenu>
              <DropdownMenu
                label="Theme"
                trigger={
                  <Button className={iconButtonClass} aria-label="Switch theme">
                    <ThemeIcon size={18} />
                  </Button>
                }
              >
                {themes.map((theme) => {
                  const Icon = themeIcons[theme];
                  return (
                    <DropdownItem
                      key={theme}
                      className={menuItemClass}
                      onSelect={() =>
                        update((current) => ({ ...current, theme }))
                      }
                    >
                      <Icon size={16} />
                      <span className="capitalize">{theme}</span>
                      {theme === preferences.theme && (
                        <span className="ml-auto text-xs text-muted-foreground">
                          Active
                        </span>
                      )}
                    </DropdownItem>
                  );
                })}
              </DropdownMenu>
              {maySeeNotifications && (
                <Drawer
                  title="Notifications"
                  open={notificationOpen}
                  onOpenChange={setNotificationOpen}
                  description="Internal notifications from workspace automation."
                  trigger={
                    <Button
                      className={iconButtonClass}
                      aria-label="Notifications"
                    >
                      <Bell size={18} />
                    </Button>
                  }
                >
                  {notifications.isPending ? (
                    <p className="text-sm">Loading notifications…</p>
                  ) : notifications.isError ? (
                    <p role="alert" className="text-sm text-error">
                      {notifications.error.message}
                    </p>
                  ) : !notifications.data?.some((item) => !item.done) ? (
                    <EmptyState
                      title="No unread notifications"
                      icon={<Bell size={19} />}
                    />
                  ) : (
                    <ul className="divide-y">
                      {notifications.data
                        .filter((item) => !item.done)
                        .map((item) => (
                          <li className="py-2 text-sm" key={item.id}>
                            {item.message}
                          </li>
                        ))}
                    </ul>
                  )}
                  <Link
                    className="text-sm text-primary underline"
                    to="/notifications"
                    onClick={() => setNotificationOpen(false)}
                  >
                    Open notifications
                  </Link>
                </Drawer>
              )}
              <DropdownMenu
                label={
                  user ? `${user.firstName} ${user.lastName}` : "My account"
                }
                trigger={
                  <Button
                    className={cn(
                      iconButtonClass,
                      "size-8 rounded-full bg-accent text-accent-foreground",
                    )}
                    aria-label="Profile menu"
                  >
                    <UserRound size={16} />
                  </Button>
                }
              >
                <DropdownItem asChild className={menuItemClass}>
                  <Link to="/settings/appearance">Appearance settings</Link>
                </DropdownItem>
                <DropdownItem asChild className={menuItemClass}>
                  <Link to="/account">My account</Link>
                </DropdownItem>
                <DropdownItem asChild className={menuItemClass}>
                  <Link to="/account/security">Account security</Link>
                </DropdownItem>
                <DropdownItem
                  className={menuItemClass}
                  onSelect={() => {
                    setSessionError("");
                    void signOut().catch((error) =>
                      setSessionError(errorMessage(error)),
                    );
                  }}
                >
                  Sign out
                </DropdownItem>
              </DropdownMenu>
            </div>
          </header>
          <main id="main-content" tabIndex={-1}>
            {sessionError && (
              <p
                role="alert"
                className="mx-4 mt-3 rounded-md bg-error-surface p-3 text-sm text-error"
              >
                {sessionError}
              </p>
            )}
            <Outlet />
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
