# NIGHT SHIFT API

NestJS API for player accounts and the shared PostgreSQL leaderboard.

## Local development

1. Install and start PostgreSQL locally, then create the database and role configured in `DATABASE_URL`.
2. Copy `.env.example` to `.env`. Replace `JWT_SECRET` with a random value of at least 32 bytes and set the local database password in `DATABASE_URL`.
3. Install dependencies with `npm install`.
4. From the repository root, run `npm run electron:dev` (or `npm run dev:stack` for browser development). These commands apply migrations and run the API with the client; PostgreSQL must already be running.

To run the API separately, apply migrations with `npm run db:migrate:deploy`, then use `npm run start:dev`.

The API listens on `http://localhost:3000/api`. The game reads its API base URL from
`VITE_API_BASE_URL` (defaults to `http://localhost:3000/api`).

## Routes

- `POST /api/auth/register` and `POST /api/auth/login`
- `GET /api/auth/me` (Bearer token)
- `GET /api/leaderboard?page=1&limit=20`
- `POST /api/leaderboard/score` (Bearer token)

Leaderboard results are ordered by nights survived, then total revenue, then correct
decisions, all descending. A user's saved score is their best single run using that
same ordering.

For a shared online leaderboard, deploy this API and PostgreSQL on reachable hosting,
set `DATABASE_URL`, `JWT_SECRET`, and `CORS_ORIGINS` there, then set the game build's
`VITE_API_BASE_URL` to the deployed API URL. Score reports come from the game client,
so this implementation does not provide server-authoritative anti-cheat. Game saves
remain in the browser's local IndexedDB and are not synchronized to the API.
