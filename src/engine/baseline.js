// Made by scripts/make-baseline.mjs from 23096 hands.
// How often the Balanced bot does each thing.
export const BASELINE = {"vpip":0.33,"pfr":0.195,"three":0.087,"f3b":0.307,"steal":0.362,"fsteal":0.508,"cbet":0.561,"fcb":0.489,"late":0.547,"afq":0.551,"wtsd":0.332}
// The same at each table size, for what changes with the number of players.
export const BY_SIZE = {"vpip":{"5":0.378,"6":0.322,"7":0.292},"pfr":{"5":0.227,"6":0.19,"7":0.17},"three":{"5":0.098,"6":0.086,"7":0.079}}
// Big blinds a board it gains on the same cards elsewhere, by how the boards parted. These aren't zero: a player
// who stays to the end did so partly because the hand was going well.
export const USUAL = {"pass":0,"enter":2,"quit":-2.3,"hang":4.6,"same":0.5}
