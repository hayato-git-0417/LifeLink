// 6. ファイル辞典：層ごとの行数と、画面 → コントローラ → サービスのつながり
;(function () {
  'use strict'
  const { C, h, fmt } = VIZ

  VIZ.register('fl-layers', (el) => {
    const files = window.FILES || []
    const layers = window.LAYERS || []
    const rows = layers.map((l) => {
      const fs = files.filter((f) => f.layer === l.id)
      return { label: l.label, value: fs.reduce((a, f) => a + f.lines, 0), sub: `${fs.length} ファイル` }
    }).filter((r) => r.value > 0).sort((a, b) => b.value - a.value)
    VIZ.hbar(el, { rows, fmt: (v) => `${fmt.n(v)} 行`, labelW: 230, color: C.series[0], aria: '層ごとのコードの行数', tableHeaders: ['層', '行数'] })
  })

  // 主な画面だけ（全部は下の表）。つながりは表と同じ内容
  VIZ.register('fl-graph', (el) => {
    const SCREENS = [['s-home', 'ホーム'], ['s-meal', '食事'], ['s-ex', '運動'], ['s-detail', '詳細（グラフ）'], ['s-social', 'フォロー・通知'], ['s-setting', '設定・目標']]
    const CTRLS = [
      ['c-home', 'homes#show ★'], ['c-timed', 'sleep/work_records ★'], ['c-comp', 'exercise_task_completions ★'], ['c-exrec', 'exercise_records ★'],
      ['c-meals', 'meals ★'], ['c-daily', 'daily_achievements ★'], ['c-users', 'users・follows'], ['c-notif', 'notifications'], ['c-goals', 'goals・me'],
    ]
    const SERVICES = [
      ['v-timer', 'TimerRecorder'], ['v-scan', 'OpenaiMealScanner'], ['v-portion', 'MealPortionNutrition'], ['v-food', 'MealFoodItemUpdater'],
      ['v-award', 'EvolutionPointAwarder'], ['v-upd', 'DailyAchievementUpdater'], ['v-score', 'ScoreCalculator'], ['v-resolver', 'CharacterStateResolver'],
      ['v-notifier', 'HomeNotifier'], ['v-goal', 'GoalUpdater'],
    ]
    const col = (list, x, w, kind, gap) => list.map(([id, t], i) => ({ id, x, y: 10 + i * gap, w, h: 34, title: t, kind, mono: kind !== 'view' }))
    const nodes = [...col(SCREENS, 10, 170, 'view', 76), ...col(CTRLS, 290, 270, 'controller', 51), ...col(SERVICES, 680, 300, 'service', 46)]
    const E = [
      ['s-home', 'c-home'], ['s-home', 'c-timed'], ['s-home', 'c-comp'], ['s-home', 'c-exrec'],
      ['s-meal', 'c-meals'], ['s-ex', 'c-comp'], ['s-ex', 'c-exrec'], ['s-ex', 'c-goals'], ['s-detail', 'c-daily'], ['s-detail', 'c-timed'],
      ['s-social', 'c-users'], ['s-social', 'c-notif'], ['s-setting', 'c-goals'],
      ['c-home', 'v-upd'], ['c-home', 'v-resolver'], ['c-home', 'v-notifier'],
      ['c-timed', 'v-timer'], ['v-timer', 'v-upd'], ['v-timer', 'v-award'],
      ['c-comp', 'v-upd'], ['c-comp', 'v-award'], ['c-exrec', 'v-upd'], ['c-exrec', 'v-award'],
      ['c-meals', 'v-scan'], ['v-scan', 'v-portion'], ['c-meals', 'v-food'], ['c-meals', 'v-upd'], ['c-meals', 'v-award'],
      ['c-daily', 'v-score'], ['v-upd', 'v-score'], ['c-goals', 'v-goal'],
    ]
    const edges = E.map(([from, to]) => ({ from, to, color: '#b8b2ab' }))
    VIZ.diagram(el, { w: 1000, h: 470, nodes, edges, hover: 'chain', aria: '画面からサービスまでのつながり' })
    el.append(VIZ.legend([{ label: '画面', color: C.layer.view }, { label: 'コントローラ（★＝game_api）', color: C.layer.controller }, { label: 'サービス', color: C.layer.service }], 'rect'))
    el.append(h('p', { class: 'viz-note', text: '箱にマウスを乗せると、その先（右）と手前（左）を全部たどって濃くします。例：ScoreCalculator に乗せると、どの画面の操作がスコアの計算につながるかが分かります。★ のコントローラでは、このほかに前後の処理（DailyFinalizer・CharacterStateResolver）も動きます。' }))
  })
})()
