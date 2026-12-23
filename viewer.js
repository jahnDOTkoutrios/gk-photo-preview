(() => {
'use strict'
const $ = selector => document.querySelector(selector)
const projects = window.GK.projects, editions = window.editions
const site = $('#site'), stage = $('#stage'), strip = $('#strip'), sheet = $('#sheet'), panel = $('#panel')
const large = $('#large'), wall = $('#wall'), picker = $('#designs'), reduce = matchMedia('(prefers-reduced-motion: reduce)')
// Read an editor draft only for an explicit preview in the same browser.
if(new URLSearchParams(location.search).has('draft')){
  const status=make('a','draft-badge','Zurück zum Entwurf')
  status.href=$('#open-studio').getAttribute('href')
  try{
    const editorPath=new URL(status.href,location.href).pathname
    const saved=JSON.parse(localStorage.getItem('gk.studio.1:'+editorPath))
    const clean=Object.fromEntries(projects.map(p=>[p.id,{title:p.title,cover:p.cover||p.images[0].id,order:p.images.map(im=>im.id)}]))
    if(saved&&JSON.stringify(saved.base)===JSON.stringify(clean)){
      const all=projects.map(p=>{
        const item=saved.draft[p.id]
        const order=item.order.map(id=>p.images.find(im=>im.id===id))
        if(!item.title.trim()||order.some(im=>!im)||order.length!==p.images.length||
           new Set(order).size!==p.images.length||!item.order.includes(item.cover))throw Error('Invalid draft')
        return {...p,title:item.title,cover:item.cover,images:order}
      })
      projects.splice(0,projects.length,...all)
    }else if(saved)status.textContent='Entwurf veraltet'
  }catch{status.textContent='Entwurf nicht verfügbar'}
  document.body.append(status)
}
const byCover = project => project.images.findIndex(img => img.id === project.cover)
let project, position, edition, previous, gesture, navigating = 0, scrollFrame
let ignoreClick = 0
const current = () => project.images[position]
const label = (photo,n) => photo.alt || project.title + ', ' + (n+1) + ' / ' + project.images.length
const wrap = (i,size) => (i % size + size) % size
const sibling = direction => projects[wrap(projects.indexOf(project)+direction,projects.length)]
const spreads = () => edition.navigation==='folio'
const scrolling = () => spreads() || edition.layout==='sequence'
const coverIndex = p => Math.max(0,byCover(p))
let overview=false, reveal, lastScrollTop=0, openedFrom
const bookmarks=new Map()
if('scrollRestoration' in history)history.scrollRestoration='manual'
function adjacent(direction) {
  const n=position+direction
  if(n<0)return sibling(-1).images.at(-1)
  if(n>=project.images.length)return sibling(1).images[0]
  return project.images[n]
}
function make(tag,cls,text) {
  const element = document.createElement(tag)
  if(cls) element.className = cls
  if(text !== undefined) element.textContent = text
  return element
}
function button(cls, name, action, visible=false) {
  const b = make('button', cls, visible ? name : undefined)
  b.setAttribute('aria-label',name)
  b.onclick = action
  return b
}
function picture(photo, alt='', small=false) {
  const image = new Image()
  image.width = photo.width
  image.height = photo.height
  image.alt = alt
  image.draggable = false
  image.src = (small && photo.thumb) || photo.src
  return image
}
function transition(el, frames, ms=450) {
  if(!reduce.matches && el.animate) return el.animate(frames,{duration:ms,easing:'cubic-bezier(.22,.7,.2,1)'})
}
function openDialog(d) {
  if(!d.open) d.showModal()
  if(spreads()&&d===sheet){
    transition(d,[{opacity:0},{opacity:1}],375)
    return
  }
  transition(d,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],320)
}
function closeDialog(d,done) {
  if(!d.open) return done?.()
  const a=transition(d,[{opacity:1},{opacity:0}],175)
  const finish=()=>{d.close();done?.()}
  if(a) a.onfinish=finish
  else finish()
}
function stateFromURL() {
  const [design,slug,key] = location.hash.slice(1).split('/')
  edition=editions.find(e=>e.id===design) || editions.find(e=>e.id==='07')
  overview=spreads()&&!projects.some(p=>p.id===slug)
  project=projects.find(p=>p.id===slug)||(overview&&stage.querySelector('.story')&&project)||projects[0]
  const n=project.images.findIndex(img=>img.id===key)
  position=n<0 ? Math.max(0,byCover(project)) : n
}
function setURL(push=false) {
  const path=overview?'#'+edition.id:'#'+[edition.id,project.id,current().id].join('/')
  if($('.draft-badge'))$('.draft-badge').hash=project.id
  if(location.hash!==path){
    try{history[push?'pushState':'replaceState'](null,'',path)}
    catch{location.hash=path}
  }
  document.title=overview?'George Koutrios':project.title+' · George Koutrios'
}
function announce() {
  const pair = edition.layout==='pairs'&&!large.open
  const start=position-position%2
  $('#title').textContent=project.title
  $('#count').textContent=(pair ? (start+1)+'–'+Math.min(start+2,project.images.length):String(position+1))+' / '+project.images.length
  $('#announce').textContent=overview?'Projects':project.title+' · '+$('#count').textContent
  $('#series span').textContent=project.title
  $('#series small').textContent=$('#count').textContent
  stage.querySelectorAll('.rail button').forEach((item,i)=>{
    item.setAttribute('aria-current',String(overview?item.dataset.slug===project.id:i===position))
  })
  strip.style.setProperty('--active',position)
  strip.style.setProperty('--total',project.images.length)
  stage.querySelectorAll('.salon .plate').forEach(el=>el.setAttribute('aria-current',String(Number(el.dataset.index)===position)))
  strip.querySelectorAll('.thumb,.tick').forEach((thumb,i)=>{
    thumb.setAttribute('aria-current',String(i===position))
    if(i===position && strip.scrollWidth>strip.clientWidth){
      strip.scrollTo({left:thumb.offsetLeft-(strip.clientWidth-thumb.clientWidth)/2,behavior:reduce.matches?'instant':'smooth'})
    }
  })
}
function navigation() {
  strip.replaceChildren()
  if(edition.navigation==='strip'){
    project.images.forEach((photo,i)=>{
      const b=button('thumb',label(photo,i),()=>select(project,i))
      b.append(picture(photo,'',true))
      strip.append(b)
    })
  }else if(edition.navigation==='text'){
    strip.append(button('link','Previous',()=>step(-1),true),button('link','Next',()=>step(1),true))
  }else if(edition.navigation==='projects'){
    for(const direction of [-1,1]){
      const p=sibling(direction)
      strip.append(button('link',direction<0?'Previous project':'Next project',()=>select(p,Math.max(0,byCover(p)),direction,true),true))
    }
  }else if(['ticks','line'].includes(edition.navigation)){
    project.images.forEach((photo,i)=>{
      const b=button('tick',label(photo,i),()=>select(project,i))
      b.title=(i+1)+' / '+project.images.length
      strip.append(b)
    })
  }
}
function plate(i,expanded=false) {
  const photo=project.images[i]
  const el=make('figure','plate')
  el.dataset.index=i
  el.tabIndex=0
  el.setAttribute('role','button')
  el.setAttribute('aria-label',expanded?'Close enlarged view':'Enlarge '+label(photo,i))
  const image=picture(photo,label(photo,i))
  el.style.setProperty('--ratio',photo.width/photo.height)
  if(scrolling()&&!expanded&&i!==position) image.loading='lazy'
  el.append(image)
  if(photo.caption&&!expanded) el.append(make('figcaption','',photo.caption))
  el.onclick=()=>expanded?closeLarge():openLarge(i)
  el.onkeydown=e=>{
    if(['Enter',' '].includes(e.key)){e.preventDefault();el.click()}
  }
  return el
}
function reel() {
  const el=make('div','frame reel')
  const lead=make('div','reel-lead')
  lead.style.setProperty('--ratio',current().width/current().height)
  lead.append(plate(position))
  for(const dir of [-1,1]){
    const photo=adjacent(dir)
    const b=button('reel-side '+(dir===-1?'before':'after'),dir<0?'Previous photograph':'Next photograph',()=>step(dir))
    b.style.setProperty('--side',photo.width/photo.height)
    b.append(picture(photo))
    lead.append(b)
  }
  el.append(lead)
  return el
}
function changeReel(old,fresh,direction){
  const rects=new Map([...old.querySelectorAll('img')].map(img=>[img.src,img.getBoundingClientRect()]))
  old.remove()
  for(const img of fresh.querySelectorAll('img')){
    const from=rects.get(img.src),to=img.getBoundingClientRect()
    if(!from||!to.width||!to.height){
      transition(img,[{opacity:0,transform:'translateX('+(direction*20)+'vw)'},{opacity:1,transform:'none'}],620)
      continue
    }
    const dx=from.left+from.width/2-to.left-to.width/2
    const dy=from.top+from.height/2-to.top-to.height/2
    const transform='translate('+dx+'px,'+dy+'px) scale('+from.width/to.width+')'
    transition(img,[{transform},{transform:'none'}],660)
  }
}
function salon() {
  const el=make('section','salon')
  el.dataset.size=project.images.length
  project.images.forEach((photo,i)=>{
    const print=plate(i)
    print.style.setProperty('--aspect',photo.width/photo.height)
    print.onmouseenter=print.onfocus=()=>{
      if(!large.open&&!sheet.open&&!picker.open)
        $('#count').textContent=(i+1)+' / '+project.images.length
    }
    print.onmouseleave=print.onblur=()=>announce()
    el.append(print)
  })
  stage.replaceChildren(el)
  stage.scrollTop=0
  if(position)el.children[position].scrollIntoView({block:'nearest',behavior:'instant'})
  if(!reduce.matches) [...el.children].forEach((item,i)=>item.animate?.(
    [{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'translateY(0)'}],
    {duration:560,delay:Math.min(240,35*i),fill:'backwards',easing:'cubic-bezier(.22,.7,.2,1)'}))
}
function frame(expanded=false) {
  if(!expanded&&edition.layout==='reel')return reel()
  const pair=edition.layout==='pairs'&&!expanded
  const cover=edition.layout==='cover'&&!expanded
  const el=make('div','frame '+(expanded?'wall-frame':pair?'pairs':cover?'full-cover':'single'))
  if(cover){
    el.classList.toggle('upright',current().height>current().width)
    el.dataset.photo=current().id
  }
  const start=pair?position-position%2:position
  if(pair&&start%4===2) el.classList.add('reverse')
  el.append(plate(start,expanded))
  if(pair&&start+1<project.images.length) el.append(plate(start+1))
  el.append(button('edge prev','Previous '+(pair?'pair':'photograph'),()=>step(-1)),
    button('edge next','Next '+(pair?'pair':'photograph'),()=>step(1)))
  return el
}
function exchange(container,fresh,direction) {
  const old=container.lastElementChild
  const ticket=++navigating
  const enter=()=>{
    if(ticket!==navigating||!fresh.isConnected)return
    fresh.style.visibility=''
    if(old?.classList.contains('reel')&&fresh.classList.contains('reel')&&direction){
      changeReel(old,fresh,direction)
      return
    }
    if(fresh.classList.contains('full-cover')&&old?.classList.contains('full-cover')){
      const wipe=transition(fresh,[{clipPath:direction<0?'inset(0 0 0 100%)':'inset(0 100% 0 0)'},{clipPath:'inset(0 0 0 0)'}],670)
      if(wipe)wipe.onfinish=()=>old.remove()
      else old.remove()
      return
    }
    const motion=direction*16
    if(old){
      old.inert=true
      const leave=transition(old,[{opacity:1},{opacity:0,transform:'translate3d('+(-motion)+'px,0,0)'}],300)
      if(leave) leave.onfinish=()=>old.remove()
      else old.remove()
    }
    transition(fresh,[{opacity:0,transform:'translate3d('+motion+'px,0,0)'},{opacity:1,transform:'none'}],old?420:550)
  }
  if(old){
    for(const child of [...container.children])if(child!==old)child.remove()
    old.style.visibility=''
    old.inert=true
    fresh.style.visibility='hidden'
  }
  container.append(fresh)
  const incoming=[...fresh.querySelectorAll('img')].filter(im=>!im.complete&&im.decode)
  if(old&&incoming.length)Promise.allSettled(incoming.map(im=>im.decode())).then(enter)
  else enter()
}
// These layouts share the catalogue. Only the order of the opening spreads changes.
function folioOrder(){
  if(edition.layout!=='folio')return projects
  const ids=['chaserrugg-2025','paris-2025','lissabon-2022','nyc-2','museum','amden','etzel_hirzel-winter-2023','hamburg']
  const ordered=ids.map(id=>projects.find(p=>p.id===id)).filter(Boolean)
  return ordered.concat(projects.filter(p=>!ordered.includes(p)))
}
function center(node, smooth=false){
  if(!node)return
  const bounds=node.getBoundingClientRect()
  const top=stage.scrollTop+bounds.top-stage.getBoundingClientRect().top+(bounds.height-stage.clientHeight)/2
  if(smooth&&!reduce.matches)stage.scrollTo({top,behavior:'smooth'})
  else stage.scrollTop=top
}
function remember(){
  if(!stage.querySelector('.overview'))return
  bookmarks.set(site.dataset.layout,{y:stage.scrollTop,width:stage.clientWidth,height:stage.clientHeight})
}
function returnHome(){
  if(!spreads())return
  if(overview){
    stage.scrollTo({top:0,behavior:reduce.matches?'instant':'smooth'})
    return
  }
  overview=true
  position=coverIndex(project)
  setURL(true)
  render(0,true)
}
function workLink(p, index){
  const photo=p.images[coverIndex(p)]
  const link=make('a','work')
  link.href='#'+[edition.id,p.id,photo.id].join('/')
  link.dataset.slug=p.id
  link.setAttribute('aria-label',p.title)
  link.style.setProperty('--ratio',photo.width/photo.height)
  if(photo.height>photo.width)link.classList.add('portrait')
  const image=picture(photo,photo.alt||p.title)
  if(index>=4)image.loading='lazy'
  if(index===0)image.fetchPriority='high'
  const caption=make('span','work-caption',p.title)
  caption.append(make('i','arrow'))
  link.append(image,caption)
  link.onclick=e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||e.button)return
    e.preventDefault()
    select(p,coverIndex(p),1,true)
  }
  return link
}
// Move the same photograph between the two compositions without a mask or a crop.
function carry(source,target){
  if(!source||!target||source.src!==target.src||reduce.matches)return false
  const a=source.rect, b=target.getBoundingClientRect()
  if(!a.width||!b.width||a.bottom<0||a.top>innerHeight||b.bottom<0||b.top>innerHeight)return false
  const offset='translate3d('+(a.left-b.left)+'px,'+(a.top-b.top)+'px,0) scale('+(a.width/b.width)+')'
  const holder=target.parentElement
  holder.style.zIndex='3'
  const animation=target.animate?.([{transformOrigin:'0 0',transform:offset},{transformOrigin:'0 0',transform:'none'}],
    {duration:770,easing:'cubic-bezier(.65,0,.13,1)'})
  if(animation)animation.onfinish=animation.oncancel=()=>holder.style.zIndex=''
  return !!animation
}
function capture(image){
  if(image&&image.complete&&image.naturalWidth)return {rect:image.getBoundingClientRect(),src:image.src}
}
// Briefly hold the departing prints in place while the chosen print travels.
// These are presentation-only copies, never focus targets.
function fadeNeighbours(last,origin){
  if(reduce.matches||!last||sheet.open||picker.open||!last.animate)return
  for(const photo of last.querySelectorAll('.work img,.plate img,.next-work img')){
    if(photo===origin||!photo.naturalWidth)continue
    const r=photo.getBoundingClientRect()
    if(!r.width||r.bottom<0||r.top>innerHeight)continue
    const copy=photo.cloneNode(false)
    copy.alt=''
    copy.setAttribute('aria-hidden','true')
    Object.assign(copy.style,{position:'fixed',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',pointerEvents:'none'})
    document.body.append(copy)
    const fade=transition(copy,[{opacity:1},{opacity:0}],265)
    fade.onfinish=fade.oncancel=()=>copy.remove()
  }
}
function enterPage(container,source,target){
  const moving=carry(source,target)
  if(reduce.matches)return
  const appear=(el,delay=0)=>{
    el.animate?.([{opacity:0,translate:'0 28px'},{opacity:1,translate:'0 0'}],
      {duration:730,delay,fill:'backwards',easing:'cubic-bezier(.19,.73,.19,1)'})
  }
  if('IntersectionObserver' in window){
    reveal=new IntersectionObserver(entries=>{
      for(const e of entries)if(e.isIntersecting){
        reveal.unobserve(e.target)
        appear(e.target)
      }
    },{root:stage,rootMargin:'0px 0px 2% 0px'})
  }
  let seen=0
  for(const el of container.querySelectorAll('.work,.plate,.continue')){
    const r=el.getBoundingClientRect()
    if(moving&&el===target.parentElement){
      const caption=el.querySelector('.work-caption')
      if(caption)appear(caption,350)
    }else if(r.top>=innerHeight||r.bottom<=0)reveal?.observe(el)
    else appear(el,(moving?260:0)+Math.min(4,seen++)*65)
  }
}
function rail(items){
  const list=make('div','rail')
  list.setAttribute('role','group')
  list.setAttribute('aria-label',overview?'Projects':'Photographs in this project')
  items.forEach((entry,i)=>{
    const b=button('',overview?entry.title:label(entry,i),()=>{
      if(overview)center(stage.querySelector('.work[data-slug="'+entry.id+'"]'),true)
      else select(project,i)
    },overview)
    if(overview)b.dataset.slug=entry.id
    else b.append(picture(entry,'',true))
    list.append(b)
  })
  return list
}
function overviewPage(){
  const order=folioOrder()
  const list=make('section','overview')
  order.forEach((p,i)=>list.append(workLink(p,i)))
  if(edition.layout==='stream'){
    list.style.setProperty('--first-ratio',list.firstElementChild.style.getPropertyValue('--ratio'))
    list.append(rail(order))
  }
  return list
}
function storyPage(){
  const run=make('section','story')
  run.setAttribute('aria-label',project.title)
  project.images.forEach((photo,i)=>{
    const print=plate(i)
    if(photo.height>photo.width)print.classList.add('portrait')
    if(edition.layout==='contact'){
      const no=make('span','print-no',String(i+1).padStart(2,'0'))
      print.append(no)
    }
    run.append(print)
  })
  if(edition.layout==='stream'){
    run.style.setProperty('--first-ratio',run.firstElementChild.style.getPropertyValue('--ratio'))
    run.append(rail(project.images))
  }
  const order=folioOrder(), p=order[(order.indexOf(project)+1)%order.length]
  const end=make('div','continue')
  const link=workLink(p,5)
  link.className='next-work'
  link.setAttribute('aria-label','Next project, '+p.title)
  link.querySelector('.work-caption').prepend(make('small','','Next project'))
  end.append(button('link','All projects',returnHome,true),link)
  run.append(end)
  return run
}
function spread(){
  const last=stage.firstElementChild
  const origin=last?.matches('.overview')?last.querySelector('.work[data-slug="'+project.id+'"] img'):
    last?.querySelector('.next-work[data-slug="'+project.id+'"] img')||last?.querySelector('.plate[data-index="'+coverIndex(project)+'"] img')
  const preview=sheet.open&&sheet.querySelector('.listing .project.active .cover img')
  const source=capture(preview)||capture(origin)
  if(last?.matches('.overview,.story'))fadeNeighbours(last,origin)
  const page=overview?overviewPage():storyPage()
  stage.replaceChildren(page)
  stage.scrollTop=0
  const selected=overview?page.querySelector('.work[data-slug="'+project.id+'"]'):page.querySelector('.plate[data-index="'+position+'"]')
  if(overview){
    const mark=bookmarks.get(edition.layout)
    if(mark&&mark.width===stage.clientWidth&&mark.height===stage.clientHeight)stage.scrollTop=mark.y
    else if(last?.matches('.story')||edition.layout==='stream')center(selected)
    if(edition.layout==='stream'&&stage.scrollTop===0)project=projects[0]
    if(last?.matches('.story'))selected?.focus({preventScroll:true})
  }else{
    if(position||edition.layout==='stream')center(selected)
    if(last)stage.focus({preventScroll:true})
  }
  enterPage(page,source,selected?.querySelector('img'))
  lastScrollTop=stage.scrollTop
  site.classList.toggle('away',overview&&stage.scrollTop>70&&autoHide())
}
function sequence() {
  const run=make('section','sequence')
  project.images.forEach((_,i)=>run.append(plate(i)))
  const next=projects[wrap(projects.indexOf(project)+1,projects.length)]
  run.append(button('next-project link',next.title,()=>select(next,0,1,true),true))
  stage.replaceChildren(run)
  stage.scrollTop=0
  const node=run.children[position]
  if(position)center(node)
  transition(run,[{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'none'}])
}
const autoHide=()=>edition.layout!=='stream'||innerWidth<=700
// Keep native momentum. Each frame has its intrinsic ratio before the image arrives.
function readScroll(){
  scrollFrame=0
  if(large.open||sheet.open||picker.open||!scrolling())return
  const delta=stage.scrollTop-lastScrollTop
  if(Math.abs(delta)>5||stage.scrollTop<24){
    site.classList.toggle('away',stage.scrollTop>70&&delta>0&&autoHide())
    lastScrollTop=stage.scrollTop
  }
  // A contact sheet has no single current frame until a picture is chosen.
  if(edition.layout==='contact')return
  const mid=stage.getBoundingClientRect().top+stage.clientHeight/2
  let nearest,best=Infinity
  for(const el of stage.querySelectorAll(overview?'.work':'.plate')){
    const rect=el.getBoundingClientRect()
    const distance=stage.scrollTop<8?0:Math.abs(rect.top+rect.height/2-mid)
    if(distance<best){best=distance;nearest=el}
  }
  if(!nearest)return
  if(overview){
    const p=projects.find(p=>p.id===nearest.dataset.slug)
    if(p&&p!==project){project=p;position=coverIndex(p);announce()}
  }else{
    const index=Number(nearest.dataset.index)
    if(index!==position){position=index;announce();setURL()}
  }
}
stage.addEventListener('scroll',()=>{
  if(scrolling()&&!scrollFrame)scrollFrame=requestAnimationFrame(readScroll)
},{passive:true})
stage.addEventListener('pointermove',e=>{
  if(scrolling()&&e.pointerType==='mouse'&&e.clientY<45)site.classList.remove('away')
},{passive:true})
function render(direction=0,rebuild=false) {
  if(scrollFrame){cancelAnimationFrame(scrollFrame);scrollFrame=0}
  remember()
  reveal?.disconnect()
  site.dataset.page=overview?'overview':'project'
  site.classList.remove('away')
  stage.setAttribute('aria-label',overview?'Projects':'Photographs')
  site.dataset.navigation=edition.navigation
  site.dataset.layout=edition.layout
  if(rebuild||previous!==project)navigation()
  if(spreads())spread()
  else if(edition.layout==='sequence')sequence()
  else if(edition.layout==='salon'){
    const shown=stage.querySelector('.salon')
    if(!shown||previous!==project||rebuild)salon()
    else shown.children[position].scrollIntoView({block:'nearest',behavior:reduce.matches?'instant':'smooth'})
  }
  else{
    if(stage.querySelector('.sequence,.salon,.overview,.story'))stage.replaceChildren()
    stage.scrollTop=0
    exchange(stage,frame(),direction)
  }
  announce()
  previous=project
  lastScrollTop=stage.scrollTop
  if(!spreads()&&!['sequence','salon','reel'].includes(edition.layout)&&!navigator.connection?.saveData) {
    for(const i of [-1,1])picture(adjacent(i))
  }
}
function select(p,n,dir=0,push=false) {
  const old=position, changed=p!==project
  overview=false
  project=p;position=wrap(n,p.images.length)
  setURL(push||changed)
  if(large.open){
    exchange(wall,frame(true),dir)
    announce()
  }else if(!changed&&scrolling()&&stage.querySelector('.sequence,.story')&&!push){
    center(stage.querySelector('.plate[data-index="'+position+'"]'),true)
    announce()
  }else if(changed||old!==position||push)render(dir||Math.sign(position-old),changed)
}
function step(direction) {
  if(overview){
    const order=folioOrder()
    const p=order[wrap(order.indexOf(project)+direction,order.length)]
    center(stage.querySelector('.work[data-slug="'+p.id+'"]'),true)
    return
  }
  let n=position+direction
  if(edition.layout==='pairs'&&!large.open)n=position-position%2+2*direction
  if(n<0||n>=project.images.length){
    const order=spreads()?folioOrder():projects
    const next=order[wrap(order.indexOf(project)+direction,order.length)]
    select(next,n<0?next.images.length-1:0,direction,true)
  }else select(project,n,direction)
}
function openLarge(i) {
  if(overview)return
  const source=spreads()?capture(stage.querySelector('.plate[data-index="'+i+'"] img')):null
  position=i;setURL();announce()
  openedFrom={project,i}
  wall.replaceChildren(frame(true))
  if(source){
    large.showModal()
    carry(source,wall.querySelector('img'))
    const original=stage.querySelector('.plate[data-index="'+i+'"] img')
    original.style.visibility='hidden'
    large.addEventListener('close',()=>original.style.visibility='',{once:true})
    transition(large,[{backgroundColor:'transparent'},{backgroundColor:'white'}],420)
  }else openDialog(large)
}
function closeLarge(){
  if(!large.open)return
  const same=scrolling()&&openedFrom?.project===project
  const source=spreads()?capture(wall.querySelector('.frame:last-child img')):null
  const restore=()=>{
    wall.replaceChildren()
    if(same){
      const node=stage.querySelector('.plate[data-index="'+position+'"]')
      if(openedFrom.i!==position)center(node)
      announce()
      if(source)carry(source,node.querySelector('img'))
    }else render(0,previous!==project)
  }
  if(source&&same){
    const original=stage.querySelector('.plate[data-index="'+openedFrom.i+'"] img')
    if(original)original.style.visibility=''
    large.close()
    restore()
  }
  else closeDialog(large,restore)
}
function showSheet(kind){
  const listing=edition.index==='list'
  $('#heading').textContent=kind==='index'?'Index':'George Koutrios'
  panel.replaceChildren()
  if(kind==='index'){
    const grid=make('div',listing?'listing':'project-grid')
    const highlight=el=>{
      grid.querySelector('.active')?.classList.remove('active')
      el.classList.add('active')
    }
    const order=spreads()?folioOrder():projects
    order.forEach((p,i)=>{
      const b=button('project',p.title,()=>{
        select(p,Math.max(0,byCover(p)),0,true)
        closeDialog(sheet)
      })
      const cover=make('span','cover')
      const photo=p.images[Math.max(0,byCover(p))]
      cover.append(picture(photo,'',!listing))
      const tag=make('span','label',p.title);tag.append(make('small','',p.images.length))
      b.append(cover,tag);grid.append(b)
      if(p===project)b.classList.add('active')
      if(listing){b.onmouseenter=b.onfocus=()=>highlight(b)}
      if(!reduce.matches&&!listing&&b.animate)b.animate([{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'none'}],{duration:500,delay:i*32,fill:'backwards',easing:'cubic-bezier(.22,.7,.2,1)'})
    })
    panel.append(grid)
    if(spreads()&&!reduce.matches){
      for(const [i,row] of [...grid.querySelectorAll('.label')].entries()){
        row.animate?.([{opacity:0,translate:'0 12px'},{opacity:1,translate:'0 0'}],
          {duration:510,delay:Math.min(i,9)*32,fill:'backwards',easing:'cubic-bezier(.2,.75,.2,1)'})
      }
    }
  }else{
    const text=make('p','bio','George Koutrios ist ein Fotograf aus Zürich, der die Stadt, die Natur und die Menschen gerne fotografiert.')
    text.lang='de'
    const contacts=make('div','contact')
    for(const [name,url] of [['Email','mailto:fashion@georgekoutrios.ch'],['Instagram','https://www.instagram.com/gk_fotografie_/'],['Impressum','https://georgekoutrios.photo/impressum/']]){
      const a=make('a','link',name);a.href=url;a.rel='noopener';a.target='_blank';contacts.append(a)
    }
    panel.append(text,contacts)
  }
  const foot=make('div','panel-foot')
  foot.append(button('link',kind==='index'?'Info':'Index',()=>showSheet(kind==='index'?'info':'index'),true),
    button('link','Designs',showPicker,true))
  panel.append(foot)
  if(!sheet.open)openDialog(sheet)
  sheet.scrollTop=0
}
function showPicker(){
  if(picker.open){closeDialog(picker);return}
  if(large.open){large.close();wall.replaceChildren();render(0,previous!==project)}
  if(sheet.open)sheet.close()
  const versions=$('#versions')
  versions.replaceChildren()
  editions.forEach(ed=>{
    const b=button('edition',ed.id+' '+ed.name,()=>{
      const same=edition===ed
      edition=ed
      if(!spreads())overview=false
      try{localStorage.setItem('gk-edition',ed.id)}catch{}
      if(!same){setURL(true);render(0,true)}
      closeDialog(picker)
    })
    b.setAttribute('aria-current',String(ed===edition))
    const mini=make('span','mini '+({pairs:'pair',sequence:'flow',reel:'track',salon:'prints',cover:'bleed',folio:'book',contact:'sheets',stream:'river'}[ed.layout]||''))
    const start=position-position%2
    const previews={
      single:[current()],pairs:project.images.slice(start,start+2),
      sequence:[current(),adjacent(1)],reel:[adjacent(-1),current(),adjacent(1)],
      salon:Array.from({length:4},(_,i)=>project.images[wrap(position+i,project.images.length)]),
      cover:[current()],folio:folioOrder().slice(0,2).map(p=>p.images[coverIndex(p)]),
      contact:projects.slice(0,8).map(p=>p.images[coverIndex(p)]),
      stream:[current(),adjacent(1)]
    }
    for(const photo of previews[ed.layout]||previews.single)mini.append(picture(photo,'',true))
    b.append(mini,make('b','',ed.id),document.createTextNode(ed.name))
    versions.append(b)
  })
  $('#share-view').hidden=!/^https?:$/.test(location.protocol)||!!$('.draft-badge')
  $('#share-view').textContent='Copy link'
  openDialog(picker)
  versions.querySelector('[aria-current=true]').focus()
}
$('#index').onclick=$('#title').onclick=()=>showSheet('index')
$('#info').onclick=()=>showSheet('info')
$('#back').onclick=$('#series').onclick=returnHome
$('#home').onclick=()=>spreads()?returnHome():select(projects[0],Math.max(0,byCover(projects[0])),0,true)
$('#expand').onclick=()=>openLarge(position)
$('.dismiss').onclick=closeLarge
$('#close-sheet').onclick=()=>closeDialog(sheet)
$('#close-designs').onclick=()=>closeDialog(picker)
$('#share-view').onclick=async e=>{
  const control=e.currentTarget
  try{
    await navigator.clipboard.writeText(location.href)
    control.textContent='Link copied'
  }catch{
    window.prompt('Link to this design and photograph',location.href)
  }
}
picker.onclick=e=>{if(e.target===picker){const r=picker.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog(picker)}}
for(const d of [sheet,picker,large])d.oncancel=e=>{e.preventDefault();if(d===large)closeLarge();else closeDialog(d)}
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.altKey||e.ctrlKey||e.target.closest?.('input,textarea,select,[contenteditable]'))return
  const key=e.key.toLowerCase()
  if(key==='d'&&!e.repeat){e.preventDefault();showPicker();return}
  if(picker.open){
    if(/^[1-9]$/.test(key))$('#versions').children[Number(key)-1]?.click()
    return
  }
  if(sheet.open)return
  if(key==='escape'&&!large.open&&spreads()&&!overview){e.preventDefault();returnHome();return}
  if(key==='f'&&!e.repeat){e.preventDefault();large.open?closeLarge():openLarge(position)}
  if(key==='i'&&!large.open&&!e.repeat)showSheet('index')
  if(['arrowleft','arrowright'].includes(key)){
    e.preventDefault()
    const direction=key==='arrowleft'?-1:1
    if(e.shiftKey)select(projects[wrap(projects.indexOf(project)+direction,projects.length)],0,direction,true)
    else step(direction)
  }
})
let lastScroll=0, accumulation=0, lastStep=0
stage.addEventListener('wheel',e=>{
  if(!['reel','cover'].includes(edition.layout)||large.open||sheet.open||picker.open||e.ctrlKey||e.metaKey)return
  const now=performance.now()
  let dist=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY
  if(!dist)return
  e.preventDefault()
  if(e.deltaMode)dist*=e.deltaMode===1?16:window.innerHeight
  const idle=now-lastScroll>160
  if(idle||Math.sign(dist)!==Math.sign(accumulation))accumulation=0
  lastScroll=now
  if(!idle&&lastStep&&now-lastStep<600)return
  accumulation+=dist
  if(Math.abs(accumulation)>44){
    lastStep=now
    step(Math.sign(accumulation))
    accumulation=0
  }
},{passive:false})
for(const surface of [stage,wall]){
  surface.addEventListener('pointerdown',e=>{
    if(e.isPrimary&&e.button===0)gesture={x:e.clientX,y:e.clientY,id:e.pointerId}
  })
  surface.addEventListener('pointerup',e=>{
    if(!gesture||e.pointerId!==gesture.id)return
    const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y
    gesture=null
    if(Math.abs(dx)>40&&Math.abs(dx)>1.4*Math.abs(dy)){ignoreClick=Date.now()+320;step(dx<0?1:-1)}
  })
  surface.addEventListener('pointercancel',()=>gesture=null)
  surface.addEventListener('click',e=>{if(Date.now()<ignoreClick){e.preventDefault();e.stopImmediatePropagation()}},true)
}
window.addEventListener('hashchange',()=>{
  for(const d of [picker,sheet,large])if(d.open)d.close()
  stateFromURL();render(0,true);setURL()
})
stateFromURL()
render(0,true)
setURL()
})()
