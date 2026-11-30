# SEND IT!

A neighborhood kickstarter for the Sunset in San Francisco and the neighborhoods next door.

A neighbor floats a project (surf lessons, a bread subscription, an ocean safety course for parents, recruiting a neighborhood doctor) and sets the number of neighbors it takes to make it worth doing. Neighbors count themselves in. When the number is reached, it goes. SEND IT!

- **Local.** One neighborhood, a steward who says yes to each project before it goes up.
- **Flexible.** The threshold is people, not only dollars: subscribers, parents, people who would come. Backers can also pledge money or offer a hand.
- **Introduces neighbors to each other's projects.** Every backing and every shared link shows what else is building.
- **Highlights what made it.** Sent and live projects stay on the board.

## The look

Outer Sunset, looking west from the avenues: pastel stucco houses, the dunes, the Pacific, the sun going into the fog. Every project rides its own surfboard with a hand-drawn icon (pick one when you float a project; add more in `ICONS` in `app.js`). Small waves come first on the board: we are learning as a community.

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

First build: the core loop on sample data. Backing, floating a project, and the steward's yes all work, saved in the browser only (`localStorage`). No money moves. Next steps, in rough order: a shared backend so counts are real, steward sign-in, a note to backers when a project sends, live events from the [Outer Sunset commons](https://knowy.org).

## Run it

No build step. Serve the folder:

```bash
python3 -m http.server 4173
```

- `data.js` seed projects
- `app.js` everything else (the `store` object is the seam for a backend)
- `styles.css` tokens at the top, retheme by editing values

## Remix it for your neighborhood

Change the seeds in `data.js`, the steward line in `index.html`, and the tokens in `styles.css`. Built from the [Relational Tech commons](https://studio.relationaltechproject.org/library). MIT.
