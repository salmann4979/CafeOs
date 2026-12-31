// "Download app" button: uses the browser's install box, or shows the steps when there is none.
(function(){
  if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)return;
  let offer=null;
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();offer=e;});
  const el=(tag,cls,text,parent)=>{const e=document.createElement(tag);e.className=cls;if(text)e.textContent=text;if(parent)parent.appendChild(e);return e;};
  function steps(){
    const ua=navigator.userAgent;
    const list=/iPhone|iPad/.test(ua)?['Open this page in Safari','Tap the Share button','Tap “Add to Home Screen”']
      :/Android/.test(ua)?['Open this page in Chrome','Tap the ⋮ menu','Tap “Install app” or “Add to Home screen”']
      :/Safari/.test(ua)&&!/Chrome|Edg/.test(ua)?['Open the File menu','Click “Add to Dock”']
      :['Use Chrome or Edge','Click the install icon in the address bar'];
    const back=el('div','dl-back','',document.body),box=el('div','dl-box','',back);
    el('img','','',box).src='/static/icon-192.png';el('h3','','Get CafeOS',box);
    const ol=el('ol','','',box);list.forEach(t=>el('li','',t,ol));
    el('button','primary','Got it',box).onclick=()=>back.remove();
    back.onclick=e=>{if(e.target===back)back.remove();};
  }
  async function install(){if(!offer)return steps();offer.prompt();await offer.userChoice;offer=null;}
  function make(cls){const b=el('button',cls,'⤓ Download app');b.type='button';b.onclick=install;return b;}
  const signIn=document.getElementById('navLogin');
  if(signIn)signIn.before(make('dl-btn'));
  new MutationObserver(()=>{
    const out=document.querySelector('.workspace-tabs .kout');
    if(out&&!document.querySelector('.kdl'))out.before(make('kout kdl'));
  }).observe(document.body,{childList:true,subtree:true});
})();
