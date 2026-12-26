# tools-map — 意図から tool へ

tool の説明文と引数は **MCP server の定義が SSOT** (`apps/creo-mcp-server/src/tool-list.ts`)。ここは「何をしたい時にどれか」の地図だけ。この表の 1 列目に出る名前の集合が server の一覧と一致することを creo-memories の CI (`plugin-contract.test.ts`) が検証する。引数は tool の説明文を読む (ここに写さない)。

## 読む — 始める前に、前提にする前に

| tool | いつ |
|---|---|
| `briefing` | 「今日の脳」(進行中のスレッド / やること / 考え / 出来事 / 提案 / lock 中)。session 開始時は同じものが instructions に自動で入る。途中で読み直す時に。返りは **KDL** (`briefing { threads { thread <id> title=… now=… updated=… idle-days=N stale=#true } todos { todo <id> … } … }`)。スレッドは題・今どこの 1 行・最後の更新日だけで、本文は `get_memory`。`stale=#true` (7 日動いていない) は今の事実に書き直すか、区切りがついていれば `close_thread`。`manage=#false` は他の人のスレッドか lock 中 (読むだけ)。値をプログラムで拾うなら `format: 'json'` |
| `search` | 過去の決定・経緯を前提にする前に。`kind` / `lineage` / `labelIds` / `sender` / `contentType` / `includeArchived` で絞れる (`contentType` は本文の型 = MIME、例 `application/json` / `application/vnd.jgraph.mxfile`)。JSON / YAML / CSV / KDL の記憶は item の `title` が「JSON (1.2 KB)」のような型と大きさ、Draw.io (`application/vnd.jgraph.mxfile`) は 1 枚目の `<diagram name>` (空なら「Draw.io (大きさ)」) で、検索はページ名と図形ラベルで引ける。`atlasId` は既定でその atlas だけ、`includeDescendants: true` で子 atlas も (自分の包含 DAG `parent_ids` と本物の親子を軸に依らず辿り、親 + read できる子孫)。**4 階層 (`depth`、design 64)**: `flash` (Embedding 無し・地図候補 `mapHits` + L1 語彙照合・既定 5 件×120 字、`useAtlasContext` 不可) / `light` (L1 = 考え + 未完 todo のみ・既定 6 件×250 字) / `mid` (既定・L0..L2 全現行記憶・既定 10 件×500 字、`standard` 互換) / `deep` (L3 = 完了・退役も既定包含 + 1-hop 関係展開 `viaRelation` + 本文 AI 順位判定・既定 10 件×800 字、query 必須・`useAtlasContext` 不可、追加数秒と費用がかかるため必要な時だけ、`deepSearch.applied=false` なら通常結果へ fallback)。0 件時は `escalationHint` で下層候補を案内。**並び (design 51)**: query がある時は `rankScore` 順 = 類似度 (`score`、そのまま) + 系統の段 (同じ帯なら 考え > 未完のやること > 出来事、出来事は新しいほど上、`hot_until` が未来なら少し上)。内訳は `rankReason`。**完了した todo は `flash` / `light` / `mid` の既定で出ない** (`mid` は `includeCompleted: true`、`deep` は既定で包含)。経緯 (出来事) を引きたい時は `lineage: "event"` / `fromDate` で絞る |
| `read` | 構造で読む (`resource: memory \| atlas \| todo`、filter は strict = 未知 key はエラー)。todo の一覧はこれ。memory の filter に `contentType` (本文の型) も使える。memory の一覧は既定で置き換えられた記憶と仕舞った記憶を隠す — Atlas の中身を全部数える / 消す時は filter に `includeSuperseded: true` と `includeArchived: true`。memory の `q` 検索は `search` と同じ並びで完了した todo を隠す (filter `includeCompleted: true` で戻す) |
| `get_memory` | id / slug で 1 件。`expand: ['labels' \| 'provenance' \| 'versions']` (`versions` = 本文を書き換えた跡。新しい順に 20 件、いつ・誰が・どの道で・一言・前の本文の冒頭。記憶がどれだけ書き直されてきたか = 鮮度を読む時に)。返りは **KDL** (`memory <id> kind=… { content #"""…"""# }`、本文は `#"""` の中がそのまま)。値をプログラムで拾うなら `format: 'json'` |
| `get_memory_image` | 記憶に付いた画像を image で見る (iOS の赤入れ = 写真・スクショに手書きで赤を入れた 1 枚、または PDF 資料の `page: N` = 1 始まりのページ画像)。赤や表・図の意味は画像を見て読む。本文は `get_memory` |
| `list_recent_memories` | 直近の N 件 |
| `get_annotations` / `get_provenance` / `get_relations` | 注釈の thread / 派生の系譜 / 関係の graph |
| `get_process` / `detect_processes` | 記憶の連鎖 (Process) を読む / 候補を見つける |
| `find_by_external` | GitHub の PR / issue から記憶を逆引き |
| `get_profile` / `project_progress` / `memory_health` | 自分の活動の分布 / atlas の進捗 / 古びた記憶の検出 |

## 書く — 次に拾う誰かのために

| tool | いつ |
|---|---|
| `remember` | 決めた / 学んだ / 壊れた / 渡す / 後で探す。`kind` を付ける (迷えば付けない = 未整理、後で提案が拾う)。`isTodo: true` を付けると `incident` や `design`・未整理のまま Todo 印を付けられる (spec 38)。`supersedes` で古い理解を置き換える。本文の型 `contentType` は MIME で書く: 既定 `text/markdown`、ほかに `text/plain` / `text/html` / `application/json` / `application/yaml` / `text/csv` / `application/vnd.kdl` (KDL) / `application/vnd.jgraph.mxfile` (Draw.io の `.drawio` XML をそのまま。保存時に `<mxfile>` と `<diagram>` を検査、題は 1 枚目のページ名、検索はページ名と図形ラベルで引ける、`append_memory` は不可)。agent が引くデータは JSON / YAML / CSV / KDL / Draw.io の型で置くと、壊れた JSON / KDL / XML は保存時に止まり、web では整形・表・コードブロックで読める |
| `annotate` / `reply_annotation` | 既存の記憶に進捗・訂正・議論を足す (`targetMemoryId`)。本文を書き換えるより先にこちら |
| `append_memory` / `patch_memory` | 本文の末尾に足す / 一部を置換 (in-place)。書き換える前の本文は版に残る (id は変わらない)。`note` に書き換えた理由を一言 (「待ちが解けた」等) 添えると、版を読む人に効く |
| `update_memory` | 属性 (atlas / ttl / `kind` / `isTodo` / `displayName` / metadata) や本文の全置換 (前の本文は版に残る。`note` で理由を一言)。`kind` は直接変えてよい (null で未整理に戻す。未整理に付けるのはいつでも通る。種類が付いていて完了・置き換えの印もある記憶は変えられない)。`isTodo: true / false` で任意の記憶に Todo 印を付け外しできる (`false` で完了状態・優先度・期限を外し元の `kind` は保持、spec 38)。判断を人に委ねたい時は `propose({ kind: 'classify' })`。`displayName` は題 (検索とスレッドで本文の見出しの代わりに出る。null か空で外す。作者だけ。名前で引く鍵にもなる)。lock 中は 409 |
| `link_external` | GitHub の PR / issue と対にする (`service` / `external_id` / `url`) |
| `relate` / `unrelate` | 記憶どうしの線を後から張る / 外す (`from` → `to: [...]`、`type` は `references` (既定) / `extends` / `derived_from`)。張れるのは `from` の作者。`to` は読める記憶だけ (無い記憶と読めない記憶は同じ返り)。重複は何もしない、無い線を外すのも何もしない。注釈は `annotate`、置き換えは `supersede_memory` |
| `record_work_log` / `search_work_logs` | agent 間・人との会話の記録と検索 (`workLogType`) |
| `generate_compass` / `create_process` | atlas のコンパス (現在地サマリー) / 連鎖を生成 (再生成は上書き)。コンパスは `locale` (`ja` / `en` / `ko`、省略時 en) で書く言語を決める。利用者の言語に合わせて渡す。Atlas に書き方が指定されていれば、それも使う |

## やること

| tool | いつ |
|---|---|
| `create_todo` / `update_todo` / `complete_todo` / `delete_todo` | やること の CRUD。title は無い (content の 1 行目が題)。`create_todo` は optional `kind` で `incident` / `design` 等の種類を保ったまま Todo 印を付けられる (省略時は `todo`、spec 38)。`priority` / `dueAt` (`update_todo` では null で外す)、`create_todo` は `derivedFrom` / `references` で起票元・関連メモリも同時に繋げる。`update_todo` の `status` は `pending` / `in_progress` / `completed` (記憶の `active` / `done` とは別の語。完了を外す = `status: 'pending'`) |
| `list_todos` | 未完を priority 順に。`groupBy` / `labelIds` |
| `complete_with_context` | 完了 + 結果 + 外部 link を 1 手で (`url` は `service` と一緒の時だけ残る。`service` が無いと黙って捨てられる) |

## 整える — 種類・置換・label・提案

| tool | いつ |
|---|---|
| `supersede_memory` / `unsupersede` | 古い記憶を新しい記憶で置き換えたと印を付ける (消さない)。間違えて付けた印は `unsupersede({ id })` で外す (`id` は置き換えられた側。検索に戻る) |
| `close_thread` / `reopen_thread` | スレッド (label `mark:thread`) を閉じる・戻す。一区切りついたら自分の判断で `close_thread({ id, outcome, reason })` (既定は自律。`outcome` は確かめた事実だけ)。本文がまとめに置き換わり、前の本文は版に残る。関連 todo は完了にならない。続きが出たら `reopen_thread({ id, reason })`、閉じる前の本文にも戻すなら `restore: true` (戻す時にだけ付けられる)。作者だけ、lock 中は不可 (recipes 7) |
| `forget` | 本当に要らない時だけ (lock 中は不可)。迷えば supersede (archive の書き口はまだ無い) |
| `forget_version` | 記憶の版を 1 つ消す (作者だけ、lock 中は不可、取り消せないので `confirm: true`)。本文から消した秘密が前の本文として版に残った時に。版の id は `get_memory({ id, expand: ['versions'] })` の `versions.items[].id`。見えるのは新しい 20 件だけなので、それより古い版に残った秘密まで確実に消すなら、記憶を消して作り直す |
| `label_list` / `label_create` / `label_attach` / `label_detach` | 先に `label_list` で既存を見る。合うものが無ければ文法 (`family:leaf`) の中で `label_create({ name })`。`label_attach` / `label_detach` は `memoryId` / `memoryIds` / `atlasId` のどれか 1 つを取る (相互排他) — `memoryIds` は最大 100 件を一括処理し (例: `label_attach({ memoryIds: ["mem_a", "mem_b"], labelIds: ["spec"] })`)、権限無し・不在の件は `skipped` に返る。`atlasId` に自分の `root` / `root:<軸>` (例 `root:now` / `root:domain`) を貼ると、読める他人の共有 Atlas も含めて `get_atlas_tree({ axis })` の自分の棚の一層目になる (相手には見えない、spec 36)。plan の上限は server が守る |
| `move_memories` | 記憶の所属 Atlas をまとめて移す (最大 100 件、`memoryIds` + `atlasId`)。移動先・移動元の権限検査を 1 件ずつ行い、権限無し・不在の件は `skipped` に返る |
| `propose` | 分類 (`classify` は `target` 1 件または `targets` 最大 100 件一括) / label の統合 / 蒸留 / 矛盾 / 減衰 / 重複 / 剪定の提案。迷う判断を人や次の agent に委ねたい時に積む |
| `proposal_accept` | 提案を受け入れる (適用まで走る種類は `proposal_revert` で戻せる)。根拠を確かめたら agent が自分で受け入れてよい。受け入れた agent は提案に残る (`decidedAgent`)。削除候補 (prune) は人だけ、退役の提案は人の GO 後 (recipes 8) |
| `proposal_list` / `proposal_reject` / `proposal_revert` | 期限内の未決提案の一覧 / 却下 / 採用を戻す。open: falseは決着済み・期限切れも表示。末尾に退役提案の直近20件の採否実績。退役提案のacceptは人のGO後 (recipes 8) |

## 人だけができること (agent は頼む)

| tool | 意味 |
|---|---|
| `lock_memory` / `unlock_memory` / `label_lock` / `label_unlock` | lock = 消えない・隠れない・本文と状態が変わらない (D21)。移動 / label / 関係 / 再生成は通る |
| `proposal_accept` (削除候補) | 削除候補 (prune) の受け入れ。戻せないので人だけ (agent からは server が拒否) |

## 場所 (atlas) と共有

| tool | いつ |
|---|---|
| `create_atlas` / `list_atlas` / `get_atlas_tree` / `update_atlas` / `delete_atlas` | project や `/agent/<name>` の器。slug / path で辿れる (他人の Atlas の `path` は親を秘匿して `/<slug>` で返る)。**器と個人の棚の分離 (spec 36)**: `update_atlas` の `parent_ids` (`parent_id` と排他、複数親 DAG 可・32 個まで、`[]` で外す) は自分の棚での親を編集し、read 権限だけで他人の共有 Atlas も自分の親の下に置ける (`parent_id`・`path`・共有の継承は動かない。本物の親を変えるのは `parent_id`)。`get_atlas_tree({ axis: "auto" \| "<軸>" })` は `root` (`"default"`) / `root:<軸>` label を一層目にして自分の棚を射影し、届かない Atlas を `uncategorized` (その他) に返す (省略時は本物の `parent_id` の木)。`list_atlas` は自分の `parentIds` と `labels` も返す。`delete_atlas` は記憶が 1 件でも残っていると拒否する (一覧に出ない記憶も数える)。`update_atlas` の `compass_guide_id` で、コンパスの書き方にする記憶を指定する (`"null"` で外す。指定できるのはオーナー / admin で、この Atlas にあってオーナー / admin が書いた記憶だけ)。 `update_atlas` の `slug` で宛名 (slug) を後から変えられる (オーナーだけ、Personal は不可、他 Atlas と衝突すれば 409。**旧 slug の URL と `[[旧slug]]` は届かなくなる** — alias は残さない。creo-memories #1195、2026-11-08)。`compass_guide_enabled` (boolean、既定 true) で、指定は残したまま生成に使うかを切り替える (オーナー / admin)。`metadata` は丸ごと置き換えだが、書き方の指定と有効 / 無効はそこでは変わらない |
| `create_view` / `get_view` / `list_views` / `update_view` / `delete_view` | 記憶の見え方 (view) の定義 |

## session と運用

| tool | いつ |
|---|---|
| `get_session` / `end_session` | session の情報 / 明示的に終える (期限切れの掃除) |
| `get_status` / `get_user` / `generate_api_key` | server / 自分 / API key |
| `system_health` | server の健康 (何かおかしい時) |
