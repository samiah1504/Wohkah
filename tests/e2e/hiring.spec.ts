/**
 * Phase 3: hiring, end to end. The owner posts a job opening and shares its
 * link; someone applies on a phone with their CV and no account; the owner
 * shortlists them, arranges an interview, records feedback and hires them,
 * which adds them to staff.
 */
import path from "node:path";
import { devices, expect, test, type Page } from "@playwright/test";
import { DISALLOWED_TERMS } from "../../src/lib/copy/terms";
import {
  createConfirmedUser,
  createWorkspaceAs,
  expectToast,
  login,
  newSession,
  setPlanFor,
  testEmail,
} from "./helpers";

test.use({ actionTimeout: 15_000, navigationTimeout: 20_000 });

const CV = path.resolve("tests/e2e/fixtures/contract.pdf");

async function capture(page: Page, name: string) {
  await page
    .screenshot({ path: `screen-captures/${name}.png`, fullPage: true, timeout: 10_000 })
    .catch(() => undefined);
}

async function languageIssues(page: Page) {
  const text = await page.locator("body").innerText();
  return DISALLOWED_TERMS.filter((re) => re.test(text)).map((re) => `${page.url()} matches ${re}`);
}

async function ready(page: Page, url: string) {
  await page.goto(url);
  await page.waitForLoadState("networkidle");
}

test("a job opening is shared, someone applies with a CV, and the owner hires them", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const issues: string[] = [];
  const owner = await createConfirmedUser("Hiring Owner");
  const slug = await createWorkspaceAs(owner.email, "Ngozi Stores Ltd");
  const page = await newSession(browser);
  await login(page, owner.email);

  // On Starter, hiring shows what's needed.
  await setPlanFor(slug, "starter");
  await ready(page, `/w/${slug}/hiring`);
  await expect(
    page
      .getByText(/Upgrade to Growth/)
      .filter({ visible: true })
      .first(),
  ).toBeVisible();

  // Growth: post a job opening.
  await setPlanFor(slug, "growth");
  await ready(page, `/w/${slug}/hiring`);
  await expect(page.getByText("No job openings yet").filter({ visible: true })).toBeVisible();
  await page.getByRole("link", { name: "New job opening" }).click();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Job title").fill("Shop assistant");
  await page.getByLabel("Where the job is (optional)").fill("Ikeja, Lagos");
  await page.getByLabel("Pay (optional)").fill("₦120,000 a month");
  await page.getByLabel("About the job").fill("Serve customers and keep the shelves stocked.");
  await page.getByRole("button", { name: "Save job opening" }).click();
  await expect(page.getByText("Job opening saved.").filter({ visible: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Start taking applications" }).click();
  await expectToast(page, "Taking applications. Share the link.");
  const link = (await page.locator("code").filter({ hasText: "/apply/" }).innerText()).trim();
  await capture(page, "hiring-opening");
  issues.push(...(await languageIssues(page)));

  // Someone applies on a phone, without an account.
  const applicant = await newSession(browser, { ...devices["Pixel 7"] });
  const email = testEmail("applicant");
  await applicant.goto(new URL(link).pathname);
  await applicant.waitForLoadState("networkidle");
  await expect(applicant.getByRole("heading", { name: "Shop assistant" })).toBeVisible();
  await expect(applicant.getByText("Ngozi Stores Ltd", { exact: true })).toBeVisible();
  issues.push(...(await languageIssues(applicant)));
  await applicant.getByLabel("First name").fill("Emeka");
  await applicant.getByLabel("Last name").fill("Hire");
  await applicant.getByLabel("Email address").fill(email);
  await applicant.getByLabel("Phone number (optional)").fill("0803 555 1234");
  await applicant
    .getByLabel("Why do you want this job? (optional)")
    .fill("I enjoy helping people.");
  await applicant.getByLabel("Your CV (optional)").setInputFiles(CV);
  // Consent is required.
  await applicant.getByRole("button", { name: "Send application" }).click();
  await expect(applicant.getByText("Please agree so the business can consider you.")).toBeVisible();
  await applicant.getByRole("checkbox", { name: /I agree/ }).check();
  await applicant.getByLabel("Your CV (optional)").setInputFiles(CV);
  await capture(applicant, "hiring-apply");
  await applicant.getByRole("button", { name: "Send application" }).click();
  await expect(applicant.getByRole("heading", { name: "Application sent" })).toBeVisible();

  // Applying twice with the same email address is refused.
  await applicant.goto(new URL(link).pathname);
  await applicant.getByLabel("First name").fill("Emeka");
  await applicant.getByLabel("Last name").fill("Hire");
  await applicant.getByLabel("Email address").fill(email);
  await applicant.getByRole("checkbox", { name: /I agree/ }).check();
  await applicant.getByRole("button", { name: "Send application" }).click();
  await expect(applicant.getByText(/already applied for this job/)).toBeVisible();

  // The owner reviews them.
  await page.reload();
  await page.waitForLoadState("networkidle");
  await page.getByRole("link", { name: /Emeka Hire/ }).click();
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("I enjoy helping people.").filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Download CV/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "+234 803 555 1234" })).toBeVisible();
  await page.getByRole("button", { name: "4 out of 5" }).click();
  await expect(page.getByText("Rated 4 out of 5").filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: "Shortlisted" }).click();
  await expectToast(page, "Moved to Shortlisted.");

  // Interview, with the owner as interviewer.
  await page.getByRole("button", { name: "Arrange interview" }).click();
  const dialog = page.getByRole("dialog");
  const nextWeek = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  await dialog.getByLabel("Date").fill(nextWeek);
  await dialog.getByLabel("Where (optional)").fill("Our Ikeja shop");
  await dialog.getByRole("checkbox", { name: "Hiring Owner" }).check();
  await dialog.getByRole("button", { name: "Arrange interview" }).click();
  await expectToast(page, "Interview arranged. Interviewers have been told.");
  await expect(page.getByText("Our Ikeja shop").filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: "Give feedback" }).click();
  await page.getByRole("dialog").getByLabel("Hire", { exact: true }).check();
  await page.getByRole("dialog").getByLabel("Notes (optional)").fill("Friendly and punctual.");
  await page.getByRole("dialog").getByRole("button", { name: "Save feedback" }).click();
  await expectToast(page, "Feedback saved.");
  await expect(page.getByText("Friendly and punctual.").filter({ visible: true })).toBeVisible();
  await capture(page, "hiring-applicant");
  issues.push(...(await languageIssues(page)));

  // The interview shows on the hiring page for the interviewer.
  await ready(page, `/w/${slug}/hiring`);
  await expect(page.getByRole("heading", { name: "Your interviews" })).toBeVisible();
  await page.getByRole("link", { name: /Emeka Hire/ }).click();
  await page.waitForLoadState("networkidle");

  // Hire: they become staff.
  await page.getByRole("button", { name: "Hire", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Hire and add to staff" }).click();
  await expect(
    page.getByText(/Emeka Hire is now on your staff/).filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByText("Shop assistant").filter({ visible: true }).first()).toBeVisible();
  issues.push(...(await languageIssues(page)));

  // The opening counts them as hired.
  await ready(page, `/w/${slug}/hiring`);
  await expect(page.getByText("Hired: 1").filter({ visible: true })).toBeVisible();

  // Closing applications stops the link.
  await page.getByRole("link", { name: /Shop assistant/ }).click();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Close applications" }).click();
  await page.getByRole("button", { name: "Confirm" }).click();
  await expectToast(page, "Applications closed.");
  await applicant.goto(new URL(link).pathname);
  await expect(applicant.getByText("This job isn't taking applications")).toBeVisible();

  expect(issues).toEqual([]);
});
