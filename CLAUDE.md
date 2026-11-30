# Dawai Saathi: project brief

## What this is
A voice-first medicine companion for older Indians (45+, mostly 60 to 80). The elder uses it ONLY by speaking. A family member (or doctor) sets it up and watches a dashboard. Built for the Scaler x Wispr "India Runs on Voice" hackathon, Round 2.

Round 2 problem statement (paste here): 
Dawai Saathi: a voice-first medicine companion for older Indians
1. The problem:
Parents and grandparents whose children live away often don't know which medicine to take or when, and nobody is nearby to ask. They forget doses, mix up tablets, miss appointments and follow-ups, and find out a strip is empty only when they need it.

2. Who has it, where and how often:
Adults aged 45 and above , & those on long-term medicines for sugar, BP or the heart. These conditions typically begin around 45 in India and the number of tablets grow with age, so the need is greatest after 60.

My own parents are in this group. When one falls sick, I get a call asking which tablet to take, and I answer from memory and hope I'm right. Even at home, I'm the one reminding them about medicines and appointments.

It hurts at every dose, and again at every refill and follow-up. (A 2026 Gujarat study found forgetting was the most common reason older adults missed doses)

3. The voice-first product:

Setup (by the caregiver,family or doctor):

1.Pick a language: English, Hindi or a regional language such as Tamil, Bengali or Marathi. The app listens and replies in it.
2.Upload a prescription manually or photo. The app reads the schedule aloud and goes live only after confirmation.

Two kinds of phone-
Smartphone: the elder opens the app and it starts listening at once, with no dashboard. A cross at the top opens the dashboard for family.
Basic keypad phone: no app needed. The app calls at&around(reminders) the scheduled time, and they pick up and speak, or call the number themselves.

Two ways a conversation starts:

App speaks first: at&around(reminders) dose time, "Time for your tablet. Have you had lunch?" and it continues from the reply.
Elder speaks first: "Which medicine now?", "How many are left?", "I took it." If they forget to say so, the app asks again.

Family alerts, by message or phone call:
-A refill is needed or a medicine is about to finish.
-An appointment or follow-up is coming up. The elder is reminded by voice too.

Safety: it reads back only the confirmed prescription. For side effects or dose changes, it says to ask the doctor.

4. Why voice comes first
1.No screen needed: Only 22% of older people owned a smartphone and 60% had never used one (HelpAge India, 2023). Typing and menus lock them out. 
2.Mother tongue flexibility: Speaking in their own language is far easier than reading English text.
3.It's the question they already ask. "Which tablet now?" is what they ask their children today, so the app takes over that phone call.
4.Hands and eyes are busy: Cooking, eating, or without glasses.
5.It speaks first: A spoken prompt is harder to miss than a silent notification.
6.It works on any phone. An app on a smartphone, a plain call on a keypad phone.
7.The elder only speaks so decreases complexity. Only the family ever sees a screen.

1. Who benefits:
Two groups -
 First, older Indians on several long-term medicines. India had 103 million people aged 60+ in 2011, projected to reach 319 million by 2050. About a third (32.1%) of older people have multimorbidity, so by my rough arithmetic over 3 crore people are juggling multiple medicines. (This is an upper bound: no actual data on how many elders live apart from their children.)
Second, their families: an adult child, like me, who today acts as the on-call pharmacist/reminder by phone. 
My first pilot would cover 50 elders and their families, about 100 people. 

2. What changes:
Today, the elder relies on memory and a drawer of strips. They call their child to ask which tablet to take, notice a refill is needed only when the strip is empty, and miss appointments unless someone reminds them.

With Dawai Saathi, the elder gets a spoken prompt (or a phone call on a basic phone) at dose time, in their own language, and can simply ask "which medicine now?". 
Saying "taken" logs the dose. 
Refills are flagged about 3 days before the last tablet, and the family gets a message or call. Appointments are reminded to both. The child stops being the human reminder, can help ensure and steps in only when something needs action.

## Hard rules (the build fails if any of these break)
- Starts with ONE command: `docker compose up --build`
- Shows the real app on port 3000 (never a default server page)
- Needs NO secret keys and NO `.env` file to start
- Include these files: `docker-compose.yml`, `Dockerfile`, `.env.example` (placeholder values only), `.gitignore` (must ignore `.env`), and a short `README.md` with run steps
- Own code, 300+ lines, written during the hackathon
- Public GitHub repo. Must also work as a live link on a phone over HTTPS (the mic needs HTTPS)
- Docker is NOT installed on this computer. Write the Docker files, but run and test the app locally with Node. I will test the Docker start separately in a GitHub Codespace.

## Stack
- Plain HTML, CSS and JavaScript in a `public/` folder, served by a tiny Node server with NO dependencies to install.
- No database, no build step. Save data in the browser (localStorage).
- Add a web app manifest and icons so it installs to the home screen and opens full-screen.

## Mobile-first
- Design for a phone screen (about 390px wide) first. Large touch targets, text 24px or bigger on the elder screen.
- On wide screens, center the app in a phone-width column (max about 430px) with a plain background around it.
- Test in Chrome's phone view.

## Voice
- Default: the browser's built-in speech recognition and speech output. Works best in Chrome and needs internet.
- Every person picks a screen language (what they read) and a voice language (what the app speaks and understands). They can differ and be changed anytime.
- If the device has no voice for a language, show captions and speak with a Hindi or English voice.
- Medicine names stay exactly as prescribed.

## Language staging
- For now, only Hindi and English are built and tested, for both screen language and voice language.
- The language picker also lists Bengali, Marathi, Tamil, Telugu, Kannada, Malayalam, Gujarati, Punjabi and Odia, greyed out and labelled "Coming soon". They cannot be selected yet.
- Structure the code so more languages can be added later without rewriting anything: keep all text in one translation file keyed by language, and route all speech through one voice module with swappable engines.
- Sarvam AI and extra languages are LATER work (optional slice 8). Do not build them or add any Sarvam code until slices 1 to 7 work and I ask for it.
- Never claim in the app or the README that other languages work.

## The story (build these 7 slices in order; each must work before the next)
1. Setup: pick languages, enter the elder's details and family contacts (name, phone, alert by message, call or both).
2. Add a prescription: type it in, or load the sample. It fills a medicine form with these fields: name, strength, form, amount per dose, time of day (morning/afternoon/evening/night), food (before/after/with meal/any time), days or ongoing, tablets left, notes. All fields editable, rows can be added or deleted. Show it as a timetable (four time blocks) or a table. Uncertain fields are highlighted "please check".
3. Confirm: the app reads the schedule aloud to whoever added it. They must say or tap "confirm" before it goes live. Until then it stays "pending" and the old schedule keeps running. The elder is also offered the read-aloud for every new schedule, can ask for it any time ("read my medicines"), and can say "this is wrong" to alert family. Every later edit is logged and notifies family.
4. Elder screen (the home screen): opens straight into listening, no menus. One big circle (green listening, blue speaking, grey thinking) with large captions. Elder can ask "which medicine now?", "how many left?", "when is my doctor visit?". It answers ONLY from the confirmed schedule.
5. Reminder: at dose time the app speaks first ("Have you had lunch?" for after-meal doses). Saying "taken" marks the dose done and reduces the tablet count. No answer after two tries marks it Missed and alerts family.
6. Running low and appointments: at 3 days or fewer left, tell the elder and log a refill alert to the family (message, call or both as chosen). Appointment reminders work the same way, the day before and the morning of.
7. Dashboard: a small "×" opens it (PIN 1234). Tabs: Today, Medicines, Appointments, Alerts, Settings. Tablets left turn red at 3 days or fewer. A "Refill ordered" button stops refill alerts.

## When things go wrong
- Silence: wait 7 seconds, repeat once shorter, retry in 10 minutes up to 3 times, then alert family
- Unclear or noisy speech: never guess; ask again; after the 2nd failure speak slower and ask only yes/no; after the 3rd alert family
- Mixed languages: accept them; reply in the person's voice language
- Misheard medicine name: match only against this elder's own list; confirm one match, otherwise read the names and ask "Which one?"
- Unsure "taken": confirm before logging
- Double dose within 4 hours: warn "Already taken, don't repeat" and alert family
- Medical questions (dizziness, changing a dose): never advise; say "Please ask your doctor" and tell family. Chest pain, breathlessness or fainting: say "Call a doctor or 112 now" and alert family
- No mic or no speech support: show big Yes and No buttons and read prompts aloud
- No internet: use the saved schedule and queue alerts

## Cut list (do NOT build)
Real phone calls, real pharmacy ordering, logins and accounts, languages beyond Hindi and English, Sarvam AI (see Language staging), prescription photo reading (only if time is left). Show the phone-call route as a simulated "incoming call" screen only. Alerts for family appear in the dashboard Alerts log.

## Demo controls
A hidden gear icon: trigger a reminder now, jump the clock to 8 AM / 2 PM / 9 PM, switch language, simulate noise, simulate a phone call, reset all data.

## Sample data
Ramesh Sharma, 68, speaks Hindi. Metformin 500mg morning and night after meals (40 left). Amlodipine 5mg morning after meal (20 left). Azithromycin 500mg afternoon after meal, 5 days (3 left). Atorvastatin 10mg night (25 left). Appointment: Dr. Mehta, cardiology follow-up, tomorrow 11 AM. Family contact: Priya (daughter), alerts by message and call.

## How to work
- Plan first, no code. Then build ONE slice at a time.
- After each slice: run it locally, test it, tell me exactly how to test it by hand, then commit to git.
- Change only the files needed. No big rewrites. Keep this file's rules in mind on every change.
- If something is unclear, ask me one short question instead of guessing.

## Docker checkpoint
When all 7 slices work locally and the Docker files exist, tell me: "DOCKER CHECKPOINT: push everything to GitHub, then test in a Codespace." Do not try to run Docker on this computer.