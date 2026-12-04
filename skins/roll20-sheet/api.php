<?php
declare(strict_types=1);

if (!defined('NH_SKIN_API')) { http_response_code(404); exit; }

// Roll20 커스텀 캐릭터 시트(sheet.html + sheet.css) 자랑 게시판
const ROLL20_CODE_MAX = 2 * 1024 * 1024;   // HTML·CSS 각각 최대 2MB

function roll20_ensure_table(PDO $pdo): void
{
    $sqlite = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite';
    try {
        $pdo->query('SELECT id FROM roll20_sheets WHERE 1 = 0');
        roll20_ensure_translation($pdo, $sqlite);
        return;
    } catch (PDOException $e) {
        $missing = $sqlite ? strpos($e->getMessage(), 'no such table: roll20_sheets') !== false
            : (string) $e->getCode() === '42S02';
        if (!$missing) { throw $e; }
    }
    $pk = $sqlite ? 'INTEGER PRIMARY KEY AUTOINCREMENT' : 'INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY';
    $ref = $sqlite ? 'INTEGER' : 'INT UNSIGNED';
    $code = $sqlite ? 'TEXT' : 'MEDIUMTEXT';
    $tail = $sqlite ? '' : ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    $pdo->exec("CREATE TABLE IF NOT EXISTS roll20_sheets (
        id $pk, board_id $ref NOT NULL, title VARCHAR(200) NOT NULL, game_system VARCHAR(100) NOT NULL,
        author VARCHAR(100) NOT NULL, summary VARCHAR(1000) NOT NULL, legacy INT NOT NULL,
        html $code NOT NULL, css $code NOT NULL, translation $code NULL, views INT NOT NULL DEFAULT 0,
        created_at VARCHAR(19) NOT NULL, updated_at VARCHAR(19) NOT NULL,
        FOREIGN KEY (board_id) REFERENCES boards(id)
    )$tail");
}

// 예전에 만든 표에는 translation 칸이 없어서 처음 쓸 때 더해요
function roll20_ensure_translation(PDO $pdo, bool $sqlite): void
{
    $sql = $sqlite ? 'PRAGMA table_info(roll20_sheets)' : 'SHOW COLUMNS FROM roll20_sheets';
    $columns = array_column($pdo->query($sql)->fetchAll(), $sqlite ? 'name' : 'Field');
    if (in_array('translation', $columns, true)) { return; }
    try {
        $pdo->exec('ALTER TABLE roll20_sheets ADD COLUMN translation ' . ($sqlite ? 'TEXT' : 'MEDIUMTEXT') . ' NULL');
    } catch (PDOException $e) {
        $duplicate = $sqlite ? strpos($e->getMessage(), 'duplicate column name') !== false : (string) $e->getCode() === '42S21';
        if (!$duplicate) { throw $e; }
    }
}

function roll20_board(): array
{
    $board = instance('board');
    if ($board['skin'] !== 'roll20-sheet') { fail('Roll20 시트 게시판을 찾을 수 없어요.', 404); }
    roll20_ensure_table(db());
    return $board;
}

function roll20_row(int $boardId, int $id): array
{
    $st = db()->prepare('SELECT * FROM roll20_sheets WHERE board_id = ? AND id = ?');
    $st->execute([$boardId, $id]);
    $row = $st->fetch();
    if (!$row) { fail('시트를 찾을 수 없어요.', 404); }
    return $row;
}

// 미리보기에서 시트 워커까지 돌려야 해서 HTML·CSS·translation을 그대로 보내요. 복사 버튼만 관리자 화면에 있어요.
function roll20_public(array $row): array
{
    $row['id'] = (int) $row['id'];
    $row['views'] = (int) $row['views'];
    $row['translation'] = (string) ($row['translation'] ?? '');
    unset($row['board_id'], $row['legacy']);   // legacy 칸은 예전 표 호환용으로만 남아 있어요
    return $row;
}

function route_roll20_list(): void
{
    $board = roll20_board();
    $page = max(1, min(1000000, (int) ($_GET['page'] ?? 1)));
    $offset = ($page - 1) * 24;
    $st = db()->prepare("SELECT id, title, game_system, author, summary, views, created_at, updated_at
        FROM roll20_sheets WHERE board_id = ? ORDER BY id DESC LIMIT 25 OFFSET $offset");
    $st->execute([$board['id']]);
    $rows = $st->fetchAll();
    $entries = array_map(static function (array $row): array {
        $row['id'] = (int) $row['id'];
        $row['views'] = (int) $row['views'];
        return $row;
    }, array_slice($rows, 0, 24));
    ok(['entries' => $entries, 'more' => count($rows) > 24]);
}

function route_roll20_entry(): void
{
    $board = roll20_board();
    $id = (int) ($_GET['id'] ?? 0);
    $row = roll20_row((int) $board['id'], $id);
    if (($_GET['count'] ?? '') === '1' && !is_admin()) {
        db()->prepare('UPDATE roll20_sheets SET views = views + 1 WHERE board_id = ? AND id = ?')->execute([$board['id'], $id]);
        $row['views'] = (int) $row['views'] + 1;
    }
    ok(roll20_public($row));
}

function roll20_text(array $in, string $key, int $max, bool $required = false, string $label = ''): string
{
    $value = $in[$key] ?? '';
    if (!is_string($value) || mb_strlen($value) > $max) { fail(($label ?: '입력값') . '의 길이를 확인해 주세요.'); }
    $value = trim($value);
    if ($required && $value === '') { fail($label . '을(를) 입력해 주세요.'); }
    return $value;
}

function route_roll20_save(): void
{
    require_admin();
    $board = roll20_board();
    // HTML·CSS·translation 각 2MB. JSON으로 감싸면 따옴표·줄바꿈이 두 글자가 되어 최대 두 배까지 커져요.
    $in = json_body(3 * 2 * ROLL20_CODE_MAX + 64 * 1024);
    $id = (int) ($in['id'] ?? 0);
    $title = roll20_text($in, 'title', 200, true, '시트 이름');
    $system = roll20_text($in, 'game_system', 100, false, '게임 시스템');
    $author = roll20_text($in, 'author', 100, false, '제작자');
    $summary = roll20_text($in, 'summary', 1000, false, '소개');
    $html = $in['html'] ?? '';
    $css = $in['css'] ?? '';
    if (!is_string($html) || !is_string($css) || strlen($html) > ROLL20_CODE_MAX || strlen($css) > ROLL20_CODE_MAX) {
        fail('HTML·CSS는 각각 2MB까지 올릴 수 있어요.');
    }
    if (trim($html) === '') { fail('시트 HTML을 입력해 주세요.'); }
    $translation = $in['translation'] ?? '';
    if (!is_string($translation) || strlen($translation) > ROLL20_CODE_MAX) { fail('translation.json은 2MB까지 올릴 수 있어요.'); }
    $translation = trim($translation);
    if ($translation !== '') {
        $decoded = json_decode($translation, true);
        if (!is_array($decoded) || ($decoded !== [] && array_keys($decoded) === range(0, count($decoded) - 1))) {
            fail('translation.json 형식을 확인해 주세요. { "키": "문장" } 형태여야 해요.');
        }
    }
    $now = date('Y-m-d H:i:s');
    $pdo = db();
    if ($id) {
        roll20_row((int) $board['id'], $id);
        $pdo->prepare('UPDATE roll20_sheets SET title=?, game_system=?, author=?, summary=?, html=?, css=?, translation=?, updated_at=? WHERE board_id=? AND id=?')
            ->execute([$title, $system, $author, $summary, $html, $css, $translation, $now, $board['id'], $id]);
        ok(['id' => $id]);
    }
    $pdo->prepare('INSERT INTO roll20_sheets (board_id,title,game_system,author,summary,legacy,html,css,translation,views,created_at,updated_at) VALUES (?,?,?,?,?,0,?,?,?,0,?,?)')
        ->execute([$board['id'], $title, $system, $author, $summary, $html, $css, $translation, $now, $now]);
    ok(['id' => (int) $pdo->lastInsertId()]);
}

function route_roll20_delete(): void
{
    require_admin();
    $board = roll20_board();
    $st = db()->prepare('DELETE FROM roll20_sheets WHERE board_id = ? AND id = ?');
    $st->execute([$board['id'], (int) (json_body(1024)['id'] ?? 0)]);
    if (!$st->rowCount()) { fail('시트를 찾을 수 없어요.', 404); }
    ok();
}

return [
    'list' => [false, 'route_roll20_list'],
    'entry' => [false, 'route_roll20_entry'],
    'save' => [true, 'route_roll20_save'],
    'delete' => [true, 'route_roll20_delete'],
];
