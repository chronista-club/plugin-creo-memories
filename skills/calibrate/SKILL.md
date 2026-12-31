---
name: calibrate
description: Creo Memories の現役 thought 記憶（project Atlas + /agent）・現行コードベース・AGENTS.md / SKILL.md の三点を read-only で照合し、陳腐化の検出・構造昇華（Prose Last）・複数記憶からの蒸留・常駐テキスト減量を一覧化して人の GO 後に較正する。「脳を較正」「calibrate」「記憶の棚卸し」「記憶とコードのズレ確認」などで起動する。
metadata:
  version: "0.84.0"
  tags: "calibrate, curation, prose-last, audit, external-brain"
---

## ホスト共通の読み方

このディレクトリが共有定義の正本。Claude Code は `.claude-plugin`、Codex は `.codex-plugin`、Antigravity (agy) はプラグイン形式から同じ skills を読む。Grok CLI は Claude 互換形式を対象とするが実機確認待ち。
本文中のサブエージェントや MCP・ファイル操作ツール名は概念の例。利用中のホストで提供された同等のツールを発見して使う。存在しないツール・モデル・実行結果を仮定しない。

# calibrate — 記憶 × 実コード × `SKILL.md` の三点較正

Atlas（地図）と Compass（方位磁針）は時間の経過とともに現実のコードからズレる。`calibrate` は **記憶の削除ではなく現実との較正** を行う。ツール仕様と権限の正本は [creo-memories](../creo-memories/SKILL.md)、サーバー発の退役提案の扱いは [recipes.md の 8](../creo-memories/reference/recipes.md#8-退役の提案を片づける--session-の始めに人の-go-を得てから)。creo-memories に繋がっていなければ、`AGENTS.md` / `SKILL.md` と実コードの整合だけ点検し、記憶照合は未実施と伝える。

> **いつ回すか**: 並列 lane や作業ブランチでコードが動いている最中は未マージ差分との誤判定や常駐ファイル編集の衝突が起きる。エピック完了（`close_thread` 後に作業場を畳んだ時）やリリース後など、**コードが静止している暇な時** に回す。過去セッションに残った未記録の反復訂正・好みを掘る時は [mine](../mine/SKILL.md) を使う。

## 1. 対象スコープ（ノイズ分離）

| 区分 | 対象 | 扱い |
|---|---|---|
| **監査する** | カレント repo の **project Atlas** ＋ **`/agent`** ＋ **`/agent/<自分>`** の現役 `thought` 系統（`guide` / `decision` / `learning` / `spec` / `design` / `context` / `idea` / `plan` / `story`、未置換。閉じたスレッド `mark:thread-closed` は `kind: context` のまま返るため label で除外）、未決の `proposal_list`（対象 Atlas 分のみ）、repo の `AGENTS.md` / `SKILL.md` / `health` 検査、ローカル memory cache（あれば `MEMORY.md` 索引の未登録節） | 三点照合の対象。他 agent 専用 Atlas（`/agent/<他>`）は読むのは自由、書き換え提案は本人か人へ渡す |
| **退役対象にしない** | `event` 系統（`milestone` / `log` / `annotation` 等）、`lock` 中の記憶、`/Personal` | 歴史事実・保護対象は退役させない。直近の `incident` / `handoff` は **蒸留の材料** としてだけ読む |

## 2. Snapshot（多重 MCP 呼び出し防止）

read-only のサブエージェントに毎回 MCP を叩かせないよう、先に 1 回だけ一時ファイルへスナップショットを書き出す。

1. `read({ resource: 'atlas' })` で project Atlas と `/agent`・`/agent/<自分>` の ID を解決する
2. 各 Atlas の `briefing({ atlasId })`、現役 `thought`（`read({ resource: 'memory', filter: { atlasId, lineage: 'thought' }, limit: 100 })` — `limit` 既定は 10・上限 100。テキスト応答は 1 件 500 字・合計 25,000 字で黙って切れるため、`structuredContent` を読むか `filter.kind` と `filter.toDate` / `filter.fromDate`（**`created_at` 基準・両端含む、`ORDER BY created_at DESC`**）で分割して `id` で重複排除する）、直近の `incident` / `handoff`、および `proposal_list({ open: true, limit: 200 })`（全 Atlas 横断のため対象 Atlas 分だけ抽出。既定 20・上限 200）を取得する
3. 記憶 ID・kind・Atlas・`createdAt` / `updatedAt`・本文（抜粋）・進行中スレッド・未決提案・ローカル memory cache の未登録節（あれば）を 1 つの一時 Markdown ファイルへ保存する
4. **切り詰め対策**: `read` の抜粋（500 字）だけで退役・重複と断定しない。Stage 1 で候補に挙がった 500 字超の記憶は、判定前に必ず `get_memory`（または `read({ resource: 'memory', id })`）で全文を確認する

## 3. Read-only 2 段監査（`Auditor` → `Reviewer`）

同じスナップショットと現行リポジトリ（`AGENTS.md`、`.mise.toml` / `package.json` / `Cargo.toml`、`scripts/health*`、`.claude/skills/`、ローカル memory cache、実コード）を read-only で照合する。

### Stage 1: `Auditor`（記憶 × 実コード照合）

記憶が参照するファイルパス・シンボル・タスク・スキーマ・規約を実コードで裏取りし、具体的なファイル・行の根拠つきで分類する。

- **`Outdated`**: 存在しないパス・廃止されたコマンド・撤去済みツール・古いアーキテクチャを前提にしている（単一 Draft PR / 単一事故から自動生成された `guide` がマージ後も未完了記述のまま残っていないかも見る）
- **`Already Structural`**: 型・既存 lint・契約テスト・`health` 検査・サーバー側バリデーションで既に機械強制済みの散文
- **`Redundant / Contradictory`**: 新しい記憶や `AGENTS.md` / `SKILL.md` と重複または矛盾している
- **`Stale Thread / Stale Proposal`**: 完了済みなのに開いたままの `mark:thread`、出荷済み handoff 由来の陳腐化した `distill` 提案

**Early-exit**: 影響の大きい項目を含め、対応候補が 2 件以下なら Stage 2 を簡潔に済ませる（無理に改善案を捏造しない）。

### Stage 2: `Reviewer`（構造昇華・蒸留・常駐減量）

Stage 1 で退役候補にした記憶は除外し、次の 3 観点だけを提案する。

- **構造昇華 (`Prose Last`)**: `/agent` や project の `learning` / `guide` のうち、型・既存 lint・30 行以内の短い契約テスト・`health` 検査・`SKILL.md` 更新に落とせるもの。**「コード / Skill 側パッチ案 ＋ マージ後の記憶 `supersede` 案」** の組で出す（車輪の再発明になる長大な自作正規表現リンターは提案しない）
- **蒸留 (`Distillation`)**: 独立した **2 件以上** の記憶（`incident` / `handoff` / `learning`）に繰り返し現れるパターンだけを 1 本の `guide` / `decision`（`derivedFrom` 付き）として提案する。単一インシデントの言い換えを手順書にしない
- **常駐テキスト減量 (`Instruction Diet`)**: `AGENTS.md` / `SKILL.md` に残っているコード再記述・重複・参照切れ、および `health` 検査の死角になりやすいタスク定義・コメントの版ドリフト（例: `.mise.toml` / `compose.yaml` の旧 DB 版表記や廃止タスク参照）を指摘する

## 4. Human Gate（安全柵）

- `calibrate` 自体は **記憶の変更・置換・削除も、リポジトリファイルの編集も一切自動実行しない**
- 結果は番号付きの一覧表で 4 区分に分けて提示する。各行に `memory ID`（またはファイル・行）・題・実コード側の根拠・提案アクションを書く:
  - **`[A]` 記憶の退役・更新・提案整理**（`Outdated` / `Already Structural` / `Redundant` / `Stale`。スコープ外 Atlas の proposal は保留欄へ分離）
  - **`[B]` 構造昇華**（コード / `SKILL.md` 変更 ＋ マージ後の記憶 `supersede`）
  - **`[C]` 新規蒸留**（2 件以上の独立根拠 → `guide` / `decision`、`derivedFrom`）
  - **`[D]` 常駐テキスト減量・整合**（`AGENTS.md` / `SKILL.md` / タスク定義・設定の版ドリフト・重複・参照切れ）
- **人が明示的に `GO` した番号だけ** 適用する。履歴を残す操作（`supersede_memory`＝既存の置換先 ID がある場合 / `remember` の `supersedes`＝置換先を新設する場合 / `patch_memory`＝作者本人のみ / `close_thread`＝自分の unlocked KDL スレッドのみ / `proposal_reject`）を使い、一括 `forget` はしない。`lock` 中の記憶は触らず、unlock が必要なら人に頼む
