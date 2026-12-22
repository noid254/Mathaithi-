'use strict';
/* Copies the Twilio settings that NikoSoko uses into this site's .env, without printing them, then checks the Twilio account.
     node tools/use-nikosoko-twilio.js /home/sysadmin/htdocs/nikosoko.com
     pm2 restart mathaithi-api
   It reads the SMS settings saved from NikoSoko's admin page (database.sqlite), NikoSoko's .env file and the environment of
   the running pm2 app "nikosoko". Like NikoSoko itself, a value saved on the admin page wins over the other two.
   Only "found" or "missing" and the account's status are printed; secrets never reach the screen. */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const NIKO = path.resolve(process.argv[2] || '/home/sysadmin/htdocs/nikosoko.com');
const ENVF = path.join(__dirname, '..', '.env');
const KEYS = ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_VERIFY_SERVICE_SID', 'TWILIO_PHONE_NUMBER'];
const found = {}, from = {}, rank = {};
const take = (k, v, src, r) => { v = String(v == null ? '' : v).trim().replace(/^(['"])(.*)\1$/, '$2'); if (v && (!found[k] || r < rank[k])) { found[k] = v; from[k] = src; rank[k] = r; } };

try { fs.readFileSync(path.join(NIKO, '.env'), 'utf8').split(/\r?\n/).forEach(l => { const m = /^\s*(TWILIO_[A-Z_]+)\s*=\s*(.*)$/.exec(l); if (m && KEYS.includes(m[1])) take(m[1], m[2], 'NikoSoko .env', 2); }); } catch (e) { /* none */ }
try {
  const list = JSON.parse(execFileSync('pm2', ['jlist'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64e6 }));
  const app = list.find(a => a.name === 'nikosoko'); const env = app && app.pm2_env ? Object.assign({}, app.pm2_env.env || {}, app.pm2_env) : {};
  KEYS.forEach(k => take(k, env[k], 'pm2 nikosoko', 3));
} catch (e) { /* pm2 not reachable */ }
try {
  const dbf = path.join(NIKO, 'database.sqlite');
  if (fs.existsSync(dbf)) {
    const initSqlJs = require(path.join(NIKO, 'node_modules', 'sql.js'));
    initSqlJs().then(SQL => {
      const db = new SQL.Database(fs.readFileSync(dbf)), map = { twilioAccountSid: 'TWILIO_ACCOUNT_SID', twilioAuthToken: 'TWILIO_AUTH_TOKEN', twilioVerifyServiceSid: 'TWILIO_VERIFY_SERVICE_SID', twilioPhoneNumber: 'TWILIO_PHONE_NUMBER' };
      try { const r = db.exec("SELECT key, value FROM system_settings WHERE key IN ('twilioAccountSid','twilioAuthToken','twilioVerifyServiceSid','twilioPhoneNumber')"); (r[0] ? r[0].values : []).forEach(([k, v]) => take(map[k], v, 'NikoSoko admin settings', 1)); } catch (e) { /* no table */ }
      finish();
    }).catch(() => finish());
  } else finish();
} catch (e) { finish(); }

async function finish() {
  KEYS.forEach(k => console.log((found[k] ? 'found   ' : 'missing ') + k + (found[k] ? '  (from ' + from[k] + ')' : '')));
  if (!found.TWILIO_ACCOUNT_SID || !found.TWILIO_AUTH_TOKEN || (!found.TWILIO_VERIFY_SERVICE_SID && !found.TWILIO_PHONE_NUMBER)) {
    console.log('\nNot enough Twilio settings found, so nothing was changed.'); process.exit(1);
  }
  let lines = []; try { lines = fs.readFileSync(ENVF, 'utf8').split(/\r?\n/); } catch (e) { /* new file */ }
  const set = Object.assign({ SMS_PROVIDER: 'twilio' }, found); if (found.TWILIO_PHONE_NUMBER && !found.TWILIO_VERIFY_SERVICE_SID) set.TWILIO_FROM = found.TWILIO_PHONE_NUMBER;
  delete set.TWILIO_PHONE_NUMBER;
  lines = lines.filter(l => { const m = /^\s*([A-Z_]+)\s*=/.exec(l); return !(m && (m[1] in set || m[1] === 'TWILIO_PHONE_NUMBER')); }).filter((l, i, a) => l || i < a.length - 1);
  Object.keys(set).forEach(k => lines.push(k + '=' + set[k]));
  fs.writeFileSync(ENVF, lines.join('\n') + '\n', { mode: 0o600 }); fs.chmodSync(ENVF, 0o600);
  console.log('\nSaved to ' + ENVF + ' (readable by its owner only). Sign-in codes will go through Twilio ' + (found.TWILIO_VERIFY_SERVICE_SID ? 'Verify' : 'messages') + ' after: pm2 restart mathaithi-api');
  try {
    const auth = 'Basic ' + Buffer.from(found.TWILIO_ACCOUNT_SID + ':' + found.TWILIO_AUTH_TOKEN).toString('base64');
    const r = await fetch('https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(found.TWILIO_ACCOUNT_SID) + '.json', { headers: { Authorization: auth }, signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) console.log('Twilio account check: refused (' + (j.code || r.status) + ' ' + (j.message || '') + '). Codes will not send until this is fixed in the Twilio console.');
    else console.log('Twilio account check: status is "' + j.status + '"' + (j.status === 'active' ? '.' : '. Codes will not send until the account is active again (top up or reactivate it in the Twilio console).'));
    if (r.ok) { const b = await fetch('https://api.twilio.com/2010-04-01/Accounts/' + encodeURIComponent(found.TWILIO_ACCOUNT_SID) + '/Balance.json', { headers: { Authorization: auth }, signal: AbortSignal.timeout(15000) }); const bj = await b.json().catch(() => ({})); if (b.ok) console.log('Twilio balance: ' + bj.balance + ' ' + bj.currency); }
  } catch (e) { console.log('Twilio account check: could not reach Twilio (' + e.message + ').'); }
}
