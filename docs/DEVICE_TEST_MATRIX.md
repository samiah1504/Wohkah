# Device test matrix: attendance (Phase 4)

Clocking in depends on the browser's location and camera support, so it is checked on the devices
staff actually use. **Automated** rows run in CI on every dispatch; **manual** rows must be done on
real devices before attendance is offered to customers. Nothing below the automated line has been
done yet.

## Automated (CI)

| Browser | How | What it covers |
|---|---|---|
| Chromium, Pixel 7 emulation | `tests/e2e/attendance.spec.ts`, Playwright geolocation | Location notice, refused away from the shop with the distance, clock in at the shop, clock out, history; corrections, roster, My shifts |
| Chromium, desktop | Same file (owner screens) | Work location with map point, who's at work today, record by hand, settings, corrections, roster |

Emulation does not test real GPS, permission prompts, the camera or a slow network.

## Manual (real devices)

Mark each cell with the date and tester. Use a business with one approved work location set by
standing at the place ("Use my current location") with a 100 m radius.

| Check | Android Chrome (recent, mid-range phone) | iOS Safari (iOS 17+) | Desktop Chrome / Edge |
|---|---|---|---|
| Location prompt appears on first Clock in, and "Allow" works | | | |
| "Block" shows: "Location access is blocked. Allow location for this site…" | | | |
| Clock in inside the location (outdoors) | | | |
| Clock in indoors: accepted, or refused as not accurate enough with the reading | | | |
| Refused 300 m+ away, with the distance shown | | | |
| Clock out; history shows both times | | | |
| Start and end a break (Starter) | | | |
| Photo on (Settings → Attendance): front camera opens, photo uploads, manager can open it | | | |
| Slow 3G (DevTools or a weak signal): clear message, retry counts once | | | |
| Phone locked or app switched mid clock-in: no double record | | | |
| "Use my current location" when adding a work location | | | |
| Text is readable at the largest system font size | | | |

Known platform notes to check:

- iOS Safari asks for location per site and may remember "Allow once" only for the session.
- Location needs HTTPS (production and preview are HTTPS; `localhost` is allowed for development).
- Desktop computers without GPS often report accuracy of 1 km or more and are refused; this is
  expected and the message says how to fix it.
