# Dawai Saathi

A voice-first medicine companion for older Indians. The elder uses it only by speaking: it reminds them at dose time, answers "which medicine now?", and tells family when a refill or doctor visit is due. A family member (or doctor) sets it up and watches a small dashboard.

Built for the Scaler x Wispr "India Runs on Voice" hackathon, Round 2.

**Status:** work in progress. Slice 1 (setup: languages, elder details, family contacts) is built. The prescription, reminders, elder voice screen and dashboard are still being built.

## Languages

Only **Hindi and English** are built and tested so far, for both screen language and voice language. Other Indian languages are shown in the picker as "Coming soon" and cannot be selected yet.

## Run with Docker

```bash
docker compose up --build
```

Then open http://localhost:3000. No `.env` file or secret keys are needed.

## Run locally with Node

Needs Node.js 18 or newer. There is nothing to install.

```bash
node server.js
```

Then open http://localhost:3000. To use a different port: `PORT=8080 node server.js`.

## Dashboard PIN

The family dashboard will be opened with PIN **1234** (the dashboard itself is a later slice).

## Optional settings

Copy `.env.example` to `.env` only if you want to set these:

- `SARVAM_API_KEY`: for better Indian-language speech later. It is not used yet. Without it the app shows a small "Sarvam key not set, using basic voice" note and uses the browser's built-in voice.

## Notes

- Voice uses the browser's built-in speech, which works best in Chrome and needs internet.
- On a phone, the microphone only works over HTTPS (or on `localhost`).
- Data is saved only in the browser on that device (no accounts, no database).
- It can be installed to the home screen ("Add to Home screen" / "Install app") and opens full-screen.
