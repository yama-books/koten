"""CHJ の KWIC の窓から用例の文を切り出す関数（build.py と同じ処理。expand.py・mine.py が使う）。"""
import re


def full(r):
    pre, key, post = r["原文前文脈"], r["原文キー"], r["原文後文脈"]
    return pre + key + post, len(pre), len(pre) + len(key)


def sentence_span(text, pos):
    a = text.rfind("#", 0, pos) + 1
    b = text.find("#", pos)
    return a, (len(text) if b < 0 else b)


def stitch(r, text, pos, BYSID):
    """同じサンプルの重なる窓をつないで、target を含む文を最後まで取る。"""
    for _ in range(12):
        a, b = sentence_span(text, pos)
        need_left = a == 0 or text.rfind("#", 0, a - 1) < 0
        need_right = b == len(text)
        if not (need_left or need_right):
            break
        grown = False
        for o in BYSID[r["サンプル ID"]]:
            if abs(int(o["開始位置"]) - int(r["開始位置"])) > 3000:
                continue
            t2 = o["原文前文脈"] + o["原文キー"] + o["原文後文脈"]
            lo = max(0, pos - 15)
            k = t2.find(text[lo:pos + 15])
            if k < 0:
                continue
            p2 = k + (pos - lo)
            gain_l, gain_r = p2 - pos, (len(t2) - p2) - (len(text) - pos)
            if (need_left and gain_l > 0) or (need_right and gain_r > 0):
                left = t2[:p2] if gain_l > 0 else text[:pos]
                right = t2[p2:] if gain_r > 0 else text[pos:]
                text, pos, grown = left + right, len(left), True
        if not grown:
            break
    return text, pos


MAXLEN = 46


def trim(ex, tpos, tlen):
    """長い文は target を含む「、」区切りのまとまりを中心に切り出す。"""
    if len(ex) <= MAXLEN + 6:
        return ex, tpos, False, False
    bounds = [0] + [m.end() for m in re.finditer("[、，]", ex)] + [len(ex)]
    segs = [(bounds[i], bounds[i + 1]) for i in range(len(bounds) - 1)]
    lo = hi = next(i for i, (a, b) in enumerate(segs) if a <= tpos < b)
    while segs[hi][1] < tpos + tlen:
        hi += 1
    while True:
        grew = False
        if lo > 0 and segs[hi][1] - segs[lo - 1][0] <= MAXLEN:
            lo, grew = lo - 1, True
        if hi < len(segs) - 1 and segs[hi + 1][1] - segs[lo][0] <= MAXLEN:
            hi, grew = hi + 1, True
        if not grew:
            break
    a, b = segs[lo][0], segs[hi][1]
    out = ex[a:b]
    if b < len(ex):
        out = out.rstrip("、，")
    return out, tpos - a, a > 0, b < len(ex)


def nth_pos(ex, target, n):
    k, f = -1, 0
    for _ in range(n + 1):
        k = ex.find(target, f)
        if k < 0:
            raise SystemExit(f"target #{n} not in {ex}")
        f = k + len(target)
    return k


def occurrence_of(ex, target, tpos):
    """画面の highlight() と同じ数え方（重ならない出現の何番目か）。"""
    occ, f = 0, 0
    while True:
        k = ex.find(target, f)
        if k < 0 or k >= tpos:
            break
        occ, f = occ + 1, k + len(target)
    if ex.find(target, f) != tpos:
        raise SystemExit(f"occurrence alignment failed: {ex} / {target}")
    return occ


def base_letters(t):
    """濁点・半濁点と読点を除き、踊り字（ゝゞ）を前の字に戻した文字列（校訂表記の補正がそれだけであることの確認用）。"""
    import unicodedata
    out = []
    for ch in unicodedata.normalize("NFD", t):
        if ch in "゙゚、，":
            continue
        out.append(out[-1] if ch in "ゝゞ" and out else ch)
    return "".join(out)
