import assert from "node:assert/strict";
import { env } from "node:process";

const api = (
  env.VITE_API_BASE_URL || `http://localhost:${env.API_PORT ?? 4000}/api/v1`
).replace(/\/$/, "");
const frontends = [
  { name: "storefront", port: env.STOREFRONT_PORT ?? 5173 },
  { name: "admin", port: env.ADMIN_PORT ?? 5174 },
];
for (const { name, port } of frontends) {
  const origin = `http://localhost:${port}`;
  const page = await fetch(origin, { signal: AbortSignal.timeout(5000) });
  assert.equal(page.status, 200, name);
  assert.match(await page.text(), /id="root"/, name);

  const response = await fetch(`${api}/health`, {
    headers: { Origin: origin },
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 200, name);
  assert.equal(
    response.headers.get("access-control-allow-origin"),
    origin,
    name,
  );
  const payload = await response.json();
  assert.equal(payload.success, true, name);
  assert.equal(payload.data.status, "ok", name);
  assert.ok(
    ["unconfigured", "connected", "unreachable"].includes(
      payload.data.database,
    ),
    name,
  );
  console.log(`${name}: page, CORS and API health verified`);
}
