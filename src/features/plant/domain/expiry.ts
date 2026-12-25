export const WARNING_DAYS = 30;

export const DOCUMENTS = {
  insuranceOn: "Insurance",
  fitnessOn: "Fitness",
  taxOn: "Tax",
  permitOn: "Permit",
  pollutionOn: "Pollution",
} as const;

export type DocumentKey = keyof typeof DOCUMENTS;
export const DOCUMENT_KEYS = Object.keys(DOCUMENTS) as DocumentKey[];

export interface Due {
  document: string;
  date: string;
  expired: boolean;
}

/** Documents already expired or ending within the warning period, soonest first. Dates are YYYY-MM-DD. */
export function dueDocuments(dates: Partial<Record<DocumentKey, string | null>>, today: string, warnBy: string): Due[] {
  return DOCUMENT_KEYS.flatMap((key) => {
    const date = dates[key];
    return date && date <= warnBy ? [{ document: DOCUMENTS[key], date, expired: date < today }] : [];
  }).sort((a, b) => a.date.localeCompare(b.date));
}
