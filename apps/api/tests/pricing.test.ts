import assert from "node:assert/strict";
import { test } from "node:test";
import { address, defaultSettings } from "../src/modules/commerce/contracts.js";
import type { OrderLine } from "../src/modules/commerce/models.js";
import {
  applicableShipping,
  calculateQuote,
} from "../src/modules/commerce/pricing.js";

const line: OrderLine = {
  product: "test-product",
  category: null,
  sku: "QA-SKU",
  name: "QA item",
  variant: "",
  image: null,
  quantity: 1,
  unitPrice: 12000,
  unitCost: 5000,
  merchandise: 12000,
  taxClass: "standard",
  physical: true,
  weight: 1001,
  allocations: [],
};

test("quote distinguishes included tax from tax charged at checkout", async () => {
  const input = {
    codes: [],
    address: address.parse({
      name: "QA Guest",
      line: "1 Test Road",
      city: "Mumbai",
      region: "Maharashtra",
      postalCode: "400001",
      country: "IN",
    }),
  };
  const settings = {
    ...defaultSettings,
    taxes: [{ key: "standard", label: "Standard", basisPoints: 2000 }],
  };
  const exclusive = await calculateQuote([line], input, settings, []);
  const inclusive = await calculateQuote(
    [line],
    input,
    { ...settings, taxInclusive: true },
    [],
  );
  assert.deepEqual(
    [exclusive.tax, exclusive.shipping, exclusive.total],
    [2400, 6000, 20400],
  );
  assert.deepEqual(
    [inclusive.tax, inclusive.shipping, inclusive.total],
    [2000, 6000, 18000],
  );
});

test("shipping checks country, weight, free threshold and digital orders", () => {
  const settings = {
    ...defaultSettings,
    shipping: [
      {
        ...defaultSettings.shipping[0]!,
        countries: ["IN"],
        type: "weight" as const,
        perKg: 100,
        freeAbove: 12001,
      },
    ],
  };
  assert.equal(
    applicableShipping(settings, "IN", 12000, [line])[0]?.price,
    6200,
  );
  assert.equal(applicableShipping(settings, "IN", 12001, [line])[0]?.price, 0);
  assert.deepEqual(applicableShipping(settings, "US", 12000, [line]), []);
  assert.equal(
    applicableShipping(settings, "US", 12000, [{ ...line, physical: false }])[0]
      ?.key,
    "digital",
  );
});
