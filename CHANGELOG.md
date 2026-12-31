# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.84.1] - 2026-12-31

- fix (`mine-transcripts.ts`): 初回ドライラン（30 日全プロジェクト実ログ）で見つかった 3 点を修正（Todo `mem_1CiZgFSvKJz8mYJQyVw7YX`）。
  - `redactSecrets`: Google / Gemini API キー形式（`AIza…` / `AQ.…`）を `[REDACTED_GOOGLE_KEY]` へ伏せ字化。
  - `cleanUserText`: 全角括弧の VP wire ブロック（`📨 wire（message_id=…）` 複数行）・全角コロン `📨 wire：`・`[委譲 dlg-…]` 通知・3 行以内の `root から task が届いています。`（`mcp__vantage-point__wire_recv` 案内）を人間発言から除外。
  - `finalizeSession` / `collectSessions`: `mtime` 更新で古い過去セッションが混入しないよう `updatedAt >= sinceMs` を適用し、`(host, sessionId)` で重複排除（ターン数が多いコピーを採用）。

## [0.84.0] - 2026-12-31

- skill (`mine`): 過去セッションの反復訂正・禁止・暗黙の好みを掘る `mine` スキルを新設（`creo-memories` 裁定 `mem_1CiZQkKr7YCRUUfhnRGXEm` / Todo `mem_1CiZQnoGAyoKZQ19PeEN1k`）。独立 2 セッション以上で繰り返された未登録候補だけを抽出し、`Prose Last` ゲートで `[S]` 構造化 / `[P]` Project Atlas / `[G]` `/agent`・`/agent/<自分>` へ振り分け、人の明示的な `GO` 後にのみ履歴を残す操作で反映する。
- script: 外部依存ゼロ・Python 不要の `scripts/mine-transcripts.ts`（`bun` / TypeScript）を追加。Claude Code / Codex / Antigravity の過去 transcript からサブエージェント・`codex exec`・合成通知・定型 XML・既知トークン形式を除外・伏せ字化し、`.vp/lanes/*` / `*-wt/*` をベース repo へ正規化して抽出する（`--project` / `--all-projects` / `--hosts` / `--since` / `--signals-only` / `--format markdown|json` / `--out`）。
- tests / ci: `tests/mine-transcripts.test.ts` を追加し、`.github/workflows/validate.yml` に `oven-sh/setup-bun@v2` と `bun test` を組み込み。`tests/test_distribution.py` に `mine` スキルの導線・人間 `GO` ゲート検査を追加。
- docs / cross-refs: `README.md`・`skills/creo-memories/SKILL.md`（105 行維持）・`reference/agent-atlas.md`・`skills/calibrate/SKILL.md` から `mine` スキルへ相互リンクを追加。

## [0.83.1] - 2026-12-31

- skill (`calibrate` / `thread`): `calibrate` を回す適期（並列 lane や作業ブランチが動いている最中ではなく、`close_thread` 後の作業場整理やリリース後などコードが静止している暇な時）を明記し、`thread` クローズ後に一言提案する案内を追加（自動実行はしない）。`creo-memories` 裁定 `mem_1CiZQkKr7YCRUUfhnRGXEm` 注釈 `mem_1CiZTozPn6v2K1Wq1yCA4y`。
- skill (`creo-memories`): 旧語彙「提案の門」を「提案のゲート」へ統一。

## [0.83.0] - 2026-12-31

- skill: `calibrate` スキルを新設（`creo-memories` 裁定 `mem_1CiZQkKr7YCRUUfhnRGXEm` / Todo `mem_1CiZQnDsjbgZMeCiZ1Qfjg`）。project Atlas + `/agent` + `/agent/<自分>` の現役 `thought` 記憶・実コード・`AGENTS.md` / `SKILL.md` を Snapshot → Read-only 2 段監査（`Auditor`: 陳腐化・既に仕組み化・重複/矛盾・放置スレッド/提案 / `Reviewer`: 構造昇華 `Prose Last`・2 件以上の独立根拠からの蒸留・常駐テキスト減量）で照合し、人の明示的な `GO` 後にのみ `supersede` 等の履歴を残す操作で較正する（自動更新・一括削除なし）。
- skill / agent-atlas: `skills/creo-memories/SKILL.md`（105 行、120 行予算内）と `reference/agent-atlas.md` に、恒久 `learning` / `guide` 保存前の 2 問ゲート（① 構造で防げるか / ② 別タスクでも効くか、`todo` / `handoff` / `incident` / ユーザー裁定の `decision` は止めない）を追加。
- README / tests: `calibrate` スキルを案内・Layout に追記し、リンク整合・撤去語彙排除・`supersede` と人間 `GO` ゲートの回帰テストを追加。次段の過去ログ発掘スキル `mine`（`bun` / TS 抽出器）は `mem_1CiZQnoGAyoKZQ19PeEN1k` で追跡。

## [0.82.0] - 2026-12-26

- skill / tools-map: `move_memories`（最大 100 件の一括 Atlas 移動）と `propose({ kind: "classify" })` の複数件 `targets` (chronista-club/creo-memories#1465)、および Todo 印 (`isTodo`) の独立（`remember` / `update_memory` の `isTodo`、`create_todo` の optional `kind`、chronista-club/creo-memories#1469、spec 38、live v0.144.0）を案内。**tool・引数追加のため live v0.144.0 配備後に merge**。

## [0.81.0] - 2026-12-26

- skill / tools-map / model: `generate_story` の案内を撤去し、Atlas 要約生成を `generate_compass` に一本化 (**tool 撤去のため plugin を先に merge → creo-memories 本体 PR**)。

## [0.80.0] - 2026-12-23

- skill / tools-map: `label_attach` / `label_detach` の一括処理引数 `memoryIds` (最大 100 件、`memoryId` / `atlasId` と相互排他、権限無し・不在の件は `skipped` に返却) と使用例を案内 (chronista-club/creo-memories#1438、live v0.140.0)。

## [0.79.0] - 2026-12-20

- skill / tools-map / agent-atlas: Atlas 本体（器・共有単位）と個人の棚（Atlas Shelf DAG）の分離を案内 (chronista-club/creo-memories#1396 / #1397 / #1398、spec 36、live v0.136.1)。`label_attach` / `label_detach` の `atlasId` 引数 (`root` / `root:<軸>` で棚の一層目を指定)、`update_atlas` の `parent_ids` 引数 (複数親 DAG・read 権限のみで他人の共有 Atlas も自分の親の下に配置可・`parent_id` / `path` / 共有継承は不変)、`get_atlas_tree` の `axis` 引数 (`"auto"` / `<軸>` + `uncategorized` その他)、`list_atlas` の `parentIds` / `labels` と他人 Atlas の `path` 秘匿、`includeDescendants: true` の軸非依存 DAG 走査、`/agent` と `/agent/<自分>` の `agent_scope` 識別を反映。**引数の追加なので server の live 配備後に merge する**。

## [0.78.1] - 2026-12-18

- `scripts/infer-atlas.sh`: リポジトリの `.vp.kdl` に `creo { atlas "..." }` があれば最優先で読むようにし、`.vp.kdl` と `infer-atlas.sh` の二重管理によるズレを解消。あわせて alias 表を実在 Atlas 名に合わせて修正 (`plugin-creo-memories` → `creo-memories`、`go-fast-packing` → `Go Fastpacking`、`bikeboy|bikeboy-ladyland` → `Ladyland`、`objectrecords|objectrecords-io` → `Object Records`)
- skill / reference: `SKILL.md` の提案受け入れ権限の旧記述（「受け入れは人」「判断は人」）を 0.72.0 の実態（prune と退役提案以外は agent 自律可）に統一。`agent-atlas.md` の旧記述（「自動生成は次版」）を `sync-local-cache.sh` 実装済みの実態に更新。Antigravity (agy) と `/agent/antigravity` を追記。Draw.io (`application/vnd.jgraph.mxfile`) を正規フォーマットとして `SKILL.md` と `tools-map.md` に明記 (chronista-club/creo-memories#1389、spec 31)
- docs / manifests: `README.md`、`docs/host-support.md`、両 `plugin.json` を Antigravity (agy) 対応済み・`PreToolUse` の 4 ツール対応済み・`creo-memories` 側 `plugin-contract` CI 切替済みの実態に揃え、役目を終えた `docs/companion-contract.patch` を削除

## [0.78.0] - 2026-12-15

- skill: `thread` スキルを新設。複数 PR・複数 repo のエピックを KDL スレッド (`mark:thread`) をコックピットにして回す、判断の基準と運用の骨格 (いつ立てるか / decision を分けて起ち上げる / 1 PR = 1 todo・本文は現在地・実機検収待ちは `link_external` + 検収 label + `waiting` に分ける / `close_thread` で閉じる)。API と KDL の書き方の正本は recipes 7 のままで、スキルは参照だけにする (Prose Last)。`creo-memories` の SKILL・recipes 7 から thread スキルへ案内を足した。plugin-chronista-style の codeflow 4.8.0 (PR #19) の参照先を受ける
- thread スキルは 0.77.0 (#47) のスレッド `decision` 欄と `references` 自動同期に合わせて書いた (横断の decision はスレッドの `decision` 行で指す、行の `id` で載せた記憶は server が仲間に足す)
- README: thread スキルを一覧と Layout に足し、recipes の場面数を 8 に直す (前から 7 のままだった)
- tests: Markdown の `#anchor` を GitHub の見出し slug と照合する (`test_local_references` は `#` 以降を見ていなかった)

## [0.77.0] - 2026-12-15

- skill / tools-map: `search` の同心円 4 階層検索 (`depth: "flash" | "light" | "mid" | "deep"`、既定 `mid`、`standard` 互換、0 件空振り時の `escalationHint` と `flash` 地図候補 `mapHits`) を案内 (chronista-club/creo-memories#1372 / #1373、design 64、live v0.133.0)。
- skill / recipes: KDL スレッドの `decision` 欄追加と、本文の行の `id="mem_…"` からの `references` 自動同期 (`remember` / `update_memory` / `patch_memory` / `append_memory`) を反映 (chronista-club/creo-memories#1374、live v0.133.0)。

## [0.76.0] - 2026-12-10

- tools-map: `get_memory_image` の PDF 資料ページ画像取得 (`page: N`、1 始まり) と、`get_memory` / `search` / `read` の添付・ページ画像枚数案内を反映 (chronista-club/creo-memories#1350 / #1351、spec 30)。**引数の追加なので server の live 配備後に merge する**。

## [0.75.0] - 2026-12-10

- agent-atlas: `mcp-server` 側での永続化 OAuth client からの `agent` 判別・`/agent` + `/agent/<自分>` 文脈の server instructions 自動注入・他 agent 専用 Atlas 書き込み時の非ブロック注意書き・`get_status` の `agent` 表示を反映 (chronista-club/creo-memories#1346、live は v0.131.0)。

## [0.74.0] - 2026-12-05

- tools-map: ObjectRecords data store の廃止・レーベル「OBJECT RECORDS」母艦化 (`mem_1ChiDmn5VRWr3rJjEumVhe` / `mem_1ChiEmZSLsP2xDRBsPaLr5`) に伴い、`attach_or_ref` の案内を撤去 (**tool の撤去なので plugin を先に merge し、続けて server から外す**)。

## [0.73.0] - 2026-12-02

- skill / recipes / tools-map: `create_todo` の `derivedFrom` / `references` 引数 (起票時に関係の線を同時に張る) と、記憶 1 件を対象にする MCP ツールの `id` / `memoryId` 双方向エイリアス対応を反映 (chronista-club/creo-memories#1294)。**引数の追加なので server の live 配備後に merge する**。

## [0.72.0] - 2026-11-20

- skill / model / recipes / tools-map: 提案の受け入れ (`proposal_accept`) を agent に開いた (creo-memories #1239、live は v0.117.0)。**人だけに残るのは削除候補 (prune) の受け入れと lock / unlock**。それ以外の提案は、根拠を確かめたら agent が自分で受け入れ・却下してよい。決めた agent は提案に残る (`decidedAgent`)。スレッドの終了案を採用した時は、版と終了の注釈にも残る。退役の提案の「人の GO を得てから」は変えていない。裁定は mako 2026-11-20「これいいと思う」(線は「戻せる操作は agent に任せて跡を残す。戻しにくい操作は人が通す」)

## [0.71.0] - 2026-11-20

- skill / model / tools-map: briefing (「今日の脳」) の先頭に「進行中のスレッド」(creo-memories #1238)。題・今どこの 1 行・最後の更新日が出て、7 日動いていないものに印が付く (`stale=#true`)。印の付いたスレッドは、本文を `get_memory` で読んで今の事実に書き直すか、区切りがついていれば `close_thread` で閉じる。書き直せる・閉じられるのは自分のスレッドだけ (`manage=#false` は他の人のものか lock 中)。裁定は mako 2026-11-20「その提案全面採用。」

## [0.70.0] - 2026-11-20

- skill / recipes / tools-map: スレッドを agent が閉じる・戻す `close_thread` / `reopen_thread` を案内 (creo-memories #1236、live は v0.115.0)。**既定は自律** — 区切りがついたら人に確かめるのを待たずに閉じ、その代わり跡を正確に残す (`outcome` は確かめた事実だけ、`reason` は閉じると判断した根拠)。前の本文は版に残り、`reopen_thread` で進行中に戻せる。`restore: true` で閉じる前の本文にも戻る (戻す時にだけ付けられる。閉じた後に本文を変えていない時だけ)。MCP の版は冒頭の抜き書きなので、版から本文を書き直さない。人が Web で終了案を採用して閉じる道はそのまま。裁定は mako 2026-11-20「デフォルトで自律でいこうか。」

## [0.69.1] - 2026-11-05

- `infer-atlas.sh`: creo-ui repo の Atlas の name を `creoui` から `creo-ui` に改名した (2026-11-04) のに合わせ、alias を `creoui) echo "creo-ui"` に直す。repo 名 `creo-ui` は Atlas の name と同じになったので alias は要らない。旧 dir 名 `creoui` だけ新しい名前に向ける。slug は set-once (creo-memories spec O5) なので `creoui` のまま — server は name / slug / id のどれでも引ける (REST で 3 つとも確認)。`tests/test_infer_atlas.py` を追加 (改名後の 2 経路と、表に無い repo 名の素通し)

## [0.69.0] - 2026-10-28

- skill / recipes: Web の終了案を確認してスレッドを閉じ、理由を残して同じ ID を再開する手順を追加。閉じた記録は通常検索に残し、関連 todo の状態は変えない。終了印は専用操作で管理し、別の目的を始める時は新しいスレッドから参照する。現在地の更新案の説明も現行の動作に揃える。対応 server の live 配備後に merge する。対 PR 番号は PR 本文に記載。

## [0.68.1] - 2026-10-28

- recipes / tools-map: 退役提案の直近20件の採否集計と、未決案の期限切れを案内。期限切れを人の却下に数えず、履歴と採用後の取り消しを保つ。自動適用は含めない。対応serverのlive配備後にmergeする。対PR番号はPR本文に記載。

## [0.68.0] - 2026-10-28

- skill / tools-map: 必要な時だけ `search(depth: "deep")` で本文を読み比べる「深く探す」を案内。通常検索と `read` は据え置き。失敗時の `deepSearch.applied=false`、追加の待ち時間・費用、query必須とAtlas context併用不可を説明。serverのlive配備後にmergeする。対PR番号はPR本文に記載。

## [0.67.1] - 2026-10-27

- skill / recipes: thread の本文を現在地として書き換える手順へ。経緯は注釈、前の全文は既存の版に残し、解けた待ち・済んだ作業を畳む。引き継ぎ・完了報告の前に本文を読み直す。過去の行を本文から畳んでも仲間の線は残す。新しい tool・引数・自動要約は追加しない (creo-memories design 48 / 49)

## [0.67.0] - 2026-10-24

- skill / tools-map: 検索の順位 (creo-memories design doc 51)。`search` の query 検索は `rankScore` 順 (類似度 + 系統の段 = 同じ帯なら 考え > 未完のやること > 出来事、出来事は新しいほど上、`hot_until` で少し上)、内訳は `rankReason`、`score` は類似度のまま。**完了した todo は既定で出ない** — 新しい引数 `includeCompleted` (search / read の memory filter) で戻す。**引数の追加なので server → plugin の順**: creo-memories の対 PR は chronista-club/creo-memories#1153 (v0.99.0、2026-10-24 に live に出した後に merge)
- skill / recipes: 退役の提案の作法 (recipes 8)。server が積む `duplicate` / `contradiction` (`change.retire`) の提案は session の始めに読み上げ、**人の GO があった分だけ** `proposal_accept`。段は report で agent が押せるが、押すのは人が決めてから。tool の追加・引数の変更は無い。creo-memories の対 PR は chronista-club/creo-memories#1148 (design doc 52)。server は v0.98.0 で live (flag は夜間 job の dry-run だけ on、保存時のトリガは off)。提案が積まれ始める前に作法を配っておく

## [0.66.1] - 2026-10-22

- skill: 新しい記憶・注釈・要約・引き継ぎを、根拠と意味を保って推敲する指針を追加。数値・条件・否定・確かさ・引用を保ち、実装・検証・公開を区別する。保存済みの記憶の一括更新は対象外。

## [0.66.0] - 2026-10-21

- tools-map: `diagnose` / `search_logs` を外す (`system_health` は残す)。2 つは全利用者のログ (user ID、本文の断片、例外の文面) を誰にでも返していたので、server から tool ごと消す (mako 裁定 2026-10-21、creo-memories の todo `mem_1CgE5FPUMQ8HcSEQcWmYvE`)。**tool の撤去は plugin → server の順** — server から先に消すと、plugin の main が消えた名前を案内して契約テストが落ちる。creo-memories の対 PR は chronista-club/creo-memories#1130

## [0.65.2] - 2026-10-20

- sync: curl は PATH を順に見て、Homebrew の shim の dir (`…/Homebrew/shims/…`) を飛ばした最初のものを使う。Claude Code が hook を流す env では shim の dir が `/usr/bin` より前に来ることがあり、shim の curl は「This shim is internal」で必ず失敗する。mako の環境で 2 日間 sync が止まっていた (0.65.1 の診断の直しで、初めて log に本当の理由が出た)。shim しか無い時は「curl が無い」

## [0.65.1] - 2026-10-20

deep review (team-b、2026-10-20) の 🔴 7 件。creo-memories の todo `mem_1CgCGNYiSYbiFW2NyTJRc9`。

- hooks: handoff の促しを **SessionStart の `compact`** に移し、`PreCompact` と `Stop` を外す。PreCompact の stdout は debug log、Stop の `systemMessage` は人にだけ見え、どちらも agent に届いていなかった (Claude Code の hooks の文書)。compaction の後に、要約を材料に handoff を書く。SKILL.md / recipes 2 / README の「hook が思い出させる」を事実に
- hooks: 「今日の脳」は既定の atlas の分で project の分ではない。session-start の「届いていれば検索は不要」を「project の続きは `briefing({ atlasId })` と `read({ resource: 'todo' })`」に (SKILL.md / recipes 1 も)
- recipes 1: 直前の handoff は `read({ resource: 'memory', filter: { kind: 'handoff', atlasId }, limit: 3 })` (新しい順)。`search({ query: 'handoff' })` は意味の近い順で、新しい handoff が出てこなかった
- recipes 5 / tools-map: `complete_with_context` の `url` は `service` と一緒の時だけ残る (`service` が無いと server が黙って捨てる)
- sync: 写し先を本体の checkout の project dir に (Claude Code は worktree / VP lane / subdir の session でも本体の memory を読む。lane では誰も読まない dir に写していた)。git の common dir から出す。hook の env に残った `GIT_*` や `CDPATH` には引きずられない
- sync: 繋がらない (curl の失敗。brew の shim など) / HTTP の失敗 (401 / 502) を「label cache:claude が無い」と言わない。どの curl が何と言ったか (curl の stderr。失敗でも stdout の最後に `-w` の `000` が来るので混ぜない)、status を出す。背景の同期の log を上書きせず足していく
- sync: shasum が無いと本文の比較が空どうしで「同じ」になり、local の本文を退避せずに上書きしていた。cmp で比べ、両方の本文が読めて「同じ」と言えた時だけ退避しない
- tests: `.sh` の変数の直後に全角の文字を置かない (macOS の `/bin/bash` 3.2 は `$rc、` のバイトを変数名の続きとして読み、`set -u` で止まる) を静的に見る
- README: tool の数 (75) を外す (契約テストが server と過不足なしを見ている。数は書くと腐る)

## [0.65.0] - 2026-10-20

- tools-map: `forget_version` を足す (記憶の版を 1 つ消す。作者だけ、lock 中は不可、`confirm: true`。本文から消した秘密が版に残った時に)。creo-memories #1121 と対。**tool の追加は server → live deploy → plugin の順** (mako 裁定 2026-10-20、server は v0.94.0 で live)。この PR の merge 後に server の `AWAITING_PLUGIN` から外す

## [0.64.1] - 2026-10-20

- tools-map / recipes: 記憶の版。`append_memory` / `patch_memory` / `update_memory` の本文の書き換えは前の本文を版に残し、`note` で理由を一言添えられる。`get_memory` の `expand` に `versions` (鮮度を読む時に)。recipes 7 の「欄を進める」に `note`。creo-memories #1120 と対 (**引数の追加なので server → plugin の順**)

## [0.64.0] - 2026-10-20

- tools-map: `update_memory` の `kind` (直接変えてよい、null で未整理に戻す。mako 裁定 2026-10-19) と `displayName` (題、作者だけ)、`update_todo` の `priority` / `dueAt` を null で外す、`update_todo` の `status` の語彙 (`pending` / `in_progress` / `completed`)。creo-memories #1117 と対 (**引数の追加なので server → plugin の順**)
- tools-map: `unsupersede` を足す (間違えて付けた置き換えの印を外す)。creo-memories #1118 と対 (**tool の追加なので plugin → server の順**)
- 文言を事実に揃える (棚卸し 2026-10-19): archive の書き口はまだ無い (forget の代わりは supersede)、`label_merge` / `decay` の提案は受け入れても記録だけ (適用まで進むのは `classify` と `label_create`)、`label_attach` の `labelIds` は名前でも、todo でない記憶への priority は `update_todo` では ValidationError

## [0.63.0] - 2026-10-19

- tools-map: `relate` / `unrelate` を足す (記憶どうしの線を後から張る / 外す。`references` / `extends` / `derived_from`)。recipes 7 の「仲間を足す・外すは supersedes で新しい版を作る」を `relate` / `unrelate` に書き換え (スレッドの id が変わらなくなる)。recipes 4 に「書いた後に気づいたら relate」。creo-memories の PR (tool の追加なので **plugin → server の順**。server の PR 番号は merge 時に本文へ) と対

## [0.62.10] - 2026-10-19

- recipes: 7「スレッドを編む」を足す。スレッド = `kind: 'context'` + label `mark:thread`、本文は KDL の `thread "<題>" { now / waiting / remaining / note }` (値は自由文、行に `id="mem_…"`)、仲間は `references`。仲間を後から足す・外すのは今は `supersedes` で新しい版を作る。SKILL.md の「書く」から 1 行で指す。creo-memories #1111 (`/threads`) / #1112 (KDL のスレッドを欄で描く) と対 (使い方の追加なので server → plugin の順。server は v0.90.0)

## [0.62.9] - 2026-10-09

- tools-map: 本文の型に KDL (`application/vnd.kdl`) を足す (spec 31 / spec 32 段 2)。`remember` の `contentType` に書け、`search` / `read` の item の `title` は「KDL (1.2 KB)」の形。保存時の構文の検査はまだ無い。creo-memories #1058 と対 (**引数の値の追加なので server → plugin の順**に merge)

## [0.62.8] - 2026-10-06

- tools-map: `briefing` と `get_memory` の返りが KDL になる (spec 32 段 1、KDL を Creo のプリンシパルな書式に)。本文は raw の複数行文字列 `#"""…"""#` の中がそのまま。今までの JSON は `format: 'json'` で取れる。他の tool は JSON のまま (server の env で tool ごとに徐々に移す)。creo-memories 側の PR と対 (**引数の追加なので server → plugin の順**に merge)

## [0.62.7] - 2026-10-06

- tools-map: 本文の型の旧名 (`markdown` 等) の記述を外す。server の公開 schema も MIME だけになった (旧名は server の中でだけ受ける。spec 31)。creo-memories #1037 と対 (値の絞りで key は変わらないので順序は問わない)

## [0.62.6] - 2026-10-06

- tools-map: 本文の型を MIME で書く (spec 31)。`remember` の `contentType` は既定 `text/markdown`、ほかに `text/plain` / `text/html` / `application/json` / `application/yaml` / `text/csv` (旧名も受けるが正規名で書く)。`search` / `read` の filter に `contentType`、構造化データの item の `title`。creo-memories 側の PR と対 (**引数の追加なので server → plugin の順**に merge)

## [0.62.5] - 2026-10-04

- tools-map: `update_atlas` の `compass_guide_enabled` / `story_guide_enabled` (コンパス / ストーリーの書き方を、指定は残したまま有効 / 無効にする、spec 29 REQ-GUIDE-006) を書く。creo-memories 側の PR と対 (**引数の追加なので server → plugin の順**に merge)

## [0.62.4] - 2026-10-03

- 注釈・返信・remember(annotates) の Atlas 継承、明示 atlasId の優先、通常 remember の Personal fallback 警告を記載。対応する server 修正の展開後に有効。

## [0.62.3] - 2026-10-03

- tools-map: `generate_story` / `generate_compass` の `locale` (書く言語、省略時 en) と、`update_atlas` の `compass_guide_id` / `story_guide_id` (Atlas ごとのコンパス / ストーリーの書き方、spec 29) を書く。呼び名を「羅針盤」から「コンパス」に。creo-memories 側の MCP の PR と対 (**引数の追加なので server → plugin の順**に merge)

## [0.62.2] - 2026-10-01

- tools-map: `read` の memory の一覧は既定で置き換えられた記憶・仕舞った記憶を隠すこと、全件を数える / 消す時は filter に `includeSuperseded: true` と `includeArchived: true` を付けること、`delete_atlas` は記憶が残っていると拒否すること (隠れた記憶も数える) を書く。creo-memories 側で `read` の filter に `includeSuperseded` を足した PR と対 (**引数の追加なので server → plugin の順**に merge)。2026-09-27、Atlas を空にする作業で read の一覧が 61 件中 54 件しか返さなかった

## [0.62.1] - 2026-10-01

- sync: MEMORY.md の索引の 1 行を `- <name>.md — <題>` にし、題を 40 字 (codepoint) で切って `…` を付ける。markdown のリンク `[name](name.md)` は名前を 2 回書いて 1 行の約半分 (平均 64 バイト) を食っていた (40 字 × 150 件の見積り: 20.7KB → 16.4KB)。MEMORY.md は毎 session 読み込まれ 24.4KB の上限があり、vantage-point では 126 件で 20.9KB まで育って Claude Code の hook に圧縮を促された (手で縮めても次の sync で戻る)。全文は各 file の `description` に残る


## [0.62.0] - 2026-09-24

- tools-map: `get_memory_image` を足す。記憶に付いた画像 (iOS の赤入れ — 写真やスクショに Apple Pencil / 指で赤を入れた合成画像) を MCP の image content で返す tool (chronista-club/creo-memories 側の feat PR と対、design 45 Slice 1b)。**tool の追加なので plugin → server の順**に merge する (creo-memories の `plugin-contract.test.ts` は tool 名の集合が一致することを見るので、server を先に入れると server の PR が落ちる。plugin を先に入れると、server の PR が入るまで creo-memories の nightly の plugin-contract が赤になる)
- tools-map / README: tool の数を書くのをやめた (「75」は 0.55.0 から実際と合っておらず、contract test は名前の集合しか見ないので数のずれは誰も気づけない。一覧の正本は server の `tool-list.ts`)

## [0.61.0] - 2026-09-12

- search: `includeDescendants: true` で子 atlas も検索に含められるようになった (親 + read できる子孫。既定 false = その atlas だけ)。SKILL.md / tools-map.md / agent-atlas.md の「`atlasId` は子 atlas を含まない」を書き換え、`/agent` と `/agent/<自分>` は `search({ atlasId: '</agent の ID>', includeDescendants: true })` の一度で引ける (chronista-club/creo-memories 側の feat PR と対。server が先に merge されている前提 — 引数の追加なので server → plugin の順で CI が緑のまま)

- hooks: Stop hook と PreToolUse hook の stdout を JSON にする (`{"systemMessage": …}` / `{"hookSpecificOutput": {"hookEventName": "PreToolUse", "additionalContext": …}}`)。**Codex は Stop hook の stdout を必ず JSON として parse する**ので、平文の `echo` は毎 turn「Hook failed — hook returned invalid stop hook JSON output」になっていた (mako 2026-09-12 報告)。Claude Code では平文も JSON も同じ「user に一言出す」挙動で、文言は変えていない

## [0.60.0] - 2026-09-10

- tools-map: `update_presence` / `get_presence` を外す。creo-memories 側で presence (agent の在席・focus の共有) を機能ごと撤去した (chronista-club/creo-memories PR、live で一度も機能していなかった — 在席を保持していた WebSocket に agentId 付きで繋ぐ client が無く、応答は常に空。mako「使ってなかったならオミット、必要になった時にまた考える」)

## [0.59.0] - 2026-09-09

- tools-map: `invite_to_atlas` (email 招待) を外す。creo-memories 側で email 招待の送る側を撤去し、招待は web の招待リンク (spec 21) に一本化した (chronista-club/creo-memories PR、相手のメールアドレスで指定する形は Apple の非公開メールで成立せず、email の存在 oracle でもあった)

## [0.58.0] - 2026-09-09

- tools-map: `create_shared_context` / `list_shared_contexts` / `get_shared_context` / `add_to_shared_context` / `join_shared_context` / `leave_shared_context` の 6 本を外す。creo-memories 側で shared context (一時の共有作業場) を機能ごと撤去した (chronista-club/creo-memories PR、live で 1 件しか使われておらず web からも到達できなかった)

## [0.57.3] - 2026-09-08

- `sync-local-cache.sh`: creo が「atlas が無い」(400) を返す atlas はその分を 0 件として写す (失敗にしない)。creo-memories 2026-09-08 から未解決の atlas は読みでもエラーになるため、repo 名から推定した atlas が無い repo で毎時間「取得に失敗 (前回の写しを残す)」にならないように
- model.md: atlas を指す引数は id / slug / 表示名、解決できなければ「atlas が無い」

## [0.57.2] - 2026-09-07

- SKILL §E / model.md: `tags` 引数は無い (spec 25 D11、creo-memories 側で MCP / REST から撤去)。旧 tag の語彙は label に写した分だけ `labelIds` で引ける、本文に語があれば `search({ query })` で当たる

## [0.57.1] - 2026-09-07

- `infer-atlas.sh`: 表に無い repo でも repo 名をそのまま atlas の手がかりとして出す (atlas が実在するかは server が解決。旧は許可表に無いと何も出さず、creo-elb のように repo と同名の atlas を作っても sync が拾わなかった)
- `sync-local-cache.sh`: creo 由来でない同名の local file は**本文が違う時だけ** `.local-only.md` に退避する (backfill 直後の元 file は同じ本文なので上書きで失うものが無い。旧は必ず退避して index の「local にしか無い」に同じ本文が並んだ)

## [0.57.0] - 2026-09-07

### Added — creo → local memory の写し (spec 25 D8 / D28、F-2)
- `scripts/sync-local-cache.sh`: この repo の atlas と `/agent/claude` `/agent` のうち label **`cache:claude`** が付いた記憶を `~/.claude/projects/<p>/memory/` に 1 記憶 = 1 file で写し、MEMORY.md (index) を作り直す。Claude Code の SessionStart から背景で (1 時間に 1 回、`CREO_SYNC_FORCE=1` で即時)。上限 `CREO_CACHE_MAX` (既定 150、更新日の新しい順)。creo に無い local file は消さず index の別節に並べる。認証は `~/.config/creo-memories/api-key` (chmod 600) → env `CREO_API_KEY` → 無ければ skip。file 名は 1 つの規則 (`derive_name`) で、共有 atlas の metadata を経路に使わない
- SKILL §C / model.md: 手元に置きたい記憶は remember + label `cache:<自分>` (Claude は `cache:claude`)。local に直接書かない
- `infer-atlas.sh`: alias を実在の atlas に (creo-ui → creoui、club-unison → unison、bikeboy → bikeboy-ladyland、chronista-hub は同名、`bokeboy` の誤字)
- 初回の backfill (local → creo、1 回もの) と REST の `atlasId` 解決 + write gate は creo-memories 側 (#863)。内容は claude-plugin-creo-memories#27 (review 3 巡 PASS) と同じ

## [0.56.1] - 2026-09-07

- MCP URL をサービス案内の `/` から実際の `/mcp` に修正。Codex の接続・OAuth メタデータ解決の失敗を解消する。
- 接続先の回帰テストを追加。

## [0.56.0] - 2026-09-06

- 新しい plugin-creo-memories リポジトリを正本とし、Claude Code / Codex の共有 skills と配布定義を追加。
- ホスト固有の前提を明記し、検証・CI・安定配布経路を整備。

## [0.55.0] - 2026-09-06

### Changed — 賢いモデルのための全面書き直し (spec 25 の世界に)
- **8,063 行 → 約 600 行**。plugin が渡すのは「事実 (creo の世界の形) と目的と判断の基準」だけ。機械的な規則 (lock / 行為者 / 提案の門 / 種類の列挙 / label の上限) は server が守るので「必ず」「mandate」を全部落とした
- **label は agent も作れる** (spec 25 D19 の改訂、2026-09-06): 文法 `family:leaf[:leaf]` (`:` 構造 / `-` 連結 / `/` は atlas 専用 / 大小無視) だけ決め、語彙は自由。`label_list` を先に見る、増えた分は減衰と統合の提案で手入れ。文法は規約 (server は長さと plan の上限だけ見る)。family の例は repo / priority / size / phase / mark / area
- SKILL.md を A 目的 / B 世界の形 / C 判断の基準 / D 他者と / E 罠 の 5 節 (≤ 120 行) に。reference は `model.md` (spec 25 の要約) / `tools-map.md` (意図 → tool、75 tool、creo の CI が検証) / `recipes.md` (6 場面) / `agent-atlas.md` の 4 本
- 2-layer「Layer 1 = Local Canon」を spec 25 D8 / D28 の言葉に: **正本は creo、local は写し** (creo → local の生成は次版)
- hooks を 4 つに: SessionStart (atlas の手がかり、server は cwd を知らない) / **PreCompact (新、context が縮む前に handoff を促す)** / Stop (1 行) / PreToolUse(Write memory/*.md) (D8 の言葉に)
- `infer-atlas.sh` を git remote 基準に (旧 branch 規則を撤去)、表は slug と repo 名が違うものだけ
- creo-memories 側に contract test (`plugin-contract.test.ts`、CI job `plugin-contract`): tool 名の集合 / 引数名 / 撤去済み語彙 / hooks / version を検証。対の PR: chronista-club/creo-memories#862

### Removed
- `api-redesign.md` / `api-redesign-rfc.md` (creo の `docs/design/archive/` へ history として移動)、improvement-loop (reference 7 本 + command + scripts 4 本 + invocation-stats)、scenes 4 本、cookbooks 9 本、templates 8 本、workflows / anti-patterns / decision-tree / mcp-tools / setup、UserPromptSubmit (keyword regex) と PostToolUse (invocation.log) の hook、`.DS_Store`
- 現存しない tool 24 種の案内 (`concept_*` ×8、`team_*` ×4、`share_atlas` 系 3、`subscribe_memories` 系 4、`add_tag` / `remove_tag` / `rename_tag`、RFC の仮想名)、旧引数名 (annotate の `memoryId` / `kind`、create_todo の `title`、record_work_log の `type`、link_external / complete_with_context の camelCase、search の `filter:{…}`)、序破離 / concept / category / stage の語彙、Linear の pair mandate

## [0.54.1] - 2026-09-03

### Fixed
- **SessionStart hook が plugin 実体を見つけられない不整合**: hook 内の
  `find … -name "claude-plugin-creo-memories*"` は plugin cache のディレクトリ名
  (`creo-memories`、marketplace.json の `name` 由来であって repo 名ではない) と一致せず
  **構造的に必ず空振り**し、常に fallback の `$HOME/repos/claude-plugin-creo-memories` が
  使われていた。repo を clone していない環境では `scripts/infer-atlas.sh` に到達できず、
  `|| echo ""` に吸われて Atlas 推論が無言で無効化される。`${CLAUDE_PLUGIN_ROOT}` 参照に変更し、
  インラインの `sh -c` を `hooks/session-start.sh` に切り出した
  (chronista-style / vantage-point と同じ形)。出力は変更前と byte 単位で一致することを確認済み。

## [0.54.0] - 2026-09-03

### Added
- **Agent Atlas の案内**: SessionStart hook に `/agent` (全 agent 共通) と `/agent/claude` (Claude 専用) の
  使い分けを 1 行出すようにした。project の記憶は project atlas、自分の癖・修正点は `/agent/claude`、
  他 agent にも効く知識は `/agent` (tag `agent:claude`)。`atlasId` 指定の search は子 atlas を含まない注意つき。
  規約の SSOT は `/agent` atlas の charter memory (slug `agent-charter`)、要約を
  `skills/creo-memories/reference/agent-atlas.md` に置き、SKILL.md / decision-tree.md の Decision Tree に Q2.5 を追加

### Changed
- **ロックステップ方針の撤回**: `0.53.0` でプロダクト (`chronista-club/creo-memories`) に版数を揃えたが、
  plugin 側の変更とプロダクトのリリースは周期が異なり、揃え続けると plugin 単独の変更を出せない
  (プロダクトは既に `0.55.0`)。今後 plugin は自身の変更内容に応じて独立に bump する。

### Fixed
- **SKILL.md frontmatter の version drift**: `0.35.0` → `0.54.0`。`0.53.0` で `plugin.json` だけを bump し
  `skills/creo-memories/SKILL.md` が取り残されていた (`0.34.2` で解消した drift の再発)。

## [0.53.0] - 2026-09-01

### Changed
- **ロックステップ復帰**: プロダクト (`chronista-club/creo-memories`) の `0.53.0` に版数を揃えた。
  `0.35.0` (2026-05-15) 以降 bump が止まり、プロダクトだけが進んでいたため 18 マイナー分の
  ズレが生じていた。`0.36.0`〜`0.52.0` は欠番。
- SKILL.md / RFC の tool 名・tool 数を現行実装 (72 tool) に同期 (#20)
- B-2 slug/display_name resolver を SKILL.md に反映 (#21)

### Fixed
- `0.35.0` 以降 `skills/` の中身が更新されていた (#20 / #21 で 5 ファイル 49 行) にもかかわらず
  `plugin.json` の version が据え置かれていた問題を解消。marketplace 側は version を持たず
  (chronista-plugins #10)、配布される版数は本 repo の `plugin.json` がそのまま使われるため、
  version を据え置くと「新しい版が出た」シグナルがどこにも立たない。

## [0.35.0] - 2026-05-14

### Added
- **atomic tag CRUD primitives**: 単独 tag を原子的に追加/削除/rename する 3 新 MCP tool ([CREO-174](https://linear.app/chronista/issue/CREO-174))
  - `add_tag(id, tag)` — 既存 tag なら no-op (idempotent)
  - `remove_tag(id, tag)` — 不在 tag なら no-op (idempotent)
  - `rename_tag(id, oldTag, newTag)` — oldTag 不在は `ValidationError` throw
  - dual storage 同時更新 (`tags` top-level + `metadata.tags` nested、 SurrealQL `array::distinct`/`array::complement`)
  - chain 伸長しない (in-place、 atomic tag CRUD は非意味的変更扱い)
  - concept service 連携 (classify / declassify を非 blocking で並走)
- HTTP endpoint も同型で追加: `POST/DELETE/PATCH /api/memories/:id/tags`
- 既存 `update_memory({tags: [...]})` (全置換) との **後方互換維持**、 並走で expose

### Documentation
- `mcp-tools.md`: 3 新 tool を articulate + `update_memory` の tag 操作節に使い分けガイド追記

## [0.34.2] - 2026-05-02

### Fixed
- `session-snapshot.md` cookbook の `search` 例が query 必須を明示していなかった (Phase 4 Confirm / Resume / List)。 dogfood で 0 件返却を観測 → `get_memory({id})` を主路線に変更 + query 必須を WARNING で明示
- SKILL.md frontmatter version drift (0.34.0 → 0.34.2、 plugin.json と整合)
- CHANGELOG `[0.34.0]` の Changed entry が実際は v0.34.1 内容 → v0.34.1 entry に移動

## [0.34.1] - 2026-05-02

### Changed
- Skill tree refactor: `creo-memories/SKILL.md` → `skills/creo-memories/SKILL.md` (公式 spec 準拠)
- Spec compliance: license/homepage fields, removed legacy skills.txt

## [0.34.0] - 2026-05-02

### Added
- Internal memory link `[label](mem_xxx)` syntax (Phase 1: server expand + client delegate)
- Session snapshot cookbook + onboarding step 0
