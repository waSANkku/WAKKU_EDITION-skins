# WAKKU HOME 추가 스킨

[WAKKU HOME](https://github.com/waSANkku/WAKKU_EDITION)에 따로 설치해서 쓰는 게시판 스킨 모음이에요.

| 스킨 | 폴더 | 설명 | 필요 버전 |
|---|---|---|---|
| 박제 카드 | `skins/clip` | 게시판에 바로 붙여넣어 카드로 박제해 두는 스킨 | 1.0.3 이상 |
| 영화 티켓 | `skins/movie` | 본 영화를 티켓 모양 카드로 기록하는 스킨 (TMDB 검색 지원) | 1.0.3 이상 |
| Roll20 시트 쇼케이스 | `skins/roll20-sheet` | Roll20 커스텀 캐릭터 시트(HTML·CSS·translation.json)를 올려 실제처럼 미리 보는 스킨 | 1.0.3 이상 |

## 설치 방법

1. [Releases](https://github.com/waSANkku/WAKKU_EDITION-skins/releases)에서 원하는 스킨 ZIP을 받아요.
2. PC에서 압축을 풀고, 나온 `skins/` 폴더를 사이트 폴더에 그대로 덮어써요.
3. 관리자 → 게시판 관리에서 스킨을 골라요.

- 본체를 업데이트해도 설치한 스킨은 지워지지 않아요.
- 영화 티켓 스킨의 영화 검색은 관리자에서 **TMDB API 읽기 액세스 토큰**을 넣으면 쓸 수 있어요.

## 점검

- `php tests/test-roll20-sheet.php <본체 폴더>`: Roll20 시트 스킨 API를 메모리 DB로 점검해요.
- `tests/roll20-sheet-preview.html`: 저장소 폴더를 웹 서버로 띄워 열면 예제 시트로 미리보기 런타임을 확인할 수 있어요.

## 라이선스

본체와 같은 [PolyForm Noncommercial 1.0.0](LICENSE)이에요.
