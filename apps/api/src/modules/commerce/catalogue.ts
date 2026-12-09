import { localMediaStorage, type MediaStorage } from "./media-storage.js";
import { Router } from "express";
import { z } from "zod";
import { createHash } from "node:crypto";
import type { ClientSession } from "mongoose";
import { transaction } from "../../database/connection.js";
import {
  conflict,
  HttpError,
  idSchema,
  missing,
  pageSchema,
  parse,
  regexText,
} from "../../shared/http.js";
import { success } from "../../shared/responses.js";
import { requirePermissions } from "../auth/guards.js";
import { adminWrite } from "../administration/delegation.js";
import {
  productInput,
  taxonomyInputs,
  title,
  type ProductInput,
  type Taxonomy,
} from "./contracts.js";
import { Media, Product, ProductSku, Stock, TaxonomyItem } from "./models.js";
import {
  auditCommerce,
  csvCell,
  row,
  taxonomyReference,
  visibleProduct,
} from "./shared.js";

const kinds = Object.keys(taxonomyInputs) as [Taxonomy, ...Taxonomy[]];
const kindInput = z.enum(kinds);
const permissionGroup = (kind: Taxonomy) =>
  kind === "warehouses"
    ? "inventory"
    : kind === "suppliers"
      ? "operations"
      : ["pages", "blog", "blog-categories"].includes(kind)
        ? "storefront"
        : "products";
const mediaKey = z.string().regex(/^[a-f0-9]{64}\.(png|jpg|webp)$/);
const mediaPath = (key: string) => `/api/v1/shop/media/${key}`;

export async function storeImage(
  bytes: Buffer,
  name: string,
  storage: MediaStorage = localMediaStorage(),
) {
  const png =
    bytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
    bytes.length >= 45 &&
    bytes.toString("ascii", 12, 16) === "IHDR";
  const jpg =
    bytes.length > 32 &&
    bytes[0] === 255 &&
    bytes[1] === 216 &&
    bytes[2] === 255 &&
    bytes.at(-2) === 255 &&
    bytes.at(-1) === 217;
  const webp =
    bytes.length >= 26 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP";
  const ext = png ? "png" : jpg ? "jpg" : webp ? "webp" : undefined;
  if (!ext || bytes.length > 2_000_000)
    throw new HttpError(
      400,
      "INVALID_IMAGE",
      "Upload a PNG, JPEG or WebP up to 2 MB.",
    );
  const mime = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
  const key = `${createHash("sha256").update(bytes).digest("hex")}.${ext}`;
  await storage.put(key, bytes);
  const saved = await Media.findOneAndUpdate(
    { key },
    { $setOnInsert: { key, mime, name, size: bytes.length } },
    { upsert: true, returnDocument: "after" },
  ).lean();
  if (!saved) throw new Error("Media metadata missing");
  return { ...row(saved), url: mediaPath(key) };
}

export function publicMediaRoutes(storage: MediaStorage) {
  const router = Router();
  router.get("/:key", async (request, response) => {
    const key = parse(mediaKey, request.params.key);
    const media = await Media.findOne({ key });
    if (!media) throw missing();
    const bytes = await storage.read(key);
    if (!bytes) throw missing();
    response.type(media.mime).set({
      "Cross-Origin-Resource-Policy": "cross-origin",
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    });
    response.send(bytes);
  });
  return router;
}

async function validateTaxonomy(
  kind: Taxonomy,
  body: ReturnType<(typeof taxonomyInputs)[Taxonomy]["parse"]>,
  id: string | null,
  session: ClientSession,
) {
  if (kind === "categories" && "parent" in body) {
    let parent = body.parent;
    const seen = new Set<string>(id ? [id] : []);
    while (parent) {
      if (seen.has(parent) || seen.size >= 20)
        throw conflict(
          "Category ancestry must be acyclic and no deeper than 20.",
        );
      seen.add(parent);
      const entry = await taxonomyReference("categories", parent, session);
      parent =
        typeof entry.data?.parent === "string" ? entry.data.parent : null;
    }
    for (const attr of new Set(body.attributes))
      await taxonomyReference("attributes", attr, session);
  }
  if (kind === "blog" && "category" in body && body.category)
    await taxonomyReference("blog-categories", body.category, session);
  if (kind === "attributes" && "options" in body) {
    if (["select", "multi-select"].includes(body.type) && !body.options.length)
      throw conflict("Select attributes need at least one option.");
    if (new Set(body.options).size !== body.options.length)
      throw conflict("Attribute options must be unique.");
  }
}

function compareAttribute(type: string, options: string[], value: unknown) {
  switch (type) {
    case "number":
      return typeof value === "number";
    case "boolean":
      return typeof value === "boolean";
    case "colour":
      return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
    case "select":
      return typeof value === "string" && options.includes(value);
    case "multi-select":
      return (
        Array.isArray(value) &&
        value.every(
          (item) => typeof item === "string" && options.includes(item),
        )
      );
    default:
      return typeof value === "string";
  }
}

export async function saveProduct(
  data: ProductInput,
  session: ClientSession,
  id?: string,
) {
  const category = data.category
    ? await taxonomyReference("categories", data.category, session)
    : null;
  if (data.brand) await taxonomyReference("brands", data.brand, session);
  for (const collection of new Set(data.collections))
    await taxonomyReference("collections", collection, session);
  for (const tag of new Set(data.tags))
    await taxonomyReference("tags", tag, session);
  const configured = Array.isArray(category?.data?.attributes)
    ? (category.data.attributes as string[])
    : [];
  const attributes = await TaxonomyItem.find({
    kind: "attributes",
    active: true,
  }).session(session);
  const byKey = new Map(attributes.map((item) => [item.slug, item]));
  for (const [key, option] of Object.entries(data.attributes)) {
    const definition = byKey.get(key);
    if (
      !definition ||
      (configured.length && !configured.includes(definition.id)) ||
      !compareAttribute(
        definition.data.type,
        definition.data.options ?? [],
        option,
      )
    )
      throw conflict(
        `Attribute "${key}" does not match its active definition for this category.`,
      );
  }
  for (const variant of data.variants)
    for (const [key, option] of Object.entries(variant.options)) {
      const definition = byKey.get(key);
      if (
        !definition ||
        (configured.length && !configured.includes(definition.id)) ||
        !["select", "multi-select"].includes(definition.data.type) ||
        !(definition.data.options as string[]).includes(option)
      )
        throw conflict(
          `Variant option "${key}" must use a configured selection attribute.`,
        );
    }
  const existing = id
    ? await Product.findById(id).session(session)
    : new Product();
  if (!existing) throw missing();
  const retained = [data.sku, ...data.variants.map((item) => item.sku)];
  const previous = await ProductSku.find({
    product: existing.id,
    sku: { $nin: retained },
  }).session(session);
  if (
    previous.length &&
    (await Stock.exists({
      sku: { $in: previous.map((item) => item.sku) },
    }).session(session))
  )
    throw conflict(
      "A SKU with inventory history cannot be reassigned. Keep the SKU and archive the product if necessary.",
    );
  if (previous.length)
    await ProductSku.deleteMany({
      _id: { $in: previous.map((item) => item.id) },
    }).session(session);
  for (const key of retained)
    await ProductSku.updateOne(
      { sku: key, product: existing.id },
      { $setOnInsert: { sku: key, product: existing.id } },
      { upsert: true, session },
    );
  existing.set(data);
  await existing.save({ session });
  return row(existing.toObject());
}

const list = pageSchema
  .extend({
    sort: z.enum(["name", "price", "createdAt"]).default("createdAt"),
    direction: z.enum(["asc", "desc"]).default("desc"),
    status: z.enum(["draft", "active", "archived"]).optional(),
    category: idSchema.optional(),
    collection: idSchema.optional(),
    brand: idSchema.optional(),
    min: z.coerce.number().int().min(0).optional(),
    max: z.coerce.number().int().min(0).optional(),
  })
  .strict();
export function catalogueFilter(
  input: z.infer<typeof list>,
  publicOnly: boolean,
  categories?: string[],
) {
  const search = regexText(input.search);
  return {
    $and: [
      publicOnly
        ? visibleProduct()
        : input.status
          ? { status: input.status }
          : {},
      ...(input.search
        ? [
            {
              $or: [
                { name: search },
                { sku: search },
                { shortDescription: search },
                { "variants.sku": search },
              ],
            },
          ]
        : []),
      ...(input.category
        ? [{ category: categories ? { $in: categories } : input.category }]
        : []),
      ...(input.collection ? [{ collections: input.collection }] : []),
      ...(input.brand ? [{ brand: input.brand }] : []),
      ...(input.min !== undefined || input.max !== undefined
        ? [
            {
              $expr: {
                $and: [
                  ...(input.min !== undefined
                    ? [
                        {
                          $gte: [
                            { $ifNull: ["$salePrice", "$price"] },
                            input.min,
                          ],
                        },
                      ]
                    : []),
                  ...(input.max !== undefined
                    ? [
                        {
                          $lte: [
                            { $ifNull: ["$salePrice", "$price"] },
                            input.max,
                          ],
                        },
                      ]
                    : []),
                ],
              },
            },
          ]
        : []),
    ],
  };
}

function parseCsv(source: string) {
  const records: string[][] = [];
  let fields: string[] = [],
    field = "",
    quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i] ?? "";
    if (char === '"') {
      if (quoted && source[i + 1] === '"') {
        field += '"';
        i++;
        continue;
      }
      if (!quoted && field !== "") throw conflict("Malformed CSV quoting.");
      quoted = !quoted;
    } else if (!quoted && (char === "," || char === "\n" || char === "\r")) {
      fields.push(field);
      field = "";
      if (char !== ",") {
        if (char === "\r" && source[i + 1] === "\n") i++;
        if (fields.some(Boolean)) records.push(fields);
        fields = [];
      }
    } else field += char;
  }
  if (quoted) throw conflict("Unterminated CSV field.");
  if (field || fields.length) records.push([...fields, field]);
  return records;
}

export function catalogueRoutes(storage: MediaStorage) {
  const router = Router();
  router.get(
    "/products",
    requirePermissions("products.read"),
    async (request, response) => {
      const input = parse(list, request.query);
      const filter = catalogueFilter(input, false);
      const [items, total] = await Promise.all([
        Product.find(filter)
          .sort({ [input.sort]: input.direction, _id: 1 })
          .skip((input.page - 1) * input.pageSize)
          .limit(input.pageSize)
          .lean(),
        Product.countDocuments(filter),
      ]);
      response.json(
        success({
          items: items.map(row),
          total,
          page: input.page,
          pageSize: input.pageSize,
        }),
      );
    },
  );
  router.get(
    "/products/export",
    requirePermissions("products.read", "products.export"),
    async (_request, response) => {
      const items = await Product.find().sort({ _id: 1 }).limit(5000);
      const csv = [
        "name,slug,sku,price,status",
        ...items.map((item) =>
          [item.name, item.slug, item.sku, item.price, item.status]
            .map(csvCell)
            .join(","),
        ),
      ];
      response
        .attachment("products.csv")
        .type("text/csv")
        .send(csv.join("\r\n"));
    },
  );
  router.post(
    "/products/import",
    requirePermissions("products.create"),
    async (request, response) => {
      const { csv } = parse(
        z.object({ csv: z.string().max(75_000) }).strict(),
        request.body,
      );
      const [header, ...lines] = parseCsv(csv.replace(/^\uFEFF/, ""));
      if (
        header?.join() !== "name,slug,sku,price,status" ||
        !lines.length ||
        lines.length > 100 ||
        lines.some((line) => line.length !== 5)
      )
        throw conflict("Use name,slug,sku,price,status and 1–100 rows.");
      const inputs = lines.map(([name, slug, sku, price, status]) =>
        parse(productInput, {
          name,
          slug,
          sku,
          price: price === "" ? Number.NaN : Number(price),
          status,
        }),
      );
      await transaction(async (session) => {
        for (const product of inputs) await saveProduct(product, session);
        await auditCommerce(
          request,
          "catalogue.import",
          "product",
          String(inputs.length),
          session,
        );
      });
      response.status(201).json(success({ count: inputs.length }));
    },
  );
  router.post(
    "/products/bulk",
    requirePermissions("products.update"),
    async (request, response) => {
      const input = parse(
        z
          .object({
            ids: z.array(idSchema).min(1).max(100),
            status: z.enum(["draft", "active", "archived"]).optional(),
            featured: z.boolean().optional(),
          })
          .strict()
          .refine((body) => body.status || body.featured !== undefined),
        request.body,
      );
      const { ids, ...patch } = input;
      const count = await transaction(async (session) => {
        const result = await Product.updateMany(
          { _id: { $in: ids } },
          { $set: patch },
        ).session(session);
        await auditCommerce(
          request,
          "catalogue.bulk-update",
          "product",
          String(result.matchedCount),
          session,
        );
        return result.matchedCount;
      });
      response.json(success({ count }));
    },
  );
  router.post(
    "/products",
    requirePermissions("products.create"),
    async (request, response) => {
      const data = parse(productInput, request.body);
      const saved = await transaction(async (session) => {
        const result = await saveProduct(data, session);
        await auditCommerce(
          request,
          "product.create",
          "product",
          result.id,
          session,
        );
        return result;
      });
      response.status(201).json(success(saved));
    },
  );
  router.get(
    "/products/:id",
    requirePermissions("products.read"),
    async (request, response) => {
      const product = await Product.findById(
        parse(idSchema, request.params.id),
      ).lean();
      if (!product) throw missing();
      response.json(success(row(product)));
    },
  );
  router.put(
    "/products/:id",
    requirePermissions("products.update"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const data = parse(productInput, request.body);
      const saved = await transaction(async (session) => {
        const result = await saveProduct(data, session, id);
        await auditCommerce(request, "product.update", "product", id, session);
        return result;
      });
      response.json(success(saved));
    },
  );
  router.post(
    "/products/:id/duplicate",
    requirePermissions("products.read", "products.create"),
    async (request, response) => {
      const id = parse(idSchema, request.params.id);
      const original = await Product.findById(id).lean();
      if (!original) throw missing();
      const { _id: source, createdAt, updatedAt, ...fields } = original;
      void source;
      void createdAt;
      void updatedAt;
      const suffix = createHash("sha256")
        .update(crypto.randomUUID())
        .digest("hex")
        .slice(0, 8);
      const data = parse(productInput, {
        ...fields,
        name: `${original.name.slice(0, 130)} copy`,
        sku: `${original.sku.slice(0, 53)}-${suffix}`,
        slug: `${original.slug.slice(0, 88).replace(/-$/, "")}-${suffix}`,
        status: "draft",
        publishAt: null,
        variants: original.variants.map((variant) => ({
          ...variant,
          sku: `${variant.sku.slice(0, 53)}-${suffix}`,
        })),
      });
      const saved = await transaction(async (session) => {
        const result = await saveProduct(data, session);
        await auditCommerce(
          request,
          "product.duplicate",
          "product",
          result.id,
          session,
        );
        return result;
      });
      response.status(201).json(success(saved));
    },
  );

  router.get(
    "/taxonomy/:kind",
    (request, response, next) =>
      requirePermissions(
        `${permissionGroup(parse(kindInput, request.params.kind))}.read`,
      )(request, response, next),
    async (request, response) => {
      const kind = parse(kindInput, request.params.kind);
      const { page, pageSize, search } = parse(pageSchema, request.query);
      const filter = { kind, ...(search ? { name: regexText(search) } : {}) };
      const [items, total] = await Promise.all([
        TaxonomyItem.find(filter)
          .sort({ name: 1, _id: 1 })
          .skip((page - 1) * pageSize)
          .limit(pageSize)
          .lean(),
        TaxonomyItem.countDocuments(filter),
      ]);
      response.json(success({ items: items.map(row), total, page, pageSize }));
    },
  );
  router.post("/taxonomy/:kind", writeTaxonomy(false));
  router.put("/taxonomy/:kind/:id", writeTaxonomy(true));
  router.get(
    "/media",
    requirePermissions("storefront.read"),
    async (request, response) => {
      const { page, pageSize, search } = parse(pageSchema, request.query);
      const filter = search ? { name: regexText(search) } : {};
      const [items, total] = await Promise.all([
        Media.find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * pageSize)
          .limit(pageSize)
          .lean(),
        Media.countDocuments(filter),
      ]);
      response.json(
        success({
          items: items.map((item) => ({
            ...row(item),
            url: mediaPath(item.key),
          })),
          total,
          page,
          pageSize,
        }),
      );
    },
  );
  router.post(
    "/media",
    requirePermissions("storefront.update"),
    async (request, response) => {
      const { data, name } = parse(
        z
          .object({
            name: title,
            data: z
              .string()
              .max(2_666_668)
              .regex(/^[A-Za-z0-9+/]+={0,2}$/),
          })
          .strict(),
        request.body,
      );
      const media = await storeImage(
        Buffer.from(data, "base64"),
        name.replace(/[\\/]/g, "_"),
        storage,
      );
      await auditCommerce(request, "media.upload", "media", media.id);
      response.status(201).json(success(media));
    },
  );
  return router;
}

function writeTaxonomy(update: boolean): import("express").RequestHandler {
  return async (request, response) => {
    const kind = parse(kindInput, request.params.kind);
    const group = permissionGroup(kind);
    const key =
      group === "products"
        ? `products.${update ? "update" : "create"}`
        : group === "storefront"
          ? "storefront.update"
          : `${group}.manage`;
    const id = update ? parse(idSchema, request.params.id) : null;
    const body = parse(taxonomyInputs[kind], request.body);
    const data = await adminWrite(request, [key], async (session) => {
      const old = id ? await taxonomyReference(kind, id, session) : null;
      await validateTaxonomy(kind, body, id, session);
      const item = old ?? new TaxonomyItem();
      item.set({
        kind,
        name: body.name,
        slug: body.slug,
        active: body.active,
        data: body,
      });
      await item.save({ session });
      await auditCommerce(
        request,
        `${kind}.${id ? "update" : "create"}`,
        kind,
        item.id,
        session,
      );
      return row(item.toObject());
    });
    response.status(update ? 200 : 201).json(success(data));
  };
}

export const publicProductQuery = list;
