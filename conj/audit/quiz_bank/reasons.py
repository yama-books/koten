"""活用形の問いの答え合わせに出す「理由」と、出し始めるレベルを作る。expand.py と drill.py で共用する。

直後の語だけで決まるものは規則で作り、係り結び・離れた語に係るもの・歌の切れ目などは、本文を読んで確かめた一覧から引く。
どちらにも当たらない用例は、誤った理由を出さないよう、生成を止める（ValueError）。

難しさ（tier）: 1 = 直後の語や言い切りで素直に決まる。2 = 助詞の上の連体形、係り結び、ラ変型の連体形など。
3 = ふつうの規則からは見つけにくいもの。これと、語形が活用表の1か所だけに当たるか（sole）から、
活用形の問いで出し始めるレベル（formLevel、1〜6）を決める。段の中身は level_of を見る。
"""
import re

KANJI = r"[一-龥々〻]+"

# 用例 id → 結びを求める係助詞（言い切りの形が連体形になる理由）。本文を読んで確かめたもの。
MUSUBI = {
    **dict.fromkeys(["adj-017", "aux-151", "aux-211", "aux-273", "aux-280", "aux-282", "aux-328", "aux-330", "aux-332", "aux-333",
                     "aux-334", "aux-335", "aux-359", "aux-364", "aux-mahoshi-006", "aux-mahoshi-015", "aux-ri-004", "aux-tashi-011",
                     "aux-zu-018", "word-oshi-007", "word-katashi-003", "verb-226", "verb-227", "verb-228", "verb-233", "verb-234",
                     "verb-235", "verb-238", "verb-239", "verb-240"], "ぞ"),
    "aux-275": "なむ",
    **dict.fromkeys(["aux-012", "aux-013", "aux-015", "aux-242", "aux-246", "aux-249", "aux-255", "aux-266", "aux-270",
                     "aux-beshi-006", "adj-094", "verb-232"], "や"),
    **dict.fromkeys(["aux-126", "aux-184", "aux-mu-002", "verb-236"], "か"),
}
# 結びが「らし」のもの（連体形・已然形とも「らし」で形が変わらない）と、「なんぞ」の「ぞ」を受けるもの。
MUSUBI_HARD = {"aux-328", "aux-330", "aux-332", "aux-333", "aux-334", "aux-335", "aux-338", "aux-zu-018", "word-katashi-003"}

# 用例 id → 連用形が係る用言（本文での形）。DISTANT は間に別の語が入るもの。
YOGEN = {
    "adj-004": "思ひ", "adj-005": "開け", "adj-006": "なりゆく", "adj-078": "みえ", "adj-079": "とどまり", "adj-080": "苦しき",
    "adjv-077": "あひ", "adjv-079": "語らふ", "adjv-083": "苦しげなる", "adjv-091": "いふ", "adjv-094": "照り", "adjv-095": "まかで",
    "adjv-096": "うるはし", "aux-070": "見え", "aux-115": "思し", "aux-beshi-010": "慎む", "aux-maji-009": "頼もしげなき",
    "aux-maji-010": "見え", "aux-tashi-008": "覚え", "aux-mahoshi-010": "をかし", "aux-gotoshi-005": "すれ",
}
DISTANT = {"adj-008": "側め", "adjv-082": "見え", "adjv-084": "すべら", "adjv-085": "案ずる", "adjv-090": "遷り"}
# 用例 id →（間に入る助詞, 係る用言）
ACROSS = {
    "adjv-081": ("のみ", "見ゆる"), "adjv-092": ("や", "はべる"), "aux-mahoshi-009": ("のみ", "思ひ"), "aux-069": ("も", "あら"),
    "aux-171": ("も", "なき"), "aux-beshi-009": ("も", "あら"), "aux-nari-assert-003": ("も", "あら"),
}
# 直後の漢字の並びから、体言だけを取り出せないもの。
NOUN = {
    "adj-022": "か（香）", "verb-192": "人", "adjv-068": "物", "aux-394": "事", "aux-tari-comp-018": "事", "word-izu-008": "事",
    "word-urameshi-001": "人", "aux-tari-comp-017": "かたゐ", "word-inu-007": "かほ", "adj-020": "みやび", "aux-014": "通ひ路",
    "aux-tari-comp-004": "しがらみ", "aux-nari-assert-005": "うつの山", "adj-063": "ね（音）", "aux-080": "おとな", "word-ou-003": "富草",
    "word-todomu-003": "契り",
}
KANA_NOUN = re.compile(r"こと|もの|ほど|ところ|さま|やう|をり|ころ|かぎり|かた(?!り)|ほか|ついで|わざ|すなはち")

OPEN = "ここで文を言い切っているので、終止形です。"
# 規則では作らないもの。用例 id →（吹き出しの語, 吹き出しの続き, 文, 段階）
READ = {
    "verb-046": ("ば", "に続く", "仮定条件の「ば」（もし〜なら）に続くので、未然形です。「ばや」は「ば」に係助詞「や」が付いた形です。", 2),
    "adj-112": ("なむ", "に続く", "「〜てほしい」と願う終助詞「なむ」に続くので、未然形です。", 2),
    "adj-002": ("", "中止法", "ここで文をいったん止めて、あとに続けているので、連用形です（中止法）。", 2),
    "adj-016": ("", "言い切り", "「馴れてはよしや」でいったん文が切れます。文末の「や」は終止形に付くので、終止形です。", 3),
    "adj-086": ("", "言い切り", "歌の終わりで文を言い切っているので、終止形です。", 3),
    "aux-078": ("", "言い切り", "終助詞「かし」の前で文を言い切っているので、終止形です。", 2),
    "word-kanasi-008": ("", "言い切り", "終助詞「な」の前で文を言い切っているので、終止形です。", 2),
    "aux-336": ("", "言い切り", "詠嘆の「も」の前で文を言い切っているので、終止形です。", 3),
    "aux-337": ("", "言い切り", "歌の途中ですが、ここで意味が切れるので、終止形です（句切れ）。", 3),
    "aux-260": ("", "言い切り", "歌の途中ですが、ここで意味が切れるので、終止形です（句切れ）。", 3),
    "aux-tashi-005": ("", "言い切り", "ここで一つの文が終わり、次の文に移っているので、終止形です。", 2),
    "aux-120": ("", "言い切り", "「あるまじ」と言い切った言葉を、そのまま「の」で受けているので、終止形です。", 3),
    "verb-366": ("とも", "に続く", "逆接の仮定を表す接続助詞「とも」に続くので、終止形です。", 2),
    "aux-128": ("なり", "に続く", "断定の助動詞「なり」に続くので、連体形です。「なめり」は「なるめり」がつづまった形です。", 3),
    "aux-tsu-018": ("に", "に続く", "助詞「に」に続くので、連体形です。", 2),
    "aux-zu-030": ("形", "で決まる", "「ざる」は「ず」の連体形にだけ出てくる形です。文末の「や」はふつう終止形に付きますが、ここでは連体形に付いています。", 3),
    "aux-152": ("", "連体止め", "「まほしき」は連体形にだけ出てくる形です。ここでは、文を連体形で言い切っています（連体止め）。", 3),
    "verb-207": ("の", "を受ける", "「車の」の「の」は主語を示します。この「の」を受ける文末なので、係助詞がなくても連体形です。", 3),
    "word-hisashi-009": ("の", "を受ける", "「事の」の「の」は主語を示します。この「の」を受ける文末なので、係助詞がなくても連体形です。", 3),
    "verb-343": ("", "命令", "「稲」と「往ね」（去れ）の掛詞です。「てふ」は「といふ」がつづまった形で、その前で命令を言い切っているので、命令形です。", 3),
    **dict.fromkeys(["verb-314", "verb-342", "verb-344"], ("", "命令", "「そうするなら、すればよい」と成り行きに任せて言い切る形なので、命令形です。", 2)),
}

# 形ごとに、直後の字の並び → (語, 種別, 段階)。上から順に当てる。
AUX, PARTICLE = "助動詞", "接続助詞"
AFTER = {
    "未然形": [
        (r"ざら|ざり|ざる|ざれ|ず|ぬ|ね", "ず", AUX), (r"(?:む|ん)ず[るれ]?", "むず", AUX), (r"む|ん|め", "む", AUX),
        (r"ばや", "ばや", "終助詞"), (r"ば", "ば", "仮定"), (r"じ", "じ", AUX), (r"まほし[きくか]?", "まほし", AUX),
        (r"ましか|まし|ませ", "まし", AUX), (r"で", "で", "打消の接続助詞"), (r"しめ|しむ", "しむ", AUX), (r"させ|さす", "さす", AUX),
        (r"せ|す", "す", AUX), (r"られ|らる", "らる", AUX), (r"れ|る", "る", AUX),
    ],
    "連用形": [
        (r"て(?=[きけむん])", "つ", AUX), (r"て", "て", PARTICLE), (r"つつ", "つつ", PARTICLE), (r"つ[るれ]?", "つ", AUX),
        (r"けり|ける|けれ|けら", "けり", AUX), (r"けむ|けん|けめ", "けむ", AUX), (r"して", "して", PARTICLE), (r"しか|し|き", "き", AUX),
        (r"せ(?=ば)", "き", AUX), (r"ながら", "ながら", PARTICLE), (r"たり|たる|たれ|たら", "たり", AUX), (r"たし|たき|たく|たけれ", "たし", AUX),
        (r"に(?=[きけし]|たり)|な(?=[むん])|ぬ[るれ]?", "ぬ", AUX), (r"候[ふへひは]|給[ふへひは]|奉[るりれら]|はべ[るりれら]", "", "補助動詞"),
    ],
    "終止形": [
        (r"べし|べき|べく|べから|べかり|べかる|べけれ", "べし", AUX), (r"らむ|らん|らめ", "らむ", AUX), (r"らし", "らし", AUX),
        (r"めり|める|めれ", "めり", AUX), (r"まじ[きくか]?|まじけれ", "まじ", AUX), (r"なり|なる|なれ", "なり", "伝聞・推定の助動詞"),
    ],
}
RAHEN = [(r"べ", "べし"), (r"ら[むん]", "らむ"), (r"らし", "らし"), (r"まじ", "まじ"), (r"め[りるれ]", "めり")]
PARTICLES = ["ものを", "ものか", "かな", "より", "まで", "ばかり", "を", "に", "が", "の", "は", "も", "ぞ", "か"]


def _follow(kind, lemma, surface, form, tier=1):
    word = f"{kind}「{lemma}」" + (f"の「{surface}」" if surface != lemma else "")
    return lemma, "に続く", f"{word}に続くので、{form}です。", tier


def _noun(rid, after):
    if rid in NOUN:
        return NOUN[rid]
    m = re.match(KANJI, after) or KANA_NOUN.match(after)
    return m.group(0) if m else None


# レベル3で出す、助動詞以外の続き方（同じ語形が表の2か所以上にあるもの）。
PLAIN_HEADS = {"体言", "用言", "補助動詞", "て", "つつ", "して", "ながら", "で"}


def level_of(form, head, tail, tier, sole, quoted):
    """活用形の問いで、この用例を出し始めるレベル。sole は、語形が活用表の1つの活用形だけに当たること、quoted は、引用の「と」の前で言い切ること。

    1 = 「ず」「ど・ども」に続くものと、係り結びのない言い切り。2 = 活用表の形だけで決まるもの。
    3 = 体言・用言・「て」などに続くもの、引用の「と」の前の言い切り、命令、活用表の形でも確かめられる係り結び。
    4 = 助動詞の接続で決まるものと、係助詞を手がかりにしないと決まらない係り結び。
    5 = 「ば」、助詞の上の連体形、ラ変型の連体形、二つの「なり」（表の形と、ほかの手がかりを合わせる）。
    6 = 離れた用言にかかるもの、「らし」の結び、文の切れ目や命令と見分けにくいものなど。
    """
    if tier == 3:
        return 6
    if tail == "の結び":
        return 3 if sole else 4
    if head == "用言" and tier == 2:
        return 6  # 離れた用言にかかるもの、助詞をはさむもの。
    if head == "ば":
        return 6 if tier == 2 else 5
    if head == "なり":
        return 5
    if tier == 2 and (not head or head in ("なむ", "とも")):
        return 6  # 「、」の前の言い切り、成り行きに任せる命令、終助詞「なむ」など。
    if tier == 2:
        return 3 if sole and head in PARTICLES else 5
    if tail == "言い切り" and not quoted or (head, form) in (("ず", "未然形"), ("ど", "已然形"), ("ども", "已然形")):
        return 1
    if sole:
        return 2
    return 3 if head in PLAIN_HEADS or not head else 4


def fields(rid, form, text, word, at, sole):
    """用例の記録に足す項目。text は空白を除いた本文、at は問う語の開始位置。

    formReason は採点結果に添える文、formReasonTag は表の吹き出しに出す短い語（「ず に続く」。空白の前は続く相手の語）。
    formLevel は、活用形の問いで出し始めるレベル。
    """
    head, tail, reason, tier = explain(rid, form, text[:at], word, text[at + len(word):])
    level = level_of(form, head, tail, tier, sole, reason.startswith("引用の"))
    if level == 2:
        reason += f"活用表でも、この形は{form}だけです。"
    return {"formReason": reason, "formReasonTag": f"{head} {tail}".strip(), "formLevel": level}


def explain(rid, form, before, word, after):
    """(吹き出しの語, 吹き出しの続き, 文, 段階)。before・after は空白を除いた前後の本文。"""
    if rid in READ:
        return READ[rid]
    if rid in MUSUBI:
        assert form == "連体形" and MUSUBI[rid].replace("なむ", "な") in before, rid
        return MUSUBI[rid], "の結び", f"係助詞「{MUSUBI[rid]}」の結びなので、連体形です。", 3 if rid in MUSUBI_HARD else 2
    after = after.lstrip("＞")
    sentence = re.split(r"[。「」『』]", before)[-1]
    if form in ("未然形", "連用形", "終止形"):
        if rid in YOGEN:
            assert after.startswith(YOGEN[rid]) or rid == "adj-005", rid
            return "用言", "に続く", f"用言「{YOGEN[rid]}」に続くので、連用形です。", 1
        if rid in DISTANT:
            return "用言", "にかかる", f"あとに出てくる用言「{DISTANT[rid]}」にかかるので、連用形です。", 2
        if rid in ACROSS:
            particle, verb = ACROSS[rid]
            assert after.startswith(particle + verb), rid
            return "用言", "に続く", f"助詞「{particle}」をはさんで用言「{verb}」に続くので、連用形です。", 2
        if form == "連用形" and after[:1] == "、":
            return "", "中止法", "ここで文をいったん止めて、あとに続けているので、連用形です（中止法）。", 1
        for pattern, lemma, kind in AFTER[form]:
            m = re.match(pattern, after)
            if not m:
                continue
            surface = m.group(0)
            if kind == "仮定":
                return "ば", "に続く", "仮定条件の「ば」（もし〜なら）に続くので、未然形です。", 2 if word in ("せ", "ましか", "ませ") else 1
            if kind == "補助動詞":
                return kind, "に続く", f"補助動詞「{surface}」に続くので、連用形です。", 1
            return _follow(kind, lemma, surface, form, 2 if surface == "せ" and lemma == "き" else 1)
        if form == "終止形" and after[:1] == "と":
            return "", "言い切り", "引用の「と」の前で文を言い切っているので、終止形です。", 1
        if form == "終止形" and after[:1] == "、":
            return "", "言い切り", "「、」が付いていますが、ここで一つの文が終わっているので、終止形です。", 2
        if form == "終止形" and after[:1] in ("", "。", "」"):
            return "", "言い切り", OPEN, 1
    if form == "連体形":
        for pattern, lemma in RAHEN:
            if re.match(pattern, after):
                assert word.endswith(("かる", "ざる", "たる")), rid
                return lemma, "に続く", f"ラ変型に活用する語は、助動詞「{lemma}」に続くとき連体形になります（ほかの語なら終止形です）。", 2
        if re.match(r"なり|なる", after):
            return _follow("断定の助動詞", "なり", after[:2], form, 2)
        if re.match(r"に(?:や|てぞ)", after):
            return _follow("断定の助動詞", "なり", "に", form, 2)
        for particle in PARTICLES[:2]:
            if after.startswith(particle) and not after.startswith("ものかな"):
                return _follow("助詞", particle, particle, form, 2)
        noun = _noun(rid, after)
        if noun:
            return "体言", "に続く", f"体言「{noun}」に続くので、連体形です。", 1
        for particle in PARTICLES[2:]:
            if after.startswith(particle):
                return _follow("助詞", particle, particle, form, 2)
    if form == "已然形":
        if after.startswith("ば"):
            return "ば", "に続く", "確定条件の「ば」（〜ので・〜と）に続くので、已然形です。", 1
        m = re.match(r"ども?", after)
        if m:
            return _follow("逆接の接続助詞", m.group(0), m.group(0), form)
        if "こそ" in sentence:
            return "こそ", "の結び", "係助詞「こそ」の結びなので、已然形です。", 3 if rid in MUSUBI_HARD else 2
    if form == "命令形":
        if word.endswith("なかれ"):
            return "", "禁止", "「〜してはいけない」と禁止して言い切る形なので、命令形です。", 1
        if after.startswith("かし"):
            return "", "命令", "念を押す終助詞「かし」の前で、命令や願いを言い切っているので、命令形です。", 1
        return "", "命令", "命令や願いを言い切る形なので、命令形です。", 2 if word == "たれ" else 1
    raise ValueError(f"理由を作れない: {rid} {form} {before[-20:]}[{word}]{after[:12]}")
