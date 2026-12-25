"""活用表ドリルの動詞・形容詞に、活用形ごとの実例を CHJ の KWIC から拾って conj/data/word-examples.json を作る（2026-12）。

- 対象はドリルに組み込まれた動詞・形容詞（extract-word-tables.cjs が index.html から取り出す）。
- KWIC の見出し語の UniDic の活用型・活用形と、仮名形（仮名形出現形）の語尾が活用表のセルに合うものだけを使う。
  同じ語形が別の活用形にもある（四段の終止形と連体形など）ときは、直後の語で活用形を確かめる。
- 存続の「り」に続く四段・サ変の形（已然形か命令形か説が分かれる）、音便形、送り仮名のない見出し（「見」「来」）は使わない。
- 和歌（八代集の本文は濁点がない）と近世以降の作品は使わない。散文の中古・中世の作品から、1つのセルに2例まで。
- 本文は build.py（助動詞）と同じ切り出し方。CHJ の本文は引用として掲載し、出典は出典一覧に示す（PUBLIC_TEXT_SOURCE_POLICY.md）。

使い方: python conj/audit/word_examples/build.py [--kwic-root DIR] [--check]
"""
import argparse, csv, glob, io, json, os, re, subprocess, sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
sys.path.insert(0, os.path.join(HERE, "..", "aux_examples"))
from chjtext import full, stitch, sentence_span, trim, occurrence_of  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("--kwic-root", default=r"G:\マイドライブ\活用表アプリ")
ap.add_argument("--per-cell", type=int, default=2)
ap.add_argument("--check", action="store_true")
args = ap.parse_args()
OUT = os.path.join(ROOT, "conj", "data", "word-examples.json")

# よく読まれる作品から順に選ぶ（散文の中古・中世の作品）
WORKS = ["竹取物語", "伊勢物語", "土佐日記", "枕草子", "徒然草", "方丈記", "源氏物語", "更級日記", "大和物語", "宇治拾遺物語",
         "平家物語", "蜻蛉日記", "今昔物語集", "十訓抄", "大鏡", "堤中納言物語", "紫式部日記", "和泉式部日記", "落窪物語",
         "平中物語", "保元物語", "平治物語", "十六夜日記", "とはずがたり"]
RANK = {w: i for i, w in enumerate(WORKS)}

END = ("。", "」", "』", "#", "と", "とて", "とぞ", "とか", "とや")
NEXT = {
    0: ("ず", "ざ", "む", "ん", "じ", "ば", "まし", "まほし", "で", "むず", "んず", "る", "らる", "す", "さす", "しむ", "ゆ", "らゆ"),
    1: ("けり", "ける", "けれ", "けむ", "けん", "たり", "たる", "たれ", "たら", "給", "たまふ", "たまひ", "たまへ", "たまは", "き。", "き」",
        "しか", "にけり", "にける", "にき", "にし", "て", "つつ", "ながら"),
    2: END + ("べし", "べき", "べく", "べけ", "べから", "らむ", "らん", "らめ", "らし", "めり", "める", "めれ", "まじ", "とも"),
    3: ("こと", "事", "もの", "物", "人", "ほど", "程", "時", "とき", "ところ", "所", "を", "が", "より", "まで", "ばかり", "やう", "様",
        "さま", "ゆゑ", "故", "心", "かた", "方", "かな", "なり", "なる", "なれ"),
    4: ("ば", "ど", "ども"),
    5: END + ("かし",),
}
# 係り結び（ぞ・なむ・や・か・こそ）の結びは、終止形・命令形の例に使わない。
KAKARI = re.compile(r"(ぞ|なむ|なん|や|か|こそ)")

# 本文を確かめて、その語の用例ではないと分かったもの（サンプル ID, 開始位置）。id は詰めずに欠番にする。
EXCLUDED = {
    ("20-枕草1001_00221", 5270),  # 立つ（四段）: 「などて立つまじき」は、車をとめる意の下二段
}

FORM_NAMES = ["未然形", "連用形", "終止形", "連体形", "已然形", "命令形"]


def kind_of(t):
    m = re.match(r"文語(四段|上一段|上二段|下一段|下二段)-(.)行$", t)
    if m:
        return f"{m.group(2)}行{m.group(1)}活用"
    m = re.match(r"文語(.)行変格$", t)
    if m:
        return f"{m.group(1)}行変格活用"
    m = re.match(r"文語形容詞-(ク|シク)$", t)
    if m:
        return f"{m.group(1)}活用"
    return None


def hira(s):
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)


def okurigana(key):
    m = re.search(r"[ぁ-ゖ]+$", key)
    return m.group(0) if m else ""


WORDS = json.loads(subprocess.run(["node", os.path.join(HERE, "extract-word-tables.cjs")], capture_output=True, check=True).stdout.decode("utf-8"))
BYKEY = defaultdict(list)
for w in WORDS:
    BYKEY[(re.sub(r"（.*?）", "", w["lemma"]), w["kind"])].append(w)

ROWS, seen = [], set()
for f in sorted(glob.glob(os.path.join(args.kwic_root, "**", "kwic-*.csv"), recursive=True)):
    raw = open(f, "rb").read()
    enc = "utf-16" if raw[:2] in (b"\xff\xfe", b"\xfe\xff") else "utf-8-sig"
    for r in csv.DictReader(io.StringIO(raw.decode(enc, errors="replace")), delimiter="\t"):
        k = (r["サンプル ID"], r["開始位置"])
        if k not in seen:
            seen.add(k)
            ROWS.append(r)
BYSID = defaultdict(list)
for r in ROWS:
    BYSID[r["サンプル ID"]].append(r)


def cells_of(w):
    out = []
    for track, forms in (("main", w["forms"]), ("sub", w["forms2"] or [])):
        for fi, cell in enumerate(forms):
            for s in cell or []:
                if s:
                    out.append((track, fi, s))
    return out


def excerpt(r, target):
    text, ks, ke = full(r)
    pos = ks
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
    return ex, occurrence_of(ex, target, tpos)


cands = defaultdict(list)
for r in ROWS:
    if r["作品名"] not in RANK or "歌" in r["本文種別"].split("/") or r["主本文"] != "1":
        continue
    if not r["品詞"].startswith(("動詞", "形容詞")):
        continue
    kind = kind_of(r["活用型"])
    if not kind:
        continue
    form, _, sub = r["活用形"].partition("-")
    if form not in FORM_NAMES or (sub and sub not in ("一般", "補助")):
        continue
    fi = FORM_NAMES.index(form)
    ws = BYKEY.get((r["書字形"], kind)) or BYKEY.get((r["語彙素"], kind)) or []
    if len(ws) != 1:
        continue
    w = ws[0]
    key = r["原文キー"]
    reading = hira(r["仮名形出現形"])
    oku = okurigana(key)
    if not key or not reading or not oku or not reading.endswith(oku) or "#" in key:
        continue
    text, ks, ke = full(r)
    after = text[ke:]
    before = text[text.rfind("#", 0, ks) + 1:ks]
    # 存続の「り」（四段の已然形・命令形、サ変の未然形）に続く形は使わない。
    if re.match(r"[りるれら]", after) and (kind.endswith("四段活用") or kind == "サ行変格活用") and fi in (0, 4, 5):
        continue
    hits = [(track, i, s) for track, i, s in cells_of(w) if reading.endswith(s)]
    mine_ = [h for h in hits if h[1] == fi]
    if not mine_:
        continue
    track, _, surf = max(mine_, key=lambda h: len(h[2]))
    same = {i for _, i, s in cells_of(w) if s == surf}
    if len(same) > 1 and not after.startswith(NEXT[fi]):
        continue
    if fi in (2, 5) and KAKARI.search(before):
        continue
    try:
        ex, occ = excerpt(r, key)
    except SystemExit:
        continue
    plain = re.sub(r"[…\u3000]", "", ex)
    if not (10 <= len(plain) <= 46):
        continue
    cands[(w["id"], track, fi)].append({"r": r, "ex": ex, "occ": occ, "key": key, "surf": surf, "plain": plain})

order = {w["id"]: n for n, w in enumerate(WORDS)}
records, used_sentences = [], set()
for (wid, track, fi) in sorted(cands, key=lambda k: (order[k[0]], k[2], k[1])):
    pool = sorted(cands[(wid, track, fi)], key=lambda c: (RANK[c["r"]["作品名"]], abs(len(c["plain"]) - 24), c["r"]["サンプル ID"], int(c["r"]["開始位置"])))
    picked, works = [], set()
    for c in pool:
        if len(picked) >= args.per_cell:
            break
        sk = (wid, c["plain"])
        if sk in used_sentences or c["r"]["作品名"] in works:
            continue
        used_sentences.add(sk)
        works.add(c["r"]["作品名"])
        picked.append(c)
    for c in picked:
        r = c["r"]
        rec = {"itemId": wid, "track": track, "formIndex": fi, "form": FORM_NAMES[fi], "normalizedKey": c["surf"],
               "target": c["key"], "occurrence": c["occ"], "example": c["ex"], "work": r["作品名"], "source": r["作品名"],
               "origin": "chj",
               "provenance": {"corpus": "CHJ", "sampleId": r["サンプル ID"], "start": int(r["開始位置"]), "volume": r["巻名等"], "part": r["部"]}}
        records.append(rec)

counter = defaultdict(int)
for rec in records:
    counter[rec["itemId"]] += 1
    rec["id"] = f"word-{rec['itemId'].replace('_', '-')}-{counter[rec['itemId']]:03d}"
records = [{"id": r["id"], **{k: v for k, v in r.items() if k != "id"}} for r in records
           if (r["provenance"]["sampleId"], r["provenance"]["start"]) not in EXCLUDED]

cells = defaultdict(int)
for r in records:
    cells[(r["itemId"], r["track"], r["formIndex"])] += 1
data = {
    "schemaVersion": "1.0",
    "updated": "2026-12-12",
    "policy": "活用表ドリルの動詞・形容詞に、活用形ごとの実例を加える（組み込みの百人一首の用例はそのまま残し、出題のたびに1つ選ぶ）。"
              "target は原文の表記、normalizedKey は活用表の語形（仮名形の語尾）。CHJ の本文は引用として掲載し、出典は用例ごとではなく出典一覧に示す"
              "（PUBLIC_TEXT_SOURCE_POLICY.md の裁定）。生成: conj/audit/word_examples/build.py。",
    "sources": {"chj": {"name": "国立国語研究所『日本語歴史コーパス』", "url": "https://clrd.ninjal.ac.jp/chj/"}},
    "counts": {"records": len(records), "items": len({r["itemId"] for r in records}), "cells": len(cells),
               "verb": sum(1 for r in records if next(w for w in WORDS if w["id"] == r["itemId"])["pos"] == "verb"),
               "adjective": sum(1 for r in records if next(w for w in WORDS if w["id"] == r["itemId"])["pos"] == "adj")},
    "records": records,
}
text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
if args.check:
    cur = open(OUT, encoding="utf-8").read() if os.path.exists(OUT) else ""
    print("up to date" if cur == text else "stale")
    sys.exit(0 if cur == text else 1)
open(OUT, "w", encoding="utf-8", newline="\n").write(text)
print(f"wrote {len(records)} examples for {data['counts']['items']} items, {len(cells)} cells")
