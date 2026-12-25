/* The connection between the phones.
   The game asks for a "room": it sets its own presence and hears everyone else's. Here that room is made with
   PeerJS: the phone that hosts a game is the hub, the others connect to it with the room code, straight from
   phone to phone. Cards and votes are already sealed by the game itself before they get here. */
{
const PRE='mafia-party-7k2-',CONF=window.PEER_CONFIG,J=JSON.stringify,ls=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
let mine={},tabs=new Map(),far=new Map(),heard=[],conn=[],hub=null,link=null,was=null,raf=0;
const self1=(p,o)=>({peer:'',by:null,isMe:false,sameTab:false,kind:'viewer',guest:false,...o,presence:p});
const list=()=>[self1(mine,{isMe:true,sameTab:true}),...[...tabs.values()].map(p=>self1(p,{isMe:true})),...[...far.values()].map(p=>self1(p))];
const tell=()=>{raf=0;const peers=list();for(const f of heard)f({peers,joined:[],left:[],updated:[]})};
const soon=()=>{raf||=setTimeout(tell,25)};
const now=()=>{clearTimeout(raf);tell()};
const online=()=>hub?hub.ok():mine.at?!!link?.ok():true;
const line=()=>{const o=online();if(o!==was){was=o;for(const f of conn)f(o)}};
const read=s=>{try{return typeof s==='string'&&s.length<40000?JSON.parse(s):null}catch{return null}};

/* other tabs of the same browser: the game keeps a seat in one tab only */
let bc=null;try{bc=new BroadcastChannel('mafia-tabs')}catch{}
const me=Math.random().toString(36).slice(2);
if(bc){bc.onmessage=({data:d})=>{if(d.hi)bc.postMessage({i:me,p:mine});else if(d.bye)tabs.delete(d.i);else tabs.set(d.i,d.p);soon()};bc.postMessage({hi:1});addEventListener('pagehide',()=>bc.postMessage({i:me,bye:1}));addEventListener('pageshow',e=>{if(e.persisted)bc.postMessage({i:me,p:mine})})}

/* the host's phone */
function openHub(code){
 let dead=false,peer,open=false,t=0;const cs=new Map();   // connection -> {p: presence, at: last heard}
 const send=()=>{t=0;const small=[...cs.values()].filter(x=>x.p).map(x=>({name:x.p.name,pub:x.p.pub}));
  const m=J({l:[mine,...small]});for(const c of cs.keys())if(c.open)try{c.send(m)}catch{}};
 const push=()=>{t||=setTimeout(send,30)};
 const drop=c=>{if(cs.delete(c)){far.delete(c);soon();push();line()}};
 const start=()=>{if(dead)return;const p=peer=new Peer(PRE+code,CONF);
  p.on('open',()=>{open=true;line()});
  p.on('connection',c=>{
   if(cs.size>60)return c.close();cs.set(c,{p:null,at:Date.now()});
   c.on('open',()=>push());c.on('close',()=>drop(c));c.on('error',()=>drop(c));
   c.on('data',s=>{const m=read(s),x=cs.get(c);if(!m||!x||dead)return;x.at=Date.now();
    if(m.ping)try{c.send('{"pong":1}')}catch{}
    if(m.p&&typeof m.p==='object'){const q={...m.p,room:null};if(q.pub&&q.pub===mine.pub)return;
     if(q.pub)for(const[o,y]of cs)if(o!==c&&y.p?.pub===q.pub){drop(o);o.close()}   // the same player came back on a new line
     x.p=q;far.set(c,q);soon();push();line()}})});
  p.on('disconnected',()=>{open=false;line();setTimeout(()=>{if(!dead&&p===peer&&!p.destroyed&&p.disconnected)p.reconnect()},1500)});
  p.on('error',e=>{if(dead||p!==peer)return;if(['unavailable-id','network','server-error','socket-error','socket-closed','browser-incompatible'].includes(e.type)&&(e.type==='unavailable-id'||p.destroyed)){open=false;line();p.destroy();setTimeout(start,2500)}})};
 start();
 const iv=setInterval(()=>{for(const[c,x]of cs)if(Date.now()-x.at>16000){drop(c);c.close()}if(peer.disconnected&&!peer.destroyed)try{peer.reconnect()}catch{}},4000);
 return{code,push,ok:()=>open||[...cs.values()].some(x=>x.p),
  stop(){send();dead=true;clearInterval(iv);clearTimeout(t);far.clear();soon();const p=peer;setTimeout(()=>p.destroy(),600)}}}

/* everyone else's phone */
function openLink(code){
 let dead=false,peer,c=null,last=Date.now(),t=0,tm=0,got=false,waits=[];
 const done=()=>{for(const f of waits.splice(0))f()};
 const send=()=>{t=0;if(c?.open)try{c.send(J({p:mine}))}catch{}};
 const lost=()=>{if(dead)return;c=null;got=false;if(far.size){far.clear();soon()}line();clearTimeout(tm);tm=setTimeout(dial,mine.at?2000:6000)};
 const dial=()=>{clearTimeout(tm);if(dead)return;if(document.hidden){tm=setTimeout(dial,2000);return}
  if(!peer||peer.destroyed)return fresh();if(peer.disconnected){try{peer.reconnect()}catch{}tm=setTimeout(dial,1500);return}if(!peer.open){tm=setTimeout(dial,500);return}
  const k=c=peer.connect(PRE+code,{reliable:true});last=Date.now();
  k.on('open',()=>{last=Date.now();send()});
  k.on('data',s=>{if(k!==c||dead)return;last=Date.now();const m=read(s);if(!Array.isArray(m?.l))return;
   got=true;far.clear();m.l.forEach((p,i)=>{if(p&&typeof p==='object'&&(!mine.pub||p.pub!==mine.pub))far.set(i,i?{...p,room:null}:p)});now();line();done()});
  k.on('close',()=>{if(k===c)lost()});k.on('error',()=>{if(k===c)lost()})};
 const fresh=()=>{const p=peer=new Peer(CONF);p.on('open',()=>{if(p===peer&&!c)dial()});
  p.on('error',e=>{if(dead||p!==peer)return;if(e.type==='peer-unavailable'){done();lost()}else if(!got){if(p.destroyed||e.type==='network')p.destroy();lost()}})};
 fresh();
 const check=()=>{if(c&&Date.now()-last>13000){const o=c;lost();try{o.close()}catch{}try{peer.destroy()}catch{}}else if(c?.open)try{c.send('{"ping":1}')}catch{}};
 const iv=setInterval(check,4000),vis=()=>{if(document.hidden)return;if(c)check();else dial()};document.addEventListener('visibilitychange',vis);
 return{code,push(){t||=setTimeout(send,20)},ok:()=>got,wait:()=>got?Promise.resolve():new Promise(f=>{waits.push(f);setTimeout(f,10000);if(!c)dial()}),
  stop(){send();dead=true;clearInterval(iv);clearTimeout(tm);clearTimeout(t);document.removeEventListener('visibilitychange',vis);far.clear();soon();done();const p=peer;setTimeout(()=>p?.destroy(),500)}}}

/* keep the screen on during a game: a sleeping phone leaves the room */
let lock=null;const awake=async()=>{const need=!!(hub||mine.at);if(need&&!lock&&!document.hidden)try{lock=await navigator.wakeLock?.request('screen')||null;lock?.addEventListener('release',()=>{lock=null})}catch{}else if(!need&&lock)lock.release().catch(()=>{})};
document.addEventListener('visibilitychange',awake);

const go=code=>{code=String(code||'').toUpperCase();if(hub||!/^[A-Z0-9]{5}$/.test(code)||link?.code===code)return;link?.stop();link=openLink(code)};
const hash=()=>go((/^#room-([a-z0-9]{5})$/i.exec(location.hash)||[])[1]);
const room={
 async presence(patch){
  mine={...mine,...patch};for(const k in mine)if(mine[k]==null)delete mine[k];
  const code=mine.room?.code||'';
  if(hub&&hub.code!==code){hub.stop();hub=null}
  if(code&&!hub){link?.stop();link=null;hub=openHub(code)}
  if(!hub&&mine.at&&!link)go(ls('bb-at')?.cache?.code);
  bc?.postMessage({i:me,p:mine});hub?.push();link?.push();soon();line();awake()},
 onPeers(f){heard.push(f);setTimeout(()=>f({peers:list(),joined:[],left:[],updated:[]}))},
 onConnection(f){conn.push(f);setTimeout(()=>f(online()))},
 /* look for a room by its code; resolves when it has answered, or could not be found */
 async open(code){go(code);await link?.wait()}};
addEventListener('hashchange',hash);
window.claude={use:async n=>{if(n!=='room'||!window.Peer)return null;hash();return room}};
}
