// 10. 用語集：主な用語のつながり（クリックでその用語の説明へ）
;(function () {
  'use strict'
  const { C, h } = VIZ
  VIZ.register('gl-map', (el) => {
    // [id, 表示, 用語集の見出しの先頭, 列, 行, 層の色]
    const T = [
      ['api', 'API', 'API', 0, 0, 'net'], ['method', 'HTTP メソッド', 'HTTP メソッド', 0, 1, 'net'], ['status', 'ステータスコード', 'ステータスコード', 0, 2, 'net'], ['json', 'JSON', 'JSON', 0, 3, 'net'], ['proxy', 'Vite の proxy', 'プロキシ', 0, 4, 'net'],
      ['routing', 'ルーティング', 'ルーティング', 1, 0, 'router'], ['action', 'アクション', 'アクション', 1, 1, 'controller'], ['filter', 'before_action', 'before_action', 1, 2, 'controller'], ['params', 'Strong Parameters', 'params', 1, 3, 'controller'], ['service', 'サービスオブジェクト', 'サービスオブジェクト', 1, 4, 'service'], ['ar', 'ActiveRecord', 'ActiveRecord', 1, 5, 'model'], ['migration', 'マイグレーション', 'マイグレーション', 1, 6, 'db'],
      ['component', 'コンポーネント', 'コンポーネント', 2, 0, 'view'], ['jsx', 'JSX', 'JSX', 2, 1, 'view'], ['state', 'state / useState', 'state', 2, 2, 'view'], ['effect', 'useEffect', 'useEffect', 2, 3, 'view'], ['context', 'Context', 'Context', 2, 4, 'view'], ['fetch', 'fetch', 'fetch', 0, 5, 'lib'],
      ['score', 'スコア', 'スコア', 3, 0, 'service'], ['total', '総合達成度', '総合達成度', 3, 1, 'service'], ['points', 'ポイント', 'ポイント', 3, 2, 'service'], ['finalize', '確定（finalize）', '確定', 3, 3, 'service'], ['mood', '気分（mood）', '気分', 3, 4, 'model'], ['gameapi', 'game_api', 'game_api', 3, 5, 'controller'],
    ]
    const nodes = T.map(([id, title, , c, r, kind]) => ({ id, x: 10 + c * 250, y: 32 + r * 56, w: 220, h: 40, title, kind }))
    const E = [
      ['fetch', 'api'], ['api', 'method'], ['api', 'status'], ['api', 'json'], ['proxy', 'api'],
      ['method', 'routing'], ['routing', 'action'], ['filter', 'action'], ['action', 'params'], ['action', 'service'], ['service', 'ar'], ['ar', 'migration'], ['action', 'json'],
      ['component', 'jsx'], ['component', 'state'], ['state', 'effect'], ['context', 'component'],
      ['score', 'total'], ['score', 'points'], ['finalize', 'points'], ['points', 'mood'], ['gameapi', 'finalize'],
    ]
    // 同じ列で1つ以上離れた箱どうしは、箱の右側を回って結ぶ（間の箱に重ならないように）
    const byId = Object.fromEntries(nodes.map((n) => [n.id, n]))
    const route = ([from, to]) => {
      const a = byId[from]
      const b = byId[to]
      const e = { from, to, color: '#b8b2ab' }
      if (a.x === b.x && Math.abs(a.y - b.y) > 60) {
        const x = a.x + a.w
        const off = 8 + (Math.abs(a.y - b.y) / 56) * 3
        Object.assign(e, { fromPt: [x, a.y + a.h / 2], via: [[x + off, a.y + a.h / 2], [x + off, b.y + b.h / 2]], toPt: [x, b.y + b.h / 2] })
      }
      return e
    }
    const dts = () => [...document.querySelectorAll('dl.glossary dt')]
    nodes.forEach((n, i) => {
      n.onClick = () => {
        const dt = dts().find((d) => d.textContent.trim().startsWith(T[i][2]))
        if (!dt) return
        dt.scrollIntoView({ behavior: 'smooth', block: 'center' })
        dt.classList.remove('flash'); void dt.offsetWidth; dt.classList.add('flash')
      }
    })
    const groups = [['Web・通信', 0], ['Ruby・Rails', 1], ['JavaScript・React', 2], ['このアプリの言葉', 3]].map(([label, c]) => ({ x: 4 + c * 250, y: 2, w: 232, h: 424, label, color: '#94a3b8', opacity: 0.03 }))
    VIZ.diagram(el, { w: 1000, h: 430, nodes, edges: E.map(route), groups, hover: true, aria: '用語のつながり' })
    el.append(h('p', { class: 'viz-note', text: '箱をクリックすると、その用語の説明へ移動します。マウスを乗せると、つながっている用語が濃くなります。' }))
  })
})()
