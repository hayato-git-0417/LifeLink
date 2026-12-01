// 5. コードの読み方 の図。読む6か所のつながり、CharacterStateResolver の判定、HomePage の act() の状態の変わり方
;(function () {
  'use strict'
  const { C, h, s, fmt } = VIZ

  // ---------------------------------------------------------------- 6か所のつながり（「起きた」ボタン1回分）
  VIZ.register('rd-callgraph', (el) => {
    const N = (id, x, y, title, sub, kind, badge, href) => ({ id, x, y, w: 200, h: 50, title, sub, kind, badge, href, mono: true })
    const nodes = [
      N('btn', 20, 20, '「起きた」ボタン', 'HomePage', 'user'),
      N('act', 20, 110, 'act()', 'HomePage.jsx', 'view', '6', '#act'),
      N('api', 20, 200, 'api()', 'api/client.js', 'lib', '1', '#client'),
      N('base', 280, 200, 'BaseController', 'before_action', 'controller', '2', '#base'),
      N('ctrl', 540, 200, 'TimedRecords\nController#finish', '', 'controller'),
      N('timer', 780, 200, 'TimerRecorder#finish', 'services', 'service', '5', '#timer'),
      N('upd', 780, 300, 'DailyAchievementUpdater', 'services', 'service'),
      N('score', 780, 390, 'ScoreCalculator', 'services', 'service', '3', '#score'),
      N('resolver', 540, 300, 'CharacterStateResolver', 'after_action', 'service', '4', '#resolver'),
      N('json', 280, 300, 'JSON を返す', 'render json:', 'controller'),
      N('load', 20, 300, 'load()', 'GET /home で読み直す', 'view'),
    ]
    nodes.find((n) => n.id === 'ctrl').sub = null
    const edges = [
      { from: 'btn', to: 'act', label: 'onClick' },
      { from: 'act', to: 'api', label: "POST /sleep_records/finish", dx: 6, anchor: 'start' },
      { from: 'api', to: 'base' },
      { from: 'base', to: 'ctrl' },
      { from: 'ctrl', to: 'timer' },
      { from: 'timer', to: 'upd' },
      { from: 'upd', to: 'score' },
      { from: 'ctrl', to: 'resolver', label: 'アクションのあと', dx: 6, anchor: 'start' },
      { from: 'resolver', to: 'json' },
      { from: 'json', to: 'load', label: '200 + JSON' },
    ]
    VIZ.diagram(el, { w: 1000, h: 450, nodes, edges, hover: 'chain', aria: 'この章で読む6か所のつながり' })
    el.append(h('p', { class: 'viz-note', text: '丸の数字が、この章の見出しの番号です（クリックでその節へ）。数字のない箱は、つなぎ役として通るだけの場所です。マウスを乗せると、その箱から先・手前をたどれます。' }))
  })

  // ---------------------------------------------------------------- CharacterStateResolver#decide を動かす
  VIZ.register('rd-resolver', (el, D) => {
    const grace = D.game.character.hungry_grace_minutes
    const toMin = (hhmm) => { const [a, b] = hhmm.split(':').map(Number); return a * 60 + b }
    const SLOTS = [
      { type: 'breakfast', label: '朝食', at: toMin(D.game.meal_times.breakfast) },
      { type: 'lunch', label: '昼食', at: toMin(D.game.meal_times.lunch) },
      { type: 'dinner', label: '夕食', at: toMin(D.game.meal_times.dinner) },
    ].sort((a, b) => a.at - b.at)
    const st = { now: 13 * 60 + 30, sleeping: false, working: false, ate: { breakfast: true, lunch: false, dinner: false } }
    const hm = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
    const hungryAt = (now, ate) => {
      for (let i = 0; i < SLOTS.length; i += 1) {
        const sl = SLOTS[i]
        const until = SLOTS[i + 1] ? SLOTS[i + 1].at : 24 * 60
        if (!(sl.at + grace <= now && now < until)) continue
        if (ate[sl.type]) continue
        return sl
      }
      return null
    }
    const decide = (now) => {
      if (st.sleeping) return { state: 'sleeping', path: ['q1', 'sleeping'] }
      if (st.working) return { state: 'studying', path: ['q1', 'q2', 'studying'] }
      const hu = hungryAt(now, st.ate)
      if (hu) return { state: 'hungry', path: ['q1', 'q2', 'q3', 'hungry'], slot: hu }
      return { state: 'normal', path: ['q1', 'q2', 'q3', 'normal'] }
    }
    const ctl = h('div', { class: 'viz-controls' })
    const tl = h('div')
    const fig = h('div')
    const res = h('div', { class: 'viz-result' })
    el.append(ctl, tl, fig, res)
    const toggle = (label, key) => h('span', { class: 'viz-inline' }, [label, VIZ.segmented([{ value: true, label: '計測中' }, { value: false, label: 'なし' }], st[key], (v) => { st[key] = v; render() })])
    const ateBoxes = SLOTS.map((sl) => h('label', { class: 'viz-inline' }, [h('input', { type: 'checkbox', checked: st.ate[sl.type] || null, onchange: (e) => { st.ate[sl.type] = e.target.checked; render() } }), `${sl.label}を記録した`]))
    ctl.append(
      VIZ.slider({ label: '今の時刻', min: 0, max: 24 * 60 - 10, step: 10, value: st.now, fmtV: hm, onInput: (v) => { st.now = v; render() } }),
      toggle('睡眠タイマー', 'sleeping'), toggle('ワークタイマー', 'working'), ...ateBoxes,
    )
    const STATE = {
      sleeping: { label: '寝ている（sleeping）', color: '#1757ac' },
      studying: { label: '勉強中（studying）', color: '#7c3aed' },
      hungry: { label: 'おなかすいた（hungry）', color: '#dc3c3d' },
      normal: { label: 'ふつう（normal）', color: '#0aac23' },
    }
    function render() {
      // 1日の帯：今の記録のまま、時刻だけ動かしたらどの状態になるか
      tl.replaceChildren()
      const W = 760
      const svg = s('svg', { viewBox: `0 0 ${W} 74`, class: 'viz-svg', role: 'img', 'aria-label': '1日の状態の変わり方' })
      tl.append(svg)
      const xs = (m) => 10 + (m / (24 * 60)) * (W - 20)
      let segStart = 0
      let prev = decide(0).state
      const segs = []
      for (let m = 10; m <= 24 * 60; m += 10) {
        const cur = m < 24 * 60 ? decide(m).state : null
        if (cur !== prev) { segs.push([segStart, m, prev]); segStart = m; prev = cur }
      }
      segs.forEach(([a, b, stt]) => {
        const g = s('g', { class: 'viz-bar' }, svg)
        s('rect', { x: xs(a) + 1, y: 14, width: Math.max(0, xs(b) - xs(a) - 2), height: 22, rx: 4, fill: STATE[stt].color, 'fill-opacity': stt === 'normal' ? 0.35 : 0.85 }, g)
        VIZ.attachTip(g, () => [{ value: `${hm(a)}〜${hm(b)}`, label: STATE[stt].label }])
      })
      SLOTS.forEach((sl) => {
        s('line', { x1: xs(sl.at), x2: xs(sl.at), y1: 8, y2: 42, stroke: C.ink, 'stroke-dasharray': '3 2' }, svg)
        s('text', { x: xs(sl.at), y: 54, 'text-anchor': 'middle', class: 'viz-tick', text: `${sl.label} ${hm(sl.at)}` }, svg)
      })
      for (let t = 0; t <= 24; t += 6) s('text', { x: xs(t * 60), y: 70, 'text-anchor': t === 0 ? 'start' : t === 24 ? 'end' : 'middle', class: 'viz-tick', text: `${t}:00` }, svg)
      s('path', { d: `M${xs(st.now) - 7},2 L${xs(st.now) + 7},2 L${xs(st.now)},12 Z`, fill: C.ink }, svg)
      tl.append(VIZ.legend(Object.values(STATE).map((x) => ({ label: x.label, color: x.color })), 'rect'))

      const d = decide(st.now)
      const nodes = [
        { id: 'q1', x: 20, y: 10, w: 200, h: 70, title: 'sleeping?', sub: '睡眠を計測中？', shape: 'diamond', kind: 'service', mono: true },
        { id: 'q2', x: 270, y: 10, w: 220, h: 70, title: 'work in_progress?', sub: 'ワークを計測中？', shape: 'diamond', kind: 'service', mono: true },
        { id: 'q3', x: 540, y: 10, w: 220, h: 70, title: 'hungry_meal_type', sub: `食事時刻＋${grace}分を過ぎて未記録？`, shape: 'diamond', kind: 'service', mono: true },
        { id: 'sleeping', x: 40, y: 120, w: 160, h: 44, title: STATE.sleeping.label, color: STATE.sleeping.color },
        { id: 'studying', x: 300, y: 120, w: 160, h: 44, title: STATE.studying.label, color: STATE.studying.color },
        { id: 'hungry', x: 570, y: 120, w: 160, h: 44, title: STATE.hungry.label, color: STATE.hungry.color },
        { id: 'normal', x: 800, y: 23, w: 170, h: 44, title: STATE.normal.label, color: STATE.normal.color },
      ]
      const edges = [
        { from: 'q1', to: 'sleeping', label: 'はい', dx: 18 }, { from: 'q1', to: 'q2', label: 'いいえ' },
        { from: 'q2', to: 'studying', label: 'はい', dx: 18 }, { from: 'q2', to: 'q3', label: 'いいえ' },
        { from: 'q3', to: 'hungry', label: 'nil 以外', dx: 26 }, { from: 'q3', to: 'normal', label: 'nil' },
      ]
      const api = VIZ.diagram(fig, { w: 1000, h: 176, nodes, edges, aria: 'decide の分岐' })
      const pairs = d.path.slice(1).map((id, i) => [d.path[i], id])
      api.focus(d.path, pairs)
      api.nodes[d.state].classList.add('pulse')
      const why = d.state === 'hungry' ? `${d.slot.label}の時刻 ${hm(d.slot.at)} ＋ ${grace}分を過ぎても、${d.slot.label}の記録がない` : d.state === 'normal' ? 'どの条件にも当てはまらない' : d.state === 'sleeping' ? '起床していない睡眠の記録がある' : '終了していないワークの記録がある'
      res.replaceChildren(VIZ.badge(d.state === 'hungry' ? 'critical' : d.state === 'normal' ? 'good' : 'warning', `${hm(st.now)} → ${STATE[d.state].label}`), h('span', { class: 'viz-result-msg', text: why }))
    }
    render()
    el.append(h('p', { class: 'viz-note', text: `食事時刻は config/game.yml の既定値（実際は各ユーザーの goals の時刻）。本物は「区分が違っても、食事時刻より後に何か食べていれば空腹ではない」も見ますが、この図では区分ごとのチェックだけにしています。` }))
  })

  // ---------------------------------------------------------------- act() で state がどう変わるか
  VIZ.register('rd-act', (el) => {
    let mode = 'ok'
    const MODES = [
      { value: 'ok', label: '成功（起床）' },
      { value: 'short', label: '1分未満' },
      { value: 'error', label: 'エラー（422）' },
    ]
    const ctl = h('div', { class: 'viz-controls' }, [h('span', { class: 'viz-inline' }, ['結果', VIZ.segmented(MODES, mode, (v) => { mode = v; render() })])])
    const out = h('div')
    el.append(ctl, out)
    function steps() {
      const base = [
        { t: 'ボタンを押す', busy: false, errors: '[]', notice: "''", net: '' },
        { t: 'setBusy(true) ほか', busy: true, errors: '[]', notice: "''", net: '' },
        { t: 'await api(POST /sleep_records/finish)', busy: true, errors: '[]', notice: "''", net: 'POST' },
      ]
      if (mode === 'error') {
        return base.concat([
          { t: 'catch：setErrors(error.messages)', busy: true, errors: '["…"]', notice: "''", net: '422' },
          { t: 'await load()（念のため読み直す）', busy: true, errors: '["…"]', notice: "''", net: 'GET /home' },
          { t: 'finally：setBusy(false)', busy: false, errors: '["…"]', notice: "''", net: '' },
        ])
      }
      const rest = [{ t: 'await load()', busy: true, errors: '[]', notice: "''", net: 'GET /home' }]
      if (mode === 'short') rest.push({ t: 'data.discarded → setNotice(…) して return', busy: true, errors: '[]', notice: "'1分未満…'", net: '' })
      else rest.push({ t: 'setNotice(おはよう！…)', busy: true, errors: '[]', notice: "'おはよう！…'", net: '' })
      rest.push({ t: 'finally：setBusy(false)', busy: false, errors: '[]', notice: mode === 'short' ? "'1分未満…'" : "'おはよう！…'", net: '' })
      return base.concat(rest)
    }
    function render() {
      const rows = steps()
      const tbl = h('table', { class: 'viz-mini-table viz-act-table' }, [
        h('tr', {}, ['', '起きたこと', 'busy', 'errors', 'notice', '通信'].map((x) => h('th', { text: x }))),
        ...rows.map((r, i) => {
          const prev = rows[i - 1]
          const cell = (k) => h('td', { class: prev && prev[k] !== r[k] ? 'changed' : '' }, h('code', { text: String(r[k]) }))
          return h('tr', {}, [
            h('td', { class: 'num', text: String(i + 1) }),
            h('td', { text: r.t }),
            cell('busy'), cell('errors'), cell('notice'),
            h('td', {}, r.net ? h('span', { class: `viz-net ${r.net === '422' ? 'ng' : ''}`, text: r.net }) : ''),
          ])
        }),
      ])
      out.replaceChildren(tbl, h('p', { class: 'viz-note', text: '黄色の欄は、その行で値が変わったところ。busy が true の間はボタンが押せません。1分未満のときは return しても finally は必ず動くので、busy は false に戻ります。' }))
    }
    render()
  })
})()
