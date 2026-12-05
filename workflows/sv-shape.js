export const meta = {
  name: 'sv-shape',
  description: 'ふわっとした依頼を磨き、独立レビューを通したイチオシ 1 枚を SV に返す',
  whenToUse: '依頼がふわっとしていて、何を作るか (作らないか) から詰めたい時のうち、方向を誤ると損が大きい・ユーザが頼んだ時 (重い wf)',
  phases: [
    { title: '分析' },
    { title: '案出し' },
    { title: '批判' },
    { title: '仕上げ' },
    { title: 'レビュー' },
    { title: '修正ループ' },
  ],
  argsSchema: {
    wf_specific: {
      request: { type: 'string', required: true, description: 'ユーザの依頼 (原文に近い形)' },
      background: { type: 'string', required: false, description: 'SV が聞き取った答え・背景・過去の判断 (md のパスを含めてよい)' },
      constraints: { type: 'array', required: false, items: { type: 'string' }, description: '制約の配列' },
      directions: { type: 'array', required: false, items: { type: 'string' }, description: '案を作る方向。デフォルト [minimal, root-cause, workflow]' },
      previous_attempts: { type: 'string', required: false, description: '前に「違う」と言われたイチオシの md のパスと、ユーザの反応' },
    },
  },
}

// 本体からは meta を参照できないため meta.name と同じ値を持つ
const _WF_NAME = 'sv-shape'

// 本体からは meta を参照できないため同じスキーマを持つ。meta.argsSchema と必ず同期させる
const _WF_ARGS_SCHEMA = {
  wf_specific: {
    request: { type: 'string', required: true },
    background: { type: 'string', required: false },
    constraints: { type: 'array', required: false, items: { type: 'string' } },
    directions: { type: 'array', required: false, items: { type: 'string' } },
    previous_attempts: { type: 'string', required: false },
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

const MAX_REVISION_LOOP = 3
// 設計値。revision_required がこの件数以上のとき revision_count_high を立てる
const REVISION_COUNT_HIGH_THRESHOLD = 5

// >>> sv-prelude:review-checks
// ============================================================================
// Review check catalog — copied into review wfs
// ============================================================================

const REVIEW_CHECKS = {
  n_plus_1: 'N+1 問題 (DB / API / ディスク走査などをループの中で繰り返していないか)',
  dry: 'DRY・共通化の漏れ・デッドコード',
  semantic: 'セマンティック設計の 4 つの問い (呼び出し側 / 名前 / 責務 / 抽象化の完全性)',
  callee_behavior: '呼び出し先の内部実装と非自明挙動 (暗黙の型変換・null の扱い・文字コードや照合順序や時刻の変換等の前提)',
  hot_path: 'ホットパスの効率 (高頻度の処理で重い操作を毎回実行していないか)',
  spec: '自動テストの存在と実効性 (呼び出しでなく動作を検証しているか、定数の中身に依存していないか)',
  consumers: '全消費者・全レイヤーへの影響',
  docs: 'ドキュメント・コメントの整合と、導入先の CLAUDE.md・プロジェクト規約にある記載ルール',
  policy: 'プロジェクトポリシー (導入先の CLAUDE.md・プロジェクト規約と、project_memory_path 内の規約・memory 類)',
  progress: 'プロジェクト進行の証跡 (前工程とそのレビューが実施されているか)',
}

function reviewChecksBlock(keys) {
  return keys.map(k => `- ${k}: ${REVIEW_CHECKS[k]}`).join('\n')
}

function policyReferenceBlock(memoryPath) {
  const memoryPart = memoryPath
    ? `加えて、以下ディレクトリ内の規約・memory 類をすべて確認し、過去の指摘が今回の対象で再現していないか確認してください:
- ${memoryPath}
ディレクトリが存在しない・空のときは、その旨を policy 観点の detail に書いてください。`
    : `project_memory_path は指定されていません。memory 類の確認は行わず、上記の規約だけで policy 観点を判定してください。規約も見当たらなければ policy は na とし、理由を書いてください。`
  return `
# プロジェクトポリシー参照 (必読)
導入先の CLAUDE.md とプロジェクトの規約文書を確認してください。
${memoryPart}
`.trim()
}

const SEVERITY_RULE = `
# 重大度と合否
- blocker: ブロッカー (リリース不可) / must_fix: 要修正 (品質上問題あり) / suggestion: 提案 (改善余地)
- blocker か must_fix が 1 件でもあれば pass=false。suggestion だけなら pass=true
- 重大度を落として合格にしない
`.trim()

const FINDINGS_PLACEMENT_RULE = `
- revision_required: blocker と must_fix の指摘 (severity / location / instruction)
- additional_findings: suggestion の指摘 (location / detail)
`.trim()
// ============================================================================
// <<< sv-prelude:review-checks

const ANALYST_ROLE_NOTE = 'このロール定義は、設計書ではなく分析 md の制作に意味を持つ範囲で適用する。仕組みを足す前に、既存機能・設定で済まないかを確かめる'
const DIRECTION_ROLE_NOTE = 'このロール定義は、設計書ではなく 1 つの方向の案の制作に意味を持つ範囲で適用する。他の方向は他の担当が作るので、自分の方向に集中する'
const FINISHER_ROLE_NOTE = 'このロール定義は、設計書ではなくイチオシ 1 枚の制作に意味を持つ範囲で適用する。作り込むのは 1 つだけにする'
const CRITIC_ROLE_NOTE = 'このロール定義は振る舞いの原則だけを使う。合否・重大度・観点チェックは使わない。候補に無い主張を足さない'

// 設計値。方向 (案出しの観点) の既定
const DEFAULT_DIRECTIONS = ['minimal', 'root-cause', 'workflow']

const DIRECTION_GUIDE = {
  minimal: '手数が最小の変更で、手間の正体を消す',
  'root-cause': '手間が生まれる元を断つ',
  workflow: '使う流れ (手順・画面・運用) を組み替える',
}

// sv-shape 固有のレビュー観点。policy は prelude の定義を使う
const SHAPE_CHECKS = {
  strongest: '分析・各方向・批判と照らして、イチオシが一番強い案か。より強い候補や組み合わせを見落としていないか',
  no_build: '作らない案を文書・コードで確かめた根拠 (file:line・手順) があり、結論が根拠と合うか',
  pain_fit: '分解した手間の正体に効くか',
  criteria_split: '判定基準の仕分けが書式どおりか。SV が判定できる部分を感覚の側に残していないか (その逆も)。判定できる時期が各基準に書かれているか',
  stop_point: '止まる点・揃えて見せるもの・その先の見通しが、仕分けと矛盾しないか',
  volume: '作り込みは 1 つか。1 行の案は confident が false のときだけ最大 2 つか。後回しは 1 行ずつか',
  policy: REVIEW_CHECKS.policy,
}

function shapeChecksBlock() {
  return Object.entries(SHAPE_CHECKS).map(([k, v]) => `- ${k}: ${v}`).join('\n')
}

const CRITERIA_FORMAT_BLOCK = `
## 判定基準の仕分け

### SV が判定できる基準
| ID | 基準 | 確かめ方の手がかり | 判定できる時期 |
|---|---|---|---|
| A1 | (動作で確かめられる基準) | (確かめ方の手がかり) | 今 |
| A2 | (時間がたってから分かる基準) | (見るもの) | 時間がたってから (いつ頃) |

### ユーザの感覚に残る部分
| ID | 見てほしい点 | 見るための手がかり |
|---|---|---|
| U1 | (好み・手触り・長さやテンポなど) | (見るための手順) |

- ID は、SV が判定できる基準が A + 番号、感覚の部分が U + 番号
- 2 つの節の見出しは上記のとおりにする (後続の受け入れ確認が見出しで探す)
- 上の表の行は書式の例。実際の基準で置き換える
`.trim()

// ============================================================================
// Schemas (StructuredOutput enforcement)
// ============================================================================

const ANALYST_SCHEMA = {
  type: 'object',
  properties: {
    precondition_failed: { type: 'boolean' },
    precondition_reason: { type: 'string' },
    no_build_coverage: { type: 'string', enum: ['full', 'partial', 'none'] },
  },
  required: ['precondition_failed', 'no_build_coverage'],
}

const CRITIC_SCHEMA = {
  type: 'object',
  properties: {
    recommended: { type: 'string' },
    no_viable_candidate: { type: 'boolean' },
    reason: { type: 'string' },
  },
  required: ['recommended', 'no_viable_candidate'],
}

const FINISHER_SCHEMA = {
  type: 'object',
  properties: {
    round: { type: 'number' },
    confident: { type: 'boolean' },
    alternatives_count: { type: 'number' },
  },
  required: ['round', 'confident', 'alternatives_count'],
}

const REVIEWER_R1_SCHEMA = {
  type: 'object',
  properties: {
    pass: { type: 'boolean' },
    review_mode: { type: 'string' },
    upstream_precondition_failed: { type: 'boolean' },
    upstream_precondition_reason: { type: 'string' },
    structural_rethink_required: { type: 'boolean' },
    structural_rethink_reason: { type: 'string' },
    revision_count_high: { type: 'boolean' },
    checks: { type: 'object' },
    revision_required: { type: 'array', items: { type: 'object' } },
    additional_findings: { type: 'array', items: { type: 'object' } },
  },
  required: ['pass', 'upstream_precondition_failed', 'structural_rethink_required', 'revision_count_high', 'revision_required'],
}

const REVIEWER_R2_SCHEMA = {
  type: 'object',
  properties: {
    pass: { type: 'boolean' },
    review_mode: { type: 'string' },
    upstream_precondition_failed: { type: 'boolean' },
    upstream_precondition_reason: { type: 'string' },
    structural_rethink_required: { type: 'boolean' },
    structural_rethink_reason: { type: 'string' },
    revision_count_high: { type: 'boolean' },
    designer_stuck: { type: 'boolean' },
    designer_stuck_reason: { type: 'string' },
    revision_items_resolved: { type: 'array', items: { type: 'object' } },
    unresolved_from_previous: { type: 'array', items: { type: 'object' } },
    checks: { type: 'object' },
    revision_required: { type: 'array', items: { type: 'object' } },
    additional_findings: { type: 'array', items: { type: 'object' } },
  },
  required: ['pass', 'upstream_precondition_failed', 'structural_rethink_required', 'revision_count_high', 'designer_stuck', 'revision_required'],
}

// ============================================================================
// Main
// ============================================================================

const { request, background, constraints, directions, previous_attempts } = svArgs.wf_specific
const dir = runDir(_WF_NAME)
const activeDirections = directions && directions.length ? directions : DEFAULT_DIRECTIONS
const _dupDirections = activeDirections.filter((x, i) => activeDirections.indexOf(x) !== i)
const _directionErrors = []
if (_dupDirections.length > 0) {
  _directionErrors.push(`args.wf_specific.directions が重複: ${[...new Set(_dupDirections)].join(', ')}`)
}
activeDirections.forEach((d, i) => _directionErrors.push(...fileNameErrors(`args.wf_specific.directions[${i}]`, d)))
if (_directionErrors.length > 0) {
  return argsValidationEscalation(_directionErrors)
}

const analysisPath = `${dir}/agents/pain-breakdown.md`
const critiquePath = `${dir}/agents/critique.md`
const directionPath = d => `${dir}/agents/direction-${d}.md`
const outputPathFor = n => `${dir}/loop/round-${n}-output.md`
const reviewPathFor = n => `${dir}/loop/round-${n}-review.md`

function reviewMdPathsUpTo(n) {
  return Array.from({ length: n }, (_, i) => reviewPathFor(i + 1))
}

// 担当の起動後の escalation に載せる path 用。成果物ができた段階で更新する
const produced = { analysis: false, directions: null, critique: false, critiqueTried: false, outputRound: 0, reviews: 0 }

function directionMdPathsWith(results) {
  return activeDirections.map((d, i) => ({ direction: d, mdPath: directionPath(d), succeeded: results[i] != null }))
}

function producedPaths() {
  const paths = { runDir: dir }
  if (produced.analysis) paths.analysisMdPath = analysisPath
  if (produced.directions) paths.directionMdPaths = produced.directions
  if (produced.critiqueTried) paths.critiqueMdPath = produced.critique ? critiquePath : null
  if (produced.outputRound > 0) paths.outputPath = outputPathFor(produced.outputRound)
  if (produced.reviews > 0) paths.reviewMdPaths = reviewMdPathsUpTo(produced.reviews)
  return paths
}

function failureEscalation(summary, reason) {
  return {
    status: 'escalation',
    summary,
    ...producedPaths(),
    escalation: {
      reason,
      options: [
        { title: '再実行', description: 'wf を再起動', tradeoffs: 'トークン消費増', effort: '小' },
      ],
      recommendation: 0,
      reasoning: '一時的な失敗の可能性',
    },
  }
}

const requestBlock = `
# 依頼
${request}

# 制約
${(constraints || []).map(c => `- ${c}`).join('\n') || 'なし'}

# 背景
${background || 'なし'}

# 前に「違う」と言われたイチオシ
${previous_attempts || 'なし'}
`.trim()

// ----------------------------------------------------------------------------
// 分析
// ----------------------------------------------------------------------------

async function analystAgent() {
  phase('分析')
  const prompt = `
あなたは分析担当エージェントです。

${roleSection('designer', ANALYST_ROLE_NOTE)}

${requestBlock}

# タスク
- 依頼の困りごとを分解し、手間の正体を特定する
- 仕組みを足す前に、既存の機能・設定の組み合わせで済まないかを、文書とコードを読んで確かめる。確かめた根拠は file:line か手順で書く。覆う範囲と、足りない点を分ける
- 困りごとが複数あれば、主に据えるもの 1 つを選び、残りは後回しの候補にする
- 「前に違うと言われたイチオシ」があれば、その md を Read し、却下された方向を繰り返さない

# 出力
以下パスに md 保存:
${analysisPath}

**md 構成の絶対順序 (この順で書く。判定 JSON 文末配置は禁止):**
1. \`# 分析: <依頼の要約>\`
2. \`## 総合評価\` (1〜3 行)
3. \`## 判定 JSON\` (総合評価の直下)
4. \`## 困りごとの分解\` (困りごと → 手間の正体)
5. \`## 作らない案を確かめた結果\` (確かめた文書・コードを file:line で、覆う範囲と足りない点)
6. \`## 案出しへの申し送り\`
7. \`## 後回しの候補\` (主に据えない困りごと。1 行ずつ)
8. \`## 聞きたいこと\` (precondition_failed のときだけ。ユーザへの問いと、それぞれの推奨の答え)

判定 JSON:
{
  "precondition_failed": false | true,
  "precondition_reason": "...",
  "no_build_coverage": "full" | "partial" | "none"
}

- no_build_coverage: 作らない案 (既存機能・設定の組み合わせ) が困りごとを覆う範囲。full は全部、partial は一部、none は覆わない

# 早期打ち切り
困りごとが特定できない (依頼が「いい感じにして」のように何を直したいかが分からない) ときは、案出しに進んでも意味がないので precondition_failed=true とする。分析は書き上げず、総合評価・判定 JSON・聞きたいことだけを書く。

# 制約
- 判断に迷ったら決定せず、成果物に明記
- 最終応答は「分析完了」の 1 文で良い

# StructuredOutput の呼び出し (必須)
最終応答テキストを返す前に、**必ず StructuredOutput ツール**を呼び出して判定オブジェクト (precondition_failed: bool、precondition_reason: string、no_build_coverage: full|partial|none) を返してください。md 内の判定 JSON と必ず一致させること。
`.trim()

  return svAgent(prompt, 'designer', 'analyze', { schema: ANALYST_SCHEMA, agentType: 'general-purpose' })
}

// ----------------------------------------------------------------------------
// 案出し
// ----------------------------------------------------------------------------

function directionAgent(d) {
  const outputPath = directionPath(d)
  const prompt = `
あなたは案出し担当エージェントです。

${roleSection('designer', DIRECTION_ROLE_NOTE)}

${requestBlock}

# 入力 (Read で確認)
- 分析 md: ${analysisPath}

# 方向 (この方向に集中してください)
${d}: ${DIRECTION_GUIDE[d] || '独自の方向で案を作成'}

他の方向の案は他の担当が作ります。分析 md の「作らない案を確かめた結果」が覆う範囲を踏まえ、足りない部分を狙ってください。

# 出力
以下パスに md 保存:
${outputPath}

構成:
- \`# 案: <案の名前>\`
- ## 方向
- ## 案
- ## 手間の正体への効き方
- ## 作らない案との関係
- ## 作るもの (段の見込み: 文書 / 見た目 / 試作 / 本番のどこまで要るか)
- ## リスク
- ## 判定 JSON (末尾)

判定 JSON (情報のみ):
{
  "precondition_failed": false | true,
  "precondition_reason": "..."
}

この方向では具体的な案にできない (依頼の言い換えしか書けない) ときだけ precondition_failed=true とし、案の本文は書かず理由だけを書く。

# 制約
- 判断に迷ったら決定せず、成果物に明記
- 最終応答は「案出し完了 (${d})」の 1 文で良い
`.trim()

  return svAgent(prompt, 'designer', `direction:${d}`, { schema: COMPLETION_SCHEMA })
}

// ----------------------------------------------------------------------------
// 批判
// ----------------------------------------------------------------------------

function criticAgent(succeededDirections) {
  phase('批判')
  const directionList = succeededDirections.map(d => `- ${d}: ${directionPath(d)}`).join('\n')
  const prompt = `
あなたは批判役エージェントです。

${roleSection('reviewer', CRITIC_ROLE_NOTE)}

${requestBlock}

# 入力 (すべて Read で確認)
- 分析 md (「作らない案を確かめた結果」を含む): ${analysisPath}
- 方向ごとの案 md:
${directionList}

# タスク
- 候補は、作らない案 (分析 md が確かめたもの) と、方向ごとの案。全候補を同じ枠で比べ、弱点を突く
- 推す候補を 1 つ挙げる。方向名、作らない案なら no-build、複数を組み合わせるなら combination
- どの候補も依頼の困りごとに効かないときは no_viable_candidate=true とし、理由を書く
- この wf では合否・重大度・観点チェックは使わない

# 出力
以下パスに md 保存:
${critiquePath}

**md 構成の絶対順序 (この順で書く。判定 JSON 文末配置は禁止):**
1. \`# 批判: <依頼の要約>\`
2. \`## 総合評価\` (1〜3 行)
3. \`## 判定 JSON\` (総合評価の直下)
4. \`## 候補ごとの弱点\` (作らない案を含む)
5. \`## 比較\`
6. \`## 推す候補と理由\`
7. \`## 組み合わせの提案\` (あれば)

判定 JSON:
{
  "recommended": "<方向名> | no-build | combination",
  "no_viable_candidate": false | true,
  "reason": "..."
}

# 制約
- 分析 md と案 md を Read してから評価
- 最終応答は「批判完了」の 1 文で良い

# StructuredOutput の呼び出し (必須)
最終応答テキストを返す前に、**必ず StructuredOutput ツール**を呼び出して判定オブジェクト (recommended: string、no_viable_candidate: bool、reason: string) を返してください。md 内の判定 JSON と必ず一致させること。no_viable_candidate が true のときも recommended は必ず含める (推せる候補が無ければ空文字列)。
`.trim()

  return svAgent(prompt, 'judge', 'critique', { schema: CRITIC_SCHEMA })
}

// ----------------------------------------------------------------------------
// 仕上げ・修正
// ----------------------------------------------------------------------------

const finisherContextBlock = succeededDirections => `
- 分析 md: ${analysisPath}
- 方向ごとの案 md:
${succeededDirections.map(d => `  - ${d}: ${directionPath(d)}`).join('\n')}
- 批判 md: ${critiquePath}
`.trim()

async function finisherAgent(round, succeededDirections, feedback, previousOutputPath) {
  phase(round === 1 ? '仕上げ' : '修正ループ')
  const outputPath = outputPathFor(round)
  const label = `finish-r${round}`

  // round 2 以降は全文再生成せず「前版コピー + 指摘箇所のみ Edit」の増分修正。
  // diff が指摘対応の最小範囲に収まることで、レビュー担当の focused 再レビューが機能する。
  if (round >= 2) {
    const incrementalPrompt = `
あなたは仕上げ担当エージェントです (round ${round}: レビュー指摘の増分修正)。

${roleSection('designer', FINISHER_ROLE_NOTE)}

# タスク
round ${round - 1} のイチオシ md に対するレビュー指摘 (revision_required) を、全文書き直しではなく差分修正で反映します。
再レビューは diff ベースの focused レビューで行われるため、diff を指摘対応の最小範囲に保つことが品質要件です。

# 入力 (Read で確認)
- 直前のレビュー (revision_required を含む): ${feedback}
- 直前のイチオシ md: ${previousOutputPath}

# 手順 (厳守)
1. Bash で \`cp ${previousOutputPath} ${outputPath}\` を実行する。
2. ${outputPath} に対し、revision_required の各項目が指す箇所だけを Edit で修正する。
   - 指摘対応として必要な新規小節の追加は可
   - 指摘と無関係なセクションの書き換え・再構成・整形・文言調整は禁止
3. 判定 JSON の "round" を ${round} に更新する。confident と alternatives_count は、修正後の内容に合わせる。
4. 修正内容の正しさの担保に必要な範囲で、下記の依頼・分析・案・批判を参照する。

# 参考情報 (修正判断に必要な範囲で参照)
${requestBlock}

${finisherContextBlock(succeededDirections)}

# 判定基準の仕分けの書式
${CRITERIA_FORMAT_BLOCK}

# 制約
- 判断に迷ったら決定せず、成果物に明記
- 最終応答は「イチオシ修正完了 (round=${round}, 修正箇所: <セクション名の列挙>)」の 1 文で良い

# StructuredOutput の呼び出し (必須)
最終応答テキストを返す前に、**必ず StructuredOutput ツール**を呼び出して判定オブジェクト (round: ${round}、confident: bool、alternatives_count: number) を返してください。md 内の判定 JSON と必ず一致させること。
`.trim()
    return svAgent(incrementalPrompt, 'designer', label, { schema: FINISHER_SCHEMA, agentType: 'general-purpose', mailbox: 'finish' })
  }

  const prompt = `
あなたは仕上げ担当エージェントです。

${roleSection('designer', FINISHER_ROLE_NOTE)}

${requestBlock}

# 入力 (すべて Read で確認)
${finisherContextBlock(succeededDirections)}

# タスク
- 批判 md の推す候補を軸に、イチオシ 1 つを作り込む。批判が組み合わせを提案していれば採ってよい。推す理由を添える
- 作り込むのは 1 つだけ。イチオシに自信が持てないとき (confident=false) だけ、比較の目印になる 1 行の案を最大 2 つ添える
- 後回しにした困りごとは、分析 md の後回しの候補から 1 行ずつ書く
- 判定基準を「SV が判定できる部分」と「ユーザの感覚に残る部分」に仕分ける。SV が判定できる部分を最大にし、ユーザに残すのは好み・手触り・長さやテンポなどの感覚の部分だけにする
- 判定できる時期 (今 / 時間がたってから: いつ頃) を、SV が判定できる各基準に書く。今は判定できない基準は、いつ・何を見れば判定できるかを書く
- 「前に違うと言われたイチオシ」があれば、却下された方向を繰り返さない

# 判定基準の仕分けの書式
${CRITERIA_FORMAT_BLOCK}

# 出力
以下パスに md 保存:
${outputPath}

**md 構成の絶対順序 (この順で書く。順序変更・判定 JSON 文末配置は禁止):**
1. \`# イチオシ: <案の名前>\`
2. \`## 総合評価\` (1〜3 行)
3. \`## 判定 JSON\` (総合評価の直下。下記 schema の JSON をコードブロックで貼る)
4. \`## イチオシ\`
5. \`## 推す理由\`
6. \`## 作らない案を確かめた結果\` (分析 md の要点と、採った・採らなかった理由)
7. \`## 判定基準の仕分け\` (上記の書式のとおり)
8. \`## 止まる点\` (次にどこで止まるか・止まる理由・止まったときに揃えて見せるもの)
9. \`## OK ならその先\` (次の段と、SV に任せて一気に行けるかの見通しと理由)
10. \`## 比較用の案\` (confident=false のときだけ。1 行ずつ最大 2 つ)
11. \`## 後回しにした困りごと\` (1 行ずつ)

判定 JSON:
{
  "round": ${round},
  "confident": true | false,
  "alternatives_count": 0
}

- alternatives_count: 「比較用の案」に書いた件数 (confident=true なら 0)

# 制約
- 判断に迷ったら決定せず、成果物に明記
- 最終応答は「イチオシ完成 (round=${round})」の 1 文で良い

# StructuredOutput の呼び出し (必須)
最終応答テキストを返す前に、**必ず StructuredOutput ツール**を呼び出して判定オブジェクト (round: ${round}、confident: bool、alternatives_count: number) を返してください。md 内の判定 JSON と必ず一致させること。
`.trim()

  return svAgent(prompt, 'designer', label, { schema: FINISHER_SCHEMA, agentType: 'general-purpose', mailbox: 'finish' })
}

// ----------------------------------------------------------------------------
// レビュー
// ----------------------------------------------------------------------------

// round 1 はフル監査。round 2 以降は前ラウンドとの diff を取り、指摘の解消確認に絞る
// focused 再レビュー (差分が広範・構造的なら自動でフル監査に fall back)。
async function reviewerAgent(round, succeededDirections) {
  phase('レビュー')
  const outputPath = outputPathFor(round)
  const reviewPath = reviewPathFor(round)
  const prevReviewPath = reviewPathFor(round - 1)
  const prevOutputPath = outputPathFor(round - 1)

  const fullReviewBlock = `
# チェック観点 (省略しない。該当しない観点は na + 理由)
${shapeChecksBlock()}
`.trim()

  const materialBlock = `
# 照らす資料 (Read で確認)
${requestBlock}

${finisherContextBlock(succeededDirections)}

# 判定基準の仕分けの書式 (criteria_split の基準)
${CRITERIA_FORMAT_BLOCK}
`.trim()

  const prompt = round === 1 ? `
あなたはイチオシのレビュー担当エージェントです。

${roleSection('reviewer')}

${policyReferenceBlock(svArgs.project_memory_path)}

# レビュー対象
イチオシ md: ${outputPath} (Read で確認)

${materialBlock}

${fullReviewBlock}

# 早期打ち切りシグナル (判定 JSON に必ず含める)
以下に該当すると判断した場合、修正ループでは解消不能と考えられるため即座に SV へエスカレーションする材料として明示する。
- **upstream_precondition_failed: true** — 対象 md が「意味・価値」の判定 (reviewer.md 参照) を満たさない (実質的なイチオシを含まない / Q&A 差し戻しのみ / SV が次の段に進めない)
- **structural_rethink_required: true** — 案の方向・依頼の捉え方レベルの根本見直しが必要 (feedback で修正可能な粒度を超える)

upstream_precondition_failed / structural_rethink_required のどちらかが true なら判定は pass=false かつ SV への警告として理由を明示する。

以下は件数に関するシグナル。
- **revision_count_high: true** — revision_required が ${REVISION_COUNT_HIGH_THRESHOLD} 件以上。round 1 では打ち切らず修正ループで引き受ける (round 2 以降、件数が前回以上なら打ち切りの材料になる)

# 早期打ち切り時の出力最小化 (upstream_precondition_failed / structural_rethink_required が true の場合)
- チェック観点の詳細列挙は省略し、md には以下のみを含める:
  - ## 総合評価 (pass=false + 早期打ち切り理由の要約)
  - ## 判定 JSON (総合評価の直下)
  - ## 早期打ち切り判断
- 「なぜ feedback ループで解消できないか」を簡潔に伝えることに徹する

# 出力
以下パスに md 保存:
${reviewPath}

**md 構成の絶対順序 (この順で書く。順序変更・判定 JSON 文末配置は禁止):**
1. \`# タイトル\`
2. \`## 総合評価\` (pass / NG + 1〜3 行サマリ) — タイトル直下
3. \`## 判定 JSON\` (下記 schema の JSON をコードブロックで貼る) — **総合評価の直下に必ず配置。文末不可**
4. \`## 早期打ち切り判断\` (upstream_precondition_failed / structural_rethink_required / revision_count_high 該当時のみ)
5. \`## チェック観点\`
6. \`## 追加所見\` (suggestion)
7. \`## 修正指示\` (blocker / must_fix)

判定 JSON schema (上記 3. で貼る内容):
{
  "pass": true|false,
  "review_mode": "full",
  "upstream_precondition_failed": bool,
  "upstream_precondition_reason": "...",
  "structural_rethink_required": bool,
  "structural_rethink_reason": "...",
  "revision_count_high": bool,
  "checks": {"<観点キー>": {"status": "ok|issue|na", "detail": "..."}},
  "revision_required": [{"severity": "blocker|must_fix", "location": "...", "instruction": "..."}],
  "additional_findings": [{"location": "...", "detail": "..."}]
}

${SEVERITY_RULE}
${FINDINGS_PLACEMENT_RULE}

# 制約
- イチオシ md を Read で確認してから判定
- 最終応答は「レビュー完了 (pass=<bool>)」の 1 文で良い

# StructuredOutput の呼び出し (必須)
最終応答テキストを返す前に、**必ず StructuredOutput ツール**を呼び出して schema に従った判定オブジェクトを返してください。required フィールド (pass / upstream_precondition_failed / structural_rethink_required / revision_count_high / revision_required) は必ず含めること。md への判定 JSON は StructuredOutput の内容と必ず一致させること。
`.trim() : `
あなたはイチオシのレビュー担当エージェントです (round ${round} の focused 再レビュー)。

${roleSection('reviewer')}

${policyReferenceBlock(svArgs.project_memory_path)}

# 背景
round ${round - 1} のレビュー指摘を仕上げ担当が修正しました。全文フル監査ではなく focused 再レビューを行います。
目的は「指摘が解消されたか」と「その修正が新たな問題を生んでいないか」の確認です。

# 入力 (すべて Read で確認)
- 前回レビュー (指摘一覧): ${prevReviewPath}
- 前回イチオシ md: ${prevOutputPath}
- 今回イチオシ md: ${outputPath}

# 手順
1. Bash で \`diff ${prevOutputPath} ${outputPath}\` を実行し変更差分を把握する。
2. 前回レビューの revision_required 各項目が今回解消されたか検証する (解消/未解消 + 根拠)。
3. 差分が「指摘項目への対応 + その直接の波及範囲」に収まり機械的・局所的か判定する。
   前回 revision_required が明示的に要求している新規小節の追加は「局所」として扱う。
   それ以外の新規セクション追加・イチオシの方向の変更・指摘と無関係な広範な書き換えがあれば「局所ではない」と判断する。
4. モード分岐:
   - 差分が局所的 かつ revision_required 全件が解消 → focused pass。
     diff に現れた箇所についてのみ新規問題がないか確認すればよく、変更のない箇所は前回 pass を信頼して再監査しない。
   - 差分が広範・構造的、または未解消/新規問題あり → フル監査に切替え、下記チェックを全て実施する。

--- フル監査に切り替えた場合のみ実施 ---
${materialBlock}

${fullReviewBlock}
---

# 早期打ち切りシグナル (判定 JSON に必ず含める)
Round 1 と同じ・類似の指摘が繰り返される場合、仕上げ担当が feedback ループでは対処不能な可能性が高い。以下を明示する。
- **unresolved_from_previous**: 前回の revision_required のうち、今回も未解消 or 別表現で同じ問題が再発している項目
- **designer_stuck: true** — 前回指摘の過半数 (半分以上) が未解消、または前回と本質的に同じ指摘が新たに再出現している場合 (feedback で改善できないシグナル)
- **structural_rethink_required: true** — round 1 と同じ判定基準。この round で新たに気付いた場合も true にする
- **revision_count_high: true** — revision_required が ${REVISION_COUNT_HIGH_THRESHOLD} 件以上 (wf が前回件数と比べて打ち切りを判断する)
- **upstream_precondition_failed: true** — round 1 と同じ判定基準。この round で新たに気付いた場合も true にする

upstream_precondition_failed / structural_rethink_required / designer_stuck のいずれかを true にした場合は pass=false にする。revision_count_high は打ち切りの判断材料として立てるだけで、pass と出力最小化には影響させない (打ち切るかどうかは wf が前回件数と比べて決める)。

# 早期打ち切り時の出力最小化 (upstream_precondition_failed / structural_rethink_required / designer_stuck のいずれかが true の場合)
- 指摘解消の検証詳細の列挙は省略し、md には以下のみを含める:
  - ## 総合評価 (pass=false + 早期打ち切り理由の要約)
  - ## 判定 JSON (総合評価の直下)
  - ## 早期打ち切り判断
- 「なぜ feedback ループを続けても解消しないか」を簡潔に伝えることに徹する

# 出力
以下パスに md 保存:
${reviewPath}

**md 構成の絶対順序 (この順で書く。順序変更・判定 JSON 文末配置は禁止):**
1. \`# タイトル\`
2. \`## 総合評価\` (pass / NG + レビューモード (focused / full) + 1〜3 行サマリ) — タイトル直下
3. \`## 判定 JSON\` (下記 schema の JSON をコードブロックで貼る) — **総合評価の直下に必ず配置。文末不可**
4. \`## 早期打ち切り判断\` (upstream_precondition_failed / designer_stuck / structural_rethink_required / revision_count_high 該当時のみ)
5. \`## 指摘解消の検証\` (revision_required 各項目)
6. \`## 追加所見\` (suggestion)
7. \`## 修正指示\` (blocker / must_fix)

判定 JSON schema (上記 3. で貼る内容):
{
  "pass": true|false,
  "review_mode": "focused" | "full",
  "upstream_precondition_failed": bool,
  "upstream_precondition_reason": "...",
  "structural_rethink_required": bool,
  "structural_rethink_reason": "...",
  "revision_count_high": bool,
  "designer_stuck": bool,
  "designer_stuck_reason": "...",
  "revision_items_resolved": [{"item": "...", "resolved": true|false, "evidence": "..."}],
  "unresolved_from_previous": [{"item": "...", "reason": "..."}],
  "checks": {"<観点キー>": {"status": "ok|issue|na", "detail": "..."}},
  "revision_required": [{"severity": "blocker|must_fix", "location": "...", "instruction": "..."}],
  "additional_findings": [{"location": "...", "detail": "..."}]
}

${SEVERITY_RULE}
${FINDINGS_PLACEMENT_RULE}

# 制約
- diff と 3 ファイルを Read してから判定
- focused でも「変更が離れた箇所に副作用を及ぼしていないか」は diff 全体を見て確認する (diff に現れない箇所は前回 pass を信頼)
- 最終応答は「レビュー完了 (pass=<bool>, mode=<focused|full>)」の 1 文で良い

# StructuredOutput の呼び出し (必須)
最終応答テキストを返す前に、**必ず StructuredOutput ツール**を呼び出して schema に従った判定オブジェクトを返してください。required フィールド (pass / upstream_precondition_failed / structural_rethink_required / revision_count_high / designer_stuck / revision_required) は必ず含めること。md への判定 JSON は StructuredOutput の内容と必ず一致させること。
`.trim()

  const schema = round === 1 ? REVIEWER_R1_SCHEMA : REVIEWER_R2_SCHEMA
  return svAgent(prompt, 'reviewer', `review-r${round}`, { schema, agentType: 'general-purpose', mailbox: 'review' })
}

// ----------------------------------------------------------------------------
// 打ち切りの判定
// ----------------------------------------------------------------------------

function earlyExitFromReview(reviewOutput, roundNum, prevRevisionCount) {
  const withReason = (base, detail) => detail ? `${base}: ${detail}` : base
  if (reviewOutput.upstream_precondition_failed === true) return { kind: 'upstream_failed', reason: withReason('イチオシ md に具体的な案が含まれていない (差し戻し・確認要求のみ)。分析からのやり直しが必要', reviewOutput.upstream_precondition_reason) }
  if (reviewOutput.structural_rethink_required === true) return { kind: 'structural', reason: withReason('案の方向・依頼の捉え方の根本見直しが必要と判定されました', reviewOutput.structural_rethink_reason) }
  // 件数だけを根拠に上流へ差し戻さない。初回の指摘が多いのは修正ループが引き受ける状態であり、
  // 上流の質を疑う根拠になるのは修正を経ても件数が減らないこと。
  const revisionCount = (reviewOutput.revision_required || []).length
  if (reviewOutput.revision_count_high === true && roundNum >= 2 && prevRevisionCount != null && revisionCount >= prevRevisionCount) {
    return { kind: 'revision_high', reason: `revision_required が ${REVISION_COUNT_HIGH_THRESHOLD} 件以上で、前回 ${prevRevisionCount} 件から今回 ${revisionCount} 件と減っていない。分析か聞き取りの質に問題がある可能性が高い` }
  }
  if (reviewOutput.designer_stuck === true && roundNum >= 2) return { kind: 'stuck', reason: withReason('前回指摘の過半数が未解消。仕上げ担当が feedback ループでは対処不能と判定', reviewOutput.designer_stuck_reason) }
  return null
}

function earlyExitEscalation(kind, reason, roundNum) {
  const optionsByKind = {
    upstream_failed: [
      { title: '聞き取りを足して再起動', description: 'ユーザへの聞き取りを background に足して wf を再起動', tradeoffs: 'ユーザ再対話', effort: '中' },
      { title: '調査からやり直し', description: 'sv-investigate で状況を調べてから再起動', tradeoffs: '時間増', effort: '中' },
    ],
    structural: [
      { title: '方向を変えて再起動', description: 'directions を選び直して再起動', tradeoffs: '別リスク', effort: '中' },
      { title: '聞き取りを足して再起動', description: 'ユーザへの聞き取りを background に足して wf を再起動', tradeoffs: 'ユーザ再対話', effort: '中' },
    ],
    revision_high: [
      { title: '聞き取りを足して再起動', description: '依頼の捉え方が曖昧でないか、ユーザに確かめてから再起動', tradeoffs: 'ユーザ再対話', effort: '中' },
      { title: '調査からやり直し', description: '前提情報が不足の可能性、sv-investigate に戻る', tradeoffs: '時間増', effort: '中' },
    ],
    stuck: [
      { title: '聞き取りを足して再起動', description: '依頼の捉え方を確かめてから再起動', tradeoffs: 'ユーザ再対話', effort: '中' },
      { title: '方向を変えて再起動', description: 'directions を選び直して再起動', tradeoffs: '別リスク', effort: '中' },
      { title: '現状で受け入れ', description: '最終ラウンドの案を採用', tradeoffs: '品質基準未達', effort: '小' },
    ],
  }
  return {
    status: 'escalation',
    summary: `Round ${roundNum} で早期打ち切り: ${reason}`,
    ...producedPaths(),
    escalation: {
      reason,
      options: optionsByKind[kind] || [],
      recommendation: 0,
      reasoning: '手戻り工数が大きい場合、feedback ループを繰り返すより上流に戻るのが効率的',
    },
  }
}

// ----------------------------------------------------------------------------
// 処理の流れ
// ----------------------------------------------------------------------------

const analysis = await analystAgent()
if (analysis == null) {
  return failureEscalation('分析担当の実行失敗', '分析担当エージェントが null を返した')
}
produced.analysis = true

if (analysis.precondition_failed === true) {
  return {
    status: 'escalation',
    summary: '困りごとが特定できず分析を打ち切り',
    ...producedPaths(),
    escalation: {
      reason: `分析担当が困りごとを特定できないと判定: ${analysis.precondition_reason || '(理由未記載)'}`,
      options: [
        { title: '聞き取って再起動', description: '分析 md の「聞きたいこと」をユーザに聞き、答えを background に足して wf を再起動', tradeoffs: 'ユーザ再対話', effort: '中' },
        { title: '調査からやり直し', description: 'sv-investigate で状況を調べてから再起動', tradeoffs: '時間増', effort: '中' },
      ],
      recommendation: 0,
      reasoning: '困りごとが特定できないまま案を作っても、ユーザに戻せるイチオシにならない',
    },
  }
}

phase('案出し')
const directionResults = await parallel(activeDirections.map(d => () => directionAgent(d)))
const succeededDirections = activeDirections.filter((_, i) => directionResults[i] != null)
produced.directions = directionMdPathsWith(directionResults)

if (succeededDirections.length < activeDirections.length / 2) {
  const failedDirections = activeDirections.filter((_, i) => directionResults[i] == null)
  return {
    status: 'escalation',
    summary: `${failedDirections.length}/${activeDirections.length} 方向の案出し失敗 (失敗: ${failedDirections.join(', ')})`,
    ...producedPaths(),
    escalation: {
      reason: '案出しの過半数が失敗',
      options: [
        { title: '再実行', description: 'wf を再起動', tradeoffs: 'トークン消費増', effort: '中' },
        { title: 'directions 再選定', description: 'より具体的な方向で再指定', tradeoffs: 'ユーザとの追加対話', effort: '小' },
      ],
      recommendation: 1,
      reasoning: '案出しの失敗は方向の抽象度不足の可能性',
    },
  }
}

const critique = await criticAgent(succeededDirections)
produced.critiqueTried = true
if (critique == null) {
  return failureEscalation('批判役の実行失敗', '批判役エージェントが null を返した')
}
produced.critique = true

if (critique.no_viable_candidate === true) {
  return {
    status: 'escalation',
    summary: '依頼の困りごとに効く候補が無い',
    ...producedPaths(),
    escalation: {
      reason: `批判役が、どの候補も困りごとに効かないと判定: ${critique.reason || '(理由未記載)'}`,
      options: [
        { title: '方向を変えて再起動', description: 'directions を選び直して wf を再起動', tradeoffs: '別リスク', effort: '中' },
        { title: '聞き取りを足して再起動', description: 'ユーザへの聞き取りを background に足して wf を再起動', tradeoffs: 'ユーザ再対話', effort: '中' },
      ],
      recommendation: 0,
      reasoning: '候補が無いままイチオシを作らず、案の出し方を変えるのが先',
    },
  }
}

let round = 1
const firstFinish = await finisherAgent(round, succeededDirections)
if (firstFinish == null) {
  return failureEscalation('イチオシ初回作成失敗', '仕上げ担当エージェントが null を返した')
}
produced.outputRound = round

let loopSucceeded = false
let prevRevisionCount = null
while (round <= MAX_REVISION_LOOP) {
  const reviewOutput = await reviewerAgent(round, succeededDirections)
  if (reviewOutput == null) {
    return failureEscalation(`Round ${round} のレビュー実行失敗`, 'レビュー担当エージェントが null を返した')
  }
  produced.reviews = round
  const earlyExit = earlyExitFromReview(reviewOutput, round, prevRevisionCount)
  if (earlyExit) {
    return earlyExitEscalation(earlyExit.kind, earlyExit.reason, round)
  }
  if (reviewOutput.pass === true) {
    loopSucceeded = true
    break
  }
  prevRevisionCount = (reviewOutput.revision_required || []).length

  if (round === MAX_REVISION_LOOP) break
  const nextRound = round + 1
  const nextFinish = await finisherAgent(nextRound, succeededDirections, reviewPathFor(round), outputPathFor(round))
  if (nextFinish == null) {
    return failureEscalation(`Round ${nextRound} の修正失敗`, '仕上げ担当エージェントが null を返した')
  }
  produced.outputRound = nextRound
  round = nextRound
}

if (!loopSucceeded) {
  return {
    status: 'escalation',
    summary: `修正ループ ${round} 回で通過せず`,
    ...producedPaths(),
    escalation: {
      reason: `修正ループ上限 (${MAX_REVISION_LOOP} 回) に達しても品質基準を満たせず`,
      options: [
        { title: '聞き取りを足して再起動', description: '依頼の捉え方をユーザと確かめ直して wf を再起動', tradeoffs: 'ユーザ再対話', effort: '中' },
        { title: '方向を変えて再起動', description: 'directions を選び直して wf を再起動', tradeoffs: '別のリスク', effort: '中' },
        { title: '現状で受け入れ', description: '最終ラウンドの案を採用', tradeoffs: '品質基準未達', effort: '小' },
      ],
      recommendation: 0,
      reasoning: `${MAX_REVISION_LOOP} 回で通過しない場合、依頼の捉え方の問題の可能性`,
    },
  }
}

// 最終ラウンドのイチオシ md をそのまま outputPath として返す。SV はこの path を Read する。
return {
  status: 'success',
  summary: `イチオシ完成 (${round} ラウンド)`,
  outputPath: outputPathFor(round),
  reviewMdPaths: reviewMdPathsUpTo(round),
  analysisMdPath: analysisPath,
  directionMdPaths: produced.directions,
  critiqueMdPath: critiquePath,
}
