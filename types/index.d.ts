// sidechess (Claude Chess): the state contract, self-contained.

export type Style = 'aggressive' | 'positional' | 'solid'

export type BotProfile = {
  nick: string
  rating: number
  style: Style
}

export type Player = { id: string; nick: string; r: number }

export type Mode = 'online' | 'bot' | 'local'

export type Room = {
  mode: Mode
  /** Room code, '' for bot and local games. */
  code: string
  me: string
  /** ntfy cursor: 'all' or the last message id read. */
  cursor: string
  host: Player | null
  guest: Player | null
  /** Rematch counter; colours swap each game. */
  game: number
  /** 0 or 1: who is white in game 0 (host when 0). */
  flip: number
  moves: string[]
  resigned: 'w' | 'b' | null
  votes: string[]
  /** Whether this game's result already moved my rating. */
  rated: boolean
  /** Set while a quick match waits for someone, ms since epoch. */
  seekUntil: number
  /** Public lobby room (quick match) or a private code. */
  isPublic: boolean
  bot: BotProfile | null
  left: boolean
  note: string
  /** Wire bodies that failed to publish, sent again by the poll loop. */
  outbox?: string[]
  /** Minutes on each player's clock: 1, 5 or 10; 0 for an untimed game. */
  tc?: number
  /** After each move, the time its mover had left, in ms (same length as `moves`). */
  clock?: number[]
  /** When this client saw the current turn begin, ms since epoch. */
  turnAt?: number
  /** The side that ran out of time. */
  flagged?: 'w' | 'b' | null
  /** How many of the moves the relay has given back: the rest are mine, still on their way. */
  sync?: number
  /** What the finished game did to my rating. */
  delta?: number | null
}

export type Profile = {
  /** This session's player id on the wire. */
  id: string
  /** This install's lasting id, for the leaderboard. */
  uid?: string
  nick: string
  rating: number
  games: number
  wins: number
  losses: number
  draws: number
}

export type Settings = {
  theme: 'ahsap' | 'yesil' | 'okyanus' | 'neon' | 'gece' | 'mermer'
  pieces: 'dolu' | 'cizgi' | 'harf'
  sound: boolean
  /** Which sound pack plays: real recordings A, B, C, D, or the old synthesized set. */
  pack: 'A' | 'B' | 'C' | 'D' | 'eski'
  anim: boolean
  /** Minutes per player for new games. */
  tc: 1 | 5 | 10
  /** The language the mod speaks. */
  lang: 'tr' | 'en'
}

/** One row of the leaderboard, as the server answers it. */
export type Leader = { rank: number; nick: string; r: number; g: number; w: number; l: number; d: number; me: boolean; id: string }

export type Ui = {
  view: 'lobby' | 'settings' | 'leaders'
  leaders: Leader[]
  leadersState: 'idle' | 'loading' | 'done' | 'error'
  /** This player's own row, when they have played a counted game. */
  leaderMe: Leader | null
  /** Selected square, -1 for none. */
  selected: number
  /** A pawn move waiting for its piece. */
  promo: { from: number; to: number } | null
  busy: string
  error: string
  /** A game saved by an earlier session, offered in the lobby. */
  resumable: Room | null
  /** A piece held under the pointer: its square and the square beneath. */
  hold?: { from: number; over: number; x?: number; y?: number } | null
  /** The finished game ("code:game") whose result card was clicked away, to see the board. */
  cardHidden?: string
  /** An account code pasted in the settings, waiting for a yes. */
  pendingCode?: string
  /** Whether an account replaced by a pasted code can be gone back to. */
  hasBackup?: boolean
}

declare module 'claude-code' {
  interface PluginState {
    sidechess: {
      room: Shaped<Room | null>
      ui: Shaped<Ui>
      profile: Shaped<Profile | null>
      settings: Shaped<Settings>
    }
  }
}
