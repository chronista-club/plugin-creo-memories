---
name: mine
description: Claude Code / Codex / Antigravity の過去セッション transcript から、複数セッション（>= 2）で繰り返されたユーザー訂正・禁止・暗黙の好みを bun/TypeScript 抽出器で拾い、既存の Creo 記憶・AGENTS.md / SKILL.md と照合して未登録候補だけを提示する。「過去ログを発掘」「mine」「繰り返した訂正を拾って」「好みを抽出」などで起動する。
metadata:
  version: "0.84.0"
  tags: "mine, transcripts, preferences, prose-last, external-brain"
---

## ホスト共通の読み方

このディレクトリが共有定義の正本。Claude Code は `.claude-plugin`、Codex は `.codex-plugin`、Antigravity (agy) はプラグイン形式から同じ skills を読む。Grok CLI は Claude 互換形式を対象とするが実機確認待ち。
本文中のツール名は概念の例。利用中のホストで提供された同等のツールを発見して使う。存在しないツール・モデル・実行結果を仮定しない。

# mine — 過去セッションからの反復訂正・好み発掘

その場では流れた小さな訂正や好みも、複数セッションで繰り返されていれば恒久的な改善候補になる。`mine` は **過去ログから未登録の反復パターンだけを掘る** 読み取り専用の分析フロー。保存の判断基準は [creo-memories](../creo-memories/SKILL.md)（特に [新しい記録を保存する前に](../creo-memories/SKILL.md#新しい記録を保存する前に)）、記憶の配置は [agent-atlas.md](../creo-memories/reference/agent-atlas.md)、保存済み記憶の較正は [calibrate](../calibrate/SKILL.md)。creo-memories に繋がっていなければ、`AGENTS.md` / `SKILL.md` とだけ照合し、記憶照合は未実施と伝える。

> **いつ回すか**: エピック完了後やリリース後、または人から明示的に呼ばれた時に回す（毎ターンの自動実行はしない）。

## 1. Transcript 抽出（`bun` / TypeScript、read-only）

プラグインルートの `scripts/mine-transcripts.ts`（外部依存なし・Python 不要）を実行し、生ログではなく整形済み抜粋を一時ファイルへ書き出す。

- **プロジェクト限定**（`.vp/lanes/*` や `*-wt/*` worktree は自動でベース repo へ正規化）:
  `bun <plugin-root>/scripts/mine-transcripts.ts --project <repo> --since 30d --limit 40 --out <tmpfile>`
- **全プロジェクト横断**（`/agent` / `/agent/<自分>` 向けの共通癖を探す時）:
  `bun <plugin-root>/scripts/mine-transcripts.ts --all-projects --since 30d --limit 40 --out <tmpfile>`
- 必要に応じて `--hosts claude,codex,antigravity`、`--signals-only`、`--format json`、`--since 14d` を使う（サブエージェント・`codex exec`・定型 XML・既知トークン形式は既定で除外・伏せ字化される）。
- `bun` が使えない環境では、アドホックな Python スクリプトで代替せずその旨を伝える。

## 2. 既存の外部脳・常駐ルールとの照合

1. `read({ resource: 'atlas' })` で project Atlas・`/agent`・`/agent/<自分>` の ID を解決する
2. 各 Atlas の `briefing({ atlasId })` と現役 `thought` 記憶（`read({ resource: 'memory', filter: { atlasId, lineage: 'thought' }, limit: 100 })` — 100 件超の Atlas では `filter.kind` と `filter.toDate` / `filter.fromDate` で分割取得し `id` で重複排除する）を取得する。500 字で切れた抜粋だけで「未登録」と断定せず、類似候補は `search` および `get_memory` で全文確認する
3. 対象 repo の `AGENTS.md` と `.claude/skills/`（および該当する `SKILL.md`）を読み、既に書かれている規約・仕組みと重複しないか確かめる

## 3. 抽出基準（`>= 2` セッション反復 × `Prose Last` 振り分け）

- **反復要件**: 独立した **2 セッション以上** で同じ訂正・禁止・好み・ワークフロー摩擦が確認できた候補だけを残す。単発の作業指示・一時的な UI 調整・既存記憶や `AGENTS.md` / `SKILL.md` で既に覆われているものは落とす
- **振り分け（`Prose Last` ゲート）**:
  - **`[S]` 構造化 (`Prose Last`)**: 型・既存 lint・30 行以内の契約テスト・`health` 検査・`AGENTS.md` / `SKILL.md` パッチで機械強制できるもの。散文の記憶ではなくコード / Skill 変更案を出す
  - **`[P]` Project Atlas 記憶**: そのプロジェクト固有の `decision` / `guide` / `learning`
  - **`[G]` `/agent` または `/agent/<自分>` 記憶**: プロジェクト非依存の振る舞い・好み（全 agent 共通は `/agent`、ホスト固有の癖は `/agent/<自分>` + 必要なら `cache:<自分>`）

## 4. Human Gate（安全柵）

- `mine` 自体は **記憶の保存・更新・削除も、リポジトリファイルの編集も一切自動実行しない**
- 結果は番号付きの Markdown 表で提示し、各行に次を含める:
  - 区分（`[S]` / `[P]` / `[G]`）と候補の要約
  - 出現セッション数（日付・ホスト・session 短縮 ID）
  - 根拠となる短いユーザー発言引用（原文のまま、秘密値が残っていないか目視確認）
  - 既存の Creo 記憶・`AGENTS.md` / `SKILL.md` との重複確認結果
  - 提案アクション（変更先ファイル、または保存先 Atlas・`kind`・必要なら `supersedes`）
- 抽出の一時ファイルは提示後に残さず、履歴に残す必要のある候補だけを **人が明示的に `GO` した番号だけ** 適用する（`remember` / `remember({ supersedes })` / `supersede_memory` / `patch_memory`。一括 `forget` はしない）
