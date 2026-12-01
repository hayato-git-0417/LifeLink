// ファイル辞典の分類と、ファイル先頭のコメントだけでは分かりにくいファイルの説明
'use strict'

const layers = [
  { id: 'front-page', label: '画面（React ページ）', color: 'view' },
  { id: 'front-part', label: '画面の部品・共通処理（React）', color: 'lib' },
  { id: 'front-config', label: 'フロントの設定', color: 'net' },
  { id: 'routes', label: 'ルーティング・設定（Rails）', color: 'router' },
  { id: 'controller', label: 'コントローラ（Rails）', color: 'controller' },
  { id: 'service', label: 'サービス（業務ロジック）', color: 'service' },
  { id: 'model', label: 'モデル（Rails）', color: 'model' },
  { id: 'db', label: 'DB（マイグレーション・スキーマ）', color: 'db' },
  { id: 'test', label: 'テスト', color: 'user' },
  { id: 'other', label: 'その他', color: 'user' },
]

function layerOf(file) {
  if (file.startsWith('frontend/src/pages/') || file.startsWith('frontend/src/signup/SignupPage') || file === 'frontend/src/App.jsx') return 'front-page'
  if (file.startsWith('frontend/src/')) return 'front-part'
  if (file.startsWith('frontend/')) return 'front-config'
  if (file.startsWith('app/controllers/')) return 'controller'
  if (file.startsWith('app/services/')) return 'service'
  if (file.startsWith('app/models/')) return 'model'
  if (file.startsWith('db/')) return 'db'
  if (file.startsWith('config/')) return 'routes'
  if (file.startsWith('test/')) return 'test'
  return 'other'
}

const descriptions = {
  'frontend/src/main.jsx': '一番最初に動くファイル。React を index.html の <div id="root"> に描き、Router と AuthProvider（ログイン状態）で App 全体を包む。',
  'frontend/src/App.jsx': 'URL → 画面 の対応表（<Routes>）。BGM・クリック音、部屋の家具の配置（localStorage 保存）もここで管理している。',
  'frontend/src/api/client.js': '全画面が使う API 呼び出しの共通関数 api()。トークンの付与・保存、エラー（ApiError）への変換をする。',
  'frontend/src/auth/AuthContext.jsx': 'ログイン状態（status / user）をアプリ全体で共有する Context。login / logout / refreshMe を提供。',
  'frontend/src/auth/useAuth.js': 'AuthContext を取り出すフック。各画面は const { user } = useAuth() のように使う。',
  'frontend/src/auth/registrations_controller.rb': '※ frontend/ の中にある Ruby ファイル（使われていない可能性が高い）。本物は app/controllers/api/v1/auth/registrations_controller.rb。',
  'frontend/src/components/RouteGuards.jsx': 'ログインしていない人をログイン画面へ、目標未登録の人を目標設定へ振り分ける。',
  'frontend/src/pages/home/HomePage.jsx': 'ホーム画面。GET /home の表示、睡眠・ワークのタイマー（start/finish/cancel）、運動タイマー（ブラウザ内で計測し終了時に保存）。',
  'frontend/src/pages/meals/MealFormPage.jsx': '食事の記録・修正画面。写真の圧縮（compressPhoto）→ AI 解析（/meals/scan）→ 保存（/meals）。食品検索・重量の手直しも。',
  'frontend/src/pages/meals/portionNutrition.js': 'AI が出した品目ごとの重量を手で直したとき、栄養値の合計を計算し直す（サーバーの MealPortionNutrition と同じ計算）。',
  'frontend/src/pages/home/Room.jsx': 'ホームの部屋（壁・床・家具の画像）を描く。',
  'frontend/src/pages/home/characterMessages.js': 'キャラをタップしたときのひとことの一覧。',
  'frontend/src/pages/home/roomItems.js': '部屋のカスタマイズで選べる壁紙・床・家具の一覧（画像のパス）。',
  'frontend/src/pages/home/HomeCustomizePage.jsx': '部屋のカスタマイズ：壁紙・床を選ぶ画面。',
  'frontend/src/pages/home/FurniturePlacementPage.jsx': '部屋のカスタマイズ：家具をドラッグで置く画面。',
  'frontend/src/pages/home/RoomEditPage.jsx': '部屋のカスタマイズのメニュー（保存・プリセット）。',
  'frontend/src/pages/details/ExerciseRecordList.jsx': '詳細画面の運動記録の一覧（修正・削除）。',
  'frontend/src/pages/details/MealCharts.jsx': '詳細画面の食事グラフ（Recharts）。',
  'frontend/src/pages/details/mealChartData.js': '食事グラフ用に、日ごとの栄養の合計を作る。',
  'frontend/src/pages/exercise/ExerciseTaskSettingsPage.jsx': '運動タスクの追加・削除（PUT /goal で保存）。',
  'frontend/src/pages/settings/SoundSettingsPage.jsx': 'BGM の曲と音量の設定。',
  'frontend/src/components/BirthdateFields.jsx': '生年月日の入力欄（年・月・日の選択）。',
  'frontend/src/components/BlockSlider.jsx': 'ブロック型のスライダー（音量など）。',
  'frontend/src/components/FieldError.jsx': '入力欄の下に出すエラー文。',
  'frontend/src/components/activityLevels.js': '普段の活動量（low / moderate / high）の表示名。',
  'frontend/src/components/birthdate.js': '生年月日の入力値のチェック・変換。',
  'frontend/src/components/validateProfile.js': 'プロフィール入力のチェック（新規登録・変更で共通）。',
  'app/controllers/application_controller.rb': '全コントローラの親。トークン認証の読み込み、404 / 422 のエラーを { errors: [...] } で返す共通処理。',
  'app/controllers/api/v1/base_controller.rb': 'ログインが必要な API の親。before_action（認証・進化の減少）と game_api（止め忘れ終了・日次確定・状態の再判定）、JSON の共通部品。',
  'app/controllers/api/v1/timed_records_controller.rb': '睡眠・ワーク API の共通の親（start / finish / cancel / index / update / destroy）。',
  'app/controllers/api/v1/dev/evolutions_controller.rb': '開発用：進化のテストパネルの API（development / test 環境だけ）。',
  'app/services/meal_scanner.rb': '【旧】LogMeal + DeepL で写真解析していたクラス。いまは self.call が OpenaiMealScanner に処理を渡すだけ（インスタンスの call は使われていない）。',
  'app/services/meal_scanner/logmeal_client.rb': '【旧】LogMeal API のクライアント。script/test_logmeal.rb からだけ使われている。',
  'app/services/meal_scanner/deepl_translator.rb': '【旧】DeepL で料理名を翻訳する。現在の解析の流れでは使われていない。',
  'app/services/meal_scanner/gemini_translator.rb': '【旧】Gemini で料理名を翻訳する。現在どこからも呼ばれていない。',
  'app/services/meal_scanner/image_normalizer.rb': 'アップロードされた写真を libvips で縮小・JPEG 化・メタデータ削除し、一時ファイルとしてブロックに渡す。',
  'app/services/openai_meal_scanner.rb': '現在の食事写真解析の本体。OpenAI Responses API に写真とプロンプトを送り、JSON Schema で答えを受け取る。',
  'app/services/meal_type_classifier.rb': '食べた時刻から 朝・昼・夕・間食 を決める（目標の食事時刻 ±60分）。',
  'app/services/meal_food_item_updater.rb': '食事と「食品成分表から選んだ品目」をまとめて保存し、品目から栄養の合計を計算する。',
  'app/services/food_composition_importer.rb': 'db/data/food_composition_2020.csv（食品成分表）を food_compositions テーブルに取り込む。',
  'app/services/openai_nutrition_suggestion.rb': '体格・活動量から、OpenAI に1日の食事目標（カロリー・PFC 比）を提案してもらう。',
  'app/services/nutrition_suggestion.rb': '食事目標の AI 提案の入口。キャッシュと連続呼び出しの制限、失敗時は計算式の値に戻す。',
  'app/services/child_nutrition_standards.rb': '1〜17歳の食事摂取基準を nutrition_standards に入れる。',
  'app/services/evolution_sandbox.rb': '開発用：進化のテストパネルの操作（日を進める・記録したことにする）。',
  'app/models/game_config.rb': 'config/game.yml を読み出すモジュール。スコアの重み・ポイントの上限などの定数は必ずここを通す。',
  'app/models/concerns/timed_record.rb': '睡眠・ワークの記録の共通部分（開始〜終了・時間の計算・バリデーション・in_progress スコープ）。',
  'app/models/character_animation.rb': 'キャラの状態ごとの画像（gif_path）。',
  'app/models/nutrition_standard.rb': '年齢・性別ごとの食事摂取基準。',
  'app/models/application_record.rb': '全モデルの親クラス。',
  'config/routes.rb': 'URL とコントローラ#アクションの対応表。bundle exec rails routes で一覧を見られる。',
  'config/game.yml': 'ゲームの定数（スコアの重み・ポイント・気分・タイマー上限・進化の段階）。値を変えるときはここだけ直す。',
  'config/locales/ja.yml': '日本語の文言（エラー文・吹き出し・通知）。I18n.t("キー") で取り出す。',
  'config/database.yml': 'DB の接続設定。ユーザー名・パスワードは .env から読む。',
  'config/initializers/devise_token_auth.rb': 'トークン認証の設定（トークンの入れ替え方など）。',
  'config/initializers/cors.rb': 'CORS の設定（Vite の proxy を使うので基本は不要）。',
  'db/schema.rb': '今の DB の形（全テーブル・列・インデックス）。マイグレーションを実行すると自動で書き換わる。直接編集しない。',
  'db/seeds.rb': '初期データ（rails db:seed）。',
  'frontend/vite.config.js': 'Vite（開発サーバー）の設定。/api などを Rails（localhost:3000）へ転送する proxy。',
  'frontend/package.json': 'フロントで使うライブラリ（react / react-router-dom / recharts）と npm スクリプト（dev / build）。',
  'test/test_helper.rb': 'テストの共通設定（ログイン用のヘルパーなど）。',
  'script/evaluate_meal_scans.rb': '食事スキャンの精度評価スクリプト（正解つきの写真で誤差を測る）。',
  'script/test_logmeal.rb': '【旧】LogMeal API の動作確認スクリプト。',
}

module.exports = { layers, layerOf, descriptions }
