"""活用表ドリルの用例（aux-examples.json・word-examples.json）のうち、活用判別でも出せるものを選ぶ。

用例は活用形ごとに集めてあるが、活用表では表全体を答えるので、1つに決まるかは問われていなかった。
判別では「この語の活用形は」と1つだけ答えさせるので、expand.py と同じ規則（rules.py）で選び直す。

- 活用形の問い: 同じ語形が表の別の行にもあり、直後の語や係り結びからも決まらないものは出さない。
- 活用の種類・終止形の問い: 別の活用の種類にも同じ語形がある語は出さない。
- 読んで確かめて外したものは decisions.py の DRILL_EXCLUDED・FORM_OPEN・FORM_READ・DRILL_TYPE_HELD、残したものは DRILL_FORM_DECIDED。
- 判別にすでにある文の同じ語は、二重に出さない。

結果は conj/data/drill-quiz-eligibility.json。用例の id と出せる問いだけを持ち、本文は持たない。
アプリは、ここに無い用例を判別に出さない。

使い方: python conj/audit/quiz_bank/drill.py [--check] [--report FILE]
  --report は本文つきの一覧（CHJ の本文を含むのでリポジトリの外に置く）。
"""
import argparse
import hashlib
import json
import pathlib
import re
import subprocess
import sys
from collections import Counter

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from decisions import (  # noqa: E402
    DRILL_EXCLUDED, DRILL_FORM_DECIDED, DRILL_TYPE_HELD, DRILL_TYPE_PAIRS, FORM_OPEN, FORM_READ, HARD_NOTES)
from reasons import fields  # noqa: E402
from rules import FORMS, NEXT, QUOTE_KAKARI, aux_table, compact, decided_by_context, verb_table  # noqa: E402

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


def same_place(text, word, at):
    """同じ箇所から採った用例かを比べる鍵。文の切り取り方は用例ごとに違うので、文全体でなく問う語の前後だけを見る。"""
    def plain(part):
        return re.sub(r"[、。「」『』・…]", "", part)
    return plain(text[:at])[-8:], word, plain(text[at + len(word):])[:4]


items = {x["id"]: x for x in json.loads(
    subprocess.run(["node", str(HERE / "extract-items.cjs")], capture_output=True, check=True).stdout)}

published = set()
for record in read("conjugation-quiz-examples.json")["records"]:
    shown = record.get("display") or {"excerpt": record["quotationExcerpt"], "target": record["originalTarget"]}
    published.add(same_place(*place(shown["excerpt"], shown["target"], record.get("targetOccurrence"))))

records, report, digest = [], [], []
for example in read("aux-examples.json")["records"] + read("word-examples.json")["records"]:
    item = items[example["itemId"]]
    table = aux_table(item)
    key, form = example["normalizedKey"], example["form"]
    text, word, at = place(example["example"], example["target"], example["occurrence"])
    before, after = text[:at], hiragana(text[at + len(word):])
    hold_form, hold_type, both = [], [], []
    if example["id"] in DRILL_EXCLUDED:
        both.append(DRILL_EXCLUDED[example["id"]])
    if same_place(text, word, at) in published:
        both.append("同じ文の同じ語が判別にすでにある")
    rows = [FORMS[i] for i, row in enumerate(table) if key in row]
    if form not in rows:
        both.append("語形が表の行に当たらない")
    if not hiragana(word).replace("ん", "む").endswith(key.replace("ん", "む")):
        # 「見」「来」「寝」のように、活用表の1字めが漢字に隠れる語。見えている仮名が合う行を候補にする。
        seen = hiragana(re.sub(r"^.*[一-龥々]", "", word))
        rows = [FORMS[i] for i, row in enumerate(table) if any(value[1:] == seen for value in row)]
        if form not in rows:
            both.append("見えている仮名が表の行に当たらない")
    if example["id"] in FORM_READ:
        assert form == FORM_READ[example["id"]], example["id"]
        hold_form.append("「難」の解説を付ける用例なので、活用形は問わない")
    elif len(rows) > 1:
        if form == "終止形" and "連体形" in rows and after[:1] in ("と", "。", "」", "") \
                and QUOTE_KAKARI.search(re.split(r"[。「」]", before)[-1].replace("をかし", "")):
            hold_form.append("文の中に疑問語・係助詞があり、結びの連体形とも読める")
        elif key == "ましか" and form == "未然形" and after.startswith("ば"):
            pass  # 「ましかば」は反実仮想の決まった形で、未然形と教える（已然形も「ましか」）。
        elif example["id"] in DRILL_FORM_DECIDED:
            pass
        elif form == "連用形" and re.match(r"に(け[りるれむん]|き|たり)", after):
            pass  # 「〜にけり」の「に」は完了の助動詞の連用形なので、上は連用形。
        elif form == "連体形" and re.match(r"やう|さま|かた|ところ", after):
            pass  # 体言に続く。
        elif not decided_by_context(form, rows, before, after):
            hold_form.append("語形が " + "・".join(rows) + " に当たり、直後の語からも決まらない")
    for kind in DRILL_TYPE_PAIRS.get(example["itemId"], []):
        # 別の種類にも同じ語形があり、直後の語とも合うときだけ。「恨みむ」は四段なら「恨まむ」なので上二段に決まる。
        if any(key in row and (hold_form or any(after.startswith(p) for p in NEXT[FORMS[i]]))
               for i, row in enumerate(verb_table(kind))):
            hold_type.append(f"{kind}にも同じ語形がある")
    if example["id"] in DRILL_TYPE_HELD:
        hold_type.append(DRILL_TYPE_HELD[example["id"]])
    held = both + hold_form + hold_type
    records.append({"id": example["id"], "form": not both and not hold_form, "type": not both and not hold_type,
                    **({"holdReasons": held} if held else {}),
                    **({"formCandidates": list(FORM_OPEN[example["id"]])} if example["id"] in FORM_OPEN else {}),
                    **({"hardNote": HARD_NOTES[example["id"]]} if example["id"] in HARD_NOTES else {}),
                    **(fields(example["id"], form, text, word, at, len(rows) == 1) if not both and not hold_form else {})})
    if example["id"] in FORM_OPEN:
        assert not records[-1]["form"] and records[-1]["type"] and form in FORM_OPEN[example["id"]], example["id"]
    if records[-1]["form"] or records[-1]["type"]:
        published.add(same_place(text, word, at))  # 同じ箇所から2回採った用例は、先の1件だけを出す。
    digest.append("\t".join(str(x) for x in (
        example["id"], example["itemId"], form, key, example["target"], example["occurrence"], example["example"],
        int(records[-1]["form"]), int(records[-1]["type"]))))
    report.append({**records[-1], "item": example["itemId"], "lemma": item["lemma"], "kind": item["kind"], "label": form,
                   "text": before + "【" + word + "】" + text[at + len(word):], "rows": rows, "work": example["work"]})

unknown = ((set(DRILL_EXCLUDED) | set(DRILL_FORM_DECIDED) | set(DRILL_TYPE_HELD)) - {r["id"] for r in records}) | (set(DRILL_TYPE_PAIRS) - set(items))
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
    # 用例の本文か判定のどちらかが変わると合わなくなる照合値（tests/unit/conj-drill-quiz.test.ts が確かめる）。
    "digest": hashlib.sha256("\n".join(digest).encode("utf-8")).hexdigest(),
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
