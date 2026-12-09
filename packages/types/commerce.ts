export interface ShopAddress {
  name: string;
  line: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
  phone: string;
}
export interface ShopLink {
  label: string;
  href: string;
}
export interface ShopTheme {
  name: string;
  logo: string | null;
  favicon: string | null;
  primary: string;
  secondary: string;
  typography: "sans" | "serif" | "mono";
  radius: number;
  announcement: string;
  contact: string;
  header: "inline" | "stacked";
  footer: "columns" | "compact";
  card: "outlined" | "soft";
  button: "solid" | "outline";
  navigation: ShopLink[];
  footerLinks: ShopLink[];
  social: ShopLink[];
}
export interface ShopVariant {
  sku: string;
  name: string;
  price?: number;
  image?: string;
  options: Record<string, string>;
  available?: number;
}
export interface ShopProduct {
  id: string;
  name: string;
  slug: string;
  sku: string;
  type: "simple" | "variable" | "digital";
  shortDescription: string;
  description: string;
  price: number;
  salePrice: number | null;
  images: string[];
  variants: ShopVariant[];
  category: string | null;
  brand: string | null;
  collections: string[];
  attributes: Record<string, string | number | boolean | string[]>;
  customFields: Record<string, string | number | boolean | string[]>;
  featured: boolean;
  seoTitle: string;
  seoDescription: string;
  available: number | null;
}
export interface ShopTaxonomy {
  id: string;
  kind: string;
  name: string;
  slug: string;
  active: boolean;
  data: {
    name: string;
    slug: string;
    description?: string;
    parent?: string | null;
    image?: string | null;
    attributes?: string[];
    options?: string[];
    type?: string;
    content?: string;
    seoTitle?: string;
    seoDescription?: string;
    [key: string]: unknown;
  };
}
export type SectionType =
  | "hero"
  | "carousel"
  | "categories"
  | "featured"
  | "best-sellers"
  | "new-arrivals"
  | "promotions"
  | "image-text"
  | "testimonials"
  | "brands"
  | "newsletter"
  | "faq"
  | "rich-text";
export interface ShopSection {
  id: string;
  type: SectionType;
  heading: string;
  description: string;
  visible: boolean;
  desktop: boolean;
  mobile: boolean;
  image: string | null;
  slides: string[];
  button: ShopLink | null;
  products: string[];
  categories: string[];
  columns: number;
  mobileColumns: number;
  background: string | null;
  spacing: number;
  items: { title: string; text: string }[];
}
export interface ShopConfig {
  theme: ShopTheme;
  currency: string;
  maintenance: boolean;
  allowGuest: boolean;
  allowBackorder: boolean;
  sections: ShopSection[];
  revision: number;
  products: ShopProduct[];
  featured: ShopProduct[];
  newest: ShopProduct[];
  best: ShopProduct[];
  categories: ShopTaxonomy[];
  brands: ShopTaxonomy[];
  seoTitle: string;
  seoDescription: string;
}
export interface ShopQuote {
  subtotal: number;
  discount: number;
  tax: number;
  shipping: number;
  total: number;
  currency: string;
  shippingLabel: string;
  methods: ("mock" | "cod")[];
  codes: string[];
  shippingOptions: {
    key: string;
    label: string;
    estimate: string;
    price: number;
  }[];
  lines: {
    sku: string;
    name: string;
    variant: string;
    unitPrice: number;
    quantity: number;
    merchandise: number;
    image: string | null;
  }[];
}
export interface ShopOrder {
  id: string;
  number: string;
  customer: string | null;
  email: string;
  address: ShopAddress;
  lines: {
    sku: string;
    name: string;
    variant: string;
    quantity: number;
    unitPrice: number;
    image: string | null;
    merchandise: number;
    physical: boolean;
  }[];
  currency: string;
  subtotal: number;
  discount: number;
  tax: number;
  shipping: number;
  total: number;
  status: string;
  paymentStatus: string;
  shippingLabel: string;
  tracking: string;
  method: string;
  createdAt: string;
  refunded: number;
  timeline: { status: string; at: string; note?: string }[];
  notes?: string;
  flagged?: boolean;
  tags?: string[];
  payments?: {
    id: string;
    amount: number;
    status: string;
    method: string;
    kind: string;
  }[];
  returns?: {
    id: string;
    order?: string;
    status: string;
    reason: string;
    lines: { sku: string; quantity: number }[];
  }[];
}
export interface SalesReport {
  currency: string;
  current: {
    orders: number;
    paid: number;
    revenue: number;
    profit: number;
    refunds: number;
  };
  previous: SalesReport["current"];
  average: number;
  trends: { _id: string; revenue: number; orders: number }[];
  statuses: { _id: string; count: number }[];
  methods: { _id: string; revenue: number }[];
  categories: { _id: string; revenue: number }[];
  products: { _id: string; revenue: number; units: number }[];
  coupons: { _id: string; orders: number }[];
  customers: number;
  newCustomers: number;
  returning: number;
  pending: number;
  valuation: number;
  low: { sku: string; available: number }[];
  recent: {
    id: string;
    number: string;
    customer: string;
    date: string;
    status: string;
    total: number;
    currency: string;
  }[];
  activity: { title: string; time: string }[];
}
