import { expect, test, type Page } from "@playwright/test";
import { registry } from "../apps/api/src/modules/administration/registry";

const authOrigin = "http://localhost:5374";
const authPath = "**/api/v1/auth/refresh";
const responseHeaders = {
  "Access-Control-Allow-Origin": authOrigin,
  "Access-Control-Allow-Credentials": "true",
  "Access-Control-Allow-Headers":
    "X-Admin-Request, Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH",
};
const browserUser = {
  id: "a".repeat(24),
  email: "test@example.test",
  firstName: "Test",
  lastName: "Administrator",
  status: "active",
  permissions: registry.map((entry) => entry.key),
  roles: [],
  sessionId: "b".repeat(24),
};

async function mockSession(
  page: Page,
  permissions: string[] | null = browserUser.permissions,
) {
  await page.unroute(authPath);
  await page.route(authPath, async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: responseHeaders });
      return;
    }
    await route.fulfill({
      status: permissions ? 200 : 401,
      headers: responseHeaders,
      json: permissions
        ? {
            success: true,
            data: {
              accessToken: "browser-test-fixture",
              user: { ...browserUser, permissions },
            },
          }
        : {
            success: false,
            error: {
              code: "SESSION_REQUIRED",
              message: "Sign in to continue.",
            },
          },
    });
  });
}

test.beforeEach(async ({ page }) => {
  await mockSession(page);
  await page.route("**/api/v1/commerce/dashboard?*", async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: responseHeaders });
      return;
    }
    const totals = { orders: 0, paid: 0, revenue: 0, profit: 0, refunds: 0 };
    await route.fulfill({
      status: 200,
      headers: responseHeaders,
      json: {
        success: true,
        data: {
          currency: "INR",
          current: totals,
          previous: totals,
          average: 0,
          customers: 0,
          newCustomers: 0,
          pending: 0,
          trends: [],
          statuses: [],
          recent: [],
          activity: [],
          low: [],
        },
      },
    });
  });
  await page.route("**/api/v1/account/preferences", async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: responseHeaders });
      return;
    }
    await route.fulfill({
      status: 200,
      headers: responseHeaders,
      json: {
        success: true,
        data: { appearance: null, securityNotifications: true },
      },
    });
  });
});

const modules = [
  ["/activity", "Activity"],
  ["/campaigns", "Campaigns"],
];

test("configured modules route directly and show their state", async ({
  page,
}) => {
  test.setTimeout(90_000);
  for (const [path, label] of modules) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: label, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(`${label} is not implemented`, { exact: true }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("navigation", { name: "Main navigation" })
        .getByRole("link", { name: label, exact: true }),
    ).toHaveAttribute("aria-current", "page");
  }
});

test("theme, density, motion and sidebar preferences survive reload", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/settings/appearance");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByLabel("Theme", { exact: true }).selectOption("light");
  await page.getByLabel("Motion", { exact: true }).selectOption("reduce");
  await page.getByLabel("Table density").selectOption("compact");
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).toHaveAttribute("data-motion", "reduce");
  await expect(page.getByLabel("Table density")).toHaveValue("compact");
  await expect(
    page.getByRole("button", { name: "Expand sidebar" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Commerce", exact: true }).click();
  await page.getByRole("menuitem", { name: "Products" }).click();
  await expect(page).toHaveURL(/\/products$/);
});

test("keyboard palette navigates and switches themes", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Search navigation" }),
  ).toBeVisible();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("combobox", { name: "Search commands" });
  await expect(search).toBeFocused();
  await search.fill("commerce");
  await search.press("ArrowDown");
  await expect(page.getByRole("option", { selected: true })).toContainText(
    "Categories",
  );
  await search.press("Enter");
  await expect(page).toHaveURL(/\/categories$/);
  await page.keyboard.press("Meta+k");
  await search.fill("dark theme");
  await search.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("table sorting, filtering, selection, sizing and preferences", async ({
  page,
}) => {
  await page.goto("/demos/table");
  const table = page.getByRole("table", { name: "sample orders" });
  await expect(table.getByRole("row")).toHaveCount(11);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(table.getByRole("row")).toHaveCount(3);
  await page.getByLabel("Rows per page").selectOption("5");
  await expect(table.getByRole("row")).toHaveCount(6);
  await table.getByRole("button", { name: "Customer" }).click();
  await expect(
    table.getByRole("columnheader", { name: /Customer/ }),
  ).toHaveAttribute("aria-sort", "ascending");
  await page
    .getByLabel("Order status", { exact: true })
    .selectOption("Processing");
  await expect(table.getByText("Fulfilled")).toHaveCount(0);
  await page
    .getByRole("checkbox", { name: "Select all rows on this page" })
    .check();
  await expect(page.getByText(/\d selected/)).toBeVisible();
  await page.getByRole("button", { name: "Review selected" }).click();
  await expect(
    page.getByRole("dialog", { name: "Selected sample records" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page
    .getByRole("separator", { name: "Resize Amount" })
    .press("ArrowRight");
  await expect(
    page.getByRole("separator", { name: "Resize Amount" }),
  ).toHaveAttribute("aria-valuenow", "105");
  await page.getByRole("button", { name: "Columns" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Amount" }).click();
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(table.getByRole("columnheader", { name: /Amount/ })).toHaveCount(
    0,
  );
  await expect(page.getByLabel("Rows per page")).toHaveValue("5");
  await page
    .getByRole("searchbox", { name: "Search sample orders" })
    .fill("no such order");
  await expect(page.getByText("No matching rows")).toBeVisible();
});

test("form validates, previews a successful submit, and guards unsaved navigation", async ({
  page,
}) => {
  await page.goto("/demos/form");
  await page.getByRole("button", { name: "Validate demo form" }).click();
  await expect(page.getByText("Enter a display name.")).toBeVisible();
  await expect(page.getByLabel("Display name")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await page.getByLabel("Display name").fill("Operations workspace");
  await page.getByLabel("Region").selectOption("eu");
  await page.getByLabel("Start date").fill("2026-12-08");
  await page.getByLabel("Channels").selectOption(["web", "mobile"]);
  await page.getByRole("button", { name: "Validate demo form" }).click();
  await expect(
    page.getByText("Validation passed. This demo did not save any records."),
  ).toBeVisible();
  await page.getByLabel("Display name").fill("Unsaved edit");
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Data table demo" })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Discard unsaved changes?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByLabel("Display name")).toHaveValue("Unsaved edit");
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Data table demo" })
    .click();
  await page.getByRole("button", { name: "Discard changes" }).click();
  await expect(page).toHaveURL(/\/demos\/table$/);
});

test("dashboard layout can be reordered, hidden, restored and persisted", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("API connected")).toBeVisible();
  await page.getByRole("button", { name: "Customize" }).click();
  await page.getByRole("button", { name: "Move Revenue over time up" }).click();
  await page.getByRole("checkbox", { name: "Recent activity" }).uncheck();
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.locator("[data-widget]").first()).toHaveAttribute(
    "data-widget",
    "revenue",
  );
  await expect(
    page.getByRole("heading", { name: "Recent activity" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Customize" }).click();
  await page.getByRole("button", { name: "Reset to default" }).click();
  await page.getByRole("button", { name: "Reset layout" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-widget]").first()).toHaveAttribute(
    "data-widget",
    "metrics",
  );
  await expect(
    page.getByRole("heading", { name: "Recent activity" }),
  ).toBeVisible();
});

test("showcase opens in development and storefront still has live health", async ({
  page,
}) => {
  await page.goto("/dev/components");
  await expect(
    page.getByRole("heading", { name: "Component showcase" }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Table" }).click();
  await expect(
    page.getByRole("table", { name: "sample orders" }),
  ).toBeVisible();
  await page.route("**/api/v1/shop/config", async (route) => {
    await route.fulfill({
      status: 200,
      headers: {
        "Access-Control-Allow-Origin": "http://localhost:5373",
        "Access-Control-Allow-Credentials": "true",
      },
      json: {
        success: true,
        data: {
          theme: {
            name: "Commerce",
            primary: "#285b47",
            secondary: "#e8f2e9",
            typography: "sans",
            radius: 12,
            navigation: [],
            footerLinks: [],
            social: [],
          },
          currency: "INR",
          sections: [],
          featured: [],
          products: [],
          newest: [],
          best: [],
          categories: [],
          brands: [],
          maintenance: false,
        },
      },
    });
  });
  await page.goto("http://localhost:5373");
  await expect(
    page.getByRole("heading", { name: "Commerce", exact: true }),
  ).toBeVisible();
  const health = await page.request.get("http://localhost:4400/api/v1/health");
  expect(health.ok()).toBeTruthy();
  expect((await health.json()).data.status).toBe("ok");
});

for (const width of [1440, 820, 390, 320]) {
  test(`responsive navigation and horizontal containment at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      "/",
      "/demos/table",
      "/demos/form",
      "/settings/appearance",
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth), {
          message: `${path} must keep horizontal scrolling within the table`,
        })
        .toBeLessThanOrEqual(width);
    }
    if (width < 1024) {
      await page.getByRole("button", { name: "Open navigation" }).click();
      const drawer = page.getByRole("dialog", { name: "Navigation" });
      await drawer
        .getByRole("button", { name: "Commerce", exact: true })
        .click();
      await drawer.getByRole("link", { name: "Products" }).click();
      await expect(drawer).toHaveCount(0);
      await expect(page).toHaveURL(/\/products$/);
    }
  });
}

test("anonymous users are redirected before the admin shell renders", async ({
  page,
}) => {
  await mockSession(page, null);
  await page.goto("/staff");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Main navigation" }),
  ).toHaveCount(0);
});

test("restricted users cannot discover or open unauthorized routes", async ({
  page,
}) => {
  await mockSession(page, ["dashboard.read", "products.read"]);
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(nav.getByRole("button", { name: "Marketing" })).toHaveCount(0);
  await nav.getByRole("button", { name: "Commerce", exact: true }).click();
  await expect(nav.getByRole("link", { name: "Products" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Orders" })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Search navigation" }),
  ).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox", { name: "Search commands" }).fill("Staff");
  await expect(page.getByText("No matching commands.")).toBeVisible();
  await page.goto("/staff");
  await expect(page.getByText("Access denied", { exact: true })).toBeVisible();
});
