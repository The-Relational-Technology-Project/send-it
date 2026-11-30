# SEND IT!

The Sunset neighborhood kickstarter, for the Sunset in San Francisco and the neighborhoods next door.

A neighbor floats a project (surf lessons, a bread subscription, an ocean safety course for parents, recruiting a neighborhood doctor) and sets the number of neighbors it takes to make it worth doing. Neighbors count themselves in. When the number is reached, it goes. SEND IT!

- **Local.** One neighborhood, a steward who says yes to each project before it goes up.
- **Flexible.** The threshold is people, not only dollars: subscribers, parents, people who would come. Backers can also pledge money or offer a hand.
- **Introduces neighbors to each other's projects.** Every backing and every shared link shows what else is building.
- **Highlights what made it.** Sent and live projects stay on the board.

## The look

Dusk over the avenues: a peach fade at the top, stucco pastels, no boxes. Every project is a patch of sky with its name painted in it and its own board riding a wave, with a hand-drawn icon riding the board. Type is a mix on purpose: block letters for the mark and the numbers, a 70s shop-window face for project names, a typewriter for the small print.

- **Icons:** pick one when you float a project, or ask for a custom one and a steward has it drawn. Add more in `ICONS` in `app.js`.
- **Ways in:** whoever floats a project picks how neighbors can get in on it (buy a ticket, chip in, lend a hand, lend gear or a space, spread the word, or their own words).
- **Photos:** optional. When there is one, it leads the project page.
- **Small waves first:** the board lists the smallest goals first. We are learning as a community.

## Wired to the neighborhood commons

- **A gift from Knowy.** After a neighbor floats a project, [Knowy](https://knowy.org) (the Outer Sunset's knowledge commons) reads the idea and returns who to talk to first, which groups to send it to, what already exists, and where to bring it up in person. The call goes straight from the browser to Knowy's `design_brief`.
- **A feed back.** The board is published in [Neighborhood API](https://github.com/The-Relational-Technology-Project/neighborhood-api) shape so Knowy and other local tools can read it: `/dreams` (still gathering neighbors, in the spec's Dream shape), `/plans` (reached their number), `/meta`, and `/.well-known/neighborhood`. See `api/feed.js`.
- **What the feed never carries:** how to reach anyone, who backed what, photos, or sample counts.

## What the commons taught it

Design choices borrowed from the [Relational Tech commons](https://studio.relationaltechproject.org/library) and the [Outer Sunset commons](https://knowy.org):

- **A window, not rolling.** Every project has a day to count by. Organizers of gathering funds found a date is what gets people to say yes.
- **A conversation before the yes.** A steward talks with each neighbor who floats a project before it goes up.
- **Small is the point.** The form says so. Five people on a porch counts.
- **A paper door.** Every project page prints as a flyer that also lists what else is building.
- **Contact stays private.** Only the neighbor who floated it sees who is in (from the Sunset Wave host map).
- **No discouraging zeros.** A new project says "Be first" instead of "0 of 20".
- **Point off-screen.** "Out and about" reads upcoming events live from the Outer Sunset commons, credited to each source.

## Status

In production. The board lives in a small Supabase project; the site is static files on Vercel plus one serverless function for the public feed.

- **Neighbors** float projects, count themselves in, and take their name off again. No accounts: the browser keeps a private token for each.
- **Whoever floats a project** sees who is in and how to reach them, on their own project page, from the device they floated it on.
- **Stewards** sign in with a code sent to their email (they must be in the `stewards` table). They approve projects after a quick chat, mark sent ones live, and set icons.
- **No money moves.** Pledges are promises between neighbors.

Not built yet: emails when a project is floated or sends, a way for a floater to open their project from a second device, and more languages.

## How the data is kept

`supabase/schema.sql` is the whole database, and it is safe to run again. Every table has row level security on and no policies, so nothing can be read or written directly. The site calls a handful of functions that decide what each caller may see: `board`, `float_project`, `back_project`, `unback`, `mine`, and for stewards `steward_desk` and `steward_set`. How to reach someone never leaves the database except to the floater of that project and the stewards.

`config.js` holds the project URL and its public key. To run your own: create a Supabase project, run the schema, add yourself to `stewards`, create your user in Auth, and put your URL and public key in `config.js`.

## Run it

No build step. Serve the folder:

```bash
python3 -m http.server 4173
```

- `data.js` the first five projects, used only as a fallback copy
- `app.js` everything else
- `styles.css` tokens at the top, retheme by editing values

## Remix it for your neighborhood

Change the projects in your database, the steward line in `index.html`, and the tokens in `styles.css`. Built from the [Relational Tech commons](https://studio.relationaltechproject.org/library). MIT.
