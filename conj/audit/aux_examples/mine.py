"""助動詞の用例の候補を CHJ の KWIC から機械的に拾う（増補 2026-12。picks_extra.py の下書きを作る）。

KWIC の見出し語（動詞・形容詞・助動詞）の UniDic の活用形と、見出しの直後の本文から、
助動詞とその活用形を決める。決められない形（同じ語形の別の活用形と区別できないもの）は捨てる。
出力はリポジトリの外（--out）に置く。人が読んで選んだものだけを picks_extra.py に写す。

使い方: python conj/audit/aux_examples/mine.py --out DIR [--kwic-root DIR] [--per-cell N]
"""
import argparse, csv, glob, io, json, os, re, subprocess, sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from chjtext import full, stitch, sentence_span  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("--kwic-root", default=r"G:\マイドライブ\活用表アプリ")
ap.add_argument("--out", required=True)
ap.add_argument("--per-cell", type=int, default=12)
args = ap.parse_args()

# 中古・中世の作品（近世・近代の雑誌や教科書、口語の抄物・狂言は除く）
WORKS = {"平家物語", "宇治拾遺物語", "枕草子", "とはずがたり", "源氏物語", "大鏡", "新古今和歌集", "徒然草", "後撰和歌集",
         "古今和歌集", "拾遺和歌集", "伊勢物語", "更級日記", "竹取物語", "十訓抄", "落窪物語", "十六夜日記", "保元物語",
         "蜻蛉日記", "土佐日記", "方丈記", "平治物語", "千載和歌集", "今昔物語集", "紫式部日記", "堤中納言物語",
         "金葉和歌集", "建礼門院右京大夫集", "詞花和歌集", "和泉式部日記", "大和物語", "平中物語"}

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

TABLES = {x["id"]: x for x in json.loads(subprocess.run(["node", os.path.join(HERE, "extract-aux-tables.cjs")],
                                                         capture_output=True, check=True).stdout.decode("utf-8"))}

# ---------- 後ろに続く語による活用形の決め方（前方一致）
END = ("。", "」", "』", "#", "と", "とて", "とぞ", "とか", "とや")
MIZEN_NEXT = ("ず", "ざ", "む", "ん", "じ", "ば", "まし", "まほし", "で", "むず", "んず")
RENYO_NEXT = ("き。", "き#", "き」", "きと", "し", "しか", "けり", "ける", "けれ", "けむ", "けん", "けめ", "たり", "たる", "たれ",
              "たら", "つ", "て", "に", "な", "ぬ", "ね", "給", "たまふ", "たまひ", "たまへ", "たまは", "ども", "つつ")
RENYO_STRICT = ("けり", "ける", "けれ", "けむ", "けん", "たり", "たる", "たれ", "たら", "給", "たまふ", "たまひ", "たまへ", "たまは", "き。", "き」", "しか", "にけり", "にける", "にき", "にし", "て", "つつ")
SHUSHI_NEXT = END + ("べし", "べき", "べく", "べけ", "べから", "らむ", "らん", "らめ", "らし", "めり", "める", "めれ", "まじ", "とも")
RENTAI_NEXT = ("こと", "事", "もの", "物", "人", "ほど", "程", "時", "とき", "ところ", "所", "を", "に", "が", "は", "も", "ぞ",
               "なり", "なる", "なれ", "なら", "かな", "より", "まで", "ばかり", "やう", "様", "さま", "ゆゑ", "故", "心", "かた", "方")
IZEN_NEXT = ("ば", "ど", "ども")
MEIREI_NEXT = ("。", "」", "』", "#", "と", "とて", "や", "かし")


def starts(s, pref):
    return any(s.startswith(p) for p in pref)


# 助動詞ごとの「直前の見出しの活用形」（UniDic）と、助動詞の語形 → 活用形の候補と後続の条件
# cells: (track, formIndex, 語形, 後続の条件)。後続の条件 None は語形だけで決まる（表の中で一意）。
def item_cells(item_id):
    t = TABLES[item_id]
    out = []
    for track, forms in (("main", t["forms"]), ("sub", t.get("forms2") or [])):
        for fi, cell in enumerate(forms):
            for surf in (cell or []):
                if surf:
                    out.append((track, fi, surf))
    return out


NEXT = {0: MIZEN_NEXT, 1: RENYO_STRICT, 2: SHUSHI_NEXT, 3: RENTAI_NEXT, 4: IZEN_NEXT, 5: MEIREI_NEXT}

# 接続：見出しの活用形（UniDic の大分類）と活用型の条件
YODAN_LIKE = re.compile(r"文語(四段|ナ行変格|ラ行変格)")
CONN = {
    "ru_aux": ("未然形", YODAN_LIKE),
    "raru_aux": ("未然形", re.compile(r"文語(上一|上二|下一|下二|カ行変格|サ行変格)")),
    "su_aux": ("未然形", YODAN_LIKE),
    "sasu_aux": ("未然形", re.compile(r"文語(上一|上二|下一|下二|カ行変格|サ行変格)")),
    "shimu_aux": ("未然形", None),
    "mu_aux": ("未然形", None),
    "muzu_aux": ("未然形", None),
    "ji_aux": ("未然形", None),
    "mashi_aux": ("未然形", None),
    "ki_aux": ("連用形", None),
    "keri": ("連用形", None),
    "tsu_aux": ("連用形", None),
    "nu_aux": ("連用形", None),
    "tari_comp_aux": ("連用形", None),
    "kemu_aux": ("連用形", None),
    # UniDic は「り」の前の四段動詞を命令形とする（学校文法の已然形）
    "ri_aux": ("命令形", re.compile(r"文語四段")),
    "ramu_aux": ("終止形", None),
    "rashi_aux": ("終止形", None),
    "meri_aux": ("終止形", None),
    "nari_hearsay_aux": ("終止形", None),
    "nari_assert_aux": ("連体形", None),
}
# 見出し語そのものが助動詞の行（UniDic の語彙素 → itemId）
OWN = {"ず": "zu", "べし": "beshi_aux", "たい": "tashi_aux", "まじ": "maji_aux", "まほし": "mahoshi_aux"}
KANA = re.compile(r"^[\u3041-\u3096ー]+$")


# 原文の表記 → 表の語形（撥音の表記）
ALIAS = {"muzu_aux": {"んず": "むず", "んずる": "むずる", "んずれ": "むずれ"}}


def item_cells_written(item_id):
    out = list(item_cells(item_id))
    rev = {v: k for k, v in ALIAS.get(item_id, {}).items()}
    out += [(tr, fi, rev[s]) for tr, fi, s in item_cells(item_id) if s in rev]
    return out


def resolve_cell(item_id, rest):
    """rest＝見出し直後の本文。表の語形が前方一致し、活用形が1つに決まるときだけ返す。"""
    if item_id == "mashi_aux" and rest.startswith("ましかば"):
        return ("main", 0, "ましか")  # ましかば＝未然形＋ば
    cands = [(tr, fi, s) for tr, fi, s in item_cells_written(item_id) if rest.startswith(s)]
    if not cands:
        return None
    L = max(len(s) for _, _, s in cands)
    cands = [c for c in cands if len(c[2]) == L]
    ok = []
    for tr, fi, s in cands:
        after = rest[len(s):]
        if starts(after, NEXT[fi]):
            ok.append((tr, fi, s))
    if len(ok) != 1:
        return None
    tr, fi, s = ok[0]
    # 語形が表の中で一意でないとき、他の候補の後続条件にも当たるなら捨てる
    for tr2, fi2, s2 in cands:
        if (tr2, fi2) != (tr, fi) and starts(rest[len(s2):], NEXT[fi2]):
            return None
    return ok[0]


# 誤認しやすい続き（格助詞「に」・接続助詞「て」など）を除く
def plausible(item_id, fi, surf, after):
    if item_id == "nu_aux":
        if surf == "に":
            return starts(after, ("けり", "ける", "けれ", "き", "し", "しか", "けむ", "けん", "たり", "たる", "たれ"))
        if surf == "な":
            return starts(after, ("む", "ん", "まし", "ば", "まほし"))
    if item_id == "tsu_aux" and surf == "て":
        return starts(after, ("む", "ん", "まし", "ば", "けり", "ける", "けれ", "き", "し", "しか", "けむ", "けん", "たり", "たる"))
    if item_id == "ki_aux" and surf in ("し", "しか"):
        return surf == "しか" and starts(after, ("ば", "ど", "ども")) or surf == "し" and starts(after, RENTAI_NEXT)
    if item_id == "nari_assert_aux" and surf == "に":
        return False
    if item_id in ("su_aux", "sasu_aux", "shimu_aux") and fi == 1:
        return starts(after, ("給", "たまふ", "たまひ", "たまへ", "たまは", "けり", "ける", "けれ", "たり", "たる", "て", "き。", "しか"))
    if item_id in ("ru_aux", "raru_aux") and fi == 1:
        return starts(after, ("けり", "ける", "けれ", "たり", "たる", "て", "き。", "き」", "しか", "にけり", "にける", "つる", "つれ"))
    if item_id == "keri" and fi == 0:
        return starts(after, ("ず", "む", "ん", "ば"))
    return True


hits = defaultdict(list)
GOTO = {"ごとく": 1, "ごとし": 2, "ごとき": 3}
for r in ROWS:
    if r["作品名"] not in WORKS:
        continue
    text, ks, ke = full(r)
    pos_major = r["品詞"].split("-")[0]
    form_major = r["活用形"].split("-")[0]
    if pos_major == "助動詞" and r["語彙素"] in OWN:
        item_id = OWN[r["語彙素"]]
        key = r["原文キー"]
        rest = text[ks:]
        # 見出しが助動詞そのものなら、活用形は UniDic の判定に従う（語形が前方一致する最長のセル）
        fl = ["未然形", "連用形", "終止形", "連体形", "已然形", "命令形"]
        if form_major not in fl:
            continue
        cs = [(tr, fi, s) for tr, fi, s in item_cells(item_id) if fi == fl.index(form_major) and rest.startswith(s) and key.startswith(s[:len(key)])]
        if not cs:
            continue
        tr, fi, surf = max(cs, key=lambda c: len(c[2]))
        hits[(item_id, tr, fi, surf)].append((r, ks, surf))
        continue
    if pos_major not in ("動詞", "形容詞"):
        continue
    rest = text[ke:]
    if form_major == "連体形" and rest[:1] in "がの":
        for g, gfi in GOTO.items():
            if rest[1:].startswith(g) and (gfi != 2 or starts(rest[1 + len(g):], NEXT[gfi])):
                hits[("gotoshi_aux", "main", gfi, g)].append((r, ke + 1, g))
    for item_id, (need, typ) in CONN.items():
        want = form_major == need or (need == "終止形" and form_major == "連体形" and r["活用型"].startswith("文語ラ行変格"))
        if not want or (typ and not typ.search(r["活用型"])):
            continue
        if need == "終止形" and form_major == "連体形" and item_id == "nari_hearsay_aux":
            continue  # ラ変型＋なり は断定と区別しない
        if pos_major == "形容詞" and item_id in ("ru_aux", "raru_aux", "su_aux", "sasu_aux", "ri_aux"):
            continue
        cell = resolve_cell(item_id, rest)
        if not cell:
            continue
        tr, fi, surf = cell
        if not plausible(item_id, fi, surf, rest[len(surf):]):
            continue
        hits[(item_id, tr, fi, surf)].append((r, ke, surf))

existing = json.load(open(os.path.join(HERE, "..", "..", "data", "aux-examples.json"), encoding="utf-8"))
have = defaultdict(set)
for x in existing["records"]:
    have[(x["itemId"], x["track"], x["formIndex"])].add(x["work"])
    if "provenance" in x and "sampleId" in x["provenance"]:
        have["pos"].add((x["provenance"]["sampleId"], x["provenance"]["start"]))

PREF = ["源氏物語", "枕草子", "徒然草", "平家物語", "竹取物語", "伊勢物語", "土佐日記", "更級日記", "方丈記", "宇治拾遺物語",
        "大鏡", "十訓抄", "蜻蛉日記", "古今和歌集", "新古今和歌集", "紫式部日記", "堤中納言物語", "大和物語", "今昔物語集"]
out = []
summary = {}
for (item_id, tr, fi, surf), lst in sorted(hits.items()):
    cands, sentences = [], set()
    for r, pos, s in lst:
        text, _, _ = full(r)
        text2, pos2 = stitch(r, text, pos, BYSID)
        a, b = sentence_span(text2, pos2)
        sent = text2[a:b].lstrip("\u3000 ")
        if sent in sentences or len(sent) > 70 or len(sent) < 6:
            continue
        sentences.add(sent)
        cands.append(dict(sid=r["サンプル ID"], start=int(r["開始位置"]), work=r["作品名"], vol=r["巻名等"], kind=r["本文種別"],
                          key=r["原文キー"], keyForm=r["活用形"], keyType=r["活用型"], target=s,
                          sentence=text2[a:pos2] + "［" + s + "］" + text2[pos2 + len(s):b], len=len(sent)))
    cands.sort(key=lambda c: (PREF.index(c["work"]) if c["work"] in PREF else 99, c["len"]))
    # 作品をばらして per-cell 件
    picked, works = [], defaultdict(int)
    for c in cands:
        if works[c["work"]] >= 2:
            continue
        picked.append(c)
        works[c["work"]] += 1
        if len(picked) >= args.per_cell:
            break
    summary[f"{item_id} {tr} {fi} {surf}"] = len(cands)
    for c in picked:
        out.append(dict(item=item_id, track=tr, fi=fi, surf=ALIAS.get(item_id, {}).get(surf, surf), **c))

os.makedirs(args.out, exist_ok=True)
json.dump(out, open(os.path.join(args.out, "aux-candidates.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
json.dump(summary, open(os.path.join(args.out, "aux-candidate-summary.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(out), "candidates;", len(summary), "cells")
