**Live demo:** https://job-portal-demortali.onrender.com (the first visit can take a minute to load)

# Openings: a job portal

Candidates search jobs, apply with a resume and follow each application. Recruiters post jobs and move
applicants through hiring stages. Admins manage users and close jobs.

**Built with** React 19, TypeScript, Node.js, Express 5 and PostgreSQL 16.

## Run it

You need Node.js 22.12 or newer and Docker (running). On Windows, use Command Prompt.

```bash
docker compose up -d --wait
npm install
npm run setup
npm run dev
```

| Open | Address |
|---|---|
| The app | http://localhost:5173 |
| API docs | http://localhost:4000/api/docs |
| Emails the app sent | http://localhost:8025 |

`npm run setup` creates `server/.env`, builds the tables and loads demo data. Running it again resets the demo data.

**Demo logins** (password `demo-password`): `candidate1@example.com` to `candidate8@example.com`,
`owner1@example.com` to `owner5@example.com` for recruiters, and `admin@example.com`.

## Commands

| Command | What it does |
|---|---|
| `npm test` | Unit, database and API tests, on a separate test database |
| `npm run test:e2e` | Full hiring flow in a real browser. First run `npx playwright install chromium` |
| `npm run typecheck` | TypeScript checks |
| `npm run db:benchmark` | Times the search queries on 100,000 jobs, with and without indexes |
| `docker compose --profile app up --build` | The production build, at http://localhost:4000 |

## How it is organized

```
server/
  migrations/        database tables, constraints and indexes
  src/modules/       one folder per feature: routes, service, repository, schemas
  src/http/          route definition, validation, errors, pagination, API docs
  src/jobs/          email queue and hourly cleanup
  src/storage/       private resume storage
  tests/
client/src/
  api/               fetch client, token refresh, shared types
  features/          pages, grouped by who uses them
  ui/                shared components
e2e/                 browser tests
```

A request goes **route → service → repository**. Routes describe the endpoint, services hold the business rules,
and repositories hold the SQL. Start reading at `server/src/modules/applications`.

## Data model

```mermaid
erDiagram
  users ||--o| candidate_profiles : has
  users ||--o{ company_members : "belongs to"
  users ||--o{ refresh_tokens : holds
  companies ||--o{ company_members : has
  companies ||--o{ jobs : posts
  jobs ||--o{ job_skills : needs
  skills ||--o{ job_skills : "used in"
  candidate_profiles ||--o{ resumes : uploads
  candidate_profiles ||--o{ applications : submits
  jobs ||--o{ applications : receives
  resumes ||--o{ applications : "sent with"
  applications ||--o{ application_status_history : logs
  candidate_profiles ||--o{ saved_jobs : saves
  jobs ||--o{ saved_jobs : "saved in"
```

## Design decisions

**Database**
- Roles are checked by foreign keys: `candidate_profiles` and `company_members` reference `users (id, role)`.
- `applications` references `resumes (id, candidate_id)`, so you can only apply with your own resume.
- A resume that was sent cannot be erased, only hidden. The employer keeps what they received.

**API**
- Each endpoint is defined once with its access rule, validation and response shape. The API docs are generated
  from that definition, and the React app imports the same types.
- Pages use a cursor (sort key + id) instead of `OFFSET`, so deep pages stay fast and new jobs do not shift results.

**Security**
- Access tokens last 15 minutes and live in memory. Refresh tokens are in an `httpOnly` cookie, stored hashed,
  and work once. Reusing an old one ends that login.
- Records from another company return "not found", so outsiders cannot learn that they exist.
- Uploads are checked by their content. Resumes open only through a link that lasts 5 minutes.

**Hiring stages**
- `applied → shortlisted → interview → offered → hired`, one step at a time. Allowed moves are in one file, `workflow.ts`.
- The row is locked during a move, so two recruiters clicking at once cannot both succeed.

**Background work**
- The queue is stored in PostgreSQL (pg-boss). An email is queued in the same transaction as the application,
  so there is never an email for an application that was not saved. Failed emails are retried.

**Known limits**
- Resumes are on local disk, and rate limits are counted in memory. Running several servers would need object
  storage (write another `Storage` class) and a shared rate-limit store.
- A deactivated user keeps access until their access token expires, up to 15 minutes.
- There is no email verification or password reset yet.

## Deploy it

The `Dockerfile` builds one container that serves both the API and the React app, and runs migrations on start.
Any host that runs a container with PostgreSQL will do. It needs:

| Setting | Value |
|---|---|
| `DATABASE_URL` | Your PostgreSQL address |
| `JWT_SECRET` | A random value of 32 or more characters. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `APP_URL` | The public `https://` address |
| `TRUST_PROXY` | `1` if the host puts one proxy in front of the app, as most do |
| `SMTP_URL`, `MAIL_FROM` | Your email provider. Without them, emails are only noted in the log |
| A persistent volume at `/data` | Keeps uploaded resumes between deployments |

Use `/health/ready` as the health check. Logs are JSON, and each error response carries a `requestId` you can search for.

To load demo data, run the seed from your computer against the hosted database with `ALLOW_SEED=true` and your own
`SEED_PASSWORD`. **It deletes all existing data first**, and resume downloads for seeded candidates will not work there
because the files stay on your computer.
