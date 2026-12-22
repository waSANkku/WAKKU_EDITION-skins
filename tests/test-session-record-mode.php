<?php
// 세션 기록 스킨의 기록 용도(TRPG / 범용) 설정 점검 (메모리 DB, 실제 사이트 DB에는 손대지 않아요)
// 실행: php tests/test-session-record-mode.php <WAKKU HOME 본체 폴더>
declare(strict_types=1);
class TestResponse extends Exception { public $data; public function __construct($data) { parent::__construct('ok'); $this->data = $data; } }
$core = rtrim($argv[1] ?? '', '/' . chr(92));
if (!is_file($core . '/api/db.php')) { fwrite(STDERR, "사용법: php tests/test-session-record-mode.php <본체 폴더>\n"); exit(2); }
$GLOBALS['input'] = [];
function cfg($key, $default = null) { return ['db_dsn' => 'sqlite::memory:', 'db_user' => null, 'db_pass' => null, 'admin_hash' => 'x'][$key] ?? $default; }
function starts_with($s, $prefix) { return strncmp($s, $prefix, strlen($prefix)) === 0; }
function is_admin() { return true; }
function require_admin() {}
function json_body(int $max = 3145728) { return $GLOBALS['input']; }
function instance($type) { return ['id' => 1, 'skin' => 'session-record']; }
function ok($data = null) { throw new TestResponse($data); }
function fail($message, $code = 400) { throw new Exception($message, $code); }
require $core . '/api/db.php';
define('NH_SKIN_API', true);
$routes = require __DIR__ . '/../skins/session-record/api.php';
db()->exec('CREATE TABLE IF NOT EXISTS boards (id INTEGER PRIMARY KEY)'); db()->exec('INSERT OR IGNORE INTO boards (id) VALUES (1)');
function save(array $in): array {
    global $routes; $GLOBALS['input'] = $in;
    try { $routes['settings_save'][1](); } catch (TestResponse $res) { return $res->data['settings']; }
    throw new Exception('응답 없음');
}
function check(bool $c, string $msg): void { if (!$c) { throw new Exception($msg); } echo "ok  $msg\n"; }

session_record_ensure_tables(db());
check(session_record_settings(db(), 1)['mode'] === 'trpg', '저장된 설정이 없으면 TRPG');
check(save(['font_pt' => 11])['mode'] === 'trpg', '용도 없이 저장하면 TRPG 유지');
check(save(['mode' => 'general'])['mode'] === 'general', '범용으로 변경');
check(save(['chip_colors' => []])['mode'] === 'general', '다른 설정만 저장해도 범용 유지');
check(session_record_settings(db(), 1)['mode'] === 'general', '다시 읽어도 범용');
check(save(['mode' => 'x'])['mode'] === 'trpg', '모르는 값은 TRPG');
echo "all ok\n";
