// 図・グラフの共通部品（外部ライブラリなし・SVG）。各ページの図は assets/viz-<ページ名>.js で
//   VIZ.register('名前', (el, data) => { ... }) と登録し、本文の <div data-viz="名前"></div> に描く。
// 数字は window.VIZDATA（ビルド時に実際のコードから作る assets/viz-data.js）から読む。
;(function () {
  'use strict'
  const SVGNS = 'http://www.w3.org/2000/svg'

  // 色：グラフは dataviz の検証済みパレット、図の「層」は資料全体の層の色と同じ
  const C = {
    surface: '#ffffff',
    ink: '#191919',
    ink2: '#666666',
    grid: '#e7e7e7',
    axis: '#c2c2c2',
    series: ['#257de0', '#f47230', '#00b894', '#f2a600'],
    status: { good: '#0aac23', warning: '#fbb315', serious: '#f18a59', critical: '#dc3c3d' },
    statusText: { good: '#006c10', warning: '#8a5a00', serious: '#9a3b12', critical: '#b4232a' },
    layer: {
      user: '#64748b', view: '#2563eb', lib: '#0891b2', net: '#475569', router: '#d97706',
      controller: '#ea580c', service: '#7c3aed', model: '#16a34a', db: '#a16207', ext: '#dc2626',
    },
    seq: ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'],
  }
  const ITEMS = [
    { key: 'sleep', label: '睡眠', color: C.series[0] },
    { key: 'meal', label: '食事', color: C.series[1] },
    { key: 'exercise', label: '運動', color: C.series[2] },
    { key: 'work', label: 'ワーク', color: C.series[3] },
  ]
  const LAYER_LABEL = {
    user: 'ユーザー', view: '画面（React）', lib: 'フロントの共通処理', net: '通信・Vite', router: 'ルーティング',
    controller: 'コントローラ', service: 'サービス', model: 'モデル', db: 'DB', ext: '外部サービス',
  }

  // ------------------------------------------------------------ DOM の小道具
  function s(tag, attrs = {}, parent) {
    const node = document.createElementNS(SVGNS, tag)
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue
      if (k === 'text') node.textContent = v
      else node.setAttribute(k, v)
    }
    if (parent) parent.appendChild(node)
    return node
  }
  function h(tag, attrs = {}, children = []) {
    const node = document.createElement(tag)
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue
      if (k === 'text') node.textContent = v
      else if (k === 'html') node.innerHTML = v // 資料の中で書いた固定の文だけに使う
      else if (k === 'class') node.className = v
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v)
      else node.setAttribute(k, v)
    }
    for (const c of [].concat(children)) if (c !== null && c !== undefined) node.append(c)
    return node
  }
  const ctx = document.createElement('canvas').getContext('2d')
  function textW(text, size = 12, weight = 400) {
    ctx.font = `${weight} ${size}px "Yu Gothic UI", "Meiryo UI", "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif`
    return ctx.measureText(String(text)).width
  }
  const fmt = {
    n(v, d = 0) { return v === null || v === undefined || Number.isNaN(v) ? '—' : Number(v).toLocaleString('ja-JP', { maximumFractionDigits: d, minimumFractionDigits: d }) },
    bytes(b) { return b >= 1024 * 1024 ? `${fmt.n(b / 1024 / 1024, b % (1024 * 1024) ? 1 : 0)}MB` : `${fmt.n(b / 1024)}KB` },
    signed(v) { return `${v > 0 ? '+' : v < 0 ? '−' : '±'}${fmt.n(Math.abs(v))}` },
    compact(v) { return v >= 10000 ? `${fmt.n(v / 10000, v % 10000 ? 1 : 0)}万` : fmt.n(v) },
  }

  // ------------------------------------------------------------ ツールチップ（値が先、名前があと）
  const tip = h('div', { class: 'viz-tip', role: 'status' })
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(tip))
  function showTip(evt, rows, title) {
    tip.replaceChildren()
    if (title) tip.append(h('div', { class: 'viz-tip-title', text: title }))
    for (const r of rows) {
      const row = h('div', { class: 'viz-tip-row' })
      if (r.color) row.append(h('span', { class: 'viz-tip-key', style: `background:${r.color}` }))
      row.append(h('b', { text: r.value }))
      if (r.label) row.append(h('span', { text: r.label }))
      tip.append(row)
    }
    tip.style.display = 'block'
    let x, y
    if (evt && 'clientX' in evt && evt.clientX) { x = evt.clientX; y = evt.clientY } else {
      const b = (evt.target || evt).getBoundingClientRect()
      x = b.left + b.width / 2; y = b.top
    }
    const w = tip.offsetWidth
    const hh = tip.offsetHeight
    tip.style.left = `${Math.min(window.innerWidth - w - 8, Math.max(8, x + 14))}px`
    tip.style.top = `${y - hh - 12 < 8 ? y + 18 : y - hh - 12}px`
  }
  function hideTip() { tip.style.display = 'none' }
  // マーク（SVG 要素）にツールチップを付ける。キーボードでも出る
  function attachTip(node, rowsFn, title) {
    node.setAttribute('tabindex', '0')
    const show = (e) => { const r = rowsFn(); showTip(e, r.rows || r, r.title || title) }
    node.addEventListener('pointerenter', show)
    node.addEventListener('pointermove', show)
    node.addEventListener('pointerleave', hideTip)
    node.addEventListener('focus', show)
    node.addEventListener('blur', hideTip)
  }

  // ------------------------------------------------------------ 凡例・表で見る
  function legend(items, kind = 'line') {
    return h('div', { class: 'viz-legend' }, items.map((it) =>
      h('span', { class: 'viz-legend-item' }, [h('span', { class: `viz-key viz-key-${kind}`, style: `background:${it.color}` }), it.label])))
  }
  function table(headers, rows, summary = '表で見る（数値）') {
    const t = h('table', { class: 'viz-data-table' }, [
      h('thead', {}, h('tr', {}, headers.map((x) => h('th', { text: x })))),
      h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c) => h('td', { text: c }))))),
    ])
    return h('details', { class: 'viz-table' }, [h('summary', { text: summary }), t])
  }

  // ------------------------------------------------------------ 折れ線グラフ（1軸・十字線つき）
  //  o: { x:{min,max,ticks,fmt,label}, y:{min,max,ticks,fmt,label}, series:[{name,color,points:[[x,y]]}],
  //       refs:[{y,label}], vrefs:[{x,label}], markers:[{x,y,color,label}], height, endLabels, step }
  function lineChart(el, o) {
    el.replaceChildren()
    const W = o.width || 760
    const H = o.height || 300
    const endLabels = o.endLabels !== false
    const M = { l: 58, r: endLabels ? 128 : 24, t: 18, b: 46 }
    const pw = W - M.l - M.r
    const ph = H - M.t - M.b
    const xs = (v) => M.l + ((v - o.x.min) / (o.x.max - o.x.min)) * pw
    const ys = (v) => M.t + ph - ((v - o.y.min) / (o.y.max - o.y.min)) * ph
    if (o.series.length > 1) el.append(legend(o.series.map((sr) => ({ label: sr.name, color: sr.color }))))
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'viz-svg', role: 'img', 'aria-label': o.aria || '' })
    el.append(svg)
    // 目盛り（横の細い線）
    for (const t of o.y.ticks) {
      s('line', { x1: M.l, x2: M.l + pw, y1: ys(t), y2: ys(t), class: t === o.y.min ? 'viz-axis' : 'viz-grid' }, svg)
      s('text', { x: M.l - 8, y: ys(t) + 4, 'text-anchor': 'end', class: 'viz-tick', text: (o.y.fmt || fmt.n)(t) }, svg)
    }
    for (const t of o.x.ticks) {
      s('line', { x1: xs(t), x2: xs(t), y1: M.t + ph, y2: M.t + ph + 4, class: 'viz-axis' }, svg)
      s('text', { x: xs(t), y: M.t + ph + 18, 'text-anchor': 'middle', class: 'viz-tick', text: (o.x.fmt || fmt.n)(t) }, svg)
    }
    if (o.x.label) s('text', { x: M.l + pw / 2, y: H - 6, 'text-anchor': 'middle', class: 'viz-axis-title', text: o.x.label }, svg)
    if (o.y.label) s('text', { x: 14, y: M.t + ph / 2, transform: `rotate(-90 14 ${M.t + ph / 2})`, 'text-anchor': 'middle', class: 'viz-axis-title', text: o.y.label }, svg)
    for (const r of o.refs || []) {
      s('line', { x1: M.l, x2: M.l + pw, y1: ys(r.y), y2: ys(r.y), class: 'viz-ref' }, svg)
      if (r.label) s('text', { x: M.l + 6, y: ys(r.y) - 6, class: 'viz-ref-label', text: r.label }, svg)
    }
    for (const r of o.vrefs || []) {
      s('line', { x1: xs(r.x), x2: xs(r.x), y1: M.t, y2: M.t + ph, class: 'viz-ref' }, svg)
      if (r.label) s('text', { x: xs(r.x) + 5, y: M.t + 12, class: 'viz-ref-label', text: r.label }, svg)
    }
    // 線
    for (const sr of o.series) {
      const d = sr.points.map(([x, y], i) => `${i ? 'L' : 'M'}${xs(x).toFixed(1)},${ys(y).toFixed(1)}`).join('')
      if (sr.area) s('path', { d: `${d}L${xs(sr.points.at(-1)[0])},${ys(o.y.min)}L${xs(sr.points[0][0])},${ys(o.y.min)}Z`, fill: sr.color, 'fill-opacity': 0.1 }, svg)
      s('path', { d, class: 'viz-line', stroke: sr.color, 'stroke-dasharray': sr.dash || null }, svg)
    }
    // 線の端の名前（重なるときは凡例とツールチップに任せる）
    if (endLabels) {
      const ends = o.series.map((sr) => ({ sr, y: ys(sr.points.at(-1)[1]) })).sort((a, b) => a.y - b.y)
      let lastY = -99
      for (const e of ends) {
        if (e.y - lastY < 15) continue
        lastY = e.y
        const px = xs(e.sr.points.at(-1)[0])
        s('line', { x1: px + 6, x2: px + 18, y1: e.y, y2: e.y, stroke: e.sr.color, 'stroke-width': 2, 'stroke-linecap': 'round' }, svg)
        s('text', { x: px + 22, y: e.y + 4, class: 'viz-end-label', text: e.sr.name }, svg)
      }
    }
    for (const m of o.markers || []) {
      s('circle', { cx: xs(m.x), cy: ys(m.y), r: 5, fill: m.color || C.ink, class: 'viz-dot' }, svg)
      if (m.label) {
        const right = xs(m.x) < M.l + pw - 120
        s('text', { x: xs(m.x) + (right ? 10 : -10), y: ys(m.y) - 9, 'text-anchor': right ? 'start' : 'end', class: 'viz-mark-label', text: m.label }, svg)
      }
    }
    // 十字線：ポインタの X に一番近い点を、すべての系列で読む
    const cross = s('line', { y1: M.t, y2: M.t + ph, class: 'viz-cross', visibility: 'hidden' }, svg)
    const dots = o.series.map((sr) => s('circle', { r: 4.5, fill: sr.color, class: 'viz-dot', visibility: 'hidden' }, svg))
    const hit = s('rect', { x: M.l, y: M.t, width: pw, height: ph, fill: 'transparent', tabindex: 0 }, svg)
    const toSvgX = (evt) => {
      const b = svg.getBoundingClientRect()
      return ((evt.clientX - b.left) / b.width) * W
    }
    const showAt = (evt, xv) => {
      const rows = []
      o.series.forEach((sr, i) => {
        let best = sr.points[0]
        for (const p of sr.points) if (Math.abs(p[0] - xv) < Math.abs(best[0] - xv)) best = p
        dots[i].setAttribute('cx', xs(best[0])); dots[i].setAttribute('cy', ys(best[1])); dots[i].setAttribute('visibility', 'visible')
        rows.push({ value: (o.y.fmt || fmt.n)(best[1]), label: sr.name, color: sr.color })
        if (i === 0) { cross.setAttribute('x1', xs(best[0])); cross.setAttribute('x2', xs(best[0])); xv = best[0] }
      })
      cross.setAttribute('visibility', 'visible')
      showTip(evt, rows, `${o.x.label || 'x'}：${(o.x.fmtTip || o.x.fmt || fmt.n)(xv)}`)
    }
    hit.addEventListener('pointermove', (e) => {
      const xv = o.x.min + ((toSvgX(e) - M.l) / pw) * (o.x.max - o.x.min)
      showAt(e, Math.max(o.x.min, Math.min(o.x.max, xv)))
    })
    hit.addEventListener('pointerleave', () => { hideTip(); cross.setAttribute('visibility', 'hidden'); dots.forEach((d) => d.setAttribute('visibility', 'hidden')) })
    if (o.table) el.append(table(o.table.headers, o.table.rows))
    return svg
  }

  // ------------------------------------------------------------ 横棒グラフ（値は棒の先）
  //  o: { rows:[{label,value,sub,color,note}], fmt, log:{min}, max, labelW, unit }
  function hbar(el, o) {
    el.replaceChildren()
    const rows = o.rows
    const W = o.width || 760
    const rowH = 34
    const labelW = o.labelW || 170
    const M = { t: 6, r: 90, b: o.log ? 28 : 8 }
    const pw = W - labelW - M.r
    const H = M.t + rows.length * rowH + M.b
    const max = o.max || Math.max(...rows.map((r) => r.value))
    const scale = o.log
      ? (v) => (v <= o.log.min ? 0 : (Math.log10(v) - Math.log10(o.log.min)) / (Math.log10(max) - Math.log10(o.log.min)) * pw)
      : (v) => (v / max) * pw
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'viz-svg', role: 'img', 'aria-label': o.aria || '' })
    el.append(svg)
    if (o.log) {
      for (let p = Math.log10(o.log.min); p <= Math.log10(max) + 1e-9; p += 1) {
        const v = 10 ** p
        const x = labelW + scale(v)
        s('line', { x1: x, x2: x, y1: M.t, y2: H - M.b, class: 'viz-grid' }, svg)
        s('text', { x, y: H - 8, 'text-anchor': 'middle', class: 'viz-tick', text: fmt.compact(v) }, svg)
      }
    }
    s('line', { x1: labelW, x2: labelW, y1: M.t, y2: H - M.b, class: 'viz-axis' }, svg)
    rows.forEach((r, i) => {
      const cy = M.t + i * rowH + rowH / 2
      s('text', { x: labelW - 10, y: cy + 4, 'text-anchor': 'end', class: 'viz-row-label', text: r.label }, svg)
      const w = Math.max(r.value > 0 ? 2 : 0, scale(r.value))
      const bh = 18
      const rr = Math.min(4, w)
      const x0 = labelW
      const y0 = cy - bh / 2
      const g = s('g', { class: 'viz-bar' }, svg)
      s('rect', { x: x0, y: y0 - 6, width: pw + M.r, height: bh + 12, fill: 'transparent' }, g)
      if (w > 0) {
        s('path', { d: `M${x0},${y0}H${x0 + w - rr}Q${x0 + w},${y0} ${x0 + w},${y0 + rr}V${y0 + bh - rr}Q${x0 + w},${y0 + bh} ${x0 + w - rr},${y0 + bh}H${x0}Z`, fill: r.color || o.color || C.series[0] }, g)
      }
      s('text', { x: x0 + w + 6, y: cy + 4, class: 'viz-value', text: (o.fmt || fmt.n)(r.value) + (r.note ? `  ${r.note}` : '') }, g)
      attachTip(g, () => [{ value: (o.fmt || fmt.n)(r.value), label: r.sub || r.label, color: r.color || o.color || C.series[0] }], r.label)
    })
    if (o.table !== false) el.append(table(o.tableHeaders || ['項目', '値'], rows.map((r) => [r.label, (o.fmt || fmt.n)(r.value)])))
    return svg
  }

  // ------------------------------------------------------------ 1つの全体を部分に分ける帯（tall segmented bar）
  //  parts: [{name,value,color,text}] → 幅は値に比例。入らない文字は出さない（凡例とツールチップに任せる）
  function segBar(el, parts, o = {}) {
    el.replaceChildren()
    const W = o.width || 760
    const H = 28
    const total = o.total || parts.reduce((a, p) => a + Math.max(0, p.value), 0)
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'viz-svg viz-seg', role: 'img', 'aria-label': o.aria || '' })
    el.append(svg)
    if (!total) {
      s('rect', { x: 0, y: 0, width: W, height: H, rx: 4, fill: C.grid }, svg)
    }
    let x = 0
    const visible = parts.filter((p) => p.value > 0)
    visible.forEach((p, i) => {
      const w = (p.value / total) * W - (i < visible.length - 1 ? 2 : 0)
      const g = s('g', { class: 'viz-bar' }, svg)
      s('rect', { x, y: 0, width: Math.max(0, w), height: H, rx: 4, fill: p.color }, g)
      const label = p.text || ''
      if (label && textW(label, 12, 700) + 14 < w) {
        s('text', { x: x + 7, y: 18.5, class: 'viz-seg-label', fill: p.dark ? '#0b0b0b' : '#ffffff', text: label }, g)
      }
      attachTip(g, () => [{ value: p.tipValue || label || fmt.n(p.value), label: p.name, color: p.color }])
      x += w + 2
    })
    if (o.legend !== false) el.append(legend(parts.map((p) => ({ label: p.name, color: p.color })), 'rect'))
    return svg
  }

  // ------------------------------------------------------------ 箱と矢印の図
  //  spec: { w, h, nodes:[{id,x,y,w,h,title,sub,kind,color,shape:'rect'|'diamond'|'pill'|'circle',href,tip,fill}],
  //          edges:[{from,to,label,dash,color,via:[[x,y]],kind}], groups:[{x,y,w,h,label,kind,color}], hover:true }
  function nodeColor(n) { return n.color || C.layer[n.kind] || C.layer.user }
  function borderPoint(n, toward) {
    const cx = n.x + n.w / 2
    const cy = n.y + n.h / 2
    const dx = toward[0] - cx
    const dy = toward[1] - cy
    if (!dx && !dy) return [cx, cy]
    let t
    if (n.shape === 'diamond') t = 1 / (Math.abs(dx) / (n.w / 2) + Math.abs(dy) / (n.h / 2))
    else if (n.shape === 'circle') t = (Math.min(n.w, n.h) / 2) / Math.hypot(dx, dy)
    else t = Math.min(dx ? (n.w / 2) / Math.abs(dx) : Infinity, dy ? (n.h / 2) / Math.abs(dy) : Infinity)
    return [cx + dx * t, cy + dy * t]
  }
  function diagram(el, spec) {
    el.replaceChildren()
    const svg = s('svg', { viewBox: `0 0 ${spec.w} ${spec.h}`, class: 'viz-svg viz-diagram', role: 'img', 'aria-label': spec.aria || '' })
    el.append(svg)
    const defs = s('defs', {}, svg)
    const markers = {}
    const marker = (color) => {
      if (markers[color]) return markers[color]
      const id = `vm-${Math.random().toString(36).slice(2, 8)}`
      const m = s('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs)
      s('path', { d: 'M0,0 L10,5 L0,10 z', fill: color }, m)
      markers[color] = `url(#${id})`
      return markers[color]
    }
    for (const g of spec.groups || []) {
      const col = g.color || C.layer[g.kind] || '#94a3b8'
      s('rect', { x: g.x, y: g.y, width: g.w, height: g.h, rx: 12, fill: col, 'fill-opacity': g.opacity ?? 0.06, stroke: col, 'stroke-opacity': 0.35, 'stroke-dasharray': g.dash || null }, svg)
      if (g.label) s('text', { x: g.x + 12, y: g.y + 18, class: 'viz-group-label', fill: g.ink || C.ink2, text: g.label }, svg)
    }
    const byId = {}
    for (const n of spec.nodes) byId[n.id] = n
    const edgeLayer = s('g', {}, svg)
    const nodeLayer = s('g', {}, svg)
    const labelLayer = s('g', {}, svg)
    const edgeEls = []
    for (const e of spec.edges || []) {
      const a = byId[e.from]
      const b = byId[e.to]
      if (!a || !b) { console.warn('図の矢印の先がありません', e); continue }
      const via = e.via || []
      const first = via[0] || [b.x + b.w / 2, b.y + b.h / 2]
      const last = via.at(-1) || [a.x + a.w / 2, a.y + a.h / 2]
      const p0 = e.fromPt || borderPoint(a, first)
      const p1 = e.toPt || borderPoint(b, last)
      const pts = [p0, ...via, p1]
      const color = e.color || '#78716c'
      const g = s('g', { class: 'viz-edge' }, edgeLayer)
      g.dataset.from = e.from
      g.dataset.to = e.to
      s('path', { d: pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(''), stroke: color, 'stroke-dasharray': e.dash ? '6 4' : null, 'marker-end': e.noArrow ? null : marker(color), 'marker-start': e.both ? marker(color) : null, class: 'viz-edge-path' }, g)
      if (e.label) {
        const mid = pts.length > 2 ? pts[Math.floor(pts.length / 2)] : [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2]
        const lx = mid[0] + (e.dx || 0)
        const ly = mid[1] + (e.dy ?? -6)
        const t = s('text', { x: lx, y: ly, 'text-anchor': e.anchor || 'middle', class: 'viz-edge-label', text: e.label }, labelLayer)
        t.dataset.from = e.from
        t.dataset.to = e.to
        g.labelEl = t
      }
      edgeEls.push(g)
    }
    const nodeEls = {}
    for (const n of spec.nodes) {
      const col = nodeColor(n)
      const g = s('g', { class: `viz-node${n.href || n.onClick ? ' viz-link' : ''}` }, nodeLayer)
      g.dataset.id = n.id
      if (n.shape === 'diamond') {
        const cx = n.x + n.w / 2
        const cy = n.y + n.h / 2
        s('path', { d: `M${cx},${n.y}L${n.x + n.w},${cy}L${cx},${n.y + n.h}L${n.x},${cy}Z`, fill: n.fill || '#fff', stroke: col, 'stroke-width': 1.6, class: 'viz-node-box' }, g)
      } else if (n.shape === 'circle') {
        s('circle', { cx: n.x + n.w / 2, cy: n.y + n.h / 2, r: Math.min(n.w, n.h) / 2, fill: n.fill || '#fff', stroke: col, 'stroke-width': 1.6, class: 'viz-node-box' }, g)
      } else {
        s('rect', { x: n.x, y: n.y, width: n.w, height: n.h, rx: n.shape === 'pill' ? n.h / 2 : 9, fill: n.fill || '#fff', stroke: col, 'stroke-width': 1.5, class: 'viz-node-box' }, g)
        if (n.shape !== 'pill' && !n.fill && !n.noBar) s('rect', { x: n.x, y: n.y, width: 5, height: n.h, rx: 2, fill: col }, g)
      }
      const lines = String(n.title || '').split('\n')
      const subLines = n.sub ? String(n.sub).split('\n') : []
      const total = lines.length * 16 + subLines.length * 14
      let y = n.y + n.h / 2 - total / 2 + 12
      const cx = n.align === 'left' ? n.x + 14 : n.x + n.w / 2
      const anchor = n.align === 'left' ? 'start' : 'middle'
      for (const l of lines) { s('text', { x: cx, y, 'text-anchor': anchor, class: `viz-node-title${n.mono ? ' mono' : ''}`, fill: n.ink || C.ink, text: l }, g); y += 16 }
      for (const l of subLines) { s('text', { x: cx, y: y - 1, 'text-anchor': anchor, class: 'viz-node-sub', fill: n.subInk || C.ink2, text: l }, g); y += 14 }
      if (n.badge) {
        s('circle', { cx: n.x + 2, cy: n.y + 2, r: 11, fill: col }, g)
        s('text', { x: n.x + 2, y: n.y + 6, 'text-anchor': 'middle', class: 'viz-badge', text: n.badge }, g)
      }
      if (n.href) g.addEventListener('click', () => { location.href = n.href })
      if (n.onClick) g.addEventListener('click', () => n.onClick(n))
      if (n.tip) attachTip(g, () => [{ value: n.tip, label: '' }], n.title.replace(/\n/g, ' '))
      nodeEls[n.id] = g
    }
    // ノードにマウスを乗せると、つながっている矢印と相手を強調する
    const api = {
      svg,
      nodes: nodeEls,
      focus(ids, edgePairs) {
        const set = new Set(ids || [])
        svg.classList.toggle('viz-focus', set.size > 0)
        Object.entries(nodeEls).forEach(([id, g]) => g.classList.toggle('on', set.has(id)))
        edgeEls.forEach((g) => {
          const on = edgePairs ? edgePairs.some(([f, t]) => g.dataset.from === f && g.dataset.to === t) : set.has(g.dataset.from) && set.has(g.dataset.to)
          g.classList.toggle('on', on)
          if (g.labelEl) g.labelEl.classList.toggle('on', on)
        })
      },
    }
    if (spec.hover) {
      Object.entries(nodeEls).forEach(([id, g]) => {
        g.addEventListener('pointerenter', () => {
          const ids = new Set([id])
          const pairs = []
          const walk = (start, dir) => {
            const queue = [start]
            while (queue.length) {
              const cur = queue.shift()
              for (const e of spec.edges) {
                const [from, to] = dir === 'down' ? [e.from, e.to] : [e.to, e.from]
                if (from === cur) {
                  pairs.push([e.from, e.to])
                  if (!ids.has(to)) { ids.add(to); if (spec.hover === 'chain') queue.push(to) }
                }
              }
            }
          }
          walk(id, 'down'); walk(id, 'up')
          api.focus([...ids], pairs)
        })
        g.addEventListener('pointerleave', () => api.focus([]))
      })
    }
    return api
  }

  // ------------------------------------------------------------ 操作部品（スライダー・切り替え）
  function slider({ label, min, max, step = 1, value, unit = '', onInput, fmtV }) {
    const out = h('output', { class: 'viz-slider-value' })
    const input = h('input', { type: 'range', min, max, step, value })
    const show = () => { out.textContent = (fmtV || fmt.n)(Number(input.value)) + unit }
    input.addEventListener('input', () => { show(); onInput(Number(input.value)) })
    show()
    const wrap = h('label', { class: 'viz-slider' }, [h('span', { class: 'viz-slider-label', text: label }), input, out])
    wrap.input = input
    wrap.set = (v) => { input.value = v; show() }
    return wrap
  }
  function segmented(options, value, onChange) {
    const wrap = h('div', { class: 'viz-segctl', role: 'group' })
    const btns = options.map((op) => {
      const b = h('button', { type: 'button', text: op.label, class: op.value === value ? 'active' : '' })
      b.addEventListener('click', () => {
        btns.forEach((x) => x.classList.remove('active'))
        b.classList.add('active')
        onChange(op.value)
      })
      wrap.append(b)
      return b
    })
    return wrap
  }
  function stat(label, value, note, tone) {
    return h('div', { class: `viz-stat${tone ? ` tone-${tone}` : ''}` }, [
      h('div', { class: 'viz-stat-label', text: label }),
      h('div', { class: 'viz-stat-value', text: value }),
      note ? h('div', { class: 'viz-stat-note', text: note }) : null,
    ])
  }
  // 状態は色だけで伝えない：アイコン＋文字＋色
  function badge(tone, text) {
    const icon = { good: '✓', warning: '!', serious: '!', critical: '✕' }[tone] || '•'
    return h('span', { class: `viz-badge-status tone-${tone}` }, [h('span', { class: 'viz-badge-icon', text: icon }), text])
  }

  // ------------------------------------------------------------ 登録と描画
  const registry = {}
  function register(name, fn) { registry[name] = fn }
  function renderAll() {
    document.querySelectorAll('[data-viz]').forEach((el) => {
      const fn = registry[el.dataset.viz]
      if (!fn) {
        el.append(h('p', { class: 'build-error', text: `図「${el.dataset.viz}」が見つかりません` }))
        return
      }
      try {
        fn(el, window.VIZDATA || {})
      } catch (e) {
        console.error(e)
        el.append(h('p', { class: 'build-error', text: `図を描けませんでした：${e.message}` }))
      }
    })
  }
  document.addEventListener('DOMContentLoaded', renderAll)

  window.VIZ = { C, ITEMS, LAYER_LABEL, s, h, fmt, textW, showTip, hideTip, attachTip, legend, table, lineChart, hbar, segBar, diagram, slider, segmented, stat, badge, register }
})()
