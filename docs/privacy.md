# Privacy

The ISGL app has **no analytics and no tracking**. Prayer times, the calendar and reminders need no account. You sign in only if you ask for a key fob, visitor access or a space.

## What stays on the device

- Your settings: appearance, reminder choices, Duha offset, night convention, Hijri adjustment.
- A saved copy of the published prayer schedule, so the app works offline.

These live in the app's local storage and are removed when the app is uninstalled. If you sign in, your sign-in is also kept on the device until you sign out. Key fob details, door PINs and the requests you send are never saved on the device.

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

**Who can see it:** you see your own requests. ISGL's key fob managers see all requests. If you are a manager, the other managers see your name and email. The database itself is closed to everyone, and ISGL's server checks who is asking each time. ISGL may email you when a request changes. Those emails are sent through ISGL's Gmail mailbox, which keeps a copy of what it sends.

**Signing in with an emailed code:** visitors without a Google account can sign in with a code we send to their email address. ISGL's Google Firebase account then holds a sign-in made from a scrambled form of that address. The code itself is kept only scrambled, works for 10 minutes and is deleted after use. To stop misuse we count codes per address and network, also scrambled, for up to two days. This sign-in is separate from a Google account with the same address: neither shows or deletes what belongs to the other's key fobs and visits.

**Deleting your account:** open Services and choose "Delete my account". This removes your sign-in and your name, email, phone number, gender and notes from your requests, including the ones described in the next section. Three things stay:

- If you still hold a fob, its record stays until the fob is returned or closed, because it opens the door. Your details are then removed.
- The history stays, without your name. A note written by a manager stays as written.
- The number of same-day visits, and whether visitor access was stopped, are kept under a scrambled form of your email address, so that deleting an account doesn't reset them.

The Community Portal keeps its own copy of requests made there. To have that removed, or to ask for any deletion without the app, contact the office.

## Maintenance reports, spaces, volunteering and feedback

Also optional. Only asking for a space, a reimbursement or an announcement needs a sign-in, with Google or an emailed code.

**What is stored**, in ISGL's Firebase project:

- what you write and choose in the form, with your name and, if you give them, your email address and phone number
- the photo, if you add one to a maintenance report or a reimbursement. The place and time your phone saved in it are removed first.
- a history of what happened to the request. It names the manager who acted but not you.

**Feedback is anonymous** unless you turn on "Share my name". Without it, nothing stored with the feedback says who sent it, even if you are signed in. ISGL then can't reply.

**Who can see it:** the managers of that area, for example maintenance managers for a repair. If you were signed in and it isn't anonymous, you can see it too. If you agree when you ask for an event, ISGL may announce the event once it is approved.

**To stop spam**, the server counts how many requests come from one network or account. It stores a scrambled form that changes every day, never the address itself, and deletes old counts as new requests arrive. As with any request, Google's servers see your device's IP address.

**Nikah, Janazah, temporary housing, reimbursements, announcements and the email list.** We keep what you answer, and only the managers ISGL has chosen for that kind of request can read it. Emails about it never repeat your answers. Please don't send IDs, marriage licenses, or bank or card numbers in these forms. Once a request is finished, a manager can remove your name, contact details, answers and photo, and any notes about it. To ask for that, contact the office.

**Public events.** If you allow an event to be announced and it is approved, everyone can see its name, your group, the place, the day and the time in the Calendar and on the screen in the building. Your own name and contact details are never shown. Cancelling the event takes it down.

**Lists ISGL's managers keep.** Managers can keep lists of vehicles allowed to park (plate, name, room and dates), parking violations (plate, place, time and what was wrong), who stays in which room and when, and repairs. Only managers of parking, housing or maintenance can see their own list. These are ISGL's records and aren't linked to your account, so deleting your account doesn't change them. To ask what they hold about you, or to have it removed, contact the office. Records from the Community Portal's lists are copied here. A removed record is deleted from the app for good; the portal keeps its own until ISGL removes it there.

**Deleting your account** also clears these requests, photos and managers' notes about them, and cancels spaces you have coming up. Requests you sent signed out are cleared too if they used the same email address. Anonymous feedback stays, because nothing links it to you. To have anything else removed, contact the office.

## Team page

ISGL can choose to show a page with the names, roles and, optionally, email addresses of the people who serve it. It is off until a lead turns it on. Anyone can see what is on it. A lead can remove a person at any time, and no copy of their details is kept in the app's history. A device that is offline may show the page as it last saw it.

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
