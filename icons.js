// Hand-drawn glyphs on a 40x40 grid, one per kind of project. Used by the site and by the preview images.
// To add one: draw it as stroked paths on a 40x40 grid and give it a name.
var SENDIT_ICONS = {
    wave: '<path d="M3 30c7 0 9-17 20-17 7 0 11 5 9 10-1-3-5-4-7-2-3 3 0 8 5 8h7"/><path d="M3 36h34"/>',
    bread: '<path d="M6 21c-3-7 4-12 14-12s17 5 14 12v10H6z"/><path d="M14 14l3 5M20 13l3 5M26 14l3 5"/>',
    heart: '<path d="M20 34C8 25 5 17 9 12c3-4 8-3 11 1 3-4 8-5 11-1 4 5 1 13-11 22z"/><path d="M20 17v8M16 21h8"/>',
    music: '<circle cx="12" cy="29" r="4"/><circle cx="29" cy="25" r="4"/><path d="M16 29V10l17-4v19M16 16l17-4"/>',
    ring: '<circle cx="20" cy="20" r="15"/><circle cx="20" cy="20" r="6.5"/><path d="M9.5 9.5l6 6M30.500 9.500l-6 6M9.500 30.500l6-6M30.500 30.500l-6-6"/>',
    sun: '<circle cx="20" cy="20" r="7"/><path d="M20 4v5M20 31v5M4 20h5M31 20h5M8.500 8.500l3.500 3.500M28 28l3.500 3.500M8.500 31.500L12 28M28 12l3.500-3.500"/>',
    book: '<path d="M20 11c-4-3-9-3-14-2v21c5-1 10-1 14 2 4-3 9-3 14-2V9c-5-1-10-1-14 2zM20 11v21"/>',
    bike: '<circle cx="9" cy="26" r="6.500"/><circle cx="31" cy="26" r="6.500"/><path d="M9 26l7-13h9l6 13M16 13l5 13h-12M22 9h5M13 13h5"/>',
    sprout: '<path d="M20 36V18M20 22c0-7-5-10-13-10 0 8 5 11 13 10zM20 18c0-7 5-11 13-11 0 8-5 12-13 11z"/>',
    cup: '<path d="M7 14h21v9a9 9 0 01-9 9h-3a9 9 0 01-9-9zM28 17h3a4 4 0 010 8h-3M12 4c-2 2 2 3 0 6M19 4c-2 2 2 3 0 6"/>',
    kite: '<path d="M22 4l11 12-11 14-9-14zM22 4v26M13 16h20M22 30c-2 3-6 2-8 5-1 2-4 2-6 1"/>',
    tools: '<path d="M8 33l14-14M26 6a8 8 0 00-7 11l-2 2 4 4 2-2a8 8 0 0011-7l-5 4-4-4z"/><path d="M6 31l3 3"/>',
  spark: '<path d="M20 4l4 11 11 5-11 5-4 11-4-11-11-5 11-5z"/>', // stands in while a custom icon is being drawn
};
if (typeof window !== 'undefined') window.SENDIT_ICONS = SENDIT_ICONS;
if (typeof module !== 'undefined') module.exports = SENDIT_ICONS;
