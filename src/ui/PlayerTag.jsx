import { createContext, useContext, useEffect, useState } from "react"
import { TYPES } from "../engine/profiles.js"
import { userKey } from "../engine/stats.js"
import { playerTypes } from "../store/stats.js"

// The types of the people in one tournament, looked up once and shared by every list and seat inside it.
const Types = createContext({})
export function PlayerTypes({ names, children }) {
  const [types, setTypes] = useState({}), users = names.map(userKey).sort().join("|")
  useEffect(() => { let on = true; playerTypes(users.split("|")).then((t) => on && setTypes(t)); return () => { on = false } }, [users])
  return <Types.Provider value={types}>{children}</Types.Provider>
}
// The name of a person's type, or "" while there are too few hands to tell.
export function useTypeName(name) { return TYPES[useContext(Types)[userKey(name)]]?.name || "" }
export const PersonTag = ({ name }) => <em className="tag human">{useTypeName(name) || "player"}</em>
