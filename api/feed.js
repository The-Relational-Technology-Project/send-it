// The public slice of SEND IT!, in Neighborhood API shape, so the Outer Sunset commons (Knowy)
// and other local tools can read it. https://github.com/The-Relational-Technology-Project/neighborhood-api
//   /dreams  projects still gathering neighbors ("what we're wishing for")
//   /plans   projects that reached their number ("what's in motion")
// Read live from the board. Never in the feed: how to reach anyone, who backed what, or photos.
const SB = require('../config.js');

const WAYS = { ticket: 'Buy a ticket', money: 'Chip in', help: 'Lend a hand', gear: 'Lend gear or a space', word: 'Spread the word' };

// One project, in the spec's Dream shape (schema/dream.json in the neighborhood-api repo).
function item(p, base, now, kind) {
  const made = kind === 'plan';
  return {
    id: kind + '_sendit_' + p.id,
    name: p.title,
    description: p.detail || p.blurb,
    category: ['send-it', 'neighbor-project'],
    status: made ? (p.live ? 'happening' : 'in_motion') : 'gathering',
    dreamer: { name: String(p.by || 'a neighbor').split(' ')[0] },
    seeking: Object.assign(p.mode === 'any' ? { summary: 'anyone who signs up' } : { summary: p.goal + ' ' + p.unit, goal: p.goal },
      { unit: p.unit, by: p.until || null, backed: Math.max(0, (p.count || 0) - (p.samples || 0)) }, p.cap != null ? { max: p.cap, waitlist: !!p.waitlist } : {}),
    ways_in: ['Count me in'].concat((p.ways || []).map((k) => WAYS[k]).filter(Boolean), p.wayCustom ? [p.wayCustom] : []),
    shared: { date: p.opened_at ? String(p.opened_at).slice(0, 10) : null, at: 'SEND IT!' },
    location: { name: 'Outer Sunset, San Francisco', neighborhood: 'Outer Sunset, San Francisco' },
    url: base + '/' + encodeURIComponent(p.slug || p.id),
    source: { publisher: 'send-it', collected_at: now, method: 'api', license: 'CC BY 4.0' },
  };
}

module.exports = async (req, res) => {
  const base = 'https://' + (req.headers['x-forwarded-host'] || req.headers.host);
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const r = String(req.query.r || '');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=120');
  const meta = {
    api_version: '0.3', publisher: 'send-it', name: 'SEND IT! The Sunset neighborhood kickstarter',
    steward: { name: 'Relational Tech Project', contact: 'hello@relationaltechproject.org' },
    neighborhood: 'Outer Sunset, San Francisco', license: 'CC BY 4.0', timezone: 'America/Los_Angeles', updated_at: now,
    resources: { dreams: base + '/dreams', plans: base + '/plans' },
    spec: 'https://github.com/The-Relational-Technology-Project/neighborhood-api',
    about: 'Projects neighbors have floated and a steward has put on the board. Dreams are still gathering neighbors; plans reached their number.',
  };
  if (r === 'meta') return res.status(200).json(meta);
  if (r === 'well-known') return res.status(200).json({ api: base + '/', resources: ['dreams', 'plans'], spec: meta.spec, steward_contact: meta.steward.contact });
  if (r !== 'dreams' && r !== 'plans') return res.status(404).json({ error: 'Unknown resource. One of: dreams, plans, meta.' });

  // The board, as anyone may read it. Only projects whose floater said yes to the commons are listed.
  let board;
  try {
    const got = await fetch(SB.url + '/rest/v1/rpc/board', { method: 'POST', headers: { apikey: SB.key, Authorization: 'Bearer ' + SB.key, 'content-type': 'application/json' }, body: '{}' });
    if (!got.ok) throw new Error(String(got.status));
    board = (await got.json()).filter((p) => p.share);
  } catch (e) {
    return res.status(502).json({ error: 'The board is not answering right now.' });
  }
  // With-whoever-signs-up projects stay dreams until their date; all-or-nothing ones become plans at their number.
  // Sample backers (supabase/demo.sql) never count toward what the commons hears.
  board.forEach((p) => { p.count = Math.max(0, (p.count || 0) - (p.samples || 0)); p.samples = 0; });
  const made = (p) => (p.mode === 'any' ? p.count >= 1 && p.until && p.until < today : p.count >= p.goal);
  const dreams = board.filter((p) => !made(p) && (!p.until || p.until >= today)).map((p) => item(p, base, now, 'dream'));
  const plans = board.filter(made).map((p) => item(p, base, now, 'plan'));
  if (r === 'dreams') return res.status(200).json({ meta, dreams, count: dreams.length });
  if (r === 'plans') return res.status(200).json({ meta, plans, count: plans.length });
};
