import type { ClientSession } from "mongoose";
import type { Request } from "express";
import { actor, missing } from "../../shared/http.js";
import { audit } from "../accounts/records.js";
import {
  defaultBranding,
  defaultSettings,
  brandingInput,
  settingsInput,
  type Taxonomy,
} from "./contracts.js";
import { StoreConfig, TaxonomyItem } from "./models.js";

export const postal = (date = new Date()) => date.toISOString();
export function visibleProduct(date = new Date()) {
  return {
    status: "active" as const,
    $or: [{ publishAt: null }, { publishAt: { $lte: postal(date) } }],
  };
}
export async function settings(session?: ClientSession) {
  const row = await StoreConfig.findOne({ key: "settings" }).session(
    session ?? null,
  );
  return row ? settingsInput.parse(row.value) : defaultSettings;
}
export async function branding(session?: ClientSession) {
  const row = await StoreConfig.findOne({ key: "branding" }).session(
    session ?? null,
  );
  return row ? brandingInput.parse(row.value) : defaultBranding;
}
export async function taxonomyReference(
  kind: Taxonomy,
  id: string,
  session?: ClientSession,
  active = false,
) {
  const item = await TaxonomyItem.findOne({
    _id: id,
    kind,
    ...(active && { active: true }),
  }).session(session ?? null);
  if (!item) throw missing();
  return item;
}
export function auditCommerce(
  request: Request,
  action: string,
  subject: string,
  id: string,
  session?: ClientSession,
) {
  return audit(request, action, subject, id, undefined, session);
}
export function row<T extends { _id: unknown }>(
  value: T,
): Omit<T, "_id"> & { id: string } {
  const { _id, ...data } = value;
  return { ...data, id: String(_id) };
}
export const actorId = (request: Request) => actor(request).id;

export function csvCell(value: string | number) {
  if (typeof value === "number") return String(value);
  const safe = /^[\s]*[=+@-]|^[\r\n\t]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}
