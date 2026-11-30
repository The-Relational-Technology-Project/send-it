# SEND IT!

A neighborhood kickstarter for the Sunset in San Francisco and the neighborhoods next door.

A neighbor floats a project (surf lessons, a bread subscription, an ocean safety course for parents, recruiting a neighborhood doctor) and sets the number of neighbors it takes to make it worth doing. Neighbors count themselves in. When the number is reached, it goes. SEND IT!

- **Local.** One neighborhood, a steward who says yes to each project before it goes up.
- **Flexible.** The threshold is people, not only dollars: subscribers, parents, people who would come. Backers can also pledge money or offer a hand.
- **Introduces neighbors to each other's projects.** Every backing and every shared link shows what else is building.
- **Highlights what made it.** Sent and live projects stay on the board.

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
