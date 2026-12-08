# Shared code blocks

Each game is still one self-contained `.html` file. These blocks are pasted into
the games (and, for `shop-sync.js`, the hub and the save editor) between marker lines:

    // ==== shared/menu.js: ... ====
    ...
    // ==== end of shared/menu.js ====

To change one: edit the file here, run `node tools/sync-shared.js`, and commit
both. `node tools/check.js` (run on every pull request) fails if a copy differs.

| File | What it is | Pasted into |
| --- | --- | --- |
| `cabinet.js` | cabinet frame, touchpad halves, ability slots (after each game's `CAB` settings) | every game |
| `menu.js` | game menu, haptics, save/resume, leaderboards, How to Play, CONTROLS (after each game's `MENU` settings and art helpers) | every game |
| `world-board.js` | the world board outbox and fetches | every game |
| `shop-sync.js` | shop progress sync across linked devices | the RPG games, the hub, the save editor |

The files here are not loaded on their own (they use each game's globals).
