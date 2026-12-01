// 8. エラーの追い方 の図
;(function () {
  'use strict'
  const { C, h, s } = VIZ

  // ---------------------------------------------------------------- エラーが出る4つの場所
  VIZ.register('dbg-where', (el) => {
    const PLACES = {
      screen: { n: '①', title: '画面の赤い文字', text: 'components/ErrorList.jsx が表示。中身はほとんど Rails が返した {"errors": [...]}。文を下の検索に貼れば場所が分かる。', href: '#search' },
      devtools: { n: '②', title: '開発者ツール（F12）', text: 'コンソール：JavaScript のエラー（画面が真っ白ならまずここ）。ネットワーク：API ごとの URL・ステータス・送ったデータ・返ってきた JSON。', href: '#split' },
      rails: { n: '③', title: 'Rails のターミナル', text: 'リクエストごとに、どのコントローラが動き、どんな SQL が走り、何番で終わったか。500 の例外とスタックトレースもここ。log/development.log にも残る。', href: '#log' },
      vite: { n: '④', title: 'Vite のターミナル', text: 'JSX の書き間違い（閉じタグ忘れ・import のファイル名違い）。画面にも赤いオーバーレイが出る。', href: '#common' },
    }
    const nodes = [
      { id: 'browser', x: 20, y: 40, w: 300, h: 190, title: '', color: 'transparent', fill: 'transparent', noBar: true },
      { id: 'screen', x: 40, y: 80, w: 260, h: 56, title: '画面', sub: 'ErrorList の赤い文字', kind: 'view', badge: '①' },
      { id: 'devtools', x: 40, y: 156, w: 260, h: 56, title: '開発者ツール（F12）', sub: 'コンソール・ネットワーク', kind: 'lib', badge: '②' },
      { id: 'vite', x: 380, y: 100, w: 220, h: 70, title: 'Vite（npm run dev）', sub: '/api を Rails に転送\nJSX のエラー', kind: 'net', badge: '④' },
      { id: 'rails', x: 660, y: 100, w: 210, h: 70, title: 'Rails（rails s）', sub: 'ログ・例外', kind: 'controller', badge: '③' },
      { id: 'db', x: 900, y: 106, w: 90, h: 58, title: 'MySQL', kind: 'db' },
    ]
    const edges = [
      { from: 'browser', to: 'vite', both: true, label: 'HTTP', fromPt: [320, 135], toPt: [380, 135] },
      { from: 'vite', to: 'rails', both: true, label: 'proxy' },
      { from: 'rails', to: 'db', both: true, label: 'SQL' },
    ]
    const fig = h('div')
    const panel = h('div', { class: 'viz-panel' })
    el.append(fig, panel)
    nodes.forEach((n) => { if (PLACES[n.id]) n.onClick = () => show(n.id) })
    const api = VIZ.diagram(fig, { w: 1000, h: 250, nodes, edges, groups: [{ x: 20, y: 14, w: 300, h: 216, label: 'ブラウザ', color: C.layer.view, opacity: 0.03 }], aria: 'エラーが出る4つの場所' })
    function show(id) {
      const p = PLACES[id]
      Object.entries(api.nodes).forEach(([k, g]) => g.classList.toggle('pulse', k === id))
      panel.replaceChildren(h('h4', { text: `${p.n} ${p.title}` }), h('p', { text: p.text }), h('a', { href: p.href, text: 'この章の説明へ' }))
    }
    show('screen')
    el.append(h('p', { class: 'viz-note', text: '①〜④の箱をクリックすると、何が出るかを下に表示します。' }))
  })

  // ---------------------------------------------------------------- 仕分けウィザード
  const TREE = {
    start: { q: 'まず、どんな症状？', opts: [['画面が真っ白・赤いオーバーレイ', 'white'], ['赤いエラー文が出る／動かない', 'net']] },
    white: { end: true, tone: 'critical', title: 'フロントのエラー', steps: ['F12 → コンソールの赤い行を読む（右端の ファイル名.jsx:行 をクリック）', 'Vite のターミナル（npm run dev）にも出ていないか見る', 'undefined を読もうとした（Cannot read properties of undefined）なら ?. の付け忘れが多い'], href: '#trace' },
    net: { q: 'F12 → ネットワークタブ。その操作の API は出ている？', opts: [['出ていない', 'nosend'], ['出ている', 'status']] },
    nosend: { end: true, tone: 'warning', title: 'フロント（送る前）', steps: ['ボタンの onClick と、呼んでいる関数を確認', 'api() の呼び方（URL・method）を確認', 'busy などでボタンが押せない状態になっていないか'], href: '#split' },
    status: { q: 'ステータスは何番？', opts: [['0（届いていない）', 's0'], ['401', 's401'], ['404', 's404'], ['422', 's422'], ['500', 's500'], ['200 / 201', 'ok']] },
    s0: { end: true, tone: 'critical', title: 'Rails に届いていない', steps: ['bundle exec rails s が LifeLink フォルダで動いているか', '3000 番で起動しているか', 'vite.config.js の proxy'], href: '#common' },
    s401: { end: true, tone: 'warning', title: 'ログイン・トークン', steps: ['ログインし直す（localStorage の sotuken_b02.auth を消す）', 'リクエストに access-token ヘッダーが付いているか', 'ログイン API 自体の 401 は ID・パスワードの間違い'], href: '#status' },
    s404: { end: true, tone: 'warning', title: 'データか URL がない', steps: ['コントローラの find(...)（他人のデータは 404 が正しい）', 'URL の打ち間違いなら bundle exec rails routes -g 名前'], href: '#status' },
    s422: { end: true, tone: 'warning', title: '入力が正しくない', steps: ['エラー文を上の検索に貼る', 'モデルの validates・サービスの failure(...)・render_errors を見る'], href: '#search' },
    s500: { end: true, tone: 'critical', title: 'サーバーのプログラムが落ちた', steps: ['Rails のターミナルの赤い例外を読む', 'スタックトレースの一番上の app/ の行を開く', 'Migrations are pending なら db:migrate'], href: '#trace' },
    ok: { q: 'レスポンス（返ってきた JSON）は正しい？', opts: [['正しくない', 'badres'], ['正しい', 'goodres']] },
    badres: { end: true, tone: 'warning', title: 'サーバーの計算・返し方', steps: ['送ったデータ（ペイロード）が正しいか先に確認', 'Rails のログの Processing by で動いたアクションを確認', 'サービス（app/services）の計算を rails console で試す'], href: '#log' },
    goodres: { end: true, tone: 'good', title: 'フロントの表示', steps: ['受け取ったあとの setXxx(...) を確認', 'JSX でどのキーを読んでいるか（JSON のキーは snake_case）', 'console.log で state の中身を見る'], href: '#split' },
  }
  VIZ.register('dbg-triage', (el) => {
    let path = ['start']
    const box = h('div', { class: 'viz-wizard' })
    el.append(box)
    function render() {
      const cur = TREE[path.at(-1)]
      const crumbs = h('div', { class: 'viz-crumbs' })
      path.forEach((id, i) => {
        if (i === 0) return
        const prev = TREE[path[i - 1]]
        const opt = prev.opts.find((o) => o[1] === id)
        crumbs.append(h('button', { class: 'viz-crumb', type: 'button', text: opt[0], title: 'ここからやり直す', onclick: () => { path = path.slice(0, i); render() } }))
      })
      box.replaceChildren(crumbs)
      if (cur.end) {
        box.append(
          h('div', { class: 'viz-result' }, [VIZ.badge(cur.tone, cur.title)]),
          h('ol', { class: 'viz-wizard-steps' }, cur.steps.map((x) => h('li', { text: x }))),
          h('div', { class: 'viz-controls' }, [h('a', { href: cur.href, text: '関係する説明へ' }), h('button', { class: 'viz-btn', type: 'button', text: '最初から', onclick: () => { path = ['start']; render() } })]),
        )
      } else {
        box.append(h('p', { class: 'viz-wizard-q', text: cur.q }), h('div', { class: 'viz-controls' }, cur.opts.map(([label, next]) => h('button', { class: 'viz-btn', type: 'button', text: label, onclick: () => { if (TREE[path.at(-1)] !== cur) return; path.push(next); render() } }))))
      }
    }
    render()
  })

  // ---------------------------------------------------------------- ログの解剖
  const LOG = [
    ['req', 'Started POST "/api/v1/sleep_records/finish" for ::1 at 2026-10-20 11:06:50 +0900', 'どの URL に、どの HTTP メソッドで来たか。自分が押したボタンのリクエストをここで探す。'],
    ['ctrl', 'Processing by Api::V1::SleepRecordsController#finish as JSON', '動いたコントローラ#アクション。6章の対応表でファイルが分かる。'],
    ['sql', "  User Load (1.0ms)  SELECT `users`.* FROM `users` WHERE `users`.`uid` = '...' LIMIT 1", 'SQL。この行は authenticate_user!（ログインの確認）。'],
    ['sql', '  SleepRecord Load (1.3ms)  SELECT `sleep_records`.* FROM `sleep_records` WHERE ...', 'SQL。計測中の睡眠を探している。'],
    ['src', "  ↳ app/services/overdue_timer_closer.rb:7:in `block in call'", 'すぐ上の SQL を出したコードの場所。処理がどこまで進んだかが追える。'],
    ['sql', '  Character Load (0.8ms)  SELECT `characters`.* FROM `characters` WHERE ...', 'SQL。キャラを読んでいる。'],
    ['src', "  ↳ app/services/daily_finalizer.rb:19:in `call'", '前日までの確定（DailyFinalizer）が動いた。'],
    ['tx', '  TRANSACTION (0.4ms)  BEGIN', 'トランザクションの開始。ここから COMMIT までが「全部成功か、全部取り消し」。'],
    ['sql', "  SleepRecord Update (1.5ms)  UPDATE `sleep_records` SET `woke_at` = '2026-10-20 02:06:50' ...", '保存。時刻が 9 時間前なのは UTC で保存しているから（仕様）。'],
    ['src', "  ↳ app/services/timer_recorder.rb:44:in `finish'", 'TimerRecorder#finish の 44 行目で保存した。'],
    ['tx', '  TRANSACTION (4.7ms)  COMMIT', 'トランザクションの確定。ROLLBACK と出ていたら、途中で失敗して取り消された。'],
    ['done', 'Completed 200 OK in 120ms (Views: 0.9ms | ActiveRecord: 25.1ms ...)', '結果のステータス。422・500 ならこの直前を見る。'],
  ]
  const LOG_KIND = {
    req: { label: 'リクエスト', color: '#2563eb' },
    ctrl: { label: 'コントローラ', color: '#ea580c' },
    sql: { label: 'SQL', color: '#a16207' },
    src: { label: 'コードの場所', color: '#7c3aed' },
    tx: { label: 'トランザクション', color: '#64748b' },
    done: { label: '結果', color: '#0aac23' },
  }
  VIZ.register('dbg-log', (el) => {
    const panel = h('div', { class: 'viz-panel' })
    const lines = h('div', { class: 'viz-log' })
    el.append(VIZ.legend(Object.values(LOG_KIND).map((k) => ({ label: k.label, color: k.color })), 'rect'), lines, panel)
    const rows = LOG.map(([kind, text, note], i) => {
      const row = h('button', { type: 'button', class: 'viz-log-line', style: `--c:${LOG_KIND[kind].color}`, onclick: () => show(i) }, [h('span', { class: 'viz-log-kind', text: LOG_KIND[kind].label }), h('code', { text })])
      lines.append(row)
      return row
    })
    function show(i) {
      rows.forEach((r, j) => r.classList.toggle('on', i === j))
      const [kind, , note] = LOG[i]
      panel.replaceChildren(h('h4', { text: `${i + 1} 行目：${LOG_KIND[kind].label}` }), h('p', { text: note }))
    }
    show(0)
  })

  // ---------------------------------------------------------------- スタックトレースの解剖
  VIZ.register('dbg-trace', (el) => {
    const FRAMES = [
      { file: 'app/services/score_calculator.rb', line: 81, fn: 'sleep_score', note: '落ちた場所（@goal が nil なのに .target_sleep_minutes を呼んだ）', crash: true },
      { file: 'app/services/score_calculator.rb', line: 71, fn: 'call', note: 'sleep_score を呼んだ所' },
      { file: 'app/services/daily_achievement_updater.rb', line: 20, fn: 'block in call', note: 'ScoreCalculator.call を呼んだ所' },
      { file: 'app/controllers/api/v1/homes_controller.rb', line: 12, fn: 'show', note: 'リクエストを受けたアクション（一番外側）' },
    ]
    const W = 1000
    const rowH = 56
    const svg = s('svg', { viewBox: `0 0 ${W} ${FRAMES.length * rowH + 40}`, class: 'viz-svg', role: 'img', 'aria-label': 'スタックトレースと呼び出しの関係' })
    s('text', { x: 20, y: 18, class: 'viz-group-label', fill: C.ink2, text: 'トレースの表示（上から読む）' }, svg)
    s('text', { x: 980, y: 18, 'text-anchor': 'end', class: 'viz-group-label', fill: C.ink2, text: '実際に呼んだ順（下から上へ）' }, svg)
    FRAMES.forEach((f, i) => {
      const y = 30 + i * rowH
      const col = f.crash ? C.status.critical : C.layer.service
      const g = s('g', { class: 'viz-bar' }, svg)
      s('rect', { x: 20, y, width: 640, height: rowH - 12, rx: 8, fill: f.crash ? '#fdf0f0' : '#fff', stroke: col, 'stroke-width': f.crash ? 2 : 1.3 }, g)
      s('text', { x: 36, y: y + 19, class: 'viz-node-title mono', fill: C.ink, text: `${f.file}:${f.line}:in \`${f.fn}'` }, g)
      s('text', { x: 36, y: y + 36, class: 'viz-node-sub', fill: C.ink2, text: f.note }, g)
      s('text', { x: 690, y: y + 28, class: 'viz-value', style: `fill:${f.crash ? C.statusText.critical : C.ink2}`, text: f.crash ? '✕ ここで例外' : `↑ ${FRAMES[i - 1].fn} を呼んだ` }, svg)
      VIZ.attachTip(g, () => [{ value: `${f.file}:${f.line}`, label: f.note }])
    })
    s('path', { d: `M960,${30 + (FRAMES.length - 1) * rowH + 22} V${48}`, stroke: C.ink2, 'stroke-width': 2, fill: 'none', 'marker-end': 'url(#dbg-arrow)' }, svg)
    const defs = s('defs', {}, svg)
    const m = s('marker', { id: 'dbg-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs)
    s('path', { d: 'M0,0 L10,5 L0,10 z', fill: C.ink2 }, m)
    el.append(h('div', { class: 'viz-trace-err' }, [h('code', { text: "NoMethodError (undefined method `target_sleep_minutes' for nil)" })]), svg)
    el.append(h('p', { class: 'viz-note', text: '1行目の例外名とメッセージを読み、次に一番上の app/ の行を開きます。下に行くほど「呼んだ側」。gem（…/gems/…）の行は飛ばしてかまいません。' }))
  })

  // ---------------------------------------------------------------- フロントとサーバーの切り分け
  VIZ.register('dbg-split', (el) => {
    const STAGES = [
      { id: 'click', title: 'ボタンを押す', sub: 'onClick', side: 'front', check: 'ネットワークタブにリクエストが出ない' },
      { id: 'payload', title: '送るデータ', sub: 'ペイロード（FormData・JSON）', side: 'front', check: '送った値がおかしい' },
      { id: 'server', title: 'Rails が処理', sub: 'ステータス・レスポンス', side: 'server', check: 'ステータスがエラー／レスポンスがおかしい' },
      { id: 'screen', title: '画面に反映', sub: 'setXxx・JSX', side: 'front', check: 'レスポンスは正しいのに画面がおかしい' },
    ]
    const SIDE = { front: { label: 'フロント（frontend/src）', color: C.layer.view }, server: { label: 'サーバー（app/）', color: C.layer.controller } }
    const nodes = STAGES.map((x, i) => ({ id: x.id, x: 20 + i * 245, y: 30, w: 215, h: 60, title: `${i + 1}. ${x.title}`, sub: x.sub, color: SIDE[x.side].color }))
    STAGES.forEach((x, i) => nodes.push({ id: `${x.id}-c`, x: 20 + i * 245, y: 130, w: 215, h: 62, title: '', sub: `${x.check}\n→ ${SIDE[x.side].label.replace(/（.*/, '')}が怪しい`, color: SIDE[x.side].color, fill: x.side === 'front' ? '#eff6ff' : '#fff7ed', noBar: true }))
    const edges = STAGES.slice(1).map((x, i) => ({ from: STAGES[i].id, to: x.id })).concat(STAGES.map((x) => ({ from: x.id, to: `${x.id}-c`, dash: true, noArrow: true, color: '#c2c2c2' })))
    VIZ.diagram(el, { w: 1000, h: 206, nodes, edges, aria: 'フロントとサーバーの切り分け' })
    el.append(VIZ.legend(Object.values(SIDE).map((x) => ({ label: x.label, color: x.color })), 'rect'))
  })
})()
