# Duplicate Poker

Hold'em tournaments where the cards don't decide who wins. Every table plays the same boards. After each orbit
your stack is compared with the players who sat in your seat, with your cards, at the other tables.

## How a tournament runs

| Format | Players | Stages | Boards |
| --- | --- | --- | --- |
| Standard | 18 | 3 tables of 6 for 6 orbits, then 2 tables of 5 for 6 orbits | 66 |
| No cut | 18 | 3 tables of 6 for 12 orbits. Everyone is compared with everyone else once or twice, and plays each seat twice | 72 |
| Long | 18 | 3 tables of 6 for 8 orbits, then 2 tables of 5 for 8 orbits | 88 |
| Three-stage | 28 | 4 tables of 7 for 5 orbits, 3 tables of 6 for 5 orbits, 2 tables of 5 for 6 orbits | 95 |

- Changing the format of a listed tournament? Give its line in `src/schedule.js` a new `rev`, so moves from pages opened earlier are kept apart.
- Every table in a stage has the same number of players. The size changes only between stages.
- Stacks reset every orbit and carry from board to board inside it. Blinds are 1 and 2, plus a 2 big blind ante, and a full stack is 200. Events saved without a `bb` field were played with 5, 10 and 1,000 and keep those chips.
- **Points** decide places, cuts and masterpoints: an orbit's IMPs plus its matchpoints. Orbits add up, earlier stages included.
- **IMPs:** each comparison in your seat becomes 0 to 24 International Match Points (over 1 bb is 1, 100 bb is 16, 200 bb or more is 24), and the average counts. The scale is in `src/engine/imps.js`.
- **Matchpoints (MP):** 1 for each player in your seat you beat, ½ for each tie, added to the IMPs. An orbit can add 2 at most, so with more than 3 tables each is worth 2 divided by the number of players you're compared with. Overall they are also shown as a percentage, your share of the possible MP in each orbit averaged over all orbits. It splits ties in points, and after it "vs field", your big blinds won against the average of the others in your seat.
- Events keep the scoring they were saved with. Without `win`, IMPs alone decide them. Without `imps`, matchpoints do, on an earlier 16-step IMP scale.
- **Looking back at hands:** tap a board on the orbit result, or under "Look back at every hand" on the final result, to see all the cards and what each table did with them. Only finished orbits can be opened, so nobody sees cards they could still have to play.
- Bots fill every seat nobody takes.
- **Seat draw:** people get the starting seats that put them in the same seat at different tables most often, so they are compared with each other and not only with bots. The rotation itself doesn't change. Late entrants get the best seat left, and people are placed again after each cut. This applies to tournaments with `bots: 3` or later; earlier ones keep their random draw. See `src/engine/draw.js`.
- **Late entry:** until orbit 2 is over, a newcomer takes over a bot's seat at the next orbit break and scores −1 IMP and 40% of the possible MP for each orbit missed, which is −0.2 points with 3 tables. The numbers are `LATE` in `src/engine/tournament.js` and `MISSED_IMPS` in `src/engine/imps.js`.
- **Live games:** 30 seconds to act. The first time the clock runs out you check or fold. The second time in the same orbit a weaker stand-in bot takes over, and the table is told. Press "I'm back next orbit" to play again from the next orbit.
- **Switching apps:** a phone cuts the connection when the page is in the background. On return the page reconnects at once (`src/store/wake.js`), and if the table played on without you it goes straight to the current hand.

## Stand-alone games

Anyone can create a game with 6 to 120 deals, invite-only or public. Public games are listed at the bottom of the front page, under the official and player-created tournaments.
An invite-only game opens from its link or its six-character code; it is unlisted, not protected.

- Each player sits alone with the same five bots, in the same seat with the same cards, and plays at any time. There is no clock.
- Stacks reset every six deals. A deal count that doesn't divide by six ends with a shorter orbit, which counts in proportion to its deals.
- Scores compare you with everyone else who has played that orbit, so scores can move as more people play.
- They are saved next to the tournaments in Firestore with `format: "game"`, with each player's log under the same key as their seat.
- Every action is saved, the bots' included, and so are the bots' types. Changing the bots never alters hands already played.

## Player stats

VPIP, PFR, 3-bet, aggression and the rest are counted after every orbit and saved under the player's username, with no password.

During a tournament, tapping your place above the table opens the overall standings with everyone's VPIP and PFR in that event, bots included. They count scored orbits only, and leave out hands a bot or the clock played for a person.
Two people using the same name share one set of stats. Hands where the clock or the autopilot acted for the player are left out.
Every stat is also counted for each table size, because fewer players means looser play, and the stats page shows VPIP, PFR and 3-bet
for each size beside what the Balanced bot does there (`TYPICAL` in `stats.js`).

The front page box (average, tournaments, best finish) comes from the same records. For an account it is read from the server, so it is the same on every device. Without an account it covers only what that username played in this browser. Unfinished games and joined stand-alone games are also kept apart by username (`src/store/saved.js`).

The stats page can be limited to the last 1, 2, 3, 6 or 12 months. In events, the type beside a player's name comes from their last month of play.

After 500 hands a player is tagged with the player type they play most like. `npm run types` measures the bots with the same stats, which is
where the cut-offs in `playerType` come from, so run it again after changing the bots.

Each tournament's counts are saved as played, not worked out again later, because changing the bots changes how old logs replay.

## The coach

**Your coach** in the lobby turns a player's saved games into up to three things to work on.

- **Tendencies** are compared with the Balanced bot in this same game, not with cash-game averages, because the ante changes what is normal. VPIP, PFR and 3-bet are compared at the table sizes the player played. They show once a player has 500 hands, the same number as the player type tag (`TAG_HANDS` in `src/engine/stats.js`). A tendency also needs at least 10 chances and a gap that is unlikely to be luck.
- **Same cards** shows from the first scored orbit. It compares each board with the players who held the same cards in the same seat elsewhere, grouped by who folded and when.
- **Practice against your habits** seats you with five bots that adjust to those tendencies and learn more after every orbit. They stay out of tournaments. There, only the Balanced bots adjust to players, and all of them know the same: shown bot types, and play from finished orbits (`balanced.js`). Before 500 hands practice still works, but it doesn't list the player's habits. Practice isn't added to stats or averages.
- After changing the bots or charts, run `npm run baseline` to measure the Balanced bot again.

## Masterpoints

Official tournaments (`src/schedule.js`) award masterpoints to players with an account. The rules are in `src/engine/masterpoints.js` and the ranks are the American Contract Bridge League's.

- First place earns 1 for every person who plays. Each place down to 4th earns 70% of the place above it, and each one after that 85%. The top 40% of the field, bots included, are paid. `level: "special"` doubles an event.
- Bots add nothing to the value; they keep their places and earn nothing. People without an account add to the value but can't earn any.
- An account must play at least half of its orbits itself, and counts once however many seats it took.
- **After each official tournament** run `npm run award -- <tournament id>` and commit `src/awards.data.js` and `src/ratings.data.js`. It works the result out again, compares it with the saved one and checks who owns each username.
- Totals come from that file only. Pages can write to the database, so nothing there is added to a total. Until a tournament is recorded, its awards show as waiting to be confirmed.
- Player-created tournaments and stand-alone games award nothing, because anyone could set them up and fill them.

## Ratings

Ratings are Elo-style: a player's number goes up when they finish ahead of more of the field than their rating predicts, and down when they finish ahead of fewer. The method is in `src/engine/ratings.js`.

- 1500 is a new player, and the Balanced bot of version 5. 100 points more means finishing ahead 64% of the time in a standard tournament.
- Only places count, so changing the scoring doesn't move the scale. Longer events count for more.
- Each rating has a range that holds the true rating about 19 times out of 20. It narrows with play and widens slowly while a player is away. It is marked provisional while the range is over 90 points either way.
- It is Glicko's method, except that one tournament counts as at most 3 separate games and not 17, because one good night beats most of the field. In simulations plain Glicko's range held the true rating only 52% to 60% of the time, and this one 92% to 95%.
- **Only official tournaments count**, for people who played at least half of their orbits themselves. `npm run award -- <tournament id>` records the places in `src/ratings.data.js` along with the masterpoints, so commit both files.
- **Without an account** a player is told apart by name and browser (`guestKey`) and marked "no account", so typing someone else's name doesn't reach their rating. The site can't prove that a guest and a later account are the same person, so nothing moves by itself. When you know they are, add a line to `src/rating-links.data.js`.
- Everything is worked out again from that file, so the numbers in `RATING` can be changed at any time and past events follow.
- **After changing the bots**, run `npm run rate-bots -- <new version> <old version>`. It seats both versions together, so the new bots' ratings are on the same scale and people's ratings keep their meaning. Until then a new version uses the ratings of the one before it.

## Running it

```bash
npm install
cp .env.example .env   # Firebase values, needed only for live tournaments
npm run dev
npm test               # engine and tournament tests
npm run sim            # how each player type does over many hands
```

Games against bots need no server and are saved in the browser.

### Accounts
Anyone can play with just a username. An account (email and password) reserves one username, and only that account can then play under it or add to its stats.
Emails stay in Firebase Authentication; `names/` and `users/` in Firestore hold the username only. Usernames can't be changed.
To switch accounts on: Firebase console, Authentication, Get started, enable **Email/Password**, then publish `firestore.rules`.
Until both are done, sign-up says it isn't available or can't save a username, and playing without an account works as before.

### Admin view
**Admin** at the bottom of the lobby lists every live tournament with its players, orbit scores and standings. The password is in `src/ui/Admin.jsx` and ships with the site, so it keeps the page out of the way but does not protect the data. The final result is saved with each tournament when it ends, so later engine changes don't alter it.

### Live tournaments on Vercel

Vercel publishes `main` only. `vercel.json` turns off preview builds for `claude/` branches, because the free plan stops publishing after 100 builds in 24 hours and previews count.

Set the six `VITE_FIREBASE_…` variables in Vercel, then paste `firestore.rules` into Firebase console, Firestore Database, Rules.
Test-mode rules from the first setup stop working after 30 days, so an older database will refuse everything until you do this.

To list a tournament for everyone, add a line to `src/schedule.js`, with `bots` set to the current `BOTS` in `src/engine/profiles.js`. Anyone can also set one up from the lobby.
Adding `#<tournament id>` to the site address links straight to it. `#about` links to "What are duplicate poker tournaments?" (`src/ui/About.jsx`), which takes its numbers from the engine; update its text when the format or scoring changes.

`npm run build:claude` makes a single page for claude.ai, which uses the page's own storage instead of Firebase.

## How it works inside

A tournament is worked out from its seed, who holds which seat, and a log of what people did. Bot play is never stored, because
every device computes the same bot decisions. That also means someone who reads the code could work out hidden cards, so this
is for friendly games, not for prizes.

- `src/engine/orbit.js` one table: betting rules, side pots, busted players
- `src/engine/bots.js` bot decisions: opening charts before the flop, estimated ranges and pot odds after it
- `src/engine/profiles.js` player types and how often each is drawn
- `src/engine/charts.data.js` the Luckless Poker charts, and `src/engine/charts.tournament.js` the changes made to them from published tournament charts
- **Changing what beating a player adds:** change `WIN_BONUS` in `src/engine/imps.js` for new events, and add a line to `DAILY` in `src/schedule.js` from a day that hasn't been played. Events already set up keep theirs.
- **Changing the scoring:** each event stores the scoring it was set up with (`imps`, from `IMPS` in `imps.js`): the IMP scale and which score decides places. Give a change a new number and keep the old ones, or finished events get different results.
- **Changing the bots:** each tournament stores the bot version it was set up with (`bots`). Give any change to types, charts or bot decisions a new version in `profiles.js` and keep the old behaviour for the old number, or unfinished tournaments change while people are playing them. New tournaments must be created with `bots: BOTS`.
- `src/engine/tournament.js` formats, scoring, cuts, late entry
- `src/engine/imps.js` the IMP scale
- `src/engine/ratings.js` player ratings, with the bots' own in `bot-ratings.data.js`
- `src/engine/games.js` stand-alone games: same bots for everyone, replay and scoring
- `src/engine/draw.js` which starting seats people get
- `src/engine/movements.js` who sits where, made by `scripts/make-movements.mjs`
- `src/engine/hands.js` a finished board street by street, for looking back
- `src/engine/stats.js` what each player stat counts
- `src/engine/coach.js` what a player's tendencies mean and how boards went against the same cards
- `src/engine/exploit.js` how practice bots adjust to one player
- `src/store/` saving: browser only, Firebase, or claude.ai
- `src/ui/` screens
