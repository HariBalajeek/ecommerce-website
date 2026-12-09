import assert from "node:assert/strict";
import { test } from "node:test";
import process from "node:process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { chromium, expect } from "@playwright/test";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createApp } from "../apps/api/src/app.ts";
import { bootstrap } from "../apps/api/src/cli/bootstrap.ts";
import { seedDemo } from "../apps/api/src/cli/demo.ts";
import { readEnv } from "../apps/api/src/config/env.ts";
import { disconnectDatabase } from "../apps/api/src/database/connection.ts";
import {
  Product,
  Customer,
  Order,
  StockMovement,
  Media,
} from "../apps/api/src/modules/commerce/models.ts";

test("live browser draft isolation, checkout, fulfilment and dashboard", async () => {
  const root = process.cwd();
  const adminOrigin = "http://localhost:5484",
    shopOrigin = "http://localhost:5483";
  const password = "Disposable browser test password.";
  const media = await mkdtemp(join(tmpdir(), "ecommerce-browser-"));
  process.env.COMMERCE_MEDIA_DIR = media;
  const repl = await MongoMemoryReplSet.create({
    replSet: { count: 1, ip: "127.0.0.1" },
  });
  const processes = [];
  let server, browser, staff, customer;
  async function wait(url) {
    for (let i = 0; i < 80; i++) {
      try {
        if ((await globalThis.fetch(url)).ok) return;
      } catch {
        /* The child server is still starting. */
      }
      await setTimeout(100);
    }
    throw new Error("Service did not start.");
  }
  try {
    const env = readEnv({
      NODE_ENV: "test",
      MONGODB_URI: repl.getUri(),
      MONGODB_DB_NAME: "demo_browser",
      ADMIN_ORIGIN: adminOrigin,
      STOREFRONT_ORIGIN: shopOrigin,
      JWT_ACCESS_SECRET: randomBytes(32).toString("hex"),
      JWT_REFRESH_SECRET: randomBytes(32).toString("hex"),
    });
    await bootstrap(env, { email: "demo-admin@example.test", password });
    await seedDemo(env);
    const counts = () =>
      Promise.all([
        Product.countDocuments(),
        Customer.countDocuments(),
        Order.countDocuments(),
        StockMovement.countDocuments(),
        Media.countDocuments(),
      ]);
    const firstSeed = await counts();
    assert.deepEqual(firstSeed.slice(0, 3), [100, 50, 150]);
    await seedDemo(env);
    assert.deepEqual(await counts(), firstSeed);
    server = createApp(env).listen(0, "127.0.0.1");
    await once(server, "listening");
    const api = "http://localhost:" + server.address().port + "/api/v1";
    assert.equal((await globalThis.fetch(api + "/ready")).status, 200);
    for (const [workspace, key, port] of [
      ["admin", "ADMIN_PORT", "5484"],
      ["storefront", "STOREFRONT_PORT", "5483"],
    ]) {
      const processResult = spawn(
        "node",
        ["../../node_modules/vite/bin/vite.js", "--bypass-lock"],
        {
          cwd: root + "/apps/" + workspace,
          stdio: "inherit",
          env: { ...process.env, [key]: port, VITE_API_BASE_URL: api },
        },
      );
      processes.push(processResult);
    }
    await Promise.all([wait(adminOrigin), wait(shopOrigin)]);
    browser = await chromium.launch();
    staff = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    customer = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    for (const page of [staff, customer]) {
      page.on("pageerror", (error) => errors.push(error.message));
      page.setDefaultTimeout(10_000);
    }
    await staff.goto(adminOrigin + "/page-builder");
    await staff
      .getByLabel("Email", { exact: true })
      .fill("demo-admin@example.test");
    await staff.getByLabel("Password", { exact: true }).fill(password);
    await staff.getByRole("button", { name: "Sign in", exact: true }).click();
    await staff
      .getByRole("heading", { name: "Page builder", exact: true })
      .waitFor();
    await staff
      .getByRole("button", { name: "Well made for everyday.", exact: true })
      .click();
    await staff
      .getByLabel("Heading", { exact: true })
      .fill("Well made for everyday essentials.");
    await staff
      .getByRole("button", { name: "Save draft", exact: true })
      .click();
    await staff.getByText("Draft saved.", { exact: true }).waitFor();
    await customer.goto(shopOrigin);
    await expect(
      customer.getByRole("heading", {
        name: "Well made for everyday.",
        exact: true,
      }),
    ).toBeVisible();
    await staff.getByRole("button", { name: "Publish", exact: true }).click();
    await staff.getByRole("button", { name: "Confirm", exact: true }).click();
    await staff.getByText("Revision 2 published.", { exact: true }).waitFor();
    await customer.goto(shopOrigin);
    await customer
      .getByRole("heading", {
        name: "Well made for everyday essentials.",
        exact: true,
      })
      .waitFor();
    assert.equal(
      await customer.evaluate(
        () => globalThis.document.documentElement.scrollWidth,
      ),
      390,
    );
    await customer.goto(shopOrigin + "/products/demo-fashion-05");
    await customer
      .getByLabel("Variant", { exact: true })
      .selectOption("DEMO-FASHION-05-2");
    await customer
      .getByRole("button", { name: "Add to cart", exact: true })
      .click();
    await customer
      .getByRole("link", { name: "View cart", exact: true })
      .click();
    await customer.getByRole("link", { name: "Checkout", exact: true }).click();
    for (const [name, value] of [
      ["Email address", "guest@example.test"],
      ["Full name", "Browser Guest"],
      ["Street address", "42 Sample Road"],
      ["City", "Mumbai"],
      ["State or region", "Maharashtra"],
      ["Postal code", "400001"],
      ["Coupon code", "DEMO10"],
    ]) {
      await customer.getByLabel(name, { exact: true }).fill(value);
    }
    await customer
      .getByRole("button", {
        name: "Review order and apply coupon",
        exact: true,
      })
      .click();
    await customer
      .getByLabel("Payment method", { exact: true })
      .selectOption("mock");
    await customer
      .getByRole("button", { name: "Place order", exact: true })
      .click();
    await customer
      .getByRole("heading", { name: "Order details", exact: true })
      .waitFor();
    const order = customer.url().split("/").at(-1);
    assert(order?.startsWith("ORD-"));
    await staff.goto(adminOrigin + "/orders");
    const row = staff.getByRole("row").filter({ hasText: order });
    await row.getByRole("button", { name: /Actions for/ }).click();
    await staff.getByRole("menuitem", { name: "View order" }).click();
    await staff.getByRole("button", { name: "Mark processing" }).click();
    await staff.getByRole("button", { name: "Mark packed" }).click();
    await staff.getByLabel("Tracking reference").fill("BROWSER-TRACK");
    await staff.getByRole("button", { name: "Mark shipped" }).click();
    await staff.getByRole("button", { name: "Mark delivered" }).waitFor();
    await customer.reload();
    await customer.getByText("BROWSER-TRACK").waitFor();
    await staff.goto(adminOrigin + "/");
    await staff
      .getByRole("heading", { name: "Total revenue", exact: true })
      .waitFor();
    await staff.getByText(order, { exact: true }).waitFor();
    assert.deepEqual(errors, []);
  } catch (error) {
    await mkdir("test-results", { recursive: true });
    const artifacts = await mkdtemp("test-results/commerce-live-");
    await Promise.allSettled([
      staff?.screenshot({ path: join(artifacts, "admin.png") }),
      customer?.screenshot({ path: join(artifacts, "storefront.png") }),
    ]);
    throw error;
  } finally {
    await browser?.close();
    for (const child of processes)
      if (child.exitCode === null && child.signalCode === null && child.pid) {
        const stopped = once(child, "exit");
        child.kill("SIGTERM");
        await stopped;
      }
    if (server) await new Promise((resolve) => server.close(resolve));
    await disconnectDatabase();
    await repl.stop();
    await rm(media, { recursive: true });
  }
});
