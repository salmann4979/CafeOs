// Staff: WhatsApp status update button, and the Bill tab for served orders.
(function(){
  const me=()=>JSON.parse(localStorage.getItem('cafeos_cafe')||'{}');
  const words={New:'has been accepted',Preparing:'is being prepared',Ready:'is ready',Served:'has been served',Cancelled:'was cancelled',Pending:'is waiting to be accepted'};
  new MutationObserver(async()=>{
    const fresh=[...document.querySelectorAll('select[data-status]:not([data-wa])')];
    if(!fresh.length||me().role==='kitchen')return; fresh.forEach(s=>s.dataset.wa=1);
    let list;try{list=await api('/api/orders')}catch(e){return}
    fresh.forEach(sel=>{const o=list.find(x=>String(x.id)===sel.dataset.status);if(!o||!o.phone)return;
      const b=document.createElement('button');b.className='small-btn';b.textContent='WhatsApp update';
      b.onclick=()=>window.open(`https://wa.me/91${o.phone}?text=${encodeURIComponent(`${me().name}: your order ${o.order_number} ${words[sel.value]}. Track it: ${location.origin}/c/${me().slug}?order=${o.order_number}`)}`,'_blank');
      sel.parentElement.appendChild(b);});
  }).observe(document.body,{childList:true,subtree:true});
  async function refresh(){
    const pos=document.querySelector('.tab[data-tab="pos"]');if(!pos)return;
    let b=document.querySelector('.kbill');
    if(!b){b=document.createElement('button');b.className='tab kbill';b.dataset.tab='bill';b.textContent='Bill';pos.after(b);b.onclick=()=>{pos.click();setTimeout(()=>document.getElementById('tableRefresh')?.scrollIntoView(),1800)}}
    try{const n=(await api('/api/bills/tables')).filter(t=>t.served).length;b.textContent=n?`Bill (${n} served)`:'Bill'}catch(e){}
  }
  setInterval(refresh,10000);setTimeout(refresh,1500);
})();
