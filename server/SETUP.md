# World board setup (Cloudflare, from an iPhone or iPad)

The shared high-score board runs on a free Cloudflare Worker with a D1 database.
Only the hub (`index.html`) talks to it. The games stay offline and leave their
finished scores in an outbox that the hub posts the next time it opens.

It's easier on an iPad, but everything works in Safari on an iPhone too.
Takes about 15 minutes.

## 1. Make a free Cloudflare account
Go to dash.cloudflare.com and sign up. The free plan is enough; no card needed.

## 2. Create the database
1. In the dashboard menu, open **Storage & Databases → D1 SQL database**.
2. Tap **Create Database**, name it `arcade-scores`, tap **Create**.
   (You don't need to type any SQL: the Worker makes its own table.)

## 3. Create the Worker
1. Open **Workers & Pages** → **Create application** → **Start with Hello World!** → **Get started**.
2. Name it `arcade-board` and tap **Deploy**.

## 4. Connect the database to the Worker
1. Open the `arcade-board` Worker → **Bindings** tab → **Add binding**.
2. Pick **D1 database** → **Add binding**.
3. **Variable name:** `DB` (capital letters, exactly). **Database:** `arcade-scores`.
4. Tap **Add binding**.

## 5. Paste in the leaderboard code
1. In GitHub (or Textastic), open `server/leaderboard-worker.js` and copy all of it.
   On github.com: open the file, tap **Raw**, then select all and copy.
2. Back on the Worker, tap **Edit code** (the `</>` icon).
3. Select everything in `worker.js`, paste over it, then tap **Deploy**.

## 6. Check it works
Open the Worker's address in Safari. It looks like
`https://arcade-board.<your-name>.workers.dev`. You should see
`{"ok":true,"games":["spore-storm","hive-heist","dusk-defender","prism-pounder","vortex-vanguard","meteor-mayhem"]}`.

## 7. Point the arcade at it
Send that address to Claude, who will put it in `LEADERBOARD_URL` in the hub
(`index.html`) and in each game. Once GitHub Pages updates, the hub's footer asks
for your initials, each game posts its score at game over, and each game's
**WORLD** tab in the hub shows the top 10.

## Looking after the board
- **Delete a fake score:** D1 → `arcade-scores` → **Console**, then run
  `SELECT id, game, name, score FROM scores ORDER BY score DESC LIMIT 20;`
  and `DELETE FROM scores WHERE id = 123;` with the bad row's id.
- **Adding a new game:** add its id to `GAMES` at the top of the Worker, with a
  score cap, then paste and deploy again. Scores for unknown games are refused.
- **Limits** (all in the Worker's settings at the top): scores must be believable
  for the time played, initials are 3 letters A–Z, and one device can post at most
  30 scores per 10 minutes. Nobody can fully stop a determined cheater in a browser
  game, so this is meant for a board shared with friends.
- **Free plan:** 100,000 requests and 100,000 database writes a day — far more
  than a group of friends will use.
