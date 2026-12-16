'use strict'
const el=id=>document.getElementById(id)
const money=k=>(k/100).toLocaleString('uk-UA')+' ₴'
const weight=g=>(g/1000).toLocaleString('uk-UA')+' кг'
const store=localStorage
let variants=[], selected, grams, revision=0, renderId=0
let lines=JSON.parse(store.cart||'[]')
const promotionsPage=!!el('promotions')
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
function availableWeight(v,w){
  return w<=v.stockG && v.prices[w] ? w : v.minG
}
function sizes(){
  const group=variants.filter(v=>v.product===selected.product)
  el('sizeBlock').hidden=group.length===1
  el('sizes').replaceChildren(...group.map(v=>{
    const b=button(v.size,()=>{grams=availableWeight(v,grams);selected=v;display()})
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
let opener
function closeCart(restore=true){
 if(drawer.hidden)return
 drawer.hidden=true
 if(restore)opener?.focus({preventScroll:true})
}
el('close').onclick=el('continueCart').onclick=()=>closeCart()
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeCart()})
document.addEventListener('pointerdown',e=>{if(!drawer.contains(e.target))closeCart(false)})
window.addEventListener('pagehide',()=>closeCart(false))
function showCartPanel(title){
  if(drawer.hidden){
    opener=document.activeElement
    drawer.hidden=false
    drawer.scrollTop=0
    el('close').focus({preventScroll:true})
  }
  el('title').textContent=title
  el('error').textContent=''
  content.replaceChildren()

  return ++renderId
}
async function cart(){
  const id=showCartPanel('Кошик')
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
    const photo=document.createElement('img')
    photo.src=v.image;photo.alt=''
    const name=document.createElement('a')
    name.href=link(v)
    name.textContent=v.category==='live'?v.title:v.title+' · '+v.size
    const tools=document.createElement('div')
    tools.className='row'
    const change=g=>{save(lines.flatMap(x=>x!==item?[x]:g?[{...x,weightG:g}]:[]));cart()}
    const minus=button('−',()=>change(item.weightG-v.stepG))
    minus.disabled=item.weightG<=v.minG
    const plus=button('+',()=>change(item.weightG+v.stepG))
    plus.disabled=item.weightG+v.stepG>v.stockG
    tools.append(minus,weight(item.weightG),plus,button('Видалити',()=>change(0)))
    row.append(photo,name,tools,document.createElement('strong'))
    content.append(row)
  }
  try{
    const q=await quote(lines)
    if(id!==renderId)return
    q.lines.forEach((item,i)=>content.children[i].lastElementChild.textContent=money(item.subtotalKop))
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
  showCartPanel('Замовлення')
  const statuses={pending_manager:'Демо · Очікує підтвердження',confirmed:'Підтверджено',cancelled:'Скасовано'}
  content.append('№ '+order.orderId.slice(0,8)+' · '+money(order.totalKop))
  const p=document.createElement('p')
  p.textContent=statuses[order.status]+'. Замовлення створене лише у браузері. Менеджеру нічого не надіслано.'
  content.append(p,button('Оновити статус',()=>lastOrder(order.orderId)))
  el('last').hidden=!store.demoLastMemberOrder
}
async function lastOrder(id){
  try{showOrder(await api('orders/'+id))}
  catch(e){showCartPanel('Замовлення');el('error').textContent=e.message}
}

el('last').onclick=()=>{if(sessionStorage.demoMember==='yes')lastOrder(store.demoLastMemberOrder)}
el('bag').onclick=cart
const productPage=!!el('product')
if(productPage){
el('less').onclick=()=>{grams-=selected.stepG;display()}
el('more').onclick=()=>{grams+=selected.stepG;display()}
el('add').onclick=()=>{
  if((lines.find(x=>x.variantId===selected.id)?.weightG||0)+grams>selected.stockG){el('notice').textContent='Разом із товаром у кошику ця вага перевищує залишок. Зменште вагу або змініть кошик.';return}
  if(store.pending)return cart()
  save([...lines,{variantId:selected.id,weightG:grams}].reduce((list,row)=>{
    const prior=list.find(x=>x.variantId===row.variantId)
    if(prior)prior.weightG+=row.weightG
    else list.push({...row})
    return list
  },[]))
  cart()
}
}
const groups={catalog:'Усе меню',boiled:'Варені раки',live:'Живі раки',fish:'Риба',sea:'Креветки'}
const favorites=new Set(JSON.parse(store.favorites||'[]'))
function inspect(v){
  const [id,last]=JSON.parse(store.choice||'[]')
  selected=variant(id)?.product===v.product?variant(id):v
  grams=selected.prices[last]&&id===selected.id?last:selected.minG
  const live=v.category==='live'
  const options=el('recipes')
  options.replaceChildren()
  if(live||v.category==='boiled'){
    const heading=document.createElement('h3')
    heading.textContent=live?'Розмір':'Рецепт'
    options.append(heading)
    for(const item of unique().filter(x=>x.category===v.category)){
      const a=document.createElement('a')
      a.href=link(item)
      a.textContent=live?item.size:item.recipe
      if(item.product===v.product)a.setAttribute('aria-current','page')
      a.addEventListener('click',event=>{
        if(!plainClick(event))return
        event.preventDefault()
        if(selected.product===item.product)return
        const url=new URL(location.href)
        url.searchParams.set('item',item.product)
        history.replaceState(history.state,'',url)
        options.querySelector('[aria-current]')?.removeAttribute('aria-current')
        a.setAttribute('aria-current','page')
        selected=variants.find(x=>x.product===item.product&&x.size===selected.size)||item
        grams=availableWeight(selected,grams)
        updateDetails(selected)
      })
      options.append(a)
    }
  }
  updateDetails(selected)
}
function plainClick(e){
 return e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey
}
function updateDetails(v){
  if(el('detail').getAttribute('src')!==v.image)el('detail').src=v.image
  el('productName').textContent=v.title
  el('detail').alt=v.title
  document.title=v.title+' — Раки та Риба'
  el('backMenu').href='./#'+v.category
  el('backMenu').textContent='← '+groups[v.category]
  el('storyText').textContent=stories[v.category==='live'?'live':v.product]
  el('how').textContent=(v.category==='live'?'Оберіть вагу. Кількість штук на кілограм орієнтовна. ':v.count?'Оберіть розмір і вагу. Кількість штук на кілограм орієнтовна. ':'Оберіть вагу. ')+ 'Від '+weight(v.minG)+', крок — '+weight(v.stepG)+'. Підсумкова ціна змінюється разом із вагою.'
  el('saveProduct').onclick=()=>toggleFav(selected)
  render()
  display()
}
function card(v){
  const box=document.createElement('article')
  const choose=document.createElement('a')
  choose.href=link(v)
  choose.className='choose'
  if(productPage)choose.addEventListener('click',event=>{
    if(!plainClick(event))return
    event.preventDefault()
    history.replaceState({choice:[selected.id,grams],y:el('pageScroll').scrollTop,winY:window.scrollY},'',location.href)
    history.pushState({},'',choose.href)
    inspect(v)
    el('pageScroll').scrollTop=0
    window.scrollTo(0,0)
  })
  choose.innerHTML='<img src="'+v.image+'" alt=""><div class="copy"><h3>'+v.title+'</h3><p'+(v.category==='live'?' style="display:block"':'')+'>'+v.description+'</p><div class="row"><strong>'+(v.category==='boiled'?'від ':'')+money(v.priceKopPerKg)+' <small>/ кг</small></strong><span>Замовити</span></div></div>'
  const heart=button('',()=>toggleFav(v))
  heart.className='heart'
  heart.innerHTML='<svg><use href="#heart"/></svg>'
  heart.setAttribute('aria-label','Обране · '+v.title)
  heart.setAttribute('aria-pressed',favorites.has(v.product))
  box.append(choose,heart)
  return box
}
const stories={
classic:'Кріп дає свіжий трав’яний аромат, лавровий лист і духмяний перець додають пряних нот. Цей рецепт підійде тим, хто любить природний смак ракового м’яса. Подавайте теплими з часточкою лимона.',
cream:'Вершкове масло пом’якшує смак часнику, а зелень додає свіжості. До таких раків добре пасує хрусткий багет — ним зручно збирати ароматне масло з тарілки.',
tom:'Лемонграс і лайм дають виразний цитрусовий аромат, а гострий перець залишає пекучий післясмак. Для компанії можна поєднати цю порцію з класичними раками й порівняти два рецепти.',
live:'Живі раки для тих, хто хоче приготувати їх за власним рецептом. Обирайте розмір за орієнтовною кількістю штук у кілограмі. Чим більший рак, тим менше штук у порції однакової ваги.',
bream:'Цілий в’ялений лящ із характерним насиченим смаком і щільною текстурою. Розберіть рибу на невеликі шматочки перед подачею. Для рибної тарілки додайте копчену скумбрію.',
shrimp:'Варені креветки з кропом і лимоном. Легка цитрусова кислинка підкреслює солодкуватий смак креветок. Подавайте окремо або викладіть на велике блюдо разом із раками.',
mackerel:'Копчена скумбрія із золотистою шкіркою та виразним ароматом диму. Наріжте її скибочками й подайте з житнім хлібом, маринованою цибулею та зеленню.'
}
const link=v=>'./product.html?item='+encodeURIComponent(v.product)
const unique=()=>variants.filter((v,i)=>variants.findIndex(x=>x.product===v.product)===i)
function toggleFav(v){
 if(favorites.has(v.product))favorites.delete(v.product)
 else favorites.add(v.product)
 store.favorites=JSON.stringify([...favorites])
 render()
}
function render(){
  if(promotionsPage)return
  if(productPage){
    if(!selected)return
    el('saveProduct').setAttribute('aria-pressed',favorites.has(selected.product))
    const ids=selected.category==='fish'?['bream','mackerel','shrimp','classic','cream']:['shrimp','mackerel','bream','classic','cream']
    el('grid').replaceChildren(...ids.filter(id=>id!==selected.product).slice(0,4).map(id=>unique().find(v=>v.product===id)).filter(Boolean).map(card))
    return
  }
  const hash=location.hash.slice(1)
  const filter=hash==='favorites'?hash:'catalog'
  el('heading').textContent=filter==='favorites'?'Обране':'Наше меню'
  el('liked').setAttribute('aria-pressed',filter==='favorites')
  const tabs=Object.entries(groups).map(([id,text])=>{
    const b=button(text,()=>{
      el('query').value=''
      history.replaceState(null,'','#'+id)
      if(filter==='favorites'||query)render()
      jumpCategory(id,true)
    })
    b.dataset.category=id
    b.setAttribute('aria-pressed',filter===id)
    return b
  })
  el('filters').replaceChildren(...tabs)
  const query=el('query').value.trim().toLowerCase()
  const items=variants.filter((v,i)=>variants.findIndex(x=>x.product===v.product)===i)
    .filter(v=>filter==='favorites'?favorites.has(v.product):filter==='catalog'||filter===v.category)
    .filter(v=>(v.title+' '+v.description).toLowerCase().includes(query))
  const grid=el('grid')
  if(filter==='catalog'){
    const blocks=[]
    for(const [category,label] of Object.entries(groups)){
      if(category==='catalog')continue
      const matching=items.filter(v=>v.category===category)
      if(!matching.length)continue
      const heading=document.createElement('h3')
      heading.className='categoryTitle'
      heading.dataset.section=category
      heading.textContent=label
      blocks.push(heading,...matching.map(card))
    }
    grid.replaceChildren(...blocks)
  }else grid.replaceChildren(...items.map(card))
  requestAnimationFrame(syncCategory)
  if(!items.length)el('grid').textContent=filter==='favorites'?'Натисніть сердечко на фото, щоб зберегти товар.':'Нічого не знайдено. Спробуйте іншу назву.'
}
function navigate(){
  el('query').value=''
  render()
  document.querySelector('header').classList.remove('expanded')
  el('toggle').setAttribute('aria-expanded',false)
  const target=location.hash.slice(1)
  if(target==='home'||!target)window.scrollTo(0,0)
  else if(Object.hasOwn(groups,target))jumpCategory(target,false)
  else (el(target)||el('catalog')).scrollIntoView()
}
function jumpCategory(id,animate){
  const target=document.querySelector('[data-section="'+id+'"]')||el('catalog')
  target.scrollIntoView({block:'start',behavior:animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'instant'})
  requestAnimationFrame(syncCategory)
}
function syncCategory(){
  const bar=el('filters')
  if(!bar||location.hash==='#favorites')return
  const edge=document.querySelector('header').getBoundingClientRect().bottom+bar.offsetHeight+18
  let active='catalog'
  for(const title of el('grid').querySelectorAll('.categoryTitle')){
    if(title.getBoundingClientRect().top>edge)break
    active=title.dataset.section
  }
  for(const tab of bar.children){
    const on=tab.dataset.category===active
    if(tab.getAttribute('aria-pressed')===String(on))continue
    tab.setAttribute('aria-pressed',on)
    if(on){
      const box=tab.getBoundingClientRect(),bounds=bar.getBoundingClientRect()
      if(box.left<bounds.left+3||box.right>bounds.right-3||active==='catalog')
        bar.scrollTo({left:active==='catalog'?0:bar.scrollLeft+box.left-bounds.left-(bounds.width-box.width)/2,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
    }
  }
}
if(!productPage&&!promotionsPage){
let queued=false
function queueSync(){if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;syncCategory()})}}
window.addEventListener('scroll',queueSync,{passive:true})
el('pageScroll').addEventListener('scroll',queueSync,{passive:true})
const measure=()=>{
  el('catalog').style.setProperty('--head',document.querySelector('header').offsetHeight+'px')
  el('catalog').style.setProperty('--tabs',el('filters').offsetHeight+'px')
  queueSync()
}
const observer=new ResizeObserver(measure)
observer.observe(document.querySelector('header'))
observer.observe(el('filters'))
measure()
el('liked').onclick=()=>{location.hash='favorites';navigate()}
el('query').oninput=render
}else el('liked').onclick=()=>location.assign('./#favorites')
el('toggle').onclick=()=>el('toggle').setAttribute('aria-expanded',document.querySelector('header').classList.toggle('expanded'))
if(!productPage&&!promotionsPage){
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
}
async function init(){
  variants=(await api('products/crayfish')).variants
  save(lines.filter(x=>variant(x.variantId)))
  el('last').hidden=!store.demoLastMemberOrder
  render()
}
init().then(()=>{
 const params=new URLSearchParams(location.search)
 const panel=params.get('panel')
 if(panel==='cart'||panel==='last'){
   params.delete('panel')
   history.replaceState(null,'',location.pathname+(params.size?'?'+params:'')+location.hash)
   if(panel==='last'&&sessionStorage.demoMember==='yes'&&store.demoLastMemberOrder)lastOrder(store.demoLastMemberOrder)
   else cart()
 }
 if(productPage){
   const v=variants.find(x=>x.product===(new URLSearchParams(location.search).get('item')==='live'?'live-medium':new URLSearchParams(location.search).get('item')))
   if(v){
     inspect(v)
     window.addEventListener('popstate',event=>{
       const item=new URLSearchParams(location.search).get('item')
       const target=variants.find(x=>x.product===(item==='live'?'live-medium':item))
       if(!target)return
       if(event.state?.choice)store.choice=JSON.stringify(event.state.choice)
       inspect(target)
       if(event.state?.y!=null)requestAnimationFrame(()=>{
         el('pageScroll').scrollTop=event.state.y
         window.scrollTo(0,event.state.winY||0)
       })
     })
   }
   else el('product').innerHTML='<h1>Товар не знайдено</h1><a href="./#catalog">← Повернутися до меню</a>'
 }else if(!promotionsPage&&location.hash)navigate()
})
window.addEventListener('pageshow',event=>{if(event.persisted){
 lines=JSON.parse(store.cart||'[]');el('badge').textContent=lines.length

 favorites.clear();JSON.parse(store.favorites||'[]').forEach(id=>favorites.add(id));render()
}})
