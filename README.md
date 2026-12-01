# Card & Tile Games Bot for Telegram (Big 2 and Dominoes)

A Telegram bot for **Big 2** and **Dominoes** with **2 to 4 players** in a group, or one player against the CPU. Play through Telegram’s inline picker. Each player sees their own hand, and everyone sees the shared table.

## Games

| Game | Players | Summary |
|---|---|---|
| Big 2 | 2-4 | Shed all your cards first. Beat the last play with the same type of hand. |
| Dominoes | 2-4 | Double-six set. Match the ends of the chain and empty your hand first. |

See the [Big 2 rules](#big-2-rules) and [Dominoes rules](#dominoes-rules) for the full game specifications.

## How a game looks to players

1. Someone adds the bot to a group.
2. A player sends `/new` and picks **New Big 2** or **New Dominoes**. Typing `@yourbot` also offers these choices in inline mode.
3. The selection posts a lobby message with **Join**, **Start** and **Leave** buttons. The player who opened the lobby is the host and has already joined.
4. The host presses **Start** once at least 2 players have joined.
5. The lobby becomes the table, with the current turn, last play or domino chain, hand counts, and a **Show cards** button.
6. Press **Show cards** to see your whole hand as a sticker grid. Tap a playable card or tile to play it. Tapping an item you cannot play by itself only posts how many cards or tiles each player has. If a tile fits both ends, its two stickers are marked **Left** and **Right**. In Big 2, choose **Pairs**, **Triples**, or **Five cards** to see legal combinations of that size. Tap one spread to play the entire combination.
7. The table announces the winner or a blocked-game draw.

Type `/` in a group to open Telegram’s command menu. For games opened with `/new`, use `/join` and `/leave` while the lobby is open. The host can use `/start` to start and `/end` or `/terminate` to close the game. Games opened through inline mode use their table buttons because Telegram does not give inline results a group chat ID. In the bot’s private chat, `/leave` lets you leave your current game, including games opened inline. Leaving a group match in progress requires confirmation and ends it for everyone. `/end` and `/terminate` close a game you host or end CPU practice.

### Practice against the CPU

Open the bot in Telegram, send `/start`, tap **Play CPU**, and choose **Big 2 vs CPU** or **Dominoes vs CPU**. A private practice game starts directly from the menu. You can also type `@yourbot cpu` in a group to start a solo game there. If you’re already in a group game, leave its lobby or finish the game before starting practice.

Use **Show cards** to play. The CPU takes its turns automatically using the same rules, choosing the strongest legal Big 2 play or a matching domino with the highest pip total. If it cannot place a tile, it draws or passes as the rules allow. Tap **End practice** to leave early and free your seat for another game.

In private practice, the CPU posts single cards and tiles as stickers. Big 2 combinations appear as one image with the cards side by side. The bot follows with a turn summary and a fresh **Show cards** button. In Dominoes the summary shows the chain and both open ends, including the orientation of each placed tile.

## Tech stack

- Node.js 20+ with TypeScript in strict mode
- [grammY](https://grammy.dev) (Telegram bot framework)
- Neon (serverless Postgres) for game state
- Vercel for the production webhook and Big 2 spread images
- `sharp` for any image processing

## Project structure

```
.
├── README.md
├── .env.example
├── package.json
├── vercel.json                # production build and function region
├── api/
│   ├── webhook.ts            # authenticated Telegram updates on Vercel
│   └── big2-spread.ts        # renders side-by-side card combinations for Telegram
├── db/
│   └── schema.sql            # games, players, active seats, move receipts and sticker IDs
├── src/
│   ├── bot.ts                # grammY bot setup and handlers
│   ├── games/
│   │   ├── big2/             # Big 2 rules, hand evaluation, legal plays
│   │   └── dominoes/         # Dominoes rules, legal plays
│   ├── lobby.ts              # create, join, start, leave
│   ├── group-commands.ts     # slash commands and group lobby creation
│   ├── inline.ts             # inline_query and chosen_inline_result handling
│   ├── inline-results.ts     # hand, action and combination picker results
│   ├── move.ts               # move IDs and transactional validation
│   ├── render.ts             # table and lobby message text
│   ├── db.ts                 # Neon connection and transactions
│   ├── game-store.ts         # game records, row locks and active seats
│   └── stickers.ts           # file_id lookup
├── scripts/
│   ├── build-stickers.ts     # draws ranks, suits and dots on the base art, exports WebP
│   ├── delete-webhook.ts     # switch the bot back to polling
│   ├── migrate.ts            # applies the database schema in Neon
│   ├── set-webhook.ts        # register the deployed endpoint with Telegram
│   ├── set-commands.ts       # register Telegram command menus
│   ├── upload-stickers.ts    # sync face sticker packs and save file IDs
│   ├── upload-picker-stickers.ts # create separate action and direction packs
│   └── dev.ts                # local long-polling runner
└── assets/
    ├── art/                  # AI-generated base artwork (blank card face, blank domino tile)
    ├── sticker-contact-sheet.png  # preview of all 80 face stickers
    └── stickers/
        ├── cards/            # 52 card faces (512 px WebP, transparent)
        └── dominoes/         # 28 domino faces (512 px WebP, transparent)
```

## Sticker files

The 52 approved card faces and 28 domino faces live in `assets/stickers/`. Keep their names and contents intact. Display additional controls and direction markers with separate picker assets. The face sets contain no card or tile backs.

- Size: 512 px on the longest side, transparent background, WebP (or PNG), under 512 KB each. Check the current Telegram sticker limits in the Bot API docs.
- Cards: `{rank}{suit}.webp`
  - Ranks: `3 4 5 6 7 8 9 T J Q K A 2`
  - Suits: `D` diamonds, `C` clubs, `H` hearts, `S` spades
  - Examples: `3D.webp`, `TH.webp`, `2S.webp`
- Dominoes: `{low}-{high}.webp`
  - Examples: `0-0.webp`, `3-5.webp`, `6-6.webp`

The card faces display `10` for rank `T`. Domino tiles show the lower pip count on the left.

### Sticker artwork

The [contact sheet](assets/sticker-contact-sheet.png) shows all 80 approved faces. The source artwork is `assets/art/card-face.png` (a blank bordered card) and `assets/art/domino-face.png` (a blank horizontal tile with a center divider). The [bot avatar](assets/art/avatar.png) is in the same directory.

If a replacement art set is explicitly requested, generate only the blank bases with the built-in image tool in the same deep blue and gold style. Run the build script on draft artwork to draw ranks, red hearts and diamonds, black clubs and spades, and exact domino pips. It adds transparent rounded corners and exports portrait cards and landscape tiles. Review a contact sheet for completeness, accuracy and readability, and get owner approval before replacing any approved faces.

`npm run stickers:upload` creates or updates the two face packs. Pack names end in `_by_<bot username>`, and each sticker has an emoji. The script reads the packs back, records Telegram file IDs by face key, and adds missing faces on repeat runs. `npm run stickers:picker` creates the separate action and placement packs, which the bot loads by name. Keep their sticker order intact. Consult the Telegram Bot API when changing pack formats or upload behavior.

## Setup

### 1. Create the bot in BotFather

In Telegram, open `@BotFather` and send:

1. `/newbot` and follow the steps. Copy the token.
2. `/setinline` and choose your bot. Set a placeholder such as "Show your cards".
3. `/setinlinefeedback` and choose your bot. Set it to **100%**. Without this, the bot is not told which result a player picked.
4. `/setjoingroups` and make sure it is **Enabled**.

### 2. Environment variables

Copy `.env.example` to `.env`, then fill in the four local settings. Get the database URL from **Connect** in your Neon project.

```
BOT_TOKEN=             # from BotFather
BOT_USERNAME=          # without the @
BOT_OWNER_ID=          # your Telegram user id, owns the sticker packs
DATABASE_URL=          # Neon connection string
WEBHOOK_SECRET=        # shared secret for the Vercel webhook
WEBHOOK_URL=           # public HTTPS production URL ending in /api/webhook
```

Never commit `.env`. It is listed in `.gitignore`.

### 3. Install and run locally

```sh
npm ci
npm run db:migrate         # create tables in Neon
npm run stickers:upload    # upload missing stickers and record file IDs
npm run stickers:picker    # create the Draw, Pass, Play hand and directional sticker packs
npm run commands:set       # register the Telegram slash menus
npm run dev                # local long polling (no webhook set)
```

The bot verifies its username against Telegram and expects both face packs and the picker packs before polling. To return to polling from a production deployment, run `npm run webhook:delete` before `npm run dev`. This preserves pending updates.

Use **two Telegram accounts** in a group. Start each game through inline mode, join with the second account, and play to a winner or a Dominoes draw. Check that a non-host cannot start, the waiting player sees a status message, and an old move selection leaves the table state unchanged.

### 4. Deploy to Vercel

1. Run the Neon migration and both sticker upload commands for the bot and database the deployment will use.
2. Run `vercel link` to select the project. In its **Production** environment, set `BOT_USERNAME` and add `BOT_TOKEN`, `DATABASE_URL` and `WEBHOOK_SECRET` as sensitive variables. Use a randomly generated secret, such as 32 bytes encoded as hex, and put the same value in your local `.env`.
3. Run `vercel deploy --prod`. Set `WEBHOOK_URL` in your local `.env` to the production domain plus `/api/webhook`. The endpoint must be reachable by Telegram over public HTTPS.
4. Stop any local polling process, then run `npm run webhook:set`. The script checks that Telegram has registered the URL and all four update types.
5. Send `/start` to the bot in Telegram. Then open the bot inline in a group and pick a game to check that chosen-result feedback reaches the webhook.

### 5. Replace an exposed bot token

In BotFather, send `/revoke` and choose your bot. Update `BOT_TOKEN` in your local `.env` and in Vercel, redeploy, and run `npm run webhook:set` again. The bot retains its username and sticker packs.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Run locally with long polling |
| `npm run db:migrate` | Create or update database tables |
| `npm run stickers:build` | Render draft WebP faces from the blank bases |
| `npm run stickers:upload` | Create sticker packs and save sticker file_ids |
| `npm run stickers:picker` | Create the separate sticker packs used for picker controls and placement |
| `npm run commands:set` | Register slash commands for groups and private chats |
| `npm run webhook:set` | Register the production endpoint, secret and update types |
| `npm run webhook:delete` | Remove the webhook and preserve pending updates |
| `npm run build` | Type-check and build |

## Telegram and game state specification

- **Show cards** uses Telegram's sticker grid. Big 2 shows up to 50 spreads per page for the selected size. When following a play, only combinations of the same size can beat it. An older table’s **Playable combinations** or **Build Big 2 hand** button opens the size menu.
- Telegram fetches spread images from the public Vercel domain. In local polling, set `WEBHOOK_URL` to a deployment with the spread endpoint to enable the previews. If no public URL is configured, the combination picker shows labeled text choices.
- Inline queries and chosen-result updates use the Telegram user ID to identify the player’s active game. Answers use `is_personal: true` and `cache_time: 0`. The inline picker offers new game results to players without an active game.
- When it is another player’s turn, hand selections only post counts. In Dominoes, **Draw** appears once per turn while the boneyard has tiles, even if a tile already fits. Open **Show cards** again to play any matching tile or **Pass**. **Draw** and **Pass** are stickers in the picker and post text in chat. The drawn tile stays private. Big 2 has no draw pile.
- Selected cards, tiles and combinations can appear in chat before Telegram notifies the bot. An expired selection can still appear with a **Move not applied** button. The database and shared table reflect only accepted moves.
- Inline queries and chosen-result updates do not provide the group ID. The bot scopes moves to the player's active game. The original table is updated even if a player opens inline mode in another group.

The bot uses one shared table per game. It edits the table after moves and lobby changes to show the turn, public plays, hand counts and outcome. **Show cards** opens an inline query in the current chat. For inline lobbies, the creation result includes an inline keyboard so Telegram returns an `inline_message_id` to store and edit. Tables posted directly by the bot use their `chat_id` and `message_id`.

Moves carry the game ID, game version and action in a compact result ID. A transaction loads the game under `SELECT … FOR UPDATE`, then checks the player’s seat, turn, game version and the engine’s rules. Stale or invalid moves leave the game state unchanged. Chosen-result replay is recognized by game version, user and inline message.

Telegram must have inline mode and group joining enabled, with inline feedback at 100%. Both webhook and polling subscribe to `message`, `callback_query`, `inline_query` and `chosen_inline_result`. The production webhook verifies Telegram’s secret token header before processing updates.

### Data model

| Table | Contents |
|---|---|
| `games` | Game type, host, game state in JSONB, version, table target, timestamps and status (`lobby`, `playing`, `finished` or `abandoned`) |
| `game_players` | Player IDs, display names and seat order |
| `user_active_game` | One active game per Telegram user |
| `accepted_inline_moves` | Accepted inline move receipts for duplicate delivery handling |
| `stickers` | Telegram file ID and stable file identity by set and face key |

Keep private hands in game state. The public table exposes hand counts and accepted plays. A player can belong to one active game at a time. Only the host can use the start and end controls. Any participant can confirm a forfeit from the bot’s private chat, which closes a group match in progress. If a host leaves before the game starts, the earliest remaining player becomes host. Games expire after 24 hours without activity and are marked abandoned when someone next interacts with them.

## Big 2 rules

Use a standard 52-card deck with no jokers. Deal 13 cards to each player, leave the remainder unused, and ensure the 3♦ is dealt even with two or three players. The player with 3♦ opens, and the opening play must include it.

- Rank order from low to high is **3 4 5 6 7 8 9 10 J Q K A 2**.
- Suit order from low to high is **diamonds, clubs, hearts, spades**.
- A single compares by rank, then suit. A pair must share a rank and compares by rank, then its higher suit. A triple must share a rank and compares by rank.
- Five-card hands compare by category first, from weakest to strongest as shown below. Four cards by themselves are not a legal play.

| Five-card category | Cards | Tie-break within category |
|---|---|---|
| Straight | Five consecutive ranks, from 3–4–5–6–7 through 10–J–Q–K–A, with no wrapping and no 2 | Highest card, then suit |
| Flush | Five cards of one suit | Highest card, then suit |
| Full house | A triple and a pair | Rank of the triple |
| Four of a kind | Four cards of the same rank and one other card | Rank of the four |
| Straight flush | A straight in one suit | Highest card, then suit |

Follow the last play with a stronger hand of the same size. Any higher five-card category beats a lower one. Players may pass when following a play and sit out until everyone else has passed or the game ends. When everyone other than the last player to play has passed, that player leads a new round with any legal hand. The lead cannot pass. The first player to empty their hand wins.

Straight and flush tie-breaks live together in `src/games/big2/cards.ts`.

## Dominoes rules

Use all 28 double-six tiles, from 0–0 through 6–6. Deal seven tiles to each player. This leaves 14 tiles in the boneyard for two players, seven for three players and none for four players.

1. The highest dealt double opens. If no player has a double, the largest dealt pip total opens, with the larger side breaking ties. Place the opening tile in the middle.
2. On later turns, match the pip count on one of the two open ends. Doubles follow the same placement rules as other tiles. If a tile can go on both ends, choose the left or right sticker.
3. After the opening play, you can draw one tile per turn while the boneyard has tiles, even if you already have a match. After drawing, either play a matching tile from your hand or pass. With an empty boneyard and no match, you can pass without drawing.
4. The first player to play their last tile wins. A blocked game ends after every player is forced to pass in succession with an empty boneyard and no match. Lowest remaining pip total wins, with a tie for lowest declared a draw. A voluntary pass does not count toward a blocked game.

The table shows the oriented chain (for example, `[6|4][4|4][4|1]`), the pip count at each open end, and the number of tiles in the boneyard.

## Development and acceptance

- Keep game engines pure and separate from Telegram and Postgres. Write small TypeScript modules and keep player-facing text in `src/render.ts` for translation. Log errors without leaking credentials and return an appropriate Telegram or webhook response.
- Use the existing stack and stick to requested features. Document any rule choices in this README. Keep real money, payments and gambling out of the bot.
- Keep tokens and connection strings in ignored local environment files or production environment variables. Keep `.env.example` free of real values.
- Verify by playing the bot manually. Do not add automated tests or a test framework. Complete a full two-player game of each type in a Telegram group and verify games with three and four players. Check lobby controls, private hands, rejected stale moves, valid combinations, draw and pass, and winner announcements. Confirm both local polling and the Vercel webhook work.
