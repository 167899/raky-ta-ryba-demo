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
function choices(container,field){
  el(container).replaceChildren(...[...new Set(variants.map(v=>v[field]))].map(value=>{
    const v=variants.find(x=>x[field]===value)
    const b=button(value,()=>{
      selected=variants.find(x=>x[field]===value && (field==='size'?x.recipe===selected.recipe:x.size===selected.size))
      grams=selected.minG
      display()
    })
    b.setAttribute('aria-pressed',selected[field]===value)
    if(field==='size') b.append(Object.assign(document.createElement('small'),{textContent:v.count}))
    return b
  }))
}
async function display(){
  const n=++revision
  store.choice=JSON.stringify([selected.id,grams])
  choices('recipes','recipe')
  choices('sizes','size')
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
  if(!lines.length){content.textContent='Кошик порожній. Оберіть раків у меню.';return}
  for(const item of lines){
    const v=variant(item.variantId)
    const row=document.createElement('div')
    row.className='item'
    row.textContent=v.recipe+' · '+v.size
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
    store.lastOrder=result.orderId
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
  content.append(p,button('Оновити статус',lastOrder))
  el('last').hidden=false
}
async function lastOrder(){
  try{showOrder(await api('orders/'+store.lastOrder))}
  catch(e){open('Замовлення');el('error').textContent=e.message}
}
el('close').onclick=()=>drawer.close()
el('last').onclick=lastOrder
el('bag').onclick=cart
el('less').onclick=()=>{grams-=selected.stepG;display()}
el('more').onclick=()=>{grams+=selected.stepG;display()}
el('add').onclick=()=>{
  if(store.pending)return cart()
  save([...lines,{variantId:selected.id,weightG:grams}].reduce((list,row)=>{
    const prior=list.find(x=>x.variantId===row.variantId)
    if(prior)prior.weightG+=row.weightG
    else list.push({...row})
    return list
  },[]))
  cart()
}
async function init(){
  try{
    variants=(await api('products/crayfish')).variants
    const [key,g]=JSON.parse(store.choice||'[]')
    selected=variant(key)||variants.find(v=>v.stockG>=v.minG)||variants[0]
    grams=g||selected.minG
    save(lines.filter(x=>variant(x.variantId)))
    el('last').hidden=!store.lastOrder
    await display()
  }catch(e){el('info').textContent='Не вдалося завантажити меню. Оновіть сторінку.'}
}
init()
