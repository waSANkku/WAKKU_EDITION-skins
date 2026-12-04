<?php
// Roll20 시트 스킨 API 점검 (메모리 DB, 실제 사이트 DB에는 손대지 않아요)
// 실행: php tests/test-roll20-sheet.php <WAKKU HOME 본체 폴더>
declare(strict_types=1);
class TestResponse extends Exception { public $data; public function __construct($data) { parent::__construct('ok'); $this->data = $data; } }
class TestFailure extends Exception {}
$core = rtrim($argv[1] ?? '', '/' . chr(92));
if (!is_file($core . '/api/db.php')) { fwrite(STDERR, "사용법: php tests/test-roll20-sheet.php <본체 폴더>\n"); exit(2); }
$GLOBALS['admin'] = false; $GLOBALS['input'] = []; $GLOBALS['raw'] = 0;
function cfg($key, $default = null) { return ['db_dsn' => 'sqlite::memory:', 'db_user' => null, 'db_pass' => null, 'admin_hash' => 'x'][$key] ?? $default; }
function starts_with($s, $prefix) { return strncmp($s, $prefix, strlen($prefix)) === 0; }
function is_admin() { return $GLOBALS['admin']; }
function require_admin() { if (!is_admin()) { fail('admin required', 403); } }
function json_body(int $max = 3145728) { if ($GLOBALS['raw'] > $max) { fail('요청이 너무 커요.', 413); } return $GLOBALS['input']; }
function instance($type) { return ['id' => 1, 'skin' => 'roll20-sheet']; }
function ok($data = null) { throw new TestResponse($data); }
function fail($message, $code = 400) { throw new TestFailure($message, $code); }
require $core . '/api/db.php';
define('NH_SKIN_API', true);
$routes = require __DIR__ . '/../skins/roll20-sheet/api.php';
db()->exec("CREATE TABLE IF NOT EXISTS boards (id INTEGER PRIMARY KEY)"); db()->exec('INSERT OR IGNORE INTO boards (id) VALUES (1)');
function call(string $r, array $in = [], array $get = []): mixed {
    global $routes; $_GET = $get; $GLOBALS['input'] = $in; $GLOBALS['raw'] = strlen(json_encode($in));
    try { $routes[$r][1](); } catch (TestResponse $res) { return $res->data; }
    throw new Exception("$r: 응답 없음");
}
function fails(callable $fn, string $msg): void { try { $fn(); } catch (TestFailure $e) { echo "ok  $msg\n"; return; } throw new Exception($msg); }
function check(bool $c, string $msg): void { if (!$c) { throw new Exception($msg); } echo "ok  $msg\n"; }

check(call('list')['entries'] === [], '빈 목록');
fails(fn() => call('save', ['title' => 't', 'html' => '<b>x</b>']), '관리자만 저장');
$GLOBALS['admin'] = true;
fails(fn() => call('save', ['title' => '', 'html' => 'x']), '이름 필수');
fails(fn() => call('save', ['title' => 't', 'html' => ' ']), 'HTML 필수');
fails(fn() => call('save', ['title' => 't', 'html' => 'x', 'translation' => '["a"]']), 'translation 배열 거부');
$id = call('save', ['title' => '시트', 'game_system' => 'CoC', 'html' => '<input name="attr_hp">', 'css' => '.a{}', 'translation' => '{"hp":"체력"}'])['id'];
check($id === 1, '등록');
check(call('save', ['id' => $id, 'title' => '시트2', 'html' => 'y'])['id'] === $id, '수정');
$big = str_repeat("\"\n", 1024 * 1024 - 1);   // 2MB에 가까운 HTML: JSON으로 감싸면 두 배 가까이 커져요
check(is_int(call('save', ['title' => 'big', 'html' => $big, 'css' => $big, 'translation' => ''])['id']), '2MB HTML·CSS 함께 저장');
$GLOBALS['admin'] = false;
$e = call('entry', [], ['id' => (string) $id, 'count' => '1']);
check($e['title'] === '시트2' && $e['views'] === 1 && !isset($e['board_id']), '상세 + 조회수');
check(count(call('list')['entries']) === 2, '목록 2개');
fails(fn() => call('entry', [], ['id' => '999']), '없는 시트 404');
$GLOBALS['admin'] = true;
call('delete', ['id' => $id]);
fails(fn() => call('delete', ['id' => $id]), '삭제 후 다시 삭제하면 404');
echo "all ok\n";
