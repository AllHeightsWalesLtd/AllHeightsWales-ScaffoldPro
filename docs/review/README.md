# Demo & Review Build (Phases 1–5)

This directory supports the pre–Phase 6 demonstration and review build of
ScaffoldOS for **All Heights Wales Ltd**. It is not part of the runtime app.

## Running the demo locally

```bash
npm install
cp .env.example .env          # defaults point at the local Postgres
npm run db:migrate            # apply Prisma migrations
npm run db:seed               # build the All Heights Wales demo tenant
npm run dev                   # http://localhost:3000
```

Every demo user shares the password **`Password123!`**. Sign in as
`owner@allheightswales.co.uk` for the full picture, or use any of the
per-role accounts listed in the walkthrough.

## Regenerating the review assets

- `node scripts/capture-demo.mjs` — drives the running app with Playwright and
  writes ~29 screenshots to `/tmp/shots` (desktop owner, public QR, mobile
  worker).
- `node scripts/build-artifact.mjs` — assembles the self-contained
  `walkthrough.html` (screenshots embedded as data URIs). The generated file is
  git-ignored because it is large and reproducible.

## What the demo data covers

Interconnected golden-thread data driven through the real services: leads at
every pipeline stage, quotes (draft/sent/accepted/declined), jobs across all
statuses, scaffolds with digital twins + QR + inspections + defects, RAMS /
toolbox talks / inductions / handovers, GPS attendance, qualifications and
absences, vehicles and plant with LOLER/PUWER checks, stock with reservations /
load sheets / damage, suppliers and purchase orders, and a full audit trail —
all correctly linked so records reference one another.
