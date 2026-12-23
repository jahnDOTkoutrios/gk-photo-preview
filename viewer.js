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
  let fallback
  try{fallback=localStorage.getItem('gk-edition')}catch{}
  edition=editions.find(e=>e.id===(design||fallback)) || editions[0]
  project=projects.find(p=>p.id===slug)||projects[0]
  const n=project.images.findIndex(img=>img.id===key)
  position=n<0 ? Math.max(0,byCover(project)) : n
}
function setURL(push=false) {
  const path='#'+[edition.id,project.id,current().id].join('/')
  if($('.draft-badge'))$('.draft-badge').hash=project.id
  if(location.hash!==path){
    try{history[push?'pushState':'replaceState'](null,'',path)}
    catch{location.hash=path}
  }
  document.title=project.title+' · George Koutrios'
}
function announce() {
  const pair = edition.layout==='pairs'&&!large.open
  const start=position-position%2
  $('#title').textContent=project.title
  $('#count').textContent=(pair ? (start+1)+'–'+Math.min(start+2,project.images.length):String(position+1))+' / '+project.images.length
  $('#announce').textContent=project.title+' · '+$('#count').textContent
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
  if(edition.layout==='sequence'&&!expanded&&i!==position) image.loading='lazy'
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
function sequence() {
  const run=make('section','sequence')
  project.images.forEach((_,i)=>run.append(plate(i)))
  const next=projects[wrap(projects.indexOf(project)+1,projects.length)]
  run.append(button('next-project link',next.title,()=>select(next,0,1,true),true))
  stage.replaceChildren(run)
  stage.scrollTop=0
  const node=run.children[position]
  if(position)node.scrollIntoView({block:'center',behavior:'instant'})
  transition(run,[{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'none'}])
}
// Measure on the scrolling container so wide and tall windows use the same centre.
stage.addEventListener('scroll',()=>{
  if(edition.layout!=='sequence'||scrollFrame)return
  scrollFrame=requestAnimationFrame(()=>{
    scrollFrame=0
    if(large.open||sheet.open||picker.open||edition.layout!=='sequence')return
    const mid=stage.getBoundingClientRect().top+stage.clientHeight/2
    let nearest=position,best=Infinity
    for(const el of stage.querySelectorAll('.sequence .plate')){
      const rect=el.getBoundingClientRect()
      const distance=Math.abs(rect.top+rect.height/2-mid)
      if(distance<best){best=distance;nearest=Number(el.dataset.index)}
    }
    if(nearest!==position){position=nearest;announce();setURL()}
  })
},{passive:true})
function render(direction=0,rebuild=false) {
  if(scrollFrame){cancelAnimationFrame(scrollFrame);scrollFrame=0}
  site.dataset.navigation=edition.navigation
  site.dataset.layout=edition.layout
  if(rebuild||previous!==project)navigation()
  if(edition.layout==='sequence')sequence()
  else if(edition.layout==='salon'){
    const shown=stage.querySelector('.salon')
    if(!shown||previous!==project||rebuild)salon()
    else shown.children[position].scrollIntoView({block:'nearest',behavior:reduce.matches?'instant':'smooth'})
  }
  else{
    if(stage.querySelector('.sequence,.salon'))stage.replaceChildren()
    stage.scrollTop=0
    exchange(stage,frame(),direction)
  }
  announce()
  previous=project
  if(!['sequence','salon','reel'].includes(edition.layout)&&!navigator.connection?.saveData) {
    for(const i of [-1,1])picture(adjacent(i))
  }
}
function select(p,n,dir=0,push=false) {
  const old=position, changed=p!==project
  project=p;position=wrap(n,p.images.length)
  setURL(push||changed)
  if(large.open){
    exchange(wall,frame(true),dir)
    announce()
  }else if(!changed&&edition.layout==='sequence'&&stage.querySelector('.sequence')&&!push){
    stage.querySelector('[data-index="'+position+'"]')?.scrollIntoView({block:'center',behavior:reduce.matches?'instant':'smooth'})
    announce()
  }else if(changed||old!==position||push)render(dir||Math.sign(position-old),changed)
}
function step(direction) {
  let n=position+direction
  if(edition.layout==='pairs'&&!large.open)n=position-position%2+2*direction
  if(n<0||n>=project.images.length){
    const next=projects[wrap(projects.indexOf(project)+direction,projects.length)]
    select(next,n<0?next.images.length-1:0,direction,true)
  }else select(project,n,direction)
}
function openLarge(i) {
  position=i;setURL()
  wall.replaceChildren(frame(true));openDialog(large)
}
function closeLarge(){
  if(!large.open)return
  closeDialog(large,()=>{
    wall.replaceChildren()
    render(0,previous!==project)
  })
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
    projects.forEach((p,i)=>{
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
  if(large.open){large.close();wall.replaceChildren();render()}
  if(sheet.open)sheet.close()
  const versions=$('#versions')
  versions.replaceChildren()
  editions.forEach(ed=>{
    const b=button('edition',ed.id+' '+ed.name,()=>{
      const same=edition===ed
      edition=ed
      try{localStorage.setItem('gk-edition',ed.id)}catch{}
      if(!same){setURL(true);render(0,true)}
      closeDialog(picker)
    })
    b.setAttribute('aria-current',String(ed===edition))
    const mini=make('span','mini '+({pairs:'pair',sequence:'flow',reel:'track',salon:'prints',cover:'bleed'}[ed.layout]||''))
    const start=position-position%2
    const previews={
      single:[current()],pairs:project.images.slice(start,start+2),
      sequence:[current(),adjacent(1)],reel:[adjacent(-1),current(),adjacent(1)],
      salon:Array.from({length:4},(_,i)=>project.images[wrap(position+i,project.images.length)]),
      cover:[current()]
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
$('#home').onclick=()=>select(projects[0],Math.max(0,byCover(projects[0])),0,true)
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
