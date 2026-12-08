export type ID = string;

export type TeamKey = 'varsity' | 'jv';

export interface Player {
  id: ID;
  team?: TeamKey; // missing = varsity
  number: string;
  first: string;
  last: string;
  pos: 'PG' | 'SG' | 'SF' | 'PF' | 'C' | 'G' | 'F' | 'W';
  grade: string; // 9, 10, 11, 12, or class year
  height: string; // 6'1"
  notes: string;
  goals: string[];
  active: boolean;
}

export type EventType =
  | 'shot' // FG attempt, value 2 or 3, made bool, x/y
  | 'ft'
  | 'oreb'
  | 'dreb'
  | 'ast'
  | 'stl'
  | 'blk'
  | 'to'
  | 'foul'
  | 'sub'
  | 'opp' // opponent score / miss / to / foul
  | 'timeout'
  | 'period';

export interface GameEvent {
  id: ID;
  type: EventType;
  period: number;
  clock: number; // seconds remaining in period
  playerId?: ID;
  made?: boolean;
  value?: number; // 1, 2, 3
  x?: number; // shot location 0-100 across baseline
  y?: number; // 0-94 from our baseline (half court uses 0-47)
  in?: ID[];
  out?: ID[];
  oppKind?: 'score' | 'miss' | 'to' | 'foul';
  team?: 'us' | 'them';
  note?: string;
}

export type GameStatus = 'scheduled' | 'live' | 'final';

export interface Game {
  id: ID;
  team?: TeamKey; // missing = varsity
  callUps?: ID[]; // players from the other team who dress for this game
  date: string; // ISO date
  time: string; // 7:30 PM
  opponent: string;
  site: 'home' | 'away' | 'neutral';
  kind: 'conference' | 'non-conference' | 'tournament' | 'scrimmage';
  status: GameStatus;
  starters: ID[];
  events: GameEvent[];
  // live clock
  period: number;
  clock: number;
  clockRunning: boolean;
  clockStartedAt?: number; // epoch ms when started
  oppFinal?: number; // for imported results without events
  usFinal?: number;
  notes: string;
  scoutId?: ID;
}

export type DrillCategory =
  | 'Warm-up'
  | 'Ball Handling'
  | 'Shooting'
  | 'Offense'
  | 'Defense'
  | 'Transition'
  | 'Rebounding'
  | 'Conditioning'
  | 'Special Situations'
  | 'Scrimmage'
  | 'Water / Talk';

export interface Drill {
  id: ID;
  name: string;
  category: DrillCategory;
  minutes: number;
  description: string;
  points: string[];
  playId?: ID;
}

export interface PracticeBlock {
  id: ID;
  drillId?: ID;
  name: string;
  category: DrillCategory;
  minutes: number;
  notes: string;
}

export interface Practice {
  team?: TeamKey;
  id: ID;
  date: string;
  start: string; // "15:30"
  focus: string;
  blocks: PracticeBlock[];
  notes: string;
}

export type TokenKind = 'O' | 'X' | 'ball' | 'cone';
export interface Token {
  id: ID;
  kind: TokenKind;
  label: string;
  x: number;
  y: number;
}
export type LineKind = 'cut' | 'pass' | 'dribble' | 'screen';
export interface Line {
  id: ID;
  kind: LineKind;
  pts: { x: number; y: number }[];
}
export interface Frame {
  id: ID;
  tokens: Token[];
  lines: Line[];
  caption: string;
}
export type PlayCategory = 'Half-court Set' | 'Motion' | 'BLOB' | 'SLOB' | 'Press Break' | 'Zone Offense' | 'Defense' | 'Press' | 'Late Game';
export interface Play {
  team?: TeamKey;
  id: ID;
  name: string;
  category: PlayCategory;
  court: 'half' | 'full';
  frames: Frame[];
  notes: string;
  favorite?: boolean;
}

export interface ScoutPlayer {
  id: ID;
  number: string;
  name: string;
  pos: string;
  threat: 1 | 2 | 3;
  notes: string;
  ppg?: number;
}
/** Opponent season numbers the coach types in (e.g. from MaxPreps). All per game unless noted. */
export interface OppStats {
  gp?: number;
  ppg?: number;
  oppg?: number;
  fgPct?: number;
  tpPct?: number;
  tpaPg?: number;
  ftPct?: number;
  rpg?: number;
  orpg?: number;
  topg?: number;
  spg?: number;
  fpg?: number;
}

export interface RuleDoc {
  id: ID;
  title: string;
  fileName: string;
  pages: number;
  key: string; // IndexedDB blob key
  added: string;
  lastPage?: number;
  pins: { page: number; label: string }[];
}

export interface Scout {
  team?: TeamKey;
  id: ID;
  opponent: string;
  stats?: OppStats;
  record: string;
  coach: string;
  style: string;
  offense: string;
  defense: string;
  keyPlayers: ScoutPlayer[];
  keys: string[];
  playIds: ID[];
  updated: string;
}

export type TagRating = 'good' | 'bad' | 'neutral';
export interface FilmTag {
  id: ID;
  t: number;
  category: string;
  playerIds: ID[];
  rating: TagRating;
  note: string;
  drawing?: string; // data URL snapshot of telestration
}
export interface FilmSession {
  team?: TeamKey;
  id: ID;
  title: string;
  date: string;
  gameId?: ID;
  videoName?: string;
  videoKey?: string; // IndexedDB key
  youtube?: string;
  tags: FilmTag[];
}

export interface Settings {
  school: string;
  team: string;
  season: string;
  coach: string;
  periods: number;
  periodMinutes: number;
  otMinutes: number;
  bonusAt: number;
  doubleBonusAt: number; // 0 = off
  foulsResetEach: 'period' | 'half';
  foulOut: number;
  timeouts: number;
  shotClock: number; // 0 = off
}

export interface AppData {
  version: number;
  settings: Settings;
  players: Player[];
  games: Game[];
  drills: Drill[];
  practices: Practice[];
  plays: Play[];
  scouts: Scout[];
  films: FilmSession[];
  docs?: RuleDoc[];
  demo: boolean;
}
