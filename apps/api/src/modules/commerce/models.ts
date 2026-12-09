import { Schema, model } from "mongoose";
import type {
  Address,
  ProductInput,
  PromotionInput,
  Section,
} from "./contracts.js";

const options = { timestamps: true, versionKey: false } as const;
const mixed = Schema.Types.Mixed;
const ref = { type: String, required: true };

export const TaxonomyItem = model(
  "CommerceTaxonomy",
  new Schema(
    {
      kind: ref,
      slug: ref,
      name: ref,
      active: { type: Boolean, required: true },
      data: { type: mixed, required: true },
    },
    options,
  )
    .index({ kind: 1, slug: 1 }, { unique: true })
    .index({ kind: 1, active: 1, name: 1 }),
);

export const Product = model(
  "CommerceProduct",
  new Schema<ProductInput & { createdAt: Date; updatedAt: Date }>(
    {
      name: ref,
      slug: { ...ref, unique: true },
      sku: ref,
      barcode: String,
      type: ref,
      status: ref,
      shortDescription: String,
      description: String,
      price: { type: Number, required: true },
      salePrice: Number,
      cost: Number,
      taxClass: String,
      category: String,
      brand: String,
      collections: [String],
      tags: [String],
      attributes: mixed,
      customFields: mixed,
      images: [String],
      variants: [mixed],
      weight: Number,
      dimensions: mixed,
      seoTitle: String,
      seoDescription: String,
      featured: Boolean,
      publishAt: String,
    },
    options,
  )
    .index({ status: 1, publishAt: 1, createdAt: -1 })
    .index({ category: 1, status: 1 })
    .index({ collections: 1, status: 1 }),
);

export const ProductSku = model(
  "CommerceSku",
  new Schema(
    {
      sku: { ...ref, unique: true },
      product: { ...ref, index: true },
    },
    options,
  ),
);

export const Media = model(
  "CommerceMedia",
  new Schema(
    {
      name: ref,
      key: { ...ref, unique: true },
      mime: ref,
      size: { type: Number, required: true },
    },
    options,
  ),
);

export const Stock = model(
  "CommerceStock",
  new Schema(
    {
      sku: ref,
      warehouse: ref,
      onHand: { type: Number, default: 0 },
      reserved: { type: Number, default: 0 },
      low: { type: Number, default: 5 },
    },
    options,
  )
    .index({ sku: 1, warehouse: 1 }, { unique: true })
    .index({ warehouse: 1, sku: 1 }),
);

export const StockMovement = model(
  "CommerceMovement",
  new Schema(
    {
      sku: ref,
      warehouse: ref,
      type: ref,
      quantity: { type: Number, required: true },
      reference: String,
      note: String,
      actor: String,
    },
    options,
  )
    .index({ sku: 1, createdAt: -1 })
    .index({ createdAt: -1 }),
);

export const Customer = model(
  "CommerceCustomer",
  new Schema(
    {
      email: { ...ref, unique: true },
      firstName: ref,
      lastName: ref,
      passwordHash: { type: String, select: false },
      active: { type: Boolean, default: true },
      addresses: { type: [mixed], default: [] },
      notes: String,
      tags: [String],
      groups: [String],
    },
    options,
  ),
);

export const CustomerSession = model(
  "CommerceCustomerSession",
  new Schema(
    {
      customer: { ...ref, index: true },
      digest: { ...ref, unique: true, select: false },
      expiresAt: { type: Date, required: true },
    },
    options,
  ).index({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
);

export type OrderLine = {
  product: string;
  category: string | null;
  sku: string;
  name: string;
  variant: string;
  image: string | null;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  merchandise: number;
  taxClass: string;
  physical: boolean;
  weight: number;
  allocations: { warehouse: string; quantity: number }[];
};
export type OrderEvent = { status: string; at: Date; note?: string };
export interface OrderData {
  number: string;
  checkoutKey: string;
  checkoutDigest: string;
  trackingDigest: string;
  customer: string | null;
  email: string;
  address: Address;
  lines: OrderLine[];
  currency: string;
  subtotal: number;
  discount: number;
  tax: number;
  shipping: number;
  total: number;
  shippingLabel: string;
  shippingKey?: string;
  codes: string[];
  status: string;
  paymentStatus: string;
  method: string;
  timeline: OrderEvent[];
  tracking: string;
  notes: string;
  refunded: number;
  tags?: string[];
  flagged?: boolean;
}
export const Order = model(
  "CommerceOrder",
  new Schema<OrderData & { createdAt: Date; updatedAt: Date }>(
    {
      number: { ...ref, unique: true },
      checkoutKey: { ...ref, unique: true },
      checkoutDigest: { ...ref, select: false },
      trackingDigest: { ...ref, select: false },
      customer: String,
      email: ref,
      address: mixed,
      lines: [mixed],
      currency: ref,
      subtotal: Number,
      discount: Number,
      tax: Number,
      shipping: Number,
      total: Number,
      shippingLabel: String,
      shippingKey: String,
      codes: [String],
      status: { ...ref, index: true },
      paymentStatus: ref,
      method: ref,
      timeline: [mixed],
      tracking: String,
      notes: String,
      tags: [String],
      flagged: Boolean,
      refunded: { type: Number, default: 0 },
    },
    options,
  )
    .index({ customer: 1, createdAt: -1 })
    .index({ createdAt: -1, paymentStatus: 1 }),
);

export const Payment = model(
  "CommercePayment",
  new Schema(
    {
      order: { ...ref, index: true },
      key: { ...ref, unique: true },
      kind: ref,
      method: ref,
      status: ref,
      amount: Number,
    },
    options,
  ),
);

export const ReturnRequest = model(
  "CommerceReturn",
  new Schema(
    {
      order: { ...ref, index: true },
      reason: ref,
      status: ref,
      lines: { type: [mixed], default: [] },
    },
    options,
  ).index({ status: 1, createdAt: -1 }),
);

export const Promotion = model(
  "CommercePromotion",
  new Schema<PromotionInput & { uses: number }>(
    {
      code: { ...ref, unique: true },
      name: ref,
      type: ref,
      value: Number,
      minimum: Number,
      limit: Number,
      start: String,
      end: String,
      products: [String],
      categories: [String],
      groups: [String],
      active: Boolean,
      stackable: Boolean,
      buy: Number,
      rewardUnits: Number,
      uses: { type: Number, default: 0 },
    },
    options,
  ),
);

export const StoreConfig = model(
  "CommerceConfig",
  new Schema(
    {
      key: { ...ref, unique: true },
      value: mixed,
    },
    options,
  ),
);

export const SitePage = model(
  "CommerceSitePage",
  new Schema<{
    slug: string;
    draft: Section[];
    published: Section[];
    revision: number;
    draftVersion: number;
    publishedDraftVersion?: number;
  }>(
    {
      slug: { ...ref, unique: true },
      draft: [mixed],
      published: [mixed],
      revision: { type: Number, default: 0 },
      draftVersion: { type: Number, default: 0 },
      publishedDraftVersion: Number,
    },
    options,
  ),
);
export const SiteVersion = model(
  "CommerceSiteVersion",
  new Schema<{ slug: string; revision: number; sections: Section[] }>(
    {
      slug: ref,
      revision: Number,
      sections: [mixed],
    },
    options,
  ).index({ slug: 1, revision: 1 }, { unique: true }),
);

export const Review = model(
  "CommerceReview",
  new Schema(
    {
      product: ref,
      customer: ref,
      author: ref,
      rating: Number,
      text: String,
      active: { type: Boolean, default: true },
    },
    options,
  )
    .index({ product: 1, customer: 1 }, { unique: true })
    .index({ product: 1, active: 1, createdAt: -1 }),
);

export const PurchaseOrder = model(
  "CommercePurchaseOrder",
  new Schema(
    {
      number: { ...ref, unique: true },
      supplier: ref,
      warehouse: ref,
      lines: [mixed],
      status: ref,
      note: String,
    },
    options,
  ).index({ status: 1, createdAt: -1 }),
);

export const Newsletter = model(
  "CommerceNewsletter",
  new Schema({ email: { ...ref, unique: true } }, options),
);
export const AutomationRule = model(
  "CommerceAutomationRule",
  new Schema(
    {
      name: ref,
      trigger: ref,
      condition: mixed,
      action: mixed,
      active: Boolean,
    },
    options,
  ).index({ trigger: 1, active: 1 }),
);
export const AutomationRun = model(
  "CommerceAutomationRun",
  new Schema(
    {
      key: { ...ref, unique: true },
      rule: ref,
      event: ref,
      status: ref,
      message: String,
    },
    options,
  ).index({ createdAt: -1 }),
);
export const OperationTask = model(
  "CommerceOperationTask",
  new Schema(
    {
      kind: ref,
      subject: ref,
      message: ref,
      done: { type: Boolean, default: false },
    },
    options,
  ).index({ done: 1, createdAt: -1 }),
);

export const commerceModels = [
  TaxonomyItem,
  Product,
  ProductSku,
  Media,
  Stock,
  StockMovement,
  Customer,
  CustomerSession,
  Order,
  Payment,
  ReturnRequest,
  Promotion,
  StoreConfig,
  SitePage,
  SiteVersion,
  Review,
  PurchaseOrder,
  Newsletter,
  AutomationRule,
  AutomationRun,
  OperationTask,
];
