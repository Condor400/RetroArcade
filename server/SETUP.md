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
2. Tap **Create Database**, name it `arcade-board`, tap **Create**.
   (You don't need to type any SQL: the Worker makes its own table.)

## 3. Create the Worker
1. Open **Workers & Pages** → **Create application** → **Start with Hello World!** → **Get started**.
2. Name it `arcade-board` and tap **Deploy**.

## 4. Connect the database to the Worker
1. Open the `arcade-board` Worker → **Bindings** tab → **Add binding**.
2. Pick **D1 database** → **Add binding**.
3. **Variable name:** `DB` (capital letters, exactly). **Database:** `arcade-board`.
4. Tap **Add binding**.

## 5. Let GitHub deploy the code (no pasting)
The Worker code lives in this repo (`server/leaderboard-worker.js`, with its
settings in `server/wrangler.toml`). Connect the Worker to GitHub once, and
Cloudflare deploys it every time the code changes on `main`.

1. Open **Workers & Pages** → `arcade-board` → **Settings** → **Builds** → **Connect**.
2. Pick **GitHub**. If asked, sign in to GitHub and install the Cloudflare app
   on `Condor400/RetroArcade` (choosing only that repo is fine).
3. Fill in:
   - **Repository:** `RetroArcade`, **branch:** `main`
   - **Advanced settings → Path** (the root directory): `server`, with no `/*`
   - **Build command:** leave empty
   - **Deploy command:** `npx wrangler deploy` (the default)
   - **Enable Preview builds:** leave unchecked
   - **API token:** leave empty (Cloudflare makes one)
4. Tap **Connect** (or **Save**).
5. Optional: back in **Settings → Builds**, under **Build watch paths**, set **Include paths** to `server/*` so only
   Worker changes trigger a deploy.
6. To deploy right now, open the Worker's **Deployments** tab, or push any change
   to `server/`. A build takes about a minute; its log is under **Deployments → View build**.

There is no API token or secret to copy: Cloudflare makes its own.

**Stopgap without GitHub:** tap **Edit code**, tap inside the code, long-press,
choose **Select All**, then paste and tap **Deploy**. Pasting replaces the
selection in one go, so there's no need to delete the old code first.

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
- **Delete a fake score:** D1 → `arcade-board` → **Console**, then run
  `SELECT id, game, name, score FROM scores ORDER BY score DESC LIMIT 20;`
  and `DELETE FROM scores WHERE id = 123;` with the bad row's id.
- **Adding a new game:** add its id to `GAMES` at the top of the Worker, with a
  score cap, and its achievements to `ACHIEVEMENTS` (the same ids as the game's
  `ACHIEVEMENTS` list and the hub's `awards`). Once that merges into `main`,
  Cloudflare deploys it by itself.
  Scores for unknown games are refused.
- **Anti-cheat is OFF for now** (`ANTI_CHEAT = false` at the top of the Worker,
  since 2026-12-06). Set it to `true` and merge to switch it all back on: scores
  must then be believable for the time played (each game's `maxRate`/`grace` cap,
  games up to 4 hours), one device can post at most 30 scores per 10 minutes,
  a player can earn at most 20 achievements a day, and achievements need their
  minimum score and play time.
- **Always checked**, whatever the switch: known game id, initials are 3 letters
  A–Z, scores are whole positive numbers, and the profile key, so nobody can post
  under someone else's profile. Nobody can fully stop a determined cheater in a
  browser game, so this is meant for a board shared with friends.
- **Free plan:** 100,000 requests and 100,000 database writes a day — far more
  than a group of friends will use.

## Player profiles, achievements and trophies
The Worker also keeps player profiles. Once the code is deployed, the
`players`, `unlocks`, `stats`, `days` and `relics` tables make themselves, and
old scores keep working.

- A profile is made the first time a player sets initials in the hub. There is
  no password: each device keeps its own secret key. Typing the **recovery code**
  (PROFILE → ME → USE CODE) on an iPad or another phone links that device too;
  every linked device keeps working at the same time (up to 10 per profile).
- Initials are unique. Scores posted with initials that belong to a profile must
  come from that profile.
- Each upload carries the achievements earned in that game. The Worker only
  accepts one if the game's score passes the usual check and reaches the least
  score and play time listed in `ACHIEVEMENTS`. At most 20 a day per player.
- Arcade trophies and world-record relics are worked out here, never sent by the phone.

**Remove a cheater completely** (D1 → `arcade-board` → **Console**). Find the id:
`SELECT id, name FROM players;` then, with their id in place of `abc123`:

```sql
DELETE FROM scores WHERE pid = 'abc123';
DELETE FROM unlocks WHERE pid = 'abc123';
DELETE FROM stats WHERE pid = 'abc123';
DELETE FROM days WHERE pid = 'abc123';
DELETE FROM devices WHERE pid = 'abc123';
DELETE FROM relics WHERE pid = 'abc123';
DELETE FROM players WHERE id = 'abc123';
```

**Someone lost their recovery code:** they can't restore, but you can free their
initials so they can start again: `DELETE FROM players WHERE name = 'ABC';`
(their old scores stay on the board under those initials).

**Unlink a lost device:** `DELETE FROM devices WHERE pid = 'abc123';` signs out
every device linked with the code (the first device stays). Each one can link
again with the recovery code.
