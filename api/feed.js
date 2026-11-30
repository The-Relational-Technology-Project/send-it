// The public slice of SEND IT!, in Neighborhood API shape, so the Outer Sunset commons (Knowy)
// and other local tools can read it. https://github.com/The-Relational-Technology-Project/neighborhood-api
//   /dreams  projects still gathering neighbors ("what we're wishing for")
//   /plans   projects that reached their number ("what's in motion")
// Never in the feed: how to reach anyone, who backed what, photos, or made-up sample counts.
const SEED = require('../data.js');

const WAYS = { ticket: 'Buy a ticket', money: 'Chip in', help: 'Lend a hand', gear: 'Lend gear or a space', word: 'Spread the word' };

function item(p, base, now, kind) {
  const out = {
    id: kind + '_sendit_' + p.id,
    name: p.title,
    description: p.detail || p.blurb,
    summary: p.blurb,
    category: ['send-it', 'neighbor-project'],
    status: kind === 'plan' ? (p.live ? 'live' : 'sent') : 'gathering',
    seeking: { goal: p.goal, unit: p.unit, by: p.until || null },
    ways_in: ['Count me in'].concat((p.ways || []).map((k) => WAYS[k]).filter(Boolean), p.wayCustom ? [p.wayCustom] : []),
    organizer: { name: String(p.by || 'a neighbor').split(' ')[0] },
    location: { name: 'Outer Sunset, San Francisco', neighborhood: 'Outer Sunset, San Francisco' },
    url: base + '/#/p/' + encodeURIComponent(p.id),
    source: { publisher: 'send-it', collected_at: now, method: 'api', license: 'CC BY 4.0' },
  };
  if (p.sample) out.note = 'An idea floated to start the board. Not yet open for real backing, so no count is given.';
  else out.seeking.backed = p.count || 0;
  return out;
}

module.exports = (req, res) => {
  const base = 'https://' + (req.headers['x-forwarded-host'] || req.headers.host);
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const r = String(req.query.r || '');
  const meta = {
    api_version: '0.2', publisher: 'send-it', name: 'SEND IT! The Sunset neighborhood kickstarter',
    steward: { name: 'Relational Tech Project', contact: 'hello@relationaltechproject.org' },
    neighborhood: 'Outer Sunset, San Francisco', license: 'CC BY 4.0', timezone: 'America/Los_Angeles', updated_at: now,
    resources: { dreams: base + '/dreams', plans: base + '/plans' },
    spec: 'https://github.com/The-Relational-Technology-Project/neighborhood-api',
    about: 'Projects neighbors have floated and a steward has put on the board. Dreams are still gathering neighbors; plans reached their number.',
  };
  // A sample has no real count, so it can only ever be a dream. Real projects become plans once they reach their number.
  const made = (p) => !p.sample && (p.count || 0) >= p.goal;
  const dreams = SEED.filter((p) => !made(p) && (p.sample || !p.until || p.until >= today)).map((p) => item(p, base, now, 'dream'));
  const plans = SEED.filter(made).map((p) => item(p, base, now, 'plan'));

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=300');
  if (r === 'dreams') return res.status(200).json({ meta, dreams, count: dreams.length });
  if (r === 'plans') return res.status(200).json({ meta, plans, count: plans.length });
  if (r === 'meta') return res.status(200).json(meta);
  if (r === 'well-known') return res.status(200).json({ api: base + '/', resources: ['dreams', 'plans'], spec: meta.spec, steward_contact: meta.steward.contact });
  return res.status(404).json({ error: 'Unknown resource. One of: dreams, plans, meta.' });
};
