# Family Game Night

Multiplayer games you play from your phones. One person starts a room, everyone else joins with the 4-letter code (or the share link). The host can add bots to fill seats.

## Games

| Game | Players | Bots |
| --- | --- | --- |
| Imposter: everyone gets the secret word except the imposter | 3–12 | yes (typed clues) |
| Would You Rather | 2–12 | yes |
| Most Likely To | 3–12 | yes |
| Family Trivia (paste your own questions too) | 1–12 | yes |
| Bluff: fake answers to weird facts, find the truth | 3–10 | yes |
| Same Page: one clue, guess the spot on a scale | 2–12 | yes |
| Word Spies: two teams, spymasters give one-word clues | 4–12 | yes |
| Spy Hunt: find the spy who doesn't know the location | 3–12 | no (spoken) |
| Sketch It: draw and guess | 2–12 | no |
| Draw Phone: telephone with drawings | 3–12 | no |
| Color Clash (Uno-style) | 2–10 | yes |
| Crazy Eights | 2–6 | yes |
| Hearts | 4 | yes |
| Spades (partners) | 4 | yes |
| Gem Market (Splendor-style) | 2–4 | yes |
| Ludo | 2–4 | yes |
| Mafia: app narrates night and day; mafia, doctor, detective, villagers | 5–12 | yes |
| Texas Hold'em (play chips, blinds double every 15 hands) | 2–9 | yes |

**Room chat:** tap the 💬 button in the lobby or during any game. Late joiners see the recent messages. The chat lives only in the server's memory, so it disappears when the room closes or the server restarts.

If someone's phone dies mid-game, the host can open **Menu → Bot plays for them** so the game keeps going. When they reopen the link they get their seat back.

## Run locally

```
npm install
npm start
```
Open http://localhost:3000 in a few browser tabs.

`npm test` runs bots through full games of every bot-capable game, scripted checks of the drawing and spy games, and a networked test with simulated phones.

## Deploy on Render

Render web service: build `npm install`, start `node server.js`, free instance. Pushing to `main` redeploys automatically.

Free tier notes: the app sleeps after ~15 minutes idle (about a minute to wake). Rooms live in memory, so a restart or redeploy ends open games.

## Adding a game

Create `games/<name>.js` exporting `{ minPlayers, maxPlayers, info, create(players, options, now), action(state, playerId, action, ctx), view(state, playerId) }` and optionally `botMove(state, botId, now)` and `tick(state, now)`. Register it in `games/index.js` and add a screen in `public/js/`. The server holds the real game state and only sends each player what they're allowed to see.
