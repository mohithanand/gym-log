// Sends a push notification to your phone through ntfy.
//   MODE=checkin → daily gym check-in (or the day's workout summary if you already logged one)
//   MODE=water   → water reminder with today's progress
// Runs on GitHub Actions (see .github/workflows/reminders.yml). Needs Node 18+.

const {
  MODE = 'water',
  SUPABASE_URL = '',
  SUPABASE_SERVICE_KEY = '',
  NTFY_TOPIC = '',
  NTFY_SERVER = 'https://ntfy.sh',
  APP_URL = '',
  TZ_NAME = 'Asia/Kolkata',
} = process.env;

if (!NTFY_TOPIC) { console.error('NTFY_TOPIC is not set'); process.exit(1); }

const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ_NAME }).format(new Date()); // YYYY-MM-DD
const mondayOf = ymd => {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7));
  return dt.toISOString().slice(0, 10);
};

async function sb(path) {
  const headers = { apikey: SUPABASE_SERVICE_KEY };
  // Legacy service_role keys are JWTs and also go in Authorization; new sb_secret_ keys go in apikey only.
  if (SUPABASE_SERVICE_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SUPABASE_SERVICE_KEY}`;
  const res = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/${path}`, { headers });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
  return res.json();
}

function exLine(e) {
  const bits = [];
  if (e.sets && e.reps) bits.push(`${e.sets}x${e.reps}`); else if (e.sets) bits.push(`${e.sets} sets`); else if (e.reps) bits.push(`${e.reps} reps`);
  if (e.kg) bits.push(`@${e.kg}kg`);
  return [e.name, ...bits].join(' ');
}

async function loadData() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) return null;
  const [days, settings, week] = await Promise.all([
    sb(`days?date=eq.${today}&select=*`),
    sb('settings?select=water_goal'),
    sb(`days?date=gte.${mondayOf(today)}&date=lte.${today}&done=is.true&select=date`),
  ]);
  return {
    day: days[0] || null,
    goal: settings[0]?.water_goal || 3000,
    weekCount: new Set(week.map(r => r.date)).size,
  };
}

function build(data) {
  const water = data?.day?.water || 0, goal = data?.goal || 3000;
  const waterLine = data ? `Water: ${water}/${goal} ml` : '';

  if (MODE === 'checkin') {
    const d = data?.day;
    if (d?.type === 'Rest') {
      return { title: 'Rest day 😌', tags: ['zzz'], message: ['Recovery counts too. See you tomorrow.', waterLine].filter(Boolean).join('\n') };
    }
    if (d?.type) {
      const ex = (d.exercises || []).filter(e => e.name);
      const head = `${d.type} day done${d.duration ? ` · ${d.duration} min` : ''}${ex.length ? ` · ${ex.length} exercise${ex.length > 1 ? 's' : ''}` : ''}`;
      return {
        title: 'Workout logged 💪',
        tags: ['muscle'],
        message: [head, ex.slice(0, 6).map(exLine).join(', '), `${data.weekCount} workout${data.weekCount === 1 ? '' : 's'} this week. ${waterLine}`]
          .filter(Boolean).join('\n'),
      };
    }
    return {
      title: 'Gym today? 🏋️',
      tags: ['weight_lifting'],
      message: ['Nothing logged yet. Are you hitting the gym today? Log it when you\'re done, or mark a rest day.', waterLine].filter(Boolean).join('\n'),
    };
  }

  // water
  if (data && water >= goal) {
    return { title: 'Water goal hit 💧', tags: ['droplet'], message: `${water}/${goal} ml already. A few sips still won't hurt.` };
  }
  return {
    title: 'Time for water 💧',
    tags: ['droplet'],
    message: data ? `Drink a glass now. ${water}/${goal} ml so far — ${goal - water} ml to go.` : 'Drink a glass of water and log it in your Gym log.',
  };
}

let data = null;
try { data = await loadData(); } catch (e) { console.error('Could not read Supabase, sending a generic reminder:', e.message); }

const note = build(data);
const body = { topic: NTFY_TOPIC, title: note.title, message: note.message, tags: note.tags, priority: MODE === 'checkin' ? 4 : 3 };
if (APP_URL) body.click = APP_URL;

const res = await fetch(NTFY_SERVER.replace(/\/$/, '') + '/', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
if (!res.ok) { console.error('ntfy error', res.status, await res.text()); process.exit(1); }
console.log(`Sent (${MODE}): ${note.title} — ${note.message.replace(/\n/g, ' | ')}`);
