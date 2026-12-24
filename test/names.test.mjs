import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import { goodName } from "../src/engine/names.js"

test("usernames that can and can't have an account", () => {
  for (const n of ["Andre", "Ann  Lee", "x2", "O'Neil", "j.r_-", "A".repeat(18)]) assert.ok(goodName(n), n)
  for (const n of ["", " ", "a", "a/b", "Zoë", ".dot", "__x__", "A".repeat(19)]) assert.ok(!goodName(n), n)
})
test("the storage rules use the same username pattern as the site", () => {
  const rules = fs.readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"), code = fs.readFileSync(new URL("../src/engine/names.js", import.meta.url), "utf8")
  assert.equal(rules.match(/matches\("(.+)"\)/)[1], code.match(/\/(\^.+\$)\/\.test/)[1])
})
