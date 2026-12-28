<?php
// 캐릭터 스킨 API 점검 (메모리 DB, 실제 사이트 DB에는 손대지 않아요)
// 실행: php tests/test-character.php <WAKKU HOME 본체 폴더>
declare(strict_types=1);

class TestResponse extends Exception
{
    public $data;
    public function __construct($data) { parent::__construct('ok'); $this->data = $data; }
}
class TestFailure extends Exception {}

$core = rtrim($argv[1] ?? '', '/' . chr(92));
if (!is_file($core . '/api/db.php')) {
    fwrite(STDERR, "사용법: php tests/test-character.php <본체 폴더>\n");
    exit(2);
}

$GLOBALS['admin'] = false;
$GLOBALS['input'] = [];
$GLOBALS['raw'] = 0;

function cfg($key, $default = null)
{
    $map = ['db_dsn' => 'sqlite::memory:', 'db_user' => null, 'db_pass' => null, 'admin_hash' => 'x'];
    return array_key_exists($key, $map) ? $map[$key] : $default;
}
function starts_with($s, $prefix) { return strncmp($s, $prefix, strlen($prefix)) === 0; }
function is_admin() { return $GLOBALS['admin']; }
function require_admin() { if (!is_admin()) { fail('admin required', 403); } }
function json_body(int $max = 3145728)
{
    if ($GLOBALS['raw'] > $max) { fail('요청이 너무 커요.', 413); }
    return $GLOBALS['input'];
}
// 본체의 HTML 정화 함수 대신: 스크립트만 지워서 '거르는 단계를 거치는지' 확인해요
function sanitize_html(string $html): string { return (string) preg_replace('#<script.*?</script>#is', '', $html); }
function board_read_filter_sql(string $alias = 'b'): string { return $GLOBALS['read_filter'] ?? ''; }
function instance($type) { return ['id' => 1, 'skin' => 'character']; }
function ok($data = null) { throw new TestResponse($data); }
function fail($message, $code = 400) { throw new TestFailure($message, $code); }

require $core . '/api/db.php';
define('NH_SKIN_API', true);
$routes = require __DIR__ . '/../skins/character/api.php';

db()->exec("CREATE TABLE IF NOT EXISTS boards (id INTEGER PRIMARY KEY)");
db()->exec('INSERT OR IGNORE INTO boards (id) VALUES (1)');

function call_api(string $r, array $in = [], array $get = [])
{
    global $routes;
    $_GET = $get;
    $GLOBALS['input'] = $in;
    $GLOBALS['raw'] = strlen(json_encode($in));
    try {
        $routes[$r][1]();
    } catch (TestResponse $res) {
        return $res->data;
    }
    throw new Exception("$r: 응답 없음");
}

function expect_fail(callable $fn, string $msg): void
{
    try {
        $fn();
    } catch (TestFailure $e) {
        echo "ok  $msg\n";
        return;
    }
    throw new Exception("실패해야 함: $msg");
}

function check(bool $cond, string $msg): void
{
    if (!$cond) { throw new Exception("검증 실패: $msg"); }
    echo "ok  $msg\n";
}

// 1. 빈 목록 + 기본 스킨 설정
$empty = call_api('list');
check($empty['entries'] === [] && $empty['rules'] === [] && $empty['presets'] === [], '빈 목록 조회');
check($empty['settings']['list_style'] === 'archive' && $empty['settings']['group_by_rule'] === true, '기본 리스트 스킨 설정(미니멀 도감)');
check(!array_key_exists('suggested_rules', $empty), '타 게시판 trpg_rules 추천 필드 제거');

// 2. 비관리자 쓰기 차단
expect_fail(function () { call_api('save', ['name' => 'A']); }, '비관리자 캐릭터 저장 차단');
expect_fail(function () { call_api('preset_save', ['name' => 'P', 'template' => ['tabs' => [['name' => 't', 'rows' => 1, 'cols' => 1, 'cells' => []]]]]); }, '비관리자 프리셋 저장 차단');
expect_fail(function () { call_api('rule_save', ['name' => '테스트룰']); }, '비관리자 룰 추가 차단');
expect_fail(function () { call_api('settings_save', ['list_style' => 'operator']); }, '비관리자 스킨 설정 차단');
expect_fail(function () { call_api('order_save', ['ids' => []]); }, '비관리자 순서 저장 차단');

$GLOBALS['admin'] = true;

// 3. 입력 검증
expect_fail(function () { call_api('save', ['name' => '  ']); }, '이름 필수 검증');
expect_fail(function () { call_api('save', ['name' => 'A', 'bust_color' => 'red']); }, '색상 형식 검증');
expect_fail(function () { call_api('save', ['name' => 'A', 'bust_image' => 'javascript:alert(1)']); }, '이미지 URL 스킴 검증');
expect_fail(function () { call_api('save', ['name' => 'A', 'sheet_mode' => 'google', 'google_sheet_url' => 'https://evil.example/sheet']); }, '구글 시트 도메인 검증');
expect_fail(function () { call_api('save', ['name' => 'A', 'sheet_mode' => 'google', 'google_sheet_url' => '']); }, '구글 시트 모드 URL 필수 검증');
expect_fail(function () { call_api('save', ['name' => 'A', 'sheet_mode' => 'upload', 'sheet' => ['bad' => true]]); }, '시트 tabs 구조 검증');
expect_fail(function () { call_api('settings_save', ['list_style' => 'invalid']); }, '리스트 스킨 값 검증');

// 4. 스킨 설정 저장 및 조회
$savedCfg = call_api('settings_save', ['list_style' => 'operator', 'group_by_rule' => false])['settings'];
check($savedCfg['list_style'] === 'operator' && $savedCfg['group_by_rule'] === false, '리스트 스킨 설정 저장');
check(call_api('list')['settings']['list_style'] === 'operator', '저장된 리스트 스킨 설정 조회');
preg_match_all("/\{ id: '(\w+)', label:/", (string) file_get_contents(__DIR__ . '/../skins/character/character.js'), $jsStyles);
check($jsStyles[1] === CHAR_LIST_STYLES, '화면과 API의 리스트 스킨 목록 일치');
check($empty['settings']['show'] === CHAR_LIST_FIELDS, '표시 항목 기본값(이름·캐치프레이즈·룰)');
$savedShow = call_api('settings_save', ['show' => ['tagline' => false, 'tags' => true, 'bogus' => true]])['settings']['show'];
check($savedShow === ['name' => true, 'original' => true, 'ruby' => true, 'sd' => true, 'tagline' => false, 'rule' => true, 'subtitle' => false, 'tags' => true], '표시 항목 저장 및 모르는 키 무시');
check(call_api('settings_save', ['group_by_rule' => false])['settings']['show'] === $savedShow, '다른 설정 저장 시 표시 항목 유지');
check($empty['settings']['char_accent'] === false, '포인트 컬러 기본값은 홈페이지 테마색');
call_api('settings_save', ['char_accent' => true]);
check(call_api('settings_save', ['group_by_rule' => false])['settings']['char_accent'] === true, '포인트 컬러 설정 저장·유지');
check($empty['settings']['hover_fx'] === 'auto', '호버 효과 기본값');
call_api('settings_save', ['hover_fx' => 'echo']);
check(call_api('settings_save', ['group_by_rule' => false])['settings']['hover_fx'] === 'echo', '호버 효과 저장·유지');
expect_fail(function () { call_api('settings_save', ['hover_fx' => 'boom']); }, '호버 효과 값 검증');
preg_match_all("/\{ fx: '(\w+)'/", (string) file_get_contents(__DIR__ . '/../skins/character/character.js'), $jsFx);
check($jsFx[1] === CHAR_HOVER_FX, '화면과 API의 호버 효과 목록 일치');
check($empty['settings']['per_row'] === 0 && $empty['settings']['per_row_mobile'] === 0, '한 줄 인원 기본값은 자동');
$rows = call_api('settings_save', ['per_row' => 99, 'per_row_mobile' => 2])['settings'];
check($rows['per_row'] === CHAR_PER_ROW_MAX && $rows['per_row_mobile'] === 2, '한 줄 인원 저장 및 상한');
check(call_api('settings_save', ['group_by_rule' => false])['settings']['per_row_mobile'] === 2, '한 줄 인원 유지');
preg_match_all("/\['(\w+)', '[^']+', (true|false)\]/", (string) file_get_contents(__DIR__ . '/../skins/character/character.js'), $jsFields);
check(array_combine($jsFields[1], array_map(static fn($v) => $v === 'true', $jsFields[2])) === CHAR_LIST_FIELDS, '화면과 API의 표시 항목 일치');

// 5. 게시판 내 룰 관리 (일괄 추가 · 중복 무시 · 순서 변경)
$bulk = call_api('rule_save', ['names' => ['자작룰A', '자작룰B', '자작룰A']]);
check($bulk['added'] === 2 && count($bulk['rules']) === 2, '룰 일괄 추가 및 중복 방지');
$rA = $bulk['rules'][0];
$rB = $bulk['rules'][1];
$reordered = call_api('rule_save', ['order' => [$rB['id'], $rA['id']]])['rules'];
check($reordered[0]['name'] === '자작룰B' && $reordered[1]['name'] === '자작룰A', '룰 순서 변경');

// 6. 캐릭터 등록 (단색만, 이미지 포함, 구글 시트)
$id1 = call_api('save', [
    'name' => '유하린',
    'subtitle' => '탐사자',
    'rule' => '자작룰A',
    'tagline' => '도서관을 좋아하는 사서',
    'tags' => '사서, 생존',
    'bust_color' => '#3b82f6',
    'sd_color' => '#93c5fd',
    'profile_memo' => '메모 줄1\n메모 줄2',
])['id'];
check($id1 === 1, '단색 전용 캐릭터 등록');

$id2 = call_api('save', [
    'name' => '서도윤',
    'rule' => '자작룰A',
    'bust_image' => '../uploads/' . str_repeat('a', 32) . '.png',
    'sd_image' => 'https://example.com/sd.png',
    'sheet_mode' => 'google',
    'google_sheet_url' => 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0',
    'google_sheet_height' => 960,
])['id'];
check($id2 === 2, '이미지+구글 시트 캐릭터 등록');

$sampleSheet = [
    'version' => 1,
    'source' => 'xlsx',
    'theme' => ['bg' => '#FFFFFF', 'fg' => '#111827', 'borderColor' => '#CBD5E1', 'fontFamily' => 'sans-serif', 'fontSize' => 12],
    'tabs' => [[
        'name' => '탐사자',
        'origName' => '탐사자',
        'origIndex' => 0,
        'rows' => 2,
        'cols' => 2,
        'colWidths' => [100, 140],
        'rowHeights' => [28, 28],
        'hiddenRows' => [],
        'hiddenCols' => [],
        'merges' => [],
        'cells' => [
            '0,0' => ['v' => '이름', 'o' => [0, 0, 0], 'ov' => '이름', 'role' => 'fixed', 's' => ['b' => true, 'bg' => '#1E293B', 'fg' => '#FFFFFF']],
            '0,1' => ['v' => '유하린', 'o' => [0, 0, 1], 'ov' => '유하린', 'role' => 'data'],
        ],
    ]],
];

// 7. 프리셋 저장 및 캐릭터 연결 (자동 룰 편입 포함)
$pid = call_api('preset_save', [
    'name' => '기본 양식',
    'rule' => '자작룰A',
    'description' => '네이비 헤더 양식',
    'template' => $sampleSheet,
])['id'];
check($pid === 1, '프리셋 저장');

$id3 = call_api('save', [
    'name' => '카엘',
    'rule' => '신규자동룰',
    'sheet_mode' => 'upload',
    'preset_id' => $pid,
    'sheet' => $sampleSheet,
])['id'];
check($id3 === 3, '업로드 시트 캐릭터 등록');

// 8. 목록 필터 / 룰 자동 편입 확인
$all = call_api('list');
check(count($all['entries']) === 3, '전체 목록 3명');
check(!array_key_exists('sheet', $all['entries'][0]) && !array_key_exists('sheet_json', $all['entries'][0]), '목록 응답에 시트 대용량 필드 제외');
check(count($all['rules']) === 3, '신규자동룰 포함 게시판 룰 3개');
check(count(call_api('list', [], ['rule' => '자작룰A'])['entries']) === 2, '룰별 필터링 2명');

// 9. 룰 이름 변경 시 캐릭터 & 프리셋 일괄 반영
call_api('rule_save', ['id' => $rA['id'], 'name' => '자작룰A-개정']);
check(call_api('entry', [], ['id' => (string) $id1])['rule'] === '자작룰A-개정', '룰 이름 변경이 캐릭터에 반영');
check(call_api('preset', [], ['id' => (string) $pid])['rule'] === '자작룰A-개정', '룰 이름 변경이 프리셋에 반영');

// 10. sheet_save 빠른 저장 & 조회수
call_api('sheet_save', [
    'id' => $id1,
    'sheet_mode' => 'upload',
    'preset_id' => $pid,
    'sheet' => $sampleSheet,
]);
$GLOBALS['admin'] = false;
$detail = call_api('entry', [], ['id' => (string) $id1, 'count' => '1']);
check($detail['views'] === 1, '방문자 조회수 증가');
check($detail['bust_color'] === '#3B82F6', '색상 대문자 정규화');
check($detail['preset_name'] === '기본 양식', '연결된 프리셋 이름 포함');
check($detail['sheet']['tabs'][0]['cells']['0,0']['v'] === '이름', '저장된 시트 데이터 조회');

// 11. 룰 삭제 시 소속 캐릭터 미분류 처리 (삭제되지 않음)
$GLOBALS['admin'] = true;
call_api('rule_delete', ['id' => $rA['id']]);
$afterRuleDel = call_api('entry', [], ['id' => (string) $id1]);
check($afterRuleDel['rule'] === '', '룰 삭제 후 소속 캐릭터 미분류 처리');
expect_fail(function () use ($rA) { call_api('rule_delete', ['id' => $rA['id']]); }, '삭제한 룰 재삭제 404');

// 12. 프리셋 수정 및 삭제 시 캐릭터 preset_id 정리 (시트 데이터는 보존)
call_api('preset_save', ['id' => $pid, 'name' => '수정 양식', 'rule' => '자작룰B', 'template' => $sampleSheet]);
check(call_api('preset', [], ['id' => (string) $pid])['name'] === '수정 양식', '프리셋 수정');
call_api('preset_delete', ['id' => $pid]);
$after = call_api('entry', [], ['id' => (string) $id1]);
check($after['preset_id'] === 0 && $after['sheet'] !== null, '프리셋 삭제 후 캐릭터 시트 보존 및 참조 정리');

// 13. 캐릭터 삭제 & 404
call_api('delete', ['id' => $id2]);
expect_fail(function () use ($id2) { call_api('delete', ['id' => $id2]); }, '삭제 후 재삭제 404');
expect_fail(function () { call_api('entry', [], ['id' => '999']); }, '없는 캐릭터 404');

// 대표 캐릭터 고정 · 순서
$ordA = call_api('save', ['name' => '순서A'])['id'];
$ordB = call_api('save', ['name' => '순서B'])['id'];
$ordC = call_api('save', ['name' => '순서C'])['id'];
$ordNames = static fn() => array_values(array_filter(array_column(call_api('list')['entries'], 'name'), static fn($n) => strpos($n, '순서') === 0));
check($ordNames() === ['순서C', '순서B', '순서A'], '고정이 없으면 최근 등록순');
call_api('order_save', ['ids' => [$ordA, $ordC]]);
check($ordNames() === ['순서A', '순서C', '순서B'], '고정한 순서가 먼저, 나머지는 최근 등록순');
expect_fail(function () { call_api('order_save', ['ids' => [999999]]); }, '없는 캐릭터 순서 저장 차단');
check($ordNames() === ['순서A', '순서C', '순서B'], '실패한 순서 저장은 기존 순서 유지');
call_api('order_save', ['ids' => []]);
check($ordNames() === ['순서C', '순서B', '순서A'], '고정 해제');
foreach ([$ordA, $ordB, $ordC] as $ordId) { call_api('delete', ['id' => $ordId]); }

// 양식 공유 + 값만 저장
$tplDoc = static fn(array $cells) => ['version' => 1, 'packed' => 1, 'keyed' => true, 'styles' => [], 'tabs' => [['name' => 't', 'origIndex' => 0, 'rows' => 3, 'cols' => 2, 'cells' => $cells]]];
$baseCells = ['0,0' => ['v' => '이름'], '0,1' => ['v' => '예시'], '1,0' => ['v' => '직업'], '1,1' => ['v' => '탐정', 'role' => 'data']];
$tp = call_api('preset_save', ['name' => '공유 양식', 'template' => $tplDoc($baseCells)])['id'];
$v1 = call_api('save', ['name' => '값1', 'sheet_mode' => 'upload', 'preset_id' => $tp, 'sheet_values' => ['0:0:1' => '유하린', '0:2:0' => '']])['id'];
$v2 = call_api('save', ['name' => '값2', 'sheet_mode' => 'upload', 'preset_id' => $tp, 'sheet_values' => []])['id'];
$sheetOf = static fn(int $cid) => call_api('entry', [], ['id' => (string) $cid]);
$raw = db()->query("SELECT sheet_json FROM character_entries WHERE id = $v1")->fetchColumn();
check($raw === '{"v":2,"d":{"0:0:1":"유하린","0:2:0":""}}', '캐릭터에는 바뀐 값만 저장');
$e1 = $sheetOf($v1);
check($e1['sheet'] === null && (array) $e1['sheet_values'] === ['0:0:1' => '유하린', '0:2:0' => ''] && $e1['template']['tabs'][0]['name'] === 't', '값과 양식을 함께 조회');
check(json_encode($sheetOf($v2)['sheet_values']) === '{}', '바뀐 값이 없어도 양식 연결 유지');
call_api('sheet_save', ['id' => $v1, 'preset_id' => 0]);
call_api('save', ['id' => $v1, 'name' => '값1', 'sheet_mode' => 'upload', 'preset_id' => 0]);
check($sheetOf($v1)['preset_id'] === $tp && $sheetOf($v1)['template'] !== null, '시트 없이 저장하면 양식 연결이 끊기지 않음');
expect_fail(function () { call_api('save', ['name' => 'x', 'sheet_mode' => 'upload', 'sheet_values' => ['0:0:1' => 'a']]); }, '양식 없는 값 저장 차단');
expect_fail(function () use ($tp) { call_api('save', ['name' => 'x', 'preset_id' => $tp, 'sheet_values' => ['0:0:1' => ['a']]]); }, '잘못된 값 형식 차단');
expect_fail(function () use ($tp) { call_api('save', ['name' => 'x', 'preset_id' => $tp, 'sheet_values' => ['<b>' => 'a']]); }, '잘못된 칸 이름 차단');
expect_fail(function () use ($tp) { call_api('preset_delete', ['id' => $tp]); }, '사용 중인 양식 삭제 차단');
check(array_column(call_api('presets'), 'used', 'id')[$tp] === 2, '양식별 사용 인원');
call_api('preset_save', ['id' => $tp, 'name' => '공유 양식', 'template' => $tplDoc(['0,0' => ['v' => 'NAME'], '1,0' => ['v' => '직업'], '1,1' => ['v' => '의사', 'role' => 'data'], '2,1' => ['v' => '새 칸', 'k' => 'nabc', 'role' => 'data']])]);
check((array) $sheetOf($v1)['sheet_values'] === ['0:0:1' => '유하린', '0:2:0' => '', '0:1:1' => '탐정'], '양식 예시 값을 바꿔도 캐릭터 값 유지');
check((array) $sheetOf($v2)['sheet_values'] === ['0:0:1' => '예시', '0:1:1' => '탐정'], '양식 예시 값을 비워도 물려받던 값 유지');
call_api('sheet_save', ['id' => $v2, 'sheet_mode' => 'upload', 'preset_id' => 0, 'sheet' => $sampleSheet]);
check($sheetOf($v2)['template'] === null && $sheetOf($v2)['sheet'] !== null, '따로 저장으로 전환');
foreach ([$v1, $v2] as $vid) { call_api('delete', ['id' => $vid]); }
call_api('preset_delete', ['id' => $tp]);

// 한마디: 저장·조회, 예전 표(한마디 칸 없음) 자동 보강
$qid = call_api('save', ['name' => '말하는 캐릭터', 'quotes' => "안녕.\n커피 있어?", 'hero_image' => 'https://example.com/poster.png'])['id'];
check(call_api('entry', [], ['id' => (string) $qid])['quotes'] === "안녕.\n커피 있어?", '한마디 여러 줄 저장');
check(!array_key_exists('quotes', call_api('list')['entries'][0]), '목록 응답에는 한마디 제외');
$nid = call_api('save', ['name' => '연이서', 'name_orig' => 'Yeon Iseo / ヨン・イソ'])['id'];
$named = array_values(array_filter(call_api('list')['entries'], fn($e) => $e['id'] === $nid))[0];
check($named['name_orig'] === 'Yeon Iseo / ヨン・イソ', '이름 원어 표기 저장');
call_api('save', ['id' => $nid, 'name' => '연이서', 'name_orig' => 'Iseo']);
check(call_api('entry', [], ['id' => (string) $nid])['name_orig'] === 'Iseo', '이름 원어 표기 수정');
db()->exec('ALTER TABLE character_entries DROP COLUMN name_orig');
foreach (['name_en', 'name_ko', 'name_ja'] as $old) { db()->exec("ALTER TABLE character_entries ADD COLUMN {$old} TEXT NULL"); }
db()->exec("UPDATE character_entries SET name_en = 'Yeon', name_ja = '' WHERE id = {$nid}");
character_ensure_added_columns(db(), true);
check(call_api('entry', [], ['id' => (string) $nid])['name_orig'] === 'Yeon', '버전 28의 영문 이름을 원어 표기로 옮김');
check(call_api('entry', [], ['id' => (string) $qid])['hero_image'] === 'https://example.com/poster.png', '상단 이미지 저장');
expect_fail(function () { call_api('save', ['name' => 'x', 'hero_image' => 'javascript:alert(1)']); }, '잘못된 상단 이미지 주소 차단');
db()->exec('ALTER TABLE character_entries DROP COLUMN quotes');
db()->exec('ALTER TABLE character_entries DROP COLUMN hero_image');
character_ensure_added_columns(db(), true);
character_ensure_added_columns(db(), true);
$legacy = call_api('entry', [], ['id' => (string) $qid]);
check($legacy['quotes'] === '' && $legacy['hero_image'] === '' && $legacy['name'] === '말하는 캐릭터', '예전 표에 한마디 칸 추가, 기존 데이터 유지');
// 선택 탭(포트레이트)
check(call_api('entry', [], ['id' => (string) $qid])['tabs'] === ['on' => []], '선택 탭 기본값');
$pt = ['on' => ['portrait', 'bogus', 'portrait'], 'portrait' => ['face' => [50, 12.34, 250], 'items' => [
    ['img' => 'https://i.imgur.com/a.png', 'label' => ' 미소 '],
    ['img' => 'https://i.imgur.com/b.png', 'label' => '분노', 'face' => [40, 20, 1], 'junk' => 'x'],
    ['img' => '', 'label' => '빈 칸'],
]]];
call_api('tabs_save', ['id' => $qid, 'tabs' => $pt]);
$gotTabs = call_api('entry', [], ['id' => (string) $qid])['tabs'];
check($gotTabs['on'] === ['portrait'] && count($gotTabs['portrait']['items']) === 2 && $gotTabs['portrait']['items'][0]['label'] === '미소', '포트레이트 저장·모르는 탭과 빈 이미지 제외');
check($gotTabs['portrait']['face'] == [50, 12.3, 100] && $gotTabs['portrait']['items'][1] == ['img' => 'https://i.imgur.com/b.png', 'label' => '분노', 'face' => [40, 20, 5]], '얼굴 범위 값 제한');
call_api('tabs_save', ['id' => $qid, 'tabs' => ['on' => []] + $gotTabs]);
check(call_api('entry', [], ['id' => (string) $qid])['tabs']['portrait'] == $gotTabs['portrait'], '탭을 지워도 내용 유지');
call_api('save', ['id' => $qid, 'name' => '말하는 캐릭터']);
check(count(call_api('entry', [], ['id' => (string) $qid])['tabs']['portrait']['items']) === 2, '정보 수정해도 탭 내용 유지');
expect_fail(function () use ($qid) { call_api('tabs_save', ['id' => $qid, 'tabs' => ['portrait' => ['items' => [['img' => 'javascript:alert(1)']]]]]); }, '포트레이트 이미지 주소 검증');
expect_fail(function () use ($qid) { call_api('tabs_save', ['id' => $qid, 'tabs' => ['portrait' => ['items' => array_fill(0, 61, ['img' => 'https://i.imgur.com/a.png'])]]]); }, '포트레이트 장수 제한');
call_api('delete', ['id' => $qid]);

// 큰 시트·양식은 압축해 저장하고 그대로 되돌려요
$bigCells = [];
for ($i = 0; $i < 400; $i++) { $bigCells["$i,0"] = ['v' => "항목 $i", 's' => $i % 5]; }
$bigDoc = $tplDoc($bigCells);
$bid = call_api('save', ['name' => '큰 시트', 'sheet_mode' => 'upload', 'sheet' => $bigDoc])['id'];
$stored = db()->query("SELECT sheet_json FROM character_entries WHERE id = $bid")->fetchColumn();
check(strncmp($stored, 'gz:', 3) === 0 && strlen($stored) < strlen(json_encode($bigDoc, JSON_UNESCAPED_UNICODE)) / 3, '큰 시트 압축 저장');
check($sheetOf($bid)['sheet'] === $bigDoc, '압축한 시트를 원래대로 조회');
$btp = call_api('preset_save', ['name' => '큰 양식', 'template' => $bigDoc])['id'];
check(call_api('preset', [], ['id' => (string) $btp])['template'] === $bigDoc, '압축한 양식 조회');
call_api('sheet_save', ['id' => $bid, 'sheet_mode' => 'upload', 'preset_id' => $btp, 'sheet_values' => ['0:1:0' => 'x']]);
$bigCells['1,0']['v'] = ''; $bigCells['2,0']['v'] = '';
call_api('preset_save', ['id' => $btp, 'name' => '큰 양식', 'template' => $tplDoc($bigCells)]);
check((array) $sheetOf($bid)['sheet_values'] === ['0:1:0' => 'x', '0:2:0' => '항목 2'], '압축한 양식을 고쳐도 캐릭터 값 유지');
db()->exec("UPDATE character_entries SET sheet_json = '" . json_encode($sampleSheet) . "' WHERE id = $bid");
check($sheetOf($bid)['sheet'] === $sampleSheet, '압축 전 예전 데이터도 조회');
call_api('delete', ['id' => $bid]);
call_api('preset_delete', ['id' => $btp]);

// 그림 위치
$posId = call_api('save', ['name' => '위치', 'bust_pos' => '35 12 160', 'hero_pos' => '999 0 900'])['id'];
$posRow = $sheetOf($posId);
check($posRow['bust_pos'] === '35 12 160' && $posRow['hero_pos'] === '100 0 300', '그림 위치 저장과 범위 제한');
check(array_column(call_api('list')['entries'], 'bust_pos', 'id')[$posId] === '35 12 160', '목록에도 두상 위치 포함');
call_api('save', ['id' => $posId, 'name' => '위치', 'bust_pos' => '10%;color:red']);
check($sheetOf($posId)['bust_pos'] === '', '잘못된 위치 값은 자동으로');
call_api('delete', ['id' => $posId]);

// TRPG 로그 탭: PC 칸의 이름으로 참가 세션을 찾아요
$tid = call_api('save', ['name' => '한서윤', 'name_orig' => 'Han Seoyun'])['id'];
db()->exec("INSERT INTO boards (slug, title, type, skin, enabled) VALUES ('t-open', 'TRPG', 'board', 'trpg', 1), ('t-off', 'TRPG2', 'board', 'trpg', 0)");
$tb = db()->query("SELECT slug, id FROM boards WHERE slug LIKE 't-%'")->fetchAll(PDO::FETCH_KEY_PAIR);
$addLog = function (string $slug, string $title, string $pcs, string $date, int $spoiler = 0) use ($tb): void {
    db()->prepare("INSERT INTO posts (board_id, title, body, kind, pcs, date_start, spoiler, synopsis, created_at, updated_at) VALUES (?, ?, '', 'html', ?, ?, ?, '', '', '')")
        ->execute([$tb[$slug], $title, $pcs, $date, $spoiler]);
};
$addLog('t-open', '날짜 없음', "한서윤", '');
$addLog('t-open', '둘째', "이도\nHan Seoyun", '2026-02-01');
$addLog('t-open', '첫째', "한서윤\n이도", '2026-01-01', 1);
$addLog('t-open', '다른 사람', "한서윤아", '2026-01-05');
$addLog('t-off', '숨긴 게시판', "한서윤", '2026-01-02');
$logsOf = fn() => array_column(call_api('trpg_logs', [], ['id' => (string) $tid])['logs'], 'title');
check($logsOf() === ['■■', '둘째', '날짜 없음'], '참가 세션만 날짜순으로, 스포일러 제목은 가림');
$tabs = call_api('tabs_save', ['id' => $tid, 'tabs' => ['on' => ['trpg'], 'trpg' => ['alias' => ' 이도 ， 없는이름']]])['tabs'];
check($tabs === ['on' => ['trpg'], 'trpg' => ['alias' => '이도 ， 없는이름']], '연결 이름 저장');
check($logsOf() === ['■■', '둘째'], '연결 이름을 적으면 그 이름으로만 찾기');
$GLOBALS['read_filter'] = " AND b.slug <> 't-open'";
check($logsOf() === [], '열람할 수 없는 게시판의 세션은 빼기');
$GLOBALS['read_filter'] = '';

// 탭 숨기기·순서와 프로필 항목
$facts = [['label' => '나이', 'value' => '27', 'spoiler' => true], ['label' => '키', 'value' => '', 'spoiler' => false]];
$saved = call_api('profile_save', ['id' => $tid, 'facts' => $facts, 'profile_memo' => "== 개요 ==\n소개"]);
check($saved['facts'] === [$facts[0]] && $saved['profile_memo'] === "== 개요 ==\n소개", '프로필 저장: 빈 항목은 빼기');
call_api('save', ['id' => $tid, 'name' => '한서윤', 'profile_memo' => '본문']);
$rich = call_api('profile_save', ['id' => $tid, 'facts' => $facts, 'profile_memo' => '<h2>개요</h2><script>x</script><p>소개</p>']);
check($rich['profile_memo'] === '<h2>개요</h2><p>소개</p>', '에디터 본문은 걸러서 저장');
call_api('save', ['id' => $tid, 'name' => '한서윤']);
check(call_api('entry', [], ['id' => (string) $tid])['profile_memo'] === '<h2>개요</h2><p>소개</p>', '정보 수정해도 프로필 본문 유지');
expect_fail(function () use ($tid) { call_api('profile_save', ['id' => $tid, 'profile_memo' => '<p>' . str_repeat('가', 20001) . '</p>']); }, '너무 긴 본문 거부');
$named = call_api('profile_save', ['id' => $tid, 'name' => '한서윤', 'name_orig' => '韓瑞允', 'epithet' => ' 밤의 파수꾼 ', 'name_order' => 'orig,epithet,name']);
check([$named['name_orig'], $named['epithet'], $named['name_order']] === ['韓瑞允', '밤의 파수꾼', 'orig,epithet,name'], '이름 · 이명 · 원문과 순서 저장');
call_api('profile_save', ['id' => $tid, 'facts' => $facts]);
check(call_api('entry', [], ['id' => (string) $tid])['epithet'] === '밤의 파수꾼', '보내지 않은 이름 칸은 그대로 유지');
expect_fail(function () use ($tid) { call_api('profile_save', ['id' => $tid, 'name' => ' ']); }, '빈 이름 거부');
expect_fail(function () use ($tid) { call_api('profile_save', ['id' => $tid, 'name_order' => 'name,name,orig']); }, '잘못된 이름 순서 거부');
call_api('save', ['id' => $tid, 'name' => '한서윤', 'profile_memo' => '본문']);
$entryOf = fn() => call_api('entry', [], ['id' => (string) $tid]);
check($entryOf()['facts'] === [$facts[0]], '항목 없이 정보 수정해도 항목 유지');
$show = call_api('tabs_save', ['id' => $tid, 'tabs' => ['show' => ['profile', 'x', 'sheet', 'profile']]])['tabs']['show'];
check($show === ['profile', 'sheet'], '탭 순서 저장, 모르는 탭과 중복은 빼기');
expect_fail(function () use ($tid) { call_api('tabs_save', ['id' => $tid, 'tabs' => ['show' => []]]); }, '탭을 모두 끄지는 못함');
call_api('sheet_save', ['id' => $tid, 'sheet_mode' => 'google', 'google_sheet_url' => 'https://docs.google.com/spreadsheets/d/abcdefghijklmnopqrstuvwxyz/edit']);
call_api('tabs_save', ['id' => $tid, 'tabs' => ['show' => ['portrait']]]);
check($entryOf()['profile_memo'] === '본문', '관리자는 숨긴 탭 내용도 조회');
$GLOBALS['admin'] = false;
$hid = $entryOf();
check($hid['profile_memo'] === '' && $hid['facts'] === [] && $hid['google_sheet_url'] === '' && $hid['sheet_mode'] === 'none', '숨긴 탭 내용은 방문자에게 보내지 않기');
check(array_column(call_api('list')['entries'], 'google_sheet_url', 'id')[$tid] === '', '목록에서도 숨긴 시트 주소 빼기');
expect_fail(function () use ($tid) { call_api('trpg_logs', [], ['id' => (string) $tid]); }, '숨긴 TRPG 로그 조회 차단');
$GLOBALS['admin'] = true;
call_api('delete', ['id' => $tid]);

// 프로필 양식
$fid = call_api('profile_form_save', ['name' => '공통', 'facts' => [['label' => '나이', 'value' => ''], ['label' => '', 'value' => 'x']], 'body' => '<h2>개요</h2><script>x</script>'])['id'];
$forms = call_api('profile_forms');
check(count($forms) === 1 && $forms[0]['facts'] === [['label' => '나이', 'value' => '', 'spoiler' => false]] && $forms[0]['body'] === '<h2>개요</h2>', '프로필 양식 저장: 빈 항목 이름 유지, 본문은 거르기');
check(call_api('profile_form_save', ['name' => '공통', 'facts' => [['label' => '키', 'value' => '170']]])['id'] === $fid && call_api('profile_forms')[0]['facts'][0]['label'] === '키', '같은 이름은 덮어쓰기');
expect_fail(function () { call_api('profile_form_save', ['name' => '빈 양식']); }, '빈 양식 저장 차단');
$GLOBALS['admin'] = false;
expect_fail(function () { call_api('profile_forms'); }, '양식은 관리자만 조회');
$GLOBALS['admin'] = true;
call_api('profile_form_delete', ['id' => $fid]);
check(call_api('profile_forms') === [], '프로필 양식 삭제');

echo "all ok\n";
