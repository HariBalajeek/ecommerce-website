import { createHash, randomUUID } from "node:crypto";
import type { Environment } from "../config/env.js";
import { transaction } from "../database/connection.js";
import { AuditLog } from "../database/models.js";
import { hashPassword } from "../modules/auth/crypto.js";
import {
  productInput,
  defaultBranding,
  defaultSettings,
  pageSections,
  promotionInput,
  type Section,
} from "../modules/commerce/contracts.js";
import { saveProduct, storeImage } from "../modules/commerce/catalogue.js";
import {
  adjustStock,
  settleReservation,
} from "../modules/commerce/inventory.js";
import { checkout } from "../modules/commerce/orders.js";
import {
  AutomationRule,
  Customer,
  Order,
  Payment,
  Product,
  Promotion,
  ReturnRequest,
  Review,
  SitePage,
  SiteVersion,
  Stock,
  StoreConfig,
  TaxonomyItem,
} from "../modules/commerce/models.js";
import { themes } from "../modules/commerce/site.js";
import { demoArt } from "./demo-art.js";
import { initialize } from "./bootstrap.js";

const families = [
  {
    slug: "fashion",
    name: "Apparel",
    nouns: [
      "Crew Tee",
      "Rib Knit",
      "Canvas Jacket",
      "Oxford Shirt",
      "Relaxed Sweatshirt",
    ],
  },
  {
    slug: "electronics",
    name: "Electronics",
    nouns: [
      "Desk Display",
      "Travel Speaker",
      "USB Hub",
      "Studio Headphones",
      "Desk Stand",
    ],
  },
  {
    slug: "grocery",
    name: "Pantry",
    nouns: [
      "Roasted Coffee",
      "Blossom Honey",
      "Breakfast Oats",
      "Ginger Tea",
      "Spice Blend",
    ],
  },
  {
    slug: "home",
    name: "Homeware",
    nouns: [
      "Stoneware Bowl",
      "Tea Cup",
      "Serving Plate",
      "Ceramic Jar",
      "Kitchen Canister",
    ],
  },
];
const lines = ["Field", "Daybreak", "North", "Studio", "Valley", "Market"];
const first = [
  "Alex",
  "Avery",
  "Casey",
  "Drew",
  "Jamie",
  "Jordan",
  "Morgan",
  "Quinn",
  "Riley",
  "Taylor",
];
const last = ["Ellis", "Lane", "Park", "Reed", "Rivera"];

function stableKey(seed: string) {
  const value = createHash("sha256").update(seed).digest("hex");
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-5${value.slice(13, 16)}-a${value.slice(17, 20)}-${value.slice(20, 32)}`;
}
async function taxonomy(
  kind: string,
  slug: string,
  name: string,
  fields: Record<string, unknown> = {},
) {
  const item = await TaxonomyItem.findOneAndUpdate(
    { kind, slug },
    {
      $setOnInsert: {
        kind,
        slug,
        name,
        active: true,
        data: { slug, name, active: true, ...fields },
      },
    },
    { upsert: true, returnDocument: "after" },
  );
  if (!item) throw new Error("Demo taxonomy initialization failed.");
  return item.id as string;
}
function orderState(i: number) {
  return (
    [
      "delivered",
      "shipped",
      "packed",
      "processing",
      "confirmed",
      "cancelled",
      "delivered",
      "delivered",
      "delivered",
      "delivered",
    ][i % 10] ?? "confirmed"
  );
}

export async function seedDemo(env: Environment) {
  if (
    env.NODE_ENV === "production" ||
    !/^demo_[a-z0-9_-]+$/i.test(env.MONGODB_DB_NAME)
  )
    throw new Error(
      "Demo seeding is restricted to a non-production demo_ database.",
    );
  await initialize(env);
  const preset = process.env.DEMO_INDUSTRY ?? "fashion";
  if (preset !== "fashion" && preset !== "electronics" && preset !== "grocery")
    throw new Error("Select DEMO_INDUSTRY fashion, electronics or grocery.");
  const install = await StoreConfig.findOne({ key: "demo-install" });
  if (!install) {
    const hasData = await Promise.all([
      Product.exists({}),
      Customer.exists({}),
      Order.exists({}),
      StoreConfig.exists({ key: { $in: ["settings", "branding"] } }),
      SitePage.exists({}),
    ]);
    if (hasData.some(Boolean))
      throw new Error(
        "Use an empty designated demo database for the first seed.",
      );
    await StoreConfig.create({
      key: "demo-install",
      value: { preset, installedAt: new Date() },
    });
  } else if (install.value?.preset !== preset)
    throw new Error("Use a new demo database to seed a different preset.");
  const colour = await taxonomy("attributes", "demo-colour", "Colour", {
    type: "select",
    options: ["Sand", "Graphite", "Forest"],
  });
  const size = await taxonomy("attributes", "demo-size", "Size", {
    type: "select",
    options: ["Small", "Medium", "Large"],
  });
  const material = await taxonomy("attributes", "demo-material", "Material", {
    type: "text",
    options: [],
  });
  const warehouses = [
    await taxonomy("warehouses", "demo-west", "West warehouse", {
      address: "12 Demo Business Park, Mumbai",
    }),
    await taxonomy("warehouses", "demo-south", "South warehouse", {
      address: "44 Demo Distribution Road, Bengaluru",
    }),
  ];
  await taxonomy("suppliers", "demo-supplier", "Field Supply Cooperative", {
    email: "supply@example.test",
  });
  const collections = [
    await taxonomy("collections", "demo-essentials", "Everyday essentials"),
    await taxonomy("collections", "demo-weekend", "Weekend picks"),
  ];
  const tag = await taxonomy("tags", "demo-curated", "Curated range");
  const brandIds: string[] = [];
  for (const brand of [
    "Field Studio",
    "North Supply",
    "Valley House",
    "Daybreak Goods",
  ])
    await taxonomy(
      "brands",
      `demo-${brand.toLowerCase().replaceAll(" ", "-")}`,
      brand,
    ).then((id) => brandIds.push(id));
  const assets = new Map<string, string>();
  for (const family of families)
    for (let i = 0; i < 5; i++) {
      const saved = await storeImage(
        demoArt(family.slug, i),
        `${family.name} editorial ${i + 1}`,
      );
      assets.set(`${family.slug}:${i}`, saved.url);
    }
  const cover = (
    await storeImage(demoArt(preset, 4, true), "Storefront editorial cover")
  ).url;
  const categoryIds: string[] = [];
  for (const family of families) {
    const category = await taxonomy(
      "categories",
      `demo-${family.slug}`,
      family.name,
      {
        image: assets.get(`${family.slug}:0`),
        attributes: [colour, size, material],
      },
    );
    categoryIds.push(category);
    const child = await taxonomy(
      "categories",
      `demo-${family.slug}-essentials`,
      `${family.name} essentials`,
      {
        parent: category,
        image: assets.get(`${family.slug}:1`),
        attributes: [colour, size, material],
      },
    );
    for (let i = 0; i < 25; i++) {
      const key = `DEMO-${family.slug.toUpperCase()}-${String(i + 1).padStart(2, "0")}`;
      const slug = key.toLowerCase();
      const noun = family.nouns[i % family.nouns.length] ?? family.name;
      const name = `${lines[Math.floor(i / 5)] ?? "Field"} ${noun}`;
      const price =
        (i + 4) *
        (family.slug === "electronics"
          ? 14500
          : family.slug === "grocery"
            ? 2400
            : 5300);
      const image = assets.get(`${family.slug}:${i % 5}`);
      const variable = i % 4 === 0;
      const variants = variable
        ? ["Sand", "Graphite", "Forest"].map((option, index) => ({
            sku: `${key}-${index + 1}`,
            name: option,
            options: { "demo-colour": option },
            price: price + index * 100,
            image: assets.get(`${family.slug}:${(i + index) % 5}`),
          }))
        : [];
      await transaction(async (session) => {
        const existing = await Product.exists({ slug }).session(session);
        if (!existing)
          await saveProduct(
            productInput.parse({
              name,
              slug,
              sku: key,
              category: i % 3 === 0 ? category : child,
              brand: brandIds[i % brandIds.length],
              type: variable ? "variable" : "simple",
              variants,
              status: "active",
              price,
              salePrice: !variable && i % 5 === 2 ? price - 1500 : null,
              cost: Math.floor(price * 0.53),
              featured: i === 0 || i === 7 || i === 15,
              collections: [collections[i % collections.length]],
              tags: [tag],
              images: image ? [image] : [],
              weight: 150 + i * 16,
              shortDescription: `An everyday favourite from our ${family.name.toLowerCase()} collection.`,
              description: `${name} pairs a practical design with a considered finish. Part of the Field & Found demonstration range.`,
              attributes: {
                "demo-material":
                  family.slug === "fashion"
                    ? "Cotton blend"
                    : family.slug === "home"
                      ? "Stoneware"
                      : family.slug === "grocery"
                        ? "Pantry ingredients"
                        : "Aluminium composite",
              },
              seoTitle: name,
              taxClass: "standard",
            }),
            session,
          );
        if (existing) return;
        for (const sku of variable ? variants.map((item) => item.sku) : [key]) {
          for (const [index, warehouse] of warehouses.entries()) {
            if (!(await Stock.exists({ sku, warehouse }).session(session))) {
              const units = i % 11 === 0 ? index + 2 : 25 - index * 5 + (i % 7);
              await adjustStock(
                {
                  sku,
                  warehouse,
                  type: "purchase",
                  quantity: units,
                  reference: "DEMO-OPENING",
                },
                session,
                false,
                5,
              );
            }
          }
        }
      });
    }
  }
  await StoreConfig.updateOne(
    { key: "settings" },
    {
      $setOnInsert: {
        value: {
          ...defaultSettings,
          taxes: [
            { key: "standard", label: "GST demonstration", basisPoints: 1200 },
          ],
          shipping: [
            ...defaultSettings.shipping,
            {
              key: "pickup",
              label: "Local pickup",
              countries: ["IN"],
              type: "pickup",
              price: 0,
              freeAbove: null,
              minimum: 0,
              perKg: 0,
              estimate: "Ready next business day",
            },
          ],
          seoTitle: "Field & Found",
          seoDescription: "Discover considered essentials for everyday life.",
        },
      },
    },
    { upsert: true },
  );
  await StoreConfig.updateOne(
    { key: "branding" },
    {
      $setOnInsert: {
        value: {
          ...defaultBranding,
          ...themes[preset],
          name: "Field & Found",
          announcement: "Explore the everyday collection",
          contact: "hello@fieldandfound.example.test",
          footerLinks: [
            ...defaultBranding.footerLinks,
            { label: "Returns", href: "/pages/returns" },
            { label: "Shipping", href: "/pages/shipping" },
            { label: "Privacy", href: "/pages/privacy" },
            { label: "Terms", href: "/pages/terms" },
          ],
        },
      },
    },
    { upsert: true },
  );
  for (const [slug, name, content] of [
    [
      "about",
      "About Field & Found",
      "Field & Found is a fictional single-store retail demonstration featuring apparel, electronics, pantry goods and homeware.",
    ],
    [
      "contact",
      "Contact",
      "For this demonstration, contact hello@fieldandfound.example.test.",
    ],
    [
      "faq",
      "Frequently asked questions",
      "Can I try checkout? Yes. Choose the mock payment method or cash on delivery. No real payment is collected.",
    ],
    [
      "returns",
      "Returns policy",
      "A return request can be submitted from a delivered order. The administrator can receive or reject it in the order workspace.",
    ],
    [
      "shipping",
      "Shipping policy",
      "Available delivery methods and estimates appear at checkout.",
    ],
    [
      "privacy",
      "Privacy notice",
      "Use fictional sample details on this demonstration storefront.",
    ],
    [
      "terms",
      "Terms and conditions",
      "This storefront demonstrates ordering and payment records with fictional merchandise.",
    ],
  ] as const)
    await taxonomy("pages", slug, name, { content });
  const journal = await taxonomy("blog-categories", "demo-guides", "Guides");
  await taxonomy(
    "blog",
    "everyday-essentials",
    "An edit of everyday essentials",
    {
      category: journal,
      image: cover,
      description: "Products for the rituals that shape a day.",
      content:
        "Explore the apparel, pantry, desk and home collections. Each range highlights a practical use and a considered finish.",
    },
  );
  const makeSection = (
    type: Section["type"],
    heading: string,
    description: string,
    patch: Partial<Section> = {},
  ) => ({
    id: stableKey("section:" + type),
    type,
    heading,
    description,
    ...patch,
  });
  const sections = pageSections.parse([
    makeSection(
      "hero",
      "Well made for everyday.",
      "A considered edit of practical essentials for your home, work and wardrobe.",
      {
        image: cover,
        button: { label: "Explore the collection", href: "/catalogue" },
        spacing: 56,
      },
    ),
    makeSection(
      "categories",
      "Shop by category",
      "Find something for each part of your day.",
      { categories: categoryIds, columns: 4, mobileColumns: 2 },
    ),
    makeSection(
      "featured",
      "Field favourites",
      "A few of our most useful pieces.",
      { columns: 4, mobileColumns: 2 },
    ),
    makeSection(
      "new-arrivals",
      "New to Field & Found",
      "The latest additions to the store.",
      { columns: 4, mobileColumns: 2 },
    ),
    makeSection(
      "newsletter",
      "Notes from the store",
      "Subscribe for product and collection updates.",
    ),
  ]);
  const page = await SitePage.findOneAndUpdate(
    { slug: "home" },
    {
      $setOnInsert: {
        slug: "home",
        draft: sections,
        published: sections,
        revision: 1,
        draftVersion: 1,
        publishedDraftVersion: 1,
      },
    },
    { upsert: true, returnDocument: "after" },
  );
  if (
    page?.revision === 1 &&
    JSON.stringify(page.published) === JSON.stringify(sections)
  )
    await SiteVersion.updateOne(
      { slug: "home", revision: 1 },
      { $setOnInsert: { sections } },
      { upsert: true },
    );
  for (const promo of [
    {
      code: "DEMO10",
      name: "10% demonstration coupon",
      type: "percentage",
      value: 1000,
      minimum: 0,
    },
    {
      code: "SHIPDEMO",
      name: "Demonstration delivery",
      type: "shipping",
      value: 0,
      minimum: 100000,
    },
  ])
    await Promotion.updateOne(
      { code: promo.code },
      { $setOnInsert: promotionInput.parse(promo) },
      { upsert: true },
    );
  const customerIds: string[] = [];
  const sharedPassword = process.env.DEMO_CUSTOMER_PASSWORD;
  const passwordHash =
    sharedPassword &&
    sharedPassword.length >= 12 &&
    sharedPassword.length <= 128
      ? await hashPassword(sharedPassword)
      : undefined;
  for (let i = 0; i < 50; i++) {
    const email = `demo-shopper-${i + 1}@example.test`;
    const firstName = first[i % first.length] ?? "Alex",
      lastName = last[Math.floor(i / first.length)] ?? "Lane";
    const customer = await Customer.findOneAndUpdate(
      { email },
      {
        $setOnInsert: {
          email,
          firstName,
          lastName,
          active: true,
          groups: i % 4 === 0 ? ["Demo loyalty"] : [],
          tags: ["demo"],
          addresses: [
            {
              name: `${firstName} ${lastName}`,
              line: `${i + 1} Demo Lane`,
              city: "Mumbai",
              region: "Maharashtra",
              postalCode: "400001",
              country: "IN",
              phone: "",
            },
          ],
          ...(i === 0 && passwordHash && { passwordHash }),
        },
      },
      { upsert: true, returnDocument: "after" },
    );
    if (!customer) throw new Error("Demo customer initialization failed.");
    customerIds.push(customer.id);
  }
  const catalogue = await Product.find({ sku: /^DEMO-/ }).sort({ sku: 1 });
  const today = Date.now();
  for (let i = 0; i < 150; i++) {
    const key = stableKey(`demo-order:${i}`);
    const customer = await Customer.findById(
      customerIds[i % customerIds.length],
    );
    const product = catalogue[(i * 7) % catalogue.length];
    const secondary = catalogue[(i * 19 + 6) % catalogue.length];
    if (!product || !secondary || !customer)
      throw new Error("Demo order source data is missing.");
    const sku =
      product.variants[i % Math.max(1, product.variants.length)]?.sku ??
      product.sku;
    const other = secondary.variants[0]?.sku ?? secondary.sku;
    const address = customer.addresses[0] as Parameters<
      typeof checkout
    >[1]["address"];
    const existing = await Order.findOne({ checkoutKey: key });
    const order =
      existing ??
      (await checkout(
        env,
        {
          items: [
            { sku, quantity: 1 },
            ...(i % 4 === 0 && sku !== other
              ? [{ sku: other, quantity: 1 }]
              : []),
          ],
          address,
          email: customer.email,
          codes: i % 7 === 0 ? ["DEMO10"] : [],
          method: i % 3 === 0 ? "cod" : "mock",
          simulateFailure: false,
          key,
          proof: createHash("sha256")
            .update(`demo-proof:${i}`)
            .digest("base64url"),
        },
        customer,
      ));
    if (order.notes?.startsWith("Demo history")) continue;
    await transaction(async (session) => {
      const current = await Order.findOne({
        _id: order.id,
        notes: { $not: /^Demo history/ },
      }).session(session);
      if (!current) return;
      const createdAt = new Date(
        today - (Math.floor(i / 3) * 86_400_000 + (i % 24) * 3_600_000),
      );
      const state = orderState(i);
      if (state === "shipped" || state === "delivered" || state === "cancelled")
        await settleReservation(
          current.lines,
          current.number,
          session,
          state !== "cancelled",
          false,
        );
      let paymentStatus = current.paymentStatus,
        refunded = 0;
      if (state === "delivered" && current.method === "cod") {
        paymentStatus = "paid";
        await new Payment({
          order: current.id,
          key: `${current.number}:demo-collection`,
          kind: "collection",
          method: "cod",
          status: "paid",
          amount: current.total,
        }).save({ session });
      }
      if (state === "cancelled")
        for (const code of current.codes)
          await Promotion.updateOne(
            { code, uses: { $gt: 0 } },
            { $inc: { uses: -1 } },
          ).session(session);
      if (
        ((i % 13 === 0 && state === "delivered") || state === "cancelled") &&
        paymentStatus === "paid"
      ) {
        refunded =
          state === "cancelled"
            ? current.total
            : Math.ceil(current.total * 0.12);
        paymentStatus =
          refunded === current.total ? "refunded" : "partially-refunded";
        await new Payment({
          order: current.id,
          key: `${current.number}:demo-refund`,
          kind: "refund",
          method: current.method,
          status: "refunded",
          amount: refunded,
        }).save({ session });
      }
      const steps = [
        "confirmed",
        "processing",
        "packed",
        "shipped",
        "delivered",
      ];
      const timeline = (
        state === "cancelled"
          ? ["confirmed", "cancelled"]
          : steps.slice(0, steps.indexOf(state) + 1)
      ).map((status, index) => ({
        status,
        at: new Date(createdAt.getTime() + index * 60_000),
      }));
      await Order.updateOne(
        { _id: current.id },
        {
          $set: {
            createdAt,
            updatedAt: timeline.at(-1)?.at ?? createdAt,
            status: state,
            paymentStatus,
            refunded,
            notes: "Demo history",
            timeline,
            tracking: ["shipped", "delivered"].includes(state)
              ? `DEMO-TRACK-${i + 1}`
              : "",
          },
        },
        { timestamps: false, session },
      );
      await Payment.updateMany(
        { order: current.id },
        { $set: { createdAt } },
        { timestamps: false, session },
      );
      if (state === "delivered" && i % 13 === 0) {
        await new ReturnRequest({
          order: current.id,
          reason: "Change of mind",
          status: "requested",
          lines: [{ sku, quantity: 1 }],
        }).save({ session });
      }
      if (state === "delivered" && i % 4 === 0) {
        await Review.updateOne(
          { product: product.id, customer: customer.id },
          {
            $setOnInsert: {
              author: customer.firstName,
              rating: i % 8 === 0 ? 5 : 4,
              text: "Arrived as described and was easy to order.",
              active: true,
            },
          },
          { upsert: true, session },
        );
      }
    });
  }
  await AutomationRule.updateOne(
    { name: "Demo high-value order review" },
    {
      $setOnInsert: {
        name: "Demo high-value order review",
        trigger: "order-created",
        condition: { field: "amount", operator: "at-least", value: 250000 },
        action: { type: "review", message: "Review high-value order" },
        active: true,
      },
    },
    { upsert: true },
  );
  await AuditLog.updateOne(
    { action: "commerce.demo.seed", resourceId: "demo" },
    {
      $setOnInsert: {
        action: "commerce.demo.seed",
        resource: "store",
        resourceId: "demo",
        correlationId: randomUUID(),
        summary: "Initialized fictional demonstration records.",
      },
    },
    { upsert: true },
  );
}
