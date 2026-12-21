/**
 * Phase 3: forms, end to end. The owner saves the "Staff details" starter
 * form and sends it; the staff member fills it in on a phone; the owner sends
 * it back once, then approves it, which saves the answers to the staff record.
 */
import { devices, expect, test, type Page } from "@playwright/test";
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

test("a staff member fills in their details and the owner approves them into the record", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const issues: string[] = [];
  const owner = await createConfirmedUser("Forms Owner");
  const person = await createConfirmedUser("Chioma Forms");
  const slug = await createWorkspaceAs(owner.email, "Chioma Foods Ltd");
  await setPlanFor(slug, "starter");
  const page = await newSession(browser);
  await login(page, owner.email);

  // The staff member, invited to the staff portal.
  await ready(page, `/w/${slug}/staff/new`);
  await page.getByLabel("First name").fill("Chioma");
  await page.getByLabel("Last name").fill("Forms");
  await page.getByLabel("Email address").fill(person.email);
  await page.getByRole("button", { name: "Add staff member" }).click();
  await expect(page.getByText("Chioma Forms has been added.")).toBeVisible();
  const profile = page.url().split("?")[0]!;
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Invite to staff portal" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Send invitation" }).click();
  await expect(page.getByText(`Invitation sent to ${person.email}.`)).toBeVisible();
  const invite = await latestEmailLink(person.email, "/invite/");
  const staffPage = await newSession(browser, { ...devices["Pixel 7"] });
  await login(staffPage, person.email);
  await staffPage.goto(new URL(invite).pathname);
  await staffPage.getByRole("button", { name: /Accept and join/ }).click();
  await staffPage.waitForURL(new RegExp(`/w/${slug}$`));

  // Save the starter form.
  await ready(page, `/w/${slug}/forms/library`);
  issues.push(...(await languageIssues(page)));
  await page
    .getByRole("listitem")
    .filter({ hasText: "Personal, emergency contact and bank details" })
    .getByRole("link", { name: "Use this form" })
    .click();
  await page.waitForLoadState("networkidle");
  await expect(page.getByLabel("Form name")).toHaveValue("Staff details");
  await capture(page, "form-builder");
  issues.push(...(await languageIssues(page)));
  await page.getByRole("button", { name: "Save form" }).click();
  await expect(page.getByText("Form saved.")).toBeVisible();

  // Send it.
  await ready(page, `/w/${slug}/forms`);
  await page.getByRole("button", { name: "Send a form" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Chioma Forms").check();
  await dialog.getByRole("button", { name: "Send" }).click();
  await expectToast(page, /Sent to 1 staff member/);

  // The staff member fills it in.
  await ready(staffPage, `/w/${slug}/me`);
  await expect(staffPage.getByText("Form: Staff details")).toBeVisible();
  await staffPage.getByRole("link", { name: "Fill in" }).first().click();
  await staffPage.waitForLoadState("networkidle");
  await capture(staffPage, "form-fill-phone");
  issues.push(...(await languageIssues(staffPage)));
  // Required answers are checked.
  await staffPage.getByRole("button", { name: "Send answers" }).click();
  await expect(staffPage.getByText("Check the highlighted answers.")).toBeVisible();
  await staffPage.getByLabel("Phone number", { exact: true }).fill("0803 123 4567");
  await staffPage.getByLabel("Date of birth", { exact: true }).fill("1995-03-11");
  await staffPage.getByLabel("Home address", { exact: true }).fill("12 Allen Avenue");
  await staffPage.getByLabel("Town or city (optional)").fill("Ikeja");
  await staffPage.getByLabel("Emergency contact name", { exact: true }).fill("Ngozi Forms");
  await staffPage.getByLabel("Emergency contact phone", { exact: true }).fill("0809 765 4321");
  await staffPage.getByLabel("Account number (optional)").fill("0123456789");
  await staffPage.getByRole("button", { name: "Send answers" }).click();
  await expect(
    staffPage.getByText("Thank you. Your manager will check your answers."),
  ).toBeVisible();

  // The owner sends it back once...
  await ready(page, `/w/${slug}/forms`);
  await page.getByRole("link", { name: /Chioma Forms/ }).click();
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("12 Allen Avenue")).toBeVisible();
  await capture(page, "form-review");
  issues.push(...(await languageIssues(page)));
  const reviewUrl = page.url();
  await page.getByRole("button", { name: "Send back" }).click();
  await page.getByLabel("Note for the staff member").fill("Please add your state.");
  await page.getByRole("dialog").getByRole("button", { name: "Send back" }).click();
  await expectToast(page, "Sent back to the staff member.");

  // ...the staff member adds it...
  await ready(staffPage, `/w/${slug}/me?tab=forms`);
  await staffPage.getByRole("link", { name: /Staff details/ }).click();
  await staffPage.waitForLoadState("networkidle");
  await expect(staffPage.getByText("Please add your state.")).toBeVisible();
  await expect(staffPage.getByLabel("Home address", { exact: true })).toHaveValue(
    "12 Allen Avenue",
  );
  await staffPage.getByLabel("State (optional)").fill("Lagos");
  await staffPage.getByRole("button", { name: "Send answers" }).click();
  await expect(
    staffPage.getByText("Thank you. Your manager will check your answers."),
  ).toBeVisible();

  // ...and the owner approves, which saves the answers to the record.
  await ready(page, reviewUrl);
  await page.getByRole("button", { name: "Approve and save to their record" }).click();
  await expectToast(page, "Approved.");
  await ready(page, `${profile}?tab=private`);
  await expect(page.getByText(/12 Allen Avenue/)).toBeVisible();
  await expect(page.getByText(/Ngozi Forms/)).toBeVisible();
  await ready(page, profile);
  await expect(page.getByText("+234 803 123 4567")).toBeVisible();

  expect(issues).toEqual([]);
});
