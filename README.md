<!-- Developed by DeployH AI Technologies Private Limited, Hyderabad as part of SIGNN Readiness Platform (SIGNN.co) -->
# SIGNN Smart Clinic Platform
Firebase + Sarvam AI voice prescription system

Developer documentation: `docs/DEVELOPER_GUIDE.md`

## Stack
- React + Vite
- FastAPI backend + Firebase Admin SDK + Firestore
- Firebase Auth (client login, ID token sent to backend)
- Sarvam AI saarika:v2.5 (EN/HI/TE/TA/KN/MR)
- NLP medicine extraction

## Setup

### 1. Firebase
- Create a Firebase project
- Enable Email/Password Auth and Firestore
- In Project Settings, add a Web App and copy SDK config values

### 2. Sarvam
- Create API key from dashboard.sarvam.ai

### 3. Frontend Environment Variables
Create `.env` for the Vite app:

```env
# Frontend
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_API_BASE_URL=https://your-railway-backend.up.railway.app
```

### 4. Backend Environment Variables (Railway)
Set these in Railway service variables:

```env
FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=
FIREBASE_DATABASE_ID=signn-medicare
FIREBASE_SERVICE_ACCOUNT_JSON=
SARVAM_API_KEY=
SARVAM_STT_URL=https://api.sarvam.ai/speech-to-text
CORS_ORIGINS=https://your-frontend-domain.vercel.app
```

Notes:
- Either set `FIREBASE_SERVICE_ACCOUNT_JSON` or set `FIREBASE_PROJECT_ID` + `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY`.
- `FIREBASE_PRIVATE_KEY` must keep newlines as `\n`.

### 5. Local Run
- `npm install`
- `npm run dev`
- Backend local:
  - `python -m venv .venv`
  - `.venv\Scripts\activate`
  - `pip install -r backend/requirements.txt`
  - `uvicorn backend.app.main:app --reload --host 0.0.0.0 --port 8000`

### 6. First login
Click any demo button on login screen to auto-create account in Firebase.

## Voice Prescription Flow
Doctor records -> Sarvam transcribes -> NLP extracts medicines -> Doctor reviews -> Save to Firestore.

## Firestore Collections
`users`, `patients`, `appointments`, `queue`, `prescriptions`, `md_reviews`, `notifications`

## Data Access Architecture
- UI does not read/write Firestore directly.
- UI sends Firebase ID token to FastAPI (`/api/*`).
- FastAPI verifies token and performs Firestore operations with Firebase Admin SDK.
- Sarvam STT key is server-side (FastAPI `/api/sarvam/stt`).

## Notifications API
- `GET /api/notifications?unreadOnly=false&limit=50`
- `POST /api/notifications`
  - Body: `title`, `message`, optional `type`, `targetUserId`, `targetRole`, `broadcast`, `meta`
- `PATCH /api/notifications`
  - Body: `notificationId`, `read` (true/false)

## Deploy Firestore Rules
`firebase deploy --only firestore:rules,firestore:indexes`

Built by DeployH AI Technologies Pvt. Ltd. | SIGNN.co

