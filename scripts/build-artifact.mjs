/**
 * Assembles the ScaffoldOS demo walkthrough artifact: a self-contained HTML
 * body (styles inline, screenshots embedded as data URIs) matching the app's
 * slate + brand-blue visual language. Not part of the app.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const SHOTS = "/tmp/shots";
const OUT = "/home/user/AllHeightsWales-ScaffoldPro/docs/review/walkthrough.html";
mkdirSync(dirname(OUT), { recursive: true });

const img = (name) => `data:image/png;base64,${readFileSync(`${SHOTS}/${name}.png`).toString("base64")}`;

// Curated, grouped gallery.
const groups = [
  { title: "Sign in & dashboards", shots: [
    ["01-login", "Login — role-based access for the whole company"],
    ["02-dashboard", "Owner dashboard — live figures, role-aware quick actions"],
    ["03-operations", "Live operations — company-wide, real-time"],
  ]},
  { title: "Sales — CRM, estimating & quotes", shots: [
    ["04-leads", "Leads & sales pipeline across stages"],
    ["07-quotes", "Quotes — draft, sent, accepted, declined"],
    ["08-quote-detail", "Quote detail with digital acceptance & version history"],
  ]},
  { title: "Operations — jobs, planning, workforce", shots: [
    ["09-jobs", "Jobs across the lifecycle"],
    ["10-job-detail", "Live job dashboard — crew, materials, safety, profit, timeline"],
    ["11-planning", "Planning board with conflict warnings"],
    ["12-workers", "Workforce, qualifications & expiry alerts"],
    ["13-attendance", "Attendance & payroll-ready hours"],
  ]},
  { title: "Safety, compliance & the digital twin", shots: [
    ["14-scaffolds", "Scaffold register"],
    ["15-scaffold-twin", "Scaffold digital twin — QR scafftag, inspections, defects, timeline"],
    ["26-public-qr", "Public QR scafftag — safe, approved info only"],
    ["16-compliance", "Live compliance dashboard"],
  ]},
  { title: "Yard, inventory, fleet & procurement", shots: [
    ["17-yard", "Digital yard — stock, queues & AI forecast"],
    ["18-stock", "Stock item — QR & append-only movement ledger"],
    ["19-loadsheets", "Load sheets"],
    ["20-fleet", "Fleet"],
    ["21-vehicle", "Vehicle — defects, checks, fuel & compliance"],
    ["22-plant", "Plant & equipment (LOLER / PUWER)"],
    ["23-procurement", "Procurement — suppliers & purchase orders"],
  ]},
  { title: "Administration", shots: [
    ["24-audit", "Audit history — every action, attributable"],
    ["25-settings", "Settings"],
  ]},
  { title: "Worker mobile experience", shots: [
    ["27-mobile-myjobs", "My Jobs on a phone"],
    ["28-mobile-job", "Job details on a phone"],
    ["29-mobile-dashboard", "Dashboard on a phone"],
  ]},
];

const creds = [
  ["Company Owner", "owner@allheightswales.co.uk", "sees everything, incl. finances"],
  ["Contracts Manager", "contracts@allheightswales.co.uk", "jobs, CRM, safety (no finance)"],
  ["Health & Safety Manager", "hs@allheightswales.co.uk", "RAMS, inspections, compliance"],
  ["Supervisor", "supervisor@allheightswales.co.uk", "team jobs & safety, no finances"],
  ["Yard Manager", "yard@allheightswales.co.uk", "stock, load sheets, procurement"],
  ["Fleet Manager", "fleet@allheightswales.co.uk", "vehicles & plant"],
  ["Advanced Scaffolder", "scaffolder@allheightswales.co.uk", "assigned jobs & self-service (mobile)"],
  ["Apprentice", "apprentice@allheightswales.co.uk", "assigned jobs & self-service"],
  ["Labourer", "labourer@allheightswales.co.uk", "assigned jobs & self-service"],
  ["Customer", "customer@churchill-homes.co.uk", "customer role (portal is Phase 7)"],
];

const galleryHtml = groups.map((g) => `
  <section class="grp">
    <h2>${g.title}</h2>
    <div class="shots">
      ${g.shots.map(([n, cap]) => `
        <figure class="${n.startsWith("2") && n.includes("mobile") ? "mob" : ""}">
          <img loading="lazy" src="${img(n)}" alt="${cap}" />
          <figcaption>${cap}</figcaption>
        </figure>`).join("")}
    </div>
  </section>`).join("");

const credRows = creds.map(([r, e, note]) =>
  `<tr><td>${r}</td><td class="mono">${e}</td><td class="muted">${note}</td></tr>`).join("");

const html = `<style>
  :root{
    --bg:#f8fafc; --panel:#ffffff; --ink:#0f172a; --muted:#64748b; --line:#e2e8f0;
    --brand:#1d4ed8; --brand-soft:#eff6ff; --ok:#059669; --warn:#d97706; --crit:#dc2626;
    --shadow:0 1px 2px rgba(15,23,42,.06),0 8px 24px rgba(15,23,42,.05);
  }
  @media (prefers-color-scheme:dark){
    :root{ --bg:#0b1120; --panel:#0f172a; --ink:#e2e8f0; --muted:#94a3b8; --line:#1e293b;
      --brand:#60a5fa; --brand-soft:#0c1a33; --ok:#34d399; --warn:#fbbf24; --crit:#f87171;
      --shadow:0 1px 2px rgba(0,0,0,.4),0 10px 30px rgba(0,0,0,.35); }
  }
  :root[data-theme="dark"]{ --bg:#0b1120; --panel:#0f172a; --ink:#e2e8f0; --muted:#94a3b8; --line:#1e293b; --brand:#60a5fa; --brand-soft:#0c1a33; --ok:#34d399; --warn:#fbbf24; --crit:#f87171; --shadow:0 1px 2px rgba(0,0,0,.4),0 10px 30px rgba(0,0,0,.35); }
  :root[data-theme="light"]{ --bg:#f8fafc; --panel:#ffffff; --ink:#0f172a; --muted:#64748b; --line:#e2e8f0; --brand:#1d4ed8; --brand-soft:#eff6ff; --ok:#059669; --warn:#d97706; --crit:#dc2626; --shadow:0 1px 2px rgba(15,23,42,.06),0 8px 24px rgba(15,23,42,.05); }

  *{box-sizing:border-box}
  .wrap{font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
    background:var(--bg); color:var(--ink); margin:0 auto; max-width:1080px; padding:32px 20px 80px; line-height:1.55;}
  .mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:.86em;}
  .muted{color:var(--muted)}
  h1{font-size:clamp(1.7rem,4vw,2.3rem); font-weight:800; letter-spacing:-.02em; margin:0 0 4px; text-wrap:balance;}
  h2{font-size:1.05rem; font-weight:700; letter-spacing:-.01em; margin:0 0 14px; padding-bottom:8px; border-bottom:1px solid var(--line);}
  h3{font-size:.78rem; text-transform:uppercase; letter-spacing:.08em; color:var(--muted); margin:0 0 8px; font-weight:700;}
  a{color:var(--brand); text-decoration:none} a:hover{text-decoration:underline}
  .lead{color:var(--muted); font-size:1.02rem; margin:0 0 20px;}

  .pills{display:flex; flex-wrap:wrap; gap:8px; margin:16px 0 26px;}
  .pill{display:inline-flex; align-items:center; gap:6px; font-size:.8rem; font-weight:600; padding:5px 11px; border-radius:999px; background:var(--panel); border:1px solid var(--line); box-shadow:var(--shadow);}
  .dot{width:7px;height:7px;border-radius:50%;background:var(--ok)}

  .panel{background:var(--panel); border:1px solid var(--line); border-radius:14px; box-shadow:var(--shadow); padding:20px 22px; margin:0 0 22px;}
  .note{border-left:3px solid var(--brand);}
  .cols{display:grid; grid-template-columns:1fr; gap:22px;}
  @media(min-width:820px){ .cols{grid-template-columns:1fr 1fr;} }

  table{width:100%; border-collapse:collapse; font-size:.9rem;}
  th,td{text-align:left; padding:8px 10px; border-bottom:1px solid var(--line); vertical-align:top;}
  th{font-size:.72rem; text-transform:uppercase; letter-spacing:.06em; color:var(--muted);}
  .tabwrap{overflow-x:auto;}

  ul.tight{margin:0; padding-left:18px;} ul.tight li{margin:3px 0;}
  .cred-note{margin-top:12px; font-size:.86rem;}
  .kbd{font-family:ui-monospace,monospace; background:var(--brand-soft); color:var(--brand); border:1px solid var(--line); border-radius:6px; padding:1px 7px; font-size:.82em;}

  .grp{margin:34px 0 0;}
  .shots{display:grid; grid-template-columns:1fr; gap:18px; margin-top:14px;}
  figure{margin:0; background:var(--panel); border:1px solid var(--line); border-radius:14px; overflow:hidden; box-shadow:var(--shadow);}
  figure img{display:block; width:100%; height:auto;}
  figcaption{padding:10px 14px; font-size:.86rem; color:var(--muted); border-top:1px solid var(--line);}
  figure.mob{max-width:390px;}
  @media(min-width:820px){ .shots{grid-template-columns:repeat(3,1fr); align-items:start;} .shots:has(figure.mob){grid-template-columns:repeat(3,minmax(0,390px));} }

  .footer{margin-top:40px; padding-top:18px; border-top:1px solid var(--line); color:var(--muted); font-size:.85rem;}
</style>

<div class="wrap">
  <header>
    <h1>ScaffoldOS — Demo &amp; Review Build</h1>
    <p class="lead">All Heights Wales Ltd · a Swansea scaffolding contractor · Phases&nbsp;1–5 complete</p>
    <div class="pills">
      <span class="pill"><span class="dot"></span>61 unit &amp; integration tests pass</span>
      <span class="pill"><span class="dot"></span>7 Playwright E2E tests pass</span>
      <span class="pill"><span class="dot"></span>Production build compiles</span>
      <span class="pill"><span class="dot"></span>Type-check clean</span>
    </div>
  </header>

  <div class="panel note">
    <h3>How to open the live app</h3>
    <p style="margin:0 0 10px;">This is a visual walkthrough of the <em>running</em> application. The demo runs inside an isolated build environment that can't expose a public URL, so to click through it live, run it locally:</p>
    <ul class="tight">
      <li>Requirements: Node&nbsp;20+, PostgreSQL&nbsp;14+.</li>
      <li><span class="kbd">npm install</span> → <span class="kbd">cp .env.example .env</span> (set <span class="mono">DATABASE_URL</span>, <span class="mono">AUTH_SECRET</span>)</li>
      <li><span class="kbd">npm run db:migrate</span> → <span class="kbd">npm run db:seed</span> → <span class="kbd">npm run dev</span></li>
      <li>Open <span class="mono">http://localhost:3000</span> and sign in with any account below.</li>
    </ul>
  </div>

  <div class="cols">
    <div class="panel">
      <h2>Demo logins</h2>
      <div class="tabwrap">
        <table>
          <thead><tr><th>Role</th><th>Email</th><th>Sees</th></tr></thead>
          <tbody>${credRows}</tbody>
        </table>
      </div>
      <p class="cred-note muted">Password for every demo account: <span class="mono">Password123!</span> — demo-only, not a production credential. Platform super-admin: <span class="mono">admin@scaffoldos.app</span>.</p>
    </div>
    <div class="panel">
      <h2>What's in the demo data</h2>
      <ul class="tight">
        <li><strong>5 jobs</strong> across the lifecycle: on-hire, in-progress, scheduled, dismantle-requested, completed.</li>
        <li><strong>Leads</strong> in every pipeline stage; quotes in draft / sent / accepted / declined.</li>
        <li><strong>Scaffold digital twins</strong> with QR tags, initial + 7-day inspections, and a raised-then-closed defect.</li>
        <li><strong>RAMS</strong> approved &amp; worker-signed, toolbox talks, a site induction, signed handovers.</li>
        <li><strong>Workforce</strong> with CISRS/CSCS cards (some expiring), holidays, attendance &amp; payroll hours.</li>
        <li><strong>Yard</strong> stock with reservations, load sheets, damaged &amp; low-stock lines, movement ledger.</li>
        <li><strong>Fleet</strong> (van, lorry, trailer) with an expired MOT &amp; a defect; <strong>plant</strong> with LOLER/PAT due.</li>
        <li><strong>Suppliers</strong> + a received PO and an outstanding one; full <strong>audit trail</strong>.</li>
      </ul>
      <p class="cred-note muted">Everything is interconnected — no disconnected records.</p>
    </div>
  </div>

  <h2 style="margin-top:34px;">Interface walkthrough</h2>
  <p class="lead" style="margin-top:-6px;">Screenshots captured from the running, fully-seeded application.</p>
  ${galleryHtml}

  <div class="footer">
    <p>Role permissions are enforced everywhere: supervisors can't see finances, workers see only assigned work and self-service, the public QR view reveals only approved safety information, and no user can reach another company's data. Deferred to later phases: customer portal &amp; notifications (7), invoicing &amp; payments (6), AI copilot (8), white-label &amp; billing (9). Photos currently store data URLs pending the Phase&nbsp;7 storage service.</p>
  </div>
</div>`;

writeFileSync(OUT, html);
console.log(`Wrote ${OUT} (${(Buffer.byteLength(html) / 1e6).toFixed(2)} MB)`);
