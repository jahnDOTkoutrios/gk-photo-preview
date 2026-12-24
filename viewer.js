(() => {
'use strict'
const $ = selector => document.querySelector(selector)
const catalog=window.GK.projects, editions=window.editions
let projects=catalog
const onHome=p=>!p.visibility||p.visibility==='home'
const indexed=()=>catalog.filter(p=>p.visibility!=='link')
const site = $('#site'), stage = $('#stage'), strip = $('#strip'), sheet = $('#sheet'), panel = $('#panel')
const large = $('#large'), wall = $('#wall'), picker = $('#designs'), reduce = matchMedia('(prefers-reduced-motion: reduce)')
// An entirely unlisted portfolio has no public cover or navigation target.
if(!catalog.length&&!new URLSearchParams(location.search).has('studio-preview')){
  site.removeAttribute('data-loading')
  site.classList.add('empty-portfolio')
  site.replaceChildren(make('h1','wordmark','george koutrios'),biography(),contactLinks())
  return
}
// Read an editor draft only for an explicit preview in the same browser.
if(new URLSearchParams(location.search).has('draft')){
  const status=make('a','draft-badge','Zurück zum Entwurf')
  status.href='studio/index.html'
  try{
    const editorPath=new URL(status.href,location.href).pathname
    const saved=JSON.parse(localStorage.getItem('gk.studio.1:'+editorPath))
    const clean=Object.fromEntries(projects.map(p=>[p.id,{title:p.title,cover:p.cover||p.images[0].id,order:p.images.map(im=>im.id)}]))
    const count=Object.keys(saved?.base||{}).length
    const prefix=Object.fromEntries(Object.entries(clean).slice(0,count))
    if(count&&JSON.stringify(saved.base)===JSON.stringify(prefix)&&Object.keys(saved.draft).length===count){
      const all=projects.map(p=>{
        const item=Object.hasOwn(prefix,p.id)?saved.draft[p.id]:clean[p.id]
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
let project, position, edition, previous, gesture, scrollFrame
let ignoreClick = 0
const current = () => project.images[position]
const label = (photo,n) => photo.alt || project.title + ', ' + (n+1) + ' / ' + project.images.length
const wrap = (i,size) => (i % size + size) % size
const sibling = direction => projects[wrap(projects.indexOf(project)+direction,projects.length)]
const spreads = () => edition.navigation==='folio'
const continuous=()=>!!edition.continuous
const inFlow=()=>continuous()&&!overview
const scrolling = () => spreads() || edition.layout==='sequence'
const coverIndex = p => Math.max(0,byCover(p))
let overview=false, reveal, lastScrollTop=0, openedFrom
// Safari retracts its toolbars when the document owns the pan gesture.
const phone=matchMedia('(max-width:700px), (pointer:coarse) and (max-height:510px)')
let scroller=stage
const viewHeight=()=>scroller===stage?stage.clientHeight:innerHeight
const viewTop=()=>scroller===stage?stage.getBoundingClientRect().top:0
function chooseScrollRoot(){
  const native=edition.layout==='atlas'&&phone.matches
  document.documentElement.classList.toggle('atlas-scroll',native)
  scroller=native?(document.scrollingElement||document.documentElement):stage
}
phone.addEventListener?.('change',()=>{
  if(edition?.layout!=='atlas')return
  const y=scroller.scrollTop
  chooseScrollRoot()
  reveal?.refreshBoundary?.()
  if(overview){
    scroller.scrollTop=y
    positionCovers()
  }else{
    measureFlow()
    alignPrint(printNode(position))
  }
  lastScrollTop=scroller.scrollTop
})
const bookmarks=new Map()
const chapterNodes=new Map()
const projectMap=new Map(projects.map(p=>[p.id,p]))
const printNode=(i,p=project)=>(inFlow()?chapterNodes.get(p.id):stage)?.querySelector('.plate[data-index="'+i+'"]')
// These listeners belong to the viewer only. Studio retains native editing.
for(const event of ['selectstart','dragstart']){
  document.addEventListener(event,e=>e.preventDefault(),true)
}
// Tab focus gets a custom marker. Pointer, shortcut and dialog focus stay quiet.
window.addEventListener('keydown',e=>{
  if(e.key==='Tab')document.documentElement.classList.add('tabbing')
},true)
window.addEventListener('pointerdown',()=>document.documentElement.classList.remove('tabbing'),true)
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
function picture(photo, alt='', small=false, lazy=false) {
  const image = new Image()
  image.width = photo.width
  image.height = photo.height
  image.alt = alt
  image.draggable = false
  if(lazy)image.loading='lazy'
  if(!small&&photo.thumb&&photo.thumb!==photo.src&&!photo.src.startsWith('data:')){
    const thumbWidth=photo.thumbWidth||Math.round(photo.width*Math.min(1,560/Math.max(photo.width,photo.height)))
    const sources=[]
    if(thumbWidth<photo.width)sources.push(photo.thumb+' '+thumbWidth+'w')
    if(photo.medium)sources.push(photo.medium+' '+photo.mediumWidth+'w')
    if(sources.length){
      image.sizes='100vw'
      image.srcset=[...sources,photo.src+' '+photo.width+'w'].join(', ')
    }
  }
  image.src = (small && photo.thumb) || photo.src
  return image
}
function transition(el, frames, ms=450) {
  if(!reduce.matches && el.animate) return el.animate(frames,{duration:ms,easing:'cubic-bezier(.22,.7,.2,1)'})
}
// Keep the last keyframe painted until the outgoing element is gone. A finish
// callback can run a frame later than the end of the animation in WebKit.
function afterFade(animation,done){
  if(!animation)return done()
  animation.effect.updateTiming({fill:'forwards'})
  animation.onfinish=()=>{
    done()
    animation.cancel()
  }
}
function decode(image){
  if(image.loading==='lazy')image.loading='eager'
  return image.decode().catch(()=>{})
}
const dismissals=new WeakMap()
function openDialog(d,instant=false) {
  dismissals.get(d)?.cancel()
  dismissals.delete(d)
  if(!d.open) d.showModal()
  if(instant)return
  if(spreads()&&d===sheet){
    transition(d,[{opacity:0},{opacity:1}],375)
    return
  }
  transition(d,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],320)
}
// Stagger only visible tiles, in reverse reading order. The cover and its
// caption leave together, independent of an entrance still in progress.
function exitIndex(){
  sheetObserver?.disconnect()
  const visible=[...panel.querySelectorAll('.project,.panel-foot')].filter(el=>{
    const r=el.getBoundingClientRect()
    return r.bottom>0&&r.top<innerHeight&&!el.hasAttribute('data-wait')
  })
  const step=Math.min(22,120/Math.max(1,visible.length-1))
  visible.reverse().forEach((el,i)=>el.animate?.([
    {opacity:1,transform:'translateY(0)'},
    {opacity:0,transform:'translateY(28px)'}
  ],{duration:290,delay:step*i,fill:'forwards',easing:'cubic-bezier(.42,0,.58,1)'}))
}
function closeDialog(d,done) {
  if(!d.open) return done?.()
  if(dismissals.has(d))return
  const opacity=getComputedStyle(d).opacity
  d.getAnimations?.().forEach(a=>a.cancel())
  const index=d===sheet&&d.classList.contains('prints')&&!reduce.matches
  if(index){
    exitIndex()
    // The overview stays mounted behind the sheet. Replay only what is
    // visible, leaving scroll position, parallax and image decoding intact.
    if(overview&&edition.layout==='atlas'&&!sheet.classList.contains('handoff')){
      let rank=0
      for(const el of stage.querySelectorAll('.overview .introduction,.overview .work,.overview .contact')){
        const rect=el.getBoundingClientRect()
        if(rect.bottom<=0||rect.top>=(viewHeight()||innerHeight)||el.hasAttribute('data-wait'))continue
        const group=el.querySelector('.cover-motion')||el
        group.animate?.([{opacity:0,transform:'translateY(36px)'},{opacity:1,transform:'none'}],
          {duration:760,delay:165+Math.min(rank++,5)*65,fill:'backwards',easing:'cubic-bezier(.16,.72,.2,1)'})
      }
    }
  }
  const a=index?transition(d,[{opacity},{opacity,offset:.32},{opacity:0}],445)
    :transition(d,[{opacity},{opacity:0}],225)
  if(a)dismissals.set(d,a)
  afterFade(a,()=>{
    dismissals.delete(d)
    d.close()
    if(d===sheet){
      d.classList.remove('handoff')
      if(overview&&location.hash==='#'+edition.id+'/index')setURL()
    }
    done?.()
  })
}
const hosted=document.querySelector('meta[name="project-pages"]')&&!new URLSearchParams(location.search).has('studio-preview')
const routeFor=p=>'project.php?id='+encodeURIComponent(p.id)
const homeQuery=new URLSearchParams(location.search)
homeQuery.delete('id')
const homePath='./'+(homeQuery.size?'?'+homeQuery:'')
function stateFromURL() {
  let [design,slug,key] = location.hash.slice(1).split('/')
  if(hosted&&!design)slug=new URLSearchParams(location.search).get('id')
  edition=(projects.length&&editions.find(e=>e.id===design)) || editions.find(e=>e.primary)
  overview=spreads()&&!projectMap.has(slug)
  project=projectMap.get(slug)||(overview&&stage.querySelector('.story')&&project)||projects[0]||catalog[0]
  const n=project.images.findIndex(img=>img.id===key)
  position=n<0 ? Math.max(0,byCover(project)) : n
}
function setURL(push=false,index=false) {
  const path=overview?'#'+edition.id+(index?'/index':''):'#'+[edition.id,project.id,current().id].join('/')
  if($('.draft-badge'))$('.draft-badge').hash=project.id
  const target=hosted?(overview?homePath:routeFor(project))+path:path
  if(location.hash!==path||hosted&&new URL(target,location.href).href!==location.href){
    const mark=edition.layout==='atlas'&&(index||!overview)&&history.state?.fromIndex
    try{history[push?'pushState':'replaceState'](mark?{fromIndex:mark}:null,'',target)}
    catch{location.hash=path}
  }
  const title=overview?'George Koutrios · Fotograf aus Zürich':project.title+' · George Koutrios'
  if($('#page-title').textContent!==title){
    $('#page-title').textContent=title
    document.title=title
  }
}
// Reserve the complete number column on frame one. Only the current
// value moves. The outgoing glyphs are decorative, outside the live text.
function atlasCount(value,total){
  const count=$('#count')
  let slot=count.querySelector('.count-slot')
  if(!slot){
    slot=make('span','count-slot')
    slot.append(make('span','count-value'))
    count.replaceChildren(slot,make('span','count-total'))
  }
  const number=slot.firstElementChild
  const old=Number(number.textContent)
  const suffix=' / '+total
  if(slot.nextElementSibling.textContent!==suffix){
    slot.nextElementSibling.textContent=suffix
    slot.style.width=Math.max(2,String(total).length)+'ch'
  }
  if(old===value)return
  slot.querySelector('.count-out')?.remove()
  number.getAnimations?.().forEach(a=>a.cancel())
  number.textContent=String(value)
  if(!old||reduce.matches||!number.animate||phone.matches)return
  const dy=value>old?'.68em':'-.68em'
  const out=make('span','count-out')
  out.setAttribute('aria-hidden','true')
  out.dataset.value=String(old)
  slot.append(out)
  afterFade(transition(out,[{opacity:1,translate:'0 0'},{opacity:0,translate:'0 calc(-1 * '+dy+')'}],245),()=>out.remove())
  transition(number,[{opacity:0,translate:'0 '+dy},{opacity:1,translate:'0 0'}],355)
}
function announce() {
  const pair = edition.layout==='pairs'&&!large.open
  const start=position-position%2
  $('#title').textContent=project.title
  if(edition.layout==='atlas'&&inFlow())atlasCount(position+1,project.images.length)
  else $('#count').textContent=(pair ? (start+1)+'–'+Math.min(start+2,project.images.length):String(position+1))+' / '+project.images.length
  $('#announce').textContent=overview?'Projects':project.title+' · '+$('#count').textContent
  const name=$('#series span'),counter=$('#series small')
  if(name.textContent!==project.title){
    name.textContent=project.title
    if(inFlow())transition(name,[{opacity:0,translate:'0 8px'},{opacity:1,translate:'0 0'}],470)
  }
  if(counter.textContent!==$('#count').textContent){
    counter.textContent=$('#count').textContent
    if(inFlow()&&edition.layout!=='atlas')transition(counter,[{opacity:0,translate:'0 4px'},{opacity:1,translate:'0 0'}],340)
  }
  if(inFlow())syncChapter()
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
function plate(i,expanded=false,owner=project) {
  const photo=owner.images[i]
  const description=photo.alt||owner.title+', '+(i+1)+' / '+owner.images.length
  const el=make('figure','plate')
  el.dataset.index=i
  el.tabIndex=0
  el.setAttribute('role','button')
  el.setAttribute('aria-label',expanded?'Close enlarged view':'Enlarge '+description)
  const image=picture(photo,description,false,scrolling()&&!expanded&&(owner!==project||i!==position))
  el.style.setProperty('--ratio',photo.width/photo.height)
  el.append(image)
  if(photo.caption&&!expanded) el.append(make('figcaption','',photo.caption))
  el.onclick=()=>expanded?closeLarge():openLarge(i,owner)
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
  scroller.scrollTop=0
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
  if(expanded)el.dataset.slug=project.id
  if(cover){
    el.classList.toggle('upright',current().height>current().width)
    el.dataset.photo=current().id
  }
  const start=pair?position-position%2:position
  if(pair&&start%4===2) el.classList.add('reverse')
  el.append(plate(start,expanded))
  if(pair&&start+1<project.images.length) el.append(plate(start+1))
  if(!expanded)el.append(button('edge prev','Previous '+(pair?'pair':'photograph'),()=>step(-1)),
    button('edge next','Next '+(pair?'pair':'photograph'),()=>step(1)))
  return el
}
function exchange(container,fresh,direction) {
  // Only replace a painted frame. A second click can arrive while the
  // previous request is still decoding, in which case discard that request.
  container.querySelector('.frame[data-pending]')?.remove()
  const old=container.lastElementChild
  const enter=()=>{
    if(!fresh.isConnected||fresh.parentElement!==container)return
    fresh.removeAttribute('data-pending')
    fresh.style.visibility=''
    fresh.inert=false
    if(!old){
      transition(fresh,[{opacity:0},{opacity:1}],480)
      return
    }
    old.inert=true
    if(old.classList.contains('reel')&&fresh.classList.contains('reel')&&direction){
      changeReel(old,fresh,direction)
      return
    }
    if(container===wall){
      // Start the lock from the painted frame, even on a slow connection.
      snap.painted=performance.now()
      const travel=(direction||1)*44
      const exit=transition(old,[{opacity:1,translate:'0 0'},{opacity:0,translate:'0 '+(-travel)+'px'}],330)
      transition(fresh,[{opacity:0,translate:'0 '+travel+'px'},{opacity:1,translate:'0 0'}],snapDuration)
      afterFade(exit,()=>old.remove())
      return
    }
    const wipe=fresh.classList.contains('full-cover')&&old.classList.contains('full-cover')
    // Fade one opaque composition over the other. Fading both exposes white
    // paper halfway through the dissolve, even with both photos cached.
    const animation=wipe?transition(fresh,[
      {clipPath:direction<0?'inset(0 0 0 100%)':'inset(0 100% 0 0)'},{clipPath:'inset(0 0 0 0)'}
    ],670):transition(fresh,[{opacity:0},{opacity:1}],385)
    if(animation)animation.onfinish=animation.oncancel=()=>old.remove()
    else old.remove()
  }
  const incoming=[...fresh.querySelectorAll('img')].filter(im=>im.decode)
  if(incoming.length){
    fresh.inert=true
    fresh.dataset.pending=''
    fresh.style.visibility='hidden'
    container.append(fresh)
    Promise.all(incoming.map(decode)).then(enter)
  }else{
    container.append(fresh)
    enter()
  }
}
// These layouts share the catalogue. Only the order of the opening spreads changes.
function folioOrder(){
  if(!continuous()||window.GK.ordered)return projects
  const ids=['chaserrugg-2025','paris-2025','lissabon-2022','nyc-2','museum','amden','etzel_hirzel-winter-2023','hamburg']
  const ordered=ids.map(id=>projects.find(p=>p.id===id)).filter(Boolean)
  return ordered.concat(projects.filter(p=>!ordered.includes(p)))
}
function center(node, smooth=false){
  if(!node)return
  const bounds=node.getBoundingClientRect()
  const top=scroller.scrollTop+bounds.top-viewTop()+(bounds.height-viewHeight())/2
  if(smooth&&!reduce.matches)scroller.scrollTo({top,behavior:'smooth'})
  else scroller.scrollTop=top
}
function remember(){
  if(!stage.querySelector('.overview'))return
  bookmarks.set(site.dataset.edition,{y:scroller.scrollTop,width:stage.clientWidth,height:viewHeight()})
}
function closeProject(){
  const mark=edition.layout==='atlas'&&history.state?.fromIndex
  if(overview||!mark)return returnHome()
  const source=capture(printNode(coverIndex(project))?.querySelector('img'))
  overview=true
  position=coverIndex(project)
  setURL(true,true)
  render(0,true)
  showSheet('index',mark,source)
}
function returnHome(){
  if(!spreads())return
  if(overview){
    scroller.scrollTo({top:0,behavior:reduce.matches?'instant':'smooth'})
    return
  }
  overview=true
  position=coverIndex(project)
  setURL(true)
  render(0,true)
}
// The link owns layout, parallax and intersection tracking. Its inner
// span carries both the image and the caption through a single entrance.
function coverGroup(photo,caption){
  const group=make('span','cover-motion')
  group.append(photo,caption)
  return group
}
function workLink(p, index){
  const photo=p.images[coverIndex(p)]
  const link=make('a','work')
  link.href=(hosted?routeFor(p):'')+'#'+[edition.id,p.id,photo.id].join('/')
  link.dataset.slug=p.id
  link.setAttribute('aria-label',p.title)
  link.style.setProperty('--ratio',photo.width/photo.height)
  if(photo.height>photo.width)link.classList.add('portrait')
  const image=picture(photo,photo.alt||p.title,false,index>=4)
  if(edition.layout==='atlas'){
    if(edition.balanced){
      // Similar print area across orientations, capped by the spread columns.
      const scale=Math.min(1,Math.sqrt(photo.width/photo.height/1.5))
      link.style.setProperty('--print-width',(100*scale)+'%')
      image.sizes='(max-width: 700px) '+Math.ceil(45*scale)+'vw, '+Math.ceil(29*scale)+'vw'
      link.dataset.depth=index%6===0||index%6===5?'near':'far'
    }else{
      const size=[37,16,23,22,18,37][index%6]
      image.sizes='(max-width: 700px) '+[51,32,35,48][index%4]+'vw, '+size+'vw'
    }
  }
  if(index===0)image.fetchPriority='high'
  const caption=make('span','work-caption')
  caption.append(make('span','work-name',p.title))
  if(continuous()){
    const count=make('small','work-total',String(p.images.length).padStart(2,'0'))
    count.setAttribute('aria-hidden','true')
    caption.append(count)
  }
  link.append(coverGroup(image,caption))
  link.onclick=e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||e.button)return
    e.preventDefault()
    select(p,coverIndex(p),1,true)
  }
  return link
}
// Move the already painted image itself, including on the return trip.
// A freshly created image with the same URL can still be one decode behind.
function capture(image){
  // A responsive upgrade can still be pending while the old pixels are usable.
  if(!image?.naturalWidth||image.closest('[data-wait],[data-pending]'))return
  const rect=image.getBoundingClientRect()
  if(!rect.width||!rect.height||rect.bottom<=0||rect.top>=innerHeight)return
  const group=image.closest('.cover-motion')
  const opacity=Number(getComputedStyle(image).opacity)*(group?Number(getComputedStyle(group).opacity):1)
  return {image,rect,opacity}
}
// Keep the painted cover at its original responsive size. The full print
// establishes layout and loads independently underneath it. During a deep
// document scroll the moving cover lives in viewport coordinates.
let enteringCover
function enterPrint({image,rect:a,opacity},target,holder){
  const b=target.getBoundingClientRect()
  if(!b.width||!b.height)return
  const startY=scroller.scrollTop
  const savedStyle=image.style.cssText
  let motion,fade,landed=false,ready=false
  const current=()=>enteringCover===entry
  const entry={
    interrupt(){
      if(!current())return
      enteringCover=null
      motion?.cancel()
      fade?.cancel()
      holder.style.zIndex=''
      image.style.cssText=savedStyle
      image.removeAttribute('aria-hidden')
      if(ready){
        target.style.opacity=''
        image.remove()
      }else{
        target.remove()
        image.alt=target.alt
      }
    },
    followScroll(){
      if(image.style.position==='fixed'&&Math.abs(scroller.scrollTop-startY)>1){
        anchor()
        land()
      }
    }
  }
  enteringCover=entry
  function revealPrint(){
    if(!current()||!landed||!ready||fade)return
    target.style.opacity=''
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(!current())return
      anchor()
      fade=transition(image,[{opacity:1},{opacity:0}],135)
      afterFade(fade,entry.interrupt)
    }))
  }
  function anchor(){
    motion?.cancel()
    Object.assign(image.style,{position:'absolute',left:'0',top:'0',width:'100%',height:'100%'})
  }
  function land(){
    if(!current()||landed)return
    landed=true
    if(!ready&&image.style.position==='fixed')anchor()
    revealPrint()
  }
  image.setAttribute('aria-hidden','true')
  Object.assign(image.style,{position:'fixed',pointerEvents:'none',zIndex:'1',
    left:b.left+'px',top:b.top+'px',width:b.width+'px',height:b.height+'px',transformOrigin:'0 0'})
  holder.style.zIndex='3'
  target.style.opacity='0'
  target.fetchPriority='high'
  target.before(image)
  if(!reduce.matches&&image.animate){
    const move='translate3d('+(a.left-b.left)+'px,'+(a.top-b.top)+'px,0) scale('+(a.width/b.width)+')'
    motion=image.animate([{transform:move,opacity},{transform:'translate3d(0,0,0) scale(1)',opacity:1}],
      {duration:710,easing:'cubic-bezier(.58,0,.14,1)',fill:'both'})
    motion.onfinish=land
  }else land()
  // A load event alone does not mean WebKit has a painted layer yet.
  function decoded(){
    if(!current())return
    if(!target.naturalWidth)return entry.interrupt()
    ready=true
    if(landed)revealPrint()
  }
  if(target.decode)target.decode().then(decoded,()=>{
    if(!current())return
    if(target.complete)decoded()
    else waitForLoad()
  })
  else if(target.complete)decoded()
  else waitForLoad()
  function waitForLoad(){
    target.addEventListener('load',decoded,{once:true})
    target.addEventListener('error',entry.interrupt,{once:true})
  }
  return image
}
function carry(source,target){
  if(!source||!target||source.image.src!==target.src)return
  const {image,rect:a,opacity}=source
  const group=target.closest('.cover-motion')
  const holder=group?.parentElement||target.parentElement
  target.getAnimations?.().forEach(anim=>anim.cancel())
  const slot=holder.getBoundingClientRect()
  if(slot.bottom<=0||slot.top>=innerHeight)return
  holder.removeAttribute('data-wait')
  image.getAnimations?.().forEach(anim=>anim.cancel())
  if(source.fromHome)return enterPrint(source,target,holder)
  image.alt=target.alt
  image.sizes=target.sizes||'100vw'
  if(image.isConnected&&wall.contains(target)){
    // Reserve the exact print dimensions while the photo lives in the dialog.
    image.replaceWith(target)
    openedFrom.placeholder=target
    target.style.visibility='hidden'
    holder.prepend(image)
  }else target.replaceWith(image)
  if(reduce.matches||!image.animate)return image
  const b=image.getBoundingClientRect()
  if(!b.width||!b.height)return image
  const timing={duration:710,easing:'cubic-bezier(.58,0,.14,1)'}
  const scale=a.width/b.width
  holder.style.zIndex='3'
  // On Close, move the whole cover by its bottom edge. Only the photo
  // changes size, so the caption keeps its type size and distance to it.
  if(group){
    const x=a.left-b.left+(a.width-b.width)/2
    const y=a.top-b.top+a.height-b.height
    group.animate([
      {transform:'translate3d('+x+'px,'+y+'px,0)',opacity},
      {transform:'none',opacity:1}
    ],timing)
  }
  const origin=group?'50% 100%':'0 0'
  const move=group?'':'translate3d('+(a.left-b.left)+'px,'+(a.top-b.top)+'px,0) '
  const motion=image.animate([
    {transformOrigin:origin,transform:move+'scale('+scale+')',opacity:group?1:opacity},
    {transformOrigin:origin,transform:'none',opacity:1}
  ],timing)
  motion.onfinish=motion.oncancel=()=>holder.style.zIndex=''
  return image
}
// Measure first, then move the departing nodes out of the old layout. Cloning
// lazy images can cause a fresh request or a one-frame jump to full opacity.
function fadeNeighbours(last,origin){
  if(reduce.matches||!last?.animate||picker.open)return
  const photos=[...last.querySelectorAll('.work img,.plate img,.next-work img,.cover img')]
    .filter(photo=>photo!==origin).map(capture).filter(Boolean)
  for(const {image,rect:r,opacity} of photos){
    if(!opacity)continue
    image.getAnimations().forEach(anim=>anim.cancel())
    const link=edition.layout==='atlas'&&image.closest('.work')
    if(link){
      link.inert=true
      link.querySelector('.cover-motion').getAnimations().forEach(anim=>anim.cancel())
      Object.assign(link.style,{position:'fixed',left:r.left+'px',top:r.top+'px',width:r.width+'px',margin:'0',translate:'none',pointerEvents:'none'})
      site.append(link)
      afterFade(transition(link,[{opacity},{opacity:0}],360),()=>link.remove())
      continue
    }
    image.alt=''
    image.setAttribute('aria-hidden','true')
    Object.assign(image.style,{position:'fixed',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',pointerEvents:'none'})
    document.body.append(image)
    afterFade(transition(image,[{opacity},{opacity:0}],360),()=>image.remove())
  }
}
// Keep measured frames steady for deep links, keyboard navigation and scroll tracking.
function entrance(root,nodes,hero=null){
  if(reduce.matches)return
  const visibleHeight=(root===stage?viewHeight():root.clientHeight)||innerHeight
  const atlas=edition.layout==='atlas'
  const register=root===sheet&&sheet.dataset.style==='register'
  const outside=new WeakSet()
  // The title's parent includes the space used for its short centre hold.
  // Wait until most of that space is visible before starting the entrance.
  const titles=atlas&&root===stage&&inFlow()
  const titleThreshold=.96
  // A grazing scroll must not restart a 110px entrance. Only arm a replay
  // after the whole frame has cleared the edge, including its travel.
  let boundary
  function refreshBoundary(){
    if(!atlas||!window.IntersectionObserver)return
    boundary?.disconnect()
    boundary=new IntersectionObserver(entries=>{
      for(const e of entries)if(!e.isIntersecting)outside.add(e.target)
    },{root:root===stage&&scroller!==stage?null:root,rootMargin:'128px 0px'})
    for(const el of nodes)if(!titles||!el.classList.contains('seam'))boundary.observe(el)
  }
  refreshBoundary()
  const appear=(el,delay,direction=0,replay=false)=>{
    const image=el.querySelector('img')
    const show=()=>{
      if(!el.isConnected||(!replay&&!el.hasAttribute('data-wait')))return
      el.removeAttribute('data-wait')
      if(reduce.matches)return
      const entering=atlas&&direction&&image
      const distance=register?16:entering?direction*Math.min(110,Math.max(48,viewHeight()*.105)):(direction||1)*42
      const eased={duration:replay?850:entering?1050:950,delay,fill:'backwards',easing:'cubic-bezier(.16,.72,.2,1)'}
      // Animate children so their own motion cannot retrigger the observer.
      const subjects=image?[image.closest('.cover-motion')||image]:atlas&&el.children.length?el.children:[el]
      for(const subject of subjects)subject.animate?.([
        {opacity:replay ? .48 : entering ? .18 : 0,transform:'translate3d(0,'+distance+'px,0)'},
        {opacity:1,transform:'translate3d(0,0,0)'}
      ],eased)
    }
    if(!image||replay||register)return show()
    if(image.decode)return decode(image).then(show)
    if(image.complete)return show()
    image.addEventListener('load',show,{once:true})
    image.addEventListener('error',show,{once:true})
  }
  const observer=window.IntersectionObserver?new IntersectionObserver(entries=>{
    let rank=0
    for(const e of entries){
      const el=e.target
      if(titles&&el.classList.contains('seam')){
        if(!e.isIntersecting){
          el.setAttribute('data-wait','')
        }else if(e.intersectionRatio>=titleThreshold&&el.hasAttribute('data-wait')){
          const r=e.boundingClientRect
          const fromAbove=r.top+r.height/2<(e.rootBounds?.height||viewHeight())/2
          appear(el,0,fromAbove?-1:1)
        }
        continue
      }
      if(!e.isIntersecting)continue
      if(!atlas)observer.unobserve(el)
      if(atlas&&!outside.delete(el))continue
      const replay=!el.hasAttribute('data-wait')
      if(replay&&(el.style.zIndex||large.open))continue
      const direction=e.boundingClientRect?.top<(e.rootBounds?.top||0)?-1:1
      appear(el,Math.min(rank++,3)*68,direction,replay)
    }
  },{root:atlas&&root===stage?null:root,rootMargin:atlas?'0px':'72px 0px',threshold:titles?[0,titleThreshold]:0}):null
  let rank=0
  for(const el of nodes){
    if(atlas)observer?.observe(el)
    if(titles&&observer&&el.classList.contains('seam')){
      el.setAttribute('data-wait','')
      continue
    }
    if(hero&&el.contains(hero))continue
    const r=el.getBoundingClientRect()
    const onScreen=r.top<visibleHeight&&r.bottom>0
    if(!onScreen&&!observer)continue
    el.setAttribute('data-wait','')
    if(onScreen)appear(el,register?45+rank++*Math.min(48,620/nodes.length):(hero?120:20)+Math.min(4,rank++)*82)
    else if(atlas)outside.add(el)
    else observer.observe(el)
  }
  if(!boundary)return observer
  return {refreshBoundary,disconnect(){observer.disconnect();boundary.disconnect()}}
}
function enterPage(container,source,target){
  const moving=carry(source,target)
  reveal=entrance(stage,container.querySelectorAll('.introduction,.work,.contact,.plate,.continue,.seam,.all-projects'),moving)
}
// Every project contributes its own sequence. Only nearby images are requested.
// The title and thumbnail strip follow the print passing the middle of the window.
let destination=null, destinationTimer, measurements=[], geometry
function cancelDestination(){
  clearTimeout(destinationTimer)
  destination=null
}
function finishDestination(){
  if(!destination)return
  cancelDestination()
  readScroll()
}
stage.addEventListener('scrollend',finishDestination)
window.addEventListener('scrollend',()=>{if(scroller!==stage)finishDestination()})
for(const event of ['wheel','pointerdown','touchstart']){
  stage.addEventListener(event,cancelDestination,{passive:true})
}
function alignPrint(node,smooth=false){
  if(!node)return
  cancelDestination()
  const rect=node.getBoundingClientRect()
  // Atlas uses the chapter gap only when scrolling past a title. A direct
  // entry should centre the photograph regardless of that whitespace.
  const reserveTop=edition.layout!=='atlas'&&node.dataset.index==='0'
  const padding=reserveTop?parseFloat(getComputedStyle(node.parentElement).paddingTop)||0:0
  const offset=Math.max(padding,(viewHeight()-rect.height)/2)
  const top=Math.max(0,scroller.scrollTop+rect.top-viewTop()-offset)
  if(smooth&&!reduce.matches&&Math.abs(scroller.scrollTop-top)>1){
    destination=node
    // scrollend isn't available in all browsers.
    destinationTimer=setTimeout(finishDestination,1100)
    scroller.scrollTo({top,behavior:'smooth'})
  }else scroller.scrollTop=top
}
function measureFlow(){
  if(!inFlow())return
  const y=scroller.scrollTop-viewTop()
  measurements=[]
  for(const [slug,chapter] of chapterNodes){
    for(const el of chapter.querySelectorAll('.plate')){
      const r=el.getBoundingClientRect()
      measurements.push({p:projectMap.get(slug),i:Number(el.dataset.index),mid:y+r.top+r.height/2})
    }
  }
}
function locatePrint(){
  if(destination||!measurements.length)return
  const y=scroller.scrollTop+viewHeight()/2
  let low=0,high=measurements.length-1
  while(low<high){
    const n=(low+high)>>1
    if(y>(measurements[n].mid+measurements[n+1].mid)/2)low=n+1
    else high=n
  }
  const frame=measurements[scroller.scrollTop<6?0:low]
  if(frame.p===project&&frame.i===position)return
  previous=project=frame.p
  position=frame.i
  announce()
  setURL()
}
function syncChapter(){
  const active=chapterNodes.get(project.id), book=stage.querySelector('.chapters')
  if(!book||!active)return
  if(!active.classList.contains('active')){
    book.querySelector('.story.active')?.classList.remove('active')
    active.classList.add('active')
    const directory=book.querySelector('.directory')
    if(directory){
      for(const item of directory.children)item.setAttribute('aria-current',String(item.dataset.slug===project.id))
      showDirectory(directory)
    }
  }
  if(edition.layout==='atlas')return
  const old=book.querySelector('.rail')
  if(old?.dataset.slug===project.id)return
  const list=rail(project.images)
  list.dataset.slug=project.id
  if(old)old.replaceWith(list)
  else book.prepend(list)
  if(!reduce.matches)[...list.children].forEach((el,i)=>el.querySelector('img').animate?.(
    [{opacity:0,translate:'0 9px'},{opacity:1,translate:'0 0'}],
    {duration:510,delay:i*34,fill:'backwards',easing:'cubic-bezier(.2,.74,.2,1)'}))
}
// Keep the project list mounted. Wait for the requested print, and abandon
// the jump if the reader scrolls or chooses another project in the meantime.
let requestedPrint
for(const type of ['wheel','pointerdown','keydown','touchstart']){
  window.addEventListener(type,()=>{requestedPrint=null},{capture:true,passive:true})
}
async function visitAtlas(item){
  const i=coverIndex(item),node=printNode(i,item)
  const image=node.querySelector('img')
  requestedPrint=image
  if(image.decode)await decode(image)
  if(requestedPrint!==image||!image.isConnected||!inFlow()||large.open||sheet.open||picker.open)return
  requestedPrint=null
  const far=Math.abs(node.getBoundingClientRect().top)>viewHeight()*1.6
  node.removeAttribute('data-wait')
  previous=project=item
  position=i
  announce()
  setURL(true)
  alignPrint(node,!far)
  if(far)transition(image,[{transform:'translateY(20px)',opacity:.74},{transform:'none',opacity:1}],520)
}
// Keep the marker in its row. Only chapter changes restart the reading time.
let directoryTimer
function keepMarkerVisible(list){
  const row=list.querySelector('[aria-current=true]')
  if(!row||!list.clientHeight)return
  const top=row.offsetTop, bottom=top+row.offsetHeight
  if(top<list.scrollTop)list.scrollTop=top
  else if(bottom>list.scrollTop+list.clientHeight)list.scrollTop=bottom-list.clientHeight
}
function hideDirectoryLater(list,delay){
  clearTimeout(directoryTimer)
  if(list.inert||list.hasAttribute('data-hovered'))return
  directoryTimer=setTimeout(()=>{
    if(!list.isConnected||list.inert||list.hasAttribute('data-hovered'))return
    if(!list.matches(':focus-within'))keepMarkerVisible(list)
    list.classList.add('quiet')
  },delay)
}
function showDirectory(list){
  clearTimeout(directoryTimer)
  if(list.hasAttribute('data-hovered'))return
  keepMarkerVisible(list)
  const revealNames=()=>{
    if(!list.isConnected||list.inert)return
    list.classList.remove('quiet')
    hideDirectoryLater(list,2600)
  }
  // aria-current has already changed. Let the new row's 360ms dot
  // transition finish before starting the label stagger. A further
  // chapter change cancels this wait using the same timer as auto-hide.
  if(list.classList.contains('quiet')&&!reduce.matches&&!phone.matches&&
     !list.matches(':hover,:has(button:focus-visible)')){
    directoryTimer=setTimeout(revealNames,380)
  }else revealNames()
}
// The menu has its own short exit so the cover can return immediately.
function staggerDirectory(list,leaving=false){
  if(!list||reduce.matches||!list.animate||phone.matches)return
  const items=[...list.children]
  if(leaving){
    list.inert=true
    list.setAttribute('aria-hidden','true')
    site.append(list)
    items.reverse()
  }
  const interval=Math.min(leaving?12:23,(leaving?175:330)/items.length)
  items.forEach((el,i)=>{
    const frames=leaving
      ? [{opacity:getComputedStyle(el).opacity,transform:getComputedStyle(el).transform},{opacity:0,transform:'translateY(-9px)'}]
      : [{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'none'}]
    const animation=el.animate(frames,{duration:leaving?220:520,delay:i*interval,
      fill:leaving?'both':'backwards',easing:leaving?'cubic-bezier(.52,0,.78,.45)':'cubic-bezier(.16,.72,.2,1)'})
    if(leaving&&i===items.length-1)animation.onfinish=animation.oncancel=()=>list.remove()
  })
}
function continuousPage(){
  const book=make('div','chapters'), order=onHome(project)?folioOrder():[project]
  if(edition.layout==='atlas'&&onHome(project)){
    const directory=make('div','directory')
    directory.setAttribute('role','group')
    directory.setAttribute('aria-label','Projects')
    order.forEach((item,i)=>{
      const b=button('',item.title,()=>visitAtlas(item))
      b.dataset.slug=item.id
      b.append(make('span','',item.title))
      b.style.setProperty('--enter',Math.min(i*18,240)+'ms')
      b.style.setProperty('--exit',Math.min((order.length-1-i)*12,180)+'ms')
      directory.append(b)
    })
    // Keep the entire menu open, including the gaps between labels.
    directory.addEventListener('pointerenter',e=>{
      if(e.pointerType==='touch'||directory.inert)return
      clearTimeout(directoryTimer)
      directory.setAttribute('data-hovered','')
      directory.classList.remove('quiet')
    })
    const leave=()=>{
      if(!directory.hasAttribute('data-hovered'))return
      directory.removeAttribute('data-hovered')
      if(directory.isConnected&&!directory.inert)hideDirectoryLater(directory,450)
    }
    directory.addEventListener('pointerleave',leave)
    directory.addEventListener('pointercancel',leave)
    directory.onfocusout=e=>{
      if(!directory.contains(e.relatedTarget))keepMarkerVisible(directory)
    }
    book.append(directory)
  }
  for(const [n,p] of order.entries()){
    if(n){
      const seam=make('h2','seam')
      seam.append(make('span','',p.title))
      seam.setAttribute('aria-hidden','true')
      book.append(seam)
    }
    const chapter=make('section','story')
    chapter.dataset.slug=p.id
    chapter.setAttribute('aria-label',p.title)
    p.images.forEach((photo,i)=>{
      const print=plate(i,false,p)
      print.classList.toggle('portrait',photo.height>photo.width)
      chapter.append(print)
    })
    book.append(chapter)
    chapterNodes.set(p.id,chapter)
  }
  const end=button('all-projects link','All projects',closeProject)
  end.append(make('span','','All projects'))
  book.append(end)
  return book
}
function watchFlow(){
  measureFlow()
  if(!window.ResizeObserver)return
  let width=stage.clientWidth,height=viewHeight()
  geometry=new ResizeObserver(()=>{
    if(!inFlow())return
    const rotated=width!==stage.clientWidth||Math.abs(height-viewHeight())>140
    width=stage.clientWidth
    height=viewHeight()
    measureFlow()
    if(rotated&&!large.open)alignPrint(printNode(position))
    const directory=stage.querySelector('.directory')
    if(directory)keepMarkerVisible(directory)
  })
  geometry.observe(stage)
  geometry.observe(stage.firstElementChild)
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
  if(edition.layout==='atlas'){
    list.style.setProperty('--spreads',Math.ceil(order.length/3))
    const intro=make('div','introduction')
    intro.append(biography())
    list.append(intro)
  }
  order.forEach((p,i)=>list.append(workLink(p,i)))
  if(edition.layout==='atlas')list.append(contactLinks())
  if(edition.layout==='stream'){
    list.style.setProperty('--first-ratio',list.firstElementChild.style.getPropertyValue('--ratio'))
    list.append(rail(order))
  }
  return list
}
function storyPage(){
  const run=make('section','story active')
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
  const earlier=chapterNodes.get(project.id)||last
  const origin=last?.matches('.overview')?last.querySelector('.work[data-slug="'+project.id+'"] img'):
    last?.querySelector('.next-work[data-slug="'+project.id+'"] img')||earlier?.querySelector('.plate[data-index="'+coverIndex(project)+'"] img')
  const preview=sheet.open&&sheet.querySelector('.project.active .cover img')
  const restoring=overview&&edition.layout==='atlas'&&history.state?.fromIndex
  const source=restoring?null:preview?capture(preview):capture(origin)
  if(source&&!preview&&inFlow()&&edition.layout==='atlas'&&last?.matches('.overview')){
    source.fromHome=true
  }
  if(preview&&source&&edition.layout==='atlas'){
    sheet.classList.add('handoff')
  }else if(preview&&source&&sheet.classList.contains('prints')){
    fadeNeighbours(panel,preview)
    sheet.close()
  }else if(!restoring&&!sheet.open&&last?.matches('.overview,.story,.chapters'))fadeNeighbours(last,source?.image)
  chapterNodes.clear()
  const page=overview?overviewPage():continuous()?continuousPage():storyPage()
  site.querySelector(':scope > .directory')?.remove()
  if(overview)staggerDirectory(last?.querySelector('.directory'),true)
  stage.replaceChildren(page)
  staggerDirectory(page.querySelector('.directory'))
  // alignPrint computes its destination from the current scroll offset.
  // Avoid a second document jump through the first chapter on mobile.
  if(!inFlow())scroller.scrollTop=0
  const selected=overview?page.querySelector('.work[data-slug="'+project.id+'"]'):printNode(position)
  if(overview){
    const mark=bookmarks.get(edition.id)
    if(mark&&mark.width===stage.clientWidth&&(scroller!==stage||mark.height===viewHeight()))scroller.scrollTop=mark.y
    else if(last?.matches('.story,.chapters')||edition.layout==='stream')center(selected)
    // Position covers before measuring the returning photograph in carry().
    positionCovers()
    if(edition.layout==='stream'&&scroller.scrollTop===0)project=projects[0]
    if(last?.matches('.story,.chapters'))selected?.focus({preventScroll:true})
  }else{
    if(inFlow()){
      // Even frame zero can be thousands of pixels down the shared scroll.
      // Measure once the chapters are mounted, before starting any animation.
      watchFlow()
      alignPrint(selected)
    }else if(position||edition.layout==='stream')center(selected)
    if(last)stage.focus({preventScroll:true})
  }
  enterPage(page,source,selected?.querySelector('img'))
  lastScrollTop=scroller.scrollTop
  // Restoring the saved Atlas offset is navigation, not a downward scroll.
  if(edition.layout!=='atlas')site.classList.toggle('away',overview&&scroller.scrollTop>70&&autoHide())
}
function sequence() {
  const run=make('section','sequence')
  project.images.forEach((_,i)=>run.append(plate(i)))
  const next=projects[wrap(projects.indexOf(project)+1,projects.length)]
  run.append(button('next-project link',next.title,()=>select(next,0,1,true),true))
  stage.replaceChildren(run)
  scroller.scrollTop=0
  const node=run.children[position]
  if(position)center(node)
  enterPage(run)
}
const autoHide=()=>edition.layout==='atlas'||(!inFlow()&&(edition.layout!=='stream'||innerWidth<=700))
// Use layout coordinates, independent of the entrance animation and previous
// translation. The caption and hit area stay attached to the full photograph.
function positionCovers(){
  if(!overview||edition.layout!=='atlas')return
  // Match the 100svh layout on phones. Safari toolbar motion changes
  // innerHeight during a gesture even when the document hasn't moved.
  const height=scroller===stage?viewHeight():parseFloat(getComputedStyle(site).minHeight)||viewHeight()
  const width=stage.clientWidth
  const middle=scroller.scrollTop+height/2
  // Separate the two depth planes even on phones, where the smaller
  // covers still take up a third of the screen. Keep the frame uncropped.
  const limit=Math.min(88,height*.105,width*.15)
  const updates=[]
  for(const work of stage.querySelectorAll('.overview .work')){
    if(reduce.matches){
      if(work.style.translate)updates.push([work,''])
      continue
    }
    const h=work.offsetHeight
    const distance=middle-work.offsetTop-h/2
    const progress=Math.max(-1,Math.min(1,2*distance/(height+h||1)))
    const small=edition.balanced?work.dataset.depth==='far':work.offsetWidth<width*(width<=700 ? .42 : .3)
    const depth=small?1:.35
    const shift='0px '+Number((progress*limit*depth).toFixed(2))+'px'
    if(work.style.translate!==shift)updates.push([work,shift])
  }
  for(const [work,shift] of updates)work.style.translate=shift
}
window.addEventListener('resize',positionCovers)
reduce.addEventListener?.('change',positionCovers)
// Keep native momentum. Each frame has its intrinsic ratio before the image arrives.
// Measure travel from the most recent turn, independent of frame rate.
function trackHeader(container,offset,anchor){
  const y=Math.max(0,offset)
  if(container.classList.contains('away')){
    if(y<=32||anchor-y>=30){
      container.classList.remove('away')
      return y
    }
    return Math.max(anchor,y)
  }
  if(y>=150&&y-anchor>=64){
    container.classList.add('away')
    return y
  }
  return Math.min(anchor,y)
}
function readScroll(){
  scrollFrame=0
  if(large.open||sheet.open||picker.open||!scrolling())return
  enteringCover?.followScroll()
  if(edition.layout==='atlas'){
    lastScrollTop=trackHeader(site,scroller.scrollTop,lastScrollTop)
  }else{
    const delta=scroller.scrollTop-lastScrollTop
    if(Math.abs(delta)>5||scroller.scrollTop<24){
      site.classList.toggle('away',scroller.scrollTop>70&&delta>0&&autoHide())
      lastScrollTop=scroller.scrollTop
    }
  }
  if(inFlow()){
    locatePrint()
    return
  }
  // A contact sheet has no single current frame until a picture is chosen.
  if(edition.layout==='contact')return
  const mid=viewTop()+viewHeight()/2
  let nearest,best=Infinity
  for(const el of stage.querySelectorAll(overview?'.work':'.plate')){
    const rect=el.getBoundingClientRect()
    const distance=scroller.scrollTop<8?0:Math.abs(rect.top+rect.height/2-mid)
    if(distance<best){best=distance;nearest=el}
  }
  positionCovers()
  if(!nearest)return
  if(overview){
    const p=projects.find(p=>p.id===nearest.dataset.slug)
    if(p&&p!==project){project=p;position=coverIndex(p);announce()}
  }else{
    const index=Number(nearest.dataset.index)
    if(index!==position){position=index;announce();setURL()}
  }
}
function queueScroll(){
  if(scrolling()&&!scrollFrame)scrollFrame=requestAnimationFrame(readScroll)
}
stage.addEventListener('scroll',()=>{if(scroller===stage)queueScroll()},{passive:true})
window.addEventListener('scroll',()=>{if(scroller!==stage)queueScroll()},{passive:true})
stage.addEventListener('pointermove',e=>{
  if(scrolling()&&e.pointerType==='mouse'&&e.clientY<45)site.classList.remove('away')
},{passive:true})
function render(direction=0,rebuild=false) {
  enteringCover?.interrupt()
  clearTimeout(directoryTimer)
  if(scrollFrame){cancelAnimationFrame(scrollFrame);scrollFrame=0}
  remember()
  reveal?.disconnect()
  geometry?.disconnect()
  cancelDestination()
  measurements=[]
  if(!spreads())chapterNodes.clear()
  site.dataset.flow=String(continuous())
  $('#back').textContent=continuous()?'Close':'All projects'
  $('#info').hidden=edition.layout==='atlas'
  $('#index').hidden=edition.layout==='atlas'&&!overview
  site.dataset.page=overview?'overview':'project'
  site.classList.remove('away')
  stage.setAttribute('aria-label',overview?'Projects':'Photographs')
  site.dataset.navigation=edition.navigation
  site.dataset.layout=edition.layout
  site.dataset.edition=edition.id
  site.toggleAttribute('data-balanced',!!edition.balanced)
  chooseScrollRoot()
  if(rebuild||previous!==project)navigation()
  if(!spreads()&&!sheet.open&&stage.firstElementChild?.matches('.sequence,.salon')&&
     (previous!==project||rebuild))fadeNeighbours(stage.firstElementChild)
  if(spreads())spread()
  else if(edition.layout==='sequence')sequence()
  else if(edition.layout==='salon'){
    const shown=stage.querySelector('.salon')
    if(!shown||previous!==project||rebuild)salon()
    else shown.children[position].scrollIntoView({block:'nearest',behavior:reduce.matches?'instant':'smooth'})
  }
  else{
    if(stage.querySelector('.sequence,.salon,.overview,.story,.chapters'))stage.replaceChildren()
    scroller.scrollTop=0
    exchange(stage,frame(),direction)
  }
  announce()
  previous=project
  lastScrollTop=scroller.scrollTop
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
  }else if(inFlow()&&chapterNodes.has(p.id)&&!push){
    previous=p
    alignPrint(printNode(position),true)
    announce()
  }else if(!changed&&scrolling()&&stage.querySelector('.sequence,.story')&&!push){
    center(printNode(position),true)
    announce()
  }else if(changed||old!==position||push)render(dir||Math.sign(position-old),changed)
}
function step(direction) {
  if(overview){
    const order=folioOrder()
    if(!order.length)return
    const p=order[wrap(order.indexOf(project)+direction,order.length)]
    center(stage.querySelector('.work[data-slug="'+p.id+'"]'),true)
    return
  }
  let n=position+direction
  if(edition.layout==='pairs'&&!large.open)n=position-position%2+2*direction
  if(n<0||n>=project.images.length){
    const order=!onHome(project)?[project]:spreads()?folioOrder():projects
    const next=order[wrap(order.indexOf(project)+direction,order.length)]
    select(next,n<0?next.images.length-1:0,direction,!inFlow())
  }else select(project,n,direction)
}
// Trackpad momentum can last well beyond the transition. A falling
// stream belongs to the same flick, even when it travels hundreds of pixels.
const snapDuration=425
const snap={time:-Infinity,painted:-Infinity,direction:0,peak:0,last:0,sum:0,taken:false}
large.addEventListener('wheel',e=>{
  if(!large.open||e.ctrlKey||e.metaKey)return
  e.preventDefault()
  const now=performance.now()
  const delta=(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1)
  if(!delta)return
  const direction=Math.sign(delta),amount=Math.abs(delta)
  const pause=now-snap.time>160
  snap.time=now
  const age=now-snap.painted
  const ready=age>=snapDuration&&!wall.querySelector('[data-pending]')
  // A new push can start before the previous flick has completely stopped.
  const push=amount>=12&&amount>snap.last*2.2
  const reverse=direction!==snap.direction&&amount>10
  if(pause||reverse||(push&&snap.taken&&ready)){
    snap.direction=direction
    snap.peak=snap.sum=0
    snap.taken=false
  }
  if(direction!==snap.direction)return
  snap.last=amount
  snap.peak=Math.max(snap.peak,amount)
  if(!ready){snap.taken=true;return}
  // Allow a deliberate steady scroll to advance at a readable pace.
  if(snap.taken&&(age<720||amount<Math.max(4,snap.peak*.7)))return
  snap.sum+=amount
  if(snap.sum>=32){
    snap.taken=true
    snap.sum=0
    step(direction)
  }
},{passive:false})
function openLarge(i,owner=project) {
  if(overview||large.open)return
  enteringCover?.interrupt()
  cancelDestination()
  project=owner
  const source=spreads()?capture(printNode(i)?.querySelector('img')):null
  position=i;setURL();announce()
  openedFrom={project,i}
  snap.time=snap.painted=-Infinity
  wall.replaceChildren(frame(true))
  if(source){
    large.showModal()
    carry(source,wall.querySelector('img'))
    transition(large,[{backgroundColor:'transparent'},{backgroundColor:getComputedStyle(large).backgroundColor}],420)
  }else openDialog(large)
}
function releasePrint(){
  if(openedFrom?.placeholder)openedFrom.placeholder.style.visibility=''
}
function closeLarge(){
  if(!large.open)return
  const same=scrolling()&&(inFlow()||openedFrom?.project===project)
  // When closing mid-navigation, restore the last painted photograph.
  const pending=wall.querySelector('[data-pending]')
  if(pending){
    pending.remove()
    const previousFrame=wall.lastElementChild
    if(previousFrame){
      project=projectMap.get(previousFrame.dataset.slug)
      position=Number(previousFrame.querySelector('.plate').dataset.index)
      setURL()
    }
  }
  const source=spreads()?capture(wall.querySelector('.frame:last-child img')):null
  const restore=()=>{
    wall.replaceChildren()
    if(same){
      const node=printNode(position)
      if(openedFrom.i!==position||openedFrom.project!==project)center(node)
      announce()
      if(source)carry(source,node.querySelector('img'))
    }else render(0,previous!==project)
  }
  if(source&&same){
    releasePrint()
    large.getAnimations?.().forEach(a=>a.cancel())
    large.close()
    restore()
  }
  else closeDialog(large,()=>{releasePrint();restore()})
}
function biography(){
  const text=make('p','bio','George Koutrios ist ein Fotograf aus Zürich, der die Stadt, die Natur und die Menschen gerne fotografiert.')
  text.lang='de'
  return text
}
function contactLinks(){
  const contacts=make('div','contact')
  for(const [name,url] of [['Email','mailto:fashion@georgekoutrios.ch'],['Instagram','https://www.instagram.com/gk_fotografie_/']]){
    const a=make('a','link',name);a.href=url;a.rel='noopener';a.target='_blank';contacts.append(a)
  }
  return contacts
}
let sheetObserver,sheetY=0
sheet.addEventListener('scroll',()=>{
  if(!sheet.open||edition.layout!=='atlas')return
  sheetY=trackHeader(sheet,sheet.scrollTop,sheetY)
},{passive:true})
function showSheet(kind,mark=null,source=null){
  sheet.classList.remove('handoff')
  sheetObserver?.disconnect()
  const listing=edition.index==='list', prints=edition.index==='prints'&&kind==='index'
  sheet.classList.toggle('prints',prints)
  sheet.classList.toggle('compact',prints&&!!edition.compact)
  sheet.dataset.style=prints?edition.indexStyle||'':''
  sheet.classList.remove('away')
  sheetY=0
  const atlasIndex=prints&&edition.layout==='atlas'
  const heading=$('#heading')
  if(atlasIndex){
    const home=make('a','index-home','george koutrios')
    home.href=(hosted?homePath:'')+'#'+edition.id
    home.setAttribute('aria-label','George Koutrios · Home')
    home.onclick=e=>{
      if(e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||e.button)return
      e.preventDefault()
      if(dismissals.has(sheet))return
      const top=()=>{
        if(!overview)returnHome()
        scroller.scrollTop=lastScrollTop=0
        site.classList.remove('away')
        positionCovers()
      }
      // Close preserves the saved position. The name always goes to the top.
      if(overview){top();closeDialog(sheet)}
      else closeDialog(sheet,top)
    }
    heading.replaceChildren(home)
    heading.setAttribute('aria-label','George Koutrios · Index')
  }else{
    heading.textContent=kind==='index'?'Index':'George Koutrios'
    heading.removeAttribute('aria-label')
  }
  panel.replaceChildren()
  if(kind==='index'){
    const grid=make('div',listing?'listing':'project-grid')
    const highlight=el=>{
      grid.querySelector('.active')?.classList.remove('active')
      el.classList.add('active')
    }
    const order=prints||!spreads()?indexed():folioOrder().concat(indexed().filter(p=>!onHome(p)))
    if(edition.indexStyle==='register'&&order.length){
      grid.style.setProperty('--rows',Math.ceil(order.length/3))
      grid.style.setProperty('--pairs',Math.ceil(order.length/2))
    }
    order.forEach((p,i)=>{
      const b=button('project',p.title,()=>{
        if(dismissals.has(sheet))return
        if(atlasIndex){
          // Save both entries so browser Back, Forward and reload retain the origin.
          const fromIndex={slug:p.id,y:sheet.scrollTop,width:innerWidth}
          history.replaceState({fromIndex},'')
        }
        if(prints)highlight(b)
        select(p,Math.max(0,byCover(p)),0,true)
        closeDialog(sheet)
      })
      b.dataset.slug=p.id
      const cover=make('span','cover')
      const photo=p.images[Math.max(0,byCover(p))]
      cover.style.setProperty('--ratio',photo.width/photo.height)
      const image=picture(photo,'',!listing&&!prints,prints&&i>7)
      if(prints&&edition.compact){
        image.sizes='(max-width: 520px) 45vw, (max-width: 700px) 30vw, (max-width: 1000px) 23vw, 18vw'
        if(edition.indexStyle==='dense')image.sizes='(max-width: 520px) 30vw, (max-width: 760px) 23vw, (max-width: 1100px) 18vw, 13vw'
        if(edition.indexStyle==='register')image.sizes='72px'
        b.style.setProperty('--print-width',Math.min(100,100*photo.width/photo.height)+'%')
      }
      cover.append(image)
      const tag=make('span','label',p.title);tag.append(make('small','',edition.indexStyle==='register'?String(p.images.length).padStart(2,'0'):p.images.length))
      if(prints)b.append(coverGroup(cover,tag))
      else b.append(cover,tag)
      grid.append(b)
      if(p===project)b.classList.add('active')
      if(listing){b.onmouseenter=b.onfocus=()=>highlight(b)}
      if(!reduce.matches&&!listing&&!prints&&b.animate)b.animate([{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'none'}],{duration:500,delay:i*32,fill:'backwards',easing:'cubic-bezier(.22,.7,.2,1)'})
    })
    panel.append(grid)
    if(listing&&spreads()&&!reduce.matches){
      for(const [i,row] of [...grid.querySelectorAll('.label')].entries()){
        row.animate?.([{opacity:0,translate:'0 12px'},{opacity:1,translate:'0 0'}],
          {duration:510,delay:Math.min(i,9)*32,fill:'backwards',easing:'cubic-bezier(.2,.75,.2,1)'})
      }
    }
  }else{
    panel.append(biography(),contactLinks())
  }
  const foot=make('div','panel-foot')
  if(edition.layout!=='atlas')foot.append(button('link',kind==='index'?'Info':'Index',()=>showSheet(kind==='index'?'info':'index'),true))
  if(!document.querySelector('meta[name=project-pages]'))foot.append(button('link','Designs',showPicker,true))
  if(foot.childElementCount)panel.append(foot)
  if(!sheet.open)openDialog(sheet,!!mark)
  if(atlasIndex&&overview)setURL(false,true)
  const tiles=panel.querySelectorAll('.project')
  sheet.scrollTop=mark?.y||0
  let moving
  if(mark){
    const tile=[...tiles].find(el=>el.dataset.slug===mark.slug)
    if(tile){
      const r=tile.getBoundingClientRect()
      if(mark.width!==innerWidth||r.bottom<0||r.top>=innerHeight)
        sheet.scrollTop+=r.top+(r.height-innerHeight)/2
      tile.focus({preventScroll:true})
      moving=carry(source,tile.querySelector('img'))
    }
  }
  sheetY=sheet.scrollTop
  if(prints)sheetObserver=entrance(sheet,tiles,moving)
}
sheet.addEventListener('close',()=>{
  if(sheet.open)return
  sheetObserver?.disconnect()
  dismissals.get(sheet)?.cancel()
  dismissals.delete(sheet)
  sheet.classList.remove('handoff')
})
function showPicker(){
  if(!projects.length)return
  if(picker.open){closeDialog(picker);return}
  if(large.open){releasePrint();large.close();wall.replaceChildren();render(0,previous!==project)}
  const fromIndex=sheet.open&&sheet.classList.contains('prints')&&edition.layout==='atlas'
  if(sheet.open&&!fromIndex)sheet.close()
  const versions=$('#versions')
  versions.replaceChildren()
  editions.forEach(ed=>{
    const b=button('edition',ed.id+' '+ed.name,()=>{
      const same=edition===ed
      if(fromIndex&&!same)sheet.close()
      edition=ed
      if(!spreads())overview=false
      try{localStorage.setItem('gk-edition',ed.id)}catch{}
      if(!same){setURL(true);render(0,true)}
      const compareIndex=overview&&(ed.openIndex||(fromIndex&&ed.layout==='atlas'))
      if(compareIndex&&!sheet.open)showSheet('index')
      closeDialog(picker)
    })
    b.setAttribute('aria-current',String(ed===edition))
    const tiles={pairs:'pair',sequence:'flow',reel:'track',salon:'prints',cover:'bleed',folio:'book',contact:'sheets',stream:'river',atlas:'atlas'}
    const mini=make('span','mini '+(ed.indexStyle||(ed.balanced?'balance':ed.compact?'compact':tiles[ed.layout]||'')))
    const start=position-position%2
    const previews={
      single:[current()],pairs:project.images.slice(start,start+2),
      sequence:[current(),adjacent(1)],reel:[adjacent(-1),current(),adjacent(1)],
      salon:Array.from({length:4},(_,i)=>project.images[wrap(position+i,project.images.length)]),
      cover:[current()],folio:folioOrder().slice(0,2).map(p=>p.images[coverIndex(p)]),
      contact:projects.slice(0,8).map(p=>p.images[coverIndex(p)]),
      stream:[current(),adjacent(1)],atlas:[projects[0],projects[4]||projects[0]].map(p=>p.images[coverIndex(p)])
    }
    const sample=ed.balanced||ed.compact
      ? projects.slice(0,ed.indexStyle==='dense'?14:ed.indexStyle==='register'?6:ed.balanced?3:10).map(p=>p.images[coverIndex(p)])
      : previews[ed.layout]||previews.single
    for(const photo of sample)mini.append(picture(photo,'',true))
    b.append(mini,make('b','',ed.id),document.createTextNode(ed.name))
    versions.append(b)
  })
  $('#share-view').hidden=!/^https?:$/.test(location.protocol)||!!$('.draft-badge')
  $('#share-view').textContent='Copy link'
  openDialog(picker)
  versions.querySelector('[aria-current=true]').focus({preventScroll:true})
}
$('#index').onclick=$('#title').onclick=()=>showSheet('index')
$('#info').onclick=()=>showSheet('info')
$('#back').onclick=$('#series').onclick=closeProject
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
  if(['pageup','pagedown','home','end','arrowup','arrowdown',' '].includes(key))cancelDestination()
  if(dismissals.has(sheet))return
  if(key==='d'&&!e.repeat){e.preventDefault();showPicker();return}
  if(picker.open){
    if(/^[0-9]$/.test(key))$('#versions').children[(Number(key)||10)-1]?.click()
    return
  }
  if(sheet.open)return
  if(key==='escape'&&large.open){e.preventDefault();closeLarge();return}
  if(key==='escape'&&spreads()&&!overview){e.preventDefault();closeProject();return}
  if(key==='f'&&!e.repeat){e.preventDefault();large.open?closeLarge():openLarge(position)}
  if(key==='i'&&!large.open&&!e.repeat)showSheet('index')
  if(large.open&&['arrowup','arrowdown','pageup','pagedown'].includes(key)){
    e.preventDefault();if(!e.repeat)step(key.endsWith('up')?-1:1);return
  }
  if(['arrowleft','arrowright'].includes(key)){
    e.preventDefault()
    const direction=key==='arrowleft'?-1:1
    if(e.shiftKey&&onHome(project)&&projects.length)select(projects[wrap(projects.indexOf(project)+direction,projects.length)],0,direction,true)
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
    if(!e.isPrimary){gesture=null;return}
    if(e.button===0)gesture={x:e.clientX,y:e.clientY,id:e.pointerId}
  })
  surface.addEventListener('pointerup',e=>{
    if(!gesture||e.pointerId!==gesture.id)return
    const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y
    gesture=null
    if(Math.abs(dx)>40&&Math.abs(dx)>1.4*Math.abs(dy)){ignoreClick=Date.now()+320;step(dx<0?1:-1)}
    else if(surface===wall&&Math.abs(dy)>40&&Math.abs(dy)>Math.abs(dx)){ignoreClick=Date.now()+320;step(dy<0?1:-1)}
  })
  surface.addEventListener('pointercancel',()=>gesture=null)
  surface.addEventListener('click',e=>{if(Date.now()<ignoreClick){e.preventDefault();e.stopImmediatePropagation()}},true)
}
window.addEventListener('hashchange',()=>{
  releasePrint()
  for(const d of [picker,sheet,large])if(d.open)d.close()
  openRoute()
})
function openRoute(){
  stateFromURL()
  const index=overview&&edition.layout==='atlas'&&location.hash==='#'+edition.id+'/index'
  render(0,true)
  if(index)showSheet('index',history.state?.fromIndex)
  else setURL()
}
function begin(){
  // Preserve the full lookup for direct URLs. Only home projects participate
  // in the continuous gallery, menu, adjacent-photo navigation and previews.
  // Keep stable links and the original catalogue data in Studio. Apply the
  // same naming rule to future projects, old exports and embedded previews.
  for(const p of projects){
    if(!/\b(?:19|20)\d{2}\b/.test(p.title)&&p.title!=='Etzel/Hirzel Winter')continue
    const name=p.title.replace(/\b(?:19|20)\d{2}\b/g,'').replace(/\s+/g,' ').trim()
      .replace(/^[\u2013\u2014,\s-]+|[\u2013\u2014,\s-]+$/g,'')
    p.title=name==='Etzel/Hirzel Winter'?'Winter':name||p.title
  }
  projects=catalog.filter(onHome)
  openRoute()
  site.removeAttribute('data-loading')
}
if(window.parent!==window&&new URLSearchParams(location.search).has('studio-preview')){
  const receive=e=>{
    if(e.origin!==location.origin||e.source!==window.parent||e.data?.type!=='studio-preview')return
    window.removeEventListener('message',receive)
    window.GK.ordered=true
    projects.splice(0,projects.length,...e.data.catalog.projects)
    projectMap.clear()
    projects.forEach(p=>projectMap.set(p.id,p))
    begin()
  }
  window.addEventListener('message',receive)
  window.parent.postMessage('studio-ready',location.origin)
}else begin()
})()
