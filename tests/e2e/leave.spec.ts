/**
 * Phase 5: leave, end to end. A staff member asks for a day of annual leave
 * from the staff portal; the owner approves it; the staff member sees it
 * approved and their balance goes down. The owner adds a type of leave.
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

/** A Tuesday, Wednesday or Thursday at least a week away that isn't a usual public holiday. */
function leaveDay() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 7);
  const holidays = ["01-01", "05-01", "06-12", "10-01", "12-25", "12-26"];
  while (![2, 3, 4].includes(d.getUTCDay()) || holidays.includes(d.toISOString().slice(5, 10))) {
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return d.toISOString().slice(0, 10);
}

test("a staff member asks for leave and the owner approves it", async ({ browser }) => {
  test.setTimeout(150_000);
  const issues: string[] = [];
  const owner = await createConfirmedUser("Leave Owner");
  const person = await createConfirmedUser("Ada Leave");
  const slug = await createWorkspaceAs(owner.email, "Ada Stores Ltd");
  const page = await newSession(browser);
  await login(page, owner.email);

  await ready(page, `/w/${slug}/staff/new`);
  await page.getByLabel("First name").fill("Ada");
  await page.getByLabel("Last name").fill("Leave");
  await page.getByLabel("Email address").fill(person.email);
  await page.getByRole("button", { name: "Add staff member" }).click();
  await expect(page.getByText("Ada Leave has been added.")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Invite to staff portal" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Send invitation" }).click();
  await expect(page.getByText(`Invitation sent to ${person.email}.`)).toBeVisible();
  const invite = await latestEmailLink(person.email, "/invite/");

  // The staff member asks for one day of annual leave.
  const staff = await newSession(browser);
  await login(staff, person.email);
  await staff.goto(new URL(invite).pathname);
  await staff.getByRole("button", { name: /Accept and join/ }).click();
  await staff.waitForURL(new RegExp(`/w/${slug}$`));
  await ready(staff, `/w/${slug}/attendance/leave`);
  await expect(staff.getByRole("heading", { name: /Your leave balance for/ })).toBeVisible();
  const day = leaveDay();
  await staff.getByRole("button", { name: "Ask for leave" }).click();
  const ask = staff.getByRole("dialog");
  await expect(ask.getByLabel("Type of leave")).toContainText("Annual leave");
  await ask.getByLabel("First day").fill(day);
  await ask.getByLabel("Last day").fill(day);
  await ask.getByLabel("Reason").fill("Family event");
  await ask.getByRole("button", { name: "Send request" }).click();
  await expectToast(staff, "Leave request sent.");
  await expect(staff.getByText("Waiting for approval").first()).toBeVisible();
  await capture(staff, "leave-staff");
  issues.push(...(await languageIssues(staff)));

  // The owner approves it, seeing who else is off.
  await ready(page, `/w/${slug}/leave`);
  await expect(page.getByRole("heading", { name: "Waiting for you (1)" })).toBeVisible();
  await expect(page.getByText("Nobody else is on approved leave then.")).toBeVisible();
  await capture(page, "leave-manager");
  issues.push(...(await languageIssues(page)));
  await page.getByRole("button", { name: "Approve" }).click();
  await expectToast(page, "Leave approved.");
  await expect(page.getByRole("heading", { name: "Waiting for you" })).toBeVisible();

  // The balance goes down by one day.
  await ready(page, `/w/${slug}/leave/balances?year=${day.slice(0, 4)}`);
  // One day taken: 14 of 15, or 19 of 20 when 5 unused days came over from a year that has ended.
  await expect(
    page
      .getByRole("row", { name: /Ada Leave/ })
      .getByRole("cell")
      .first(),
  ).toHaveText(/^\s*(14 of 15|19 of 20)\s*$/);
  issues.push(...(await languageIssues(page)));

  await ready(staff, `/w/${slug}/attendance/leave`);
  await expect(staff.getByText("Approved").first()).toBeVisible();

  // The owner adds a type of leave.
  await ready(page, `/w/${slug}/settings/leave`);
  await page.getByRole("button", { name: "Add type of leave" }).click();
  const add = page.getByRole("dialog");
  await add.getByLabel("Name").fill("Maternity leave");
  await add.getByLabel("Days each year", { exact: true }).fill("84");
  await add.getByRole("button", { name: "Save" }).click();
  await expectToast(page, "Leave type saved.");
  await expect(page.getByText("84 days a year, nothing carried over")).toBeVisible();
  await capture(page, "leave-types");
  issues.push(...(await languageIssues(page)));

  expect(issues).toEqual([]);
});
