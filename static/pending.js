// Tells the owner or cashier that QR orders are waiting to be accepted.
(function(){
  const bar=document.createElement('button');
  bar.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:16px;z-index:60;background:#b3432f;color:#fff;border:0;border-radius:30px;padding:13px 22px;font-weight:700;display:none;cursor:pointer';
  document.body.appendChild(bar);
  bar.onclick=()=>document.querySelector('.tab[data-tab="orders"]')?.click();
  async function check(){
    const tab=document.querySelector('.tab[data-tab="orders"]');
    if(!tab||!localStorage.getItem('cafeos_token')){bar.style.display='none';return}
    try{const n=(await api('/api/orders')).filter(o=>o.status==='Pending').length;
      bar.textContent=`${n} QR order${n>1?'s':''} waiting. Tap, then change Pending to New`;bar.style.display=n?'':'none';}catch(e){bar.style.display='none'}
  }
  setInterval(check,15000);setTimeout(check,3000);
})();

// Accept / Reject buttons on waiting QR orders.
new MutationObserver(()=>{
  document.querySelectorAll('select[data-status]').forEach(sel=>{
    if(sel.value!=='Pending'||sel.dataset.ab)return; sel.dataset.ab=1;
    for(const [text,value] of [['Reject','Cancelled'],['Accept','New']]){const b=document.createElement('button');b.className=value==='New'?'primary':'small-btn danger';b.textContent=text;
      b.onclick=()=>{if(value==='Cancelled'&&!confirm('Reject this order?'))return;sel.value=value;sel.dispatchEvent(new Event('change'))};sel.after(b);}
  });
}).observe(document.body,{childList:true,subtree:true});
