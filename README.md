# Family Game Night

Multiplayer party games you play from your phones. One person starts a room, everyone else joins with the 4-letter code (or the share link).

Games:
- **Imposter** (3–10 players): everyone gets the same secret word except the imposter. Give clues, vote, catch them. Clues can be spoken (same room) or typed (remote).
- **Gem Market** (2–4 players): collect gems, buy cards that give permanent discounts, attract nobles, first to 15 points.

## Run locally

```
npm install
npm start
```
Open http://localhost:3000 on a few browser tabs to try it.

`npm test` runs simulated players through full games of both.

## Deploy on Render

1. Push this folder to a GitHub repo.
2. In Render: New → Blueprint → pick the repo. It reads `render.yaml` (free web service, `node server.js`).
3. Share the `onrender.com` URL with the family.

Free tier notes: the app sleeps after ~15 minutes idle, so the first visit takes about a minute to wake. Rooms live in memory, so a sleep or redeploy ends any open game.

## Adding a game

Create `games/<name>.js` exporting `{ minPlayers, maxPlayers, create(players, options), action(state, playerId, action, ctx), view(state, playerId) }`, register it in `server.js`, and add a view in `public/app.js`. The server holds the real game state and only sends each player what they're allowed to see.
