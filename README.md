# Chronos Ticket Manager

A help desk web app. Users raise support tickets, agents assign and resolve them against SLA deadlines, and every change is recorded in a ticket history.

**[Live app](https://chronos-ticket-manager-frontend.vercel.app)**: choose **Continue as guest** to look around as an agent, no sign-up needed.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="frontend/src/assets/LandingDashHeroDesktopDark.png">
  <img src="frontend/src/assets/LandingDashHeroDesktopLight.png" alt="The Help Desk dashboard: an SLA health bar with overdue, due soon and on schedule counts above a table of tickets">
</picture>

## Features

- **Tickets:** create, edit, prioritise, comment on and close tickets.
- **SLA tracking:** response and resolution deadlines are set from the ticket's priority, with live countdowns and an SLA health bar.
- **Agent dashboard:** status tabs, search, priority and assignee filters, and an "awaiting reply" toggle.
- **Assignment:** agents and admins can assign tickets to themselves or a teammate.
- **Ticket history:** status changes, edits, assignments and comments are saved in the same database transaction as the change itself.
- **Sign-in:** email and password, Google, or guest.

### Permission levels

| | `user` | `agent` / `admin` |
|---|---|---|
| See tickets | Their own | All |
| Edit title, description and priority | Their own, until closed | All |
| Change status | Close only | Any status |
| Assign tickets | No | Yes |
| Agent dashboard | No | Yes |

The backend enforces the ticket rules. New accounts are `user`; guests are `agent`.

## Tech stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, shadcn/ui, TanStack Query and Table, React Router
- **Backend:** Node.js, Express 5, TypeScript, raw SQL with `pg`
- **Database and auth:** Supabase (PostgreSQL and Supabase Auth)
- **Testing:** Vitest, Storybook
- **Hosting:** Vercel

## How it works

```
React app ── /api + access token ──> Express API ── SQL ──> PostgreSQL (Supabase)
    └────────── sign in ──────────> Supabase Auth
```

The browser talks to Supabase only to sign in. All data goes through the Express API, which verifies the Supabase access token and looks up the caller's permission level in the database. Row Level Security is on for every table with no policies, so the data can't be read directly with the public Supabase key.

## Run it locally

You need Node.js 22.22.2 or later in the 22.x line (or 24.15+), and a [Supabase](https://supabase.com) project. Use a new, empty one.

### 1. Install

```sh
git clone https://github.com/rorunsolu/Chronos-Ticketing-System.git
cd Chronos-Ticketing-System/backend
npm install
cd ../frontend
npm install
```

### 2. Add environment variables

`backend/.env.local`:

```ini
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_POSTGRESS_CONNECTION_STRING=postgresql://...
```

`POSTGRESS` is spelled with a double S in the code, so copy the name exactly. Get the connection string from **Connect** in the Supabase dashboard.

`frontend/.env.local`:

```ini
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key>
```

Vite can expose anything prefixed `VITE_` to the browser, so never put the connection string in this file.

### 3. Create the database tables

From `backend/`, link your Supabase project and apply the migrations:

```sh
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push
```

The project ref is the ID in your project's dashboard URL. `link` may ask for the database password you chose when creating the project.

### 4. Set up sign-in

In the Supabase dashboard, under **Authentication**:

- **Guest:** turn on **Allow anonymous sign-ins**.
- **Google (optional):** enable the Google provider with your own OAuth client, and add `http://localhost:5173/` to the redirect URLs.

The API verifies tokens with Supabase's public signing keys, so the project must use asymmetric JWT signing keys, not the legacy JWT secret.

### 5. Start both apps

In two terminals:

```sh
cd backend
npm run dev
```

```sh
cd frontend
npm run dev
```

Open <http://localhost:5173>. The API runs on port 8000, and Vite proxies `/api` to it.

To make an account an agent or admin, run this in the SQL editor:

```sql
update public.users set perm_level = 'agent' where email = 'you@example.com';
```

## Tests and checks

| Check | `backend/` | `frontend/` |
|---|---|---|
| Unit tests | `npm test` | `npm test` |
| Type check | `npx tsc --noEmit` | `npx tsc -b` |
| Lint | | `npm run lint` |
| Storybook | | `npm run storybook` |

The unit tests cover the business rules (permissions, SLA deadlines, filters) and don't need a database.

## Project structure

```
backend/
  src/routes, controllers, services   API; business logic lives in services
  supabase/migrations                 Database schema changes
frontend/
  src/pages, components               Screens and UI
  src/common                          Types and shared rules (SLA, filters, passwords)
```

## Status

In active development. Next up: reopening tickets, tracking first responses, and an admin screen for permission levels. Password changes are turned off until email delivery is set up.

- [PLAN.md](PLAN.md): roadmap
- [DECISIONS.md](DECISIONS.md): design decisions and the reasons behind them
