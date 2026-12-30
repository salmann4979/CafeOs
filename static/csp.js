// Replaces inline handlers and computed style attributes so the CSP can stay strict.
function csrfToken(){const name='cafeos_csrf=';return document.cookie.split('; ').find(x=>x.startsWith(name))?.slice(name.length)||''}
function autoPrint(w){if(!w.document.querySelector('meta[name=autoprint]'))return;const go=()=>w.print();w.document.readyState==='complete'?go():w.addEventListener('load',go);}
new MutationObserver(()=>document.querySelectorAll('[data-css]').forEach(e=>{e.style.cssText=e.dataset.css;e.removeAttribute('data-css')})).observe(document.documentElement,{childList:true,subtree:true});
document.addEventListener('click',e=>{const b=e.target.closest('[data-tabgo]');if(b)loadTab(b.dataset.tabgo)});
document.addEventListener('error',e=>{if(e.target.matches&&e.target.matches('[data-hide-on-error]'))e.target.style.visibility='hidden'},true);
