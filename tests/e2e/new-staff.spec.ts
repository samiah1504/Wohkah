/**
 * Phase 3: new staff setup, end to end. The owner saves a starter checklist,
 * starts a setup for a new staff member, and the staff member works through
 * their part on a phone: ticking a task and uploading a requested ID card,
 * which the owner sends back once and then accepts.
 */
import path from "node:path";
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

const FILE = path.join(__dirname, "fixtures", "contract.pdf");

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

const row = (page: Page, title: string) => page.getByRole("listitem").filter({ hasText: title });

test("a new staff member works through their setup checklist with their manager", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const issues: string[] = [];
  const owner = await createConfirmedUser("Setup Owner");
  const person = await createConfirmedUser("Tunde Shop");
  const slug = await createWorkspaceAs(owner.email, "Tunde Stores Ltd");
  await setPlanFor(slug, "starter");
  const page = await newSession(browser);
  await login(page, owner.email);

  // A starter checklist, saved as the business's own.
  await ready(page, `/w/${slug}/new-staff/templates`);
  await capture(page, "setup-checklists");
  issues.push(...(await languageIssues(page)));
  await page
    .getByRole("listitem")
    .filter({ hasText: "Shop and sales staff" })
    .getByRole("link", { name: "Use this checklist" })
    .click();
  await page.waitForLoadState("networkidle");
  await expect(page.getByLabel("Checklist name")).toHaveValue("Shop and sales staff");
  await capture(page, "setup-checklist-editor");
  await page.getByRole("button", { name: "Save checklist" }).click();
  await expect(page.getByText("Checklist saved.")).toBeVisible();
  await expect(page.getByText(/7 items · updated/)).toBeVisible();

  // Add the staff member and invite them to the staff portal.
  await ready(page, `/w/${slug}/staff/new`);
  await page.getByLabel("First name").fill("Tunde");
  await page.getByLabel("Last name").fill("Shop");
  await page.getByLabel("Email address").fill(person.email);
  await page.getByRole("button", { name: "Add staff member" }).click();
  await expect(page.getByText("Tunde Shop has been added.")).toBeVisible();
  const profile = page.url().split("?")[0]!;
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Invite to staff portal" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Send invitation" }).click();
  await expect(page.getByText(`Invitation sent to ${person.email}.`)).toBeVisible();
  const invite = await latestEmailLink(person.email, "/invite/");

  // Start their setup from their record.
  await ready(page, `${profile}?tab=setup`);
  await expect(page.getByText("No setup checklist yet.")).toBeVisible();
  await page.getByRole("button", { name: "Start a setup" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start setup" }).click();
  await expect(page.getByText(/Setup started\./)).toBeVisible();
  await expect(page.getByText("0 of 7 done")).toBeVisible();
  await capture(page, "setup-manager");
  issues.push(...(await languageIssues(page)));

  // The staff member, on a phone.
  const staffPage = await newSession(browser, { ...devices["Pixel 7"] });
  await login(staffPage, person.email);
  await staffPage.goto(new URL(invite).pathname);
  await staffPage.getByRole("button", { name: /Accept and join/ }).click();
  await staffPage.waitForURL(new RegExp(`/w/${slug}$`));
  await ready(staffPage, `/w/${slug}/me`);
  await expect(staffPage.getByText(/Getting started: 3 things for you/)).toBeVisible();
  await staffPage.getByRole("link", { name: "Open checklist" }).click();
  await staffPage.waitForLoadState("networkidle");
  await capture(staffPage, "setup-staff-phone");
  issues.push(...(await languageIssues(staffPage)));
  // Manager items have no buttons for the staff member.
  await expect(
    row(staffPage, "Show them the till").getByRole("button", { name: "Mark as done" }),
  ).toHaveCount(0);
  await row(staffPage, "Read the cash handling rules")
    .getByRole("button", { name: "Mark as done" })
    .click();
  await expectToast(staffPage, "Done. Nice work.");

  // Upload the ID card they were asked for.
  async function uploadId() {
    await row(staffPage, "Upload a valid ID card").getByRole("button", { name: "Upload" }).click();
    const dialog = staffPage.getByRole("dialog");
    await dialog.getByLabel("File").setInputFiles(FILE);
    await dialog.getByRole("button", { name: "Upload" }).click();
    await expectToast(staffPage, "Uploaded. Your manager will check it.");
    await expect(
      row(staffPage, "Upload a valid ID card").getByText("Waiting for review"),
    ).toBeVisible();
  }
  await uploadId();

  // The manager sends it back once, then accepts the second upload.
  await ready(page, `${profile}?tab=setup`);
  await expect(row(page, "Upload a valid ID card").getByText("Waiting for review")).toBeVisible();
  await expect(
    row(page, "Upload a valid ID card").getByRole("link", { name: "View the uploaded document" }),
  ).toBeVisible();
  await row(page, "Upload a valid ID card").getByRole("button", { name: "Ask again" }).click();
  await page.getByLabel("Note for the staff member").fill("The photo is blurry.");
  await page.getByRole("dialog").getByRole("button", { name: "Send back" }).click();
  await expectToast(page, "Item reopened.");

  await ready(staffPage, `/w/${slug}/me?tab=setup`);
  await expect(staffPage.getByText("The photo is blurry.")).toBeVisible();
  await uploadId();

  await ready(page, `${profile}?tab=setup`);
  await row(page, "Upload a valid ID card").getByRole("button", { name: "Accept" }).click();
  await expectToast(page, "Marked as done.");

  // Finish the rest: manager tasks done; the others aren't needed for this person.
  for (const title of ["Show them the till", "Give them their uniform"]) {
    await row(page, title).getByRole("button", { name: "Mark as done" }).click();
    await expectToast(page, "Marked as done.");
  }
  for (const title of [
    "Upload your guarantor form",
    "Sign your employment contract",
    "Read and confirm your job description",
  ]) {
    await row(page, title).getByRole("button", { name: "Not needed" }).click();
    await expectToast(page, "Marked as not needed.");
  }
  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Completed", { exact: true })).toBeVisible();

  // It shows on the setups list and in their history.
  await ready(page, `/w/${slug}/new-staff?show=completed`);
  await expect(page.getByText("Tunde Shop")).toBeVisible();
  await capture(page, "setups-list");
  issues.push(...(await languageIssues(page)));
  await ready(page, `${profile}?tab=history`);
  await expect(page.getByText(/New staff setup completed: Shop and sales staff/)).toBeVisible();

  expect(issues).toEqual([]);
});
