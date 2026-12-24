# ClassPilot Frontend

Responsive React + Vite landing page for ClassPilot, with login and sign-up entry points.

## Run locally

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

By default, Vite forwards `/api` requests to `http://localhost:8080`. Start the Spring Boot backend on port 8080 as well, or change `VITE_BACKEND_PROXY_TARGET` in `.env.local`.

## Backend integration

- Configure `VITE_API_BASE_URL` when the API is hosted at a different origin. Leave it empty in local development to use the Vite proxy.
- Sign in calls `POST /api/v1/auth/login` with `{ "username": "...", "password": "..." }`, matching the Spring Boot API. The returned bearer token is kept in `sessionStorage` and automatically attached to requests made through `src/services/api.js`.
- Sign-up calls `POST /api/v1/auth/register` with `username`, `email`, `displayName`, and `password`. On successful registration the UI signs the user in automatically. Public registration creates a standard `ROLE_USER` account and never grants administrator access.
- Google sign-in and phone-number OTP use Firebase Authentication. After Firebase completes authentication, the frontend exchanges its short-lived ID token at `POST /api/v1/auth/firebase`; only the backend's ClassPilot JWT is stored or sent to protected APIs.
- After sign-in, the UI reads the signed bearer token's role and membership claims to display the Super Admin, Admin, Teacher, Student, or Parent workspace. Users with multiple organizations choose one; the UI exchanges the existing token at `POST /api/v1/auth/organization-context` so API authorities and `orgId` are scoped to that organization.
- To enable those methods, configure the Firebase web app values in `.env.local` using `.env.example`, enable Google and Phone in Firebase Authentication, and add local/production frontend origins to Firebase's authorized domains. Set backend `FIREBASE_AUTH_ENABLED=true` and `FIREBASE_PROJECT_ID`, then provide Firebase Admin credentials through Google Application Default Credentials (`GOOGLE_APPLICATION_CREDENTIALS` for local development). Firebase authentication is disabled by default.
- For a separately hosted production frontend, configure Spring Security CORS to allow the frontend's origin.

## Scripts

```powershell
npm run dev
npm run build
npm run lint
npm test
```
