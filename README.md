# ORBIT

[태양계 비행 시작](https://didgmltmd.github.io/three/) · [시네마 투어](https://didgmltmd.github.io/three/?tour)

태양계 전경에서 출발해 수성부터 해왕성까지 차례로 날아갑니다. 카메라의 위치와 시선을 따로 계산해 행성을 스쳐 지나갈 때 시선이 다음 행성 쪽으로 먼저 향합니다.

| 동작 | 데스크톱 | 터치 |
| --- | --- | --- |
| 다음 행성으로 비행 | 휠 아래 또는 Page Down | 위로 밀기 |
| 이전 행성으로 비행 | 휠 위 또는 Page Up | 아래로 밀기 |
| 행성 회전 | 드래그 | 가로로 밀기 |
| 확대·축소 | Shift + 휠 또는 +, − | 두 손가락 핀치 |
| 시점 초기화 | 더블 클릭 또는 0 | 초기화 버튼 |

공전 주기의 비율은 실제 자료에 맞췄습니다. 비행과 관찰을 위해 천체 크기와 간격, 초기 위치는 연출했습니다. 크기 비교에서는 두 행성의 적도 지름을 같은 축척으로 표시합니다. 입체 비행에는 WebGL 2가 필요합니다.

## 로컬 실행과 검증

Node.js 22와 Chrome을 사용합니다.

```sh
npm ci
npm run dev
```

`npm run build` 후 `npm test`로 카메라 경로와 브라우저 조작을 검사합니다. `main`에 푸시하면 GitHub Actions가 빌드와 테스트를 거쳐 `dist`만 GitHub Pages에 배포합니다.

## 자료와 라이선스

- [NASA Planetary Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/)와 [NASA Science](https://science.nasa.gov/solar-system/planets/)를 행성 정보에 사용했습니다.
- 행성 표면과 고리, 달, 별과 은하수 지도는 [Solar System Scope](https://www.solarsystemscope.com/textures/)의 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 자료입니다. 원본 위에 셰이더로 조명과 색상, 그림자를 적용했습니다.
- [Three.js](public/licenses/three.txt), [Pretendard](public/licenses/pretendard.txt), [Outfit](public/licenses/outfit.txt)의 라이선스를 함께 제공합니다.
