import { Router } from "express";
import type { Types } from "mongoose";
import type { ProductInput } from "./contracts.js";
import { z } from "zod";
import type { Environment } from "../../config/env.js";
import { transaction } from "../../database/connection.js";
import {
  conflict,
  emailSchema,
  idSchema,
  missing,
  parse,
} from "../../shared/http.js";
import { success } from "../../shared/responses.js";
import { requirePermissions } from "../auth/guards.js";
import {
  brandingInput,
  pageSections,
  promotionInput,
  settingsInput,
  slug,
  title,
} from "./contracts.js";
import { catalogueFilter, publicProductQuery } from "./catalogue.js";
import { customerIdentity, shopMutation } from "./customers.js";
import {
  Newsletter,
  Order,
  Product,
  Promotion,
  Review,
  SitePage,
  SiteVersion,
  Stock,
  StoreConfig,
  TaxonomyItem,
} from "./models.js";
import {
  auditCommerce,
  branding,
  row,
  settings,
  visibleProduct,
} from "./shared.js";

const home = "home";
function publicProduct(
  product: ProductRecord,
  availability: Map<string, number>,
) {
  const {
    cost,
    status,
    publishAt,
    taxClass,
    barcode,
    customFields,
    ...visible
  } = product;
  void cost;
  void status;
  void publishAt;
  void taxClass;
  void barcode;
  void customFields;
  return {
    ...row(visible),
    available:
      product.type === "digital"
        ? null
        : product.type === "variable"
          ? product.variants.reduce(
              (sum, variant) => sum + (availability.get(variant.sku) ?? 0),
              0,
            )
          : (availability.get(product.sku) ?? 0),
    variants: product.variants.map((variant) => ({
      ...variant,
      available: availability.get(variant.sku) ?? 0,
    })),
  };
}
type ProductRecord = ProductInput & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};
async function sellable(items: ProductRecord[]) {
  const skus = items.flatMap((item) => [
    item.sku,
    ...item.variants.map((variant) => variant.sku),
  ]);
  const warehouses = await TaxonomyItem.find({
    kind: "warehouses",
    active: true,
  })
    .select("_id")
    .lean();
  const available = await Stock.aggregate<{ _id: string; available: number }>([
    {
      $match: {
        sku: { $in: skus },
        warehouse: { $in: warehouses.map((item) => String(item._id)) },
      },
    },
    {
      $group: {
        _id: "$sku",
        available: {
          $sum: { $max: [0, { $subtract: ["$onHand", "$reserved"] }] },
        },
      },
    },
  ]);
  const stock = new Map(available.map((item) => [item._id, item.available]));
  return items.map((item) => publicProduct(item, stock));
}
const publicTaxonomy = z.enum([
  "categories",
  "brands",
  "collections",
  "attributes",
  "pages",
  "blog",
  "blog-categories",
]);

async function visibleCategoryTree(root: string) {
  if (
    !(await TaxonomyItem.exists({
      _id: root,
      kind: "categories",
      active: true,
    }))
  )
    return [];
  const included = new Set([root]);
  let parents = [root];
  while (parents.length && included.size < 2000) {
    const children = await TaxonomyItem.find({
      kind: "categories",
      active: true,
      "data.parent": { $in: parents },
    })
      .select("_id")
      .limit(2000 - included.size)
      .lean();
    parents = children
      .map((child) => String(child._id))
      .filter((id) => !included.has(id));
    for (const id of parents) included.add(id);
  }
  return [...included];
}
export function publicSiteRoutes(env: Environment) {
  const router = Router();
  router.get("/config", async (_request, response) => {
    const [theme, business, page] = await Promise.all([
      branding(),
      settings(),
      SitePage.findOne({ slug: home }).lean(),
    ]);
    const sections = business.maintenance ? [] : (page?.published ?? []);
    const visibleSections = sections.filter((item) => item.visible);
    const selected = [
      ...new Set(visibleSections.flatMap((item) => item.products)),
    ];
    const [featured, selectedProducts, categories, brands, newest, sales] =
      business.maintenance
        ? [[], [], [], [], [], []]
        : await Promise.all([
            Product.find({ ...visibleProduct(), featured: true })
              .sort({ createdAt: -1 })
              .limit(12)
              .lean(),
            Product.find({ ...visibleProduct(), _id: { $in: selected } })
              .limit(120)
              .lean(),
            TaxonomyItem.find({ kind: "categories", active: true })
              .sort({ name: 1 })
              .limit(120)
              .lean(),
            TaxonomyItem.find({ kind: "brands", active: true })
              .sort({ name: 1 })
              .limit(36)
              .lean(),
            Product.find(visibleProduct())
              .sort({ createdAt: -1 })
              .limit(12)
              .lean(),
            Order.aggregate<{ _id: string }>([
              {
                $match: {
                  status: { $nin: ["cancelled", "pending"] },
                  paymentStatus: { $in: ["paid", "partially-refunded"] },
                },
              },
              { $unwind: "$lines" },
              {
                $group: {
                  _id: "$lines.product",
                  units: { $sum: "$lines.quantity" },
                },
              },
              { $sort: { units: -1 } },
              { $limit: 12 },
            ]),
          ]);
    const bestIds = sales.map((item) => item._id);
    const best = bestIds.length
      ? await Product.find({
          ...visibleProduct(),
          _id: { $in: bestIds },
        }).lean()
      : [];
    response.json(
      success({
        theme,
        currency: business.currency,
        maintenance: business.maintenance,
        allowGuest: business.allowGuest,
        allowBackorder: business.allowBackorder,
        seoTitle: business.seoTitle,
        seoDescription: business.seoDescription,
        sections: visibleSections,
        revision: page?.revision ?? 0,
        featured: await sellable(featured),
        products: await sellable(selectedProducts),
        newest: await sellable(newest),
        best: await sellable(
          bestIds.flatMap((id) => {
            const product = best.find((item) => String(item._id) === id);
            return product ? [product] : [];
          }),
        ),
        categories: categories.map(row),
        brands: brands.map(row),
      }),
    );
  });
  router.get("/products", async (request, response) => {
    const input = parse(publicProductQuery, request.query);
    if ((await settings()).maintenance) {
      response.json(
        success({
          items: [],
          total: 0,
          page: input.page,
          pageSize: input.pageSize,
        }),
      );
      return;
    }
    const filter = catalogueFilter(
      input,
      true,
      input.category ? await visibleCategoryTree(input.category) : undefined,
    );
    const [items, total] = await Promise.all([
      input.sort === "price"
        ? Product.aggregate<ProductRecord>([
            { $match: filter },
            { $set: { effectivePrice: { $ifNull: ["$salePrice", "$price"] } } },
            {
              $sort: {
                effectivePrice: input.direction === "asc" ? 1 : -1,
                _id: 1,
              },
            },
            { $skip: (input.page - 1) * input.pageSize },
            { $limit: input.pageSize },
            { $unset: "effectivePrice" },
          ])
        : Product.find(filter)
            .sort({ [input.sort]: input.direction, _id: 1 })
            .skip((input.page - 1) * input.pageSize)
            .limit(input.pageSize)
            .lean(),
      Product.countDocuments(filter),
    ]);
    response.json(
      success({
        items: await sellable(items),
        total,
        page: input.page,
        pageSize: input.pageSize,
      }),
    );
  });
  router.get("/products/:slug", async (request, response) => {
    if ((await settings()).maintenance) throw missing();
    const product = await Product.findOne({
      ...visibleProduct(),
      slug: parse(slug, request.params.slug),
    }).lean();
    if (!product) throw missing();
    const [related, reviews] = await Promise.all([
      Product.find({
        ...visibleProduct(),
        category: product.category,
        _id: { $ne: product._id },
      })
        .limit(4)
        .lean(),
      Review.find({ product: String(product._id), active: true })
        .select("author rating text createdAt")
        .sort({ createdAt: -1 })
        .limit(30)
        .lean(),
    ]);
    response.json(
      success({
        product: (await sellable([product]))[0],
        related: await sellable(related),
        reviews: reviews.map(row),
      }),
    );
  });
  router.post(
    "/products/:id/reviews",
    shopMutation(env),
    async (request, response) => {
      const user = await customerIdentity(request, env, true);
      const id = parse(idSchema, request.params.id);
      const data = parse(
        z
          .object({
            rating: z.number().int().min(1).max(5),
            text: z.string().trim().min(3).max(1500),
          })
          .strict(),
        request.body,
      );
      const config = await settings();
      if (
        !user ||
        !config.enableReviews ||
        config.maintenance ||
        !(await Order.exists({
          customer: user.id,
          status: "delivered",
          "lines.product": id,
        }))
      )
        throw conflict(
          "A delivered purchase is required to review this product.",
        );
      await Review.updateOne(
        { product: id, customer: user.id },
        { $set: { ...data, author: user.firstName } },
        { upsert: true },
      );
      response.status(201).json(success({ saved: true }));
    },
  );
  router.get("/content/:kind", async (request, response) => {
    const kind = parse(publicTaxonomy, request.params.kind);
    const items = (await settings()).maintenance
      ? []
      : await TaxonomyItem.find({ kind, active: true })
          .sort({ name: 1 })
          .limit(100)
          .lean();
    response.json(success(items.map(row)));
  });
  router.get("/content/:kind/:slug", async (request, response) => {
    if ((await settings()).maintenance) throw missing();
    const item = await TaxonomyItem.findOne({
      kind: parse(publicTaxonomy, request.params.kind),
      slug: parse(slug, request.params.slug),
      active: true,
    }).lean();
    if (!item) throw missing();
    response.json(success(row(item)));
  });
  router.post("/newsletter", shopMutation(env), async (request, response) => {
    const { email } = parse(
      z.object({ email: emailSchema }).strict(),
      request.body,
    );
    if ((await settings()).maintenance)
      throw conflict("The storefront is currently unavailable.");
    await Newsletter.updateOne(
      { email },
      { $setOnInsert: { email } },
      { upsert: true },
    );
    response.status(202).json(success({ subscribed: true }));
  });
  return router;
}

const promotionQuery = z
  .object({ search: z.string().max(100).default("") })
  .strict();
export const themes = {
  fashion: {
    primary: "#42264b",
    secondary: "#f2e6ef",
    typography: "serif",
    radius: 8,
  },
  electronics: {
    primary: "#183a73",
    secondary: "#e7effc",
    typography: "sans",
    radius: 8,
  },
  grocery: {
    primary: "#235c3c",
    secondary: "#e6f3e7",
    typography: "sans",
    radius: 14,
  },
  luxury: {
    primary: "#4f3820",
    secondary: "#f7f1e6",
    typography: "serif",
    radius: 2,
  },
  minimal: {
    primary: "#242424",
    secondary: "#eeeeee",
    typography: "sans",
    radius: 6,
  },
} as const;

export function siteAdminRoutes() {
  const router = Router();
  router.get(
    "/settings",
    requirePermissions("settings.read"),
    async (_request, response) => {
      response.json(success(await settings()));
    },
  );
  router.put(
    "/settings",
    requirePermissions("settings.update"),
    async (request, response) => {
      const value = parse(settingsInput, request.body);
      await transaction(async (session) => {
        await StoreConfig.updateOne(
          { key: "settings" },
          { $set: { value } },
          { upsert: true, session },
        );
        await auditCommerce(
          request,
          "store.settings.update",
          "store",
          "settings",
          session,
        );
      });
      response.json(success(value));
    },
  );
  router.get(
    "/branding",
    requirePermissions("storefront.read"),
    async (_request, response) => {
      response.json(success({ theme: await branding(), presets: themes }));
    },
  );
  router.put(
    "/branding",
    requirePermissions("storefront.update"),
    async (request, response) => {
      const value = parse(brandingInput, request.body);
      await transaction(async (session) => {
        await StoreConfig.updateOne(
          { key: "branding" },
          { $set: { value } },
          { upsert: true, session },
        );
        await auditCommerce(
          request,
          "store.branding.update",
          "store",
          "branding",
          session,
        );
      });
      response.json(success(value));
    },
  );
  router.get(
    "/builder",
    requirePermissions("storefront.read"),
    async (_request, response) => {
      const [page, versions] = await Promise.all([
        SitePage.findOne({ slug: home }).lean(),
        SiteVersion.find({ slug: home })
          .select("revision createdAt")
          .sort({ revision: -1 })
          .limit(30)
          .lean(),
      ]);
      response.json(
        success({
          draft: page?.draft ?? [],
          published: page?.published ?? [],
          revision: page?.revision ?? 0,
          draftVersion: page?.draftVersion ?? 0,
          versions: versions.map(row),
        }),
      );
    },
  );
  router.put(
    "/builder/draft",
    requirePermissions("storefront.update"),
    async (request, response) => {
      const { sections, draftVersion } = parse(
        z
          .object({
            sections: pageSections,
            draftVersion: z.number().int().min(0),
          })
          .strict(),
        request.body,
      );
      const current = await SitePage.findOneAndUpdate(
        { slug: home, draftVersion },
        {
          $set: { draft: sections },
          $inc: { draftVersion: 1 },
          $setOnInsert: { revision: 0 },
        },
        {
          returnDocument: "after",
          upsert: draftVersion === 0,
          setDefaultsOnInsert: false,
        },
      );
      if (!current)
        throw conflict(
          "Another editor changed the draft. Reload before saving.",
        );
      response.json(success({ draftVersion: current.draftVersion }));
    },
  );
  router.post(
    "/builder/publish",
    requirePermissions("storefront.publish"),
    async (request, response) => {
      const { draftVersion } = parse(
        z.object({ draftVersion: z.number().int().min(1) }).strict(),
        request.body,
      );
      const revision = await transaction(async (session) => {
        const page = await SitePage.findOne({
          slug: home,
          draftVersion,
        }).session(session);
        if (!page) throw conflict("Save the current draft before publishing.");
        if (page.publishedDraftVersion === draftVersion) return page.revision;
        const sections = parse(pageSections, page.draft);
        page.revision++;
        page.published = sections;
        page.publishedDraftVersion = draftVersion;
        await page.save({ session });
        await new SiteVersion({
          slug: home,
          revision: page.revision,
          sections,
        }).save({ session });
        await auditCommerce(
          request,
          "store.page.publish",
          "store",
          home,
          session,
        );
        return page.revision;
      });
      response.json(success({ revision }));
    },
  );
  router.post(
    "/builder/restore",
    requirePermissions("storefront.update"),
    async (request, response) => {
      const { revision, draftVersion } = parse(
        z
          .object({
            revision: z.number().int().min(1),
            draftVersion: z.number().int().min(0),
          })
          .strict(),
        request.body,
      );
      const version = await SiteVersion.findOne({ slug: home, revision });
      if (!version) throw missing();
      const current = await SitePage.findOneAndUpdate(
        { slug: home, draftVersion },
        { $set: { draft: version.sections }, $inc: { draftVersion: 1 } },
        { returnDocument: "after" },
      );
      if (!current)
        throw conflict(
          "Another editor changed the draft. Reload before restoring.",
        );
      await auditCommerce(request, "store.page.restore", "store", home);
      response.json(
        success({ draft: current.draft, draftVersion: current.draftVersion }),
      );
    },
  );
  router.get(
    "/promotions",
    requirePermissions("marketing.read"),
    async (request, response) => {
      parse(promotionQuery, request.query);
      response.json(
        success(
          (await Promotion.find().sort({ code: 1 }).limit(100).lean()).map(row),
        ),
      );
    },
  );
  router.post(
    "/promotions",
    requirePermissions("marketing.manage"),
    async (request, response) => {
      const value = parse(promotionInput, request.body);
      const saved = await transaction(async (session) => {
        const promotion = await new Promotion(value).save({ session });
        await auditCommerce(
          request,
          "promotion.create",
          "promotion",
          promotion.id,
          session,
        );
        return row(promotion.toObject());
      });
      response.status(201).json(success(saved));
    },
  );
  router.put(
    "/promotions/:id",
    requirePermissions("marketing.manage"),
    async (request, response) => {
      const value = parse(promotionInput, request.body);
      const id = parse(idSchema, request.params.id);
      const saved = await transaction(async (session) => {
        const promotion = await Promotion.findByIdAndUpdate(
          id,
          { $set: value },
          { returnDocument: "after", session },
        ).lean();
        if (!promotion) throw missing();
        await auditCommerce(
          request,
          "promotion.update",
          "promotion",
          id,
          session,
        );
        return row(promotion);
      });
      response.json(success(saved));
    },
  );
  router.get(
    "/newsletter",
    requirePermissions("marketing.manage"),
    async (_request, response) => {
      const items = await Newsletter.find()
        .select("email createdAt")
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();
      response.json(success(items.map(row)));
    },
  );
  router.post(
    "/feature-presets/:preset",
    requirePermissions("settings.update", "storefront.update"),
    async (request, response) => {
      const preset = parse(
        z.enum(["fashion", "electronics", "grocery"]),
        request.params.preset,
      );
      const initial = parse(z.object({ name: title }).strict(), request.body);
      const value = {
        ...(await branding()),
        ...themes[preset],
        name: initial.name,
      };
      await transaction(async (session) => {
        await StoreConfig.updateOne(
          { key: "branding" },
          { $set: { value } },
          { upsert: true, session },
        );
        await auditCommerce(
          request,
          "store.preset.apply",
          "store",
          preset,
          session,
        );
      });
      response.json(success(value));
    },
  );
  return router;
}
