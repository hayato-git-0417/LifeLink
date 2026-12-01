// 9. 練習問題：Q1 をカードの並べ替えで解く
;(function () {
  'use strict'
  const { h } = VIZ
  VIZ.register('qz-order', (el) => {
    const CARDS = [
      ['イ', 'api()'],
      ['エ', 'authenticate_user!'],
      ['カ', 'DailyFinalizer'],
      ['ア', 'TimerRecorder#finish'],
      ['ウ', 'CharacterStateResolver'],
      ['オ', 'load()（GET /home）'],
    ]
    const answer = CARDS.map((c) => c[0])
    let placed = []
    const pool = h('div', { class: 'viz-order' })
    const slots = h('div', { class: 'viz-order' })
    const result = h('div', { class: 'viz-result' })
    // 表示の順番は問題文の（ア）〜（カ）の順にする（答えが見えないように）
    const shown = [...CARDS].sort((a, b) => 'アイウエオカ'.indexOf(a[0]) - 'アイウエオカ'.indexOf(b[0]))
    const check = h('button', { class: 'viz-btn primary', type: 'button', text: '答え合わせ', onclick: () => render(true) })
    const reset = h('button', { class: 'viz-btn', type: 'button', text: 'やり直す', onclick: () => { placed = []; render() } })
    el.append(h('p', { class: 'viz-note', text: '下のカードを、動く順にクリックしてください。並べたカードをクリックすると外せます。' }), h('div', { class: 'viz-order-label', text: '並べた順' }), slots, h('div', { class: 'viz-order-label', text: 'カード' }), pool, h('div', { class: 'viz-controls' }, [check, reset]), result)
    function render(judge = false) {
      slots.replaceChildren(...CARDS.map((_, i) => {
        const id = placed[i]
        if (!id) return h('span', { class: 'viz-slot', text: String(i + 1) })
        const c = CARDS.find((x) => x[0] === id)
        const cls = judge ? (answer[i] === id ? 'ok' : 'ng') : 'placed'
        return h('button', { class: `viz-card ${cls}`, type: 'button', text: `${i + 1}. （${c[0]}）${c[1]}`, onclick: () => { placed.splice(i, 1); render() } })
      }))
      pool.replaceChildren(...shown.filter((c) => !placed.includes(c[0])).map((c) => h('button', { class: 'viz-card', type: 'button', text: `（${c[0]}）${c[1]}`, onclick: () => { placed.push(c[0]); render() } })))
      check.disabled = placed.length !== CARDS.length
      result.replaceChildren()
      if (judge) {
        const ok = placed.every((id, i) => answer[i] === id)
        const n = placed.filter((id, i) => answer[i] === id).length
        result.append(VIZ.badge(ok ? 'good' : 'warning', ok ? '正解' : `${n} / ${CARDS.length} が正しい位置`), h('span', { class: 'viz-result-msg', text: ok ? '下の「答えを見る」で理由を確認しましょう。' : '赤いカードの位置が違います。5章の「6か所のつながり」の図がヒントです。' }))
      }
    }
    render()
  })
})()
