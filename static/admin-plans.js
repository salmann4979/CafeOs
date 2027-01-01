// Admin: plan features and cafe subscriptions. Enter the key, load, then press Plans.
(function(){
  const el=(tag,text,parent)=>{const e=document.createElement(tag);if(text)e.textContent=text;parent&&parent.appendChild(e);return e;};
  const open=el('button','Plans');document.getElementById('list').before(open);
  const box=el('div');open.after(box);
  const run=fn=>async()=>{try{await fn();}catch(e){alert(e.message);}};
  open.onclick=run(show);
  async function show(){
    const d=await call('/api/admin/plans'),cafes=await call('/api/admin/cafes');box.textContent='';
    el('h3','Cafe subscriptions (press only after payment is received)',box);
    for(const c of cafes){
      const row=el('p','',box),now=d.cafes[c.id];el('b',(c.name||'Cafe '+c.id)+' ['+(now?now.plan+', '+now.cycle:'no plan')+'] ',row);
      const pick=list=>{const s=el('select','',row);list.forEach(v=>el('option',v,s));return s;};
      const plan=pick(Object.keys(d.plans)),cycle=pick(['monthly','annual']);
      el('button','Payment received',row).onclick=run(async()=>{if(!confirm('Record '+plan.value+' '+cycle.value+'?'))return;const r=await call('/api/admin/plan/'+c.id,'POST',{plan:plan.value,cycle:cycle.value});alert('Amount ₹'+r.amount+' + GST. Valid till '+r.paid_until);await show();});
    }
  }
})();
