# NIGHT SHIFT

## Run the game

Install the root dependencies and start the Vite client:

```sh
npm install
npm run dev
```

## Run the NestJS API and local PostgreSQL

1. Install and start PostgreSQL locally. With Homebrew, for example:

   ```sh
   brew install postgresql@17
   brew services start postgresql@17
   ```

2. Create the database role and database. Use the same password in `DATABASE_URL`:

   ```sql
   CREATE ROLE nightshift LOGIN PASSWORD 'your-local-password';
   CREATE DATABASE nightshift OWNER nightshift;
   ```

3. Copy `server/.env.example` to `server/.env`, set `JWT_SECRET` to a random value of at least 32 bytes, and set `DATABASE_URL` to the password used above.
4. Install backend dependencies with `npm --prefix server install`.
5. Run `npm run electron:dev`. It applies migrations, starts the API and opens the game in Electron. PostgreSQL must already be running.

For browser development, use `npm run dev:stack`; it applies migrations and starts the API with Vite. Older `*-local-db` command names remain aliases for compatibility.

The local API defaults to `http://localhost:3000/api`; the client can be pointed to a different API with `VITE_API_BASE_URL`. For an online shared leaderboard, deploy the API and PostgreSQL, then build the client with the deployed API URL. Never commit `server/.env`.

## Visitors and weapons

Characters are configured in [src/data/npcs/npcs.json](./src/data/npcs/npcs.json). A night can include up to two killers and other strange but harmless visitors; their appearance, opening lines, and answers help the player assess risk.

The player gets two bullets per night. Shooting a killer awards 250 points, shooting another visitor deducts 150, and allowing a killer to fuel deducts 200. Weapon scoring is configured in [src/systems/score/WeaponRules.ts](./src/systems/score/WeaponRules.ts).
