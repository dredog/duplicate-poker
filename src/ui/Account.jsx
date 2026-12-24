import { useState } from "react"
import { NAME_RULE, goodName } from "../engine/names.js"
import { Page } from "./bits.jsx"

const SAY = {
  "auth/email-already-in-use": "There is already an account with that email. Sign in instead.",
  "auth/invalid-email": "That doesn't look like an email address.",
  "auth/weak-password": "Use a longer password.",
  "auth/password-does-not-meet-requirements": "Use a longer password.",
  "auth/invalid-credential": "That email and password don't match an account.",
  "auth/wrong-password": "That email and password don't match an account.",
  "auth/user-not-found": "That email and password don't match an account.",
  "auth/too-many-requests": "Too many tries. Wait a few minutes, or reset your password.",
  "auth/network-request-failed": "No connection. Try again.",
  "auth/configuration-not-found": "Accounts aren't switched on yet. You can play with just a username.",
  "auth/operation-not-allowed": "Accounts aren't switched on yet. You can play with just a username.",
}
const explain = (e) => SAY[e.code] || (e.code ? `That didn't work (${e.code}). Try again.` : e.message)


const TITLE = { in: "Sign in", up: "Create an account", forgot: "Reset your password" }
const Username = ({ val, set }) => <><label className="field">Username<input id="username" value={val} maxLength={18} required autoComplete="username" onChange={(e) => set(e.target.value)} /></label>
  <p className="note">Other players see this. Your stats go with it, and it can't be changed later.</p></>

export default function Account({ auth, acct, guest, onBack }) {
  const [mode, setMode] = useState("in"), [email, setEmail] = useState(""), [pw, setPw] = useState(""), [name, setName] = useState(guest), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [sent, setSent] = useState(false)
  const to = (m) => () => { setMode(m); setErr(""); setSent(false) }
  const run = (f) => async (e) => {
    e?.preventDefault(); setErr(""); setBusy(true)
    try { await f() } catch (x) { setErr(explain(x)) }
    setBusy(false)
  }
  const checked = (f) => () => { if (!goodName(name)) throw new Error("Usernames are " + NAME_RULE); return f() }
  const problem = err && <p className="bad" role="alert">{err}</p>
  const wait = (label) => <button className="b green full" disabled={busy}>{busy ? "One moment…" : label}</button>

  if (acct?.loading && !busy) return <Page onBack={onBack}><p className="sub">Loading your account…</p></Page>
  if (acct?.name) return <Page onBack={onBack}><h2>{acct.name}</h2><p className="sub">Signed in as {acct.email}</p>
    <p className="note">Only you can play as {acct.name}. Sign in on another device to take your seat with you.</p>
    {sent ? <p className="sub">Check {acct.email} for a link to set a new password.</p> : <button className="b slate full" disabled={busy} onClick={run(async () => { await auth.reset(acct.email); setSent(true) })}>Change my password</button>}
    <button className="b slate full" disabled={busy} onClick={run(auth.signOut)}>Sign out</button>{problem}</Page>
  if (acct && !busy) return <Page onBack={onBack}><h2>Choose your username</h2>
    <form onSubmit={run(checked(() => auth.pickName(name)))}><Username val={name} set={setName} />{problem}{wait("Save username")}</form>
    <button className="link" onClick={run(auth.signOut)}>Sign out</button></Page>
  return <Page onBack={onBack}><h2>{TITLE[mode]}</h2>
    {mode === "forgot" && sent ? <p className="sub">If {email.trim()} has an account, a link to set a new password is on its way.</p>
      : <form onSubmit={run(mode === "in" ? () => auth.signIn(email, pw) : mode === "up" ? checked(() => auth.signUp(email, pw, name)) : async () => { await auth.reset(email); setSent(true) })}>
        {mode === "up" && <Username val={name} set={setName} />}
        <label className="field">Email<input id="email" type="email" value={email} required autoComplete="email" onChange={(e) => setEmail(e.target.value)} /></label>
        {mode === "up" && <p className="note">Used only to sign in and to reset your password. Other players don't see it.</p>}
        {mode !== "forgot" && <label className="field">Password<input id="password" type="password" value={pw} required minLength={mode === "up" ? 8 : undefined} autoComplete={mode === "up" ? "new-password" : "current-password"} onChange={(e) => setPw(e.target.value)} />{mode === "up" && "At least 8 characters"}</label>}
        {problem}{wait(mode === "forgot" ? "Send me a link" : TITLE[mode])}</form>}
    {mode !== "up" && <button className="link" onClick={to("up")}>Create an account</button>}
    {mode !== "in" && <button className="link" onClick={to("in")}>I have an account</button>}
    {mode === "in" && <button className="link" onClick={to("forgot")}>I forgot my password</button>}
    <p className="note">You don't need an account to play. It keeps your username yours.</p></Page>
}
