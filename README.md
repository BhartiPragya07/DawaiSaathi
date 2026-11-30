# Dawai Saathi

A voice-first medicine companion for older Indians. The elder uses it only by speaking: it reminds them at dose time, answers "which medicine now?", and tells family when a dose is missed, a strip is running low, or a doctor visit is coming up. A family member (or doctor) sets it up and watches a small dashboard.

Built for the Scaler x Wispr "India Runs on Voice" hackathon, Round 2.

**Status:** slices 1 to 7 are built (setup, prescription, confirm, elder screen, reminders, running low and appointments, family dashboard), plus safety rules and demo controls. Not built: real phone calls (keypad phones), Sarvam voice, languages other than Hindi and English, and reading a prescription from a photo.

## What it does

1. **Setup** (family or doctor): languages, the elder's details, family contacts (alerts by message, call or both), dose times and heads-up reminders (30 / 15 / 5 minutes before, or a custom number of minutes or hours).
2. **Add a prescription**: type it in (or load the sample) and it fills an editable medicine form, shown as a form, a four-block timetable or a table. Anything uncertain is marked "Please check".
3. **Confirm**: the app reads the timetable aloud to whoever added it, in their own voice language. Nothing goes live until they tap or say "confirm". Until then it stays pending and the old schedule keeps running.
4. **Elder screen** (the home screen): opens straight into listening. One big circle (green listening, blue speaking, grey thinking) and large captions. Ask "Which medicine now?", "How many left?", "When is my doctor visit?", or say "I have taken it". Answers come only from the confirmed schedule.
5. **Reminders**: a heads-up before each dose, then at dose time the app speaks first ("Have you had lunch?" for after-meal doses). Saying "taken" logs the dose and lowers the tablet count. No answer after two tries marks it Missed and alerts family.
6. **Running low and appointments**: at 3 days or fewer of tablets left, the elder is told and a refill alert goes to family. Doctor visits are reminded the day before and on the morning of the visit.
7. **Family dashboard**: tap the small **×** on the elder screen and enter the PIN. Tabs: Today, Medicines, Appointments, Alerts, Settings. Tablets left turn red at 3 days or fewer; "Refill ordered" stops refill alerts.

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

## Safety

The app never gives medical advice. Questions about dizziness, side effects or changing a dose get "Please ask your doctor". Chest pain, breathlessness or fainting get "Call a doctor or 112 now" with a big Call 112 button. Both add a family alert straight away.

## Demo controls

A faint ⚙ next to the × on the elder screen opens two controls: **Trigger reminder now** (plays the dose reminder for the current or next time, whatever the clock says) and **Reset all data**.

## Dashboard PIN

**1234**

## Languages

Only **Hindi and English** are built and tested so far, for both screen language and voice language. Other Indian languages are shown in the picker as "Coming soon" and cannot be selected yet.

## Trying it out

- In setup, tap **Fill sample** (Ramesh Sharma, 68, Hindi). In the dashboard's Medicines tab, add a prescription and tap **Load sample**, then confirm it. In Appointments, tap **Load sample** for Dr. Mehta tomorrow at 11 AM.
- Use Chrome. Allow the microphone, and tap the circle once so the browser lets the app speak.
- To pretend it is another time, add `?at=HH:MM` to the address, and `&day=1` for tomorrow. For example:
  - http://localhost:3000/?at=07:45 (heads-up before the 8 AM dose)
  - http://localhost:3000/?at=08:00 (dose reminder: "Have you had breakfast?")
  - http://localhost:3000/?at=07:00&day=1 (morning of the doctor visit)

## Notes

- Voice uses the browser's built-in speech, which works best in Chrome and needs internet.
- On a phone, the microphone only works over HTTPS (or on `localhost`).
- Reminders only play while the app is open on the phone (for example installed to the home screen and left open).
- Data is saved only in the browser on that device (no accounts, no database).
- Family alerts are simulated: they are listed in the dashboard's Alerts tab; no real message or call is sent.
- `SARVAM_API_KEY` (see `.env.example`) is optional and not used yet. Without it the app shows a small "Sarvam key not set, using basic voice" note.
- It can be installed to the home screen ("Add to Home screen" / "Install app") and opens full-screen.
