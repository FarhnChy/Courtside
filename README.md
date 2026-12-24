# Courtside

Courtside helps NBA fans follow games and manage a private fantasy basketball league with friends. When a player is ruled out, you can check how often his team plays over the next seven days, compare possible replacements, and set your lineup.

[Open Courtside](https://courtside-nba-stat-tracking.vercel.app/) · [Explore Fantasy Intel](https://courtside-nba-stat-tracking.vercel.app/#fantasy) · [Run locally](#run-locally)

![Courtside’s NBA free-agent tracker showing player filters, availability, and season statistics](docs/screenshots/readme-desktop.webp)

## What you can do

- **Follow a game.** Browse the daily scoreboard, open a box score, and follow the play-by-play.
- **Research a lineup decision.** Filter injury reports by team or status in Fantasy Intel. Check the next seven days of games and compare teammates who play the same position.
- **Run a private league.** Invite friends, hold a snake draft, set daily lineups, and manage waivers and trades. Head-to-head matchups use NBA box scores. [League setup and scoring rules](docs/fantasy.md)
- **Track roster moves.** Look up players, standings, and team rosters. Explore trades, free agents, contracts, and salary-cap information. [Transaction sources and coverage](docs/moves-tracker.md)

## How it works

| Layer | Responsibility |
| --- | --- |
| Browser | HTML, CSS, and JavaScript in `public/` handle navigation, filters, and player views. React and TypeScript components in `frontend/` render league standings and the Fantasy Intel summary. |
| Node.js API | `server.js` handles browser requests. Modules in `lib/` fetch and normalize NBA data, cache responses, and check game results before finalizing fantasy scores. |
| League storage | `lib/fantasy-store.js` saves leagues to local files during development or shared Upstash Redis storage when configured. |

Vercel routes API requests through `api/index.js` to the same Node.js handler. See the [architecture guide](docs/architecture.md) and [background updates](docs/background-updates.md) for details.

## Run locally

Install Node.js 18 or newer and npm, then run the following commands.

```sh
git clone https://github.com/FarhnChy/Courtside.git
cd Courtside
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The development command builds the React components before starting the server. On Windows PowerShell, use `npm.cmd` if script execution is blocked.

**Try a lineup decision.** Open the [local sample-data demo](http://localhost:3000/?demo=1#fantasy), find Alex Morgan, and check Boston’s upcoming schedule. Select **Explore possible replacements** and compare Jordan Reed with Casey Brooks. The demo uses fictional data so you can try it even on a day without NBA games.

Run `npm test` to build the frontend and check the API, data feeds, and fantasy rules. For an optional desktop and mobile walkthrough, run `node test/fantasy-browser.js` after the build with Node.js 22+ and Edge or Chromium installed.

## Current work

- Verify that scoring recovers from delayed box scores and feed outages without losing previously saved results.
- Test simultaneous roster changes and league persistence with 5–10 managers.
- Refine player comparisons, mobile navigation, and animations as more of the interface moves to React and TypeScript.

---

Courtside is an independent project unaffiliated with the NBA or ESPN. Team names and logos belong to their respective owners.
