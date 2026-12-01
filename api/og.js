// The picture that shows when a project's link is shared: its patch of sky, its wave, its icon,
// its name, and where it stands. Drawn as SVG, the same shapes as the cards, then turned into a PNG.
const path = require('path');
const { Resvg } = require('@resvg/resvg-js');
const ICONS = require('../icons.js');
const { standing, board } = require('./page.js');

const FONTS = ['Caprasimo-Regular.ttf', 'BowlbyOne-Regular.ttf'].map((f) => path.join(__dirname, '..', 'fonts', f));
const SKY = { sun: '#f6dc8c', kelp: '#bfe1d3', ink: '#bcd6ea', poppy: '#f6c6b2', rose: '#edbccb' };
const INK = '#1b2b3c';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Break a title into lines that fit, shrinking the type for long ones.
function lines(text, size) {
  const perLine = Math.floor(900 / (size * 0.56));
  const out = [''];
  for (const word of String(text).split(/\s+/)) {
    const cur = out[out.length - 1];
    if (cur && (cur + ' ' + word).length > perLine) out.push(word);
    else out[out.length - 1] = cur ? cur + ' ' + word : word;
  }
  return out;
}
function fit(text) {
  for (const size of [84, 72, 62, 54]) { const l = lines(text, size); if (l.length <= 3) return { size, l }; }
  const l = lines(text, 54).slice(0, 3); l[2] = l[2].replace(/.{0,2}$/, '…');
  return { size: 54, l };
}

function draw(p) {
  const title = p ? p.title : 'The Sunset neighborhood kickstarter';
  const line = p ? standing(p) : 'Count yourself in on a neighbor\'s project. When enough of us are in, it goes.';
  const { size, l } = fit(title);
  const top = 150;
  const text = l.map((t, i) => '<text x="210" y="' + (top + i * size * 1.08) + '" font-family="Caprasimo" font-size="' + size + '" fill="' + INK + '">' + esc(t) + '</text>').join('');
  const lineY = top + (l.length - 1) * size * 1.08 + 58;
  // Where it stands, in block letters, on up to two lines.
  const words = line.split(/\s+/), rows = [''];
  for (const w of words) { const c = rows[rows.length - 1]; if (c && (c + ' ' + w).length > 44) rows.push(w); else rows[rows.length - 1] = c ? c + ' ' + w : w; }
  const standingText = rows.slice(0, 2).map((t, i) => '<text x="212" y="' + (lineY + i * 36) + '" font-family="Bowlby One" font-size="25" fill="' + INK + '">' + esc(t) + '</text>').join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">' +
    '<rect width="1200" height="630" fill="' + (SKY[p && p.color] || SKY.poppy) + '"/>' +
    // the wave, the same curve as the cards
    '<g transform="translate(0 -20) scale(3.75)"><path fill="#4f93a0" d="M0 200v-30c52-4 92-14 142-46 42-27 92-38 178-34v110z"/>' +
    '<path fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" d="M0 170c52-4 92-14 142-46 42-27 92-38 178-34"/>' +
    '<path fill="#2f6f7e" d="M0 200v-14c80 4 170-6 320-40v54z"/></g>' +
    // the icon beside the name
    '<circle cx="118" cy="' + (top - size * 0.3) + '" r="62" fill="#fbf9f2"/>' +
    '<g transform="translate(' + (118 - 42) + ' ' + (top - size * 0.3 - 42) + ') scale(2.1)" fill="none" stroke="' + INK + '" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[p && p.icon] || ICONS.wave) + '</g>' +
    text +
    standingText +
    // the mark, sitting on the water
    '<text x="1144" y="584" text-anchor="end" font-family="Bowlby One" font-size="60" fill="#1b2b3c">SEND IT!</text>' +
    '<text x="1140" y="580" text-anchor="end" font-family="Bowlby One" font-size="60" fill="#fbf9f2">SEND IT!</text>' +
    '</svg>';
}

module.exports = async (req, res) => {
  const slug = String(req.query.slug || '').replace(/\.png$/, '');
  let p = null;
  if (slug && slug !== 'home') {
    try { p = (await board()).find((x) => x.slug === slug || x.id === slug) || null; } catch (e) { /* draw the plain one */ }
  }
  const png = new Resvg(draw(p), { font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Bowlby One' } }).render().asPng();
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300, stale-while-revalidate=3600');
  res.status(200).send(png);
};
module.exports.draw = draw;
