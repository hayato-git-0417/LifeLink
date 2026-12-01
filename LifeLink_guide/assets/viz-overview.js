// 1. 全体像：コードの量の地図（treemap）と、リクエスト1回の一生
;(function () {
  'use strict'
  const { C, h, s, fmt } = VIZ

  // 4つの大きなまとまり（色は検証済みパレットの順番どおり）
  const GROUPS = [
    { id: 'front', label: 'フロント（frontend/）', color: C.series[0], test: (f) => f.startsWith('frontend/') },
    { id: 'server', label: 'サーバー（app/）', color: C.series[1], test: (f) => f.startsWith('app/') },
    { id: 'config', label: 'DB・設定（db/・config/ ほか）', color: C.series[3], test: (f) => !f.startsWith('test/') },
    { id: 'test', label: 'テスト（test/）', color: C.series[2], test: (f) => f.startsWith('test/') },
  ]
  // ファイルを「フォルダ」単位にまとめる（frontend/src/pages/home/... → frontend/src/pages/home）
  const folderOf = (f) => {
    const p = f.split('/')
    if (p[0] === 'frontend') return p.length > 4 ? p.slice(0, 4).join('/') : p.slice(0, Math.min(3, p.length - 1)).join('/') || p[0]
    if (p[0] === 'app') return p.length > 3 ? p.slice(0, 3).join('/') : p.slice(0, 2).join('/')
    if (p[0] === 'test') return p.slice(0, 2).join('/').replace(/\.rb$/, '')
    return p.length > 2 ? p.slice(0, 2).join('/') : p[0]
  }
  // squarify（長方形をなるべく正方形に近く分ける）
  function squarify(items, x, y, w, h) {
    const out = []
    const total = items.reduce((a, it) => a + it.value, 0)
    const scale = (w * h) / total
    let rest = items.map((it) => ({ ...it, area: it.value * scale }))
    let rx = x
    let ry = y
    let rw = w
    let rh = h
    while (rest.length) {
      const side = Math.min(rw, rh)
      let row = []
      let best = Infinity
      for (const it of rest) {
        const trial = [...row, it]
        const sum = trial.reduce((a, t) => a + t.area, 0)
        const max = Math.max(...trial.map((t) => t.area))
        const min = Math.min(...trial.map((t) => t.area))
        const worst = Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min))
        if (worst > best) break
        best = worst
        row = trial
      }
      const sum = row.reduce((a, t) => a + t.area, 0)
      if (rw >= rh) {
        const cw = sum / rh
        let cy = ry
        row.forEach((t) => { const ch = t.area / cw; out.push({ ...t, x: rx, y: cy, w: cw, h: ch }); cy += ch })
        rx += cw; rw -= cw
      } else {
        const ch = sum / rw
        let cx = rx
        row.forEach((t) => { const cw = t.area / ch; out.push({ ...t, x: cx, y: ry, w: cw, h: ch }); cx += cw })
        ry += ch; rh -= ch
      }
      rest = rest.slice(row.length)
    }
    return out
  }

  VIZ.register('ov-treemap', (el) => {
    const files = window.FILES || []
    if (!files.length) throw new Error('files-data.js が読み込まれていません')
    const groups = GROUPS.map((g) => ({ ...g, folders: {} }))
    for (const f of files) {
      const g = groups.find((x) => x.test(f.file))
      const k = folderOf(f.file)
      g.folders[k] = g.folders[k] || { name: k, value: 0, count: 0 }
      g.folders[k].value += f.lines
      g.folders[k].count += 1
    }
    groups.forEach((g) => { g.value = Object.values(g.folders).reduce((a, x) => a + x.value, 0) })
    const total = groups.reduce((a, g) => a + g.value, 0)
    const W = 1000
    const H = 460
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'viz-svg', role: 'img', 'aria-label': 'フォルダごとのコードの行数' })
    const tops = squarify([...groups].sort((a, b) => b.value - a.value), 0, 0, W, H)
    for (const g of tops) {
      const inner = squarify(Object.values(g.folders).sort((a, b) => b.value - a.value), g.x + 2, g.y + 22, g.w - 4, g.h - 24)
      s('rect', { x: g.x + 1, y: g.y + 1, width: g.w - 2, height: g.h - 2, fill: '#fff', stroke: g.color, 'stroke-width': 2, rx: 6 }, svg)
      s('text', { x: g.x + 8, y: g.y + 16, class: 'viz-group-label', fill: C.ink, text: `${g.label}  ${fmt.n(g.value)} 行（${fmt.n((g.value / total) * 100)}%）` }, svg)
      for (const r of inner) {
        const gg = s('g', { class: 'viz-bar' }, svg)
        s('rect', { x: r.x + 1, y: r.y + 1, width: Math.max(0, r.w - 2), height: Math.max(0, r.h - 2), rx: 3, fill: g.color, 'fill-opacity': 0.85 }, gg)
        const short = r.name.replace(/^frontend\/src\//, '').replace(/^app\//, '').replace(/^test\//, '')
        if (r.w > VIZ.textW(short, 12, 700) + 12 && r.h > 22) s('text', { x: r.x + 7, y: r.y + 17, class: 'viz-seg-label', fill: g.id === 'config' ? '#0b0b0b' : '#ffffff', text: short }, gg)
        if (r.w > 60 && r.h > 40) s('text', { x: r.x + 7, y: r.y + 33, class: 'viz-seg-label', style: 'font-weight:400', fill: g.id === 'config' ? '#0b0b0b' : '#ffffff', text: `${fmt.n(r.value)} 行` }, gg)
        VIZ.attachTip(gg, () => [{ value: `${fmt.n(r.value)} 行`, label: `${r.count} ファイル`, color: g.color }], r.name)
      }
    }
    el.append(VIZ.legend(groups.map((g) => ({ label: g.label, color: g.color })), 'rect'), svg)
    el.append(VIZ.table(['まとまり', 'フォルダ', '行数', 'ファイル数'], groups.flatMap((g) => Object.values(g.folders).sort((a, b) => b.value - a.value).map((f) => [g.label, f.name, fmt.n(f.value), String(f.count)]))))
  })

  // ---------------------------------------------------------------- リクエスト1回の一生（下の手順 1〜10 と同じ番号）
  VIZ.register('ov-life', (el) => {
    const LANES = [
      { id: 'react', label: '画面（React）', color: C.layer.view },
      { id: 'client', label: 'api/client.js', color: C.layer.lib },
      { id: 'vite', label: 'Vite（proxy）', color: C.layer.net },
      { id: 'rails', label: 'Rails', color: C.layer.controller },
      { id: 'db', label: 'MySQL', color: C.layer.db },
    ]
    const STEPS = [
      ['react', 'onClick → api(\'/...\') を呼ぶ'],
      ['client', 'トークンをヘッダーに付けて fetch'],
      ['vite', '/api で始まる URL を Rails へ転送'],
      ['rails', 'routes.rb：コントローラ#アクションを決める'],
      ['rails', 'before_action：ログイン確認（401）・日次確定'],
      ['rails', 'アクション：サービス・モデルを呼ぶ'],
      ['db', '計算・保存（入力が変なら 422）'],
      ['rails', 'render json:（after_action で状態の判定）'],
      ['client', '新しいトークンを保存・エラーなら ApiError'],
      ['react', 'setState → React が描き直す'],
    ]
    const W = 1000
    const laneH = 42
    const x0 = 140
    const colW = (W - x0 - 20) / STEPS.length
    const svg = s('svg', { viewBox: `0 0 ${W} ${LANES.length * laneH + 8}`, class: 'viz-svg', role: 'img', 'aria-label': 'リクエスト1回の一生' })
    LANES.forEach((l, i) => {
      s('rect', { x: 0, y: i * laneH + 4, width: W, height: laneH - 4, fill: i % 2 ? '#fafaf9' : '#ffffff' }, svg)
      s('text', { x: 8, y: i * laneH + 28, class: 'viz-row-label', text: l.label }, svg)
    })
    const pt = (i) => { const li = LANES.findIndex((l) => l.id === STEPS[i][0]); return [x0 + colW * i + colW / 2, li * laneH + 4 + (laneH - 4) / 2, li] }
    s('path', { d: STEPS.map((_, i) => `${i ? 'L' : 'M'}${pt(i)[0]},${pt(i)[1]}`).join(''), stroke: C.ink2, 'stroke-width': 1.5, fill: 'none' }, svg)
    STEPS.forEach((st, i) => {
      const [cx, cy, li] = pt(i)
      const g = s('g', { class: 'viz-bar' }, svg)
      s('circle', { cx, cy, r: 13, fill: LANES[li].color }, g)
      s('text', { x: cx, y: cy + 4, 'text-anchor': 'middle', class: 'viz-badge', text: String(i + 1) }, g)
      VIZ.attachTip(g, () => [{ value: st[1], label: '' }], `${i + 1}. ${LANES[li].label}`)
    })
    el.append(svg, h('p', { class: 'viz-note', text: '丸の番号は下の手順の番号と同じです。マウスを乗せると内容が出ます。上下に動く線が「どこで処理が進んでいるか」です。' }))
  })
})()
