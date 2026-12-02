import { ZONES, festMeta, type ZoneId } from "./fest-data";

export const business = {
  name: `${festMeta.name} — ${festMeta.edition}`,
  shortName: festMeta.name,
  edition: festMeta.edition,
  theme: `${festMeta.themeTitle}: ${festMeta.themeSubtitle}`,
  dates: festMeta.dates,
  venue: festMeta.venue,
  campus: festMeta.campusFest,
};

export const services = ZONES.map((z) => ({
  id: z.id,
  name: z.name,
  description: z.description,
  codeRange: z.codeRange,
}));

export type ServiceId = ZoneId;

export function filterProjects<T extends { category: ServiceId | null }>(
  items: T[],
  category: ServiceId | "all",
) {
  return category === "all" ? items : items.filter((item) => item.category === category);
}
