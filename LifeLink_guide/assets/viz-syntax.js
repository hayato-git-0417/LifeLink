// 2. 基本文法 の図。例はすべて LifeLink の実際のコード（score_calculator.rb・routes.rb・base_controller.rb・HomePage.jsx・main.jsx）
;(function () {
  'use strict'
  const { C, ITEMS, h, s, fmt } = VIZ

  // ---------------------------------------------------------------- R4. ブロックつきメソッドで配列がどう変わるか
  VIZ.register('syn-blocks', (el, D) => {
    const w = D.game.score.weights
    const scores = { sleep: 75, meal: 87.5, exercise: 66.7, work: 120 }
    const METHODS = [
      { value: 'map', code: 'ITEMS.map { |item| scores[item] }', note: '1つずつ変換して、同じ数の配列を作る', run: () => ({ kind: 'array', out: ITEMS.map((it) => ({ it, v: scores[it.key] })) }) },
      { value: 'select', code: 'ITEMS.select { |item| scores[item] >= 80 }', note: '条件が true のものだけ残す', run: () => ({ kind: 'array', out: ITEMS.filter((it) => scores[it.key] >= 80).map((it) => ({ it, v: scores[it.key] })) }) },
      { value: 'sum', code: 'ITEMS.sum { |item| capped(scores[item]) * weight(item) }', note: 'ブロックの結果を全部足して、1つの値にする（総合達成度の式）', run: () => ({ kind: 'value', parts: ITEMS.map((it) => ({ it, v: Math.min(scores[it.key], 100) * w[it.key] })) }) },
      { value: 'count', code: 'ITEMS.count { |item| scores[item].positive? }', note: 'ブロックが true の数を数える（記録した項目の数）', run: () => ({ kind: 'count', out: ITEMS.filter((it) => scores[it.key] > 0) }) },
      { value: 'index_with', code: 'ITEMS.index_with { |item| scores[item] }', note: '配列 → ハッシュ。キーは元の要素、値はブロックの結果', run: () => ({ kind: 'hash', out: ITEMS.map((it) => ({ it, v: scores[it.key] })) }) },
    ]
    let cur = 'map'
    const ctl = h('div', { class: 'viz-controls' }, [VIZ.segmented(METHODS.map((m) => ({ value: m.value, label: m.value })), cur, (v) => { cur = v; render() })])
    const out = h('div')
    el.append(ctl, out)
    const chip = (it, v, extra = '') => h('span', { class: 'viz-chip', style: `--c:${it.color}` }, [h('span', { class: 'viz-chip-key', text: `:${it.key}` }), v === undefined ? null : h('b', { text: ` ${fmt.n(v, 1)}${extra}` })])
    function render() {
      const m = METHODS.find((x) => x.value === cur)
      const r = m.run()
      let result
      if (r.kind === 'array') result = h('div', { class: 'viz-chips' }, ['[', ...r.out.map((o) => chip(o.it, o.v)), ']'])
      else if (r.kind === 'hash') result = h('div', { class: 'viz-chips' }, ['{', ...r.out.map((o) => h('span', { class: 'viz-chip', style: `--c:${o.it.color}` }, [h('span', { class: 'viz-chip-key', text: `${o.it.key}:` }), h('b', { text: ` ${fmt.n(o.v, 1)}` })])), '}'])
      else if (r.kind === 'count') result = h('div', { class: 'viz-chips' }, [h('b', { class: 'viz-big', text: String(r.out.length) })])
      else {
        const total = r.parts.reduce((a, p) => a + p.v, 0)
        result = h('div', { class: 'viz-chips' }, [...r.parts.flatMap((p, i) => [i ? ' + ' : '', chip(p.it, p.v)]), ' = ', h('b', { class: 'viz-big', text: fmt.n(total, 1) })])
      }
      out.replaceChildren(
        h('div', { class: 'viz-pipe' }, [
          h('div', { class: 'viz-pipe-box' }, [h('div', { class: 'viz-pipe-label', text: '入力：ITEMS（とスコア）' }), h('div', { class: 'viz-chips' }, ['[', ...ITEMS.map((it) => chip(it, scores[it.key])), ']'])]),
          h('div', { class: 'viz-pipe-arrow' }, [h('code', { text: m.code })]),
          h('div', { class: 'viz-pipe-box' }, [h('div', { class: 'viz-pipe-label', text: '結果' }), result]),
        ]),
        h('p', { class: 'viz-note', text: `${m.note}。スコアは例（睡眠75・食事87.5・運動66.7・ワーク120）。ワークは120でも、合計では capped で100として計算します。` }),
      )
    }
    render()
  })

  // ---------------------------------------------------------------- R5. nil のときどこを通るか（&. と ||=）
  VIZ.register('syn-nil', (el) => {
    const st = { goal: true, call: 1 }
    const ctl = h('div', { class: 'viz-controls' }, [
      h('span', { class: 'viz-inline' }, ['@goal は', VIZ.segmented([{ value: true, label: '目標あり' }, { value: false, label: 'nil（未設定）' }], true, (v) => { st.goal = v; render() })]),
      h('span', { class: 'viz-inline' }, ['sleep_minutes を', VIZ.segmented([{ value: 1, label: '1回目に呼ぶ' }, { value: 2, label: '2回目に呼ぶ' }], 1, (v) => { st.call = v; render() })]),
    ])
    const fig1 = h('div')
    const fig2 = h('div')
    el.append(ctl, h('div', { class: 'viz-split viz-split-even' }, [fig1, fig2]))
    function render() {
      const a = VIZ.diagram(fig1, {
        w: 480, h: 230, aria: '&. の分岐',
        nodes: [
          { id: 'q', x: 50, y: 6, w: 380, h: 96, title: '@goal&.target_sleep_minutes', sub: '@goal は nil？', shape: 'diamond', kind: 'service', mono: true },
          { id: 'nil', x: 10, y: 150, w: 200, h: 56, title: 'nil を返す', sub: 'メソッドは呼ばない（エラーなし）', kind: 'user' },
          { id: 'call', x: 270, y: 150, w: 200, h: 56, title: 'メソッドを呼ぶ', sub: '例：480（分）', kind: 'model' },
        ],
        edges: [{ from: 'q', to: 'nil', label: 'nil' }, { from: 'q', to: 'call', label: 'nil でない' }],
      })
      a.focus(['q', st.goal ? 'call' : 'nil'], [['q', st.goal ? 'call' : 'nil']])
      const b = VIZ.diagram(fig2, {
        w: 480, h: 230, aria: '||= の分岐',
        nodes: [
          { id: 'q', x: 50, y: 6, w: 380, h: 96, title: '@sleep_minutes ||= 計算', sub: '@sleep_minutes は nil？', shape: 'diamond', kind: 'service', mono: true },
          { id: 'calc', x: 10, y: 150, w: 200, h: 56, title: '計算して入れる', sub: 'DB を読む（1回目）', kind: 'db' },
          { id: 'memo', x: 270, y: 150, w: 200, h: 56, title: '入っている値を返す', sub: 'DB を読まない（2回目以降）', kind: 'model' },
        ],
        edges: [{ from: 'q', to: 'calc', label: 'nil' }, { from: 'q', to: 'memo', label: '値がある' }],
      })
      b.focus(['q', st.call === 1 ? 'calc' : 'memo'], [['q', st.call === 1 ? 'calc' : 'memo']])
    }
    render()
  })

  // ---------------------------------------------------------------- RL1. resources の1行から何本の URL ができるか
  // bundle exec rails routes の結果（resources :meals do collection do post :scan end end）
  const MEAL_ROUTES = [
    ['POST', '/api/v1/meals/scan', 'scan', 'collection で追加（id なし）'],
    ['GET', '/api/v1/meals', 'index', '一覧'],
    ['POST', '/api/v1/meals', 'create', '作成'],
    ['GET', '/api/v1/meals/:id', 'show', '1件'],
    ['PATCH', '/api/v1/meals/:id', 'update', '更新（PUT も同じ）'],
    ['DELETE', '/api/v1/meals/:id', 'destroy', '削除'],
  ]
  const VERB_COLOR = { GET: '#2563eb', POST: '#16a34a', PATCH: '#d97706', DELETE: '#dc2626' }
  VIZ.register('syn-routes', (el) => {
    const nodes = [{ id: 'src', x: 10, y: 92, w: 300, h: 110, title: 'resources :meals do\n  collection do\n    post :scan\n  end\nend'.replace(/^ +/gm, (m) => ' '.repeat(m.length)), kind: 'router', mono: true, align: 'left' }]
    const edges = []
    MEAL_ROUTES.forEach(([verb, path, action, note], i) => {
      const id = `r${i}`
      nodes.push({ id, x: 400, y: 8 + i * 48, w: 330, h: 40, title: `${verb.padEnd(6)} ${path}`, sub: null, color: VERB_COLOR[verb], mono: true, align: 'left' })
      nodes.push({ id: `a${i}`, x: 790, y: 8 + i * 48, w: 200, h: 40, title: `meals#${action}`, sub: note, kind: 'controller', mono: true })
      edges.push({ from: 'src', to: id, noArrow: true, color: '#c2c2c2', fromPt: [310, 147], toPt: [400, 28 + i * 48] }, { from: id, to: `a${i}` })
    })
    VIZ.diagram(el, { w: 1000, h: 300, nodes, edges, hover: 'chain', aria: 'resources からできる URL' })
    el.append(VIZ.legend(Object.entries(VERB_COLOR).map(([k, c]) => ({ label: k, color: c })), 'rect'))
    el.append(h('p', { class: 'viz-note', text: 'Rails の URL は「HTTP メソッド（動詞）＋ パス」の組で1本です。同じ /api/v1/meals でも GET は index、POST は create に行きます。' }))
  })

  // ---------------------------------------------------------------- RL2. before_action / after_action の順番
  VIZ.register('syn-filters', (el) => {
    const ACTIONS = {
      'meals#index': { verb: 'GET', game: true, ctrl: 'meals' },
      'meals#create': { verb: 'POST', game: true, ctrl: 'meals', sleepCheck: true },
      'meals#update': { verb: 'PATCH', game: true, ctrl: 'meals', setMeal: true },
      'goals#show': { verb: 'GET', game: false, ctrl: 'goals' },
      'goals#nutrition_defaults': { verb: 'GET', game: false, ctrl: 'goals', skipAuth: true },
    }
    const st = { action: 'meals#create', login: true, sleeping: false, mine: true, valid: true }
    const ctl = h('div', { class: 'viz-controls' })
    const fig = h('div')
    const res = h('div', { class: 'viz-result' })
    el.append(ctl, fig, res)
    const toggle = (label, key, on, off) => h('span', { class: 'viz-inline' }, [label, VIZ.segmented([{ value: true, label: on }, { value: false, label: off }], st[key], (v) => { st[key] = v; render() })])
    ctl.append(
      h('label', { class: 'viz-inline' }, ['呼ぶ API ', h('select', { class: 'viz-select', onchange: (e) => { st.action = e.target.value; render() } }, Object.entries(ACTIONS).map(([k, a]) => h('option', { value: k, text: `${a.verb} → ${k}`, selected: k === st.action || null })))]),
      toggle('ログイン', 'login', 'している', 'していない'),
      toggle('睡眠タイマー', 'sleeping', '計測中', '止まっている'),
      toggle(':id の食事', 'mine', '自分の', '他人の'),
      toggle('入力', 'valid', '正しい', 'まちがい'),
    )
    function render() {
      const a = ACTIONS[st.action]
      const steps = [
        { id: 'auth', title: 'authenticate_user!', sub: a.skipAuth ? 'skip_before_action で飛ばす' : 'ログインしているか', where: 'BaseController', skip: a.skipAuth, fail: !a.skipAuth && !st.login ? '401 ログインしてください' : null },
        { id: 'decay', title: 'process_evolution_decay', sub: '休んだ日の進化ポイントを減らす', where: 'BaseController' },
        { id: 'prep', title: 'prepare_game_state', sub: 'タイマー自動終了・前日までの確定', where: 'game_api', skip: !a.game },
        { id: 'sleep', title: 'ensure_not_sleeping', sub: 'only: :create', where: 'MealsController', skip: !a.sleepCheck, fail: a.sleepCheck && st.sleeping ? '422 睡眠中は食事を記録できません' : null },
        { id: 'set', title: 'set_meal', sub: 'current_user.meals.find(id)', where: 'MealsController', skip: !a.setMeal, fail: a.setMeal && !st.mine ? '404 データが見つかりません' : null },
        { id: 'act', title: st.action.split('#')[1], sub: 'アクション本体', where: '', action: true, fail: a.verb !== 'GET' && !st.valid ? '422 入力エラー（保存しない）' : null },
        { id: 'after', title: 'resolve_character_state', sub: 'after_action・GET と 400 以上では動かない', where: 'game_api', after: true },
      ]
      let stopped = null
      let status = 200
      steps.forEach((x) => {
        if (stopped) { x.state = 'not'; return }
        if (x.skip) { x.state = 'skip'; return }
        if (x.after) {
          x.state = !a.game ? 'skip' : a.verb === 'GET' || status >= 400 ? 'cond' : 'run'
          return
        }
        if (x.fail) {
          status = Number(x.fail.slice(0, 3))
          if (x.action) x.state = 'run' // アクションの中で 422 を返す
          else { x.state = 'stop'; stopped = x } // before_action で render → ここで止まる
          return
        }
        x.state = 'run'
        if (x.action && st.action === 'meals#create') status = 201 // render ..., status: :created
      })
      // 縦に並べる：上から順に実行される
      const W = 1000
      const rowH = 50
      const top = 30
      const lit = (x) => x.state === 'run' || x.state === 'stop'
      const nodes = steps.map((x, i) => ({
        id: x.id, x: 190, y: top + i * rowH + (x.after ? 22 : 0), w: 520, h: 40, title: x.title, sub: `${x.sub}${x.where ? `（${x.where}）` : ''}`, mono: true, align: 'left',
        color: x.state === 'stop' ? C.status.critical : lit(x) ? (x.action ? C.layer.controller : C.layer.service) : '#c2c2c2',
        fill: lit(x) ? '#fff' : '#f7f7f7', ink: lit(x) ? C.ink : '#9ca3af', subInk: lit(x) ? C.ink2 : '#a8a29e',
      }))
      const edges = steps.slice(1).map((x, i) => ({ from: steps[i].id, to: x.id, color: x.state === 'not' ? '#e5e7eb' : '#78716c' }))
      const H = top + steps.length * rowH + 30
      const groups = [
        { x: 170, y: 6, w: 560, h: top + 5 * rowH - 2, label: 'before_action（上から順に。途中で render したらそこで止まる）', color: C.layer.service },
        { x: 170, y: top + 6 * rowH + 2, w: 560, h: rowH + 18, label: '', color: C.layer.service },
      ]
      const api = VIZ.diagram(fig, { w: W, h: H, nodes, edges, groups, aria: 'before_action と after_action の流れ' })
      s('text', { x: 160, y: top + 6 * rowH + 50, 'text-anchor': 'end', class: 'viz-group-label', fill: C.ink2, text: 'after_action' }, api.svg)
      const LABEL = { run: '✓ 実行', skip: '— 対象外', stop: '✕ ここで止まる', not: '実行されない', cond: '— 条件で実行しない' }
      const TONE = { run: C.statusText.good, stop: C.statusText.critical, skip: C.ink2, not: '#a8a29e', cond: C.ink2 }
      nodes.forEach((n, i) => s('text', { x: 730, y: n.y + 25, class: 'viz-value', style: `fill:${TONE[steps[i].state]}`, text: LABEL[steps[i].state] }, api.svg))
      const tone = status >= 400 ? 'critical' : 'good'
      res.replaceChildren(VIZ.badge(tone, `${status}`), h('span', { class: 'viz-result-msg', text: stopped ? `${stopped.title} で止まり、${stopped.fail.slice(4)}（${stopped.fail.slice(0, 3)}）。アクション本体も after_action も動きません。` : status >= 400 ? 'アクションの中でエラーを返したので、after_action（キャラの状態の判定）は動きません。' : a.game && a.verb !== 'GET' ? '記録が変わったので、最後にキャラの状態を判定し直します。' : 'GET（読むだけ）なので、キャラの状態の判定はしません。' }))
    }
    render()
  })

  // ---------------------------------------------------------------- X2・X3. 描画と useEffect の順番（HomePage）
  VIZ.register('syn-effect', (el) => {
    let useCb = true
    let step = 0
    const STEPS = () => [
      { lane: 'render', title: '① 1回目の描画', text: 'HomePage() が実行される。home は useState(null) の初期値 null なので「読み込み中…」を返す。', state: { home: 'null', api: 0 } },
      { lane: 'dom', title: '② 画面に表示', text: 'React が返された JSX を画面（DOM）に反映する。useEffect はこのあとに動く。', state: { home: 'null', api: 0 } },
      { lane: 'effect', title: '③ useEffect が動く', text: '依存配列 [load, refreshMe] の初回なので実行。load() が api(\'/home\') を送る。', state: { home: 'null', api: 1 } },
      { lane: 'net', title: '④ 応答が届く', text: 'await のあと setHome(data) を呼ぶ。state が変わったので、もう一度描画が予約される。', state: { home: 'data', api: 1 } },
      { lane: 'render', title: '⑤ 2回目の描画', text: 'HomePage() がもう一度実行される。今度は home にデータがあるので、キャラや記録が表示される。', state: { home: 'data', api: 1 } },
      useCb
        ? { lane: 'effect', title: '⑥ useEffect は動かない', text: 'load は useCallback で前回と同じ関数のまま。依存配列が変わっていないので、③は繰り返さない。', state: { home: 'data', api: 1 }, tone: 'good' }
        : { lane: 'effect', title: '⑥ また useEffect が動く', text: 'useCallback がないと、描画のたびに load が新しい関数になる → 依存配列が「変わった」と判定 → ③〜⑤ をくり返す（無限ループで API を呼び続ける）。', state: { home: 'data', api: '∞' }, tone: 'critical' },
      { lane: 'cleanup', title: '⑦ 画面を離れる', text: 'useEffect が return した関数（clearTimeout など）が呼ばれて後片付けをする。', state: { home: '—', api: useCb ? 1 : '∞' } },
    ]
    const LANES = [
      { id: 'render', label: '描画（関数の実行）', color: C.layer.view },
      { id: 'dom', label: '画面（DOM）', color: C.layer.user },
      { id: 'effect', label: 'useEffect', color: C.layer.service },
      { id: 'net', label: '通信（/api/v1/home）', color: C.layer.net },
      { id: 'cleanup', label: '後片付け', color: '#a16207' },
    ]
    const ctl = h('div', { class: 'viz-controls' })
    const fig = h('div')
    const info = h('div', { class: 'viz-panel' })
    el.append(ctl, h('div', { class: 'viz-split' }, [fig, info]))
    const prev = h('button', { class: 'viz-btn', type: 'button', text: '← 前へ', onclick: () => { step = Math.max(0, step - 1); render() } })
    const next = h('button', { class: 'viz-btn primary', type: 'button', text: '次へ →', onclick: () => { step = Math.min(STEPS().length - 1, step + 1); render() } })
    ctl.append(prev, next, h('span', { class: 'viz-inline' }, ['load を', VIZ.segmented([{ value: true, label: 'useCallback で包む（実際のコード）' }, { value: false, label: '包まない（もしも）' }], true, (v) => { useCb = v; render() })]))
    function render() {
      const steps = STEPS()
      const W = 640
      const laneH = 40
      const x0 = 150
      const colW = (W - x0 - 10) / steps.length
      const svg = s('svg', { viewBox: `0 0 ${W} ${LANES.length * laneH + 10}`, class: 'viz-svg', role: 'img', 'aria-label': '描画と useEffect の順番' })
      LANES.forEach((l, i) => {
        s('rect', { x: 0, y: i * laneH + 4, width: W, height: laneH - 4, fill: i % 2 ? '#fafaf9' : '#ffffff' }, svg)
        s('text', { x: 8, y: i * laneH + 28, class: 'viz-row-label', text: l.label }, svg)
      })
      let prevPt = null
      steps.forEach((st, i) => {
        const li = LANES.findIndex((l) => l.id === st.lane)
        const cx = x0 + colW * i + colW / 2
        const cy = li * laneH + 4 + (laneH - 4) / 2
        if (prevPt) s('path', { d: `M${prevPt[0]},${prevPt[1]} L${cx},${cy}`, stroke: i <= step ? C.ink2 : '#e5e7eb', 'stroke-width': 1.5, fill: 'none' }, svg)
        prevPt = [cx, cy]
      })
      steps.forEach((st, i) => {
        const li = LANES.findIndex((l) => l.id === st.lane)
        const cx = x0 + colW * i + colW / 2
        const cy = li * laneH + 4 + (laneH - 4) / 2
        const color = st.tone === 'critical' ? C.status.critical : LANES[li].color
        const g = s('g', { class: 'viz-bar', style: 'cursor:pointer' }, svg)
        s('circle', { cx, cy, r: i === step ? 14 : 11, fill: i <= step ? color : '#fff', stroke: color, 'stroke-width': 2 }, g)
        s('text', { x: cx, y: cy + 4, 'text-anchor': 'middle', class: 'viz-badge', style: `fill:${i <= step ? '#fff' : color}`, text: String(i + 1) }, g)
        g.addEventListener('click', () => { step = i; render() })
        VIZ.attachTip(g, () => [{ value: st.title, label: '' }])
      })
      fig.replaceChildren(svg)
      const cur = steps[step]
      info.replaceChildren(
        h('h4', { text: cur.title }),
        h('p', { text: cur.text }),
        h('table', { class: 'viz-mini-table' }, [
          h('tr', {}, [h('th', { text: 'home（state）' }), h('td', {}, h('code', { text: String(cur.state.home) }))]),
          h('tr', {}, [h('th', { text: 'API を呼んだ回数' }), h('td', { text: String(cur.state.api) })]),
        ]),
        ...(cur.tone ? [h('div', { style: 'margin-top:8px' }, VIZ.badge(cur.tone, cur.tone === 'good' ? '1回だけ読み込む' : '無限ループ'))] : []),
      )
      prev.disabled = step === 0
      next.disabled = step === steps.length - 1
    }
    render()
  })

  // ---------------------------------------------------------------- X5. Context の木（どこから useAuth() で読めるか）
  VIZ.register('syn-context', (el) => {
    const kids = [
      ['RouteGuards', 'ログインしていなければ /login へ'],
      ['AppShell', '下のメニュー・未読の数'],
      ['HomePage', 'user・refreshMe'],
      ['LoginPage', 'login()'],
      ['MyPage ほか', 'SettingsPage・UserPage など'],
    ]
    const nodes = [
      { id: 'strict', x: 20, y: 14, w: 210, h: 40, title: '<StrictMode>', kind: 'lib', mono: true },
      { id: 'router', x: 20, y: 74, w: 210, h: 40, title: '<BrowserRouter>', kind: 'router', mono: true },
      { id: 'auth', x: 20, y: 134, w: 210, h: 56, title: '<AuthProvider>', sub: 'value を下の全員に配る', kind: 'service', mono: true, fill: '#f5f3ff' },
      { id: 'App', x: 20, y: 222, w: 210, h: 46, title: '<App>', sub: 'status・user', kind: 'view', mono: true },
      ...kids.map(([id, sub], i) => ({ id, x: 320, y: 110 + i * 52, w: 230, h: 44, title: id, sub, kind: 'view', mono: true })),
      { id: 'hook', x: 700, y: 170, w: 280, h: 72, title: 'useAuth()', sub: 'useContext(AuthContext)\n{ status, user, login, logout … }', kind: 'service', mono: true },
    ]
    const edges = [
      { from: 'strict', to: 'router', noArrow: true }, { from: 'router', to: 'auth', noArrow: true }, { from: 'auth', to: 'App', noArrow: true },
      ...kids.map(([id], i) => ({ from: 'App', to: id, noArrow: true, fromPt: [230, 245], via: [[275, 245], [275, 132 + i * 52]], toPt: [320, 132 + i * 52] })),
      ...kids.map(([id], i) => ({ from: id, to: 'hook', dash: true, color: C.layer.service, fromPt: [550, 132 + i * 52], toPt: [700, 206] })),
      { from: 'App', to: 'hook', dash: true, color: C.layer.service, fromPt: [125, 268], via: [[125, 400], [840, 400]], toPt: [840, 242] },
    ]
    VIZ.diagram(el, { w: 1000, h: 410, nodes, edges, groups: [{ x: 8, y: 124, w: 570, h: 262, label: '', color: C.layer.service, opacity: 0.05 }], hover: true, aria: 'Context の木' })
    el.append(h('p', { class: 'viz-note', text: 'main.jsx の包み方を木にしたもの（App の下は Routes の中で使われる部品の例）。薄い紫の枠＝AuthProvider の内側にある部品は、props で受け渡さなくても useAuth() で同じログイン情報を読めます。点線は useAuth() を呼んでいる所。' }))
  })
})()
