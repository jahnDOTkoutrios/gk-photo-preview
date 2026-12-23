'use strict'

// Drafts contain only the three editable fields. Source files stay in the catalogue.
function snapshot(projects) {
  return Object.fromEntries(projects.map(p => [p.id, {
    title: p.title, cover: p.cover || p.images[0]?.id, order: p.images.map(img => img.id)
  }]))
}

function validDraft(base, draft) {
  return draft && Object.keys(draft).length === Object.keys(base).length &&
    Object.entries(base).every(([id, p]) => {
      const edit = draft[id]
      return typeof edit?.title === 'string' && edit.title.trim() && p.order.includes(edit.cover) &&
        Array.isArray(edit.order) && edit.order.length === p.order.length &&
        new Set(edit.order).size === p.order.length && edit.order.every(k => p.order.includes(k))
    })
}

// The previous catalogue must still be an exact prefix, including image order.
// Added projects begin unedited, even when undoing an older edit.
function restoreDraft(base, saved) {
  if (!saved?.base) return null
  const count = Object.keys(saved.base).length
  const prefix = Object.fromEntries(Object.entries(base).slice(0, count))
  if (!count || JSON.stringify(saved.base) !== JSON.stringify(prefix) ||
      !validDraft(prefix, saved.draft)) return null
  const draft = { ...base, ...saved.draft }
  const history = (Array.isArray(saved.history) ? saved.history : [])
    .filter(item => validDraft(prefix, item?.data))
    .map(item => ({ ...item, data: { ...base, ...item.data } }))
  if (!history.length) history.push({ data: base })
  return { base, draft, history }
}

function patch(base, draft) {
  const projects = Object.create(null)
  for (const [id, p] of Object.entries(base)) {
    const change = {}
    for (const key of ['title', 'cover', 'order']) {
      if (JSON.stringify(p[key]) !== JSON.stringify(draft[id][key])) change[key] = draft[id][key]
    }
    if (Object.keys(change).length) projects[id] = change
  }
  return { projects }
}

function moved(order, id, index) {
  const result = order.filter(k => k !== id)
  result.splice(index, 0, id)
  return result
}

function start(projects) {
  const el = id => document.getElementById(id)
  const grid = document.querySelector('.photos')
  const list = document.querySelector('.projects')
  const viewer = document.querySelector('dialog')
  const title = el('title')
  const position = el('position')
  const base = snapshot(projects)
  const key = 'gk.studio.1:' + location.pathname
  const local = 'Entwurf nur auf diesem Gerät'
  const temporary = 'Entwurf nur bis zum Schliessen dieses Fensters'
  let status = local
  let draft = base, history = [], project, selected, dragged, editing = false

  function download(payload, name = 'george-koutrios.changes.json') {
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], {type:'application/json'}))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }

  function offerPrevious(data) {
    if (!data || !validDraft(data.base, data.draft)) return
    el('conflict').hidden = false
    el('conflict').querySelector('button').onclick = () => download(patch(data.base, data.draft), 'frueher.changes.json')
  }
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    const restored = restoreDraft(base, saved)
    if (restored) {
      draft = restored.draft
      history = restored.history
      if (Object.keys(saved.base).length < projects.length) {
        localStorage.setItem(key, JSON.stringify(restored))
      }
    } else if (saved) {
      localStorage.setItem(key + '.previous', JSON.stringify(saved))
      localStorage.removeItem(key)
    }
    offerPrevious(JSON.parse(localStorage.getItem(key + '.previous')))
  } catch {
    status = temporary
  }

  function updateActions(save = false) {
    const dirty = Object.keys(patch(base, draft).projects).length > 0
    if (save) {
      try {
        if (dirty || history.length) localStorage.setItem(key, JSON.stringify({base, draft, history}))
        else localStorage.removeItem(key)
        status = local
      } catch {
        status = temporary
      }
    }
    el('status').textContent = dirty && status === local ? 'Entwurf auf diesem Gerät gespeichert' : status
    el('preview').hidden = status === temporary
    el('preview').hash = project ? '01/' + project.id + '/' + draft[project.id].cover : ''
    el('export').disabled = !dirty
    el('undo').disabled = !history.length
  }

  function change(fields, group = false) {
    const id = project.id
    const next = { ...draft, [id]: { ...draft[id], ...fields } }
    if (JSON.stringify(next[id]) === JSON.stringify(draft[id])) return
    if (!group || !editing) history = [...history.slice(-29), { data: draft, id, selected }]
    editing = group
    draft = next
    updateActions(true)
  }

  function imageFor(p, id) { return p.images.find(img => img.id === id) }

  function thumbnail(photo) {
    const image = new Image()
    image.width = photo.width
    image.height = photo.height
    image.loading = 'lazy'
    image.alt = photo.alt || ''
    image.draggable = false
    image.src = '../' + (photo.thumb || photo.src)
    return image
  }

  function meta(left, right) {
    const row = document.createElement('div')
    row.className = 'meta'
    const a = document.createElement('span')
    const b = document.createElement('span')
    a.textContent = left
    b.textContent = right
    b.className = 'quantity'
    row.append(a, b)
    return row
  }

  function overview() {
    list.replaceChildren(...projects.map(p => {
      const d = draft[p.id]
      const a = document.createElement('a')
      a.href = '#' + encodeURIComponent(p.id)
      a.append(thumbnail(imageFor(p, d.cover)), meta(d.title, d.order.length + (d.order.length === 1 ? ' Bild' : ' Bilder')))
      return a
    }))
  }

  function select(id, focus = false) {
    selected = id
    const d = draft[project.id]
    position.value = d.order.indexOf(id) + 1
    el('cover').disabled = d.cover === id
    el('cover').textContent = d.cover === id ? 'Titelbild' : 'Als Titelbild'
    for (const b of grid.children) {
      const active = b.dataset.id === id
      b.setAttribute('aria-pressed', active)
      if (active && focus) {
        b.focus({ preventScroll: true })
        b.scrollIntoView({ block: 'nearest' })
      }
    }
  }

  function clearDrag() {
    dragged = null
    for (const b of grid.children) b.classList.remove('moving', 'target', 'after')
  }

  function reorder(id, index) {
    const order = draft[project.id].order
    if (index < 0 || index >= order.length) return
    selected = id
    change({order: moved(order, id, index)})
    renderPhotos(true)
  }

  function renderPhotos(focus = false) {
    const d = draft[project.id]
    position.replaceChildren(...d.order.map((_, i) => new Option(i + 1, i + 1)))
    el('total').textContent = 'von ' + d.order.length
    grid.replaceChildren(...d.order.map((id, index) => {
      const b = document.createElement('button')
      const label = id === d.cover ? 'Titelbild' : ''
      b.className = 'photo'
      b.dataset.id = id
      b.setAttribute('aria-label', 'Bild ' + (index + 1) + (label ? ', ' + label : ''))
      b.draggable = true
      b.append(thumbnail(imageFor(project, id)), meta(index + 1, label))
      b.onclick = () => select(id)
      b.ondblclick = openViewer
      b.ondragstart = e => {
        dragged = id
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', id)
        b.classList.add('moving')
      }
      b.ondragover = e => {
        if (!dragged || dragged === id) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        b.classList.add(d.order.indexOf(dragged) < index ? 'after' : 'target')
      }
      b.ondragleave = () => b.classList.remove('target', 'after')
      b.ondragend = clearDrag
      b.ondrop = e => {
        e.preventDefault()
        if (dragged) reorder(dragged, index)
        clearDrag()
      }
      return b
    }))
    select(selected, focus)
  }

  function show() {
    if (viewer.open) viewer.close()
    project = projects.find(p => encodeURIComponent(p.id) === location.hash.slice(1))
    el('preview').hash = project ? '01/' + project.id + '/' + draft[project.id].cover : ''
    el('overview').hidden = !!project
    el('project').hidden = !project
    document.title = (project ? draft[project.id].title : 'Projekte') + ' · George Koutrios'
    if (!project) return overview()
    const d = draft[project.id]
    title.value = d.title
    title.removeAttribute('aria-invalid')
    selected = d.order[0]
    renderPhotos()
  }

  function openViewer() {
    const photo = imageFor(project, selected)
    const d = draft[project.id]
    const count = (d.order.indexOf(selected) + 1) + ' / ' + d.order.length
    el('count').textContent = count
    el('full').src = '../' + photo.src
    el('full').alt = photo.alt || d.title + ' ' + count
    el('caption').textContent = photo.caption || d.title
    if (!viewer.open) viewer.showModal()
  }
  function step(by) {
    const order = draft[project.id].order
    select(order[(order.indexOf(selected) + by + order.length) % order.length])
    openViewer()
  }
  el('enlarge').onclick = openViewer
  el('full').onclick = el('close').onclick = () => viewer.close()
  el('previous').onclick = () => step(-1)
  el('next').onclick = () => step(1)
  viewer.onkeydown = e => {
    if (e.key === 'ArrowLeft') step(-1)
    if (e.key === 'ArrowRight') step(1)
  }
  viewer.onclose = () => { if (project && selected) select(selected, true) }

  el('cover').onclick = () => {
    change({ cover: selected })
    renderPhotos(true)
  }
  position.onchange = () => reorder(selected, Number(position.value) - 1)
  let beforeEdit
  title.onfocus = () => { beforeEdit = title.value }
  title.oninput = () => {
    const value = title.value.trim()
    title.setAttribute('aria-invalid', !value)
    if (value) change({title: value}, true)
  }
  title.onblur = () => {
    title.value = draft[project.id].title
    title.removeAttribute('aria-invalid')
    editing = false
  }
  title.onkeydown = e => {
    if (e.key === 'Escape' && editing) {
      change({title: beforeEdit}, true)
      history.pop()
      updateActions(true)
    }
    if (e.key === 'Enter' || e.key === 'Escape') title.blur()
  }
  el('undo').onclick = () => {
    const last = history.pop()
    if (!last) return
    draft = last.data
    updateActions(true)
    if (last.id && project && project.id !== last.id) {
      location.hash = encodeURIComponent(last.id)
    } else if (project) {
      selected = last.selected || selected
      title.value = draft[project.id].title
      renderPhotos(true)
    } else overview()
  }
  el('export').onclick = () => download(patch(base, draft))
  window.addEventListener('hashchange', () => { show(); window.scrollTo(0, 0) })
  show()
  updateActions()
}

if (window.GK?.projects?.length) start(window.GK.projects)
else document.querySelector('main').textContent = 'Der Katalog konnte nicht geladen werden.'
