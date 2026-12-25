import type { CustomValues, FieldDefinition } from "@/features/fields/domain/custom";

interface Props {
  fields: FieldDefinition[];
  values: CustomValues;
  /** Given, the inputs are controlled; otherwise they post as `custom.<id>` with their form. */
  onChange?: (values: CustomValues) => void;
}

export function CustomInputs({ fields, values, onChange }: Props) {
  return fields.filter((f) => !f.archived).map((field) => {
    const key = String(field.id);
    const common = {
      name: `custom.${key}`,
      required: field.required,
      ...(onChange
        ? { value: values[key] ?? "", onChange: (e: { target: { value: string } }) => onChange({ ...values, [key]: e.target.value }) }
        : { defaultValue: values[key] ?? "" }),
    };
    const choices = field.type === "yesno" ? ["Yes", "No"] : field.options;
    return (
      <label key={key}>
        {field.label}
        {field.type === "choice" || field.type === "yesno" ? (
          <select {...common}>
            <option value="">—</option>
            {choices.map((choice) => <option key={choice}>{choice}</option>)}
          </select>
        ) : (
          <input {...common} type={field.type === "number" ? "number" : field.type} step={field.type === "number" ? "any" : undefined} maxLength={300} />
        )}
      </label>
    );
  });
}
