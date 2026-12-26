async function dashboardTab(root){
  const rv=await api('/api/reviews'),d=await api('/api/dashboard'),e=escapeHtml,rs=v=>'₹'+Math.round(v).toLocaleString('en-IN');
  const day=n=>{const x=new Date(d.today+'T00:00:00Z');x.setUTCDate(x.getUTCDate()-n);return x.toISOString().slice(0,10)};
  const get=k=>d.daily[k]||[0,0],t=get(d.today),y=get(day(1)),h=new Date().getHours();
  const diff=(a,b)=>b?`<small class="${a<b?'dn':'up'}">${a<b?'↓':'↑'} ${Math.abs(Math.round((a-b)*100/b))}% vs yesterday</small>`:'<small>today</small>';
  const stat=(n,v,s)=>`<div class="dc"><span>${n}</span><b>${v}</b>${s}</div>`;
  const go=(tab,extra)=>{const b=document.querySelector(`.tab[data-tab=${tab}]`);if(b){b.click();if(extra)setTimeout(extra,900)}};
  const hr=x=>((x+11)%12+1)+(x%24<12?' AM':' PM');
  root.innerHTML=`<div class="dash">
  <div class="dtop"><input id="dSearch" list="dList" placeholder="Search menu or section, then press Enter"><datalist id="dList">${[...d.menu,...[...document.querySelectorAll('.tab')].map(x=>x.textContent)].map(x=>`<option value="${e(x)}">`).join('')}</datalist>
    <span class="chip">${e(d.cafe)}</span><button class="chip" id="dBell">🔔 ${d.new_orders}</button></div>
  <h2>Good ${h>=5&&h<12?'morning':h<17&&h>=12?'afternoon':'evening'}, ${e(d.owner)}</h2><p>Here’s what’s happening at your café today.</p>
  <div class="dstats">${stat('Total orders',t[0],diff(t[0],y[0]))}${stat('Total revenue',rs(t[1]),diff(t[1],y[1]))}${stat('Active tables',`${d.active_tables} / ${d.tables}`,'<small>waiting for bill</small>')}${stat('Rating',rv.count?rv.average+' ★':'-',`<small>${rv.count} reviews</small>`)}</div>
  <div class="dmid"><div class="dc"><div class="dh"><h4>Sales overview</h4><span>${['week','month','year'].map(p=>`<button data-p="${p}">This ${p}</button>`).join('')}</span></div><div id="dChart"></div></div>
    <div class="dc"><div class="dh"><h4>Top items</h4><small>7 days</small></div>${d.top.map(x=>`<div class="drow"><img src="/photo/${x.id}" alt="" onerror="this.remove()"><div><b>${e(x.name)}</b><br><small>${x.sold} sold${x.change===null?'':` · ${x.change>=0?'↑':'↓'} ${Math.abs(x.change)}%`}</small></div></div>`).join('')||'<p>No sales yet.</p>'}</div>
    <div class="dc"><div class="dh"><h4>Upcoming orders</h4></div>${d.open.map(o=>`<div class="drow"><div><b>#${e(o.no)}</b> <small>${o.minutes<60?o.minutes+' min ago':Math.floor(o.minutes/60)+' h ago'}</small><br><small>${e(o.items)}</small></div><em>${e(o.status)}</em></div>`).join('')||'<p>No open orders.</p>'}<button class="link" data-go="orders">View all orders →</button></div></div>
  <div class="dquick">${[['pos','New order (F2)'],['menu','Add menu item'],['tables','Manage tables'],['analytics','View reports'],['pos','Bill settings']].map(([k,n])=>`<button data-go="${k}" data-n="${n}">${n}</button>`).join('')}
    <div class="insight"><b>Smart insights</b><br>${d.busy===null?'Busiest time appears after 20 orders.':`Your busiest time is ${hr(d.busy)} – ${hr(d.busy+2)}.`}</div></div></div>`;
  const draw=p=>{
    let pts;
    if(p==='year'){const m={};for(const[k,v]of Object.entries(d.daily))m[k.slice(0,7)]=(m[k.slice(0,7)]||0)+v[1];
      pts=Array.from({length:12},(_,i)=>{const x=new Date(d.today.slice(0,7)+'-01T00:00:00Z');x.setUTCMonth(x.getUTCMonth()-11+i);return[x.toLocaleString('en',{month:'short',timeZone:'UTC'}),m[x.toISOString().slice(0,7)]||0]})}
    else{const n=p==='week'?7:30;pts=Array.from({length:n},(_,i)=>{const k=day(n-1-i);return[p==='week'?new Date(k).toLocaleString('en',{weekday:'short',timeZone:'UTC'}):k.slice(8),get(k)[1]]})}
    const max=Math.max(1,...pts.map(x=>x[1])),X=i=>50+i*540/(pts.length-1),Y=v=>190-v*165/max,line=pts.map((x,i)=>X(i)+','+Y(x[1])).join(' ');
    root.querySelector('#dChart').innerHTML=`<svg viewBox="0 0 610 220" style="width:100%">${[0,.5,1].map(f=>`<line x1="50" x2="590" y1="${Y(max*f)}" y2="${Y(max*f)}" stroke="#e8ded2"/><text x="0" y="${Y(max*f)+4}" font-size="11" fill="#8a7a6c">${rs(max*f)}</text>`).join('')}<polygon points="50,190 ${line} 590,190" fill="#2f5d3a1f"/><polyline points="${line}" fill="none" stroke="#2f5d3a" stroke-width="2.5"/>${pts.map((x,i)=>`<circle cx="${X(i)}" cy="${Y(x[1])}" r="3" fill="#2f5d3a"><title>${x[0]}: ${rs(x[1])}</title></circle>${pts.length<15||i%5===0?`<text x="${X(i)}" y="212" font-size="11" text-anchor="middle" fill="#8a7a6c">${x[0]}</text>`:''}`).join('')}</svg>`;
    root.querySelectorAll('[data-p]').forEach(b=>b.classList.toggle('sel',b.dataset.p===p));
  };
  draw('week');
  root.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>draw(b.dataset.p));
  root.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go,b.dataset.n==='Add menu item'?()=>document.getElementById('addItem')?.click():null));
  root.querySelector('#dBell').onclick=()=>go('orders');
  root.querySelector('#dSearch').onchange=ev=>{const v=ev.target.value.toLowerCase();const s=[...document.querySelectorAll('.tab')].find(x=>x.textContent.toLowerCase()===v);if(s)s.click();else if(v)go('menu')};
}
document.addEventListener('keydown',ev=>{if(ev.key==='F2'){ev.preventDefault();document.querySelector('.tab[data-tab=pos]')?.click()}});
