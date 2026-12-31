(function(){
  const el=(tag,text,parent)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(parent)parent.appendChild(e);return e;};
  const csrf=()=>(document.cookie.match(/cafeos_csrf=([^;]+)/)||[])[1]||'';
  const token=()=>localStorage.getItem('cafeos_token');
  async function call(url,body,auth){
    const h={'Content-Type':'application/json','X-CSRF-Token':csrf()};if(auth&&token())h.Authorization='Bearer '+token();
    const r=await fetch(url,{method:body?'POST':'GET',headers:h,body:body?JSON.stringify(body):undefined});
    let d={};try{d=await r.json()}catch(e){}
    if(!r.ok){const x=new Error(typeof d.detail==='string'?d.detail:'Please check the details');x.code=r.status;throw x;}return d;
  }
  const act=(b,fn)=>b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){alert(e.message)}b.disabled=false;};
  const app=document.getElementById('app'),path=location.pathname;

  // inside the main app: agents go to their page, others get a Delivery button
  if(path==='/'){
    new MutationObserver(()=>{
      const out=document.querySelector('.workspace-tabs .kout');if(!out||document.querySelector('.kdv'))return;
      const role=JSON.parse(localStorage.getItem('cafeos_cafe')||'{}').role||'owner';
      if(role==='delivery'){location.href='/agent';return;}
      if(role==='kitchen')return;
      const b=el('button','Delivery');b.className='kout kdv';out.before(b);b.onclick=()=>location.href='/agent';
    }).observe(document.body,{childList:true,subtree:true});
    return;
  }

  if(path.startsWith('/d/')){
    const slug=path.split('/')[2],key='dv_'+slug;
    async function track(t){
      let d;try{d=await call(`/api/public/${slug}/track/${t}`);}catch(e){localStorage.removeItem(key);return menu();}
      app.textContent='';el('h2','Your delivery',app);const c=el('article','',app);
      el('h3',d.status==='Out'?'🛵 On the way':d.status==='Delivered'?'✅ Delivered':d.kitchen==='Pending'?'Waiting for the café to accept':d.kitchen==='Cancelled'?'Order cancelled':'Order is being prepared',c);
      if(d.status==='Out'){
        el('p',`Agent: ${d.agent}`,c);
        el('p',`Expected by ${new Date(d.eta).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'})}`,c);
        if(d.note)el('p','⚠️ '+d.note,c);
        const call_=el('a','Call agent',c);call_.className='btn';call_.href='tel:'+d.phone;
        if(d.place){const m=el('a','See agent on Google Maps',c);m.className='btn';m.target='_blank';m.rel='noopener';m.href='https://www.google.com/maps/search/?api=1&query='+d.place;el('p','Location updated '+new Date(d.seen).toLocaleTimeString('en-IN'),c);}
        else el('p','Live location is not shared yet.',c);
      }
      if(d.status==='Delivered'||d.kitchen==='Cancelled'){const n=el('button','New order',c);n.onclick=()=>{localStorage.removeItem(key);menu();};}
      else setTimeout(()=>track(t),20000);
    }
    async function menu(){
      const d=await call(`/api/public/${slug}/delivery`);app.textContent='';el('h2',d.cafe+' · Delivery',app);
      if(!d.enabled){el('article','🛵 Delivery and live tracking: coming soon!',app);return;}
      const list=el('article','',app),qty={};
      d.items.forEach(x=>{const l=el('label',`${x.name} · ₹${x.price}`,el('p','',list));const i=el('input','',l);i.type='number';i.min=0;i.max=20;i.value=0;qty[x.id]=i;});
      const f=el('article','',app),field=(ph,tag)=>{const i=el(tag||'input','',f);i.placeholder=ph;return i;};
      const name=field('Your name'),phone=field('Mobile number'),address=field('Full address with landmark','textarea');
      el('p','Your name, number and address are shared with the café and its delivery agent.',f);
      act(el('button','Place delivery order',f),async()=>{
        const items=Object.entries(qty).map(([id,i])=>({menu_item_id:Number(id),quantity:Number(i.value)})).filter(x=>x.quantity>0);
        if(!items.length)throw new Error('Choose at least one item');
        const r=await call(`/api/public/${slug}/delivery`,{name:name.value,phone:phone.value,address:address.value,items});
        localStorage.setItem(key,r.token);track(r.token);
      });
    }
    const saved=localStorage.getItem(key);saved?track(saved):menu();return;
  }

  // /agent: delivery agent, owner and cashier
  let watchId=null,sharing=0,last=0;
  function share(id){
    if(!navigator.geolocation)return alert('This phone cannot share location');
    if(watchId!==null)navigator.geolocation.clearWatch(watchId);
    sharing=id;last=0;
    watchId=navigator.geolocation.watchPosition(p=>{if(Date.now()-last<15000)return;last=Date.now();call(`/api/delivery/${id}/location`,{lat:p.coords.latitude,lng:p.coords.longitude},true).catch(()=>{});},()=>alert('Allow location access to share'),{enableHighAccuracy:true});
  }
  function login(){
    app.textContent='';el('h2','Delivery agent login',app);
    const u=el('input','',app);u.placeholder='Username';const p=el('input','',app);p.type='password';p.placeholder='Password';
    act(el('button','Sign in',app),async()=>{const r=await call('/api/auth/login',{email:u.value,password:p.value});localStorage.setItem('cafeos_token',r.access_token);localStorage.setItem('cafeos_cafe',JSON.stringify(r.cafe));list();});
  }
  async function list(){
    if(!token())return login();
    let d;try{d=await call('/api/delivery',null,true);}catch(e){if(e.code===401){localStorage.removeItem('cafeos_token');return login();}app.textContent=e.message;return;}
    app.textContent='';el('h2','Deliveries',app);
    act(el('button','Refresh',app),list);
    if(d.role==='owner'){
      const c=el('article','',app),url=location.origin+'/d/'+d.slug;
      el('p',d.enabled?'Delivery is ON':'Delivery is OFF (customers see Coming soon)',c);
      act(el('button',d.enabled?'Turn delivery OFF':'Turn delivery ON',c),async()=>{await call('/api/delivery/settings',{enabled:!d.enabled},true);await list();});
      if(d.enabled){el('img','',c).src='/qr.svg?text='+encodeURIComponent(url);const a=el('a',url,c);a.href=url;}
    }
    if(!d.orders.length)el('p','No delivery orders now.',app);
    d.orders.forEach(o=>{
      const c=el('article','',app),send=body=>call('/api/delivery/'+o.id,body,true).then(list);
      el('b',`${o.name} · ₹${o.total}`,c);el('p',o.items,c);el('p',o.address,c);
      el('p',`${new Date(o.at).toLocaleString('en-IN')} · Kitchen: ${o.kitchen} · ${o.status}${o.agent?' · '+o.agent:''}`,c);
      const tel=el('a','Call customer '+o.phone,c);tel.className='btn';tel.href='tel:'+o.phone;
      const map=el('a','Open route in Google Maps',c);map.className='btn';map.target='_blank';map.rel='noopener';map.href='https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(o.address);
      if(o.status==='Delivered'||o.kitchen==='Pending'||o.kitchen==='Cancelled')return;
      const phone=el('input','',c);phone.placeholder='Agent mobile number';phone.value=localStorage.getItem('agent_phone')||'';
      const mins=el('input','',c);mins.type='number';mins.value=30;mins.placeholder='Minutes to reach';
      const note=el('input','',c);note.placeholder='Traffic or road block? (optional)';
      if(o.status!=='Out')act(el('button','Start delivery',c),async()=>{localStorage.setItem('agent_phone',phone.value);await call('/api/delivery/'+o.id,{action:'start',phone:phone.value,minutes:Number(mins.value),note:note.value},true);share(o.id);await list();});
      else{
        act(el('button',sharing===o.id?'Sharing location ✓ (keep this page open)':'Share my location',c),async()=>{share(o.id);await list();});
        act(el('button','Update time / note',c),()=>send({action:'delay',minutes:Number(mins.value),note:note.value}));
        act(el('button','Delivered',c),async()=>{if(!confirm('Mark as delivered?'))return;if(watchId!==null)navigator.geolocation.clearWatch(watchId);await send({action:'done'});});
      }
    });
  }
  list();
})();
