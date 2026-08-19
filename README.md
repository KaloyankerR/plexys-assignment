# Support Ticket Manager

A Vue 3 app for managing "Support Ticket" records in a local
[Corteza](https://cortezaproject.org/) instance. You sign in with your Corteza account
(`authorization_code` + PKCE), so every record is owned by the person who created it.

How it's built and why: [`docs/documentation.md`](docs/documentation.md).

## What you need

Docker and Docker Compose v2. For dev mode with hot reload, also Node and npm.

## Setup

### 1. Start Corteza

```bash
docker compose up -d db server
```

Open http://localhost/auth and create the first account. The first user becomes the super-admin,
so keep the credentials.

### 2. Create the modules

In http://localhost/compose/, create a namespace (e.g. "Plexys Homework"), then:

- A **Support Ticket** module with:
  - `Subject` — string, required
  - `Description` — string, multi-line
  - `Status` — select (New / In Progress / Resolved / Closed), required
  - `Priority` — select (Low / Medium / High / Urgent), required
  - `DueDate` — date/time
- Bonus: a **Customer** module (`Name` required, `Email`), plus a `Customer` field of type
  **Record** on Support Ticket pointing at it.

Add a couple of records so there's something to see.

### 3. Register the auth client

Admin → System → Auth Clients → New:

- Grant: **Authorization code** (leave client credentials off).
- Scopes: `profile api openid`.
- Redirect URIs: `http://localhost:5173/callback` and `http://localhost:8080/callback`.
- Trusted: on (skips the consent screen).

Save, then copy the Client ID and secret.

### 4. Configure the app

```bash
cp web/.env.example web/.env
```

Fill in `web/.env`:

| Variable | Where it comes from |
|---|---|
| `VITE_OAUTH_CLIENT_ID` / `VITE_OAUTH_CLIENT_SECRET` | step 3 |
| `VITE_NAMESPACE_ID` | the namespace's admin URL |
| `VITE_MODULE_ID` | Support Ticket module id |
| `VITE_CUSTOMER_MODULE_ID` | Customer module id |

### 5. Run it

Production (Nginx on :8080):

```bash
docker compose up -d --build web
```

Then open http://localhost:8080. Or dev mode (Vite on :5173, hot reload):

```bash
cd web && npm install && npm run dev
```

Both talk to the same Corteza, and both redirect URIs are registered in step 3.

## Tests

```bash
cd web && npm test
```
