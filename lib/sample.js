'use strict';
/* Recognises the sample content that the demo build put in data/db.json, by matching it exactly
   (same titles, opponents, captions and sample text). Used by the server to mark it in /admin and by
   tools/remove-sample-content.js. Anything the club wrote or edited itself no longer matches. */
const POSTS = ['Late winner keeps Team A top of the table', 'Under 13s start the season with a clean sheet', 'Boots for the Under 10s: halfway there'];
const MATCHES = [['Team A', 'Ridge Rangers'], ['Under 17', 'Lakeview FC'], ['Team A', 'Kamukunji Kings'], ['Under 13', 'Savannah United'], ['Team B', 'Unity Youth'], ['First team', 'Highland Stars']];
const GALLERY = [['img/celebration.jpg', 'Cup run'], ['img/flag.jpg', 'Away day'], ['img/hoops.jpg', 'New kit'], ['img/bus.jpg', 'The bus']];
const PRODUCTS = ['Supporter scarf', 'Club cap', 'Training top', 'Water bottle', 'Match ball', 'Kit bag'];
const is = {
  posts: (p) => POSTS.includes(p.title) && /^Sample story\./.test(p.body || ''),
  matches: (m) => MATCHES.some(([sq, opp]) => m.squad === sq && m.opp === opp) && (m.status === 'fixture' ? !m.rematchOf : /^Sample report\./.test(m.report || '')),
  gallery: (g) => GALLERY.some(([u, c]) => g.url === u && g.caption === c),
  products: (x) => /^m[1-6]$/.test(x.id) && PRODUCTS.includes(x.title),
  people: () => false
};
module.exports = { isSample: (kind, x) => !!(is[kind] && x && is[kind](x)) };
