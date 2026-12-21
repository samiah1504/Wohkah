import { describe, expect, it } from "vitest";
import { STARTER_FORMS, MAP_TARGETS } from "@/lib/copy/forms";
import { formFieldSchema, readAnswers, type SnapshotField } from "@/modules/forms/schemas";

const field = (over: Partial<SnapshotField>): SnapshotField => ({
  id: "f1",
  label: "Question",
  help: null,
  type: "short_text",
  required: false,
  options: [],
  maps_to: null,
  ...over,
});

function data(entries: [string, string][]) {
  const fd = new FormData();
  for (const [k, v] of entries) fd.append(k, v);
  return fd;
}

describe("form answers", () => {
  it("requires required answers and ignores blank optional ones", () => {
    const fields = [field({ id: "a", required: true }), field({ id: "b" })];
    const { answers, errors } = readAnswers(fields, data([["f:b", "  "]]));
    expect(errors).toEqual({ "f:a": "Please answer this question." });
    expect(answers).toEqual({});
  });

  it("checks each type and stores phone numbers in international format", () => {
    const fields = [
      field({ id: "p", type: "phone" }),
      field({ id: "n", type: "number" }),
      field({ id: "c", type: "single_choice", options: ["S", "M"] }),
      field({ id: "m", type: "multi_choice", options: ["Cap", "Apron"] }),
      field({ id: "y", type: "yes_no" }),
      field({ id: "e", type: "email" }),
    ];
    const ok = readAnswers(
      fields,
      data([
        ["f:p", "0803 123 4567"],
        ["f:n", "1,250"],
        ["f:c", "M"],
        ["f:m", "Cap"],
        ["f:m", "Umbrella"],
        ["f:y", "no"],
        ["f:e", "ada@example.com"],
      ]),
    );
    expect(ok.errors).toEqual({});
    expect(ok.answers).toEqual({
      p: "+2348031234567",
      n: "1250",
      c: "M",
      m: ["Cap"],
      y: false,
      e: "ada@example.com",
    });

    const bad = readAnswers(
      fields,
      data([
        ["f:p", "12"],
        ["f:n", "lots"],
        ["f:c", "XL"],
        ["f:e", "not an email"],
      ]),
    );
    expect(Object.keys(bad.errors).sort()).toEqual(["f:c", "f:e", "f:n", "f:p"]);
  });
});

describe("form questions", () => {
  it("keeps linked questions to the right type and choices", () => {
    expect(
      formFieldSchema.safeParse({
        label: "DOB",
        type: "short_text",
        required: true,
        mapsTo: "date_of_birth",
      }).success,
    ).toBe(false);
    expect(
      formFieldSchema.safeParse({
        label: "Gender",
        type: "single_choice",
        required: false,
        options: ["Woman", "Man"],
        mapsTo: "gender",
      }).success,
    ).toBe(false);
    expect(
      formFieldSchema.safeParse({
        label: "Size",
        type: "single_choice",
        required: false,
        options: ["S"],
      }).success,
    ).toBe(false);
  });

  it("ships starter forms whose questions are all valid", () => {
    for (const form of STARTER_FORMS) {
      for (const f of form.fields) {
        const parsed = formFieldSchema.safeParse({
          label: f.label,
          type: f.type,
          required: f.required ?? false,
          options: f.options ?? [],
          mapsTo: f.mapsTo ?? null,
        });
        expect(parsed.success, `${form.name}: ${f.label}`).toBe(true);
        if (f.mapsTo) expect(MAP_TARGETS[f.mapsTo]).toBeDefined();
      }
    }
  });
});
