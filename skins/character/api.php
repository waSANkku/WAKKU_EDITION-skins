<?php
// 캐릭터 스킨 API: 게시판 내 독립 룰 관리, 리스트 스킨 설정, 구글 시트 연동, 시트 업로드/자유 편집, 양식 프리셋.
// PHP 7.4 / SQLite / MariaDB 호환.
declare(strict_types=1);

if (!defined('NH_SKIN_API')) { http_response_code(404); exit; }

const CHAR_SHEET_MAX = 4 * 1024 * 1024;
const CHAR_GOOGLE_FETCH_MAX = 6 * 1024 * 1024;
const CHAR_SHEET_MODES = ['none', 'google', 'upload'];
const CHAR_LIST_STYLES = ['archive', 'operator', 'terminal', 'column', 'cover', 'console', 'index', 'signature', 'lineup'];
// 목록 카드에 보일 항목과 기본 표시 여부
const CHAR_LIST_FIELDS = ['name' => true, 'original' => true, 'ruby' => true, 'sd' => true, 'tagline' => true, 'rule' => true, 'subtitle' => false, 'tags' => false];
// 목록 카드 호버 효과. auto = 리스트 스킨마다 어울리는 효과
const CHAR_HOVER_FX = ['auto', 'none', 'reveal', 'hop', 'echo', 'sweep', 'write', 'tilt'];
// 상세 화면에 골라서 추가하는 탭과, 포트레이트 탭의 이미지 수 상한
const CHAR_EXTRA_TABS = ['portrait', 'trpg'];
const CHAR_TABS = ['sheet', 'portrait', 'trpg', 'profile'];
const CHAR_FACTS_MAX = 30;
const CHAR_PROFILE_FORMS_MAX = 100;
const CHAR_PORTRAIT_MAX = 60;
// 한 줄 인원 상한 (0 = 화면 폭에 맞춰 자동)
const CHAR_PER_ROW_MAX = 8;
const CHAR_PER_ROW_MOBILE_MAX = 3;

function character_ensure_tables(PDO $pdo): void
{
    static $ready = false;
    if ($ready) { return; }
    $sqlite = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite';

    $needEntries = false;
    $needPresets = false;
    $needRules = false;
    $needForms = false;
    $tables = [
        'character_entries' => &$needEntries,
        'character_presets' => &$needPresets,
        'character_rules' => &$needRules,
        'character_profile_forms' => &$needForms,
    ];
    foreach ($tables as $tbl => &$flag) {
        try {
            $pdo->query("SELECT id FROM {$tbl} WHERE 1 = 0");
        } catch (PDOException $e) {
            $missing = $sqlite
                ? strpos($e->getMessage(), 'no such table: ' . $tbl) !== false
                : (string) $e->getCode() === '42S02';
            if (!$missing) { throw $e; }
            $flag = true;
        }
    }
    unset($flag);

    if (!$needEntries) { character_ensure_added_columns($pdo, $sqlite); }
    if (!$needEntries && !$needPresets && !$needRules && !$needForms) {
        $ready = true;
        return;
    }

    $pk = $sqlite ? 'INTEGER PRIMARY KEY AUTOINCREMENT' : 'INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY';
    $ref = $sqlite ? 'INTEGER' : 'INT UNSIGNED';
    $big = $sqlite ? 'TEXT' : 'MEDIUMTEXT';
    $tail = $sqlite ? '' : ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

    if ($needEntries) {
        $pdo->exec("CREATE TABLE IF NOT EXISTS character_entries (
            id $pk,
            board_id $ref NOT NULL,
            name VARCHAR(120) NOT NULL,
            subtitle VARCHAR(160) NOT NULL DEFAULT '',
            rule VARCHAR(80) NOT NULL DEFAULT '',
            tagline VARCHAR(300) NOT NULL DEFAULT '',
            tags VARCHAR(300) NOT NULL DEFAULT '',
            bust_image TEXT NOT NULL,
            sd_image TEXT NOT NULL,
            bust_color VARCHAR(7) NOT NULL DEFAULT '#6C7CE0',
            sd_color VARCHAR(7) NOT NULL DEFAULT '#A8B5F0',
            profile_memo TEXT NULL,
            name_orig TEXT NULL,
            quotes TEXT NULL,
            hero_image TEXT NULL,
            bust_pos TEXT NULL,
            hero_pos TEXT NULL,
            extra_tabs TEXT NULL,
            profile_facts TEXT NULL,
            credits TEXT NULL,
            epithet TEXT NULL,
            name_order TEXT NULL,
            sheet_mode VARCHAR(16) NOT NULL DEFAULT 'none',
            google_sheet_url VARCHAR(2048) NOT NULL DEFAULT '',
            google_sheet_height INT NOT NULL DEFAULT 720,
            preset_id INT NOT NULL DEFAULT 0,
            sheet_json $big NULL,
            sort_order INT NOT NULL DEFAULT 0,
            views INT NOT NULL DEFAULT 0,
            created_at VARCHAR(19) NOT NULL,
            updated_at VARCHAR(19) NOT NULL,
            FOREIGN KEY (board_id) REFERENCES boards(id)
        )$tail");
        character_ensure_index($pdo, $sqlite, 'ch_entries_board_rule', 'character_entries', 'board_id, rule, sort_order, id');
    }

    if ($needPresets) {
        $pdo->exec("CREATE TABLE IF NOT EXISTS character_presets (
            id $pk,
            board_id $ref NOT NULL,
            name VARCHAR(120) NOT NULL,
            rule VARCHAR(80) NOT NULL DEFAULT '',
            description VARCHAR(300) NOT NULL DEFAULT '',
            template_json $big NOT NULL,
            created_at VARCHAR(19) NOT NULL,
            updated_at VARCHAR(19) NOT NULL,
            FOREIGN KEY (board_id) REFERENCES boards(id)
        )$tail");
        character_ensure_index($pdo, $sqlite, 'ch_presets_board_rule', 'character_presets', 'board_id, rule, id');
    }

    if ($needRules) {
        $pdo->exec("CREATE TABLE IF NOT EXISTS character_rules (
            id $pk,
            board_id $ref NOT NULL,
            name VARCHAR(80) NOT NULL,
            position INT NOT NULL DEFAULT 0,
            UNIQUE (board_id, name),
            FOREIGN KEY (board_id) REFERENCES boards(id)
        )$tail");
        character_ensure_index($pdo, $sqlite, 'ch_rules_board_pos', 'character_rules', 'board_id, position, id');
    }

    if ($needForms) {   // 프로필 양식: 캐릭터끼리 함께 쓰는 항목과 본문 틀
        $pdo->exec("CREATE TABLE IF NOT EXISTS character_profile_forms (
            id $pk,
            board_id $ref NOT NULL,
            name VARCHAR(80) NOT NULL,
            facts TEXT NULL,
            body $big NULL,
            updated_at VARCHAR(19) NOT NULL,
            UNIQUE (board_id, name)
        )$tail");
    }

    $ready = true;
}

// 나중에 추가된 칸(한마디, 상단 이미지, 그림 위치). 이미 만들어진 표에는 처음 한 번만 덧붙여요.
function character_ensure_added_columns(PDO $pdo, bool $sqlite): void
{
    foreach (['name_orig', 'quotes', 'hero_image', 'bust_pos', 'hero_pos', 'extra_tabs', 'profile_facts', 'credits', 'epithet', 'name_order'] as $col) {
        try {
            $pdo->query("SELECT {$col} FROM character_entries WHERE 1 = 0");
        } catch (PDOException $e) {
            $missing = $sqlite ? strpos($e->getMessage(), 'no such column') !== false : (string) $e->getCode() === '42S22';
            if (!$missing) { throw $e; }
            try {
                $pdo->exec("ALTER TABLE character_entries ADD COLUMN {$col} TEXT NULL");
                if ($col === 'name_orig') { character_adopt_old_names($pdo); }
            } catch (PDOException $dup) {   // 동시에 들어온 다른 요청이 먼저 추가한 경우
                if (stripos($dup->getMessage(), 'duplicate column') === false) { throw $dup; }
            }
        }
    }
}

// 버전 28에서 영문·한글·일문 칸에 나눠 적었던 이름을 원어 표기로 옮겨요. 그 칸이 없던 곳에서는 할 일이 없어요
function character_adopt_old_names(PDO $pdo): void
{
    try {
        $pdo->exec("UPDATE character_entries SET name_orig = COALESCE(NULLIF(name_ja, ''), NULLIF(name_en, ''), NULLIF(name_ko, ''))");
    } catch (PDOException $e) {
        if (strpos($e->getMessage(), 'no such column') === false && (string) $e->getCode() !== '42S22') { throw $e; }
    }
}

function character_ensure_index(PDO $pdo, bool $sqlite, string $name, string $table, string $cols): void
{
    if (function_exists('db_index')) {
        db_index($pdo, $sqlite, $name, $table, $cols);
        return;
    }
    try {
        $sql = $sqlite
            ? "CREATE INDEX IF NOT EXISTS {$name} ON {$table} ({$cols})"
            : "CREATE INDEX {$name} ON {$table} ({$cols})";
        $pdo->exec($sql);
    } catch (PDOException $e) {
        // 이미 인덱스가 있는 경우 무시
    }
}

function character_board(): array
{
    $board = instance('board');
    if ($board['skin'] !== 'character') { fail('캐릭터 게시판을 찾을 수 없어요.', 404); }
    character_ensure_tables(db());
    return $board;
}

function character_clean($val, int $max, string $label, bool $multiline = false): string
{
    if ($val === null) { return ''; }
    if (!is_string($val)) { fail("{$label} 형식이 올바르지 않아요."); }
    if (!mb_check_encoding($val, 'UTF-8')) { fail("{$label} 인코딩이 올바르지 않아요."); }
    $pattern = $multiline ? '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/' : '/[\x00-\x1F\x7F]/';
    $v = trim((string) preg_replace($pattern, '', $val));
    if (mb_strlen($v, 'UTF-8') > $max) {
        fail("{$label}은(는) {$max}자 이내로 입력해 주세요.");
    }
    return $v;
}

function character_rule_clean($raw): string
{
    if (!is_string($raw)) { fail('룰 이름 형식이 올바르지 않아요.'); }
    $v = character_clean($raw, 80, '룰 이름');
    $v = trim((string) preg_replace('/\s+/u', ' ', $v));
    if ($v === '') { fail('룰 이름을 입력해 주세요.'); }
    if (mb_strlen($v, 'UTF-8') > 80) { fail('룰 이름은 80자 이내로 입력해 주세요.'); }
    return $v;
}

function character_rule_ensure(PDO $pdo, int $boardId, string $name): bool
{
    $clean = trim((string) preg_replace('/\s+/u', ' ', $name));
    if ($clean === '') { return false; }
    $st = $pdo->prepare('SELECT id FROM character_rules WHERE board_id = ? AND name = ?');
    $st->execute([$boardId, $clean]);
    if ($st->fetchColumn()) { return false; }
    $posSt = $pdo->prepare('SELECT COALESCE(MAX(position), 0) + 1 FROM character_rules WHERE board_id = ?');
    $posSt->execute([$boardId]);
    $nextPos = (int) $posSt->fetchColumn();
    $pdo->prepare('INSERT INTO character_rules (board_id, name, position) VALUES (?, ?, ?)')
        ->execute([$boardId, $clean, $nextPos]);
    return true;
}

function character_rules_list(PDO $pdo, int $boardId): array
{
    // 현재 게시판의 캐릭터·프리셋에 쓰인 룰을 자동으로 게시판 룰 목록에 편입
    $used = $pdo->prepare("SELECT DISTINCT rule FROM character_entries WHERE board_id = ? AND rule <> ''");
    $used->execute([$boardId]);
    foreach ($used->fetchAll(PDO::FETCH_COLUMN) as $r) {
        character_rule_ensure($pdo, $boardId, (string) $r);
    }
    $usedP = $pdo->prepare("SELECT DISTINCT rule FROM character_presets WHERE board_id = ? AND rule <> ''");
    $usedP->execute([$boardId]);
    foreach ($usedP->fetchAll(PDO::FETCH_COLUMN) as $r) {
        character_rule_ensure($pdo, $boardId, (string) $r);
    }

    $st = $pdo->prepare('SELECT r.id, r.name, r.position,
            (SELECT COUNT(*) FROM character_entries e WHERE e.board_id = r.board_id AND e.rule = r.name) AS cnt
        FROM character_rules r
        WHERE r.board_id = ?
        ORDER BY r.position ASC, r.id ASC');
    $st->execute([$boardId]);
    $out = [];
    foreach ($st->fetchAll() as $row) {
        $out[] = [
            'id' => (int) $row['id'],
            'name' => (string) $row['name'],
            'position' => (int) $row['position'],
            'count' => (int) $row['cnt'],
        ];
    }
    return $out;
}

function character_settings_defaults(): array
{
    return [
        'list_style' => 'archive',
        'group_by_rule' => true,
        'char_accent' => false, // false = 홈페이지 테마색, true = 캐릭터 색
        'hover_fx' => 'auto',
        'per_row' => 0,
        'per_row_mobile' => 0,
        'show' => CHAR_LIST_FIELDS,
    ];
}

function character_per_row($val, int $max): int
{
    return is_numeric($val) ? max(0, min($max, (int) $val)) : 0;
}

function character_list_fields($val, array $base): array
{
    if (!is_array($val)) { return $base; }
    foreach ($base as $key => $shown) {
        $base[$key] = array_key_exists($key, $val) ? !empty($val[$key]) : $shown;
    }
    return $base;
}

function character_settings(PDO $pdo, int $boardId): array
{
    $defaults = character_settings_defaults();
    try {
        $st = $pdo->prepare('SELECT value FROM settings WHERE name = ?');
        $st->execute(['character:' . $boardId]);
        $raw = $st->fetchColumn();
    } catch (PDOException $e) {
        return $defaults;
    }
    $v = is_string($raw) ? json_decode($raw, true) : null;
    if (!is_array($v)) { return $defaults; }
    $style = trim((string) ($v['list_style'] ?? 'archive'));
    if (!in_array($style, CHAR_LIST_STYLES, true)) {
        $style = 'archive';
    }
    $group = array_key_exists('group_by_rule', $v) ? !empty($v['group_by_rule']) : true;
    return [
        'list_style' => $style,
        'group_by_rule' => $group,
        'char_accent' => !empty($v['char_accent']),
        'hover_fx' => in_array($v['hover_fx'] ?? '', CHAR_HOVER_FX, true) ? $v['hover_fx'] : 'auto',
        'per_row' => character_per_row($v['per_row'] ?? 0, CHAR_PER_ROW_MAX),
        'per_row_mobile' => character_per_row($v['per_row_mobile'] ?? 0, CHAR_PER_ROW_MOBILE_MAX),
        'show' => character_list_fields($v['show'] ?? null, CHAR_LIST_FIELDS),
    ];
}

function character_color($val, string $default): string
{
    if ($val === null || $val === '') { return $default; }
    if (!is_string($val)) { fail('색상 형식이 올바르지 않아요. (#RRGGBB)'); }
    $v = strtoupper(trim($val));
    if ($v === '') { return $default; }
    if (!preg_match('/^#[0-9A-F]{6}$/D', $v)) {
        fail('색상은 #RRGGBB 형식으로 입력해 주세요.');
    }
    return $v;
}

function character_image($val, string $label): string
{
    if ($val === null) { return ''; }
    if (!is_string($val)) { fail("{$label} 이미지 주소 형식이 올바르지 않아요."); }
    $v = trim($val);
    if ($v === '') { return ''; }
    if (preg_match('#^\.\./uploads/[a-f0-9]{32}\.(?:jpg|jpeg|png|gif|webp)$#D', $v)) {
        return $v;
    }
    if (strlen($v) <= 2048 && preg_match('#^https?://[^\s<>"\']+$#iD', $v)) {
        return $v;
    }
    fail("{$label} 이미지 주소는 업로드 파일 또는 http(s):// 주소여야 해요.");
}

function character_google_url($val): string
{
    if ($val === null) { return ''; }
    if (!is_string($val)) { fail('구글 시트 주소 형식이 올바르지 않아요.'); }
    $v = trim($val);
    if ($v === '') { return ''; }
    if (strlen($v) > 2048 || !preg_match('#^https://docs\.google\.com/spreadsheets/[^\s<>"\']+$#iD', $v)) {
        fail('구글 시트 주소는 https://docs.google.com/spreadsheets/ 로 시작해야 해요.');
    }
    return $v;
}

/** 그림에서 보일 위치 "가로% 세로% 확대%" (예: "50 20 130"). 빈 값은 자동 */
function character_image_pos($val): string
{
    if (!is_string($val) || !preg_match('/^(\d{1,3}) (\d{1,3}) (\d{3})$/', $val, $m)) { return ''; }
    return min(100, (int) $m[1]) . ' ' . min(100, (int) $m[2]) . ' ' . max(100, min(300, (int) $m[3]));
}

function character_height($val): int
{
    $h = is_numeric($val) ? (int) $val : 720;
    if ($h < 320) { return 320; }
    if ($h > 2400) { return 2400; }
    return $h;
}

function character_validate_sheet_json($raw, bool $required = false): string
{
    if ($raw === null || $raw === '') {
        if ($required) { fail('시트 양식 데이터가 비어 있어요.'); }
        return '';
    }
    if (is_array($raw)) {
        $doc = $raw;
        $encoded = json_encode($doc, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
        if (!is_string($encoded)) { fail('시트 데이터를 JSON으로 저장할 수 없어요.'); }
    } elseif (is_string($raw)) {
        $trimmed = trim($raw);
        if ($trimmed === '') {
            if ($required) { fail('시트 양식 데이터가 비어 있어요.'); }
            return '';
        }
        if (strlen($trimmed) > CHAR_SHEET_MAX) {
            fail('시트 데이터가 너무 커요. (최대 4MB)');
        }
        $doc = json_decode($trimmed, true);
        if (!is_array($doc)) { fail('시트 데이터 JSON 형식이 올바르지 않아요.'); }
        $encoded = $trimmed;
    } else {
        fail('시트 데이터 형식이 올바르지 않아요.');
    }
    if (strlen($encoded) > CHAR_SHEET_MAX) {
        fail('시트 데이터가 너무 커요. (최대 4MB)');
    }
    if (!isset($doc['tabs']) || !is_array($doc['tabs']) || count($doc['tabs']) === 0) {
        fail('시트 데이터에 표시할 탭(tabs)이 없어요.');
    }
    if (count($doc['tabs']) > 20) {
        fail('시트 탭은 최대 20개까지 저장할 수 있어요.');
    }
    return $encoded;
}

// 디자인까지 담긴 시트·양식은 글자가 커서 압축해 저장해요. 압축 없이 저장된 예전 데이터도 그대로 읽혀요.
function character_deflate(string $json): string
{
    if (strlen($json) < 1024 || !function_exists('gzcompress')) { return $json; }
    return 'gz:' . base64_encode((string) gzcompress($json, 9));
}

function character_inflate($stored): string
{
    $stored = (string) $stored;
    if (strncmp($stored, 'gz:', 3) !== 0) { return $stored; }
    $json = @gzuncompress((string) base64_decode(substr($stored, 3)));
    if (!is_string($json)) { throw new RuntimeException('character: 저장된 시트의 압축을 풀지 못했어요.'); }
    return $json;
}

// ── 값만 저장하는 시트 ──
// 양식(프리셋)에 연결된 캐릭터는 sheet_json에 양식과 다른 칸만 {"v":2,"d":{"칸ID":"값"}}로 저장해요.
// 양식 없이 따로 꾸민 시트는 예전처럼 문서 전체(tabs)를 저장해요.
const CHAR_VALUES_LIKE = '{"v":2,%';

function character_encode_values($values): string
{
    if (!is_array($values)) { fail('시트 값 형식이 올바르지 않아요.'); }
    if (count($values) > 20000) { fail('시트 값이 너무 많아요.'); }
    $clean = [];
    foreach ($values as $k => $v) {
        $k = (string) $k;
        if (!preg_match('/^[A-Za-z0-9:@-]{1,60}$/', $k) || !(is_string($v) || is_int($v) || is_float($v))) {
            fail('시트 값 형식이 올바르지 않아요.');
        }
        $clean[$k] = (string) $v;
    }
    $json = json_encode(['v' => 2, 'd' => (object) $clean], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    if (!is_string($json) || strlen($json) > CHAR_SHEET_MAX) { fail('시트 데이터가 너무 커요. (최대 4MB)'); }
    return $json;
}

/** 값만 저장된 시트면 [칸ID => 값], 아니면 null */
function character_decode_values(string $sheetJson): ?array
{
    if (strncmp($sheetJson, '{"v":2,', 7) !== 0) { return null; }
    $doc = json_decode($sheetJson, true);
    return is_array($doc) && !isset($doc['tabs']) && is_array($doc['d'] ?? null) ? $doc['d'] : null;
}

/** 요청에서 저장할 [sheet_json, preset_id]를 정해요. 값만 저장된 시트는 양식과 짝이라, 시트를 새로 보내지 않으면 연결도 바꾸지 않아요. */
function character_sheet_input(PDO $pdo, int $boardId, array $in, ?array $existing): array
{
    $wantPreset = array_key_exists('preset_id', $in)
        ? character_preset_exists($pdo, $boardId, (int) $in['preset_id'])
        : (int) ($existing['preset_id'] ?? 0);
    if (array_key_exists('sheet_values', $in)) {
        if ($wantPreset < 1) { fail('연결할 양식을 찾을 수 없어요.', 404); }
        return [character_encode_values($in['sheet_values']), $wantPreset];
    }
    foreach (['sheet', 'sheet_json'] as $key) {
        if (array_key_exists($key, $in)) {
            return [character_deflate(character_validate_sheet_json($in[$key], false)), $wantPreset];
        }
    }
    $json = (string) ($existing['sheet_json'] ?? '');
    return [$json, character_decode_values($json) !== null ? (int) $existing['preset_id'] : $wantPreset];
}

/** 양식 문서에서 [칸ID => [값, 역할]]. 칸ID 규칙은 character.js의 createPresetTemplate과 같아야 해요. */
function character_template_cells(string $templateJson): array
{
    $tpl = json_decode($templateJson, true);
    $packed = !empty($tpl['packed']);
    $out = [];
    foreach (($tpl['tabs'] ?? []) as $ti => $tab) {
        $orig = is_int($tab['origIndex'] ?? null) ? $tab['origIndex'] : $ti;
        foreach (($tab['cells'] ?? []) as $pos => $cell) {
            $source = !$packed && is_array($cell['o'] ?? null) && count($cell['o']) === 3 ? implode(':', $cell['o']) : $orig . ':' . str_replace(',', ':', (string) $pos);
            $k = (string) ($cell['k'] ?? $source);
            if (!isset($out[$k])) { $out[$k] = [(string) ($cell['v'] ?? ''), (string) ($cell['role'] ?? 'auto')]; }
        }
    }
    return $out;
}

/**
 * 양식의 예시 값을 고치거나 비워도, 그 값을 물려받아 보여주던 캐릭터의 내용이 사라지지 않게 옛 값을 캐릭터 쪽에 적어 둬요.
 * 라벨(고정 칸이나 글자만 바뀐 일반 칸)은 모든 캐릭터에 새 글자가 그대로 반영돼요.
 */
function character_keep_inherited(PDO $pdo, int $boardId, int $presetId, string $oldJson, string $newJson): void
{
    $old = character_template_cells($oldJson);
    $new = character_template_cells($newJson);
    $keep = [];
    foreach (array_keys($old + $new) as $k) {
        $k = (string) $k;
        if (!isset($old[$k]) && $k[0] === 'n') { continue; }   // 이번에 새로 넣은 칸
        [$ov, $oldRole] = $old[$k] ?? ['', 'auto'];
        [$nv, $newRole] = $new[$k] ?? ['', 'auto'];
        if ($ov === $nv || $newRole === 'fixed') { continue; }
        if ($oldRole === 'data' || $newRole === 'data' || $nv === '') { $keep[$k] = $ov; }
    }
    if (!$keep) { return; }
    $st = $pdo->prepare('SELECT id, sheet_json FROM character_entries WHERE board_id = ? AND preset_id = ? AND sheet_json LIKE ?');
    $st->execute([$boardId, $presetId, CHAR_VALUES_LIKE]);
    $up = $pdo->prepare('UPDATE character_entries SET sheet_json = ? WHERE board_id = ? AND id = ?');
    foreach ($st->fetchAll() as $row) {
        $values = character_decode_values((string) $row['sheet_json']);
        if ($values === null) { continue; }
        $up->execute([character_encode_values($values + $keep), $boardId, (int) $row['id']]);
    }
}

function character_row(int $boardId, int $id): array
{
    $st = db()->prepare('SELECT * FROM character_entries WHERE board_id = ? AND id = ?');
    $st->execute([$boardId, $id]);
    $row = $st->fetch();
    if (!$row) { fail('캐릭터를 찾을 수 없어요.', 404); }
    return $row;
}

function character_preset_row(int $boardId, int $id): array
{
    $st = db()->prepare('SELECT * FROM character_presets WHERE board_id = ? AND id = ?');
    $st->execute([$boardId, $id]);
    $row = $st->fetch();
    if (!$row) { fail('양식 프리셋을 찾을 수 없어요.', 404); }
    return $row;
}

function character_preset_exists(PDO $pdo, int $boardId, int $presetId): int
{
    if ($presetId < 1) { return 0; }
    $st = $pdo->prepare('SELECT id FROM character_presets WHERE board_id = ? AND id = ?');
    $st->execute([$boardId, $presetId]);
    return $st->fetchColumn() ? $presetId : 0;
}

function character_public_summary(array $row, array $presetNames = []): array
{
    $presetId = (int) ($row['preset_id'] ?? 0);
    return [
        'id' => (int) $row['id'],
        'name' => (string) $row['name'],
        'name_orig' => (string) ($row['name_orig'] ?? ''),
        'subtitle' => (string) $row['subtitle'],
        'rule' => (string) $row['rule'],
        'tagline' => (string) $row['tagline'],
        'tags' => (string) $row['tags'],
        'bust_image' => (string) $row['bust_image'],
        'sd_image' => (string) $row['sd_image'],
        'bust_color' => (string) $row['bust_color'],
        'bust_pos' => (string) ($row['bust_pos'] ?? ''),
        'hero_image' => (string) ($row['hero_image'] ?? ''),
        'hero_pos' => (string) ($row['hero_pos'] ?? ''),
        'sd_color' => (string) $row['sd_color'],
        'sheet_mode' => (string) $row['sheet_mode'],
        'google_sheet_url' => (string) $row['google_sheet_url'],
        'google_sheet_height' => (int) $row['google_sheet_height'],
        'preset_id' => $presetId,
        'preset_name' => $presetId > 0 ? (string) ($presetNames[$presetId] ?? '') : '',
        'sort_order' => (int) $row['sort_order'],
        'views' => (int) $row['views'],
        'created_at' => (string) $row['created_at'],
        'updated_at' => (string) $row['updated_at'],
    ];
}

function route_character_list(): void
{
    $board = character_board();
    $pdo = db();
    $boardId = (int) $board['id'];

    $stPresets = $pdo->prepare('SELECT id, name, rule, description, created_at, updated_at FROM character_presets WHERE board_id = ? ORDER BY rule, name, id');
    $stPresets->execute([$boardId]);
    $presets = [];
    $presetNames = [];
    foreach ($stPresets->fetchAll() as $p) {
        $pid = (int) $p['id'];
        $presetNames[$pid] = (string) $p['name'];
        $presets[] = [
            'id' => $pid,
            'name' => (string) $p['name'],
            'rule' => (string) $p['rule'],
            'description' => (string) $p['description'],
            'created_at' => (string) $p['created_at'],
            'updated_at' => (string) $p['updated_at'],
        ];
    }

    $rules = character_rules_list($pdo, $boardId);
    $stUncat = $pdo->prepare("SELECT COUNT(*) FROM character_entries WHERE board_id = ? AND rule = ''");
    $stUncat->execute([$boardId]);
    $uncatCount = (int) $stUncat->fetchColumn();

    $filterRule = isset($_GET['rule']) && is_string($_GET['rule']) ? trim($_GET['rule']) : null;
    $sql = 'SELECT id, name, name_orig, subtitle, rule, tagline, tags, bust_image, sd_image, bust_color, sd_color, bust_pos, hero_image, hero_pos,
                   sheet_mode, google_sheet_url, google_sheet_height, preset_id, sort_order, views, created_at, updated_at
            FROM character_entries WHERE board_id = ?';
    $params = [$boardId];
    if ($filterRule !== null && $filterRule !== '__all__') {
        if ($filterRule === '__none__') {
            $sql .= " AND rule = ''";
        } else {
            $sql .= ' AND rule = ?';
            $params[] = $filterRule;
        }
    }
    $sql .= ' ORDER BY (sort_order = 0), sort_order ASC, id DESC';
    $st = $pdo->prepare($sql);
    $st->execute($params);

    $entries = [];
    foreach ($st->fetchAll() as $row) {
        $entry = character_public_summary($row, $presetNames);
        if (!is_admin()) { $entry['google_sheet_url'] = ''; }   // 목록에는 필요 없고, 숨긴 시트의 주소가 새지 않게
        $entries[] = $entry;
    }

    ok([
        'entries' => $entries,
        'rules' => $rules,
        'uncategorized_count' => $uncatCount,
        'presets' => $presets,
        'settings' => character_settings($pdo, $boardId),
    ]);
}

function route_character_rules(): void
{
    $board = character_board();
    ok(character_rules_list(db(), (int) $board['id']));
}

function route_character_rule_save(): void
{
    require_admin();
    $board = character_board();
    $pdo = db();
    $boardId = (int) $board['id'];
    $in = json_body(64 * 1024);

    // 1) 순서 일괄 변경: { order: [id1, id2, ...] }
    if (isset($in['order']) && is_array($in['order'])) {
        $pos = 1;
        $pdo->beginTransaction();
        try {
            $st = $pdo->prepare('UPDATE character_rules SET position = ? WHERE board_id = ? AND id = ?');
            foreach (array_slice($in['order'], 0, 200) as $rawId) {
                $rid = (int) $rawId;
                if ($rid < 1) { continue; }
                $st->execute([$pos++, $boardId, $rid]);
            }
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) { $pdo->rollBack(); }
            throw $e;
        }
        ok(['rules' => character_rules_list($pdo, $boardId)]);
    }

    // 2) 일괄 추가: { names: [...] }
    if (isset($in['names']) && is_array($in['names'])) {
        $added = 0;
        foreach (array_slice($in['names'], 0, 100) as $rawName) {
            if (!is_string($rawName) || trim($rawName) === '') { continue; }
            if (character_rule_ensure($pdo, $boardId, character_rule_clean($rawName))) {
                $added++;
            }
        }
        ok(['added' => $added, 'rules' => character_rules_list($pdo, $boardId)]);
    }

    $id = (int) ($in['id'] ?? 0);
    $name = character_rule_clean($in['name'] ?? '');

    // 3) 기존 룰 이름 변경 (캐릭터·프리셋 함께 반영)
    if ($id > 0) {
        $st = $pdo->prepare('SELECT name FROM character_rules WHERE board_id = ? AND id = ?');
        $st->execute([$boardId, $id]);
        $oldName = $st->fetchColumn();
        if (!is_string($oldName)) { fail('룰을 찾을 수 없어요.', 404); }
        if ($oldName !== $name) {
            $dup = $pdo->prepare('SELECT id FROM character_rules WHERE board_id = ? AND name = ? AND id <> ?');
            $dup->execute([$boardId, $name, $id]);
            if ($dup->fetchColumn()) { fail('이미 같은 이름의 룰이 있어요.'); }
            $pdo->beginTransaction();
            try {
                $pdo->prepare('UPDATE character_rules SET name = ? WHERE board_id = ? AND id = ?')
                    ->execute([$name, $boardId, $id]);
                $pdo->prepare('UPDATE character_entries SET rule = ? WHERE board_id = ? AND rule = ?')
                    ->execute([$name, $boardId, $oldName]);
                $pdo->prepare('UPDATE character_presets SET rule = ? WHERE board_id = ? AND rule = ?')
                    ->execute([$name, $boardId, $oldName]);
                $pdo->commit();
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) { $pdo->rollBack(); }
                throw $e;
            }
        }
        ok(['rules' => character_rules_list($pdo, $boardId)]);
    }

    // 4) 단건 추가
    $added = character_rule_ensure($pdo, $boardId, $name) ? 1 : 0;
    ok(['added' => $added, 'rules' => character_rules_list($pdo, $boardId)]);
}

function route_character_rule_delete(): void
{
    require_admin();
    $board = character_board();
    $pdo = db();
    $boardId = (int) $board['id'];
    $id = (int) (json_body(1024)['id'] ?? 0);
    $st = $pdo->prepare('SELECT name FROM character_rules WHERE board_id = ? AND id = ?');
    $st->execute([$boardId, $id]);
    $name = $st->fetchColumn();
    if (!is_string($name)) { fail('룰을 찾을 수 없어요.', 404); }

    $pdo->beginTransaction();
    try {
        $pdo->prepare('DELETE FROM character_rules WHERE board_id = ? AND id = ?')->execute([$boardId, $id]);
        $pdo->prepare("UPDATE character_entries SET rule = '' WHERE board_id = ? AND rule = ?")->execute([$boardId, $name]);
        $pdo->prepare("UPDATE character_presets SET rule = '' WHERE board_id = ? AND rule = ?")->execute([$boardId, $name]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) { $pdo->rollBack(); }
        throw $e;
    }
    ok(['rules' => character_rules_list($pdo, $boardId)]);
}

function route_character_settings_save(): void
{
    require_admin();
    $board = character_board();
    $pdo = db();
    $boardId = (int) $board['id'];
    $in = json_body(4096);

    $cur = character_settings($pdo, $boardId);
    $style = array_key_exists('list_style', $in) ? trim((string) $in['list_style']) : $cur['list_style'];
    if (!in_array($style, CHAR_LIST_STYLES, true)) {
        fail('지원하지 않는 리스트 스킨이에요.');
    }
    $hoverFx = $in['hover_fx'] ?? $cur['hover_fx'];
    if (!in_array($hoverFx, CHAR_HOVER_FX, true)) {
        fail('지원하지 않는 호버 효과예요.');
    }
    $group = array_key_exists('group_by_rule', $in) ? !empty($in['group_by_rule']) : $cur['group_by_rule'];
    $next = [
        'list_style' => $style,
        'group_by_rule' => $group,
        'char_accent' => array_key_exists('char_accent', $in) ? !empty($in['char_accent']) : $cur['char_accent'],
        'hover_fx' => $hoverFx,
        'per_row' => character_per_row($in['per_row'] ?? $cur['per_row'], CHAR_PER_ROW_MAX),
        'per_row_mobile' => character_per_row($in['per_row_mobile'] ?? $cur['per_row_mobile'], CHAR_PER_ROW_MOBILE_MAX),
        'show' => character_list_fields($in['show'] ?? null, $cur['show']),
    ];

    $sqlite = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite';
    $tail = $sqlite ? '' : ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    $pdo->exec("CREATE TABLE IF NOT EXISTS settings (name VARCHAR(64) PRIMARY KEY, value TEXT NOT NULL)$tail");

    $key = 'character:' . $boardId;
    $pdo->prepare('DELETE FROM settings WHERE name = ?')->execute([$key]);
    $pdo->prepare('INSERT INTO settings (name, value) VALUES (?, ?)')->execute([$key, json_encode($next)]);
    ok(['settings' => $next]);
}

// ── 프로필 양식 ── 불러오면 편집 화면에 채워질 뿐이라, 양식을 고치거나 지워도 이미 쓴 프로필은 그대로예요
function route_character_profile_forms(): void
{
    if (!is_admin()) { fail('로그인이 필요해요.', 401); }   // 조회라서 require_admin(저장용 토큰 확인)은 쓰지 않아요
    $board = character_board();
    $st = db()->prepare('SELECT id, name, facts, body, updated_at FROM character_profile_forms WHERE board_id = ? ORDER BY name');
    $st->execute([(int) $board['id']]);
    ok(array_map(static function (array $r): array {
        $facts = json_decode((string) $r['facts'], true);
        return ['id' => (int) $r['id'], 'name' => (string) $r['name'], 'facts' => is_array($facts) ? $facts : [], 'body' => sanitize_html((string) $r['body']), 'updated_at' => (string) $r['updated_at']];
    }, $st->fetchAll()));
}

// 이름이 같은 양식이 있으면 덮어써요 (편집 화면이 먼저 물어봐요)
function route_character_profile_form_save(): void
{
    require_admin();
    $board = character_board();
    $pdo = db();
    $boardId = (int) $board['id'];
    $in = json_body(2 * 1024 * 1024);
    $name = character_clean($in['name'] ?? '', 80, '양식 이름');
    if ($name === '') { fail('양식 이름을 입력해 주세요.'); }
    $facts = character_facts_clean($in['facts'] ?? [], true);
    $body = character_memo_clean($in['body'] ?? '');
    if (!$facts && $body === '') { fail('저장할 항목이나 본문이 없어요.'); }
    $json = json_encode($facts, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $now = date('Y-m-d H:i:s');

    $st = $pdo->prepare('SELECT id FROM character_profile_forms WHERE board_id = ? AND name = ?');
    $st->execute([$boardId, $name]);
    $id = (int) $st->fetchColumn();
    if ($id > 0) {
        $pdo->prepare('UPDATE character_profile_forms SET facts = ?, body = ?, updated_at = ? WHERE id = ?')->execute([$json, $body, $now, $id]);
        ok(['id' => $id]);
    }
    $count = $pdo->prepare('SELECT COUNT(*) FROM character_profile_forms WHERE board_id = ?');
    $count->execute([$boardId]);
    if ((int) $count->fetchColumn() >= CHAR_PROFILE_FORMS_MAX) { fail('프로필 양식은 ' . CHAR_PROFILE_FORMS_MAX . '개까지 저장할 수 있어요.'); }
    $pdo->prepare('INSERT INTO character_profile_forms (board_id, name, facts, body, updated_at) VALUES (?, ?, ?, ?, ?)')->execute([$boardId, $name, $json, $body, $now]);
    ok(['id' => (int) $pdo->lastInsertId()]);
}

function route_character_profile_form_delete(): void
{
    require_admin();
    $board = character_board();
    $st = db()->prepare('DELETE FROM character_profile_forms WHERE board_id = ? AND id = ?');
    $st->execute([(int) $board['id'], (int) (json_body(1024)['id'] ?? 0)]);
    if (!$st->rowCount()) { fail('프로필 양식을 찾을 수 없어요.', 404); }
    ok();
}

// 보이는 탭과 순서. 탭 설정을 저장한 적이 없으면 시트 · 추가한 탭 · 프로필 순서예요 (character.js의 visibleTabs와 같은 규칙)
function character_visible_tabs(array $row): array
{
    $tabs = json_decode((string) ($row['extra_tabs'] ?? ''), true);
    if (is_array($tabs['show'] ?? null)) { return $tabs['show']; }
    return array_merge(['sheet'], is_array($tabs['on'] ?? null) ? $tabs['on'] : [], ['profile']);
}

// 프로필 항목 [{ label, value, spoiler }]
// $form: 양식은 내용이 비어 있어도 항목 이름을 남겨요
function character_facts_clean($val, bool $form = false): array
{
    if (!is_array($val)) { return []; }
    if (count($val) > CHAR_FACTS_MAX) { fail('프로필 항목은 ' . CHAR_FACTS_MAX . '개까지 넣을 수 있어요.'); }
    $out = [];
    foreach ($val as $f) {
        if (!is_array($f)) { fail('프로필 항목 형식이 올바르지 않아요.'); }
        $label = character_clean($f['label'] ?? '', 30, '항목 이름');
        $value = character_clean($f['value'] ?? '', 300, '항목 내용');
        if ($label === '' || ($value === '' && !$form)) { continue; }
        $out[] = ['label' => $label, 'value' => $value, 'spoiler' => !empty($f['spoiler'])];
    }
    return $out;
}

// 프로필 본문. 에디터로 쓴 글은 HTML이라 게시판 글과 같은 허용 목록으로 걸러요. 예전 메모는 일반 글자 그대로예요 (character.js의 isRichMemo와 같은 규칙)
function character_memo_is_rich(string $memo): bool
{
    return (bool) preg_match('#^\s*<(p|h[1-6]|ul|ol|blockquote|pre|hr|div)[\s>/]#i', $memo);
}

function character_memo_clean($val): string
{
    if (!is_string($val) || !character_memo_is_rich($val)) { return character_clean($val, 20000, '프로필 본문', true); }
    if (!mb_check_encoding($val, 'UTF-8')) { fail('프로필 본문 인코딩이 올바르지 않아요.'); }
    $html = sanitize_html($val);
    if (strlen($html) > 60000) { fail('프로필 본문이 너무 길어요. 조금 줄여 주세요.'); }   // MariaDB TEXT 한도(64KB) 안쪽
    return $html;
}

function character_facts_store(PDO $pdo, int $boardId, int $id, array $facts): void
{
    $pdo->prepare('UPDATE character_entries SET profile_facts = ? WHERE board_id = ? AND id = ?')
        ->execute([json_encode($facts, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $boardId, $id]);
}

// 프로필 탭에서 항목과 본문만 고쳐요
function route_character_profile_save(): void
{
    require_admin();
    $board = character_board();
    $boardId = (int) $board['id'];
    $in = json_body(2 * 1024 * 1024);
    $id = (int) ($in['id'] ?? 0);
    if ($id < 1) { fail('캐릭터를 찾을 수 없어요.', 404); }
    $row = character_row($boardId, $id);
    // 보내지 않으면 있던 내용을 그대로 둬요
    $epithet = array_key_exists('epithet', $in) ? character_clean($in['epithet'], 120, '이명') : (string) ($row['epithet'] ?? '');
    $name = array_key_exists('name', $in) ? character_clean($in['name'], 120, '캐릭터 이름') : (string) $row['name'];
    if ($name === '') { fail('캐릭터 이름을 입력해 주세요.'); }
    $nameOrig = array_key_exists('name_orig', $in) ? character_clean($in['name_orig'], 200, '이름 원어 표기') : (string) ($row['name_orig'] ?? '');
    $order = array_key_exists('name_order', $in) ? character_clean($in['name_order'], 40, '이름 순서') : (string) ($row['name_order'] ?? '');
    $parts = explode(',', $order);
    sort($parts);
    if ($order !== '' && $parts !== ['epithet', 'name', 'orig']) { fail('이름 순서를 확인해 주세요.'); }
    $facts = character_facts_clean($in['facts'] ?? []);
    $memo = character_memo_clean($in['profile_memo'] ?? '');
    character_facts_store(db(), $boardId, $id, $facts);
    db()->prepare('UPDATE character_entries SET profile_memo = ?, name = ?, name_orig = ?, epithet = ?, name_order = ?, updated_at = ? WHERE board_id = ? AND id = ?')
        ->execute([$memo, $name, $nameOrig, $epithet, $order, date('Y-m-d H:i:s'), $boardId, $id]);
    ok(['facts' => $facts, 'profile_memo' => $memo, 'name' => $name, 'name_orig' => $nameOrig, 'epithet' => $epithet, 'name_order' => $order]);
}

// ── 스포일러: 회원(과 관리자)만 볼 수 있어요 ──
// 회원 기능이 없거나 꺼져 있으면 로그인할 방법이 없으니 누구나 볼 수 있어요.
const CHAR_SPOILER_MASK = '스포일러';

function character_can_see_spoilers(): bool
{
    if (is_admin() || !function_exists('is_member') || !function_exists('member_settings')) { return true; }
    return is_member() || member_settings()['mode'] === 'off';
}

/**
 * 볼 수 없는 사람에게는 스포일러 칸의 내용을 아예 보내지 않아요. 문서와 값 목록 양쪽에서 가린 글자로 바꿔요.
 * 칸ID 규칙은 character_template_cells와 같아요. $values: 양식에 연결된 시트의 [칸ID => 값]
 */
function character_mask_spoilers(array $doc, array &$values): array
{
    $packed = !empty($doc['packed']);
    $known = [];
    foreach (($doc['tabs'] ?? []) as $ti => $tab) {
        $orig = is_int($tab['origIndex'] ?? null) ? $tab['origIndex'] : $ti;
        foreach (($tab['cells'] ?? []) as $pos => $cell) {
            if (!is_array($cell)) { continue; }
            $source = !$packed && is_array($cell['o'] ?? null) && count($cell['o']) === 3 ? implode(':', $cell['o']) : $orig . ':' . str_replace(',', ':', (string) $pos);
            $k = (string) ($cell['k'] ?? $source);
            $known[$k] = true;
            $style = $cell['s'] ?? null;
            if ($packed) { $style = is_int($style) ? ($doc['styles'][$style] ?? null) : null; }
            $hidden = isset($values[$k . ':sp']) ? (string) $values[$k . ':sp'] === '1' : !empty($style['sp']);
            if (!$hidden) { continue; }
            $mask = (string) ($values[$k] ?? $cell['v'] ?? '') === '' ? '' : CHAR_SPOILER_MASK;
            $cell['v'] = $mask;
            unset($cell['ov']);
            if (isset($values[$k])) { $values[$k] = $mask; }
            $doc['tabs'][$ti]['cells'][$pos] = $cell;
        }
    }
    // 글자도 서식도 없어 문서에 적히지 않은 칸, 양식에서 지워진 칸
    foreach (array_keys($values) as $k) {
        $k = (string) $k;
        if (isset($known[$k]) || substr($k, -3) === ':sp') { continue; }
        if (($values[$k . ':sp'] ?? '') === '1' && (string) $values[$k] !== '') { $values[$k] = CHAR_SPOILER_MASK; }
    }
    return $doc;
}

function route_character_entry(): void
{
    $board = character_board();
    $boardId = (int) $board['id'];
    $id = (int) ($_GET['id'] ?? 0);
    if ($id < 1) { fail('캐릭터를 찾을 수 없어요.', 404); }
    $row = character_row($boardId, $id);
    if (($_GET['count'] ?? '') === '1' && !is_admin()) {
        db()->prepare('UPDATE character_entries SET views = views + 1 WHERE board_id = ? AND id = ?')->execute([$boardId, $id]);
        $row['views'] = (int) $row['views'] + 1;
    }
    $presetId = (int) ($row['preset_id'] ?? 0);
    $sheetRaw = (string) ($row['sheet_json'] ?? '');
    $values = character_decode_values($sheetRaw);
    $presetName = '';
    $template = null;
    if ($presetId > 0) {
        $cols = $values !== null ? 'name, template_json' : 'name';
        $st = db()->prepare("SELECT {$cols} FROM character_presets WHERE board_id = ? AND id = ?");
        $st->execute([$boardId, $presetId]);
        $preset = $st->fetch();
        if ($preset) {
            $presetName = (string) $preset['name'];
            $template = json_decode(character_inflate($preset['template_json'] ?? ''), true);
        }
    }
    $out = character_public_summary($row, $presetId > 0 ? [$presetId => $presetName] : []);
    $memo = (string) ($row['profile_memo'] ?? '');
    $out['profile_memo'] = character_memo_is_rich($memo) ? sanitize_html($memo) : $memo;
    $out['quotes'] = (string) ($row['quotes'] ?? '');
    $out['credits'] = (string) ($row['credits'] ?? '');
    $out['epithet'] = (string) ($row['epithet'] ?? '');   // 이명: 프로필 요약표의 이름 칸
    $out['name_order'] = (string) ($row['name_order'] ?? '');   // 위에서부터의 순서. 비어 있으면 이명 · 이름 · 원문
    $out['hero_image'] = (string) ($row['hero_image'] ?? '');
    $out['hero_pos'] = (string) ($row['hero_pos'] ?? '');
    $tabs = json_decode((string) ($row['extra_tabs'] ?? ''), true);
    $out['tabs'] = is_array($tabs) ? $tabs : ['on' => []];
    $locked = !character_can_see_spoilers();
    $out['spoiler_locked'] = $locked;
    if ($locked && $values !== null) {
        if (is_array($template)) { $template = character_mask_spoilers($template, $values); }
        else { $values = []; }
    }
    $sheetObj = $values === null && $sheetRaw !== '' ? json_decode(character_inflate($sheetRaw), true) : null;
    if ($locked && is_array($sheetObj)) {
        $none = [];
        $sheetObj = character_mask_spoilers($sheetObj, $none);
    }
    $out['sheet'] = is_array($sheetObj) ? $sheetObj : null;
    $out['sheet_values'] = $values !== null ? (object) $values : null;
    $out['template'] = $values !== null && is_array($template) ? $template : null;
    $facts = json_decode((string) ($row['profile_facts'] ?? ''), true);
    $out['facts'] = is_array($facts) ? $facts : [];
    if (!is_admin()) {   // 숨긴 탭의 내용은 방문자에게 보내지 않아요
        $shown = character_visible_tabs($row);
        if (!in_array('sheet', $shown, true)) { $out = ['sheet_mode' => 'none', 'google_sheet_url' => '', 'sheet' => null, 'sheet_values' => null, 'template' => null] + $out; }
        if (!in_array('profile', $shown, true)) { $out['profile_memo'] = ''; $out['facts'] = []; $out['epithet'] = ''; }
        if (!in_array('portrait', $shown, true)) { unset($out['tabs']['portrait']); }
    }
    ok($out);
}

function route_character_save(): void
{
    require_admin();
    $board = character_board();
    $pdo = db();
    $boardId = (int) $board['id'];
    $in = json_body(2 * CHAR_SHEET_MAX + 128 * 1024);

    $id = (int) ($in['id'] ?? 0);
    $name = character_clean($in['name'] ?? '', 120, '캐릭터 이름');
    if ($name === '') { fail('캐릭터 이름을 입력해 주세요.'); }
    $nameOrig = character_clean($in['name_orig'] ?? '', 200, '이름 원어 표기');
    $subtitle = character_clean($in['subtitle'] ?? '', 160, '부제');
    $rule = trim((string) preg_replace('/\s+/u', ' ', character_clean($in['rule'] ?? '', 80, '룰')));
    $tagline = character_clean($in['tagline'] ?? '', 300, '한 줄 소개');
    $tags = character_clean($in['tags'] ?? '', 300, '태그');
    $bustImage = character_image($in['bust_image'] ?? '', '두상');
    $sdImage = character_image($in['sd_image'] ?? '', 'SD');
    $bustColor = character_color($in['bust_color'] ?? null, '#6C7CE0');
    $sdColor = character_color($in['sd_color'] ?? null, '#A8B5F0');

    $heroImage = character_image($in['hero_image'] ?? '', '상단');
    $bustPos = character_image_pos($in['bust_pos'] ?? '');
    $heroPos = character_image_pos($in['hero_pos'] ?? '');
    $quotes = character_clean($in['quotes'] ?? '', 2000, '한마디', true);

    $sheetMode = trim((string) ($in['sheet_mode'] ?? 'none'));
    if (!in_array($sheetMode, CHAR_SHEET_MODES, true)) {
        $sheetMode = 'none';
    }
    $googleUrl = character_google_url($in['google_sheet_url'] ?? '');
    $googleHeight = character_height($in['google_sheet_height'] ?? 720);
    $existing = $id > 0 ? character_row($boardId, $id) : null;
    // 커미션·저작권 표기. 한 줄에 '그림 | 작가 | 링크' 하나씩. 보내지 않으면 있던 내용을 그대로 둬요
    $credits = array_key_exists('credits', $in)
        ? character_clean($in['credits'], 6000, '커미션 정보', true)
        : (string) ($existing['credits'] ?? '');
    [$sheetJson, $presetId] = character_sheet_input($pdo, $boardId, $in, $existing);
    $sortOrder = isset($in['sort_order']) && is_numeric($in['sort_order']) ? max(-99999, min(99999, (int) $in['sort_order'])) : 0;

    if ($sheetMode === 'google' && $googleUrl === '') {
        fail('구글 시트 연동 모드에서는 시트 주소를 입력해 주세요.');
    }

    if ($rule !== '') {
        character_rule_ensure($pdo, $boardId, $rule);
    }

    // 프로필은 전용 편집 화면에서 저장해요. 여기서 보내지 않으면 있던 내용을 그대로 둬요
    $profileMemo = array_key_exists('profile_memo', $in) ? character_memo_clean($in['profile_memo']) : (string) ($existing['profile_memo'] ?? '');
    $facts = array_key_exists('facts', $in) ? character_facts_clean($in['facts']) : null;

    $now = date('Y-m-d H:i:s');
    if ($id > 0) {
        $pdo->prepare('UPDATE character_entries
            SET name=?, name_orig=?, subtitle=?, rule=?, tagline=?, tags=?,
                bust_image=?, sd_image=?, bust_color=?, sd_color=?,
                profile_memo=?, quotes=?, credits=?, hero_image=?, bust_pos=?, hero_pos=?, sheet_mode=?, google_sheet_url=?, google_sheet_height=?,
                preset_id=?, sheet_json=?, sort_order=?, updated_at=?
            WHERE board_id=? AND id=?')
            ->execute([
                $name, $nameOrig, $subtitle, $rule, $tagline, $tags,
                $bustImage, $sdImage, $bustColor, $sdColor,
                $profileMemo, $quotes, $credits, $heroImage, $bustPos, $heroPos, $sheetMode, $googleUrl, $googleHeight,
                $presetId, $sheetJson !== '' ? $sheetJson : null, $sortOrder, $now,
                $boardId, $id,
            ]);
        if ($facts !== null) { character_facts_store($pdo, $boardId, $id, $facts); }
        ok(['id' => $id]);
    }

    $pdo->prepare('INSERT INTO character_entries
        (board_id, name, name_orig, subtitle, rule, tagline, tags,
         bust_image, sd_image, bust_color, sd_color,
         profile_memo, quotes, credits, hero_image, bust_pos, hero_pos, sheet_mode, google_sheet_url, google_sheet_height,
         preset_id, sheet_json, sort_order, views, created_at, updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?)')
        ->execute([
            $boardId, $name, $nameOrig, $subtitle, $rule, $tagline, $tags,
            $bustImage, $sdImage, $bustColor, $sdColor,
            $profileMemo, $quotes, $credits, $heroImage, $bustPos, $heroPos, $sheetMode, $googleUrl, $googleHeight,
            $presetId, $sheetJson !== '' ? $sheetJson : null, $sortOrder, $now, $now,
        ]);
    $newId = (int) $pdo->lastInsertId();
    if ($facts) { character_facts_store($pdo, $boardId, $newId, $facts); }
    ok(['id' => $newId]);
}

function route_character_sheet_save(): void
{
    require_admin();
    $board = character_board();
    $pdo = db();
    $boardId = (int) $board['id'];
    $in = json_body(2 * CHAR_SHEET_MAX + 64 * 1024);

    $id = (int) ($in['id'] ?? 0);
    if ($id < 1) { fail('캐릭터를 찾을 수 없어요.', 404); }
    $existing = character_row($boardId, $id);

    $sheetMode = array_key_exists('sheet_mode', $in)
        ? trim((string) $in['sheet_mode'])
        : (string) $existing['sheet_mode'];
    if (!in_array($sheetMode, CHAR_SHEET_MODES, true)) {
        fail('시트 표시 방식이 올바르지 않아요.');
    }

    $googleUrl = array_key_exists('google_sheet_url', $in)
        ? character_google_url($in['google_sheet_url'])
        : (string) $existing['google_sheet_url'];
    $googleHeight = array_key_exists('google_sheet_height', $in)
        ? character_height($in['google_sheet_height'])
        : (int) $existing['google_sheet_height'];

    if ($sheetMode === 'google' && $googleUrl === '') {
        fail('구글 시트 연동 모드에서는 시트 주소를 입력해 주세요.');
    }

    [$sheetJson, $presetId] = character_sheet_input($pdo, $boardId, $in, $existing);

    $now = date('Y-m-d H:i:s');
    $pdo->prepare('UPDATE character_entries
        SET sheet_mode=?, google_sheet_url=?, google_sheet_height=?, preset_id=?, sheet_json=?, updated_at=?
        WHERE board_id=? AND id=?')
        ->execute([
            $sheetMode, $googleUrl, $googleHeight, $presetId,
            $sheetJson !== '' ? $sheetJson : null, $now, $boardId, $id,
        ]);
    ok(['id' => $id, 'updated_at' => $now]);
}

// 얼굴 범위 [가로 중심%, 세로 중심%, 그림 폭 대비 크기%]
function character_face($val): ?array
{
    if (!is_array($val) || count($val) !== 3) { return null; }
    $out = [];
    foreach (array_values($val) as $i => $n) {
        if (!is_int($n) && !is_float($n)) { return null; }
        $out[] = round(max($i === 2 ? 5 : 0, min(100, (float) $n)), 1);
    }
    return $out;
}

function character_portrait_clean($val): array
{
    $items = is_array($val) && is_array($val['items'] ?? null) ? array_values($val['items']) : [];
    if (count($items) > CHAR_PORTRAIT_MAX) { fail('포트레이트 이미지는 ' . CHAR_PORTRAIT_MAX . '장까지 넣을 수 있어요.'); }
    $out = [];
    foreach ($items as $item) {
        if (!is_array($item)) { fail('포트레이트 형식이 올바르지 않아요.'); }
        $img = character_image($item['img'] ?? '', '포트레이트');
        if ($img === '') { continue; }
        $one = ['img' => $img, 'label' => character_clean($item['label'] ?? '', 40, '표정 설명')];
        $face = character_face($item['face'] ?? null);
        if ($face !== null) { $one['face'] = $face; }
        $out[] = $one;
    }
    return ['face' => character_face($val['face'] ?? null) ?? [50, 18, 30], 'items' => $out];
}

function route_character_tabs_save(): void
{
    require_admin();
    $board = character_board();
    $boardId = (int) $board['id'];
    $in = json_body(256 * 1024);
    $id = (int) ($in['id'] ?? 0);
    if ($id < 1) { fail('캐릭터를 찾을 수 없어요.', 404); }
    character_row($boardId, $id);

    $raw = is_array($in['tabs'] ?? null) ? $in['tabs'] : [];
    $on = is_array($raw['on'] ?? null) ? $raw['on'] : [];
    $tabs = ['on' => array_values(array_intersect(CHAR_EXTRA_TABS, array_filter($on, 'is_string')))];
    if (is_array($raw['show'] ?? null)) {   // 보이는 탭을 순서대로. 맨 앞 탭이 처음 열려요
        $tabs['show'] = array_values(array_unique(array_intersect(array_filter($raw['show'], 'is_string'), CHAR_TABS)));
        if (!$tabs['show']) { fail('탭을 하나 이상 켜 주세요.'); }
    }
    if (isset($raw['portrait'])) { $tabs['portrait'] = character_portrait_clean($raw['portrait']); }
    if (isset($raw['trpg'])) {
        $alias = is_array($raw['trpg']) ? ($raw['trpg']['alias'] ?? '') : '';
        $tabs['trpg'] = ['alias' => character_clean($alias, 1000, '연결 이름')];
    }

    $json = (string) json_encode($tabs, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (strlen($json) > 60000) { fail('탭 내용이 너무 길어요. 이미지 수나 주소 길이를 줄여 주세요.'); }   // MariaDB TEXT 한도(64KB) 안쪽
    db()->prepare('UPDATE character_entries SET extra_tabs = ?, updated_at = ? WHERE board_id = ? AND id = ?')
        ->execute([$json, date('Y-m-d H:i:s'), $boardId, $id]);
    ok(['tabs' => $tabs]);
}

// TRPG 게시판의 PC 칸과 맞춰 볼 이름. 페어 게시판과 같은 규칙: 연결 이름을 적었으면 그것만, 없으면 이름과 원어 표기
function character_trpg_names(array $row): array
{
    $tabs = json_decode((string) ($row['extra_tabs'] ?? ''), true);
    $clean = static fn(array $list): array => array_values(array_unique(array_filter(array_map('trim', $list), 'strlen')));
    $own = $clean(preg_split('/[,，\n]/u', (string) ($tabs['trpg']['alias'] ?? '')) ?: []);
    return $own ?: $clean([(string) $row['name'], (string) ($row['name_orig'] ?? '')]);
}

// 이 캐릭터가 PC로 참가한 세션. 모든 TRPG 게시판에서 찾되, 지금 보는 사람이 열람할 수 있는 게시판만 봐요.
function route_character_trpg_logs(): void
{
    $board = character_board();
    $id = (int) ($_GET['id'] ?? 0);
    if ($id < 1) { fail('캐릭터를 찾을 수 없어요.', 404); }
    $row = character_row((int) $board['id'], $id);
    if (!is_admin() && !in_array('trpg', character_visible_tabs($row), true)) { fail('TRPG 로그를 찾을 수 없어요.', 404); }
    $names = character_trpg_names($row);

    $readable = function_exists('board_read_filter_sql') ? board_read_filter_sql('b') : '';
    $rows = db()->query("SELECT p.id, p.title, p.rule, p.date_start, p.pcs, p.synopsis, p.thumb, p.spoiler, p.spoiler_syn, p.spoiler_thumb, p.pw_hash, b.slug
        FROM posts p JOIN boards b ON b.id = p.board_id AND b.enabled = 1 AND b.skin = 'trpg'
        WHERE p.pcs <> ''{$readable}");
    // 스포일러는 TRPG 게시판의 체크대로 글자를 가려서 보내요. 비밀번호 글은 제목만 보이고 본문은 원래 게시판에서 열어요.
    $mask = static fn($text, $hide): string => $hide ? (string) preg_replace('/\S/u', '■', (string) $text) : (string) $text;
    $logs = [];
    foreach ($rows as $r) {
        if (!array_intersect(array_map('trim', explode("\n", (string) $r['pcs'])), $names)) { continue; }
        $logs[] = [
            'id' => (int) $r['id'],
            'title' => $mask($r['title'], !empty($r['spoiler'])),
            'spoiler' => !empty($r['spoiler']),
            'synopsis' => $mask($r['synopsis'], !empty($r['spoiler_syn'])),
            'spoiler_syn' => !empty($r['spoiler_syn']),
            'thumb' => (string) $r['thumb'],
            'spoiler_thumb' => !empty($r['spoiler_thumb']),
            'rule' => (string) $r['rule'],
            'date' => (string) $r['date_start'],
            'has_password' => (string) $r['pw_hash'] !== '',
            'url' => '?board=' . rawurlencode((string) $r['slug']) . '#/post/' . (int) $r['id'],
        ];
    }
    // 오래된 세션부터, 날짜가 없는 글은 맨 뒤
    usort($logs, static fn($a, $b) => [$a['date'] === '', $a['date'], $a['id']] <=> [$b['date'] === '', $b['date'], $b['id']]);
    ok(['names' => $names, 'logs' => $logs]);
}

// 앞에 고정할 캐릭터를 순서대로 받아 1번부터 매겨요. 목록에 없는 캐릭터는 0(자동: 최근 등록순)으로 돌아가요.
function route_character_order_save(): void
{
    require_admin();
    $board = character_board();
    $boardId = (int) $board['id'];
    $raw = json_body(65536)['ids'] ?? null;
    if (!is_array($raw)) { fail('순서 목록이 올바르지 않아요.'); }
    $ids = array_values(array_unique(array_filter(array_map(static fn($v) => is_numeric($v) ? (int) $v : 0, $raw), static fn($v) => $v > 0)));

    $pdo = db();
    $st = $pdo->prepare('SELECT id FROM character_entries WHERE board_id = ?');
    $st->execute([$boardId]);
    $known = array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN));
    if (array_diff($ids, $known)) { fail('캐릭터를 찾을 수 없어요. 새로고침한 뒤 다시 시도해 주세요.', 404); }

    $pdo->beginTransaction();
    try {
        $pdo->prepare('UPDATE character_entries SET sort_order = 0 WHERE board_id = ?')->execute([$boardId]);
        $up = $pdo->prepare('UPDATE character_entries SET sort_order = ? WHERE board_id = ? AND id = ?');
        foreach ($ids as $i => $id) { $up->execute([$i + 1, $boardId, $id]); }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
    ok(['ids' => $ids]);
}

function route_character_delete(): void
{
    require_admin();
    $board = character_board();
    $id = (int) (json_body(1024)['id'] ?? 0);
    $st = db()->prepare('DELETE FROM character_entries WHERE board_id = ? AND id = ?');
    $st->execute([(int) $board['id'], $id]);
    if (!$st->rowCount()) { fail('캐릭터를 찾을 수 없어요.', 404); }
    ok();
}

function route_character_presets(): void
{
    $board = character_board();
    $full = ($_GET['full'] ?? '') === '1';
    if ($full && !is_admin()) { fail('로그인이 필요해요.', 401); }   // 양식 내용은 편집 화면에서만 써요
    $cols = $full
        ? 'id, name, rule, description, template_json, created_at, updated_at'
        : 'id, name, rule, description, created_at, updated_at';
    $st = db()->prepare("SELECT {$cols} FROM character_presets WHERE board_id = ? ORDER BY rule, name, id");
    $st->execute([(int) $board['id']]);
    $stUsed = db()->prepare('SELECT preset_id, COUNT(*) AS cnt FROM character_entries WHERE board_id = ? AND sheet_json LIKE ? GROUP BY preset_id');
    $stUsed->execute([(int) $board['id'], CHAR_VALUES_LIKE]);
    $used = [];
    foreach ($stUsed->fetchAll() as $u) { $used[(int) $u['preset_id']] = (int) $u['cnt']; }
    $out = [];
    foreach ($st->fetchAll() as $row) {
        $item = [
            'used' => $used[(int) $row['id']] ?? 0,
            'id' => (int) $row['id'],
            'name' => (string) $row['name'],
            'rule' => (string) $row['rule'],
            'description' => (string) $row['description'],
            'created_at' => (string) $row['created_at'],
            'updated_at' => (string) $row['updated_at'],
        ];
        if ($full) {
            $tpl = json_decode(character_inflate($row['template_json'] ?? ''), true);
            $item['template'] = is_array($tpl) ? $tpl : null;
        }
        $out[] = $item;
    }
    ok($out);
}

function route_character_preset(): void
{
    if (!is_admin()) { fail('로그인이 필요해요.', 401); }
    $board = character_board();
    $id = (int) ($_GET['id'] ?? 0);
    if ($id < 1) { fail('양식 프리셋을 찾을 수 없어요.', 404); }
    $row = character_preset_row((int) $board['id'], $id);
    $tpl = json_decode(character_inflate($row['template_json'] ?? ''), true);
    ok([
        'id' => (int) $row['id'],
        'name' => (string) $row['name'],
        'rule' => (string) $row['rule'],
        'description' => (string) $row['description'],
        'template' => is_array($tpl) ? $tpl : null,
        'created_at' => (string) $row['created_at'],
        'updated_at' => (string) $row['updated_at'],
    ]);
}

function route_character_preset_save(): void
{
    require_admin();
    $board = character_board();
    $pdo = db();
    $boardId = (int) $board['id'];
    $in = json_body(2 * CHAR_SHEET_MAX + 64 * 1024);

    $id = (int) ($in['id'] ?? 0);
    $name = character_clean($in['name'] ?? '', 120, '프리셋 이름');
    if ($name === '') { fail('프리셋 이름을 입력해 주세요.'); }
    $rule = trim((string) preg_replace('/\s+/u', ' ', character_clean($in['rule'] ?? '', 80, '룰')));
    $desc = character_clean($in['description'] ?? '', 300, '설명');
    $tplRaw = array_key_exists('template', $in) ? $in['template'] : ($in['template_json'] ?? null);
    $tplJson = character_validate_sheet_json($tplRaw, true);

    if ($rule !== '') {
        character_rule_ensure($pdo, $boardId, $rule);
    }

    $now = date('Y-m-d H:i:s');
    if ($id > 0) {
        $old = character_preset_row($boardId, $id);
        $pdo->beginTransaction();
        try {
            character_keep_inherited($pdo, $boardId, $id, character_inflate($old['template_json']), $tplJson);
            $pdo->prepare('UPDATE character_presets SET name=?, rule=?, description=?, template_json=?, updated_at=? WHERE board_id=? AND id=?')
                ->execute([$name, $rule, $desc, character_deflate($tplJson), $now, $boardId, $id]);
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
        ok(['id' => $id, 'name' => $name, 'updated_at' => $now]);
    }
    $pdo->prepare('INSERT INTO character_presets (board_id, name, rule, description, template_json, created_at, updated_at) VALUES (?,?,?,?,?,?,?)')
        ->execute([$boardId, $name, $rule, $desc, character_deflate($tplJson), $now, $now]);
    ok(['id' => (int) $pdo->lastInsertId(), 'name' => $name, 'updated_at' => $now]);
}

function route_character_preset_delete(): void
{
    require_admin();
    $board = character_board();
    $pdo = db();
    $boardId = (int) $board['id'];
    $id = (int) (json_body(1024)['id'] ?? 0);
    $stUsed = $pdo->prepare('SELECT COUNT(*) FROM character_entries WHERE board_id = ? AND preset_id = ? AND sheet_json LIKE ?');
    $stUsed->execute([$boardId, $id, CHAR_VALUES_LIKE]);
    $used = (int) $stUsed->fetchColumn();
    if ($used > 0) { fail("캐릭터 {$used}명이 이 양식을 쓰고 있어서 삭제할 수 없어요.", 409); }
    $st = $pdo->prepare('DELETE FROM character_presets WHERE board_id = ? AND id = ?');
    $st->execute([$boardId, $id]);
    if (!$st->rowCount()) { fail('양식 프리셋을 찾을 수 없어요.', 404); }
    $pdo->prepare('UPDATE character_entries SET preset_id = 0 WHERE board_id = ? AND preset_id = ?')->execute([$boardId, $id]);
    ok();
}

function character_allowed_google_host(string $url): bool
{
    $host = strtolower((string) parse_url($url, PHP_URL_HOST));
    $scheme = strtolower((string) parse_url($url, PHP_URL_SCHEME));
    if ($scheme !== 'https' || $host === '') { return false; }
    if ($host === 'docs.google.com') { return true; }
    if (substr($host, -18) === '.googleusercontent.com') { return true; }
    if (substr($host, -11) === '.google.com') { return true; }
    return false;
}

function route_character_google_fetch(): void
{
    require_admin();
    character_board();
    $in = json_body(4096);
    $url = character_google_url($in['url'] ?? '');
    if ($url === '') { fail('구글 시트 주소를 입력해 주세요.'); }

    if (!preg_match('#^https://docs\.google\.com/spreadsheets/d/([A-Za-z0-9_-]{10,120})(?:/|$|\?)#', $url, $m)) {
        fail('웹에 게시된 URL 대신 일반 구글 시트 주소(docs.google.com/spreadsheets/d/...)를 입력하거나, 구글 시트에서 .xlsx로 내보내기해 업로드해 주세요.');
    }
    $sheetId = $m[1];
    $gid = '';
    if (preg_match('/[#?&]gid=(\d+)/', $url, $gm)) {
        $gid = $gm[1];
    }

    if (!function_exists('curl_init')) {
        fail('서버에 PHP cURL 확장이 없어 직접 가져올 수 없어요. 구글 시트에서 [파일 → 다운로드 → Microsoft Excel(.xlsx)]로 받아 업로드해 주세요.', 503);
    }

    $currentUrl = 'https://docs.google.com/spreadsheets/d/' . $sheetId . '/export?format=xlsx' . ($gid !== '' ? '&gid=' . $gid : '');
    $body = '';
    $status = 0;
    for ($hop = 0; $hop < 5; $hop++) {
        if (!character_allowed_google_host($currentUrl)) {
            fail('허용되지 않은 리다이렉트 주소예요. 구글 시트를 직접 .xlsx로 내려받아 업로드해 주세요.', 502);
        }
        $ch = curl_init($currentUrl);
        $headers = [];
        $buf = '';
        $overflow = false;
        curl_setopt_array($ch, [
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_RETURNTRANSFER => false,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_USERAGENT => 'WAKKU-HOME-CharacterSkin/1.0',
            CURLOPT_HEADERFUNCTION => static function ($curl, string $line) use (&$headers): int {
                $parts = explode(':', $line, 2);
                if (count($parts) === 2) {
                    $headers[strtolower(trim($parts[0]))] = trim($parts[1]);
                }
                return strlen($line);
            },
            CURLOPT_WRITEFUNCTION => static function ($curl, string $chunk) use (&$buf, &$overflow): int {
                if (strlen($buf) + strlen($chunk) > CHAR_GOOGLE_FETCH_MAX) {
                    $overflow = true;
                    return 0;
                }
                $buf .= $chunk;
                return strlen($chunk);
            },
        ]);
        $okCurl = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($overflow) {
            fail('시트 파일이 너무 커요. (최대 6MB)', 413);
        }
        if ($status >= 300 && $status < 400 && !empty($headers['location'])) {
            $next = $headers['location'];
            if (strpos($next, '//') === 0) { $next = 'https:' . $next; }
            $currentUrl = $next;
            continue;
        }
        if ($okCurl === false) {
            fail('구글 시트에 연결하지 못했어요. 잠시 후 다시 시도하거나 .xlsx로 업로드해 주세요.', 502);
        }
        $body = $buf;
        break;
    }

    if ($status !== 200 || $body === '') {
        fail('구글 시트를 불러오지 못했어요. 공유 설정이 "링크가 있는 모든 사용자(뷰어)"인지 확인하거나, .xlsx로 내려받아 업로드해 주세요.', 502);
    }
    if (substr($body, 0, 2) !== 'PK') {
        fail('비공개 시트이거나 로그인 페이지가 반환됐어요. 공유 설정을 공개로 바꾸거나, 구글 시트에서 .xlsx로 다운로드해 업로드해 주세요.', 422);
    }

    ok([
        'filename' => 'google-sheet-' . substr($sheetId, 0, 8) . '.xlsx',
        'mime' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'data_b64' => base64_encode($body),
    ]);
}

return [
    'list' => [false, 'route_character_list'],
    'entry' => [false, 'route_character_entry'],
    'save' => [true, 'route_character_save'],
    'sheet_save' => [true, 'route_character_sheet_save'],
    'tabs_save' => [true, 'route_character_tabs_save'],
    'profile_save' => [true, 'route_character_profile_save'],
    'profile_forms' => [false, 'route_character_profile_forms'],
    'profile_form_save' => [true, 'route_character_profile_form_save'],
    'profile_form_delete' => [true, 'route_character_profile_form_delete'],
    'trpg_logs' => [false, 'route_character_trpg_logs'],
    'delete' => [true, 'route_character_delete'],
    'order_save' => [true, 'route_character_order_save'],
    'rules' => [false, 'route_character_rules'],
    'rule_save' => [true, 'route_character_rule_save'],
    'rule_delete' => [true, 'route_character_rule_delete'],
    'settings_save' => [true, 'route_character_settings_save'],
    'presets' => [false, 'route_character_presets'],
    'preset' => [false, 'route_character_preset'],
    'preset_save' => [true, 'route_character_preset_save'],
    'preset_delete' => [true, 'route_character_preset_delete'],
    'google_fetch' => [true, 'route_character_google_fetch'],
];
