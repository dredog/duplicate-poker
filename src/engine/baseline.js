// Made by scripts/make-baseline.mjs from 20071 hands.
// How often the Balanced bot does each thing.
export const BASELINE = {"vpip":0.322,"pfr":0.194,"three":0.082,"f3b":0.398,"steal":0.37,"fsteal":0.549,"cbet":0.531,"fcb":0.514,"late":0.48,"afq":0.489,"wtsd":0.45}
// The same at each table size, for what changes with the number of players.
export const BY_SIZE = {"vpip":{"5":0.378,"6":0.315,"7":0.283},"pfr":{"5":0.226,"6":0.19,"7":0.17},"three":{"5":0.095,"6":0.083,"7":0.065}}
// Big blinds a board it gains on the same cards elsewhere, by how the boards parted. These aren't zero: a player
// who stays to the end did so partly because the hand was going well.
export const USUAL = {"pass":-0.7,"enter":1.6,"quit":-3.2,"hang":3.6,"same":0.2}
