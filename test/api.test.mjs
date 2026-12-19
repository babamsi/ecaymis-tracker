// End-to-end test of the Worker's rules against a local SQLite copy.
import worker from '../worker/worker.js';
import { makeD1 } from './d1shim.mjs';

const ADMIN = 'admin-key-for-local-tests-0123456789';
const env = { DB: makeD1(), ADMIN_KEY: ADMIN, ADMIN_NAME: 'Suheyb Abdulwahid' };
let pass = 0, fail = 0;

async function call(method, path, token, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await worker.fetch(new Request('https://api.test/api' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: res.status, data: await res.json() };
}
function check(name, cond, info) {
  if (cond) { pass++; console.log('  ok  ', name); }
  else { fail++; console.log('  FAIL', name, info !== undefined ? JSON.stringify(info).slice(0, 400) : ''); }
}

// setup runs in three requests
let r = await call('GET', '/me');
check('setup step 1 answers 503 SETTING_UP', r.status === 503 && r.data.error === 'SETTING_UP', r);
r = await call('GET', '/me');
check('setup step 2 answers 503 SETTING_UP', r.status === 503, r);
r = await call('GET', '/me');
check('after setup, no token gives 401', r.status === 401 && r.data.error === 'NO_ACCESS', r);
r = await call('GET', '/me', 'wrong-token-wrong-token-1234');
check('unknown token gives 401', r.status === 401);

r = await call('GET', '/me', ADMIN);
check('admin key creates the owner', r.status === 200 && r.data.me.access === 'admin' && r.data.me.name === 'Suheyb Abdulwahid', r.data);

r = await call('GET', '/programme', ADMIN);
const P = r.data.programme;
check('four events in order', P.map((e) => e.code).join() === 'SHIA-CN-01/2026,SHIA-CN-03/2026,SHIA-CN-02/2026,DQ', P.map((e) => e.code));
check('statuses seeded', P.map((e) => e.status).join() === 'planning,locked,locked,planning', P.map((e) => e.status));
check('CN-03 locked by CN-01', P[1].locked_by === 'SHIA-CN-01/2026');
check('launch has 45 tasks and 10 lines', P[3].tasks_total === 45 && P[3].lines_total === 10, P[3]);
check('launch planned equals 67,000', P[3].planned_cents === 6700000);
check('approved total is 100,000', P.reduce((s, e) => s + e.approved_cents, 0) === 10000000);

r = await call('POST', '/events/2/open', ADMIN);
check('opening CN-03 early is refused (LOCKED)', r.status === 409 && r.data.error === 'LOCKED', r.data);

// people
r = await call('POST', '/people', ADMIN, { name: 'Amina Hassan', title: 'D9 Communications', access: 'member' });
const amina = r.data; check('member created with a token', r.status === 200 && amina.token.length >= 20, r.data);
r = await call('POST', '/people', ADMIN, { name: 'Omar Ali', access: 'member' });
const omar = r.data;
r = await call('POST', '/people', ADMIN, { name: 'DG Office', access: 'viewer' });
const viewer = r.data;
r = await call('GET', '/me', amina.token);
check('member link works', r.status === 200 && r.data.me.name === 'Amina Hassan');

// budget lines
r = await call('POST', '/events/1/budget-lines', ADMIN, { item: 'Venue and catering', planned_cents: 600000, responsible_id: amina.person_id });
const line1 = r.data.item; check('budget line added', r.status === 200 && line1.planned_cents === 600000, r.data);
r = await call('POST', '/events/1/budget-lines', ADMIN, { item: 'Scholars and experts', planned_cents: 500000 });
check('line over the approved budget is refused', r.status === 409 && r.data.error === 'OVER_BUDGET', r.data);
r = await call('POST', '/events/1/budget-lines', ADMIN, { item: 'Scholars and experts', planned_cents: 400000 });
const line2 = r.data.item; check('line within budget added', r.status === 200);
r = await call('PATCH', `/budget-lines/${line2.id}`, ADMIN, { planned_cents: 500000 });
check('raising a line over budget is refused', r.status === 409 && r.data.error === 'OVER_BUDGET', r.data);

// tasks
r = await call('POST', '/events/1/tasks', ADMIN, { title: 'Book the venue', assignee_id: amina.person_id, workstream: 'Logistics' });
const t1 = r.data.task; check('task created and assigned', r.status === 200 && t1.assignee_name === 'Amina Hassan', r.data);
r = await call('POST', '/events/1/tasks', ADMIN, { title: 'Invite the scholars', assignee_id: omar.person_id });
const t2 = r.data.task;
r = await call('POST', '/events/1/tasks', amina.token, { title: 'Member task' });
check('member cannot add tasks by default', r.status === 403);
r = await call('PATCH', `/tasks/${t2.id}`, amina.token, { status: 'doing', version: t2.version });
check('member cannot move someone else’s task', r.status === 403);
r = await call('PATCH', `/tasks/${t1.id}`, amina.token, { status: 'doing', version: t1.version });
check('member moves own task', r.status === 200 && r.data.task.status === 'doing', r.data);
r = await call('PATCH', `/tasks/${t1.id}`, amina.token, { status: 'blocked', version: t1.version });
check('stale version is refused (CONFLICT)', r.status === 409 && r.data.error === 'CONFLICT' && r.data.task.status === 'doing', r.data);

// reports
const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
r = await call('POST', `/tasks/${t1.id}/reports`, amina.token, { client_id: 'c-amina-0001', body: 'Venue booked at Decale Hotel; deposit paid.', spent_cents: 250000, budget_line_id: line1.id, photos: [{ name: 'receipt.png', data: photo }], links: ['https://example.org/receipt'] });
check('report filed with spend and photo', r.status === 200 && r.data.report_id > 0, r.data);
r = await call('POST', `/tasks/${t1.id}/reports`, amina.token, { client_id: 'c-amina-0001', body: 'Venue booked again (retry)' });
check('same client_id is stored once', r.status === 200 && r.data.duplicate === true, r.data);
r = await call('POST', `/tasks/${t2.id}/reports`, amina.token, { client_id: 'c-amina-0002', body: 'Not mine' });
check('member cannot report on someone else’s task', r.status === 403);
r = await call('POST', `/tasks/${t1.id}/reports`, viewer.token, { client_id: 'c-view-0001', body: 'x' });
check('viewer cannot report', r.status === 403);
r = await call('POST', `/tasks/${t1.id}/reports`, amina.token, { client_id: 'c-amina-0003', body: 'Spent with no line', spent_cents: 100 });
check('spend without a budget line is refused', r.status === 400, r.data);

r = await call('GET', '/events/1', ADMIN);
const l1 = r.data.budget_lines.find((b) => b.id === line1.id);
check('spend flows into the line’s actual', l1.actual_cents === 250000, l1);
r = await call('GET', `/tasks/${t1.id}`, viewer.token);
check('viewer reads the task with its report and photo', r.status === 200 && r.data.reports.length === 1 && r.data.reports[0].photos.length === 1 && r.data.reports[0].links[0] === 'https://example.org/receipt', r.data);
r = await call('GET', `/attachments/${r.data.reports[0].photos[0].id}`, amina.token);
check('photo can be fetched', r.status === 200 && r.data.data === photo);

// completion gate
r = await call('POST', '/events/1/complete', ADMIN);
check('cannot complete before starting', r.status === 409 && r.data.error === 'NOT_READY');
r = await call('POST', '/events/1/start', ADMIN);
check('start moves CN-01 to running', r.status === 200 && r.data.programme[0].status === 'running');
r = await call('GET', '/events/1', ADMIN);
check('start copies planned to baseline', r.data.budget_lines.every((b) => b.baseline_cents === b.planned_cents));
r = await call('POST', '/events/1/complete', ADMIN);
const keys = (r.data.missing || []).map((m) => m.key).join();
check('complete lists what is missing', r.status === 409 && keys === 'open_tasks,outputs_missing,lines_unreported', r.data);

// satisfy the checks
const ev1 = (await call('GET', '/events/1', ADMIN)).data;
for (const o of ev1.outputs) await call('PATCH', `/outputs/${o.id}`, ADMIN, { evidence: 'https://example.org/output-' + o.id });
await call('PATCH', `/budget-lines/${line2.id}`, ADMIN, { actual_cents: 0 });
r = await call('POST', `/tasks/${t1.id}/reports`, amina.token, { client_id: 'c-amina-0004', body: 'Venue ready.', new_status: 'done' });
check('report can close a task', r.status === 200 && r.data.task.status === 'done', r.data);
const t2now = (await call('GET', `/tasks/${t2.id}`, ADMIN)).data.task;
r = await call('PATCH', `/tasks/${t2.id}`, ADMIN, { status: 'dropped', version: t2now.version });
check('dropping without a reason is refused', r.status === 400);
r = await call('PATCH', `/tasks/${t2.id}`, ADMIN, { status: 'dropped', drop_reason: 'Merged with venue task', version: t2now.version });
check('admin drops a task with a reason', r.status === 200 && r.data.task.status === 'dropped', r.data);
r = await call('POST', '/events/1/complete', ADMIN);
check('CN-01 completes once checks pass', r.status === 200 && r.data.programme[0].status === 'complete', r.data);

// read-only after completion
const t1now = (await call('GET', `/tasks/${t1.id}`, ADMIN)).data.task;
r = await call('PATCH', `/tasks/${t1.id}`, ADMIN, { title: 'Changed', version: t1now.version });
check('complete event is read-only', r.status === 409 && r.data.error === 'READ_ONLY', r.data);
r = await call('POST', `/tasks/${t1.id}/reports`, amina.token, { client_id: 'c-amina-0005', body: 'late' });
check('no reports on a complete event', r.status === 409 && r.data.error === 'CLOSED', r.data);

// next event unlocks
r = await call('GET', '/programme', ADMIN);
check('CN-03 can now open', r.data.programme[1].can_open === true && r.data.programme[2].locked_by === 'SHIA-CN-03/2026');
r = await call('POST', '/events/3/open', ADMIN);
check('CN-02 still locked behind CN-03', r.status === 409 && r.data.error === 'LOCKED');
r = await call('POST', '/events/2/open', ADMIN);
check('CN-03 opens', r.status === 200 && r.data.programme[1].status === 'planning');
r = await call('POST', '/events/1/reopen', ADMIN, { reason: 'Missing receipt' });
check('reopen refused once the next meeting opened', r.status === 409 && r.data.error === 'BAD_STATE');

// launch gate
await call('POST', '/events/4/start', ADMIN);
r = await call('POST', '/events/4/complete', ADMIN);
check('launch cannot complete while meetings are open', r.status === 409 && r.data.missing.some((m) => m.key === 'meetings_open'), r.data);

// launch prep works now (reports on launch tasks)
const ev4 = (await call('GET', '/events/4', ADMIN)).data;
const lt = ev4.tasks[0];
r = await call('PATCH', `/tasks/${lt.id}`, ADMIN, { assignee_id: amina.person_id, version: lt.version });
r = await call('POST', `/tasks/${lt.id}/reports`, amina.token, { client_id: 'c-amina-0006', body: 'Tagline drafted', new_status: 'doing' });
check('launch preparation accepts reports before the meetings finish', r.status === 200, r.data);
r = await call('GET', '/me/tasks', amina.token);
check('My tasks lists only open-event tasks', r.status === 200 && r.data.tasks.length === 1 && r.data.tasks[0].event_code === 'DQ', r.data);

// custom sections, milestones
r = await call('POST', '/events/2/sections', ADMIN, { title: 'Ajendaha', body: '08:30 Furitaan' });
check('custom section added', r.status === 200 && r.data.item.title === 'Ajendaha');
r = await call('POST', '/events/2/milestones', ADMIN, { title: 'Casuumaadaha', due_date: '2026-12-28' });
check('milestone added', r.status === 200);
r = await call('POST', '/events/3/sections', ADMIN, { title: 'x' });
check('locked event takes no sections', r.status === 409 && r.data.error === 'LOCKED');

// triggers hold even if the Worker is bypassed
const db = env.DB;
async function raw(sql, ...p) { try { await db.batch([db.prepare(sql).bind(...p)]); return 'ok'; } catch (e) { return e.message; } }
check('trigger: CN-02 cannot leave locked', /LOCKED/.test(await raw(`UPDATE event SET status = 'planning' WHERE id = 3`)));
check('trigger: CN-03 cannot complete from planning', /NOT_READY/.test(await raw(`UPDATE event SET status = 'complete' WHERE id = 2`)));
check('trigger: no task on a complete event', /CLOSED/.test(await raw(`INSERT INTO task (event_id, title) VALUES (1, 'x')`)));
check('trigger: complete event stays read-only', /READ_ONLY/.test(await raw(`UPDATE event SET location = 'x' WHERE id = 1`)));
check('trigger: budget ceiling', /OVER_BUDGET/.test(await raw(`INSERT INTO budget_line (event_id, item, planned_cents) VALUES (4, 'x', 1)`)));

// viewer and export
r = await call('PATCH', '/events/2', viewer.token, { location: 'x' });
check('viewer cannot edit', r.status === 403);
r = await call('GET', '/export', viewer.token);
check('viewer can export', r.status === 200 && r.data.tasks.length === 47 && r.data.audit.length > 10, { tasks: r.data.tasks && r.data.tasks.length });
check('export carries no link hashes or photo data', !JSON.stringify(r.data).includes('link_hash') && !JSON.stringify(r.data).includes('base64'));
r = await call('GET', '/export', amina.token);
check('member cannot export', r.status === 403);

// links: new link stops the old one
r = await call('POST', `/people/${amina.person_id}/new-link`, ADMIN);
const newTok = r.data.token;
r = await call('GET', '/me', amina.token);
check('old link stops after a new link', r.status === 401);
r = await call('GET', '/me', newTok);
check('new link works', r.status === 200);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
