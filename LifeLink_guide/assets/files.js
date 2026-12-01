// ファイル辞典（files.html）の検索・絞り込み。データは files-data.js（ビルドで生成）
(function () {
  const files = window.FILES || []
  const layers = window.LAYERS || []
  const order = Object.fromEntries(layers.map((l, i) => [l.id, i]))
  const layerById = Object.fromEntries(layers.map((l) => [l.id, l]))
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

  const search = document.getElementById('fileSearch')
  const chips = document.getElementById('layerChips')
  const rows = document.getElementById('fileRows')
  const count = document.getElementById('fileCount')
  if (!search || !rows) return

  let active = 'all'
  const sorted = files.slice().sort((a, b) => (order[a.layer] - order[b.layer]) || a.file.localeCompare(b.file))

  function chip(id, label, color, n) {
    const style = color ? ` style="--c: var(--k-${color})"` : ''
    return `<button type="button" class="chip-btn${active === id ? ' active' : ''}" data-layer="${id}"${style}>${esc(label)} <span>${n}</span></button>`
  }

  function renderChips() {
    const html = [chip('all', 'すべて', null, files.length)]
    for (const l of layers) {
      const n = files.filter((f) => f.layer === l.id).length
      if (n) html.push(chip(l.id, l.label, l.color, n))
    }
    chips.innerHTML = html.join('')
  }

  function highlight(text, words) {
    let html = esc(text)
    for (const w of words) {
      if (!w) continue
      const re = new RegExp(esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
      html = html.replace(re, (m) => `<mark>${m}</mark>`)
    }
    return html
  }

  function render() {
    const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const list = sorted.filter((f) => {
      if (active !== 'all' && f.layer !== active) return false
      const hay = `${f.file} ${f.desc} ${f.comment}`.toLowerCase()
      return words.every((w) => hay.includes(w))
    })
    count.textContent = `${list.length} 件 / 全 ${files.length} 件`
    rows.innerHTML = list.map((f) => {
      const l = layerById[f.layer] || { label: f.layer, color: 'user' }
      const desc = f.desc || f.comment || ''
      const extra = f.desc && f.comment && f.comment !== f.desc ? `<div class="file-comment">先頭コメント：${highlight(f.comment, words)}</div>` : ''
      return `<tr>
        <td><span class="layer-tag" style="--c: var(--k-${l.color})">${esc(l.label)}</span></td>
        <td class="file-path"><a href="${esc(f.link)}" title="VS Code で開く">${highlight(f.file, words)}</a></td>
        <td class="mono" style="text-align:right">${f.lines}</td>
        <td>${desc ? highlight(desc, words) : '<span class="muted">（説明なし）</span>'}${extra}</td>
      </tr>`
    }).join('')
  }

  chips.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-layer]')
    if (!btn) return
    active = btn.dataset.layer
    renderChips()
    render()
  })
  search.addEventListener('input', render)

  const q = new URLSearchParams(location.search).get('q')
  if (q) search.value = q
  renderChips()
  render()
})()
