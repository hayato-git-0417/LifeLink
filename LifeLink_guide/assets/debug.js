// エラー文・画面の文言から、それを書いているファイルと行を探す（debug.html）。データは error-index.js（ビルドで生成）
(function () {
  const index = window.TEXT_INDEX || []
  const input = document.getElementById('textSearch')
  const out = document.getElementById('textHits')
  const count = document.getElementById('textCount')
  if (!input || !out) return

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const KIND = { 'エラー': 'k-err', 'お知らせ': 'k-info', '確認': 'k-confirm', '文言': 'k-text', '翻訳': 'k-text' }
  const KIND_LABEL = { '翻訳': 'ja.yml' }
  // #{...}（Ruby）・${...}（JS）・%{...}（ja.yml）は実行時に値が入るので、その前後の固定部分で照合する
  const PLACEHOLDER = /#\{[^}]*\}|\$\{[^}]*\}|%\{[^}]*\}/g
  const norm = (s) => s.replace(/\s+/g, '').replace(/[。．]$/, '')

  const entries = index.map((e) => ({
    ...e,
    flat: norm(e.text),
    frags: e.text.split(PLACEHOLDER).map(norm).filter((f) => f.length >= 2),
  }))

  function score(e, q) {
    if (e.flat === q) return 10000
    // 画面の文がこの文言を含む（値の入った文・属性名つきの文）
    if (e.frags.length && e.frags.every((f) => q.includes(f))) {
      return 1000 + e.frags.reduce((n, f) => n + f.length, 0)
    }
    // 打ち込んだ一部がこの文言に含まれる
    if (q.length >= 2 && e.flat.includes(q)) return 500 + q.length - e.flat.length / 100
    return 0
  }

  function mark(text, q) {
    const t = esc(text)
    if (q.length < 2 || !text.includes(q)) return t
    return t.split(esc(q)).join(`<mark>${esc(q)}</mark>`)
  }

  function render() {
    const q = norm(input.value.trim())
    if (!q) {
      count.textContent = `全 ${index.length} 件の文言（エラー文・お知らせ・画面の文字・ja.yml）から探します`
      out.innerHTML = ''
      return
    }
    const hits = entries
      .map((e) => ({ e, s: score(e, q) }))
      .filter((h) => h.s > 0)
      .sort((a, b) => b.s - a.s)
    count.textContent = hits.length ? `${hits.length} 件見つかりました${hits.length > 40 ? '（上位 40 件を表示）' : ''}` : '見つかりませんでした。文の一部（10文字くらい）だけで探すか、下の「見つからないとき」を見てください'
    out.innerHTML = hits.slice(0, 40).map(({ e }) => {
      const kind = `<span class="hit-kind ${KIND[e.kind] || 'k-text'}">${esc(KIND_LABEL[e.kind] || e.kind)}</span>`
      let where = `<a class="mono" href="${esc(e.link)}" title="VS Code で開く">${esc(e.file)}:${e.line}</a>`
      if (e.key) {
        where += `<div class="small">キー：<code>${esc(e.key)}</code></div>`
        if (e.used && e.used.length) {
          where += `<div class="small">使っている場所：` + e.used.map((u) => `<a class="mono" href="${esc(u.link)}">${esc(u.file)}:${u.line}</a>`).join('、') + '</div>'
        } else {
          const last = e.key.split('.').pop()
          where += `<div class="small muted">使っている場所：VS Code で <code>${esc(last)}</code> を検索（<code>errors.add(:項目, :${esc(last)})</code> などで使われる）</div>`
        }
      }
      return `<tr><td>${kind}</td><td>${mark(e.text, q)}</td><td>${where}</td></tr>`
    }).join('')
  }

  input.addEventListener('input', render)
  document.querySelectorAll('[data-try]').forEach((btn) => {
    btn.addEventListener('click', () => {
      input.value = btn.dataset.try
      render()
      input.focus()
    })
  })
  render()
})()
