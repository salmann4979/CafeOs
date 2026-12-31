// Puzzle offer: each served order gives one piece of a random food's picture.
(function(){
  const el=(tag,text,parent)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(parent)parent.appendChild(e);return e;};
  function board(box,b,total){
    el('b',`${b.name}: ${b.have}/${total}`,box);
    const g=el('div','',box);Object.assign(g.style,{position:'relative',width:'200px',height:'200px',margin:'8px auto 16px',background:'#ddd4c6',borderRadius:'12px',overflow:'hidden'});
    const cols=Math.ceil(Math.sqrt(total)),rows=Math.ceil(total/cols);
    for(let i=0;i<total;i++){
      const r=Math.floor(i/cols),c=i%cols,right=i===total-1?0:(cols-c-1)*100/cols;
      const t=el(i<b.have?'img':'div','',g);Object.assign(t.style,{position:'absolute',left:'0',top:'0',width:'100%',height:'100%',objectFit:'cover',clipPath:`inset(${r*100/rows}% ${right}% ${(rows-r-1)*100/rows}% ${c*100/cols}%)`});
      if(i<b.have){t.src='/photo/'+b.id;t.alt=b.name;}else t.style.background=i%2?'#d5cab9':'#e6dfd3';
    }
    if(b.have>=total&&b.need>0)el('p',`Complete! Order for ₹${b.need} more to unlock it.`,box);
  }
  if(location.pathname.startsWith('/c/')){
    const slug=location.pathname.split('/')[2],card=el('section');card.style.textAlign='center';card.style.padding='12px';card.hidden=true;
    document.getElementById('customerMenu').before(card);
    async function draw(){
      const phone=localStorage.getItem('pz_phone')||'';
      const r=await fetch('/api/public/'+slug+'/puzzle?phone='+phone);if(!r.ok)return;
      const d=await r.json();card.hidden=!d.enabled;if(!d.enabled)return;
      card.textContent='';el('b','Collect puzzle pieces and win free food!',card);el('p','Every served order gives you a surprise piece.',card);
      if(phone){d.boards.forEach(b=>board(card,b,d.pieces));if(d.ready)el('p',`🎉 Tell ${phone} at the counter to get your free ${d.item}!`,card);}
      const btn=el('button',phone?'Change mobile number':'Add mobile number',card);btn.className='small-btn';
      btn.onclick=()=>{const n=(prompt('Enter your mobile number (use the same number when you order)')||'').replace(/\D/g,'').slice(-10);if(n.length===10){localStorage.setItem('pz_phone',n);draw();}};
    }
    draw();return;
  }
  new MutationObserver(()=>{
    const out=document.querySelector('.workspace-tabs .kout');
    const role=JSON.parse(localStorage.getItem('cafeos_cafe')||'{}').role||'owner';
    if(!out||document.querySelector('.kpz')||role==='kitchen'||role==='delivery')return;
    const b=el('button','Puzzle');b.className='kout kpz';out.before(b);
    b.onclick=async()=>{
      const root=document.getElementById('workspaceContent');
      try{
        const s=await api('/api/puzzle');root.textContent='';el('h3','Puzzle offer',root);
        if(role==='owner'){
          const menu=await api('/api/menu'),row=el('p','',root),on=el('input','',row);on.type='checkbox';on.checked=s.enabled;el('span',' Offer ON  ',row);
          const num=(label,v,min)=>{el('span',label,row);const n=el('input','',row);n.type='number';n.min=min;n.max=10;n.value=v;return n;};
          const pc=num(' Pieces: ',s.pieces,3),times=num(' Customer must spend (x food price): ',s.times,2);
          el('span',' Foods: ',row);const item=el('select','',row);item.multiple=true;item.size=6;
          menu.forEach(m=>{const o=el('option',m.name,item);o.value=m.id;o.selected=s.item_ids.includes(m.id);});
          el('p','Hold Cmd / Ctrl to pick several foods. Each needs a menu photo. Example: 4 x a ₹100 food means free after ₹400 of orders.',root);
          const save=el('button','Save',row);save.className='primary';
          save.onclick=async()=>{try{await api('/api/puzzle',{method:'PUT',body:JSON.stringify({enabled:on.checked,pieces:Number(pc.value),times:Number(times.value),item_ids:[...item.selectedOptions].map(o=>Number(o.value))})});alert('Saved');}catch(e){alert(e.message)}};
        }else el('p',s.enabled?'Offer is ON':'Offer is OFF',root);
        el('h4','Customer check',root);const phone=el('input','',root);phone.placeholder='Mobile number';
        const check=el('button','Check',root);check.className='small-btn';const res=el('div','',root);
        check.onclick=async()=>{try{
          const c=await api('/api/puzzle/check?phone='+encodeURIComponent(phone.value));res.textContent='';
          el('p',`Spent since last free item: ₹${c.spent}`,res);c.boards.forEach(x=>board(res,x,c.pieces));
          if(c.ready){const give=el('button',`Mark free ${c.item} as given`,res);give.className='primary';
            give.onclick=async()=>{give.disabled=true;try{await api('/api/puzzle/redeem',{method:'POST',body:JSON.stringify({phone:phone.value})});check.onclick();}catch(e){alert(e.message)}};}
        }catch(e){alert(e.message)}};
      }catch(e){alert(e.message)}
    };
  }).observe(document.body,{childList:true,subtree:true});
})();
