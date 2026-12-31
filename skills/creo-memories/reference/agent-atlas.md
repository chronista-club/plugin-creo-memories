# agent-atlas — `/agent` と `/agent/<自分>`

正本は creo の `/agent` atlas の charter memory (slug `agent-charter`)。ここはホスト共通の要約。

| atlas | 誰の | 何を |
|---|---|---|
| `/agent` | 全 agent 共通 | どの agent が読んでも効く横断知識 (tool の罠、handoff の作法、agent 間の運用合意) |
| `/agent/<自分>` (`/agent/claude` / `/agent/codex` / `/agent/antigravity` / `/agent/grok`) | その agent 専用 | 自分の癖と訂正、失敗した turn の post-mortem。**他 agent の atlas には書かない** (読むのは自由) |
| project atlas | project | 仕様・決定・todo・work log。agent 自身の都合は書かない |
| `/Personal` | mako | agent は書かない |

## どこに書くか (上から順に)

1. その project でしか意味が無い → project atlas
2. project に依らず、自分にだけ効く → `/agent/<自分>`
3. project に依らず、他の agent にも効く → `/agent`
4. mako 個人の情報・一回性の感想 → 書かない

迷ったら `/agent/<自分>` に書き、後で他 agent にも効くと分かったら `/agent` に移す (supersede)。

## local との関係 (D8 / D28)

**正本は creo。** ホストの local memory（Claude では `~/.claude/projects/<project>/memory/`） は写しで、役目は起動高速化と、creo に繋がらない時の可用性。
- 自分について学んだら **まず `/agent/<自分>` に remember** し、手元に置きたい記憶には label `cache:<自分>` (Claude は `cache:claude`) を付ける
- creo → local の一方向同期は `scripts/sync-local-cache.sh` で実装済み (Claude Code の SessionStart から背景で 1 時間に 1 回、上限 150 件。creo に無い local file は消さず index の別節へ。詳細: [model.md](model.md))
- creo に繋がらない間に得た訂正は local に置き、復帰したら creo へ送る

## 読む

- project atlas の「今日の脳」に加え、`/agent` と識別済みの `/agent/<自分>` が存在すれば直近の記憶・未完 todo と使い分け指針が server instructions に自動注入される（今どの `agent` として認識されているかは `get_status` で確認できる。識別は `agent_scope` によるため、個人の棚 `update_atlas({ parent_ids })` で別の親の下に整理しても機能は変わらない、spec 36）。作業に関係する過去の知見を深く引く時は `search({ query, atlasId: '<解決した /agent の ID>', includeDescendants: true })` (親 `/agent` + read できる子 = `/agent/<自分>` も一度に。他 agent の atlas も読めれば入る)

## 書く

- 誰が書いたかは `sender` (server が MCP client / 永続化 OAuth client 情報から解決した sender を付ける)。tag は要らない。`/agent/<他 agent>` へ書くと server が非ブロックの注意書きを返す
- 発見日と由来 (どの session / project で気づいたか) を本文に。古い理解は `supersedes` で置き換える
- 「次に同じ局面で助かるか」だけが基準
- **Prose Last**: 型・既存 lint・30 行以内の契約テスト・`health` 検査・該当 `SKILL.md` の修正で防げる教訓は散文で `/agent` や `/agent/<自分>` に積まず仕組みに落とす
- 既に仕組み化された教訓や陳腐化した記憶の棚卸しは [calibrate スキル](../../calibrate/SKILL.md)、過去ログからの未登録の反復訂正発掘は [mine スキル](../../mine/SKILL.md) で行い、人の GO 後に反映・`supersede` する
