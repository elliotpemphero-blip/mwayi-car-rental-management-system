# MCRMS Frontend

The frontend is a Vite-powered React and TypeScript application.

## Structure

- `src/app`: application bootstrap, providers, and route composition.
- `src/components`: reusable presentation and layout primitives.
- `src/config`: environment-backed configuration and navigation metadata.
- `src/features`: feature boundaries such as authentication and authorization.
- `src/hooks`: reusable React hooks.
- `src/pages`: route-level screens.
- `src/services`: shared integration boundaries, including the API client.
- `src/styles`: global styles and design tokens.
- `src/types`: shared TypeScript contracts.

## API integration foundation

The Django URL configuration mounts application routes below `/api/`:

- `/api/accounts/` for registration, JWT login, refresh, and the current-user endpoint.
- `/api/vehicles/`, `/api/bookings/`, `/api/rentals/`, `/api/charges/`, and `/api/payments/` for the existing DRF router resources.

The backend uses JWT authentication with the `Authorization: Bearer <access-token>` header. The client deliberately does not store or refresh tokens in this stage; future authentication code can provide that header through the existing request options.

`src/services/api/client.ts` is the single request boundary. Feature services should call `apiRequest<ResponseType, RequestBody>(path, options)` rather than calling `fetch` directly. It supports JSON and `FormData` bodies, query parameters, custom headers, cancellation, empty/204 responses, non-JSON responses, and typed `ApiRequestError` instances for HTTP, network, and aborted-request failures.

The backend is configured for the two local Vite origins in `backend/config/settings.py`; production origins must be supplied explicitly through the environment.

## Authentication integration

Authentication code lives under `src/features/auth/`:

- `authApi.ts` contains the verified registration, login, refresh, and `/accounts/me/` operations.
- `authenticatedClient.ts` adds the in-memory access token, refreshes once after a 401, retries the original request once, and shares concurrent refresh work.
- Refresh work is session-generation guarded: logout and a newer login invalidate older refresh/restoration responses, so stale responses cannot restore tokens or user state. A failed refresh clears both tokens and notifies `AuthProvider` to clear its current user.
- `tokenStorage.ts` keeps the access token in memory and the refresh token in `sessionStorage`.
- `AuthContext.tsx` restores a session on startup and exposes `login`, `register`, and client-side `logout`.
- `ProtectedRoute.tsx` redirects unauthenticated users and denies routes when the role is missing or unauthorized.

The public landing page, login page, customer registration page, and protected dashboard placeholder are included. Business modules are intentionally not implemented.

The backend has no logout or token-blacklist endpoint. Logout therefore clears this browser's in-memory access token and session refresh token only; a previously copied refresh token is not revoked server-side. A refresh token accessible to JavaScript remains exposed to a successful XSS attack, so production deployment should add a stronger cookie-based strategy after careful review.

For local development, Django CORS is configured for `http://localhost:5173` and `http://127.0.0.1:5173` through `CORS_ALLOWED_ORIGINS`. The dependency is recorded in `backend/requirements.txt`; production origins should be supplied explicitly through the environment.

The initial screen is intentionally a foundation page. Login, JWT handling, and business modules will be implemented in later steps without changing the application shell.

## Commands

```bash
npm install
npm run dev
npm run lint
npm run typecheck
npm run build
```

Create a local environment file from the safe template:

```bash
copy .env.example .env
```

Set `VITE_API_BASE_URL` in that local file. Empty values use the development default `http://127.0.0.1:8000/api`; trailing slashes are normalized. Production addresses and credentials must not be committed.

Verification commands:

```bash
npm run test
npm run lint
npm run typecheck
npm run build
```

Start the local applications from separate terminals:

```bash
python backend/manage.py runserver
cd frontend
npm run dev
```
