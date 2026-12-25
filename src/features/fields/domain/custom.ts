/** Fields an administrator adds to reports, lines and machines. */
export const ENTITIES = { report: "Daily report", line: "Issue line", asset: "Machine" } as const;
export const FIELD_TYPES = { text: "Text", number: "Number", date: "Date", choice: "Choice", yesno: "Yes or no" } as const;
export type Entity = keyof typeof ENTITIES;
export type FieldType = keyof typeof FIELD_TYPES;

export interface FieldDefinition {
  id: number;
  entity: Entity;
  label: string;
  type: FieldType;
  required: boolean;
  options: string[];
  archived: boolean;
}

/** What the form sends and the database keeps: field id to text. */
export type CustomValues = Record<string, string>;

const valid: Record<FieldType, (value: string, options: string[]) => boolean> = {
  text: (v) => v.length <= 300,
  number: (v) => /^-?\d{1,12}(\.\d{1,3})?$/.test(v),
  date: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)),
  choice: (v, options) => options.includes(v),
  yesno: (v) => v === "Yes" || v === "No",
};

/**
 * Keeps only values for fields that exist. Values of archived fields are carried over from what was stored.
 * Returns the first thing wrong, if anything.
 */
export function checkCustom(fields: readonly FieldDefinition[], given: CustomValues, stored: CustomValues = {}): { values: CustomValues; problem?: string } {
  const values: CustomValues = {};
  for (const field of fields) {
    const key = String(field.id);
    if (field.archived) {
      if (stored[key]) values[key] = stored[key];
      continue;
    }
    const value = (given[key] ?? "").trim();
    if (!value) {
      if (field.required) return { values, problem: `${field.label} is required.` };
      continue;
    }
    if (!valid[field.type](value, field.options)) return { values, problem: `${field.label}: "${value.slice(0, 40)}" is not valid.` };
    values[key] = value;
  }
  return { values };
}
