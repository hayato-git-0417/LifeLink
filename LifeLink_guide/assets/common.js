// 全ページ共通: コードの色分け（シンタックスハイライト）・行番号・ページ内目次
;(function () {
  'use strict'

  const RUBY_KW = 'def|end|class|module|if|elsif|else|unless|return|do|while|until|case|when|then|begin|rescue|ensure|yield|next|break|self|nil|true|false|and|or|not|in|super|private|protected|require|include|extend|raise|new|alias|lambda|proc|loop'
  const JS_KW = 'const|let|var|function|return|if|else|for|of|in|while|do|switch|case|default|break|continue|async|await|try|catch|finally|throw|new|import|export|from|class|extends|this|null|undefined|true|false|typeof|instanceof|delete|void'

  const RULES = {
    ruby: new RegExp([
      '(?<str>"(?:[^"\\\\]|\\\\.)*"|\'(?:[^\'\\\\]|\\\\.)*\')',
      '(?<com>#(?!\\{).*$)',
      '(?<ivar>@{1,2}[a-z_]\\w*)',
      '(?<sym>(?<![:\\w]):[A-Za-z_]\\w*[?!]?)',
      '(?<key>\\b[a-z_]\\w*:(?!:))',
      `(?<kw>\\b(?:${RUBY_KW})\\b[?!]?)`,
      '(?<con>\\b[A-Z]\\w*)',
      '(?<num>\\b\\d[\\d_]*(?:\\.\\d+)?\\b)',
    ].join('|'), 'g'),
    js: new RegExp([
      '(?<str>"(?:[^"\\\\]|\\\\.)*"|\'(?:[^\'\\\\]|\\\\.)*\'|`(?:[^`\\\\]|\\\\.)*`)',
      '(?<com>\\/\\/.*$|\\/\\*.*?\\*\\/)',
      '(?<tag><\\/?[A-Za-z][\\w.]*|\\/?>)',
      `(?<kw>\\b(?:${JS_KW})\\b)`,
      '(?<con>\\b[A-Z]\\w*)',
      '(?<num>\\b\\d+(?:\\.\\d+)?\\b)',
    ].join('|'), 'g'),
    yaml: new RegExp([
      '(?<com>#.*$)',
      '(?<str>"(?:[^"\\\\]|\\\\.)*"|\'[^\']*\')',
      '(?<key>^\\s*[\\w-]+(?=:))',
      '(?<num>\\b\\d+(?:\\.\\d+)?\\b)',
    ].join('|'), 'g'),
  }

  function esc(text) {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  }

  // 1行を色分けした HTML にする
  function highlightLine(line, lang) {
    const re = RULES[lang]
    if (!re) return esc(line)
    let out = ''
    let last = 0
    re.lastIndex = 0
    for (const m of line.matchAll(re)) {
      if (!m[0]) continue
      const group = Object.keys(m.groups).find((key) => m.groups[key] !== undefined)
      out += esc(line.slice(last, m.index)) + `<span class="t-${group}">${esc(m[0])}</span>`
      last = m.index + m[0].length
    }
    return out + esc(line.slice(last))
  }

  // 複数行 → 行番号つき・強調行つきの HTML
  function renderCode(text, lang, start, hlLines) {
    const hl = new Set(hlLines || [])
    return text.split('\n').map((line, i) => {
      const n = start + i
      return `<span class="cl${hl.has(n) ? ' hl' : ''}" data-line="${n}"><span class="ln">${n}</span>${highlightLine(line, lang) || ' '}</span>`
    }).join('')
  }

  window.LL = { highlightLine, renderCode, esc }

  document.querySelectorAll('code[data-lang][data-start]').forEach((el) => {
    const hl = (el.dataset.hl || '').split(',').filter(Boolean).map(Number)
    el.innerHTML = renderCode(el.textContent, el.dataset.lang, Number(el.dataset.start), hl)
  })
  document.querySelectorAll('code.acode[data-lang]').forEach((el) => {
    el.innerHTML = highlightLine(el.textContent, el.dataset.lang)
  })

  // 「VS Codeで開く」: vscode://file/@REPO@/... の @REPO@ を、この資料の1つ上のフォルダ（LifeLink）に置きかえる。
  // 資料はリポジトリの中にあるので、どの PC のどこに clone しても開ける。
  function repoPath() {
    if (location.protocol !== 'file:') return null
    const parts = decodeURIComponent(location.pathname).split('/')
    parts.splice(-2) // ページのファイル名と、資料のフォルダ名を取り除く
    let dir = parts.join('/')
    if (/^\/[A-Za-z]:/.test(dir)) dir = dir.slice(1) // Windows: /D:/... → D:/...
    return dir
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="vscode://file/@REPO@/"]')
    if (!a) return
    const repo = repoPath()
    if (!repo) {
      e.preventDefault()
      alert('VS Code で開くには、この資料をファイルとして（index.html をダブルクリックして）開いてください。')
      return
    }
    a.href = a.getAttribute('href').replace('@REPO@', encodeURI(repo))
  })

  // ページ内目次: <nav class="toc" data-auto></nav>
  document.querySelectorAll('.toc[data-auto]').forEach((toc) => {
    const heads = [...document.querySelectorAll('.main h2')]
    toc.innerHTML = '<b>このページの内容</b>' + heads.map((h, i) => {
      if (!h.id) h.id = `sec-${i + 1}`
      return `<a href="#${h.id}">${h.textContent}</a>`
    }).join('')
  })
})()
