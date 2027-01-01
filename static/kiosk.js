(function(){
const make=(t,text,css,parent)=>{const e=document.createElement(t);e.textContent=text;e.style.cssText=css;parent&&parent.appendChild(e);return e;};
const q=new URLSearchParams(location.search);
if(location.pathname==='/'){ // staff side: one button
new MutationObserver(()=>{const out=document.querySelector('.workspace-tabs .kout');
const cafe=JSON.parse(localStorage.getItem('cafeos_cafe')||'{}');
if(!out||!cafe.slug||document.querySelector('.kks'))return;
const b=make('button','Start Kiosk','');b.className='kout kks';out.before(b);
b.onclick=()=>{if(!confirm('Start customer kiosk? You will be signed out on this device.'))return;
localStorage.removeItem('cafeos_token');localStorage.removeItem('cafeos_cafe');location.replace('/c/'+cafe.slug+'?kiosk=1');};
}).observe(document.body,{childList:true,subtree:true});return;}
if(q.get('kiosk')!=='1')return;
let timer;const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>{localStorage.clear();sessionStorage.clear();location.reload();},60000);};
const start=make('button','☕ Tap to order','position:fixed;inset:0;width:100%;z-index:1000;border:0;background:#2b221b;color:#e8bf85;font-size:40px;font-weight:bold',document.body);
// pickTable: ask where the customer sits, then put that table on the order
let table=null;const send=window.fetch;
window.fetch=async(u,o)=>{const order=o&&o.method==='POST'&&String(u).endsWith('/orders');
if(order&&table)o={...o,body:JSON.stringify({...JSON.parse(o.body),table_id:table})};
const r=await send(u,o);if(order&&r.ok)setTimeout(()=>location.reload(),20000);return r;};
async function pickTable(){if(q.get('table'))return;
const box=make('div','','position:fixed;inset:0;z-index:999;overflow:auto;background:#2b221b;color:#f6f2ee;text-align:center;padding:32px 12px',document.body);
make('h2','Where are you sitting?','',box);
const add=(text,id)=>{make('button',text,'margin:8px;padding:24px;min-width:140px;font-size:22px;border:0;border-radius:16px;background:#e8bf85;color:#2b221b;font-weight:bold',box).onclick=()=>{table=id;box.remove();};};
add('Takeaway',null);
try{const d=await(await send('/api/public/'+location.pathname.split('/')[2]+'/menu')).json();d.tables.forEach(t=>add('Table '+t.label.replace(/^table\s*/i,''),t.id));}catch(e){}}
start.onclick=()=>{pickTable();start.remove();document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen().catch(()=>{});
['pointerdown','keydown','scroll'].forEach(e=>addEventListener(e,arm,true));arm();};
})();
