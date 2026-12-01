// 0. はじめに：目指す4つの状態と、各章の対応
;(function () {
  'use strict'
  const { h } = VIZ
  VIZ.register('ix-map', (el) => {
    const GOALS = [
      ['A', 'エラーの場所が分かる'],
      ['B', '大まかな流れ・細かな流れが分かる'],
      ['C', '基本的な文法が分かる'],
      ['D', 'コードを見て何をしているか分かる'],
    ]
    const PAGES = [
      ['overview', '1. 全体像とフォルダ地図', 'overview.html', 'router'],
      ['syntax', '2. 文法ブリッジ', 'syntax.html', 'lib'],
      ['flow', '3. データの流れ（アニメーション）', 'flow.html', 'view'],
      ['meal', '4. 食事AIスキャン', 'meal-scan.html', 'ext'],
      ['reading', '5. 注釈つきコード精読', 'reading.html', 'service'],
      ['files', '6. ファイル辞典・API 対応表', 'files.html', 'controller'],
      ['db', '7. DBとゲームの定数', 'db.html', 'db'],
      ['debug', '8. エラーの追い方', 'debug.html', 'ext'],
      ['quiz', '9. 練習問題', 'quiz.html', 'model'],
      ['glossary', '10. 用語集', 'glossary.html', 'lib'],
    ]
    const LINKS = { A: ['debug', 'flow'], B: ['overview', 'flow', 'meal', 'db'], C: ['syntax', 'glossary'], D: ['reading', 'files', 'quiz'] }
    const nodes = GOALS.map(([id, t], i) => ({ id, x: 20, y: 30 + i * 112, w: 320, h: 70, title: `${id}. ${t}`, kind: 'user', fill: '#fffbeb', color: '#d97706' }))
    PAGES.forEach(([id, t, href, kind], i) => nodes.push({ id, x: 620, y: 10 + i * 46, w: 360, h: 38, title: t, kind, href, align: 'left' }))
    const edges = []
    Object.entries(LINKS).forEach(([g, ps]) => ps.forEach((p) => edges.push({ from: g, to: p, color: '#a8a29e' })))
    VIZ.diagram(el, { w: 1000, h: 474, nodes, edges, hover: true, aria: '目指す状態と章の対応' })
    el.append(h('p', { class: 'viz-note', text: '左の目標にマウスを乗せると、役に立つ章が濃くなります。右の章の箱をクリックすると、その章が開きます。' }))
  })
})()
