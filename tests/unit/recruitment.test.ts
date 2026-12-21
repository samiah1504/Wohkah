import { describe, expect, it } from "vitest";
import {
  applySchema,
  feedbackSchema,
  interviewSchema,
  manualApplicantSchema,
  openingSchema,
  stageSchema,
} from "@/modules/recruitment/schemas";
import { STAGES, describeApplicantEvent } from "@/lib/copy/recruitment";
import { entitlement } from "@/lib/plans/catalog";

const token = "a".repeat(64);
const opening = "3f6c1b8e-4d1a-4a8b-9a63-2b9c1f0e7d11";

describe("hiring", () => {
  it("is on Growth and Business only", () => {
    expect(entitlement("free", "recruitment").enabled).toBe(false);
    expect(entitlement("starter", "recruitment").enabled).toBe(false);
    expect(entitlement("growth", "recruitment").enabled).toBe(true);
    expect(entitlement("business", "recruitment").enabled).toBe(true);
  });

  it("checks a public application: consent, email, phone and the bot trap", () => {
    const base = {
      token,
      firstName: " Chidi ",
      lastName: "Okafor",
      email: "Chidi@Example.com",
      phoneCountry: "NG",
      phone: "0803 123 4567",
      consent: "on",
    };
    const ok = applySchema.parse(base);
    expect(ok).toMatchObject({
      firstName: "Chidi",
      email: "chidi@example.com",
      phone: "+2348031234567",
      cvPath: null,
      coverLetter: null,
    });
    expect(ok).not.toHaveProperty("phoneCountry");
    expect(applySchema.safeParse({ ...base, consent: undefined }).success).toBe(false);
    expect(applySchema.safeParse({ ...base, email: "" }).success).toBe(false);
    expect(applySchema.safeParse({ ...base, phone: "12" }).success).toBe(false);
    expect(applySchema.safeParse({ ...base, website: "http://spam" }).success).toBe(false);
    expect(applySchema.safeParse({ ...base, token: "short" }).success).toBe(false);
  });

  it("lets a manager add someone with only a name", () => {
    const d = manualApplicantSchema.parse({
      openingId: opening,
      firstName: "Bisi",
      lastName: "Ade",
    });
    expect(d).toMatchObject({ email: null, phone: null, cvPath: null });
  });

  it("checks openings, stages, interviews and feedback", () => {
    expect(openingSchema.safeParse({ title: "Driver", employmentType: "full_time" }).success).toBe(
      true,
    );
    expect(openingSchema.safeParse({ title: "D", employmentType: "full_time" }).success).toBe(
      false,
    );
    // Hiring only happens through the Hire button.
    expect(stageSchema.safeParse({ id: opening, stage: "hired" }).success).toBe(false);
    expect(stageSchema.safeParse({ id: opening, stage: "offer" }).success).toBe(true);
    const i = interviewSchema.parse({
      id: opening,
      date: "2027-01-05",
      time: "10:30",
      interviewers: `${opening},${opening}`,
    });
    expect(i.interviewers).toHaveLength(2);
    expect(i.duration).toBe(30);
    expect(feedbackSchema.safeParse({ id: opening }).success).toBe(false);
    expect(feedbackSchema.parse({ id: opening, recommendation: "yes", rating: "4" }).rating).toBe(
      4,
    );
  });

  it("describes history in plain words", () => {
    expect(describeApplicantEvent("stage_changed", { from: "new", to: "screening" })).toBe(
      `Moved from New to ${STAGES.screening.label}`,
    );
    expect(describeApplicantEvent("feedback", { recommendation: "strong_yes" })).toBe(
      "Interview feedback: Definitely hire",
    );
  });
});
