# Raider Hoops HQ

The Decatur Raiders basketball coach's app: practice → playbook → scouting → game day → film → season stats, in black and Vegas gold.

## Start it
```
npm install
npm run dev
```
Then open http://localhost:5180. On an iPad, use "Add to Home Screen" once it's hosted so it opens full screen like an app.

## What's inside
- **Locker Room**: next-game countdown, record, today's practice, leaders, last game's score flow.
- **Game Day**: tap a player, then an action. Tap the court to chart a shot (2 or 3 is detected from the spot). Assists and rebounds are prompted after makes and misses. Subs: tap a player on the floor, then a bench player. Clock, fouls, bonus, timeouts, +/-, minutes, undo.
- **Box score**: score flow, scoring runs, shot chart with zones, four factors, postgame notes, print.
- **Practice Planner**: build from the drill library, drag to reorder, auto start times. **Run practice** shows a full-screen countdown with a horn between blocks.
- **Playbook**: draw plays on a half or full court, add frames, then animate them or present them full screen.
- **Scouting**: keys to the game, personnel with threat levels, their offense and defense, linked plays. Prints for the team.
- **Film Room**: load game film from the device, tag moments with categories, players and good/fix ratings, draw on the frame, play filtered clips back to back.
- **Season Analytics**: offensive and defensive rating, four factors, game-by-game trends, margin by quarter, team shot zones, sortable player stats.

The app ships with a demo season. Settings → **Start my season** clears it (drills and starter plays stay). Data stays on the device; use Settings → Download backup to move it.
