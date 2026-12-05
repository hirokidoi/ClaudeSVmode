export const meta = {
  name: 'sv-acceptance',
  description: '受け入れ基準を実際の動作で確かめ、基準ごとの結果と証拠の md を返す',
  whenToUse: '実装とレビューの後、SV が判定できる受け入れ基準を動作で確かめたい時',
  phases: [
    { title: '確認' },
  ],
  argsSchema: {
    wf_specific: {
      criteria_path: { type: 'string', required: true, description: '受け入れ基準の md (「## 判定基準の仕分け」の節を持つ。sv-shape のイチオシ md をそのまま渡せる)' },
      context: { type: 'string', required: false, description: '何を作ったか (設計書・実装 md のパスなど)' },
      verification_hints: { type: 'string', required: false, description: '使える検証手段の手がかり (ビルド・起動のコマンド、テスト用のデータの場所、許される副作用)' },
    },
  },
}

// 本体からは meta を参照できないため meta.name と同じ値を持つ
const _WF_NAME = 'sv-acceptance'

// 本体からは meta を参照できないため同じスキーマを持つ。meta.argsSchema と必ず同期させる
const _WF_ARGS_SCHEMA = {
  wf_specific: {
    criteria_path: { type: 'string', required: true },
    context: { type: 'string', required: false },
    verification_hints: { type: 'string', required: false },
  },
}

// >>> sv-prelude:core
// ============================================================================
// SV workflow prelude
// ============================================================================

// 呼び出し側の渡し方の揺れ (オブジェクト / JSON 文字列 / 二重エンコード) を吸収する
function parseSvArgs(raw) {
  let value = raw
  try {
    while (typeof value === 'string') value = JSON.parse(value)
  } catch (e) {
    return null
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null
}

const svArgs = parseSvArgs(args)

const KIT_DIR = '~/.claude'

const CHECKPOINT_NAMES = ['investigated', 'ui_prototyped', 'designed', 'implemented']

const COMMON_ARGS_SCHEMA = {
  tmp_base_dir: { type: 'string', required: true },
  run_id: { type: 'string', required: true },
  project_memory_path: { type: 'string', required: false },
  project_root: { type: 'string', required: false },
  stacks: { type: 'array', required: false, items: { type: 'string' } },
  checkpoint_declarations: { type: 'array', required: false, items: { type: 'enum', values: CHECKPOINT_NAMES } },
  complexity_profile: { type: 'enum', values: ['light', 'standard', 'deep'], required: false },
  model_overrides: { type: 'object', required: false },
  wf_specific: { type: 'object', required: true },
}

const TYPE_CHECKS = {
  string: v => typeof v === 'string',
  number: v => typeof v === 'number',
  boolean: v => typeof v === 'boolean',
  array: v => Array.isArray(v),
  object: v => typeof v === 'object' && !Array.isArray(v),
}

const ROLE_MODEL_DEFAULTS = {
  investigator: 'sonnet',
  designer: undefined,
  implementer: 'sonnet',
  reviewer: undefined,
  critique: undefined,
  judge: undefined,
  ui_designer: undefined,
  ui_reviewer: undefined,
  committer: 'sonnet',
  test_runner: 'sonnet',
  selfcheck_gate: 'sonnet',
}

// ファイル名とシェルの引数にそのまま埋め込む値の許容文字
const FILE_NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N}\p{M}._-]*$/u

function fileNameErrors(path, value) {
  if (typeof value === 'string' && FILE_NAME_PATTERN.test(value)) return []
  return [`${path}=${JSON.stringify(value)} はファイル名に使えない (使える文字: 文字・数字・. _ -。先頭は文字か数字)`]
}

function validateArgs(schema) {
  const errors = []
  const checkOne = (path, val, spec) => {
    if (spec.required && (val === undefined || val === null || val === '' || (Array.isArray(val) && val.length === 0))) errors.push(`${path} が不足 (required)`)
    if (val === undefined || val === null) return
    if (spec.type === 'enum') {
      if (!spec.values.includes(val)) errors.push(`${path}=${JSON.stringify(val)} は許容値 ${spec.values.join('|')} 外`)
      return
    }
    if (TYPE_CHECKS[spec.type] && !TYPE_CHECKS[spec.type](val)) {
      errors.push(`${path} の型が ${spec.type} ではない`)
      return
    }
    for (const [key, sub] of Object.entries(spec.properties || {})) {
      checkOne(`${path}.${key}`, val[key], sub)
    }
    if (spec.items) val.forEach((el, i) => checkOne(`${path}[${i}]`, el, { ...spec.items, required: true }))
  }
  for (const [key, spec] of Object.entries(COMMON_ARGS_SCHEMA)) {
    checkOne(`args.${key}`, svArgs[key], spec)
  }
  const wfSpecificSchema = (schema && schema.wf_specific) || {}
  const wfSpecificVal = svArgs.wf_specific || {}
  for (const [key, spec] of Object.entries(wfSpecificSchema)) {
    checkOne(`args.wf_specific.${key}`, wfSpecificVal[key], spec)
  }
  if (typeof svArgs.run_id === 'string') errors.push(...fileNameErrors('args.run_id', svArgs.run_id))
  if (Array.isArray(svArgs.stacks)) {
    const names = svArgs.stacks.filter(n => typeof n === 'string')
    names.forEach(n => errors.push(...fileNameErrors('args.stacks', n)))
    const dups = names.filter((n, i) => names.indexOf(n) !== i)
    if (dups.length > 0) errors.push(`args.stacks に重複: ${[...new Set(dups)].join(', ')}`)
  }
  const overrides = svArgs.model_overrides
  if (overrides && typeof overrides === 'object' && !Array.isArray(overrides)) {
    const roles = Object.keys(ROLE_MODEL_DEFAULTS)
    for (const key of Object.keys(overrides)) {
      if (!roles.includes(key)) errors.push(`args.model_overrides.${key} は未知の役割 (許容: ${roles.join('|')})`)
    }
  }
  return errors
}

function argsValidationEscalation(errors) {
  return {
    status: 'escalation',
    summary: `args 構造不足: ${errors.length} 件`,
    escalation: {
      reason: 'wf 起動引数のスキーマ検証エラー',
      details: errors,
      options: [
        { title: 'args を修正して再起動', description: '不足キー・型・enum 違反を補って再送', tradeoffs: 'SV での args 組み立て見直し', effort: '小' },
      ],
      recommendation: 0,
      reasoning: 'スキーマ不足は SV 側の args 組み立てミス',
    },
  }
}

const _validationErrors = svArgs
  ? validateArgs(_WF_ARGS_SCHEMA)
  : ['args を JSON オブジェクトとして解釈できない (args はオブジェクトをそのまま渡す。USAGE.md「起動契約」参照)']
if (_validationErrors.length > 0) {
  return argsValidationEscalation(_validationErrors)
}

function modelFor(role) {
  if (svArgs.complexity_profile === 'light') return 'sonnet'
  if (svArgs.complexity_profile === 'deep') return undefined
  if (svArgs.model_overrides && role in svArgs.model_overrides) {
    return svArgs.model_overrides[role] || undefined
  }
  return ROLE_MODEL_DEFAULTS[role]
}

function agentOpts(role, label, extra) {
  const opts = { label, ...(extra || {}) }
  const m = modelFor(role)
  if (m) opts.model = m
  return opts
}

function runDir(wfName) {
  return `${svArgs.tmp_base_dir}/wf-${wfName}/${svArgs.run_id}`
}

function stackPackBlock(reader) {
  const stacks = svArgs.stacks || []
  if (stacks.length === 0) return ''
  return `
# スタックパック (必読)
このプロジェクトの技術スタック: ${stacks.join(', ')}

ロール定義を読んだあと、スタックごとに次を行ってください:
1. ${KIT_DIR}/stacks/<スタック名>/index.md を Read する
2. index.md の「読むファイル」の表のうち、読み手が ${reader} の行のファイルを、index.md と同じディレクトリから Read する。条件が付いた行は、条件の目印を対象のプロジェクトで確かめ、当てはまるときだけ読む

パックはロール定義を補う知識です。ロール定義・利用者の追記・本プロンプトの指定と食い違うときは、そちらに従ってください。
index.md が存在しないスタックは読まずに続け、成果物に「スタックパック未配置: <スタック名>」と書いてください。
`.trim()
}

// role はロールファイル名 (拡張子なし)
function roleSection(role, note) {
  const head = `
# ロール定義 (必読)
以下ファイルを Read で全文読み、指示を全て守ってください。出力形式は本プロンプトの指定を正とします:
- ${KIT_DIR}/roles/${role}.md

続けて、利用者の追記を次の順に Read してください。無いのが通常の状態なので、無いファイルは飛ばし、読めなかったことは成果物のどこ (アクセス不能領域を含む) にも書きません:
1. ${KIT_DIR}/roles/local/_all.md
2. ${KIT_DIR}/roles/local/${role}.md

追記はロール定義に優先し、2 つが食い違うときは 2 に従ってください。本プロンプトの指定は追記にも優先します。
`.trim()
  return [head, note, stackPackBlock(role)].filter(Boolean).join('\n\n')
}

// 返り値の形式を持たない担当にも、返り値を提出させるための最小の形式
const COMPLETION_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
  },
  required: ['summary'],
}

function mailboxDir(name) {
  return `${runDir(_WF_NAME)}/mailbox/${name}`
}

function mailboxBlock(name) {
  const dir = mailboxDir(name)
  return `
# 連絡帳 (必読)
- 担当名: ${name}
- 連絡帳のフォルダ: ${dir}
  - inbox.md: SV から担当への連絡
  - outbox.md: 担当から SV への連絡

作業を始める前に、inbox.md と outbox.md を Read ツールで 1 つずつ読んでください。パスは上のフォルダに続けて完全に書き、Bash やシェル変数では読みません。無いのが通常の状態なので、無いファイルは飛ばし、読めなかったことは成果物のどこ (アクセス不能領域を含む) にも書きません。続けて規則 ${KIT_DIR}/workflows/mailbox/rules.md を Read し、従ってください。
`.trim()
}

// extra.mailbox は label と担当名が一致しない場合の担当名
function svAgent(prompt, role, label, extra) {
  const { mailbox, ...rest } = extra || {}
  const name = mailbox || label.replace(/:/g, '-')
  return agent(`${prompt}\n\n${mailboxBlock(name)}`, agentOpts(role, label, rest))
}
// <<< sv-prelude:core

const ACCEPTANCE_ROLE_NOTE = 'このロール定義は、受け入れ基準の動作確認に意味を持つ範囲で適用する。確かめ方は渡された手順の実行ではなく、自分で組み立てる。自分で起動したプロセスは pid を控えて確かめ終えたら自分で止める (ロール定義の「自分で kill して取り繕わない」は、渡された起動確認の手順に当てるもので、この wf では当てない)。プロジェクトのファイルは変えない。検証用の一時スクリプトは evidence ディレクトリに置く'

// ============================================================================
// Schemas (StructuredOutput enforcement)
// ============================================================================

const ACCEPTANCE_SCHEMA = {
  type: 'object',
  properties: {
    precondition_failed: { type: 'boolean' },
    precondition_reason: { type: 'string' },
    pass_count: { type: 'number' },
    fail_count: { type: 'number' },
    user_check_count: { type: 'number' },
    later_count: { type: 'number' },
    processes_left: { type: 'array', items: { type: 'string' } },
  },
  required: ['precondition_failed', 'pass_count', 'fail_count', 'user_check_count', 'later_count', 'processes_left'],
}

// ============================================================================
// Main
// ============================================================================

const { criteria_path, context, verification_hints } = svArgs.wf_specific
const dir = runDir(_WF_NAME)
const outputPath = `${dir}/agents/acceptance.md`
const evidenceDir = `${dir}/evidence`

if (!svArgs.project_root) {
  return argsValidationEscalation(['args.project_root が不足 (sv-acceptance では required)'])
}

phase('確認')

const prompt = `
あなたは受け入れ確認担当エージェントです。

${roleSection('verifier', ACCEPTANCE_ROLE_NOTE)}

# タスク
実装とレビューの後に、受け入れ基準を実際の動作で確かめ、基準ごとの結果と証拠を残します。コードを読むレビューではなく、動かして確かめる仕事です。直すのは仕事に含みません。

# 入力
- 受け入れ基準の md: ${criteria_path} (Read で確認。使うのは \`## 判定基準の仕分け\` の節だけ)
- 確かめる対象の場所 (既定の実行場所): ${svArgs.project_root}
- 何を作ったか: ${context || '指定なし'}
- 検証手段の手がかり (ビルド・起動のコマンド、テスト用のデータの場所、許される副作用):
${verification_hints || '指定なし'}

# 基準の読み方
- 節の書式は、SV が判定できる基準の表 (ID は A + 番号。列は ID・基準・確かめ方の手がかり・判定できる時期) と、ユーザの感覚に残る部分の表 (ID は U + 番号。列は ID・見てほしい点・見るための手がかり)
- 節が無い、または書式が読めないときは、何も確かめず precondition_failed=true とし、理由を書く

# 確かめ方
- SV が判定できる基準 (A 番号) を 1 件ずつ、確かめ方を自分で組み立てて実行する。手がかりは出発点で、そのとおりにする必要はない
- 出力は加工せず、\`${evidenceDir}\` に保存する (Bash で最初に \`mkdir -p ${evidenceDir}\`)。出力の全文・スクリーンショット・検証用の一時スクリプトを置く。ファイル名は基準の ID から付ける
- 結果は次の 4 種類で付ける
  - pass: 動作で確かめて基準を満たした
  - fail: 動作で確かめて基準を満たさなかった
  - user_check: 自動で確かめられない (人の目・実機の操作が要る、または下記の副作用の制限で確かめられない)
  - later: 判定できる時期が先 (実行せず、いつ・何を見れば判定できるかを書く)
- ユーザの感覚に残る部分 (U 番号) は判定しない。ユーザが実機で見るための手順だけを書く
- 確かめ方は、プロジェクトのファイル・利用者のデータ・外部に影響しない方法に限る。利用料がかかる・利用者のデータに書き込む・外部に送る確かめ方は、検証手段の手がかりで許されているときだけ行う。許されていなければ、その基準は user_check にする
- 対象をビルド・起動できず、どの基準も確かめられないときは、基準ごとの fail にせず precondition_failed=true とし、理由を書く。失敗した出力は evidence に保存して引く
- 許可の確認やサンドボックスの拒否で実行できないときは、別の形のコマンドで回避せず、その基準を user_check にして理由を書く
- 自分で起動したプロセスは pid を控え、確かめ終えたら自分で止める。終わる前に残っていないかを確かめ、止められなかったものを processes_left に書く

# 出力
以下パスに md 保存:
${outputPath}

**md 構成の絶対順序 (この順で書く。順序変更・判定 JSON 文末配置は禁止):**
1. \`# 受け入れ確認: <対象>\`
2. \`## 総合評価\` (件数と 1〜3 行) — タイトル直下
3. \`## 判定 JSON\` (下記 schema の JSON をコードブロックで貼る) — **総合評価の直下に必ず配置。文末不可**
4. \`## 基準ごとの結果\` (ID・基準・確かめ方・実行したこと・結果・証拠の場所)
5. \`## ユーザが実機で見る点\` (user_check の基準と、感覚の部分 (U 番号) を、1 手順ずつ「操作 → 見る点 → 返してほしい結果」で)
6. \`## 後で確かめる点\` (later の基準。いつ・何を見れば判定できるか)
7. \`## 片付け\` (起動したもの・止めたこと・残ったもの)

判定 JSON:
{
  "precondition_failed": false | true,
  "precondition_reason": "...",
  "results": [{"id": "A1", "result": "pass | fail | user_check | later", "evidence": "evidence/A1.txt"}],
  "pass_count": 0,
  "fail_count": 0,
  "user_check_count": 0,
  "later_count": 0,
  "processes_left": []
}

- 件数は SV が判定できる基準 (A 番号) の結果の件数。感覚の部分 (U 番号) は数えない
- precondition_failed=true のときは、総合評価・判定 JSON (results は空配列、件数は 0)・片付けだけを書く
- results の evidence は、run ディレクトリ (${dir}) からの相対パス

# 制約
- 判断に迷ったら決定せず、成果物に明記
- 最終応答は「受け入れ確認完了」の 1 文で良い

# StructuredOutput の呼び出し (必須)
最終応答テキストを返す前に、**必ず StructuredOutput ツール**を呼び出して判定オブジェクト (precondition_failed: bool、precondition_reason: string、pass_count / fail_count / user_check_count / later_count: number、processes_left: string の配列) を返してください。md 内の判定 JSON と必ず一致させること。
`.trim()

const result = await svAgent(prompt, 'test_runner', 'acceptance', { schema: ACCEPTANCE_SCHEMA })
if (result == null) {
  return {
    status: 'escalation',
    summary: '確認担当の実行失敗',
    runDir: dir,
    escalation: {
      reason: '確認担当エージェントが null を返した',
      options: [
        { title: '再実行', description: 'wf を再起動', tradeoffs: 'トークン消費増', effort: '小' },
      ],
      recommendation: 0,
      reasoning: '一時的な失敗の可能性',
    },
  }
}

const processesLeft = result.processes_left || []

if (result.precondition_failed === true) {
  return {
    status: 'escalation',
    summary: processesLeft.length > 0 ? `残ったプロセス: ${processesLeft.join(', ')} / 確認を打ち切り` : '確認を打ち切り',
    outputPath,
    evidenceDir,
    runDir: dir,
    escalation: {
      reason: `確認担当が確認を打ち切り: ${result.precondition_reason || '(理由未記載)'}`,
      options: [
        { title: '基準の md か検証の手がかりを直して再起動', description: '基準の節の書式や、ビルド・起動の手がかりを直して wf を再起動', tradeoffs: 'SV での修正', effort: '小' },
        { title: '実装に戻す', description: 'ビルド・起動の失敗のとき、実装担当に修正を戻す', tradeoffs: '時間増', effort: '中' },
      ],
      recommendation: 0,
      reasoning: '理由の種類を見分けず、直せば済む側を先に推す',
    },
  }
}

const criteriaCount = result.pass_count + result.fail_count + result.user_check_count + result.later_count
const countSummary = `基準 ${criteriaCount} 件: pass ${result.pass_count} / fail ${result.fail_count} / ユーザ確認 ${result.user_check_count} / 後で ${result.later_count}`

// 基準が fail でも success で返す。判定は SV が行う
return {
  status: 'success',
  summary: processesLeft.length > 0 ? `残ったプロセス: ${processesLeft.join(', ')} / ${countSummary}` : countSummary,
  outputPath,
  evidenceDir,
}
