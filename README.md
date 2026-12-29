# WAKKU HOME 추가 스킨

[WAKKU HOME](https://github.com/waSANkku/WAKKU_EDITION)에 따로 설치해서 쓰는 게시판 스킨 모음이에요.

| 스킨 | 폴더 | 설명 | 필요 버전 |
|---|---|---|---|
| 박제 카드 | `skins/clip` | 게시판에 바로 붙여넣어 카드로 박제해 두는 스킨 | 1.0.3 이상 |
| 티켓 (영화·독서·게임) | `skins/movie` | 영화·독서·게임 등을 티켓 모양 카드로 기록하는 스킨 (직접 입력·분류 필터·이미지 업로드·TMDB 검색 지원) | 1.0.3 이상 |
| Roll20 시트 쇼케이스 | `skins/roll20-sheet` | Roll20 커스텀 캐릭터 시트(HTML·CSS·translation.json)를 올려 실제처럼 미리 보는 스킨 | 1.0.3 이상 |
| 세션 기록 | `skins/session-record` | TRPG 세션 이력·다회차 플레이 타임·대시보드·공수표·캘린더 연동·세션 영수증(SUM/COUNT·PNG 저장)을 지원하는 스킨. 설정의 **기록 용도**를 범용으로 바꾸면 소설·영화 등의 기록장으로 쓸 수 있어요 | 1.0.3 이상 |
| 캐릭터 | `skins/character` | 룰별 캐릭터 모아보기·두상·SD 카드·구글 시트 연동·시트 내보내기(.zip/.html/.xlsx/.csv) 업로드·양식 공유(캐릭터마다 값만 저장)·시트 위에서 값 수정·TRPG 게시판의 참가 세션 표시·위키 형식 프로필(각주·스포일러·접는 목차·인물 관계 카드)·탭 숨기기와 순서 변경을 지원하는 독립 스킨 | 1.0.3 이상 |

## 설치 방법

1. [Releases](https://github.com/waSANkku/WAKKU_EDITION-skins/releases)에서 원하는 스킨 ZIP을 받아요.
2. PC에서 압축을 풀고, 나온 `skins/` 폴더를 사이트 폴더에 그대로 덮어써요.
3. 관리자 → 게시판 관리에서 스킨을 골라요.

- 본체를 업데이트해도 설치한 스킨은 지워지지 않아요.
- 티켓 스킨은 TMDB 토큰 없이도 직접 입력으로 쓸 수 있고, 영화 검색을 원할 때만 관리자에서 **TMDB API 읽기 액세스 토큰**을 넣으면 돼요.

## 점검

- `php tests/test-roll20-sheet.php <본체 폴더>`: Roll20 시트 스킨 API를 메모리 DB로 점검해요.
- `php tests/test-session-record-mode.php <본체 폴더>`: 세션 기록 스킨의 기록 용도 설정을 메모리 DB로 점검해요.
- `php tests/test-character.php <본체 폴더>`: 캐릭터 스킨 API를 메모리 DB로 점검해요.
- `node tests/test-character-sheet.mjs`: 캐릭터 스킨 시트 파서(XLSX·HTML-ZIP·CSV·TSV)와 프리셋 데이터 머지를 점검해요.
- `tests/character-preview.html`: 저장소 폴더를 웹 서버로 띄워 열면 두상·SD 카드·구글 시트·업로드 시트 자유 편집·프리셋 기능을 체험할 수 있어요.
- `tests/roll20-sheet-preview.html`: 저장소 폴더를 웹 서버로 띄워 열면 예제 시트로 미리보기 런타임을 확인할 수 있어요.

## 라이선스

본체와 같은 [PolyForm Noncommercial 1.0.0](LICENSE)이에요.
