/**
 * Phase 4: clock in and out, end to end. The owner sets an approved work
 * location; a staff member on a phone accepts the location notice, is refused
 * away from the shop, clocks in at the shop and out again; the owner sees it on
 * "Who's at work today" and records a day by hand for someone without a phone.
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

const SHOP = { latitude: 6.6018, longitude: 3.3515 };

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

test("a staff member clocks in only at the work location, and the owner sees it", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const issues: string[] = [];
  const owner = await createConfirmedUser("Clock Owner");
  const person = await createConfirmedUser("Bola Clock");
  const slug = await createWorkspaceAs(owner.email, "Bola Bakery Ltd");
  const page = await newSession(browser);
  await login(page, owner.email);

  // The approved work location, with its map point.
  await ready(page, `/w/${slug}/settings/work-locations`);
  await page.getByRole("button", { name: "Add work location" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Ikeja shop");
  await dialog.getByLabel("Latitude").fill(String(SHOP.latitude));
  await dialog.getByLabel("Longitude").fill(String(SHOP.longitude));
  await dialog.getByLabel("Distance allowed (metres)").fill("100");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expectToast(page, "Work location saved.");
  await expect(page.getByRole("cell", { name: "Within 100 m" })).toBeVisible();

  // Two staff: one invited to the staff portal, one without a phone.
  for (const [first, last] of [
    ["Tunde", "Nophone"],
    ["Bola", "Clock"],
  ]) {
    await ready(page, `/w/${slug}/staff/new`);
    await page.getByLabel("First name").fill(first!);
    await page.getByLabel("Last name").fill(last!);
    if (first === "Bola") await page.getByLabel("Email address").fill(person.email);
    await page.getByRole("button", { name: "Add staff member" }).click();
    await expect(page.getByText(`${first} ${last} has been added.`)).toBeVisible();
  }
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Invite to staff portal" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Send invitation" }).click();
  await expect(page.getByText(`Invitation sent to ${person.email}.`)).toBeVisible();
  const invite = await latestEmailLink(person.email, "/invite/");

  // Away from the shop, about 1.1 km north.
  const phone = await newSession(browser, {
    ...devices["Pixel 7"],
    geolocation: { latitude: SHOP.latitude + 0.01, longitude: SHOP.longitude, accuracy: 15 },
    permissions: ["geolocation"],
  });
  await login(phone, person.email);
  await phone.goto(new URL(invite).pathname);
  await phone.getByRole("button", { name: /Accept and join/ }).click();
  await phone.waitForURL(new RegExp(`/w/${slug}$`));

  await ready(phone, `/w/${slug}/attendance/clock`);
  await expect(
    phone.getByRole("heading", { name: "Before you clock in: how your location is used" }),
  ).toBeVisible();
  await capture(phone, "attendance-notice");
  issues.push(...(await languageIssues(phone)));
  await phone.getByRole("button", { name: "I understand, continue" }).click();

  await phone.getByRole("button", { name: "Clock in" }).click();
  await expect(phone.getByText(/You're not at an approved work location\./)).toBeVisible();
  await expect(phone.getByText(/from Ikeja shop\. Move closer and try again/)).toBeVisible();
  await expect(
    phone.getByText("Your location is only checked when you clock in or out."),
  ).toBeVisible();
  await capture(phone, "attendance-refused");

  // At the shop.
  await phone.context().setGeolocation({ ...SHOP, accuracy: 12 });
  await phone.getByRole("button", { name: "Clock in" }).click();
  try {
    await expect(phone.getByText(/Clocked in at \d\d:\d\d, Ikeja shop\./)).toBeVisible();
  } catch (e) {
    // Temporary diagnostic: show what the phone sees.
    console.log("CLOCK-DIAG", await phone.getByRole("main").innerText());
    throw e;
  }
  await expect(phone.getByRole("button", { name: "Clock out" })).toBeVisible();
  await capture(phone, "attendance-clocked-in");
  issues.push(...(await languageIssues(phone)));

  // The owner sees who's at work, then records Tunde's day by hand.
  await ready(page, `/w/${slug}/attendance/today`);
  const main = page.getByRole("main");
  const bola = main.getByRole("row").filter({ hasText: "Bola Clock" });
  await expect(bola.getByText("At work")).toBeVisible();
  await expect(bola.getByText("Ikeja shop")).toBeVisible();
  const tunde = main.getByRole("row").filter({ hasText: "Tunde Nophone" });
  await expect(tunde.getByText("Not clocked in")).toBeVisible();
  await tunde.getByRole("button", { name: "Record by hand" }).click();
  const manual = page.getByRole("dialog");
  await manual.getByLabel("Clock in").fill("00:00");
  await manual.getByLabel("Clock out").fill("00:01");
  await manual.getByLabel("Reason").fill("Phone broken, confirmed at the shop");
  await manual.getByRole("button", { name: "Record" }).click();
  await expectToast(page, "Attendance recorded.");
  await expect(tunde.getByText("Recorded by hand")).toBeVisible();
  await capture(page, "attendance-today");
  issues.push(...(await languageIssues(page)));

  // Clock out, then see the history.
  await phone.getByRole("button", { name: "Clock out" }).click();
  await expect(phone.getByText(/Clocked out at \d\d:\d\d, Ikeja shop\./)).toBeVisible();
  await expect(phone.getByText("You're done for today.", { exact: false })).toBeVisible();
  await ready(phone, `/w/${slug}/attendance/history`);
  await expect(phone.getByText("Days worked")).toBeVisible();
  await expect(phone.getByRole("main").getByText("Clocked out")).toBeVisible();
  await capture(phone, "attendance-history");
  issues.push(...(await languageIssues(phone)));

  // Settings: the photo switch.
  await ready(page, `/w/${slug}/settings/attendance`);
  await page.getByLabel(/Ask for a photo when staff clock in and out/).check();
  await page.getByRole("button", { name: "Save settings" }).click();
  await expectToast(page, "Attendance settings saved.");

  expect(issues).toEqual([]);
});

test("Starter: a staff member asks for a correction, the owner approves it and sets a shift", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const issues: string[] = [];
  const owner = await createConfirmedUser("Roster Owner");
  const person = await createConfirmedUser("Kemi Roster");
  const slug = await createWorkspaceAs(owner.email, "Kemi Kitchen Ltd");
  await setPlanFor(slug, "starter");
  const page = await newSession(browser);
  await login(page, owner.email);

  await ready(page, `/w/${slug}/staff/new`);
  await page.getByLabel("First name").fill("Kemi");
  await page.getByLabel("Last name").fill("Roster");
  await page.getByLabel("Email address").fill(person.email);
  await page.getByRole("button", { name: "Add staff member" }).click();
  await expect(page.getByText("Kemi Roster has been added.")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Invite to staff portal" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Send invitation" }).click();
  await expect(page.getByText(`Invitation sent to ${person.email}.`)).toBeVisible();
  const invite = await latestEmailLink(person.email, "/invite/");
  const phone = await newSession(browser, { ...devices["Pixel 7"] });
  await login(phone, person.email);
  await phone.goto(new URL(invite).pathname);
  await phone.getByRole("button", { name: /Accept and join/ }).click();
  await phone.waitForURL(new RegExp(`/w/${slug}$`));

  // The staff member forgot to clock in today.
  await ready(phone, `/w/${slug}/attendance/history`);
  await phone.getByRole("button", { name: "Ask for a correction" }).click();
  const ask = phone.getByRole("dialog");
  await ask.getByLabel("Clock in").fill("00:00");
  await ask.getByLabel("Clock out").fill("00:01");
  await ask.getByLabel("What happened").fill("My phone died before I could clock in");
  await ask.getByRole("button", { name: "Send to my manager" }).click();
  await expectToast(phone, "Correction sent to your manager.");
  await expect(phone.getByText("Waiting for a manager")).toBeVisible();
  issues.push(...(await languageIssues(phone)));

  await ready(page, `/w/${slug}/attendance/corrections`);
  const request = page.getByRole("listitem").filter({ hasText: "Kemi Roster" });
  await expect(request.getByText("My phone died before I could clock in")).toBeVisible();
  await capture(page, "attendance-corrections");
  issues.push(...(await languageIssues(page)));
  await request.getByRole("button", { name: "Approve" }).click();
  await expectToast(page, "Correction approved. The record is updated.");

  await ready(phone, `/w/${slug}/attendance/history`);
  await expect(phone.getByRole("main").getByText("Corrected").first()).toBeVisible();

  // The owner puts a shift on the roster for Sunday this week.
  await ready(page, `/w/${slug}/attendance/schedules`);
  issues.push(...(await languageIssues(page)));
  await page.getByRole("button", { name: /^Shift for Kemi Roster on Sunday/ }).click();
  const shift = page.getByRole("dialog");
  await shift.getByLabel("Starts").fill("09:00");
  await shift.getByLabel("Ends").fill("13:00");
  await shift.getByRole("button", { name: "Save shift" }).click();
  await expectToast(page, "Shift saved.");
  await expect(page.getByRole("main").getByText("09:00–13:00")).toBeVisible();
  await capture(page, "attendance-schedules");

  await ready(phone, `/w/${slug}/attendance/shifts`);
  await expect(phone.getByText("09:00–13:00")).toBeVisible();
  await capture(phone, "attendance-shifts");
  issues.push(...(await languageIssues(phone)));

  // Growth: the report across dates.
  await setPlanFor(slug, "growth");
  await ready(page, `/w/${slug}/attendance/reports`);
  await expect(page.getByRole("heading", { name: "Attendance reports" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Kemi Roster" })).toBeVisible();
  await capture(page, "attendance-reports");
  issues.push(...(await languageIssues(page)));

  expect(issues).toEqual([]);
});
