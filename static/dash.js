const KI={dashboard:'M3 11l9-8 9 8v10h-6v-6H9v6H3z',menu:'M3 5h7l2 2 2-2h7v14h-7l-2 2-2-2H3zM12 7v13',tables:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',pos:'M3 6h18v12H3zM3 10h18',orders:'M5 8h14l-1 13H6zM9 8a3 3 0 016 0',kitchen:'M6 14a4 4 0 112-8 4 4 0 018 0 4 4 0 112 8v6H6z',inventory:'M12 3l8 4v10l-8 4-8-4V7zM4 7l8 4 8-4M12 11v10',staff:'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0M16 4a4 4 0 010 7M18 14a7 7 0 014 7',expenses:'M3 6h16v3h2v11H3zM15 14h2',analytics:'M4 20v-6M10 20V9M16 20V4M2 21h20',predict:'M3 17l6-6 4 4 8-9M15 6h6v6',intel:'M12 3l2 6 6 3-6 3-2 6-2-6-6-3 6-3z',star:'M12 3l3 6 6 1-4.500 4 1 7-5.500-3-5.500 3 1-7L3 10l6-1z',bell:'M6 16V10a6 6 0 0112 0v6l2 2H4zM10 21h4',plus:'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8v8M8 12h8',bolt:'M13 2L4 14h7l-1 8 9-12h-7z'};
const ki=n=>`<svg class="ki" viewBox="0 0 24 24"><path d="${KI[n]||KI.intel}"/></svg>`;
const KBOT='<img src="/static/kunjappan.svg" width="128" alt="Cafe Kunjappan">';
function kline(v,w,h){const max=Math.max(1,...v),p=v.map((y,i)=>[v.length<2?0:i*w/(v.length-1),h-4-y*(h-12)/max]);let s='M'+p[0];for(let i=1;i<p.length;i++){const m=(p[i-1][0]+p[i][0])/2;s+=`C${m},${p[i-1][1]} ${m},${p[i][1]} ${p[i]}`}return{s,p,max}}
const kspark=(v,c)=>{const l=kline(v,110,38);return`<svg class="spark" viewBox="0 0 110 38"><path d="${l.s}L110,38L0,38Z" fill="${c}" opacity=".18"/><path d="${l.s}" fill="none" stroke="${c}" stroke-width="1.5"/></svg>`};
async function dashboardTab(root){
  const [d,rv]=await Promise.all([api('/api/dashboard'),api('/api/reviews')]),e=escapeHtml,rs=v=>'₹'+Math.round(v).toLocaleString('en-IN');
  const date=n=>{const x=new Date(d.today+'T00:00:00Z');x.setUTCDate(x.getUTCDate()-n);return x},get=n=>d.daily[date(n).toISOString().slice(0,10)]||[0,0];
  const wk=[6,5,4,3,2,1,0].map(get),t=wk[6],y=wk[5],h=new Date().getHours(),hr=x=>((x+11)%12+1)+(x%24<12?' AM':' PM');
  const diff=i=>y[i]?`<small class="${t[i]<y[i]?'dn':'up'}">${t[i]<y[i]?'↓':'↑'} ${Math.abs(Math.round((t[i]-y[i])*100/y[i]))}%</small>`:'<small>today</small>';
  const card=(icon,n,v,s,sp)=>`<div class="kc kstat"><i>${icon}</i><div><span>${n}</span><b>${v}</b>${s}</div>${sp}</div>`;
  const go=(tab,id)=>{document.querySelector(`.tab[data-tab="${tab}"]`)?.click();if(id)setTimeout(()=>$(id)?.click(),1200)};
  root.innerHTML=`<div class="kd">
  <div class="ktop"><input id="kSearch" placeholder="Search anything…  (e.g. menu, order, table)"><span class="chip">${e(d.cafe)}</span><span class="chip">${ki('bell')}${d.new_orders?`<sup>${d.new_orders}</sup>`:''}</span><span class="chip kav">${e(d.owner[0]||'C')}</span></div>
  <div class="khead"><div><h2>Good ${h>=5&&h<12?'Morning':h>=12&&h<17?'Afternoon':'Evening'}, ${e(d.owner.split(' ')[0])}! 👋</h2><p>Here's what's happening at your café today.</p></div>
    <div class="kbot" id="kBot"><div><b>● കഫേ കുഞ്ഞപ്പൻ ✨</b><p>${t[0]?`ഇന്ന് ${t[0]} ഓർഡർ, ${rs(t[1])}. അടിപൊളി! 🎉`:'ഇന്ന് ഓർഡർ വന്നിട്ടില്ല. ഞാൻ കാത്തിരിക്കുന്നു ☕'}</p></div>${KBOT}</div></div>
  <div class="kstats">${card(ki('orders'),'Total Orders',t[0],diff(0),kspark(wk.map(x=>x[0]),'#3d6b35'))}${card('₹','Total Revenue',rs(t[1]),diff(1),kspark(wk.map(x=>x[1]),'#3d6b35'))}${card(ki('staff'),'Active Tables',d.active_tables+' / '+d.tables,'<small>waiting for bill</small>','')}${card(ki('star'),'Rating',rv.count?rv.average+' ★':'–',`<small>${rv.count} reviews</small>`,'')}</div>
  <div class="kmid"><div class="kc"><div class="kh"><h3>${ki('analytics')} Sales Overview</h3><span id="kRange"><button class="sel" data-r="7">This Week</button><button data-r="30">This Month</button><button data-r="365">This Year</button></span></div><div id="kChart"></div></div>
   <div class="kc"><div class="kh"><h3>Top Items</h3><button class="klink" data-go="analytics">View All →</button></div>${d.top.slice(0,3).map(x=>`<div class="krow"><img src="/photo/${x.id}" onerror="this.style.visibility='hidden'" alt=""><div><b>${e(x.name)}</b><br><small>${x.sold} sold ${x.change!=null?`<span class="${x.change<0?'dn':'up'}">${x.change<0?'↓':'↑'} ${Math.abs(x.change)}%</span>`:''}</small></div></div>`).join('')||'<p>No sales yet</p>'}</div>
   <div class="kc"><div class="kh"><h3>● Upcoming Orders</h3></div>${d.open.map(o=>`<div class="krow"><b>#${e(o.no.slice(-4))}</b><div><small>${o.minutes} min ago</small><br>${e(o.items)}</div><em class="${e(o.status)}">${e(o.status)}</em></div>`).join('')||'<p>No open orders</p>'}<button class="klink" data-go="orders">View All Orders →</button></div></div>
  <div class="kbottom">${[['bolt','New Order (F2)','pos'],['plus','Add Menu Item','menu','addItem'],['tables','Manage Tables','tables'],['analytics','View Reports','analytics'],['intel','Settings','pos','editDetails']].map(a=>`<button class="kc" data-go="${a[2]}" data-then="${a[3]||''}">${ki(a[0])}<span>${a[1]}</span></button>`).join('')}
   <div class="kins"><b>✦ Smart Insights</b><p>${d.busy===null?'Busiest time shows after more orders.':`Your café's busiest time is<br>${hr(d.busy)} – ${hr(d.busy+2)}.`}</p></div></div></div>`;
  const chart=n=>{const len=n===365?12:n;let v,lab;if(n===365){v=Array(12).fill(0);const m=date(0).getUTCMonth();for(const [k,x] of Object.entries(d.daily))if(k.slice(0,4)===d.today.slice(0,4))v[+k.slice(5,7)-1]+=x[1];v=v.slice(0,m+1);lab=v.map((_,i)=>'JFMAMJJASOND'[i])}else{v=[];lab=[];for(let i=len-1;i>=0;i--){v.push(get(i)[1]);lab.push(n===7?date(i).toLocaleDateString('en',{weekday:'short',timeZone:'UTC'}):date(i).getUTCDate())}}
    const l=kline(v,600,170),step=n===30?5:1;
    $('kChart').innerHTML=`<svg viewBox="-45 -8 660 205" width="100%">${[0,.5,1].map(f=>`<path d="M0 ${166-f*158}H600" stroke="#00000012"/><text x="-8" y="${170-f*158}" text-anchor="end">${rs(l.max*f)}</text>`).join('')}<path d="${l.s}L${l.p.at(-1)[0]},170L0,170Z" fill="#3d6b3530"/><path d="${l.s}" fill="none" stroke="#2f5b2b" stroke-width="2.500"/>${l.p.map((p,i)=>`<circle cx="${p[0]}" cy="${p[1]}" r="3.500" fill="#2f5b2b"><title>${rs(v[i])}</title></circle>${i%step?'':`<text x="${p[0]}" y="192" text-anchor="middle">${lab[i]}</text>`}`).join('')}</svg>`};
  chart(7);
  root.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{root.querySelectorAll('[data-r]').forEach(x=>x.classList.toggle('sel',x===b));chart(+b.dataset.r)});
  root.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go,b.dataset.then));
  $('kBot').onclick=()=>document.querySelector('#bot>button')?.click();
  $('kSearch').onkeydown=ev=>{if(ev.key!=='Enter')return;const q=ev.target.value.toLowerCase(),tab=[...document.querySelectorAll('.tab')].find(x=>x.textContent.toLowerCase().includes(q));if(tab)tab.click();else if(d.menu.some(m=>m.toLowerCase().includes(q)))go('menu');else alert('Nothing found')};
}
// side menu: logo and icons, plus the takeaway QR on the Tables tab
new MutationObserver(()=>{
  const nav=document.querySelector('.workspace-tabs');
  if(nav&&!nav.dataset.k){nav.dataset.k=1;nav.querySelectorAll('.tab').forEach(b=>b.insertAdjacentHTML('afterbegin',ki(b.dataset.tab)));
    nav.querySelectorAll(':scope>:not(.tab)').forEach(x=>x.remove());
    nav.insertAdjacentHTML('afterbegin','<div class="kbrand"><svg viewBox="0 0 48 48"><path d="M10 20h24v9a12 12 0 01-24 0zM34 23h3a5 5 0 010 10h-4M22 16c-6-5 3-7 0-12"/></svg><b>CafeOS</b><small>BY VIKASTRA TECHNOLOGIES</small></div>');
    nav.insertAdjacentHTML('beforeend','<button class="kout">Sign out</button><div class="kfoot">▼ VIKASTRA TECHNOLOGIES</div>');nav.querySelector('.kout').onclick=()=>signOut();}
  const list=document.querySelector('.table-list'),cafe=JSON.parse(localStorage.getItem('cafeos_cafe')||'{}');
  if(list&&!document.getElementById('takeQr')&&cafe.slug){const url=`${location.origin}/c/${cafe.slug}?takeaway=1`;
    list.insertAdjacentHTML('beforebegin',`<article class="data-card" id="takeQr" style="margin-bottom:16px;text-align:center"><h4>Takeaway QR</h4><img src="/qr.svg?text=${encodeURIComponent(url)}" width="190" alt="Takeaway QR code"><p><a href="${url}" target="_blank">${url}</a></p><a class="small-btn" href="/qr.svg?text=${encodeURIComponent(url)}" download="takeaway-qr.svg">Download QR to print</a></article>`);}
}).observe(document.body,{childList:true,subtree:true});
