'use strict';
/* Removes the sample content that the demo build put in data/db.json, and keeps everything real.

   Run it with the site stopped, because the running server keeps the data in memory and would write the
   sample content back:
     pm2 stop mathaithi-api
     node tools/remove-sample-content.js            (shows what it would remove, changes nothing)
     node tools/remove-sample-content.js --apply    (makes a backup, then removes it)
     pm2 start mathaithi-api

   What counts as sample: only items that match the demo seed exactly (same titles, opponents, names and
   sample text). Anything the club posted itself is kept, and so are fans, the Patron and real admins.
   Undo: copy the backup it prints back over data/db.json while the site is stopped. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const DBF = path.join(__dirname, '..', 'data', 'db.json');
const apply = process.argv.includes('--apply');
const db = JSON.parse(fs.readFileSync(DBF, 'utf8'));
const hash = (pw, salt) => crypto.scryptSync(String(pw), salt, 32).toString('hex');

const SAMPLE_POSTS = ['Late winner keeps Team A top of the table', 'Under 13s start the season with a clean sheet', 'Boots for the Under 10s: halfway there'];
const SAMPLE_MATCHES = [['Team A', 'Ridge Rangers'], ['Under 17', 'Lakeview FC'], ['Team A', 'Kamukunji Kings'], ['Under 13', 'Savannah United'], ['Team B', 'Unity Youth'], ['First team', 'Highland Stars']];
const SAMPLE_GALLERY = [['img/celebration.jpg', 'Cup run'], ['img/flag.jpg', 'Away day'], ['img/hoops.jpg', 'New kit'], ['img/bus.jpg', 'The bus']];
const SAMPLE_BUYERS = ['Amani W.', 'Faith N.', 'Kamau J.', 'Otis R.', 'Lena H.'];
const SAMPLE_TEAMS = ['riverside', 'highland'];
const SAMPLE_PW = { coach: 'coach123', rovers: 'rovers123', stars: 'stars123' };
/* The four gallery photos are club pictures with made-up captions, so they stay unless --remove-photos is given. */
const removeGallery = process.argv.includes('--remove-photos');

const isSamplePost = (p) => SAMPLE_POSTS.includes(p.title) && /^Sample story\./.test(p.body || '');
const isSampleMatch = (m) => SAMPLE_MATCHES.some(([sq, opp]) => m.squad === sq && m.opp === opp) &&
  (m.status === 'fixture' ? !m.rematchOf : /^Sample report\./.test(m.report || ''));
const isSampleGallery = (g) => removeGallery && SAMPLE_GALLERY.some(([u, c]) => g.url === u && g.caption === c);
/* The shop items are the demo list with made-up prices. They stay unless --remove-products is given. */
const removeProducts = process.argv.includes('--remove-products');
const SAMPLE_PRODUCTS = ['Supporter scarf', 'Club cap', 'Training top', 'Water bottle', 'Match ball', 'Kit bag'];
const isSampleProduct = (x) => removeProducts && /^m[1-6]$/.test(x.id) && SAMPLE_PRODUCTS.includes(x.title);
const isSampleOrder = (o) => SAMPLE_BUYERS.includes(o.name) && /^0712000\d{3}$/.test(o.phone || '') && o.status === 'processed';
const isSampleUser = (u) => !!SAMPLE_PW[u.username] && hash(SAMPLE_PW[u.username], u.salt) === u.hash;

const plan = {
  posts: (db.posts || []).filter(isSamplePost),
  matches: (db.matches || []).filter(isSampleMatch),
  gallery: (db.gallery || []).filter(isSampleGallery),
  products: (db.products || []).filter(isSampleProduct),
  orders: (db.orders || []).filter(isSampleOrder),
  users: (db.users || []).filter(isSampleUser),
  teams: (db.teams || []).filter(t => SAMPLE_TEAMS.includes(t.id) && /^Sample club$/.test(t.motto || ''))
};
/* A sample team is removed only if nothing real belongs to it. */
plan.teams = plan.teams.filter(t => {
  const real = ['posts', 'matches', 'gallery', 'orders', 'fans', 'payouts', 'requests'].some(k => (db[k] || []).some(x => x.team === t.id && !(plan[k] || []).includes(x)))
    || (db.users || []).some(u => u.team === t.id && !plan.users.includes(u));
  if (real) console.log('Keeping team "' + t.name + '": it has real data.');
  return !real;
});

const label = {
  posts: p => 'News: ' + p.title,
  matches: m => 'Match: ' + m.squad + ' v ' + m.opp + ' (' + (m.status === 'result' ? m.sf + '-' + m.sa : 'fixture') + ')',
  gallery: g => 'Photo: ' + g.url + ' "' + g.caption + '"',
  products: x => 'Shop item: ' + x.title + ' (KSh ' + x.price + ')',
  orders: o => 'Order: ' + o.id + ' ' + o.name,
  users: u => 'Login: ' + u.username,
  teams: t => 'Team: ' + t.name
};
let n = 0;
Object.keys(plan).forEach(k => plan[k].forEach(x => { n++; console.log((apply ? 'Removing  ' : 'Would remove  ') + label[k](x)); }));
const keptPosts = (db.posts || []).filter(p => !plan.posts.includes(p));
console.log('\nKept news posts (' + keptPosts.length + '):'); keptPosts.forEach(p => console.log('  ' + p.title));
if (!n) { console.log('\nNo sample content found. Nothing to do.'); process.exit(0); }
if (!apply) { console.log('\nNothing was changed. Run again with --apply to remove these ' + n + ' items (a backup is made first).'); process.exit(0); }

const bak = DBF + '.before-cleanup-' + new Date().toISOString().replace(/[:.]/g, '-') + '.bak';
fs.copyFileSync(DBF, bak);
Object.keys(plan).forEach(k => { if (plan[k].length) db[k] = db[k].filter(x => !plan[k].includes(x)); });
const goneUsers = new Set(plan.users.map(u => u.id));
Object.keys(db.sessions || {}).forEach(k => { if (goneUsers.has(db.sessions[k].uid)) delete db.sessions[k]; });
const t = DBF + '.tmp'; fs.writeFileSync(t, JSON.stringify(db)); fs.renameSync(t, DBF);
console.log('\nDone. Removed ' + n + ' items. Backup: ' + bak);
