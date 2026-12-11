import type { InsuranceType, LetterType } from "./types";

/**
 * Typical windows. These are general rules of thumb, shown to people as
 * estimates; the denial letter itself is always the final word.
 * - Employer and ACA plans: at least 180 days to file an internal appeal (29 CFR 2560.503-1; 45 CFR 147.136).
 * - Medicare: 120 days to request a redetermination.
 * - Medicaid managed care: 60 days to appeal (42 CFR 438.402); fee-for-service rules vary by state.
 */
export function appealWindowDays(insurance: InsuranceType): number | null {
  switch (insurance) {
    case "employer":
    case "aca":
      return 180;
    case "medicare":
      return 120;
    case "medicaid":
      return 60;
    default:
      return null;
  }
}

const FOLLOW_UP_DAYS: Record<LetterType, number> = {
  itemized_request: 30,
  dispute: 30,
  appeal: 30,
  financial_assistance: 30,
};

export function addDays(from: Date, days: number): Date {
  const d = new Date(from);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

export function computeDeadline(opts: { insurance: InsuranceType; denialDate: string | null; hasDenial: boolean; now?: Date }): {
  date: string | null;
  label: string | null;
} {
  const now = opts.now ?? new Date();
  if (!opts.hasDenial) return { date: null, label: null };
  const days = appealWindowDays(opts.insurance);
  if (!days) return { date: null, label: null };
  const parsed = opts.denialDate ? new Date(opts.denialDate) : null;
  const start = parsed && !Number.isNaN(parsed.getTime()) ? parsed : now;
  return {
    date: addDays(start, days).toISOString().slice(0, 10),
    label: `Estimated appeal deadline (${days} days from the denial${parsed ? "" : ", counted from today"}). Check your denial letter for the exact date.`,
  };
}

export function followUpDate(type: LetterType, now = new Date()): string {
  return addDays(now, FOLLOW_UP_DAYS[type]).toISOString().slice(0, 10);
}
