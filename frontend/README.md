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

The initial screen is intentionally a foundation page. Login, JWT handling, and business modules will be implemented in later steps without changing the application shell.

## Commands

```bash
npm install
npm run dev
npm run lint
npm run typecheck
npm run build
```

Set `VITE_API_BASE_URL` in a local `.env` file when API integration is introduced. The default is `http://127.0.0.1:8000/api` for local development.
