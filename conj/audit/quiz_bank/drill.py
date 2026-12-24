"""活用表ドリルの用例（aux-examples.json・word-examples.json）のうち、活用判別でも出せるものを選ぶ。

用例は活用形ごとに集めてあるが、活用表では表全体を答えるので、1つに決まるかは問われていなかった。
判別では「この語の活用形は」と1つだけ答えさせるので、expand.py と同じ規則（rules.py）で選び直す。

- 活用形の問い: 同じ語形が表の別の行にもあり、直後の語や係り結びからも決まらないものは出さない。
- 活用の種類・終止形の問い: 別の活用の種類にも同じ語形がある語は出さない。
- 読んで確かめて外したものは decisions.py の DRILL_EXCLUDED・DRILL_TYPE_HELD。
- 判別にすでにある文の同じ語は、二重に出さない。

結果は conj/data/drill-quiz-eligibility.json。用例の id と出せる問いだけを持ち、本文は持たない。
アプリは、ここに無い用例を判別に出さない。

使い方: python conj/audit/quiz_bank/drill.py [--check] [--report FILE]
  --report は本文つきの一覧（CHJ の本文を含むのでリポジトリの外に置く）。
"""
import argparse
import json
import pathlib
import re
import subprocess
import sys
from collections import Counter

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from decisions import DRILL_EXCLUDED, DRILL_TYPE_HELD, DRILL_TYPE_PAIRS  # noqa: E402
from rules import FORMS, QUOTE_KAKARI, aux_table, compact, decided_by_context, verb_table  # noqa: E402

DATA = HERE.parents[1] / "data"
OUT = DATA / "drill-quiz-eligibility.json"

ap = argparse.ArgumentParser()
ap.add_argument("--check", action="store_true", help="書き出さずに、出力が今のファイルと同じか確かめる")
ap.add_argument("--report")
args = ap.parse_args()


def read(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def hiragana(text):
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in text)


def place(example, target, occurrence):
    """空白を除いた本文での、問う語の開始位置。"""
    text, word = compact(example), compact(target)
    starts = [m.start() for m in re.finditer(re.escape(word), text)]
    return text, word, starts[occurrence or 0]


def same_place(text, at):
    """句読点・かぎかっこの違いを除いて、文と問う語の位置を比べる鍵。"""
    drop = "、。「」『』・"
    return "".join(c for c in text if c not in drop), len([c for c in text[:at] if c not in drop])


items = {x["id"]: x for x in json.loads(
    subprocess.run(["node", str(HERE / "extract-items.cjs")], capture_output=True, check=True).stdout)}

published = set()
for record in read("conjugation-quiz-examples.json")["records"]:
    shown = record.get("display") or {"excerpt": record["quotationExcerpt"], "target": record["originalTarget"]}
    text, _, at = place(shown["excerpt"], shown["target"], record.get("targetOccurrence"))
    published.add(same_place(text, at))

records, report = [], []
for example in read("aux-examples.json")["records"] + read("word-examples.json")["records"]:
    item = items[example["itemId"]]
    table = aux_table(item)
    key, form = example["normalizedKey"], example["form"]
    text, word, at = place(example["example"], example["target"], example["occurrence"])
    before, after = text[:at], hiragana(text[at + len(word):])
    hold_form, hold_type, both = [], [], []
    if example["id"] in DRILL_EXCLUDED:
        both.append(DRILL_EXCLUDED[example["id"]])
    if same_place(text, at) in published:
        both.append("同じ文の同じ語が判別にすでにある")
    rows = [FORMS[i] for i, row in enumerate(table) if key in row]
    if form not in rows:
        both.append("語形が表の行に当たらない")
    # 漢字だけで語尾が見えない（「来」「見」など）ときは、すべての行が候補になる。
    if not hiragana(word).replace("ん", "む").endswith(key.replace("ん", "む")):
        rows = list(FORMS)
    if len(rows) > 1:
        if form == "終止形" and "連体形" in rows and after[:1] in ("と", "。", "」", "") \
                and QUOTE_KAKARI.search(re.split(r"[。「」]", before)[-1].replace("をかし", "")):
            hold_form.append("文の中に疑問語・係助詞があり、結びの連体形とも読める")
        elif key == "ましか" and form == "未然形" and after.startswith("ば"):
            pass  # 「ましかば」は反実仮想の決まった形で、未然形と教える（已然形も「ましか」）。
        elif not decided_by_context(form, rows, before, after):
            hold_form.append("語形が " + "・".join(rows) + " に当たり、直後の語からも決まらない")
    for kind in DRILL_TYPE_PAIRS.get(example["itemId"], []):
        if any(key in row for row in verb_table(kind)):
            hold_type.append(f"{kind}にも同じ語形がある")
    if example["id"] in DRILL_TYPE_HELD:
        hold_type.append(DRILL_TYPE_HELD[example["id"]])
    held = both + hold_form + hold_type
    records.append({"id": example["id"], "form": not both and not hold_form, "type": not both and not hold_type,
                    **({"holdReasons": held} if held else {})})
    report.append({**records[-1], "item": example["itemId"], "lemma": item["lemma"], "kind": item["kind"], "label": form,
                   "text": before + "【" + word + "】" + text[at + len(word):], "rows": rows, "work": example["work"]})

unknown = ((set(DRILL_EXCLUDED) | set(DRILL_TYPE_HELD)) - {r["id"] for r in records}) | (set(DRILL_TYPE_PAIRS) - set(items))
assert not unknown, unknown
result = {
    "schemaVersion": "1.0",
    "source": "conj/audit/quiz_bank/drill.py",
    "policy": "活用表ドリルの用例を活用判別でも出してよいか。form=活用形の問い、type=活用の種類と終止形の問い。ここに無い用例は判別に出さない。",
    "approval": {
        "decidedBy": "user", "decidedOn": "2026-12-25",
        "scope": "活用表用に集めた用例を判別モードでも使う。答えが1つに決まらないものは、その問いに出さない。",
    },
    "gates": {"publicEnabled": True, "humanApprovalStatus": "approved", "quotationStatus": "approved",
              "finalComplianceStatus": "approved", "releaseQaStatus": "approved"},
    "counts": {"total": len(records), "form": sum(r["form"] for r in records), "type": sum(r["type"] for r in records),
               "held": sum(not r["form"] and not r["type"] for r in records)},
    "records": records,
}
text = json.dumps(result, ensure_ascii=False, indent=1) + "\n"
if args.report:
    pathlib.Path(args.report).write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
if args.check:
    same = OUT.exists() and OUT.read_text(encoding="utf-8") == text
    print("check:", "一致" if same else "不一致")
    sys.exit(0 if same else 1)
OUT.write_text(text, encoding="utf-8", newline="\n")
print(result["counts"], Counter(reason for r in records for reason in r.get("holdReasons", [])).most_common(12))
