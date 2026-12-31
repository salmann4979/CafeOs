// Puzzle offer: each served order gives a piece; a full puzzle earns one free item.
(function(){
  const el=(tag,text,parent)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(parent)parent.appendChild(e);return e;};
  // photo board: each earned piece uncovers one part of the free item's photo
  const pieces=(box,have,total,itemId)=>{
    const board=el('div','',box);Object.assign(board.style,{position:'relative',width:'240px',height:'240px',margin:'10px auto',background:'#ddd4c6',borderRadius:'12px',overflow:'hidden'});
    const cols=Math.ceil(Math.sqrt(total)),rows=Math.ceil(total/cols);
    for(let i=0;i<total;i++){
      const r=Math.floor(i/cols),c=i%cols,right=i===total-1?0:(cols-c-1)*100/cols;
      const clip=`inset(${r*100/rows}% ${right}% ${(rows-r-1)*100/rows}% ${c*100/cols}%)`;
      const t=el(i<have?'img':'div','',board);Object.assign(t.style,{position:'absolute',left:'0',top:'0',width:'100%',height:'100%',objectFit:'cover',clipPath:clip});
      if(i<have){t.src='/photo/'+itemId;t.alt='Puzzle piece';t.onerror=()=>{board.textContent='Photo not added yet';};}
      else{t.style.background=i%2?'#d5cab9':'#e6dfd3';}
    }
  };
  if(location.pathname.startsWith('/c/')){
    const slug=location.pathname.split('/')[2],card=el('section');card.style.textAlign='center';card.style.padding='12px';card.hidden=true;
    document.getElementById('customerMenu').before(card);
    async function draw(){
      const phone=localStorage.getItem('pz_phone')||'';
      const r=await fetch('/api/public/'+slug+'/puzzle?phone='+phone);if(!r.ok)return;
      const d=await r.json();card.hidden=!d.enabled;if(!d.enabled)return;
      card.textContent='';el('b',`Complete the puzzle and get a FREE ${d.item}!`,card);
      pieces(card,d.have,d.pieces,d.menu_item_id);if(phone){el('p',d.ready?`🎉 Tell ${phone} at the counter to get your free ${d.item}!`:`${d.have}/${d.pieces} pieces. You get a piece when your order is served.`,card);}
      const b=el('button',phone?'Change mobile number':'Add mobile number',card);b.className='small-btn';
      b.onclick=()=>{const n=(prompt('Enter your mobile number (use the same number when you order)')||'').replace(/\D/g,'').slice(-10);if(n.length===10){localStorage.setItem('pz_phone',n);draw();}};
    }
    draw();return;
  }
  new MutationObserver(()=>{
    const out=document.querySelector('.workspace-tabs .kout');
    const role=JSON.parse(localStorage.getItem('cafeos_cafe')||'{}').role||'owner';
    if(!out||document.querySelector('.kpz')||role==='kitchen')return;
    const b=el('button','Puzzle');b.className='kout kpz';out.before(b);
    b.onclick=async()=>{
      const root=document.getElementById('workspaceContent');
      try{
        const s=await api('/api/puzzle');root.textContent='';el('h3','Puzzle offer',root);
        if(role==='owner'){
          const menu=await api('/api/menu'),row=el('p','',root),on=el('input','',row);on.type='checkbox';on.checked=s.enabled;el('span',' Offer ON  ',row);
          el('span','Pieces: ',row);const n=el('input','',row);n.type='number';n.min=3;n.max=10;n.value=s.pieces;
          el('span',' Free item: ',row);const item=el('select','',row);item.multiple=true;item.size=6;menu.forEach(m=>{el('option',m.name,item).value=m.id;});[...item.options].forEach(o=>o.selected=s.item_ids.includes(Number(o.value)));
          el('p','Select 2 or more foods (hold Cmd / Ctrl). The free food changes after each completed puzzle.',root);
          const save=el('button','Save',row);save.className='primary';
          save.onclick=async()=>{try{await api('/api/puzzle',{method:'PUT',body:JSON.stringify({enabled:on.checked,pieces:Number(n.value),item_ids:[...item.selectedOptions].map(o=>Number(o.value))})});alert('Saved');}catch(e){alert(e.message)}};
        }else el('p',s.enabled?`ON: ${s.pieces} pieces = one free food`:'Offer is OFF',root);
        if(role==='owner')el('p','Puzzle picture = the free item\'s menu photo. Add a photo to that item first.',root);
        el('h4','Customer check',root);const phone=el('input','',root);phone.placeholder='Mobile number';
        const check=el('button','Check',root);check.className='small-btn';const res=el('div','',root);
        check.onclick=async()=>{try{
          const c=await api('/api/puzzle/check?phone='+encodeURIComponent(phone.value));res.textContent='';
          pieces(res,c.have,c.pieces,c.menu_item_id);el('p',`${c.have}/${c.pieces}`,res);
          if(c.ready){const give=el('button',`Mark free ${c.item} as given`,res);give.className='primary';
            give.onclick=async()=>{give.disabled=true;try{await api('/api/puzzle/redeem',{method:'POST',body:JSON.stringify({phone:phone.value})});check.onclick();}catch(e){alert(e.message)}};}
        }catch(e){alert(e.message)}};
      }catch(e){alert(e.message)}
    };
  }).observe(document.body,{childList:true,subtree:true});
})();
