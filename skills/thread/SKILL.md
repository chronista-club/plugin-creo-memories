---
name: thread
description: 複数 PR・複数リポジトリにまたがる開発エピックを Creo Memories の KDL スレッド (`mark:thread`) をコックピットにして束ね、現在地の更新・実機検収待ちの分離・完了時のクローズまで操縦する。「Thread で回そう」「スレッドを立てて」「コックピット」「Thread うまく使おっか」などで起動する。
metadata:
  version: "0.84.0"
  tags: "thread, cockpit, multi-repo, epic, memory"
---

# thread — エピックのコックピット

スレッドは、複数の PR・repo・人・agent にまたがる 1 つの話を **1 枚の現在地** に束ねる記憶。ここには判断の基準と運用の骨格だけを置く。KDL の書き方・引数・エッジケースの正本は [recipes.md の 7](../creo-memories/reference/recipes.md#7-スレッドを編む--atlas-をまたいで-1-つの話を束ねる)、世界の形は [creo-memories](../creo-memories/SKILL.md)。creo-memories に繋がっていなければ、PR の本文やローカルのチェックリストで追い、記憶の保存はできていないと伝える。

## 1. いつ立てるか

- **1 PR で済む単発の作業は todo 1 本で足りる。** スレッドは立てない
- 立てるのは、**複数の PR、複数の repo、または非同期の検収 (実機・試聴・物理機材など)** を含むエピックで、todo を並べただけでは「今どこか」が見えなくなる時
- 同じ目的のスレッドが既にあれば、新しく立てずにそれを進める (閉じていれば `reopen_thread`)。別の目的なら新しいスレッドを立て、前のスレッドを `references` で参照する

## 2. 起ち上げ — 決定を分けてからスレッドを作る

- **repo やスライスをまたぐ設計の不変条件・ユーザーの裁定は、todo に埋め込まない。** 独立した `kind: 'decision'` の記憶に切り出す (裁定は原文のまま引用する)。各 todo はそれを指すだけにし、スレッドからは `decision` 欄の行で指す
- スレッドは `kind: 'context'` + `contentType: 'application/vnd.kdl'` + label `mark:thread` (Atlas をまたぐなら、横断を表す既存の label も。例: `mark:cross-project`。`label_list` で確かめる)。本文は `thread "<題>" { now / waiting / remaining / decision / note }`。置き場は話の主となる project の Atlas
- 行の `id="mem_…"` で指した記憶 (decision・todo) は、自分のスレッドを保存・更新するたびに、server が (読める記憶なら) `references` へ自動で足す (web はその記憶の今の題と状態を描く)。本文の行に載せない仲間だけ、`references` や `relate` で足す

## 3. 進行 — 1 PR = 1 todo、本文は常に現在地

- **スライスごとに todo を 1 本**、対象の repo の Atlas に `create_todo` で起こす。`derivedFrom` に decision、`references` にスレッドを入れる。スレッドの行に `id` で載せれば仲間にも入る。行を畳んでも線は自動では外れない (話の仲間でなくなった時だけ `unrelate`)
- **本文はログ置き場にしない。** 結果・根拠・経緯は `annotate` に残し、本文は `patch_memory` で `remaining` → `now` / `waiting` へ書き換える。解けた待ちと済んだ作業は畳む。前の全文は版に残る
- **自動テストで確かめられない検収 (実機・試聴・物理機材) は、出荷とは別の列で待つ。** 自動検証とレビューが通ったら PR を出荷し、todo を `link_external` (`service: 'github'`) で PR と対にし、検収待ちの label (`label_list` の既存から選ぶ。無ければ文法 `family:leaf` の中で `label_create`) を付け、スレッドではその行を `remaining` から `waiting` へ移す。次のスライスは止めない
- 検収待ちの todo は**閉じない。** 実機で確かめた時に `complete_todo` し、スレッドの `waiting` を畳む。「実機未確認」を「完了」と書かない ([新しい記録を保存する前に](../creo-memories/SKILL.md#新しい記録を保存する前に))
- 引き継ぎや完了報告の前に、スレッドの本文を読み直して今の事実と合っているか確かめる

## 4. 完了 — 自分で閉じる

- 区切りがついたら、人の確認を待たずに `close_thread` で閉じる。`outcome` には**確かめた事実だけ** (出荷済み・検証済み・実機確認済みを区別する)、`reason` には閉じると判断した根拠を書く
- 未完の関連 todo は server が持ち越しに足す。閉じることを、関連する作業すべての完了報告にしない
- 迷う時は閉じずに、本文を今の状態に書き直しておく。閉じ方と戻し方の詳細は [recipes.md の 7](../creo-memories/reference/recipes.md#ひと区切りを閉じる同じ目的を再開する)
- スレッドを閉じて作業場を畳み、他 lane でコードが動いていない一息ついた節目なら、時間がある時に [calibrate](../calibrate/SKILL.md) で記憶と実コードの較正を回すか人に一言提案する（自動実行はしない）
