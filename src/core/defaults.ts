// 처음 여는 사람에게 깔리는 프리셋 — 직업마다 하나씩. SPEC.md 3장.
// 값은 2026-12-27에 실제로 쓰던 프리셋에서 옮긴 것이다. 저장분과 같은 꼴이라 sanitizePreset으로 읽는다.
// 유물 단계는 여기 적지 않는다 — 처음 여는 저장소는 모든 각인이 4단계다(storage.ts의 freshStore).
// 각인은 기본 설정(상시는 후보 · 조건부는 비중 0 · 에테르 포식자와 마나의 흐름은 제외)과 다른 것만 적는다.
export const DEFAULT_PRESETS: readonly unknown[] = [
  {
    "id": "tracer",
    "name": "셀레스티얼 보우 트레이서",
    "range": {
      "crit": [
        0,
        16
      ],
      "spec": [
        16,
        16
      ],
      "swift": [
        0,
        16
      ],
      "prow": [
        0,
        16
      ]
    },
    "pet": "auto",
    "buffs": {
      "feast": 5,
      "weights": {
        "bard": 1,
        "holyknight": 1,
        "valkyrie": 1,
        "artist": 1,
        "eadalin": 1,
        "azakiel": 0
      },
      "synergyCount": {
        "critRate": 0,
        "critHit": 1
      }
    },
    "rows": [
      {
        "id": "tracer-1",
        "on": true,
        "label": "퍼펙트 릴리즈",
        "kind": "fixed",
        "target": "critDamage",
        "value": -60
      },
      {
        "id": "tracer-2",
        "on": true,
        "label": "퍼펙트 릴리즈",
        "kind": "crit",
        "bonus": 70,
        "share": null,
        "atCrit": 100,
        "always": true,
        "noCooldown": false,
        "atCooldown": 0
      }
    ],
    "slots": [
      1,
      1,
      1,
      0,
      0
    ],
    "engravings": {
      "mass-increase": {
        "role": "excluded",
        "share": 0
      },
      "mp-efficiency-increase": {
        "role": "candidate",
        "share": 55
      },
      "all-out-attack": {
        "role": "locked",
        "share": 95
      },
      "hit-master": {
        "role": "candidate",
        "share": 99
      },
      "ambush-master": {
        "role": "excluded",
        "share": 1
      },
      "master-brawler": {
        "role": "excluded",
        "share": 0
      }
    },
    "cond": {
      "critMin": null,
      "atkMin": null,
      "moveMin": null
    }
  },
  {
    "id": "valkyrie",
    "name": "빛의 기사 발키리",
    "range": {
      "crit": [
        0,
        16
      ],
      "spec": [
        0,
        0
      ],
      "swift": [
        0,
        16
      ],
      "prow": [
        0,
        16
      ]
    },
    "pet": "auto",
    "buffs": {
      "feast": 5,
      "weights": {
        "bard": 1,
        "holyknight": 1,
        "valkyrie": 1,
        "artist": 1,
        "eadalin": 1,
        "azakiel": 0
      },
      "synergyCount": {
        "critRate": 0,
        "critHit": 1
      }
    },
    "rows": [
      {
        "id": "valkyrie-1",
        "on": true,
        "label": "",
        "kind": "crit",
        "bonus": 55,
        "share": null,
        "atCrit": 100,
        "always": false,
        "noCooldown": false,
        "atCooldown": 0
      },
      {
        "id": "valkyrie-2",
        "on": true,
        "label": "",
        "kind": "crit",
        "bonus": 150,
        "share": 50,
        "atCrit": 100,
        "always": false,
        "noCooldown": false,
        "atCooldown": 0
      },
      {
        "id": "valkyrie-3",
        "on": true,
        "label": "",
        "kind": "fixed",
        "target": "critRate",
        "value": 15
      },
      {
        "id": "valkyrie-4",
        "on": true,
        "label": "",
        "kind": "fixed",
        "target": "moveSpeed",
        "value": 20
      }
    ],
    "slots": [
      7,
      7,
      0,
      0,
      0
    ],
    "engravings": {
      "mass-increase": {
        "role": "excluded",
        "share": 0
      },
      "mp-efficiency-increase": {
        "role": "candidate",
        "share": 50
      },
      "hit-master": {
        "role": "candidate",
        "share": 97
      }
    },
    "cond": {
      "critMin": null,
      "atkMin": null,
      "moveMin": null
    }
  },
  {
    "id": "aeromancer",
    "name": "질풍노도 기상술사",
    "range": {
      "crit": [
        0,
        16
      ],
      "spec": [
        0,
        0
      ],
      "swift": [
        0,
        16
      ],
      "prow": [
        0,
        16
      ]
    },
    "pet": "auto",
    "buffs": {
      "feast": 5,
      "weights": {
        "bard": 1,
        "holyknight": 1,
        "valkyrie": 1,
        "artist": 1,
        "eadalin": 1,
        "azakiel": 0
      },
      "synergyCount": {
        "critRate": 1,
        "critHit": 0
      }
    },
    "rows": [
      {
        "id": "aeromancer-1",
        "on": true,
        "label": "질풍노도",
        "kind": "speed",
        "source": "atkSpeed",
        "ratio": 120,
        "target": "critDamage"
      },
      {
        "id": "aeromancer-2",
        "on": true,
        "label": "질풍노도",
        "kind": "speed",
        "source": "moveSpeed",
        "ratio": 30,
        "target": "critRate"
      },
      {
        "id": "aeromancer-3",
        "on": true,
        "label": "질풍노도",
        "kind": "fixed",
        "target": "bothSpeed",
        "value": 12
      },
      {
        "id": "aeromancer-4",
        "on": true,
        "label": "칼바람",
        "kind": "fixed",
        "target": "critDamage",
        "value": 200
      }
    ],
    "slots": [
      7,
      7,
      0,
      0,
      0
    ],
    "engravings": {
      "mp-efficiency-increase": {
        "role": "candidate",
        "share": 75
      },
      "hit-master": {
        "role": "candidate",
        "share": 98
      },
      "ambush-master": {
        "role": "excluded",
        "share": 1
      },
      "master-brawler": {
        "role": "excluded",
        "share": 0
      },
      "stabilized-status": {
        "role": "excluded",
        "share": 0
      },
      "masters-tenacity": {
        "role": "excluded",
        "share": 0
      },
      "barricade": {
        "role": "excluded",
        "share": 0
      }
    },
    "cond": {
      "critMin": null,
      "atkMin": null,
      "moveMin": null
    }
  },
  {
    "id": "summoner",
    "name": "상소 서머너",
    "range": {
      "crit": [
        0,
        16
      ],
      "spec": [
        16,
        16
      ],
      "swift": [
        0,
        16
      ],
      "prow": [
        0,
        16
      ]
    },
    "pet": "spec",
    "buffs": {
      "feast": 5,
      "weights": {
        "bard": 1,
        "holyknight": 1,
        "valkyrie": 1,
        "artist": 1,
        "eadalin": 1,
        "azakiel": 0
      },
      "synergyCount": {
        "critRate": 0,
        "critHit": 0
      }
    },
    "rows": [
      {
        "id": "summoner-1",
        "on": true,
        "label": "슈르디 + 상소",
        "kind": "fixed",
        "target": "critRate",
        "value": 27.8
      }
    ],
    "slots": [
      7,
      7,
      0,
      0,
      0
    ],
    "engravings": {
      "mass-increase": {
        "role": "excluded",
        "share": 0
      },
      "spirit-absorption": {
        "role": "excluded",
        "share": 0
      },
      "mp-efficiency-increase": {
        "role": "candidate",
        "share": 30
      },
      "hit-master": {
        "role": "candidate",
        "share": 95
      }
    },
    "cond": {
      "critMin": null,
      "atkMin": null,
      "moveMin": null
    }
  },
  {
    "id": "souleater",
    "name": "만월 소울이터",
    "range": {
      "crit": [
        0,
        16
      ],
      "spec": [
        16,
        16
      ],
      "swift": [
        0,
        16
      ],
      "prow": [
        0,
        16
      ]
    },
    "pet": "spec",
    "buffs": {
      "feast": 5,
      "weights": {
        "bard": 1,
        "holyknight": 1,
        "valkyrie": 1,
        "artist": 1,
        "eadalin": 1,
        "azakiel": 0
      },
      "synergyCount": {
        "critRate": 0,
        "critHit": 0
      }
    },
    "rows": [
      {
        "id": "souleater-1",
        "on": true,
        "label": "만월",
        "kind": "fixed",
        "target": "critRate",
        "value": 34
      },
      {
        "id": "souleater-2",
        "on": true,
        "label": "",
        "kind": "fixed",
        "target": "moveSpeed",
        "value": 39.2
      },
      {
        "id": "souleater-3",
        "on": true,
        "label": "",
        "kind": "fixed",
        "target": "atkSpeed",
        "value": 10
      }
    ],
    "slots": [
      7,
      7,
      0,
      0,
      0
    ],
    "engravings": {
      "mass-increase": {
        "role": "excluded",
        "share": 0
      },
      "mp-efficiency-increase": {
        "role": "candidate",
        "share": 95
      },
      "hit-master": {
        "role": "candidate",
        "share": 80
      }
    },
    "cond": {
      "critMin": null,
      "atkMin": null,
      "moveMin": null
    }
  },
  {
    "id": "guardian",
    "name": "업화 가나",
    "range": {
      "crit": [
        0,
        16
      ],
      "spec": [
        16,
        16
      ],
      "swift": [
        0,
        16
      ],
      "prow": [
        0,
        16
      ]
    },
    "pet": "spec",
    "buffs": {
      "feast": 5,
      "weights": {
        "bard": 0,
        "holyknight": 0,
        "valkyrie": 0,
        "artist": 0,
        "eadalin": 1,
        "azakiel": 0
      },
      "synergyCount": {
        "critRate": 0,
        "critHit": 0
      }
    },
    "rows": [
      {
        "id": "guardian-1",
        "on": true,
        "label": "만월",
        "kind": "fixed",
        "target": "critRate",
        "value": 20
      },
      {
        "id": "guardian-2",
        "on": true,
        "label": "",
        "kind": "fixed",
        "target": "bothSpeed",
        "value": 15
      }
    ],
    "slots": [
      7,
      7,
      0,
      0,
      0
    ],
    "engravings": {
      "mass-increase": {
        "role": "excluded",
        "share": 0
      },
      "hit-master": {
        "role": "candidate",
        "share": 95
      }
    },
    "cond": {
      "critMin": null,
      "atkMin": null,
      "moveMin": null
    }
  },
  {
    "id": "wildsoul",
    "name": "환각 환수사",
    "range": {
      "crit": [
        0,
        16
      ],
      "spec": [
        0,
        0
      ],
      "swift": [
        0,
        16
      ],
      "prow": [
        0,
        16
      ]
    },
    "pet": "auto",
    "buffs": {
      "feast": 5,
      "weights": {
        "bard": 0,
        "holyknight": 0,
        "valkyrie": 0,
        "artist": 0,
        "eadalin": 1,
        "azakiel": 0
      },
      "synergyCount": {
        "critRate": 0,
        "critHit": 0
      }
    },
    "rows": [
      {
        "id": "wildsoul-1",
        "on": true,
        "label": "",
        "kind": "fixed",
        "target": "critDamage",
        "value": 300
      },
      {
        "id": "wildsoul-2",
        "on": true,
        "label": "",
        "kind": "fixed",
        "target": "bothSpeed",
        "value": 20
      }
    ],
    "slots": [
      7,
      7,
      0,
      0,
      0
    ],
    "engravings": {
      "spirit-absorption": {
        "role": "excluded",
        "share": 0
      },
      "mp-efficiency-increase": {
        "role": "candidate",
        "share": 95
      },
      "hit-master": {
        "role": "candidate",
        "share": 95
      }
    },
    "cond": {
      "critMin": null,
      "atkMin": null,
      "moveMin": null
    }
  },
  {
    "id": "soulfist",
    "name": "역천 기공",
    "range": {
      "crit": [
        0,
        16
      ],
      "spec": [
        16,
        16
      ],
      "swift": [
        0,
        16
      ],
      "prow": [
        0,
        16
      ]
    },
    "pet": "spec",
    "buffs": {
      "feast": 5,
      "weights": {
        "bard": 0,
        "holyknight": 0,
        "valkyrie": 0,
        "artist": 0,
        "eadalin": 1,
        "azakiel": 0
      },
      "synergyCount": {
        "critRate": 0,
        "critHit": 0
      }
    },
    "rows": [
      {
        "id": "soulfist-1",
        "on": true,
        "label": "",
        "kind": "fixed",
        "target": "critRate",
        "value": 10
      },
      {
        "id": "soulfist-2",
        "on": true,
        "label": "",
        "kind": "fixed",
        "target": "critDamage",
        "value": 16
      },
      {
        "id": "soulfist-3",
        "on": true,
        "label": "",
        "kind": "fixed",
        "target": "atkSpeed",
        "value": 22.87
      }
    ],
    "slots": [
      5,
      0,
      0,
      0,
      0
    ],
    "engravings": {
      "spirit-absorption": {
        "role": "excluded",
        "share": 0
      },
      "hit-master": {
        "role": "candidate",
        "share": 60
      }
    },
    "cond": {
      "critMin": 90,
      "atkMin": null,
      "moveMin": null
    }
  }
];
