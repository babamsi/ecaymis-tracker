# eCaymis Launch Tracker

A small web app for tracking the three meetings and the National Launch in SHIA's Board request:

- CN-01 Takaful, Zakat and Waqf
- CN-03 Workforce insurance
- CN-02 eCaymis training
- DQ National Launch, with its 45 tasks from the 20-day activity plan

Each event opens only when the one before it is complete. People get a personal link instead of a login, move their own tasks on the board and file reports, with photos, from their phone. Reports typed with no connection are sent when it returns.

Everything runs on free plans:

| Part | Service |
| --- | --- |
| The app | GitHub Pages |
| The rules and data | Cloudflare Worker + D1 (SQLite) |

No card is needed for either.

```
docs/      the app GitHub Pages publishes (no build step)
worker/    the Cloudflare Worker (API, rules, database set-up)
test/      local tests: node --no-warnings test/api.test.mjs
```

## 1. Cloudflare: database and Worker (about 10 minutes, all in the browser)

1. Sign up or sign in at **dash.cloudflare.com**. The free plan is enough.

2. **Create the database.**
   1. Go to **Storage & databases → D1 SQL database → Create database**.
   2. Name it `ecaymis-tracker`.
   3. Under **Data location**, choose **Specify jurisdiction → European Union**. This keeps the data stored in the EU. It cannot be changed later.
   4. Select **Create**.

3. **Create the Worker.**
   1. Go to **Workers & Pages → Create → Worker**.
   2. Name it `ecaymis-tracker` and select **Deploy**.
   3. Select **Edit code**, delete what is there, and paste the whole of `worker/worker.js`.
   4. Select **Deploy**.

4. **Connect the database.**
   1. In the Worker, go to **Settings → Bindings → Add → D1 database**.
   2. Set the variable name to `DB` and pick `ecaymis-tracker`.
   3. Save.

5. **Add the settings.** In **Settings → Variables and secrets**, add the three entries below, then **Deploy**.

   | Name | Type | Value |
   | --- | --- | --- |
   | `ADMIN_KEY` | Secret | A long random key, at least 24 characters. To make one, open any browser, press F12, choose Console, and type `crypto.randomUUID() + crypto.randomUUID()`. |
   | `ADMIN_NAME` | Text | `Suheyb Abdulwahid` |
   | `ALLOWED_ORIGIN` | Text | `https://YOUR-GITHUB-USERNAME.github.io` |

6. Copy the Worker's address from the Worker's page, for example `https://ecaymis-tracker.your-name.workers.dev`. Opening it should show `{"service":"ecaymis-launch-tracker","ok":true}`.

## 2. GitHub Pages: the app

1. Create a **public** repository, for example `ecaymis-tracker`. On GitHub's free plan, Pages needs a public repository. The code holds no data and no keys.
2. Upload this whole folder.
3. Edit `docs/config.js` and set `api` to the Worker address from step 1.6.
4. Go to **Settings → Pages**, choose **Deploy from a branch → main → /docs**, and save.
5. After a minute the site is live at `https://YOUR-GITHUB-USERNAME.github.io/ecaymis-tracker/`.

## 3. First use

1. Open your admin link: `https://YOUR-GITHUB-USERNAME.github.io/ecaymis-tracker/#/k/YOUR-ADMIN_KEY`.
   - The first visit sets up the database in three quick automatic steps.
   - The four events, their objectives and outputs, the launch's ten budget lines and the 45 launch tasks are already loaded.
   - The link is remembered on that device, and the key is removed from the address bar.
2. Go to **People** (Dadka) and add each person. The app shows their link once: copy it or press **Send on WhatsApp**. Use **New link** if a link is lost or forwarded; the old one stops at once.
3. Give the DG a **Viewer** link. Viewers see everything and can print the Board report, but change nothing.
4. For each event:
   1. Fill **Plan**: date, place, outputs and your own sections.
   2. Add **Budget** lines with the person responsible.
   3. Add tasks on the **Board** and assign them.
   4. Press **Start**. This fixes the planned budget as the baseline.
5. When every check in **Close-out** is green, press **Mark complete**. These are the checks:
   - no open tasks;
   - every output has evidence;
   - every budget line has its spending, zero included.

   The event becomes read-only and the next one unlocks.
6. **Board report** prints the report to the Board, or saves it as a PDF. It also downloads:
   - CSV files;
   - a full JSON backup;
   - a spec file for the SHIA document kit. `python scripts/build.py board-report-spec.json` turns that spec into a branded PDF; fill in the reference first.

## Rules the Worker enforces, and the database repeats as triggers

- A meeting opens only when the one before it is complete: CN-01, then CN-03, then CN-02.
- Launch preparation runs from day 1. The launch itself completes only after all three meetings are complete.
- An event completes only when it has no open tasks, every output has evidence and every budget line has its spending.
- A complete event is read-only. You can reopen it with a written reason, but only while the next meeting is still locked.
- Planned lines cannot exceed the approved budget unless you set an override with a reason.
- Members change and report only on their own tasks. Viewers change nothing. Tasks are dropped with a reason, never deleted. Every change is logged.
- Launch due dates are counted back from the launch date: day 20 of the activity plan is the day before the launch.

## Good to know

- **Backups:** download the JSON from Board report each day. D1 can also restore the database to any point in the last 7 days.
- **Personal data:** only names, roles and an optional phone number are kept. Ask people not to photograph ID cards. The data sits in Cloudflare's EU storage, so record the transfer basis under Articles 30–31 of the Data Protection Act 2023.
- **Links work like passwords:** do not post them in group chats. If your ADMIN_KEY leaks, change it in Cloudflare; the old admin link stops working.
- **Language:** `docs/config.js` sets the first language (`so` or `en`). Everyone can switch with SO/EN at the top.
- **Command line instead of the dashboard:** use `worker/wrangler.toml`; the steps are at the top of that file.
- **Try it on your own computer first** (Node 22 or newer):
  1. Run `node --no-warnings test/dev-server.mjs`.
  2. Open `http://localhost:8787/#/k/local-admin-key-0123456789abcdef`.

  This runs the real Worker over a local SQLite file. `node --no-warnings test/api.test.mjs` runs the 62 rule checks.
