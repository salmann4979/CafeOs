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
      <div class="pos-layout" style="display:grid;grid-template-columns:minmax(0,1.5fr) minmax(280px,1fr);gap:22px;align-items:start">
        <section><input id="posSearch" placeholder="Search products…" style="width:100%;padding:13px;border:1px solid #ddd;border-radius:10px;margin-bottom:12px">
          <div class="pos-categories" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">${categories.map(c=>`<button class="small-btn" data-cat="${safe(c)}" aria-pressed="${category===c}">${safe(c)}</button>`).join('')}</div>
          <div class="item-grid" id="posProducts">${visible.map(x=>`<article class="data-card" data-product="${x.id}" data-name="${safe(x.name.toLowerCase())}"><span class="category">${safe(x.category)}</span><h4>${safe(x.name)}</h4><p>${safe(x.description || '')}</p><b>${money(x.price)}</b><div class="card-actions">${[['Full',x.price],['Half',x.half_price],['Quarter',x.quarter_price]].filter(([,v])=>v).map(([n,v])=>`<button class="small-btn" data-add="${x.id}" data-portion="${n}">+ ${n==='Full'&&!x.half_price&&!x.quarter_price?'Add':n+' '+money(v)}</button>`).join('')}</div></article>`).join('') || '<div class="empty">No available menu items. Add items in Menu management first.</div>'}</div>
        </section>
        <aside class="data-card" style="position:sticky;top:16px"><h3>Current bill</h3><div id="posCart">${cart.map(x=>`<div style="display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid #eee"><div><b>${safe(x.name)}</b><div>${money(x.price)} each</div><button class="small-btn" data-minus="${x.key}">−</button> <b>${x.quantity}</b> <button class="small-btn" data-plus="${x.key}">+</button></div><b>${money(x.price*x.quantity)}</b></div>`).join('') || '<p class="empty">Your cart is empty.</p>'}</div>
          <label style="display:block;margin:14px 0 6px">Discount amount (₹)<input id="posDiscount" type="number" min="0" step="0.01" value="${discount}" style="width:100%;padding:10px;margin-top:5px"></label>
          <div style="display:grid;gap:7px;margin:14px 0"><div style="display:flex;justify-content:space-between"><span>Subtotal</span><b>${money(t.subtotal)}</b></div><div style="display:flex;justify-content:space-between"><span>Discount</span><b>−${money(t.discountAmount)}</b></div><div style="display:flex;justify-content:space-between"><span>GST (${rate}%)</span><b>${money(t.tax)}</b></div><div style="display:flex;justify-content:space-between;font-size:1.15em"><b>Total</b><b>${money(t.total)}</b></div></div>
          <label style="display:block;margin-bottom:12px">GST rate<select id="posRate" style="width:100%;padding:11px;margin-top:5px">${[0,5,18].map(r=>`<option value="${r}" ${r===rate?'selected':''}>${r}%</option>`).join('')}</select></label>
          <label style="display:block;margin-bottom:12px">Customer name (optional)<input id="posCustomer" maxlength="100" value="${safe(customer)}" style="width:100%;padding:11px;margin-top:5px"></label>
          <label style="display:block;margin-bottom:12px">Customer mobile (optional)<input id="posPhone" type="tel" maxlength="10" style="width:100%;padding:11px;margin-top:5px"></label>
          <button class="small-btn" id="posUpi" style="margin-bottom:8px">Show UPI QR</button>
          <label style="display:block;margin-bottom:12px">Payment method<select id="posPayment" style="width:100%;padding:11px;margin-top:5px">${['Cash','UPI'].map(m=>`<option ${m===method?'selected':''}>${m}</option>`).join('')}</select></label>
          <button class="primary" id="posSave" ${cart.length?'':'disabled'}>Payment received · Save &amp; print</button>
          <button class="small-btn" id="posClear" style="margin-left:8px" ${cart.length?'':'disabled'}>Clear cart</button>
        </aside>
      </div>
      <h4 style="margin-top:24px">Table orders to bill <button class="small-btn" id="tableRefresh">Refresh</button></h4>
      <p class="empty">Uses the GST rate and payment method selected above.</p>
      ${tables.map((t,n)=>`<div style="display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid #eee"><span><b>${safe(t.label)}</b><br>${t.items.map(safe).join(', ')}</span><span><b>${money(t.subtotal)}</b> <button class="small-btn" data-table="${n}">Bill</button></span></div>`).join('') || '<p class="empty">No unpaid table orders.</p>'}
      <p style="margin-top:24px"><button class="small-btn" id="dayReport">Today's closing report</button> ${owner?'<button class="small-btn" id="editDetails">Bill details (address, phone, GSTIN)</button>':''}</p>
      <h4 style="margin-top:24px">Recent bills</h4>
      ${bills.map(x=>`<div style="display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid #eee"><span>#${x.bill_no} · ${safe(x.customer_name)} · ${x.method}${x.status==='Cancelled'?' · CANCELLED':''}</span><span><b>${money(x.total)}</b> <button class="small-btn" data-reprint="${x.id}">Reprint</button></span></div>`).join('') || '<p class="empty">No bills yet.</p>'}`;
    root.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{const p=items.find(x=>x.id==b.dataset.add),portion=b.dataset.portion,key=p.id+':'+portion;const found=cart.find(x=>x.key===key);if(found)found.quantity++;else cart.push({key,id:p.id,portion,name:portion==='Full'?p.name:`${p.name} (${portion})`,price:{Full:p.price,Half:p.half_price,Quarter:p.quarter_price}[portion],quantity:1});render();});
    root.querySelectorAll('[data-plus]').forEach(b=>b.onclick=()=>{const x=cart.find(i=>i.key===b.dataset.plus);x.quantity++;render();});
    root.querySelectorAll('[data-minus]').forEach(b=>b.onclick=()=>{const x=cart.find(i=>i.key===b.dataset.minus);x.quantity--;if(x.quantity<1)cart=cart.filter(i=>i.key!==x.key);render();});
    root.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{category=b.dataset.cat;render();});
    $('posSearch').oninput=e=>{const q=e.target.value.toLowerCase();root.querySelectorAll('[data-product]').forEach(el=>el.style.display=el.dataset.name.includes(q)?'':'none');};
    $('posDiscount').onchange=e=>{discount=Math.max(0,Number(e.target.value)||0);render();};
    $('posClear').onclick=()=>{cart=[];discount=0;render();};
    $('tableRefresh').onclick=async()=>{tables=await api('/api/bills/tables');render();};
    root.querySelectorAll('[data-table]').forEach(el=>el.onclick=async()=>{
      const t=tables[el.dataset.table];
      const answer=prompt(`${t.label}: ${money(t.subtotal)} before GST. Discount (₹)?`,'0');if(answer===null)return;
      const off=Number(answer)||0,gst=Math.round((t.subtotal-off)*rate/2+1e-7)*2/100;
      if(!confirm(`Collect ${money(t.subtotal-off+gst)} by ${method}. Payment received?`))return;
      el.disabled=true;const w=popup();
      try{
        const bill=await api('/api/bills/tables',{method:'POST',body:JSON.stringify({order_ids:t.order_ids,discount:off,gst_rate:rate,method})});
        if(w)print(w,bill);bills=[bill,...bills].slice(0,20);
      }catch(err){if(w)w.close();alert(err.message);}
      tables=await api('/api/bills/tables');render();
    });
    $('dayReport').onclick=async()=>{
      const w=popup();if(!w)return;
      try{
        const r=await api('/api/reports/daily');
        const row=(k,v)=>`<tr><td>${k}</td><td style="text-align:right">${v}</td></tr>`;
        w.document.write(`<html><head><meta charset="utf-8"><title>Closing ${r.date}</title><style>body{font:14px Arial;padding:24px}h2,p{text-align:center}table{width:100%;border-collapse:collapse}td{padding:6px 0;border-bottom:1px dashed #bbb}</style></head><body><h2>${safe(cafeName)}</h2><p>Daily closing · ${r.date}</p><table>${row('Bills',r.bills)}${row('Cash',money(r.cash))}${row('UPI',money(r.upi))}${row('GST included',money(r.gst))}${row('Discount given',money(r.discount))}${row('<b>Total sales</b>','<b>'+money(r.total)+'</b>')}</table><script>window.onload=()=>window.print()<\/script></body></html>`);
        w.document.close();
      }catch(err){w.close();alert(err.message);}
    };
    if($('editDetails')&&owner)$('editDetails').onclick=async()=>{
      const address=prompt('Café address',details.address);if(address===null)return;
      const phone=prompt('Phone number',details.phone);if(phone===null)return;
      const gstin=prompt('GSTIN (leave empty if not registered)',details.gstin);if(gstin===null)return;
      const gstNew=prompt('Your registered GST rate: 0, 5 or 18 (0 if not registered)',details.gst_rate);if(gstNew===null)return;
      const upi=prompt('UPI ID for payment QR, like name@bank (optional)',details.upi||'');if(upi===null)return;
      try{await api('/api/cafe-details',{method:'PUT',body:JSON.stringify({address,phone,gstin,upi,gst_rate:Number(gstNew)})});details=await api('/api/cafe-details');rate=details.gst_rate;render();alert('Saved');}catch(err){alert(err.message);}
    };
    $('posUpi').onclick=()=>{const net=cart.reduce((n,x)=>n+x.price*x.quantity,0)-discount;if(net<=0)return alert('Add items first.');
      if(!details.upi)return alert('Add your UPI ID in Bill details first.');
      const amount=net+Math.round(net*rate/2+1e-7)*2/100,w=popup();if(!w)return;
      w.document.write(`<meta charset="utf-8"><body style="font:18px Arial;text-align:center;padding:20px"><h2>Pay ${money(amount)}</h2><img width="280" src="${upiQr(amount)}"><p>Scan with any UPI app</p></body>`);w.document.close();};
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
  function popup(){const w=window.open('','_blank','width=420,height=650');if(!w)alert('Allow pop-ups to print bills.');return w;}
  function print(w,b){
    const row=(k,v)=>`<tr><td>${k}</td><td style="text-align:right">${v}</td></tr>`;
    w.document.write(`<html><head><meta charset="utf-8"><title>Bill #${b.bill_no}</title><style>body{font:14px Arial;padding:24px}h2,p{text-align:center}table{width:100%;border-collapse:collapse;border-top:1px dashed #888}td{padding:5px 0}</style></head><body><h2>${safe(cafeName)}</h2><p>${[details.address,details.phone,details.gstin&&'GSTIN: '+details.gstin].filter(Boolean).map(safe).join('<br>')}</p><p>Bill #${b.bill_no} · ${new Date(b.created_at).toLocaleString('en-IN')}<br>${safe(b.customer_name)}${b.status==='Cancelled'?'<br><b>CANCELLED</b>':''}</p><table>${b.items.map(i=>row(`${safe(i.name)} × ${i.quantity}`,money(i.unit_price*i.quantity))).join('')}</table><table>${row('Subtotal',money(b.subtotal))}${row('Discount','−'+money(b.discount))}${row(`CGST ${b.gst_rate/2}%`,money(b.cgst))}${row(`SGST ${b.gst_rate/2}%`,money(b.sgst))}${row('<b>Total</b>','<b>'+money(b.total)+'</b>')}${row('Paid by',b.method)}</table>${details.upi&&b.method==='UPI'?`<p><img width="160" src="${upiQr(b.total)}"><br>UPI: ${safe(details.upi)}</p>`:''}<p>Thank you!</p><style>@media print{.wa{display:none}}</style><p class="wa"><a href="${share(b)}" target="_blank">Send bill on WhatsApp</a></p><script>window.onload=()=>window.print()<\/script></body></html>`);
    w.document.close();
  }
  render();
}
