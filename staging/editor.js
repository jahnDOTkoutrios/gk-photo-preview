'use strict'
const $=s=>document.querySelector(s), server=$('meta[name=storage]').content==='server'
const grid=$('#grid'),statusLine=$('#status'),title=$('#title')
let catalog,revision,selected,dragged,dirty=false,working=false,undo=[],db,version=0,queue=Promise.resolve(),failed=false
const project=()=>catalog.projects.find(p=>p.id===location.hash.slice(1))
const uid=()=> 'gk-'+crypto.randomUUID()
const media=url=>url.startsWith('data:')?url:'../'+url
function notice(message,error=false){
  statusLine.textContent=message
  statusLine.classList.toggle('error',error)
}
async function api(op,body){
  const config={headers:{'X-Studio':'1'},cache:'no-store'}
  if(body){
    config.method='POST'
    config.body=body instanceof FormData?body:JSON.stringify(body)
  }
  const response=await fetch('../api.php?op='+op,config)
  const data=await response.json()
  if(!response.ok){
    if(response.status===401&&!catalog)$('#login').hidden=false
    throw Error(data.error||'Speichern fehlgeschlagen')
  }
  return data
}
async function local(value){
  if(!db)db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('GK.Studio.'+location.pathname.replace(/index.html$/,''),1)
    req.onupgradeneeded=()=>req.result.createObjectStore('catalog')
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('catalog',value?'readwrite':'readonly'),store=tx.objectStore('catalog')
    const req=value?store.put(value,'draft'):store.get('draft')
    tx.oncomplete=()=>resolve(req.result)
    tx.onabort=()=>reject(Error('Speicherplatz prüfen'))
  })
}
function controls(){
  $('#undo').disabled=working||!undo.length
  $('#publish').disabled=working||failed||!dirty
  $('#add').disabled=working
  $('#preview').disabled=working
  $('#grid').inert=working
  $('.selection').inert=working
  $('.options').inert=working
  title.disabled=working
}
function save(){
  const round=++version,snapshot=structuredClone(catalog)
  notice('Speichert …')
  queue=queue.then(async()=>{
    if(failed&&server)return
    if(server){
      const reply=await api('save',{catalog:snapshot,revision})
      revision=reply.revision
      dirty=reply.dirty
    }else {await local(snapshot);dirty=JSON.stringify(snapshot)!==JSON.stringify(original())}
    failed=false
    if(round===version)notice(server?(dirty?'Entwurf gespeichert':'Veröffentlicht'):'Nur auf diesem Gerät gespeichert')
  }).catch(e=>{failed=true;notice(e.message,true)}).finally(controls)
}
function edit(action,group=false){
  if(!group)undo=[...undo.slice(-19),{catalog:structuredClone(catalog),selected,hash:location.hash}]
  action()
  save()
  controls()
}
function ask(question,detail,label,yes){
  const modal=$('#confirm')
  modal.querySelector('h2').textContent=question
  modal.querySelector('p').textContent=detail
  $('#accept').textContent=label
  $('#accept').onclick=()=>{modal.close();yes()}
  modal.showModal()
}
function choices(select,length,value){
  select.replaceChildren(...Array.from({length},(_,i)=>new Option(i+1,i)))
  select.value=String(value)
}
function move(items,from,to){
  if(from===to||from<0||to<0||to>=items.length)return
  edit(()=>items.splice(to,0,...items.splice(from,1)))
  render()
}
// The whole tile supports desktop drag. Pointer capture on the grip also
// works on touch screens while the rest of the grid scrolls normally.
function startSort(e,tile,items,from){
  if(!e.isPrimary||e.button!==0||working)return
  e.preventDefault()
  const grip=e.currentTarget, startX=e.clientX,startY=e.clientY
  let to=from,ghost,frame,x=startX,y=startY
  grip.setPointerCapture(e.pointerId)
  tile.draggable=false
  const paint=()=>{
    const dy=y<100?-12:y>innerHeight-90?12:0
    if(dy)window.scrollBy(0,dy)
    const over=document.elementFromPoint(x,y)?.closest('.tile')
    for(const child of grid.children)child.classList.remove('target','after')
    to=over?[...grid.children].indexOf(over):from
    if(to>=0&&to!==from)over.classList.add(from<to?'after':'target')
    ghost.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%)'
    frame=dy?requestAnimationFrame(paint):null
  }
  grip.onpointermove=event=>{
    x=event.clientX;y=event.clientY
    if(!ghost){
      if(Math.hypot(x-startX,y-startY)<5)return
      ghost=tile.querySelector('img').cloneNode()
      ghost.className='moving'
      ghost.loading='eager'
      document.body.append(ghost)
      tile.classList.add('dragged')
    }
    cancelAnimationFrame(frame);paint()
  }
  const finish=event=>{
    cancelAnimationFrame(frame)
    grip.onpointermove=grip.onpointerup=grip.onlostpointercapture=null
    tile.draggable=true
    ghost?.remove()
    for(const child of grid.children)child.classList.remove('target','after','dragged')
    if(!ghost)return
    tile.addEventListener('click',event=>{event.preventDefault();event.stopImmediatePropagation()},{once:true,capture:true,signal:AbortSignal.timeout(350)})
    if(event.type==='pointerup'&&to>=0&&to!==from){
      selected=items[from].id
      move(items,from,to)
    }
  }
  grip.onpointerup=grip.onlostpointercapture=finish
}
function choose(p,id){
  selected=id
  choices($('#place'),p.images.length,p.images.findIndex(i=>i.id===selected))
  $('#cover').disabled=p.cover===selected
  $('#cover').textContent=p.cover===selected?'Titelbild':'Als Titelbild'
  $('#remove').disabled=p.images.length===1
  for(const tile of grid.children)tile.setAttribute('aria-pressed',tile.dataset.id===id)
}
function render(){
  const p=project(),items=p?p.images:catalog.projects
  $('#back').hidden=title.hidden=$('.selection').hidden=$('.options').hidden=!p
  $('#heading').hidden=!!p
  $('#amount').textContent=items.length
  $('#add').textContent=p?'Bilder hinzufügen':'Neues Projekt'
  grid.classList.toggle('photos',!!p)
  if(p){
    title.value=p.title
    $('#visibility').value=p.visibility||'home'
    $('#copy-link').hidden=!server
    $('#link-note').hidden=p.visibility!=='link'
    choices($('#position'),catalog.projects.length,catalog.projects.indexOf(p))
    $('#archive').disabled=catalog.projects.length<2
    if(!items.some(i=>i.id===selected))selected=items[0].id
  }
  grid.replaceChildren(...items.map((item,n)=>{
    const tile=document.createElement(p?'button':'a')
    tile.className='tile'
    tile.dataset.id=item.id
    if(!p)tile.href='#'+item.id
    else tile.onclick=()=>choose(p,item.id)
    const image=p?item:item.images.find(i=>i.id===item.cover)
    const img=new Image()
    img.alt=image.alt||''
    img.loading=n>11?'lazy':'eager'
    img.draggable=false
    img.src=media(image.thumb||image.src)
    const meta=document.createElement('span'),name=document.createElement('span'),note=document.createElement('small')
    name.textContent=p?String(n+1).padStart(2,'0'):item.title
    note.textContent=p?(p.cover===item.id?'Titelbild':''):item.images.length+(item.images.length===1?' Bild':' Bilder')
    if(!p&&item.visibility==='index')note.textContent+=' · Nur Index'
    if(!p&&item.visibility==='link')note.textContent+=' · Nur per Link'
    meta.className='meta'
    const grip=document.createElement('span')
    grip.className='grip'
    grip.title='Zum Sortieren ziehen'
    grip.setAttribute('aria-hidden','true')
    grip.onpointerdown=e=>startSort(e,tile,items,n)
    meta.append(grip,name,note)
    tile.append(img,meta)
    tile.draggable=true
    tile.ondragstart=e=>{dragged=n;e.dataTransfer.setData('text/plain',item.id);tile.classList.add('dragged')}
    tile.ondragover=e=>{if(dragged==null)return;e.preventDefault();if(n!==dragged)tile.classList.add(dragged<n?'after':'target')}
    tile.ondragleave=()=>tile.classList.remove('after','target')
    tile.ondragend=()=>{dragged=null;tile.classList.remove('dragged')}
    tile.ondrop=e=>{e.preventDefault();if(dragged!=null){selected=items[dragged].id;move(items,dragged,n);dragged=null}}
    return tile
  }))
  if(p)choose(p,selected)
  controls()
}
let typing=false
title.oninput=()=>{
  const name=title.value.trim(),p=project()
  if(!name||name===p.title)return
  edit(()=>p.title=name,typing)
  typing=true
}
title.onblur=()=>{typing=false;if(project())title.value=project().title}
title.onkeydown=e=>{if(e.key==='Enter')title.blur()}
$('#visibility').onchange=e=>{
  edit(()=>project().visibility=e.target.value)
  render()
}
$('#copy-link').onclick=async()=>{
  const url=new URL('../project.php',location.href)
  url.searchParams.set('id',project().id)
  try{
    await navigator.clipboard.writeText(url.href)
    notice('Link kopiert. Änderungen gelten nach dem Veröffentlichen.')
  }catch{window.prompt('Projektlink',url.href)}
}
$('#position').onchange=e=>move(catalog.projects,catalog.projects.indexOf(project()),+e.target.value)
$('#place').onchange=e=>move(project().images,project().images.findIndex(i=>i.id===selected),+e.target.value)
$('#cover').onclick=()=>{edit(()=>project().cover=selected);render()}
$('#remove').onclick=()=>{
  const p=project()
  if(p.images.length<2)return
  edit(()=>{p.images=p.images.filter(i=>i.id!==selected);if(p.cover===selected)p.cover=p.images[0].id})
  render()
}
$('#archive').onclick=()=>{
  const p=project()
  ask('Projekt entfernen?',p.title+' wird aus dem Entwurf entfernt.','Entfernen',()=>{
    edit(()=>catalog.projects=catalog.projects.filter(item=>item!==p))
    location.hash='projects'
  })
}
$('#undo').onclick=()=>{
  const previous=undo.pop()
  if(!previous)return
  catalog=previous.catalog
  selected=previous.selected
  if(previous.hash!==location.hash)location.hash=previous.hash
  render()
  save()
}
async function photo(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>40000000)throw Error('Bitte JPEG, PNG oder WebP bis 40 MB wählen.')
  const image=await createImageBitmap(file,{imageOrientation:'from-image'})
  try{
    const canvas=document.createElement('canvas')
    const draw=max=>{
      const scale=Math.min(1,max/Math.max(image.width,image.height))
      canvas.width=Math.max(1,Math.round(image.width*scale))
      canvas.height=Math.max(1,Math.round(image.height*scale))
      const ctx=canvas.getContext('2d')
      ctx.imageSmoothingQuality='high'
      ctx.fillStyle='#fff'
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(image,0,0,canvas.width,canvas.height)
    }
    draw(2880)
    if(server){
      const data=new FormData()
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94))
      if(!blob)throw Error('Bild konnte nicht gelesen werden')
      data.append('image',blob,'foto.jpg')
      return (await api('upload',data)).image
    }
    const result={id:uid(),width:canvas.width,height:canvas.height,src:canvas.toDataURL('image/jpeg',.89)}
    draw(560)
    result.thumb=canvas.toDataURL('image/jpeg',.82)
    return result
  }finally{image.close()}
}
async function add(files,p,name){
  if(!files.length||working)return
  working=true
  controls()
  const images=[]
  try{
    await queue
    for(const file of [...files].sort((a,b)=>a.name.localeCompare(b.name,'de',{numeric:true}))){
      notice('Bild '+(images.length+1)+' von '+files.length+' …')
      images.push(await photo(file))
    }
    const entry=p||{id:uid(),title:name,images:[],cover:images[0].id}
    edit(()=>{entry.images.push(...images);if(!p)catalog.projects.push(entry)})
    selected=images[0].id
    location.hash=entry.id
  }catch(e){notice(e.message,true)}
  finally{working=false;render()}
}
$('#add').onclick=()=>{if(project())$('#files').click();else $('#new').showModal()}
$('#files').onchange=e=>{add([...e.target.files],project());e.target.value=''}
$('#create').onsubmit=e=>{
  e.preventDefault()
  const name=$('#name').value.trim()
  if(!name)return
  const input=[...$('#initial').files]
  $('#new').close()
  add(input,null,name)
  e.target.reset()
}
for(const button of document.querySelectorAll('[data-dismiss]'))button.onclick=()=>button.closest('dialog').close()
const proof=$('#proof'),frame=$('#proof iframe')
$('#preview').onclick=()=>{
  const p=project()
  frame.src='../index.html?studio-preview#15'+(p?'/'+p.id+'/'+p.cover:'')
  proof.showModal()
}
window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==frame.contentWindow||event.data!=='studio-ready'||!proof.open)return
  frame.contentWindow.postMessage({type:'studio-preview',catalog},location.origin)
})
proof.onclose=()=>frame.src='about:blank'
$('#export').onclick=()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(catalog,null,2)],{type:'application/json'}))
  const link=document.createElement('a')
  link.download='george-koutrios.json';link.href=url;link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
async function action(op){
  working=true;controls()
  try{
    await queue
    if(failed)throw Error('Bitte zuerst den Entwurf sichern und neu laden.')
    const next=await api(op,{revision})
    if(op==='restore')undo.push({catalog,selected,hash:location.hash})
    load(next)
  }catch(e){notice(e.message,true)}
  finally{working=false;controls()}
}
$('#publish').onclick=()=>server?
  ask('Auf Staging veröffentlichen?','Die bisherige Version bleibt wiederherstellbar.','Veröffentlichen',()=>action('publish')):
  ask('Entwurf zurücksetzen?','Nur der lokale Entwurf wird zurückgesetzt.','Zurücksetzen',async()=>{
    edit(()=>catalog=original())
    location.hash='projects';render()
  })
$('#restore').onclick=()=>ask('Letzte Version laden?','Die letzte Veröffentlichung wird als Entwurf geöffnet.','Laden',()=>action('restore'))
$('#logout').onclick=async()=>{await queue;await api('logout',{});location.reload()}
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0)})
window.addEventListener('beforeunload',e=>{if(working||failed||statusLine.textContent==='Speichert …'){e.preventDefault();e.returnValue=''}})
function original(){
  const source=structuredClone(window.GK.projects)
  const order=['chaserrugg-2025','paris-2025','lissabon-2022','nyc-2','museum','amden','etzel_hirzel-winter-2023','hamburg']
  const first=order.map(id=>source.find(p=>p.id===id)).filter(Boolean)
  return {ordered:true,projects:first.concat(source.filter(p=>!first.includes(p)))}
}
function load(data){
  catalog=data.catalog
  // Match the public edit on already installed catalogues, without writing
  // anything to the server on login or overriding a custom project name.
  const names=new Map([['Chäserrugg 2025','Chäserrugg'],['Lissabon 2022','Lissabon'],
    ['Paris 2025','Paris'],['Etzel/Hirzel Winter 2023','Winter']])
  for(const entry of catalog.projects)if(names.has(entry.title))entry.title=names.get(entry.title)
  revision=data.revision
  dirty=server?data.dirty:JSON.stringify(catalog)!==JSON.stringify(original())
  $('#app').hidden=false
  $('#login').hidden=true
  $('#logout').hidden=!server
  $('#restore').hidden=!data.restore
  if(!server)$('#publish').textContent='Zurücksetzen'
  notice(server?(dirty?'Entwurf gespeichert':'Veröffentlicht'):'Entwurf auf diesem Gerät')
  render()
}
$('#login').onsubmit=async e=>{
  e.preventDefault()
  try{load(await api('login',{password:e.target.password.value})); e.target.reset()}
  catch(err){$('#login p').textContent=err.message}
}
async function start(){
  if(server){
    try{load(await api('read'))}
    catch(e){$('#login').hidden=false;$('#login p').textContent=e.message}
  }else{
    try{load({catalog:await local()||original()})}
    catch{load({catalog:original()});notice('Lokaler Speicher nicht verfügbar',true)}
  }
}
start()
