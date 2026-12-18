# 配布とホスト対応

新しい `plugin-creo-memories` が正本。旧 `claude-plugin-*` は凍結した参照元。

| ホスト | 入口 | 確認範囲 |
|---|---|---|
| Claude Code | .claude-plugin/plugin.json | 構造検証、共通テスト、hook 契約テスト |
| Codex | .codex-plugin/plugin.json | 共通 skills・command hooks、構造検証 |
| Antigravity (agy) | プラグイン形式 (SessionStart `injectSteps` / PreToolUse `decision`) | 共通 skills・hook 契約テスト (`test_hooks.py`) |
| Grok CLI | Claude 互換形式 | 実機確認待ち |

hooks がある場合はホストの hook 有効化が必要。SessionStart は JSON 入力の `cwd`（Antigravity は `cwd` または `workspacePaths[0]`）を使用し、Python 3 を必要とする。無効な入力は何も出力しない。MCP がある場合、認証・実行許可・接続はホストごとに設定する。

通常の開発・配布は `main` を基準に進める。両 manifest の version・各 `SKILL.md` の `metadata.version`・CHANGELOG を揃え、検証後に `main` と `vX.Y.Z` を公開する。ZIP は `git archive` により追跡済みプラグイン資材だけから作る。

PreToolUse の local memory reminder は `Write|write_to_file|write_file|edit_file` に反応し、Claude Code には `hookSpecificOutput`、Antigravity には `decision: "allow"` + `reason` を返す。これら以外のツール名を使うホストでは共有 skill の判断を使う。

外部 creo MCP サーバーの `plugin-contract` CI (`creo-memories/.github/workflows/ci.yml` と `apps/creo-mcp-server/src/plugin-contract.test.ts`) は `chronista-club/plugin-creo-memories` および YAML `metadata.version` へ切替済み。

## 移植版の検証（2026-09-06）

共有定義・参照先・manifest 同期のテスト、Claude plugin validator、全共有 skill の quick_validate を通過。hook の cwd と JSON 出力の回帰テストを通過。GitHub の Validate workflow で継続検証。
