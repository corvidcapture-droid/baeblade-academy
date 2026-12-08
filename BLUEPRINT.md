# Baeblade Academy — party edition blueprint (v1, December 2026)

A snapshot of the system exactly as it ran for the Baeblade Academy party. Saved on GitHub as the branch `party-edition-v1` (this repo).

## Architecture
- **Front end:** one static single-page app in vanilla JS (`index.html`, `app.js`, `defaults.js`, `styles.css`, `qrcode.js`). There is no build step. Routes: `#play` (guests), `#admin` (host, PIN), `#arena` (TV), `#live` (team quiz), `#bet` (audience betting), `#invite.ID.PIN`.
- **Hosting:** GitHub Pages, from the `main` branch root.
- **Data and live sync:** Supabase, using one table `public.kv(key text primary key, value jsonb, updated_at timestamptz)` with open RLS and realtime. The schema is in `supabase-setup.sql`. Connection details are in `config.js`; blank them to run offline on one device (localStorage).
- **Store keys:**
  - single keys: `settings`, `questions`, `charq`, `teams`, `arena`, `liveq`, `live`, `match`, `tourney`, `challenges`, `bans`, `chaos`
  - prefixed collections: `blader:<id>`, `ans:<qid>:<bid>`, `join:<bid>`, `punter:<id>`, `bet:<matchId>:<punterId>`
- **Content versioning:** `settings.contentVersion` is migrated forward in `Store.seed()` (`defaults.js` is currently on v6).

## Features in this edition
- **Guests:**
  - invite links or self-join
  - profile quiz: experience level plus 12 personality questions, which set stats, Beyblade type and archetype (weighted by how often each archetype is offered)
  - photo upload
  - first-come type slots that spill over to the next-strongest stat
  - one-time archetype perk shown on the profile
- **Teams:**
  - groups of 3, generated so each has one Beginner, one Intermediate and one Expert where possible
  - manual moves and launch order
  - one Wildcard (villain) team of up to 4, left out of regeneration
- **Matches:**
  - team vs team, first to 7; Spin +1, Burst +2, Over +2, Extreme +3
  - rotating launch order with an optional secret reshuffle after each full rotation
  - perk bonus points, Undo, and a winner screen showing the whole team
- **Tournament:** Swiss rounds (default 3, no rematches, byes), standings, and a final between the top two.
- **Wildcards:**
  - challenge any team between matches; ban one part per beaten Blader for the day
  - 7 multi-use chaos cards: Shuffle, Hex, Sabotage, Bribe, Sensory Interference, Retailer's Roulette, Gambler's Divination (6-outcome wheel)
- **Audience betting:**
  - 5 bets each (adjustable), locked in on the phone, closed by the host or at the first point
  - winner pick plus a random side question; underdog and Wildcard/Bribe multipliers; a shot for a wrong pick
  - 1st and 2nd prizes, with ties settled by a Beyblade match
  - nobody can bet on their own team's match
- **Challenges:** optional, between matches, winner only, one part swap per member (Attack = Super Smash Bros., Balance = bizarre trivia).
- **TV (arena):** screens for Lobby, Match, Standings, Betting (with QR), Team reveal, Team quiz, Battle and Message. Host controls sit under the TV, there's a screen picker, and the page reloads itself when a new version is deployed.
- **Admin:**
  - tabs for Setup, Bladers, Questions, Teams, Tournament, Betting, Challenges, Team quiz and Arena
  - CSV import/export
  - full JSON backup and restore

## Printed material (made alongside the site)
- **Wildcard chaos cards:** 63 × 88 mm, A4 print sheets. Source: `Wildcard chaos cards/Source/make_cards.py` on the host's computer.
- **Signs (Claude design canvas "Baeblade Academy podium signs"):**
  - 1st, 2nd and 3rd place signs
  - Champions trophy sign
  - snack table sheet and Vegan sign
  - five parts box signs
  - Gambler's Divination wheel (95 mm)

## Restoring this edition
1. Check out the branch: `git checkout party-edition-v1`. Or, on GitHub, switch to that branch and use Code → Download ZIP.
2. Create a Supabase project, run `supabase-setup.sql`, and put the project's URL and publishable key in `config.js`.
3. Publish the folder (GitHub Pages or any static host).
4. Admin (PIN from settings) → Setup → **Restore backup** with the saved `Baeblade_Backup_*.json` to bring back the party's data.
