<!-- Developed by DeployH AI Technologies Private Limited, Hyderabad as part of SIGNN Readiness Platform (SIGNN.co) -->
# SIGNN Developer Guide

## 1. Purpose
This document is for developers working on the SIGNN Smart Clinic codebase.
It explains:
- how the system is structured
- how to run frontend/backend locally
- which APIs exist and what they do
- common issues and fixes

## 2. High-Level Architecture

### Frontend
- Stack: React + Vite
- Main app code: `src/`
- Auth: Firebase Web SDK (Email/Password)
- Data access: frontend calls FastAPI only (`/api/*`)

### Backend
- Stack: FastAPI + Firebase Admin SDK
- Root: `backend/`
- Main app: `backend/app/main.py`
- Routers: `backend/app/routers/*.py`
- Firestore operations happen server-side via Admin SDK

### Third-Party Services
- Firebase Auth (client sign-in)
- Firestore (primary database)
- Sarvam AI STT (speech-to-text, called from backend)

## 3. Repository Structure

```text
signn-clinic/
  src/                       # React frontend
  backend/
    app/
      core/                  # config, auth, firebase, helpers
      routers/               # API endpoints
      main.py                # FastAPI app wiring
    requirements.txt
    .env                     # backend env (local)
  scripts/                   # validation helpers
  .github/workflows/         # CI checks
  README.md
```

## 4. Environment Variables

## Frontend `.env` (project root)
Required:

```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_API_BASE_URL=http://localhost:8000
```

Optional (only if directly used in UI features):

```env
VITE_SARVAM_API_KEY=
VITE_SARVAM_STT_URL=https://api.sarvam.ai/speech-to-text
```

## Backend `backend/.env`
Recommended (most reliable):

```env
FIREBASE_SERVICE_ACCOUNT_JSON={...full service account json...}
FIREBASE_DATABASE_ID=signn-medicare
SARVAM_API_KEY=
SARVAM_STT_URL=https://api.sarvam.ai/speech-to-text
CORS_ORIGINS=http://localhost:5173
```

Notes:
- `FIREBASE_SERVICE_ACCOUNT_JSON` should contain the full JSON object including `token_uri`.
- If this value is malformed, backend startup fails during Firebase initialization.

## 5. Local Development Setup (Windows / PowerShell)

## One-time backend setup
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
```

## Daily backend run
```powershell
cd backend
.\.venv\Scripts\activate
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload --env-file .env
```

## Frontend run
From project root:
```powershell
npm install
npm run dev
```

Frontend default URL: `http://localhost:5173`  
Backend default URL: `http://localhost:8000`

## 6. Authentication and Request Flow
1. User signs in via Firebase on frontend.
2. Frontend gets Firebase ID token.
3. Frontend calls FastAPI with `Authorization: Bearer <token>`.
4. Backend verifies token in `core/security.py`.
5. Backend reads/writes Firestore using Admin SDK.

## 7. API Reference

Base URL: `http://localhost:8000`  
Response envelope:
- success: `{ "ok": true, "data": ... }`
- error: `{ "ok": false, "error": "..." }`

## Health
- `GET /health`
  - Purpose: liveness check

## Profile
- `GET /api/profile?uid=<optional-self-uid>`
  - Returns current user profile (`users/<uid>`)
- `PUT /api/profile`
  - Upserts current user profile

## Patients
- `GET /api/patients?q=<search>`
  - Lists patients, optional search by name/uid/phone
- `POST /api/patients`
  - Creates patient and generated UID (`PT-YYYY-XXXX`)

## Appointments
- `GET /api/appointments?date=YYYY-MM-DD`
  - Lists appointments for date (today if omitted)
- `POST /api/appointments`
  - Creates appointment (`APT-XXXX`)
  - Requires `patientUid`
- `PATCH /api/appointments`
  - Updates appointment status
  - Requires `apptId`, `status`

## Queue
- `GET /api/queue?date=YYYY-MM-DD`
  - Lists queue for date
- `POST /api/queue`
  - Adds queue item with auto `queueNumber`
- `PATCH /api/queue`
  - Updates queue item status (`docId`, `status`)

## Medicines
- `GET /api/medicines`
  - Returns medicine catalog from `medicine_products`

## Prescriptions
- `GET /api/prescriptions?apptId=<id>`
  - Gets single prescription by appointment
- `GET /api/prescriptions?doctorId=<uid>`
  - Lists doctor prescription history
- `POST /api/prescriptions`
  - Saves prescription payload

## Reviews
- `POST /api/md-reviews`
  - Saves MD review record
- `GET /api/pending-reviews`
  - Lists completed appointments where `mdReviewed == false`

## Notifications
- `GET /api/notifications?unreadOnly=false&limit=50`
  - Role/user filtered notification list
- `POST /api/notifications`
  - Creates notification
- `PATCH /api/notifications`
  - Marks read/unread (`notificationId`, `read`)

## Sarvam STT
- `POST /api/sarvam/stt` (multipart form-data)
  - Fields: `file`, optional `language_code`, optional `model`, optional `with_timestamps`
  - Proxies to Sarvam using backend `SARVAM_API_KEY`

## 8. Frontend to API Mapping

Main API client facade: `src/firebase.js`

- `getUserProfile` / `saveUserProfile` -> `/api/profile`
- `listenPatients` / `createPatient` / `searchPatients` -> `/api/patients`
- `listenTodayAppointments` / `createAppointment` / `updateAppointmentStatus` -> `/api/appointments`
- `listenQueue` / `addToQueue` / `updateQueueStatus` -> `/api/queue`
- `listenMedicines` -> `/api/medicines`
- `savePrescription` / `getPrescriptionByAppt` / `listenDoctorHistory` -> `/api/prescriptions`
- `saveMDReview` / `listenPendingReviews` -> `/api/md-reviews`, `/api/pending-reviews`
- `listenNotifications` / `createNotification` / `markNotificationRead` -> `/api/notifications`
- Voice transcription path in `src/sarvam.js` -> `/api/sarvam/stt`

## 9. Voice Prescription Notes
- Current flow supports chunked recording and final merge on stop.
- Medicine extraction uses catalog-first matching with fallback NLP extraction.
- Output intent: medicine names in English with dosage/instructions from spoken context.

## 10. Deployment Notes
- Frontend: Vercel
- Backend: Railway (FastAPI service)
- Set backend env vars in Railway project variables.
- Set frontend `VITE_API_BASE_URL` to Railway backend URL.
- Ensure `CORS_ORIGINS` includes frontend domain.

## 11. Troubleshooting

## `auth/invalid-api-key` in frontend
- Verify frontend Firebase env values.
- Redeploy frontend after env updates.

## Backend startup error: missing Firebase credentials
- Ensure `backend/.env` exists.
- Prefer setting `FIREBASE_SERVICE_ACCOUNT_JSON` with full JSON.

## Backend error mentioning `token_uri`
- Your service account content is incomplete.
- Use complete service account JSON (not partial fields).

## Login succeeds but profile API fails
- Check backend is running and reachable from `VITE_API_BASE_URL`.
- Validate `GET /health` returns success.

## STT works but medicine extraction is weak
- Check `/api/medicines` returns catalog rows.
- Verify medicine names in catalog include useful aliases.
- Retest with clear dosage/frequency phrases.

## 12. Security and Secrets
- Never commit real API keys or service account JSON.
- Keep `.env` files out![1777283679676](image/DEVELOPER_GUIDE/1777283679676.png)![1777283697909](image/DEVELOPER_GUIDE/1777283697909.png) of version control.
- If a key was exposed, rotate it immediately.

