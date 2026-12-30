// CafeOS assistant: answers from this cafe's own dashboard data. No outside AI service.
(function(){
  const bot=document.createElement('div');bot.id='bot';bot.hidden=true;
  bot.innerHTML=`<div id="botBox"><b>കഫേ കുഞ്ഞപ്പൻ</b><div id="botLog"><p>Hi! Ask me about today’s sales, orders, top item, busy time or tables.</p></div>${['Sales','Orders','Top item','Busy time','Tables','Reviews','Security'].map(q=>`<button class="q">${q}</button>`).join('')}<form><input placeholder="innathe sales ethra?"></form></div><button aria-label="Assistant">🤖</button>`;
  document.body.appendChild(bot);
  const log=bot.querySelector('#botLog');
  const say=t=>{const p=document.createElement('p');p.textContent=t;p.style.whiteSpace='pre-line';log.appendChild(p);log.scrollTop=log.scrollHeight;return p;};
  // types the reply out, chat style
  const reply=t=>{const p=say('');let i=0;const n=setInterval(()=>{p.textContent=t.slice(0,i+=2);log.scrollTop=log.scrollHeight;if(i>=t.length)clearInterval(n);},15);};
  async function ask(q){
    say('You: '+q);
    try{
      const d=await api('/api/dashboard'),t=d.daily[d.today]||[0,0],s=q.toLowerCase();
      if(/^(hi+|hello|hey|namaskaram)\b/.test(s))reply('Namaskaram! Njan Kunjappan. Sales, orders, security, enthum chodicho 😄');
      else if(/security|safe|hack|login|suraksha/.test(s)){const [u,a]=await Promise.all([api('/api/logins'),api('/api/activity')]);reply(`Security officer report 🛡️\nStaff logins: ${u.length}\n${u.map(x=>`• ${x.name} (${x.role})`).join('\n')}\n\nRecent activity:\n${a.slice(0,5).map(x=>`• ${x.who}: ${x.action}`).join('\n')||'Onnum illa.'}\n\nAriyatha login kandal delete cheythu password maattu.`);}
      else if(/review|rating|star/.test(s)){const r=await api('/api/reviews');reply(r.count?`${r.average} ★ from ${r.count} reviews.`+(r.latest[0].comment?` Latest: ${r.latest[0].comment}`:''):'No reviews yet.');}
      else if(/top|item|best|kooduthal/.test(s))reply(d.top.length?'Top items (7 days):\n'+d.top.map(x=>`${x.name}: ${x.sold} sold`).join('\n'):'No sales yet.');
      else if(/busy|time|thirakk|samayam/.test(s))reply(d.busy===null?'I need 20 orders to tell the busy time.':`Busiest: ${d.busy}:00 to ${d.busy+2}:00`);
      else if(/table/.test(s))reply(`${d.active_tables} of ${d.tables} tables are waiting for a bill.`);
      else if(/sale|revenue|varumanam|paisa|ethra/.test(s)&&!/order/.test(s))reply(`Today’s sales: ₹${Math.round(t[1])} from ${t[0]} orders.`);
      else if(/order/.test(s))reply(`Today: ${t[0]} orders.\n`+(d.open.map(o=>`#${o.no} ${o.status}: ${o.items}`).join('\n')||'No open orders.'));
      else reply('Athu enikku ariyilla 😅 Sales, orders, top item, busy time, tables, reviews, security ithil ethenkilum chodikku.');
    }catch(e){say(e.message);}
  }
  bot.lastElementChild.onclick=()=>bot.classList.toggle('open');
  bot.querySelectorAll('.q').forEach(b=>b.onclick=()=>ask(b.textContent));
  bot.querySelector('form').onsubmit=e=>{e.preventDefault();const i=e.target.querySelector('input');if(i.value.trim())ask(i.value.trim());i.value='';};
  // owner only, and only while the workspace is open
  setInterval(()=>{bot.hidden=!document.querySelector('.tab[data-tab=dashboard]')||!localStorage.getItem('cafeos_token');},500);
})();
