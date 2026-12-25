import { describe, expect, it } from "vitest";
import { checkCustom, type FieldDefinition } from "./custom";

const field = (id: number, over: Partial<FieldDefinition>): FieldDefinition => ({ id, entity: "asset", label: `F${id}`, type: "text", required: false, options: [], archived: false, ...over });

describe("custom fields", () => {
  const fields = [field(1, { required: true, type: "number" }), field(2, { type: "choice", options: ["a"] }), field(3, { archived: true })];

  it("requires, checks and drops unknown values", () => {
    expect(checkCustom(fields, {}).problem).toBe("F1 is required.");
    expect(checkCustom(fields, { 1: "x" }).problem).toContain("not valid");
    expect(checkCustom(fields, { 1: "2.5", 2: "b" }).problem).toContain("not valid");
    expect(checkCustom(fields, { 1: "2.5", 9: "extra" })).toEqual({ values: { 1: "2.5" } });
  });

  it("keeps what was stored for an archived field", () => {
    expect(checkCustom(fields, { 1: "1", 3: "changed" }, { 3: "kept" }).values).toEqual({ 1: "1", 3: "kept" });
  });
});
