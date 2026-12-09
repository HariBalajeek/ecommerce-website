import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createApp } from "../src/app.js";
import { bootstrap } from "../src/cli/bootstrap.js";
import { readEnv } from "../src/config/env.js";
import { disconnectDatabase } from "../src/database/connection.js";
import type { ShopOrder, SalesReport } from "@ecommerce/types";

test(
  "builder, variant checkout, promotion, fulfilment, return stock, and dashboard",
  { timeout: 120_000 },
  async () => {
    const repl = await MongoMemoryReplSet.create({
      replSet: { count: 1, ip: "127.0.0.1" },
    });
    const env = readEnv({
      NODE_ENV: "test",
      MONGODB_URI: repl.getUri(),
      MONGODB_DB_NAME: "commerce_smoke",
      JWT_ACCESS_SECRET: randomBytes(32).toString("hex"),
      JWT_REFRESH_SECRET: randomBytes(32).toString("hex"),
    });
    const password = "Fictional isolated test password.";
    let server: ReturnType<ReturnType<typeof createApp>["listen"]> | undefined;
    try {
      await bootstrap(env, { email: "commerce-admin@example.test", password });
      server = createApp(env).listen(0, "127.0.0.1");
      await once(server, "listening");
      const address = server.address();
      assert(address && typeof address !== "string");
      const url = `http://127.0.0.1:${address.port}/api/v1`;
      let admin = "";
      const request = (
        path: string,
        method = "GET",
        body?: unknown,
        proof?: string,
      ) => {
        const shopper = path.startsWith("/shop");
        return fetch(url + path, {
          method,
          headers: {
            origin: shopper ? env.storefrontOrigin : env.adminOrigin,
            ...(!shopper && admin && { authorization: `Bearer ${admin}` }),
            "x-shop-request": "1",
            "x-admin-request": "1",
            ...(body !== undefined && { "content-type": "application/json" }),
            ...(proof && { "x-order-token": proof }),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      };
      async function data<T>(response: Response, expected = 200): Promise<T> {
        const payload = (await response.json()) as {
          success: boolean;
          data: T;
          error?: { message: string };
        };
        assert.equal(
          response.status,
          expected,
          payload.error?.message ?? response.statusText,
        );
        assert.equal(payload.success, true);
        return payload.data;
      }
      admin = (
        await data<{ accessToken: string }>(
          await request("/auth/login", "POST", {
            email: "commerce-admin@example.test",
            password,
          }),
        )
      ).accessToken;
      const attribute = await data<{ id: string }>(
        await request("/commerce/taxonomy/attributes", "POST", {
          name: "Colour",
          slug: "colour",
          type: "select",
          options: ["Forest", "Sand"],
        }),
        201,
      );
      const category = await data<{ id: string }>(
        await request("/commerce/taxonomy/categories", "POST", {
          name: "Apparel",
          slug: "apparel",
          attributes: [attribute.id],
        }),
        201,
      );
      const warehouse = await data<{ id: string }>(
        await request("/commerce/taxonomy/warehouses", "POST", {
          name: "Primary",
          slug: "primary",
        }),
        201,
      );
      const product = await data<{ id: string }>(
        await request("/commerce/products", "POST", {
          name: "Field shirt",
          slug: "field-shirt",
          sku: "FIELD-SHIRT",
          price: 240000,
          cost: 100000,
          type: "variable",
          status: "active",
          category: category.id,
          featured: true,
          variants: [
            {
              sku: "FIELD-FOREST",
              name: "Forest",
              options: { colour: "Forest" },
            },
            { sku: "FIELD-SAND", name: "Sand", options: { colour: "Sand" } },
          ],
        }),
        201,
      );
      await data(
        await request("/commerce/stock/adjust", "POST", {
          sku: "FIELD-FOREST",
          warehouse: warehouse.id,
          quantity: 3,
        }),
      );
      await data(
        await request("/commerce/settings", "PUT", {
          currency: "INR",
          timeZone: "Asia/Kolkata",
          orderPrefix: "TEST",
          taxInclusive: false,
          taxes: [{ key: "standard", label: "Demo tax", basisPoints: 1000 }],
          shipping: [
            {
              key: "ground",
              label: "Delivery",
              countries: ["IN"],
              type: "flat",
              price: 5000,
            },
          ],
          paymentMethods: ["mock", "cod"],
          maintenance: false,
          allowBackorder: false,
          enableReviews: true,
          allowGuest: true,
        }),
      );
      await data(
        await request("/commerce/promotions", "POST", {
          name: "Test coupon",
          code: "TEST10",
          type: "percentage",
          value: 1000,
          limit: 2,
        }),
        201,
      );
      const section = {
        type: "hero",
        id: randomUUID(),
        heading: "Published test homepage",
      };
      const draft = await data<{ draftVersion: number }>(
        await request("/commerce/builder/draft", "PUT", {
          sections: [section],
          draftVersion: 0,
        }),
      );
      assert.deepEqual(
        (await data<{ sections: unknown[] }>(await request("/shop/config")))
          .sections,
        [],
      );
      const publications = await Promise.all(
        Array.from({ length: 2 }, () =>
          request("/commerce/builder/publish", "POST", {
            draftVersion: draft.draftVersion,
          }),
        ),
      );
      assert.deepEqual(
        await Promise.all(
          publications.map((response) => data<{ revision: number }>(response)),
        ),
        [{ revision: 1 }, { revision: 1 }],
      );
      const config = await data<{
        sections: { heading: string }[];
        products: unknown[];
        featured: { id: string; cost?: number }[];
      }>(await request("/shop/config"));
      assert.equal(config.sections[0]?.heading, section.heading);
      assert.equal(config.featured[0]?.id, product.id);
      assert.equal(config.featured[0]?.cost, undefined);
      const secondDraft = await data<{ draftVersion: number }>(
        await request("/commerce/builder/draft", "PUT", {
          sections: [{ ...section, heading: "Second published headline" }],
          draftVersion: draft.draftVersion,
        }),
      );
      const publish = (draftVersion: number) =>
        request("/commerce/builder/publish", "POST", { draftVersion });
      assert.equal(
        (
          await data<{ revision: number }>(
            await publish(secondDraft.draftVersion),
          )
        ).revision,
        2,
      );
      const restored = await data<{ draftVersion: number }>(
        await request("/commerce/builder/restore", "POST", {
          revision: 1,
          draftVersion: secondDraft.draftVersion,
        }),
      );
      const publicHeading = async () =>
        (
          await data<{ sections: { heading: string }[] }>(
            await request("/shop/config"),
          )
        ).sections[0]?.heading;
      assert.equal(await publicHeading(), "Second published headline");
      assert.equal(
        (await data<{ revision: number }>(await publish(restored.draftVersion)))
          .revision,
        3,
      );
      assert.equal(await publicHeading(), section.heading);

      const createRule = (amount: number) =>
        request("/commerce/automation", "POST", {
          name: `Order total threshold ${amount}`,
          trigger: "order-created",
          condition: { field: "amount", operator: "at-least", value: amount },
          action: { type: "task", message: "Review QA order" },
          active: true,
        });
      const matchingRule = await data<{ id: string }>(
        await createRule(242600),
        201,
      );
      await data(await createRule(242601), 201);
      const shipping = {
        name: "Demo Buyer",
        line: "10 Sample Lane",
        city: "Mumbai",
        region: "Maharashtra",
        postalCode: "400001",
        country: "IN",
        phone: "",
      };
      const purchase = {
        items: [{ sku: "FIELD-FOREST", quantity: 1 }],
        codes: ["TEST10"],
        shipping: "ground",
        address: shipping,
        email: "buyer@example.test",
        method: "mock",
        key: randomUUID(),
        proof: randomBytes(32).toString("base64url"),
      };
      const order = await data<ShopOrder>(
        await request("/shop/checkout", "POST", purchase),
        201,
      );
      assert.equal(order.total, 242600);
      assert.equal(order.paymentStatus, "paid");
      assert.equal(order.status, "confirmed");
      assert.equal(
        (
          await data<ShopOrder>(
            await request("/shop/checkout", "POST", purchase),
            201,
          )
        ).id,
        order.id,
      );
      const automation = await data<{
        runs: { rule: string; status: string }[];
      }>(await request("/commerce/automation"));
      assert.deepEqual(
        automation.runs.map(({ rule, status }) => ({ rule, status })),
        [{ rule: matchingRule.id, status: "completed" }],
      );
      const tasks = await data<{ subject: string; message: string }[]>(
        await request("/commerce/tasks"),
      );
      assert.equal(
        tasks.filter(
          (task) =>
            task.subject === order.id && task.message === "Review QA order",
        ).length,
        1,
      );
      assert.equal((await request(`/shop/orders/${order.number}`)).status, 404);
      for (const status of ["processing", "packed", "shipped", "delivered"]) {
        await data(
          await request(`/commerce/orders/${order.id}/transition`, "POST", {
            status,
            ...(status === "shipped" && { tracking: "TEST-TRACK" }),
          }),
        );
      }
      const tracked = await data<ShopOrder>(
        await request(
          `/shop/orders/${order.number}`,
          "GET",
          undefined,
          purchase.proof,
        ),
      );
      assert.equal(tracked.status, "delivered");
      assert.equal(tracked.tracking, "TEST-TRACK");
      const stock = async () =>
        (
          await data<{ items: { onHand: number; reserved: number }[] }>(
            await request("/commerce/stock?sku=FIELD-FOREST"),
          )
        ).items[0];
      assert.equal((await stock())?.onHand, 2);
      assert.equal((await stock())?.reserved, 0);
      const today = new Date().toISOString().slice(0, 10);
      const dashboard = await data<SalesReport>(
        await request(`/commerce/dashboard?from=${today}&to=${today}`),
      );
      assert.equal(dashboard.current.revenue, order.total);
      assert.equal(dashboard.current.orders, 1);
      assert(dashboard.recent[0]);
      assert(!("address" in dashboard.recent[0]));
      const role = await data<{ id: string }>(
        await request("/roles", "POST", {
          name: "QA report reader",
          permissions: ["analytics.read"],
          description: "",
        }),
        201,
      );
      await data(
        await request("/staff", "POST", {
          firstName: "QA",
          lastName: "Analyst",
          email: "qa-analyst@example.test",
          password,
          roles: [role.id],
        }),
        201,
      );
      const ownerToken = admin;
      admin = (
        await data<{ accessToken: string }>(
          await request("/auth/login", "POST", {
            email: "qa-analyst@example.test",
            password,
          }),
        )
      ).accessToken;
      const restricted = await data<SalesReport>(
        await request(`/commerce/analytics?from=${today}&to=${today}`),
      );
      assert.deepEqual(restricted.recent, []);
      assert.deepEqual(restricted.activity, []);
      assert.equal((await request("/commerce/orders")).status, 403);
      admin = ownerToken;

      const returned = await data<{ id: string }>(
        await request(
          `/shop/orders/${order.number}/returns`,
          "POST",
          { reason: "Demo size change", lines: purchase.items },
          purchase.proof,
        ),
        201,
      );
      await data(
        await request(`/commerce/returns/${returned.id}/resolve`, "POST", {
          status: "received",
        }),
      );
      assert.equal((await stock())?.onHand, 3);
      const results = await Promise.all(
        [1, 2].map(() =>
          request("/shop/checkout", "POST", {
            ...purchase,
            key: randomUUID(),
            proof: randomBytes(32).toString("base64url"),
            codes: [],
            items: [{ sku: "FIELD-FOREST", quantity: 2 }],
          }),
        ),
      );
      assert.deepEqual(
        results.map((result) => result.status).sort(),
        [201, 409],
      );
      assert.equal((await stock())?.reserved, 2);
      const failedInput = {
        ...purchase,
        key: randomUUID(),
        proof: randomBytes(32).toString("base64url"),
        codes: [],
        simulateFailure: true,
      };
      const failed = await data<ShopOrder>(
        await request("/shop/checkout", "POST", failedInput),
        201,
      );
      assert.equal(failed.status, "pending");
      assert.equal(failed.paymentStatus, "failed");
      assert.equal((await stock())?.reserved, 2);
      const retry = { key: randomUUID() };
      const endpoint = `/shop/orders/${failed.number}/retry`;
      const paid = await data<ShopOrder>(
        await request(endpoint, "POST", retry, failedInput.proof),
      );
      assert.equal(paid.status, "confirmed");
      assert.equal(paid.paymentStatus, "paid");
      await data(await request(endpoint, "POST", retry, failedInput.proof));
      assert.equal((await stock())?.reserved, 3);
      assert.equal(
        (
          await request(
            endpoint,
            "POST",
            { ...retry, simulateFailure: true },
            failedInput.proof,
          )
        ).status,
        409,
      );
      const supplier = await data<{ id: string }>(
        await request("/commerce/taxonomy/suppliers", "POST", {
          name: "QA Supplier",
          slug: "qa-supplier",
        }),
        201,
      );
      const po = await data<{ id: string }>(
        await request("/commerce/purchase-orders", "POST", {
          supplier: supplier.id,
          warehouse: warehouse.id,
          lines: [{ sku: "FIELD-FOREST", quantity: 4 }],
        }),
        201,
      );
      const receive = () =>
        request(`/commerce/purchase-orders/${po.id}/receive`, "POST");
      assert.deepEqual(
        (await Promise.all([receive(), receive()]))
          .map((result) => result.status)
          .sort(),
        [200, 409],
      );
      assert.equal((await stock())?.onHand, 7);
    } finally {
      if (server)
        await new Promise<void>((resolve) => {
          server?.close(() => resolve());
        });
      await disconnectDatabase();
      await repl.stop();
    }
  },
);
