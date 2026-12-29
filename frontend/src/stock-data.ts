import type { MasterData, Product, StockRow } from "./api";
import { categoryDefault, categoryPath } from "./inherit";
import { todayIso } from "./ui";
import { includesCI } from "./format";

/** A product in the stock overview with its batches (earliest expiry first). */
export interface Item {
  id: number;
  category_id: number;
  name: string;
  brand: string | null;
  packages: number;
  batches: StockRow[];
}

/** Stock rows matching search and location, as products per category id.
 * `products` without stock are added (0 Pkg.) when they match the search; only for all locations. */
export function groupStock(
  stock: StockRow[],
  filter: string,
  location: number | null,
  products: Iterable<Product> = [],
  md?: MasterData,
): Map<number, Item[]> {
  const q = filter.trim();
  const hit = (parts: (string | null | undefined)[]) => includesCI(parts.join(" "), q);
  // Label codes match the article, not the printed date/charge: opened, frozen or
  // date-corrected batches no longer carry it.
  const [, loc, pid, ean] = /^PTRY:(?:L(\d+)$|(?:P(\d+)|(\d+)):)/i.exec(q) ?? [];
  const isItem = (id: number | undefined, code: string | null | undefined) =>
    pid ? id === Number(pid) : code === ean;
  const items = new Map<number, Item>();
  for (const r of stock) {
    if (location != null && r.location_id !== location) continue;
    if (loc) {
      if (r.location_id !== Number(loc)) continue;
    } else if (pid || ean) {
      if (!isItem(r.product_id, r.ean)) continue;
    } else if (q && !hit([r.name, r.brand, r.ean, r.location, ...r.category_path])) continue;
    let item = items.get(r.product_id);
    if (!item) {
      item = {
        id: r.product_id,
        category_id: r.category_id,
        name: r.name,
        brand: r.brand,
        packages: 0,
        batches: [],
      };
      items.set(r.product_id, item);
    }
    item.packages += r.packages;
    item.batches.push(r); // backend sorts by expiry, earliest first
  }
  if (location == null)
    for (const p of products)
      if (
        !items.has(p.id!) &&
        !loc &&
        (pid || ean
          ? isItem(p.id, p.ean)
          : !q || hit([p.name, p.brand, p.ean, categoryPath(md?.categories, p.category_id)]))
      )
        items.set(p.id!, {
          id: p.id!,
          category_id: p.category_id!,
          name: p.name,
          brand: p.brand,
          packages: 0,
          batches: [],
        });
  const out = new Map<number, Item[]>();
  for (const i of items.values()) out.set(i.category_id, [...(out.get(i.category_id) ?? []), i]);
  return out;
}

/** Days from today to an ISO date (negative = past); rounding absorbs DST hours. */
export const daysLeft = (iso: string) =>
  Math.round((Date.parse(`${iso}T00:00`) - Date.parse(`${todayIso()}T00:00`)) / 86_400_000);

/** "expired" (use by) / "past" (best before, guide: check it) / "soon" by the product's effective
 * warn days, or by `days` when given. */
export function expiryStatus(
  r: StockRow,
  p: Product | undefined,
  md: MasterData | undefined,
  days?: number,
): "expired" | "past" | "soon" | "" {
  if (!r.expires_on) return "";
  const left = daysLeft(r.expires_on);
  if (left < 0) return r.expiry_type === "use_by" ? "expired" : "past";
  const warn =
    days ?? Number(p?.warn_days ?? categoryDefault(md, p?.category_id, "warn_days")?.value ?? 0);
  return left <= warn ? "soon" : "";
}
