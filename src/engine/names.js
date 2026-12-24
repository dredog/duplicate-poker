import { userKey } from "./stats.js"
// Usernames that can belong to an account. firestore.rules has the same pattern and the same key, so change both together.
export const NAME_RULE = "2 to 18 letters, numbers, spaces, dots, dashes, apostrophes or underscores, starting with a letter or number."
export const goodName = (name) => /^[a-z0-9][a-z0-9 ._'-]{1,17}$/.test(userKey(name))
