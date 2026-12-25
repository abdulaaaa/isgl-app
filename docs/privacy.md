# Privacy

The ISGL app has **no analytics and no tracking**. Prayer times, the calendar and reminders need no account. You sign in only if you ask for a key fob or visitor access.

## What stays on the device

- Your settings: appearance, reminder choices, Duha offset, night convention, Hijri adjustment.
- A saved copy of the published prayer schedule, so the app works offline.

These live in the app's local storage and are removed when the app is uninstalled. If you sign in, your sign-in is also kept on the device until you sign out. Key fob details and door PINs are never saved on the device.

## Network requests

For prayer times, the app only reads ISGL's published schedule from Firebase (Cloud Firestore). The request carries no personal data. As with any network request, Google's servers see the device's IP address. When the app opens, it also asks ISGL's own Firebase site to check for new khateeb names; that request carries no personal data either.

The app also fetches the current weather from Open-Meteo (open-meteo.com) for the masjid's fixed coordinates only, to draw rain, snow and clouds in the sky. The request carries no personal data and uses no key. As with any request, Open-Meteo sees the device's IP address.

The Calendar tab fetches the Purdue Muslim Student Association's public events from BoilerLink (boilerlink.purdue.edu), asking only for MSA events in the month on screen. The request carries no personal data and needs no login. As with any request, BoilerLink sees the device's IP address. In the web version, the request goes to the app's own site (Firebase), which asks BoilerLink on your behalf, so BoilerLink does not see your IP address.

## Key fobs and visitor access

This part is optional. You sign in with Google, which gives ISGL your name, email address and an account ID. ISGL never sees your Google password.

**What is stored**, in ISGL's Firebase project:

- what you enter in a request: name, phone number, gender (for a key fob), reason, note, and for a visit the dates, number of people and purpose
- your email address
- the fob number you hold, when it was handed over and when it ends
- a history of each request (approved, handed over, reported lost and so on). It names the manager who acted but not the member. Managers can add notes to it.

If you asked for a fob or a visit in the ISGL Community Portal, the app brings over those key fob records.

**Who can see it:** you see your own requests. ISGL's key fob managers see all requests. If you are a manager, the other managers see your name and email. The database itself is closed to everyone, and ISGL's server checks who is asking each time. ISGL may email you when a request changes.

**Deleting your account:** open Access and choose "Delete my account". This removes your sign-in and your name, email, phone number, gender and notes from your requests. Three things stay:

- If you still hold a fob, its record stays until the fob is returned or closed, because it opens the door. Your details are then removed.
- The history stays, without your name. A note written by a manager stays as written.
- The number of same-day visits, and whether visitor access was stopped, are kept under a scrambled form of your email address, so that deleting an account doesn't reset them.

The Community Portal keeps its own copy of requests made there. To have that removed, or to ask for any deletion without the app, contact the office.

## Location

The app does **not** use your location. Sun, moon and calculated times are computed for the masjid's fixed coordinates.

## Notifications

Prayer reminders are scheduled locally on the device. There are no push servers and no device tokens are collected. To notice when ISGL revises an upcoming time, the app keeps the Iqamah and Jumu'ah times it last saw on the device.

## Calendar subscription

If you choose **Add to your calendar**, your calendar app (Google, Apple, Outlook or another) fetches the prayer-times feed from ISGL's Firebase site every few hours. The link holds only the options you picked (which prayers, Iqamah or Athan, how early and how long). It carries no personal data. The calendar provider's servers, not your device, make those requests, so ISGL's site sees the provider's address, not yours.

## Backend secrets

The Masjidal API key is stored only in Google Secret Manager and used by ISGL's Cloud Function. It is never included in the app or this repository.

## Contact

Questions about the app or this policy: [admin@masjidisgl.org](mailto:admin@masjidisgl.org), (765) 233-2878.
