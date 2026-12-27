// Tells the owner or cashier that QR orders are waiting to be accepted.
(function(){
  const bar=document.createElement('button');
  bar.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:16px;z-index:60;background:#b3432f;color:#fff;border:0;border-radius:30px;padding:13px 22px;font-weight:700;display:none;cursor:pointer';
  document.body.appendChild(bar);
  bar.onclick=()=>document.querySelector('.tab[data-tab="orders"]')?.click();
  let seen=0,audio;
  document.addEventListener('click',()=>{audio=audio||new (window.AudioContext||window.webkitAudioContext)();audio.resume()});
  function beep(){if(!audio)return;[0,.25].forEach(t=>{const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=880;g.gain.value=.25;o.connect(g).connect(audio.destination);o.start(audio.currentTime+t);o.stop(audio.currentTime+t+.18)})}
  async function check(){
    const tab=document.querySelector('.tab[data-tab="orders"]');
    if(!tab||!localStorage.getItem('cafeos_token')){bar.style.display='none';return}
    try{const n=(await api('/api/orders')).filter(o=>o.status==='Pending').length;if(n>seen)beep();seen=n;
      bar.textContent=`${n} QR order${n>1?'s':''} waiting. Tap, then change Pending to New`;bar.style.display=n?'':'none';}catch(e){bar.style.display='none'}
  }
  setInterval(check,10000);setTimeout(check,3000);
})();

// Accept / Reject buttons on waiting QR orders.
new MutationObserver(()=>{
  document.querySelectorAll('select[data-status]').forEach(sel=>{
    if(sel.value!=='Pending'||sel.dataset.ab)return; sel.dataset.ab=1;
    for(const [text,value] of [['Reject','Cancelled'],['Accept','New']]){const b=document.createElement('button');b.className=value==='New'?'primary':'small-btn danger';b.textContent=text;
      b.onclick=()=>{if(value==='Cancelled'&&!confirm('Reject this order?'))return;sel.value=value;sel.dispatchEvent(new Event('change'))};sel.after(b);}
  });
}).observe(document.body,{childList:true,subtree:true});

// Sold out buttons on the kitchen screen.
new MutationObserver(async()=>{
  const root=document.getElementById('workspaceContent')?.firstElementChild;
  if(!root||root.dataset.so||document.querySelector('.tab.active')?.dataset.tab!=='kitchen'||root.querySelector('.loading')||!root.children.length)return;
  root.dataset.so=1;
  const box=document.createElement('div');root.appendChild(box);
  const draw=async()=>{const list=await api('/api/soldout');box.innerHTML='<h4>Sold out (tap to change)</h4>';list.forEach(x=>{const b=document.createElement('button');b.className='small-btn';b.style.margin='3px';b.textContent=x.available?x.name:`✕ ${x.name} (sold out)`;if(!x.available)b.style.color='#b3261e';b.onclick=async()=>{await api('/api/soldout/'+x.id,{method:'PATCH'});draw()};box.appendChild(b)})};
  draw();
}).observe(document.body,{childList:true,subtree:true});
