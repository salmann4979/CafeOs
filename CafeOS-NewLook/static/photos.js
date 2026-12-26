// Shows food photos on menu, POS and QR cards; adds the upload button on the Menu tab.
(function(){
  function decorate(){
    document.querySelectorAll('[data-add],[data-edit]').forEach(btn=>{
      const tabs=document.querySelector('.tab.active');
      if(btn.dataset.edit&&(!tabs||tabs.dataset.tab!=='menu'))return;
      const card=btn.closest('article')||btn.closest('.menu-card,.item-card,.data-card');
      const id=(btn.dataset.add||btn.dataset.edit).split(':')[0];
      if(!card||card.dataset.photo)return;
      card.dataset.photo='1';
      const img=new Image();img.className='food-photo';img.alt='';
      img.onerror=()=>img.remove();img.src='/photo/'+id;card.prepend(img);
      if(btn.dataset.edit){const b=document.createElement('button');b.className='small-btn';b.textContent='Add / change photo';b.onclick=()=>pick(id);btn.parentElement.appendChild(b);}
    });
  }
  function pick(id){
    const f=document.createElement('input');f.type='file';f.accept='image/*';
    f.onchange=()=>{const img=new Image();img.onload=async()=>{
        const k=Math.min(1,600/Math.max(img.width,img.height)),c=document.createElement('canvas');
        c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
        const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
        try{await api('/api/menu/'+id+'/photo',{method:'PUT',body:JSON.stringify({data:c.toDataURL('image/jpeg',0.75).split(',')[1]})});loadTab('menu');}catch(e){alert(e.message);}
      };img.onerror=()=>alert('This photo format did not open. Use a JPG or PNG.');img.src=URL.createObjectURL(f.files[0]);};
    f.click();
  }
  new MutationObserver(decorate).observe(document.body,{childList:true,subtree:true});
  decorate();
})();
