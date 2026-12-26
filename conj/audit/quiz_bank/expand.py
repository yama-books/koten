"""活用判別モードの問題バンクに、収集済みの原資料の残りの用例を足す。

原資料（GitHub には複製しない）: Drive「活用表アプリ/runtime_v1_2026-09-19/
katsuyo_v0.4.18_internal_package_2026-09-20.zip」の data/ にある
verb_examples.json（360）・adjective_examples.json（140）・
adjectival_verb_examples.json（120）・auxiliary_examples.json（290）。
これまでの問題バンク（代表127例）はこの910例から選んだもので、残りの783例をここで足す。

方針（ユーザー指示 2026-12-12・13）:
- 収集した用例は承認済みとして採用する。高校生が明らかに答えられるものはそのまま出題する。
- 次のものは保留にする（問いの種類ごと）。
  - 活用形の問い: 語形が表の複数の行に当たり、直後の語からも活用形が決まらないもの
    （下二段の「え」の未然形と連用形、四段の終止形と連体形など）。
  - 活用の種類の問い: 同じ語に別の活用の種類があり、語形がどちらにも当たるもの
    （「しのぶ」。「しのぶれ」は上二段、「しのばず」は四段なので出題する）。
  - 両方の問い: 高校生に難しい語・複合語、見出しが確定しないもの（decisions.py の HARD）。
- 歌の本文で濁点のないものは、学習者に見せる表記（display）を濁点つきに直す（waka-display.json）。
  表記の直しに自信のないものは保留にする。

あとから集めた用例（supplement-2026-12.json、2026-12-25）:
- 用例の少ない活用形を補うもの。本文・活用形・問う語はこのファイルに持ち、--source の原資料には無い。
- 上と同じ規則を当てる。規則では決まらず、読んで決めたものは formDecided に理由を書く。

使い方:
  python conj/audit/quiz_bank/expand.py --source DIR [--check] [--report FILE]
  DIR は katsuyo_v0418/data を展開したフォルダ。--report には保留の理由つきの一覧を書き出す
  （CHJ の本文を含むのでリポジトリの外に置く）。
"""
import argparse
import json
import pathlib
import re
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from decisions import HARD, HEADING_FIX, DUAL, AUX_ITEM, BANK_WITHDRAWN, FORM_CORRECTED, FORM_OPEN, FORM_READ, FORM_READ_ASKED, HARD_NOTES  # noqa: E402
from reasons import fields  # noqa: E402
from rules import ADJ, ADJV, FORMS, QUOTE_KAKARI, ROWS, aux_table, compact, decided_by_context, verb_table  # noqa: E402
_adopt_path = pathlib.Path(__file__).with_name("adopted.json")
_adopt = json.loads(_adopt_path.read_text(encoding="utf-8")) if _adopt_path.exists() else {}
ADOPTED = {r["id"]: r for r in _adopt.get("adopt", [])}
# 利用者の判断で原資料の活用形を直したもの（id → {form, reason}）。
CORRECTED = {**{r["id"]: r for r in _adopt.get("correct", [])}, **FORM_CORRECTED}

ROOT = pathlib.Path(__file__).resolve().parents[3]
DATA = ROOT / "conj" / "data"
HERE = pathlib.Path(__file__).resolve().parent
BANK = DATA / "conjugation-quiz-bank-127.meta.json"
TEXTS = DATA / "conjugation-quiz-examples.json"
BATCH = "2026-12-collected"
SUPPLEMENT = json.loads((HERE / "supplement-2026-12.json").read_text(encoding="utf-8"))
DECIDED_ON = "2026-12-13"

ap = argparse.ArgumentParser()
ap.add_argument("--source", required=True)
ap.add_argument("--check", action="store_true", help="書き出さずに、出力が今のファイルと同じか確かめる")
ap.add_argument("--report")
args = ap.parse_args()

src = pathlib.Path(args.source)
ALL = []
for name in ["verb_examples.json", "adjective_examples.json", "adjectival_verb_examples.json", "auxiliary_examples.json"]:
    ALL += json.loads((src / name).read_text(encoding="utf-8"))["examples"]
assert len(ALL) == 910, len(ALL)
items = json.loads(subprocess.run(["node", str(HERE / "extract-items.cjs")], capture_output=True, check=True).stdout)
aux_items = {x["id"]: x for x in items if x["pos"] == "aux"}
waka = json.loads((HERE / "waka-display.json").read_text(encoding="utf-8"))
waka = {w["id"]: w for w in waka["records"]}

bank = json.loads(BANK.read_text(encoding="utf-8"))
texts = json.loads(TEXTS.read_text(encoding="utf-8"))
# 代表127例（とその本文）は、取り下げたもの（BANK_WITHDRAWN）を閉じ、二説ある活用形（FORM_OPEN）と解説（HARD_NOTES）を写すほかはそのまま残し、この増補分だけを作り直す。
base_records = [r for r in bank["records"] if r.get("batch") not in (BATCH, SUPPLEMENT["batch"])]
base_ids = {r["exampleId"] for r in base_records}
assert len(base_records) == 127
base_texts = [t for t in texts["records"] if t["exampleId"] in base_ids - set(BANK_WITHDRAWN)]
for r in base_records:
    if r["exampleId"] in BANK_WITHDRAWN:
        r.update({"publicEnabled": False, "holdReasons": [BANK_WITHDRAWN[r["exampleId"]]],
                  "quotationStatus": "pending", "finalComplianceStatus": "pending", "releaseQaStatus": "pending"})
    if r["exampleId"] in FORM_OPEN:
        candidates = list(FORM_OPEN[r["exampleId"]])
        r.update({"form": candidates[0], "formQuizEligible": False, "holdReasons": ["語形が " + "・".join(candidates) + " に当たり、説明が分かれる"],
                  "formCandidates": candidates, "hardNote": HARD_NOTES[r["exampleId"]]})

HARD_HOLD = "「難」の解説を付ける用例なので、活用形は問わない"


def kana_key(rec):
    """語形の比べ方をそろえる: 上一段・下一段の漢字の語幹は仮名に、助動詞の「ん」は「む」に。"""
    key = rec["normalizedKey"]
    kind = rec["conjugationType"]
    m = re.match(r"(.)行(上一段|下一段)活用$", kind)
    if m and re.match(r"[一-龥]", key):
        a, i, u, e, o = ROWS[m.group(1)]
        key = (i if m.group(2) == "上一段" else e) + key[1:]
    if rec["partOfSpeech"] == "auxiliary":
        key = key.replace("ん", "む")
    return key


def ending_for(rec, table):
    """語形 = 語幹 + 語尾。語形の末尾に当たる、その活用形の語尾（長いもの優先）を返す。"""
    key = kana_key(rec)
    reading = rec.get("targetReading")
    fi = FORMS.index(rec["form"])
    for k in [key, reading]:
        if not k:
            continue
        hits = sorted([e for e in table[fi] if k.endswith(e)], key=len, reverse=True)
        if hits:
            return k, hits[0]
    return key, None


def form_candidates(rec, table):
    key, e = ending_for(rec, table)
    if e is None:
        # 漢字だけで語尾が見えない（「来」「見」など）。すべての行が候補。
        return list(FORMS), None, key
    stem = key[: len(key) - len(e)]
    return [g for g in FORMS if any(stem + x == key for x in table[FORMS.index(g)])], stem, key


def type_ambiguous(rec, stem, key):
    if rec["partOfSpeech"] != "verb" or rec["lemma"] not in DUAL or stem is None:
        return False
    # 四段と二段（上二段・下二段）の対だけを比べる（忍ぶ: 四段・上二段、忘る・立つ・頼む: 四段・下二段）。
    m = re.match(r"(.)行(.+)活用$", rec["conjugationType"])
    alts = ["上二段", "下二段"] if m.group(2) == "四段" else ["四段"]
    for t in alts:
        kind = f"{m.group(1)}行{t}活用"
        if any(stem + x == key for row in verb_table(kind) for x in row):
            return True
    return False


# ---- 本文と位置 -----------------------------------------------------------
def shown_text(rec):
    if rec["work"].endswith("和歌集"):
        w = waka.get(rec["id"])
        if not w:
            return None, None, "歌の表記の確認なし"
        if not w.get("confident"):
            return w["excerpt"], w["target"], "歌の表記に自信なし"
        return w["excerpt"], w["target"], None
    ex = rec.get("displayQuotationExcerpt") or rec["quotationExcerpt"]
    tg = rec.get("displayTarget") or rec["originalTarget"]
    return ex, tg, None


def locate(rec, ex, tg):
    c, t = compact(ex), compact(tg)
    pos = [m.start() for m in re.finditer(re.escape(t), c)] if t else []
    occ = rec.get("displayTargetOccurrence", rec.get("targetOccurrence"))
    if len(pos) == 1:
        return pos[0], c, t, None
    if isinstance(occ, int) and 0 <= occ < len(pos):
        return pos[occ], c, t, occ
    anchor = compact(rec.get("anchor") or "")
    if anchor and c.count(anchor) == 1 and t in anchor:
        at = c.index(anchor) + anchor.index(t)
        if at in pos:
            return at, c, t, pos.index(at)
    return None, c, t, None


def lemma_of(rec):
    if rec["partOfSpeech"] == "auxiliary":
        return "なり" if rec["lemma"].startswith("なり") else rec["lemma"]
    return HEADING_FIX.get(rec["lemma"], rec["lemma"])


POS_KEY = {"verb": "verb", "adjective": "adjective", "adjectivalVerb": "adjectivalVerb", "auxiliary": "auxiliary"}
new_meta, new_texts, report = [], [], []
SOLE = {}  # 用例 id → 語形が活用表の1つの活用形だけに当たるか（reasons.py の level_of）。
base_form = {r["exampleId"]: r["form"] for r in base_records}


def table_of(rec):
    """活用表と活用の種類。"""
    pos, kind = rec["partOfSpeech"], rec["conjugationType"]
    if pos == "verb":
        if kind == "サ行変格活用" and rec["lemma"].endswith("ず"):
            return [["ぜ"], ["じ"], ["ず"], ["ずる"], ["ずれ"], ["ぜよ"]], kind
        return verb_table(kind), kind
    if pos == "adjective":
        return ADJ[kind], kind
    if pos == "adjectivalVerb":
        return ADJV[kind], kind
    item = aux_items[AUX_ITEM[rec["lemma"]]]
    return aux_table(item), item["kind"]


for rec in ALL:
    if rec["id"] in base_ids:
        rec = {**rec, "form": base_form[rec["id"]]}
        SOLE[rec["id"]] = len(form_candidates(rec, table_of(rec)[0])[0]) == 1
        continue
    fix = CORRECTED.get(rec["id"])
    if fix:
        rec = {**rec, "form": fix["form"]}
    if rec["id"] in FORM_READ:
        rec = {**rec, "form": FORM_READ[rec["id"]]}
    pos = rec["partOfSpeech"]
    table, kind = table_of(rec)
    hold_form, hold_type, both = [], [], []
    if rec["lemma"] in HARD:
        both.append("難しい語・複合語: " + HARD[rec["lemma"]])
    if rec["id"] in BANK_WITHDRAWN:
        both.append(BANK_WITHDRAWN[rec["id"]])
    ex, tg, text_problem = shown_text(rec)
    if text_problem:
        both.append(text_problem)
    at = None
    if ex is not None:
        at, c, t, occ = locate(rec, ex, tg)
        if at is None:
            both.append("問う語の位置が決まらない")
    cands, stem, key = form_candidates(rec, table)
    SOLE[rec["id"]] = len(cands) == 1
    if FORMS.index(rec["form"]) not in [FORMS.index(g) for g in cands] and stem is not None:
        both.append("語形が表の行に当たらない")
    if rec["id"] in FORM_READ:
        if rec["id"] not in FORM_READ_ASKED:
            hold_form.append(HARD_HOLD)
    elif at is not None and len(cands) > 1:
        before, after = c[:at], c[at + len(t):]
        if (rec["form"] == "終止形" and "連体形" in cands and after[:1] == "と"
                and QUOTE_KAKARI.search(re.split(r"[。「」]", before)[-1])):
            hold_form.append("引用の中に疑問語・係助詞があり、結びの連体形とも読める（学校で教える係り結びと異なるため、活用形の問いから外す）")
        elif rec["id"] not in FORM_CORRECTED and not decided_by_context(rec["form"], cands, before, after):
            hold_form.append("語形が " + "・".join(cands) + " に当たり、直後の語からも決まらない")
        elif rec["id"] in FORM_OPEN:
            hold_form.append("疑問語の結びで、終止形とも連体形とも説明される")
    if type_ambiguous(rec, stem, key):
        hold_type.append("別の活用の種類にも同じ語形がある")
    # 利用者が保留の一覧（確認ページ）で採用したものは、その問いの保留を解く（adopted.json）。
    picked = ADOPTED.get(rec["id"], {})
    adopted = []
    if at is not None:
        if picked.get("form") and (both or hold_form):
            adopted.append("form")
        if picked.get("type") and (both or hold_type):
            adopted.append("type")
    form_ok = "form" in adopted or (not both and not hold_form)
    type_ok = "type" in adopted or (not both and not hold_type)
    kept = [] if adopted else None
    if adopted:
        kept = ([] if ("form" in adopted and "type" in adopted) else both) \
            + ([] if "form" in adopted else hold_form) + ([] if "type" in adopted else hold_type)
    public = form_ok or type_ok
    gate = "approved" if public else "pending"
    attention = bool(rec["attentionNote"])
    positions = len(re.findall(re.escape(t), c)) if ex is not None and t else 0
    meta = {
        "exampleId": rec["id"], "batch": BATCH, "partOfSpeech": POS_KEY[pos], "lemma": lemma_of(rec),
        "conjugationType": kind, "series": rec["series"] or None, "form": rec["form"],
        "classification": "attention" if attention else "standard",
        "difficulty": "attention" if attention else "standard",
        "formQuizEligible": form_ok, "typeQuizEligible": type_ok,
        "reviewStatus": "user-adopted" if adopted else "rule-screened", "humanApprovalStatus": "approved" if public else "pending",
        "publicEnabled": public,
        "positionStrategy": "unique" if positions == 1 else "occurrence",
        "targetOccurrence": None if positions == 1 else (occ if ex is not None else None),
        "hasAttentionNote": attention,
        "holdReasons": kept if adopted else both + hold_form + hold_type,
        **({"formCandidates": list(FORM_OPEN[rec["id"]])} if rec["id"] in FORM_OPEN else {}),
        **({"hardNote": HARD_NOTES[rec["id"]]} if rec["id"] in HARD_NOTES else {}),
        **({"adoptedOver": both + hold_form + hold_type, "adoptedFor": adopted} if adopted else {}),
        **({"formCorrectedFrom": fix["from"], "formCorrectionReason": fix["reason"]} if fix else {}),
        "quotationStatus": gate, "finalComplianceStatus": gate, "releaseQaStatus": gate,
    }
    assert rec["id"] not in FORM_OPEN or (not form_ok and type_ok and rec["form"] in FORM_OPEN[rec["id"]]), rec["id"]
    assert rec["id"] not in FORM_READ or (form_ok == (rec["id"] in FORM_READ_ASKED) and type_ok), rec["id"]
    new_meta.append(meta)
    report.append({**meta, "excerpt": ex, "target": tg, "key": rec["normalizedKey"]})
    if public:
        text = {"exampleId": rec["id"], "quotationExcerpt": rec["quotationExcerpt"], "originalTarget": rec["originalTarget"]}
        if ex != rec["quotationExcerpt"] or tg != rec["originalTarget"]:
            text["display"] = {"excerpt": ex, "target": tg,
                               "orthography": "濁点を補い、踊り字を展開し、仮名遣いを歴史的仮名遣いに揃えた校訂表記"}
        if positions != 1:
            text["targetOccurrence"] = occ
        if pos == "auxiliary" and lemma_of(rec) == "なり":
            text["itemId"] = AUX_ITEM[rec["lemma"]]
        text.update({"source": rec["work"], "sampleId": rec["sampleId"], "start": rec["start"],
                     "quotationStatus": "approved", "finalComplianceStatus": "approved", "releaseQaStatus": "approved"})
        new_texts.append(text)

# ---- あとから集めた用例 ---------------------------------------------------
sup_meta = []
for rec in SUPPLEMENT["records"]:
    pos = rec["partOfSpeech"]
    if pos == "auxiliary":
        table, kind = aux_table(aux_items[rec["itemId"]]), aux_items[rec["itemId"]]["kind"]
    else:
        kind = rec["conjugationType"]
        table = verb_table(kind) if pos == "verb" else ADJV[kind]
    ex, tg, occ = rec.get("display") or rec["excerpt"], rec["target"], rec["occurrence"]
    c, t = compact(ex), compact(tg)
    starts = [m.start() for m in re.finditer(re.escape(t), c)]
    at = starts[occ]
    cands, stem, key = form_candidates({**rec, "conjugationType": kind, "normalizedKey": t}, table)
    SOLE[rec["id"]] = len(cands) == 1
    assert stem is not None and rec["form"] in cands, rec["id"]
    assert rec["lemma"] not in HARD and not type_ambiguous({**rec, "conjugationType": kind}, stem, key), rec["id"]
    disputed, read = "formHeld" in rec, rec["id"] in FORM_READ
    assert ("formCandidates" in rec) == disputed and not (disputed and read), rec["id"]
    assert not read or rec["form"] == FORM_READ[rec["id"]], rec["id"]
    hold_form = [rec["formHeld"]] if disputed else [HARD_HOLD] if read else []
    settled = decided_by_context(rec["form"], cands, c[:at], c[at + len(t):])
    # 規則で決まらないものには、読んで決めた理由か、活用形を問わない理由のどちらかが要る。
    assert settled or hold_form or rec.get("formDecided"), rec["id"]
    sup_meta.append({
        "exampleId": rec["id"], "batch": SUPPLEMENT["batch"], "partOfSpeech": pos, "lemma": rec["lemma"],
        "conjugationType": kind, "series": None, "form": rec["form"],
        "classification": "standard", "difficulty": "standard",
        "formQuizEligible": not hold_form, "typeQuizEligible": True,
        "reviewStatus": "ai-judged", "humanApprovalStatus": "approved", "publicEnabled": True,
        "positionStrategy": "unique" if len(starts) == 1 else "occurrence",
        "targetOccurrence": None if len(starts) == 1 else occ,
        "hasAttentionNote": False, "holdReasons": hold_form,
        # 活用形に異説があるもの。画面では活用の種類だけを問う。文中の活用形は、特定できないと書く。
        **({"formDisputed": True, "formCandidates": rec["formCandidates"]} if disputed else {}),
        **({"hardNote": HARD_NOTES[rec["id"]]} if hold_form else {}),
        **({"formDecidedBy": rec["formDecided"]} if "formDecided" in rec else {}),
        "quotationStatus": "approved", "finalComplianceStatus": "approved", "releaseQaStatus": "approved",
    })
    new_texts.append({
        "exampleId": rec["id"], "quotationExcerpt": rec["excerpt"], "originalTarget": tg,
        **({"display": {"excerpt": ex, "target": tg,
                        "orthography": "濁点を補い、踊り字を展開し、仮名遣いを歴史的仮名遣いに揃えた校訂表記"}} if "display" in rec else {}),
        **({"targetOccurrence": occ} if len(starts) != 1 else {}),
        **({"itemId": rec["itemId"]} if "itemId" in rec else {}),
        "source": rec["work"], "sampleId": rec["sampleId"], "start": rec["start"],
        "quotationStatus": "approved", "finalComplianceStatus": "approved", "releaseQaStatus": "approved",
    })

records = base_records + new_meta + sup_meta
assert len({r["exampleId"] for r in records}) == len(records)
published = {r["exampleId"] for r in records if r["publicEnabled"]}
count = lambda key: {k: sum(1 for r in records if r[key] == k) for k in sorted({r[key] for r in records})}
bank["records"] = records
bank["counts"] = {
    "total": len(records), "partOfSpeech": count("partOfSpeech"), "classification": count("classification"),
    "publicEnabled": len(published),
    "representative": len(base_records),
    "collected2026_12": {
        "total": len(new_meta), "publicEnabled": sum(r["publicEnabled"] for r in new_meta),
        "formQuizEligible": sum(r["formQuizEligible"] for r in new_meta),
        "typeQuizEligible": sum(r["typeQuizEligible"] for r in new_meta),
        "held": sum(not r["publicEnabled"] for r in new_meta),
    },
    "supplement2026_12": {
        "total": len(sup_meta), "publicEnabled": sum(r["publicEnabled"] for r in sup_meta),
        "formQuizEligible": sum(r["formQuizEligible"] for r in sup_meta),
        "typeQuizEligible": sum(r["typeQuizEligible"] for r in sup_meta),
        "formDisputed": sum(r.get("formDisputed", False) for r in sup_meta),
    },
}
bank["publicationBoundary"]["collectedApproval"] = {
    "decidedBy": "user", "decidedOn": "2026-12-12", "batch": BATCH,
    "scope": "収集済みの原資料910例のうち代表127例以外の783例。規則で保留にしたもの（holdReasons）は問いの種類ごとに出題しない。",
    "basis": "ユーザー指示（2026-12-12・13）：収集した語彙は承認として扱う。判断が要るもの・難しいものは保留。",
}
bank["publicationBoundary"]["supplementApproval"] = {
    "decidedBy": SUPPLEMENT["decidedBy"], "decidedOn": SUPPLEMENT["decidedOn"], "batch": SUPPLEMENT["batch"],
    "scope": "用例の少ない活用形を補うために集めた用例。活用形などの判定は AI が本文を読んだもので、辞書・注釈書・人の目では未確認。",
    "basis": "ユーザー指示（2026-12-25）：判定済みの用例をアプリに入れる。語や品詞に異説があるものは入れない。助動詞は確定していて活用形だけに異説があるもの（formDisputed）は、活用形・終止形の問いから外して載せる。",
}
bank["publicationBoundary"]["withdrawn"] = {
    "decidedBy": "user", "decidedOn": "2026-12-25", "ids": sorted(BANK_WITHDRAWN),
    "reason": "一語の形容詞「あらまほし」と取るのがふつうの用例を、助動詞「まほし」の問題から取り下げる。",
}
assert not set(BANK_WITHDRAWN) & published, set(BANK_WITHDRAWN) & published
texts["records"] = base_texts + new_texts
order = {r["exampleId"]: i for i, r in enumerate(records)}
# 活用形を問う用例に、答え合わせの理由と、出し始めるレベルを付ける（reasons.py）。
text_of = {t["exampleId"]: t for t in texts["records"]}
for r in records:
    for key in ("formReason", "formReasonTag", "formTier", "formLevel"):
        r.pop(key, None)
    if not (r["publicEnabled"] and r["formQuizEligible"]):
        continue
    t = text_of[r["exampleId"]]
    shown = t.get("display") or {"excerpt": t["quotationExcerpt"], "target": t["originalTarget"]}
    body, word = compact(shown["excerpt"]), compact(shown["target"])
    starts = [m.start() for m in re.finditer(re.escape(word), body)]
    r.update(fields(r["exampleId"], r["form"], body, word, starts[t.get("targetOccurrence", r.get("targetOccurrence")) or 0], SOLE[r["exampleId"]]))
texts["records"].sort(key=lambda t: order[t["exampleId"]])
assert [t["exampleId"] for t in texts["records"]] == [r["exampleId"] for r in records if r["publicEnabled"]]

out_bank = json.dumps(bank, ensure_ascii=False, indent=2) + "\n"
out_texts = json.dumps(texts, ensure_ascii=False, indent=2) + "\n"
if args.check:
    same = BANK.read_text(encoding="utf-8") == out_bank and TEXTS.read_text(encoding="utf-8") == out_texts
    print("check:", "一致" if same else "不一致")
    sys.exit(0 if same else 1)
BANK.write_text(out_bank, encoding="utf-8", newline="\n")
TEXTS.write_text(out_texts, encoding="utf-8", newline="\n")
if args.report:
    pathlib.Path(args.report).write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
c = bank["counts"]["collected2026_12"]
print(f"増補 {c['total']} 例: 出題 {c['publicEnabled']}（活用形 {c['formQuizEligible']}・種類 {c['typeQuizEligible']}）、保留 {c['held']}")
c = bank["counts"]["supplement2026_12"]
print(f"追加 {c['total']} 例: 活用形 {c['formQuizEligible']}・種類 {c['typeQuizEligible']}")
