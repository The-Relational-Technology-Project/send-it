// The first five projects, as they were seeded into the database (supabase/schema.sql holds the shape).
// The live board comes from the database. This file is only the fallback when it cannot be reached.
// ways: how neighbors can get in on it beyond adding their name (see WAYS in app.js). photo: optional.
// A project needs: who floats it, who it needs (unit), how many (goal), and a day to count (until).
// A window beats rolling: a date is what gets neighbors to say yes.
var SEED = [
  {
    id: 'books', slug: 'second-century-book-club',
    title: 'Second Century Book Club',
    blurb: 'A book club for the classics. Every book is at least 100 years old.',
    detail: 'One classic a month, each at least a hundred years old, read together in a neighbor\'s living room or a cafe. Ten readers makes a circle worth keeping. Backing means you would come to the first one.',
    by: 'Josh', unit: 'readers', goal: 10, color: 'lilac', icon: 'book', until: '2027-01-31',
    ways: ['gear', 'help'], hints: { gear: 'A living room or a cafe table.', help: 'Pick a book and lead a night.' },
  },
  {
    id: 'bread',
    title: 'Sunset bread, delivered to your door',
    blurb: 'A weekly loaf baked in the neighborhood and dropped on your step by bike.',
    detail: 'One baker, one oven, one route. With 100 subscribers the numbers work: a fresh loaf every week, delivered by bike before dinner. Backing now means you would subscribe if it starts. No card needed yet.',
    by: 'Josh', unit: 'future subscribers', goal: 100, color: 'poppy', icon: 'bread', until: '2027-01-31',
    ways: ['help', 'word'], hints: { help: 'Ride a delivery route.' },
  },
  {
    id: 'surf',
    title: 'Surf lessons for grown-ups',
    blurb: 'Four mornings at Ocean Beach for neighbors who always meant to learn.',
    detail: 'A small group, patient teaching, and a lineup full of people from your own blocks. Twelve neighbors makes a session worth running. Boards and suits sorted out together once we know who is in.',
    by: 'Josh', unit: 'neighbors who would sign up', goal: 12, color: 'kelp', icon: 'wave', until: '2026-12-20',
    ways: ['money', 'gear', 'help'], hints: { gear: 'A board or a wetsuit.' },
  },
  {
    id: 'doctor',
    title: 'A doctor for the neighborhood',
    blurb: 'Enough households, and we can go recruit a primary care doctor who practices here.',
    detail: 'Finding a primary care doctor is hard. A list of 250 households who would join a practice in the Sunset is something real to bring to a doctor, a clinic, or a landlord with an empty storefront. This one is a long paddle, so it runs until the Sunset Wave on March 20, when every block is out front anyway. Backing means: yes, we would be patients.',
    by: 'Josh', unit: 'households who would join', goal: 250, color: 'rose', icon: 'heart', until: '2027-03-20',
    ways: ['money', 'help', 'word'], hints: { help: 'Help with outreach, or you work in health care.' },
  },
  {
    id: 'concert',
    title: 'A neighborhood concert',
    blurb: 'Local bands, one night, walking distance. It happens if 100 of us would come.',
    detail: 'A hundred neighbors who would come is enough to book a room and pay the bands fairly. Backing means you would buy a ticket.',
    by: 'Josh', unit: 'people who would come', goal: 100, color: 'ink', icon: 'music',
    ways: ['ticket', 'help', 'gear'], hints: { help: 'Run the door.', gear: 'Sound gear, or a room.' },
  },
  {
    id: 'ocean',
    title: 'Ocean safety for parents, on the dunes',
    blurb: 'A free morning course on rip currents, sneaker waves, and kids at Ocean Beach.',
    detail: 'Ocean Beach is beautiful and it is not gentle. A free course for local parents, taught on the sand, well clear of the plover area. Twenty parents and it is on.',
    by: 'Josh', unit: 'interested parents', goal: 20, color: 'sun', icon: 'ring',
    ways: ['help', 'word'], hints: { help: 'You are a lifeguard or a surfer who knows this water.' },
  },
];
if (typeof window !== 'undefined') window.SEED = SEED;
if (typeof module !== 'undefined') module.exports = SEED;
