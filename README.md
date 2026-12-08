# RetroArcade

A collection of original retro arcade-style games for iPhone and iPad, played from one launcher.

## Layout

```
index.html            arcade hub: pick a game, read how to play, see top scores
games/                one self-contained .html file per game
  spore-storm.html    Spore Storm: shoot the crawling bug through a mushroom field
  hive-heist.html     Hive Heist: sip nectar in a hive maze while hornets give chase
  dusk-defender.html  Dusk Defender: hold the moon against a marching swarm, mini-bosses and the Gloam Mother
  vortex-vanguard.html Vortex Vanguard: break a diving swarm, dodge snare beams, win back wingmates
  meteor-mayhem.html  Meteor Mayhem: spin, thrust and shatter drifting meteors while dodging alien raiders
  lantern-lair.html   Lantern Lair: top-down crypt shooter with level-up boons, the Ember Forge and Ranger Rank
_shelved/             games taken offline for now (GitHub Pages doesn't serve folders starting with _)
  burrow-bound.html   Burrow Bound (Frogger-style)
  turf-thunder.html   Turf Thunder (football)
shared/               code blocks pasted into every game (cabinet frame, menu, world board, shop sync); see shared/README.md
tools/
  check.js            headless check of every game, the hub and the save editor (runs on every pull request)
  sync-shared.js      pastes shared/ into the games after you edit a shared block
  sync-guides.js      copies each game's HOW TO PLAY pages and sprites into the hub
  save-editor.html    edit or erase your own scores, achievements, shop data and world board entries; send gifts
                      (open tools/save-editor.html directly; Connor keeps it as its own Home Screen app)
server/               the shared world high-score board (Cloudflare Worker + D1)
  leaderboard-worker.js
  SETUP.md            step-by-step setup from an iPhone or iPad
```

## Playing

With GitHub Pages turned on (Settings → Pages → Deploy from a branch → main, / root), games are served at
`https://condor400.github.io/RetroArcade/games/<game>.html`.
Open one in Safari and use Add to Home Screen to play it full-screen.

## Adding a game

Put the file in `games/`, then add one entry to the `GAMES` list near the top of `index.html`
(id, title, file, blurb, colors, an 8x8 icon). The hub's HOW TO tab shows the game's own
HOW TO PLAY menu pages (text and character cards with their sprites) from the `GUIDES` block in
`index.html`; refresh it with `node tools/sync-guides.js` whenever a game's pages or sprites change. Games save their top 5 scores
in localStorage under `arcade.<game-id>.scores`, which the hub reads.
Also add the game's id to `GAMES` in `server/leaderboard-worker.js` so the world board accepts it.
Then run `node tools/check.js`: it plays every game headlessly and checks the game, hub and Worker lists agree.
GitHub runs the same check on every pull request.

## World board

When a game ends it adds the score to `arcade.<game-id>.outbox`, posts it to the board
with the player's initials (`arcade.player`, set in the hub) and saves the top 10 in
`arcade.<game-id>.world`, so the world record shows even offline. Scores that couldn't be
posted (offline, or no initials yet) wait in the outbox; the hub or the game posts them later.
The board's address goes in `LEADERBOARD_URL` at the top of `index.html` and of each game.
See `server/SETUP.md` to set the board up.

## Shelved games

A shelved game is kept ready but hidden. To bring one back:
1. Move its file from `_shelved/` to `games/`.
2. In `index.html`, delete the `shelved: true` line from its GAMES entry, then run
   `node tools/sync-guides.js` to copy its HOW TO PLAY pages into the hub.
3. In `server/leaderboard-worker.js`, delete `shelved: true` from its GAMES entry (its scores and achievements were kept).
