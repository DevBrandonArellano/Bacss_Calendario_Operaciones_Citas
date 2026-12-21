import type { ClinicalProfile } from "@/types/dental";

export const ADULT_AGE = 18;

/** Años cumplidos entre dos fechas ISO (AAAA-MM-DD), sin pasar por zonas horarias. */
export function ageInYears(birthDate: string | null, todayISO: string): number | null {
  if (!birthDate) return null;
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [ty, tm, td] = todayISO.split("-").map(Number);
  const hadBirthday = tm > bm || (tm === bm && td >= bd);
  return ty - by - (hadBirthday ? 0 : 1);
}

/** Un menor de edad necesita representante legal en la ficha. */
export function isMinor(birthDate: string | null, todayISO: string): boolean {
  const age = ageInYears(birthDate, todayISO);
  return age !== null && age < ADULT_AGE;
}

/** Campos del perfil que cambiaron (recortados), para enviar y auditar solo lo modificado. */
export function changedProfileFields(before: ClinicalProfile, after: ClinicalProfile): Partial<ClinicalProfile> {
  const changes: Partial<ClinicalProfile> = {};
  for (const key of Object.keys(after) as (keyof ClinicalProfile)[]) {
    const value = after[key].trim();
    if (value !== before[key]) Object.assign(changes, { [key]: value });
  }
  return changes;
}
