"""助動詞の用例の増補（2026-12）を conj/data に書き込む。

build.py（2026-09 の145例）の出力に、picks_extra.py の用例を足す。何度実行しても同じ結果になるように、
前回の増補（provenance.expansion を持つ記録）を除いてから足し直す。
入力（GitHub には複製しない原資料）: CHJ の KWIC 書き出し（既定は G:\\マイドライブ\\活用表アプリ）
出力: conj/data/aux-examples.json・conj/data/aux-example-meanings.json

使い方: python conj/audit/aux_examples/expand.py [--kwic-root DIR] [--check]
  --check: 書き込まずに、今のファイルと同じ結果になるかだけを確かめる。
原文の照合（target の位置・表のセル・校訂表記の差）に1件でも失敗すると、何も書き出さずに止まる。
"""
import argparse, csv, glob, io, json, os, re, subprocess, sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
CONJ = os.path.normpath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)
from chjtext import full, stitch, sentence_span, trim, occurrence_of, base_letters  # noqa: E402
from picks_extra import Q  # noqa: E402
from meanings import SINGLE  # noqa: E402

EXPANSION = "2026-12"
F = ["未然形", "連用形", "終止形", "連体形", "已然形", "命令形"]

ap = argparse.ArgumentParser()
ap.add_argument("--kwic-root", default=r"G:\マイドライブ\活用表アプリ")
ap.add_argument("--check", action="store_true")
args = ap.parse_args()

ROWS, seen = [], set()
for f in sorted(glob.glob(os.path.join(args.kwic_root, "**", "kwic-*.csv"), recursive=True)):
    raw = open(f, "rb").read()
    enc = "utf-16" if raw[:2] in (b"\xff\xfe", b"\xfe\xff") else "utf-8-sig"
    for r in csv.DictReader(io.StringIO(raw.decode(enc, errors="replace")), delimiter="\t"):
        k = (r["サンプル ID"], r["開始位置"])
        if k not in seen:
            seen.add(k)
            ROWS.append(r)
if not ROWS:
    sys.exit("KWIC data not found under " + args.kwic_root)
IDX = {(r["サンプル ID"], int(r["開始位置"])): r for r in ROWS}
BYSID = defaultdict(list)
for r in ROWS:
    BYSID[r["サンプル ID"]].append(r)
TABLES = {x["id"]: x for x in json.loads(subprocess.run(["node", os.path.join(HERE, "extract-aux-tables.cjs")],
                                                         capture_output=True, check=True).stdout.decode("utf-8"))}

EX_PATH = os.path.join(CONJ, "data", "aux-examples.json")
ME_PATH = os.path.join(CONJ, "data", "aux-example-meanings.json")
data = json.load(open(EX_PATH, encoding="utf-8"))
mdata = json.load(open(ME_PATH, encoding="utf-8"))
base_records = [x for x in data["records"] if not x.get("provenance", {}).get("expansion")]
base_ids = {x["id"] for x in base_records}
base_meanings = [x for x in mdata["records"] if x["id"] in base_ids]
for c in data["cells"]:
    c["exampleIds"] = [i for i in c["exampleIds"] if i in base_ids]


def excerpt(q):
    r = IDX.get((q["sid"], q["start"]))
    if not r:
        raise SystemExit(f"{q['sid']},{q['start']}: KWIC row not found")
    text, ks, ke = full(r)
    pos = {"key": ks, "after": ke, "after1": ke + 1}[q["at"]]
    target = q["target"]
    if text[pos:pos + len(target)] != target:
        raise SystemExit(f"{q['item']} {q['sid']},{q['start']}: target {target} not at position")
    text, pos = stitch(r, text, pos, BYSID)
    a_, b_ = sentence_span(text, pos)
    raw_ex = text[a_:b_]
    ex = raw_ex.lstrip("\u3000 ")
    tpos = pos - a_ - (len(raw_ex) - len(ex))
    cut_left = a_ == 0
    cut_right = b_ == len(text) and not re.search(r"[。」』]$", ex)
    ex, tpos, cl, cr = trim(ex, tpos, len(target))
    cut_left, cut_right = cut_left or cl, cut_right or cr
    ex = ex.replace("#", "\u3000")
    if cut_left:
        ex, tpos = "…" + ex, tpos + 1
    if cut_right:
        ex = ex + "…"
    occ = occurrence_of(ex, target, tpos)
    prov = {"corpus": "CHJ", "sampleId": r["サンプル ID"], "start": int(r["開始位置"]), "volume": r["巻名等"], "part": r["部"]}
    if r["歌番号"]:
        prov["poemNumber"] = r["歌番号"]
    return ex, occ, r["作品名"], prov


def prefix(item_id):
    return {"zu": "zu", "keri": "keri"}.get(item_id) or item_id.replace("_aux", "").replace("_", "-")


def squash(t):
    return re.sub(r"[…\u3000 、。「」『』]", "", t)


counter = defaultdict(int)
for x in base_records:
    p, n = x["id"][len("aux-"):].rsplit("-", 1)
    counter[p] = max(counter[p], int(n))
for c in data["cells"]:
    if c.get("retiredExampleId"):
        p, n = c["retiredExampleId"][len("aux-"):].rsplit("-", 1)
        counter[p] = max(counter[p], int(n))

shown = defaultdict(set)  # (itemId, track, formIndex) → 既に使った文（同じセルで同じ文を重ねない）
for x in base_records:
    cell = (x["itemId"], x["track"], x["formIndex"])
    shown[cell].add(squash(x["example"]))
    src = x.get("provenance", {}).get("sourceOrthography")
    if src:
        shown[cell].add(squash(src["example"]))

new_records, new_meanings, skipped = [], [], []
cells = {(c["itemId"], c["track"], c["formIndex"], c["surface"]): c for c in data["cells"]}
for q in Q:
    item = TABLES[q["item"]]
    forms = item["forms"] if q["track"] == "main" else item.get("forms2")
    if not forms or q["surf"] not in (forms[q["fi"]] or []):
        raise SystemExit(f"{q['item']} {q['track']} {F[q['fi']]} {q['surf']}: not a cell of the table")
    ex, occ, work, prov = excerpt(q)
    key, cell = squash(ex), (q["item"], q["track"], q["fi"])
    if key in shown[cell] or any(key in s or s in key for s in shown[cell] if len(s) > 8 and len(key) > 8):
        skipped.append(f"{q['item']} {F[q['fi']]} {ex}")
        continue
    shown[cell].add(key)
    pfx = prefix(q["item"])
    counter[pfx] += 1
    rid = f"aux-{pfx}-{counter[pfx]:03d}"
    prov["expansion"] = EXPANSION
    rec = dict(id=rid, itemId=q["item"], track=q["track"], formIndex=q["fi"], form=F[q["fi"]], normalizedKey=q["surf"],
               target=q["target"], occurrence=occ, example=ex, work=work, source=work, poem=None, origin="chj", provenance=prov)
    if q.get("display"):
        d = q["display"]
        if base_letters(d) != base_letters(ex):
            raise SystemExit(f"{rid}: display differs from the source text beyond dakuten/commas: {d} / {ex}")
        prov["sourceOrthography"] = {"example": ex, "target": q["target"]}
        rec["example"] = d
        # 濁点を補っても target の出現の数が変わらなければ、何番目かも変わらない
        if d.count(q["target"]) != ex.count(q["target"]):
            raise SystemExit(f"{rid}: dakuten changed how often the target occurs")
        rec["orthography"] = "濁点を補った校訂表記（濁点補正）"
    if rec["target"] != rec["normalizedKey"]:
        rec["note"] = "原文は撥音の表記（表の語形とは書き方だけが違う）"
    new_records.append(rec)
    cells[(q["item"], q["track"], q["fi"], q["surf"])]["exampleIds"].append(rid)
    single = SINGLE.get(q["item"])
    meaning = single or q.get("meaning")
    if meaning:
        allowed = item["meaning"].split("・")
        if meaning not in allowed:
            raise SystemExit(f"{rid}: meaning {meaning} not in {allowed}")
        new_meanings.append(dict(id=rid, itemId=q["item"], target=rec["target"], occurrence=rec["occurrence"],
                                 exampleMeanings=[meaning], altMeanings=[],
                                 basis="意味が1つの語" if single else "Claude 案（2026-12 増補。ユーザー監査前）",
                                 confidence="—" if single else "中", status="candidate"))

records = base_records + new_records
order = {k: i for i, k in enumerate(TABLES)}
records.sort(key=lambda x: (order[x["itemId"]], x["formIndex"], x["track"] != "main", x["id"]))
data["records"] = records
data["updated"] = "2026-12-12"
data["counts"] = {"records": len(records), "cells": len(data["cells"]),
                  "cells_example": sum(c["status"] == "example" for c in data["cells"]),
                  "cells_unattested": sum(c["status"] == "unattested" for c in data["cells"]),
                  "expansion_2026_12": len(new_records)}
notes = [n for n in data.get("tableNotes", []) if not n.startswith("2026-12:")]
notes.append("2026-12: CHJ の KWIC から用例を増補（conj/audit/aux_examples/expand.py・picks_extra.py）。"
             "増補分の意味は Claude 案（status=candidate）で、画面では強調しない。")
data["tableNotes"] = notes
morder = {x["id"]: i for i, x in enumerate(records)}
mdata["records"] = sorted(base_meanings + new_meanings, key=lambda x: morder[x["id"]])

out_ex = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
out_me = json.dumps(mdata, ensure_ascii=False, indent=2) + "\n"
if args.check:
    same = open(EX_PATH, encoding="utf-8").read() == out_ex and open(ME_PATH, encoding="utf-8").read() == out_me
    print("up to date" if same else "differs")
    sys.exit(0 if same else 1)
open(EX_PATH, "w", encoding="utf-8", newline="\n").write(out_ex)
open(ME_PATH, "w", encoding="utf-8", newline="\n").write(out_me)
print(f"added {len(new_records)} examples ({len(new_meanings)} with a meaning); skipped {len(skipped)} duplicates")
for s in skipped:
    print("  skip:", s)
