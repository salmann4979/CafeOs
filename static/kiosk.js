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
start.onclick=()=>{start.remove();document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen().catch(()=>{});
['pointerdown','keydown','scroll'].forEach(e=>addEventListener(e,arm,true));arm();};
})();
