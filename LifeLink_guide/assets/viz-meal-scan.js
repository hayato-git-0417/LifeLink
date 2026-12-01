// 4. 食事AIスキャン の図。しきい値・メッセージ・食品は VIZDATA.scan / VIZDATA.foods（実際のコードと CSV）から読む
;(function () {
  'use strict'
  const { C, h, s, fmt } = VIZ

  // ---------------------------------------------------------------- ② 写真の圧縮：試す順番
  // JPEG の大きさは写真の中身で変わるので「1画素あたりのバイト数」の目安で計算する（実物とはずれる）
  const BPP = { 0.92: 0.42, 0.85: 0.29, 0.78: 0.22, 0.7: 0.17, 0.6: 0.13 }
  const DETAIL = [
    { value: 0.6, label: 'あっさり（白い皿・背景が単色）' },
    { value: 1, label: 'ふつう' },
    { value: 1.8, label: '細かい（揚げ物・ごはん粒・柄の多い背景）' },
    { value: 4, label: '極端（暗い所のノイズ・細かい柄だらけ）' },
  ]
  const PHOTOS = [
    { value: '4032x3024', label: 'スマホ 1,200万画素（4032×3024）' },
    { value: '8064x6048', label: 'スマホ 4,800万画素（8064×6048）' },
    { value: '1170x2532', label: 'スクリーンショット（1170×2532）' },
    { value: '800x600', label: '小さい写真（800×600）' },
  ]
  VIZ.register('ms-compress', (el, D) => {
    const S = D.scan
    const st = { photo: PHOTOS[0].value, detail: 1 }
    const select = h('select', { class: 'viz-select', onchange: (e) => { st.photo = e.target.value; render() } }, PHOTOS.map((p) => h('option', { value: p.value, text: p.label })))
    el.append(h('div', { class: 'viz-controls' }, [
      h('label', { class: 'viz-inline' }, ['元の写真 ', select]),
      h('span', { class: 'viz-inline' }, ['写りの細かさ ', VIZ.segmented(DETAIL.map((d) => ({ value: d.value, label: d.label.replace(/（.*/, '') })), st.detail, (v) => { st.detail = v; render() })]),
    ]))
    const out = h('div')
    el.append(out)
    function render() {
      const [ow, oh] = st.photo.split('x').map(Number)
      let scale = Math.min(1, S.browserMaxSide / Math.max(ow, oh))
      const tries = []
      let done = null
      for (let attempt = 0; attempt < 12 && !done; attempt += 1) {
        const w = Math.max(1, Math.round(ow * scale))
        const hh = Math.max(1, Math.round(oh * scale))
        for (const q of S.browserQualities) {
          const bytes = w * hh * BPP[q] * st.detail
          const ok = bytes < S.browserMaxBytes
          tries.push({ attempt, w, h: hh, q, bytes, ok })
          if (ok) { done = tries.at(-1); break }
        }
        scale *= 0.8
      }
      out.replaceChildren()
      // 面積の比較（同じ縮尺で重ねる）
      const W = 380
      const k = W / Math.max(ow, oh, 1)
      const svg = s('svg', { viewBox: `0 0 ${W + 10} ${Math.max(ow, oh) * k + 30}`, class: 'viz-svg', role: 'img', 'aria-label': '元の写真と送る写真の大きさ' })
      const ox = 4
      const oy = 22
      s('rect', { x: ox, y: oy, width: ow * k, height: oh * k, rx: 4, fill: '#f3f4f6', stroke: C.axis }, svg)
      s('text', { x: ox + 6, y: oy - 6, class: 'viz-tick', text: `元の写真 ${fmt.n(ow)}×${fmt.n(oh)}` }, svg)
      if (done) {
        s('rect', { x: ox, y: oy, width: done.w * k, height: done.h * k, rx: 4, fill: C.series[0], 'fill-opacity': 0.85 }, svg)
        if (done.w * k > 90) s('text', { x: ox + 8, y: oy + 20, class: 'viz-seg-label', fill: '#fff', text: `送る写真 ${fmt.n(done.w)}×${fmt.n(done.h)}` }, svg)
      }
      const area = done ? (done.w * done.h) / (ow * oh) : 0
      // 試す順番の表（行＝縦横の倍率、列＝画質）
      const grid = h('table', { class: 'viz-mini-table viz-try-grid' }, [
        h('tr', {}, [h('th', { text: '縦横' }), ...S.browserQualities.map((q) => h('th', { text: `画質 ${Math.round(q * 100)}%` }))]),
      ])
      const rows = {}
      tries.forEach((t) => {
        if (!rows[t.attempt]) {
          rows[t.attempt] = h('tr', {}, [h('th', { text: `${fmt.n(t.w)}×${fmt.n(t.h)}` })])
          grid.append(rows[t.attempt])
        }
        rows[t.attempt].append(h('td', { class: t.ok ? 'ok' : 'ng', title: `約 ${fmt.bytes(t.bytes)}` }, [h('span', { class: 'mark', text: t.ok ? '✓' : '✕' }), ` ${fmt.bytes(t.bytes)}`]))
      })
      out.append(h('div', { class: 'viz-split' }, [
        h('div', {}, [
          h('p', { class: 'viz-note', text: `試した順（左から右、上から下）。${fmt.bytes(S.browserMaxBytes)} 未満になったところで終わり。大きさは目安です。` }),
          grid,
        ]),
        h('div', {}, [
          h('div', { class: 'viz-area-cmp' }, svg),
          h('div', { class: 'viz-stats' }, [
            VIZ.stat('試した回数', `${tries.length} 回`, done ? `画質 ${Math.round(done.q * 100)}% で成功` : '12 回縮めても 2MB 以上 → エラー'),
            VIZ.stat('送る画素の数', done ? `${fmt.n(area * 100, area < 0.1 ? 1 : 0)}%` : '—', '元の写真に対して'),
            VIZ.stat('送る大きさ（目安）', done ? fmt.bytes(done.bytes) : '—', `上限 ${fmt.bytes(S.browserMaxBytes)} 未満`),
          ]),
        ]),
      ]))
    }
    render()
  })

  // ---------------------------------------------------------------- ⑦ 答えのチェック（拒否・注意・OK）
  const CATEGORIES = ['real_common_food', 'non_food', 'illustration_or_cg', 'fictional_or_imitation', 'uncommon_or_unknown_food', 'unclear']
  const AUTH = ['likely_real_food', 'uncertain', 'likely_imitation']
  VIZ.register('ms-judge', (el, D) => {
    const S = D.scan
    const st = { category: 'real_common_food', authenticity: 'likely_real_food', confidence: 75 }
    const sel = (opts, key) => h('select', { class: 'viz-select', onchange: (e) => { st[key] = e.target.value; render() } }, opts.map((o) => h('option', { value: o, text: o, selected: o === st[key] || null })))
    el.append(h('div', { class: 'viz-controls' }, [
      h('label', { class: 'viz-inline' }, [h('code', { text: 'category' }), ' ', sel(CATEGORIES, 'category')]),
      h('label', { class: 'viz-inline' }, [h('code', { text: 'authenticity' }), ' ', sel(AUTH, 'authenticity')]),
      VIZ.slider({ label: 'confidence', min: 0, max: 100, value: st.confidence, onInput: (v) => { st.confidence = v; render() } }),
    ]))
    const fig = h('div')
    const band = h('div')
    const result = h('div', { class: 'viz-result' })
    el.append(fig, band, result)
    const nodes = [
      { id: 'ai', x: 10, y: 40, w: 130, h: 60, title: 'AI の答え', sub: '（JSON）', kind: 'ext' },
      { id: 'cat', x: 175, y: 30, w: 180, h: 80, title: 'category が\nreal_common_food？', kind: 'service', shape: 'diamond' },
      { id: 'auth', x: 385, y: 30, w: 180, h: 80, title: 'authenticity が\nlikely_imitation 以外？', kind: 'service', shape: 'diamond' },
      { id: 'c40', x: 595, y: 30, w: 160, h: 80, title: `confidence\n${S.minConfidence} 以上？`, kind: 'service', shape: 'diamond' },
      { id: 'c90', x: 785, y: 30, w: 160, h: 80, title: `confidence\n${S.normalConfidence} 以上？`, kind: 'service', shape: 'diamond' },
      { id: 'r1', x: 190, y: 160, w: 150, h: 50, title: '拒否（422）', sub: 'category ごとの文', color: C.status.critical },
      { id: 'r2', x: 400, y: 160, w: 150, h: 50, title: '拒否（422）', sub: '食品サンプル・模型', color: C.status.critical },
      { id: 'r3', x: 600, y: 160, w: 150, h: 50, title: '拒否（422）', sub: `信頼度 ${S.minConfidence}% 未満`, color: C.status.critical },
      { id: 'warn', x: 770, y: 160, w: 190, h: 50, title: 'OK ＋ 注意書き', sub: S.sampleWarning, color: C.status.warning },
      { id: 'ok', x: 770, y: 236, w: 190, h: 46, title: 'OK（注意なし）', sub: '栄養値の計算へ', color: C.status.good },
    ]
    const edges = [
      { from: 'ai', to: 'cat' },
      { from: 'cat', to: 'auth', label: 'はい' }, { from: 'cat', to: 'r1', label: 'いいえ', dx: 24 },
      { from: 'auth', to: 'c40', label: 'はい' }, { from: 'auth', to: 'r2', label: 'いいえ', dx: 24 },
      { from: 'c40', to: 'c90', label: 'はい' }, { from: 'c40', to: 'r3', label: 'いいえ', dx: 24 },
      { from: 'c90', to: 'warn', label: 'いいえ', dx: 24 }, { from: 'c90', to: 'ok', label: 'はい', fromPt: [945, 70], via: [[985, 70], [985, 259]], dx: 18, dy: 4, anchor: 'start' },
    ]
    const api = VIZ.diagram(fig, { w: 1000, h: 290, nodes, edges, aria: '解析結果の判定の流れ' })
    // 信頼度の帯（0〜100）
    const bandParts = [
      { name: `拒否（0〜${S.minConfidence - 1}）`, value: S.minConfidence, color: C.status.critical, text: '拒否', tipValue: `0〜${S.minConfidence - 1}` },
      { name: `OK＋注意（${S.minConfidence}〜${S.normalConfidence - 1}）`, value: S.normalConfidence - S.minConfidence, color: C.status.warning, dark: true, text: 'OK＋注意書き', tipValue: `${S.minConfidence}〜${S.normalConfidence - 1}` },
      { name: `OK（${S.normalConfidence}〜100）`, value: 101 - S.normalConfidence, color: C.status.good, text: 'OK', tipValue: `${S.normalConfidence}〜100` },
    ]
    function render() {
      const path = ['ai', 'cat']
      const pairs = [['ai', 'cat']]
      let outcome
      if (st.category !== 'real_common_food') { path.push('r1'); pairs.push(['cat', 'r1']); outcome = ['critical', S.rejection[st.category]] } else {
        path.push('auth'); pairs.push(['cat', 'auth'])
        if (st.authenticity === 'likely_imitation') { path.push('r2'); pairs.push(['auth', 'r2']); outcome = ['critical', S.rejection.fictional_or_imitation] } else {
          path.push('c40'); pairs.push(['auth', 'c40'])
          if (st.confidence < S.minConfidence) { path.push('r3'); pairs.push(['c40', 'r3']); outcome = ['critical', `本物の食品写真であるAI推定信頼度が${S.minConfidence}%未満のため、解析できませんでした`] } else {
            path.push('c90'); pairs.push(['c40', 'c90'])
            if (st.confidence < S.normalConfidence) { path.push('warn'); pairs.push(['c90', 'warn']); outcome = ['warning', `解析OK。画面に「${S.sampleWarning}」と出ます`] } else { path.push('ok'); pairs.push(['c90', 'ok']); outcome = ['good', '解析OK。注意書きなしで栄養値の計算へ進みます'] }
          }
        }
      }
      // category が real_common_food でも authenticity が likely_imitation なら同じ文（コードの if の順番どおり）
      if (st.category !== 'real_common_food' && st.authenticity === 'likely_imitation') outcome = ['critical', S.rejection.fictional_or_imitation]
      api.focus(path, pairs)
      api.nodes[path.at(-1)].classList.add('pulse')
      Object.entries(api.nodes).forEach(([id, g]) => { if (id !== path.at(-1)) g.classList.remove('pulse') })
      band.replaceChildren()
      const wrap = h('div', { class: 'viz-moodband' })
      band.append(h('p', { class: 'viz-note', text: 'confidence の範囲（category と authenticity が通ったとき）' }), wrap)
      VIZ.segBar(wrap, bandParts, { total: 101, aria: '信頼度の範囲' })
      const x = ((st.confidence + 0.5) / 101) * 760
      s('path', { d: `M${x - 7},-9 L${x + 7},-9 L${x},0 Z`, fill: C.ink }, wrap.querySelector('svg'))
      result.replaceChildren(VIZ.badge(outcome[0], outcome[0] === 'critical' ? '拒否（UnsupportedImageError → 422）' : outcome[0] === 'warning' ? 'OK ＋ 注意書き' : 'OK'), h('span', { class: 'viz-result-msg', text: outcome[1] }))
    }
    render()
  })

  // ---------------------------------------------------------------- ⑧ 栄養値の計算と、カロリーと PFC の矛盾チェック
  const NUTS = [
    { key: 'calories', label: 'カロリー', unit: 'kcal', d: 0 },
    { key: 'protein_g', label: 'たんぱく質', unit: 'g', d: 1 },
    { key: 'fat_g', label: '脂質', unit: 'g', d: 1 },
    { key: 'carbs_g', label: '炭水化物', unit: 'g', d: 1 },
  ]
  const shortName = (n) => n.replace(/\s*(［[^］]*］|＜[^＞]*＞|（[^）]*）)\s*/g, ' ').replace(/\s+/g, ' ').trim()
  VIZ.register('ms-nutrition', (el, D) => {
    const S = D.scan
    const foods = D.foods
    const find = (code) => foods.find((f) => f.code === code) || foods[0]
    // 例：ごはん・鶏のから揚げ・キャベツ（候補にない番号なら先頭から）
    const has = (code, i) => (foods.some((f) => f.code === code) ? code : foods[i % foods.length].code)
    const st = {
      rows: [{ code: has('01088', 0), g: 200 }, { code: has('11289', 1), g: 120 }, { code: has('06061', 2), g: 50 }],
      aiShift: 0,
    }
    const ctl = h('div', { class: 'viz-nut-rows' })
    const out = h('div')
    el.append(ctl, out)
    function buildControls() {
      ctl.replaceChildren()
      st.rows.forEach((r, i) => {
        const select = h('select', { class: 'viz-select', onchange: (e) => { r.code = e.target.value; render() } }, foods.map((f) => h('option', { value: f.code, text: `${f.code} ${shortName(f.name)}`, selected: f.code === r.code || null })))
        ctl.append(h('div', { class: 'viz-nut-row' }, [
          h('span', { class: 'viz-key viz-key-rect', style: `background:${C.series[i]}` }),
          select,
          VIZ.slider({ label: '推定重量', min: 0, max: 400, step: 10, value: r.g, unit: ' g', onInput: (v) => { r.g = v; render() } }),
          st.rows.length > 1 ? h('button', { class: 'viz-btn', type: 'button', text: '外す', onclick: () => { st.rows.splice(i, 1); buildControls(); render() } }) : null,
        ]))
      })
      const btns = h('div', { class: 'viz-controls' })
      if (st.rows.length < 4) btns.append(h('button', { class: 'viz-btn', type: 'button', text: '＋ 品目を足す', onclick: () => { st.rows.push({ code: foods[st.rows.length * 5 % foods.length].code, g: 100 }); buildControls(); render() } }))
      btns.append(VIZ.slider({ label: 'AI のカロリーだけずれたら', min: -60, max: 60, step: 5, value: st.aiShift, unit: ' %', fmtV: fmt.signed, onInput: (v) => { st.aiShift = v; render() } }))
      ctl.append(btns)
    }
    function render() {
      const items = st.rows.map((r, i) => {
        const f = find(r.code)
        const v = {}
        NUTS.forEach((n) => { v[n.key] = (Number(f[n.key]) * r.g) / 100 })
        return { i, f, g: r.g, v, color: C.series[i], name: shortName(f.name) }
      })
      const total = {}
      NUTS.forEach((n) => { total[n.key] = items.reduce((a, it) => a + it.v[n.key], 0) })
      out.replaceChildren()
      out.append(h('h4', { class: 'viz-step-title', text: '① 品目ごとに「100g あたりの値 × 重さ ÷ 100」を足す' }))
      NUTS.forEach((n) => {
        const row = h('div', { class: 'viz-nut-bar' }, [h('div', { class: 'viz-nut-label' }, [n.label, h('b', { text: ` ${fmt.n(total[n.key], n.d)} ${n.unit}` })])])
        const bar = h('div')
        row.append(bar)
        out.append(row)
        VIZ.segBar(bar, items.map((it) => ({ name: it.name, value: it.v[n.key], color: it.color, dark: it.i === 3, text: fmt.n(it.v[n.key], n.d), tipValue: `${fmt.n(it.v[n.key], n.d)} ${n.unit}（100g あたり ${fmt.n(Number(it.f[n.key]), 1)} × ${it.g}g ÷ 100）` })), { legend: false, aria: `${n.label}の内訳` })
      })
      out.append(VIZ.legend(items.map((it) => ({ label: `${it.name}（${it.g}g）`, color: it.color })), 'rect'))
      out.append(VIZ.table(['品目', '重さ', ...NUTS.map((n) => `${n.label}（${n.unit}）`)], [
        ...items.map((it) => [it.name, `${it.g} g`, ...NUTS.map((n) => fmt.n(it.v[n.key], n.d))]),
        ['合計', '', ...NUTS.map((n) => fmt.n(total[n.key], n.d))],
      ]))

      // ② 矛盾チェック
      const F = S.energyFactors
      const kcal = total.calories * (1 + st.aiShift / 100)
      const energy = total.protein_g * F.protein_g + total.fat_g * F.fat_g + total.carbs_g * F.carbs_g
      const tol = Math.max(S.absoluteTolerance, kcal * S.relativeTolerance)
      const diff = energy - kcal
      const bad = Math.abs(diff) > tol
      out.append(h('h4', { class: 'viz-step-title', text: `② カロリーと P×${F.protein_g}＋F×${F.fat_g}＋C×${F.carbs_g} が大きくずれていないか（MealNutritionEstimate）` }))
      const W = 760
      const lo = 0
      const hi = Math.max(kcal + tol, energy, 100) * 1.15
      const xs = (v) => 20 + ((v - lo) / (hi - lo)) * (W - 40)
      const svg = s('svg', { viewBox: `0 0 ${W} 96`, class: 'viz-svg', role: 'img', 'aria-label': 'カロリーの許容範囲' })
      out.append(svg)
      s('line', { x1: xs(lo), x2: xs(hi), y1: 60, y2: 60, class: 'viz-axis' }, svg)
      const nice = hi > 2000 ? 500 : hi > 800 ? 200 : 100
      for (let t = 0; t <= hi; t += nice) {
        s('line', { x1: xs(t), x2: xs(t), y1: 60, y2: 64, class: 'viz-axis' }, svg)
        s('text', { x: xs(t), y: 78, 'text-anchor': 'middle', class: 'viz-tick', text: fmt.n(t) }, svg)
      }
      const g1 = s('g', { class: 'viz-bar' }, svg)
      s('rect', { x: xs(Math.max(0, kcal - tol)), y: 40, width: xs(kcal + tol) - xs(Math.max(0, kcal - tol)), height: 20, rx: 4, fill: C.series[0], 'fill-opacity': 0.18 }, g1)
      VIZ.attachTip(g1, () => [{ value: `${fmt.n(Math.max(0, kcal - tol))}〜${fmt.n(kcal + tol)} kcal`, label: `許容範囲（± max(${S.absoluteTolerance}kcal, ${S.relativeTolerance * 100}%)）` }])
      s('line', { x1: xs(kcal), x2: xs(kcal), y1: 34, y2: 60, stroke: C.series[0], 'stroke-width': 2 }, svg)
      s('text', { x: xs(kcal), y: 28, 'text-anchor': 'middle', class: 'viz-mark-label', text: `カロリー ${fmt.n(kcal)}` }, svg)
      s('path', { d: `M${xs(energy)},60 l-7,-12 h14 z`, fill: C.ink }, svg)
      s('text', { x: xs(energy), y: 92, 'text-anchor': 'middle', class: 'viz-mark-label', text: `PFC から ${fmt.n(energy)}` }, svg)
      out.append(h('div', { class: 'viz-result' }, [
        VIZ.badge(bad ? 'critical' : 'good', bad ? '不整合 → 栄養値は自動入力しない' : '整合している → そのまま使う'),
        h('span', { class: 'viz-result-msg', text: `差 ${fmt.signed(Math.round(diff))} kcal（許容 ±${fmt.n(tol)} kcal）` }),
      ]))
      out.append(h('p', { class: 'viz-note', text: '食品成分表の値どうしなら、ほぼ必ず範囲に入ります。「AI のカロリーだけずれたら」を動かすと、AI がカロリーだけ間違えた場合に弾かれる様子が見られます（実際は品目ごとの値にも同じチェックがかかります）。' }))
    }
    buildControls()
    render()
  })

  // ---------------------------------------------------------------- 送るデータの中身（payload）
  VIZ.register('ms-request', (el, D) => {
    const S = D.scan
    const nodes = [
      { id: 'prompt', x: 20, y: 40, w: 300, h: 46, title: 'PROMPT', sub: '判定のしかた・答え方の指示（固定の文）', kind: 'service', align: 'left' },
      { id: 'refs', x: 20, y: 94, w: 300, h: 46, title: `食品成分表の候補 ${D.foods.length} 食品`, sub: '100g あたりの値を JSON で付け足す', kind: 'db', align: 'left' },
      { id: 'hint', x: 20, y: 148, w: 300, h: 46, title: '内容欄のヒント（あれば）', sub: '最大 255 文字。「指示ではない」と添える', kind: 'view', align: 'left' },
      { id: 'image', x: 20, y: 214, w: 300, h: 46, title: '写真（input_image）', sub: `JPEG を base64 に。detail: "high"`, kind: 'lib', align: 'left' },
      { id: 'schema', x: 20, y: 280, w: 300, h: 46, title: '答えの形（text.format）', sub: 'json_schema・strict: true', kind: 'controller', align: 'left' },
      { id: 'txt', x: 360, y: 97, w: 100, h: 40, title: 'input_text', shape: 'pill', kind: 'service', mono: true },
      { id: 'openai', x: 520, y: 140, w: 170, h: 80, title: 'OpenAI', sub: `${S.model}\nstore: false`, kind: 'ext' },
      { id: 'json', x: 750, y: 140, w: 230, h: 80, title: '決まった形の JSON', sub: 'category・confidence・\ncontent・components …', kind: 'model' },
    ]
    const groups = [{ x: 8, y: 10, w: 324, h: 194, label: '1つの文字列にまとめる', color: '#7c3aed' }]
    const edges = [
      { from: 'prompt', to: 'txt', fromPt: [320, 63], via: [[340, 63], [340, 110]], toPt: [360, 110], noArrow: true },
      { from: 'refs', to: 'txt', fromPt: [320, 117], toPt: [360, 117], noArrow: true },
      { from: 'hint', to: 'txt', fromPt: [320, 171], via: [[340, 171], [340, 124]], toPt: [360, 124], noArrow: true },
      { from: 'txt', to: 'openai', fromPt: [460, 117], via: [[490, 117], [490, 165]], toPt: [520, 165] },
      { from: 'image', to: 'openai', fromPt: [320, 237], via: [[490, 237], [490, 185]], toPt: [520, 185] },
      { from: 'schema', to: 'openai', fromPt: [320, 303], via: [[505, 303], [505, 205]], toPt: [520, 205] },
      { from: 'openai', to: 'json', label: 'JSON.parse' },
    ]
    VIZ.diagram(el, { w: 1000, h: 336, nodes, edges, groups, aria: 'OpenAI に送るものと返ってくるもの' })
  })

  // ---------------------------------------------------------------- 返ってくる JSON の形（SCHEMA）
  VIZ.register('ms-schema', (el, D) => {
    const max = D.scan.maxComponents
    const nodes = [
      { id: 'root', x: 10, y: 170, w: 120, h: 44, title: 'SCHEMA', sub: 'object', kind: 'service', mono: true },
      { id: 'category', x: 190, y: 10, w: 230, h: 44, title: 'category', sub: 'enum 6 種（real_common_food …）', kind: 'model', mono: true },
      { id: 'authenticity', x: 190, y: 64, w: 230, h: 44, title: 'authenticity', sub: 'enum 3 種', kind: 'model', mono: true },
      { id: 'confidence', x: 190, y: 118, w: 230, h: 44, title: 'confidence', sub: '整数（0〜100 を確認）', kind: 'model', mono: true },
      { id: 'signs', x: 190, y: 172, w: 230, h: 44, title: 'imitation_signs', sub: '文字列の配列（サンプルらしさの理由）', kind: 'model', mono: true },
      { id: 'content', x: 190, y: 226, w: 230, h: 44, title: 'content', sub: '料理名（内容欄に入る）', kind: 'model', mono: true },
      { id: 'components', x: 190, y: 290, w: 230, h: 50, title: 'components', sub: `配列（最大 ${max} 品目）`, kind: 'controller', mono: true },
      { id: 'name', x: 490, y: 216, w: 220, h: 40, title: 'name', sub: '品目名', kind: 'lib', mono: true },
      { id: 'weight', x: 490, y: 264, w: 220, h: 40, title: 'estimated_weight_g', sub: '数値 or null', kind: 'lib', mono: true },
      { id: 'code', x: 490, y: 312, w: 220, h: 40, title: 'food_code', sub: `候補 ${D.foods.length} 個の番号か null だけ`, kind: 'lib', mono: true },
      { id: 'per100', x: 490, y: 360, w: 220, h: 40, title: 'nutrients_per_100g', sub: 'object', kind: 'lib', mono: true },
      { id: 'n4', x: 770, y: 352, w: 210, h: 56, title: 'calories / protein_g\nfat_g / carbs_g', sub: '数値 or null', kind: 'db', mono: true },
    ]
    // 木の形：親の右端 → 縦の幹 → 子の左端
    const byId = Object.fromEntries(nodes.map((n) => [n.id, n]))
    const branch = (parent, kids, trunkX) => kids.map((id) => {
      const p = byId[parent]
      const c = byId[id]
      const py = p.y + p.h / 2
      const cy = c.y + c.h / 2
      return { from: parent, to: id, noArrow: true, fromPt: [p.x + p.w, py], via: [[trunkX, py], [trunkX, cy]], toPt: [c.x, cy] }
    })
    const edges = branch('root', ['category', 'authenticity', 'confidence', 'signs', 'content', 'components'], 160)
      .concat(branch('components', ['name', 'weight', 'code', 'per100'], 455), [{ from: 'per100', to: 'n4', noArrow: true }])
    VIZ.diagram(el, { w: 1000, h: 412, nodes, edges, hover: 'chain', aria: 'AI に返させる JSON の形' })
    el.append(h('p', { class: 'viz-note', text: 'すべて required・additionalProperties: false（決められた項目以外は返させない）。food_code が候補と一致した品目は、AI の nutrients_per_100g ではなく食品成分表の値を使います。' }))
  })
})()
