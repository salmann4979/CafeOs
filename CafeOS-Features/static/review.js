// After ordering, the customer can rate the food.
new MutationObserver(()=>{
  const box=document.querySelector('.success-order');
  if(!box||box.dataset.review)return; box.dataset.review='1';
  const order=box.querySelector('p strong').textContent, slug=location.pathname.split('/')[2];
  const r=document.createElement('div'); r.style.cssText='margin-top:24px';
  r.innerHTML=`<h3>After your food, rate us</h3><div>${[1,2,3,4,5].map(n=>`<button data-s="${n}" style="font-size:34px;background:none;border:0;color:#e8a93a;padding:4px;cursor:pointer">☆</button>`).join('')}</div><textarea maxlength="300" placeholder="How was it? (optional)" style="width:100%;min-height:70px;margin:8px 0;padding:10px;border-radius:10px"></textarea><button class="primary" disabled>Send review</button>`;
  box.appendChild(r); let stars=0; const send=r.querySelector('.primary');
  r.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{stars=+b.dataset.s;send.disabled=false;r.querySelectorAll('[data-s]').forEach(x=>x.textContent=x.dataset.s<=stars?'★':'☆')});
  send.onclick=async()=>{send.disabled=true;try{const res=await fetch(`/api/public/${slug}/reviews`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({order_number:order,stars,comment:r.querySelector('textarea').value})});if(!res.ok)throw new Error((await res.json()).detail);r.innerHTML='<h3>Thank you for your review ♥</h3>'}catch(e){alert(e.message||'Could not send');send.disabled=false}};
}).observe(document.body,{childList:true,subtree:true});
