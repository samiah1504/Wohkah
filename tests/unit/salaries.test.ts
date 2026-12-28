import { describe, expect, it } from "vitest";
import {
  addMonths,
  change,
  formatNaira,
  monthLabel,
  monthStart,
  parseNaira,
  salaryTotals,
} from "@/modules/salaries/lib";

describe("salary helpers", () => {
  it("reads naira amounts into kobo exactly", () => {
    expect(parseNaira("150000")).toBe(15_000_000);
    expect(parseNaira("150,000.50")).toBe(15_000_050);
    expect(parseNaira("₦1,234.5")).toBe(123_450);
    expect(parseNaira("12345.67")).toBe(1_234_567);
    expect(parseNaira("0.1")).toBe(10);
    for (const bad of ["", "0", "-5", "1.234", "abc", "1e5"])
      expect(parseNaira(bad), bad).toBeNull();
  });

  it("formats kobo as naira", () => {
    expect(formatNaira(18_765_433)).toBe("₦187,654.33");
    expect(formatNaira(0)).toBe("₦0.00");
    expect(formatNaira(-50)).toBe("-₦0.50");
  });

  it("works with months", () => {
    expect(monthStart("2026-12-28")).toBe("2026-12-01");
    expect(monthLabel("2026-12-01")).toBe("December 2026");
    expect(addMonths("2026-12-01", 1)).toBe("2027-01-01");
    expect(addMonths("2026-01-01", -1)).toBe("2025-12-01");
  });

  it("adds up a salary and compares months", () => {
    const items = [
      { id: "b", name: "Basic", kind: "earning" as const },
      { id: "p", name: "PAYE", kind: "deduction" as const },
    ];
    expect(
      salaryTotals(
        [
          { item_id: "b", amount_kobo: 20_000_000 },
          { item_id: "p", amount_kobo: 1_234_567 },
        ],
        items,
      ),
    ).toEqual({ gross: 20_000_000, deductions: 1_234_567, net: 18_765_433 });
    expect(change(10_000, 11_000)).toEqual({ diff: 1_000, percent: 10 });
    expect(change(0, 500)).toEqual({ diff: 500, percent: null });
  });
});
