(function(global){
  "use strict";

  const STORAGE_KEY="conjRangePreferences";
  const VERSION=1;
  const PRESETS=["all","verb","adjective","aux","custom"];
  const VERB_FAMILIES=[
    "yodan",
    "kami_ichidan",
    "kami_nidan",
    "shimo_ichidan",
    "shimo_nidan",
    "ka_hen",
    "sa_hen",
    "na_hen",
    "ra_hen"
  ];
  const ADJECTIVE_FAMILIES=["ku","shiku","nari","tari"];

  function uniqueStrings(value){
    if(!Array.isArray(value)) return [];
    const seen=new Set();
    const result=[];
    for(const entry of value){
      if(typeof entry!=="string" || !entry || seen.has(entry)) continue;
      seen.add(entry);
      result.push(entry);
    }
    return result;
  }

  function verbFamily(item){
    if(!item || item.pos!=="verb") return null;
    const kind=String(item.kind||"");
    if(kind.includes("上一段活用")) return "kami_ichidan";
    if(kind.includes("上二段活用")) return "kami_nidan";
    if(kind.includes("下一段活用")) return "shimo_ichidan";
    if(kind.includes("下二段活用")) return "shimo_nidan";
    if(kind.includes("四段活用")) return "yodan";
    if(kind.includes("カ行変格活用") || kind==="カ変") return "ka_hen";
    if(kind.includes("サ行変格活用") || kind==="サ変") return "sa_hen";
    if(kind.includes("ナ行変格活用") || kind==="ナ変") return "na_hen";
    if(kind.includes("ラ行変格活用") || kind==="ラ変") return "ra_hen";
    return null;
  }

  function adjectiveFamily(item){
    if(!item) return null;
    const kind=String(item.kind||"");
    if(item.pos==="adj"){
      if(kind.includes("シク活用")) return "shiku";
      if(kind.includes("ク活用")) return "ku";
      return null;
    }
    if(item.pos==="adjv"){
      if(kind.includes("タリ活用")) return "tari";
      if(kind.includes("ナリ活用")) return "nari";
    }
    return null;
  }

  function auxiliaryIds(items){
    return uniqueStrings((items||[]).filter(item=>item?.pos==="aux").map(item=>String(item.id||"")));
  }

  function expandPreset(preset,items){
    switch(preset){
      case "verb":
        return {verbFamilies:[...VERB_FAMILIES],adjectiveFamilies:[],auxiliaryItemIds:[]};
      case "adjective":
        return {verbFamilies:[],adjectiveFamilies:[...ADJECTIVE_FAMILIES],auxiliaryItemIds:[]};
      case "aux":
        return {verbFamilies:[],adjectiveFamilies:[],auxiliaryItemIds:auxiliaryIds(items)};
      case "all":
        return {
          verbFamilies:[...VERB_FAMILIES],
          adjectiveFamilies:[...ADJECTIVE_FAMILIES],
          auxiliaryItemIds:auxiliaryIds(items)
        };
      default:
        return null;
    }
  }

  function normalize(raw,items=[]){
    const safe=raw && typeof raw==="object" ? raw : {};
    const preset=PRESETS.includes(safe.preset) ? safe.preset : "all";
    const expanded=expandPreset(preset,items);
    if(expanded){
      return {version:VERSION,preset,...expanded};
    }
    return {
      version:VERSION,
      preset:"custom",
      verbFamilies:uniqueStrings(safe.verbFamilies).filter(value=>VERB_FAMILIES.includes(value)),
      adjectiveFamilies:uniqueStrings(safe.adjectiveFamilies).filter(value=>ADJECTIVE_FAMILIES.includes(value)),
      // Keep syntactically valid IDs even when the current catalog does not know them.
      // That lets later UI/code surface stale or future IDs instead of silently erasing them.
      auxiliaryItemIds:uniqueStrings(safe.auxiliaryItemIds)
    };
  }

  // 1つずつ選んだ結果が「動詞」などと同じ中身になったら、その名前に戻す。
  function matchPreset(raw,items=[]){
    const contents=selection=>JSON.stringify([selection.verbFamilies,selection.adjectiveFamilies,selection.auxiliaryItemIds].map(list=>[...list].sort()));
    const selection=normalize(raw,items);
    const preset=PRESETS.find(name=>name!=="custom" && contents(normalize({preset:name},items))===contents(selection));
    return preset ? normalize({preset},items) : selection;
  }

  function load(storage,items=[]){
    try{
      const raw=JSON.parse(storage?.getItem?.(STORAGE_KEY)||"{}");
      return normalize(raw,items);
    }catch(_error){
      return normalize({},items);
    }
  }

  function save(storage,selection,items=[]){
    const normalized=normalize(selection,items);
    try{ storage?.setItem?.(STORAGE_KEY,JSON.stringify(normalized)); }catch(_error){}
    return normalized;
  }

  function matchesItem(selection,item){
    if(!item) return false;
    const normalized=selection && selection.version===VERSION ? selection : normalize(selection,[]);
    if(item.pos==="verb"){
      const family=verbFamily(item);
      return !!family && normalized.verbFamilies.includes(family);
    }
    if(item.pos==="adj" || item.pos==="adjv"){
      const family=adjectiveFamily(item);
      return !!family && normalized.adjectiveFamilies.includes(family);
    }
    if(item.pos==="aux"){
      return normalized.auxiliaryItemIds.includes(String(item.id||""));
    }
    return false;
  }

  function filterItems(selection,items){
    return (items||[]).filter(item=>matchesItem(selection,item));
  }

  function fromLegacyPos(value,items=[]){
    if(value==="verb") return normalize({preset:"verb"},items);
    if(value==="aux") return normalize({preset:"aux"},items);
    if(value==="adj"){
      return normalize({preset:"custom",verbFamilies:[],adjectiveFamilies:["ku","shiku"],auxiliaryItemIds:[]},items);
    }
    if(value==="adjv"){
      return normalize({preset:"custom",verbFamilies:[],adjectiveFamilies:["nari","tari"],auxiliaryItemIds:[]},items);
    }
    return normalize({preset:"all"},items);
  }

  function legacyPosForSelection(selection){
    const preset=selection?.preset;
    if(preset==="verb") return "verb";
    if(preset==="aux") return "aux";
    // The old select cannot represent adjective (adj + adjv) or arbitrary custom ranges.
    return "all";
  }

  function diagnostics(selection,items=[]){
    const knownAux=new Set(auxiliaryIds(items));
    const normalized=normalize(selection,items);
    return {
      unknownAuxiliaryItemIds:normalized.auxiliaryItemIds.filter(id=>!knownAux.has(id)),
      unmatchedItems:(items||[]).filter(item=>
        item?.pos==="verb" ? !verbFamily(item) :
        (item?.pos==="adj"||item?.pos==="adjv") ? !adjectiveFamily(item) :
        false
      ).map(item=>String(item.id||""))
    };
  }

  // 活用表ドリルの自動Lv（§42-4）。範囲内のマスの履歴だけから算出する。
  const TABLE_PREF_KEY="conjTablePreferences";
  const TABLE_PREF_VERSION=2;
  const LEVEL_THRESHOLDS=[.18,.32,.48,.64,.82];
  const COVERAGE_CAP=24;

  // 正答率 × 取り組んだマスの割合（0〜1）。
  function tableMastery(slotStats,selectableSlotKeys){
    const keys=Array.isArray(selectableSlotKeys) ? selectableSlotKeys : [];
    const stats=slotStats && typeof slotStats==="object" ? slotStats : {};
    let tried=0,correct=0,attempts=0;
    for(const key of keys){
      const entry=stats[key];
      const c=Number(entry?.c)||0, w=Number(entry?.w)||0;
      if(c+w<=0) continue;
      tried++; correct+=c; attempts+=c+w;
    }
    if(!attempts || !keys.length) return 0;
    const accuracy=correct/attempts;
    const coverage=Math.min(1,tried/Math.min(keys.length,COVERAGE_CAP));
    return accuracy*coverage;
  }
  function autoTableLevel(slotStats,selectableSlotKeys){
    const mastery=tableMastery(slotStats,selectableSlotKeys);
    let level=1;
    for(const threshold of LEVEL_THRESHOLDS){
      if(mastery>=threshold) level++;
    }
    return level;
  }

  function normalizeTablePrefs(raw){
    const safe=raw && typeof raw==="object" ? raw : {};
    // 前の版は7段階だった。空欄の数が同じか、いちばん近いレベルに読み替える（5と6が新しい5、7が新しい6）。
    const saved=Math.round(Number(safe.manualLevel));
    const level=safe.version===TABLE_PREF_VERSION ? saved : saved>=6 ? saved-1 : saved;
    return {
      version:TABLE_PREF_VERSION,
      mode:safe.mode==="manual" ? "manual" : "auto",
      manualLevel:level>=1 && level<=6 ? level : 4
    };
  }

  function loadTablePrefs(storage){
    try{ return normalizeTablePrefs(JSON.parse(storage?.getItem?.(TABLE_PREF_KEY)||"{}")); }
    catch(_error){ return normalizeTablePrefs({}); }
  }

  function saveTablePrefs(storage,prefs){
    const normalized=normalizeTablePrefs({...prefs,version:TABLE_PREF_VERSION});
    try{ storage?.setItem?.(TABLE_PREF_KEY,JSON.stringify(normalized)); }catch(_error){}
    return normalized;
  }

  const PRESET_LABELS={all:"すべて",verb:"動詞",adjective:"形容詞・形容動詞",aux:"助動詞",custom:"カスタム"};
  function presetLabel(selection){
    return PRESET_LABELS[selection?.preset] || PRESET_LABELS.custom;
  }

  // 同形の助動詞を見分ける表示名（§42-3）。キーには使わない。
  const AUX_LABELS={
    nari_hearsay_aux:"なり（伝聞・推定）",
    nari_assert_aux:"なり（断定）",
    tari_comp_aux:"たり（完了・存続）",
    tari_assert_aux:"たり（断定）"
  };
  function auxLabel(item){
    return AUX_LABELS[item?.id] || String(item?.lemma||item?.id||"");
  }

  // V1 wire order is immutable, independent of catalog order or additions.
  const CODE_VERBS=["yodan","kami_ichidan","kami_nidan","shimo_ichidan","shimo_nidan","ka_hen","sa_hen","na_hen","ra_hen"];
  const CODE_ADJECTIVES=["ku","shiku","nari","tari"];
  const CODE_AUX=["ru_aux","raru_aux","su_aux","sasu_aux","shimu_aux","zu","mu_aux","muzu_aux","ji_aux","mashi_aux","mahoshi_aux","ki_aux","keri","tsu_aux","nu_aux","tari_comp_aux","ri_aux","kemu_aux","ramu_aux","beshi_aux","maji_aux","rashi_aux","meri_aux","nari_hearsay_aux","nari_assert_aux","tari_assert_aux","tashi_aux","gotoshi_aux"];
  const CODE_GROUPS=[["verbFamilies",CODE_VERBS],["adjectiveFamilies",CODE_ADJECTIVES],["auxiliaryItemIds",CODE_AUX]];
  const CODE_ALPHABET="0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  const TEACHER_KEY="conjTeacherRangeCode";
  const MASK=(1n<<41n)-1n;
  // CRC-10/ATM polynomial. Detects accidental edits, not authentication.
  function rangeChecksum(payload){
    let crc=0;
    for(let bit=44;bit>=0;bit--){
      const feedback=((crc>>9)&1)^Number((payload>>BigInt(bit))&1n);
      crc=(crc<<1)&1023;
      if(feedback) crc^=0x233;
    }
    return crc;
  }
  function formatRangeCode(raw){return raw.slice(0,4)+"-"+raw.slice(4,8)+"-"+raw.slice(8);}
  function encodeRangeCode(selection,items=[]){
    const value=normalize(selection,items);
    let bits=0n, index=0n;
    for(const [key,ids] of CODE_GROUPS){
      if(value[key].some(id=>!ids.includes(id))) throw new Error("この版では共有できない範囲があります。");
      for(const id of ids){if(value[key].includes(id))bits|=1n<<index;index++;}
    }
    if(!bits)throw new Error("範囲を1つ以上選んでください。");
    const payload=(1n<<41n)|bits;
    let data=(payload<<10n)|BigInt(rangeChecksum(payload)), raw="";
    for(let i=0;i<11;i++){raw=CODE_ALPHABET[Number(data&31n)]+raw;data>>=5n;}
    return formatRangeCode(raw);
  }
  function decodeRangeCode(input,items=[]){
    const raw=String(input||"").normalize("NFKC").toUpperCase().replace(/[\s-]/g,"").replace(/O/g,"0").replace(/[IL]/g,"1");
    if(raw.length!==11||[...raw].some(c=>!CODE_ALPHABET.includes(c)))throw new Error("範囲コードは英数字11文字です。");
    let data=0n;
    for(const c of raw)data=(data<<5n)|BigInt(CODE_ALPHABET.indexOf(c));
    const payload=data>>10n;
    if(Number(payload>>41n)!==1)throw new Error("対応していない範囲コードです。アプリを更新してください。");
    if(Number(data&1023n)!==rangeChecksum(payload))throw new Error("コードが正しくありません。入力を確認してください。");
    const bits=payload&MASK;
    if(!bits)throw new Error("範囲が選ばれていません。");
    let index=0n;
    const selection={version:VERSION,preset:"custom"};
    for(const [key,ids] of CODE_GROUPS)selection[key]=ids.filter(()=>{const selected=!!(bits&(1n<<index));index++;return selected;});
    if(diagnostics(selection,items).unknownAuxiliaryItemIds.length)throw new Error("このアプリにない助動詞が含まれます。アプリを更新してください。");
    return {code:formatRangeCode(raw),selection};
  }

  global.ConjRange={
    STORAGE_KEY,
    TEACHER_KEY,
    encodeRangeCode,
    decodeRangeCode,
    VERSION,
    PRESETS:[...PRESETS],
    VERB_FAMILIES:[...VERB_FAMILIES],
    ADJECTIVE_FAMILIES:[...ADJECTIVE_FAMILIES],
    normalize,
    matchPreset,
    load,
    save,
    verbFamily,
    adjectiveFamily,
    matchesItem,
    filterItems,
    fromLegacyPos,
    legacyPosForSelection,
    diagnostics,
    TABLE_PREF_KEY,
    LEVEL_THRESHOLDS:[...LEVEL_THRESHOLDS],
    tableMastery,
    autoTableLevel,
    normalizeTablePrefs,
    loadTablePrefs,
    saveTablePrefs,
    presetLabel,
    auxLabel
  };
})(typeof window!=="undefined" ? window : globalThis);
