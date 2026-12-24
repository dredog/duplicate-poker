import { createOrbit, startHand, act, seatName, posOf } from "../src/engine/orbit.js"
import { decide } from "../src/engine/bots.js"
import { TYPES, STANDIN, BOTS } from "../src/engine/profiles.js"
const N=+process.argv[2]||150, keys=[...Object.keys(TYPES),STANDIN], S={}
keys.forEach(k=>S[k]={h:0,net:0,vpip:0,pfr:0,faced:0,fold:0,wtsd:0,saw:0,bust:0,orb:0})
const t0=Date.now(); let hands=0,sd=0,flops=0
const OFF=+process.argv[3]||0; for(let o=OFF;o<OFF+N;o++){
  // Test seat replaces one seat among Balanced; same deal for each type
  for(const k of keys){ const seats=Array.from({length:6},(_,i)=>({id:i,name:"b",type:i===o%6?k:["balanced","balanced","station","nit","maniac","tag"][(i+o)%6]}))
    const st=createOrbit({key:"t"+o,seats,stack:1000,sb:5,bb:10,ante:10,hands:6,bots:BOTS}); let g=0
    while(!st.done){ if(st.phase==="play"){act(st,decide(st))} else {
        const l=st.last,me=o%6; hands++; if(l.net.reduce((a,b)=>a+b,0)!==0)throw Error("chips "+l.net); if(l.showdown)sd++; if(l.hist.some(h=>h.st>0))flops++
        const q=S[k]; if(l.start[me]>0){q.h++;q.net+=l.net[me]; const pre=l.hist.filter(h=>h.s===me&&h.st===0); if(pre.some(h=>h.a==="c"||h.a==="r"))q.vpip++; if(pre.some(h=>h.a==="r"))q.pfr++
          const post=l.hist.filter(h=>h.s===me&&h.st>0); post.forEach(h=>{if(h.a==="c"||h.a==="r"||h.a==="f"){q.faced++;if(h.a==="f")q.fold++}}); if(post.length)q.saw++; if(l.showdown&&!l.folded[me])q.wtsd++}
        startHand(st)} if(++g>3000)throw Error("loop") }
    S[k].orb++; if(st.chips[o%6]<=0)S[k].bust++
  }}
const ms=Date.now()-t0
console.log({hands,ms,msPerHand:ms/hands,flop:flops/hands,sd:sd/hands})
console.table(Object.fromEntries(keys.map(k=>{const q=S[k];return[k,{bb100:+(q.net/q.h*10).toFixed(1),vpip:+(q.vpip/q.h*100).toFixed(0),pfr:+(q.pfr/q.h*100).toFixed(0),foldToBet:+(q.fold/q.faced*100).toFixed(0),wtsd:+(q.wtsd/q.saw*100).toFixed(0),bust:+(q.bust/q.orb*100).toFixed(0)}]})))
import("node:fs").then(f=>f.writeFileSync("/tmp/sim"+OFF+".json",JSON.stringify(S)))
