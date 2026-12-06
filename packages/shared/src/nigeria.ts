export const NIGERIA_STATES = [
  "Abia","Adamawa","Akwa Ibom","Anambra","Bauchi","Bayelsa","Benue","Borno","Cross River","Delta","Ebonyi","Edo",
  "Ekiti","Enugu","FCT","Gombe","Imo","Jigawa","Kaduna","Kano","Katsina","Kebbi","Kogi","Kwara","Lagos","Nasarawa",
  "Niger","Ogun","Ondo","Osun","Oyo","Plateau","Rivers","Sokoto","Taraba","Yobe","Zamfara",
] as const;
export type NigeriaState = (typeof NIGERIA_STATES)[number];

import { LGA_DATA } from "./lgas";
/** All 774 LGAs by state (generated data file). */
export const LGAS: Partial<Record<NigeriaState, string[]>> = LGA_DATA as Partial<Record<NigeriaState, string[]>>;

/** Default delivery fees in kobo (placeholders; confirm with courier). Editable in the admin. */
export const DEFAULT_DELIVERY_FEES: Record<string, number> = (() => {
  const base: Record<string, number> = {};
  for (const s of NIGERIA_STATES) base[s] = 450000;
  for (const s of ["Lagos"]) base[s] = 250000;
  for (const s of ["Ogun", "Oyo", "Osun", "Ondo", "Ekiti", "Edo", "FCT"]) base[s] = 350000;
  return base;
})();
