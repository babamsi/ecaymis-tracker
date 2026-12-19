/* eCaymis Launch Tracker · web app (static, no build step) */

const CFG = window.TRACKER_CONFIG || {};
const API = String(CFG.api || '').replace(/\/+$/, '') + '/api';
const TOKEN_KEY = 'ect_token';
const LANG_KEY = 'ect_lang';

const state = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  me: null,
  settings: {},
  lang: localStorage.getItem(LANG_KEY) || CFG.lang || 'so',
  boardCol: 'todo',
  filters: { mine: false, workstream: '', milestone: '' },
  event: null,
  sheetTask: null,
  outbox: 0,
};

/* ---------------- words ---------------- */

const STR = {
  en: {
    app: 'Launch tracker', programme: 'Programme', my: 'My tasks', people: 'People', report: 'Board report',
    locked: 'Locked', planning: 'Planning', running: 'Running', complete: 'Complete',
    todo: 'To do', doing: 'Doing', blocked: 'Blocked', done: 'Done', dropped: 'Dropped',
    board: 'Board', plan: 'Plan', budget: 'Budget', reports: 'Reports', closeout: 'Close-out',
    meeting_n: 'Meeting {n}', launch: 'National Launch',
    approved: 'Approved', planned: 'Planned', spent: 'Spent', remaining: 'Remaining', baseline: 'Baseline', variance: 'Variance', actual: 'Actual',
    tasks_done: 'Tasks done', reports_n: 'Reports', open_tasks: 'Open tasks', delivered: 'Delivered', pending: 'Pending',
    open_btn: 'Open', start_btn: 'Start', complete_btn: 'Mark complete', reopen_btn: 'Reopen', view: 'View',
    locked_until: 'Locked until {code} is complete', locked_simple: 'Locked',
    add_report: 'Add report', what_done: 'What was done?', new_status: 'Task status', keep_status: 'Keep as it is',
    amount_spent: 'Amount spent (US$)', budget_line: 'Budget line', choose_line: 'Choose a line',
    links: 'Links (one per line)', photos: 'Photos (up to 3)', send: 'Send report',
    queued: 'Saved on this phone. It will be sent when the connection returns.', sent: 'Report sent.',
    assignee: 'Assigned to', unassigned: 'Unassigned', due: 'Due', workstream: 'Workstream', milestone: 'Milestone',
    all: 'All', mine: 'Mine', any: 'Any', new_task: 'New task', title: 'Title', details: 'Details', item: 'Item',
    save: 'Save', saved: 'Saved', cancel: 'Cancel', add: 'Add', delete: 'Remove', edit: 'Edit', close: 'Close', up: 'Up', down: 'Down',
    purpose: 'Purpose', objectives: 'Objectives', outputs: 'Expected outputs', importance: 'Importance', milestones: 'Milestones', sections: 'Other sections',
    add_section: 'Add a section', section_title: 'Section title', section_body: 'Text',
    evidence: 'Evidence (link or note)', no_evidence: 'No evidence yet',
    date: 'Date', time: 'Time', from: 'From', to: 'To', location: 'Location', participants: 'Participants', participants_note: 'Who takes part',
    official_name: 'Official name', date_note: 'Date note', details_h: 'Event details',
    day_from: 'From day', day_to: 'To day', due_date: 'Due date', day_range: 'Day {a}–{b}',
    responsible: 'Responsible', note: 'Note', add_line: 'Add a line', override: 'Budget override', override_reason: 'Reason for the override',
    no_access_t: 'Open the link you were sent', no_access_b: 'This tracker opens only from a personal link. Ask the coordinator for yours, then open it on this phone.',
    checks: 'Checks before completion', check_started: 'The event has been started', check_tasks: 'No task left open', check_outputs: 'Every output has evidence', check_lines: 'Every budget line has its spending', check_meetings: 'All three meetings are complete',
    n_open: '{n} open', n_missing: '{n} missing',
    close_locked: 'This event opens when {code} is complete.', close_planning: 'Set the plan, budget lines and tasks, then press Start. Start fixes the planned budget as the baseline.',
    close_running: 'When every check is green, mark the event complete. It then becomes read-only and the next event unlocks.', close_complete: 'Completed {d}. This event is read-only.',
    reopen_reason: 'Reason for reopening',
    reports_none: 'No reports yet.', tasks_none: 'Nothing here.', my_none: 'No open tasks are assigned to you.',
    add_person: 'Add a person', name: 'Name', role_title: 'Role or office', phone: 'Phone', access: 'Access',
    admin: 'Coordinator', member: 'Member', viewer: 'Viewer', active: 'Active', inactive: 'Stopped',
    new_link: 'New link', stop: 'Stop link', restart: 'Restart', link_once: 'This link is shown once. Copy it or send it now; a new link stops the old one.',
    copy: 'Copy', copied: 'Copied', whatsapp: 'Send on WhatsApp',
    members_add: 'Members can add their own tasks',
    outbox_n: '{n} waiting to send', outbox_t: 'Waiting to send', outbox_err: 'Could not be sent', remove: 'Remove',
    print: 'Print or save as PDF', download_json: 'All data (JSON)', download_tasks: 'Tasks (CSV)', download_budget: 'Budget (CSV)', download_reports: 'Reports (CSV)', download_kit: 'Spec for the SHIA document kit',
    offline: 'No connection.', err_LOCKED: 'Locked.', err_CONFLICT: 'Someone changed this a moment ago; it has been reloaded.', err_FORBIDDEN: 'Your link does not allow this.',
    forget: 'Forget this link on this device', drop_task: 'Drop task', drop_reason: 'Why is it dropped?',
    report_title: 'Report to the Board: National Launch and the three meetings', generated: 'Generated {d}',
    programme_sub: 'Three meetings, then the National Launch · approved US$100,000',
    total_line: 'Total', prev_done: 'Opens after {code}', status: 'Status', person: 'Person', task: 'Task', when: 'When',
    launch_prep: 'Preparation runs now; the launch itself completes only after the three meetings.',
    setting_up: 'Preparing the database…', loading: 'Loading…', retry: 'Try again',
    photo_too_big: 'One photo could not be reduced enough; it was skipped.',
    confirm_complete: 'Mark this event complete? It becomes read-only and the next event unlocks.',
  },
  so: {
    app: 'Raad-raaca daah-furka', programme: 'Barnaamijka', my: 'Hawlahayga', people: 'Dadka', report: 'Warbixinta Golaha',
    locked: 'Xiran', planning: 'Qorsheyn', running: 'Socda', complete: 'Dhammaaday',
    todo: 'La qabanayo', doing: 'Socota', blocked: 'Hakad', done: 'La dhammeeyay', dropped: 'La joojiyay',
    board: 'Hawlaha', plan: 'Qorshaha', budget: 'Miisaaniyadda', reports: 'Warbixinnada', closeout: 'Xiritaanka',
    meeting_n: 'Kulanka {n}', launch: 'Daah-furka Qaran',
    approved: 'La ansixiyay', planned: 'La qorsheeyay', spent: 'La isticmaalay', remaining: 'Haray', baseline: 'Asal', variance: 'Farqi', actual: 'Dhab',
    tasks_done: 'Hawlo dhammaaday', reports_n: 'Warbixinno', open_tasks: 'Hawlo furan', delivered: 'La gaaray', pending: 'Weli',
    open_btn: 'Fur', start_btn: 'Bilow', complete_btn: 'Dhammee', reopen_btn: 'Dib u fur', view: 'Eeg',
    locked_until: 'Wuu xiran yahay ilaa {code} la dhammeeyo', locked_simple: 'Xiran',
    add_report: 'Qor warbixin', what_done: 'Maxaa la qabtay?', new_status: 'Xaaladda hawsha', keep_status: 'Sidii ay ahayd',
    amount_spent: 'Lacagta la isticmaalay (US$)', budget_line: 'Sadarka miisaaniyadda', choose_line: 'Dooro sadar',
    links: 'Xiriiriyeyaal (mid sadar kasta)', photos: 'Sawirro (ilaa 3)', send: 'Dir warbixinta',
    queued: 'Taleefanka ayaa lagu kaydiyay. Waxaa la diri doonaa marka internetku soo laabto.', sent: 'Warbixinta waa la diray.',
    assignee: 'Loo xilsaaray', unassigned: 'Cid looma xilsaarin', due: 'Waqtiga', workstream: 'Qaybta', milestone: 'Marxaladda',
    all: 'Dhammaan', mine: 'Kuwayga', any: 'Dhammaan', new_task: 'Hawl cusub', title: 'Cinwaanka', details: 'Faahfaahin', item: 'Shayga',
    save: 'Kaydi', saved: 'Waa la kaydiyay', cancel: 'Ka noqo', add: 'Ku dar', delete: 'Ka saar', edit: 'Wax ka beddel', close: 'Xir', up: 'Kor', down: 'Hoos',
    purpose: 'Ujeeddada', objectives: 'Hadafyada', outputs: 'Wax-soo-saarka la filayo', importance: 'Muhiimadda', milestones: 'Marxaladaha', sections: 'Qaybo kale',
    add_section: 'Ku dar qayb', section_title: 'Cinwaanka qaybta', section_body: 'Qoraalka',
    evidence: 'Caddayn (xiriiriye ama qoraal)', no_evidence: 'Weli caddayn ma jirto',
    date: 'Taariikhda', time: 'Saacadda', from: 'Laga bilaabo', to: 'Ilaa', location: 'Goobta', participants: 'Ka-qaybgalayaasha', participants_note: 'Cidda ka qaybgalaysa',
    official_name: 'Magaca rasmiga ah', date_note: 'Xusuusin taariikheed', details_h: 'Faahfaahinta dhacdada',
    day_from: 'Maalinta laga bilaabo', day_to: 'Maalinta ugu dambaysa', due_date: 'Taariikhda la gaarayo', day_range: 'Maalinta {a}–{b}',
    responsible: 'Mas’uulka', note: 'Xusuusin', add_line: 'Ku dar sadar', override: 'Ka-badinta miisaaniyadda', override_reason: 'Sababta ka-badinta',
    no_access_t: 'Fur xiriiriyaha laguu soo diray', no_access_b: 'Bartaan waxaa lagu furaa xiriiriye gaar ah. Ka codso isku-duwaha kaaga, kadibna ku fur taleefankan.',
    checks: 'Hubinta ka hor dhammaystirka', check_started: 'Dhacdada waa la bilaabay', check_tasks: 'Hawl furan ma harin', check_outputs: 'Wax-soo-saar kasta caddayn ayuu leeyahay', check_lines: 'Sadar kasta kharashkiisa waa la sheegay', check_meetings: 'Saddexda kulan waa dhammaadeen',
    n_open: '{n} furan', n_missing: '{n} ka maqan',
    close_locked: 'Dhacdadani waxay furmaysaa marka {code} la dhammeeyo.', close_planning: 'Dhig qorshaha, sadarrada miisaaniyadda iyo hawlaha, kadibna riix Bilow. Bilowgu wuxuu asal ka dhigaa miisaaniyadda la qorsheeyay.',
    close_running: 'Marka hubin kasta cagaar noqoto, dhammee dhacdada. Waxay noqonaysaa mid aan wax laga beddeli karin, dhacdada xigtana way furmaysaa.', close_complete: 'Waxaa la dhammeeyay {d}. Dhacdadan wax lagama beddeli karo.',
    reopen_reason: 'Sababta dib loo furayo',
    reports_none: 'Weli warbixin lama qorin.', tasks_none: 'Waxba ma jiraan.', my_none: 'Hawl furan laguuma xilsaarin.',
    add_person: 'Ku dar qof', name: 'Magaca', role_title: 'Xilka ama xafiiska', phone: 'Taleefan', access: 'Fasaxa',
    admin: 'Isku-duwe', member: 'Xubin', viewer: 'Daawade', active: 'Shaqaynaya', inactive: 'La joojiyay',
    new_link: 'Xiriiriye cusub', stop: 'Jooji xiriiriyaha', restart: 'Dib u shid', link_once: 'Xiriiriyahan hal mar ayaa la muujinayaa. Hadda koobiyee ama dir; xiriiriye cusubi kii hore wuu joojinayaa.',
    copy: 'Koobiyee', copied: 'Waa la koobiyeeyay', whatsapp: 'Ku dir WhatsApp',
    members_add: 'Xubnuhu way ku dari karaan hawlahooda',
    outbox_n: '{n} sugaya in la diro', outbox_t: 'Sugaya in la diro', outbox_err: 'Lama diri karin', remove: 'Ka saar',
    print: 'Daabac ama PDF ahaan u kaydi', download_json: 'Xogta oo dhan (JSON)', download_tasks: 'Hawlaha (CSV)', download_budget: 'Miisaaniyadda (CSV)', download_reports: 'Warbixinnada (CSV)', download_kit: 'Faylka qalabka dukumentiyada SHIA',
    offline: 'Internet ma jiro.', err_LOCKED: 'Waa xiran yahay.', err_CONFLICT: 'Qof ayaa hadda wax ka beddelay; dib ayaa loo soo raray.', err_FORBIDDEN: 'Xiriiriyahaagu ma oggola tan.',
    forget: 'Ka saar xiriiriyahan qalabkan', drop_task: 'Jooji hawsha', drop_reason: 'Maxaa loo joojiyay?',
    report_title: 'Warbixinta Golaha Sare: Daah-furka Qaran iyo saddexda kulan', generated: 'La diyaariyay {d}',
    programme_sub: 'Saddex kulan, kadibna Daah-furka Qaran · la ansixiyay US$100,000',
    total_line: 'Wadarta', prev_done: 'Waxay furmaysaa {code} kadib', status: 'Xaaladda', person: 'Qofka', task: 'Hawsha', when: 'Goorta',
    launch_prep: 'Diyaarintu hadda way socotaa; daah-furka laftiisa waxaa la dhammeyn karaa saddexda kulan kadib.',
    setting_up: 'Kaydka xogta ayaa la diyaarinayaa…', loading: 'Waa la soo rarayaa…', retry: 'Isku day mar kale',
    photo_too_big: 'Sawir lama yarayn karin; waa laga boodday.',
    confirm_complete: 'Ma dhammaynaysaa dhacdadan? Wax lagama beddeli karo kadib, dhacdada xigtana way furmaysaa.',
  },
};
const MONTHS = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  so: ['Jan', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Lul', 'Ogs', 'Seb', 'Okt', 'Nof', 'Dis'],
};

function t(key, vars) {
  let s = (STR[state.lang] && STR[state.lang][key]) || STR.en[key] || key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v);
  return s;
}

/* ---------------- helpers ---------------- */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (c) => 'US$' + ((Number(c) || 0) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
const toCents = (v) => (v === '' || v === null || v === undefined ? null : Math.round(parseFloat(String(v).replace(/[, ]/g, '')) * 100));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isAdmin = () => state.me && state.me.access === 'admin';
const isViewer = () => state.me && state.me.access === 'viewer';
const uid = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);

function fmtDate(iso, withTime) {
  if (!iso) return '';
  if (/[ T]\d{2}:\d{2}/.test(String(iso))) {
    // server timestamps are UTC; show them in the phone's own time zone
    const dt = new Date(String(iso).replace(' ', 'T').slice(0, 19) + 'Z');
    if (!isNaN(dt)) {
      const pad = (n) => String(n).padStart(2, '0');
      iso = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
    }
  }
  const [d, tm] = String(iso).split(/[ T]/);
  const [y, m, day] = d.split('-').map(Number);
  if (!y || !m || !day) return iso;
  let s = `${day} ${MONTHS[state.lang === 'so' ? 'so' : 'en'][m - 1]} ${y}`;
  if (withTime && tm) s += ' · ' + tm.slice(0, 5);
  return s;
}
function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const today = () => new Date().toISOString().slice(0, 10);

/* Day 20 of the activity plan is the day before the launch. */
function dueOf(task, milestones, launchDate) {
  if (task.due_date) return task.due_date;
  const m = milestones ? milestones.find((x) => x.id === task.milestone_id) : null;
  const md = m ? m : task.milestone_day_to !== undefined ? { day_to: task.milestone_day_to, due_date: task.milestone_due } : null;
  if (!md) return null;
  if (md.due_date) return md.due_date;
  if (md.day_to && launchDate) return addDays(launchDate, md.day_to - 21);
  return null;
}

function eventLabel(e) {
  if (e.kind === 'launch') return t('launch');
  return t('meeting_n', { n: e.seq });
}
const shortCode = (code) => String(code || '').replace(/^SHIA-/, '').replace(/\/\d{4}$/, '');

function initials(name) {
  return String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join('');
}

function toast(msg, kind) {
  const el = $('#toast');
  el.textContent = msg;
  el.className = 'show ' + (kind || '');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (el.className = ''), 4200);
}

class ApiError extends Error {
  constructor(status, code, message, data) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data || {};
  }
}

async function api(method, path, body, retries = 5) {
  let res;
  try {
    res = await fetch(API + path, {
      method,
      headers: { Authorization: 'Bearer ' + state.token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (_) {
    throw new ApiError(0, 'OFFLINE', t('offline'));
  }
  let data = {};
  try {
    data = await res.json();
  } catch (_) {}
  if (res.status === 503 && data.error === 'SETTING_UP' && retries > 0) {
    await sleep(700);
    return api(method, path, body, retries - 1);
  }
  if (!res.ok) throw new ApiError(res.status, data.error || 'ERROR', data.message || 'HTTP ' + res.status, data);
  return data;
}

function errText(e) {
  if (!e) return '';
  const k = 'err_' + e.code;
  const local = STR[state.lang][k];
  if (e.code === 'CONFLICT' || e.code === 'FORBIDDEN' || e.code === 'OFFLINE') return local || e.message;
  return e.message || local || String(e);
}

async function act(fn, okMsg) {
  try {
    const r = await fn();
    if (okMsg) toast(okMsg, 'ok');
    return r;
  } catch (e) {
    toast(errText(e), 'err');
    if (e.status === 401) {
      state.me = null;
      render();
    }
    if (e.code === 'CONFLICT') rerender();
    return null;
  }
}

function download(name, text, type) {
  const blob = new Blob([text], { type: type || 'application/octet-stream' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}

function csv(rows) {
  return '\ufeff' + rows.map((r) => r.map((v) => {
    const s = String(v ?? '');
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(',')).join('\r\n');
}

/* ---------------- outbox (reports typed offline) ---------------- */

const IDB = { name: 'ect', store: 'outbox' };
function idb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(IDB.name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(IDB.store, { keyPath: 'client_id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function obTx(mode, fn) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB.store, mode);
    const st = tx.objectStore(IDB.store);
    const out = fn(st);
    tx.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
    tx.onerror = () => reject(tx.error);
  });
}
const outboxAll = () => obTx('readonly', (s) => s.getAll());
const outboxPut = (item) => obTx('readwrite', (s) => s.put(item));
const outboxDel = (id) => obTx('readwrite', (s) => s.delete(id));

let flushing = false;
async function flushOutbox() {
  if (flushing || !state.token) return;
  flushing = true;
  try {
    const items = await outboxAll();
    for (const it of items) {
      if (it.error) continue;
      try {
        await api('POST', `/tasks/${it.task_id}/reports`, it.payload);
        await outboxDel(it.client_id);
        toast(t('sent'), 'ok');
      } catch (e) {
        if (e.code === 'OFFLINE' || e.status >= 500 || e.status === 429) break;
        if (e.status === 401) break;
        it.error = errText(e);
        await outboxPut(it);
      }
    }
  } catch (_) {
  } finally {
    flushing = false;
    await updateOutboxBadge();
  }
}
async function updateOutboxBadge() {
  try {
    const items = await outboxAll();
    state.outbox = items.length;
  } catch (_) {
    state.outbox = 0;
  }
  const b = $('#ob-badge');
  if (b) {
    b.textContent = t('outbox_n', { n: state.outbox });
    b.hidden = !state.outbox;
  }
}

/* ---------------- photos ---------------- */

async function compressPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    // receipts stay readable at 1280 px; ~300 KB keeps each request light on the free plan
    let max = 1280;
    for (let attempt = 0; attempt < 4; attempt++) {
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * scale);
      c.height = Math.round(img.naturalHeight * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      for (const q of [0.7, 0.6, 0.5]) {
        const data = c.toDataURL('image/jpeg', q);
        if (data.length <= 350000) return { name: file.name || 'photo.jpg', data };
      }
      max = Math.round(max * 0.7);
    }
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* ---------------- routing ---------------- */

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  return h.split('/').filter(Boolean);
}

async function boot() {
  const parts = parseHash();
  if (parts[0] === 'k' && parts[1]) {
    state.token = decodeURIComponent(parts[1]);
    localStorage.setItem(TOKEN_KEY, state.token);
    history.replaceState(null, '', location.pathname + location.search + '#/');
  }
  document.documentElement.lang = state.lang;
  if (!state.token) return renderNoAccess();
  $('#app').innerHTML = `<div class="boot"><div class="spinner"></div><p>${esc(t('loading'))}</p></div>`;
  try {
    const r = await api('GET', '/me');
    state.me = r.me;
    state.settings = r.settings;
  } catch (e) {
    if (e.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      state.token = '';
      return renderNoAccess();
    }
    $('#app').innerHTML = `<div class="boot"><p>${esc(errText(e))}</p><button class="btn" data-act="reload">${esc(t('retry'))}</button></div>`;
    return;
  }
  render();
  flushOutbox();
}

function renderNoAccess() {
  $('#app').innerHTML = `
  <div class="noaccess">
    <div class="mark">${logoSvg(56)}</div>
    <h1>${esc(t('no_access_t'))}</h1>
    <p>${esc(t('no_access_b'))}</p>
    <div class="lang-row">${langToggle()}</div>
  </div>`;
}

function logoSvg(size) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#002549"/><path d="M14 40 L26 28 L38 36 L50 22" fill="none" stroke="#A0D1F3" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="14" cy="40" r="5" fill="#fff"/><circle cx="26" cy="28" r="5" fill="#fff"/><circle cx="38" cy="36" r="5" fill="#fff"/><circle cx="50" cy="22" r="6" fill="#FEC32A"/></svg>`;
}

function langToggle() {
  return `<div class="seg small" role="group" aria-label="Language">
    <button data-act="lang" data-lang="so" class="${state.lang === 'so' ? 'on' : ''}">SO</button>
    <button data-act="lang" data-lang="en" class="${state.lang === 'en' ? 'on' : ''}">EN</button></div>`;
}

function shell(main, active) {
  const nav = [
    ['programme', '#/', t('programme')],
    ...(isViewer() ? [] : [['my', '#/my', t('my')]]),
    ...(isAdmin() ? [['people', '#/people', t('people')]] : []),
    ...(isAdmin() || isViewer() ? [['report', '#/report', t('report')]] : []),
  ];
  return `
  <header class="top">
    <div class="top-in">
      <a class="brand" href="#/">${logoSvg(30)}<span><b>eCaymis</b><small>${esc(t('app'))}</small></span></a>
      <div class="top-right">
        <span id="ob-badge" class="badge warn" ${state.outbox ? '' : 'hidden'}>${esc(t('outbox_n', { n: state.outbox }))}</span>
        ${langToggle()}
        <button class="who" data-act="menu" title="${esc(state.me.name)}"><span class="av">${esc(initials(state.me.name))}</span></button>
      </div>
    </div>
    <nav class="tabs-top">${nav.map(([k, href, label]) => `<a href="${href}" class="${active === k ? 'on' : ''}">${esc(label)}</a>`).join('')}</nav>
  </header>
  <main class="wrap">${main}</main>`;
}

let renderSeq = 0;
async function render() {
  if (!state.me) return renderNoAccess();
  const seq = ++renderSeq;
  const p = parseHash();
  try {
    let html;
    if (p[0] === 'e' && p[1]) html = await viewEvent(Number(p[1]), p[2] || 'board');
    else if (p[0] === 'my') html = await viewMy();
    else if (p[0] === 'people' && isAdmin()) html = await viewPeople();
    else if (p[0] === 'report' && (isAdmin() || isViewer())) html = await viewReport();
    else html = await viewProgramme();
    if (seq !== renderSeq) return;
    const scroll = window.scrollY;
    $('#app').innerHTML = html;
    if (state.keepScroll) window.scrollTo(0, scroll);
    state.keepScroll = false;
    afterRender();
  } catch (e) {
    if (e.status === 401) {
      state.me = null;
      localStorage.removeItem(TOKEN_KEY);
      return renderNoAccess();
    }
    $('#app').innerHTML = shell(`<div class="empty"><p>${esc(errText(e))}</p><button class="btn" data-act="reload">${esc(t('retry'))}</button></div>`, '');
  }
}
function rerender() {
  state.keepScroll = true;
  render();
  if (state.sheetTask) openTask(state.sheetTask, true);
}

function afterRender() {
  updateOutboxBadge();
  $$('[data-photo]').forEach(loadPhoto);
}

/* ---------------- programme ---------------- */

function statusPill(s) {
  return `<span class="pill st-${esc(s)}">${esc(t(s))}</span>`;
}

function progress(done, total) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return `<div class="bar" role="img" aria-label="${done} / ${total}"><span style="width:${pct}%"></span></div>`;
}

async function viewProgramme() {
  const { programme } = await api('GET', '/programme');
  const approved = programme.reduce((s, e) => s + e.approved_cents + e.override_cents, 0);
  const planned = programme.reduce((s, e) => s + e.planned_cents, 0);
  const spent = programme.reduce((s, e) => s + e.actual_cents, 0);
  const done = programme.reduce((s, e) => s + e.tasks_done, 0);
  const total = programme.reduce((s, e) => s + e.tasks_total, 0);
  const cards = programme.map((e, i) => {
    const when = [e.event_date ? fmtDate(e.event_date) : '', e.time_from ? `${e.time_from}–${e.time_to || ''}` : '', e.location || ''].filter(Boolean).join(' · ');
    let note = '';
    if (e.status === 'locked') note = `<p class="lockline">🔒 ${esc(e.locked_by ? t('locked_until', { code: shortCode(e.locked_by) }) : t('locked_simple'))}</p>`;
    else if (e.kind === 'launch' && e.status !== 'complete') note = `<p class="muted small">${esc(t('launch_prep'))}</p>`;
    let action = '';
    if (isAdmin()) {
      if (e.can_open) action = `<button class="btn primary" data-act="transition" data-id="${e.id}" data-do="open">${esc(t('open_btn'))}</button>`;
      else if (e.status === 'running' && e.can_complete) action = `<a class="btn primary" href="#/e/${e.id}/close">${esc(t('complete_btn'))}</a>`;
    }
    return `
    <li class="step ${e.status === 'locked' ? 'is-locked' : ''}">
      <div class="step-dot st-${esc(e.status)}">${e.status === 'complete' ? '✓' : i + 1}</div>
      <a class="card event-card" href="${e.status === 'locked' && !isAdmin() ? '#/' : '#/e/' + e.id}">
        <div class="ec-head"><span class="eyebrow">${esc(eventLabel(e))} · ${esc(shortCode(e.code))}</span>${statusPill(e.status)}</div>
        <h3>${esc(e.title)}</h3>
        ${when ? `<p class="muted small">${esc(when)}</p>` : e.date_note ? `<p class="muted small">${esc(e.date_note)}</p>` : ''}
        <div class="ec-stats">
          <div><span class="k">${esc(t('tasks_done'))}</span><b>${e.tasks_done}/${e.tasks_total}</b>${progress(e.tasks_done, e.tasks_total)}</div>
          <div><span class="k">${esc(t('spent'))}</span><b>${money(e.actual_cents)}</b><span class="k">/ ${money(e.approved_cents + e.override_cents)}</span></div>
        </div>
        ${note}
      </a>
      ${action ? `<div class="step-act">${action}</div>` : ''}
    </li>`;
  });
  return shell(`
    <section class="hero">
      <h1>${esc(t('programme'))}</h1>
      <p class="muted">${esc(t('programme_sub'))}</p>
      <div class="tiles">
        <div class="tile"><span>${esc(t('approved'))}</span><b>${money(approved)}</b></div>
        <div class="tile"><span>${esc(t('planned'))}</span><b>${money(planned)}</b></div>
        <div class="tile"><span>${esc(t('spent'))}</span><b>${money(spent)}</b></div>
        <div class="tile"><span>${esc(t('tasks_done'))}</span><b>${done}/${total}</b></div>
      </div>
    </section>
    <ol class="steps">${cards.join('')}</ol>`, 'programme');
}

/* ---------------- event ---------------- */

async function viewEvent(id, tab) {
  const data = await api('GET', `/events/${id}`);
  state.event = data;
  const e = data.event;
  const tabs = ['board', 'plan', 'budget', 'reports', 'close'];
  const open = e.status === 'planning' || e.status === 'running';
  let body = '';
  if (tab === 'plan') body = tabPlan(data, open);
  else if (tab === 'budget') body = tabBudget(data, open);
  else if (tab === 'reports') body = await tabReports(data);
  else if (tab === 'close') body = tabClose(data);
  else body = tabBoard(data, open);
  const when = [e.event_date ? fmtDate(e.event_date) : e.date_note || '', e.time_from ? `${e.time_from}–${e.time_to || ''}` : '', e.location || '', e.participants ? `${e.participants} ${t('participants').toLowerCase()}` : ''].filter(Boolean).join(' · ');
  return shell(`
    <section class="ev-head">
      <a class="back" href="#/">← ${esc(t('programme'))}</a>
      <div class="ec-head"><span class="eyebrow">${esc(eventLabel(e))} · ${esc(e.code)}</span>${statusPill(e.status)}</div>
      <h1>${esc(e.title)}</h1>
      ${when ? `<p class="muted">${esc(when)}</p>` : ''}
      <div class="mini">
        <span>${esc(t('tasks_done'))} <b>${e.tasks_done}/${e.tasks_total}</b></span>
        <span>${esc(t('spent'))} <b>${money(e.actual_cents)}</b> / ${money(e.approved_cents + e.override_cents)}</span>
        <span>${esc(t('reports_n'))} <b>${e.reports}</b></span>
      </div>
      ${e.status === 'locked' ? `<p class="lockline">🔒 ${esc(e.locked_by ? t('close_locked', { code: shortCode(e.locked_by) }) : t('locked_simple'))}</p>` : ''}
    </section>
    <nav class="subtabs">${tabs.map((k) => `<a href="#/e/${e.id}/${k}" class="${tab === k ? 'on' : ''}">${esc(t(k === 'close' ? 'closeout' : k))}</a>`).join('')}</nav>
    <section class="tabbody">${body}</section>`, 'programme');
}

function canEditTask(task) {
  if (isAdmin()) return true;
  return state.me.access === 'member' && task.assignee_id === state.me.id;
}

function taskCard(task, data, open) {
  const due = dueOf(task, data.milestones, data.launch_date);
  const late = due && due < today() && task.status !== 'done' && task.status !== 'dropped';
  const ms = data.milestones.find((m) => m.id === task.milestone_id);
  const drag = open && canEditTask(task) && task.status !== 'dropped';
  return `
  <article class="tcard ${task.assignee_id === state.me.id ? 'is-mine' : ''}" data-act="task" data-id="${task.id}" ${drag ? 'draggable="true"' : ''} tabindex="0">
    <h4>${esc(task.title)}</h4>
    <div class="chips">
      ${task.workstream ? `<span class="chip">${esc(task.workstream)}</span>` : ''}
      ${ms ? `<span class="chip ghost">${esc(ms.title)}</span>` : ''}
    </div>
    <div class="tmeta">
      <span class="person">${task.assignee_name ? `<span class="av sm">${esc(initials(task.assignee_name))}</span>${esc(task.assignee_name)}` : `<span class="muted">${esc(t('unassigned'))}</span>`}</span>
      <span class="right">${due ? `<span class="${late ? 'late' : 'muted'}">${esc(fmtDate(due))}</span>` : ms && ms.day_to ? `<span class="muted">${esc(t('day_range', { a: ms.day_from, b: ms.day_to }))}</span>` : ''}${task.reports ? ` <span class="rc" title="${esc(t('reports_n'))}">✎ ${task.reports}</span>` : ''}</span>
    </div>
  </article>`;
}

function tabBoard(data, open) {
  const f = state.filters;
  const workstreams = [...new Set(data.tasks.map((x) => x.workstream).filter(Boolean))];
  let tasks = data.tasks.filter((x) => x.status !== 'dropped');
  if (f.mine) tasks = tasks.filter((x) => x.assignee_id === state.me.id);
  if (f.workstream) tasks = tasks.filter((x) => x.workstream === f.workstream);
  if (f.milestone) tasks = tasks.filter((x) => String(x.milestone_id) === f.milestone);
  const cols = ['todo', 'doing', 'blocked', 'done'];
  const dropped = data.tasks.filter((x) => x.status === 'dropped');
  const canAdd = open && (isAdmin() || (state.me.access === 'member' && state.settings.members_can_add_tasks));
  const colHtml = cols.map((c) => {
    const list = tasks.filter((x) => x.status === c);
    return `<div class="col ${state.boardCol === c ? 'sel' : ''}" data-status="${c}">
      <div class="col-h"><span class="dot st-${c}"></span>${esc(t(c))}<span class="n">${list.length}</span></div>
      <div class="col-b">${list.map((x) => taskCard(x, data, open)).join('') || `<p class="muted small pad">${esc(t('tasks_none'))}</p>`}</div>
    </div>`;
  }).join('');
  return `
  <div class="toolbar">
    <div class="seg" role="group">
      <button data-act="filter-mine" data-v="0" class="${!f.mine ? 'on' : ''}">${esc(t('all'))}</button>
      <button data-act="filter-mine" data-v="1" class="${f.mine ? 'on' : ''}">${esc(t('mine'))}</button>
    </div>
    ${workstreams.length ? `<select data-change="filter-ws" aria-label="${esc(t('workstream'))}"><option value="">${esc(t('workstream'))}: ${esc(t('any'))}</option>${workstreams.map((w) => `<option ${f.workstream === w ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select>` : ''}
    ${data.milestones.length ? `<select data-change="filter-ms" aria-label="${esc(t('milestone'))}"><option value="">${esc(t('milestone'))}: ${esc(t('any'))}</option>${data.milestones.map((m) => `<option value="${m.id}" ${f.milestone === String(m.id) ? 'selected' : ''}>${esc(m.title)}</option>`).join('')}</select>` : ''}
    ${canAdd ? `<button class="btn primary" data-act="new-task">+ ${esc(t('new_task'))}</button>` : ''}
  </div>
  <div class="colpick seg wide" role="tablist">${cols.map((c) => `<button data-act="col" data-col="${c}" class="${state.boardCol === c ? 'on' : ''}">${esc(t(c))} <span class="n">${tasks.filter((x) => x.status === c).length}</span></button>`).join('')}</div>
  <div class="kanban">${colHtml}</div>
  ${dropped.length ? `<details class="dropped"><summary>${esc(t('dropped'))} (${dropped.length})</summary>${dropped.map((x) => `<div class="drow" data-act="task" data-id="${x.id}"><s>${esc(x.title)}</s> <span class="muted small">${esc(x.drop_reason || '')}</span></div>`).join('')}</details>` : ''}`;
}

function field(label, inner, cls) {
  return `<label class="fld ${cls || ''}"><span>${esc(label)}</span>${inner}</label>`;
}

function tabPlan(data, open) {
  const e = data.event;
  const ed = isAdmin() && open;
  const ro = (label, v) => (v ? `<div class="ro"><span class="k">${esc(label)}</span><p class="pre">${esc(v)}</p></div>` : '');
  const editBox = (kind, id, fields, extra) => `
    <details class="erow" data-row="${kind}" data-id="${id}">
      <summary>${esc(t('edit'))}</summary>
      <div class="erow-f">${fields}<div class="actions">${extra || ''}<span class="grow"></span><button class="btn sm ghost" data-act="child-del">${esc(t('delete'))}</button><button class="btn sm primary" data-act="child-save">${esc(t('save'))}</button></div></div>
    </details>`;

  const details = `<div class="card">
      <h3>${esc(t('details_h'))}</h3>
      ${ro(t('official_name'), e.official_name)}
      ${ro(t('date'), [e.event_date ? fmtDate(e.event_date) : '', e.date_note].filter(Boolean).join(' · '))}
      ${ro(t('time'), e.time_from ? `${e.time_from}–${e.time_to || ''}` : '')}
      ${ro(t('location'), e.location)}
      ${ro(t('participants'), [e.participants, e.participants_note].filter(Boolean).join(' · '))}
      ${ro(t('purpose'), e.purpose)}
      ${ro(t('importance'), e.importance)}
      ${ed ? `<details class="edit"><summary>${esc(t('edit'))}</summary>
        <form class="form" data-form="event">
          ${field(t('title'), `<input name="title" value="${esc(e.title)}">`)}
          ${field(t('official_name'), `<input name="official_name" value="${esc(e.official_name)}">`)}
          <div class="grid3">
            ${field(t('date'), `<input type="date" name="event_date" value="${esc(e.event_date)}">`)}
            ${field(t('from'), `<input type="time" name="time_from" value="${esc(e.time_from)}">`)}
            ${field(t('to'), `<input type="time" name="time_to" value="${esc(e.time_to)}">`)}
          </div>
          ${field(t('date_note'), `<input name="date_note" value="${esc(e.date_note)}">`)}
          <div class="grid2">
            ${field(t('location'), `<input name="location" value="${esc(e.location)}">`)}
            ${field(t('participants'), `<input type="number" min="0" name="participants" value="${esc(e.participants)}">`)}
          </div>
          ${field(t('participants_note'), `<textarea name="participants_note" rows="2">${esc(e.participants_note)}</textarea>`)}
          ${field(t('purpose'), `<textarea name="purpose" rows="3">${esc(e.purpose)}</textarea>`)}
          ${field(t('importance'), `<textarea name="importance" rows="3">${esc(e.importance)}</textarea>`)}
          <div class="actions"><button class="btn primary">${esc(t('save'))}</button></div>
        </form></details>` : ''}
    </div>`;

  const block = (title, rows, addForm) => `
    <div class="card">
      <h3>${esc(title)}</h3>
      ${rows.length ? `<div class="list">${rows.join('')}</div>` : `<p class="muted small">${esc(t('tasks_none'))}</p>`}
      ${ed ? addForm : ''}
    </div>`;

  const objectives = block(t('objectives'), data.objectives.map((o) => `
    <div class="item"><div class="lrow ro"><span class="bullet">•</span><p>${esc(o.text)}</p></div>
    ${ed ? editBox('objectives', o.id, `<textarea name="text" rows="2">${esc(o.text)}</textarea>`) : ''}</div>`),
    `<form class="addrow" data-form="child" data-kind="objectives"><input name="text" placeholder="${esc(t('objectives'))}…" required><button class="btn">${esc(t('add'))}</button></form>`);

  const outputs = block(t('outputs'), data.outputs.map((o) => `
    <div class="item"><div class="lrow ro"><span class="tick ${o.evidence ? 'ok' : ''}">${o.evidence ? '✓' : '○'}</span><div><p>${esc(o.text)}</p><p class="small ${o.evidence ? '' : 'muted'}">${o.evidence ? linkify(o.evidence) : esc(t('no_evidence'))}</p></div></div>
    ${ed ? editBox('outputs', o.id, `<textarea name="text" rows="2">${esc(o.text)}</textarea><input name="evidence" value="${esc(o.evidence)}" placeholder="${esc(t('evidence'))}">`) : ''}</div>`),
    `<form class="addrow" data-form="child" data-kind="outputs"><input name="text" placeholder="${esc(t('outputs'))}…" required><button class="btn">${esc(t('add'))}</button></form>`);

  const isLaunch = e.kind === 'launch';
  const milestones = block(t('milestones'), data.milestones.map((m) => `
    <div class="item"><div class="lrow ro"><span class="bullet">◆</span><p>${esc(m.title)} <span class="muted small">${m.due_date ? esc(fmtDate(m.due_date)) : m.day_to ? esc(t('day_range', { a: m.day_from, b: m.day_to })) : ''}</span></p></div>
    ${ed ? editBox('milestones', m.id, `<input name="title" value="${esc(m.title)}">${isLaunch ? `<div class="grid2"><input type="number" name="day_from" value="${esc(m.day_from)}" placeholder="${esc(t('day_from'))}"><input type="number" name="day_to" value="${esc(m.day_to)}" placeholder="${esc(t('day_to'))}"></div>` : `<input type="date" name="due_date" value="${esc(m.due_date)}">`}`) : ''}</div>`),
    `<form class="addrow" data-form="child" data-kind="milestones"><input name="title" placeholder="${esc(t('milestones'))}…" required>${isLaunch ? `<input type="number" name="day_from" placeholder="${esc(t('day_from'))}"><input type="number" name="day_to" placeholder="${esc(t('day_to'))}">` : `<input type="date" name="due_date">`}<button class="btn">${esc(t('add'))}</button></form>`);

  const sections = data.sections.map((s, i) => `
    <div class="card">
      <h3>${esc(s.title)}</h3>
      <p class="pre">${esc(s.body)}</p>
      ${ed ? editBox('sections', s.id, `${field(t('section_title'), `<input name="title" value="${esc(s.title)}">`)}${field(t('section_body'), `<textarea name="body" rows="5">${esc(s.body)}</textarea>`)}`,
        `<button class="btn sm ghost" data-act="sec-move" data-dir="-1" ${i === 0 ? 'disabled' : ''}>↑ ${esc(t('up'))}</button><button class="btn sm ghost" data-act="sec-move" data-dir="1" ${i === data.sections.length - 1 ? 'disabled' : ''}>↓ ${esc(t('down'))}</button>`) : ''}
    </div>`).join('');

  const addSection = ed
    ? `<details class="card dashed addsec"><summary>+ ${esc(t('add_section'))}</summary>
        <form class="form" data-form="child" data-kind="sections">
          ${field(t('section_title'), `<input name="title" required>`)}
          ${field(t('section_body'), `<textarea name="body" rows="3"></textarea>`)}
          <div class="actions"><button class="btn primary">${esc(t('add'))}</button></div>
        </form></details>`
    : '';

  return `<div class="plan">${details}${objectives}${outputs}${milestones}${sections}${addSection}</div>`;
}

function linkify(s) {
  const v = String(s || '');
  if (/^https?:\/\/\S+$/i.test(v)) return `<a href="${esc(v)}" target="_blank" rel="noopener">${esc(v.length > 60 ? v.slice(0, 57) + '…' : v)}</a>`;
  return esc(v);
}

function tabBudget(data, open) {
  const e = data.event;
  const ed = isAdmin() && open;
  const limit = e.approved_cents + e.override_cents;
  const planned = data.budget_lines.reduce((s, b) => s + b.planned_cents, 0);
  const actual = data.budget_lines.reduce((s, b) => s + (b.actual_cents || 0), 0);
  const people = data.people;
  const peopleOpts = (sel) => `<option value="">—</option>` + people.map((p) => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
  const rows = data.budget_lines.map((b) => {
    const varc = b.actual_cents === null ? '' : money(b.planned_cents - b.actual_cents);
    if (ed) {
      return `<tr data-row="budget-lines" data-id="${b.id}">
        <td><textarea name="item" rows="2">${esc(b.item)}</textarea><input name="note" value="${esc(b.note)}" placeholder="${esc(t('note'))}" class="mt"></td>
        <td><select name="responsible_id">${peopleOpts(b.responsible_id)}</select></td>
        <td><input name="planned" inputmode="decimal" value="${(b.planned_cents / 100).toFixed(2).replace(/\.00$/, '')}"></td>
        <td><input name="actual" inputmode="decimal" value="${b.actual_cents === null ? '' : (b.actual_cents / 100).toFixed(2).replace(/\.00$/, '')}" placeholder="—"></td>
        <td class="num">${varc}</td>
        <td class="act"><div class="ra"><button class="btn sm" data-act="line-save">${esc(t('save'))}</button><button class="btn sm ghost" data-act="child-del">${esc(t('delete'))}</button></div></td>
      </tr>`;
    }
    return `<tr><td>${esc(b.item)}${b.note ? `<div class="small muted">${esc(b.note)}</div>` : ''}</td><td>${esc(b.responsible_name || '—')}</td><td class="num">${money(b.planned_cents)}</td><td class="num">${b.actual_cents === null ? '<span class="muted">—</span>' : money(b.actual_cents)}</td><td class="num">${varc}</td></tr>`;
  }).join('');
  const pctPlanned = limit ? Math.min(100, Math.round((planned / limit) * 100)) : 0;
  const pctActual = limit ? Math.min(100, Math.round((actual / limit) * 100)) : 0;
  return `
  <div class="tiles">
    <div class="tile"><span>${esc(t('approved'))}</span><b>${money(limit)}</b>${e.override_cents ? `<small>+${money(e.override_cents)} override</small>` : ''}</div>
    <div class="tile"><span>${esc(t('planned'))}</span><b>${money(planned)}</b></div>
    <div class="tile"><span>${esc(t('spent'))}</span><b>${money(actual)}</b></div>
    <div class="tile"><span>${esc(t('remaining'))}</span><b>${money(limit - actual)}</b></div>
  </div>
  <div class="dualbar"><span class="p" style="width:${pctPlanned}%"></span><span class="a" style="width:${pctActual}%"></span></div>
  <div class="card tablecard">
    <table class="tbl budget">
      <thead><tr><th>${esc(t('item'))}</th><th>${esc(t('responsible'))}</th><th class="num">${esc(t('planned'))}</th><th class="num">${esc(t('actual'))}</th><th class="num">${esc(t('variance'))}</th>${ed ? '<th></th>' : ''}</tr></thead>
      <tbody>${rows || `<tr><td colspan="6" class="muted">${esc(t('tasks_none'))}</td></tr>`}</tbody>
      <tfoot><tr><td>${esc(t('total_line'))}</td><td></td><td class="num">${money(planned)}</td><td class="num">${money(actual)}</td><td class="num">${money(planned - actual)}</td>${ed ? '<td></td>' : ''}</tr></tfoot>
    </table>
  </div>
  ${ed ? `<form class="card form dashed" data-form="line">
      <h3>+ ${esc(t('add_line'))}</h3>
      <div class="grid3">
        ${field(t('item'), `<input name="item" required>`, 'span2')}
        ${field(t('planned'), `<input name="planned" inputmode="decimal" required>`)}
      </div>
      ${field(t('responsible'), `<select name="responsible_id">${peopleOpts(null)}</select>`)}
      <div class="actions"><button class="btn primary">${esc(t('add'))}</button></div>
    </form>
    <form class="card form" data-form="override">
      <h3>${esc(t('override'))}</h3>
      <div class="grid2">
        ${field('US$', `<input name="override" inputmode="decimal" value="${(e.override_cents / 100) || ''}">`)}
        ${field(t('override_reason'), `<input name="override_reason" value="${esc(e.override_reason)}">`)}
      </div>
      <div class="actions"><button class="btn">${esc(t('save'))}</button></div>
    </form>` : ''}`;
}

function reportItem(r, withTask) {
  const st = r.new_status ? `<span class="pill st-${esc(r.new_status)}">${esc(t(r.new_status))}</span>` : '';
  return `<article class="rep">
    <div class="rep-h"><span class="av sm">${esc(initials(r.person_name))}</span><b>${esc(r.person_name)}</b><span class="muted small">${esc(fmtDate(r.created_at, true))}</span>${st}</div>
    ${withTask ? `<a class="small tasklink" data-act="task" data-id="${r.task_id}" href="javascript:void 0">${esc(r.task_title)}</a>` : ''}
    <p class="pre">${esc(r.body)}</p>
    ${r.spent_cents ? `<p class="small"><b>${money(r.spent_cents)}</b> · ${esc(r.budget_item || '')}</p>` : ''}
    ${r.links && r.links.length ? `<p class="small">${r.links.map(linkify).join('<br>')}</p>` : ''}
    ${r.photos && r.photos.length ? `<div class="photos">${r.photos.map((p) => `<button class="ph" data-act="photo" data-pid="${p.id}"><img alt="${esc(p.name)}" data-photo="${p.id}"></button>`).join('')}</div>` : ''}
  </article>`;
}

const photoCache = new Map();
async function loadPhoto(img) {
  const id = img.dataset.photo;
  if (!id || img.src) return;
  try {
    if (!photoCache.has(id)) photoCache.set(id, (await api('GET', `/attachments/${id}`)).data);
    img.src = photoCache.get(id);
  } catch (_) {}
}

async function tabReports(data) {
  const { reports } = await api('GET', `/events/${data.event.id}/reports`);
  return `<div class="feed">${reports.length ? reports.map((r) => reportItem(r, true)).join('') : `<p class="muted">${esc(t('reports_none'))}</p>`}</div>`;
}

function tabClose(data) {
  const e = data.event;
  const miss = Object.fromEntries(e.missing.map((m) => [m.key, m]));
  const row = (ok, label, detail, href) => `<li class="${ok ? 'ok' : 'no'}"><span class="ci">${ok ? '✓' : '!'}</span><span class="cl">${esc(label)}</span>${!ok && detail ? `<a class="small" href="${href}">${esc(detail)}</a>` : ''}</li>`;
  const checks = [
    row(e.status === 'running' || e.status === 'complete', t('check_started'), '', ''),
    row(!miss.open_tasks, t('check_tasks'), miss.open_tasks ? t('n_open', { n: miss.open_tasks.n }) : '', `#/e/${e.id}/board`),
    row(!miss.outputs_missing, t('check_outputs'), miss.outputs_missing ? t('n_missing', { n: miss.outputs_missing.n }) : '', `#/e/${e.id}/plan`),
    row(!miss.lines_unreported, t('check_lines'), miss.lines_unreported ? t('n_missing', { n: miss.lines_unreported.n }) : '', `#/e/${e.id}/budget`),
    ...(e.kind === 'launch' ? [row(!miss.meetings_open, t('check_meetings'), miss.meetings_open ? miss.meetings_open.codes.map(shortCode).join(', ') : '', '#/')] : []),
  ];
  let text = '';
  let action = '';
  if (e.status === 'locked') {
    text = e.locked_by ? t('close_locked', { code: shortCode(e.locked_by) }) : '';
    if (isAdmin() && e.can_open) action = `<button class="btn primary" data-act="transition" data-id="${e.id}" data-do="open">${esc(t('open_btn'))}</button>`;
  } else if (e.status === 'planning') {
    text = t('close_planning');
    if (isAdmin()) action = `<button class="btn primary" data-act="transition" data-id="${e.id}" data-do="start">${esc(t('start_btn'))}</button>`;
  } else if (e.status === 'running') {
    text = t('close_running');
    if (isAdmin()) action = `<button class="btn primary" data-act="transition" data-id="${e.id}" data-do="complete" ${e.can_complete ? '' : 'disabled'}>${esc(t('complete_btn'))}</button>`;
  } else {
    text = t('close_complete', { d: fmtDate(e.completed_at, true) });
    if (isAdmin()) action = `<form class="addrow" data-form="reopen"><input name="reason" placeholder="${esc(t('reopen_reason'))}" required><button class="btn">${esc(t('reopen_btn'))}</button></form>`;
  }
  return `
  <div class="card">
    <h3>${esc(t('checks'))}</h3>
    <ul class="checks">${checks.join('')}</ul>
    <p class="muted">${esc(text)}</p>
    ${e.reopen_reason ? `<p class="small muted">↺ ${esc(e.reopen_reason)}</p>` : ''}
    <div class="actions">${action}</div>
  </div>`;
}

/* ---------------- task sheet ---------------- */

async function openTask(id, silent) {
  state.sheetTask = id;
  const root = $('#sheet-root');
  if (!silent) root.innerHTML = `<div class="overlay" data-act="sheet-close"></div><aside class="sheet" role="dialog" aria-modal="true"><div class="sheet-in"><div class="spinner"></div></div></aside>`;
  let data;
  try {
    data = await api('GET', `/tasks/${id}`);
  } catch (e) {
    toast(errText(e), 'err');
    return closeSheet();
  }
  const task = data.task;
  let ev = state.event && state.event.event.id === task.event_id ? state.event : null;
  if (!ev) {
    try {
      ev = await api('GET', `/events/${task.event_id}`);
      state.event = ev;
    } catch (e) {
      toast(errText(e), 'err');
      return closeSheet();
    }
  }
  if (state.sheetTask !== id) return;
  const e = ev.event;
  const open = e.status === 'planning' || e.status === 'running';
  const can = open && canEditTask(task) && task.status !== 'dropped';
  const due = dueOf(task, ev.milestones, ev.launch_date);
  const ms = ev.milestones.find((m) => m.id === task.milestone_id);
  const statusBtns = ['todo', 'doing', 'blocked', 'done'].map((s) => `<button data-act="task-status" data-s="${s}" class="${task.status === s ? 'on' : ''}" ${can ? '' : 'disabled'}>${esc(t(s))}</button>`).join('');
  const lines = ev.budget_lines;
  const adminEdit = isAdmin() && open
    ? `<details class="edit"><summary>${esc(t('edit'))}</summary>
        <form class="form" data-form="task-edit">
          ${field(t('title'), `<input name="title" value="${esc(task.title)}" required>`)}
          ${field(t('details'), `<textarea name="details" rows="3">${esc(task.details)}</textarea>`)}
          <div class="grid2">
            ${field(t('assignee'), `<select name="assignee_id"><option value="">${esc(t('unassigned'))}</option>${ev.people.map((p) => `<option value="${p.id}" ${p.id === task.assignee_id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`)}
            ${field(t('due_date'), `<input type="date" name="due_date" value="${esc(task.due_date)}">`)}
          </div>
          <div class="grid2">
            ${field(t('workstream'), `<input name="workstream" value="${esc(task.workstream)}" list="ws-list">`)}
            ${field(t('milestone'), `<select name="milestone_id"><option value="">—</option>${ev.milestones.map((m) => `<option value="${m.id}" ${m.id === task.milestone_id ? 'selected' : ''}>${esc(m.title)}</option>`).join('')}</select>`)}
          </div>
          <datalist id="ws-list">${[...new Set(ev.tasks.map((x) => x.workstream).filter(Boolean))].map((w) => `<option value="${esc(w)}">`).join('')}</datalist>
          <div class="actions"><button class="btn primary">${esc(t('save'))}</button></div>
        </form>
        ${task.status !== 'dropped' ? `<form class="addrow" data-form="task-drop"><input name="drop_reason" placeholder="${esc(t('drop_reason'))}" required><button class="btn ghost danger">${esc(t('drop_task'))}</button></form>` : ''}
      </details>`
    : '';
  const reportForm = can
    ? `<form class="card form report-form" data-form="report">
        <h3>${esc(t('add_report'))}</h3>
        ${field(t('what_done'), `<textarea name="body" rows="4" required></textarea>`)}
        <div class="grid2">
          ${field(t('new_status'), `<select name="new_status"><option value="">${esc(t('keep_status'))}</option><option value="doing">${esc(t('doing'))}</option><option value="blocked">${esc(t('blocked'))}</option><option value="done">${esc(t('done'))}</option></select>`)}
          ${field(t('amount_spent'), `<input name="spent" inputmode="decimal" placeholder="0">`)}
        </div>
        ${lines.length ? field(t('budget_line'), `<select name="budget_line_id"><option value="">${esc(t('choose_line'))}</option>${lines.map((b) => `<option value="${b.id}">${esc(b.item)}</option>`).join('')}</select>`) : ''}
        ${field(t('links'), `<textarea name="links" rows="2" placeholder="https://"></textarea>`)}
        ${field(t('photos'), `<input type="file" name="photos" accept="image/*" multiple>`)}
        <div class="actions"><button class="btn primary">${esc(t('send'))}</button></div>
      </form>`
    : '';
  $('#sheet-root').innerHTML = `
    <div class="overlay" data-act="sheet-close"></div>
    <aside class="sheet" role="dialog" aria-modal="true" aria-label="${esc(task.title)}">
      <div class="sheet-in">
        <div class="sheet-h"><span class="eyebrow">${esc(shortCode(e.code))}${ms ? ' · ' + esc(ms.title) : ''}${task.workstream ? ' · ' + esc(task.workstream) : ''}</span><button class="x" data-act="sheet-close" aria-label="${esc(t('close'))}">✕</button></div>
        <h2>${esc(task.title)}</h2>
        ${task.details ? `<p class="pre">${esc(task.details)}</p>` : ''}
        <div class="kvrow">
          <span><span class="k">${esc(t('assignee'))}</span> ${task.assignee_name ? esc(task.assignee_name) : `<span class="muted">${esc(t('unassigned'))}</span>`}</span>
          <span><span class="k">${esc(t('due'))}</span> ${due ? esc(fmtDate(due)) : ms && ms.day_to ? esc(t('day_range', { a: ms.day_from, b: ms.day_to })) : '—'}</span>
        </div>
        ${task.status === 'dropped' ? `<p class="lockline">${esc(t('dropped'))}: ${esc(task.drop_reason)}</p>` : `<div class="seg wide status-seg" data-version="${task.version}">${statusBtns}</div>`}
        ${adminEdit}
        ${reportForm}
        <h3 class="mt">${esc(t('reports'))} (${data.reports.length})</h3>
        <div class="feed">${data.reports.length ? data.reports.map((r) => reportItem(r, false)).join('') : `<p class="muted small">${esc(t('reports_none'))}</p>`}</div>
      </div>
    </aside>`;
  state.sheetData = data;
  $$('[data-photo]', $('#sheet-root')).forEach(loadPhoto);
}

function closeSheet() {
  state.sheetTask = null;
  state.sheetData = null;
  $('#sheet-root').innerHTML = '';
}

function newTaskSheet() {
  const ev = state.event;
  if (!ev) return;
  state.sheetTask = null;
  $('#sheet-root').innerHTML = `
    <div class="overlay" data-act="sheet-close"></div>
    <aside class="sheet" role="dialog" aria-modal="true">
      <div class="sheet-in">
        <div class="sheet-h"><span class="eyebrow">${esc(shortCode(ev.event.code))}</span><button class="x" data-act="sheet-close" aria-label="${esc(t('close'))}">✕</button></div>
        <h2>${esc(t('new_task'))}</h2>
        <form class="form" data-form="task-new">
          ${field(t('title'), `<input name="title" required>`)}
          ${field(t('details'), `<textarea name="details" rows="3"></textarea>`)}
          ${isAdmin() ? `<div class="grid2">
            ${field(t('assignee'), `<select name="assignee_id"><option value="">${esc(t('unassigned'))}</option>${ev.people.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select>`)}
            ${field(t('due_date'), `<input type="date" name="due_date">`)}
          </div>` : ''}
          <div class="grid2">
            ${field(t('workstream'), `<input name="workstream" list="ws-list2" value="${esc(state.filters.workstream)}">`)}
            ${field(t('milestone'), `<select name="milestone_id"><option value="">—</option>${ev.milestones.map((m) => `<option value="${m.id}" ${state.filters.milestone === String(m.id) ? 'selected' : ''}>${esc(m.title)}</option>`).join('')}</select>`)}
          </div>
          <datalist id="ws-list2">${[...new Set(ev.tasks.map((x) => x.workstream).filter(Boolean))].map((w) => `<option value="${esc(w)}">`).join('')}</datalist>
          <div class="actions"><button class="btn primary">${esc(t('add'))}</button></div>
        </form>
      </div>
    </aside>`;
}

/* ---------------- my tasks ---------------- */

async function viewMy() {
  const [{ tasks }, pending] = await Promise.all([api('GET', '/me/tasks'), outboxAll().catch(() => [])]);
  const groups = {};
  for (const x of tasks) (groups[x.event_code] = groups[x.event_code] || { label: x.event_kind === 'launch' ? t('launch') : t('meeting_n', { n: x.event_seq }), title: x.event_title, items: [] }).items.push(x);
  const ob = pending.length
    ? `<div class="card warnbox"><h3>${esc(t('outbox_t'))}</h3>${pending.map((p) => `<div class="obrow"><span>${esc(p.task_title || '#' + p.task_id)}</span><span class="small ${p.error ? 'late' : 'muted'}">${esc(p.error ? t('outbox_err') + ': ' + p.error : fmtDate(p.created_at, true))}</span>${p.error ? `<button class="btn sm ghost" data-act="ob-del" data-cid="${esc(p.client_id)}">${esc(t('remove'))}</button>` : ''}</div>`).join('')}</div>`
    : '';
  const body = Object.entries(groups).map(([code, g]) => `
    <section class="mygroup">
      <h2><span class="eyebrow">${esc(g.label)} · ${esc(shortCode(code))}</span>${esc(g.title)}</h2>
      ${g.items.map((x) => {
        const due = dueOf(x, null, x.launch_date);
        const late = due && due < today() && x.status !== 'done';
        return `<article class="card myrow" data-act="task" data-id="${x.id}">
          <div><h4>${esc(x.title)}</h4><p class="small muted">${[x.workstream, x.milestone_title].filter(Boolean).map(esc).join(' · ')}</p></div>
          <div class="myright">${statusPill(x.status)}${due ? `<span class="small ${late ? 'late' : 'muted'}">${esc(fmtDate(due))}</span>` : ''}<span class="btn sm primary">${esc(t('add_report'))}</span></div>
        </article>`;
      }).join('')}
    </section>`).join('');
  return shell(`<section class="hero"><h1>${esc(t('my'))}</h1><p class="muted">${esc(state.me.name)}</p></section>${ob}${body || `<div class="empty"><p>${esc(t('my_none'))}</p></div>`}`, 'my');
}

/* ---------------- people ---------------- */

async function viewPeople() {
  const { people } = await api('GET', '/people');
  const linkBox = state.newLink
    ? `<div class="card linkbox">
        <h3>${esc(state.newLink.name)}</h3>
        <p class="small">${esc(t('link_once'))}</p>
        <input readonly value="${esc(state.newLink.url)}" id="newlink" onclick="this.select()">
        <div class="actions"><button class="btn primary" data-act="copy-link">${esc(t('copy'))}</button><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(state.newLink.url)}">${esc(t('whatsapp'))}</a></div>
      </div>`
    : '';
  const rows = people.map((p) => `
    <tr class="${p.active ? '' : 'off'}">
      <td><b>${esc(p.name)}</b><div class="small muted">${esc(p.title || '')}${p.phone ? ' · ' + esc(p.phone) : ''}</div></td>
      <td>${p.is_owner ? esc(t('admin')) : `<select data-change="access" data-id="${p.id}">${['member', 'viewer', 'admin'].map((a) => `<option value="${a}" ${p.access === a ? 'selected' : ''}>${esc(t(a))}</option>`).join('')}</select>`}</td>
      <td class="num">${p.open_tasks}</td><td class="num">${p.reports}</td>
      <td><div class="ra">${p.is_owner ? '' : `<button class="btn sm" data-act="new-link" data-id="${p.id}" data-name="${esc(p.name)}">${esc(t('new_link'))}</button>${p.active ? `<button class="btn sm ghost" data-act="person-active" data-id="${p.id}" data-v="0">${esc(t('stop'))}</button>` : `<button class="btn sm ghost" data-act="person-active" data-id="${p.id}" data-v="1">${esc(t('restart'))}</button>`}`}</div></td>
    </tr>`).join('');
  return shell(`
    <section class="hero"><h1>${esc(t('people'))}</h1></section>
    ${linkBox}
    <form class="card form" data-form="person">
      <h3>+ ${esc(t('add_person'))}</h3>
      <div class="grid2">${field(t('name'), `<input name="name" required>`)}${field(t('role_title'), `<input name="title">`)}</div>
      <div class="grid2">${field(t('phone'), `<input name="phone" inputmode="tel">`)}${field(t('access'), `<select name="access"><option value="member">${esc(t('member'))}</option><option value="viewer">${esc(t('viewer'))}</option><option value="admin">${esc(t('admin'))}</option></select>`)}</div>
      <div class="actions"><button class="btn primary">${esc(t('add'))}</button></div>
    </form>
    <label class="check card"><input type="checkbox" data-change="members-add" ${state.settings.members_can_add_tasks ? 'checked' : ''}> ${esc(t('members_add'))}</label>
    <div class="card tablecard"><table class="tbl">
      <thead><tr><th>${esc(t('name'))}</th><th>${esc(t('access'))}</th><th class="num">${esc(t('open_tasks'))}</th><th class="num">${esc(t('reports_n'))}</th><th></th></tr></thead>
      <tbody>${rows}</tbody></table></div>`, 'people');
}

/* ---------------- Board report and exports ---------------- */

async function viewReport() {
  const x = await api('GET', '/export');
  state.exportData = x;
  const ev = x.events;
  const approved = ev.reduce((s, e) => s + e.approved_cents + e.override_cents, 0);
  const spent = ev.reduce((s, e) => s + e.actual_cents, 0);
  const sections = ev.map((e) => {
    const outs = x.outputs.filter((o) => o.event_id === e.id);
    const objs = x.objectives.filter((o) => o.event_id === e.id);
    const lines = x.budget_lines.filter((b) => b.event_id === e.id);
    const tasks = x.tasks.filter((tk) => tk.event_id === e.id);
    const reps = x.reports.filter((r) => r.event_id === e.id);
    const ws = {};
    for (const tk of tasks) {
      const k = tk.workstream || '—';
      ws[k] = ws[k] || { done: 0, open: 0, dropped: 0 };
      if (tk.status === 'done') ws[k].done++;
      else if (tk.status === 'dropped') ws[k].dropped++;
      else ws[k].open++;
    }
    const p = lines.reduce((s, b) => s + b.planned_cents, 0);
    const a = lines.reduce((s, b) => s + (b.actual_cents || 0), 0);
    return `
    <section class="rp-ev">
      <div class="ec-head"><span class="eyebrow">${esc(eventLabel(e))} · ${esc(e.code)}</span>${statusPill(e.status)}</div>
      <h2>${esc(e.title)}</h2>
      <p class="muted small">${esc([e.event_date ? fmtDate(e.event_date) : e.date_note, e.location, e.participants ? e.participants + ' ' + t('participants').toLowerCase() : ''].filter(Boolean).join(' · '))}</p>
      ${objs.length ? `<h4>${esc(t('objectives'))}</h4><ul>${objs.map((o) => `<li>${esc(o.text)}</li>`).join('')}</ul>` : ''}
      ${outs.length ? `<h4>${esc(t('outputs'))}</h4><ul class="outs">${outs.map((o) => `<li><span class="tick ${o.evidence ? 'ok' : ''}">${o.evidence ? '✓' : '○'}</span> ${esc(o.text)}${o.evidence ? `<div class="small">${linkify(o.evidence)}</div>` : ''}</li>`).join('')}</ul>` : ''}
      <h4>${esc(t('budget'))}</h4>
      <table class="tbl"><thead><tr><th>${esc(t('item'))}</th><th class="num">${esc(t('planned'))}</th><th class="num">${esc(t('actual'))}</th><th class="num">${esc(t('variance'))}</th></tr></thead>
      <tbody>${lines.map((b) => `<tr><td>${esc(b.item)}</td><td class="num">${money(b.planned_cents)}</td><td class="num">${b.actual_cents === null ? '—' : money(b.actual_cents)}</td><td class="num">${b.actual_cents === null ? '' : money(b.planned_cents - b.actual_cents)}</td></tr>`).join('') || `<tr><td colspan="4" class="muted">—</td></tr>`}</tbody>
      <tfoot><tr><td>${esc(t('total_line'))} (${esc(t('approved'))} ${money(e.approved_cents + e.override_cents)})</td><td class="num">${money(p)}</td><td class="num">${money(a)}</td><td class="num">${money(p - a)}</td></tr></tfoot></table>
      <h4>${esc(t('board'))}</h4>
      <table class="tbl"><thead><tr><th>${esc(t('workstream'))}</th><th class="num">${esc(t('done'))}</th><th class="num">${esc(t('todo'))}/${esc(t('doing'))}</th><th class="num">${esc(t('dropped'))}</th></tr></thead>
      <tbody>${Object.entries(ws).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${v.done}</td><td class="num">${v.open}</td><td class="num">${v.dropped}</td></tr>`).join('') || `<tr><td colspan="4" class="muted">—</td></tr>`}</tbody></table>
      ${reps.length ? `<h4>${esc(t('reports'))} (${reps.length})</h4><ul class="rp-reps">${reps.map((r) => `<li><span class="small muted">${esc(fmtDate(r.created_at))} · ${esc(r.person_name)} · ${esc(r.task_title)}</span><br>${esc(r.body)}${r.spent_cents ? ` <b>(${money(r.spent_cents)})</b>` : ''}</li>`).join('')}</ul>` : ''}
    </section>`;
  }).join('');
  return shell(`
    <section class="hero noprint">
      <h1>${esc(t('report'))}</h1>
      <div class="dl">
        <button class="btn primary" data-act="print">${esc(t('print'))}</button>
        <button class="btn" data-act="dl" data-k="json">${esc(t('download_json'))}</button>
        <button class="btn" data-act="dl" data-k="tasks">${esc(t('download_tasks'))}</button>
        <button class="btn" data-act="dl" data-k="budget">${esc(t('download_budget'))}</button>
        <button class="btn" data-act="dl" data-k="reports">${esc(t('download_reports'))}</button>
        <button class="btn" data-act="dl" data-k="kit">${esc(t('download_kit'))}</button>
      </div>
    </section>
    <article class="paper">
      <header class="rp-h"><div class="rp-band"></div><p class="eyebrow">Social Health Insurance Authority · Hay’adda Caymiska Caafimaadka Bulshada</p><h1>${esc(t('report_title'))}</h1><p class="muted small">${esc(t('generated', { d: fmtDate(x.exported_at, true) }))}</p></header>
      <div class="tiles">
        <div class="tile"><span>${esc(t('approved'))}</span><b>${money(approved)}</b></div>
        <div class="tile"><span>${esc(t('spent'))}</span><b>${money(spent)}</b></div>
        <div class="tile"><span>${esc(t('complete'))}</span><b>${ev.filter((e) => e.status === 'complete').length}/${ev.length}</b></div>
        <div class="tile"><span>${esc(t('reports_n'))}</span><b>${x.reports.length}</b></div>
      </div>
      ${sections}
    </article>`, 'report');
}

function exportFile(kind) {
  const x = state.exportData;
  if (!x) return;
  const stamp = today();
  const evCode = (id) => (x.events.find((e) => e.id === id) || {}).code || '';
  const launch = x.events.find((e) => e.kind === 'launch');
  if (kind === 'json') return download(`ecaymis-tracker-${stamp}.json`, JSON.stringify(x, null, 2), 'application/json');
  if (kind === 'tasks') {
    const rows = [['event', 'milestone', 'workstream', 'task', 'assignee', 'due', 'status', 'drop_reason', 'reports']];
    for (const tk of x.tasks) rows.push([evCode(tk.event_id), tk.milestone_title || '', tk.workstream || '', tk.title, tk.assignee_name || '', dueOf(tk, null, launch && launch.event_date) || '', tk.status, tk.drop_reason || '', x.reports.filter((r) => r.task_id === tk.id).length]);
    return download(`tasks-${stamp}.csv`, csv(rows), 'text/csv');
  }
  if (kind === 'budget') {
    const rows = [['event', 'item', 'responsible', 'planned_usd', 'baseline_usd', 'actual_usd', 'variance_usd', 'note']];
    for (const b of x.budget_lines) rows.push([evCode(b.event_id), b.item, b.responsible_name || '', b.planned_cents / 100, b.baseline_cents === null ? '' : b.baseline_cents / 100, b.actual_cents === null ? '' : b.actual_cents / 100, b.actual_cents === null ? '' : (b.planned_cents - b.actual_cents) / 100, b.note || '']);
    return download(`budget-${stamp}.csv`, csv(rows), 'text/csv');
  }
  if (kind === 'reports') {
    const rows = [['when', 'event', 'task', 'person', 'report', 'new_status', 'spent_usd', 'budget_line', 'links', 'photos']];
    for (const r of x.reports) rows.push([r.created_at, evCode(r.event_id), r.task_title, r.person_name, r.body, r.new_status || '', r.spent_cents ? r.spent_cents / 100 : '', r.budget_item || '', (r.links || []).join(' '), x.attachments.filter((a) => a.report_id === r.id).length]);
    return download(`reports-${stamp}.csv`, csv(rows), 'text/csv');
  }
  if (kind === 'kit') return download(`board-report-spec-${stamp}.json`, JSON.stringify(kitSpec(x), null, 2), 'application/json');
}

/* A spec for the SHIA document kit (scripts/build.py): report template, status draft. */
function kitSpec(x) {
  const d = new Date();
  const dd = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  const usd = (c) => 'US$' + ((c || 0) / 100).toLocaleString('en-US');
  const approved = x.events.reduce((s, e) => s + e.approved_cents + e.override_cents, 0);
  const spent = x.events.reduce((s, e) => s + e.actual_cents, 0);
  const blocks = [
    { type: 'tiles', items: [[usd(approved), t('approved')], [usd(spent), t('spent')], [`${x.events.filter((e) => e.status === 'complete').length}/${x.events.length}`, t('complete')], [String(x.reports.length), t('reports_n')]] },
  ];
  x.events.forEach((e, i) => {
    const lines = x.budget_lines.filter((b) => b.event_id === e.id);
    const outs = x.outputs.filter((o) => o.event_id === e.id);
    const p = lines.reduce((s, b) => s + b.planned_cents, 0);
    const a = lines.reduce((s, b) => s + (b.actual_cents || 0), 0);
    blocks.push({ type: 'heading', level: 1, number: String(i + 1), text: `${e.code} · ${e.title}`, page_break: i > 0 });
    blocks.push({ type: 'kv', rows: [[t('status'), t(e.status)], [t('date'), [e.event_date ? fmtDate(e.event_date) : e.date_note, e.time_from ? `${e.time_from}–${e.time_to || ''}` : ''].filter(Boolean).join(' · ') || '—'], [t('location'), e.location || '—'], [t('participants'), String(e.participants || '—')], [t('approved'), usd(e.approved_cents + e.override_cents)]] });
    if (outs.length) {
      blocks.push({ type: 'heading', level: 2, number: `${i + 1}.1`, text: t('outputs') });
      blocks.push({ type: 'bullets', items: outs.map((o) => ({ lead: o.evidence ? t('delivered') + ':' : t('pending') + ':', text: o.text + (o.evidence ? ` (${o.evidence})` : '') })) });
    }
    if (lines.length) {
      blocks.push({ type: 'heading', level: 2, number: `${i + 1}.2`, text: t('budget') });
      blocks.push({
        type: 'table',
        columns: [{ label: t('item'), width: 6 }, { label: t('planned'), width: 2, align: 'right' }, { label: t('actual'), width: 2, align: 'right' }, { label: t('variance'), width: 2, align: 'right' }],
        rows: lines.map((b) => [b.item, usd(b.planned_cents), b.actual_cents === null ? '—' : usd(b.actual_cents), b.actual_cents === null ? '' : usd(b.planned_cents - b.actual_cents)]),
        total_row: [t('total_line'), usd(p), usd(a), usd(p - a)],
      });
    }
    const tasks = x.tasks.filter((tk) => tk.event_id === e.id);
    if (tasks.length) {
      blocks.push({ type: 'paragraph', text: `**${t('tasks_done')}:** ${tasks.filter((tk) => tk.status === 'done').length}/${tasks.filter((tk) => tk.status !== 'dropped').length}` });
    }
  });
  return {
    type: 'report', status: 'draft', reference: 'SHIA/DG/RPT/[[nnn]]/[[yyyy]]', date: dd, classification: 'Internal',
    kicker: state.lang === 'so' ? 'Warbixinta Golaha Sare' : 'Report to the Board', title: t('report_title'), subtitle: t('generated', { d: fmtDate(x.exported_at, true) }),
    blocks,
  };
}

/* ---------------- actions ---------------- */

const ACTIONS = {
  reload: () => location.reload(),
  lang: (el) => {
    state.lang = el.dataset.lang;
    localStorage.setItem(LANG_KEY, state.lang);
    document.documentElement.lang = state.lang;
    if (state.me) rerender();
    else renderNoAccess();
  },
  menu: () => {
    const msg = `${state.me.name} · ${t(state.me.access)}\n\n${t('forget')}?`;
    if (confirm(msg)) {
      localStorage.removeItem(TOKEN_KEY);
      state.token = '';
      state.me = null;
      location.hash = '#/';
      renderNoAccess();
    }
  },
  task: (el) => openTask(Number(el.dataset.id)),
  'sheet-close': () => closeSheet(),
  'new-task': () => newTaskSheet(),
  col: (el) => {
    state.boardCol = el.dataset.col;
    $$('.colpick button').forEach((b) => b.classList.toggle('on', b.dataset.col === state.boardCol));
    $$('.kanban .col').forEach((c) => c.classList.toggle('sel', c.dataset.status === state.boardCol));
  },
  'filter-mine': (el) => {
    state.filters.mine = el.dataset.v === '1';
    rerender();
  },
  transition: async (el) => {
    const doIt = el.dataset.do;
    if (doIt === 'complete' && !confirm(t('confirm_complete'))) return;
    const r = await act(() => api('POST', `/events/${el.dataset.id}/${doIt}`), t('saved'));
    if (r) rerender();
  },
  'task-status': async (el) => {
    const s = el.dataset.s;
    const d = state.sheetData;
    if (!d || d.task.status === s) return;
    const r = await act(() => api('PATCH', `/tasks/${d.task.id}`, { status: s, version: d.task.version }));
    if (r) rerender();
  },
  'child-save': async (el) => {
    const row = el.closest('[data-row]');
    const kind = row.dataset.row;
    const body = {};
    $$('input, textarea, select', row).forEach((i) => {
      if (!i.name) return;
      body[i.name] = i.type === 'number' ? (i.value === '' ? null : Number(i.value)) : i.value;
    });
    const r = await act(() => api('PATCH', `/${kind}/${row.dataset.id}`, body), t('saved'));
    if (r) rerender();
  },
  'child-del': async (el) => {
    const row = el.closest('[data-row]');
    if (!confirm(t('delete') + '?')) return;
    const r = await act(() => api('DELETE', `/${row.dataset.row}/${row.dataset.id}`), t('saved'));
    if (r) rerender();
  },
  'line-save': async (el) => {
    const row = el.closest('[data-row]');
    const get = (n) => $(`[name="${n}"]`, row).value;
    const body = { item: get('item'), note: get('note'), responsible_id: get('responsible_id') ? Number(get('responsible_id')) : null, planned_cents: toCents(get('planned')), actual_cents: toCents(get('actual')) };
    const r = await act(() => api('PATCH', `/budget-lines/${row.dataset.id}`, body), t('saved'));
    if (r) rerender();
  },
  'sec-move': async (el) => {
    const card = el.closest('[data-row]');
    const secs = state.event.sections;
    const i = secs.findIndex((s) => s.id === Number(card.dataset.id));
    const j = i + Number(el.dataset.dir);
    if (i < 0 || j < 0 || j >= secs.length) return;
    await act(async () => {
      await api('PATCH', `/sections/${secs[i].id}`, { position: secs[j].position });
      await api('PATCH', `/sections/${secs[j].id}`, { position: secs[i].position === secs[j].position ? secs[i].position + Number(el.dataset.dir) : secs[i].position });
    });
    rerender();
  },
  'new-link': async (el) => {
    const r = await act(() => api('POST', `/people/${el.dataset.id}/new-link`));
    if (r) {
      state.newLink = { name: el.dataset.name, url: siteUrl() + '#/k/' + r.token };
      rerender();
    }
  },
  'person-active': async (el) => {
    const r = await act(() => api('PATCH', `/people/${el.dataset.id}`, { active: Number(el.dataset.v) }), t('saved'));
    if (r) rerender();
  },
  'copy-link': async () => {
    const inp = $('#newlink');
    try {
      await navigator.clipboard.writeText(inp.value);
    } catch (_) {
      inp.select();
      document.execCommand('copy');
    }
    toast(t('copied'), 'ok');
  },
  'ob-del': async (el) => {
    await outboxDel(el.dataset.cid);
    rerender();
  },
  photo: async (el) => {
    const id = el.dataset.pid;
    const src = photoCache.get(id);
    if (!src) return;
    const w = window.open();
    if (w) w.document.write(`<title>photo</title><body style="margin:0;background:#111"><img src="${src}" style="max-width:100%;display:block;margin:auto">`);
  },
  print: () => window.print(),
  dl: (el) => exportFile(el.dataset.k),
};

function siteUrl() {
  return location.origin + location.pathname;
}

const FORMS = {
  event: async (f) => {
    const fd = Object.fromEntries(new FormData(f));
    if (fd.participants !== undefined) fd.participants = fd.participants === '' ? null : Number(fd.participants);
    const r = await act(() => api('PATCH', `/events/${state.event.event.id}`, fd), t('saved'));
    if (r) rerender();
  },
  child: async (f) => {
    const fd = Object.fromEntries(new FormData(f));
    for (const k of ['day_from', 'day_to']) if (k in fd) fd[k] = fd[k] === '' ? null : Number(fd[k]);
    const r = await act(() => api('POST', `/events/${state.event.event.id}/${f.dataset.kind}`, fd), t('saved'));
    if (r) rerender();
  },
  line: async (f) => {
    const fd = Object.fromEntries(new FormData(f));
    const body = { item: fd.item, planned_cents: toCents(fd.planned), responsible_id: fd.responsible_id ? Number(fd.responsible_id) : null };
    const r = await act(() => api('POST', `/events/${state.event.event.id}/budget-lines`, body), t('saved'));
    if (r) rerender();
  },
  override: async (f) => {
    const fd = Object.fromEntries(new FormData(f));
    const r = await act(() => api('PATCH', `/events/${state.event.event.id}`, { override_cents: toCents(fd.override) || 0, override_reason: fd.override_reason }), t('saved'));
    if (r) rerender();
  },
  reopen: async (f) => {
    const fd = Object.fromEntries(new FormData(f));
    const r = await act(() => api('POST', `/events/${state.event.event.id}/reopen`, { reason: fd.reason }), t('saved'));
    if (r) rerender();
  },
  'task-new': async (f) => {
    const fd = Object.fromEntries(new FormData(f));
    const body = { title: fd.title, details: fd.details, workstream: fd.workstream, milestone_id: fd.milestone_id ? Number(fd.milestone_id) : null };
    if ('assignee_id' in fd) body.assignee_id = fd.assignee_id ? Number(fd.assignee_id) : null;
    if ('due_date' in fd) body.due_date = fd.due_date || null;
    const r = await act(() => api('POST', `/events/${state.event.event.id}/tasks`, body), t('saved'));
    if (r) {
      closeSheet();
      rerender();
    }
  },
  'task-edit': async (f) => {
    const d = state.sheetData;
    const fd = Object.fromEntries(new FormData(f));
    const body = { version: d.task.version, title: fd.title, details: fd.details, workstream: fd.workstream, due_date: fd.due_date || null, assignee_id: fd.assignee_id ? Number(fd.assignee_id) : null, milestone_id: fd.milestone_id ? Number(fd.milestone_id) : null };
    const r = await act(() => api('PATCH', `/tasks/${d.task.id}`, body), t('saved'));
    if (r) rerender();
  },
  'task-drop': async (f) => {
    const d = state.sheetData;
    const fd = Object.fromEntries(new FormData(f));
    const r = await act(() => api('PATCH', `/tasks/${d.task.id}`, { version: d.task.version, status: 'dropped', drop_reason: fd.drop_reason }), t('saved'));
    if (r) rerender();
  },
  report: async (f) => {
    const d = state.sheetData;
    const btn = $('button.primary', f);
    btn.disabled = true;
    try {
      const fd = new FormData(f);
      const photos = [];
      for (const file of fd.getAll('photos').filter((x) => x && x.size).slice(0, 3)) {
        const p = await compressPhoto(file).catch(() => null);
        if (p) photos.push(p);
        else toast(t('photo_too_big'), 'err');
      }
      const spent = toCents(fd.get('spent'));
      const payload = {
        client_id: uid(),
        body: String(fd.get('body') || '').trim(),
        new_status: fd.get('new_status') || null,
        spent_cents: spent && spent > 0 ? spent : null,
        budget_line_id: fd.get('budget_line_id') ? Number(fd.get('budget_line_id')) : null,
        links: String(fd.get('links') || '').split(/\s+/).filter(Boolean),
        photos,
      };
      if (payload.spent_cents && !payload.budget_line_id) {
        toast(t('choose_line'), 'err');
        btn.disabled = false;
        return;
      }
      await outboxPut({ client_id: payload.client_id, task_id: d.task.id, task_title: d.task.title, payload, created_at: new Date().toISOString().slice(0, 19).replace('T', ' ') });
      f.reset();
      try {
        await api('POST', `/tasks/${d.task.id}/reports`, payload);
        await outboxDel(payload.client_id);
        toast(t('sent'), 'ok');
        rerender();
      } catch (e) {
        if (e.code === 'OFFLINE' || e.status >= 500 || e.status === 429) {
          toast(t('queued'), 'warn');
        } else {
          await outboxDel(payload.client_id);
          toast(errText(e), 'err');
        }
      }
    } finally {
      btn.disabled = false;
      updateOutboxBadge();
    }
  },
  person: async (f) => {
    const fd = Object.fromEntries(new FormData(f));
    const r = await act(() => api('POST', '/people', fd));
    if (r) {
      state.newLink = { name: fd.name, url: siteUrl() + '#/k/' + r.token };
      rerender();
    }
  },
};

const CHANGES = {
  'filter-ws': (el) => {
    state.filters.workstream = el.value;
    rerender();
  },
  'filter-ms': (el) => {
    state.filters.milestone = el.value;
    rerender();
  },
  access: async (el) => {
    await act(() => api('PATCH', `/people/${el.dataset.id}`, { access: el.value }), t('saved'));
    rerender();
  },
  'members-add': async (el) => {
    const r = await act(() => api('PATCH', '/settings', { members_can_add_tasks: el.checked }), t('saved'));
    if (r) state.settings = r.settings;
  },
};

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const fn = ACTIONS[el.dataset.act];
  if (!fn) return;
  if (el.tagName === 'A' && el.getAttribute('href') && !el.getAttribute('href').startsWith('javascript')) return;
  ev.preventDefault();
  fn(el, ev);
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && $('#sheet-root').innerHTML) closeSheet();
  if (ev.key === 'Enter' && ev.target.matches && ev.target.matches('.tcard, .myrow')) ev.target.click();
});
document.addEventListener('submit', (ev) => {
  const f = ev.target.closest('form[data-form]');
  if (!f) return;
  ev.preventDefault();
  const fn = FORMS[f.dataset.form];
  if (fn) fn(f);
});
document.addEventListener('change', (ev) => {
  const el = ev.target.closest('[data-change]');
  if (!el) return;
  const fn = CHANGES[el.dataset.change];
  if (fn) fn(el);
});

/* drag and drop on the board (laptop) */
document.addEventListener('dragstart', (ev) => {
  const c = ev.target.closest && ev.target.closest('.tcard[draggable="true"]');
  if (!c) return;
  ev.dataTransfer.setData('text/plain', c.dataset.id);
  ev.dataTransfer.effectAllowed = 'move';
  c.classList.add('dragging');
});
document.addEventListener('dragend', (ev) => {
  const c = ev.target.closest && ev.target.closest('.tcard');
  if (c) c.classList.remove('dragging');
  $$('.col.over').forEach((x) => x.classList.remove('over'));
});
document.addEventListener('dragover', (ev) => {
  const col = ev.target.closest && ev.target.closest('.kanban .col');
  if (!col) return;
  ev.preventDefault();
  $$('.col.over').forEach((x) => x !== col && x.classList.remove('over'));
  col.classList.add('over');
});
document.addEventListener('drop', async (ev) => {
  const col = ev.target.closest && ev.target.closest('.kanban .col');
  if (!col) return;
  ev.preventDefault();
  col.classList.remove('over');
  const id = Number(ev.dataTransfer.getData('text/plain'));
  const task = state.event && state.event.tasks.find((x) => x.id === id);
  if (!task || task.status === col.dataset.status) return;
  const r = await act(() => api('PATCH', `/tasks/${id}`, { status: col.dataset.status, version: task.version }));
  if (r) rerender();
});

window.addEventListener('hashchange', () => {
  closeSheet();
  if (parseHash()[0] === 'k') return boot();
  state.newLink = null;
  if (state.me) render();
});
window.addEventListener('online', flushOutbox);
setInterval(flushOutbox, 30000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.me) flushOutbox();
});

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

boot();
