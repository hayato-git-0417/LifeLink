// LifeLink コード理解資料のビルドスクリプト
//   使い方:  node _build/build.cjs        （LifeLink/LifeLink_guide フォルダで実行）
// やること:
//   1. _build/pages/*.html（本文）に共通の枠（サイドバー）を付けて、ルートに *.html を出力する
//   2. 本文中の <pre data-src="..."> を「実際のソースコードの該当行」に置き換える（行番号は自動で決まる）
//   3. _build/flows.cjs（データの流れの定義）にソースコードを埋め込み、assets/flow-data.js を出力する
//   4. 画面に出る文言 → ファイル:行 の索引（assets/error-index.js）と、ファイル辞典（assets/files-data.js）を作る
// コードの位置は「行番号」ではなく「その行に書かれている文字列（at / until / hl）」で指定する。
// LifeLink のコードが変わって文字列が見つからなくなったら、ビルドはエラーで止まる（＝資料の直すべき場所が分かる）。
'use strict'
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

const GUIDE = path.resolve(__dirname, '..')
const REPO = path.resolve(GUIDE, '..') // LifeLink_guide は LifeLink フォルダの中に置く
const PAGES = path.join(__dirname, 'pages')

const problems = []
const fileCache = new Map()

function readLines(rel) {
  if (!fileCache.has(rel)) {
    const abs = path.join(REPO, rel)
    if (!fs.existsSync(abs)) throw new Error(`ファイルがありません: ${rel}`)
    fileCache.set(rel, fs.readFileSync(abs, 'utf8').replace(/\r\n/g, '\n').split('\n'))
  }
  return fileCache.get(rel)
}

// 資料はリポジトリの中（LifeLink/LifeLink_guide）に置くので、リンクにこの PC の場所を書かない。
// @REPO@ は、ページを開いたときに assets/common.js が「この資料の1つ上のフォルダ」に置きかえる。
function vscodeLink(rel, line) {
  return `vscode://file/@REPO@/${rel.replace(/\\/g, '/')}:${line || 1}`
}

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function langOf(rel) {
  if (rel.endsWith('.rb') || rel.endsWith('Gemfile')) return 'ruby'
  if (/\.(jsx?|cjs|mjs)$/.test(rel)) return 'js'
  if (/\.ya?ml$/.test(rel)) return 'yaml'
  if (rel.endsWith('.css')) return 'css'
  return 'text'
}

// 位置の指定 → { file, start, end, hl[], lines[] }（行番号は 1 から）
//   spec: { src, at?, nth?, until?, n?, hl?: [文字列...] , L?: [start, end] }
function resolve(spec, where) {
  const lines = readLines(spec.src)
  let start = 1
  let end = lines.length
  const find = (text, from, label) => {
    let count = 0
    for (let i = from; i < lines.length; i += 1) {
      if (lines[i].includes(text)) {
        count += 1
        if (label !== 'at' || count === (spec.nth || 1)) return i + 1
      }
    }
    throw new Error(`${where}: ${spec.src} に「${text}」が見つかりません（${label}）`)
  }
  if (spec.L) {
    ;[start, end] = spec.L
  } else if (spec.at) {
    start = find(spec.at, 0, 'at')
    if (spec.until) end = find(spec.until, start - 1, 'until')
    else end = Math.min(lines.length, start + (spec.n || 12) - 1)
    if (spec.before) start = Math.max(1, start - spec.before)
  }
  while (end > start && lines[end - 1].trim() === '') end -= 1
  const hl = []
  for (const text of spec.hl || []) {
    if (text.trim().length < 4) { problems.push(`${where}: 強調する行の指定「${text}」が短すぎます（| の入れ方を確認）`); continue }
    let found = false
    for (let i = start; i <= end; i += 1) {
      if (lines[i - 1].includes(text)) {
        hl.push(i)
        found = true
        break
      }
    }
    if (!found) problems.push(`${where}: 強調する行「${text}」が ${spec.src}:${start}-${end} の中にありません`)
  }
  return { file: spec.src, start, end, hl, lang: langOf(spec.src), text: lines.slice(start - 1, end).join('\n') }
}

function codeFigure(r, caption) {
  const label = `${r.file}:${r.start}${r.end > r.start ? `-${r.end}` : ''}`
  return `<figure class="code">` +
    `<figcaption><span class="code-file">${escapeHtml(label)}</span>${caption ? `<span class="code-cap">${caption}</span>` : ''}` +
    `<a class="vscode" href="${vscodeLink(r.file, r.hl[0] || r.start)}" title="VS Code でこの行を開く">VS Codeで開く</a></figcaption>` +
    `<pre><code data-lang="${r.lang}" data-start="${r.start}" data-hl="${r.hl.join(',')}">${escapeHtml(r.text)}</code></pre></figure>`
}

function parseAttrs(text) {
  const attrs = {}
  for (const m of text.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[m[1]] = m[2].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  return attrs
}

function specFromAttrs(a) {
  return {
    src: a['data-src'],
    at: a['data-at'],
    until: a['data-until'],
    n: a['data-n'] ? Number(a['data-n']) : undefined,
    nth: a['data-nth'] ? Number(a['data-nth']) : undefined,
    before: a['data-before'] ? Number(a['data-before']) : undefined,
    hl: a['data-hl'] ? a['data-hl'].split('|') : [],
  }
}

// 注釈つきコード: <div class="annot" data-src=... data-at=... data-until=...> <p data-line="文字列">説明</p> ... </div>
function annotated(attrs, inner, where) {
  const r = resolve(specFromAttrs(attrs), where)
  const lines = r.text.split('\n')
  const notes = new Map()
  let searchFrom = 0
  for (const m of inner.matchAll(/<p data-line="([^"]*)"\s*>([\s\S]*?)<\/p>/g)) {
    const key = m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    let idx = lines.findIndex((line, i) => i >= searchFrom && line.includes(key))
    if (idx < 0) idx = lines.findIndex((line) => line.includes(key))
    if (idx < 0) {
      problems.push(`${where}: 注釈の行「${key}」が ${r.file}:${r.start}-${r.end} にありません`)
      continue
    }
    searchFrom = idx + 1
    notes.set(idx, (notes.get(idx) ? notes.get(idx) + '<br>' : '') + m[2].trim())
  }
  const rows = lines.map((line, i) => {
    const note = notes.get(i)
    return `<div class="arow${note ? ' has-note' : ''}"><span class="aln">${r.start + i}</span>` +
      `<code class="acode" data-lang="${r.lang}">${escapeHtml(line) || ' '}</code>` +
      `<div class="anote">${note || ''}</div></div>`
  }).join('')
  const label = `${r.file}:${r.start}-${r.end}`
  return `<figure class="annot-fig"><figcaption><span class="code-file">${escapeHtml(label)}</span>` +
    `<a class="vscode" href="${vscodeLink(r.file, r.start)}">VS Codeで開く</a></figcaption>` +
    `<div class="annot-head"><span>行</span><span>コード</span><span>説明</span></div><div class="annot-body">${rows}</div></figure>`
}

// ---------------------------------------------------------------- ページ
const NAV = [
  ['index.html', 'はじめに', '0'],
  ['overview.html', '全体像とフォルダ地図', '1'],
  ['syntax.html', '文法ブリッジ', '2'],
  ['flow.html', 'データの流れ（アニメーション）', '3'],
  ['meal-scan.html', '食事AIスキャンのしくみ', '4'],
  ['reading.html', '注釈つきコード精読', '5'],
  ['files.html', 'ファイル辞典・API対応表', '6'],
  ['db.html', 'DBとゲームの定数', '7'],
  ['debug.html', 'エラーの追い方', '8'],
  ['quiz.html', '練習問題', '9'],
  ['glossary.html', '用語集', '10'],
]

const commit = (() => {
  try {
    return execSync('git log -1 --format=%h%x20%cd --date=format:%Y-%m-%d', { cwd: REPO }).toString().trim()
  } catch {
    return '不明'
  }
})()

function layout(file, title, body, extra) {
  const nav = NAV.map(([href, label, no]) =>
    `<a href="${href}" class="${href === file ? 'active' : ''}"><span class="nav-no">${no}</span>${label}</a>`).join('\n')
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | LifeLink コード理解資料</title>
<link rel="stylesheet" href="assets/style.css">
<link rel="stylesheet" href="assets/viz.css">
${extra.head || ''}
</head>
<body class="page-${file.replace('.html', '')}">
<aside class="sidebar">
  <a class="brand" href="index.html"><span class="brand-mark">LL</span><span>LifeLink<br><small>コード理解資料</small></span></a>
  <nav class="nav">${nav}</nav>
  <div class="sidebar-foot">対象コミット<br><code>${commit}</code></div>
</aside>
<main class="main">
${body}
</main>
<script src="assets/common.js"></script>
<script src="assets/viz-data.js"></script>
<script src="assets/viz.js"></script>
${extra.scripts || ''}
${fs.existsSync(path.join(GUIDE, 'assets', `viz-${file.replace('.html', '')}.js`)) ? `<script src="assets/viz-${file.replace('.html', '')}.js"></script>` : ''}
</body>
</html>
`
}

function buildPages() {
  for (const name of fs.readdirSync(PAGES).filter((f) => f.endsWith('.html'))) {
    let src = fs.readFileSync(path.join(PAGES, name), 'utf8')
    const meta = {}
    src = src.replace(/<!--\s*(title|head|scripts):([\s\S]*?)-->/g, (_, key, value) => {
      meta[key] = value.trim()
      return ''
    })
    let count = 0
    src = src.replace(/<pre ([^>]*data-src="[^"]*"[^>]*)><\/pre>/g, (_, attrText) => {
      count += 1
      const attrs = parseAttrs(attrText)
      try {
        return codeFigure(resolve(specFromAttrs(attrs), `${name} のコード#${count}`), attrs['data-cap'])
      } catch (e) {
        problems.push(e.message)
        return `<p class="build-error">コードを読み込めませんでした: ${escapeHtml(e.message)}</p>`
      }
    })
    src = src.replace(/<div class="annot" ([^>]*)>([\s\S]*?)<\/div>/g, (_, attrText, inner) => {
      count += 1
      try {
        return annotated(parseAttrs(attrText), inner, `${name} の注釈#${count}`)
      } catch (e) {
        problems.push(e.message)
        return `<p class="build-error">${escapeHtml(e.message)}</p>`
      }
    })
    src = src.replace(/\{\{commit\}\}/g, commit).replace(/\{\{repo\}\}/g, REPO.replace(/\\/g, '/'))
    src = src.replace(/\{\{vscode:([^:}]+)(?::(\d+))?\}\}/g, (_, rel, line) => vscodeLink(rel, line))
    fs.writeFileSync(path.join(GUIDE, name), layout(name, meta.title || name, src, meta))
    console.log(`  ${name}（コード ${count} か所）`)
  }
}

// ---------------------------------------------------------------- データの流れ
function buildFlows() {
  delete require.cache[require.resolve('./flows.cjs')]
  const flows = require('./flows.cjs')
  let total = 0
  for (const scenario of flows.scenarios) {
    for (const [level, def] of Object.entries(scenario.levels)) {
      const laneIds = new Set(def.lanes.map((lane) => lane.id))
      def.steps.forEach((step, i) => {
        const where = `flows ${scenario.id} L${level} step${i + 1}`
        for (const key of ['from', 'to']) {
          if (step[key] && !laneIds.has(step[key])) problems.push(`${where}: レーン ${step[key]} がありません`)
        }
        if (step.src) {
          try {
            const r = resolve(step, where)
            step.code = { file: r.file, start: r.start, end: r.end, hl: r.hl, lang: r.lang, text: r.text, link: vscodeLink(r.file, r.hl[0] || r.start) }
          } catch (e) {
            problems.push(e.message)
          }
        }
        delete step.at
        delete step.until
        delete step.n
        delete step.nth
        delete step.before
        delete step.hl
        delete step.src
        delete step.L
        total += 1
      })
    }
  }
  fs.writeFileSync(path.join(GUIDE, 'assets', 'flow-data.js'),
    `// 自動生成（_build/build.cjs）。直接編集しない\nwindow.FLOWS = ${JSON.stringify(flows)};\n`)
  console.log(`  assets/flow-data.js（シナリオ ${flows.scenarios.length}・ステップ ${total}）`)
}

// ---------------------------------------------------------------- 画面に出る文言の索引
const JP = /[぀-ヿ㐀-鿿！-｠]/

function gitFiles(patterns) {
  return execSync(`git ls-files ${patterns}`, { cwd: REPO }).toString().split('\n').filter(Boolean)
}

function parseYaml(rel) {
  const out = []
  const stack = []
  readLines(rel).forEach((raw, i) => {
    if (!raw.trim() || raw.trim().startsWith('#') || raw.trim().startsWith('-')) return
    const m = raw.match(/^(\s*)([^:#]+):\s*(.*)$/)
    if (!m) return
    const indent = m[1].length
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop()
    const key = m[2].trim()
    let value = m[3].trim()
    if (value === '' || value === '|' || value === '>') {
      stack.push({ indent, key })
      return
    }
    value = value.replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1')
    out.push({ key: [...stack.map((s) => s.key), key].join('.'), text: value, line: i + 1 })
  })
  return out
}

function buildErrorIndex() {
  const entries = []
  const codeFiles = gitFiles('app config/routes.rb frontend/src').filter((f) => /\.(rb|jsx?)$/.test(f))
  for (const file of codeFiles) {
    const lang = langOf(file)
    let inHeredoc = null
    readLines(file).forEach((line, i) => {
      const trimmed = line.trim()
      if (inHeredoc) {
        if (trimmed === inHeredoc) inHeredoc = null
        return
      }
      const here = line.match(/<<[~-]?([A-Z_]+)/)
      if (here) inHeredoc = here[1]
      if (lang === 'ruby' && trimmed.startsWith('#')) return
      if (lang === 'js' && (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*'))) return
      const re = /"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g
      for (const m of line.matchAll(re)) {
        const text = m[1] ?? m[2] ?? m[3]
        if (!text || !JP.test(text) || text.length < 4) continue
        let kind = '文言'
        if (/raise|throw|Error|errors\.add|render_errors|failure|setErrors|setError|errors:/.test(line)) kind = 'エラー'
        else if (/setNotice|notice|warning|WARNING/.test(line)) kind = 'お知らせ'
        else if (/confirm\(/.test(line)) kind = '確認'
        entries.push({ text, file, line: i + 1, kind, link: vscodeLink(file, i + 1) })
      }
    })
  }
  // locales（I18n.t で使う文言）。キーを使っている場所も探す
  const allCode = codeFiles.map((file) => ({ file, lines: readLines(file) }))
  for (const item of parseYaml('config/locales/ja.yml')) {
    if (!JP.test(item.text)) continue
    const key = item.key.replace(/^ja\./, '')
    const parent = key.split('.').slice(0, -1).join('.')
    const used = []
    for (const { file, lines } of allCode) {
      lines.forEach((line, i) => {
        if (line.includes(`"${key}"`) || line.includes(`'${key}'`) || (parent.split('.').length >= 2 && line.includes(`${parent}.#{`))) {
          used.push({ file, line: i + 1, link: vscodeLink(file, i + 1) })
        }
      })
    }
    entries.push({ text: item.text, file: 'config/locales/ja.yml', line: item.line, kind: '翻訳', key, used: used.slice(0, 6), link: vscodeLink('config/locales/ja.yml', item.line) })
  }
  fs.writeFileSync(path.join(GUIDE, 'assets', 'error-index.js'),
    `// 自動生成（_build/build.cjs）。直接編集しない\nwindow.TEXT_INDEX = ${JSON.stringify(entries)};\n`)
  console.log(`  assets/error-index.js（文言 ${entries.length} 件）`)
}

// ---------------------------------------------------------------- ファイル辞典
function buildFiles() {
  delete require.cache[require.resolve('./files-meta.cjs')]
  const meta = require('./files-meta.cjs')
  const files = gitFiles('app config db/migrate db/seeds.rb db/schema.rb frontend/src frontend/vite.config.js frontend/package.json test script lib')
    .filter((f) => /\.(rb|jsx?|yml|json)$/.test(f) && !f.includes('credentials') && !f.endsWith('package-lock.json'))
  const rows = files.map((file) => {
    const lines = readLines(file)
    const comment = []
    for (const line of lines.slice(0, 12)) {
      const t = line.trim()
      const m = t.match(/^(?:#|\/\/|\/\*+|\*)\s?(.*?)(?:\*\/)?$/)
      if (m && JP.test(m[1]) && !m[1].includes('frozen_string_literal')) comment.push(m[1].replace(/[＝]+/g, '').trim())
      else if (comment.length && t && !t.startsWith('#') && !t.startsWith('//')) break
      if (comment.length >= 2) break
    }
    const layer = meta.layerOf(file)
    return { file, lines: lines.length, layer, desc: meta.descriptions[file] || '', comment: comment.filter(Boolean).join(' '), link: vscodeLink(file, 1) }
  })
  fs.writeFileSync(path.join(GUIDE, 'assets', 'files-data.js'),
    `// 自動生成（_build/build.cjs）。直接編集しない\nwindow.FILES = ${JSON.stringify(rows)};\nwindow.LAYERS = ${JSON.stringify(meta.layers)};\n`)
  const missing = Object.keys(meta.descriptions).filter((f) => !files.includes(f))
  missing.forEach((f) => problems.push(`files-meta: ${f} はもうありません`))
  console.log(`  assets/files-data.js（ファイル ${rows.length} 件）`)
}

// ---------------------------------------------------------------- 図・グラフ用のデータ
// 図の数字は手で書かず、実際のコード（game.yml・schema.rb・定数・食品成分表）から取る。
// 読み取れなかったときは「要確認」にする（コードが変わったら図も作り直される）。
function constOf(rel, name, where) {
  const line = readLines(rel).find((l) => new RegExp(`^\\s*(?:const\\s+)?${name}\\s*=`).test(l))
  if (!line) { problems.push(`${where}: ${rel} に ${name} がありません`); return null }
  const expr = line.split('=').slice(1).join('=').replace(/\/\/.*$|#.*$/, '').replace(/\.freeze/, '').trim()
  if (/^[\d\s*+.]+$/.test(expr)) return Function(`return (${expr})`)()
  if (/^"[^"]*"$/.test(expr)) return expr.slice(1, -1)
  const hash = expr.match(/^\{(.*)\}$/)
  if (hash) {
    return Object.fromEntries(hash[1].split(',').map((kv) => kv.split(':').map((s) => s.trim())).map(([k, v]) => [k, Number(v)]))
  }
  problems.push(`${where}: ${rel} の ${name} を数値として読めません（${expr}）`)
  return null
}

function rubyHashLiteral(text) {
  // { breakfast: 0, lunch: 1 } → { breakfast: 0, lunch: 1 }
  return Object.fromEntries([...text.matchAll(/(\w+):\s*(\d+)/g)].map((m) => [m[1], Number(m[2])]))
}

function buildVizData() {
  const where = 'viz-data'
  // game.yml は Ruby で JSON にする（YAML のアンカー・配列もそのまま読める）
  let game = null
  try {
    const json = execSync('ruby -ryaml -rjson -e "puts JSON.generate(YAML.load_file(%q(config/game.yml), aliases: true)[%q(shared)])"', { cwd: REPO }).toString()
    game = JSON.parse(json)
  } catch (e) {
    problems.push(`${where}: config/game.yml を読めません（Ruby が必要です）: ${e.message.split('\n')[0]}`)
  }
  for (const key of ['score', 'points', 'mood', 'character', 'evolution', 'timer', 'pacemaker']) {
    if (game && !(key in game)) problems.push(`${where}: game.yml に ${key} がありません`)
  }

  // schema.rb → テーブル・列・外部キー
  const tables = {}
  let current = null
  readLines('db/schema.rb').forEach((line, i) => {
    let m
    if ((m = line.match(/^\s*create_table "(\w+)"/))) {
      current = { name: m[1], line: i + 1, columns: [{ name: 'id', type: 'bigint', pk: true }], fks: [], enums: {} }
      tables[m[1]] = current
    } else if (current && (m = line.match(/^\s*t\.(\w+) "(\w+)"(.*)$/))) {
      const opts = m[3]
      const col = { name: m[2], type: m[1] }
      if (/null: false/.test(opts)) col.notNull = true
      const d = opts.match(/default: ("[^"]*"|[\w.-]+)/)
      if (d) col.default = d[1].replace(/"/g, '')
      current.columns.push(col)
    } else if (current && /^\s*end\s*$/.test(line)) {
      current = null
    } else if ((m = line.match(/^\s*add_foreign_key "(\w+)", "(\w+)"(?:, column: "(\w+)")?/))) {
      const from = tables[m[1]]
      if (from) from.fks.push({ to: m[2], column: m[3] || `${m[2].replace(/s$/, '')}_id` })
    }
  })
  if (Object.keys(tables).length < 10) problems.push(`${where}: db/schema.rb からテーブルを読めません`)

  // モデルの enum（数字と名前の対応）。テーブル名はファイル名の複数形
  const consts = {}
  for (const file of gitFiles('app/models')) {
    const lines = readLines(file)
    lines.forEach((l) => {
      const c = l.match(/^\s*([A-Z_]+) = (\{[^}]*\})/)
      if (c) consts[c[1]] = rubyHashLiteral(c[2])
    })
  }
  for (const file of gitFiles('app/models').filter((f) => f.endsWith('.rb'))) {
    const base = path.basename(file, '.rb')
    const table = tables[`${base}s`] || tables[base]
    readLines(file).forEach((l) => {
      const m = l.match(/enum :(\w+), (\{[^}]*\}|(?:\w+::)?([A-Z_]+))/)
      if (!m || !table) return
      table.enums[m[1]] = m[2].startsWith('{') ? rubyHashLiteral(m[2]) : consts[m[3]] || {}
    })
  }
  // concern（TimedRecord）の enum は睡眠・ワークに入る
  const timed = readLines('app/models/concerns/timed_record.rb').join('\n').match(/enum :(\w+), (\{[^}]*\})/)
  if (timed) for (const t of ['sleep_records', 'work_records']) if (tables[t]) tables[t].enums[timed[1]] = rubyHashLiteral(timed[2])

  // 食事AIスキャンの定数
  const scanner = 'app/services/openai_meal_scanner.rb'
  const normalizer = 'app/services/meal_scanner/image_normalizer.rb'
  const estimate = 'app/services/meal_nutrition_estimate.rb'
  const form = 'frontend/src/pages/meals/MealFormPage.jsx'
  const rejection = {}
  const scanLines = readLines(scanner)
  scanLines.forEach((l, i) => {
    const k = l.match(/^\s*"(\w+)" =>\s*$/)
    if (k) rejection[k[1]] = (scanLines[i + 1] || '').trim().replace(/^"|",?$/g, '')
  })
  const qualityLine = readLines(form).find((l) => l.includes('for (const quality of ['))
  const scan = {
    minConfidence: constOf(scanner, 'MIN_CONFIDENCE', where),
    normalConfidence: constOf(scanner, 'NORMAL_CONFIDENCE', where),
    sampleWarning: constOf(scanner, 'SAMPLE_WARNING', where),
    maxBytes: constOf(scanner, 'MAX_BYTES', where),
    model: constOf(scanner, 'MODEL', where),
    rejection,
    serverMaxSide: constOf(normalizer, 'MAX_SIDE', where),
    serverMaxBytes: constOf(normalizer, 'MAX_IMAGE_BYTES', where),
    serverMaxInput: constOf(normalizer, 'MAX_INPUT_BYTES', where),
    browserMaxSide: constOf(form, 'PHOTO_MAX_SIDE', where),
    browserMaxBytes: constOf(form, 'PHOTO_TARGET_BYTES', where),
    browserQualities: qualityLine ? JSON.parse(qualityLine.match(/\[[^\]]+\]/)[0]) : null,
    energyFactors: constOf(estimate, 'ENERGY_FACTORS', where),
    relativeTolerance: constOf(estimate, 'RELATIVE_TOLERANCE', where),
    absoluteTolerance: constOf(estimate, 'ABSOLUTE_TOLERANCE_KCAL', where),
    maxComponents: constOf('app/services/meal_portion_nutrition.rb', 'MAX_COMPONENTS', where),
  }
  if (!qualityLine) problems.push(`${where}: ${form} に画質の一覧（for (const quality of [...]）がありません`)
  if (Object.keys(rejection).length < 4) problems.push(`${where}: ${scanner} の REJECTION_MESSAGES を読めません`)

  // 食品成分表の候補（REFERENCE_CODES）の 100g あたりの値
  const portion = readLines('app/services/meal_portion_nutrition.rb').join('\n')
  const codes = (portion.match(/REFERENCE_CODES = %w\[([^\]]+)\]/) || [, ''])[1].trim().split(/\s+/).filter(Boolean)
  const csv = readLines('db/data/food_composition_2020.csv')
  const head = csv[0].split(',')
  const foods = codes.map((code) => {
    const row = csv.find((l) => l.startsWith(`${code},`))
    if (!row) { problems.push(`${where}: 食品成分表に ${code} がありません`); return null }
    const cells = row.split(',')
    const get = (k) => cells[head.indexOf(k)]
    return { code, name: get('name').replace(/　/g, ' ').replace(/\s+/g, ' ').trim(), calories: +get('calories'), protein_g: +get('protein_g'), fat_g: +get('fat_g'), carbs_g: +get('carbs_g') }
  }).filter(Boolean)
  if (!codes.length) problems.push(`${where}: REFERENCE_CODES を読めません`)

  const data = { game, tables, scan, foods }
  fs.writeFileSync(path.join(GUIDE, 'assets', 'viz-data.js'),
    `// 自動生成（_build/build.cjs）。直接編集しない。図・グラフの数字はここから読む\nwindow.VIZDATA = ${JSON.stringify(data)};\n`)
  console.log(`  assets/viz-data.js（テーブル ${Object.keys(tables).length}・食品 ${foods.length}）`)
}

console.log(`LifeLink: ${REPO}`)
console.log(`対象コミット: ${commit}`)
buildVizData()
buildFlows()
buildErrorIndex()
buildFiles()
buildPages()
if (problems.length) {
  console.log(`\n要確認 ${problems.length} 件:`)
  problems.forEach((p) => console.log(`  - ${p}`))
  process.exitCode = 1
} else {
  console.log('\nOK: すべてのコード位置を確認しました')
}
