{
const TYPES = ['Push','Pull','Legs','Upper','Lower','Full body','Cardio','Rest'];
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2,'0');
const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parseKey = k => { const [y,m,d] = k.split('-').map(Number); return new Date(y,m-1,d); };
const todayKey = () => keyOf(new Date());
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtDay = k => parseKey(k).toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short'});
const blankEx = () => ({name:'',sets:'',reps:'',kg:''});

let sb = null, user = null, days = {}, goal = 3000, loaded = false, dirty = false;
let draft = {date:todayKey(), type:'', exercises:[blankEx()], duration:'', notes:''};

const say = t => { $('msg').textContent = t; };
const queues = {};
const enqueue = (key, fn) => (queues[key] = (queues[key] || Promise.resolve()).then(fn).catch(e => say('Could not save: ' + (e?.message || 'network error'))));
const check = ({error}) => { if (error) throw error; };

// ---------- draft survives app close (local only) ----------
const DRAFT_KEY = 'gymlog-draft';
const saveDraft = () => { try { dirty ? localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)) : localStorage.removeItem(DRAFT_KEY); } catch {} };
try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); if (d?.date) { draft = d; dirty = true; } } catch {}

// ---------- rendering ----------
function exLine(e){
  const bits = [];
  if (e.sets && e.reps) bits.push(`${e.sets}×${e.reps}`); else if (e.sets) bits.push(`${e.sets} sets`); else if (e.reps) bits.push(`${e.reps} reps`);
  if (e.kg) bits.push(`@ ${e.kg} kg`);
  return bits.length ? `${e.name} ${bits.join(' ')}` : e.name;
}
const hasWorkout = d => d && d.type && d.type !== 'Rest';
const isRest = d => d && d.type === 'Rest';

function renderTop(){
  const tk = todayKey(), t = days[tk], st = $('status');
  $('today-label').textContent = new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'});
  if (!loaded) return;
  if (hasWorkout(t)) {
    st.className = 'status done';
    const ex = (t.exercises || []).filter(e => e.name);
    st.innerHTML = `<div class="muted">Today · done${t.duration ? ` · ${esc(t.duration)} min` : ''}</div><div class="big">${esc(t.type)} day</div>` +
      (ex.length ? `<ul>${ex.map(e => `<li>${esc(exLine(e))}</li>`).join('')}</ul>` : '') +
      (t.notes ? `<div class="muted" style="margin-top:8px">${esc(t.notes)}</div>` : '');
  } else if (isRest(t)) {
    st.className = 'status rest';
    st.innerHTML = `<div class="muted">Today</div><div class="big">Rest day</div><div class="muted">Recover well. ${esc(t.notes || '')}</div>`;
  } else {
    st.className = 'status';
    st.innerHTML = `<div class="muted">Today</div><div class="big">Not logged yet</div><div class="muted">Did you train? Log it below, or mark a rest day.</div><button id="go-log">Log today's workout</button>`;
    $('go-log').onclick = () => { setDate(tk); $('log-sec').scrollIntoView({behavior:'smooth'}); };
  }
  const now = new Date(), mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay()+6) % 7));
  let wk = 0, html = '';
  for (let i = 0; i < 7; i++) {
    const d = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate()+i), k = keyOf(d), x = days[k];
    if (hasWorkout(x)) wk++;
    html += `<div class="day">${'MTWTFSS'[i]}<div class="dot ${hasWorkout(x)?'w':isRest(x)?'r':''} ${k===tk?'t':''}" title="${esc(fmtDay(k))}"></div></div>`;
  }
  $('week').innerHTML = html;
  $('s-week').textContent = wk;
  const ym = tk.slice(0,7);
  $('s-month').textContent = Object.values(days).filter(d => d.date.startsWith(ym) && hasWorkout(d)).length;
  // streak: workouts count, rest days don't break it, an unlogged day does (today may still be unlogged)
  let s = 0; const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!days[keyOf(d)]?.type) d.setDate(d.getDate()-1);
  for (let i = 0; i < 400; i++) { const x = days[keyOf(d)]; if (hasWorkout(x)) s++; else if (!isRest(x)) break; d.setDate(d.getDate()-1); }
  $('s-streak').textContent = s;
}

function renderWater(){
  const w = days[todayKey()]?.water || 0;
  $('w-num').textContent = w;
  $('w-goal').textContent = `/ ${goal} ml`;
  $('w-bar').style.width = Math.min(100, w/goal*100) + '%';
  $('w-left').textContent = w >= goal ? 'Goal reached' : `${goal-w} ml to go`;
  if (document.activeElement !== $('w-goal-in')) $('w-goal-in').value = goal;
}

function renderHist(){
  const list = Object.values(days).filter(d => d.type).sort((a,b) => b.date < a.date ? -1 : 1).slice(0,60);
  $('hist-empty').hidden = list.length > 0;
  $('hist').innerHTML = list.map(d => {
    const ex = (d.exercises || []).filter(e => e.name), dt = parseKey(d.date);
    return `<li data-k="${esc(d.date)}"><div class="hd">${esc(dt.toLocaleDateString('en-IN',{day:'numeric',month:'short'}))}<small>${esc(dt.toLocaleDateString('en-IN',{weekday:'short'}))}</small></div><div><span class="tag ${isRest(d)?'rest':''}">${esc(d.type)}</span>${d.duration?`<span class="hx">${esc(d.duration)} min</span>`:''}<div class="hx">${ex.map(e => esc(exLine(e))).join(' · ')}</div>${d.notes?`<div class="hx"><i>${esc(d.notes)}</i></div>`:''}</div></li>`;
  }).join('');
  const names = [...new Set(Object.values(days).flatMap(d => (d.exercises || []).map(e => e.name)).filter(Boolean))].sort();
  $('ex-names').innerHTML = names.map(n => `<option value="${esc(n)}">`).join('');
}

function renderChips(){ $('chips').innerHTML = TYPES.map(t => `<button class="chip" aria-pressed="${draft.type===t}" data-t="${esc(t)}">${esc(t)}</button>`).join(''); }
function renderExs(){
  $('exs').innerHTML = draft.exercises.map((e,i) => `<div class="ex" data-i="${i}">
   <input id="ex-n-${i}" list="ex-names" placeholder="e.g. Bench press" aria-label="Exercise ${i+1}" value="${esc(e.name)}" data-f="name">
   <input id="ex-s-${i}" inputmode="numeric" aria-label="Sets" value="${esc(e.sets)}" data-f="sets">
   <input id="ex-r-${i}" inputmode="numeric" aria-label="Reps" value="${esc(e.reps)}" data-f="reps">
   <input id="ex-k-${i}" inputmode="decimal" aria-label="Weight in kg" value="${esc(e.kg)}" data-f="kg">
   <button class="del" aria-label="Remove exercise" data-del="${i}">✕</button></div>`).join('');
}
function renderForm(){
  $('f-date').value = draft.date;
  $('form-title').textContent = draft.date === todayKey() ? "Log today's workout" : `Edit ${fmtDay(draft.date)}`;
  $('f-dur').value = draft.duration; $('f-notes').value = draft.notes;
  renderChips(); renderExs();
}
function loadDay(k){
  const d = days[k];
  draft = {date:k, type:d?.type || '', exercises:(d?.exercises?.length ? d.exercises.map(e => ({...e})) : [blankEx()]), duration:d?.duration ?? '', notes:d?.notes || ''};
  dirty = false; saveDraft(); renderForm();
}
function setDate(k){ if (k) { loadDay(k); say(''); } }
function renderAll(){ renderTop(); renderWater(); renderHist(); }
const touch = () => { dirty = true; saveDraft(); };

// ---------- data ----------
const fromRow = r => ({date:r.date, type:r.type || '', exercises:r.exercises || [], duration:r.duration ?? '', notes:r.notes || '', water:r.water || 0, done:!!r.done});

async function refresh(){
  const [d, s] = await Promise.all([
    sb.from('days').select('*').order('date', {ascending:false}).limit(400),
    sb.from('settings').select('water_goal').maybeSingle(),
  ]);
  if (d.error) { $('note').hidden = false; $('note').textContent = 'Could not load your log: ' + d.error.message; return; }
  $('note').hidden = true;
  const next = {}; d.data.forEach(r => next[r.date] = fromRow(r)); days = next;
  if (s.data?.water_goal > 0) goal = s.data.water_goal;
  const first = !loaded; loaded = true;
  if (first ? !dirty : (!dirty && !document.activeElement?.closest?.('#log-sec'))) loadDay(draft.date);
  renderAll();
}

function upsertDay(fields){
  return sb.from('days').upsert({user_id:user.id, date:fields.date, ...fields, updated_at:new Date().toISOString()}, {onConflict:'user_id,date'}).then(check);
}

// ---------- events ----------
$('chips').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; draft.type = draft.type === b.dataset.t ? '' : b.dataset.t; touch(); renderChips(); };
$('exs').oninput = e => { const f = e.target.dataset.f, i = +e.target.closest('.ex').dataset.i; if (f) { draft.exercises[i][f] = e.target.value; touch(); } };
$('exs').onclick = e => { const b = e.target.closest('[data-del]'); if (!b) return; draft.exercises.splice(+b.dataset.del, 1); if (!draft.exercises.length) draft.exercises.push(blankEx()); touch(); renderExs(); };
$('add-ex').onclick = () => { draft.exercises.push(blankEx()); touch(); renderExs(); $('ex-n-' + (draft.exercises.length-1)).focus(); };
$('f-dur').oninput = e => { draft.duration = e.target.value; touch(); };
$('f-notes').oninput = e => { draft.notes = e.target.value; touch(); };
$('f-date').onchange = e => setDate(e.target.value);
$('f-today').onclick = () => setDate(todayKey());
$('hist').onclick = e => { const li = e.target.closest('li[data-k]'); if (li) { setDate(li.dataset.k); $('log-sec').scrollIntoView({behavior:'smooth'}); } };

$('save').onclick = () => {
  if (!loaded) { say('Still loading your log — try again in a moment.'); return; }
  const exercises = draft.exercises.filter(e => e.name.trim()).map(e => ({name:e.name.trim(), sets:e.sets, reps:e.reps, kg:e.kg}));
  if (!draft.type && !exercises.length) { say('Pick a workout type or add an exercise first.'); return; }
  const type = draft.type || 'Workout', k = draft.date;
  const dur = parseInt(draft.duration, 10);
  const fields = {date:k, type, exercises:type === 'Rest' ? [] : exercises, duration:Number.isFinite(dur) ? dur : null, notes:draft.notes.trim(), done:type !== 'Rest'};
  days[k] = {...(days[k] || {water:0}), ...fields, duration:fields.duration ?? ''};
  dirty = false; saveDraft(); renderAll(); say('Saving…');
  enqueue(k, () => upsertDay(fields).then(() => say(type === 'Rest' ? 'Rest day saved.' : 'Workout saved 💪')));
};

$('clear').onclick = () => {
  if (!loaded) return;
  const k = draft.date, prev = days[k], btn = $('clear');
  if (!prev?.type) { loadDay(k); say('Nothing saved for this day.'); return; }
  if (btn.dataset.arm !== '1') { btn.dataset.arm = '1'; btn.textContent = 'Tap again to clear'; setTimeout(() => { btn.dataset.arm = ''; btn.textContent = 'Clear this day'; }, 3000); return; }
  btn.dataset.arm = ''; btn.textContent = 'Clear this day';
  const fields = {date:k, type:null, exercises:[], duration:null, notes:'', done:false};
  days[k] = {...prev, type:'', exercises:[], duration:'', notes:'', done:false};
  loadDay(k); renderAll();
  enqueue(k, () => upsertDay(fields).then(() => say('Cleared.')));
};

function addWater(delta){
  if (!loaded) return;
  const k = todayKey(), prev = days[k], w = Math.max(0, (prev?.water || 0) + delta);
  if ((prev?.water || 0) === w) return;
  days[k] = {...(prev || {date:k, type:'', exercises:[], duration:'', notes:'', done:false}), water:w};
  renderWater();
  // upsert with only date + water, so it never overwrites the workout fields
  enqueue(k, () => upsertDay({date:k, water:w}));
}
$('w-250').onclick = () => addWater(250);
$('w-500').onclick = () => addWater(500);
$('w-minus').onclick = () => addWater(-250);
$('w-goal-save').onclick = () => {
  const g = Math.round(+$('w-goal-in').value);
  if (!(g >= 250)) return;
  goal = g; renderWater();
  enqueue('settings', () => sb.from('settings').upsert({user_id:user.id, water_goal:g}, {onConflict:'user_id'}).then(check));
};

// ---------- auth + boot ----------
function showSignedIn(on){
  $('login-sec').hidden = on; $('app').hidden = !on; $('dash').hidden = !on; $('signout').hidden = !on;
}
$('login-form').onsubmit = async e => {
  e.preventDefault();
  $('l-msg').textContent = 'Signing in…';
  const {error} = await sb.auth.signInWithPassword({email:$('l-email').value.trim(), password:$('l-pass').value});
  $('l-msg').textContent = error ? error.message : '';
};
$('signout').onclick = async () => { await sb.auth.signOut(); };

renderTop(); renderForm();
const cfg = window.GYM_CONFIG || {};
if (!window.supabase || !cfg.SUPABASE_URL || cfg.SUPABASE_URL.includes('YOUR-PROJECT')) {
  $('note').hidden = false;
  $('note').textContent = window.supabase ? 'Setup needed: put your Supabase URL and key in config.js.' : 'Could not load Supabase — check your connection.';
} else {
  sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  let authKnown = false;
  sb.auth.onAuthStateChange((_evt, session) => {
    const u = session?.user || null;
    if (authKnown && u?.id === user?.id) return;
    authKnown = true;
    user = u; loaded = false; days = {};
    showSignedIn(!!user);
    if (user) setTimeout(refresh, 0);
  });
  // pick up changes from other devices when you come back to the app
  document.addEventListener('visibilitychange', () => { if (!document.hidden && user) refresh(); });
}
setInterval(() => { const t = todayKey(); if ($('today-label').dataset.k !== t) { $('today-label').dataset.k = t; if (loaded) renderAll(); } }, 60000);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
