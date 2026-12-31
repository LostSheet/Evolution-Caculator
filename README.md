# 특성·각인 계산기

로스트아크 2부의 전투 특성 32포인트와 각인 5칸을 어떻게 채우면 한 방과 DPS가 높은지,
한 방 × DPS 파레토 프론티어로 보여 준다. 사양은 `SPEC.md`에 있다.

같은 앱에 두 번째 도구가 있다 — **생활 물약·정수**(`#/life`). 로아샵의 생명의 기운 회복물약과
도약의 정수를 크리스탈로 살 만한지, 시세와 획득량을 넣어 본다. 사양은 `SPEC-life.md`에 있다.

```bash
npm install
npm run dev      # 개발 서버
npm test         # 계산·탐색 검산
npm run build    # docs/ 에 빌드 (GitHub Pages)
```

## 가져다 쓰기

코드와 문서는 MIT 라이선스다(`LICENSE`). 가져다가 고치고, 다른 사이트나 앱에 넣어도 된다.

- 이 계산기가 하는 일: 특성 배분 × 펫 × 각인 조합 × 칸 배치를 **전부 따져서**, 한 방과 DPS 어느 쪽으로도
  지지 않는 세팅만 곡선으로 보여 준다. 식과 탐색 방법은 `SPEC.md` 5 · 6장에 있다.
- 가져다 쓰면 출처를 적어 주면 고맙겠다 — `LostSheet 특성·각인 계산기` · https://github.com/LostSheet/Evolution-Caculator
- `public/icons/` 아래의 그림은 로스트아크의 것(스마일게이트 RPG)이고, 이 라이선스의 대상이 아니다. `NOTICE`에도 적혀 있다.

