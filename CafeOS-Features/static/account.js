// Owner account panel: subscription, password, backup, terms.
new MutationObserver(()=>{
  const out=document.querySelector('.workspace-tabs .kout');
  if(!out||document.querySelector('.kacc')||(JSON.parse(localStorage.getItem('cafeos_cafe')||'{}').role||'owner')!=='owner')return;
  const b=document.createElement('button');b.className='kout kacc';b.textContent='Account';out.before(b);
  b.onclick=async()=>{const root=$('workspaceContent');try{const a=await api('/api/account');
    root.innerHTML=`<h3>Account</h3><p>${escapeHtml(a.email)}<br>Subscription valid until <b>${a.paid_until}</b></p>
    <h4>Change password</h4><p><input type="password" id="pwOld" placeholder="Current password"> <input type="password" id="pwNew" placeholder="New password (8+)"> <button class="primary" id="pwSave">Change</button></p>
    <p><button class="small-btn" id="bkGet">Download my data</button></p><h4>Activity log</h4><div id="actLog" style="max-height:320px;overflow:auto">Loading…</div>
    <p><a href="/static/terms.html" target="_blank">Terms</a> · <a href="/static/privacy.html" target="_blank">Privacy</a></p>`;
    $('pwSave').onclick=async()=>{try{await api('/api/account/password',{method:'POST',body:JSON.stringify({current:$('pwOld').value,new:$('pwNew').value})});alert('Password changed');$('pwOld').value=$('pwNew').value=''}catch(e){alert(e.message)}};
    api('/api/activity').then(list=>{$('actLog').innerHTML=list.map(x=>`<p>${new Date(x.at).toLocaleString('en-IN')} · <b>${escapeHtml(x.who)}</b> · ${escapeHtml(x.action)}</p>`).join('')||'Nothing yet.'});
    $('bkGet').onclick=async()=>{const x=document.createElement('a');x.href=URL.createObjectURL(new Blob([JSON.stringify(await api('/api/account/backup'))]));x.download='my-cafe-data.json';x.click()};
  }catch(e){alert(e.message)}};
}).observe(document.body,{childList:true,subtree:true});
