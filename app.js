const stores = ["ALDI","Spudshed","Woolworths","Coles","Indian Grocery","Other"];
const key = "my-smart-shopping-v1";
let items = [];
try { items = JSON.parse(localStorage.getItem(key) || "[]"); } catch { items = []; }
const input = document.getElementById("itemInput");
const select = document.getElementById("storeSelect");
const lists = document.getElementById("lists");
const status = document.getElementById("status");

function save(){ localStorage.setItem(key, JSON.stringify(items)); render(); }
function identifyStore(text){
  const s = text.toLowerCase();
  const patterns = [
    ["ALDI", /\baldi\b/], ["Spudshed", /spudshed/], ["Woolworths", /woolworths|woolies/],
    ["Coles", /\bcoles\b/], ["Indian Grocery", /indian grocery|indian shop|indian store/]
  ];
  for(const [name,re] of patterns) if(re.test(s)) return name;
  return null;
}
function cleanName(text){
  return text.replace(/\s+(from|at)\s+(aldi|spudshed|woolworths|woolies|coles|indian grocery|indian shop|indian store)\s*/i,"")
    .replace(/^(aldi|spudshed|woolworths|woolies|coles|indian grocery)\s*[:,-]\s*/i,"").trim();
}
function addItem(){
  const raw = input.value.trim();
  if(!raw){ status.textContent = "Please enter an item first."; input.focus(); return; }
  const found = identifyStore(raw);
  const store = found || select.value;
  const name = cleanName(raw);
  if(!name){ status.textContent = "Please enter the item name."; return; }
  const duplicate = items.some(x => !x.done && x.store===store && x.name.toLowerCase()===name.toLowerCase());
  if(duplicate){ status.textContent = `${name} is already in your ${store} list.`; return; }
  items.push({id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), name, store, done:false, created:Date.now()});
  save(); input.value=""; status.textContent = `Added “${name}” to ${store}.`; input.focus();
}
function render(){
  lists.innerHTML="";
  for(const store of stores){
    const group = items.filter(x=>x.store===store);
    const card=document.createElement("section"); card.className="store-card";
    const head=document.createElement("div"); head.className="store-head";
    const title=document.createElement("div"); title.className="store-name"; title.textContent=store;
    const count=document.createElement("span"); count.className="count"; count.textContent=`${group.filter(x=>!x.done).length} left`;
    head.append(title,count); card.append(head);
    if(!group.length){const e=document.createElement("p");e.className="empty";e.textContent="No items yet";card.append(e);}
    group.forEach(item=>{
      const row=document.createElement("div");row.className="item"+(item.done?" done":"");
      const cb=document.createElement("input");cb.type="checkbox";cb.checked=item.done;cb.setAttribute("aria-label","Mark "+item.name+" complete");
      cb.addEventListener("change",()=>{item.done=cb.checked;save();});
      const label=document.createElement("span");label.textContent=item.name;
      const del=document.createElement("button");del.className="delete";del.type="button";del.textContent="×";del.setAttribute("aria-label","Delete "+item.name);
      del.addEventListener("click",()=>{items=items.filter(x=>x.id!==item.id);save();});
      row.append(cb,label,del);card.append(row);
    });
    lists.append(card);
  }
}
document.getElementById("addBtn").addEventListener("click",addItem);
input.addEventListener("keydown",e=>{if(e.key==="Enter")addItem();});
document.getElementById("clearDoneBtn").addEventListener("click",()=>{items=items.filter(x=>!x.done);save();status.textContent="Completed items cleared.";});
const mic=document.getElementById("micBtn");
const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
if(SpeechRecognition){
  mic.addEventListener("click",()=>{
    const rec=new SpeechRecognition(); rec.lang="en-AU"; rec.interimResults=false; rec.maxAlternatives=1;
    status.textContent="Listening… speak your shopping item.";
    rec.onresult=e=>{input.value=e.results[0][0].transcript;const found=identifyStore(input.value);if(found)select.value=found;status.textContent="Voice captured. Check the item and tap Add item.";};
    rec.onerror=()=>status.textContent="Voice input was unavailable. You can type the item instead.";
    rec.onend=()=>{};
    rec.start();
  });
}else{mic.disabled=true;mic.title="Voice input is not supported in this browser";status.textContent="Tip: use your phone keyboard microphone if app voice input is unavailable.";}
if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));}
render();
