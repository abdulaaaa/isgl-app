# Privacy

The ISGL app has **no accounts, no analytics and no tracking**.

## What stays on the device

- Your settings: appearance, reminder choices, Duha offset, night convention, Hijri adjustment.
- A saved copy of the published prayer schedule, so the app works offline.

These live in the app's local storage and are removed when the app is uninstalled.

## Network requests

The app only reads ISGL's published schedule from Firebase (Cloud Firestore). The request carries no personal data. As with any network request, Google's servers see the device's IP address. When the app opens, it also asks ISGL's own Firebase site to check for new khateeb names; that request carries no personal data either.

The app also fetches the current weather from Open-Meteo (open-meteo.com) for the masjid's fixed coordinates only, to draw rain, snow and clouds in the sky. The request carries no personal data and uses no key. As with any request, Open-Meteo sees the device's IP address.

The Calendar tab fetches the Purdue Muslim Student Association's public events from BoilerLink (boilerlink.purdue.edu), asking only for MSA events in the month on screen. The request carries no personal data and needs no login. As with any request, BoilerLink sees the device's IP address. In the web version, the request goes to the app's own site (Firebase), which asks BoilerLink on your behalf, so BoilerLink does not see your IP address.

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
