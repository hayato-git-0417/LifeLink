// データの流れアニメーション（シーケンス図の上を光の玉が動く）
// データは assets/flow-data.js（window.FLOWS）。_build/flows.cjs から自動生成される。
;(function () {
  'use strict'
  const SVGNS = 'http://www.w3.org/2000/svg'
  const FLOWS = window.FLOWS
  const { renderCode, esc } = window.LL

  const COLOR = {
    user: '#94a3b8', view: '#60a5fa', lib: '#22d3ee', net: '#94a3b8', router: '#fbbf24',
    controller: '#fb923c', service: '#a78bfa', model: '#4ade80', db: '#e0a458', ext: '#f87171',
  }
  const GROUP = {
    user: 'ユーザー', view: 'フロントエンド（ブラウザ・React）', lib: 'フロントエンド（ブラウザ・React）',
    net: 'Vite 開発サーバー', router: 'バックエンド（Rails）', controller: 'バックエンド（Rails）',
    service: 'バックエンド（Rails）', model: 'バックエンド（Rails）', db: 'データベース', ext: '外部サービス',
  }
  const GROUP_COLOR = {
    'ユーザー': '#94a3b8', 'フロントエンド（ブラウザ・React）': '#60a5fa', 'Vite 開発サーバー': '#94a3b8',
    'バックエンド（Rails）': '#fb923c', 'データベース': '#e0a458', '外部サービス': '#f87171',
  }
  const KIND_LABEL = { call: '呼び出し・送信', ret: '戻り値・レスポンス', self: 'ファイルの中の処理' }
  const ORB = { call: '#fcd34d', ret: '#67e8f9', self: '#c4b5fd' }
  const LEVEL_TEXT = {
    1: '<b>段階1：MVC</b> — View・Controller・Model・DB の役割だけで、大まかな流れを追います。',
    2: '<b>段階2：主要なファイル</b> — 画面・API クライアント・ルーティング・共通の前処理・サービス層まで見えます。',
    3: '<b>段階3：すべてのファイル</b> — 関係するファイルを1つずつ追います。メソッド単位で「何をしているか」が分かります。',
  }
  const MIN_LANE_W = { 1: 150, 2: 128, 3: 118 }
  const GUTTER = 46
  const HEAD_H = 98
  const ROW_H = 56
  const TOP = 20

  const $ = (sel) => document.querySelector(sel)
  const headWrap = $('#seqHead')
  const scrollEl = $('#seqScroll')
  const panel = $('#stepPanel')
  const btnBox = $('#scenarioButtons')
  const levelBox = $('#levelSwitch')
  const playBtn = $('#playBtn')
  const counter = $('#stepCounter')
  const progress = $('#progressBar')
  const speedSel = $('#speed')
  const stepMode = $('#stepMode')

  const state = { scenario: FLOWS.scenarios[0], level: 1, idx: -1, playing: false, timer: null, anim: null }
  let laneX = {}
  let laneW = 140
  let headSvg
  let bodySvg
  let orbLayer

  function el(name, attrs = {}, parent) {
    const node = document.createElementNS(SVGNS, name)
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v)
    if (parent) parent.appendChild(node)
    return node
  }
  const def = () => state.scenario.levels[state.level]
  const speed = () => Number(speedSel.value)
  const textW = (s) => [...s].reduce((w, ch) => w + (ch.charCodeAt(0) > 255 ? 12 : 6.9), 0)
  function fit(s, max) {
    if (textW(s) <= max) return s
    let out = ''
    for (const ch of s) {
      if (textW(out + ch + '…') > max) break
      out += ch
    }
    return out + '…'
  }
  const plain = (html) => String(html || '').replace(/<[^>]+>/g, '')

  // ------------------------------------------------------------------ ボタン・段階
  function buildButtons() {
    btnBox.innerHTML = FLOWS.scenarios.map((s) => `
      <button class="scn" data-id="${s.id}" title="${esc(s.summary)}">
        <span class="scn-icon">${s.icon}</span>
        <span class="scn-text"><span class="scn-label">${esc(s.button)}</span><span class="scn-screen">${esc(s.screen)}画面</span></span>
      </button>`).join('')
    btnBox.querySelectorAll('.scn').forEach((b) => b.addEventListener('click', (e) => {
      ripple(b, e)
      selectScenario(b.dataset.id, true)
    }))
    levelBox.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => setLevel(Number(b.dataset.level))))
  }

  function ripple(button, e) {
    const r = document.createElement('span')
    r.className = 'ripple'
    const rect = button.getBoundingClientRect()
    r.style.left = `${(e.clientX || rect.left + rect.width / 2) - rect.left}px`
    r.style.top = `${(e.clientY || rect.top + rect.height / 2) - rect.top}px`
    button.appendChild(r)
    setTimeout(() => r.remove(), 700)
  }

  function selectScenario(id, autoplay) {
    state.scenario = FLOWS.scenarios.find((s) => s.id === id) || FLOWS.scenarios[0]
    if (!state.scenario.levels[state.level]) state.level = 1
    reset()
    if (autoplay) {
      state.playing = true
      updatePlay()
      goTo(0)
    }
  }

  function setLevel(level) {
    state.level = level
    reset()
  }

  function syncChrome() {
    btnBox.querySelectorAll('.scn').forEach((b) => b.classList.toggle('active', b.dataset.id === state.scenario.id))
    levelBox.querySelectorAll('button').forEach((b) => b.classList.toggle('active', Number(b.dataset.level) === state.level))
    $('#levelText').innerHTML = LEVEL_TEXT[state.level]
    const d = def()
    $('#levelMeta').textContent = `${d.lanes.length} レーン・${d.steps.length} ステップ`
    history.replaceState(null, '', `#${state.scenario.id}-${state.level}`)
  }

  // ------------------------------------------------------------------ 描画
  function labelLines(label) {
    if (label.includes('_ ')) {
      const i = label.indexOf('_ ')
      return [label.slice(0, i + 1), label.slice(i + 2)]
    }
    if (textW(label) > laneW - 16 && label.includes(' ')) {
      const parts = label.split(' ')
      let best = 1
      let bestDiff = Infinity
      for (let i = 1; i < parts.length; i += 1) {
        const diff = Math.abs(textW(parts.slice(0, i).join(' ')) - textW(parts.slice(i).join(' ')))
        if (diff < bestDiff) { best = i; bestDiff = diff }
      }
      return [parts.slice(0, best).join(' '), parts.slice(best).join(' ')]
    }
    return [label]
  }

  function render() {
    stopAnim()
    const d = def()
    const avail = scrollEl.clientWidth - GUTTER - 10
    laneW = Math.max(MIN_LANE_W[state.level], Math.floor(avail / d.lanes.length))
    const W = GUTTER + laneW * d.lanes.length + 10
    laneX = {}
    d.lanes.forEach((lane, i) => { laneX[lane.id] = GUTTER + (i + 0.5) * laneW })

    // --- 見出し（グループの帯 + レーンの箱）
    headWrap.innerHTML = ''
    headSvg = el('svg', { width: W, height: HEAD_H, class: 'seq-svg' }, headWrap)
    let gi = 0
    while (gi < d.lanes.length) {
      const g = GROUP[d.lanes[gi].kind]
      let gj = gi
      while (gj + 1 < d.lanes.length && GROUP[d.lanes[gj + 1].kind] === g) gj += 1
      const x = GUTTER + gi * laneW + 3
      const w = (gj - gi + 1) * laneW - 6
      el('rect', { x, y: 4, width: w, height: 20, rx: 6, fill: GROUP_COLOR[g], 'fill-opacity': 0.16, stroke: GROUP_COLOR[g], 'stroke-opacity': 0.45 }, headSvg)
      const t = el('text', { x: x + w / 2, y: 18, 'text-anchor': 'middle', class: 'grp-text', fill: GROUP_COLOR[g] }, headSvg)
      t.textContent = fit(g, w - 10)
      gi = gj + 1
    }
    d.lanes.forEach((lane) => {
      const cx = laneX[lane.id]
      const g = el('g', { class: 'lane-head', 'data-lane': lane.id }, headSvg)
      const w = laneW - 12
      el('rect', { x: cx - w / 2, y: 30, width: w, height: 62, rx: 9, class: 'lane-box', stroke: COLOR[lane.kind] }, g)
      el('rect', { x: cx - w / 2, y: 30, width: 5, height: 62, rx: 2, fill: COLOR[lane.kind] }, g)
      const lines = labelLines(lane.label)
      lines.forEach((line, i) => {
        const t = el('text', { x: cx + 2, y: (lines.length === 1 ? 57 : 50) + i * 15, 'text-anchor': 'middle', class: 'lane-label' }, g)
        t.textContent = fit(line, w - 12)
      })
      if (lane.sub) {
        const s = el('text', { x: cx + 2, y: 84, 'text-anchor': 'middle', class: 'lane-sub' }, g)
        s.textContent = fit(lane.sub, w - 12)
      }
      const title = el('title', {}, g)
      title.textContent = `${lane.label.replace('_ ', '_')}  —  ${lane.sub || ''}`
    })

    // --- 本体
    const H = TOP + d.steps.length * ROW_H + 30
    scrollEl.querySelector('svg')?.remove()
    bodySvg = el('svg', { width: W, height: H, class: 'seq-svg' })
    scrollEl.appendChild(bodySvg)
    const defs = el('defs', {}, bodySvg)
    for (const [k, c] of Object.entries(ORB)) {
      const m = el('marker', { id: `ah-${k}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs)
      el('path', { d: 'M0,0 L10,5 L0,10 z', fill: c }, m)
    }
    const glow = el('filter', { id: 'glow', x: '-200%', y: '-200%', width: '500%', height: '500%' }, defs)
    el('feGaussianBlur', { stdDeviation: 5, result: 'b' }, glow)
    const merge = el('feMerge', {}, glow)
    el('feMergeNode', { in: 'b' }, merge)
    el('feMergeNode', { in: 'SourceGraphic' }, merge)
    const rg = el('radialGradient', { id: 'orbGrad' }, defs)
    el('stop', { offset: '0%', 'stop-color': '#ffffff' }, rg)
    el('stop', { offset: '45%', 'stop-color': '#ffffff', 'stop-opacity': 0.9 }, rg)
    el('stop', { offset: '100%', 'stop-color': '#ffffff', 'stop-opacity': 0 }, rg)

    // 段階1のどのステップに当たるか（p）ごとに背景を交互に塗る
    if (state.level > 1) {
      let start = 0
      let band = 0
      d.steps.forEach((step, i) => {
        const next = d.steps[i + 1]
        if (!next || next.p !== step.p) {
          if (band % 2 === 0) el('rect', { x: 0, y: TOP + start * ROW_H, width: W, height: (i - start + 1) * ROW_H, class: 'phase-band' }, bodySvg)
          const tag = el('text', { x: 6, y: TOP + start * ROW_H + 12, class: 'phase-tag' }, bodySvg)
          tag.textContent = step.p ? `段階1-${step.p}` : ''
          start = i + 1
          band += 1
        }
      })
    }
    d.lanes.forEach((lane) => {
      el('line', { x1: laneX[lane.id], x2: laneX[lane.id], y1: 0, y2: H, class: 'lifeline', stroke: COLOR[lane.kind], 'data-lane': lane.id }, bodySvg)
    })

    d.steps.forEach((step, i) => {
      const y = TOP + i * ROW_H + ROW_H / 2 + 8
      const g = el('g', { class: `st future k-${step.kind}`, 'data-i': i }, bodySvg)
      el('rect', { x: 0, y: TOP + i * ROW_H, width: W, height: ROW_H, class: 'hit' }, g)
      const num = el('text', { x: GUTTER - 10, y: y + 4, 'text-anchor': 'end', class: 'st-num' }, g)
      num.textContent = i + 1
      const color = ORB[step.kind]
      if (step.kind === 'self') {
        const x = laneX[step.from]
        const p = `M ${x + 3} ${y - 11} H ${x + 30} Q ${x + 36} ${y - 11} ${x + 36} ${y - 5} V ${y + 5} Q ${x + 36} ${y + 11} ${x + 30} ${y + 11} H ${x + 6}`
        el('path', { d: p, class: 'st-line', stroke: color, fill: 'none', 'marker-end': 'url(#ah-self)' }, g)
        const box = el('text', { x: x + 42, y: y + 4, class: 'st-label' }, g)
        box.textContent = fit(step.label, Math.max(laneW * 1.35, 120))
      } else {
        const x1 = laneX[step.from]
        const x2 = laneX[step.to]
        const dir = Math.sign(x2 - x1) || 1
        el('line', {
          x1: x1 + dir * 4, x2: x2 - dir * 6, y1: y, y2: y, class: 'st-line', stroke: color,
          'stroke-dasharray': step.kind === 'ret' ? '7 5' : 'none', 'marker-end': `url(#ah-${step.kind})`,
        }, g)
        const span = Math.abs(x2 - x1)
        const lab = el('text', { x: (x1 + x2) / 2, y: y - 9, 'text-anchor': 'middle', class: 'st-label' }, g)
        lab.textContent = fit(step.label, Math.max(span - 14, laneW * 0.95))
      }
      const tip = el('title', {}, g)
      tip.textContent = `${i + 1}. ${step.title || step.label}`
      g.addEventListener('click', () => {
        pause()
        goTo(i)
      })
    })
    orbLayer = el('g', { class: 'orb-layer' }, bodySvg)
    applyStates()
  }

  // ------------------------------------------------------------------ 状態とアニメーション
  function applyStates() {
    const d = def()
    bodySvg.querySelectorAll('.st').forEach((g) => {
      const i = Number(g.dataset.i)
      g.classList.toggle('future', i > state.idx)
      g.classList.toggle('done', i < state.idx)
      g.classList.toggle('current', i === state.idx)
    })
    const step = d.steps[state.idx]
    const active = new Set(step ? [step.from, step.to] : [])
    headSvg.querySelectorAll('.lane-head').forEach((g) => g.classList.toggle('active', active.has(g.dataset.lane)))
    bodySvg.querySelectorAll('.lifeline').forEach((l) => l.classList.toggle('active', active.has(l.dataset.lane)))
    counter.textContent = state.idx < 0 ? `0 / ${d.steps.length}` : `${state.idx + 1} / ${d.steps.length}`
    progress.style.width = `${state.idx < 0 ? 0 : ((state.idx + 1) / d.steps.length) * 100}%`
  }

  function stopAnim() {
    if (state.anim) cancelAnimationFrame(state.anim)
    state.anim = null
    clearTimeout(state.timer)
    state.timer = null
    if (orbLayer) orbLayer.innerHTML = ''
  }

  function goTo(i, animate = true) {
    const d = def()
    if (i < 0 || i >= d.steps.length) return
    stopAnim()
    state.idx = i
    applyStates()
    showPanel()
    scrollToStep(i)
    if (animate) animateStep(i)
    else afterArrive()
  }

  function scrollToStep(i) {
    const step = def().steps[i]
    const y = TOP + i * ROW_H
    const top = scrollEl.scrollTop
    const h = scrollEl.clientHeight
    if (y < top + 40 || y > top + h - 110) scrollEl.scrollTo({ top: Math.max(0, y - h / 2.6), behavior: 'smooth' })
    const xs = [laneX[step.from], laneX[step.to] + (step.kind === 'self' ? 160 : 0)]
    const left = scrollEl.scrollLeft
    const w = scrollEl.clientWidth
    const minX = Math.min(...xs) - 60
    const maxX = Math.max(...xs) + 60
    if (minX < left || maxX > left + w) scrollEl.scrollTo({ left: Math.max(0, (minX + maxX) / 2 - w / 2), behavior: 'smooth' })
  }

  function animateStep(i) {
    const step = def().steps[i]
    const g = bodySvg.querySelector(`.st[data-i="${i}"]`)
    const base = g.querySelector('.st-line')
    const color = ORB[step.kind]
    // 通り道（太い光の線）を、玉の後ろに伸ばしていく
    const trailPath = el('path', { d: pathD(step, i), class: 'trail', stroke: color, fill: 'none' }, orbLayer)
    const len = trailPath.getTotalLength()
    trailPath.style.strokeDasharray = `${len}`
    trailPath.style.strokeDashoffset = `${len}`
    const ghosts = [0.06, 0.12, 0.18, 0.24].map((lag, k) =>
      ({ lag, node: el('circle', { r: 5 - k, fill: color, opacity: 0.5 - k * 0.1 }, orbLayer) }))
    const halo = el('circle', { r: 15, fill: color, opacity: 0.35, filter: 'url(#glow)' }, orbLayer)
    const core = el('circle', { r: 6.5, fill: 'url(#orbGrad)', stroke: color, 'stroke-width': 2.5, filter: 'url(#glow)' }, orbLayer)
    base.style.opacity = 0.25
    const duration = Math.min(1700, Math.max(650, len * 2.1)) / speed()
    const startAt = performance.now()
    const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)
    function frame(now) {
      const t = Math.min(1, (now - startAt) / duration)
      const e = ease(t)
      const p = trailPath.getPointAtLength(e * len)
      core.setAttribute('cx', p.x)
      core.setAttribute('cy', p.y)
      halo.setAttribute('cx', p.x)
      halo.setAttribute('cy', p.y)
      trailPath.style.strokeDashoffset = `${len * (1 - e)}`
      for (const gh of ghosts) {
        const q = trailPath.getPointAtLength(Math.max(0, e - gh.lag) * len)
        gh.node.setAttribute('cx', q.x)
        gh.node.setAttribute('cy', q.y)
      }
      if (t < 1) {
        state.anim = requestAnimationFrame(frame)
      } else {
        state.anim = null
        base.style.opacity = ''
        ghosts.forEach((gh) => gh.node.remove())
        core.remove()
        halo.remove()
        trailPath.classList.add('fade')
        burst(p.x, p.y, color)
        afterArrive()
      }
    }
    state.anim = requestAnimationFrame(frame)
  }

  function pathD(step, i) {
    const y = TOP + i * ROW_H + ROW_H / 2 + 8
    if (step.kind === 'self') {
      const x = laneX[step.from]
      return `M ${x} ${y - 11} H ${x + 30} Q ${x + 36} ${y - 11} ${x + 36} ${y - 5} V ${y + 5} Q ${x + 36} ${y + 11} ${x + 30} ${y + 11} H ${x + 2}`
    }
    return `M ${laneX[step.from]} ${y} L ${laneX[step.to]} ${y}`
  }

  function burst(x, y, color) {
    const ring = el('circle', { cx: x, cy: y, r: 6, fill: 'none', stroke: color, 'stroke-width': 3, class: 'burst' }, orbLayer)
    setTimeout(() => ring.remove(), 900)
  }

  function afterArrive() {
    if (!state.playing) return
    const d = def()
    if (state.idx >= d.steps.length - 1) {
      state.playing = false
      updatePlay()
      return
    }
    if (stepMode.checked) {
      state.playing = false
      updatePlay()
      return
    }
    const step = d.steps[state.idx]
    const reading = Math.min(3200, plain(step.body).length * 22 + (step.code ? 500 : 0))
    state.timer = setTimeout(() => goTo(state.idx + 1), (900 + reading) / speed())
  }

  function play() {
    const d = def()
    state.playing = true
    updatePlay()
    if (state.idx >= d.steps.length - 1) goTo(0)
    else goTo(state.idx + 1)
  }
  function pause() {
    state.playing = false
    clearTimeout(state.timer)
    updatePlay()
  }
  function reset() {
    pause()
    stopAnim()
    state.idx = -1
    syncChrome()
    render()
    showPanel()
    scrollEl.scrollTo({ top: 0, left: 0 })
  }
  function updatePlay() {
    playBtn.innerHTML = state.playing ? '❚❚ 一時停止' : '▶ 再生'
    playBtn.classList.toggle('playing', state.playing)
  }

  // ------------------------------------------------------------------ 下の説明パネル
  function laneName(id) {
    const lane = def().lanes.find((l) => l.id === id)
    return lane ? `<span class="chip" style="--c:${COLOR[lane.kind]}">${esc(lane.label.replace('_ ', '_'))}</span>` : ''
  }

  function showPanel() {
    const d = def()
    const s = state.scenario
    if (state.idx < 0) {
      panel.innerHTML = `
        <div class="sp-intro">
          <div>
          <p class="sp-scn"><span class="sp-scn-icon">${s.icon}</span>${esc(s.button)}<small>${esc(s.screen)}画面</small></p>
          <p>${esc(s.summary)}</p>
          <p class="sp-start">上のボタンを押すか <kbd>▶ 再生</kbd>（<kbd>Space</kbd>）でスタート</p>
          </div>
          <div>
          <h4>この段階で出てくるもの（${d.lanes.length}）</h4>
          <ul class="lane-list">${d.lanes.map((l) => `<li><span class="dot" style="background:${COLOR[l.kind]}"></span><b>${esc(l.label.replace('_ ', '_'))}</b> <span>${esc(l.sub || '')}</span></li>`).join('')}</ul>
          </div>
          <div>
          <h4>光の玉の色</h4>
          <ul class="legend">
            <li><span class="dot" style="background:${ORB.call}"></span>呼び出し・送信（リクエスト）</li>
            <li><span class="dot" style="background:${ORB.ret}"></span>戻り値・レスポンス（点線）</li>
            <li><span class="dot" style="background:${ORB.self}"></span>そのファイルの中の処理</li>
          </ul>
          </div>
        </div>`
      return
    }
    const step = d.steps[state.idx]
    let phase = ''
    if (state.level > 1 && step.p && s.levels[1]) {
      const p1 = s.levels[1].steps[step.p - 1]
      if (p1) phase = `<div class="sp-phase">大まかな段階（段階1）：<b>${step.p}. ${esc(p1.title || p1.label)}</b></div>`
    }
    const route = step.kind === 'self'
      ? `${laneName(step.from)} <span class="arrow">↻</span>`
      : `${laneName(step.from)} <span class="arrow">${step.kind === 'ret' ? '⇠' : '→'}</span> ${laneName(step.to)}`
    let code = ''
    if (step.code) {
      const c = step.code
      code = `<figure class="code sp-code"><figcaption><span class="code-file">${esc(c.file)}:${c.start}${c.end > c.start ? `-${c.end}` : ''}</span>
        <a class="vscode" href="${c.link}">VS Codeで開く</a></figcaption>
        <pre><code>${renderCode(c.text, c.lang, c.start, c.hl)}</code></pre></figure>`
    }
    panel.innerHTML = `
      <div class="sp-grid${code ? '' : ' no-code'}">
      <div class="sp-text">
      <div class="sp-top"><span class="sp-count">ステップ ${state.idx + 1} / ${d.steps.length}</span><span class="sp-kind k-${step.kind}">${KIND_LABEL[step.kind]}</span></div>
      ${phase}
      <h3 class="sp-title">${esc(step.title || step.label)}</h3>
      <div class="sp-route">${route}</div>
      <div class="sp-label">${esc(step.label)}</div>
      ${step.body ? `<div class="sp-body">${step.body}</div>` : ''}
      ${step.err ? `<div class="sp-err"><b>エラーが出たら</b>${esc(step.err)}</div>` : ''}
      </div>
      ${code ? `<div class="sp-codecol">${code}</div>` : ''}
      </div>`
    const pre = panel.querySelector('.sp-code pre')
    const hl = panel.querySelector('.sp-code .cl.hl')
    if (pre && hl) pre.scrollTop = Math.max(0, hl.offsetTop - 40)
    const text = panel.querySelector('.sp-text')
    if (text) text.scrollTop = 0
  }

  // ------------------------------------------------------------------ 操作
  playBtn.addEventListener('click', () => (state.playing ? pause() : play()))
  $('#prevBtn').addEventListener('click', () => { pause(); goTo(Math.max(0, state.idx - 1), false) })
  $('#nextBtn').addEventListener('click', () => { pause(); goTo(state.idx + 1) })
  $('#resetBtn').addEventListener('click', reset)
  scrollEl.addEventListener('scroll', () => { headWrap.scrollLeft = scrollEl.scrollLeft })
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea')) return
    if (e.key === ' ') { e.preventDefault(); state.playing ? pause() : play() }
    else if (e.key === 'ArrowRight') { e.preventDefault(); pause(); goTo(state.idx + 1) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); pause(); goTo(Math.max(0, state.idx - 1), false) }
    else if (e.key === 'Home') { e.preventDefault(); reset() }
    else if (['1', '2', '3'].includes(e.key)) setLevel(Number(e.key))
  })
  let resizeTimer
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer)
    resizeTimer = setTimeout(() => {
      const idx = state.idx
      render()
      if (idx >= 0) { state.idx = idx; applyStates() }
    }, 150)
  })

  // ------------------------------------------------------------------ 画面レイアウト（目次の開閉・図と説明の高さ）
  const navToggle = $('#navToggle')
  if (navToggle) {
    const scrim = document.createElement('div')
    scrim.className = 'nav-scrim'
    document.body.appendChild(scrim)
    const setNav = (open) => document.body.classList.toggle('nav-open', open)
    navToggle.addEventListener('click', () => setNav(!document.body.classList.contains('nav-open')))
    scrim.addEventListener('click', () => setNav(false))
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setNav(false) })
  }

  const seqBox = $('#seq')
  const splitter = $('#splitter')
  const SPLIT_KEY = 'lifelink-guide.flow-split'
  function setSplit(percent) {
    const p = Math.min(85, Math.max(25, percent))
    seqBox.style.setProperty('--seq-h', `${p}%`)
    return p
  }
  try {
    const saved = Number(localStorage.getItem(SPLIT_KEY))
    if (saved) setSplit(saved)
  } catch { /* 保存できない環境では既定の高さ */ }
  if (splitter && seqBox) {
    splitter.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      const body = seqBox.parentElement.getBoundingClientRect()
      splitter.classList.add('dragging')
      document.body.classList.add('resizing-flow')
      let last = null
      const move = (ev) => { last = setSplit(((ev.clientY - body.top) / body.height) * 100) }
      const up = () => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
        splitter.classList.remove('dragging')
        document.body.classList.remove('resizing-flow')
        if (last) { try { localStorage.setItem(SPLIT_KEY, String(Math.round(last))) } catch { /* 無視 */ } }
        if (state.idx >= 0) scrollToStep(state.idx)
      }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
    })
    splitter.addEventListener('dblclick', () => {
      seqBox.style.removeProperty('--seq-h')
      try { localStorage.removeItem(SPLIT_KEY) } catch { /* 無視 */ }
    })
  }

  buildButtons()
  const m = location.hash.match(/^#([\w]+)-(\d)$/)
  if (m && FLOWS.scenarios.some((s) => s.id === m[1])) {
    state.scenario = FLOWS.scenarios.find((s) => s.id === m[1])
    state.level = Math.min(3, Math.max(1, Number(m[2])))
  }
  reset()
})()
