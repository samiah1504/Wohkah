/**
 * Phase 5: salaries, end to end. The owner sets a staff member's salary,
 * prepares and approves the month, records the payment they made, and the
 * staff member sees their salary slip and payment in the staff portal.
 */
import { expect, test, type Page } from "@playwright/test";
import { DISALLOWED_TERMS } from "../../src/lib/copy/terms";
import {
  createConfirmedUser,
  createWorkspaceAs,
  expectToast,
  latestEmailLink,
  login,
  newSession,
  setPlanFor,
} from "./helpers";

test.use({ actionTimeout: 15_000, navigationTimeout: 20_000 });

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

test("the owner sets a salary, approves the month and records the payment; staff see the slip", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const issues: string[] = [];
  const owner = await createConfirmedUser("Salary Owner");
  const person = await createConfirmedUser("Ola Pay");
  const slug = await createWorkspaceAs(owner.email, "Ola Foods Ltd");
  await setPlanFor(slug, "starter");
  const page = await newSession(browser);
  await login(page, owner.email);

  await ready(page, `/w/${slug}/staff/new`);
  await page.getByLabel("First name").fill("Ola");
  await page.getByLabel("Last name").fill("Pay");
  await page.getByLabel("Email address").fill(person.email);
  await page.getByRole("button", { name: "Add staff member" }).click();
  await expect(page.getByText("Ola Pay has been added.")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Invite to staff portal" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Send invitation" }).click();
  await expect(page.getByText(`Invitation sent to ${person.email}.`)).toBeVisible();
  const invite = await latestEmailLink(person.email, "/invite/");

  // The salary, from pay items.
  await ready(page, `/w/${slug}/salaries/records`);
  await page.getByRole("button", { name: "Set Ola Pay's salary" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Basic salary").fill("150000");
  await dialog.getByLabel("Housing allowance").fill("50,000");
  await dialog.getByLabel("PAYE tax").fill("12345.67");
  await dialog.getByRole("button", { name: "Save salary" }).click();
  await expectToast(page, "Salary saved.");
  await expect(page.getByRole("row", { name: /Ola Pay/ })).toContainText("₦187,654.33");
  await capture(page, "salary-records");
  issues.push(...(await languageIssues(page)));

  // The month: prepare, approve, record the payment.
  await ready(page, `/w/${slug}/salaries/month`);
  await page.getByRole("button", { name: "Prepare salaries" }).click();
  await expectToast(page, "Salaries prepared. Check them, then approve.");
  await expect(page.getByRole("row", { name: /Ola Pay/ })).toContainText("₦187,654.33");
  await page.getByRole("button", { name: "Approve salaries" }).click();
  await page.getByRole("button", { name: "Confirm" }).click();
  await expectToast(page, "Salaries approved and locked. Record payments as you make them.");
  await page.getByRole("button", { name: "Record payment for Ola Pay" }).click();
  await page.getByRole("dialog").getByLabel("Reference").fill("TRF-0001");
  await page.getByRole("dialog").getByRole("button", { name: "Record payment" }).click();
  await expectToast(page, "Payment recorded.");
  await expect(
    page.getByRole("row", { name: /Ola Pay/ }).getByText("Paid", { exact: true }),
  ).toBeVisible();
  await capture(page, "salary-month");
  issues.push(...(await languageIssues(page)));

  // The staff member's slip and payment.
  const staff = await newSession(browser);
  await login(staff, person.email);
  await staff.goto(new URL(invite).pathname);
  await staff.getByRole("button", { name: /Accept and join/ }).click();
  await staff.waitForURL(new RegExp(`/w/${slug}$`));
  await ready(staff, `/w/${slug}/salaries/slips`);
  await expect(staff.getByRole("heading", { name: "Your salary slips" })).toBeVisible();
  await staff.getByRole("link", { name: /₦187,654\.33/ }).click();
  await expect(staff.getByRole("heading", { name: /^Salary slip:/ })).toBeVisible();
  await expect(staff.getByText("Take-home pay")).toBeVisible();
  await expect(staff.getByText(/Recorded as paid on/)).toBeVisible();
  await capture(staff, "salary-slip");
  issues.push(...(await languageIssues(staff)));
  await ready(staff, `/w/${slug}/salaries/payments`);
  await expect(staff.getByRole("cell", { name: "₦187,654.33" })).toBeVisible();
  issues.push(...(await languageIssues(staff)));

  expect(issues).toEqual([]);
});
