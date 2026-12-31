// Cafe Kunjappan: talks, announces new orders and answers from this cafe's own data. No outside AI service.
(function(){
  const bot=document.createElement('div');bot.id='bot';bot.hidden=true;
  bot.innerHTML=`<div id="botBox"><b>കഫേ കുഞ്ഞപ്പൻ</b> <button type="button" class="q" id="botVoice"></button><div id="botLog"><p>Namaskaram! Voice on aakkiyal njan samsarikkam.</p></div>${['Sales','Orders','Top item','Stock','Tables','Reviews','Security'].map(q=>`<button class="q ask">${q}</button>`).join('')}<form><input placeholder="chaya price ethra?"></form></div><button aria-label="Assistant">🤖</button>`;
  document.body.appendChild(bot);
  const log=bot.querySelector('#botLog'),voiceBtn=bot.querySelector('#botVoice');
  let voice=localStorage.getItem('cafeos_voice')==='1';
  const label=()=>voiceBtn.textContent=voice?'🔊 Voice on':'🔇 Voice off';label();
  // Malayalam voice if this device has one, else read the Manglish line
  function speak(en,ml){
    if(!voice||!window.speechSynthesis)return;
    const mv=speechSynthesis.getVoices().find(v=>v.lang.toLowerCase().startsWith('ml'));
    const u=new SpeechSynthesisUtterance((mv&&ml)||en.replace(/[^\p{L}\p{M}\p{N}\s.,:!?₹'-]/gu,''));
    if(mv&&ml){u.voice=mv;u.lang=mv.lang;}else u.lang='en-IN';
    speechSynthesis.speak(u);
  }
  function say(t){const p=document.createElement('p');p.textContent=t;p.style.whiteSpace='pre-line';log.appendChild(p);log.scrollTop=log.scrollHeight;}
  function reply(en,ml){say(en);speak(en,ml);}
  voiceBtn.onclick=()=>{voice=!voice;localStorage.setItem('cafeos_voice',voice?'1':'0');label();if(voice)reply('Njan ready aanu!','ഞാൻ റെഡിയാണ്!');else window.speechSynthesis&&speechSynthesis.cancel();};

  const TALK=[
    [/^(hi+|hello|hey|namaskaram)\b|നമസ്കാരം|ഹായ്/,'Namaskaram! Enthu venam?','നമസ്കാരം! എന്ത് വേണം?'],
    [/sukham|how are|സുഖ/,'Sukham! Kadayil thirakku undo ennu nokki irikkuva.','സുഖം! കടയിൽ തിരക്കുണ്ടോ എന്ന് നോക്കി ഇരിക്കുവാ.'],
    [/peru|your name|who are|aara|പേര്|ആരാ/,'Njan Cafe Kunjappan, ee kadayude sahayi.','ഞാൻ കഫേ കുഞ്ഞപ്പൻ, ഈ കടയുടെ സഹായി.'],
    [/thank|nanni|നന്ദി/,'Santhosham!','സന്തോഷം!'],
    [/joke|thamasha|തമാശ/,'Chaya choodaaranu, pakshe njan eppozhum cool aanu.','ചായ ചൂടാറും, പക്ഷേ ഞാൻ എപ്പോഴും കൂൾ ആണ്.']
  ];
  async function ask(q){
    say('You: '+q);
    const s=q.toLowerCase();
    try{
      const small=TALK.find(x=>x[0].test(s));
      if(small)return reply(small[1],small[2]);
      if(/security|safe|hack|login|സുരക്ഷ/.test(s)){const [u,a]=await Promise.all([api('/api/logins'),api('/api/activity')]);say(`Staff logins:\n${u.map(x=>`• ${x.name} (${x.role})`).join('\n')||'Illa'}\nRecent:\n${a.slice(0,5).map(x=>`• ${x.who}: ${x.action}`).join('\n')||'Illa'}`);return speak(`${u.length} staff logins undu. Ariyatha login undenkil delete cheyyu.`,`${u.length} സ്റ്റാഫ് ലോഗിൻ ഉണ്ട്. അറിയാത്തത് ഉണ്ടെങ്കിൽ ഡിലീറ്റ് ചെയ്യൂ.`);}
git pull
cat > static/assistant.js <<'JS'
// Cafe Kunjappan: talks, announces new orders and answers from this cafe's own data. No outside AI service.
(function(){
  const bot=document.createElement('div');bot.id='bot';bot.hidden=true;
  bot.innerHTML=`<div id="botBox"><b>കഫേ കുഞ്ഞപ്പൻ</b> <button type="button" class="q" id="botVoice"></button><div id="botLog"><p>Namaskaram! Voice on aakkiyal njan samsarikkam.</p></div>${['Sales','Orders','Top item','Stock','Tables','Reviews','Security'].map(q=>`<button class="q ask">${q}</button>`).join('')}<form><input placeholder="chaya price ethra?"></form></div><button aria-label="Assistant">🤖</button>`;
  document.body.appendChild(bot);
  const log=bot.querySelector('#botLog'),voiceBtn=bot.querySelector('#botVoice');
  let voice=localStorage.getItem('cafeos_voice')==='1';
  const label=()=>voiceBtn.textContent=voice?'🔊 Voice on':'🔇 Voice off';label();
  // Malayalam voice if this device has one, else read the Manglish line
  function speak(en,ml){
    if(!voice||!window.speechSynthesis)return;
    const mv=speechSynthesis.getVoices().find(v=>v.lang.toLowerCase().startsWith('ml'));
    const u=new SpeechSynthesisUtterance((mv&&ml)||en.replace(/[^\p{L}\p{M}\p{N}\s.,:!?₹'-]/gu,''));
    if(mv&&ml){u.voice=mv;u.lang=mv.lang;}else u.lang='en-IN';
    speechSynthesis.speak(u);
  }
  function say(t){const p=document.createElement('p');p.textContent=t;p.style.whiteSpace='pre-line';log.appendChild(p);log.scrollTop=log.scrollHeight;}
  function reply(en,ml){say(en);speak(en,ml);}
  voiceBtn.onclick=()=>{voice=!voice;localStorage.setItem('cafeos_voice',voice?'1':'0');label();if(voice)reply('Njan ready aanu!','ഞാൻ റെഡിയാണ്!');else window.speechSynthesis&&speechSynthesis.cancel();};

  const TALK=[
    [/^(hi+|hello|hey|namaskaram)\b|നമസ്കാരം|ഹായ്/,'Namaskaram! Enthu venam?','നമസ്കാരം! എന്ത് വേണം?'],
    [/sukham|how are|സുഖ/,'Sukham! Kadayil thirakku undo ennu nokki irikkuva.','സുഖം! കടയിൽ തിരക്കുണ്ടോ എന്ന് നോക്കി ഇരിക്കുവാ.'],
    [/peru|your name|who are|aara|പേര്|ആരാ/,'Njan Cafe Kunjappan, ee kadayude sahayi.','ഞാൻ കഫേ കുഞ്ഞപ്പൻ, ഈ കടയുടെ സഹായി.'],
    [/thank|nanni|നന്ദി/,'Santhosham!','സന്തോഷം!'],
    [/joke|thamasha|തമാശ/,'Chaya choodaaranu, pakshe njan eppozhum cool aanu.','ചായ ചൂടാറും, പക്ഷേ ഞാൻ എപ്പോഴും കൂൾ ആണ്.']
  ];
  async function ask(q){
    say('You: '+q);
    const s=q.toLowerCase();
    try{
      const small=TALK.find(x=>x[0].test(s));
      if(small)return reply(small[1],small[2]);
      if(/security|safe|hack|login|സുരക്ഷ/.test(s)){const [u,a]=await Promise.all([api('/api/logins'),api('/api/activity')]);say(`Staff logins:\n${u.map(x=>`• ${x.name} (${x.role})`).join('\n')||'Illa'}\nRecent:\n${a.slice(0,5).map(x=>`• ${x.who}: ${x.action}`).join('\n')||'Illa'}`);return speak(`${u.length} staff logins undu. Ariyatha login undenkil delete cheyyu.`,`${u.length} സ്റ്റാഫ് ലോഗിൻ ഉണ്ട്. അറിയാത്തത് ഉണ്ടെങ്കിൽ ഡിലീറ്റ് ചെയ്യൂ.`);}
      if(/price|vila|rate|menu|വില|മെനു/.test(s)){const m=await api('/api/menu'),hit=m.find(x=>s.includes(x.name.toLowerCase()));return hit?reply(`${hit.name}: ₹${hit.price}`,`${hit.name}, ${hit.price} രൂപ.`):reply(`Menu-il ${m.length} items undu. Item-inte peru cherthu chodikku.`,`മെനുവിൽ ${m.length} ഐറ്റം ഉണ്ട്. ഐറ്റത്തിന്റെ പേര് ചേർത്ത് ചോദിക്കൂ.`);}
      if(/stock|theern|സ്റ്റോക്ക്/.test(s)){const low=(await api('/api/inventory')).filter(x=>x.low_stock).map(x=>x.name).join(', ');return low?reply(`Stock kuravaanu: ${low}`,`${low}, സ്റ്റോക്ക് കുറവാണ്.`):reply('Stock kuravulla onnum illa.','സ്റ്റോക്ക് കുറഞ്ഞതൊന്നും ഇല്ല.');}
      const d=await api('/api/dashboard'),t=d.daily[d.today]||[0,0];
      if(/review|rating|star|റിവ്യൂ/.test(s)){const r=await api('/api/reviews');return r.count?reply(`${r.count} reviews, average ${r.average} star.`,`${r.count} റിവ്യൂ, ശരാശരി ${r.average} സ്റ്റാർ.`):reply('Reviews onnum vannittilla.','റിവ്യൂ ഒന്നും വന്നിട്ടില്ല.');}
      if(/top|best|kooduthal|കൂടുതൽ/.test(s))return d.top.length?reply(`Kooduthal pokunnathu: ${d.top[0].name}, ${d.top[0].sold} ennam.`,`കൂടുതൽ പോകുന്നത് ${d.top[0].name}, ${d.top[0].sold} എണ്ണം.`):reply('Ithuvare sales illa.','ഇതുവരെ വിൽപ്പന ഇല്ല.');
      if(/busy|thirakk|തിരക്ക്/.test(s))return d.busy===null?reply('Thirakku samayam ariyan 20 orders venam.','തിരക്കുള്ള സമയം അറിയാൻ 20 ഓർഡർ വേണം.'):reply(`Thirakku ${d.busy}:00 muthal ${d.busy+2}:00 vare.`,`തിരക്ക് ${d.busy} മുതൽ ${d.busy+2} മണി വരെ.`);
      if(/table|ടേബിൾ/.test(s))return reply(`${d.tables} tables-il ${d.active_tables} ennam bill-inu wait cheyyunnu.`,`${d.active_tables} ടേബിൾ ബില്ലിന് കാത്തിരിക്കുന്നു.`);
      if(/order|ഓർഡർ/.test(s))return reply(`Innu ${t[0]} orders, ${d.open.length} open.`,`ഇന്ന് ${t[0]} ഓർഡർ, ${d.open.length} എണ്ണം ബാക്കി.`);
      if(/sale|revenue|varumanam|paisa|വരുമാനം|കച്ചവടം/.test(s))return reply(`Innathe sales ₹${Math.round(t[1])}.`,`ഇന്നത്തെ കച്ചവടം ${Math.round(t[1])} രൂപ.`);
      reply('Athu enikku ariyilla. Sales, orders, price, stock okke chodikku.','അത് എനിക്ക് അറിയില്ല. കച്ചവടം, ഓർഡർ, വില, സ്റ്റോക്ക് ഒക്കെ ചോദിക്കൂ.');
    }catch(e){say(e.message);}
  }

  // announce orders that appear after the page is opened
  let known=null;
  async function watch(){
    if(!localStorage.getItem('cafeos_token')){known=null;return;}
    let list;
    try{list=await api('/api/orders');}catch(e){try{list=await api('/api/kitchen/summary');}catch(x){return;}}
    if(known){
      const fresh=list.filter(o=>!known.has(o.id)&&['Pending','New'].includes(o.status)).reverse();
      for(const o of fresh){
        const items=o.items.map(i=>`${i.quantity} ${i.name}`).join(', ');
        reply(`Puthiya order vannu! ${items}.`,`പുതിയ ഓർഡർ വന്നു! ${items}.`);
      }
    }else known=new Set();
    list.forEach(o=>known.add(o.id));
  }
  setInterval(watch,10000);setTimeout(watch,3000);

  bot.lastElementChild.onclick=()=>bot.classList.toggle('open');
  bot.querySelectorAll('.ask').forEach(b=>b.onclick=()=>ask(b.textContent));
  bot.querySelector('form').onsubmit=e=>{e.preventDefault();const i=e.target.querySelector('input');if(i.value.trim())ask(i.value.trim());i.value='';};
  setInterval(()=>{bot.hidden=!document.querySelector('.tab')||!localStorage.getItem('cafeos_token');},500);
})();
