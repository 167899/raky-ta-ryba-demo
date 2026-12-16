'use strict'
const el=id=>document.getElementById(id)
const money=k=>(k/100).toLocaleString('uk-UA')+' ₴'
const weight=g=>(g/1000).toLocaleString('uk-UA')+' кг'
const store=localStorage
let variants=[], selected, grams, revision=0, renderId=0
let lines=JSON.parse(store.cart||'[]')
const drawer=el('drawer'), content=el('content')
const messages={
  OUT_OF_STOCK:'Бракує раків цього розміру. Зменште вагу або виберіть інший розмір.',
  REQUOTE_REQUIRED:'Час розрахунку минув. Відкрийте кошик знову.',
  NOT_FOUND:'Дані застаріли. Оновіть сторінку.',
  INVALID_QUANTITY:'Перевірте вагу замовлення.'
}
const api=window.preview
const quote=items=>api('quotes',{delivery:'pickup',lines:items})
const variant=id=>variants.find(v=>v.id===id)
function button(label,fn){
  const b=document.createElement('button')
  b.textContent=label
  b.onclick=fn
  return b
}
function sizes(){
  const group=variants.filter(v=>v.product===selected.product)
  el('sizeBlock').hidden=group.length===1
  el('sizes').replaceChildren(...group.map(v=>{
    const b=button(v.size,()=>{selected=v;grams=v.minG;display()})
    b.setAttribute('aria-pressed',v.id===selected.id)
    b.append(Object.assign(document.createElement('small'),{textContent:v.count}))
    return b
  }))
}
async function display(){
  const n=++revision
  store.choice=JSON.stringify([selected.id,grams])
  sizes()
  el('info').textContent=selected.description
  el('kg').textContent=weight(grams)
  el('limit').textContent='У наявності '+weight(selected.stockG)
  el('less').disabled=grams<=selected.minG
  el('more').disabled=grams+selected.stepG>selected.stockG
  el('rate').textContent=money(selected.priceKopPerKg)+' / кг'
  el('price').textContent='…'
  el('notice').textContent=''
  el('add').disabled=true
  try{
    const q=await quote([{variantId:selected.id,weightG:grams}])
    if(n!==revision)return
    el('price').textContent=money(q.totalKop)
    el('add').disabled=false
  }catch(e){
    if(n===revision){el('price').textContent='—';el('notice').textContent=e.message}
  }
}
function save(items){
  lines=items
  store.cart=JSON.stringify(lines)
  el('badge').textContent=lines.length
}
function open(title){
  el('title').textContent=title
  el('error').textContent=''
  content.replaceChildren()
  if(!drawer.open)drawer.showModal()
  return ++renderId
}
async function cart(){
  const id=open('Кошик')
  if(store.pending){
    const retry=button('Перевірити замовлення',()=>submit(retry))
    retry.className='primary'
    content.append('Відповідь не отримано. Повторна перевірка не створить дубль.',retry)
    return
  }
  if(!lines.length){content.textContent='Кошик порожній. Оберіть товар у меню.';return}
  for(const item of lines){
    const v=variant(item.variantId)
    const row=document.createElement('div')
    row.className='item'
    row.textContent=v.title+' · '+v.size
    const tools=document.createElement('div')
    tools.className='row'
    const change=g=>{save(lines.flatMap(x=>x!==item?[x]:g?[{...x,weightG:g}]:[]));cart()}
    const minus=button('−',()=>change(item.weightG-v.stepG))
    minus.disabled=item.weightG<=v.minG
    const plus=button('+',()=>change(item.weightG+v.stepG))
    plus.disabled=item.weightG+v.stepG>v.stockG
    tools.append(minus,weight(item.weightG),plus,button('Видалити',()=>change(0)))
    row.append(tools)
    content.append(row)
  }
  try{
    const q=await quote(lines)
    if(id!==renderId)return
    q.lines.forEach((item,i)=>content.children[i].prepend(money(item.subtotalKop)+' · '))
    const p=document.createElement('p')
    p.textContent='Самовивіз в Одесі · Тестовий покупець. Гроші не списуються.'
    const send=button('Оформити за '+money(q.totalKop),()=>{
      store.pending=JSON.stringify({quoteId:q.quoteId,key:crypto.randomUUID()})
      submit(send)
    })
    send.className='primary'
    content.append(p,send)
  }catch(e){if(id===renderId) el('error').textContent=e.message}
}
async function submit(b){
  b.disabled=true
  const {quoteId,key}=JSON.parse(store.pending)
  content.textContent='Перевіряємо замовлення…'
  try{
    const result=await api('orders',{quoteId,contact:{name:'Тест',phone:'+380000000000'},delivery:{type:'pickup'}},key)
    if(sessionStorage.demoMember==='yes')store.demoLastMemberOrder=result.orderId
    delete store.pending
    save([])
    showOrder(result)
    init()
  }catch(e){
    if(e.code)delete store.pending
    await cart()
    el('error').textContent=e.message
  }
}
function showOrder(order){
  open('Замовлення')
  const statuses={pending_manager:'Демо · Очікує підтвердження',confirmed:'Підтверджено',cancelled:'Скасовано'}
  content.append('№ '+order.orderId.slice(0,8)+' · '+money(order.totalKop))
  const p=document.createElement('p')
  p.textContent=statuses[order.status]+'. Замовлення створене лише у браузері. Менеджеру нічого не надіслано.'
  content.append(p,button('Оновити статус',()=>lastOrder(order.orderId)))
  el('last').hidden=!store.demoLastMemberOrder
}
async function lastOrder(id){
  try{showOrder(await api('orders/'+id))}
  catch(e){open('Замовлення');el('error').textContent=e.message}
}
el('close').onclick=()=>drawer.close()
el('last').onclick=()=>{if(sessionStorage.demoMember==='yes')lastOrder(store.demoLastMemberOrder)}
el('bag').onclick=cart
el('less').onclick=()=>{grams-=selected.stepG;display()}
el('more').onclick=()=>{grams+=selected.stepG;display()}
el('add').onclick=()=>{
  el('product').close()
  if(store.pending)return cart()
  save([...lines,{variantId:selected.id,weightG:grams}].reduce((list,row)=>{
    const prior=list.find(x=>x.variantId===row.variantId)
    if(prior)prior.weightG+=row.weightG
    else list.push({...row})
    return list
  },[]))
  cart()
}
const groups={catalog:'Усе меню',boiled:'Варені раки',live:'Живі раки',fish:'Риба',sea:'Креветки'}
const favorites=new Set(JSON.parse(store.favorites||'[]'))
function inspect(v){
  const [id,last]=JSON.parse(store.choice||'[]')
  selected=variant(id)?.product===v.product?variant(id):v
  grams=selected.prices[last]&&id===selected.id?last:selected.minG
  el('detail').src=v.image
  el('productName').textContent=v.title
  el('product').showModal()
  display()
}
function card(v){
  const box=document.createElement('article')
  const choose=button('',()=>inspect(v))
  choose.className='choose'
  choose.innerHTML='<img src="'+v.image+'" alt=""><div class="copy"><h3>'+v.title+'</h3><p>'+v.description+'</p><div class="row"><strong>'+(v.count?'від ':'')+money(v.priceKopPerKg)+' <small>/ кг</small></strong><span>Вибрати +</span></div></div>'
  const heart=button('',()=>{
    if(favorites.has(v.product))favorites.delete(v.product)
    else favorites.add(v.product)
    store.favorites=JSON.stringify([...favorites])
    render()
  })
  heart.className='heart'
  heart.innerHTML='<svg><use href="#heart"/></svg>'
  heart.setAttribute('aria-label','Обране · '+v.title)
  heart.setAttribute('aria-pressed',favorites.has(v.product))
  box.append(choose,heart)
  return box
}
function render(){
  const hash=location.hash.slice(1)
  const filter=Object.hasOwn(groups,hash)||hash==='favorites'?hash:'catalog'
  el('heading').textContent=filter==='favorites'?'Обране':'Наше меню'
  el('liked').setAttribute('aria-pressed',filter==='favorites')
  const tabs=Object.entries(groups).map(([id,text])=>{
    const b=button(text,()=>{
      el('query').value=''
      history.replaceState(null,'','#'+id)
      render()
    })
    b.setAttribute('aria-pressed',filter===id)
    return b
  })
  el('filters').replaceChildren(...tabs)
  const query=el('query').value.trim().toLowerCase()
  const items=variants.filter((v,i)=>variants.findIndex(x=>x.product===v.product)===i)
    .filter(v=>filter==='favorites'?favorites.has(v.product):filter==='catalog'||filter===v.category)
    .filter(v=>(v.title+' '+v.description).toLowerCase().includes(query))
  el('grid').replaceChildren(...items.map(card))
  if(!items.length)el('grid').textContent=filter==='favorites'?'Натисніть сердечко на фото, щоб зберегти товар.':'Нічого не знайдено. Спробуйте іншу назву.'
}
function navigate(){
  el('query').value=''
  render()
  document.querySelector('header').classList.remove('expanded')
  el('toggle').setAttribute('aria-expanded',false)
  const target=location.hash.slice(1)
  if(target==='home'||!target)window.scrollTo(0,0)
  else (el(target)||el('catalog')).scrollIntoView()
}
el('exit').onclick=()=>el('product').close()
el('liked').onclick=()=>{location.hash='favorites';navigate()}
el('query').oninput=render
el('toggle').onclick=()=>el('toggle').setAttribute('aria-expanded',document.querySelector('header').classList.toggle('expanded'))
el('searchBtn').onclick=()=>{
  history.replaceState(null,'','#catalog')
  navigate()
  el('query').focus({preventScroll:true})
}
document.querySelectorAll('a[href^="#"]').forEach(a=>a.onclick=e=>{
  e.preventDefault()
  history.pushState(null,'',a.hash)
  navigate()
})
window.addEventListener('hashchange',navigate)
async function init(){
  variants=(await api('products/crayfish')).variants
  save(lines.filter(x=>variant(x.variantId)))
  el('last').hidden=!store.demoLastMemberOrder
  render()
}
init().then(()=>{if(location.hash)navigate()})
