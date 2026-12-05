# World board setup (Cloudflare, from an iPhone or iPad)

The shared high-score board runs on a free Cloudflare Worker with a D1 database.
The hub (`index.html`) and every game talk to it. Scores played offline wait in
an outbox and are posted the next time a game or the hub is online.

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
  score cap, and its achievements to `ACHIEVEMENTS` (the same ids as the game's
  `ACHIEVEMENTS` list and the hub's `awards`), then paste and deploy again.
  Scores for unknown games are refused.
- **Limits** (all in the Worker's settings at the top): scores must be believable
  for the time played, initials are 3 letters A–Z, and one device can post at most
  30 scores per 10 minutes. Nobody can fully stop a determined cheater in a browser
  game, so this is meant for a board shared with friends.
- **Free plan:** 100,000 requests and 100,000 database writes a day — far more
  than a group of friends will use.

## Player profiles, achievements and trophies
The Worker also keeps player profiles. Paste the new code once and deploy: the
`players`, `unlocks`, `stats`, `days` and `relics` tables make themselves, and
old scores keep working.

- A profile is made the first time a player sets initials in the hub. There is
  no password: the phone keeps a secret key, and the **recovery code** shown on
  the hub's PROFILE → ME tab brings the profile back on another device.
- Initials are unique. Scores posted with initials that belong to a profile must
  come from that profile.
- Each upload carries the achievements earned in that game. The Worker only
  accepts one if the game's score passes the usual check and reaches the least
  score and play time listed in `ACHIEVEMENTS`. At most 20 a day per player.
- Arcade trophies and world-record relics are worked out here, never sent by the phone.

**Remove a cheater completely** (D1 → `arcade-scores` → **Console**). Find the id:
`SELECT id, name FROM players;` then, with their id in place of `abc123`:

```sql
DELETE FROM scores WHERE pid = 'abc123';
DELETE FROM unlocks WHERE pid = 'abc123';
DELETE FROM stats WHERE pid = 'abc123';
DELETE FROM days WHERE pid = 'abc123';
DELETE FROM relics WHERE pid = 'abc123';
DELETE FROM players WHERE id = 'abc123';
```

**Someone lost their recovery code:** they can't restore, but you can free their
initials so they can start again: `DELETE FROM players WHERE name = 'ABC';`
(their old scores stay on the board under those initials).
