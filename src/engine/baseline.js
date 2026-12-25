// Made by scripts/make-baseline.mjs from 28085 hands.
// How often the Balanced bot does each thing.
export const BASELINE = {"vpip":0.325,"pfr":0.193,"three":0.083,"f3b":0.403,"steal":0.385,"fsteal":0.54,"cbet":0.526,"fcb":0.489,"late":0.471,"afq":0.47,"wtsd":0.441}
// The same at each table size, for what changes with the number of players.
export const BY_SIZE = {"vpip":{"5":0.374,"6":0.32,"7":0.288},"pfr":{"5":0.223,"6":0.189,"7":0.174},"three":{"5":0.099,"6":0.08,"7":0.074}}
// Big blinds a board it gains on the same cards elsewhere, by how the boards parted. These aren't zero: a player
// who stays to the end did so partly because the hand was going well.
export const USUAL = {"pass":-0.8,"enter":1.1,"quit":-2.8,"hang":4.9,"same":0}
