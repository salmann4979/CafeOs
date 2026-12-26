async function intelTab(root){
  const d=await api('/api/intel');
  const box='background:#fff;color:#2b221b;border-radius:10px;padding:18px;min-width:0';
  const num=(kind,x,v)=>`<input type="number" min="0" step="any" data-${kind}="${x.id}" value="${v??''}" style="width:78px;padding:7px;border:1px solid #dbd2c9;border-radius:6px">`;
  const groups=[['star','Stars','Sells well, good profit','#2f9e6a'],['price','Check the price','Sells well, lower profit','#e8bf85'],['gem','Hidden gems','Good profit, sells less','#d68f48'],['rethink','Rethink','Lower sales and profit','#d9482b']];
  const bars=Array.from({length:d.needed},(_,i)=>`<i style="height:22px;border-radius:4px;background:${i<d.days?'#e8bf85':'#f2ece6'}"></i>`).join('');
  root.innerHTML=`<div class="section-head"><div><h3>CafeOS Intelligence</h3><p>Built only from your café’s own sales.</p></div></div>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:16px">
  <div style="${box}"><h4>Smart Waste Predictor</h4>
    <p>${d.ready?'Likely demand for '+d.tomorrow+' (full plates)':`Predictions start after ${d.needed} days of sales. Collected: ${d.days}.`}</p>
    <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin:12px 0">${bars}</div>
    <div style="overflow-x:auto"><table style="width:100%;text-align:left"><tr><th>Item</th><th>Make</th><th>Usually left</th><th>Left today</th></tr>
    ${d.items.map(x=>`<tr><td>${escapeHtml(x.name)}</td><td><b>${d.ready?x.make:'Learning'}</b></td><td>${x.usual_left??'-'}</td><td>${num('left',x,x.left_today)}</td></tr>`).join('')}</table></div></div>
  <div style="${box}"><h4>Profit Radar</h4><p>Last 30 days, before GST and discounts.</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0">${groups.map(([k,t,s,c])=>`<div style="border:1px solid #efe8e1;border-top:5px solid ${c};border-radius:8px;padding:10px"><b>${t}</b><br><small>${s}</small><p>${d.items.filter(x=>x.group===k).map(x=>escapeHtml(x.name)).join(', ')||'-'}</p></div>`).join('')}</div>
    <p>Cost to make one full plate (₹). Add at least two items.</p>
    ${d.items.map(x=>`<div style="display:flex;justify-content:space-between;gap:8px;padding:5px 0"><span>${escapeHtml(x.name)}</span>${num('cost',x,x.cost)}</div>`).join('')}</div></div>`;
  for(const kind of ['left','cost'])root.querySelectorAll(`[data-${kind}]`).forEach(el=>el.onchange=async()=>{
    if(el.value==='')return;
    try{await api(`/api/intel/${kind==='left'?'leftover':'cost'}/${el.dataset[kind]}`,{method:'PUT',body:JSON.stringify({value:Number(el.value)})});await intelTab(root);}catch(e){alert(e.message);}
  });
}
