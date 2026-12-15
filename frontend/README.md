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

The current backend does not configure CORS. Because the Vite development server runs on port 5173 while Django runs on port 8000, browser API calls will require an approved backend CORS configuration in a later integration/deployment step. No backend changes were made in this stage.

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
