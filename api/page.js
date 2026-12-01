// A project's own address, e.g. /bread. People get the normal site. Link previews (texts, group
// chats, social posts) get the project's name, where it stands, and its own picture.
const fs = require('fs');
const path = require('path');
const SB = require('../config.js');

const shell = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

// The same sentence the card shows: how far it has to go, or that it is going.
function standing(p) {
  const left = Math.max(0, p.goal - p.count);
  if (p.cap != null && p.count >= p.cap) return 'Full, with ' + p.count + ' neighbors in.' + (p.waitlist ? ' There is a waitlist.' : '');
  if (p.mode === 'any') return (p.count ? p.count + ' in so far. ' : '') + 'It is on with whoever is in.' + (p.until ? ' Sign up by ' + day(p.until) + '.' : '');
  if (p.count >= p.goal) return p.count + ' neighbors are in. It is going.';
  if (!p.count) return 'Needs ' + p.goal + ' ' + p.unit + (p.until ? ' by ' + day(p.until) : '') + '. Be first.';
  return left + ' more ' + (p.until ? 'by ' + day(p.until) + ' ' : '') + 'and it goes. ' + p.count + ' of ' + p.goal + ' ' + p.unit + ' so far.';
}

async function board() {
  const got = await fetch(SB.url + '/rest/v1/rpc/board', { method: 'POST', headers: { apikey: SB.key, Authorization: 'Bearer ' + SB.key, 'content-type': 'application/json' }, body: '{}' });
  if (!got.ok) throw new Error(String(got.status));
  return got.json();
}

module.exports = async (req, res) => {
  const base = 'https://' + (req.headers['x-forwarded-host'] || req.headers.host);
  const slug = String(req.query.slug || '');
  let html = shell;
  try {
    const p = (await board()).find((x) => x.slug === slug || x.id === slug);
    if (p) {
      const url = base + '/' + encodeURIComponent(p.slug || p.id);
      const tags =
        '<title>' + esc(p.title) + ' · SEND IT!</title>\n' +
        '<meta name="description" content="' + esc(p.blurb) + '">\n' +
        '<meta property="og:type" content="website">\n<meta property="og:site_name" content="SEND IT!">\n' +
        '<meta property="og:title" content="' + esc(p.title) + '">\n' +
        '<meta property="og:description" content="' + esc(standing(p)) + ' ' + esc(p.blurb) + '">\n' +
        '<meta property="og:url" content="' + esc(url) + '">\n' +
        '<meta property="og:image" content="' + esc(base + '/og/' + encodeURIComponent(p.slug || p.id) + '.png') + '">\n' +
        '<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n' +
        '<meta name="twitter:card" content="summary_large_image">\n<link rel="canonical" href="' + esc(url) + '">';
      // Swap the board's own title, description and preview tags for this project's.
      html = html
        .replace(/<title>[\s\S]*?<\/title>\n?/, '')
        .replace(/<meta name="description"[^>]*>\n?/, '')
        .replace(/<meta property="og:[^>]*>\n?/g, '')
        .replace(/<meta name="twitter:card"[^>]*>\n?/, '')
        .replace('</head>', tags + '\n</head>');
    }
  } catch (e) {
    // The board is not answering: still serve the site, which says so itself.
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=600');
  res.status(200).send(html.replace(/content="\/og\/home\.png"/, 'content="' + base + '/og/home.png"'));
};
module.exports.standing = standing;
module.exports.board = board;
