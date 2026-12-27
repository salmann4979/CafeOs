// Customer's live order status. Opens after ordering, or from a ?order= link.
(function(){
  const slug=location.pathname.split('/')[2],steps=['Pending','New','Preparing','Ready','Served'];
  const text={Pending:'Waiting for the café to accept',New:'Order accepted',Preparing:'Your food is being prepared',Ready:'Your food is ready',Served:'Served. Enjoy!',Cancelled:'Order cancelled. Please ask at the counter.'};
  function track(no,box){
    const el=document.createElement('div');el.style.cssText='margin:18px 0;font-size:18px';box.appendChild(el);
    const tick=async()=>{const r=await fetch(`/api/public/${slug}/status/${encodeURIComponent(no)}`);if(!r.ok)return;const d=await r.json(),at=steps.indexOf(d.status);
      el.innerHTML=`<b>${text[d.status]||d.status}</b><div style="display:flex;gap:4px;margin:10px 0">${steps.map((_,i)=>`<i style="flex:1;height:8px;border-radius:4px;background:${i<=at?'#2f7d46':'#ddd'}"></i>`).join('')}</div>${d.bill?`<a class="primary" href="${d.bill}" target="_blank">Download bill (PDF)</a>`:''}`};
    tick();setInterval(tick,10000);
  }
  const asked=new URLSearchParams(location.search).get('order');
  if(asked){const card=document.createElement('div');card.style.cssText='position:fixed;inset:0;background:#fbf6ef;z-index:99;padding:40px 24px;text-align:center;overflow:auto';card.innerHTML='<h2>Your order</h2>';document.body.appendChild(card);track(asked,card);return;}
  new MutationObserver(()=>{const box=document.querySelector('.success-order');if(!box||box.dataset.track)return;box.dataset.track=1;track(box.querySelector('p strong').textContent,box)}).observe(document.body,{childList:true,subtree:true});
})();
