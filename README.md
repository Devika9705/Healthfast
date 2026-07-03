# Healthfast

**Care that moves as fast as you need it.**

Healthfast is a full-stack healthcare appointment and follow-up management platform built on the MERN stack. It gives patients, doctors, and clinic admins separate portals to book visits, share symptoms ahead of time, manage doctor availability, and keep a patient-friendly record of every visit.

---

## Overview

A clinic needs more than a basic booking form. Patients want to share symptoms in advance and get reminders, doctors want a quick summary before each visit, and both sides expect timely confirmations. Healthfast handles the full loop:

- Admins create and manage doctor profiles (specialisation, working hours, slot duration) and mark leave days
- Patients search doctors, check live slot availability, and book appointments — with a symptom form that generates a structured pre-visit summary for the doctor
- Doctors review upcoming visits with that pre-visit context, then submit post-visit notes and a prescription, which generates a patient-friendly summary with a medication schedule and follow-up steps
- The booking system is concurrency-safe: two patients clicking the same slot at the same time can never both succeed
- Leave management automatically detects appointments affected by a doctor's leave window

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React (Vite) + TypeScript + Tailwind CSS |
| Backend | Node.js + Express |
| Database | MongoDB + Mongoose |
| Auth | JWT (role-based: patient / doctor / admin) |
| Calendar | Google Calendar API (OAuth 2.0) |

---

## Portals

### Patient Portal
- Register and log in
- Search doctors by specialisation
- View live slot availability for a chosen date (accounts for working hours, existing bookings, and leave days)
- Describe symptoms and get a structured pre-visit summary (urgency level, chief complaint, suggested questions)
- Book, reschedule, and cancel appointments
- Connect Google Calendar to sync appointments automatically

### Doctor Portal
- View upcoming appointments with the patient's pre-visit summary attached
- Submit post-visit notes and prescription details
- Generate a patient-friendly post-visit summary with a medication schedule and follow-up steps
- Connect Google Calendar to keep their schedule in sync

### Admin Console
- Create, edit, and delete doctor profiles (this is the *only* way a doctor account is created — there is no public doctor signup)
- Set working hours and slot duration per doctor
- Mark doctor leave windows and automatically detect appointments affected by that leave

---

## Project Structure

```
healthfast/
├── frontend/
│   ├── src/
│   │   ├── pages/          # AuthScreen, PatientDashboard, DoctorDashboard, AdminDashboard
│   │   ├── lib/             # api helpers, constants, utils, useGoogleCalendar hook
│   │   ├── types/            # shared TypeScript types
│   │   └── App.tsx
│   ├── .env.example
│   └── package.json
│
├── backend/
│   ├── config/               # db.js, jwt.js
│   ├── models/                # User, Doctor, Appointment, Leave, Prescription
│   ├── routes/                 # authRoutes, adminRoutes, patientRoutes, doctorRoutes, googleCalendarRoutes, protectedRoutes
│   ├── middleware/              # authMiddleware
│   ├── services/                  # emailService, symptomSummaryService, postVisitSummaryService, googleCalendarService
│   ├── jobs/                       # medicationReminderJob
│   ├── utils/                       # schedule.js
│   ├── .env.example
│   ├── server.js
│   └── package.json
│
└── README.md
```

---

## Getting Started

### Prerequisites
- Node.js 18+
- npm
- A MongoDB connection string (local or MongoDB Atlas)

### 1. Clone the repository

```bash
git clone <your-repo-url>
cd healthfast
```

### 2. Backend setup

```bash
cd backend
npm install
```

Create a `.env` file in `/backend` (see `.env.example` for the full list):

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
CLIENT_ORIGIN=http://localhost:5173

# Google Calendar (OAuth 2.0)
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_REDIRECT_URI=http://localhost:5000/api/google/calendar/callback
```

Run the backend:

```bash
npm run dev
```

The API will start on `http://localhost:5000`.

### 3. Frontend setup

Open a second terminal:

```bash
cd frontend
npm install
```

Create a `.env` file in `/frontend`:

```env
VITE_API_URL=http://localhost:5000
```

Run the frontend:

```bash
npm run dev
```

The app will start on `http://localhost:5173`.

### 4. Create your first admin account

Public signup is locked to `patient` accounts only, by design — doctors and admins are never self-registered. Use the provided bootstrap script to create your first admin:

```bash
cd backend
node scripts/createAdminUser.js
```

Once you have an admin account, log in and use the Admin Console to create doctor profiles.

---

## API Overview

| Route | Description |
|---|---|
| `POST /api/auth/signup` | Register a new patient account |
| `POST /api/auth/login` | Log in and receive a JWT |
| `GET /api/auth/me` | Get the current authenticated user |
| `GET /api/admin/doctors` | List all doctors (admin only) |
| `POST /api/admin/doctors` | Create a doctor account + profile (admin only) |
| `PUT /api/admin/doctors/:id` | Update a doctor profile (admin only) |
| `DELETE /api/admin/doctors/:id` | Delete a doctor profile + linked account (admin only) |
| `POST /api/admin/doctors/:id/leaves` | Mark a leave window and detect affected appointments |
| `GET /api/patient/doctors/search` | Search doctors by specialisation |
| `GET /api/patient/doctors/:id/available-slots` | Get available slots for a doctor on a given date |
| `POST /api/patient/symptom-summary` | Generate a pre-visit symptom summary |
| `POST /api/patient/appointments/book` | Book an appointment |
| `PUT /api/patient/appointments/:id/reschedule` | Reschedule an appointment |
| `POST /api/patient/appointments/:id/cancel` | Cancel an appointment |
| `GET /api/doctor/upcoming-appointments` | List a doctor's upcoming appointments |
| `POST /api/doctor/appointments/:id/post-visit` | Submit post-visit notes and generate a patient summary |
| `GET /api/google/calendar/connect-url` | Start the Google Calendar OAuth flow |
| `POST /api/google/calendar/disconnect` | Disconnect Google Calendar |

---

## Database Schema (high level)

- **User** — name, email, password (hashed), role (`patient` / `doctor` / `admin`), Google Calendar connection state
- **Doctor** — linked `User`, specialisation, working hours, slot duration
- **Appointment** — patient, doctor, date, time slot, status, pre-visit summary, post-visit summary, symptom data, doctor notes
- **Leave** — doctor, start date, end date, reason
- **Prescription** — linked appointment, medications (name, dosage, frequency, duration, instructions)

Booking uses a unique index on `(doctor, date, timeSlot)` at the database level, so a duplicate booking attempt fails at the database rather than relying on an application-level check alone — this is what makes concurrent booking attempts safe.

---

## Design System

The UI follows a consistent "Healthfast" visual identity across all four screens (auth, patient, doctor, admin): a clinical dark-ink header, a warm coral accent reserved for primary actions, a teal accent for interactive states, and Space Grotesk / IBM Plex Sans / IBM Plex Mono for type.

---

## Notes on Current Implementation

A couple of integrations are currently implemented as **mocked/dummy services** rather than fully wired up to third-party providers, so the rest of the system (booking logic, concurrency handling, leave conflict detection, role-based access, Google Calendar sync) can be evaluated end-to-end without needing external API keys:

- **Email notifications** (booking confirmation, reminders, cancellation, leave-conflict, post-visit summary) are currently logged to the server console rather than actually sent. The email service is structured so a real provider (SendGrid, Mailgun, Nodemailer + SMTP) can be dropped in without changing any calling code.
- **LLM-generated summaries** (pre-visit symptom summary and post-visit patient-friendly summary) currently return structured mock responses rather than calling a live LLM API. The failure-handling path (manual review flag, graceful degradation) is fully implemented and testable independent of a real LLM connection.

Both are isolated behind their own service modules (`services/emailService.js`, `services/symptomSummaryService.js`, `services/postVisitSummaryService.js`), so wiring in a real provider is a contained change.