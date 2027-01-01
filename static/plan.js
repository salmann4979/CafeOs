// Hide what the cafe's plan does not include (the server blocks it too)
(function(){
  const where={kitchen:'[data-tab="kitchen"]',inventory:'[data-tab="inventory"]',staff:'[data-tab="staff"]',analytics:'[data-tab="analytics"]',expenses:'[data-tab="expenses"]',predictions:'[data-tab="predict"]',intel:'[data-tab="intel"]',delivery:'.kdv',puzzle:'.kpz',kiosk:'.kks',kunjappan:'#bot'};
  let off=[],token='';
  const hide=()=>off.forEach(f=>where[f]&&document.querySelectorAll(where[f]).forEach(e=>{if(e.style.display!=='none')e.style.setProperty('display','none','important');}));
  async function load(){
    const t=localStorage.getItem('cafeos_token')||'';
    if(!t){off=[];token='';return;}
    if(t===token)return;
    try{const r=await fetch('/api/plan',{headers:{Authorization:'Bearer '+t}});if(r.ok){off=(await r.json()).off;token=t;hide();}}catch(e){}
  }
  new MutationObserver(hide).observe(document.body,{childList:true,subtree:true});
  setInterval(load,2000);load();
})();
