# Baeblade Academy

**Live site:** https://corvidcapture-droid.github.io/baeblade-academy/  
**TV:** add `#arena` · **Admin:** add `#admin` · **Team quiz join:** add `#live`

Hosted free on GitHub Pages; live data in the Supabase project `baeblade-academy`. Content is edited in Admin. Site changes are pushed to this repository and go live in about a minute.

Party website: Blader profile quiz and photo on guests' phones before the party; type slots (first come, first served); groups of one Beginner, one Intermediate and one Expert; 1v1 match scoring on the TV; a live team quiz (guests scan a QR code to join). Everything is managed from an Admin panel. No coding needed.

## What guests do (nothing to install, no sign-up)

**Before the party** — they tap the personal invite link you send them (WhatsApp is perfect). It opens straight into *their* profile quiz. No name to pick, no PIN. 12 taps and they get their Blader card.

**At the party** — the TV shows a big QR code. They scan it with their phone camera, tap their name (skipped if they used the invite link on the same phone), and answer the team quiz questions on their phone while the TV shows the question, the countdown, the answer and the leaderboard.

Guests who aren't on your roster can type their name and join themselves (you can switch this off in Settings).

## What you do

### One-time setup (about 15 minutes, all free)
You need two free accounts. Guests need none.

**1. Database (Supabase) — makes every phone and the TV share the same data**
1. Sign up at https://supabase.com → **New project**. Any name, region: closest to you (e.g. Europe/Africa). Save the database password somewhere; you won't need it for this.
2. Left menu → **SQL Editor** → **New query**. Paste all of `supabase-setup.sql` → **Run**. You should see "Success".
3. Click **Connect** (top of the project page) or **Project Settings → API keys**. Copy:
   - the **Project URL** (looks like `https://abcdefgh.supabase.co`)
   - the **anon / publishable key** (a long string)
4. Open `config.js` in Notepad/TextEdit and paste them between the quotes. Save.

**2. Website (Netlify) — puts the site online**
1. Sign up at https://app.netlify.com (free).
2. Go to https://app.netlify.com/drop and drag the whole **baeblade-academy** folder onto the page.
3. Netlify gives you an address like `https://jolly-tiger-123.netlify.app`. To make it nicer: **Project configuration → Change project name** → `baeblade-academy` (if it's free) → `https://baeblade-academy.netlify.app`.
4. Open that address. The top bar should show a green **Live** pill.

**3. In the site's Admin** (PIN `1234` until you change it)
1. **Settings** → change the admin PIN → Save.
2. **Bladers** → check the names and add anyone missing. Guests upload their own photo at the end of the quiz; you can also add or replace one in Edit.
3. **Teams → Type slots** → enter how many Attack, Defense, Stamina and Balance places there are. Use **Re-apply slots** if people played before you set the numbers.
4. **Team quiz** → check the questions and add your own.
4. **Bladers → Copy all invite links** → paste into WhatsApp (or **Copy invite** per person for individual messages).

### On the day
1. Open `…netlify.app/#arena` on the TV (full screen). The lobby shows who has finished their profile, and a small QR for anyone who hasn't.
2. **Teams** tab → **Generate groups** (one of each level where possible; move people with the dropdowns). **Arena control → Reveal next team** for the dramatic reveal.
3. **Teams** tab → each team's launch order is the number next to each name; use ↑ to change it.
4. **Tournament** tab → **Draw round 1** (Swiss: random first round, later rounds pair similar records, no rematches). **Start next match**; score team vs team with Spin +1, Burst +2, Over +2, Extreme +3 while Bladers rotate in launch order (A1 v B1, A2 v B2, A3 v B3, repeat). First to 7. **Undo last** fixes mistakes; the whole winning team appears on the winner screen. After 2 or 3 rounds, **Queue the final** (top two, also first to 7). The same buttons appear under the arena screen wherever Admin is unlocked.
   - **Reshuffle**: each time a team's Bladers have all launched once, a reshuffle prompt appears in the controls. **Open reshuffle** hides both launch orders on the TV; each team tells you its new order privately; use the ↑ buttons, then **Lock & reveal on TV**. **Keep order** skips it. Reorder from your phone (Admin → Tournament): on the arena screen's own controls the order stays hidden.
   - **Perks**: every Blader's archetype gives one perk, usable once per day (shown on their profile). When a launching Blader calls it, press **Perk: …** under their name: it is marked used and flashes on the TV. Use **Perk +1** for any extra points it earns (Reckless, Crowd Pleaser, Coin Toss). Admin → Bladers shows who has used theirs, with Undo.
5. **Wildcards** → in **Teams**, put the three in one group and press **Make Wildcard team** (they sit outside the Swiss rounds). In **Tournament → Wildcards**: queue a Wildcard challenge against any team (plays next), ban a part for each beaten Blader, and play the 7 chaos cards. Each card has use boxes (Shuffle, Hex, Sabotage, Bribe, Retailer's Roulette: 2 · Sensory Interference, Gambler's Divination: 5); **Play** ticks one, **Undo last** unticks it. Shuffle and Hex apply automatically to the target's next match; Bribe doubles bets on the next match; type the pendulum's result into Divination's **Outcome** box so it shows on the TV.
6. **Betting** tab → set the 1st and 2nd place prizes and the bets-per-person cap (default 5), then share the betting link or show the **Betting** screen (QR) on the TV. Everyone, Bladers and Wildcards included, gets the same number of bets, one per match, locks each bet in from their phone (a locked bet can't change). Press **Close bets** in the match controls before the first launch; the first point also closes them. Each match gets a random side question (first finish Spin/Burst/Over/Extreme, any Extreme, or a close match). Nobody can bet on their own team's match. Ranking is by points; a tie on a prize place is settled with a Beyblade match.
7. **Challenges** tab → optional side challenges and their rewards; pick the winning team when one is played.
8. **Team quiz** tab (works from your phone) → **Open quiz lobby on TV** → guests scan → **Start question 1** → **Reveal answer** → **Show leaderboard** → **Next question** … → **Final results**.

Scoring: a correct answer is worth 500–1000 points (faster = more). Teams are ranked by average points per member, so a team of 4 isn't unfairly ahead of a team of 3.

## Updating the site later
- **Content** (names, photos, questions, teams, matches): Admin panel, any device, changes appear instantly everywhere.
- **The site files**: change them, then Netlify → your project → **Deploys** → drag the folder onto the drop area. Party data isn't affected.

## Things to know
- **Supabase pauses free projects after 1 week with no activity.** Guests doing profiles keeps it awake. Still, open the site a day before the party; if it's paused, log in to Supabase and click **Restore project**.
- **Back up** before and after the party: Admin → Settings → Download backup.
- **Security is party-grade.** The admin PIN keeps guests out of Admin; it isn't real security, and anyone with the link could read the data. Don't store anything private.
- Without `config.js` filled in, the site still works, but only inside one browser (handy for testing).

## Files
| File | What it is |
|---|---|
| `index.html`, `app.js`, `styles.css`, `qrcode.js` | The website |
| `config.js` | Your two Supabase values |
| `defaults.js` | Starting roster and questions, used once on first launch |
| `supabase-setup.sql` | Database setup, pasted into Supabase once |
| `manifest.json`, `icon-*.png` | "Add to Home Screen" support |
