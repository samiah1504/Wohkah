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
  await expect(phone.getByText(/Clocked in at \d\d:\d\d, Ikeja shop\./)).toBeVisible();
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
