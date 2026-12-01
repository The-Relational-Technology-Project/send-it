# SEND IT!

**[justsendit.here](https://justsendit.here)**

The Sunset neighborhood kickstarter, for the Sunset in San Francisco and the neighborhoods next door.

A neighbor floats a project (surf lessons, a bread subscription, an ocean safety course for parents, recruiting a neighborhood doctor) and sets the number of neighbors it takes to make it worth doing. Neighbors count themselves in. When the number is reached, it goes. SEND IT!

- **Local.** One neighborhood, a steward who says yes to each project before it goes up.
- **Flexible.** The threshold is people, not only dollars: subscribers, parents, people who would come. Backers can also pledge money or offer a hand.
- **Introduces neighbors to each other's projects.** Every backing and every shared link shows what else is building.
- **Highlights what made it.** Sent and live projects stay on the board.

## The look

Dusk over the avenues: a peach fade at the top, stucco pastels, no boxes. Every project is a block of pastel with its name painted in, a hand-drawn icon beside it, and the same icon again, huge and faint, running off the corner. A ripple runs along the foot of each card. Type is a mix on purpose: block letters for the mark and the numbers, a 70s shop-window face for project names, a typewriter for the small print.

- **Icons:** pick one when you float a project, or ask for a custom one and a steward has it drawn. Add more in `icons.js`.
- **Ways in:** whoever floats a project picks how neighbors can get in on it (buy a ticket, chip in, lend a hand, lend gear or a space, spread the word, or their own words).
- **Photos:** optional. When there is one, it leads the project page.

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

## Status

In production. The board lives in a small Supabase project; the site is static files on Vercel plus one serverless function for the public feed.

- **Neighbors** float projects, count themselves in, and take their name off again. No accounts: the browser keeps a private token for each.
- **Whoever floats a project** gets a private page (`/mine/…`) showing who is in and how to reach them, with buttons to email everyone in BCC, copy the emails, or download the list, and plain guidance on how to treat it. The link is saved on their device and emailed to them when the project goes up.
- **Stewards** sign in with a code sent to their email (they must be in the `stewards` table). They approve projects after a quick chat, mark sent ones live, and set icons.
- **How a project counts is the floater's call.** All or nothing (it needs a number by a date), or "I'd do it with anyone who signs up". Either can have a cap, and a waitlist past the cap. When someone takes their name off a full project, the neighbor who has waited longest gets the spot.
- **No money moves.** Pledges, tickets and subscriptions are between a neighbor and whoever floated the project.
- **Privacy & Terms** at `/privacy`, adapted from Outer Sunset Today and Community Supplies.

- **Every project has its own address** (`/bread`), and sharing it shows a preview card with the project's name, icon and where it stands. `api/page.js` adds the preview tags; `api/og.js` draws the picture.
- **The list.** When a neighbor counts themselves in they can tick "Tell me when neighbors float something new". Opt in only, one click out (`/unsubscribe`).
- **"It's going" notes.** When a project reaches its number, everyone in it who gave an email hears, and sees what else is building. Whoever floated it gets the list of who is in. `supabase/functions/send-notes` sends these through Resend; it does nothing until the `RESEND_API_KEY` and `NOTES_FROM` secrets are set on the Supabase project.

- **About and Contact** live in the menu. A contact message is mailed to the steward (the `CONTACT_TO` secret).

- **Three languages.** English, Chinese (Traditional) and Spanish, picked at the top of the page. `i18n.js` holds every phrase as one row per language. Project names and descriptions, the privacy and terms page, emails and preview pictures are English only for now.

Not built yet: the note to the list when something new is floated, seasonal sets, and translating what neighbors write.

## How the data is kept

`supabase/schema.sql` is the whole database, and it is safe to run again. Every table has row level security on and no policies, so nothing can be read or written directly. The site calls a handful of functions that decide what each caller may see: `board`, `float_project`, `back_project`, `unback`, `mine`, and for stewards `steward_desk` and `steward_set`. How to reach someone never leaves the database except to the floater of that project and the stewards.

`config.js` holds the project URL and its public key. To run your own: create a Supabase project, run the schema, add yourself to `stewards`, create your user in Auth, and put your URL and public key in `config.js`.

## Run it

No build step. Serve the folder:

```bash
python3 -m http.server 4173
```

- `data.js` the first five projects, used only as a fallback copy
- `icons.js` the icons
- `i18n.js` the Chinese and Spanish translations
- `supabase/demo.sql` sample backers for showing the site before real neighbors arrive (and how to remove them)
- `api/` the feed, project pages and preview pictures (these need Vercel, or `vercel dev`, to run)
- `app.js` everything else
- `styles.css` tokens at the top, retheme by editing values

## Remix it for your neighborhood

Change the projects in your database, the steward line in `index.html`, and the tokens in `styles.css`. Built from the [Relational Tech commons](https://studio.relationaltechproject.org/library). MIT.
