export const NIGERIA_STATES = [
  "Abia","Adamawa","Akwa Ibom","Anambra","Bauchi","Bayelsa","Benue","Borno","Cross River","Delta","Ebonyi","Edo",
  "Ekiti","Enugu","FCT","Gombe","Imo","Jigawa","Kaduna","Kano","Katsina","Kebbi","Kogi","Kwara","Lagos","Nasarawa",
  "Niger","Ogun","Ondo","Osun","Oyo","Plateau","Rivers","Sokoto","Taraba","Yobe","Zamfara",
] as const;
export type NigeriaState = (typeof NIGERIA_STATES)[number];

/**
 * LGA lists. TODO(data): only Lagos and FCT are filled in; for other states the form
 * falls back to a free-text LGA until the full 774-LGA dataset is loaded.
 */
export const LGAS: Partial<Record<NigeriaState, string[]>> = {
  Lagos: ["Agege","Ajeromi-Ifelodun","Alimosho","Amuwo-Odofin","Apapa","Badagry","Epe","Eti-Osa","Ibeju-Lekki","Ifako-Ijaiye","Ikeja","Ikorodu","Kosofe","Lagos Island","Lagos Mainland","Mushin","Ojo","Oshodi-Isolo","Shomolu","Surulere"],
  FCT: ["Abaji","Bwari","Gwagwalada","Kuje","Kwali","Municipal Area Council"],
};

/** Default delivery fees in kobo (placeholders; confirm with courier). Editable in the admin. */
export const DEFAULT_DELIVERY_FEES: Record<string, number> = (() => {
  const base: Record<string, number> = {};
  for (const s of NIGERIA_STATES) base[s] = 450000;
  for (const s of ["Lagos"]) base[s] = 250000;
  for (const s of ["Ogun", "Oyo", "Osun", "Ondo", "Ekiti", "Edo", "FCT"]) base[s] = 350000;
  return base;
})();
