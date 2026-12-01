const titles = {budget:'Бюджет и лимиты',template:'Шаблоны трат',regular:'Регулярные платежи',debt:'Долги и кредиты',goal:'Цели и хотелки',asset:'Капитал',tags:'Теги',report:'Итоги'};
const money = n => (n/100).toLocaleString('ru-RU',{style:'currency',currency:'RUB'});
const iso = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const today = () => iso(new Date());
const escape = v => String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function period(day,start) {
  const d=new Date(day+'T12:00:00');
  if(d.getDate()<start)d.setMonth(d.getMonth()-1,1);
  return [iso(new Date(d.getFullYear(),d.getMonth(),start)),iso(new Date(d.getFullYear(),d.getMonth()+1,start))];
}
function nextMonth(date,anchor){
  const d=new Date(date+'T12:00:00');
  const last=new Date(d.getFullYear(),d.getMonth()+2,0);
  return iso(new Date(last.getFullYear(),last.getMonth(),Math.min(anchor,last.getDate())));
}
const request = req => new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
let database, section='budget', editing=null, busy=false;
async function transaction(write,action){
  const tx=database.transaction(['meta','operations','accounts','categories'],write?'readwrite':'readonly');
  const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});
  const meta=tx.objectStore('meta'), ops=tx.objectStore('operations');
  try {
    const [settings,operations,accounts,categories]=await Promise.all([request(meta.get('settings')),request(ops.getAll()),request(tx.objectStore('accounts').getAll()),request(tx.objectStore('categories').getAll())]);
    if(!settings)throw Error('Откройте главную для настройки счетов.');
    const data={settings,operations,accounts,categories,items:settings.plans||[]};
    if(write){action(data,ops);meta.put({...settings,plans:data.items},'settings')}
    await done;
    return data;
  } catch(e){try{tx.abort()}catch{} await done.catch(()=>{});throw e}
}
const page=document.createElement('main');
page.className='screen plan-screen';page.hidden=true;document.body.append(page);
function install(){
 const bar=document.querySelector('.tabbar-inner');
 if(bar&&!bar.querySelector('.plan-tab')){
   const b=document.createElement('button');b.className='tab plan-tab';b.innerHTML='<span aria-hidden="true" style="font-size:25px">▤</span>План';
   b.onclick=()=>{location.hash='plan'};bar.append(b);if(location.hash==='#plan'&&page.hidden)enter();
 }
}
new MutationObserver(install).observe(document.getElementById('root'),{childList:true,subtree:true});install();
async function enter(){
 if(location.hash!=='#plan'){if(!page.hidden)location.reload();return}
 if(!document.querySelector('.tabbar-inner'))return;
 document.getElementById('root').hidden=true;page.hidden=false;
 try{database ||= await request(indexedDB.open('uchet'));await render()}catch(e){page.textContent=e.message;page.append(backLink())}
}
function backLink(){const a=document.createElement('a');a.href='./';a.textContent='На главную';return a}
const option=(v,t,selected)=>'<option value="'+escape(v)+'" '+(v===selected?'selected':'')+'>'+escape(t)+'</option>';
const field=(label,control)=>'<label>'+label+control+'</label>';
const amountField=(label,name,value)=>field(label,'<input required type="number" min="0.01" max="999999999999" step=".01" name="'+name+'" value="'+escape(value)+'">');
function form(d){
 const x=editing||{}, pay=['template','regular'].includes(section);
 const select=(name,items)=>'<select name="'+name+'">'+items.map(([v,t])=>option(v,t,x[name])).join('')+'</select>';
 return '<form id="entry">'+field('Название','<input name="name" required maxlength="100" value="'+escape(x.name)+'">')+
 amountField(section==='goal'?'Целевая сумма, ₽':section==='debt'?'Сумма долга, ₽':'Сумма, ₽','amount',x.amount?x.amount/100:'')+
 (pay?field('Счёт',select('accountId',d.accounts.filter(a=>!a.archived).map(a=>[a.id,a.name]))):'')+
 (pay||section==='budget'?field('Категория',select('categoryId',[...(pay?[]:[['','Все расходы']]),...d.categories.filter(c=>!c.archived&&c.kind==='expense').map(c=>[c.id,c.name])])):'')+
 (section==='debt'?field('Вид долга',select('direction',[['owe','Я должен'],['owed','Мне должны'],['loan','Кредит']])):'')+
 (['regular','debt','goal'].includes(section)?field(section==='regular'?'Дата платежа':'Срок','<input type="date" '+(section==='regular'?'required':'')+' name="date" value="'+escape(x.date||'')+'">'):'')+
 '<button>Сохранить</button><button type="button" data-action="cancel">Отмена</button></form>';
}
function totals(d){
 const [from,to]=period(today(),d.settings.monthStart||1);
 const ops=d.operations.filter(o=>!o.excluded&&o.date>=from&&o.date<to&&o.date<=today());
 const sum=type=>ops.filter(o=>o.type===type).reduce((s,o)=>s+o.amount,0);
 const ids=new Set(d.accounts.filter(a=>!a.archived&&a.inTotal).map(a=>a.id));
 let cash=d.accounts.filter(a=>ids.has(a.id)).reduce((s,a)=>s+a.initial,0);
 for(const o of d.operations.filter(o=>o.date<=today())){
  if(ids.has(o.accountId))cash+=o.type==='expense'?-o.amount:o.type==='transfer'?-(o.amount+(o.fee||0)):o.amount;
  if(o.type==='transfer'&&ids.has(o.toAccountId))cash+=o.amount;
 }
 const capital=d.items.reduce((s,x)=>s+(x.kind==='asset'?x.amount:x.kind==='debt'?(x.amount-(x.progress||0))*(x.direction==='owed'?1:-1):0),cash);
 return {ops,income:sum('income'),expense:sum('expense'),capital,cash,from,to};
}
const btn=(act,label,id='')=>'<button type="button" data-action="'+act+'" data-id="'+escape(id)+'">'+label+'</button>';
function card(x,d,t){
 let detail=money(x.amount), actions='';
 if(x.kind==='budget'){
  const spent=t.ops.filter(o=>o.type==='expense'&&(!x.categoryId||o.categoryId===x.categoryId||d.categories.find(c=>c.id===o.categoryId)?.parentId===x.categoryId)).reduce((s,o)=>s+o.amount,0);
  detail='Потрачено '+money(spent)+' из '+money(x.amount)+(spent>x.amount?' · превышение '+money(spent-x.amount):'');
 }
 if(x.kind==='debt'||x.kind==='goal'){
  const rest=x.amount-(x.progress||0);
  detail+=(x.kind==='goal'?' · накоплено ':' · погашено ')+money(x.progress||0)+' · осталось '+money(rest);
  if(rest>0)actions+=btn('progress',x.kind==='goal'?'Пополнить':'Погасить',x.id);
 }
 if(x.kind==='regular'||x.kind==='template')actions+=btn('pay','Записать расход',x.id);
 return '<article><strong>'+escape(x.name)+'</strong><p>'+escape(detail)+'</p>'+(x.date?'<small>'+escape(x.date)+(x.date<today()&&['regular','debt'].includes(x.kind)&&(x.progress||0)<x.amount?' · срок прошёл':'')+'</small>':'')+'<div>'+actions+btn('edit','Изменить',x.id)+btn('delete','Удалить',x.id)+'</div></article>';
}
async function render(){
 const d=await transaction(false),t=totals(d);
 let body='';
 if(section==='report')body='<article>С '+t.from+' по '+today()+'<p>Доходы '+money(t.income)+'</p><p>Расходы '+money(t.expense)+'</p><strong>Итого '+money(t.income-t.expense)+'</strong></article>';
 else if(section==='tags'){
 const groups=new Map();
 for(const o of t.ops.filter(o=>o.type==='expense'))for(const tag of new Set((o.note||'').toLowerCase().match(/#[\p{L}\p{N}_]+/gu)||[]))groups.set(tag,(groups.get(tag)||0)+o.amount);
 body='<p>Добавьте #тег в заметку операции. Здесь появятся расходы за учётный месяц.</p>'+[...groups].map(([tag,n])=>'<article>'+escape(tag)+' · '+money(n)+'</article>').join('');
 }else{
 if(section==='asset')body='<article>Чистый капитал <strong>'+money(t.capital)+'</strong><p>На счетах '+money(t.cash)+'</p></article>';
 body+=editing?form(d):btn('new','Добавить');
 body+=d.items.filter(x=>x.kind===section).map(x=>card(x,d,t)).join('');
 }
 page.innerHTML='<a href="./">‹ Главная</a><h1>План</h1><nav>'+Object.entries(titles).map(([k,v])=>'<button aria-pressed="'+(section===k)+'" data-section="'+k+'">'+v+'</button>').join('')+'</nav><h2>'+titles[section]+'</h2>'+body;
}
function cents(v){const n=Math.round(Number(String(v).replace(',','.'))*100);if(!Number.isSafeInteger(n)||n<=0)throw Error('Введите положительную сумму.');return n}
async function act(fn){if(busy)return;busy=true;try{await fn();await render()}catch(e){alert(e.message)}finally{busy=false}}
page.onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.section){section=b.dataset.section;editing=null;act(async()=>{});return}
 const {action,id}=b.dataset;if(!action)return;
 act(async()=>{
 if(action==='new'||action==='cancel'){editing=action==='new'?{}:null;return}
 if(action==='edit'){editing=(await transaction(false)).items.find(x=>x.id===id);return}
 if(action==='delete'&&!confirm('Удалить эту запись из плана?'))return;
 let contribution;if(action==='progress'){const input=prompt('Сумма, ₽');if(input===null)return;contribution=cents(input)}
 if(action==='pay'&&!confirm('Записать расход по этому счёту?'))return;
 const shown=(await transaction(false)).items.find(x=>x.id===id);
 await transaction(true,(d,ops)=>{
 const x=d.items.find(x=>x.id===id);if(!x)throw Error('Запись уже удалена.');
 if(action==='delete'){d.items=d.items.filter(z=>z.id!==id);return}
 if(action==='progress'){if(contribution>x.amount-(x.progress||0))throw Error('Сумма превышает остаток.');x.progress=(x.progress||0)+contribution}
 if(action==='pay'){
 if(!d.accounts.some(a=>a.id===x.accountId&&!a.archived)||!d.categories.some(c=>c.id===x.categoryId&&!c.archived))throw Error('Выберите действующие счёт и категорию.');
 if(x.kind==='regular'&&(x.date!==shown.date||x.date>today()))throw Error('Дата следующего платежа ещё не наступила.');
 const now=Date.now();ops.add({id:crypto.randomUUID(),type:'expense',amount:x.amount,accountId:x.accountId,categoryId:x.categoryId,date:x.kind==='regular'?x.date:today(),time:new Date().toTimeString().slice(0,5),note:x.name,excluded:false,createdAt:now,updatedAt:now});
 if(x.kind==='regular')x.date=nextMonth(x.date,x.anchor);
 }
 });editing=null;
 });
};
page.onsubmit=e=>{e.preventDefault();const fields=Object.fromEntries(new FormData(e.target));act(async()=>{
 await transaction(true,d=>{
 const old=editing.id?d.items.find(x=>x.id===editing.id):null;
 if(editing.id&&!old)throw Error('Запись уже удалена.');
 const x={...old,...fields,id:old?.id||crypto.randomUUID(),kind:section,name:fields.name.trim(),amount:cents(fields.amount)};
 if(!x.name||x.amount<(x.progress||0))throw Error('Проверьте название и сумму.');
 if(['template','regular'].includes(section)&&(!x.categoryId||!x.accountId))throw Error('Добавьте счёт и категорию расходов.');
 if(section==='regular'&&x.date!==old?.date)x.anchor=Number(x.date.slice(-2));
 d.items=old?d.items.map(y=>y.id===x.id?x:y):[...d.items,x];
 });editing=null;
})};
window.addEventListener('hashchange',enter);
enter();
