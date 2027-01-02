'use strict';
/* Club-in-a-box API + static server. No dependencies. Data lives in data/db.json, photos in uploads/.
   Sample accounts left from the demo build are switched off at start-up (see lockSampleAccounts). */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { isSample } = require('./lib/sample');
/* Optional settings file: KEY=value lines in .env next to server.js (kept out of git). Values already set in the
   environment win. Used for the SMS provider keys. */
try { fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/).forEach(l => { const m = /^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(l); if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2'); }); } catch (e) { /* no .env */ }
const PORT = +process.env.PORT || 3010, ROOT = __dirname, DATA = path.join(ROOT, 'data'), UP = path.join(ROOT, 'uploads'), DBF = path.join(DATA, 'db.json');
[DATA, UP].forEach(d => { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); });

const uid = (n) => crypto.randomBytes(n || 5).toString('hex');
const hash = (pw, salt) => crypto.scryptSync(String(pw), salt, 32).toString('hex');
const mkUser = (username, pw, role, team, name) => { const salt = uid(8); return { id: uid(4), username, salt, hash: hash(pw, salt), role, team: team || null, name }; };
const DAY = 864e5;
const normPh = (p) => String(p || '').replace(/\D/g, '').slice(-9);
/* Phone user names are kept as 07XXXXXXXX so 0720..., +254720... and 720... all sign in to the same account. */
const phoneUser = (p) => { const d = String(p || '').replace(/\D/g, ''); return /^(?:254|0)?[17]\d{8}$/.test(d) ? '0' + d.slice(-9) : null; };
const DEFAULT_PW = 'admin', MAX_ADMINS = 5, INVITE_DAYS = 7;
const pwProblem = (pw) => pw.length < 6 || pw.length > 60 ? 'Password must be 6 to 60 characters.' : pw.toLowerCase() === DEFAULT_PW ? 'Choose a password other than "admin".' : null;
const pubUser = (us) => ({ name: us.name, role: us.role, team: us.team, username: us.username, mustChange: !!us.mustChange });
/* The Patron runs the Mathaithi site: full team admin, plus adding and removing up to MAX_ADMINS admins. */
const PATRON = { team: process.env.PATRON_TEAM || 'mathaithi', phone: process.env.PATRON_PHONE || '0720706440' };

/* A fresh install starts empty: just the club, the shop settings and (from ensurePatron) the Patron account.
   Admins add fixtures, results, news, photos and products from /admin. */
function seed() {
  return {
    settings: { jerseyPrice: 1650, share: { shirt: 35, merch: 35, ticket: 90 }, fanDiscount: 10 },
    teams: [{ id: 'mathaithi', name: 'Mathaithi United', short: 'MU', est: 2000, motto: 'Pride of the Community', primary: '#f6c400', crest: 'img/crest.png', host: 'mathaithi.tukosoko.com', active: true }],
    users: [], products: [], matches: [], posts: [], gallery: [], people: [], orders: [], payouts: [], fans: [], requests: [], sessions: {}
  };
}
function addOrder(db, team, items, name, phone, fan, at, status) {
  const S = db.settings, lines = items.slice(0, 20).map(it => {
    let price = 0, title = String(it.title || '').slice(0, 80);
    if (it.kind === 'shirt') price = S.jerseyPrice;
    else if (it.kind === 'merch') { const p = db.products.find(x => x.id === it.ref && x.active); if (!p) return null; price = p.price; title = p.title; }
    else if (it.kind === 'ticket') { const m = db.matches.find(x => x.id === it.ref && x.team === team); price = m ? m.price : Math.min(500, Math.max(0, +it.price || 100)); }
    else return null;
    const disc = fan && it.kind !== 'ticket' ? Math.round(price * S.fanDiscount / 100) : 0, net = price - disc;
    return { kind: it.kind, ref: it.ref || null, title, detail: String(it.detail || '').slice(0, 80), price, net, share: Math.round(net * (S.share[it.kind] || 0) / 100) };
  }).filter(Boolean);
  if (!lines.length) return null;
  const total = lines.reduce((a, l) => a + l.net, 0), club = lines.reduce((a, l) => a + l.share, 0);
  const o = { id: 'ORD-' + uid(3).toUpperCase(), team, name: String(name || '').slice(0, 60), phone: String(phone || '').slice(0, 20), fan: !!fan, items: lines, gross: lines.reduce((a, l) => a + l.price, 0), total, club, platform: total - club, status: status || 'new', at: at || new Date().toISOString() };
  db.orders.push(o); return o;
}
let DB;
function load() {
  let raw = null; try { raw = fs.readFileSync(DBF, 'utf8'); } catch (e) { /* no data yet */ }
  if (raw == null) { DB = seed(); save(); return; }
  /* Never replace real data with an empty start because the file could not be read: stop and say why. */
  try { DB = JSON.parse(raw); } catch (e) { console.error('data/db.json is not valid JSON, so the server will not start. Restore it from a backup. ' + e.message); process.exit(1); }
  ['users', 'products', 'matches', 'posts', 'gallery', 'people', 'orders', 'payouts', 'fans', 'requests'].forEach(k => { if (!Array.isArray(DB[k])) DB[k] = []; });
  DB.sessions = DB.sessions || {}; DB.fanSessions = DB.fanSessions || {}; const now = Date.now();
  [DB.sessions, DB.fanSessions].forEach(S => Object.keys(S).forEach(k => { if (!S[k] || S[k].exp < now) delete S[k]; }));
}
function save() { const t = DBF + '.tmp'; fs.writeFileSync(t, JSON.stringify(DB)); fs.renameSync(t, DBF); }
load();
function ensurePatron() {
  const un = phoneUser(PATRON.phone);
  if (!un || !DB.teams.some(t => t.id === PATRON.team) || DB.users.some(u => u.role === 'patron' && u.team === PATRON.team)) return;
  const u = DB.users.find(x => x.username === un);
  if (u) { u.role = 'patron'; u.team = PATRON.team; u.name = u.name || 'Patron'; }
  else { const pu = mkUser(un, DEFAULT_PW, 'patron', PATRON.team, 'Patron'); pu.mustChange = true; DB.users.push(pu); }
  save(); console.log('Patron account ready: ' + un);
}
ensurePatron();
/* The demo build seeded these logins with published passwords. Any account still on its sample password is locked,
   so nobody can sign in with it. SUPER_PASSWORD (8+ characters) sets a new password for "super" and unlocks it. */
const SAMPLE_PW = { super: 'super123', coach: 'coach123', rovers: 'rovers123', stars: 'stars123' };
function lockSampleAccounts() {
  let changed = false;
  const sp = '', su = DB.users.find(u => u.username === 'super'); /* SUPER_PASSWORD now belongs to the developer login */
  if (su && sp && (su.locked || hash(SAMPLE_PW.super, su.salt) === su.hash)) {
    if (sp.length < 8 || sp === SAMPLE_PW.super) console.error('SUPER_PASSWORD must be 8+ characters and not the sample password. "super" was not changed.');
    else { su.salt = uid(8); su.hash = hash(sp, su.salt); delete su.locked; changed = true; console.log('Password for "super" set from SUPER_PASSWORD.'); }
  }
  DB.users.forEach(u => {
    const pw = SAMPLE_PW[u.username];
    if (pw && !u.locked && hash(pw, u.salt) === u.hash) { u.locked = true; changed = true; console.log('Locked sample account "' + u.username + '" (still on its sample password).'); }
  });
  if (changed) { Object.keys(DB.sessions).forEach(k => { const us = DB.users.find(u => u.id === DB.sessions[k].uid); if (!us || us.locked) delete DB.sessions[k]; }); save(); }
}
lockSampleAccounts();
/* The developer's own login: a super admin over every team, the shop settings and payouts, which the Patron cannot
   change or remove (the Patron only manages the team's admins). The user name is the developer's phone number.
   Like the Patron, the first sign-in uses the password "admin" and must set a new one straight away.
   SUPER_PHONE in .env can name another number; SUPER_PASSWORD (8+ characters) sets the password and skips that step. */
const DEVELOPER = process.env.SUPER_PHONE || '0736667402';
function ensureDeveloper() {
  const un = phoneUser(DEVELOPER), sp = String(process.env.SUPER_PASSWORD || '');
  if (!un) { console.error('SUPER_PHONE is not a Kenyan mobile number, so no developer login was made.'); return; }
  if (un === phoneUser(PATRON.phone)) { console.error('The developer number is the Patron\'s number, so no developer login was made.'); return; }
  const good = sp.length >= 8 && sp !== DEFAULT_PW && sp !== SAMPLE_PW.super;
  if (sp && !good) console.error('SUPER_PASSWORD must be 8+ characters and not a sample password, so it was not used.');
  const tag = good ? crypto.createHash('sha256').update('dev:' + sp).digest('hex').slice(0, 16) : null;
  let u = DB.users.find(x => x.username === un), changed = false;
  if (!u) {
    u = mkUser(un, good ? sp : DEFAULT_PW, 'super', null, 'Developer'); if (good) u.pwTag = tag; else u.mustChange = true;
    DB.users.push(u); changed = true; console.log('Developer login ready: ' + un + (good ? '' : ' (first sign-in: password "admin", then set a new one)'));
  } else {
    if (u.role !== 'super') { u.role = 'super'; u.team = null; delete u.invite; changed = true; console.log('Developer login ' + un + ' is now a super admin.'); }
    if (good && u.pwTag !== tag) { u.salt = uid(8); u.hash = hash(sp, u.salt); u.pwTag = tag; delete u.locked; delete u.mustChange; changed = true; console.log('Developer password set from SUPER_PASSWORD.'); }
  }
  if (changed) { Object.keys(DB.sessions).forEach(k => { if (DB.sessions[k].uid === u.id) delete DB.sessions[k]; }); save(); }
}
ensureDeveloper();

/* ---------- helpers ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const readBody = (req, max) => new Promise((ok, no) => { let n = 0, b = []; req.on('data', c => { n += c.length; if (n > (max || 9e6)) { no(new Error('too large')); req.destroy(); } else b.push(c); }); req.on('end', () => { try { ok(b.length ? JSON.parse(Buffer.concat(b).toString()) : {}); } catch (e) { no(new Error('bad json')); } }); });
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n || 200);
const num = (v, d) => { v = +v; return isFinite(v) ? v : (d || 0); };
const teamBy = (id) => DB.teams.find(t => t.id === id);
/* Team page: leaders, staff, players, sponsors. "order" lets admins move someone up within their group. */
const GROUPS = ['leader', 'staff', 'player', 'sponsor'];
const peopleOrder = (a, b) => (GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group)) || ((a.order || 0) - (b.order || 0)) || String(a.name).localeCompare(String(b.name));
/* Club details the admins set under Club info: WhatsApp group, phone, academy details, about text. */
const WA_OK = /^https:\/\/(chat\.whatsapp\.com\/[A-Za-z0-9]{10,40}|wa\.me\/\d{9,15})(\?[\w=&%.-]*)?$/;
/* Items can be hidden from the public site without deleting them (the "On the site" tab in /admin).
   Shop items are shared by every club, so each club hides them for its own site only. */
const shown = (x) => !x.hidden;
const shopFor = (t) => DB.products.filter(x => x.active && !(x.hiddenFor || []).includes(t.id));
const clubInfo = (t) => { const i = t.info || {}; return { whatsapp: i.whatsapp || '', phone: i.phone || '', about: i.about || '', academy: i.academy || { ages: '', days: '', venue: '', about: '' } }; };
const hostTeam = (req, q) => { if (q.team) { const t = teamBy(q.team); if (t && t.active) return t; } const h = String(req.headers.host || '').split(':')[0].toLowerCase(); return DB.teams.find(t => t.active && t.host === h) || teamBy('mathaithi'); };
function userOf(req) { const m = /^Bearer (\w+)$/.exec(req.headers.authorization || ''); if (!m) return null; const s = DB.sessions[m[1]]; if (!s || s.exp < Date.now()) return null; const us = DB.users.find(u => u.id === s.uid); return us && !us.locked ? us : null; }
/* The app sits behind a proxy on 127.0.0.1, so the visitor's address comes from X-Forwarded-For. */
const clientIp = (req) => { const ip = req.socket.remoteAddress || ''; if (/^(127\.|::1$|::ffff:127\.)/.test(ip)) { const f = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim(); if (f) return f; } return ip; };
const fails = {}, hits = {};
/* Simple per-address limit for public forms: max n requests per window. */
function limited(key, n, ms) { const now = Date.now(), h = hits[key] = (hits[key] || []).filter(t => now - t < ms); if (h.length >= n) return true; h.push(now); return false; }
setInterval(() => { const now = Date.now(); Object.keys(hits).forEach(k => { if (!hits[k].some(t => now - t < 36e5)) delete hits[k]; }); Object.keys(fails).forEach(k => { if (now - fails[k].t > 36e5) delete fails[k]; }); }, 6e5).unref();
function summary(team) {
  const os = DB.orders.filter(o => o.team === team && o.status !== 'cancelled'), by = {};
  os.forEach(o => o.items.forEach(i => { by[i.kind] = by[i.kind] || { n: 0, amt: 0, club: 0 }; by[i.kind].n++; by[i.kind].amt += i.net; by[i.kind].club += i.share; }));
  const expected = os.reduce((a, o) => a + o.club, 0), paid = DB.payouts.filter(p => p.team === team).reduce((a, p) => a + p.amount, 0);
  return { requests: (DB.requests || []).filter(r => r.team === team && r.status === 'new').length, orders: os.length, sales: os.reduce((a, o) => a + o.total, 0), expected, paid, balance: expected - paid, by, fans: DB.fans.filter(f => f.team === team).length, matches: DB.matches.filter(m => m.team === team).length, posts: DB.posts.filter(p => p.team === team).length };
}
function saveImage(dataUrl) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || ''); if (!m) throw new Error('bad image');
  const buf = Buffer.from(m[2], 'base64'); if (buf.length > 6e6) throw new Error('image too large');
  const f = uid(8) + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1]); fs.writeFileSync(path.join(UP, f), buf); return 'uploads/' + f;
}

/* ---------- fan sign-in by SMS code ---------- */
/* SMS_PROVIDER picks how codes are sent: talksasa, africastalking, twilio, or log (prints the code to the server log, for testing only).
   With no provider set, fans can still join, but signing back in to an existing fan card is switched off. */
const SMS = (process.env.SMS_PROVIDER || '').toLowerCase();
const e164 = (p) => '+254' + normPh(p);
async function sendSms(to, text) {
  if (SMS === 'log') { console.log('[SMS to ' + to + '] ' + text); return; }
  let r;
  if (SMS === 'africastalking') return sendAT(to, text);
  if (SMS === 'talksasa') return sendTalkSasa(to, text);
  if (SMS === 'twilio') {
    const sid = process.env.TWILIO_ACCOUNT_SID || '', body = new URLSearchParams({ To: to, Body: text });
    if (process.env.TWILIO_MESSAGING_SERVICE_SID) body.set('MessagingServiceSid', process.env.TWILIO_MESSAGING_SERVICE_SID); else body.set('From', process.env.TWILIO_FROM || '');
    r = await fetch('https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(sid) + '/Messages.json', { method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(sid + ':' + (process.env.TWILIO_AUTH_TOKEN || '')).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' }, body, signal: AbortSignal.timeout(15000) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error('Twilio: ' + (j.code || r.status) + ' ' + (j.message || '')); }
    return;
  }
  throw new Error('No SMS provider set');
}
if (SMS && !['log', 'talksasa', 'africastalking', 'twilio'].includes(SMS)) console.error('SMS_PROVIDER "' + SMS + '" is not known. Use talksasa, africastalking, twilio or log.');
if (SMS === 'log') console.log('SMS_PROVIDER=log: sign-in codes are printed here, not texted. Use this for testing only.');
/* Twilio Verify: with TWILIO_VERIFY_SERVICE_SID set, Twilio makes, texts and checks the code itself (the same service NikoSoko uses,
   which also avoids Kenyan networks blocking texts from a US number). */
const VERIFY_SID = SMS === 'twilio' ? (process.env.TWILIO_VERIFY_SERVICE_SID || '') : '';
async function twilioVerify(pathEnd, params) {
  const sid = process.env.TWILIO_ACCOUNT_SID || '';
  const r = await fetch('https://verify.twilio.com/v2/Services/' + encodeURIComponent(VERIFY_SID) + '/' + pathEnd, { method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(sid + ':' + (process.env.TWILIO_AUTH_TOKEN || '')).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params), signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error('Twilio Verify: ' + (j.code || r.status) + ' ' + (j.message || '')); e.status = r.status; e.code = j.code; throw e; }
  return j;
}
if (SMS === 'twilio') console.log('SMS: Twilio ' + (VERIFY_SID ? 'Verify service' : 'messages from ' + (process.env.TWILIO_MESSAGING_SERVICE_SID ? 'a messaging service' : 'TWILIO_FROM')) + (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN ? '' : ' (TWILIO_ACCOUNT_SID or TWILIO_AUTH_TOKEN is missing)'));
/* Continue with Google: the club's own OAuth client ID from Google Cloud (GOOGLE_CLIENT_ID in .env). The ID is public; there is no secret.
   The browser gets a signed ID token from Google, and we ask Google to confirm it is real, unexpired and meant for this client ID. */
const GOOGLE_ID = String(process.env.GOOGLE_CLIENT_ID || '').trim();
const ANDROID_PACKAGE = 'com.tukosoko.myclub'; /* MyClub, the fans' Android app; every team site served here lists it */
if (GOOGLE_ID) console.log('Google sign-in: on');
async function googleCheck(cred) {
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 8000);
  try {
    const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(cred), { signal: ac.signal });
    if (r.status === 400) return null; if (!r.ok) throw new Error('Google answered ' + r.status);
    const j = await r.json();
    if (j.aud !== GOOGLE_ID || !['accounts.google.com', 'https://accounts.google.com'].includes(j.iss) || !(+j.exp * 1000 > Date.now()) || !j.sub) return null;
    if (j.email && String(j.email_verified) !== 'true') return null;
    return { sub: String(j.sub), email: clean(j.email || '', 120), name: clean(j.given_name || j.name || '', 60) };
  } finally { clearTimeout(tm); }
}
const hasPhone = f => normPh(f.phone).length >= 9;
const OTP = {}; /* key team:phone -> { hash, salt, exp, tries } (memory only; a restart just means asking for a new code) */
const OTP_MIN = 10;
function fanOf(req) { const t = String(req.headers['x-fan-token'] || ''); if (!/^\w{20,64}$/.test(t)) return null; const s = DB.fanSessions[t]; if (!s || s.exp < Date.now()) return null; return DB.fans.find(f => f.id === s.fid) || null; }
function fanView(f) {
  const ph = normPh(f.phone), owns = DB.orders.some(o => o.team === f.team && normPh(o.phone) === ph && o.status !== 'cancelled' && o.items.some(i => i.kind === 'shirt'));
  const d = Object.assign({}, f.blob || {}); d.name = f.name || d.name || 'Fan'; d.owns = !!((ph && owns) || d.owns); d.phone = f.phone || ''; d.email = f.email || ''; d.google = !!f.google;
  d.awarded = f.awarded || 0; d.attended = f.attended || 0; d.sms = !!(f.sms && f.smsAt); return d;
}
/* Game texts go only to fans who ticked the box themselves (smsAt records when). Turning it off clears it. */
function setSms(f, on) { if (on) { if (!f.sms || !f.smsAt) { f.sms = true; f.smsAt = new Date().toISOString(); } } else { f.sms = false; delete f.smsAt; } }
/* Attendance points: 20 per ticket, given once, when an admin marks the order paid (tickets are paid offline for now). */
const TICKET_POINTS = 20;
function awardTickets(o) {
  if (o.awarded || !['paid', 'processed', 'shipped'].includes(o.status)) return;
  const n = o.items.filter(i => i.kind === 'ticket').length; o.awarded = true; if (!n) return;
  const f = DB.fans.find(x => x.team === o.team && normPh(x.phone) === normPh(o.phone)); if (!f) return;
  f.awarded = (f.awarded || 0) + n * TICKET_POINTS; f.attended = (f.attended || 0) + n;
}

/* ---------- API ---------- */
async function api(req, res, u) {
  const p = u.pathname, q = Object.fromEntries(u.searchParams), M = req.method;
  if (p === '/api/login' && M === 'POST') {
    const b = await readBody(req, 1e4), un = clean(b.username, 40).trim().toLowerCase(), key = phoneUser(un) || un;
    const ip = clientIp(req), fi = fails['ip:' + ip] || { n: 0, t: 0 }, fu = fails['u:' + key] || { n: 0, t: 0 }, now = Date.now();
    if ((fi.n >= 8 && now - fi.t < 6e4) || (fu.n >= 8 && now - fu.t < 3e5)) return send(res, 429, { error: 'Too many tries. Wait a few minutes.' });
    const us = DB.users.find(x => x.username === key);
    if (!us || hash(b.password, us.salt) !== us.hash) { fails['ip:' + ip] = { n: fi.n + 1, t: now }; fails['u:' + key] = { n: fu.n + 1, t: now }; return send(res, 401, { error: 'Wrong username or password' }); }
    if (us.locked) return send(res, 403, { error: 'This account is switched off. Ask the Patron or the site owner for help.' });
    delete fails['ip:' + ip]; delete fails['u:' + key]; const tok = uid(16); DB.sessions[tok] = { uid: us.id, exp: Date.now() + 7 * DAY }; save();
    return send(res, 200, { token: tok, user: pubUser(us) });
  }
  if (p === '/api/public' && M === 'GET') {
    const t = hostTeam(req, q), S = DB.settings;
    return send(res, 200, { team: { id: t.id, name: t.name, short: t.short, est: t.est, motto: t.motto, primary: t.primary, crest: t.crest },
      settings: { jerseyPrice: S.jerseyPrice, shirtShare: S.share.shirt, fanDiscount: S.fanDiscount },
      products: shopFor(t), matches: DB.matches.filter(m => m.team === t.id && shown(m)).sort((a, b) => a.date < b.date ? -1 : 1),
      posts: DB.posts.filter(x => x.team === t.id && shown(x)).sort((a, b) => a.at < b.at ? 1 : -1).slice(0, 30), gallery: DB.gallery.filter(g => g.team === t.id && shown(g)).slice(-24).reverse(),
      people: DB.people.filter(x => x.team === t.id && shown(x)).sort(peopleOrder), info: clubInfo(t), google: GOOGLE_ID || '',
      play: /^(on|yes|1|true)$/i.test(process.env.PLAY_LISTED || '') ? 'https://play.google.com/store/apps/details?id=' + ANDROID_PACKAGE : '', apk: apkInfo() });
  }
  if (p === '/api/orders' && M === 'POST') {
    if (limited('order:' + clientIp(req), 20, 36e5)) return send(res, 429, { error: 'Too many orders from this connection. Try again later.' });
    const b = await readBody(req, 5e5), t = teamBy(clean(b.team, 30)); if (!t || !t.active) return send(res, 400, { error: 'unknown team' });
    const o = addOrder(DB, t.id, Array.isArray(b.items) ? b.items : [], clean(b.name, 60), clean(b.phone, 20), !!b.fan); if (!o) return send(res, 400, { error: 'empty order' });
    save(); return send(res, 200, { id: o.id, total: o.total });
  }
  /* Join, training, sponsor and support forms on the site. Saved for the club's admins under Requests. */
  if (p === '/api/requests' && M === 'POST') {
    if (limited('req:' + clientIp(req), 10, 36e5)) return send(res, 429, { error: 'Too many requests from this connection. Try again later.' });
    const b = await readBody(req, 2e4), t = teamBy(clean(b.team, 30)); if (!t || !t.active) return send(res, 400, { error: 'unknown team' });
    const kind = ['academy', 'join', 'session', 'sponsor', 'support'].includes(b.kind) ? b.kind : null, name = clean(b.name, 60).trim(), phone = clean(b.phone, 20).trim();
    if (!kind || !name || normPh(phone).length < 9) return send(res, 400, { error: 'Please add your name and a valid phone number.' });
    const details = {}; if (b.details && typeof b.details === 'object') Object.keys(b.details).slice(0, 8).forEach(k => { details[clean(k, 30)] = clean(b.details[k], 300); });
    if (DB.requests.length >= 5000) DB.requests.shift();
    const r = { id: 'REQ-' + uid(3).toUpperCase(), team: t.id, kind, name, phone, details, status: 'new', at: new Date().toISOString() };
    DB.requests.push(r); save(); return send(res, 200, { id: r.id });
  }
  /* Fan card: joining is open, but changing or loading an existing card needs the fan's sign-in token (from the SMS code). */
  if (p === '/api/fans' && M === 'POST') {
    const b = await readBody(req, 2e4), me = fanOf(req);
    let f = me;
    if (!f) {
      const t = teamBy(clean(b.team, 30)); if (!t) return send(res, 400, { error: 'unknown team' });
      const ph = normPh(b.phone); if (ph.length < 9) return send(res, 400, { error: 'bad phone' });
      if (DB.fans.some(x => x.team === t.id && normPh(x.phone) === ph)) return send(res, 401, { error: 'This number already has a fan card. Sign in with the code we text you.', signIn: true });
      if (limited('fan:' + clientIp(req), 10, 36e5)) return send(res, 429, { error: 'Too many sign-ups from this connection. Try again later.' });
      f = { id: uid(4), team: t.id, phone: clean(b.phone, 20), at: new Date().toISOString() }; DB.fans.push(f);
    }
    /* Game texts need a number confirmed by code, so only a signed-in fan can switch them on. */
    if (b.name != null) f.name = clean(b.name, 60); if (b.sms != null && me) setSms(f, !!b.sms && hasPhone(f));
    if (b.data && typeof b.data === 'object') { const d = Object.assign({}, b.data); delete d.phone; delete d.token; if (JSON.stringify(d).length < 6000) f.blob = d; }
    save(); return send(res, 200, { ok: true });
  }
  if (p === '/api/fans/otp' && M === 'POST') {
    const b = await readBody(req, 1e4), t = teamBy(clean(b.team, 30)), ph = normPh(b.phone); if (!t || ph.length < 9) return send(res, 400, { error: 'Enter a valid Kenyan number.' });
    if (!SMS) return send(res, 200, { sms: false });
    if (limited('otpip:' + clientIp(req), 10, 36e5) || limited('otpph:' + t.id + ':' + ph, 3, 9e5)) return send(res, 429, { error: 'Too many codes requested. Wait 15 minutes and try again.' });
    if (VERIFY_SID) {
      try { await twilioVerify('Verifications', { To: e164(ph), Channel: 'sms' }); OTP[t.id + ':' + ph] = { verify: true, exp: Date.now() + OTP_MIN * 6e4, tries: 0 }; return send(res, 200, { sent: true, minutes: OTP_MIN }); }
      catch (e) { console.error(new Date().toISOString(), 'SMS failed', e.message); return send(res, 502, { error: 'We could not send the text just now. Please try again in a few minutes.' }); }
    }
    const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0'), salt = uid(8);
    OTP[t.id + ':' + ph] = { hash: hash(code, salt), salt, exp: Date.now() + OTP_MIN * 6e4, tries: 0 };
    try { await sendSms(e164(ph), t.name + ': your sign-in code is ' + code + '. It expires in ' + OTP_MIN + ' minutes. Do not share it.'); }
    catch (e) { delete OTP[t.id + ':' + ph]; console.error(new Date().toISOString(), 'SMS failed', e.message); return send(res, 502, { error: 'We could not send the text just now. Please try again in a few minutes.' }); }
    return send(res, 200, { sent: true, minutes: OTP_MIN });
  }
  if (p === '/api/fans/verify' && M === 'POST') {
    const b = await readBody(req, 1e4), t = teamBy(clean(b.team, 30)), ph = normPh(b.phone), k = (t && t.id) + ':' + ph, o = OTP[k], code = String(b.code || '').replace(/\D/g, '');
    if (!t || ph.length < 9) return send(res, 400, { error: 'bad request' });
    if (!o || o.exp < Date.now()) { delete OTP[k]; return send(res, 400, { error: 'That code has expired. Ask for a new one.' }); }
    if (++o.tries > 5) { delete OTP[k]; return send(res, 429, { error: 'Too many wrong codes. Ask for a new one.' }); }
    if (code.length < 4 || code.length > 10) return send(res, 400, { error: 'That code is not right. Check the text and try again.' });
    if (o.verify) {
      let ok = false;
      try { const j = await twilioVerify('VerificationCheck', { To: e164(ph), Code: code }); ok = j.status === 'approved'; }
      catch (e) { if (e.status === 404) { delete OTP[k]; return send(res, 400, { error: 'That code has expired. Ask for a new one.' }); } console.error(new Date().toISOString(), 'Verify check failed', e.message); return send(res, 502, { error: 'We could not check the code just now. Please try again.' }); }
      if (!ok) return send(res, 400, { error: 'That code is not right. Check the text and try again.' });
    } else if (code.length !== 6 || hash(code, o.salt) !== o.hash) return send(res, 400, { error: 'That code is not right. Check the text and try again.' });
    delete OTP[k];
    let f = DB.fans.find(x => x.team === t.id && normPh(x.phone) === ph), isNew = false; const me = fanOf(req);
    /* A fan who joined with Google and now confirms a number: add the number to that card, or, if the number already
       has its own card, keep that card and move the Google sign-in onto it. */
    if (me && me.team === t.id && !hasPhone(me)) {
      if (!f) { me.phone = '0' + ph; f = me; }
      else if (f !== me) { if (!f.google && me.google) { f.google = me.google; f.email = f.email || me.email; } if (!f.name && me.name) f.name = me.name; if (!f.blob && me.blob) f.blob = me.blob;
        DB.fans = DB.fans.filter(x => x !== me); Object.keys(DB.fanSessions).forEach(s => { if (DB.fanSessions[s].fid === me.id) delete DB.fanSessions[s]; }); }
    }
    if (!f) { f = { id: uid(4), team: t.id, phone: '0' + ph, at: new Date().toISOString() }; DB.fans.push(f); isNew = true; }
    if (b.sms === true) setSms(f, true);
    f.verified = new Date().toISOString();
    const tok = uid(16); DB.fanSessions[tok] = { fid: f.id, exp: Date.now() + 90 * DAY }; save();
    return send(res, 200, { token: tok, isNew, fan: isNew ? null : fanView(f) });
  }
  if (p === '/api/fans/google' && M === 'POST') {
    if (!GOOGLE_ID) return send(res, 404, { error: 'Google sign-in is not set up yet.' });
    const b = await readBody(req, 1e4), t = teamBy(clean(b.team, 30)), cred = String(b.credential || '');
    if (!t || cred.length > 4096 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(cred)) return send(res, 400, { error: 'bad request' });
    if (limited('gip:' + clientIp(req), 30, 36e5)) return send(res, 429, { error: 'Too many sign-ins from this connection. Try again later.' });
    let g; try { g = await googleCheck(cred); } catch (e) { console.error(new Date().toISOString(), 'Google check failed', e.message); return send(res, 502, { error: 'We could not reach Google just now. Please try again.' }); }
    if (!g) return send(res, 401, { error: 'Google could not confirm that sign-in. Please try again.' });
    const me = fanOf(req); let f = DB.fans.find(x => x.team === t.id && x.google === g.sub), isNew = false;
    if (!f && me && me.team === t.id && !me.google) { me.google = g.sub; f = me; } /* a signed-in fan adds Google to their card */
    if (!f) { f = { id: uid(4), team: t.id, phone: '', google: g.sub, at: new Date().toISOString() }; DB.fans.push(f); isNew = true; }
    if (g.email) f.email = g.email; if (!f.name && g.name) f.name = g.name;
    const tok = uid(16); DB.fanSessions[tok] = { fid: f.id, exp: Date.now() + 90 * DAY }; save();
    return send(res, 200, { token: tok, isNew, name: f.name || '', email: f.email || '', fan: isNew ? null : fanView(f) });
  }
  if (p === '/api/fans/lookup' && M === 'POST') {
    const f = fanOf(req); if (!f) return send(res, 401, { error: 'Sign in again.' });
    return send(res, 200, { found: true, fan: fanView(f) });
  }
  /* A fan can delete their own card (Google Play asks every app with accounts to offer this). Orders stay as club records. */
  if (p === '/api/fans/delete' && M === 'POST') {
    const f = fanOf(req); if (!f) return send(res, 401, { error: 'Sign in again.' });
    DB.fans = DB.fans.filter(x => x !== f); Object.keys(DB.fanSessions).forEach(k => { if (DB.fanSessions[k].fid === f.id) delete DB.fanSessions[k]; });
    save(); return send(res, 200, { ok: true });
  }
  if (p === '/api/fans/logout' && M === 'POST') { const t = String(req.headers['x-fan-token'] || ''); if (DB.fanSessions[t]) { delete DB.fanSessions[t]; save(); } return send(res, 200, { ok: true }); }
  let im;
  if ((im = /^\/api\/invite\/(\w{20,64})$/.exec(p))) {
    const us = DB.users.find(x => x.invite && x.invite.token === im[1]);
    if (!us || us.invite.exp < Date.now()) return send(res, 404, { error: 'This sign-up link has expired or was already used. Ask the Patron for a new one.' });
    const t = teamBy(us.team) || {};
    if (M === 'GET') return send(res, 200, { name: us.name, username: us.username, team: t.name || us.team, defaultPassword: DEFAULT_PW });
    if (M === 'POST') {
      const b = await readBody(req, 1e4), pw = String(b.password == null ? '' : b.password), bad = pwProblem(pw);
      if (bad) return send(res, 400, { error: bad });
      if (b.name) us.name = clean(b.name, 60).trim() || us.name;
      us.salt = uid(8); us.hash = hash(pw, us.salt); delete us.invite; delete us.mustChange; us.joined = new Date().toISOString();
      const tok = uid(16); DB.sessions[tok] = { uid: us.id, exp: Date.now() + 7 * DAY }; save();
      return send(res, 200, { token: tok, user: pubUser(us) });
    }
  }
  const me = userOf(req); if (!me) return send(res, 401, { error: 'login required' });
  if (p === '/api/me') return send(res, 200, pubUser(me));
  if (p === '/api/password' && M === 'POST') {
    const b = await readBody(req, 1e4), pw = String(b.password == null ? '' : b.password), bad = pwProblem(pw);
    if (bad) return send(res, 400, { error: bad });
    if (!me.mustChange && hash(b.current, me.salt) !== me.hash) return send(res, 400, { error: 'Your current password is wrong.' });
    me.salt = uid(8); me.hash = hash(pw, me.salt); delete me.mustChange; if (me.invite) delete me.invite; if (!me.joined) me.joined = new Date().toISOString(); save();
    return send(res, 200, { ok: true, user: pubUser(me) });
  }
  if (p === '/api/logout' && M === 'POST') { const m = /^Bearer (\w+)$/.exec(req.headers.authorization); delete DB.sessions[m[1]]; save(); return send(res, 200, { ok: true }); }
  if (me.mustChange && p !== '/api/logout') return send(res, 403, { error: 'Set your own password first.', mustChange: true });
  if (p === '/api/upload' && M === 'POST') { const b = await readBody(req); return send(res, 200, { url: saveImage(b.data) }); }

  /* super-only */
  if (p.startsWith('/api/super/')) {
    if (me.role !== 'super') return send(res, 403, { error: 'super admin only' });
    if (p === '/api/super/overview') {
      const rows = DB.teams.map(t => Object.assign({ id: t.id, name: t.name, active: t.active }, summary(t.id)));
      const prod = {}; DB.orders.filter(o => o.status !== 'cancelled').forEach(o => o.items.forEach(i => { const k = i.kind === 'shirt' ? 'Club jersey' : i.title; prod[k] = (prod[k] || 0) + 1; }));
      const os = DB.orders.filter(o => o.status !== 'cancelled');
      return send(res, 200, { teams: rows, totals: { orders: os.length, sales: os.reduce((a, o) => a + o.total, 0), platform: os.reduce((a, o) => a + o.platform, 0), toTeams: os.reduce((a, o) => a + o.club, 0), paid: DB.payouts.reduce((a, o) => a + o.amount, 0), fans: DB.fans.length, newOrders: DB.orders.filter(o => o.status === 'new').length }, top: Object.entries(prod).sort((a, b) => b[1] - a[1]).slice(0, 6), settings: DB.settings });
    }
    if (p === '/api/super/teams' && M === 'GET') return send(res, 200, DB.teams.map(t => Object.assign({}, t, { admins: DB.users.filter(u => u.team === t.id).map(u => u.username) })));
    if (p === '/api/super/teams' && M === 'POST') {
      const b = await readBody(req, 1e5), id = clean(b.id, 24).toLowerCase().replace(/[^a-z0-9]/g, ''); if (!id || teamBy(id)) return send(res, 400, { error: 'Pick a unique team id (letters/numbers)' });
      const un = clean(b.adminUser, 30).toLowerCase().replace(/[^a-z0-9]/g, ''), pw = clean(b.adminPass, 60); if (!un || pw.length < 6 || DB.users.some(x => x.username === un)) return send(res, 400, { error: 'Admin username must be unique and password 6+ chars' });
      DB.teams.push({ id, name: clean(b.name, 60), short: clean(b.short, 3).toUpperCase(), est: num(b.est, 2020), motto: clean(b.motto, 80), primary: /^#[0-9a-f]{6}$/i.test(b.primary) ? b.primary : '#1fa463', crest: null, host: clean(b.host, 80).toLowerCase(), active: true });
      DB.users.push(mkUser(un, pw, 'admin', id, clean(b.name, 60) + ' admin')); save(); return send(res, 200, { ok: true });
    }
    let m;
    if ((m = /^\/api\/super\/teams\/(\w+)$/.exec(p)) && M === 'PUT') {
      const t = teamBy(m[1]); if (!t) return send(res, 404, {}); const b = await readBody(req, 1e5);
      if ('active' in b) t.active = !!b.active; if (b.name) t.name = clean(b.name, 60); if (b.primary && /^#[0-9a-f]{6}$/i.test(b.primary)) t.primary = b.primary; if ('host' in b) t.host = clean(b.host, 80).toLowerCase(); if (b.crest) t.crest = clean(b.crest, 200);
      if (b.newPass) { if (String(b.newPass).length < 6) return send(res, 400, { error: 'Password 6+ chars' }); const us = DB.users.find(x => x.team === t.id && x.role === 'admin'); if (us) { us.salt = uid(8); us.hash = hash(b.newPass, us.salt); } }
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/super/settings' && M === 'PUT') {
      const b = await readBody(req, 1e4), S = DB.settings;
      if (b.jerseyPrice != null) S.jerseyPrice = Math.max(100, Math.round(num(b.jerseyPrice, S.jerseyPrice)));
      if (b.share) ['shirt', 'merch', 'ticket'].forEach(k => { if (b.share[k] != null) S.share[k] = Math.min(100, Math.max(0, Math.round(num(b.share[k], S.share[k])))); });
      if (b.fanDiscount != null) S.fanDiscount = Math.min(50, Math.max(0, Math.round(num(b.fanDiscount, 10)))); save(); return send(res, 200, S);
    }
    if (p === '/api/super/products' && M === 'GET') return send(res, 200, DB.products);
    if (p === '/api/super/products' && M === 'POST') { const b = await readBody(req, 1e5); const it = { id: 'm' + uid(3), title: clean(b.title, 60), price: Math.max(0, Math.round(num(b.price))), art: ['scarf', 'cap', 'shirt', 'bottle', 'ball', 'bag'].includes(b.art) ? b.art : 'shirt', active: true }; if (!it.title || !it.price) return send(res, 400, { error: 'Title and price needed' }); DB.products.push(it); save(); return send(res, 200, it); }
    if ((m = /^\/api\/super\/products\/(\w+)$/.exec(p))) {
      const it = DB.products.find(x => x.id === m[1]); if (!it) return send(res, 404, {});
      if (M === 'DELETE') { DB.products.splice(DB.products.indexOf(it), 1); save(); return send(res, 200, {}); }
      const b = await readBody(req, 1e5); if (b.title) it.title = clean(b.title, 60); if (b.price != null) it.price = Math.max(0, Math.round(num(b.price))); if ('active' in b) it.active = !!b.active; save(); return send(res, 200, it);
    }
    if (p === '/api/super/orders') return send(res, 200, DB.orders.slice().sort((a, b) => a.at < b.at ? 1 : -1).slice(0, 300));
    if ((m = /^\/api\/super\/orders\/([\w-]+)$/.exec(p)) && M === 'PUT') { const o = DB.orders.find(x => x.id === m[1]); if (!o) return send(res, 404, {}); const b = await readBody(req, 1e4); if (['new', 'paid', 'processed', 'shipped', 'cancelled'].includes(b.status)) { o.status = b.status; awardTickets(o); } save(); return send(res, 200, o); }
    /* SMS settings: the developer's own screen. Keys go in, never come back out in full. */
    if (p === '/api/super/sms' && M === 'GET') return send(res, 200, smsView());
    if (p === '/api/super/sms' && M === 'PUT') {
      const b = await readBody(req, 1e4);
      if (b.provider != null && !['', 'talksasa', 'africastalking'].includes(String(b.provider).toLowerCase())) return send(res, 400, { error: 'Pick Talk Sasa or Africa\'s Talking.' });
      if (b.gameTexts != null && !['', 'on', 'off'].includes(String(b.gameTexts))) return send(res, 400, { error: 'Game texts must be on or off.' });
      for (const k of SMS_FIELDS) {
        if (b[k] == null) continue; const v = String(b[k]).trim();
        if (/SENDER_ID$/.test(k) && v.length > 11) return send(res, 400, { error: 'A sender ID is at most 11 characters.' });
        if (v.length > 300 || /\s/.test(v) && SMS_SECRET.includes(k)) return send(res, 400, { error: 'That key does not look right. Paste it again without spaces.' });
      }
      for (const k of SMS_FIELDS) {
        if (b[k] == null) continue; const v = String(b[k]).trim();
        if (SMS_SECRET.includes(k) && !v) continue; /* an empty key box keeps the saved key */
        if (v) SMSC[k] = v; else delete SMSC[k];
      }
      (Array.isArray(b.clear) ? b.clear : []).forEach(k => { if (SMS_FIELDS.includes(k)) delete SMSC[k]; });
      if (b.provider != null) { const pv = String(b.provider).toLowerCase(); if (pv) SMSC.provider = pv; else delete SMSC.provider; }
      if (b.gameTexts != null) { const g = String(b.gameTexts); if (g) SMSC.gameTexts = g; else delete SMSC.gameTexts; }
      saveSmsc(); console.log('SMS settings changed in /admin by ' + me.username + '.'); gameLog(); return send(res, 200, smsView());
    }
    if (p === '/api/super/sms/test' && M === 'POST') {
      const b = await readBody(req, 1e4), ph = normPh(b.phone); if (!/^[17]\d{8}$/.test(ph)) return send(res, 400, { error: 'Enter a Kenyan mobile number, like 0712345678.' });
      const sender = gameSender(); if (!sender) return send(res, 400, { error: 'Pick a provider and save its key and sender ID first.' });
      try { await sendBroadcast(e164(ph), 'Test from ' + (teamBy(PATRON.team) || { name: 'the club' }).name + ': game texts work.', sender); return send(res, 200, { ok: true, provider: gameSms() }); }
      catch (e) { return send(res, 502, { error: String(e.message || e).slice(0, 200) }); }
    }
    if (p === '/api/super/payouts' && M === 'GET') return send(res, 200, DB.payouts.slice().reverse());
    if (p === '/api/super/payouts' && M === 'POST') { const b = await readBody(req, 1e4), t = teamBy(clean(b.team, 30)), a = Math.round(num(b.amount)); if (!t || a <= 0) return send(res, 400, { error: 'Pick a team and an amount' }); DB.payouts.push({ id: uid(3), team: t.id, amount: a, ref: clean(b.ref, 40), note: clean(b.note, 120), at: new Date().toISOString() }); save(); return send(res, 200, { ok: true }); }
    return send(res, 404, { error: 'not found' });
  }

  /* team admin (super may act on any team via ?team=) */
  const team = me.role === 'super' ? clean(q.team, 30) : me.team; if (!team || !teamBy(team)) return send(res, 400, { error: 'team required' });
  const mine = (arr) => arr.filter(x => x.team === team);
  if (p.startsWith('/api/patron/')) {
    if (me.role !== 'patron' && me.role !== 'super') return send(res, 403, { error: 'Only the Patron can manage admins' });
    const admins = () => DB.users.filter(x => x.team === team && x.role === 'admin');
    const host = String(req.headers.host || '').split(':')[0].toLowerCase(), t = teamBy(team);
    const origin = (/^(localhost|127\.)/.test(host) ? 'http://' : 'https://') + (req.headers.host || t.host);
    const view = (x) => ({ id: x.id, name: x.name, username: x.username, status: x.locked ? 'locked' : x.invite || x.mustChange ? 'invited' : 'active', link: x.invite && x.invite.exp > Date.now() ? origin + '/admin?invite=' + x.invite.token : null, joined: x.joined || null });
    const invite = (x) => { x.invite = { token: uid(16), exp: Date.now() + INVITE_DAYS * DAY }; };
    if (p === '/api/patron/admins' && M === 'GET') return send(res, 200, { max: MAX_ADMINS, defaultPassword: DEFAULT_PW, admins: admins().map(view) });
    if (p === '/api/patron/admins' && M === 'POST') {
      const b = await readBody(req, 1e4), un = phoneUser(b.phone), name = clean(b.name, 60).trim();
      if (!name) return send(res, 400, { error: 'Enter the admin\'s name.' });
      if (!un) return send(res, 400, { error: 'Enter a Kenyan phone number, like 0712345678.' });
      if (admins().length >= MAX_ADMINS) return send(res, 400, { error: 'You already have ' + MAX_ADMINS + ' admins. Remove one to add another.' });
      if (DB.users.some(x => x.username === un)) return send(res, 400, { error: 'That phone number already has an account.' });
      const x = mkUser(un, DEFAULT_PW, 'admin', team, name); x.mustChange = true; x.addedBy = me.id; x.added = new Date().toISOString(); invite(x);
      DB.users.push(x); save(); return send(res, 200, view(x));
    }
    let am;
    if ((am = /^\/api\/patron\/admins\/(\w+)(?:\/(link|reset))?$/.exec(p))) {
      const x = admins().find(a => a.id === am[1]); if (!x) return send(res, 404, { error: 'Admin not found' });
      if (M === 'DELETE' && !am[2]) { DB.users.splice(DB.users.indexOf(x), 1); Object.keys(DB.sessions).forEach(k => { if (DB.sessions[k].uid === x.id) delete DB.sessions[k]; }); save(); return send(res, 200, { ok: true }); }
      if (M === 'POST' && am[2] === 'link') { invite(x); save(); return send(res, 200, view(x)); }
      if (M === 'POST' && am[2] === 'reset') { x.salt = uid(8); x.hash = hash(DEFAULT_PW, x.salt); x.mustChange = true; delete x.locked; invite(x); Object.keys(DB.sessions).forEach(k => { if (DB.sessions[k].uid === x.id) delete DB.sessions[k]; }); save(); return send(res, 200, view(x)); }
    }
    return send(res, 404, { error: 'not found' });
  }
  if (p === '/api/admin/summary') return send(res, 200, Object.assign(summary(team), { settings: { share: DB.settings.share, jerseyPrice: DB.settings.jerseyPrice }, payouts: DB.payouts.filter(x => x.team === team).reverse(), team: teamBy(team) }));
  let om;
  if ((om = /^\/api\/admin\/orders\/([\w-]+)$/.exec(p)) && M === 'PUT') { const o = DB.orders.find(x => x.id === om[1] && x.team === team); if (!o) return send(res, 404, { error: 'not found' }); const b = await readBody(req, 1e4); if (['new', 'paid', 'cancelled'].includes(b.status) && !['processed', 'shipped'].includes(o.status)) { o.status = b.status; awardTickets(o); save(); } return send(res, 200, o); }
  if (p === '/api/admin/texts') return send(res, 200, gameStatus(teamBy(team)));
  if (p === '/api/admin/orders') return send(res, 200, mine(DB.orders).sort((a, b) => a.at < b.at ? 1 : -1).slice(0, 200));
  if (p === '/api/admin/requests' && M === 'GET') return send(res, 200, mine(DB.requests).slice().reverse().slice(0, 300));
  let rq;
  if ((rq = /^\/api\/admin\/requests\/([\w-]+)$/.exec(p)) && M === 'PUT') { const r = DB.requests.find(x => x.id === rq[1] && x.team === team); if (!r) return send(res, 404, { error: 'not found' }); const b = await readBody(req, 1e4); if (['new', 'contacted', 'done'].includes(b.status)) r.status = b.status; save(); return send(res, 200, r); }
  if (p === '/api/admin/fans') return send(res, 200, mine(DB.fans).slice().reverse().slice(0, 200).map(f => ({ id: f.id, name: f.name || 'Fan', phone: f.phone || '', email: f.email || '', google: !!f.google, sms: !!(f.sms && f.smsAt), attended: f.attended || 0, at: f.at, points: f.blob ? f.blob.points : 0, owns: !!(f.blob && f.blob.owns) })));
  if (p === '/api/admin/club' && M === 'GET') return send(res, 200, clubInfo(teamBy(team)));
  if (p === '/api/admin/club' && M === 'PUT') {
    const t = teamBy(team), b = await readBody(req, 2e4), i = clubInfo(t);
    if ('whatsapp' in b) { const w = clean(b.whatsapp, 200).trim(); if (w && !WA_OK.test(w)) return send(res, 400, { error: 'Paste the WhatsApp group invite link, like https://chat.whatsapp.com/... (or a https://wa.me/254... link).' }); i.whatsapp = w; }
    if ('phone' in b) { const ph = clean(b.phone, 20).trim(); if (ph && normPh(ph).length < 9) return send(res, 400, { error: 'Enter a valid phone number, like 0712345678.' }); i.phone = ph; }
    if ('about' in b) i.about = clean(b.about, 3000);
    if (b.academy && typeof b.academy === 'object') ['ages', 'days', 'venue', 'about'].forEach(k => { if (k in b.academy) i.academy[k] = clean(b.academy[k], k === 'about' ? 1500 : 120); });
    t.info = i; save(); return send(res, 200, i);
  }
  /* "On the site": every item of this club, sample ones marked, with a show/hide switch. Nothing is deleted. */
  if (p === '/api/admin/content' && M === 'GET') {
    const row = (kind, x, label, when) => ({ kind, id: x.id, label, when: when || '', img: x.img || x.url || (x.photos && x.photos[0]) || '', sample: isSample(kind, x), shown: kind === 'products' ? !(x.hiddenFor || []).includes(team) : !x.hidden });
    const t = teamBy(team), out = [];
    mine(DB.posts).forEach(x => out.push(row('posts', x, x.title || 'News post', x.at)));
    mine(DB.matches).forEach(x => out.push(row('matches', x, (x.squad ? x.squad + ' v ' : 'v ') + x.opp + (x.status === 'result' ? ' (' + x.sf + '-' + x.sa + ')' : ' (fixture)'), x.date)));
    mine(DB.gallery).forEach(x => out.push(row('gallery', x, x.caption || 'Photo', x.at)));
    mine(DB.people).forEach(x => out.push(row('people', x, x.name + (x.role ? ', ' + x.role : ''), '')));
    DB.products.filter(x => x.active).forEach(x => out.push(Object.assign(row('products', x, x.title + ' (KSh ' + x.price + ')', ''), { img: '' })));
    return send(res, 200, { team: t.name, items: out });
  }
  if (p === '/api/admin/content' && M === 'PUT') {
    const b = await readBody(req, 1e5), list = Array.isArray(b.items) ? b.items.slice(0, 500) : [];
    const pools = { posts: DB.posts, matches: DB.matches, gallery: DB.gallery, people: DB.people };
    let n = 0;
    for (const it of list) {
      const show = !!it.shown;
      if (it.kind === 'products') {
        const x = DB.products.find(y => y.id === it.id); if (!x) continue;
        const h = (x.hiddenFor || []).filter(id => id !== team); if (!show) h.push(team);
        if (h.length) x.hiddenFor = h; else delete x.hiddenFor; n++; continue;
      }
      const pool = pools[it.kind], x = pool && pool.find(y => y.id === it.id && y.team === team); if (!x) continue;
      if (show) delete x.hidden; else x.hidden = true; n++;
    }
    if (n) save(); return send(res, 200, { changed: n });
  }
  const coll = { matches: DB.matches, posts: DB.posts, gallery: DB.gallery, people: DB.people };
  let m = /^\/api\/admin\/(matches|posts|gallery|people)(?:\/(\w+))?(?:\/(rematch))?$/.exec(p);
  if (m) {
    const arr = coll[m[1]], kind = m[1];
    if (M === 'GET' && !m[2]) return send(res, 200, mine(arr).slice().sort((a, b) => (b.date || b.at || '') > (a.date || a.at || '') ? 1 : -1));
    if (M === 'POST' && !m[2]) { const b = await readBody(req, 2e5), it = { id: uid(3), team }; fill(kind, it, b); if (kind === 'people' && !it.name) return send(res, 400, { error: 'Enter a name.' }); if (kind === 'matches' && !it.status) it.status = 'fixture'; if (kind === 'posts') it.at = new Date().toISOString(); arr.push(it); save(); return send(res, 200, it); }
    const it = arr.find(x => x.id === m[2] && x.team === team); if (!it) return send(res, 404, { error: 'not found' });
    if (M === 'DELETE') { arr.splice(arr.indexOf(it), 1); save(); return send(res, 200, {}); }
    if (M === 'PUT') { const b = await readBody(req, 2e5); fill(kind, it, b); save(); return send(res, 200, it); }
    if (M === 'POST' && m[3] === 'rematch') { const b = await readBody(req, 1e4), d = new Date(b.date); if (isNaN(d)) return send(res, 400, { error: 'Pick a date and time' }); const n = { id: uid(3), team, status: 'fixture', squad: it.squad, opp: it.opp, date: d.toISOString(), home: !it.home, comp: it.comp, price: it.price, rematchOf: it.id }; arr.push(n); save(); return send(res, 200, n); }
  }
  return send(res, 404, { error: 'not found' });
}
function fill(kind, it, b) {
  if (kind === 'matches') {
    ['squad', 'opp', 'comp', 'scorers', 'motm', 'motmWhy'].forEach(k => { if (k in b) it[k] = clean(b[k], k === 'scorers' ? 160 : 80); }); if ('report' in b) it.report = clean(b.report, 3000);
    if (b.date) { const d = new Date(b.date); if (!isNaN(d)) it.date = d.toISOString(); } if ('home' in b) it.home = !!b.home; if ('price' in b) it.price = Math.max(0, Math.min(1000, Math.round(num(b.price, 100))));
    if (b.status === 'fixture' || b.status === 'result') it.status = b.status;
    if (it.status === 'result') { if ('sf' in b) it.sf = Math.max(0, Math.round(num(b.sf))); if ('sa' in b) it.sa = Math.max(0, Math.round(num(b.sa))); if ('att' in b) it.att = Math.max(0, Math.round(num(b.att))); }
    if (Array.isArray(b.photos)) it.photos = b.photos.filter(x => /^(uploads|img)\/[\w.\-]+$/.test(x)).slice(0, 8);
  } else if (kind === 'posts') { ['cat', 'title'].forEach(k => { if (k in b) it[k] = clean(b[k], 120); }); if ('body' in b) it.body = clean(b.body, 6000); if ('img' in b) it.img = /^(uploads|img)\/[\w.\-]+$/.test(b.img) ? b.img : null; }
  else if (kind === 'people') {
    if (GROUPS.includes(b.group)) it.group = b.group; else if (!it.group) it.group = 'player';
    ['name', 'role', 'squad', 'position', 'tier'].forEach(k => { if (k in b) it[k] = clean(b[k], 60).trim(); });
    if ('bio' in b) it.bio = clean(b.bio, 1500);
    if ('number' in b) { const n = Math.round(num(b.number, 0)); it.number = n > 0 && n < 100 ? n : null; }
    if ('order' in b) it.order = Math.round(num(b.order, 0));
    if ('img' in b) it.img = /^(uploads|img)\/[\w.\-]+$/.test(b.img || '') ? b.img : null;
    if ('link' in b) { const l = clean(b.link, 200).trim(); it.link = /^https:\/\/[\w.-]+\.[a-z]{2,}(\/[^\s<>"']*)?$/i.test(l) ? l : null; }
  }
  else { if (/^(uploads|img)\/[\w.\-]+$/.test(b.url || '')) it.url = b.url; if ('caption' in b) it.caption = clean(b.caption, 80); }
}

/* ---------- Game texts: before every home or away game, a ticket link to fans who opted in ---------- */
/* Off unless GAME_TEXTS=on (FRIDAY_TEXTS=on, the older name, still works). Sign-in codes keep using SMS_PROVIDER;
   game texts can use another provider with GAME_SMS_PROVIDER, for example Africa's Talking for cheap Kenyan bulk SMS
   while codes stay on Twilio Verify.
     talksasa: TALKSASA_API_TOKEN and TALKSASA_SENDER_ID (the sender name Talk Sasa approved, e.g. MATHAITHI).
       TALKSASA_URL can point at another Talk Sasa address if the dashboard shows one; the default is their v3 send address.
     africastalking: AT_USERNAME, AT_API_KEY and AT_SENDER_ID (a sender name registered with Safaricom and Airtel).
     twilio: GAME_FROM (or FRIDAY_FROM) = a sender name registered for Kenya, or GAME_MESSAGING_SERVICE_SID.
     log: prints the texts to the server log, for testing.
   Each fixture gets one text, GAME_TEXT_HOURS (default 48) before kick-off, sent between 8:00 and 20:00 Nairobi time.
   A game added later than that still gets its text, as long as kick-off is more than an hour away.
   GAME_MAX (default 300) caps how many fans one game's text goes to, to protect the credit. */
const env = (k, d) => process.env[k] != null && process.env[k] !== '' ? process.env[k] : d;
const ENV_GAME_ON = /^on$/i.test(env('GAME_TEXTS', env('FRIDAY_TEXTS', ''))), ENV_GAME_SMS = env('GAME_SMS_PROVIDER', SMS).toLowerCase();
/* The developer can set the game-text provider and its keys in /admin (super console, SMS tab). Those settings live in
   data/sms.json (readable by the server's user only, never in db.json or its backups) and win over .env.
   Keys are never sent back to the browser in full: only whether they are set and their last 4 characters. */
const SMSF = path.join(DATA, 'sms.json'), SMS_FIELDS = ['TALKSASA_API_TOKEN', 'TALKSASA_SENDER_ID', 'AT_USERNAME', 'AT_API_KEY', 'AT_SENDER_ID'], SMS_SECRET = ['TALKSASA_API_TOKEN', 'AT_API_KEY'];
let SMSC = {}; try { SMSC = JSON.parse(fs.readFileSync(SMSF, 'utf8')) || {}; } catch (e) { /* none saved yet */ }
function saveSmsc() { const t = SMSF + '.tmp'; fs.writeFileSync(t, JSON.stringify(SMSC), { mode: 0o600 }); fs.renameSync(t, SMSF); try { fs.chmodSync(SMSF, 0o600); } catch (e) { /* fine */ } }
const cfg = (k) => SMSC[k] != null && SMSC[k] !== '' ? String(SMSC[k]) : (process.env[k] || '');
const gameOn = () => SMSC.gameTexts === 'on' ? true : SMSC.gameTexts === 'off' ? false : ENV_GAME_ON;
const gameSms = () => String(SMSC.provider || ENV_GAME_SMS || '').toLowerCase();
const GAME_HOURS = +env('GAME_TEXT_HOURS', 48) || 48, GAME_MAX = +env('GAME_MAX', env('FRIDAY_MAX', 300)) || 300;
const nairobi = (d) => new Date((d || new Date()).getTime() + 3 * 36e5); /* UTC+3, no daylight saving */
function gameSender() {
  const GAME_SMS = gameSms();
  if (GAME_SMS === 'talksasa') return cfg('TALKSASA_API_TOKEN') && cfg('TALKSASA_SENDER_ID') ? { ts: true } : null;
  if (GAME_SMS === 'africastalking') return cfg('AT_USERNAME') && cfg('AT_API_KEY') ? { at: true } : null;
  if (GAME_SMS === 'twilio') { const svc = env('GAME_MESSAGING_SERVICE_SID', env('FRIDAY_MESSAGING_SERVICE_SID', '')), from = env('GAME_FROM', env('FRIDAY_FROM', '')); return svc ? { svc } : from ? { from } : null; }
  if (GAME_SMS === 'log') return { log: true };
  return null;
}
const optedIn = team => DB.fans.filter(f => f.team === team.id && f.sms && f.smsAt && hasPhone(f));
function nextGame(team, from) { const t0 = (from || new Date()).getTime(); return DB.matches.filter(m => m.team === team.id && shown(m) && m.status === 'fixture' && new Date(m.date).getTime() > t0).sort((a, b) => a.date < b.date ? -1 : 1)[0] || null; }
function gameText(team, m) {
  const d = nairobi(new Date(m.date)), day = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }), time = d.toISOString().slice(11, 16);
  const vs = m.home ? team.short + ' v ' + m.opp : m.opp + ' v ' + team.short;
  /* Kept to one SMS (160 characters) where it can be, since each part is charged. */
  return vs + ', ' + day + ' ' + time + (m.home ? ' (home)' : ' (away)') + '. Support ' + team.name + ', get a ticket & earn points: ' + team.host + '/t Stop: ' + team.host + '/stop';
}
function gameDue(m, now) {
  const k = new Date(m.date).getTime(), t = now.getTime(), h = nairobi(now).getUTCHours();
  return m.status === 'fixture' && !m.hidden && !m.texted && k - t > 36e5 && k - t <= GAME_HOURS * 36e5 && h >= 8 && h < 20;
}
function gameStatus(team) {
  const m = nextGame(team, new Date()), sendAt = m ? new Date(Math.max(Date.now(), new Date(m.date).getTime() - GAME_HOURS * 36e5)) : null;
  const last = DB.matches.filter(x => x.team === team.id && x.texted).sort((a, b) => a.texted.at < b.texted.at ? 1 : -1)[0];
  return { on: gameOn(), sender: !!gameSender(), provider: gameSms() || null, optedIn: optedIn(team).length, hours: GAME_HOURS, max: GAME_MAX,
    last: last ? { opp: last.opp, date: last.date, at: last.texted.at, sent: last.texted.sent, failed: last.texted.failed } : null,
    next: m ? { opp: m.opp, date: m.date, text: gameText(team, m), sendAt: m.texted ? null : sendAt.toISOString(), sent: !!m.texted } : null };
}
let gameBusy = false;
async function gameTick() {
  if (!gameOn() || gameBusy) return; const sender = gameSender(); if (!sender) return;
  gameBusy = true;
  try {
    const now = new Date();
    for (const team of DB.teams.filter(t => t.active)) {
      for (const m of DB.matches.filter(x => x.team === team.id && gameDue(x, now))) {
        const text = gameText(team, m), fans = optedIn(team).slice(0, GAME_MAX);
        m.texted = { at: new Date().toISOString(), sent: 0, failed: 0 }; save();
        for (const f of fans) {
          try { await sendBroadcast(e164(f.phone), text, sender); m.texted.sent++; } catch (e) { m.texted.failed++; console.error('Game text failed for one fan:', e.message); }
          await new Promise(r => setTimeout(r, 1100));
        }
        save(); console.log('Game texts for ' + team.name + ' v ' + m.opp + ': ' + m.texted.sent + ' sent, ' + m.texted.failed + ' failed.');
      }
    }
  } finally { gameBusy = false; }
}
/* Talk Sasa (Kenyan bulk SMS). It answers 200 even when it refuses a message, so only status "success" counts as sent. */
function smsView() {
  const f = {}; SMS_FIELDS.forEach(k => { const v = cfg(k), from = SMSC[k] ? 'admin' : process.env[k] ? 'server' : null;
    f[k] = SMS_SECRET.includes(k) ? { set: !!v, end: v ? v.slice(-4) : '', from } : { value: v, from }; });
  const team = teamBy(PATRON.team), st = team ? gameStatus(team) : null;
  return { provider: gameSms() || '', providerFrom: SMSC.provider ? 'admin' : ENV_GAME_SMS ? 'server' : null, gameTexts: gameOn() ? 'on' : 'off', gameTextsFrom: SMSC.gameTexts ? 'admin' : 'server', ready: !!gameSender(), fields: f, codes: SMS || 'log', status: st };
}
async function sendTalkSasa(to, text) {
  const url = process.env.TALKSASA_URL || 'https://bulksms.talksasa.com/api/v3/sms/send';
  const r = await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + cfg('TALKSASA_API_TOKEN'), 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ recipient: '254' + normPh(to), sender_id: cfg('TALKSASA_SENDER_ID'), type: 'plain', message: text }), signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.status !== 'success') throw new Error('Talk Sasa: ' + (j.message || j.status || r.status));
}
async function sendAT(to, text) {
  const body = new URLSearchParams({ username: cfg('AT_USERNAME'), to, message: text }); if (cfg('AT_SENDER_ID')) body.set('from', cfg('AT_SENDER_ID'));
  const host = cfg('AT_USERNAME') === 'sandbox' ? 'api.sandbox.africastalking.com' : 'api.africastalking.com';
  const r = await fetch('https://' + host + '/version1/messaging', { method: 'POST', headers: { apiKey: cfg('AT_API_KEY'), Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({})), rc = j.SMSMessageData && j.SMSMessageData.Recipients && j.SMSMessageData.Recipients[0];
  if (!r.ok || !rc || !(rc.statusCode === 100 || rc.statusCode === 101 || rc.statusCode === 102)) throw new Error('Africa\'s Talking: ' + (rc ? rc.status : (j.SMSMessageData && j.SMSMessageData.Message) || r.status));
}
async function sendBroadcast(to, text, sender) {
  if (sender.log) { console.log('[Game SMS to ' + to + '] ' + text); return; }
  if (sender.at) return sendAT(to, text);
  if (sender.ts) return sendTalkSasa(to, text);
  const sid = process.env.TWILIO_ACCOUNT_SID || '', body = new URLSearchParams({ To: to, Body: text });
  if (sender.svc) body.set('MessagingServiceSid', sender.svc); else body.set('From', sender.from);
  const r = await fetch('https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(sid) + '/Messages.json', { method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(sid + ':' + (process.env.TWILIO_AUTH_TOKEN || '')).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' }, body, signal: AbortSignal.timeout(15000) });
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error('Twilio ' + (j.code || r.status) + ' ' + (j.message || '')); }
}
function gameLog() { const g = gameSender(), P = gameSms(); if (gameOn()) console.log(g ? 'Game texts are on (' + P + '): one text ' + GAME_HOURS + ' hours before each game' + (g.at && !cfg('AT_SENDER_ID') ? '. No Africa\'s Talking sender ID is set, so texts go from its shared sender.' : g.ts ? ', from ' + cfg('TALKSASA_SENDER_ID') + '.' : '.') : 'Game texts are on but no sender is set for ' + (P || 'any provider') + ' (see the README, Game texts), so nothing will be sent.'); else if (SMSC.gameTexts === 'off') console.log('Game texts are off (switched off in /admin).'); }
gameLog();
setInterval(() => { gameTick().catch(e => console.error('Game texts error', e)); }, 5 * 6e4).unref();
setTimeout(() => { gameTick().catch(e => console.error('Game texts error', e)); }, 15000).unref();

/* ---------- static + server ---------- */
const PUBLIC_OK = /^\/(index\.html|admin\.html|privacy\.html|download\.html|robots\.txt|sw\.js|manifest\.webmanifest|img\/[\w.\-]+|uploads\/[\w.\-]+)$/;
/* MyClub for Android, straight from this server: tools/android-sign.sh apk signs the newest build with the club's key
   and puts it in apk/ (outside git). /download shows the button once it is there. */
const APKD = path.join(ROOT, 'apk'), APKF = path.join(APKD, 'myclub.apk');
function apkInfo() {
  let st; try { st = fs.statSync(APKF); } catch (e) { return null; }
  let meta = {}; try { meta = JSON.parse(fs.readFileSync(path.join(APKD, 'myclub.json'), 'utf8')) || {}; } catch (e) { /* no details */ }
  return { url: '/download/myclub.apk', version: +meta.version || 0, size: st.size, at: meta.at || st.mtime.toISOString() };
}
MIME['.txt'] = 'text/plain; charset=utf-8'; MIME['.webmanifest'] = 'application/manifest+json';
http.createServer(async (req, res) => {
  let u; try { u = new URL(req.url, 'http://x'); } catch (e) { res.writeHead(400); return res.end('Bad request'); }
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN'); res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (req.headers['x-forwarded-proto'] === 'https') res.setHeader('Strict-Transport-Security', 'max-age=15552000');
  if (u.pathname.startsWith('/admin') || u.pathname.startsWith('/api/')) res.setHeader('X-Robots-Tag', 'noindex');
  try {
    if (u.pathname.startsWith('/api/')) return await api(req, res, u);
    let p = u.pathname; if (p === '/') p = '/index.html'; if (p === '/admin' || p === '/admin/') p = '/admin.html';
    if (p === '/privacy' || p === '/privacy/' || p === '/delete-account') p = '/privacy.html';
    if (p === '/download' || p === '/download/' || p === '/app') p = '/download.html';
    if (p === '/download/myclub.apk' || p === '/myclub.apk') {
      const a = apkInfo(); if (!a) { res.writeHead(302, { Location: '/download', 'Cache-Control': 'no-cache' }); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'application/vnd.android.package-archive', 'Content-Length': a.size, 'Content-Disposition': 'attachment; filename="MyClub.apk"', 'Cache-Control': 'no-cache' });
      if (req.method === 'HEAD') return res.end();
      return fs.createReadStream(APKF).pipe(res);
    }
    /* Short links for game texts, so a text fits in one SMS: /t opens the matches and tickets, /stop the fan card (to stop texts). */
    if (p === '/t' || p === '/stop') { res.writeHead(302, { Location: p === '/t' ? '/#match' : '/#card', 'Cache-Control': 'no-cache' }); return res.end(); }
    /* Android app link file: lets the MyClub app open this team site full screen. Fingerprints come from ANDROID_SHA256 in .env
       (the upload key and, once Google Play shows it, the Play app signing key), comma separated. */
    if (p === '/.well-known/assetlinks.json') {
      const fps = String(process.env.ANDROID_SHA256 || '').split(',').map(x => x.trim().toUpperCase()).filter(x => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(x));
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*' });
      return res.end(JSON.stringify(fps.length ? [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: ANDROID_PACKAGE, sha256_cert_fingerprints: fps } }] : []));
    }
    if (p === '/favicon.ico') p = '/img/favicon-48.png'; if (p === '/apple-touch-icon.png') p = '/img/apple-touch-icon.png';
    if (!PUBLIC_OK.test(p)) { res.writeHead(404); return res.end('Not found'); }
    const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': p.startsWith('/uploads') || p.startsWith('/img') ? 'public, max-age=86400' : 'no-cache' });
    fs.createReadStream(f).pipe(res);
  } catch (e) {
    const known = ['too large', 'bad json', 'bad image', 'image too large'].includes(e.message);
    if (!known) console.error(new Date().toISOString(), req.method, u.pathname, e && e.stack || e);
    if (!res.headersSent) send(res, known ? 400 : 500, { error: known ? e.message : 'Something went wrong. Please try again.' });
  }
}).listen(PORT, '127.0.0.1', () => console.log('Club API on http://127.0.0.1:' + PORT));
process.on('uncaughtException', e => console.error(new Date().toISOString(), 'Uncaught error', e && e.stack || e));
process.on('unhandledRejection', e => console.error(new Date().toISOString(), 'Unhandled promise', e && e.stack || e));
