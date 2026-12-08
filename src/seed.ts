import type { AppData, Drill, DrillCategory, Frame, Game, GameEvent, Line, Play, Player, Practice, Scout, Settings, Token, FilmSession } from './types';

export const defaultSettings: Settings = {
  school: 'Decatur',
  team: 'Raiders',
  season: '2026–27',
  coach: 'Coach',
  periods: 4,
  periodMinutes: 8,
  otMinutes: 4,
  bonusAt: 5,
  doubleBonusAt: 0,
  foulsResetEach: 'period',
  foulOut: 5,
  timeouts: 5,
  shotClock: 0,
};

let n = 0;
const id = (p: string) => `${p}${(++n).toString(36)}`;

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function emptyData(settings: Settings = defaultSettings): AppData {
  return {
    version: 1,
    settings,
    players: [],
    games: [],
    drills: buildDrills(),
    practices: [],
    plays: buildPlays(),
    scouts: [],
    films: [],
    demo: false,
  };
}

const ROSTER: [string, string, string, Player['pos'], string, string, number, number][] = [
  // number, first, last, pos, grade, height, usage, skill
  ['1', 'Jalen', 'Brooks', 'PG', '12', `6'0"`, 1.5, 0.48],
  ['3', 'Marcus', 'Reed', 'SG', '11', `6'2"`, 1.35, 0.46],
  ['5', 'Tyler', 'Vance', 'SF', '12', `6'4"`, 1.2, 0.47],
  ['10', 'Owen', 'Mercer', 'G', '10', `5'11"`, 0.7, 0.42],
  ['12', 'Caleb', 'Hart', 'W', '11', `6'3"`, 0.8, 0.43],
  ['15', 'Isaiah', 'Cole', 'PF', '12', `6'5"`, 1.1, 0.52],
  ['20', 'Dominic', 'Shaw', 'G', '9', `5'10"`, 0.4, 0.38],
  ['22', 'Noah', 'Kincaid', 'F', '10', `6'3"`, 0.55, 0.44],
  ['24', 'Elijah', 'Price', 'SG', '11', `6'1"`, 0.65, 0.43],
  ['32', 'Gavin', 'Holt', 'C', '11', `6'7"`, 0.95, 0.55],
  ['34', 'Ryan', 'Ostrander', 'F', '9', `6'4"`, 0.35, 0.4],
  ['44', 'Mason', 'Pryor', 'C', '12', `6'6"`, 0.6, 0.5],
];

const GOALS: Record<string, string[]> = {
  PG: ['Assist-to-turnover above 2.0', 'Get to the rim with the left hand', 'Call out the defense every trip'],
  SG: ['Shoot 38% from three', 'Catch-and-shoot footwork', 'Deny the wing on the ball side'],
  SF: ['Attack closeouts with one dribble', 'Crash the glass from the weak side', 'Guard 1 through 4'],
  PF: ['Seal and duck in post entry', 'Hedge and recover on ball screens', 'Box out every shot'],
  C: ['Drop coverage discipline', 'Two-hand finishes through contact', 'Sprint the floor rim to rim'],
  G: ['Ball pressure for 94 feet', 'Make the extra pass', 'Free throw routine'],
  F: ['Short-roll decisions', 'Weak-side help timing', 'Run the lanes wide'],
  W: ['Corner three spacing', 'Back cut when denied', 'Close out under control'],
};

function buildPlayers(): Player[] {
  return ROSTER.map(([number, first, last, pos, grade, height]) => ({
    id: id('p'),
    number,
    first,
    last,
    pos,
    grade,
    height,
    notes: '',
    goals: GOALS[pos].slice(0, 2),
    active: true,
  }));
}

const D = (name: string, category: DrillCategory, minutes: number, description: string, points: string[]): Drill => ({
  id: id('d'),
  name,
  category,
  minutes,
  description,
  points,
});

export function buildDrills(): Drill[] {
  return [
    D('Dynamic Warm-up', 'Warm-up', 8, 'Full-court lines: high knees, carioca, lunges, closeout slides, sprints.', ['Game speed by the last trip', 'Talk on every rep']),
    D('Form Shooting', 'Shooting', 6, 'Close to the rim, one hand, then two. Step back every 5 makes.', ['Elbow under the ball', 'Hold the follow-through', 'Same shot every time']),
    D('Two-Ball Dribbling', 'Ball Handling', 6, 'Pound, alternate, cross, and through-the-legs with two balls.', ['Eyes up', 'Ball below the waist']),
    D('Zig-Zag', 'Defense', 8, 'Defender turns the ball handler sideline to sideline the length of the floor.', ['Nose on the ball', 'Drop step, don\'t cross feet', 'Beat them to the spot']),
    D('3-Man Weave', 'Transition', 6, 'Weave to a layup, then 2-on-1 back the other way.', ['Pass ahead, no dribbles', 'Fill lanes wide', 'Finish at full speed']),
    D('11-Man Break', 'Transition', 10, 'Continuous 3-on-2 off the make or the miss. Outlets on both sides.', ['Outlet within 1 second', 'Stop-ball defender talks', 'Score in 3 passes']),
    D('Shell Drill', 'Defense', 12, '4-on-4 half court: ball, deny, help positions on every pass. Add skips, drives and post feeds.', ['Jump to the ball on the pass', 'See ball and man', 'Help on the line of the ball']),
    D('Shell Closeouts', 'Defense', 8, 'Skip to the weak side, closeout under control, contest, box out.', ['Short choppy steps', 'High hand to the shooter', 'Finish with the rebound']),
    D('Box-Out Battle', 'Rebounding', 6, '1-on-1 under the rim: coach shoots, defender holds for 3 seconds.', ['Find, hit, get', 'Low and wide base', 'Two hands, chin it']),
    D('Shark Rebounding', 'Rebounding', 6, '3-on-3 off a coach\'s shot. First to 5 boards wins.', ['Win the first hit', 'Ball at the highest point']),
    D('Mikan Series', 'Shooting', 5, 'Mikan, reverse Mikan, power, and baby hooks.', ['Keep the ball high', 'Soft off the glass']),
    D('Beat the Pro', 'Shooting', 6, 'Make = 1 point, miss = 2 for "the Pro". First to 11.', ['Game-speed shots', 'Move after every shot']),
    D('Ball-Screen Reads', 'Offense', 10, '2-on-2 ball screen at the top: reject, use, split, pocket pass.', ['Wait for the screen', 'Shoulder to hip', 'Read the big\'s coverage']),
    D('5-Out Motion Install', 'Offense', 12, 'Pass and cut, dribble-at = backdoor, drive = drift.', ['Spacing 15–18 feet', 'Every cut is hard', 'Two passes before a shot']),
    D('Horns Set Walk-through', 'Offense', 8, 'Horns entry, flare, and the elbow pick-and-pop.', ['Sell the first action', 'Screen the right body part'], ),
    D('Press Break Install', 'Special Situations', 8, '4-across break vs 1-2-1-1 and 2-2-1 traps.', ['Inbound before the 5-count', 'Middle flashes to the ball', 'Attack once past half']),
    D('BLOB / SLOB Reps', 'Special Situations', 6, 'Each inbound set three times on each side.', ['Inbounder calls it', 'Hands ready, sprint to the ball']),
    D('Late-Game Situations', 'Special Situations', 10, 'Up 2 with 30 seconds, down 3 with 12 seconds, foul to give.', ['Know the score and time', 'Clock-management calls']),
    D('Free Throws Under Fatigue', 'Conditioning', 6, 'Sprint a down-and-back, then 2 free throws. Team target: 80%.', ['Same routine every time', 'Breathe before the shot']),
    D('Suicides (Lines)', 'Conditioning', 5, 'Baseline to FT line, half, far FT line, far baseline.', ['Touch every line', 'Finish through the baseline']),
    D('Controlled Scrimmage', 'Scrimmage', 15, '5-on-5 with stops: coach freezes possessions to teach.', ['Play through the whistle', 'Talk on defense']),
    D('Shootaround Rotation', 'Shooting', 10, 'Pairs: 5 spots, 5 shots each, rebounder passes.', ['Track makes', 'Game shots from game spots']),
    D('Water / Huddle', 'Water / Talk', 2, 'Water and a quick coaching point.', []),
    D('Partner Passing', 'Warm-up', 5, 'Chest, bounce, overhead, one-hand push, on the move.', ['Step into the pass', 'Thumbs down on the finish']),
  ];
}

// ---------- Playbook ----------
const T = (kind: Token['kind'], label: string, x: number, y: number): Token => ({ id: id('t'), kind, label, x, y });
function frame(caption: string, tokens: Token[], lines: Frame['lines'] = []): Frame {
  return { id: id('f'), caption, tokens, lines };
}
const ln = (kind: Line['kind'], ...pts: [number, number][]) => ({ id: id('l'), kind, pts: pts.map(([x, y]) => ({ x, y })) });
type L = Line;

function movedTokens(prev: Frame, moves: Record<string, [number, number]>): Token[] {
  return prev.tokens.map((t) => {
    const k = t.kind === 'ball' ? 'ball' : t.label;
    return moves[k] ? { ...t, id: id('t'), x: moves[k][0], y: moves[k][1] } : { ...t, id: id('t') };
  });
}

export function buildPlays(): Play[] {
  // Horns Flare
  const h1 = frame('Horns alignment. 1 brings it to the top; 4 and 5 at the elbows, 2 and 3 in the corners.', [
    T('O', '1', 25, 31), T('O', '4', 17, 19), T('O', '5', 33, 19), T('O', '2', 4, 3), T('O', '3', 46, 3), T('ball', '', 26.6, 32.5),
  ], [ln('screen', [33, 19], [28.5, 28]), ln('dribble', [25, 31], [30, 27], [36, 24])]);
  const h2f = movedTokens(h1, { '5': [28.5, 28], '1': [36, 24], ball: [37.6, 25.5] } as any);
  const h2 = frame('5 sets the ball screen; 1 comes off it hard to the right. 4 flares to the left wing as 5 rolls.', h2f, [
    ln('cut', [28.5, 28], [27, 16], [26, 8]), ln('cut', [17, 19], [12, 24], [10, 27]), ln('cut', [4, 3], [5, 12]),
  ]);
  const h3f = movedTokens(h2, { '5': [26, 8], '4': [10, 27], '2': [5, 12] } as any);
  const h3 = frame('Hit the roll or skip to 4 on the flare for a catch-and-shoot three.', h3f, [ln('pass', [36, 24], [11, 26.5])]);
  const h4f = movedTokens(h3, { ball: [11.6, 28.5] } as any);
  const h4 = frame('Shot. 5 seals for the offensive rebound; 2 and 3 crash.', h4f, []);

  // 5-out motion
  const m1 = frame('5-out spacing: top, two wings, two corners.', [
    T('O', '1', 25, 30), T('O', '2', 7, 21), T('O', '3', 43, 21), T('O', '4', 3, 4), T('O', '5', 47, 4), T('ball', '', 26.6, 31.5),
  ], [ln('pass', [25, 30], [8.5, 22]), ln('cut', [25, 30], [22, 18], [24, 6], [40, 6])]);
  const m2 = frame('Pass and basket cut. Everyone fills one spot toward the ball.', movedTokens(m1, { '1': [40, 6], ball: [8.6, 22.6], '3': [25, 30], '5': [43, 21] } as any), [
    ln('cut', [47, 4], [43, 21]), ln('cut', [43, 21], [25, 30]), ln('cut', [40, 6], [47, 4]),
  ]);
  const m3 = frame('Spacing is restored. Look for the backdoor if the wing is denied.', movedTokens(m2, { '1': [47, 4] } as any), [ln('dribble', [7, 21], [12, 14], [18, 8])]);

  // BLOB box
  const b1 = frame('Box set. 1 inbounds from the right of the basket.', [
    T('O', '1', 33, -1.5), T('O', '2', 19, 9), T('O', '3', 31, 9), T('O', '4', 19, 15), T('O', '5', 31, 15), T('ball', '', 34.5, -2.5),
  ], [ln('screen', [19, 9], [24, 7]), ln('cut', [31, 9], [26, 4]), ln('screen', [31, 15], [24, 17]), ln('cut', [19, 15], [18, 26])]);
  const b2 = frame('3 cuts off 2\'s back-screen to the rim; 4 pops to the top for the safety.', movedTokens(b1, { '2': [24, 7], '3': [26, 4], '5': [24, 17], '4': [18, 26] } as any), [ln('pass', [33, -1.5], [26, 4])]);

  // 1-3-1 zone
  const z1 = frame('1-3-1 half-court zone. The point forces the ball to one side; the wings trap at the hash.', [
    T('X', '1', 25, 28), T('X', '2', 10, 18), T('X', '5', 25, 16), T('X', '3', 40, 18), T('X', '4', 25, 6),
    T('O', '', 25, 34), T('O', '', 6, 24), T('O', '', 44, 24), T('O', '', 4, 4), T('O', '', 42, 10),
  ], [ln('cut', [10, 18], [8, 22]), ln('cut', [25, 28], [12, 26]), ln('cut', [25, 6], [8, 6])]);

  // Press break
  const p1 = frame('4-across vs the full-court trap. 4 inbounds.', [
    T('O', '4', 22, -1.5), T('O', '1', 12, 14), T('O', '2', 38, 14), T('O', '3', 8, 40), T('O', '5', 42, 40), T('ball', '', 23.5, -2.6),
  ], [ln('cut', [12, 14], [10, 8]), ln('cut', [42, 40], [26, 30], [25, 25]), ln('pass', [22, -1.5], [10.5, 8.5])]);
  const p2 = frame('Catch on the side, 5 flashes to the middle, 4 steps in as the safety.', movedTokens(p1, { '1': [10, 8], '5': [25, 25], ball: [11.4, 9.2] } as any), [
    ln('pass', [10, 8], [24, 24]), ln('cut', [22, -1.5], [30, 6]), ln('cut', [8, 40], [6, 60]), ln('cut', [38, 14], [44, 50]),
  ]);
  const p3 = frame('Middle catch, turn and attack. 3 and 2 run the sidelines.', movedTokens(p2, { '4': [30, 6], '3': [6, 60], '2': [44, 50], ball: [26.4, 26] } as any), [ln('dribble', [25, 25], [25, 50], [25, 70])]);

  return [
    { id: id('pl'), name: 'Horns Flare', category: 'Half-court Set', court: 'half', frames: [h1, h2, h3, h4], notes: 'Go-to set against man. Run it to the side of our best shooter.', favorite: true },
    { id: id('pl'), name: '5-Out Motion', category: 'Motion', court: 'half', frames: [m1, m2, m3], notes: 'Base offense. Rules: pass and cut, fill toward the ball, dribble-at = backdoor.', favorite: true },
    { id: id('pl'), name: 'Box Lob', category: 'BLOB', court: 'half', frames: [b1, b2], notes: 'Call "Box". Works best when they play man under the basket.' },
    { id: id('pl'), name: '1-3-1 Trap', category: 'Defense', court: 'half', frames: [z1], notes: 'Change-up defense after timeouts and free throws.' },
    { id: id('pl'), name: 'Press Break: 4-Across', category: 'Press Break', court: 'full', frames: [p1, p2, p3], notes: 'Against any full-court trap. Middle flash is the key.' },
  ];
}

// ---------- Games ----------
const OPPONENTS = ['Northside', 'Riverview', 'Cedar Ridge', 'Lakeshore', 'Pine Valley', 'Hillcrest', 'Westfield', 'Oak Park', 'Fairmont', 'Kingsley', 'Harbor City', 'Bridgeport'];

function simulate(players: Player[], usage: number[], skill: number[], s: Settings, seed: number, oppStrength: number): { events: GameEvent[]; starters: string[] } {
  const r = rng(seed);
  const pick = <T,>(arr: T[], w: number[]) => {
    const tot = w.reduce((a, b) => a + b, 0);
    let x = r() * tot;
    for (let i = 0; i < arr.length; i++) {
      x -= w[i];
      if (x <= 0) return arr[i];
    }
    return arr[arr.length - 1];
  };
  const idx = (pid: string) => players.findIndex((p) => p.id === pid);
  const starters = [0, 1, 2, 5, 9].map((i) => players[i].id);
  let onCourt = [...starters];
  const bench = players.map((p) => p.id).filter((x) => !starters.includes(x));
  const events: GameEvent[] = [];
  const add = (e: Omit<GameEvent, 'id'>) => events.push({ id: id('e'), ...e });
  const len = s.periodMinutes * 60;
  let ours = r() < 0.5;
  for (let period = 1; period <= s.periods; period++) {
    let clock = len;
    let nextSub = len - (100 + r() * 80);
    while (clock > 4) {
      clock -= 13 + r() * 12;
      if (clock < 1) break;
      const c = Math.round(clock * 10) / 10;
      if (clock < nextSub) {
        // rotate 1-2 players
        const k = r() < 0.5 ? 1 : 2;
        const out: string[] = [];
        const inn: string[] = [];
        for (let j = 0; j < k; j++) {
          const o = onCourt[Math.floor(r() * onCourt.length)];
          const benchW = bench.filter((b) => !inn.includes(b) && !onCourt.includes(b)).map((b) => usage[idx(b)] + 0.2);
          const cands = bench.filter((b) => !inn.includes(b) && !onCourt.includes(b));
          if (!cands.length || out.includes(o)) continue;
          const i2 = pick(cands, benchW);
          out.push(o);
          inn.push(i2);
        }
        if (out.length) {
          add({ type: 'sub', period, clock: c, in: inn, out });
          onCourt = onCourt.filter((x) => !out.includes(x)).concat(inn);
          out.forEach((o) => bench.push(o));
          inn.forEach((i2) => bench.splice(bench.indexOf(i2), 1));
          // bring starters back late
        }
        nextSub = clock - (90 + r() * 90);
      }
      if (ours) {
        const u = onCourt.map((p) => usage[idx(p)]);
        const shooter = pick(onCourt, u);
        const sk = skill[idx(shooter)];
        const roll = r();
        if (roll < 0.13) {
          add({ type: 'to', period, clock: c, playerId: shooter });
        } else if (roll < 0.22) {
          // fouled, 2 FT
          add({ type: 'opp', period, clock: c, oppKind: 'foul' });
          for (let k = 0; k < 2; k++) add({ type: 'ft', period, clock: c, playerId: shooter, made: r() < 0.68 + sk * 0.1 });
        } else {
          let shotOk = true;
          let tries = 0;
          while (shotOk && tries < 3) {
            tries++;
            const pos = players[idx(shooter)].pos;
            const three = r() < (pos === 'C' || pos === 'PF' ? 0.08 : 0.42);
            const ang = (r() - 0.5) * Math.PI * 0.95;
            const dist = three ? 20 + r() * 3.5 : r() < 0.45 ? 1 + r() * 5 : 6 + r() * 12;
            const x = Math.max(1, Math.min(49, 25 + Math.sin(ang) * dist));
            const y = Math.max(1, 5.25 + Math.cos(ang) * dist);
            const p = three ? sk * 0.68 : dist < 6 ? sk * 1.2 : sk * 0.8;
            const made = r() < p;
            const shooterNow = tries === 1 ? shooter : pick(onCourt, onCourt.map((q) => usage[idx(q)]));
            add({ type: 'shot', period, clock: c, playerId: shooterNow, made, value: three ? 3 : 2, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
            if (made) {
              if (r() < 0.58) {
                const others = onCourt.filter((q) => q !== shooterNow);
                add({ type: 'ast', period, clock: c, playerId: pick(others, others.map((q) => (players[idx(q)].pos.includes('G') ? 2 : 1))) });
              }
              shotOk = false;
            } else if (r() < 0.3) {
              const rebounder = pick(onCourt, onCourt.map((q) => (['C', 'PF', 'F'].includes(players[idx(q)].pos) ? 3 : 1)));
              add({ type: 'oreb', period, clock: c, playerId: rebounder });
            } else shotOk = false;
          }
        }
      } else {
        const roll = r();
        const str = oppStrength;
        if (roll < 0.08) {
          const stealer = pick(onCourt, onCourt.map((q) => (players[idx(q)].pos.includes('G') ? 2 : 1)));
          add({ type: 'stl', period, clock: c, playerId: stealer });
        } else if (roll < 0.14) {
          add({ type: 'opp', period, clock: c, oppKind: 'to' });
        } else if (roll < 0.22) {
          const fouler = pick(onCourt, onCourt.map(() => 1));
          add({ type: 'foul', period, clock: c, playerId: fouler });
          for (let k = 0; k < 2; k++) add({ type: 'opp', period, clock: c, oppKind: r() < 0.66 ? 'score' : 'miss', value: 1 });
        } else {
          for (let tries = 0; tries < 3; tries++) {
            const three = r() < 0.33;
            const made = r() < (three ? 0.34 : 0.5) * str;
            if (made) {
              add({ type: 'opp', period, clock: c, oppKind: 'score', value: three ? 3 : 2 });
              break;
            }
            if (r() < 0.07) add({ type: 'blk', period, clock: c, playerId: pick(onCourt, onCourt.map((q) => (['C', 'PF'].includes(players[idx(q)].pos) ? 4 : 1))) });
            else add({ type: 'opp', period, clock: c, oppKind: 'miss', value: three ? 3 : 2 });
            if (r() < 0.7) {
              add({ type: 'dreb', period, clock: c, playerId: pick(onCourt, onCourt.map((q) => (['C', 'PF', 'F'].includes(players[idx(q)].pos) ? 3 : 1))) });
              break;
            }
          }
        }
        if (r() < 0.06) add({ type: 'foul', period, clock: c, playerId: pick(onCourt, onCourt.map(() => 1)) });
      }
      ours = !ours;
    }
    if (period === 2 || period === 3) add({ type: 'timeout', period, clock: Math.round(len * 0.4), team: 'us' });
    // starters back for the 4th quarter
    if (period === s.periods - 1) {
      const out = onCourt.filter((x) => !starters.includes(x));
      const inn = starters.filter((x) => !onCourt.includes(x));
      if (out.length) {
        add({ type: 'sub', period: period + 1, clock: len, in: inn, out });
        onCourt = [...starters];
        bench.splice(0, bench.length, ...players.map((p) => p.id).filter((x) => !starters.includes(x)));
      }
    }
  }
  return { events, starters };
}

function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function buildDemoData(): AppData {
  n = 0;
  const settings = { ...defaultSettings };
  const players = buildPlayers();
  const usage = ROSTER.map((r) => r[6]);
  const skill = ROSTER.map((r) => r[7]);
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const day = (offset: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() + offset);
    return iso(d);
  };
  const schedule: [number, string, Game['site'], Game['kind'], string][] = [
    [-19, OPPONENTS[0], 'home', 'non-conference', '7:00 PM'],
    [-16, OPPONENTS[1], 'away', 'conference', '7:30 PM'],
    [-12, OPPONENTS[2], 'home', 'conference', '7:30 PM'],
    [-9, OPPONENTS[3], 'away', 'non-conference', '6:00 PM'],
    [-5, OPPONENTS[4], 'home', 'conference', '7:30 PM'],
    [-2, OPPONENTS[5], 'away', 'conference', '7:30 PM'],
    [2, OPPONENTS[6], 'home', 'conference', '7:30 PM'],
    [5, OPPONENTS[7], 'away', 'conference', '7:30 PM'],
    [9, OPPONENTS[8], 'neutral', 'tournament', '5:00 PM'],
    [12, OPPONENTS[9], 'home', 'conference', '7:30 PM'],
    [16, OPPONENTS[10], 'away', 'conference', '7:30 PM'],
    [19, OPPONENTS[11], 'home', 'non-conference', '7:00 PM'],
  ];
  const strengths = [0.86, 0.97, 0.9, 1.12, 0.88, 0.9];
  const games: Game[] = schedule.map(([off, opp, site, kind, time], i) => {
    const base: Game = {
      id: id('g'), date: day(off), time, opponent: opp, site, kind, status: off < 0 ? 'final' : 'scheduled',
      starters: [], events: [], period: 1, clock: settings.periodMinutes * 60, clockRunning: false, notes: '',
    };
    if (off < 0) {
      const sim = simulate(players, usage, skill, settings, 1000 + i * 77, strengths[i]);
      base.events = sim.events;
      base.starters = sim.starters;
      base.period = settings.periods;
      base.clock = 0;
    }
    return base;
  });

  const drills = buildDrills();
  const dr = (name: string) => drills.find((d) => d.name === name)!;
  const block = (name: string, minutes?: number, notes = '') => {
    const d = dr(name);
    return { id: id('b'), drillId: d.id, name: d.name, category: d.category, minutes: minutes ?? d.minutes, notes };
  };
  const practices: Practice[] = [
    {
      id: id('pr'), date: day(0), start: '15:30', focus: 'Transition defense + ball security',
      blocks: [
        block('Dynamic Warm-up'), block('Partner Passing'), block('Form Shooting'), block('Zig-Zag'), block('Water / Huddle'),
        block('Shell Drill', 14, 'Add the skip-pass closeout'), block('11-Man Break'), block('Water / Huddle'),
        block('Horns Set Walk-through', 8, 'Westfield sags off the elbows'), block('Press Break Install'),
        block('Controlled Scrimmage', 15), block('Free Throws Under Fatigue'),
      ],
      notes: '',
    },
    {
      id: id('pr'), date: day(1), start: '15:30', focus: 'Game prep: Westfield',
      blocks: [block('Dynamic Warm-up'), block('Shootaround Rotation'), block('Shell Closeouts'), block('BLOB / SLOB Reps'), block('Late-Game Situations'), block('Controlled Scrimmage', 12)],
      notes: '',
    },
  ];

  const plays = buildPlays();
  const scouts: Scout[] = [
    {
      id: id('s'), opponent: OPPONENTS[6], record: '5-2', stats: { gp: 7, ppg: 61.4, oppg: 52.1, fgPct: 44, tpPct: 36, tpaPg: 23.1, ftPct: 66, rpg: 29.5, orpg: 8.2, topg: 16.4, spg: 9.6, fpg: 14.8 }, coach: 'Coach Dalton', style: 'Fast, guard-oriented. Pressures full court after made baskets.',
      offense: 'Spread pick-and-roll with a lot of drive-and-kick. Love the left-wing ball screen. Shoot 22+ threes a game.',
      defense: '2-2-1 press after makes, then sag into a packed man-to-man. Switch everything 1–4.',
      keyPlayers: [
        { id: id('sp'), number: '2', name: 'D. Whitaker', pos: 'PG', threat: 3, ppg: 19.2, notes: 'Lefty, 19 ppg. Goes left almost every time. Force him right and show bodies at the rim.' },
        { id: id('sp'), number: '23', name: 'J. Romero', pos: 'SF', threat: 2, ppg: 12.4, notes: 'Catch-and-shoot from the corners, 41% from three. Never help off him.' },
        { id: id('sp'), number: '50', name: 'T. Okafor', pos: 'C', threat: 2, ppg: 8.1, notes: 'Shot-blocker, 6\'7". Pull him away with the pick-and-pop.' },
      ],
      keys: ['Force #2 right, every possession', 'No middle drives: ice side ball screens', 'Beat the press with the middle flash', 'Win the glass: they give up 12 offensive boards a game'],
      playIds: [plays[0].id, plays[4].id],
      updated: day(-1),
    },
    {
      id: id('s'), opponent: OPPONENTS[7], record: '3-4', stats: { gp: 7, ppg: 47.3, oppg: 50.6, fgPct: 41, tpPct: 26, tpaPg: 11.4, ftPct: 58, rpg: 32.8, orpg: 12.6, topg: 13.1, spg: 5.2, fpg: 18.7 }, coach: 'Coach Lin', style: 'Slow pace, physical, half-court team.',
      offense: 'Flex continuity and post-ups for their big. Will hold the ball late in quarters.',
      defense: '2-3 zone almost every possession. Their top guards are lazy on skips.',
      keyPlayers: [
        { id: id('sp'), number: '33', name: 'M. Fisher', pos: 'PF', threat: 3, ppg: 17.5, notes: 'Strong left shoulder in the post. Front him and bring help from the top.' },
        { id: id('sp'), number: '4', name: 'K. Abbott', pos: 'G', threat: 1, ppg: 9.3, notes: 'Streaky shooter, but don\'t give up open looks.' },
      ],
      keys: ['Skip passes vs the zone', 'Front the post', 'Push pace: they are not in shape'],
      playIds: [plays[1].id],
      updated: day(-3),
    },
  ];
  games[6].scoutId = scouts[0].id;
  games[7].scoutId = scouts[1].id;

  const lastGame = games[5];
  const films: FilmSession[] = [
    {
      id: id('fm'), title: `vs ${lastGame.opponent}`, date: lastGame.date, gameId: lastGame.id, tags: [
        { id: id('ft'), t: 42, category: 'Transition D', playerIds: [players[0].id], rating: 'bad', note: 'No one stops the ball. Need a talker back.' },
        { id: id('ft'), t: 118, category: 'Offense', playerIds: [players[1].id, players[9].id], rating: 'good', note: 'Horns flare is wide open. Run it more.' },
        { id: id('ft'), t: 205, category: 'Rebounding', playerIds: [players[5].id], rating: 'bad', note: 'Ball-watching, no box-out.' },
        { id: id('ft'), t: 311, category: 'Defense', playerIds: [players[2].id], rating: 'good', note: 'Great closeout and contest.' },
        { id: id('ft'), t: 402, category: 'Press Break', playerIds: [players[0].id], rating: 'neutral', note: 'Caught in the corner trap.' },
      ],
    },
  ];

  return { version: 1, settings, players, games, drills, practices, plays, scouts, films, demo: true };
}
