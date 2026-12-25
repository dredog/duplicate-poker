// Made by scripts/make-baseline.mjs from 22550 hands.
// How often the Balanced bot does each thing.
export const BASELINE = {"vpip":0.327,"pfr":0.195,"three":0.084,"f3b":0.369,"steal":0.379,"fsteal":0.535,"cbet":0.524,"fcb":0.499,"late":0.52,"afq":0.529,"wtsd":0.443}
// The same at each table size, for what changes with the number of players.
export const BY_SIZE = {"vpip":{"5":0.368,"6":0.327,"7":0.288},"pfr":{"5":0.218,"6":0.197,"7":0.17},"three":{"5":0.098,"6":0.083,"7":0.072}}
// Big blinds a board it gains on the same cards elsewhere, by how the boards parted. These aren't zero: a player
// who stays to the end did so partly because the hand was going well.
export const USUAL = {"pass":-0.8,"enter":1.9,"quit":-3.4,"hang":4,"same":0.6}
