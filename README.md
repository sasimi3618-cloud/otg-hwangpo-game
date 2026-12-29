# OTG 마계촌: 황포의 밤

19m/s 돌풍을 뚫고 폭풍 화로를 격파하라! 8/16비트 캠핑 액션 게임.

- 웹에서 바로 플레이: https://otg-hwangpo-game.vercel.app/
- 카카오톡·문자 등으로 링크를 받은 사람은 스마트폰·PC 브라우저에서 바로 실행됩니다.
- 최고 점수·클리어 횟수·최고 기록은 플레이한 사람의 브라우저(`localStorage`)에만 저장됩니다. 서버·로그인·개인정보 수집 없음.

## 조작

| 동작 | 키보드 | 화면 버튼(폰) |
| --- | --- | --- |
| 이동 | ← → / A D | ◀ ▶ |
| 앉기 (강풍 버티기) | ↓ / S | ▼ |
| 점프 | Z / Space / ↑ / W | JUMP |
| 공격 | X / J / Enter | ATK |
| 무기 교체 | C / K | SWAP |
| 일시정지 | P / Esc | II |

## 구성

- `index.html` — 화면 · CSS · 픽셀 폰트 선언
- `game.js` — 게임 본체 (1스테이지, 보스)
- `assets/game/` — 스프라이트 PNG 24장
- `assets/fonts/` — Galmuri11 (Regular/Bold), Press Start 2P (OFL) 웹폰트
- `og-image.png` — 카톡 공유 썸네일 (1200×600)
