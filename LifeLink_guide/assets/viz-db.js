// 7. DBとゲームの定数 の図。数字は VIZDATA.game（config/game.yml）・VIZDATA.tables（db/schema.rb）から読む
;(function () {
  'use strict'
  const { C, ITEMS, h, s, fmt } = VIZ

  // ---------------------------------------------------------------- 計算（app/services/score_calculator.rb と同じ式）
  // Ruby は BigDecimal で四捨五入（0.5 は 0 から遠い方へ）。ここでは同じ向きに丸める
  const roundHalfUp = (x, d = 0) => {
    const p = 10 ** d
    return (Math.sign(x) * Math.round(Math.abs(x) * p + 1e-9)) / p
  }
  function makeGame(game) {
    const cap = game.score.cap
    const w = game.score.weights
    const P = game.points
    const ratio = (actual, target, capIt) => {
      if (!target || target <= 0) return 0
      let v = (actual / target) * 100
      if (capIt) v = Math.min(v, cap)
      return roundHalfUp(v, 1)
    }
    const mealScore = (percents) => {
      const pts = percents.map((p) => Math.max(100 - Math.abs(p - 100), 0))
      return roundHalfUp(pts.reduce((a, b) => a + b, 0) / pts.length, 1)
    }
    const capped = (v) => Math.min(v, cap)
    const totalPercent = (scores) => roundHalfUp(ITEMS.reduce((a, it) => a + capped(scores[it.key]) * w[it.key], 0), 1)
    const pointChange = (score) => roundHalfUp((capped(score) - P.base) * P.multiplier)
    const clamp = (v) => Math.min(P.max, Math.max(P.min, v))
    const totalPoints = (points) => roundHalfUp(ITEMS.reduce((a, it) => a + points[it.key] * w[it.key], 0))
    const moods = [...game.mood].sort((a, b) => b.min_points - a.min_points)
    const mood = (total) => moods.find((m) => total >= m.min_points) || moods.at(-1)
    return { cap, w, P, ratio, mealScore, capped, totalPercent, pointChange, clamp, totalPoints, moods, mood }
  }
  const MOOD_COLORS = ['#84b9f3', '#519ced', '#2370cd', '#0f4a96'] // 順序のある段階：同じ青の明→暗（一番明るい段も白地で 2:1 以上）

  function moodBand(el, G, marker) {
    const asc = [...G.moods].sort((a, b) => a.min_points - b.min_points)
    const parts = asc.map((m, i) => {
      const to = (asc[i + 1] ? asc[i + 1].min_points : G.P.max + 1) - 1
      return { name: `${m.label}（${fmt.n(m.min_points)}〜${fmt.n(Math.min(to, G.P.max))}）`, value: Math.min(to, G.P.max) - m.min_points + 1, color: MOOD_COLORS[i], dark: i === 0, text: m.label, tipValue: `${fmt.n(m.min_points)}〜${fmt.n(Math.min(to, G.P.max))} pt` }
    })
    const wrap = h('div', { class: 'viz-moodband' })
    el.append(wrap)
    VIZ.segBar(wrap, parts, { aria: '総合ポイントと気分の境目' })
    const svg = wrap.querySelector('svg')
    if (marker !== undefined) {
      const x = (marker / (G.P.max + 1)) * 760
      s('path', { d: `M${x - 7},-9 L${x + 7},-9 L${x},0 Z`, fill: C.ink }, svg)
    }
    const ticks = h('div', { class: 'viz-band-ticks' })
    asc.forEach((m) => ticks.append(h('span', { style: `left:${(m.min_points / (G.P.max + 1)) * 100}%`, text: fmt.n(m.min_points) })))
    ticks.append(h('span', { style: 'left:100%', text: fmt.n(G.P.max) }))
    wrap.insertBefore(ticks, wrap.querySelector('.viz-legend'))
  }

  // ---------------------------------------------------------------- スコアとポイントの計算機
  VIZ.register('db-calc', (el, D) => {
    const G = makeGame(D.game)
    const st = { sleepTarget: 8, sleepActual: 6, meal: [90, 80, 120, 100], tasks: 3, done: 2, workTarget: 120, workActual: 90, prev: G.P.initial }
    const controls = h('div', { class: 'viz-calc-grid' })
    const out = h('div')
    el.append(controls, out)

    const group = (item, children) => h('div', { class: 'viz-calc-group', style: `--c:${item.color}` }, [h('div', { class: 'viz-calc-head' }, [h('span', { class: 'viz-key viz-key-rect', style: `background:${item.color}` }), item.label]), ...children])
    const upd = (key) => (v) => { st[key] = v; render() }
    const doneSlider = VIZ.slider({ label: '今日チェックした数', min: 0, max: st.tasks, value: st.done, unit: ' 個', onInput: upd('done') })
    controls.append(
      group(ITEMS[0], [
        VIZ.slider({ label: '目標の睡眠時間', min: 4, max: 10, step: 0.5, value: st.sleepTarget, unit: ' 時間', fmtV: (v) => fmt.n(v, 1), onInput: upd('sleepTarget') }),
        VIZ.slider({ label: '実際に寝た時間', min: 0, max: 12, step: 0.5, value: st.sleepActual, unit: ' 時間', fmtV: (v) => fmt.n(v, 1), onInput: upd('sleepActual') }),
      ]),
      group({ ...ITEMS[1], label: '食事（目標に対する %）' }, ['カロリー', 'たんぱく質', '脂質', '炭水化物'].map((name, i) =>
        VIZ.slider({ label: name, min: 0, max: 200, step: 5, value: st.meal[i], unit: ' %', onInput: (v) => { st.meal[i] = v; render() } }))),
      group(ITEMS[2], [
        VIZ.slider({ label: '有効なタスクの数', min: 1, max: 6, value: st.tasks, unit: ' 個', onInput: (v) => { st.tasks = v; doneSlider.input.max = v; if (st.done > v) { st.done = v; doneSlider.set(v) } render() } }),
        doneSlider,
      ]),
      group(ITEMS[3], [
        VIZ.slider({ label: '目標のワーク時間', min: 30, max: 300, step: 10, value: st.workTarget, unit: ' 分', onInput: upd('workTarget') }),
        VIZ.slider({ label: '実際のワーク時間', min: 0, max: 480, step: 10, value: st.workActual, unit: ' 分', onInput: upd('workActual') }),
      ]),
      h('div', { class: 'viz-calc-group viz-calc-prev' }, [
        h('div', { class: 'viz-calc-head', text: '前日までのポイント' }),
        VIZ.slider({ label: '4項目とも', min: G.P.min, max: G.P.max, step: 10, value: st.prev, unit: ' pt', onInput: upd('prev') }),
      ]),
    )

    function render() {
      const scores = {
        sleep: G.ratio(st.sleepActual * 60, st.sleepTarget * 60, true),
        meal: G.mealScore(st.meal),
        exercise: G.ratio(st.done, st.tasks, true),
        work: G.ratio(st.workActual, st.workTarget, false),
      }
      const total = G.totalPercent(scores)
      const change = {}
      const points = {}
      ITEMS.forEach((it) => { change[it.key] = G.pointChange(scores[it.key]); points[it.key] = G.clamp(st.prev + change[it.key]) })
      const totalPt = G.totalPoints(points)
      const mood = G.mood(totalPt)
      out.replaceChildren()

      // ① スコア → 総合達成度（重みつきの内訳）
      out.append(h('h4', { class: 'viz-step-title', text: '① 今日のスコア → 総合達成度（重みつき）' }))
      out.append(h('div', { class: 'viz-stats' }, [
        ...ITEMS.map((it) => VIZ.stat(`${it.label}スコア`, `${fmt.n(scores[it.key], 1)}`, `重み ${G.w[it.key]}${scores[it.key] > G.cap ? `・計算は ${G.cap} で頭打ち` : ''}`)),
        VIZ.stat('総合達成度', `${fmt.n(total, 1)}%`, 'Σ min(スコア,100) × 重み'),
      ]))
      const parts = ITEMS.map((it) => {
        const v = G.capped(scores[it.key]) * G.w[it.key]
        return { name: `${it.label}（${fmt.n(G.capped(scores[it.key]), 1)} × ${G.w[it.key]}）`, value: v, color: it.color, dark: it.key === 'work', text: `${fmt.n(v, 1)}`, tipValue: `${fmt.n(v, 1)} ポイント分` }
      })
      parts.push({ name: '届かなかった分', value: Math.max(0, 100 - total), color: C.grid, dark: true, text: '', tipValue: `${fmt.n(Math.max(0, 100 - total), 1)}` })
      const seg = h('div')
      out.append(seg)
      VIZ.segBar(seg, parts, { total: 100, aria: '総合達成度の内訳' })

      // ② ポイントの増減（0 を中心に左右へ）
      out.append(h('h4', { class: 'viz-step-title', text: `② 日付が変わったときのポイントの増減（round((min(スコア, ${G.cap}) − ${G.P.base}) × ${G.P.multiplier})）` }))
      const W = 760
      const rowH = 32
      const svg = s('svg', { viewBox: `0 0 ${W} ${ITEMS.length * rowH + 26}`, class: 'viz-svg', role: 'img', 'aria-label': 'ポイントの増減' })
      out.append(svg)
      const zero = 120 + (W - 240) / 2
      const unit = (W - 240) / 2 / 100
      ;[-100, -50, 0, 50, 100].forEach((t) => {
        s('line', { x1: zero + t * unit, x2: zero + t * unit, y1: 0, y2: ITEMS.length * rowH, class: t === 0 ? 'viz-axis' : 'viz-grid' }, svg)
        s('text', { x: zero + t * unit, y: ITEMS.length * rowH + 16, 'text-anchor': 'middle', class: 'viz-tick', text: fmt.signed(t) }, svg)
      })
      ITEMS.forEach((it, i) => {
        const cy = i * rowH + rowH / 2
        const v = change[it.key]
        s('text', { x: 110, y: cy + 4, 'text-anchor': 'end', class: 'viz-row-label', text: it.label }, svg)
        const g = s('g', { class: 'viz-bar' }, svg)
        s('rect', { x: 120, y: cy - 14, width: W - 240, height: 28, fill: 'transparent' }, g)
        const len = Math.abs(v) * unit
        const x0 = v >= 0 ? zero : zero - len
        if (len > 0) s('rect', { x: x0, y: cy - 9, width: len, height: 18, rx: 4, fill: v >= 0 ? '#257de0' : '#ec4647' }, g)
        s('text', { x: v >= 0 ? zero + len + 6 : zero - len - 6, y: cy + 4, 'text-anchor': v >= 0 ? 'start' : 'end', class: 'viz-value', text: `${fmt.signed(v)} pt` }, g)
        s('text', { x: W - 4, y: cy + 4, 'text-anchor': 'end', class: 'viz-tick', text: `${fmt.n(st.prev)} → ${fmt.n(points[it.key])}` }, g)
        VIZ.attachTip(g, () => [{ value: `${fmt.signed(v)} pt`, label: `${it.label}（スコア ${fmt.n(scores[it.key], 1)}）` }, { value: `${fmt.n(points[it.key])} pt`, label: `確定後（${G.P.min}〜${G.P.max} に収める）` }])
      })

      // ③ 総合ポイント → 気分
      out.append(h('h4', { class: 'viz-step-title', text: '③ 総合ポイント → キャラの気分' }))
      out.append(h('div', { class: 'viz-stats' }, [
        VIZ.stat('総合ポイント', `${fmt.n(totalPt)} pt`, 'Σ 確定後のポイント × 重み'),
        VIZ.stat('気分', mood.label, `${fmt.n(mood.min_points)} pt 以上`),
      ]))
      const band = h('div')
      out.append(band)
      moodBand(band, G, totalPt)
      out.append(VIZ.table(['項目', 'スコア', '総合達成度への寄与', 'ポイント増減', '確定後'], ITEMS.map((it) => [it.label, fmt.n(scores[it.key], 1), fmt.n(G.capped(scores[it.key]) * G.w[it.key], 1), fmt.signed(change[it.key]), fmt.n(points[it.key])])))
    }
    render()
  })

  // ---------------------------------------------------------------- 実績とスコアの関係
  VIZ.register('db-score-curve', (el, D) => {
    const G = makeGame(D.game)
    const xsVals = Array.from({ length: 201 }, (_, i) => i)
    const series = [
      { name: '睡眠・運動', color: ITEMS[0].color, points: xsVals.map((x) => [x, Math.min(x, G.cap)]) },
      { name: 'ワーク', color: ITEMS[3].color, points: xsVals.map((x) => [x, x]) },
      { name: '食事（栄養素1つ）', color: ITEMS[1].color, points: xsVals.map((x) => [x, Math.max(100 - Math.abs(x - 100), 0)]) },
    ]
    VIZ.lineChart(el, {
      aria: '目標に対する実績とスコアの関係',
      x: { min: 0, max: 200, ticks: [0, 50, 100, 150, 200], fmt: (v) => `${v}%`, label: '目標に対する実績' },
      y: { min: 0, max: 200, ticks: [0, 50, 100, 150, 200], label: 'スコア' },
      vrefs: [{ x: 100, label: '目標ちょうど' }],
      series,
      table: { headers: ['実績（目標の %）', '睡眠・運動', 'ワーク', '食事（栄養素1つ）'], rows: [0, 50, 80, 100, 120, 150, 200].map((x) => [`${x}%`, Math.min(x, G.cap), x, Math.max(100 - Math.abs(x - 100), 0)].map(String)) },
    })
  })

  // ---------------------------------------------------------------- スコアとポイント増減
  VIZ.register('db-point-curve', (el, D) => {
    const G = makeGame(D.game)
    const pts = Array.from({ length: 201 }, (_, x) => [x, G.pointChange(x)])
    VIZ.lineChart(el, {
      aria: 'スコアとポイントの増減',
      x: { min: 0, max: 200, ticks: [0, 50, 100, 150, 200], label: 'その日のスコア' },
      y: { min: -100, max: 100, ticks: [-100, -50, 0, 50, 100], fmt: fmt.signed, label: 'ポイントの増減' },
      refs: [{ y: 0, label: '' }],
      vrefs: [{ x: G.cap, label: `${G.cap} で頭打ち` }],
      markers: [{ x: G.P.base, y: 0, label: `スコア ${G.P.base} で ±0`, color: C.series[0] }, { x: 0, y: G.pointChange(0), label: `記録なし（0）は ${fmt.signed(G.pointChange(0))}`, color: C.series[0] }],
      series: [{ name: 'ポイントの増減', color: C.series[0], points: pts }],
      endLabels: false,
      table: { headers: ['スコア', '増減'], rows: [0, 25, 50, 75, 100, 150, 200].map((x) => [String(x), fmt.signed(G.pointChange(x))]) },
    })
  })

  VIZ.register('db-mood-band', (el, D) => moodBand(el, makeGame(D.game)))

  // ---------------------------------------------------------------- 進化：段階のライン（対数目盛り）と到達日数
  function evoSim(E, items) {
    // 毎日 items 項目を記録したとき（休みなし）の累計。record_points = 記録ポイント × 倍率（10分の1単位）÷ 10（切り捨て）
    const mult = (streak) => Math.min(E.multiplier.base_tenths + E.multiplier.step_tenths * streak, E.multiplier.max_tenths)
    const days = []
    let total = 0
    for (let d = 1; d <= 3000 && total < E.stage_thresholds.at(-1); d += 1) {
      total += items * Math.floor((E.points_per_record * mult(d)) / 10)
      days.push(total)
    }
    return { mult, reachDay: (th) => days.findIndex((t) => t >= th) + 1 }
  }
  VIZ.register('db-evo-stage', (el, D) => {
    const E = D.game.evolution
    const sim = evoSim(E, 4)
    const sim1 = evoSim(E, 1)
    const rows = E.stage_thresholds.slice(1).map((th, i) => ({
      label: `段階${i + 1}`, value: th, sub: '必要な累計ポイント',
    }))
    VIZ.hbar(el, { rows, log: { min: 100 }, fmt: (v) => `${fmt.n(v)} pt`, labelW: 70, color: C.series[0], aria: '進化の段階に必要なポイント', table: false })
    el.append(h('table', { class: 'viz-mini-table viz-evo-days' }, [
      h('tr', {}, ['段階', '必要な累計ポイント', '毎日4項目を記録', '毎日1項目だけ記録'].map((x) => h('th', { text: x }))),
      ...E.stage_thresholds.slice(1).map((th, i) => h('tr', {}, [`段階${i + 1}`, `${fmt.n(th)} pt`, `${sim.reachDay(th)}日目`, `${sim1.reachDay(th)}日目`].map((x) => h('td', { text: x })))),
    ]))
  })

  VIZ.register('db-multiplier', (el, D) => {
    const E = D.game.evolution
    const { mult } = evoSim(E, 4)
    const maxDay = Math.ceil((E.multiplier.max_tenths - E.multiplier.base_tenths) / E.multiplier.step_tenths)
    const pts = Array.from({ length: 120 }, (_, i) => [i + 1, mult(i + 1) / 10])
    VIZ.lineChart(el, {
      aria: '継続日数と倍率',
      x: { min: 1, max: 120, ticks: [1, 30, 60, 90, 120], fmt: (v) => `${v}日`, label: '継続日数（今日を含む）' },
      y: { min: 0, max: 10, ticks: [0, 2, 4, 6, 8, 10], fmt: (v) => `${v}倍`, label: '倍率' },
      vrefs: [{ x: maxDay, label: `${maxDay}日目から ${E.multiplier.max_tenths / 10}倍で一定` }],
      markers: [{ x: 1, y: mult(1) / 10, color: C.series[0] }],
      series: [{ name: '倍率', color: C.series[0], points: pts }],
      endLabels: false,
      table: { headers: ['継続日数', '倍率', '1項目のポイント'], rows: [1, 2, 7, 30, 60, maxDay, 120].map((d) => [`${d}日`, `${mult(d) / 10}倍`, `${Math.floor(E.points_per_record * mult(d) / 10)} pt`]) },
    })
  })

  // ---------------------------------------------------------------- 1日の区切りと「集計日」
  VIZ.register('db-day', (el, D) => {
    const st = { bed: 23, hours: 7.5 }
    const ctl = h('div', { class: 'viz-controls' })
    const fig = h('div')
    const info = h('div', { class: 'viz-panel' })
    el.append(ctl, h('div', { class: 'viz-split' }, [fig, info]))
    const hh = (t) => { const m = ((t % 24) + 24) % 24; return `${Math.floor(m)}:${String(Math.round((m % 1) * 60)).padStart(2, '0')}` }
    ctl.append(
      VIZ.slider({ label: '寝た時刻', min: 20, max: 27, step: 0.5, value: st.bed, fmtV: (v) => `${v >= 24 ? '翌' : ''}${hh(v)}`, onInput: (v) => { st.bed = v; render() } }),
      VIZ.slider({ label: '睡眠時間', min: 1, max: 12, step: 0.5, value: st.hours, unit: ' 時間', fmtV: (v) => fmt.n(v, 1), onInput: (v) => { st.hours = v; render() } }),
    )
    const grace = D.game.character.hungry_grace_minutes
    function render() {
      fig.replaceChildren()
      const W = 640
      const H = 224
      const x0 = 40
      const from = 18 // 12/1 18:00
      const to = 18 + 24 // 12/2 18:00
      const xs = (t) => x0 + ((t - from) / (to - from)) * (W - x0 - 20)
      const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'viz-svg', role: 'img', 'aria-label': '日付をまたぐ睡眠と集計日' })
      fig.append(svg)
      s('rect', { x: xs(from), y: 30, width: xs(24) - xs(from), height: 130, fill: '#f6f3ec' }, svg)
      s('text', { x: xs(from) + 8, y: 48, class: 'viz-group-label', fill: C.ink2, text: '12月1日' }, svg)
      s('text', { x: xs(24) + 8, y: 48, class: 'viz-group-label', fill: C.ink2, text: '12月2日' }, svg)
      s('line', { x1: xs(24), x2: xs(24), y1: 22, y2: 172, stroke: C.ink, 'stroke-width': 1.5 }, svg)
      s('text', { x: xs(24), y: 16, 'text-anchor': 'middle', class: 'viz-ref-label', text: '日本時間 0:00（日付の区切り）' }, svg)
      for (let t = from; t <= to; t += 6) {
        s('line', { x1: xs(t), x2: xs(t), y1: 160, y2: 165, class: 'viz-axis' }, svg)
        s('text', { x: xs(t), y: 180, 'text-anchor': 'middle', class: 'viz-tick', text: hh(t) }, svg)
      }
      s('line', { x1: xs(from), x2: xs(to), y1: 160, y2: 160, class: 'viz-axis' }, svg)
      const wake = st.bed + st.hours
      const wakeDay = wake >= 24 ? 2 : 1
      // 睡眠の帯
      const g = s('g', { class: 'viz-bar' }, svg)
      s('rect', { x: xs(st.bed), y: 70, width: xs(Math.min(wake, to)) - xs(st.bed), height: 26, rx: 4, fill: ITEMS[0].color }, g)
      s('text', { x: xs(st.bed) + 8, y: 88, class: 'viz-seg-label', fill: '#fff', text: `睡眠 ${fmt.n(st.hours, 1)}時間` }, g)
      VIZ.attachTip(g, () => [{ value: `${hh(st.bed)} → ${wake >= 24 ? '翌' : ''}${hh(wake)}`, label: `recorded_on = 12月${wakeDay}日` }])
      // 起床 → 集計日
      s('line', { x1: xs(Math.min(wake, to)), x2: xs(Math.min(wake, to)), y1: 96, y2: 126, stroke: C.ink, 'stroke-width': 1.5 }, svg)
      s('text', { x: xs(Math.min(wake, to)), y: 142, 'text-anchor': wake > 36 ? 'end' : 'middle', class: 'viz-mark-label', text: `起床 → 12月${wakeDay}日の睡眠` }, svg)
      // 確定のタイミング
      s('text', { x: x0, y: 214, class: 'viz-node-sub', fill: C.ink2, text: '12月1日のスコアの確定：12月2日に最初に API を使ったとき（DailyFinalizer）。夜中の 0:00 に自動では動きません' }, svg)
      const utc = st.bed - 9 // 12/1 0:00（日本時間）からの時間
      info.replaceChildren(
        h('h4', { text: '計算の結果' }),
        h('table', { class: 'viz-mini-table' }, [
          h('tr', {}, [h('th', { text: '寝た' }), h('td', { text: `12月${st.bed >= 24 ? 2 : 1}日 ${hh(st.bed)}` })]),
          h('tr', {}, [h('th', { text: '起きた' }), h('td', { text: `12月${wakeDay}日 ${hh(wake)}` })]),
          h('tr', {}, [h('th', { text: 'recorded_on（集計日）' }), h('td', { text: `12月${wakeDay}日` })]),
          h('tr', {}, [h('th', { text: 'DB の slept_at（UTC）' }), h('td', { text: `${utc < 0 ? '11月30' : `12月${1 + Math.floor(utc / 24)}`}日 ${hh(utc)}` })]),
        ]),
        h('p', { class: 'viz-note', html: `睡眠は<b>起床した日</b>のスコアに入ります。DB には UTC（日本時間 − 9 時間）で入るので、直接見ると時刻がずれて見えます。食事の空腹判定の猶予（<code>hungry_grace_minutes</code>）は ${grace} 分です。` }),
      )
    }
    render()
  })

  // ---------------------------------------------------------------- ER 図（クリックで列の一覧）
  VIZ.register('db-er', (el, D) => {
    const T = D.tables
    const pos = {
      goals: [20, 20], daily_achievements: [215, 20], sleep_records: [410, 20], work_records: [605, 20], exercise_records: [800, 20],
      characters: [20, 140], exercise_tasks: [800, 140],
      character_state_logs: [20, 260], exercise_task_completions: [800, 260],
      evolution_point_logs: [20, 380], follows: [215, 380], meals: [410, 380], notifications: [605, 380], nutrition_standards: [800, 380],
      active_storage: [215, 480], character_animations: [410, 480], meal_food_items: [605, 480], food_compositions: [800, 480],
    }
    const JP = {
      users: 'ユーザー', goals: '目標（1人1行）', daily_achievements: '日ごとのスコア・ポイント', sleep_records: '睡眠の記録', work_records: 'ワークの記録',
      exercise_records: '運動の時間の記録', characters: 'キャラ・ポイント', exercise_tasks: '運動タスク', character_state_logs: '状態の履歴',
      exercise_task_completions: 'タスクのチェック', evolution_point_logs: '進化ポイントの履歴', follows: 'フォロー', meals: '食事の記録',
      notifications: '通知', nutrition_standards: '栄養の基準（マスタ）', active_storage: '写真・アイコン', character_animations: '状態ごとの GIF',
      meal_food_items: '食事の食品と量', food_compositions: '食品成分表（マスタ）',
    }
    // 色は「テーブルの役割」のまとまり（凡例つき）
    const GROUPS = [
      { label: '日々の記録', color: '#16a34a', tables: ['sleep_records', 'work_records', 'exercise_records', 'exercise_tasks', 'exercise_task_completions', 'meals', 'meal_food_items'] },
      { label: '目標・スコア', color: '#2563eb', tables: ['goals', 'daily_achievements'] },
      { label: 'キャラ', color: '#ea580c', tables: ['characters', 'character_state_logs', 'evolution_point_logs'] },
      { label: 'SNS', color: '#0891b2', tables: ['follows', 'notifications'] },
      { label: 'マスタ・ファイル（users とつながらない）', color: '#a16207', tables: ['food_compositions', 'nutrition_standards', 'character_animations', 'active_storage'] },
    ]
    const colorOf = (name) => (GROUPS.find((g) => g.tables.includes(name)) || GROUPS[0]).color
    const nodes = [{ id: 'users', x: 380, y: 236, w: 240, h: 56, title: 'users', sub: 'ユーザー（クリックで列を見る）', color: '#b45309', mono: true, fill: '#fff7ed' }]
    for (const [id, [x, y]] of Object.entries(pos)) {
      if (id !== 'active_storage' && !T[id]) continue
      nodes.push({ id, x, y, w: x === 800 ? 192 : 175, h: 46, title: id === 'active_storage' ? 'active_storage_*' : id, sub: JP[id], color: colorOf(id), mono: true })
    }
    const edges = []
    const oneToOne = { goals: true, characters: true }
    for (const [name, t] of Object.entries(T)) {
      if (!pos[name] && name !== 'users') continue
      const seen = new Set()
      for (const fk of t.fks) {
        if (!pos[fk.to] && fk.to !== 'users') continue
        const key = `${fk.to}>${name}`
        const label = name === 'follows' ? fk.column.replace('_id', '') : oneToOne[name] ? '1:1' : ''
        if (seen.has(key) && name !== 'follows') continue
        seen.add(key)
        const e = { from: fk.to, to: name, noArrow: true, label, color: '#a8a29e', dx: name === 'follows' ? (fk.column === 'follower_id' ? -26 : 26) : 0 }
        // characters → evolution_point_logs は間の character_state_logs を左に避ける
        if (name === 'evolution_point_logs') Object.assign(e, { fromPt: [20, 175], via: [[8, 175], [8, 392]], toPt: [20, 392] })
        edges.push(e)
      }
    }
    edges.push({ from: 'meals', to: 'active_storage', noArrow: true, dash: true, label: 'photo', color: '#a8a29e', dx: -34 })
    edges.push({ from: 'users', to: 'active_storage', noArrow: true, dash: true, label: 'avatar', color: '#a8a29e', via: [[400, 330], [400, 500]], dx: 26, dy: -28 })
    const fig = h('div')
    const panel = h('div', { class: 'viz-panel viz-er-panel' })
    el.append(fig, panel)
    nodes.forEach((n) => { if (n.id !== 'active_storage') n.onClick = () => show(n.id) })
    const api = VIZ.diagram(fig, { w: 1000, h: 540, nodes, edges, hover: true, aria: 'テーブルのつながり' })
    fig.append(VIZ.legend([{ label: 'users（中心）', color: '#b45309' }, ...GROUPS.map((g) => ({ label: g.label, color: g.color }))], 'rect'))
    function show(name) {
      const t = T[name]
      Object.values(api.nodes).forEach((g) => g.classList.remove('pulse'))
      api.nodes[name]?.classList.add('pulse')
      const fkCols = Object.fromEntries(t.fks.map((f) => [f.column, f.to]))
      const rows = t.columns.map((c) => {
        const enumMap = t.enums[c.name]
        let note = ''
        if (c.pk) note = '主キー（自動の番号）'
        else if (fkCols[c.name]) note = `→ ${fkCols[c.name]}`
        else if (enumMap) note = Object.entries(enumMap).map(([k, v]) => `${v}=${k}`).join(' / ')
        else if (c.default !== undefined) note = c.default === '' ? '既定 空文字' : `既定 ${c.default}`
        return h('tr', {}, [
          h('td', {}, h('code', { text: c.name })),
          h('td', { text: c.type }),
          h('td', { text: c.notNull || c.pk ? '必須' : '' }),
          h('td', {}, fkCols[c.name] && T[fkCols[c.name]]
            ? h('a', { href: '#er', text: note, onclick: (e) => { e.preventDefault(); show(fkCols[c.name]) } })
            : note),
        ])
      })
      panel.replaceChildren(
        h('h4', {}, [h('code', { text: name }), ` ${JP[name] || ''}`]),
        h('p', { class: 'viz-note' }, [`列 ${t.columns.length} 個・外部キー ${t.fks.length} 本 ・ `, h('a', { href: `vscode://file/@REPO@/db/schema.rb:${t.line}`, text: 'schema.rb で開く' })]),
        h('div', { class: 'viz-er-cols' }, h('table', { class: 'viz-mini-table' }, [h('tr', {}, ['列', '型', '', '意味・つながり'].map((x) => h('th', { text: x }))), ...rows])),
        h('p', { class: 'viz-note', text: 'enum の列は「数字=名前」。DB には数字で入ります。日時（datetime）は UTC で保存されます。' }),
      )
    }
    show('users')
  })
})()
