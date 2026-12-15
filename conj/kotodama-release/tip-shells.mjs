// Knowledge-card slots. A slot has no text and is never awarded until its text is reviewed and approved.
const GRAMMAR = [
  {
    "id": "ru_aux",
    "name": "る"
  },
  {
    "id": "raru_aux",
    "name": "らる"
  },
  {
    "id": "su_aux",
    "name": "す"
  },
  {
    "id": "sasu_aux",
    "name": "さす"
  },
  {
    "id": "shimu_aux",
    "name": "しむ"
  },
  {
    "id": "zu",
    "name": "ず"
  },
  {
    "id": "mu_aux",
    "name": "む"
  },
  {
    "id": "muzu_aux",
    "name": "むず"
  },
  {
    "id": "ji_aux",
    "name": "じ"
  },
  {
    "id": "mashi_aux",
    "name": "まし"
  },
  {
    "id": "mahoshi_aux",
    "name": "まほし"
  },
  {
    "id": "ki_aux",
    "name": "き"
  },
  {
    "id": "keri",
    "name": "けり"
  },
  {
    "id": "tsu_aux",
    "name": "つ"
  },
  {
    "id": "nu_aux",
    "name": "ぬ（完了）"
  },
  {
    "id": "tari_comp_aux",
    "name": "たり（完了・存続）"
  },
  {
    "id": "ri_aux",
    "name": "り"
  },
  {
    "id": "kemu_aux",
    "name": "けむ"
  },
  {
    "id": "ramu_aux",
    "name": "らむ"
  },
  {
    "id": "beshi_aux",
    "name": "べし"
  },
  {
    "id": "maji_aux",
    "name": "まじ"
  },
  {
    "id": "rashi_aux",
    "name": "らし"
  },
  {
    "id": "meri_aux",
    "name": "めり"
  },
  {
    "id": "nari_hearsay_aux",
    "name": "なり（伝聞・推定）"
  },
  {
    "id": "nari_assert_aux",
    "name": "なり（断定・存在）"
  },
  {
    "id": "tari_assert_aux",
    "name": "たり（断定）"
  },
  {
    "id": "tashi_aux",
    "name": "たし"
  },
  {
    "id": "gotoshi_aux",
    "name": "ごとし"
  }
];
const SLOTS = [
  {
    "cardId": "tip:ru_aux-tip-a001",
    "knowledgeId": "ru_aux-tip-a001",
    "grammarId": "ru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ru_aux-tip-a002",
    "knowledgeId": "ru_aux-tip-a002",
    "grammarId": "ru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ru_aux-tip-a003",
    "knowledgeId": "ru_aux-tip-a003",
    "grammarId": "ru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ru_aux-tip-a004",
    "knowledgeId": "ru_aux-tip-a004",
    "grammarId": "ru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ru_aux-tip-a005",
    "knowledgeId": "ru_aux-tip-a005",
    "grammarId": "ru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ru_aux-tip-a006",
    "knowledgeId": "ru_aux-tip-a006",
    "grammarId": "ru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ru_aux-tip-u001",
    "knowledgeId": "ru_aux-tip-u001",
    "grammarId": "ru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ru_aux-tip-u002",
    "knowledgeId": "ru_aux-tip-u002",
    "grammarId": "ru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ru_aux-tip-u003",
    "knowledgeId": "ru_aux-tip-u003",
    "grammarId": "ru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ru_aux-tip-u004",
    "knowledgeId": "ru_aux-tip-u004",
    "grammarId": "ru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ru_aux-tip-u005",
    "knowledgeId": "ru_aux-tip-u005",
    "grammarId": "ru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ru_aux-tip-u006",
    "knowledgeId": "ru_aux-tip-u006",
    "grammarId": "ru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:raru_aux-tip-a001",
    "knowledgeId": "raru_aux-tip-a001",
    "grammarId": "raru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:raru_aux-tip-a002",
    "knowledgeId": "raru_aux-tip-a002",
    "grammarId": "raru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:raru_aux-tip-a003",
    "knowledgeId": "raru_aux-tip-a003",
    "grammarId": "raru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:raru_aux-tip-a004",
    "knowledgeId": "raru_aux-tip-a004",
    "grammarId": "raru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:raru_aux-tip-a005",
    "knowledgeId": "raru_aux-tip-a005",
    "grammarId": "raru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:raru_aux-tip-a006",
    "knowledgeId": "raru_aux-tip-a006",
    "grammarId": "raru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:raru_aux-tip-u001",
    "knowledgeId": "raru_aux-tip-u001",
    "grammarId": "raru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:raru_aux-tip-u002",
    "knowledgeId": "raru_aux-tip-u002",
    "grammarId": "raru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:raru_aux-tip-u003",
    "knowledgeId": "raru_aux-tip-u003",
    "grammarId": "raru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:raru_aux-tip-u004",
    "knowledgeId": "raru_aux-tip-u004",
    "grammarId": "raru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:raru_aux-tip-u005",
    "knowledgeId": "raru_aux-tip-u005",
    "grammarId": "raru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:raru_aux-tip-u006",
    "knowledgeId": "raru_aux-tip-u006",
    "grammarId": "raru_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:su_aux-tip-a001",
    "knowledgeId": "su_aux-tip-a001",
    "grammarId": "su_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:su_aux-tip-a002",
    "knowledgeId": "su_aux-tip-a002",
    "grammarId": "su_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:su_aux-tip-a003",
    "knowledgeId": "su_aux-tip-a003",
    "grammarId": "su_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:su_aux-tip-a004",
    "knowledgeId": "su_aux-tip-a004",
    "grammarId": "su_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:su_aux-tip-a005",
    "knowledgeId": "su_aux-tip-a005",
    "grammarId": "su_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:su_aux-tip-a006",
    "knowledgeId": "su_aux-tip-a006",
    "grammarId": "su_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:su_aux-tip-u001",
    "knowledgeId": "su_aux-tip-u001",
    "grammarId": "su_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:su_aux-tip-u002",
    "knowledgeId": "su_aux-tip-u002",
    "grammarId": "su_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:sasu_aux-tip-a001",
    "knowledgeId": "sasu_aux-tip-a001",
    "grammarId": "sasu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:sasu_aux-tip-a002",
    "knowledgeId": "sasu_aux-tip-a002",
    "grammarId": "sasu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:sasu_aux-tip-a003",
    "knowledgeId": "sasu_aux-tip-a003",
    "grammarId": "sasu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:sasu_aux-tip-a004",
    "knowledgeId": "sasu_aux-tip-a004",
    "grammarId": "sasu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:sasu_aux-tip-a005",
    "knowledgeId": "sasu_aux-tip-a005",
    "grammarId": "sasu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:sasu_aux-tip-a006",
    "knowledgeId": "sasu_aux-tip-a006",
    "grammarId": "sasu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:sasu_aux-tip-u001",
    "knowledgeId": "sasu_aux-tip-u001",
    "grammarId": "sasu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:sasu_aux-tip-u002",
    "knowledgeId": "sasu_aux-tip-u002",
    "grammarId": "sasu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:shimu_aux-tip-a001",
    "knowledgeId": "shimu_aux-tip-a001",
    "grammarId": "shimu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:shimu_aux-tip-a002",
    "knowledgeId": "shimu_aux-tip-a002",
    "grammarId": "shimu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:shimu_aux-tip-a003",
    "knowledgeId": "shimu_aux-tip-a003",
    "grammarId": "shimu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:shimu_aux-tip-a004",
    "knowledgeId": "shimu_aux-tip-a004",
    "grammarId": "shimu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:shimu_aux-tip-a005",
    "knowledgeId": "shimu_aux-tip-a005",
    "grammarId": "shimu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:shimu_aux-tip-a006",
    "knowledgeId": "shimu_aux-tip-a006",
    "grammarId": "shimu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:shimu_aux-tip-u001",
    "knowledgeId": "shimu_aux-tip-u001",
    "grammarId": "shimu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:shimu_aux-tip-u002",
    "knowledgeId": "shimu_aux-tip-u002",
    "grammarId": "shimu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:zu-tip-a001",
    "knowledgeId": "zu-tip-a001",
    "grammarId": "zu",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:zu-tip-a002",
    "knowledgeId": "zu-tip-a002",
    "grammarId": "zu",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:zu-tip-a003",
    "knowledgeId": "zu-tip-a003",
    "grammarId": "zu",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:zu-tip-a004",
    "knowledgeId": "zu-tip-a004",
    "grammarId": "zu",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:zu-tip-a005",
    "knowledgeId": "zu-tip-a005",
    "grammarId": "zu",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:zu-tip-a006",
    "knowledgeId": "zu-tip-a006",
    "grammarId": "zu",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:zu-tip-u001",
    "knowledgeId": "zu-tip-u001",
    "grammarId": "zu",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:zu-tip-u002",
    "knowledgeId": "zu-tip-u002",
    "grammarId": "zu",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:zu-tip-u003",
    "knowledgeId": "zu-tip-u003",
    "grammarId": "zu",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:zu-tip-u004",
    "knowledgeId": "zu-tip-u004",
    "grammarId": "zu",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:zu-tip-u005",
    "knowledgeId": "zu-tip-u005",
    "grammarId": "zu",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:zu-tip-u006",
    "knowledgeId": "zu-tip-u006",
    "grammarId": "zu",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:mu_aux-tip-a001",
    "knowledgeId": "mu_aux-tip-a001",
    "grammarId": "mu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:mu_aux-tip-a002",
    "knowledgeId": "mu_aux-tip-a002",
    "grammarId": "mu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:mu_aux-tip-a003",
    "knowledgeId": "mu_aux-tip-a003",
    "grammarId": "mu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:mu_aux-tip-a004",
    "knowledgeId": "mu_aux-tip-a004",
    "grammarId": "mu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:mu_aux-tip-a005",
    "knowledgeId": "mu_aux-tip-a005",
    "grammarId": "mu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:mu_aux-tip-a006",
    "knowledgeId": "mu_aux-tip-a006",
    "grammarId": "mu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:mu_aux-tip-u001",
    "knowledgeId": "mu_aux-tip-u001",
    "grammarId": "mu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:mu_aux-tip-u002",
    "knowledgeId": "mu_aux-tip-u002",
    "grammarId": "mu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:mu_aux-tip-u003",
    "knowledgeId": "mu_aux-tip-u003",
    "grammarId": "mu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:mu_aux-tip-u004",
    "knowledgeId": "mu_aux-tip-u004",
    "grammarId": "mu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:mu_aux-tip-u005",
    "knowledgeId": "mu_aux-tip-u005",
    "grammarId": "mu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:mu_aux-tip-u006",
    "knowledgeId": "mu_aux-tip-u006",
    "grammarId": "mu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:muzu_aux-tip-a001",
    "knowledgeId": "muzu_aux-tip-a001",
    "grammarId": "muzu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:muzu_aux-tip-a002",
    "knowledgeId": "muzu_aux-tip-a002",
    "grammarId": "muzu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:muzu_aux-tip-a003",
    "knowledgeId": "muzu_aux-tip-a003",
    "grammarId": "muzu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:muzu_aux-tip-a004",
    "knowledgeId": "muzu_aux-tip-a004",
    "grammarId": "muzu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:muzu_aux-tip-a005",
    "knowledgeId": "muzu_aux-tip-a005",
    "grammarId": "muzu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:muzu_aux-tip-a006",
    "knowledgeId": "muzu_aux-tip-a006",
    "grammarId": "muzu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:muzu_aux-tip-u001",
    "knowledgeId": "muzu_aux-tip-u001",
    "grammarId": "muzu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:muzu_aux-tip-u002",
    "knowledgeId": "muzu_aux-tip-u002",
    "grammarId": "muzu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ji_aux-tip-a001",
    "knowledgeId": "ji_aux-tip-a001",
    "grammarId": "ji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ji_aux-tip-a002",
    "knowledgeId": "ji_aux-tip-a002",
    "grammarId": "ji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ji_aux-tip-a003",
    "knowledgeId": "ji_aux-tip-a003",
    "grammarId": "ji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ji_aux-tip-a004",
    "knowledgeId": "ji_aux-tip-a004",
    "grammarId": "ji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ji_aux-tip-a005",
    "knowledgeId": "ji_aux-tip-a005",
    "grammarId": "ji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ji_aux-tip-a006",
    "knowledgeId": "ji_aux-tip-a006",
    "grammarId": "ji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ji_aux-tip-u001",
    "knowledgeId": "ji_aux-tip-u001",
    "grammarId": "ji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ji_aux-tip-u002",
    "knowledgeId": "ji_aux-tip-u002",
    "grammarId": "ji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:mashi_aux-tip-a001",
    "knowledgeId": "mashi_aux-tip-a001",
    "grammarId": "mashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:mashi_aux-tip-a002",
    "knowledgeId": "mashi_aux-tip-a002",
    "grammarId": "mashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:mashi_aux-tip-a003",
    "knowledgeId": "mashi_aux-tip-a003",
    "grammarId": "mashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:mashi_aux-tip-a004",
    "knowledgeId": "mashi_aux-tip-a004",
    "grammarId": "mashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:mashi_aux-tip-a005",
    "knowledgeId": "mashi_aux-tip-a005",
    "grammarId": "mashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:mashi_aux-tip-a006",
    "knowledgeId": "mashi_aux-tip-a006",
    "grammarId": "mashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:mashi_aux-tip-u001",
    "knowledgeId": "mashi_aux-tip-u001",
    "grammarId": "mashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:mashi_aux-tip-u002",
    "knowledgeId": "mashi_aux-tip-u002",
    "grammarId": "mashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:mashi_aux-tip-u003",
    "knowledgeId": "mashi_aux-tip-u003",
    "grammarId": "mashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:mashi_aux-tip-u004",
    "knowledgeId": "mashi_aux-tip-u004",
    "grammarId": "mashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:mahoshi_aux-tip-a001",
    "knowledgeId": "mahoshi_aux-tip-a001",
    "grammarId": "mahoshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:mahoshi_aux-tip-a002",
    "knowledgeId": "mahoshi_aux-tip-a002",
    "grammarId": "mahoshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:mahoshi_aux-tip-a003",
    "knowledgeId": "mahoshi_aux-tip-a003",
    "grammarId": "mahoshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:mahoshi_aux-tip-a004",
    "knowledgeId": "mahoshi_aux-tip-a004",
    "grammarId": "mahoshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:mahoshi_aux-tip-a005",
    "knowledgeId": "mahoshi_aux-tip-a005",
    "grammarId": "mahoshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:mahoshi_aux-tip-a006",
    "knowledgeId": "mahoshi_aux-tip-a006",
    "grammarId": "mahoshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:mahoshi_aux-tip-u001",
    "knowledgeId": "mahoshi_aux-tip-u001",
    "grammarId": "mahoshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:mahoshi_aux-tip-u002",
    "knowledgeId": "mahoshi_aux-tip-u002",
    "grammarId": "mahoshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ki_aux-tip-a001",
    "knowledgeId": "ki_aux-tip-a001",
    "grammarId": "ki_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ki_aux-tip-a002",
    "knowledgeId": "ki_aux-tip-a002",
    "grammarId": "ki_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ki_aux-tip-a003",
    "knowledgeId": "ki_aux-tip-a003",
    "grammarId": "ki_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ki_aux-tip-a004",
    "knowledgeId": "ki_aux-tip-a004",
    "grammarId": "ki_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ki_aux-tip-a005",
    "knowledgeId": "ki_aux-tip-a005",
    "grammarId": "ki_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ki_aux-tip-a006",
    "knowledgeId": "ki_aux-tip-a006",
    "grammarId": "ki_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ki_aux-tip-u001",
    "knowledgeId": "ki_aux-tip-u001",
    "grammarId": "ki_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ki_aux-tip-u002",
    "knowledgeId": "ki_aux-tip-u002",
    "grammarId": "ki_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ki_aux-tip-u003",
    "knowledgeId": "ki_aux-tip-u003",
    "grammarId": "ki_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ki_aux-tip-u004",
    "knowledgeId": "ki_aux-tip-u004",
    "grammarId": "ki_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:keri-tip-u001",
    "knowledgeId": "keri-tip-u001",
    "grammarId": "keri",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:keri-tip-u002",
    "knowledgeId": "keri-tip-u002",
    "grammarId": "keri",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:keri-tip-u003",
    "knowledgeId": "keri-tip-u003",
    "grammarId": "keri",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:keri-tip-u004",
    "knowledgeId": "keri-tip-u004",
    "grammarId": "keri",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:keri-tip-u005",
    "knowledgeId": "keri-tip-u005",
    "grammarId": "keri",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:keri-tip-u006",
    "knowledgeId": "keri-tip-u006",
    "grammarId": "keri",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:keri-tip-a001",
    "knowledgeId": "keri-tip-a001",
    "grammarId": "keri",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:keri-tip-a002",
    "knowledgeId": "keri-tip-a002",
    "grammarId": "keri",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:keri-tip-a003",
    "knowledgeId": "keri-tip-a003",
    "grammarId": "keri",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:keri-tip-a004",
    "knowledgeId": "keri-tip-a004",
    "grammarId": "keri",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:keri-tip-a005",
    "knowledgeId": "keri-tip-a005",
    "grammarId": "keri",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:keri-tip-a006",
    "knowledgeId": "keri-tip-a006",
    "grammarId": "keri",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:keri-tip-u007",
    "knowledgeId": "keri-tip-u007",
    "grammarId": "keri",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:keri-tip-u008",
    "knowledgeId": "keri-tip-u008",
    "grammarId": "keri",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:keri-tip-u009",
    "knowledgeId": "keri-tip-u009",
    "grammarId": "keri",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:tsu_aux-tip-a001",
    "knowledgeId": "tsu_aux-tip-a001",
    "grammarId": "tsu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tsu_aux-tip-a002",
    "knowledgeId": "tsu_aux-tip-a002",
    "grammarId": "tsu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tsu_aux-tip-a003",
    "knowledgeId": "tsu_aux-tip-a003",
    "grammarId": "tsu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tsu_aux-tip-a004",
    "knowledgeId": "tsu_aux-tip-a004",
    "grammarId": "tsu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tsu_aux-tip-a005",
    "knowledgeId": "tsu_aux-tip-a005",
    "grammarId": "tsu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tsu_aux-tip-a006",
    "knowledgeId": "tsu_aux-tip-a006",
    "grammarId": "tsu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tsu_aux-tip-u001",
    "knowledgeId": "tsu_aux-tip-u001",
    "grammarId": "tsu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:tsu_aux-tip-u002",
    "knowledgeId": "tsu_aux-tip-u002",
    "grammarId": "tsu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:tsu_aux-tip-u003",
    "knowledgeId": "tsu_aux-tip-u003",
    "grammarId": "tsu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:tsu_aux-tip-u004",
    "knowledgeId": "tsu_aux-tip-u004",
    "grammarId": "tsu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:nu_aux-tip-a001",
    "knowledgeId": "nu_aux-tip-a001",
    "grammarId": "nu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:nu_aux-tip-a002",
    "knowledgeId": "nu_aux-tip-a002",
    "grammarId": "nu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:nu_aux-tip-a003",
    "knowledgeId": "nu_aux-tip-a003",
    "grammarId": "nu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:nu_aux-tip-a004",
    "knowledgeId": "nu_aux-tip-a004",
    "grammarId": "nu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:nu_aux-tip-a005",
    "knowledgeId": "nu_aux-tip-a005",
    "grammarId": "nu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:nu_aux-tip-a006",
    "knowledgeId": "nu_aux-tip-a006",
    "grammarId": "nu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:nu_aux-tip-u001",
    "knowledgeId": "nu_aux-tip-u001",
    "grammarId": "nu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:nu_aux-tip-u002",
    "knowledgeId": "nu_aux-tip-u002",
    "grammarId": "nu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:nu_aux-tip-u003",
    "knowledgeId": "nu_aux-tip-u003",
    "grammarId": "nu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:nu_aux-tip-u004",
    "knowledgeId": "nu_aux-tip-u004",
    "grammarId": "nu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:tari_comp_aux-tip-a001",
    "knowledgeId": "tari_comp_aux-tip-a001",
    "grammarId": "tari_comp_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tari_comp_aux-tip-a002",
    "knowledgeId": "tari_comp_aux-tip-a002",
    "grammarId": "tari_comp_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tari_comp_aux-tip-a003",
    "knowledgeId": "tari_comp_aux-tip-a003",
    "grammarId": "tari_comp_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tari_comp_aux-tip-a004",
    "knowledgeId": "tari_comp_aux-tip-a004",
    "grammarId": "tari_comp_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tari_comp_aux-tip-a005",
    "knowledgeId": "tari_comp_aux-tip-a005",
    "grammarId": "tari_comp_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tari_comp_aux-tip-a006",
    "knowledgeId": "tari_comp_aux-tip-a006",
    "grammarId": "tari_comp_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tari_comp_aux-tip-u001",
    "knowledgeId": "tari_comp_aux-tip-u001",
    "grammarId": "tari_comp_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:tari_comp_aux-tip-u002",
    "knowledgeId": "tari_comp_aux-tip-u002",
    "grammarId": "tari_comp_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:tari_comp_aux-tip-u003",
    "knowledgeId": "tari_comp_aux-tip-u003",
    "grammarId": "tari_comp_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:tari_comp_aux-tip-u004",
    "knowledgeId": "tari_comp_aux-tip-u004",
    "grammarId": "tari_comp_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ri_aux-tip-a001",
    "knowledgeId": "ri_aux-tip-a001",
    "grammarId": "ri_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ri_aux-tip-a002",
    "knowledgeId": "ri_aux-tip-a002",
    "grammarId": "ri_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ri_aux-tip-a003",
    "knowledgeId": "ri_aux-tip-a003",
    "grammarId": "ri_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ri_aux-tip-a004",
    "knowledgeId": "ri_aux-tip-a004",
    "grammarId": "ri_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ri_aux-tip-a005",
    "knowledgeId": "ri_aux-tip-a005",
    "grammarId": "ri_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ri_aux-tip-a006",
    "knowledgeId": "ri_aux-tip-a006",
    "grammarId": "ri_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ri_aux-tip-u001",
    "knowledgeId": "ri_aux-tip-u001",
    "grammarId": "ri_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ri_aux-tip-u002",
    "knowledgeId": "ri_aux-tip-u002",
    "grammarId": "ri_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ri_aux-tip-u003",
    "knowledgeId": "ri_aux-tip-u003",
    "grammarId": "ri_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ri_aux-tip-u004",
    "knowledgeId": "ri_aux-tip-u004",
    "grammarId": "ri_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:kemu_aux-tip-a001",
    "knowledgeId": "kemu_aux-tip-a001",
    "grammarId": "kemu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:kemu_aux-tip-a002",
    "knowledgeId": "kemu_aux-tip-a002",
    "grammarId": "kemu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:kemu_aux-tip-a003",
    "knowledgeId": "kemu_aux-tip-a003",
    "grammarId": "kemu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:kemu_aux-tip-a004",
    "knowledgeId": "kemu_aux-tip-a004",
    "grammarId": "kemu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:kemu_aux-tip-a005",
    "knowledgeId": "kemu_aux-tip-a005",
    "grammarId": "kemu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:kemu_aux-tip-a006",
    "knowledgeId": "kemu_aux-tip-a006",
    "grammarId": "kemu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:kemu_aux-tip-u001",
    "knowledgeId": "kemu_aux-tip-u001",
    "grammarId": "kemu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:kemu_aux-tip-u002",
    "knowledgeId": "kemu_aux-tip-u002",
    "grammarId": "kemu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:kemu_aux-tip-u003",
    "knowledgeId": "kemu_aux-tip-u003",
    "grammarId": "kemu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:kemu_aux-tip-u004",
    "knowledgeId": "kemu_aux-tip-u004",
    "grammarId": "kemu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ramu_aux-tip-a001",
    "knowledgeId": "ramu_aux-tip-a001",
    "grammarId": "ramu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ramu_aux-tip-a002",
    "knowledgeId": "ramu_aux-tip-a002",
    "grammarId": "ramu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ramu_aux-tip-a003",
    "knowledgeId": "ramu_aux-tip-a003",
    "grammarId": "ramu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ramu_aux-tip-a004",
    "knowledgeId": "ramu_aux-tip-a004",
    "grammarId": "ramu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ramu_aux-tip-a005",
    "knowledgeId": "ramu_aux-tip-a005",
    "grammarId": "ramu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ramu_aux-tip-a006",
    "knowledgeId": "ramu_aux-tip-a006",
    "grammarId": "ramu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:ramu_aux-tip-u001",
    "knowledgeId": "ramu_aux-tip-u001",
    "grammarId": "ramu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ramu_aux-tip-u002",
    "knowledgeId": "ramu_aux-tip-u002",
    "grammarId": "ramu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ramu_aux-tip-u003",
    "knowledgeId": "ramu_aux-tip-u003",
    "grammarId": "ramu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:ramu_aux-tip-u004",
    "knowledgeId": "ramu_aux-tip-u004",
    "grammarId": "ramu_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:beshi_aux-tip-a001",
    "knowledgeId": "beshi_aux-tip-a001",
    "grammarId": "beshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:beshi_aux-tip-a002",
    "knowledgeId": "beshi_aux-tip-a002",
    "grammarId": "beshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:beshi_aux-tip-a003",
    "knowledgeId": "beshi_aux-tip-a003",
    "grammarId": "beshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:beshi_aux-tip-a004",
    "knowledgeId": "beshi_aux-tip-a004",
    "grammarId": "beshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:beshi_aux-tip-a005",
    "knowledgeId": "beshi_aux-tip-a005",
    "grammarId": "beshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:beshi_aux-tip-a006",
    "knowledgeId": "beshi_aux-tip-a006",
    "grammarId": "beshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:beshi_aux-tip-u001",
    "knowledgeId": "beshi_aux-tip-u001",
    "grammarId": "beshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:beshi_aux-tip-u002",
    "knowledgeId": "beshi_aux-tip-u002",
    "grammarId": "beshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:beshi_aux-tip-u003",
    "knowledgeId": "beshi_aux-tip-u003",
    "grammarId": "beshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:beshi_aux-tip-u004",
    "knowledgeId": "beshi_aux-tip-u004",
    "grammarId": "beshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:beshi_aux-tip-u005",
    "knowledgeId": "beshi_aux-tip-u005",
    "grammarId": "beshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:beshi_aux-tip-u006",
    "knowledgeId": "beshi_aux-tip-u006",
    "grammarId": "beshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:maji_aux-tip-a001",
    "knowledgeId": "maji_aux-tip-a001",
    "grammarId": "maji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:maji_aux-tip-a002",
    "knowledgeId": "maji_aux-tip-a002",
    "grammarId": "maji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:maji_aux-tip-a003",
    "knowledgeId": "maji_aux-tip-a003",
    "grammarId": "maji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:maji_aux-tip-a004",
    "knowledgeId": "maji_aux-tip-a004",
    "grammarId": "maji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:maji_aux-tip-a005",
    "knowledgeId": "maji_aux-tip-a005",
    "grammarId": "maji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:maji_aux-tip-a006",
    "knowledgeId": "maji_aux-tip-a006",
    "grammarId": "maji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:maji_aux-tip-u001",
    "knowledgeId": "maji_aux-tip-u001",
    "grammarId": "maji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:maji_aux-tip-u002",
    "knowledgeId": "maji_aux-tip-u002",
    "grammarId": "maji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:maji_aux-tip-u003",
    "knowledgeId": "maji_aux-tip-u003",
    "grammarId": "maji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:maji_aux-tip-u004",
    "knowledgeId": "maji_aux-tip-u004",
    "grammarId": "maji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:maji_aux-tip-u005",
    "knowledgeId": "maji_aux-tip-u005",
    "grammarId": "maji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:maji_aux-tip-u006",
    "knowledgeId": "maji_aux-tip-u006",
    "grammarId": "maji_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:rashi_aux-tip-a001",
    "knowledgeId": "rashi_aux-tip-a001",
    "grammarId": "rashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:rashi_aux-tip-a002",
    "knowledgeId": "rashi_aux-tip-a002",
    "grammarId": "rashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:rashi_aux-tip-a003",
    "knowledgeId": "rashi_aux-tip-a003",
    "grammarId": "rashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:rashi_aux-tip-a004",
    "knowledgeId": "rashi_aux-tip-a004",
    "grammarId": "rashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:rashi_aux-tip-a005",
    "knowledgeId": "rashi_aux-tip-a005",
    "grammarId": "rashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:rashi_aux-tip-a006",
    "knowledgeId": "rashi_aux-tip-a006",
    "grammarId": "rashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:rashi_aux-tip-u001",
    "knowledgeId": "rashi_aux-tip-u001",
    "grammarId": "rashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:rashi_aux-tip-u002",
    "knowledgeId": "rashi_aux-tip-u002",
    "grammarId": "rashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:meri_aux-tip-a001",
    "knowledgeId": "meri_aux-tip-a001",
    "grammarId": "meri_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:meri_aux-tip-a002",
    "knowledgeId": "meri_aux-tip-a002",
    "grammarId": "meri_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:meri_aux-tip-a003",
    "knowledgeId": "meri_aux-tip-a003",
    "grammarId": "meri_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:meri_aux-tip-a004",
    "knowledgeId": "meri_aux-tip-a004",
    "grammarId": "meri_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:meri_aux-tip-a005",
    "knowledgeId": "meri_aux-tip-a005",
    "grammarId": "meri_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:meri_aux-tip-a006",
    "knowledgeId": "meri_aux-tip-a006",
    "grammarId": "meri_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:meri_aux-tip-u001",
    "knowledgeId": "meri_aux-tip-u001",
    "grammarId": "meri_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:meri_aux-tip-u002",
    "knowledgeId": "meri_aux-tip-u002",
    "grammarId": "meri_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:nari_hearsay_aux-tip-a001",
    "knowledgeId": "nari_hearsay_aux-tip-a001",
    "grammarId": "nari_hearsay_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:nari_hearsay_aux-tip-a002",
    "knowledgeId": "nari_hearsay_aux-tip-a002",
    "grammarId": "nari_hearsay_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:nari_hearsay_aux-tip-a003",
    "knowledgeId": "nari_hearsay_aux-tip-a003",
    "grammarId": "nari_hearsay_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:nari_hearsay_aux-tip-a004",
    "knowledgeId": "nari_hearsay_aux-tip-a004",
    "grammarId": "nari_hearsay_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:nari_hearsay_aux-tip-a005",
    "knowledgeId": "nari_hearsay_aux-tip-a005",
    "grammarId": "nari_hearsay_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:nari_hearsay_aux-tip-a006",
    "knowledgeId": "nari_hearsay_aux-tip-a006",
    "grammarId": "nari_hearsay_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:nari_hearsay_aux-tip-u001",
    "knowledgeId": "nari_hearsay_aux-tip-u001",
    "grammarId": "nari_hearsay_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:nari_hearsay_aux-tip-u002",
    "knowledgeId": "nari_hearsay_aux-tip-u002",
    "grammarId": "nari_hearsay_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:nari_hearsay_aux-tip-u003",
    "knowledgeId": "nari_hearsay_aux-tip-u003",
    "grammarId": "nari_hearsay_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:nari_hearsay_aux-tip-u004",
    "knowledgeId": "nari_hearsay_aux-tip-u004",
    "grammarId": "nari_hearsay_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:nari_assert_aux-tip-a001",
    "knowledgeId": "nari_assert_aux-tip-a001",
    "grammarId": "nari_assert_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:nari_assert_aux-tip-a002",
    "knowledgeId": "nari_assert_aux-tip-a002",
    "grammarId": "nari_assert_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:nari_assert_aux-tip-a003",
    "knowledgeId": "nari_assert_aux-tip-a003",
    "grammarId": "nari_assert_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:nari_assert_aux-tip-a004",
    "knowledgeId": "nari_assert_aux-tip-a004",
    "grammarId": "nari_assert_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:nari_assert_aux-tip-a005",
    "knowledgeId": "nari_assert_aux-tip-a005",
    "grammarId": "nari_assert_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:nari_assert_aux-tip-a006",
    "knowledgeId": "nari_assert_aux-tip-a006",
    "grammarId": "nari_assert_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:nari_assert_aux-tip-u001",
    "knowledgeId": "nari_assert_aux-tip-u001",
    "grammarId": "nari_assert_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:nari_assert_aux-tip-u002",
    "knowledgeId": "nari_assert_aux-tip-u002",
    "grammarId": "nari_assert_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:nari_assert_aux-tip-u003",
    "knowledgeId": "nari_assert_aux-tip-u003",
    "grammarId": "nari_assert_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:nari_assert_aux-tip-u004",
    "knowledgeId": "nari_assert_aux-tip-u004",
    "grammarId": "nari_assert_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:tari_assert_aux-tip-a001",
    "knowledgeId": "tari_assert_aux-tip-a001",
    "grammarId": "tari_assert_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tari_assert_aux-tip-a002",
    "knowledgeId": "tari_assert_aux-tip-a002",
    "grammarId": "tari_assert_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tari_assert_aux-tip-a003",
    "knowledgeId": "tari_assert_aux-tip-a003",
    "grammarId": "tari_assert_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tari_assert_aux-tip-a004",
    "knowledgeId": "tari_assert_aux-tip-a004",
    "grammarId": "tari_assert_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tari_assert_aux-tip-a005",
    "knowledgeId": "tari_assert_aux-tip-a005",
    "grammarId": "tari_assert_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tari_assert_aux-tip-a006",
    "knowledgeId": "tari_assert_aux-tip-a006",
    "grammarId": "tari_assert_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tari_assert_aux-tip-u001",
    "knowledgeId": "tari_assert_aux-tip-u001",
    "grammarId": "tari_assert_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:tari_assert_aux-tip-u002",
    "knowledgeId": "tari_assert_aux-tip-u002",
    "grammarId": "tari_assert_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:tashi_aux-tip-a001",
    "knowledgeId": "tashi_aux-tip-a001",
    "grammarId": "tashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tashi_aux-tip-a002",
    "knowledgeId": "tashi_aux-tip-a002",
    "grammarId": "tashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tashi_aux-tip-a003",
    "knowledgeId": "tashi_aux-tip-a003",
    "grammarId": "tashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tashi_aux-tip-a004",
    "knowledgeId": "tashi_aux-tip-a004",
    "grammarId": "tashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tashi_aux-tip-a005",
    "knowledgeId": "tashi_aux-tip-a005",
    "grammarId": "tashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tashi_aux-tip-a006",
    "knowledgeId": "tashi_aux-tip-a006",
    "grammarId": "tashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:tashi_aux-tip-u001",
    "knowledgeId": "tashi_aux-tip-u001",
    "grammarId": "tashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:tashi_aux-tip-u002",
    "knowledgeId": "tashi_aux-tip-u002",
    "grammarId": "tashi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:gotoshi_aux-tip-a001",
    "knowledgeId": "gotoshi_aux-tip-a001",
    "grammarId": "gotoshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:gotoshi_aux-tip-a002",
    "knowledgeId": "gotoshi_aux-tip-a002",
    "grammarId": "gotoshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:gotoshi_aux-tip-a003",
    "knowledgeId": "gotoshi_aux-tip-a003",
    "grammarId": "gotoshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:gotoshi_aux-tip-a004",
    "knowledgeId": "gotoshi_aux-tip-a004",
    "grammarId": "gotoshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:gotoshi_aux-tip-a005",
    "knowledgeId": "gotoshi_aux-tip-a005",
    "grammarId": "gotoshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:gotoshi_aux-tip-a006",
    "knowledgeId": "gotoshi_aux-tip-a006",
    "grammarId": "gotoshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": false
  },
  {
    "cardId": "tip:gotoshi_aux-tip-u001",
    "knowledgeId": "gotoshi_aux-tip-u001",
    "grammarId": "gotoshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  },
  {
    "cardId": "tip:gotoshi_aux-tip-u002",
    "knowledgeId": "gotoshi_aux-tip-u002",
    "grammarId": "gotoshi_aux",
    "kind": "tip",
    "backTemplate": "tip",
    "reserved": true
  }
];
function validateSlots(slots,grammar){
 const known=new Set(grammar.map(g=>g.id)),ids=new Set(),ks=new Set();
 for(const s of slots){
 if(!known.has(s.grammarId)||typeof s.knowledgeId!=="string"||!s.knowledgeId.startsWith(s.grammarId+"-tip-")||s.cardId!=="tip:"+s.knowledgeId||s.kind!=="tip"||s.backTemplate!=="tip"||ids.has(s.cardId)||ks.has(s.knowledgeId))throw Error("Invalid or duplicate slot: "+s.cardId);
 ids.add(s.cardId);ks.add(s.knowledgeId);
 }
}

function buildPreview(slots,grammar){
 validateSlots(slots,grammar);
 return slots.map(s=>({cardId:s.cardId,knowledgeId:s.knowledgeId,grammarId:s.grammarId,kind:"tip",backTemplate:"tip",text:null,previewOnly:true,eligible:false}));
}

function compileTips(slots,grammar,records,{requireCoverage=false}={}){
 validateSlots(slots,grammar);
 if(!Array.isArray(records))throw Error("Expected reviewed records array");
 const byId=new Map(slots.map(s=>[s.knowledgeId,s])),seen=new Set(),out=[];
 for(const r of records){
 if(!r||typeof r.knowledgeId!=="string"||seen.has(r.knowledgeId))throw Error("Missing or duplicate knowledgeId");
 seen.add(r.knowledgeId);
 const s=byId.get(r.knowledgeId);
 if(!s||r.grammarId!==s.grammarId)throw Error("Unmapped or wrong grammar: "+r.knowledgeId);
 if(r.reviewStatus!=="approved"||r.publicationStatus!=="approved")continue;
 if(typeof r.text!=="string"||!r.text.trim()||/[\r\n]/.test(r.text))throw Error("Approved text must contain one nonempty line: "+r.knowledgeId);
 if(r.heading!=null&&(typeof r.heading!=="string"||/[\r\n]/.test(r.heading)))throw Error("Invalid heading: "+r.knowledgeId);
 out.push({cardId:s.cardId,grammarId:s.grammarId,knowledgeId:s.knowledgeId,kind:"tip",backTemplate:"tip",text:r.text,...(r.heading?{heading:r.heading}:{})});
 }
 const order=new Map(slots.map((s,i)=>[s.cardId,i]));out.sort((a,b)=>order.get(a.cardId)-order.get(b.cardId));
 if(requireCoverage){const have=new Set(out.map(s=>s.grammarId));const missing=grammar.filter(g=>!have.has(g.id));if(missing.length)throw Error("Missing approved tips: "+missing.map(g=>g.id).join(","))}
 return {schemaVersion:1,cards:out};
}

function extendSlots(slots,grammar,additions){
 const next=[...slots,...additions.map(a=>({cardId:"tip:"+a.knowledgeId,knowledgeId:a.knowledgeId,grammarId:a.grammarId,kind:"tip",backTemplate:"tip",reserved:true}))];validateSlots(next,grammar);return next;
}

function runChecks(){
 let n=0;const check=(v,label)=>{if(!v)throw Error(label);n++},fail=(fn,label)=>{let failed=false;try{fn()}catch(e){failed=true}check(failed,label)};
 const p=buildPreview(SLOTS,GRAMMAR);
 check(GRAMMAR.length===28,"28 grammar");
 check(SLOTS.length===275,"275 slots");
 check(SLOTS.filter(s=>!s.reserved).length===174,"174 existing");
 check(SLOTS.filter(s=>s.reserved).length===101,"101 reserves");
 check(p.every(s=>s.text===null&&s.previewOnly&&!s.eligible),"preview nonawardable");
 check(new Set(p.map(s=>s.cardId)).size===275,"unique IDs");
 const a=SLOTS[0],b=SLOTS[1],c=SLOTS[2];
 const rec=(s,text,reviewStatus="approved",publicationStatus="approved")=>({knowledgeId:s.knowledgeId,grammarId:s.grammarId,text,reviewStatus,publicationStatus,internal:"not public"});
 check(compileTips(SLOTS,GRAMMAR,[]).cards.length===0,"no drafts");
 const r=compileTips(SLOTS,GRAMMAR,[rec(c,"確認用。","draft"),rec(b,"確認用二。","approved","pending"),rec(a,"確認用一。")]);
 check(r.cards.length===1&&r.cards[0].cardId===a.cardId,"approval pair");
 check(!("internal" in r.cards[0])&&!JSON.stringify(r).includes("not public"),"metadata stripped");
 check(compileTips(SLOTS,GRAMMAR,[rec(a,"  確認用。 ")]).cards[0].text==="  確認用。 ","preserve exact text");
 check(compileTips(SLOTS,GRAMMAR,[rec(b,"二"),rec(a,"一")]).cards[0].cardId===a.cardId,"order independent");
 fail(()=>compileTips(SLOTS,GRAMMAR,[rec(a,"一"),rec(a,"二")]),"duplicate records");
 fail(()=>compileTips(SLOTS,GRAMMAR,[{...rec(a,"一"),grammarId:b.grammarId+"x"}]),"wrong grammar");
 fail(()=>compileTips(SLOTS,GRAMMAR,[{...rec(a,"一"),knowledgeId:"unknown"}]),"unknown id");
 fail(()=>compileTips(SLOTS,GRAMMAR,[rec(a," ")]),"blank approved");
 fail(()=>compileTips(SLOTS,GRAMMAR,[rec(a,"一\n二")]),"multi-line");
 fail(()=>compileTips(SLOTS,GRAMMAR,[],{requireCoverage:true}),"coverage gate");
 const all=GRAMMAR.map(g=>rec(SLOTS.find(s=>s.grammarId===g.id),"確認用"));
 check(compileTips(SLOTS,GRAMMAR,all,{requireCoverage:true}).cards.length===28,"coverage all");
 const ext=extendSlots(SLOTS,GRAMMAR,[{knowledgeId:"keri-tip-u999",grammarId:"keri"}]);
 check(ext.length===276&&ext[0].cardId===a.cardId,"append stable");
 fail(()=>extendSlots(SLOTS,GRAMMAR,[{knowledgeId:a.knowledgeId,grammarId:a.grammarId}]),"duplicate slot");
 const corrected=compileTips(SLOTS,GRAMMAR,[rec(a,"修正後")]).cards[0];
 check(corrected.cardId===r.cards[0].cardId,"revision identity");
 return n;
}
export { GRAMMAR, SLOTS, buildPreview, compileTips, extendSlots, runChecks };
