// Accounts on Firebase: email and password to sign in, and one username each.
// names/<userKey> = { uid, name } says who owns a username. users/<uid> = { name } says which one an account has.
// Emails stay in Firebase Authentication and are never written to the database.
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from "firebase/auth"
import { getFirestore, doc, getDoc, onSnapshot, runTransaction } from "firebase/firestore"
import { userKey } from "../engine/stats.js"
import { goodName } from "../engine/names.js"

const TAKEN = "That username is taken. Try another."

export function accounts(app) {
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] }), db = getFirestore(app)
  const nameDoc = (name) => doc(db, "names", userKey(name))
  // Is a username someone's account? Names that no account can have are always free.
  const taken = async (name) => { if (!goodName(name)) return false; try { return (await getDoc(nameDoc(name))).exists() } catch { return false } }
  const pickName = async (raw) => {
    const name = raw.trim().replace(/\s+/g, " "), uid = auth.currentUser.uid
    await runTransaction(db, async (tx) => {
      if ((await tx.get(nameDoc(name))).exists()) throw new Error(TAKEN)
      tx.set(nameDoc(name), { uid, name }); tx.set(doc(db, "users", uid), { name })
    })
  }
  return {
    taken, pickName,
    // cb gets null when signed out, else { uid, email, name }. name is null until one is chosen.
    watch(cb) {
      let off = null
      const stop = onAuthStateChanged(auth, (u) => {
        off?.(); off = null
        if (!u) return cb(null)
        const say = (name, loading) => cb({ uid: u.uid, email: u.email, name, loading })
        say(null, true)
        off = onSnapshot(doc(db, "users", u.uid), (s) => say(s.data()?.name || null, false), () => say(null, false))
      })
      return () => { stop(); off?.() }
    },
    async signUp(email, password, name) {
      if (await taken(name)) throw new Error(TAKEN)
      await createUserWithEmailAndPassword(auth, email.trim(), password)
      await pickName(name)
    },
    signIn: (email, password) => signInWithEmailAndPassword(auth, email.trim(), password),
    // Says the same thing whether or not the email has an account.
    reset: (email) => sendPasswordResetEmail(auth, email.trim()).catch((e) => { if (e.code !== "auth/user-not-found") throw e }),
    signOut: () => signOut(auth),
  }
}
