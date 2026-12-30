/* CafeOS POS billing UI. Uses existing global api(), escapeHtml(), and $(). */
async function posTab(root) {
  const items = (await api('/api/menu')).filter(x => x.available);
  let cart = [];
  let category = 'All';
  let discount = 0;
  let rate = 5, method = 'Cash', customer = '';
  const cafeName = (await api('/api/auth/me')).name;
  let bills = await api('/api/bills');
  let tables = await api('/api/bills/tables');
  let details = await api('/api/cafe-details');
  rate = details.gst_rate;
  const owner = (JSON.parse(localStorage.getItem('cafeos_cafe')||'{}').role||'owner')==='owner';
  const money = n => '₹' + Number(n).toLocaleString('en-IN', {minimumFractionDigits:2, maximumFractionDigits:2});
  const categories = ['All', ...new Set(items.map(x => x.category || 'General'))];
  const safe = s => escapeHtml(String(s ?? ''));

  function totals() {
    const subtotal = cart.reduce((s, x) => s + x.price * x.quantity, 0);
    const discountAmount = Math.min(subtotal, Math.max(0, discount));
    const taxable = subtotal - discountAmount;
    const tax = Math.round(taxable * rate / 2 + 1e-7) * 2 / 100;
    return {subtotal, discountAmount, tax, total: taxable + tax};
  }
  function render() {
    const visible = items.filter(x => (category === 'All' || (x.category || 'General') === category));
    const t = totals();
    root.innerHTML = `
      <div class="section-head"><div><h3>POS Billing</h3><p>Counter billing · menu items are loaded from your café workspace.</p></div></div>
      <div class="cxf0d59fbc pos-layout">
        <section><input id="posSearch" placeholder="Search products…" class="cx9b55ef08">
          <div class="cx4748c51c pos-categories">${categories.map(c=>`<button class="small-btn" data-cat="${safe(c)}" aria-pressed="${category===c}">${safe(c)}</button>`).join('')}</div>
          <div class="item-grid" id="posProducts">${visible.map(x=>`<article class="data-card" data-product="${x.id}" data-name="${safe(x.name.toLowerCase())}"><span class="category">${safe(x.category)}</span><h4>${safe(x.name)}</h4><p>${safe(x.description || '')}</p><b>${money(x.price)}</b><div class="card-actions">${[['Full',x.price],['Half',x.half_price],['Quarter',x.quarter_price]].filter(([,v])=>v).map(([n,v])=>`<button class="small-btn" data-add="${x.id}" data-portion="${n}">+ ${n==='Full'&&!x.half_price&&!x.quarter_price?'Add':n+' '+money(v)}</button>`).join('')}</div></article>`).join('') || '<div class="empty">No available menu items. Add items in Menu management first.</div>'}</div>
        </section>
        <aside class="cx710f18c9 data-card"><h3>Current bill</h3><div id="posCart">${cart.map(x=>`<div class="cx136e8ee4"><div><b>${safe(x.name)}</b><div>${money(x.price)} each</div><button class="small-btn" data-minus="${x.key}">−</button> <b>${x.quantity}</b> <button class="small-btn" data-plus="${x.key}">+</button></div><b>${money(x.price*x.quantity)}</b></div>`).join('') || '<p class="empty">Your cart is empty.</p>'}</div>
          <label class="cxe688afa3">Discount amount (₹)<input id="posDiscount" type="number" min="0" step="0.01" value="${discount}" class="cxdf209241"></label>
          <div class="cx28346638"><div class="cxa3d12b9b"><span>Subtotal</span><b>${money(t.subtotal)}</b></div><div class="cxa3d12b9b"><span>Discount</span><b>−${money(t.discountAmount)}</b></div><div class="cxa3d12b9b"><span>GST (${rate}%)</span><b>${money(t.tax)}</b></div><div class="cx4b5ab6b3"><b>Total</b><b>${money(t.total)}</b></div></div>
          <label class="cx668a9d3d">GST rate<select id="posRate" class="cxb80a89e1">${[0,5,18].map(r=>`<option value="${r}" ${r===rate?'selected':''}>${r}%</option>`).join('')}</select></label>
          <label class="cx668a9d3d">Customer name (optional)<input id="posCustomer" maxlength="100" value="${safe(customer)}" class="cxb80a89e1"></label>
          <label class="cx668a9d3d">Customer mobile (optional)<input id="posPhone" type="tel" maxlength="10" class="cxb80a89e1"></label>
          <button class="cxfdf33f23 small-btn" id="posUpi">Show UPI QR</button>
          <label class="cx668a9d3d">Payment method<select id="posPayment" class="cxb80a89e1">${['Cash','UPI'].map(m=>`<option ${m===method?'selected':''}>${m}</option>`).join('')}</select></label>
          <button class="primary" id="posSave" ${cart.length?'':'disabled'}>Payment received · Save &amp; print</button>
          <button class="cx5dd2a678 small-btn" id="posClear" ${cart.length?'':'disabled'}>Clear cart</button>
        </aside>
      </div>
      <h4 class="cx49fcd855">Table orders to bill <button class="small-btn" id="tableRefresh">Refresh</button></h4>
      <p class="empty">Uses the GST rate and payment method selected above.</p>
      ${tables.map((t,n)=>`<div class="cx136e8ee4"><span><b>${safe(t.label)}</b><br>${t.items.map(safe).join(', ')}</span><span><b>${money(t.subtotal)}</b> <button class="small-btn" data-table="${n}">Bill</button></span></div>`).join('') || '<p class="empty">No unpaid table orders.</p>'}
      <p class="cx49fcd855"><button class="small-btn" id="dayReport">Today's closing report</button> ${owner?'<button class="small-btn" id="editDetails">Bill details (address, phone, GSTIN)</button>':''}</p>
      <h4 class="cx49fcd855">Recent bills</h4>
      ${bills.map(x=>`<div class="cx136e8ee4"><span>#${x.bill_no} · ${safe(x.customer_name)} · ${x.method}${x.status==='Cancelled'?' · CANCELLED':''}</span><span><b>${money(x.total)}</b> <button class="small-btn" data-reprint="${x.id}">Reprint</button></span></div>`).join('') || '<p class="empty">No bills yet.</p>'}`;
    root.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{const p=items.find(x=>x.id==b.dataset.add),portion=b.dataset.portion,key=p.id+':'+portion;const found=cart.find(x=>x.key===key);if(found)found.quantity++;else cart.push({key,id:p.id,portion,name:portion==='Full'?p.name:`${p.name} (${portion})`,price:{Full:p.price,Half:p.half_price,Quarter:p.quarter_price}[portion],quantity:1});render();});
    root.querySelectorAll('[data-plus]').forEach(b=>b.onclick=()=>{const x=cart.find(i=>i.key===b.dataset.plus);x.quantity++;render();});
    root.querySelectorAll('[data-minus]').forEach(b=>b.onclick=()=>{const x=cart.find(i=>i.key===b.dataset.minus);x.quantity--;if(x.quantity<1)cart=cart.filter(i=>i.key!==x.key);render();});
    root.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{category=b.dataset.cat;render();});
    $('posSearch').oninput=e=>{const q=e.target.value.toLowerCase();root.querySelectorAll('[data-product]').forEach(el=>el.style.display=el.dataset.name.includes(q)?'':'none');};
    $('posDiscount').onchange=e=>{discount=Math.max(0,Number(e.target.value)||0);render();};
    $('posClear').onclick=()=>{cart=[];discount=0;render();};
    $('tableRefresh').onclick=async()=>{tables=await api('/api/bills/tables');render();};
    root.querySelectorAll('[data-table]').forEach(el=>el.onclick=()=>preview(tables[el.dataset.table]));
    $('dayReport').onclick=async()=>{const w=popup();if(!w)return;try{const r=await api('/api/reports/daily');const row=(k,v)=>`<tr><td>${k}</td><td align="right">${v}</td></tr>`;
      w.document.write(`<meta charset="utf-8"><link rel="stylesheet" href="/static/cx.css"><body class="cxbed0eceb"><h2>${safe(cafeName)}</h2><p>Daily closing ${r.date}</p><table width="100%">${row('Bills',r.bills)}${row('Cash',money(r.cash))}${row('UPI',money(r.upi))}${row('GST',money(r.gst))}${row('Discount',money(r.discount))}${row('<b>Total</b>','<b>'+money(r.total)+'</b>')}</table><meta name="autoprint">`);w.document.close();autoPrint(w);}catch(e){w.close();alert(e.message);}};
    if($('editDetails'))$('editDetails').onclick=async()=>{const d={};
      for(const [k,q] of [['address','Cafe address'],['phone','Phone number'],['gstin','GSTIN (empty if not registered)'],['gst_rate','GST rate: 0, 5 or 18'],['upi','UPI ID like name@bank (optional)']]){const v=prompt(q,details[k]??'');if(v===null)return;d[k]=v;}
      d.gst_rate=Number(d.gst_rate);try{await api('/api/cafe-details',{method:'PUT',body:JSON.stringify(d)});details=await api('/api/cafe-details');rate=details.gst_rate;render();alert('Saved');}catch(e){alert(e.message);}};
    $('posUpi').onclick=()=>{const net=cart.reduce((n,x)=>n+x.price*x.quantity,0)-discount;if(net<=0)return alert('Add items first.');
      if(!details.upi)return alert('Add your UPI ID in Bill details first.');
      const amount=net+Math.round(net*rate/2+1e-7)*2/100,w=popup();if(!w)return;
      w.document.write(`<meta charset="utf-8"><link rel="stylesheet" href="/static/cx.css"><body class="cx75d22748"><h2>Pay ${money(amount)}</h2><img width="280" src="${upiQr(amount)}"><p>Scan with any UPI app</p></body>`);w.document.close();autoPrint(w);};
    $('posRate').onchange=e=>{rate=Number(e.target.value);render();};
    $('posPayment').onchange=e=>{method=e.target.value;};
    $('posCustomer').oninput=e=>{customer=e.target.value;};
    root.querySelectorAll('[data-reprint]').forEach(el=>el.onclick=()=>{const w=popup();if(w)print(w,bills.find(x=>x.id==el.dataset.reprint));});
    $('posSave').onclick=async()=>{
      const button=$('posSave');button.disabled=true;
      const w=popup(); // must open during the click, or the browser blocks it
      try{
        const bill=await api('/api/bills',{method:'POST',body:JSON.stringify({items:cart.map(x=>({menu_item_id:x.id,portion:x.portion,quantity:x.quantity})),customer_name:customer||'Guest',phone:($('posPhone')||{}).value||'',discount,gst_rate:rate,method})});
        if(w)print(w,bill);else alert('Bill #'+bill.bill_no+' saved. Allow pop-ups, then use Reprint.');
        cart=[];discount=0;customer='';bills=[bill,...bills].slice(0,20);render();
      }catch(err){if(w)w.close();alert(err.message);button.disabled=false;}
    };
  }
  function upiQr(amount){return `${location.origin}/qr.svg?text=${encodeURIComponent(`upi://pay?pa=${details.upi}&pn=${encodeURIComponent(cafeName)}&am=${Number(amount).toFixed(2)}&cu=INR`)}`;}
  function share(b){const text=`${cafeName}\nBill #${b.bill_no}\n${b.items.map(i=>`${i.name} x ${i.quantity}: ₹${(i.unit_price*i.quantity).toFixed(2)}`).join('\n')}\nGST: ₹${(b.cgst+b.sgst).toFixed(2)}${b.discount?`\nDiscount: ₹${b.discount.toFixed(2)}`:''}\nTotal: ₹${b.total.toFixed(2)} (${b.method})\nPDF bill: ${location.origin}${b.pdf}\nThank you!`;
    return `https://wa.me/${b.phone?'91'+b.phone:''}?text=${encodeURIComponent(text)}`;}
  function preview(t){
    const lines={};t.lines.forEach(i=>{const k=i.name+'|'+i.unit_price;(lines[k]=lines[k]||{...i,quantity:0}).quantity+=i.quantity});
    const sub=t.lines.reduce((n,i)=>n+i.unit_price*i.quantity,0);
    const row=(k,v)=>`<div class="cxe0bc2856"><span>${k}</span><span>${v}</span></div>`;
    const m=document.createElement('div');m.style.cssText='position:fixed;inset:0;background:#0008;z-index:100;display:flex;align-items:center;justify-content:center;padding:16px';
    m.innerHTML=`<div class="cx15e07a78"><h3 class="cx759e41d8">${safe(t.label)} · Bill preview</h3>
      ${Object.values(lines).map(i=>row(`${safe(i.name)} × ${i.quantity}`,money(i.unit_price*i.quantity))).join('')}<hr>${row('Subtotal',money(sub))}
      <label class="cxbffafe88">Discount (₹)<input id="pvOff" type="number" min="0" step="any" placeholder="0" class="cx5e61d4b5"></label>
      <div id="pvSum"></div>
      <label class="cxbffafe88">Payment<select id="pvPay" class="cxe2c960fb">${['Cash','UPI'].map(x=>`<option ${x===method?'selected':''}>${x}</option>`).join('')}</select></label>
      <div class="cxab6fd1c0"><button class="small-btn" id="pvNo">Cancel</button><button class="cx97445a8d primary" id="pvOk">Payment received · Print</button></div></div>`;
    document.body.appendChild(m);
    const q=s=>m.querySelector(s),off=()=>Number(q('#pvOff').value)||0;
    const update=()=>{const d=off(),bad=d<0||d>sub,half=Math.round((sub-d)*rate/2+1e-7)/100;q('#pvOk').disabled=bad;
      q('#pvSum').innerHTML=bad?'<p class="cx4e9d87a5">Discount cannot be more than the subtotal.</p>':(rate?row(`CGST ${rate/2}%`,money(half))+row(`SGST ${rate/2}%`,money(half)):'')+row('<b class="cxb9199e22">Total</b>',`<b class="cxb9199e22">${money(sub-d+half*2)}</b>`)};
    q('#pvOff').oninput=update;update();
    q('#pvNo').onclick=()=>m.remove();
    q('#pvOk').onclick=async()=>{q('#pvOk').disabled=true;const w=popup(),pay=q('#pvPay').value;
      try{const bill=await api('/api/bills/tables',{method:'POST',body:JSON.stringify({order_ids:t.order_ids,discount:off(),gst_rate:rate,method:pay})});
        if(w)print(w,bill);bills=[bill,...bills].slice(0,20);
      }catch(e){if(w)w.close();alert(e.message);}
      m.remove();tables=await api('/api/bills/tables');render();};
  }
  function popup(){const w=window.open('','_blank','width=420,height=650');if(!w)alert('Allow pop-ups to print bills.');return w;}
  function print(w,b){
    const row=(k,v)=>`<tr><td>${k}</td><td class="cx54c2afb7">${v}</td></tr>`;
    w.document.write(`<html><head><meta charset="utf-8"><link rel="stylesheet" href="/static/cx.css"><title>Bill #${b.bill_no}</title><link rel="stylesheet" href="/static/css-0294e807.css"></head><body><h2>${safe(cafeName)}</h2><p>${[details.address,details.phone,details.gstin&&'GSTIN: '+details.gstin].filter(Boolean).map(safe).join('<br>')}</p><p>Bill #${b.bill_no} · ${new Date(b.created_at).toLocaleString('en-IN')}<br>${safe(b.customer_name)}${b.status==='Cancelled'?'<br><b>CANCELLED</b>':''}</p><table>${b.items.map(i=>row(`${safe(i.name)} × ${i.quantity}`,money(i.unit_price*i.quantity))).join('')}</table><table>${row('Subtotal',money(b.subtotal))}${row('Discount','−'+money(b.discount))}${row(`CGST ${b.gst_rate/2}%`,money(b.cgst))}${row(`SGST ${b.gst_rate/2}%`,money(b.sgst))}${row('<b>Total</b>','<b>'+money(b.total)+'</b>')}${row('Paid by',b.method)}</table>${details.upi&&b.method==='UPI'?`<p><img width="160" src="${upiQr(b.total)}"><br>UPI: ${safe(details.upi)}</p>`:''}<p>Thank you!</p><link rel="stylesheet" href="/static/css-615f9195.css"><p class="wa"><a href="${share(b)}" target="_blank">Send bill on WhatsApp</a></p><meta name="autoprint"></body></html>`);
    w.document.close();autoPrint(w);
  }
  render();
}
