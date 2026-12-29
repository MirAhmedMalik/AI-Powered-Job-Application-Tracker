# JobTracker — organize your job hunt

A full-stack job application tracker with a Kanban pipeline, calendar, analytics, email reminders and AI tools (CV match score, cover letters, interview questions).

**Stack:** React 18 (Vite) · Tailwind CSS v4 · Radix UI · React Router 7 · Recharts · lucide-react · Node.js · Express · MongoDB Atlas (Mongoose) · JWT · Nodemailer + node-cron · Claude API

---

## Screenshots

### 1. Open the app

Click **Try demo** to explore with sample data, no sign-up needed.

![Open the app](docs/01-landing.png)

### 2. Check your dashboard

See reply rate, interview rate, your pipeline and what is due next.

![Check your dashboard](docs/02-dashboard.png)

### 3. Manage applications

Drag jobs between Saved, Applied, Interview, Offer and Rejected.

![Manage applications](docs/03-jobs-board.png)

### 4. Open a job

Keep notes, the job description, interviews and contacts in one place.

![Open a job](docs/04-job-details.png)

### 5. Review your progress

Find out which sources get replies and how far applications go.

![Review your progress](docs/05-analytics.png)

### 6. Plan ahead

View follow-ups and interviews by month.

![Plan ahead](docs/06-calendar.png)

### 7. Prepare with AI

Check your CV match, write a cover letter or practise interview questions. The demo shows sample answers.

![Prepare with AI](docs/07-ai-tools.png)

---

## Features

**Tracking**
- Kanban board with drag and drop + List view (table) with sort and pagination
- Search and filters (status, job type, priority, source, starred), saved in the URL
- Job fields: company, role, location, remote/onsite/hybrid, salary range + currency, priority, source (LinkedIn, Rozee, referral…), link, description, notes
- Contacts per job (name, role, email, phone)
- Interviews per job (date/time, mode, link/location, notes)
- Automatic status history timeline
- Favorites (star), CSV export (Excel-safe)

**Insight**
- Dashboard: response rate, interview rate, offers, pipeline, recent jobs, upcoming events
- Analytics: weekly applications, status donut, funnel, best sources, job types
- Calendar: month view of follow-ups and interviews + agenda

**Automation & AI**
- Email reminders on follow-up day and within 24 h before interviews (daily cron, Karachi time)
- AI match score, cover letter generator, interview question coach (optional `ANTHROPIC_API_KEY`)

**UX**
- Landing page, auth pages, 404, settings (name, password, theme)
- Dark / light / system theme, mobile-first, sidebar on desktop and bottom nav on phones
- Loading skeletons, toasts, empty states, confirm dialogs, keyboard + screen-reader friendly

**Job agent** (backend ready, pages follow in a later phase)
- CV upload (PDF or DOCX, max 5 MB) read into skills, education, projects and experience; edit, download and delete it
- Job ads from Remotive, Remote OK, Greenhouse and Lever boards (Adzuna optional), always credited with a link back
- Add a job by link; Rozee.pk, Indeed and LinkedIn are never opened automatically
- Background tasks with status, time limits and retries

**Security**
- Short access token (15 min, memory only) + rotating refresh token in an httpOnly cookie; reused old tokens end the session
- bcrypt hashing, password rules (length, common and personal passwords refused), changing it logs out other devices
- Every job query is scoped to its owner (tested)
- helmet, strict CORS, rate limits per user, per IP and per account
- zod validation on every route, NoSQL-injection protection, CSV formula guard
- Environment checked at startup, request log without personal data, safe error messages with a request id

---

## Project structure

```
client/
  src/
    components/
      ui/          design system: buttons, inputs, modal, badges, skeletons
      layout/      AppLayout (sidebar + bottom nav), AuthLayout, route guards
      jobs/        JobCard, KanbanBoard, JobTable, JobFilters, modals
      charts/      Recharts + HTML bar charts
      marketing/   product previews for the public pages
    context/       Auth, Theme, Toast, Confirm
    hooks/         useFetch, useDebounce, useJobActions
    lib/           constants, formatting, calendar events
    pages/         Landing, Login, Register, Dashboard, Jobs, JobDetails,
                   Analytics, Calendar, AiTools, Settings, NotFound
    services/      api (axios), jobs, ai
agent/             Python FastAPI service: CV reading, job feeds (see agent/README.md)
server/
  app.js           Express app (no listen), server.js starts it
  config/          environment check, MongoDB connection
  demo/            demo sandbox and sample data
  controllers/     auth, jobs, ai
  middleware/      auth, rate limits, request log, sanitize, error handler
  models/          User, Job, Session, Cv, Posting, FeedState, AgentTask
  routes/          /api/auth, /api/jobs, /api/ai
  services/        tokens and sessions, background tasks, feeds, agent client, Claude API, mailer
  utils/           validators (zod), passwords, stats, CSV, reminders (cron), logger
  scripts/         demo seed, database test runner
  tests/           unit tests, and *.db.test.js that need MongoDB
```

---

## Run locally

Requirements: Node.js 20+ and a free MongoDB Atlas cluster.

```bash
# 1) API
cd server
cp .env.example .env        # Windows: copy .env.example .env  — then fill in your values
npm install
npm run dev                 # http://localhost:5000

# 2) Web app (new terminal)
cd client
npm install
npm run dev                 # http://localhost:5173
```

### Tests

- `npm test` (in `server/`): unit and route tests, no database needed
- `npm run test:db`: everything, including auth and job tests on a real MongoDB. It uses your cluster with a **separate** database, `jobtracker_test`, and removes its collections at the end. Set `TEST_MONGO_URI` to use another one (the name must end in `_test`).
- GitHub Actions (`.github/workflows/ci.yml`) runs all tests with a MongoDB container, builds the client, and builds the Docker image on every push.

### Docker (optional)

`docker build -t jobtracker-api ./server`, or `docker compose up --build` for the API plus a local MongoDB (set `JWT_SECRET` first).

### Demo account

"Try demo" on the landing page opens a private throwaway account filled with sample data. Each visitor gets their own copy, it is deleted by MongoDB after 2 hours (TTL index), it sends no emails, and AI tools return fixed sample answers so it can not spend your Claude credits.

- `npm run demo:seed` (in `server/`): create one demo account to check that seeding works
- `npm run demo:clean`: delete all demo accounts now (real accounts are never touched)
- `DEMO_ENABLED=false` in `server/.env`: turn the demo off

### Environment variables (`server/.env`)

| Name | Required | Notes |
|---|---|---|
| `MONGO_URI` | yes | Atlas connection string |
| `JWT_SECRET` | yes | 32+ random characters (16 is the minimum) |
| `COOKIE_SAMESITE` | optional | `lax` (default, one domain) or `none` (API on another domain) |
| `TRUST_PROXY` | optional | proxies in front of the API: `1` Render (default), `2` Vercel rewrite + Render |
| `CLIENT_URL` | yes in prod | frontend URL(s) allowed by CORS, comma separated |
| `AGENT_URL`, `AGENT_SECRET` | optional | the Python agent, see `agent/README.md` |
| `EMAIL_USER`, `EMAIL_PASS` | optional | Gmail + 16-letter App Password for reminders |
| `REMINDER_CRON` | optional | default `0 9 * * *` (9 AM Karachi). Use `* * * * *` to test |
| `ANTHROPIC_API_KEY` | optional | enables AI tools |
| `CLAUDE_MODEL` | optional | default `claude-haiku-5-5` |

---

## API overview

| Method | Path | |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | rate-limited |
| POST | `/api/auth/demo` | private demo account, rate-limited |
| POST | `/api/auth/refresh`, `/api/auth/logout` | cookie session; needs the `X-Requested-With: jobtracker` header |
| GET / PUT | `/api/auth/me` | profile |
| PUT | `/api/auth/password` | change password, logs out other devices |
| GET | `/api/health`, `/api/health/ready` | process up, database reachable |
| GET | `/api/jobs` | filters, sort, `page`, `limit` (max 50); returns `{ items, total, page, pages, limit }` with short cards |
| GET | `/api/jobs/board` | first cards per column + real totals |
| GET | `/api/jobs/events` | `from`, `to`, `overdue=1`: follow-ups and interviews in a range |
| GET | `/api/jobs/options` | company + role list for pickers |
| POST | `/api/jobs` | create |
| GET / PUT / DELETE | `/api/jobs/:id` | PUT accepts partial updates |
| PATCH | `/api/jobs/:id/star` | toggle favorite |
| GET | `/api/jobs/stats` | dashboard + analytics numbers; optional `days=30` or `90` |
| GET | `/api/jobs/export` | CSV download |
| GET / POST / DELETE | `/api/cv` | your CV; POST body = the file, header `X-File-Name` |
| PUT / GET | `/api/cv/profile`, `/api/cv/file` | correct the profile, download the file |
| GET | `/api/postings`, `/api/postings/:id`, `/api/postings/sources` | job ads (public), with credits |
| POST | `/api/postings/refresh`, `/api/postings/link` | refresh feeds, look at a pasted link |
| GET | `/api/tasks/:id` | status of background work |
| GET | `/api/ai/status` | is AI configured? |
| POST | `/api/ai/match`, `/api/ai/cover-letter`, `/api/ai/interview-questions` | rate-limited |

---

## Deploy (free tiers)

### 1. MongoDB Atlas
Network Access → add `0.0.0.0/0` (Render IPs change). Copy the connection string.

### 2. API on Render
1. Push the repo to GitHub (make sure `.env` is **not** committed).
2. Render → **New → Web Service** → pick the repo.
3. Root directory `server`, build `npm ci --omit=dev`, start `npm start`, health check `/api/health`.
4. Add environment variables: `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL` (your Vercel URL, no trailing slash), plus the optional ones.
5. Deploy and open `https://<your-api>.onrender.com/api/health` — you should see `{"ok":true}`.

(Or use the included `render.yaml` with **New → Blueprint**.)

> Free Render services sleep after 15 min idle; the first request can take ~30 s. Cron reminders only run while the service is awake — for reliable reminders use a paid instance or ping `/api/health` with a free uptime monitor.

### 3. Web app on Vercel
1. Vercel → **Add New → Project** → pick the repo.
2. Root directory `client`, framework **Vite** (build `npm run build`, output `dist`).
3. In `client/vercel.json`, replace `YOUR-API.onrender.com` with your Render address. Do **not** set `VITE_API_URL`: browser calls then stay on one domain, so the login cookie works in every browser.
4. Deploy. The second rewrite makes page refreshes on `/jobs/...` work.
5. Copy the Vercel URL back into Render's `CLIENT_URL` and redeploy the API.

---

## Upgrading from v1

Old jobs keep working: new fields are optional, and jobs without a status history show a single "Added" entry. Existing accounts keep their current password. After the v3 update everyone logs in once more, because old browser tokens are no longer accepted.
