#!/usr/bin/env node
/* Sends one test text through the game-text provider in .env, so you can check the account before game day.
     node tools/sms-test.js 07XXXXXXXX
   It uses the provider saved in /admin (SMS tab) or GAME_SMS_PROVIDER in .env (talksasa or africastalking), and prints
   only whether the text was accepted, never a key. */
const fs = require('fs'), path = require('path');
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) fs.readFileSync(envFile, 'utf8').split(/\r?\n/).forEach(l => { const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(l); if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2'); });
/* Settings saved in /admin (SMS tab) win over .env, as they do in the site itself. */
try { const saved = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'sms.json'), 'utf8')); Object.keys(saved).forEach(k => { if (saved[k] !== '' && saved[k] != null) process.env[k === 'provider' ? 'GAME_SMS_PROVIDER' : k] = String(saved[k]); }); } catch (e) { /* nothing saved in /admin */ }
const digits = String(process.argv[2] || '').replace(/\D/g, ''), nine = digits.slice(-9);
if (!/^[17]\d{8}$/.test(nine)) { console.log('Give a Kenyan mobile number, for example: node tools/sms-test.js 0712345678'); process.exit(1); }
const provider = String(process.env.GAME_SMS_PROVIDER || process.env.SMS_PROVIDER || '').toLowerCase();
const text = 'Test from the Mathaithi United site: game texts work.';
(async () => {
  let r, j;
  if (provider === 'talksasa') {
    if (!process.env.TALKSASA_API_TOKEN || !process.env.TALKSASA_SENDER_ID) { console.log('TALKSASA_API_TOKEN or TALKSASA_SENDER_ID is missing from .env.'); process.exit(1); }
    r = await fetch(process.env.TALKSASA_URL || 'https://bulksms.talksasa.com/api/v3/sms/send', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.TALKSASA_API_TOKEN, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ recipient: '254' + nine, sender_id: process.env.TALKSASA_SENDER_ID, type: 'plain', message: text }) });
    j = await r.json().catch(() => ({}));
    if (r.ok && j.status === 'success') console.log('Talk Sasa accepted the test text to 0' + nine + ' from ' + process.env.TALKSASA_SENDER_ID + '.');
    else { console.log('Talk Sasa did not send it: ' + (j.message || j.status || ('HTTP ' + r.status))); process.exit(1); }
  } else if (provider === 'africastalking') {
    const body = new URLSearchParams({ username: process.env.AT_USERNAME || '', to: '+254' + nine, message: text }); if (process.env.AT_SENDER_ID) body.set('from', process.env.AT_SENDER_ID);
    r = await fetch('https://api.africastalking.com/version1/messaging', { method: 'POST', headers: { apiKey: process.env.AT_API_KEY || '', Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body });
    j = await r.json().catch(() => ({})); const rc = j.SMSMessageData && j.SMSMessageData.Recipients && j.SMSMessageData.Recipients[0];
    if (r.ok && rc && [100, 101, 102].includes(rc.statusCode)) console.log("Africa's Talking accepted the test text to 0" + nine + '.');
    else { console.log("Africa's Talking did not send it: " + (rc ? rc.status : (j.SMSMessageData && j.SMSMessageData.Message) || r.status)); process.exit(1); }
  } else { console.log('Set GAME_SMS_PROVIDER to talksasa or africastalking in .env first.'); process.exit(1); }
})().catch(e => { console.log('Could not reach the SMS provider: ' + e.message); process.exit(1); });
