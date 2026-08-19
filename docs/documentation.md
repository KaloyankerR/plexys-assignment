# Support Ticket Manager

A small Vue 3 app for managing "Support Ticket" records in a local Corteza instance. You sign in
with your Corteza account, and anything you create is owned by you, so Corteza's permissions and
audit trail keep working.

Setup and run steps are in the [README](../README.md); this document is about how the app is built
and why.

---

## 1. Overview

You can list, create, edit and delete tickets. Create and edit use the same modal. The list also
shows the fields Corteza fills in on its own, Owner and Created.

As the bonus, there's a second module, Customer, on its own tab with full create/edit/delete. You
can link a customer to a ticket through Corteza's built-in record reference, and the app shows the
customer's name in the list.

---

## 2. Architecture

<img src="photos/architecture-v2.png" alt="Architecture: the browser SPA loads the app, logs in with authorization_code + PKCE for a user token, and does record CRUD with a Bearer token, all to one origin. Nginx serves the bundle and proxies /auth and /api to Corteza, which stamps owned_by from the logged-in user and stores data in Postgres." width="330" />

Everything runs under Docker Compose: Postgres, Corteza (the all-in-one image, which bundles the
API and the auth UI), and an Nginx container that serves the built app and proxies `/api` and
`/auth` to Corteza. Since the browser only ever talks to one origin, there's no CORS to worry
about. In development Vite's proxy plays the same role, so dev and prod behave the same way.

The app has no backend of its own. Once it has a token it calls Corteza's Compose API directly.
All of the record-to-object translation lives in the composables (`useTickets`, `useCustomers`),
so when something about the data shape looks wrong there's one place to check.

| Path | What it does |
|---|---|
| `docker-compose.yml` | Corteza + Postgres + the Nginx-served app |
| `web/src/auth/pkce.js` | PKCE helpers (verifier, challenge, state) |
| `web/src/auth/useAuth.js` | Login, callback, logout; holds the token and user |
| `web/src/api/client.js` | The small Corteza record client (list/create/update/delete) |
| `web/src/composables/useTickets.js` | Ticket ↔ `values[]` mapping, both directions |
| `web/src/composables/useCustomers.js` | Same for customers, plus their CRUD |
| `web/src/components/*` | The two list views and the two shared modals |
| `web/src/App.vue` | Login gate, callback handling, and the tab nav |

---

## 3. Decisions

### Why Vue and PrimeVue?

The brief asked for Vue 3 with the Composition API, so the framework itself wasn't a choice.
Within that I used `<script setup>` and kept state in composables. For the UI I picked PrimeVue
because its Dialog, Select and DataTable are already accessible (focus trapping, keyboard handling),
so I could spend the time on the Corteza integration instead of rebuilding form controls. I left it
on the default theme.

### How does login work?

I used the `authorization_code` flow with PKCE. The app generates a random verifier and its
SHA-256 challenge, sends the challenge to `/authorize`, you sign in, Corteza redirects back with a
one-time code, and the app swaps that code plus the verifier at `/token` for a token. A `state`
value is checked on the way back to block CSRF, and the verifier never leaves the browser until the
last step, so a stolen code is useless on its own.

<img src="photos/plexys-spa-client.png" alt="Corteza auth client: authorization_code selected (not client_credentials), both redirect URIs registered, scopes for profile/API/OIDC, Trusted on." width="470" />

I deliberately did not use `client_credentials`. It logs everyone in as one service account, so
every ticket would have the same owner and the audit trail would mean nothing. `authorization_code`
gives each person a token minted for them.

### How do records keep the right owner?

The write mapping never sends an owner. On create, Corteza sets `owned_by` from the token, which is
whoever is logged in. I checked this in the database to be sure it's the real user and not a shared
account. That's the whole point of using `authorization_code` above.

### Why hand-write the API client instead of using corteza-js?

Corteza ships a JS client. I tried it and it imports cleanly under Vite, so skipping it was a choice
rather than a workaround. It wraps the `values[]` mapping inside its own `Record` model and adds
about 150 KB. Since that mapping is really the core of this task, I wrote a ~40-line REST client and
kept the mapping visible and testable.

### How is the app served?

Corteza's own web server sends unknown routes to its bundled apps, so a custom app can't live there
without patching it. Instead a small Nginx container serves the build and proxies `/api` and
`/auth`: one origin, no CORS, and it matches the Vite dev proxy. I ran the all-in-one
`cortezaproject/corteza` image (2024.9.9), since the `corteza-server` image is backend only and
404s the admin and Compose UIs.

### Things that weren't obvious

- Updating a record is `POST /record/{id}`, not `PUT` (PUT returns 405).
- Corteza leaves empty fields out of `values[]`, so optional fields can simply be missing. The
  mapping defaults them instead of assuming they're there.
- Select fields store the label itself as the value (`"New"`), not a code.
- PrimeVue's theme follows the OS dark mode, so I pinned it to light to avoid a clash.

---

## 4. Data contract

Corteza doesn't return records as plain objects. It uses an array of `{name, value}` pairs, and
the mapping layer converts between that and the flat objects the UI uses.

**Support Ticket** (namespace `plexys_homework`, handle `support_ticket`):

| Field | Type | Required | Notes |
|---|---|---|---|
| `Subject` | String | yes | |
| `Description` | String (multi-line) | no | |
| `Status` | Select | yes | New / In Progress / Resolved / Closed |
| `Priority` | Select | yes | Low / Medium / High / Urgent |
| `DueDate` | DateTime | no | ISO-8601, e.g. `2026-08-31T21:00:00Z` |
| `Customer` | Record → Customer | no | Holds the linked customer's record id |

<img src="photos/support-ticket-module.png" alt="Support Ticket in the Corteza module builder with the fields and types above." width="470" />

**Customer** (bonus, handle `customer`): `Name` (String, required) and `Email` (String).

<img src="photos/customer-module.png" alt="Customer module in the Corteza builder: Name and Email." width="420" />

The API shape and the database shape are not the same thing, which is easy to trip over:

| Where | Shape | Example |
|---|---|---|
| REST API (what the app uses) | array of `{name, value}` | `[{"name":"Subject","value":"Setup Laptop"}]` |
| Database (`compose_record.values`) | object of arrays | `{"Subject":["Setup Laptop"]}` |

The mapping targets the API shape. Endpoints (base `/api/compose/namespace/{ns}/module/{mod}`,
Bearer token):

| Action | Method + path |
|---|---|
| List | `GET /record/` |
| Create | `POST /record/` |
| Update | `POST /record/{id}` (not PUT) |
| Delete | `DELETE /record/{id}` |

---

## 5. Using the app

<img src="photos/support-tickets.png" alt="The ticket list showing Subject, Status/Priority tags, Due Date, Customer, Owner and Created, with 'Signed in as Kaloyan Kulov' in the header." width="430" />

The Owner column here is the same person as the header, which is Corteza's `owned_by`. That's the
audit trail working.

Sign in with Corteza, and you get the ticket list. New ticket opens the modal; Subject, Status and
Priority are required, the rest optional. The pencil edits a row, the trash icon deletes it after a
confirm (Esc cancels). The Customers tab does the same for customers, and a customer you add there
shows up right away in the ticket modal's dropdown.

<img src="photos/support-tickets-edit.png" alt="The Edit ticket modal with a Customer dropdown." width="325" /> <img src="photos/customers.png" alt="The Customers tab with edit and delete actions." width="325" />

The ticket modal (the Customer dropdown is the link to the other module) and the Customers tab.

---

## 6. Accessibility

The brief asks for accessibility checked by hand rather than assumed, so I want to be clear about
what I've actually verified in the code versus what still needs a real browser pass.

In the markup, on both tabs:

- Every field has a `<label for>`, and required fields have `aria-required`.
- The icon-only row buttons include the record's name in their `aria-label` ("Edit ticket:
  Setup Laptop"), otherwise every row sounds identical to a screen reader.
- Each table has an `aria-label` so it's announced.
- After a create/edit/delete the list reloads and the old row button disappears, so focus is moved
  back to the "New" button instead of falling to the page body.
- The tabs are PrimeVue `Tabs`, which is a real tablist with arrow-key navigation.
- Errors render in `role="alert"`. Status and priority aren't colour-only; the label is text too.
- Below 700px the tables turn into cards (label and value per line) so nothing scrolls off the side
  and the row actions stay visible.

<img src="photos/support-tickets-responsive.png" alt="Tickets as cards at 360px." width="200" /> <img src="photos/customers-responsive.png" alt="Customers as cards at 360px." width="200" />

What I still need to do live, and haven't: tab through everything by keyboard, listen to it in
VoiceOver, and check it at ~360px in a real browser. The code is set up for all three, but I
haven't sat down and run that pass, so I'm not claiming it passes.

---

## 7. Testing

The `values[]` mapping is the part most worth testing, so that's what's covered.
`recordToTicket` / `ticketToValues` and `recordToCustomer` / `customerToValues` have Vitest tests:

```bash
cd web && npm test
```

They're kept lean, one case per behaviour: reading a full record, defaulting the fields Corteza
omits, writing only the fields that have a value, never writing an owner, and turning a `Date` into
ISO-8601. The rest I checked by hand, including the owner check in the database.

---

## 8. Known limitations and what I'd do next

- **Client secret is in the bundle.** Corteza's token endpoint needs the secret and there's no
  public-client mode, so for a local instance it's baked into the build. The real fix is a small
  backend that holds the secret and does the code-to-token exchange server-side.
- **Token lifetime.** The token sits in `sessionStorage` and you log in again when it expires. A
  refresh token comes back but I don't use it yet.
- **Owner names.** Only the current user's id resolves to a name (from the token). Other owners
  show as an id; a small user lookup would fix that.
- **Due date.** Stored in UTC, shown in local time, so it can look a day off. A date-only field or
  explicit timezone handling would be cleaner.
- **Tables on mobile.** They become cards but still show every field. Hiding lower-priority
  columns, plus filtering and sorting, would be the next step.
- **Tests.** The mapping is unit-tested; a component test for a full CRUD round-trip and something
  around the auth flow would be the obvious additions.
