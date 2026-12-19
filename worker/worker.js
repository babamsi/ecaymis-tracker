/*
 * eCaymis Launch Tracker · API
 * Cloudflare Worker + D1 (SQLite). Free plan.
 *
 * Bindings and variables (Worker → Settings):
 *   DB              D1 database binding (required)
 *   ADMIN_KEY       secret, 24+ random characters; your admin link is <site>/#/k/<ADMIN_KEY>
 *   ADMIN_NAME      your name as it appears in reports (optional)
 *   ALLOWED_ORIGIN  the site address, e.g. https://<account>.github.io (optional; "*" if unset)
 *
 * The database sets itself up on first use, in three short steps (one per request),
 * so it stays inside the free plan's per-request query limit.
 */

const SCHEMA_STAGES = 3;

/* ---------- schema ---------- */

const TABLES = [
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)`,
  `CREATE TABLE IF NOT EXISTS person (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    title TEXT,
    phone TEXT,
    access TEXT NOT NULL DEFAULT 'member' CHECK (access IN ('admin','member','viewer')),
    link_hash TEXT NOT NULL UNIQUE,
    is_owner INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS event (
    id INTEGER PRIMARY KEY,
    seq INTEGER NOT NULL UNIQUE,
    code TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL CHECK (kind IN ('meeting','launch')),
    title TEXT NOT NULL,
    official_name TEXT,
    status TEXT NOT NULL DEFAULT 'locked' CHECK (status IN ('locked','planning','running','complete')),
    event_date TEXT, time_from TEXT, time_to TEXT,
    date_note TEXT,
    location TEXT,
    participants INTEGER,
    participants_note TEXT,
    approved_cents INTEGER NOT NULL,
    override_cents INTEGER NOT NULL DEFAULT 0,
    override_reason TEXT,
    purpose TEXT,
    importance TEXT,
    started_at TEXT, completed_at TEXT,
    reopen_reason TEXT,
    version INTEGER NOT NULL DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS section (
    id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES event(id),
    title TEXT NOT NULL, body TEXT, position REAL NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS objective (
    id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES event(id),
    text TEXT NOT NULL, position REAL NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS output (
    id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES event(id),
    text TEXT NOT NULL, evidence TEXT, position REAL NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS milestone (
    id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES event(id),
    title TEXT NOT NULL, day_from INTEGER, day_to INTEGER, due_date TEXT,
    position REAL NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS budget_line (
    id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES event(id),
    item TEXT NOT NULL,
    planned_cents INTEGER NOT NULL CHECK (planned_cents >= 0),
    baseline_cents INTEGER,
    responsible_id INTEGER REFERENCES person(id),
    actual_cents INTEGER CHECK (actual_cents IS NULL OR actual_cents >= 0),
    note TEXT,
    position REAL NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS task (
    id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL REFERENCES event(id),
    milestone_id INTEGER REFERENCES milestone(id),
    workstream TEXT,
    title TEXT NOT NULL,
    details TEXT,
    assignee_id INTEGER REFERENCES person(id),
    due_date TEXT,
    status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','doing','blocked','done','dropped')),
    drop_reason TEXT,
    position REAL NOT NULL DEFAULT 0,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK (status <> 'dropped' OR drop_reason IS NOT NULL)
  )`,
  `CREATE TABLE IF NOT EXISTS report (
    id INTEGER PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES task(id),
    person_id INTEGER NOT NULL REFERENCES person(id),
    body TEXT NOT NULL,
    new_status TEXT CHECK (new_status IN ('doing','blocked','done')),
    spent_cents INTEGER CHECK (spent_cents IS NULL OR spent_cents >= 0),
    budget_line_id INTEGER REFERENCES budget_line(id),
    links TEXT,
    corrects_id INTEGER REFERENCES report(id),
    client_id TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK (spent_cents IS NULL OR budget_line_id IS NOT NULL)
  )`,
  `CREATE TABLE IF NOT EXISTS attachment (
    id INTEGER PRIMARY KEY,
    report_id INTEGER NOT NULL REFERENCES report(id),
    name TEXT, mime TEXT, bytes INTEGER,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS audit (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL DEFAULT (datetime('now')),
    actor_id INTEGER,
    action TEXT NOT NULL, entity TEXT NOT NULL, entity_id INTEGER,
    before_json TEXT, after_json TEXT, reason TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS ix_task_event ON task(event_id, status)`,
  `CREATE INDEX IF NOT EXISTS ix_task_assignee ON task(assignee_id)`,
  `CREATE INDEX IF NOT EXISTS ix_report_task ON report(task_id)`,
  `CREATE INDEX IF NOT EXISTS ix_attachment_report ON attachment(report_id)`,
  `CREATE INDEX IF NOT EXISTS ix_audit_actor ON audit(actor_id, at)`,
  `INSERT OR REPLACE INTO meta(key, value) VALUES ('stage', '1')`,
];

const CHILD_TABLES = ['section', 'objective', 'output', 'milestone', 'budget_line', 'task'];

const TRIGGERS = [
  // Rule 1 · a meeting leaves "locked" only when the event before it is complete (the launch is exempt)
  `CREATE TRIGGER IF NOT EXISTS gate_sequence BEFORE UPDATE OF status ON event
   WHEN OLD.status = 'locked' AND NEW.status <> 'locked' AND NEW.kind = 'meeting' AND NEW.seq > 1
    AND (SELECT status FROM event WHERE seq = NEW.seq - 1) <> 'complete'
   BEGIN SELECT RAISE(ABORT, 'LOCKED: the event before this one is not complete'); END`,
  // Rule 2 · complete only from "running" with every check met; the launch also needs all meetings complete
  `CREATE TRIGGER IF NOT EXISTS gate_complete BEFORE UPDATE OF status ON event
   WHEN NEW.status = 'complete' AND OLD.status <> 'complete' AND (
        OLD.status <> 'running'
     OR EXISTS (SELECT 1 FROM task WHERE event_id = NEW.id AND status IN ('todo','doing','blocked'))
     OR EXISTS (SELECT 1 FROM output WHERE event_id = NEW.id AND COALESCE(evidence,'') = '')
     OR EXISTS (SELECT 1 FROM budget_line WHERE event_id = NEW.id AND actual_cents IS NULL)
     OR (NEW.kind = 'launch' AND EXISTS (SELECT 1 FROM event WHERE kind = 'meeting' AND status <> 'complete')))
   BEGIN SELECT RAISE(ABORT, 'NOT_READY: completion checks not met'); END`,
  // Rule 3 · a complete event is read-only, except a reopen that carries a new written reason
  `CREATE TRIGGER IF NOT EXISTS complete_is_final BEFORE UPDATE ON event
   WHEN OLD.status = 'complete'
    AND NOT (NEW.status = 'running' AND NEW.reopen_reason IS NOT NULL AND NEW.reopen_reason IS NOT OLD.reopen_reason)
   BEGIN SELECT RAISE(ABORT, 'READ_ONLY: this event is complete'); END`,
  // Reports only while the event is open
  `CREATE TRIGGER IF NOT EXISTS report_open BEFORE INSERT ON report
   WHEN (SELECT e.status FROM event e JOIN task t ON t.event_id = e.id WHERE t.id = NEW.task_id) NOT IN ('planning','running')
   BEGIN SELECT RAISE(ABORT, 'CLOSED: this event is not open'); END`,
  // Rule 5 · planned lines may not exceed the approved budget plus any logged override
  `CREATE TRIGGER IF NOT EXISTS budget_ceiling_ins BEFORE INSERT ON budget_line
   WHEN (SELECT COALESCE(SUM(planned_cents),0) FROM budget_line WHERE event_id = NEW.event_id) + NEW.planned_cents
      > (SELECT approved_cents + override_cents FROM event WHERE id = NEW.event_id)
   BEGIN SELECT RAISE(ABORT, 'OVER_BUDGET: planned lines exceed the approved amount'); END`,
  `CREATE TRIGGER IF NOT EXISTS budget_ceiling_upd BEFORE UPDATE OF planned_cents ON budget_line
   WHEN (SELECT COALESCE(SUM(planned_cents),0) FROM budget_line WHERE event_id = NEW.event_id AND id <> NEW.id) + NEW.planned_cents
      > (SELECT approved_cents + override_cents FROM event WHERE id = NEW.event_id)
   BEGIN SELECT RAISE(ABORT, 'OVER_BUDGET: planned lines exceed the approved amount'); END`,
  // Child rows change only while their event is open
  ...CHILD_TABLES.flatMap((t) => [
    `CREATE TRIGGER IF NOT EXISTS ${t}_open_ins BEFORE INSERT ON ${t}
     WHEN (SELECT status FROM event WHERE id = NEW.event_id) IN ('locked','complete')
     BEGIN SELECT RAISE(ABORT, 'CLOSED: this event is not open'); END`,
    `CREATE TRIGGER IF NOT EXISTS ${t}_open_upd BEFORE UPDATE ON ${t}
     WHEN (SELECT status FROM event WHERE id = OLD.event_id) IN ('locked','complete')
     BEGIN SELECT RAISE(ABORT, 'CLOSED: this event is not open'); END`,
    `CREATE TRIGGER IF NOT EXISTS ${t}_open_del BEFORE DELETE ON ${t}
     WHEN (SELECT status FROM event WHERE id = OLD.event_id) IN ('locked','complete')
     BEGIN SELECT RAISE(ABORT, 'CLOSED: this event is not open'); END`,
  ]),
  `INSERT OR REPLACE INTO meta(key, value) VALUES ('stage', '3')`,
];

/* ---------- seed: the Board request and the 20-day activity plan ---------- */

const SEED = {
  events: [
    {
      id: 1, seq: 1, code: 'SHIA-CN-01/2026', kind: 'meeting', status: 'planning',
      title: 'Takaaful, Sakada iyo Waqfiga: Jihada Maalgelinta',
      official_name: 'Kulanka Qaran ee Maalgelinta Caafimaadka ee Takaaful, Sakada iyo Waqfiga',
      date_note: 'Disembar 2026 – waxaa xaqiijin doonta Xoghaynta Hay’adda (ka hor Kulanka 2)',
      time_from: '08:30', time_to: '17:00', location: 'Muqdisho', participants: 50,
      participants_note: 'Culimada Shareecada, khubarada maaliyadda Islaamiga, hay’adaha sharci-dejinta iyo kormeerka, wasaaradaha, bixiyeyaasha adeegga caafimaadka iyo jaamacadaha',
      approved_cents: 1000000,
      purpose: 'In la xoojiyo Takaafulka Islaamiga ah oo ah aasaaska ugu weyn ee caymiska caafimaadka bulshada, lana qeexo sida sakada, waqfiga iyo maalgelinta bulsho ee Islaamiga ahi ay daryeel ugu fidin karaan qoysaska nugul, iyadoo la ilaalinayo hal sanduuq qaran.',
      importance: 'Wuxuu hubinayaa in caymiska loo soo bandhigo ummadda isagoo ku dhisan aasaas Shareecada waafaqsan, maaliyad ahaan adag, oo ay aaminsan yihiin culimada, hay’adaha iyo muwaadiniinta.',
      objectives: [
        'In la caddeeyo sida Digreetada Lr. 206 iyo Sharciga Takaafulka Lr. 39/2025 ay si wadajir ah ugu saldhig u yihiin nidaam qaran oo Shareecada waafaqsan',
        'In la is barbar dhigo qaababka tabarruca, wakaalada, mudaarabada, qardu xasanka iyo dib-u-takaafulka (retakaful)',
        'In la dejiyo xeerarka u-qalmitaanka, kala-saaridda sanduuqyada iyo isla-xisaabtanka sakada iyo waqfiga',
        'In eCaymis lagu daro koodhadhka ilaha maalgelinta, raadraaca xisaabaadka iyo warbixinnada',
      ],
      outputs: [
        'Bayaanka Aasaaska Takaafulka (hal bog) oo lagu soo bandhigayo daah-furka',
        'Go’aanka maalgelinta',
        'Jaantuska u-qalmitaanka sakada iyo waqfiga',
        'Khariidad-waddo 30/60/90 maalmood ah',
      ],
    },
    {
      id: 2, seq: 2, code: 'SHIA-CN-03/2026', kind: 'meeting', status: 'locked',
      title: 'Caymiska Shaqaalaha: Qaabka iyo Midaynta',
      official_name: 'Kulanka Qaran ee Siyaasadda Caymiska Caafimaadka Shaqaalaha',
      date_note: 'Isniin, 14 Disembar 2026 (la soo jeediyey) – taariikh cusub ayaa loo baahan yahay',
      time_from: '08:30', time_to: '17:00', location: 'Muqdisho', participants: 75,
      participants_note: 'Koox qorid farsamo oo 15 xubnood ah iyo ilaa 60 daneeyayaal ah oo ka kala yimid dowladda, shaqaalaha, loo-shaqeeyayaasha iyo hay’adaha fulinta',
      approved_cents: 1500000,
      purpose: 'In la dejiyo qaab caymis oo sharci ahaan sugan, xisaabinta caymiska (actuarial) lagu qiimeeyey, lana fulin karo, oo loogu talagalay shaqaalaha rayidka, ciidamada, shaqaalaha shirkadaha gaarka loo leeyahay iyo qoysaskooda — iyagoo ku midaysan hal sanduuq qaran.',
      importance: 'Shaqaaluhu waa mudnaanta koowaad ee Caymiska. Kulankani wuxuu daah-furka u suurtagelinayaa inuu ku dhawaaqo waddo cadaalad ah oo marxaladaysan oo ay isku raaceen dowladda, loo-shaqeeyayaasha iyo wakiilada shaqaalaha, isagoo ka hortagaya kala-qaybsanaanta nidaamyada caymiska.',
      objectives: [
        'In la xaqiijiyo saldhigga sharci ee Digreetada Lr. 206 iyo Xeerka Shaqada Lr. 36 ee 2024',
        'In la khariideeyo kooxaha shaqaalaha ee u qalma, nidaamyada mushaharka iyo farqiga xogta',
        'In la qiimeeyo ikhtiyaarada wax-ku-biirinta loo-shaqeeyaha iyo shaqaalaha, iyo kaalmada dowladda ee shaqaalaha mushaharka yar',
        'In la isku raaco mabaadi’da xirmada adeegga ugu yar, guurguurinta daboolka iyo xallinta cabashooyinka',
        'In la hirgaliyo koox farsamo oo 15 xubnood ah',
      ],
      outputs: [
        'Go’aanka hirgalinta yoolka midaysan iyo xaqiijinta in dhammaan shaqaaluhu helaan caymis bulsho oo takaaful ah oo loo siman yahay',
        'Go’aan iyo ballan-qaad rasmi ah oo madaxdu ku dhawaaqayaan maalinta daah-furka',
      ],
    },
    {
      id: 3, seq: 3, code: 'SHIA-CN-02/2026', kind: 'meeting', status: 'locked',
      title: 'Kalfadhiga eCaymis: Danabaynta iyo Diiwaangelinta',
      official_name: 'Kalfadhiga Tacliimeed ee Hanaanka eCaymis ee ka Horreeya Daah-furka',
      date_note: 'Maalinta ka horraysa daah-furka (L–1) – Talaado, 15 Disembar 2026 (la soo jeediyey) – taariikh cusub ayaa loo baahan yahay',
      time_from: '08:30', time_to: '17:00', location: 'Muqdisho', participants: 30,
      participants_note: 'Wakiillo rasmi ah oo ka kala socda Hay’adda, wasaaradaha iyo hay’adaha, xarumaha caafimaadka, Dowlad Goboleedyada iyo Maamulka Gobolka Banaadir, iyo kooxaha warfaafinta',
      approved_cents: 800000,
      purpose: 'In la siiyo aqoon iyo xirfad ay ku adeegsadaan eCaymis: diiwaangelinta saxda ah ee xubnaha, sharraxaadda iyo ilaalinta lambarka xubinnimada gaarka ah, caawinta dadka aan iskood isu diiwaangelin karin, iyo ilaalinta xogta shakhsiga.',
      importance: 'Wuxuu heshiisyada labada kulan ee hore u beddelayaa koox tababaran iyo adeeg diiwaangelin oo la tijaabiyey oo dadweynuhu la kulmayaan maalinta daah-furka: hal qof, hal diiwaan, hal lambar.',
      objectives: [
        'Diiwaangelin qof iyo qoys oo dhammaystiran, sax ah oo aan nuqul lahayn',
        'Sharraxaadda sida lambarka xubinnimada loo bixiyo, loo soo celiyo loona ilaaliyo',
        'Diiwaangelinta shaqaalaha iyadoo loo marayo hay’adaha iyo loo-shaqeeyayaasha',
        'Ku-dhaqanka Sharciga Ilaalinta Xogta (Lr. 005/2023) iyo qarsoodiga',
        'Jimicsi buuxa oo ah hawlaha maalinta daah-furka iyo bandhigga tooska ah ee eCaymis',
      ],
      outputs: [
        '30 ruux oo tababaran oo shahaado haysta',
        'Jadwalka shaqaalaha miisaska diiwaangelinta iyo caawinta',
        'Hage kooban oo laba-luqadeed ah iyo su’aalaha inta badan la is weydiiyo',
        'Qoraalka bandhigga tooska ah',
        'Liiska hubinta diyaar-garowga nidaamka',
      ],
    },
    {
      id: 4, seq: 4, code: 'DQ', kind: 'launch', status: 'planning',
      title: 'Daah-furka Qaran ee Caymiska Caafimaadka Bulshada iyo eCaymis',
      official_name: 'Munaasabadda Daah-furka Qaran ee Caymiska Caafimaadka Bulshada iyo eCaymis',
      date_note: 'Marka saddexda heshiis la gaaro; taariikhda waxaa xaqiijin doonta Xoghaynta Hay’adda',
      location: 'Muqdisho', participants: 300,
      participants_note: 'Ilaa 300 marti, oo ay ku jiraan Madaxweynaha iyo/ama Ra’iisul Wasaaraha, Golaha Sare, wasaaradaha, deeq-bixiyeyaasha, saxaafadda iyo bulshada',
      approved_cents: 6700000,
      purpose: 'Daah-furka Qaran ee sharciyadda, waajibaadka iyo maamulka Hay’adda Caymiska Caafimaadka Bulshada iyo eCaymis, munaasabad heerka ugu sarreeya ah oo ay daah-furaan Madaxweynaha Dalka ama Ra’iisul Wasaaraha.',
      importance: 'Daah-furka Qaran wuxuu dhacayaa marka saddexdan la gaaro: (1) jihada Takaafulka oo la isku raacay; (2) qaabka caymiska shaqaalaha iyo midayntiisa oo la isku raacay; iyo (3) habka danabaynta Hay’adda oo la waafaqay, xiriiriyeyaashuna ay tababaran yihiin.',
      objectives: [],
      outputs: [],
    },
  ],
  launchBudget: [
    ['Goobta munaasabadda, diyaarinta iyo helitaanka dadka naafada ah', 9000],
    ['Masraxa, codka, iftiinka, shaashadaha iyo baahinta tooska ah', 14000],
    ['Martigelinta: cuntada iyo cabitaanka ilaa 300 marti', 9000],
    ['Borotokoolka, isku-duwidda amniga iyo diyaarinta martida sharafta', 6000],
    ['Warfaafinta: filimka daah-furka, xirmada saxaafadda iyo ogeysiiska dadweynaha', 8000],
    ['Miisaska diiwaangelinta iyo bandhigga eCaymis: qalab, isku-xir iyo koronto kayd ah', 5000],
    ['Astaanta, daabacaadda, calaamadaha, casuumaadaha iyo kaararka aqoonsiga', 4000],
    ['Turjumaadda iyo diiwaangelinta sawirada iyo muuqaallada', 3000],
    ['Gaadiidka iyo saadka ergooyinka (ay ku jiraan Dowlad Goboleedyada)', 4000],
    ['Kayd xakamaysan (contingency)', 5000],
  ],
  launchMilestones: [
    [1, 'Set up', 1, 2],
    [2, 'Announce', 3, 5],
    [3, 'Amplify', 6, 10],
    [4, 'Finalize', 11, 20],
  ],
  // [milestone, workstream, title]
  launchTasks: [
    [1, 'Visibility', 'Finalise key messages, tagline, hashtag and branding kit'],
    [1, 'Visibility', 'Produce launch teaser and set up social channels'],
    [1, 'Visibility', 'Build content calendar (2 posts per day) and media/influencer list'],
    [1, 'Visibility', 'Brief the design team on banners, backdrop and invitation artwork'],
    [1, 'Sponsor Engagement', 'Confirm sponsor target list and tiers (title, gold, supporting, in-kind)'],
    [1, 'Sponsor Engagement', 'Prepare sponsorship deck, benefits sheet and agreement template'],
    [1, 'Sponsor Engagement', 'Assign one focal point per sponsor'],
    [1, 'Sponsor Engagement', 'Agree on what each tier receives (logo, stage mention, booth)'],
    [1, 'VIP Invitations', 'Draft VIP list: government, partners, media, community leaders'],
    [1, 'VIP Invitations', 'Assign an owner to each invitee and record it in the tracker'],
    [2, 'Visibility', 'Release save-the-date, press release and social countdown'],
    [2, 'Visibility', 'Pitch media, radio and influencers; offer interviews'],
    [2, 'Visibility', 'Launch event page and registration link'],
    [2, 'Visibility', 'Share teaser across partner and sponsor channels'],
    [2, 'Sponsor Engagement', 'Hold intro meetings and calls with priority sponsors'],
    [2, 'Sponsor Engagement', 'Share proposal, entitlements and branding guidelines'],
    [2, 'Sponsor Engagement', 'Offer co-branded teaser posts as early visibility'],
    [2, 'Sponsor Engagement', 'Log feedback and follow up within 48 hours'],
    [2, 'VIP Invitations', 'Send personalised invitations and official letters'],
    [2, 'VIP Invitations', 'Make protocol and office-level follow-up calls'],
    [2, 'VIP Invitations', 'Offer a VIP slot such as opening remarks or ribbon cutting'],
    [2, 'VIP Invitations', 'Complete all invitations (set the deadline)'],
    [3, 'Visibility', 'Publish behind-the-scenes content and sponsor/speaker spotlights'],
    [3, 'Visibility', 'Run teaser video; place radio and outdoor ads'],
    [3, 'Visibility', 'Send media advisory and confirm press attendance'],
    [3, 'Visibility', 'Track reach and engagement; adjust content weekly'],
    [3, 'Sponsor Engagement', 'Close commitments and sign agreements'],
    [3, 'Sponsor Engagement', 'Collect logos and confirm entitlements (banners, stage mentions, booths)'],
    [3, 'Sponsor Engagement', 'Invoice or confirm sponsor contributions'],
    [3, 'Sponsor Engagement', 'Share a sponsor social media pack'],
    [3, 'VIP Invitations', 'Share programme and VIP briefing note'],
    [3, 'VIP Invitations', 'Confirm names, titles and plus-ones for the guest list'],
    [3, 'VIP Invitations', 'Arrange transport and parking for key guests'],
    [4, 'Visibility', 'Post daily countdown and speaker reveals'],
    [4, 'Visibility', 'Confirm media accreditation and photo/video team'],
    [4, 'Visibility', 'Print and install signage and banners'],
    [4, 'Visibility', 'Prepare launch-day social posting schedule and live coverage plan'],
    [4, 'Sponsor Engagement', 'Send sponsors the recognition and activation plan'],
    [4, 'Sponsor Engagement', 'Hold final coordination call; confirm booth and banner positions'],
    [4, 'Sponsor Engagement', 'Prepare thank-you and post-event report template'],
    [4, 'Sponsor Engagement', 'Brief the MC on sponsor mentions'],
    [4, 'VIP Invitations', 'Finalise seating plans'],
    [4, 'VIP Invitations', 'Assign hosts and reception staff; finalise arrival and VIP lounge plan'],
    [4, 'VIP Invitations', 'Hold protocol rehearsal and final confirmation'],
    [4, 'VIP Invitations', 'Print name cards and reserved signs'],
  ],
};

const lit = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

function seedStatements() {
  const ev = SEED.events;
  const out = [];
  out.push(
    `INSERT OR IGNORE INTO event (id, seq, code, kind, status, title, official_name, date_note, time_from, time_to, location, participants, participants_note, approved_cents, purpose, importance) VALUES ` +
      ev.map((e) => `(${[e.id, e.seq, e.code, e.kind, e.status, e.title, e.official_name, e.date_note, e.time_from, e.time_to, e.location, e.participants, e.participants_note, e.approved_cents, e.purpose, e.importance].map(lit).join(', ')})`).join(',\n')
  );
  const objectives = ev.flatMap((e) => e.objectives.map((t, i) => `(${e.id}, ${lit(t)}, ${i + 1})`));
  out.push(`INSERT INTO objective (event_id, text, position) VALUES ${objectives.join(',\n')}`);
  const outputs = ev.flatMap((e) => e.outputs.map((t, i) => `(${e.id}, ${lit(t)}, ${i + 1})`));
  out.push(`INSERT INTO output (event_id, text, position) VALUES ${outputs.join(',\n')}`);
  out.push(`INSERT INTO milestone (id, event_id, title, day_from, day_to, position) VALUES ` + SEED.launchMilestones.map(([id, t, a, b]) => `(${id}, 4, ${lit(t)}, ${a}, ${b}, ${id})`).join(', '));
  out.push(`INSERT INTO budget_line (event_id, item, planned_cents, position) VALUES ` + SEED.launchBudget.map(([t, usd], i) => `(4, ${lit(t)}, ${usd * 100}, ${i + 1})`).join(',\n'));
  out.push(`INSERT INTO task (event_id, milestone_id, workstream, title, position) VALUES ` + SEED.launchTasks.map(([m, w, t], i) => `(4, ${m}, ${lit(w)}, ${lit(t)}, ${i + 1})`).join(',\n'));
  out.push(`INSERT OR REPLACE INTO meta(key, value) VALUES ('members_can_add_tasks', '0'), ('stage', '2')`);
  return out;
}

let schemaReady = false;

async function ensureSchema(env) {
  if (schemaReady) return;
  let stage = 0;
  try {
    const row = await env.DB.prepare(`SELECT value FROM meta WHERE key = 'stage'`).first();
    stage = row ? Number(row.value) : 0;
  } catch (_) {
    stage = 0;
  }
  if (stage >= SCHEMA_STAGES) {
    schemaReady = true;
    return;
  }
  // order: tables, then the seed, then the triggers (so the seed can fill locked events)
  const stmts = stage === 0 ? TABLES : stage === 1 ? seedStatements() : TRIGGERS;
  await env.DB.batch(stmts.map((s) => env.DB.prepare(s)));
  if (stage + 1 >= SCHEMA_STAGES) {
    schemaReady = true;
    return;
  }
  throw new HttpError(503, 'SETTING_UP', `Setting up the database (step ${stage + 1} of ${SCHEMA_STAGES}).`);
}

/* ---------- helpers ---------- */

class HttpError extends Error {
  constructor(status, code, message, extra) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra || {};
  }
}

const RULE_CODES = ['LOCKED', 'NOT_READY', 'READ_ONLY', 'CLOSED', 'OVER_BUDGET'];

function corsHeaders(req, env) {
  const allowed = (env.ALLOWED_ORIGIN || '*').split(',').map((s) => s.trim()).filter(Boolean);
  const origin = req.headers.get('Origin') || '';
  const allow = allowed.includes('*') ? '*' : allowed.includes(origin) ? origin : allowed[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...(headers || {}) },
  });
}

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const nowIso = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

/* field validation */
function cleanFields(spec, body, partial) {
  const out = {};
  for (const [key, type] of Object.entries(spec)) {
    if (!(key in body)) {
      if (!partial && type.endsWith('!')) throw new HttpError(400, 'BAD_INPUT', `“${key}” is required.`);
      continue;
    }
    let v = body[key];
    const base = type.replace('!', '');
    if (v === '' || v === undefined) v = null;
    if (v === null) {
      if (type.endsWith('!')) throw new HttpError(400, 'BAD_INPUT', `“${key}” is required.`);
      out[key] = null;
      continue;
    }
    if (base === 'text') {
      v = String(v).trim();
      if (v.length > 8000) throw new HttpError(400, 'BAD_INPUT', `“${key}” is too long.`);
      out[key] = v || null;
      if (type.endsWith('!') && !out[key]) throw new HttpError(400, 'BAD_INPUT', `“${key}” is required.`);
    } else if (base === 'int') {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0) throw new HttpError(400, 'BAD_INPUT', `“${key}” must be a whole number.`);
      out[key] = n;
    } else if (base === 'num') {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new HttpError(400, 'BAD_INPUT', `“${key}” must be a number.`);
      out[key] = n;
    } else if (base === 'date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v))) throw new HttpError(400, 'BAD_INPUT', `“${key}” must be a date (YYYY-MM-DD).`);
      out[key] = String(v);
    } else if (base === 'time') {
      if (!/^\d{2}:\d{2}$/.test(String(v))) throw new HttpError(400, 'BAD_INPUT', `“${key}” must be a time (HH:MM).`);
      out[key] = String(v);
    } else if (base.startsWith('enum:')) {
      const opts = base.slice(5).split('|');
      if (!opts.includes(String(v))) throw new HttpError(400, 'BAD_INPUT', `“${key}” must be one of ${opts.join(', ')}.`);
      out[key] = String(v);
    }
  }
  return out;
}

const EVENT_FIELDS = {
  title: 'text', official_name: 'text', event_date: 'date', time_from: 'time', time_to: 'time',
  date_note: 'text', location: 'text', participants: 'int', participants_note: 'text',
  purpose: 'text', importance: 'text', override_cents: 'int', override_reason: 'text',
};

const CHILD = {
  sections: { table: 'section', fields: { title: 'text!', body: 'text', position: 'num' } },
  objectives: { table: 'objective', fields: { text: 'text!', position: 'num' } },
  outputs: { table: 'output', fields: { text: 'text!', evidence: 'text', position: 'num' } },
  milestones: { table: 'milestone', fields: { title: 'text!', day_from: 'int', day_to: 'int', due_date: 'date', position: 'num' } },
  'budget-lines': { table: 'budget_line', fields: { item: 'text!', planned_cents: 'int!', responsible_id: 'int', actual_cents: 'int', note: 'text', position: 'num' } },
};

const TASK_FIELDS = {
  title: 'text!', details: 'text', workstream: 'text', milestone_id: 'int', assignee_id: 'int',
  due_date: 'date', status: 'enum:todo|doing|blocked|done|dropped', drop_reason: 'text', position: 'num',
};

function requireRole(me, ...roles) {
  if (!roles.includes(me.access)) throw new HttpError(403, 'FORBIDDEN', 'Your link does not allow this.');
}

function auditStmt(env, me, action, entity, entityId, before, after, reason, onlyIfChanged) {
  const vals = [me ? me.id : null, action, entity, entityId, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null, reason || null];
  if (entityId === 'LAST') {
    return env.DB.prepare(`INSERT INTO audit (actor_id, action, entity, entity_id, before_json, after_json, reason) VALUES (?, ?, ?, last_insert_rowid(), ?, ?, ?)`).bind(vals[0], vals[1], vals[2], vals[4], vals[5], vals[6]);
  }
  if (onlyIfChanged) {
    return env.DB.prepare(`INSERT INTO audit (actor_id, action, entity, entity_id, before_json, after_json, reason) SELECT ?, ?, ?, ?, ?, ?, ? WHERE changes() > 0`).bind(...vals);
  }
  return env.DB.prepare(`INSERT INTO audit (actor_id, action, entity, entity_id, before_json, after_json, reason) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(...vals);
}

async function getEvent(env, id) {
  const e = await env.DB.prepare(`SELECT * FROM event WHERE id = ?`).bind(id).first();
  if (!e) throw new HttpError(404, 'NOT_FOUND', 'Event not found.');
  return e;
}

function assertOpen(e) {
  if (e.status === 'locked') throw new HttpError(409, 'LOCKED', 'This event is locked until the one before it is complete.');
  if (e.status === 'complete') throw new HttpError(409, 'READ_ONLY', 'This event is complete and read-only.');
}

/* ---------- auth ---------- */

async function authenticate(req, env) {
  const h = req.headers.get('Authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (token.length < 16) return null;
  if (env.ADMIN_KEY && env.ADMIN_KEY.length >= 24 && token === env.ADMIN_KEY) {
    let p = await env.DB.prepare(`SELECT * FROM person WHERE is_owner = 1`).first();
    if (!p) {
      await env.DB.prepare(`INSERT INTO person (name, title, access, link_hash, is_owner) VALUES (?, ?, 'admin', ?, 1)`)
        .bind(env.ADMIN_NAME || 'Admin', 'Owner', 'owner:' + (await sha256(token))).run();
      p = await env.DB.prepare(`SELECT * FROM person WHERE is_owner = 1`).first();
    }
    return p;
  }
  return await env.DB.prepare(`SELECT * FROM person WHERE link_hash = ? AND active = 1`).bind(await sha256(token)).first();
}

async function rateLimit(env, me) {
  const r = await env.DB.prepare(`SELECT COUNT(*) AS n FROM audit WHERE actor_id = ? AND at > datetime('now', '-60 seconds')`).bind(me.id).first();
  if (r && r.n > 120) throw new HttpError(429, 'SLOW_DOWN', 'Too many changes in one minute. Wait a moment and try again.');
}

/* ---------- checks ---------- */

const PROGRAMME_SQL = `
SELECT e.*,
  (SELECT COUNT(*) FROM task t WHERE t.event_id = e.id AND t.status <> 'dropped') AS tasks_total,
  (SELECT COUNT(*) FROM task t WHERE t.event_id = e.id AND t.status = 'done') AS tasks_done,
  (SELECT COUNT(*) FROM task t WHERE t.event_id = e.id AND t.status IN ('todo','doing','blocked')) AS tasks_open,
  (SELECT COUNT(*) FROM task t WHERE t.event_id = e.id AND t.status = 'blocked') AS tasks_blocked,
  (SELECT COUNT(*) FROM task t WHERE t.event_id = e.id AND t.status IN ('todo','doing','blocked') AND t.assignee_id IS NULL) AS tasks_unassigned,
  (SELECT COALESCE(SUM(b.planned_cents), 0) FROM budget_line b WHERE b.event_id = e.id) AS planned_cents,
  (SELECT COALESCE(SUM(b.actual_cents), 0) FROM budget_line b WHERE b.event_id = e.id) AS actual_cents,
  (SELECT COUNT(*) FROM budget_line b WHERE b.event_id = e.id) AS lines_total,
  (SELECT COUNT(*) FROM budget_line b WHERE b.event_id = e.id AND b.actual_cents IS NULL) AS lines_unreported,
  (SELECT COUNT(*) FROM output o WHERE o.event_id = e.id) AS outputs_total,
  (SELECT COUNT(*) FROM output o WHERE o.event_id = e.id AND COALESCE(o.evidence, '') = '') AS outputs_missing,
  (SELECT COUNT(*) FROM report r JOIN task t ON t.id = r.task_id WHERE t.event_id = e.id) AS reports
FROM event e ORDER BY e.seq`;

function decorate(events) {
  const meetingsOpen = events.filter((x) => x.kind === 'meeting' && x.status !== 'complete');
  return events.map((e) => {
    const missing = [];
    if (e.tasks_open) missing.push({ key: 'open_tasks', n: e.tasks_open });
    if (e.outputs_missing) missing.push({ key: 'outputs_missing', n: e.outputs_missing });
    if (e.lines_unreported) missing.push({ key: 'lines_unreported', n: e.lines_unreported });
    if (e.kind === 'launch' && meetingsOpen.length) missing.push({ key: 'meetings_open', n: meetingsOpen.length, codes: meetingsOpen.map((m) => m.code) });
    const prev = events.find((x) => x.seq === e.seq - 1);
    let lockedBy = null;
    if (e.status === 'locked' && e.kind === 'meeting' && prev && prev.status !== 'complete') lockedBy = prev.code;
    return {
      ...e,
      missing,
      locked_by: lockedBy,
      can_open: e.status === 'locked' && !lockedBy,
      can_start: e.status === 'planning',
      can_complete: e.status === 'running' && missing.length === 0,
    };
  });
}

async function programme(env) {
  const { results } = await env.DB.prepare(PROGRAMME_SQL).all();
  return decorate(results);
}

/* ---------- handlers ---------- */

async function handleMe(env, me) {
  const s = await env.DB.prepare(`SELECT value FROM meta WHERE key = 'members_can_add_tasks'`).first();
  return { me: { id: me.id, name: me.name, title: me.title, access: me.access, is_owner: !!me.is_owner }, settings: { members_can_add_tasks: s ? s.value === '1' : false } };
}

async function handleEventGet(env, me, id) {
  const events = await programme(env);
  const e = events.find((x) => x.id === Number(id));
  if (!e) throw new HttpError(404, 'NOT_FOUND', 'Event not found.');
  const [sections, objectives, outputs, milestones, lines, tasks, people] = await env.DB.batch([
    env.DB.prepare(`SELECT * FROM section WHERE event_id = ? ORDER BY position, id`).bind(e.id),
    env.DB.prepare(`SELECT * FROM objective WHERE event_id = ? ORDER BY position, id`).bind(e.id),
    env.DB.prepare(`SELECT * FROM output WHERE event_id = ? ORDER BY position, id`).bind(e.id),
    env.DB.prepare(`SELECT * FROM milestone WHERE event_id = ? ORDER BY position, id`).bind(e.id),
    env.DB.prepare(`SELECT b.*, p.name AS responsible_name FROM budget_line b LEFT JOIN person p ON p.id = b.responsible_id WHERE b.event_id = ? ORDER BY b.position, b.id`).bind(e.id),
    env.DB.prepare(`SELECT t.*, p.name AS assignee_name,
        (SELECT COUNT(*) FROM report r WHERE r.task_id = t.id) AS reports,
        (SELECT MAX(r.created_at) FROM report r WHERE r.task_id = t.id) AS last_report_at
      FROM task t LEFT JOIN person p ON p.id = t.assignee_id WHERE t.event_id = ? ORDER BY t.position, t.id`).bind(e.id),
    env.DB.prepare(`SELECT id, name, title FROM person WHERE active = 1 AND access <> 'viewer' ORDER BY name`),
  ]);
  const launch = events.find((x) => x.kind === 'launch');
  return {
    event: e,
    programme: events.map((x) => ({ id: x.id, seq: x.seq, code: x.code, kind: x.kind, status: x.status, title: x.title })),
    launch_date: launch ? launch.event_date : null,
    sections: sections.results,
    objectives: objectives.results,
    outputs: outputs.results,
    milestones: milestones.results,
    budget_lines: lines.results,
    tasks: tasks.results,
    people: people.results,
  };
}

async function handleEventPatch(env, me, id, body) {
  requireRole(me, 'admin');
  const e = await getEvent(env, id);
  assertOpen(e);
  const f = cleanFields(EVENT_FIELDS, body, true);
  if ('override_cents' in f && f.override_cents !== e.override_cents && !(f.override_reason || '').trim())
    throw new HttpError(400, 'BAD_INPUT', 'A budget override needs a written reason.');
  const keys = Object.keys(f);
  if (!keys.length) return { event: e };
  await env.DB.batch([
    env.DB.prepare(`UPDATE event SET ${keys.map((k) => `${k} = ?`).join(', ')}, version = version + 1 WHERE id = ?`).bind(...keys.map((k) => f[k]), e.id),
    auditStmt(env, me, 'update', 'event', e.id, Object.fromEntries(keys.map((k) => [k, e[k]])), f, f.override_reason),
  ]);
  return { event: await getEvent(env, id) };
}

async function handleTransition(env, me, id, action, body) {
  requireRole(me, 'admin');
  const events = await programme(env);
  const e = events.find((x) => x.id === Number(id));
  if (!e) throw new HttpError(404, 'NOT_FOUND', 'Event not found.');
  const stmts = [];
  if (action === 'open') {
    if (e.status !== 'locked') throw new HttpError(409, 'BAD_STATE', 'This event is already open.');
    if (e.locked_by) throw new HttpError(409, 'LOCKED', `${e.code} stays locked until ${e.locked_by} is complete.`, { locked_by: e.locked_by });
    stmts.push(env.DB.prepare(`UPDATE event SET status = 'planning', version = version + 1 WHERE id = ? AND status = 'locked'`).bind(e.id));
  } else if (action === 'start') {
    if (e.status !== 'planning') throw new HttpError(409, 'BAD_STATE', 'Only an event in Planning can be started.');
    stmts.push(env.DB.prepare(`UPDATE budget_line SET baseline_cents = planned_cents WHERE event_id = ?`).bind(e.id));
    stmts.push(env.DB.prepare(`UPDATE event SET status = 'running', started_at = ?, version = version + 1 WHERE id = ? AND status = 'planning'`).bind(nowIso(), e.id));
  } else if (action === 'complete') {
    if (e.status !== 'running') throw new HttpError(409, 'NOT_READY', 'Start the event before completing it.', { missing: e.missing });
    if (e.missing.length) throw new HttpError(409, 'NOT_READY', 'Some checks are not met yet.', { missing: e.missing });
    stmts.push(env.DB.prepare(`UPDATE event SET status = 'complete', completed_at = ?, version = version + 1 WHERE id = ? AND status = 'running'`).bind(nowIso(), e.id));
  } else if (action === 'reopen') {
    const reason = String((body && body.reason) || '').trim();
    if (e.status !== 'complete') throw new HttpError(409, 'BAD_STATE', 'Only a complete event can be reopened.');
    if (!reason) throw new HttpError(400, 'BAD_INPUT', 'Reopening needs a written reason.');
    const later = events.filter((x) => x.seq > e.seq);
    if (later.some((x) => x.status === 'complete')) throw new HttpError(409, 'BAD_STATE', 'A later event is already complete.');
    if (later.some((x) => x.kind === 'meeting' && x.status !== 'locked')) throw new HttpError(409, 'BAD_STATE', 'The next meeting has already opened.');
    stmts.push(env.DB.prepare(`UPDATE event SET status = 'running', completed_at = NULL, reopen_reason = ?, version = version + 1 WHERE id = ? AND status = 'complete'`).bind(`${nowIso()} · ${reason}`, e.id));
  } else {
    throw new HttpError(404, 'NOT_FOUND', 'Unknown action.');
  }
  stmts.push(auditStmt(env, me, action, 'event', e.id, { status: e.status }, null, body && body.reason));
  await env.DB.batch(stmts);
  return { programme: await programme(env) };
}

async function handleChildCreate(env, me, eventId, kind, body) {
  requireRole(me, 'admin');
  const c = CHILD[kind];
  const e = await getEvent(env, eventId);
  assertOpen(e);
  const f = cleanFields(c.fields, body, false);
  if (c.table === 'budget_line') await budgetCeiling(env, e, f.planned_cents, null);
  if (!('position' in f) || f.position === null) {
    const r = await env.DB.prepare(`SELECT COALESCE(MAX(position), 0) + 1 AS p FROM ${c.table} WHERE event_id = ?`).bind(e.id).first();
    f.position = r.p;
  }
  const keys = Object.keys(f);
  const res = await env.DB.batch([
    env.DB.prepare(`INSERT INTO ${c.table} (event_id, ${keys.join(', ')}) VALUES (?, ${keys.map(() => '?').join(', ')})`).bind(e.id, ...keys.map((k) => f[k])),
    auditStmt(env, me, 'create', c.table, 'LAST', null, f),
  ]);
  const row = await env.DB.prepare(`SELECT * FROM ${c.table} WHERE id = ?`).bind(res[0].meta.last_row_id).first();
  return { item: row };
}

async function budgetCeiling(env, e, plannedCents, exceptId) {
  const r = await env.DB.prepare(`SELECT COALESCE(SUM(planned_cents), 0) AS s FROM budget_line WHERE event_id = ? AND id IS NOT ?`).bind(e.id, exceptId).first();
  const limit = e.approved_cents + e.override_cents;
  if (r.s + plannedCents > limit) {
    throw new HttpError(409, 'OVER_BUDGET', `Planned lines would come to US$${((r.s + plannedCents) / 100).toLocaleString('en-US')}, above the approved US$${(limit / 100).toLocaleString('en-US')}.`);
  }
}

async function handleChildUpdate(env, me, kind, rid, body) {
  requireRole(me, 'admin');
  const c = CHILD[kind];
  const row = await env.DB.prepare(`SELECT * FROM ${c.table} WHERE id = ?`).bind(rid).first();
  if (!row) throw new HttpError(404, 'NOT_FOUND', 'Not found.');
  const e = await getEvent(env, row.event_id);
  assertOpen(e);
  const f = cleanFields(c.fields, body, true);
  if (c.table === 'budget_line' && 'planned_cents' in f) await budgetCeiling(env, e, f.planned_cents, row.id);
  const keys = Object.keys(f);
  if (!keys.length) return { item: row };
  await env.DB.batch([
    env.DB.prepare(`UPDATE ${c.table} SET ${keys.map((k) => `${k} = ?`).join(', ')}, version = version + 1 WHERE id = ?`).bind(...keys.map((k) => f[k]), row.id),
    auditStmt(env, me, 'update', c.table, row.id, Object.fromEntries(keys.map((k) => [k, row[k]])), f),
  ]);
  return { item: await env.DB.prepare(`SELECT * FROM ${c.table} WHERE id = ?`).bind(rid).first() };
}

async function handleChildDelete(env, me, kind, rid) {
  requireRole(me, 'admin');
  const c = CHILD[kind];
  const row = await env.DB.prepare(`SELECT * FROM ${c.table} WHERE id = ?`).bind(rid).first();
  if (!row) throw new HttpError(404, 'NOT_FOUND', 'Not found.');
  const e = await getEvent(env, row.event_id);
  assertOpen(e);
  if (c.table === 'budget_line') {
    const used = await env.DB.prepare(`SELECT COUNT(*) AS n FROM report WHERE budget_line_id = ?`).bind(row.id).first();
    if (used.n) throw new HttpError(409, 'IN_USE', 'Reports already record spending on this line, so it cannot be removed.');
  }
  if (c.table === 'milestone') {
    await env.DB.prepare(`UPDATE task SET milestone_id = NULL WHERE milestone_id = ?`).bind(row.id).run();
  }
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM ${c.table} WHERE id = ?`).bind(row.id),
    auditStmt(env, me, 'delete', c.table, row.id, row, null),
  ]);
  return { ok: true };
}

async function handleTaskCreate(env, me, eventId, body) {
  if (me.access === 'viewer') throw new HttpError(403, 'FORBIDDEN', 'Your link does not allow this.');
  if (me.access === 'member') {
    const s = await env.DB.prepare(`SELECT value FROM meta WHERE key = 'members_can_add_tasks'`).first();
    if (!s || s.value !== '1') throw new HttpError(403, 'FORBIDDEN', 'Only the coordinator adds tasks.');
  }
  const e = await getEvent(env, eventId);
  assertOpen(e);
  const f = cleanFields(TASK_FIELDS, body, false);
  if (me.access === 'member') {
    f.assignee_id = me.id;
    delete f.status;
  }
  if (f.status === 'dropped') throw new HttpError(400, 'BAD_INPUT', 'A new task cannot start as dropped.');
  if (f.milestone_id) {
    const m = await env.DB.prepare(`SELECT event_id FROM milestone WHERE id = ?`).bind(f.milestone_id).first();
    if (!m || m.event_id !== e.id) throw new HttpError(400, 'BAD_INPUT', 'That milestone belongs to another event.');
  }
  if (f.position === undefined || f.position === null) {
    const r = await env.DB.prepare(`SELECT COALESCE(MAX(position), 0) + 1 AS p FROM task WHERE event_id = ?`).bind(e.id).first();
    f.position = r.p;
  }
  const keys = Object.keys(f);
  const res = await env.DB.batch([
    env.DB.prepare(`INSERT INTO task (event_id, ${keys.join(', ')}) VALUES (?, ${keys.map(() => '?').join(', ')})`).bind(e.id, ...keys.map((k) => f[k])),
    auditStmt(env, me, 'create', 'task', 'LAST', null, f),
  ]);
  return { task: await taskWithName(env, res[0].meta.last_row_id) };
}

async function taskWithName(env, id) {
  return env.DB.prepare(`SELECT t.*, p.name AS assignee_name, (SELECT COUNT(*) FROM report r WHERE r.task_id = t.id) AS reports FROM task t LEFT JOIN person p ON p.id = t.assignee_id WHERE t.id = ?`).bind(id).first();
}

async function handleTaskGet(env, me, id) {
  const task = await taskWithName(env, id);
  if (!task) throw new HttpError(404, 'NOT_FOUND', 'Task not found.');
  const [reports, atts] = await env.DB.batch([
    env.DB.prepare(`SELECT r.*, p.name AS person_name, b.item AS budget_item FROM report r JOIN person p ON p.id = r.person_id LEFT JOIN budget_line b ON b.id = r.budget_line_id WHERE r.task_id = ? ORDER BY r.created_at DESC, r.id DESC`).bind(task.id),
    env.DB.prepare(`SELECT a.id, a.report_id, a.name, a.bytes FROM attachment a JOIN report r ON r.id = a.report_id WHERE r.task_id = ?`).bind(task.id),
  ]);
  return { task, reports: attachTo(reports.results, atts.results) };
}

function attachTo(reports, atts) {
  return reports.map((r) => ({ ...r, links: r.links ? JSON.parse(r.links) : [], photos: atts.filter((a) => a.report_id === r.id) }));
}

async function handleTaskPatch(env, me, id, body) {
  if (me.access === 'viewer') throw new HttpError(403, 'FORBIDDEN', 'Your link does not allow this.');
  const t = await env.DB.prepare(`SELECT * FROM task WHERE id = ?`).bind(id).first();
  if (!t) throw new HttpError(404, 'NOT_FOUND', 'Task not found.');
  const e = await getEvent(env, t.event_id);
  assertOpen(e);
  let f = cleanFields(TASK_FIELDS, body, true);
  if (me.access === 'member') {
    if (t.assignee_id !== me.id) throw new HttpError(403, 'FORBIDDEN', 'You can change only your own tasks.');
    f = Object.fromEntries(Object.entries(f).filter(([k]) => k === 'status' || k === 'position'));
    if (f.status === 'dropped') throw new HttpError(403, 'FORBIDDEN', 'Only the coordinator can drop a task.');
  }
  if (f.status === 'dropped' && !(f.drop_reason || t.drop_reason)) throw new HttpError(400, 'BAD_INPUT', 'Dropping a task needs a reason.');
  if (f.milestone_id) {
    const m = await env.DB.prepare(`SELECT event_id FROM milestone WHERE id = ?`).bind(f.milestone_id).first();
    if (!m || m.event_id !== e.id) throw new HttpError(400, 'BAD_INPUT', 'That milestone belongs to another event.');
  }
  const version = Number(body.version);
  if (!Number.isInteger(version)) throw new HttpError(400, 'BAD_INPUT', '“version” is required.');
  if (version !== t.version) throw new HttpError(409, 'CONFLICT', 'Someone changed this task a moment ago. It has been reloaded.', { task: await taskWithName(env, t.id) });
  const keys = Object.keys(f);
  if (!keys.length) return { task: await taskWithName(env, t.id) };
  const res = await env.DB.batch([
    env.DB.prepare(`UPDATE task SET ${keys.map((k) => `${k} = ?`).join(', ')}, version = version + 1, updated_at = datetime('now') WHERE id = ? AND version = ?`).bind(...keys.map((k) => f[k]), t.id, version),
    auditStmt(env, me, 'update', 'task', t.id, Object.fromEntries(keys.map((k) => [k, t[k]])), f, null, true),
  ]);
  if (!res[0].meta.changes) throw new HttpError(409, 'CONFLICT', 'Someone changed this task a moment ago. It has been reloaded.', { task: await taskWithName(env, t.id) });
  return { task: await taskWithName(env, t.id) };
}

const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

async function handleReportCreate(env, me, taskId, body) {
  if (me.access === 'viewer') throw new HttpError(403, 'FORBIDDEN', 'Your link does not allow this.');
  const clientId = String(body.client_id || '');
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(clientId)) throw new HttpError(400, 'BAD_INPUT', '“client_id” is missing.');
  const dup = await env.DB.prepare(`SELECT id FROM report WHERE client_id = ?`).bind(clientId).first();
  if (dup) return { report_id: dup.id, duplicate: true };

  const t = await env.DB.prepare(`SELECT * FROM task WHERE id = ?`).bind(taskId).first();
  if (!t) throw new HttpError(404, 'NOT_FOUND', 'Task not found.');
  const e = await getEvent(env, t.event_id);
  if (e.status !== 'planning' && e.status !== 'running') throw new HttpError(409, 'CLOSED', 'This event is not open for reports.');
  if (me.access === 'member' && t.assignee_id !== me.id) throw new HttpError(403, 'FORBIDDEN', 'You can report only on your own tasks.');
  if (t.status === 'dropped') throw new HttpError(409, 'CLOSED', 'This task was dropped.');

  const text = String(body.body || '').trim();
  if (!text) throw new HttpError(400, 'BAD_INPUT', 'Write what was done.');
  if (text.length > 8000) throw new HttpError(400, 'BAD_INPUT', 'The report is too long.');
  const newStatus = body.new_status || null;
  if (newStatus && !['doing', 'blocked', 'done'].includes(newStatus)) throw new HttpError(400, 'BAD_INPUT', 'Unknown status.');
  let spent = body.spent_cents;
  spent = spent === '' || spent === null || spent === undefined ? null : Number(spent);
  if (spent !== null && (!Number.isInteger(spent) || spent < 0)) throw new HttpError(400, 'BAD_INPUT', 'The amount must be a positive number.');
  let lineId = body.budget_line_id ? Number(body.budget_line_id) : null;
  if (spent !== null && spent > 0) {
    if (!lineId) throw new HttpError(400, 'BAD_INPUT', 'Choose the budget line the money came from.');
    const b = await env.DB.prepare(`SELECT event_id FROM budget_line WHERE id = ?`).bind(lineId).first();
    if (!b || b.event_id !== e.id) throw new HttpError(400, 'BAD_INPUT', 'That budget line belongs to another event.');
  } else {
    spent = null;
    lineId = null;
  }
  const links = (Array.isArray(body.links) ? body.links : []).map((s) => String(s).trim()).filter(Boolean).slice(0, 5);
  for (const l of links) if (!/^https?:\/\/\S+$/i.test(l)) throw new HttpError(400, 'BAD_INPUT', `Not a web link: ${l}`);
  const photos = Array.isArray(body.photos) ? body.photos.slice(0, 3) : [];
  for (const p of photos) {
    if (!p || !PHOTO_RE.test(p.data || '') || p.data.length > 1400000) throw new HttpError(400, 'BAD_INPUT', 'A photo is not a supported image or is too large.');
  }

  const stmts = [
    env.DB.prepare(`INSERT INTO report (task_id, person_id, body, new_status, spent_cents, budget_line_id, links, client_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(t.id, me.id, text, newStatus, spent, lineId, links.length ? JSON.stringify(links) : null, clientId),
    auditStmt(env, me, 'create', 'report', 'LAST', null, { task_id: t.id, new_status: newStatus, spent_cents: spent, budget_line_id: lineId }),
  ];
  for (const p of photos) {
    const mime = p.data.slice(5, p.data.indexOf(';'));
    stmts.push(env.DB.prepare(`INSERT INTO attachment (report_id, name, mime, bytes, data) VALUES ((SELECT id FROM report WHERE client_id = ?), ?, ?, ?, ?)`)
      .bind(clientId, String(p.name || 'photo').slice(0, 120), mime, Math.round((p.data.length * 3) / 4), p.data));
  }
  if (newStatus && newStatus !== t.status) {
    stmts.push(env.DB.prepare(`UPDATE task SET status = ?, version = version + 1, updated_at = datetime('now') WHERE id = ?`).bind(newStatus, t.id));
  }
  if (spent) {
    stmts.push(env.DB.prepare(`UPDATE budget_line SET actual_cents = COALESCE(actual_cents, 0) + ?, version = version + 1 WHERE id = ?`).bind(spent, lineId));
  }
  try {
    const res = await env.DB.batch(stmts);
    return { report_id: res[0].meta.last_row_id, task: await taskWithName(env, t.id) };
  } catch (err) {
    if (/UNIQUE/i.test(String(err.message)) && /client_id/i.test(String(err.message))) {
      const d = await env.DB.prepare(`SELECT id FROM report WHERE client_id = ?`).bind(clientId).first();
      if (d) return { report_id: d.id, duplicate: true };
    }
    throw err;
  }
}

async function handleEventReports(env, me, eventId) {
  const [reports, atts] = await env.DB.batch([
    env.DB.prepare(`SELECT r.*, p.name AS person_name, t.title AS task_title, t.id AS task_id, b.item AS budget_item
      FROM report r JOIN task t ON t.id = r.task_id JOIN person p ON p.id = r.person_id LEFT JOIN budget_line b ON b.id = r.budget_line_id
      WHERE t.event_id = ? ORDER BY r.created_at DESC, r.id DESC LIMIT 300`).bind(eventId),
    env.DB.prepare(`SELECT a.id, a.report_id, a.name, a.bytes FROM attachment a JOIN report r ON r.id = a.report_id JOIN task t ON t.id = r.task_id WHERE t.event_id = ?`).bind(eventId),
  ]);
  return { reports: attachTo(reports.results, atts.results) };
}

async function handleAttachment(env, me, id) {
  const a = await env.DB.prepare(`SELECT id, name, mime, data FROM attachment WHERE id = ?`).bind(id).first();
  if (!a) throw new HttpError(404, 'NOT_FOUND', 'Photo not found.');
  return a;
}

async function handleMyTasks(env, me) {
  const { results } = await env.DB.prepare(`SELECT t.*, e.code AS event_code, e.title AS event_title, e.kind AS event_kind, e.seq AS event_seq, e.status AS event_status,
      m.title AS milestone_title, m.day_to AS milestone_day_to, m.due_date AS milestone_due,
      (SELECT COUNT(*) FROM report r WHERE r.task_id = t.id) AS reports,
      (SELECT event_date FROM event WHERE kind = 'launch') AS launch_date
    FROM task t JOIN event e ON e.id = t.event_id LEFT JOIN milestone m ON m.id = t.milestone_id
    WHERE t.assignee_id = ? AND e.status IN ('planning','running') AND t.status <> 'dropped'
    ORDER BY CASE t.status WHEN 'blocked' THEN 0 WHEN 'doing' THEN 1 WHEN 'todo' THEN 2 ELSE 3 END, e.seq, t.position`).bind(me.id).all();
  const { results: lines } = await env.DB.prepare(`SELECT b.id, b.event_id, b.item FROM budget_line b JOIN event e ON e.id = b.event_id WHERE e.status IN ('planning','running') ORDER BY b.position`).all();
  return { tasks: results, budget_lines: lines };
}

async function handlePeopleList(env, me) {
  if (me.access === 'admin') {
    const { results } = await env.DB.prepare(`SELECT p.id, p.name, p.title, p.phone, p.access, p.is_owner, p.active, p.created_at,
        (SELECT COUNT(*) FROM task t WHERE t.assignee_id = p.id AND t.status IN ('todo','doing','blocked')) AS open_tasks,
        (SELECT COUNT(*) FROM report r WHERE r.person_id = p.id) AS reports
      FROM person p ORDER BY p.is_owner DESC, p.active DESC, p.name`).all();
    return { people: results };
  }
  const { results } = await env.DB.prepare(`SELECT id, name, title FROM person WHERE active = 1 ORDER BY name`).all();
  return { people: results };
}

const PERSON_FIELDS = { name: 'text!', title: 'text', phone: 'text', access: 'enum:admin|member|viewer' };

async function handlePeopleCreate(env, me, body) {
  requireRole(me, 'admin');
  const f = cleanFields(PERSON_FIELDS, body, false);
  const token = newToken();
  const res = await env.DB.batch([
    env.DB.prepare(`INSERT INTO person (name, title, phone, access, link_hash) VALUES (?, ?, ?, ?, ?)`).bind(f.name, f.title || null, f.phone || null, f.access || 'member', await sha256(token)),
    auditStmt(env, me, 'create', 'person', 'LAST', null, { name: f.name, access: f.access || 'member' }),
  ]);
  return { person_id: res[0].meta.last_row_id, token };
}

async function handlePeopleNewLink(env, me, id) {
  requireRole(me, 'admin');
  const p = await env.DB.prepare(`SELECT * FROM person WHERE id = ?`).bind(id).first();
  if (!p) throw new HttpError(404, 'NOT_FOUND', 'Person not found.');
  if (p.is_owner) throw new HttpError(409, 'BAD_STATE', 'The owner link is the ADMIN_KEY set in Cloudflare; change it there.');
  const token = newToken();
  await env.DB.batch([
    env.DB.prepare(`UPDATE person SET link_hash = ?, active = 1 WHERE id = ?`).bind(await sha256(token), p.id),
    auditStmt(env, me, 'new_link', 'person', p.id, null, null),
  ]);
  return { person_id: p.id, token };
}

async function handlePeoplePatch(env, me, id, body) {
  requireRole(me, 'admin');
  const p = await env.DB.prepare(`SELECT * FROM person WHERE id = ?`).bind(id).first();
  if (!p) throw new HttpError(404, 'NOT_FOUND', 'Person not found.');
  const f = cleanFields({ ...PERSON_FIELDS, name: 'text', active: 'int' }, body, true);
  if (p.is_owner && (('access' in f && f.access !== 'admin') || ('active' in f && !f.active))) throw new HttpError(409, 'BAD_STATE', 'The owner stays an active admin.');
  if ('active' in f) f.active = f.active ? 1 : 0;
  const keys = Object.keys(f);
  if (!keys.length) return { ok: true };
  await env.DB.batch([
    env.DB.prepare(`UPDATE person SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...keys.map((k) => f[k]), p.id),
    auditStmt(env, me, 'update', 'person', p.id, Object.fromEntries(keys.map((k) => [k, p[k]])), f),
  ]);
  return { ok: true };
}

async function handleSettings(env, me, body) {
  requireRole(me, 'admin');
  if ('members_can_add_tasks' in body) {
    await env.DB.batch([
      env.DB.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('members_can_add_tasks', ?)`).bind(body.members_can_add_tasks ? '1' : '0'),
      auditStmt(env, me, 'update', 'settings', null, null, { members_can_add_tasks: !!body.members_can_add_tasks }),
    ]);
  }
  return handleMe(env, me);
}

async function handleExport(env, me) {
  requireRole(me, 'admin', 'viewer');
  const q = (s) => env.DB.prepare(s);
  const r = await env.DB.batch([
    q(PROGRAMME_SQL),
    q(`SELECT * FROM section ORDER BY event_id, position`),
    q(`SELECT * FROM objective ORDER BY event_id, position`),
    q(`SELECT * FROM output ORDER BY event_id, position`),
    q(`SELECT * FROM milestone ORDER BY event_id, position`),
    q(`SELECT b.*, p.name AS responsible_name FROM budget_line b LEFT JOIN person p ON p.id = b.responsible_id ORDER BY b.event_id, b.position`),
    q(`SELECT t.*, p.name AS assignee_name, m.title AS milestone_title, m.day_to AS milestone_day_to, m.due_date AS milestone_due FROM task t LEFT JOIN person p ON p.id = t.assignee_id LEFT JOIN milestone m ON m.id = t.milestone_id ORDER BY t.event_id, t.position`),
    q(`SELECT r.*, p.name AS person_name, t.event_id, t.title AS task_title, b.item AS budget_item FROM report r JOIN person p ON p.id = r.person_id JOIN task t ON t.id = r.task_id LEFT JOIN budget_line b ON b.id = r.budget_line_id ORDER BY r.created_at`),
    q(`SELECT id, report_id, name, mime, bytes, created_at FROM attachment ORDER BY id`),
    q(`SELECT id, name, title, access, active, created_at FROM person ORDER BY id`),
    q(`SELECT a.*, p.name AS actor_name FROM audit a LEFT JOIN person p ON p.id = a.actor_id ORDER BY a.id DESC LIMIT 2000`),
  ]);
  return {
    exported_at: nowIso(),
    events: decorate(r[0].results),
    sections: r[1].results,
    objectives: r[2].results,
    outputs: r[3].results,
    milestones: r[4].results,
    budget_lines: r[5].results,
    tasks: r[6].results,
    reports: r[7].results.map((x) => ({ ...x, links: x.links ? JSON.parse(x.links) : [] })),
    attachments: r[8].results,
    people: r[9].results,
    audit: r[10].results,
  };
}

/* ---------- router ---------- */

const ROUTES = [
  ['GET', /^\/me$/, (c) => handleMe(c.env, c.me)],
  ['GET', /^\/me\/tasks$/, (c) => handleMyTasks(c.env, c.me)],
  ['PATCH', /^\/settings$/, (c) => handleSettings(c.env, c.me, c.body)],
  ['GET', /^\/programme$/, async (c) => ({ programme: await programme(c.env) })],
  ['GET', /^\/events\/(\d+)$/, (c, m) => handleEventGet(c.env, c.me, m[1])],
  ['PATCH', /^\/events\/(\d+)$/, (c, m) => handleEventPatch(c.env, c.me, m[1], c.body)],
  ['POST', /^\/events\/(\d+)\/(open|start|complete|reopen)$/, (c, m) => handleTransition(c.env, c.me, m[1], m[2], c.body)],
  ['GET', /^\/events\/(\d+)\/reports$/, (c, m) => handleEventReports(c.env, c.me, m[1])],
  ['POST', /^\/events\/(\d+)\/tasks$/, (c, m) => handleTaskCreate(c.env, c.me, m[1], c.body)],
  ['POST', /^\/events\/(\d+)\/(sections|objectives|outputs|milestones|budget-lines)$/, (c, m) => handleChildCreate(c.env, c.me, m[1], m[2], c.body)],
  ['PATCH', /^\/(sections|objectives|outputs|milestones|budget-lines)\/(\d+)$/, (c, m) => handleChildUpdate(c.env, c.me, m[1], m[2], c.body)],
  ['DELETE', /^\/(sections|objectives|outputs|milestones|budget-lines)\/(\d+)$/, (c, m) => handleChildDelete(c.env, c.me, m[1], m[2])],
  ['GET', /^\/tasks\/(\d+)$/, (c, m) => handleTaskGet(c.env, c.me, m[1])],
  ['PATCH', /^\/tasks\/(\d+)$/, (c, m) => handleTaskPatch(c.env, c.me, m[1], c.body)],
  ['POST', /^\/tasks\/(\d+)\/reports$/, (c, m) => handleReportCreate(c.env, c.me, m[1], c.body)],
  ['GET', /^\/attachments\/(\d+)$/, (c, m) => handleAttachment(c.env, c.me, m[1])],
  ['GET', /^\/people$/, (c) => handlePeopleList(c.env, c.me)],
  ['POST', /^\/people$/, (c) => handlePeopleCreate(c.env, c.me, c.body)],
  ['POST', /^\/people\/(\d+)\/new-link$/, (c, m) => handlePeopleNewLink(c.env, c.me, m[1])],
  ['PATCH', /^\/people\/(\d+)$/, (c, m) => handlePeoplePatch(c.env, c.me, m[1], c.body)],
  ['GET', /^\/export$/, (c) => handleExport(c.env, c.me)],
];

function ruleError(err) {
  const msg = String((err && err.message) || '');
  for (const code of RULE_CODES) {
    const m = msg.match(new RegExp(code + ':\\s*([^:]+)'));
    if (m) return new HttpError(409, code, m[1].trim());
  }
  return null;
}

export default {
  async fetch(req, env) {
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '');
    if (!path.startsWith('/api')) return json({ service: 'ecaymis-launch-tracker', ok: true }, 200, cors);
    try {
      if (!env.DB) throw new HttpError(500, 'NO_DATABASE', 'The Worker has no D1 binding named DB.');
      await ensureSchema(env);
      const me = await authenticate(req, env);
      if (!me) throw new HttpError(401, 'NO_ACCESS', 'Open the link you were sent.');
      const sub = path.slice(4) || '/';
      let body = {};
      if (req.method === 'POST' || req.method === 'PATCH') {
        const text = await req.text();
        if (text) {
          try {
            body = JSON.parse(text);
          } catch (_) {
            throw new HttpError(400, 'BAD_INPUT', 'The request body is not valid JSON.');
          }
        }
        if (!body || typeof body !== 'object' || Array.isArray(body)) body = {};
      }
      if (req.method !== 'GET') await rateLimit(env, me);
      for (const [method, re, handler] of ROUTES) {
        if (method !== req.method) continue;
        const m = sub.match(re);
        if (m) return json(await handler({ env, me, body }, m), 200, cors);
      }
      throw new HttpError(404, 'NOT_FOUND', 'No such address.');
    } catch (err) {
      const e = err instanceof HttpError ? err : ruleError(err);
      if (e) return json({ error: e.code, message: e.message, ...e.extra }, e.status, cors);
      console.error(err);
      return json({ error: 'SERVER', message: 'Something went wrong on the server.' }, 500, cors);
    }
  },
};
