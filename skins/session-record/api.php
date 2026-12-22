<?php
// 세션 기록 보드 스킨 API: 세션 이력·다회차 플레이 타임·캘린더 연동·공수표 목록. PHP 7.4 / SQLite / MariaDB 호환.
declare(strict_types=1);

if (!defined('NH_SKIN_API')) { http_response_code(404); exit; }

const SR_MODES = ['trpg', 'general'];
const SR_STATUSES = ['planned', 'playing', 'done', 'dropped'];
const SR_ROLES = ['', 'pl', 'gm', 'both'];
const SR_PROMISE_ROLES = ['undecided', 'pl', 'gm', 'both'];
const SR_PROMISE_STATUSES = ['waiting', 'cleared'];
const SR_COL_TYPES = ['text', 'chip', 'multi_chip', 'date', 'number', 'url', 'checkbox'];
const SR_DASH_STYLES = ['editorial', 'swiss', 'specimen', 'marquee', 'arcade'];
const SR_RECEIPT_OPS = ['sum', 'count', 'count_by'];
const SR_RECEIPT_SUMMARY_KEYS = ['total', 'done', 'time', 'promises', 'rounds', 'playing'];
const SR_RECEIPT_SUMMARY_SCOPES = ['rule', 'all'];

function session_record_sanitize_dash_style($raw): string
{
    $v = trim((string) $raw);
    return in_array($v, SR_DASH_STYLES, true) ? $v : 'editorial';
}

function session_record_mask_span(string $raw, int $minPad = 1, int $maxPad = 3, int $maxTotal = 9): string
{
    $chars = preg_split('//u', trim($raw), -1, PREG_SPLIT_NO_EMPTY);
    $len = is_array($chars) ? count($chars) : mb_strlen(trim($raw), 'UTF-8');
    if ($len < 1) {
        $len = 1;
    }
    $hash = abs(crc32($raw));
    $range = max(1, $maxPad - $minPad + 1);
    $pre = $minPad + ($hash % $range);
    $post = $minPad + ((int) ($hash / 7) % $range);
    $total = min($maxTotal, $pre + $len + $post);
    return str_repeat('■', max(1, $total));
}

function session_record_mask_title(string $title): string
{
    if (preg_match('/\[[^\[\]]+\]/u', $title)) {
        $masked = preg_replace_callback('/\[([^\[\]]+)\]/u', static function ($m) {
            return session_record_mask_span((string) $m[1], 1, 3, 9);
        }, $title);
        return is_string($masked) ? $masked : session_record_mask_span($title, 1, 2, 9);
    }
    return session_record_mask_span($title, 1, 2, 9);
}

function session_record_display_title(string $title): string
{
    $stripped = preg_replace('/\[([^\[\]]+)\]/u', '$1', $title);
    return is_string($stripped) ? $stripped : $title;
}

function session_record_sanitize_widgets($raw): array
{
    if (!is_array($raw)) {
        return [];
    }
    $out = [];
    $seen = [];
    foreach ($raw as $item) {
        if (!is_array($item)) {
            continue;
        }
        $id = trim((string) ($item['id'] ?? ''));
        if ($id === '' || isset($seen[$id])) {
            $id = 'w_' . (count($out) + 1);
        }
        $seen[$id] = true;
        $label = mb_substr(trim((string) ($item['label'] ?? '')), 0, 40, 'UTF-8');
        if ($label === '') {
            continue;
        }
        $metric = ($item['metric'] ?? 'count') === 'duration' ? 'duration' : 'count';
        $condsRaw = is_array($item['conditions'] ?? null) ? $item['conditions'] : [];
        $conds = [];
        foreach ($condsRaw as $c) {
            if (!is_array($c)) {
                continue;
            }
            $field = trim((string) ($c['field'] ?? ''));
            $op = trim((string) ($c['op'] ?? 'eq'));
            if (!in_array($op, ['eq', 'neq', 'has', 'empty', 'not_empty'], true)) {
                $op = 'eq';
            }
            $val = trim((string) ($c['value'] ?? ''));
            if ($field === '') {
                continue;
            }
            if (!in_array($op, ['empty', 'not_empty'], true) && $val === '') {
                continue;
            }
            $conds[] = [
                'field' => mb_substr($field, 0, 60, 'UTF-8'),
                'op' => $op,
                'value' => mb_substr($val, 0, 120, 'UTF-8'),
            ];
            if (count($conds) >= 8) {
                break;
            }
        }
        $out[] = [
            'id' => mb_substr($id, 0, 40, 'UTF-8'),
            'label' => $label,
            'metric' => $metric,
            'conditions' => $conds,
        ];
        if (count($out) >= 24) {
            break;
        }
    }
    return $out;
}

function session_record_sanitize_ymd($raw): string
{
    $v = trim((string) $raw);
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) {
        return '';
    }
    $parts = array_map('intval', explode('-', $v));
    return checkdate($parts[1], $parts[2], $parts[0]) ? $v : '';
}

function session_record_sanitize_receipt_items($raw): array
{
    if (!is_array($raw)) {
        return [];
    }
    $out = [];
    $seen = [];
    foreach ($raw as $item) {
        if (!is_array($item)) {
            continue;
        }
        $field = trim((string) ($item['field'] ?? ''));
        if ($field === '' || $field === '__manual__') {
            continue;
        }
        $op = trim((string) ($item['op'] ?? 'count'));
        if (!in_array($op, SR_RECEIPT_OPS, true)) {
            $op = 'count';
        }
        $label = mb_substr(trim((string) ($item['label'] ?? '')), 0, 40, 'UTF-8');
        $rawOffset = $item['offset'] ?? null;
        $offset = 0;
        if (is_numeric($rawOffset)) {
            $numOffset = round((float) $rawOffset, 4);
            if ($numOffset < -1000000000.0) { $numOffset = -1000000000.0; }
            if ($numOffset > 1000000000.0) { $numOffset = 1000000000.0; }
            $offset = ($numOffset == 0.0) ? 0 : $numOffset;
        }
        $adjsRaw = is_array($item['adjustments'] ?? null) ? $item['adjustments'] : [];
        $adjMap = [];
        foreach ($adjsRaw as $a) {
            if (!is_array($a)) {
                continue;
            }
            $aKey = mb_substr(trim((string) ($a['key'] ?? '')), 0, 60, 'UTF-8');
            $aDelta = (int) ($a['delta'] ?? 0);
            if ($aDelta < -1000000) { $aDelta = -1000000; }
            if ($aDelta > 1000000) { $aDelta = 1000000; }
            if ($aKey === '' || $aDelta === 0) {
                continue;
            }
            $adjMap[$aKey] = ($adjMap[$aKey] ?? 0) + $aDelta;
            if (count($adjMap) >= 24 && !isset($adjMap[$aKey])) {
                break;
            }
        }
        $adjustments = [];
        foreach ($adjMap as $aKey => $aDelta) {
            if ($aDelta === 0) {
                continue;
            }
            $adjustments[] = ['key' => (string) $aKey, 'delta' => $aDelta];
            if (count($adjustments) >= 24) {
                break;
            }
        }
        $condsRaw = is_array($item['conditions'] ?? null) ? $item['conditions'] : [];
        $conds = [];
        foreach ($condsRaw as $c) {
            if (!is_array($c)) {
                continue;
            }
            $cField = trim((string) ($c['field'] ?? ''));
            $cOp = trim((string) ($c['op'] ?? 'eq'));
            if (!in_array($cOp, ['eq', 'neq', 'has', 'empty', 'not_empty'], true)) {
                $cOp = 'eq';
            }
            $cVal = trim((string) ($c['value'] ?? ''));
            if ($cField === '') {
                continue;
            }
            if (!in_array($cOp, ['empty', 'not_empty'], true) && $cVal === '') {
                continue;
            }
            $conds[] = [
                'field' => mb_substr($cField, 0, 60, 'UTF-8'),
                'op' => $cOp,
                'value' => mb_substr($cVal, 0, 120, 'UTF-8'),
            ];
            if (count($conds) >= 8) {
                break;
            }
        }
        $id = trim((string) ($item['id'] ?? ''));
        if ($id === '' || isset($seen[$id])) {
            $id = 'r_' . (count($out) + 1);
        }
        $seen[$id] = true;
        $out[] = [
            'id' => mb_substr($id, 0, 40, 'UTF-8'),
            'field' => mb_substr($field, 0, 60, 'UTF-8'),
            'op' => $op,
            'label' => $label,
            'unit' => mb_substr(trim((string) ($item['unit'] ?? '')), 0, 16, 'UTF-8'),
            'offset' => $offset,
            'adjustments' => $adjustments,
            'conditions' => $conds,
        ];
        if (count($out) >= 24) {
            break;
        }
    }
    return $out;
}

function session_record_sanitize_info_fields($raw): array
{
    if (!is_array($raw)) {
        return [];
    }
    $out = [];
    $seen = [];
    foreach ($raw as $v) {
        if (!is_scalar($v)) {
            continue;
        }
        $id = mb_substr(trim((string) $v), 0, 60, 'UTF-8');
        if ($id === '' || $id === '__manual__' || isset($seen[$id])) {
            continue;
        }
        $seen[$id] = true;
        $out[] = $id;
        if (count($out) >= 8) {
            break;
        }
    }
    return $out;
}

function session_record_sanitize_summary_fields($raw): array
{
    if (!is_array($raw)) {
        return [];
    }
    $out = [];
    $seen = [];
    foreach ($raw as $v) {
        if (!is_scalar($v)) {
            continue;
        }
        $k = trim((string) $v);
        $isWidget = strpos($k, 'w:') === 0 && mb_strlen($k, 'UTF-8') > 2 && mb_strlen($k, 'UTF-8') <= 44;
        if ((!in_array($k, SR_RECEIPT_SUMMARY_KEYS, true) && !$isWidget) || isset($seen[$k])) {
            continue;
        }
        $seen[$k] = true;
        $out[] = $k;
        if (count($out) >= 24) {
            break;
        }
    }
    return $out;
}

function session_record_sanitize_receipt_config($raw): array
{
    $out = [
        'default_rule' => '',
        'date_from' => '',
        'date_to' => '',
        'title' => '',
        'show_entries' => true,
        'entry_info_fields' => null,
        'summary_fields' => null,
        'summary_scope' => 'rule',
        'items' => [],
        'presets' => [],
    ];
    if (!is_array($raw)) {
        return $out;
    }
    $dateFrom = session_record_sanitize_ymd($raw['date_from'] ?? '');
    $dateTo = session_record_sanitize_ymd($raw['date_to'] ?? '');
    if ($dateFrom !== '' && $dateTo !== '' && $dateFrom > $dateTo) {
        $tmp = $dateFrom;
        $dateFrom = $dateTo;
        $dateTo = $tmp;
    }
    $out['default_rule'] = mb_substr(trim((string) ($raw['default_rule'] ?? '')), 0, 80, 'UTF-8');
    $out['date_from'] = $dateFrom;
    $out['date_to'] = $dateTo;
    $out['title'] = mb_substr(trim((string) ($raw['title'] ?? '')), 0, 60, 'UTF-8');
    $out['show_entries'] = !array_key_exists('show_entries', $raw) || !empty($raw['show_entries']);
    $out['entry_info_fields'] = (array_key_exists('entry_info_fields', $raw) && is_array($raw['entry_info_fields']))
        ? session_record_sanitize_info_fields($raw['entry_info_fields'])
        : null;
    $out['summary_fields'] = (array_key_exists('summary_fields', $raw) && is_array($raw['summary_fields']))
        ? session_record_sanitize_summary_fields($raw['summary_fields'])
        : null;
    $sumScope = trim((string) ($raw['summary_scope'] ?? 'rule'));
    $out['summary_scope'] = in_array($sumScope, SR_RECEIPT_SUMMARY_SCOPES, true) ? $sumScope : 'rule';
    $out['items'] = session_record_sanitize_receipt_items($raw['items'] ?? []);

    $presetsRaw = is_array($raw['presets'] ?? null) ? $raw['presets'] : [];
    $presets = [];
    $seenIds = [];
    foreach ($presetsRaw as $p) {
        if (!is_array($p)) {
            continue;
        }
        $name = mb_substr(trim((string) ($p['name'] ?? '')), 0, 40, 'UTF-8');
        if ($name === '') {
            continue;
        }
        $id = trim((string) ($p['id'] ?? ''));
        if ($id === '' || isset($seenIds[$id])) {
            $id = 'rp_' . (count($presets) + 1);
        }
        $seenIds[$id] = true;
        $pFrom = session_record_sanitize_ymd($p['date_from'] ?? '');
        $pTo = session_record_sanitize_ymd($p['date_to'] ?? '');
        if ($pFrom !== '' && $pTo !== '' && $pFrom > $pTo) {
            $tmp = $pFrom;
            $pFrom = $pTo;
            $pTo = $tmp;
        }
        $pSumScope = trim((string) ($p['summary_scope'] ?? 'rule'));
        $presets[] = [
            'id' => mb_substr($id, 0, 40, 'UTF-8'),
            'name' => $name,
            'rule' => mb_substr(trim((string) ($p['rule'] ?? '')), 0, 80, 'UTF-8'),
            'date_from' => $pFrom,
            'date_to' => $pTo,
            'title' => mb_substr(trim((string) ($p['title'] ?? '')), 0, 60, 'UTF-8'),
            'show_entries' => !array_key_exists('show_entries', $p) || !empty($p['show_entries']),
            'entry_info_fields' => (array_key_exists('entry_info_fields', $p) && is_array($p['entry_info_fields']))
                ? session_record_sanitize_info_fields($p['entry_info_fields'])
                : null,
            'summary_fields' => (array_key_exists('summary_fields', $p) && is_array($p['summary_fields']))
                ? session_record_sanitize_summary_fields($p['summary_fields'])
                : null,
            'summary_scope' => in_array($pSumScope, SR_RECEIPT_SUMMARY_SCOPES, true) ? $pSumScope : 'rule',
            'items' => session_record_sanitize_receipt_items($p['items'] ?? []),
        ];
        if (count($presets) >= 12) {
            break;
        }
    }
    $out['presets'] = $presets;
    return $out;
}

function session_record_sanitize_chip_colors($raw): array
{
    if (!is_array($raw)) {
        return [];
    }
    $out = [];
    foreach ($raw as $k => $color) {
        $key = trim((string) $k);
        $val = strtoupper(trim((string) $color));
        if ($key === '' || mb_strlen($key, 'UTF-8') > 120) {
            continue;
        }
        if (preg_match('/^#[0-9A-F]{6}$/', $val)) {
            $out[$key] = $val;
        }
        if (count($out) >= 200) {
            break;
        }
    }
    return $out;
}

function session_record_ensure_tables(PDO $pdo): void
{
    static $ready = false;
    if ($ready) { return; }
    $sqlite = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite';
    $needEntries = false;
    $needPromises = false;
    foreach (['session_record_entries' => &$needEntries, 'session_record_promises' => &$needPromises] as $tbl => &$flag) {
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

    // 예전 버전 표에 사용자 열 값(custom_json)이 없으면 추가한다.
    $addCustomCol = static function (string $tbl, string $col = 'custom_json', string $def = 'TEXT NULL') use ($pdo, $sqlite): void {
        try {
            $pdo->query("SELECT {$col} FROM {$tbl} WHERE 1 = 0");
        } catch (PDOException $e) {
            $missingCol = $sqlite
                ? strpos($e->getMessage(), 'no such column') !== false
                : (string) $e->getCode() === '42S22';
            if (!$missingCol) { throw $e; }
            $pdo->exec("ALTER TABLE {$tbl} ADD COLUMN {$col} {$def}");
        }
    };

    if (!$needEntries && !$needPromises) {
        $addCustomCol('session_record_entries');
        $addCustomCol('session_record_promises');
        $addCustomCol('session_record_promises', 'sort_order', 'INT NOT NULL DEFAULT 0');
        $ready = true;
        return;
    }

    $pk = $sqlite ? 'INTEGER PRIMARY KEY AUTOINCREMENT' : 'INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY';
    $ref = $sqlite ? 'INTEGER' : 'INT UNSIGNED';
    $tail = $sqlite ? '' : ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

    if ($needEntries) {
        $pdo->exec("CREATE TABLE IF NOT EXISTS session_record_entries (
            id $pk,
            board_id $ref NOT NULL,
            title VARCHAR(200) NOT NULL,
            rule VARCHAR(80) NOT NULL DEFAULT '',
            status VARCHAR(16) NOT NULL DEFAULT 'done',
            role VARCHAR(16) NOT NULL DEFAULT '',
            dates_json TEXT NULL,
            first_date VARCHAR(10) NOT NULL DEFAULT '',
            last_date VARCHAR(10) NOT NULL DEFAULT '',
            total_minutes INT NOT NULL DEFAULT 0,
            manual_minutes INT NOT NULL DEFAULT 0,
            members VARCHAR(300) NOT NULL DEFAULT '',
            pcs VARCHAR(300) NOT NULL DEFAULT '',
            tool VARCHAR(80) NOT NULL DEFAULT '',
            scenario_url VARCHAR(2048) NOT NULL DEFAULT '',
            trpg_board_slug VARCHAR(40) NOT NULL DEFAULT '',
            trpg_post_id INT NOT NULL DEFAULT 0,
            note TEXT NULL,
            spoiler INT NOT NULL DEFAULT 0,
            color VARCHAR(7) NOT NULL DEFAULT '#BFD7FF',
            cal_sync INT NOT NULL DEFAULT 0,
            cal_board_id INT NOT NULL DEFAULT 0,
            promise_id INT NOT NULL DEFAULT 0,
            custom_json TEXT NULL,
            created_at VARCHAR(19) NOT NULL,
            updated_at VARCHAR(19) NOT NULL,
            FOREIGN KEY (board_id) REFERENCES boards(id)
        )$tail");
        db_index($pdo, $sqlite, 'sr_entries_board_date', 'session_record_entries', 'board_id, last_date, id');
    } else {
        $addCustomCol('session_record_entries');
    }

    if ($needPromises) {
        $pdo->exec("CREATE TABLE IF NOT EXISTS session_record_promises (
            id $pk,
            board_id $ref NOT NULL,
            title VARCHAR(200) NOT NULL,
            rule VARCHAR(80) NOT NULL DEFAULT '',
            partner VARCHAR(200) NOT NULL DEFAULT '',
            role VARCHAR(16) NOT NULL DEFAULT 'undecided',
            scenario_url VARCHAR(2048) NOT NULL DEFAULT '',
            promised_at VARCHAR(10) NOT NULL DEFAULT '',
            note TEXT NULL,
            status VARCHAR(16) NOT NULL DEFAULT 'waiting',
            linked_entry_id INT NOT NULL DEFAULT 0,
            custom_json TEXT NULL,
            sort_order INT NOT NULL DEFAULT 0,
            created_at VARCHAR(19) NOT NULL,
            updated_at VARCHAR(19) NOT NULL,
            FOREIGN KEY (board_id) REFERENCES boards(id)
        )$tail");
        db_index($pdo, $sqlite, 'sr_promises_board_status', 'session_record_promises', 'board_id, status, id');
    } else {
        $addCustomCol('session_record_promises');
        $addCustomCol('session_record_promises', 'sort_order', 'INT NOT NULL DEFAULT 0');
    }

    $ready = true;
}

function session_record_board(): array
{
    $board = instance('board');
    if ($board['skin'] !== 'session-record') { fail('세션 기록 게시판을 찾을 수 없어요.', 404); }
    session_record_ensure_tables(db());
    return $board;
}

function session_record_default_dashboard(): array
{
    return ['total' => true, 'done' => true, 'time' => true, 'promises' => true];
}

function session_record_sanitize_columns($raw): array
{
    if (!is_array($raw)) { return []; }
    $out = [];
    $seenIds = [];
    foreach ($raw as $item) {
        if (count($out) >= 25) { break; }
        if (!is_array($item)) { continue; }
        $name = session_record_clean($item['name'] ?? '', 40, '열 이름');
        if ($name === '') { continue; }
        $type = (string) ($item['type'] ?? 'text');
        if (!in_array($type, SR_COL_TYPES, true)) { $type = 'text'; }
        $id = trim((string) ($item['id'] ?? ''));
        if (!preg_match('/^[a-z][a-z0-9_]{1,31}$/', $id) || isset($seenIds[$id])) {
            do {
                $id = 'c_' . bin2hex(random_bytes(4));
            } while (isset($seenIds[$id]));
        }
        $seenIds[$id] = true;
        $options = [];
        if ($type === 'chip' || $type === 'multi_chip') {
            $rawOpts = $item['options'] ?? [];
            if (is_string($rawOpts)) {
                $rawOpts = explode(',', $rawOpts);
            }
            if (is_array($rawOpts)) {
                $seenOpt = [];
                foreach ($rawOpts as $opt) {
                    if (count($options) >= 60) { break; }
                    if (!is_string($opt) && !is_numeric($opt)) { continue; }
                    $cleanOpt = session_record_clean((string) $opt, 50, '선택 항목');
                    if ($cleanOpt === '' || isset($seenOpt[$cleanOpt])) { continue; }
                    $seenOpt[$cleanOpt] = true;
                    $options[] = $cleanOpt;
                }
            }
        }
        $out[] = [
            'id' => $id,
            'name' => $name,
            'type' => $type,
            'options' => $options,
        ];
    }
    return $out;
}

function session_record_dashboard_colors($raw): array
{
    $colors = [];
    foreach (['bg', 'label', 'number', 'accent'] as $key) {
        $value = $raw[$key] ?? null;
        if (is_string($value) && preg_match('/^#[a-f0-9]{6}$/iD', $value)) {
            $colors[$key] = strtoupper($value);
        }
    }
    return $colors;
}

// 표에서 숨긴 기본 열. 제목 · 관리 열은 숨길 수 없다.
function session_record_hidden_columns($raw): array
{
    $allowed = [
        'entries' => ['status', 'rule', 'date'],
        'promises' => ['status', 'rule', 'partner', 'role', 'date', 'link', 'note'],
    ];
    $out = ['entries' => [], 'promises' => []];
    if (!is_array($raw)) { return $out; }
    foreach ($allowed as $scope => $keys) {
        $list = $raw[$scope] ?? [];
        if (!is_array($list)) { continue; }
        foreach ($keys as $key) {
            if (in_array($key, $list, true)) { $out[$scope][] = $key; }
        }
    }
    return $out;
}

function session_record_table_height($value): int
{
    return is_int($value) && $value > 0 ? max(120, min(2400, $value)) : 0;
}

function session_record_font_pt($value): float
{
    $pt = is_numeric($value) ? (float) $value : 10.5;
    return in_array($pt, [8.0, 9.0, 10.0, 10.5, 11.0, 12.0, 13.0, 14.0], true) ? $pt : 10.5;
}

function session_record_widths($raw, array $columns, array $promiseColumns = []): array
{
    $keys = [
        'entries' => ['status', 'rule', 'title', 'date', 'actions'],
        'promises' => ['status', 'rule', 'title', 'partner', 'role', 'date', 'link', 'note', 'actions'],
    ];
    foreach ($columns as $col) { $keys['entries'][] = 'c:' . $col['id']; }
    foreach ($promiseColumns as $col) { $keys['promises'][] = 'c:' . $col['id']; }
    $out = [];
    foreach ($keys as $scope => $allowed) {
        foreach ($allowed as $key) {
            $width = $raw[$scope][$key] ?? null;
            if (is_int($width)) { $out[$scope][$key] = max(64, min(1600, $width)); }
        }
    }
    return $out;
}

function session_record_mode($raw): string
{
    return in_array($raw, SR_MODES, true) ? $raw : 'trpg';
}

function session_record_settings(PDO $pdo, int $boardId): array
{
    $dashDefaults = session_record_default_dashboard();
    $defaults = [
        'mode' => 'trpg',
        'cal_board_id' => 0,
        'cal_sync_default' => true,
        'dashboard' => $dashDefaults,
        'dashboard_style' => 'editorial',
        'dashboard_colors' => [],
        'columns' => [],
        'promise_columns' => [],
        'hidden_columns' => ['entries' => [], 'promises' => []],
        'table_height' => 0,
        'font_pt' => 10.5,
        'column_widths' => [],
        'widgets' => [],
        'receipt_config' => session_record_sanitize_receipt_config([]),
        'chip_colors' => (object) [],
    ];
    $st = $pdo->prepare('SELECT value FROM settings WHERE name = ?');
    $st->execute(['session-record:' . $boardId]);
    $raw = $st->fetchColumn();
    $v = is_string($raw) ? json_decode($raw, true) : null;
    if (!is_array($v)) { return $defaults; }
    $dash = $dashDefaults;
    if (isset($v['dashboard']) && is_array($v['dashboard'])) {
        foreach ($dashDefaults as $k => $def) {
            if (array_key_exists($k, $v['dashboard'])) {
                $dash[$k] = !empty($v['dashboard'][$k]);
            }
        }
    }
    $columns = session_record_sanitize_columns($v['columns'] ?? []);
    $promiseColumns = session_record_sanitize_columns($v['promise_columns'] ?? []);
    $chipColors = session_record_sanitize_chip_colors($v['chip_colors'] ?? []);
    return [
        'mode' => session_record_mode($v['mode'] ?? 'trpg'),
        'cal_board_id' => max(0, (int) ($v['cal_board_id'] ?? 0)),
        'cal_sync_default' => !array_key_exists('cal_sync_default', $v) || !empty($v['cal_sync_default']),
        'dashboard' => $dash,
        'dashboard_colors' => session_record_dashboard_colors($v['dashboard_colors'] ?? []),
        'dashboard_style' => session_record_sanitize_dash_style($v['dashboard_style'] ?? 'editorial'),
        'columns' => $columns,
        'promise_columns' => $promiseColumns,
        'hidden_columns' => session_record_hidden_columns($v['hidden_columns'] ?? []),
        'table_height' => session_record_table_height($v['table_height'] ?? 0),
        'font_pt' => session_record_font_pt($v['font_pt'] ?? 10.5),
        'column_widths' => session_record_widths($v['column_widths'] ?? [], $columns, $promiseColumns),
        'widgets' => session_record_sanitize_widgets($v['widgets'] ?? []),
        'receipt_config' => session_record_sanitize_receipt_config($v['receipt_config'] ?? []),
        'chip_colors' => $chipColors ? (object) $chipColors : (object) [],
    ];
}

function session_record_sanitize_custom($raw, array $colDefs): array
{
    if (!is_array($raw) || !$colDefs) { return []; }
    $colMap = [];
    foreach ($colDefs as $col) { $colMap[$col['id']] = $col; }
    $out = [];
    foreach ($raw as $colId => $val) {
        if (!is_string($colId) || !isset($colMap[$colId])) { continue; }
        $col = $colMap[$colId];
        $type = $col['type'];
        $lbl = $col['name'];
        if ($type === 'checkbox') {
            if (!empty($val)) { $out[$colId] = true; }
            continue;
        }
        if ($type === 'multi_chip') {
            $arr = is_array($val) ? $val : (is_string($val) ? explode(',', $val) : []);
            $seen = [];
            $tags = [];
            foreach ($arr as $item) {
                if (count($tags) >= 20) { break; }
                if (!is_string($item) && !is_numeric($item)) { continue; }
                $clean = session_record_clean((string) $item, 60, $lbl);
                if ($clean === '' || isset($seen[$clean])) { continue; }
                $seen[$clean] = true;
                $tags[] = $clean;
            }
            if ($tags) { $out[$colId] = $tags; }
            continue;
        }
        $strVal = is_scalar($val) ? (string) $val : '';
        if ($type === 'text') {
            $v = session_record_clean($strVal, 2000, $lbl, true);
            if ($v !== '') { $out[$colId] = $v; }
        } elseif ($type === 'chip') {
            $v = session_record_clean($strVal, 80, $lbl);
            if ($v !== '') { $out[$colId] = $v; }
        } elseif ($type === 'date') {
            $v = trim($strVal);
            if ($v === '') { continue; }
            $parts = preg_split('/\s*[~～]\s*/u', $v, 2);
            $start = session_record_date($parts[0] ?? '', $lbl);
            $end = isset($parts[1]) ? session_record_date($parts[1], $lbl) : '';
            if ($start === '') { continue; }
            $out[$colId] = ($end !== '' && $end > $start) ? ($start . ' ~ ' . $end) : $start;
        } elseif ($type === 'number') {
            $v = session_record_clean($strVal, 20, $lbl);
            if ($v === '') { continue; }
            if (!preg_match('/^-?\d+(?:\.\d{1,4})?$/D', $v)) {
                fail("{$lbl}은(는) 숫자(소수 4자리까지)만 입력할 수 있어요.");
            }
            $out[$colId] = $v;
        } elseif ($type === 'url') {
            $v = session_record_url($strVal, $lbl);
            if ($v !== '') { $out[$colId] = $v; }
        }
    }
    return $out;
}

function session_record_clean($val, int $max, string $label, bool $multiline = false): string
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

function session_record_url($val, string $label = '시나리오 링크'): string
{
    $v = session_record_clean($val, 2048, $label);
    if ($v === '') { return ''; }
    if (strlen($v) > 2048 || !preg_match('#^https?://[^\s<>"\']+$#iD', $v)) {
        fail("{$label} 주소는 http(s)://로 시작해야 해요.");
    }
    return $v;
}

function session_record_date($val, string $label = '날짜'): string
{
    $v = session_record_clean($val, 10, $label);
    if ($v === '') { return ''; }
    if (!calendar_date($v)) { fail("{$label} 형식(YYYY-MM-DD)을 확인해 주세요."); }
    return $v;
}

function session_record_time_min(string $hhmm): int
{
    $parts = explode(':', $hhmm);
    return ((int) $parts[0]) * 60 + (int) $parts[1];
}

function session_record_parse_dates($raw): array
{
    if ($raw === null || $raw === '') { return []; }
    if (!is_array($raw)) { fail('진행 일정 형식이 올바르지 않아요.'); }
    if (count($raw) > 50) { fail('회차 일정은 최대 50개까지 등록할 수 있어요.'); }
    $rounds = [];
    foreach ($raw as $item) {
        if (!is_array($item)) { fail('진행 일정 항목 형식이 올바르지 않아요.'); }
        $date = session_record_date($item['date'] ?? '', '진행 날짜');
        if ($date === '') { continue; }
        $endDate = session_record_date($item['end_date'] ?? '', '종료 날짜');
        if ($endDate === '' || $endDate <= $date) { $endDate = ''; }
        $allDay = !empty($item['all_day']);
        $startTime = trim((string) ($item['start_time'] ?? ''));
        $endTime = trim((string) ($item['end_time'] ?? ''));
        $minutes = max(0, min(10080, (int) ($item['minutes'] ?? 0)));
        if (!$allDay) {
            if ($startTime !== '' || $endTime !== '') {
                if (!preg_match('/^([01][0-9]|2[0-3]):[0-5][0-9]$/D', $startTime) ||
                    !preg_match('/^([01][0-9]|2[0-3]):[0-5][0-9]$/D', $endTime)) {
                    fail('시작·종료 시간은 HH:MM(24시간) 형식으로 입력해 주세요.');
                }
                $sMin = session_record_time_min($startTime);
                $eMin = session_record_time_min($endTime);
                $minutes = $eMin > $sMin ? ($eMin - $sMin) : ((1440 - $sMin) + $eMin);
            } else {
                $allDay = true;
            }
        } else {
            $startTime = '';
            $endTime = '';
        }
        $rounds[] = [
            'date' => $date,
            'end_date' => $endDate,
            'all_day' => $allDay,
            'start_time' => $startTime,
            'end_time' => $endTime,
            'minutes' => $minutes,
            'cal_event_id' => !empty($item['repeat_source_id']) ? 0 : max(0, (int) ($item['cal_event_id'] ?? 0)),
            'repeat_source_id' => max(0, (int) ($item['repeat_source_id'] ?? 0)),
        ];
    }
    usort($rounds, static function (array $a, array $b): int {
        $d = strcmp($a['date'], $b['date']);
        return $d !== 0 ? $d : strcmp($a['start_time'], $b['start_time']);
    });
    return $rounds;
}

function session_record_valid_calendar(PDO $pdo, int $calBoardId): ?array
{
    if ($calBoardId < 1) { return null; }
    $st = $pdo->prepare("SELECT id, slug, title FROM boards WHERE id = ? AND type = 'calendar'");
    $st->execute([$calBoardId]);
    $row = $st->fetch();
    return $row ?: null;
}

function session_record_role_label(string $role): string
{
    $map = ['pl' => 'PL', 'gm' => 'GM', 'both' => 'GM+PL', 'undecided' => '미정', '' => ''];
    return $map[$role] ?? '';
}

function session_record_sync_calendar(
    PDO $pdo,
    array $board,
    int $entryId,
    array $entryData,
    array $rounds,
    array $oldRounds,
    int $oldCalBoardId
): array {
    $oldEventIds = [];
    foreach ($oldRounds as $r) {
        $eid = (int) ($r['cal_event_id'] ?? 0);
        if ($eid > 0) { $oldEventIds[] = $eid; }
    }
    $oldEventIds = array_values(array_unique($oldEventIds));

    $targetCalId = !empty($entryData['cal_sync']) ? (int) ($entryData['cal_board_id'] ?? 0) : 0;
    $targetCal = session_record_valid_calendar($pdo, $targetCalId);
    if ($targetCal === null) {
        $targetCalId = 0;
    }

    $keptIds = [];
    $now = date('Y-m-d H:i:s');

    if ($targetCalId > 0 && $rounds) {
        $rulePrefix = $entryData['rule'] !== '' ? "[{$entryData['rule']}] " : '';
        $roundCount = count($rounds);
        $isSpoiler = !empty($entryData['spoiler']);
        $noteLines = [];
        $metaBits = [];
        if ($entryData['role'] !== '') { $metaBits[] = '역할: ' . session_record_role_label($entryData['role']); }
        if ($entryData['members'] !== '') { $metaBits[] = '멤버: ' . $entryData['members']; }
        if ($entryData['pcs'] !== '') { $metaBits[] = 'PC: ' . $entryData['pcs']; }
        if ($entryData['tool'] !== '') { $metaBits[] = '툴: ' . $entryData['tool']; }
        if ($metaBits) { $noteLines[] = implode(' · ', $metaBits); }
        if ($entryData['note'] !== '') {
            $noteLines[] = mb_substr($entryData['note'], 0, 500, 'UTF-8');
        }
        $calNote = mb_substr(implode("\n", $noteLines), 0, 2000, 'UTF-8');

        $stCheck = $pdo->prepare('SELECT frequency FROM calendar_events WHERE id = ? AND board_id = ?');
        $stUpdate = $pdo->prepare("UPDATE calendar_events SET title=?, note=?, start_date=?, all_day=?, start_time=?, end_time=?, frequency='none', weekdays='[]', until_date=NULL, end_date=?, color=?, updated_at=? WHERE id=? AND board_id=? AND frequency='none'");
        $stInsert = $pdo->prepare("INSERT INTO calendar_events (title, note, start_date, all_day, start_time, end_time, frequency, weekdays, until_date, end_date, color, created_at, updated_at, board_id) VALUES (?,?,?,?,?,?,'none','[]',NULL,?,?,?,?,?)");

        foreach ($rounds as $idx => &$round) {
            // 반복 회차는 읽기 전용 사본이다. 원본 수정과 중복 일정 생성을 모두 피한다.
            if (!empty($round['repeat_source_id'])) { continue; }
            $suffix = $roundCount > 1 ? ' (' . ($idx + 1) . '회차)' : '';
            if ($isSpoiler) {
                $hasPartial = (bool) preg_match('/\[[^\[\]]+\]/u', (string) $entryData['title']);
                $baseTitle = $hasPartial
                    ? ($rulePrefix . session_record_mask_title((string) $entryData['title']) . $suffix)
                    : ($rulePrefix . (session_record_settings($pdo, (int) $board['id'])['mode'] === 'general' ? '스포일러 기록' : '스포일러 세션'));
            } else {
                $baseTitle = $rulePrefix . session_record_display_title((string) $entryData['title']) . $suffix;
            }
            $calTitle = mb_substr($baseTitle, 0, 120, 'UTF-8');

            $endDate = !empty($round['end_date']) && $round['end_date'] >= $round['date']
                ? $round['end_date']
                : $round['date'];
            if ($endDate === $round['date'] && !$round['all_day'] && $round['end_time'] <= $round['start_time']) {
                $endDate = calendar_date($round['date'])->modify('+1 day')->format('Y-m-d');
            }

            $existingId = (int) ($round['cal_event_id'] ?? 0);
            $canReuse = false;
            if ($existingId > 0) {
                $stCheck->execute([$existingId, $targetCalId]);
                $frequency = $stCheck->fetchColumn();
                if ($frequency !== false && $frequency !== 'none') {
                    $round['repeat_source_id'] = $existingId;
                    $round['cal_event_id'] = 0;
                    continue;
                }
                $canReuse = $frequency === 'none';
            }

            if ($canReuse) {
                $stUpdate->execute([
                    $calTitle, $calNote, $round['date'], (int) $round['all_day'],
                    $round['start_time'], $round['end_time'], $endDate,
                    $entryData['color'], $now, $existingId, $targetCalId,
                ]);
                $keptIds[] = $existingId;
            } else {
                $stInsert->execute([
                    $calTitle, $calNote, $round['date'], (int) $round['all_day'],
                    $round['start_time'], $round['end_time'], $endDate,
                    $entryData['color'], $now, $now, $targetCalId,
                ]);
                $newId = (int) $pdo->lastInsertId();
                $round['cal_event_id'] = $newId;
                $keptIds[] = $newId;
            }
        }
        unset($round);
    } else {
        foreach ($rounds as &$round) {
            if ($targetCalId === 0) {
                $round['cal_event_id'] = 0;
            }
        }
        unset($round);
    }

    if ($oldCalBoardId > 0 && $oldEventIds) {
        $toDelete = ($oldCalBoardId === $targetCalId)
            ? array_values(array_diff($oldEventIds, $keptIds))
            : $oldEventIds;
        if ($toDelete) {
            $stDel = $pdo->prepare("DELETE FROM calendar_events WHERE id = ? AND board_id = ? AND frequency = 'none'");
            foreach ($toDelete as $delId) {
                $stDel->execute([$delId, $oldCalBoardId]);
            }
        }
    }

    return [$rounds, $targetCalId];
}

function session_record_visible_boards(PDO $pdo, string $sql): array
{
    $rows = $pdo->query($sql)->fetchAll();
    $admin = is_admin();
    $member = function_exists('is_member') && is_member();
    $out = [];
    foreach ($rows as $r) {
        $policy = (string) ($r['read_policy'] ?? 'public');
        if (!$admin) {
            if (empty($r['enabled']) || $policy === 'admin') { continue; }
            if ($policy === 'member' && !$member) { continue; }
        }
        $out[] = ['id' => (int) $r['id'], 'slug' => (string) $r['slug'], 'title' => (string) $r['title']];
    }
    return $out;
}

function session_record_present_entry(array $row, bool $admin, bool $reveal = false, array $trpgPosts = [], array $calMap = []): array
{
    $spoiler = !empty($row['spoiler']);
    $masked = $spoiler && !$admin && !$reveal;
    $dates = json_decode((string) ($row['dates_json'] ?? ''), true);
    if (!is_array($dates)) { $dates = []; }
    $custom = json_decode((string) ($row['custom_json'] ?? ''), true);
    if (!is_array($custom)) { $custom = []; }
    $trpgId = (int) ($row['trpg_post_id'] ?? 0);
    $trpgInfo = $trpgId > 0 ? ($trpgPosts[$trpgId] ?? null) : null;
    $calId = (int) ($row['cal_board_id'] ?? 0);
    $calInfo = ($calId > 0 && isset($calMap[$calId])) ? $calMap[$calId] : null;
    $rawTitle = (string) $row['title'];
    $maskedTitle = session_record_mask_title($rawTitle);
    return [
        'id' => (int) $row['id'],
        'masked_title' => $spoiler ? $maskedTitle : null,
        'title' => $masked ? $maskedTitle : $rawTitle,
        'display_title' => $masked ? $maskedTitle : session_record_display_title($rawTitle),
        'spoiler' => $spoiler,
        'rule' => (string) $row['rule'],
        'status' => (string) $row['status'],
        'role' => (string) $row['role'],
        'dates' => $dates,
        'first_date' => (string) $row['first_date'],
        'last_date' => (string) $row['last_date'],
        'total_minutes' => (int) $row['total_minutes'],
        'manual_minutes' => !empty($row['manual_minutes']),
        'members' => (string) $row['members'],
        'pcs' => (string) $row['pcs'],
        'tool' => (string) $row['tool'],
        'scenario_url' => (string) $row['scenario_url'],
        'trpg_board_slug' => $trpgInfo ? $trpgInfo['slug'] : (string) $row['trpg_board_slug'],
        'trpg_post_id' => $trpgId,
        'trpg_title' => $trpgInfo ? $trpgInfo['title'] : '',
        'trpg_url' => $trpgInfo ? ('?board=' . rawurlencode($trpgInfo['slug']) . '#/post/' . $trpgId) : '',
        'note' => (string) ($row['note'] ?? ''),
        'custom' => (object) $custom,
        'color' => (string) ($row['color'] ?: '#BFD7FF'),
        'cal_sync' => !empty($row['cal_sync']),
        'cal_board_id' => $calId,
        'cal_slug' => $calInfo ? $calInfo['slug'] : '',
        'cal_title' => $calInfo ? $calInfo['title'] : '',
        'promise_id' => (int) ($row['promise_id'] ?? 0),
        'created_at' => (string) $row['created_at'],
        'updated_at' => (string) $row['updated_at'],
    ];
}

function session_record_present_promise(array $row): array
{
    $custom = json_decode((string) ($row['custom_json'] ?? ''), true);
    if (!is_array($custom)) { $custom = []; }
    return [
        'id' => (int) $row['id'],
        'title' => (string) $row['title'],
        'rule' => (string) $row['rule'],
        'partner' => (string) $row['partner'],
        'role' => (string) $row['role'],
        'scenario_url' => (string) $row['scenario_url'],
        'promised_at' => (string) $row['promised_at'],
        'note' => (string) ($row['note'] ?? ''),
        'status' => (string) $row['status'],
        'linked_entry_id' => (int) ($row['linked_entry_id'] ?? 0),
        'custom' => (object) $custom,
        'created_at' => (string) $row['created_at'],
        'updated_at' => (string) $row['updated_at'],
    ];
}

function session_record_list(): void
{
    $board = session_record_board();
    $pdo = db();
    $admin = is_admin();

    $calendars = session_record_visible_boards($pdo, "SELECT id, slug, title, enabled, read_policy FROM boards WHERE type = 'calendar' ORDER BY id");
    $calMap = [];
    foreach ($calendars as $c) { $calMap[$c['id']] = $c; }

    $trpgBoards = session_record_visible_boards($pdo, "SELECT id, slug, title, enabled, read_policy FROM boards WHERE type = 'board' AND skin = 'trpg' ORDER BY id");

    $st = $pdo->prepare("SELECT * FROM session_record_entries WHERE board_id = ? ORDER BY CASE WHEN last_date <> '' THEN last_date ELSE substr(created_at, 1, 10) END DESC, id DESC");
    $st->execute([$board['id']]);
    $rawEntries = $st->fetchAll();

    // 연결된 TRPG 세션 로그 제목·슬러그 일괄 조회 (비공개 공간/스포일러 제목 보호)
    $trpgIds = array_values(array_unique(array_filter(array_map(static function ($r) {
        return (int) ($r['trpg_post_id'] ?? 0);
    }, $rawEntries))));
    $trpgPosts = [];
    if ($trpgIds) {
        $in = implode(',', array_fill(0, count($trpgIds), '?'));
        $tSt = $pdo->prepare("SELECT p.id, p.title, p.spoiler, b.slug, b.enabled, b.read_policy FROM posts p JOIN boards b ON b.id = p.board_id WHERE p.id IN ({$in}) AND b.skin = 'trpg'");
        $tSt->execute($trpgIds);
        $isMember = function_exists('is_member') && is_member();
        foreach ($tSt->fetchAll() as $tp) {
            $pol = (string) ($tp['read_policy'] ?? 'public');
            if (!$admin && (empty($tp['enabled']) || $pol === 'admin' || ($pol === 'member' && !$isMember))) {
                continue;
            }
            $trpgPosts[(int) $tp['id']] = [
                'slug' => (string) $tp['slug'],
                'title' => spoiler_title((string) $tp['title'], $tp['spoiler']),
            ];
        }
    }

    $entries = array_map(static function ($row) use ($admin, $trpgPosts, $calMap) {
        return session_record_present_entry($row, $admin, false, $trpgPosts, $calMap);
    }, $rawEntries);

    $pSt = $pdo->prepare("SELECT * FROM session_record_promises WHERE board_id = ? ORDER BY sort_order ASC, CASE WHEN status = 'waiting' THEN 0 ELSE 1 END, id DESC");
    $pSt->execute([$board['id']]);
    $promises = array_map('session_record_present_promise', $pSt->fetchAll());

    // 현재 게시판의 세션 기록과 공수표에서 사용 중인 룰만 표시한다.
    $ruleSet = [];
    foreach ([$entries, $promises] as $records) {
        foreach ($records as $record) {
            $rule = trim((string) $record['rule']);
            if ($rule !== '') { $ruleSet[$rule] = $rule; }
        }
    }
    $rules = array_values($ruleSet);
    sort($rules, SORT_LOCALE_STRING);

    $stats = [
        'total_entries' => count($entries),
        'done_count' => 0,
        'playing_count' => 0,
        'planned_count' => 0,
        'dropped_count' => 0,
        'total_minutes' => 0,
        'waiting_promises' => 0,
        'cleared_promises' => 0,
    ];
    foreach ($entries as $e) {
        $stats['total_minutes'] += (int) $e['total_minutes'];
        $k = $e['status'] . '_count';
        if (isset($stats[$k])) { $stats[$k]++; }
    }
    foreach ($promises as $p) {
        if ($p['status'] === 'waiting') { $stats['waiting_promises']++; }
        else { $stats['cleared_promises']++; }
    }

    ok([
        'entries' => $entries,
        'promises' => $promises,
        'settings' => session_record_settings($pdo, (int) $board['id']),
        'calendars' => $calendars,
        'trpg_boards' => $trpgBoards,
        'rules' => $rules,
        'palette' => CALENDAR_COLORS,
        'stats' => $stats,
    ]);
}

function session_record_reveal(): void
{
    $board = session_record_board();
    $id = (int) ($_GET['id'] ?? 0);
    $st = db()->prepare('SELECT * FROM session_record_entries WHERE id = ? AND board_id = ?');
    $st->execute([$id, $board['id']]);
    $row = $st->fetch();
    if (!$row) { fail('세션 기록을 찾을 수 없어요.', 404); }
    ok([
        'id' => (int) $row['id'],
        'title' => session_record_display_title((string) $row['title']),
    ]);
}

function session_record_prepare_entry(PDO $pdo, array $board, array $in, array $settings, bool $bulk = false): ?array
{
    $title = session_record_clean($in['title'] ?? '', 200, '시나리오 제목');
    if ($title === '') {
        if ($bulk) { return null; }
        fail('시나리오 제목을 입력해 주세요.');
    }
    $rule = session_record_clean($in['rule'] ?? '', 80, '룰');
    $status = (string) ($in['status'] ?? 'done');
    if (!in_array($status, SR_STATUSES, true)) { fail('세션 상태를 확인해 주세요.'); }
    $role = (string) ($in['role'] ?? '');
    if (!in_array($role, SR_ROLES, true)) { fail('역할을 확인해 주세요.'); }
    $members = session_record_clean($in['members'] ?? '', 300, '함께한 멤버');
    $pcs = session_record_clean($in['pcs'] ?? '', 300, 'PC');
    $tool = session_record_clean($in['tool'] ?? '', 80, '사용 툴');
    $scenarioUrl = session_record_url($in['scenario_url'] ?? '', '시나리오 링크');
    $note = session_record_clean($in['note'] ?? '', 10000, '메모', true);
    $spoiler = !empty($in['spoiler']) ? 1 : 0;
    $color = calendar_color($in['color'] ?? null, '#BFD7FF');

    $rounds = session_record_parse_dates($in['dates'] ?? []);
    $firstDate = $rounds ? $rounds[0]['date'] : '';
    $lastDate = '';
    foreach ($rounds as $r) {
        $cand = ($r['end_date'] ?? '') !== '' ? $r['end_date'] : $r['date'];
        if ($cand > $lastDate) { $lastDate = $cand; }
    }

    $manualFlag = !empty($in['manual_minutes']) ? 1 : 0;
    $roundSum = 0;
    foreach ($rounds as $r) { $roundSum += (int) $r['minutes']; }
    $totalMinutes = ($manualFlag || !$rounds)
        ? max(0, min(600000, (int) ($in['total_minutes'] ?? 0)))
        : $roundSum;

    $trpgPostId = max(0, (int) ($in['trpg_post_id'] ?? 0));
    $trpgBoardSlug = '';
    if ($trpgPostId > 0) {
        $tSt = $pdo->prepare("SELECT b.slug FROM posts p JOIN boards b ON b.id = p.board_id WHERE p.id = ? AND b.skin = 'trpg'");
        $tSt->execute([$trpgPostId]);
        $foundSlug = $tSt->fetchColumn();
        if (!is_string($foundSlug) || $foundSlug === '') {
            fail('연결할 TRPG 세션 로그 글을 찾을 수 없어요.');
        }
        $trpgBoardSlug = $foundSlug;
    }

    $promiseId = max(0, (int) ($in['promise_id'] ?? 0));
    if ($promiseId > 0) {
        $pSt = $pdo->prepare('SELECT id FROM session_record_promises WHERE id = ? AND board_id = ?');
        $pSt->execute([$promiseId, $board['id']]);
        if (!$pSt->fetchColumn()) { $promiseId = 0; }
    }

    $calSync = !empty($in['cal_sync']) ? 1 : 0;
    $calBoardId = max(0, (int) ($in['cal_board_id'] ?? 0));
    if ($calSync && $calBoardId === 0) {
        $calBoardId = (int) ($settings['cal_board_id'] ?? 0);
    }
    if ($calSync && $calBoardId > 0 && session_record_valid_calendar($pdo, $calBoardId) === null) {
        fail('연동할 캘린더를 찾을 수 없어요.');
    }

    $hasCustom = array_key_exists('custom', $in);
    $customMap = $hasCustom ? session_record_sanitize_custom($in['custom'], $settings['columns'] ?? []) : [];

    return [
        'title' => $title,
        'rule' => $rule,
        'status' => $status,
        'role' => $role,
        'rounds' => $rounds,
        'first_date' => $firstDate,
        'last_date' => $lastDate,
        'total_minutes' => $totalMinutes,
        'manual_minutes' => $manualFlag,
        'members' => $members,
        'pcs' => $pcs,
        'tool' => $tool,
        'scenario_url' => $scenarioUrl,
        'trpg_board_slug' => $trpgBoardSlug,
        'trpg_post_id' => $trpgPostId,
        'note' => $note,
        'has_custom' => $hasCustom,
        'custom_json' => json_encode((object) $customMap),
        'spoiler' => $spoiler,
        'color' => $color,
        'cal_sync' => $calSync,
        'cal_board_id' => $calBoardId,
        'promise_id' => $promiseId,
    ];
}

// 표에서 수정한 한 열만 저장한다. 다른 열과 숨겨진 사용자 열은 그대로 둔다.
function session_record_save_cell(PDO $pdo, array $board, array $in, array $settings): void
{
    $id = (int) ($in['id'] ?? 0);
    $field = (string) $in['cell'];
    $value = $in['value'] ?? '';
    $where = [$id, (int) $board['id']];
    $pdo->beginTransaction();
    try {
        $sql = 'SELECT * FROM session_record_entries WHERE id=? AND board_id=?';
        $st = $pdo->prepare($sql . ($pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? ' FOR UPDATE' : ''));
        $st->execute($where);
        $row = $st->fetch(PDO::FETCH_ASSOC);
        if (!$row) { fail('세션 기록을 찾을 수 없어요.', 404); }
        $changes = [];
        if (strpos($field, 'c:') === 0) {
            $key = substr($field, 2);
            if (!in_array($key, array_column($settings['columns'], 'id'), true)) { fail('삭제된 열이에요.'); }
            $custom = json_decode((string) $row['custom_json'], true) ?: [];
            $clean = session_record_sanitize_custom([$key => $value], $settings['columns']);
            unset($custom[$key]);
            $changes['custom_json'] = json_encode((object) ($custom + $clean));
        } elseif ($field === 'status') {
            if (!in_array($value, SR_STATUSES, true)) { fail('세션 상태를 확인해 주세요.'); }
            $changes['status'] = $value;
        } elseif (in_array($field, ['rule', 'title', 'dates'], true)) {
            $old = json_decode((string) $row['dates_json'], true) ?: [];
            $rounds = $old;
            if ($field === 'dates') {
                $row['dates'] = $value;
                $d = session_record_prepare_entry($pdo, $board, $row, $settings);
                $rounds = $d['rounds'];
                foreach (['first_date', 'last_date', 'total_minutes'] as $key) { $changes[$key] = $d[$key]; }
            } else {
                $text = $field === 'title' ? session_record_clean($value, 200, '제목') : session_record_clean($value, 80, '룰');
                if ($field === 'title' && $text === '') { fail('제목은 비울 수 없어요.'); }
                $changes[$field] = $text;
            }
            if (!empty($row['cal_sync'])) {
                $calId = (int) $row['cal_board_id'];
                if (!session_record_valid_calendar($pdo, $calId)) { fail('연동 캘린더를 확인해 주세요.'); }
                [$rounds] = session_record_sync_calendar($pdo, $board, $id, array_replace($row, $changes), $rounds, $old, $calId);
            }
            if ($field === 'dates' || !empty($row['cal_sync'])) { $changes['dates_json'] = json_encode($rounds); }
        } else { fail('수정할 수 없는 열이에요.'); }

        $changes['updated_at'] = date('Y-m-d H:i:s');
        $set = implode('=?, ', array_keys($changes)) . '=?';
        $pdo->prepare("UPDATE session_record_entries SET $set WHERE id=? AND board_id=?")
            ->execute(array_merge(array_values($changes), $where));
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) { $pdo->rollBack(); }
        throw $e;
    }
    ok(['id' => $id, 'entry' => session_record_present_entry(array_replace($row, $changes), true, true)]);
}

function session_record_save(): void
{
    require_admin();
    $board = session_record_board();
    $pdo = db();
    $in = json_body();
    $id = (int) ($in['id'] ?? 0);
    $settings = session_record_settings($pdo, (int) $board['id']);
    if (isset($in['cell'])) {
        session_record_save_cell($pdo, $board, $in, $settings);
        return;
    }
    $d = session_record_prepare_entry($pdo, $board, $in, $settings, false);

    $oldRounds = [];
    $oldCalBoardId = 0;
    $existingCustomJson = '{}';
    if ($id > 0) {
        $cur = $pdo->prepare('SELECT dates_json, cal_board_id, custom_json FROM session_record_entries WHERE id = ? AND board_id = ?');
        $cur->execute([$id, $board['id']]);
        $existing = $cur->fetch();
        if (!$existing) { fail('세션 기록을 찾을 수 없어요.', 404); }
        $oldRounds = json_decode((string) ($existing['dates_json'] ?? ''), true) ?: [];
        $oldCalBoardId = (int) ($existing['cal_board_id'] ?? 0);
        $existingCustomJson = is_string($existing['custom_json'] ?? null) && $existing['custom_json'] !== '' ? $existing['custom_json'] : '{}';
    }
    $customJsonToSave = $d['has_custom'] ? $d['custom_json'] : $existingCustomJson;

    $now = date('Y-m-d H:i:s');
    $pdo->beginTransaction();
    try {
        if ($id > 0) {
            $pdo->prepare('UPDATE session_record_entries SET title=?, rule=?, status=?, role=?, dates_json=?, first_date=?, last_date=?, total_minutes=?, manual_minutes=?, members=?, pcs=?, tool=?, scenario_url=?, trpg_board_slug=?, trpg_post_id=?, note=?, custom_json=?, spoiler=?, color=?, cal_sync=?, cal_board_id=?, promise_id=?, updated_at=? WHERE id=? AND board_id=?')
                ->execute([$d['title'], $d['rule'], $d['status'], $d['role'], json_encode($d['rounds']), $d['first_date'], $d['last_date'], $d['total_minutes'], $d['manual_minutes'], $d['members'], $d['pcs'], $d['tool'], $d['scenario_url'], $d['trpg_board_slug'], $d['trpg_post_id'], $d['note'], $customJsonToSave, $d['spoiler'], $d['color'], $d['cal_sync'], $d['cal_board_id'], $d['promise_id'], $now, $id, $board['id']]);
        } else {
            $pdo->prepare('INSERT INTO session_record_entries (board_id, title, rule, status, role, dates_json, first_date, last_date, total_minutes, manual_minutes, members, pcs, tool, scenario_url, trpg_board_slug, trpg_post_id, note, custom_json, spoiler, color, cal_sync, cal_board_id, promise_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
                ->execute([$board['id'], $d['title'], $d['rule'], $d['status'], $d['role'], json_encode($d['rounds']), $d['first_date'], $d['last_date'], $d['total_minutes'], $d['manual_minutes'], $d['members'], $d['pcs'], $d['tool'], $d['scenario_url'], $d['trpg_board_slug'], $d['trpg_post_id'], $d['note'], $customJsonToSave, $d['spoiler'], $d['color'], $d['cal_sync'], $d['cal_board_id'], $d['promise_id'], $now, $now]);
            $id = (int) $pdo->lastInsertId();
        }

        $entryMeta = [
            'title' => $d['title'], 'rule' => $d['rule'], 'status' => $d['status'], 'role' => $d['role'],
            'members' => $d['members'], 'pcs' => $d['pcs'], 'tool' => $d['tool'], 'note' => $d['note'],
            'spoiler' => (bool) $d['spoiler'], 'color' => $d['color'],
            'cal_sync' => (bool) $d['cal_sync'], 'cal_board_id' => $d['cal_board_id'],
        ];
        list($syncedRounds, $syncedCalId) = session_record_sync_calendar($pdo, $board, $id, $entryMeta, $d['rounds'], $oldRounds, $oldCalBoardId);
        $pdo->prepare('UPDATE session_record_entries SET dates_json = ?, cal_board_id = ? WHERE id = ? AND board_id = ?')
            ->execute([json_encode($syncedRounds), $syncedCalId, $id, $board['id']]);

        if ($d['promise_id'] > 0) {
            $pdo->prepare("UPDATE session_record_promises SET status = 'cleared', linked_entry_id = ?, updated_at = ? WHERE id = ? AND board_id = ?")
                ->execute([$id, $now, $d['promise_id'], $board['id']]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) { $pdo->rollBack(); }
        throw $e;
    }

    $row = $pdo->prepare('SELECT * FROM session_record_entries WHERE id = ? AND board_id = ?');
    $row->execute([$id, $board['id']]);
    ok(['id' => $id, 'entry' => session_record_present_entry($row->fetch(), true, true)]);
}

function session_record_bulk_save(): void
{
    require_admin();
    $board = session_record_board();
    $pdo = db();
    $in = json_body();
    $items = $in['items'] ?? null;
    if (!is_array($items) || !$items || count($items) > 300) {
        fail('가져올 세션 목록은 1~300건 사이여야 해요.');
    }
    $settings = session_record_settings($pdo, (int) $board['id']);
    $calSync = !empty($in['cal_sync']) ? 1 : 0;
    $calBoardId = max(0, (int) ($in['cal_board_id'] ?? 0));
    if ($calSync && $calBoardId === 0) {
        $calBoardId = (int) ($settings['cal_board_id'] ?? 0);
    }
    if ($calSync && $calBoardId > 0 && session_record_valid_calendar($pdo, $calBoardId) === null) {
        fail('연동할 캘린더를 찾을 수 없어요.');
    }
    if ($calSync && $calBoardId === 0) {
        $calSync = 0;
    }

    $now = date('Y-m-d H:i:s');
    $imported = 0;
    $skipped = 0;
    $ids = [];

    $stInsert = $pdo->prepare('INSERT INTO session_record_entries (board_id, title, rule, status, role, dates_json, first_date, last_date, total_minutes, manual_minutes, members, pcs, tool, scenario_url, trpg_board_slug, trpg_post_id, note, custom_json, spoiler, color, cal_sync, cal_board_id, promise_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
    $stSyncUpd = $pdo->prepare('UPDATE session_record_entries SET dates_json = ?, cal_board_id = ? WHERE id = ? AND board_id = ?');

    $pdo->beginTransaction();
    try {
        foreach ($items as $raw) {
            if (!is_array($raw)) { fail('가져올 항목 형식이 올바르지 않아요.'); }
            $raw['cal_sync'] = $calSync;
            $raw['cal_board_id'] = $calBoardId;
            $d = session_record_prepare_entry($pdo, $board, $raw, $settings, true);
            if ($d === null) {
                $skipped++;
                continue;
            }
            $stInsert->execute([
                $board['id'], $d['title'], $d['rule'], $d['status'], $d['role'],
                json_encode($d['rounds']), $d['first_date'], $d['last_date'], $d['total_minutes'], $d['manual_minutes'],
                $d['members'], $d['pcs'], $d['tool'], $d['scenario_url'], '', 0, $d['note'], $d['custom_json'], $d['spoiler'],
                $d['color'], $calSync, $calBoardId, 0, $now, $now,
            ]);
            $newId = (int) $pdo->lastInsertId();
            if ($calSync && $calBoardId > 0 && $d['rounds']) {
                $entryMeta = [
                    'title' => $d['title'], 'rule' => $d['rule'], 'status' => $d['status'], 'role' => $d['role'],
                    'members' => $d['members'], 'pcs' => $d['pcs'], 'tool' => $d['tool'], 'note' => $d['note'],
                    'spoiler' => (bool) $d['spoiler'], 'color' => $d['color'],
                    'cal_sync' => true, 'cal_board_id' => $calBoardId,
                ];
                list($syncedRounds, $syncedCalId) = session_record_sync_calendar($pdo, $board, $newId, $entryMeta, $d['rounds'], [], 0);
                $stSyncUpd->execute([json_encode($syncedRounds), $syncedCalId, $newId, $board['id']]);
            }
            $ids[] = $newId;
            $imported++;
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) { $pdo->rollBack(); }
        throw $e;
    }

    ok(['imported' => $imported, 'skipped' => $skipped, 'ids' => $ids]);
}

function session_record_delete(): void
{
    require_admin();
    $board = session_record_board();
    $pdo = db();
    $id = (int) (json_body()['id'] ?? 0);
    $st = $pdo->prepare('SELECT dates_json, cal_board_id FROM session_record_entries WHERE id = ? AND board_id = ?');
    $st->execute([$id, $board['id']]);
    $row = $st->fetch();
    if (!$row) { fail('세션 기록을 찾을 수 없어요.', 404); }

    $oldRounds = json_decode((string) ($row['dates_json'] ?? ''), true) ?: [];
    $oldCalId = (int) ($row['cal_board_id'] ?? 0);

    $pdo->beginTransaction();
    try {
        if ($oldCalId > 0 && $oldRounds) {
            $delCal = $pdo->prepare("DELETE FROM calendar_events WHERE id = ? AND board_id = ? AND frequency = 'none'");
            foreach ($oldRounds as $r) {
                $eid = (int) ($r['cal_event_id'] ?? 0);
                if ($eid > 0) { $delCal->execute([$eid, $oldCalId]); }
            }
        }
        $pdo->prepare('UPDATE session_record_promises SET linked_entry_id = 0 WHERE linked_entry_id = ? AND board_id = ?')->execute([$id, $board['id']]);
        $pdo->prepare('DELETE FROM session_record_entries WHERE id = ? AND board_id = ?')->execute([$id, $board['id']]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) { $pdo->rollBack(); }
        throw $e;
    }
    ok(['id' => $id]);
}

function session_record_settings_save(): void
{
    require_admin();
    $board = session_record_board();
    $pdo = db();
    $in = json_body();
    $cur = session_record_settings($pdo, (int) $board['id']);

    $calBoardId = array_key_exists('cal_board_id', $in)
        ? max(0, (int) $in['cal_board_id'])
        : $cur['cal_board_id'];
    if ($calBoardId > 0 && session_record_valid_calendar($pdo, $calBoardId) === null) {
        fail('연동할 캘린더 공간을 찾을 수 없어요.');
    }

    $calSyncDefault = array_key_exists('cal_sync_default', $in)
        ? !empty($in['cal_sync_default'])
        : $cur['cal_sync_default'];

    $dash = $cur['dashboard'];
    if (isset($in['dashboard']) && is_array($in['dashboard'])) {
        foreach (session_record_default_dashboard() as $k => $_) {
            if (array_key_exists($k, $in['dashboard'])) {
                $dash[$k] = !empty($in['dashboard'][$k]);
            }
        }
    }

    $columns = array_key_exists('columns', $in)
        ? session_record_sanitize_columns($in['columns'])
        : ($cur['columns'] ?? []);
    $promiseColumns = array_key_exists('promise_columns', $in)
        ? session_record_sanitize_columns($in['promise_columns'])
        : ($cur['promise_columns'] ?? []);
    $widths = $cur['column_widths'];
    foreach (['entries', 'promises'] as $scope) {
        if (isset($in['column_widths'][$scope]) && is_array($in['column_widths'][$scope])) {
            $widths[$scope] = $in['column_widths'][$scope];
        }
    }
    $widgets = array_key_exists('widgets', $in)
        ? session_record_sanitize_widgets($in['widgets'])
        : ($cur['widgets'] ?? []);
    $receiptConfig = array_key_exists('receipt_config', $in)
        ? session_record_sanitize_receipt_config($in['receipt_config'])
        : session_record_sanitize_receipt_config($cur['receipt_config'] ?? []);
    $chipColors = array_key_exists('chip_colors', $in)
        ? session_record_sanitize_chip_colors($in['chip_colors'])
        : (array) ($cur['chip_colors'] ?? []);

    $dashboardStyle = array_key_exists('dashboard_style', $in)
        ? session_record_sanitize_dash_style($in['dashboard_style'])
        : session_record_sanitize_dash_style($cur['dashboard_style'] ?? 'editorial');

    $settings = [
        'mode' => session_record_mode($in['mode'] ?? $cur['mode']),
        'cal_board_id' => $calBoardId,
        'cal_sync_default' => $calSyncDefault,
        'dashboard' => $dash,
        'dashboard_style' => $dashboardStyle,
        'dashboard_colors' => session_record_dashboard_colors($in['dashboard_colors'] ?? $cur['dashboard_colors']),
        'columns' => $columns,
        'promise_columns' => $promiseColumns,
        'hidden_columns' => session_record_hidden_columns(array_key_exists('hidden_columns', $in) ? $in['hidden_columns'] : ($cur['hidden_columns'] ?? [])),
        'widgets' => $widgets,
        'receipt_config' => $receiptConfig,
        'table_height' => session_record_table_height($in['table_height'] ?? $cur['table_height']),
        'font_pt' => session_record_font_pt($in['font_pt'] ?? $cur['font_pt']),
        'column_widths' => session_record_widths($widths, $columns, $promiseColumns),
        'chip_colors' => $chipColors ? (object) $chipColors : (object) [],
    ];
    $key = 'session-record:' . $board['id'];
    $pdo->prepare('DELETE FROM settings WHERE name = ?')->execute([$key]);
    $pdo->prepare('INSERT INTO settings (name, value) VALUES (?, ?)')->execute([$key, json_encode($settings)]);
    ok(['settings' => $settings]);
}

// 날짜 범위 안에서 한 방향으로 회차를 생성한다. 무기한 반복도 필요한 만큼만 읽는다.
function session_record_occurrences(array $event, DateTimeImmutable $lo, DateTimeImmutable $hi, int $step): Generator
{
    $start = calendar_date($event['start_date']);
    $end = calendar_date($event['end_date'] ?: $event['start_date']);
    if (!$start || !$end || $end < $start) { return; }
    $span = (int) $start->diff($end)->days;
    $visible = $span - (int) ($span && !$event['all_day'] && $event['end_time'] === '00:00');
    if (!empty($event['include_overlap'])) { $lo = $lo->modify("-$visible days"); }
    $lo = max($start, $lo);
    $hi = min($hi, calendar_date($event['until_date'] ?: '9999-12-31') ?: $hi);
    if ($event['frequency'] === 'none') { $hi = min($hi, $start); }
    if ($lo > $hi) { return; }
    $event['weekdays'] = json_decode($event['weekdays'] ?? '[]', true) ?: [];
    if ($event['frequency'] === 'week' && !$event['weekdays']) { return; }
    $skip = array_flip(json_decode($event['skip_dates'] ?? '[]', true) ?: []);
    $day = $step > 0 ? $lo : $hi;
    $lowerBound = $lo;
    $unit = 'day';
    if ($event['frequency'] === 'month' || $event['frequency'] === 'year') {
        $unit = $event['frequency'];
        $day = $day->modify('first day of this month');
        $lo = $lo->modify('first day of this month');
        if ($unit === 'year') {
            $day = $day->setDate((int) $day->format('Y'), 1, 1);
            $lo = $lo->setDate((int) $lo->format('Y'), 1, 1);
        }
    }
    for (; $day >= $lo && $day <= $hi; $day = $day->modify("$step $unit")) {
        $anchor = $day;
        if ($unit !== 'day') {
            $date = $unit === 'year' ? $day->format('Y-') . $start->format('m-d') : $day->format('Y-m-') . $start->format('d');
            $anchor = calendar_date($date);
            if (!$anchor || $anchor < $lowerBound || $anchor > $hi) { continue; }
        }
        $date = $anchor->format('Y-m-d');
        if (isset($skip[$date]) || !calendar_occurs($event, $anchor)) { continue; }
        $finish = $anchor->modify("+$span days")->format('Y-m-d');
        if (strlen($finish) !== 10) { continue; }
        yield $anchor->getTimestamp() => array_replace($event, ['start_date' => $date, 'end_date' => $finish]);
    }
}

function session_record_cal_events(): void
{
    admin_read();
    $board = session_record_board();
    $pdo = db();
    $calBoardId = (int) ($_GET['cal_board_id'] ?? 0);
    if ($calBoardId <= 0) {
        $calBoardId = session_record_settings($pdo, (int) $board['id'])['cal_board_id'];
    }
    if (session_record_valid_calendar($pdo, $calBoardId) === null) {
        ok(['events' => []]);
        return;
    }
    $query = trim((string) ($_GET['q'] ?? ''));
    $offset = max(0, (int) ($_GET['offset'] ?? 0));
    $sql = 'SELECT id, title, note, start_date, end_date, all_day, start_time, end_time, color, frequency, weekdays, until_date, skip_dates FROM calendar_events WHERE board_id = ?';
    $args = [$calBoardId];
    $today = new DateTimeImmutable('today', new DateTimeZone('Asia/Seoul'));
    if ($query !== '') {
        $ranges = [[calendar_date('1900-01-01'), $today, -1], [$today->modify('+1 day'), calendar_date('9999-12-31'), 1]];
        $sql .= ' AND INSTR(LOWER(title), LOWER(?)) > 0';
        $args[] = $query;
    } else {
        $month = trim((string) ($_GET['month'] ?? date('Y-m')));
        $first = calendar_date($month . '-01');
        if (!$first) { fail('조회할 월을 확인해 주세요.'); }
        $last = $first->modify('last day of this month');
        $ranges = [[$first, $last, -1]];
        $sql .= " AND start_date <= ? AND (frequency <> 'none' OR COALESCE(end_date, start_date) >= ?)";
        $args[] = $last->format('Y-m-d');
        $args[] = $first->format('Y-m-d');
    }
    $st = $pdo->prepare($sql);
    $st->execute($args);
    // 월별 조회는 최신순, 전체 기간 검색은 오늘에 가까운 회차부터 병합한다.
    $queue = new SplPriorityQueue();
    $push = static function (Generator $stream) use ($queue, $query, $today): void {
        if (!$stream->valid()) { return; }
        $ts = $stream->key();
        $row = $stream->current();
        $rank = $query === '' ? $ts : -abs($ts - $today->getTimestamp());
        $queue->insert($stream, [$rank, $ts, $row['start_time'], (int) $row['id']]);
    };
    while ($event = $st->fetch(PDO::FETCH_ASSOC)) {
        $event['include_overlap'] = $query === '';
        foreach ($ranges as [$lo, $hi, $step]) {
            $push(session_record_occurrences($event, $lo, $hi, $step));
        }
    }
    $rows = [];
    while (!$queue->isEmpty() && count($rows) < 101) {
        $stream = $queue->extract();
        if ($offset > 0) { --$offset; }
        else { $rows[] = $stream->current(); }
        $stream->next();
        $push($stream);
    }
    $events = array_map(static function (array $r): array {
        return [
            'repeating' => $r['frequency'] !== 'none',
            'id' => (int) $r['id'],
            'title' => (string) $r['title'],
            'note' => (string) $r['note'],
            'start_date' => (string) $r['start_date'],
            'end_date' => (string) ($r['end_date'] ?: $r['start_date']),
            'all_day' => !empty($r['all_day']),
            'start_time' => (string) $r['start_time'],
            'end_time' => (string) $r['end_time'],
            'color' => (string) ($r['color'] ?: '#BFD7FF'),
        ];
    }, array_slice($rows, 0, 100));
    ok(['events' => $events, 'has_more' => count($rows) > 100]);
}

function session_record_trpg_logs(): void
{
    admin_read();
    session_record_board();
    $st = db()->query("SELECT p.id, p.title, p.rule, p.date_start, p.pcs, p.gm, b.slug AS board_slug, b.title AS board_title FROM posts p JOIN boards b ON b.id = p.board_id WHERE b.skin = 'trpg' ORDER BY p.id DESC LIMIT 300");
    $rows = array_map(static function (array $r): array {
        return [
            'id' => (int) $r['id'],
            'title' => (string) $r['title'],
            'rule' => (string) $r['rule'],
            'date_start' => (string) $r['date_start'],
            'pcs' => (string) $r['pcs'],
            'gm' => (string) $r['gm'],
            'board_slug' => (string) $r['board_slug'],
            'board_title' => (string) $r['board_title'],
        ];
    }, $st->fetchAll());
    ok(['logs' => $rows]);
}

function session_record_prepare_promise(array $in, bool $bulk = false): ?array
{
    $title = session_record_clean($in['title'] ?? '', 200, '시나리오 제목');
    if ($title === '') {
        if ($bulk) { return null; }
        fail('시나리오 제목을 입력해 주세요.');
    }
    $rule = session_record_clean($in['rule'] ?? '', 80, '룰');
    $partner = session_record_clean($in['partner'] ?? '', 200, '함께할 사람');
    $role = (string) ($in['role'] ?? 'undecided');
    if (!in_array($role, SR_PROMISE_ROLES, true)) { fail('역할을 확인해 주세요.'); }
    $scenarioUrl = session_record_url($in['scenario_url'] ?? '', '시나리오 링크');
    $promisedAt = session_record_date($in['promised_at'] ?? '', '약속일');
    $note = session_record_clean($in['note'] ?? '', 3000, '메모', true);
    $status = (string) ($in['status'] ?? 'waiting');
    if (!in_array($status, SR_PROMISE_STATUSES, true)) { fail('공수표 상태를 확인해 주세요.'); }
    return [
        'title' => $title,
        'rule' => $rule,
        'partner' => $partner,
        'role' => $role,
        'scenario_url' => $scenarioUrl,
        'promised_at' => $promisedAt,
        'note' => $note,
        'status' => $status,
    ];
}

function session_record_promise_save(): void
{
    require_admin();
    $board = session_record_board();
    $pdo = db();
    $in = json_body();
    $id = (int) ($in['id'] ?? 0);
    $d = session_record_prepare_promise($in, false);
    $settings = session_record_settings($pdo, (int) $board['id']);
    $hasCustom = array_key_exists('custom', $in);
    $customJson = json_encode((object) ($hasCustom ? session_record_sanitize_custom($in['custom'], $settings['promise_columns']) : []));

    $now = date('Y-m-d H:i:s');
    if ($id > 0) {
        $chk = $pdo->prepare('SELECT custom_json FROM session_record_promises WHERE id = ? AND board_id = ?');
        $chk->execute([$id, $board['id']]);
        $existing = $chk->fetch();
        if ($existing === false) { fail('공수표 항목을 찾을 수 없어요.', 404); }
        if (!$hasCustom) {
            $customJson = is_string($existing['custom_json'] ?? null) && $existing['custom_json'] !== '' ? $existing['custom_json'] : '{}';
        }
        $pdo->prepare('UPDATE session_record_promises SET title=?, rule=?, partner=?, role=?, scenario_url=?, promised_at=?, note=?, status=?, custom_json=?, updated_at=? WHERE id=? AND board_id=?')
            ->execute([$d['title'], $d['rule'], $d['partner'], $d['role'], $d['scenario_url'], $d['promised_at'], $d['note'], $d['status'], $customJson, $now, $id, $board['id']]);
    } else {
        $pdo->prepare('INSERT INTO session_record_promises (board_id, title, rule, partner, role, scenario_url, promised_at, note, status, linked_entry_id, custom_json, sort_order, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,0,?,?,?,?)')
            ->execute([$board['id'], $d['title'], $d['rule'], $d['partner'], $d['role'], $d['scenario_url'], $d['promised_at'], $d['note'], $d['status'], $customJson, session_record_promise_top($pdo, (int) $board['id']), $now, $now]);
        $id = (int) $pdo->lastInsertId();
    }

    $st = $pdo->prepare('SELECT * FROM session_record_promises WHERE id = ? AND board_id = ?');
    $st->execute([$id, $board['id']]);
    ok(['id' => $id, 'promise' => session_record_present_promise($st->fetch())]);
}

// 새 공수표를 맨 위에 두는 순서 값 (직접 정한 순서보다 앞)
function session_record_promise_top(PDO $pdo, int $boardId): int
{
    $st = $pdo->prepare('SELECT MIN(sort_order) FROM session_record_promises WHERE board_id = ?');
    $st->execute([$boardId]);
    return min(0, (int) $st->fetchColumn()) - 1;
}

// 핸들로 바꾼 공수표 순서를 저장한다. ids 는 보이는 순서대로 나열한 공수표 id 목록.
function session_record_promise_reorder(): void
{
    require_admin();
    $board = session_record_board();
    $pdo = db();
    $ids = json_body()['ids'] ?? null;
    if (!is_array($ids) || !$ids || count($ids) > 5000) { fail('순서를 바꿀 공수표 목록을 확인해 주세요.'); }
    $clean = [];
    foreach ($ids as $id) {
        $n = (int) $id;
        if ($n > 0 && !isset($clean[$n])) { $clean[$n] = true; }
    }
    $st = $pdo->prepare('UPDATE session_record_promises SET sort_order = ? WHERE id = ? AND board_id = ?');
    $pdo->beginTransaction();
    try {
        $i = 0;
        foreach (array_keys($clean) as $id) { $st->execute([++$i, $id, $board['id']]); }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) { $pdo->rollBack(); }
        throw $e;
    }
    ok(['count' => count($clean)]);
}

function session_record_promise_bulk_save(): void
{
    require_admin();
    $board = session_record_board();
    $pdo = db();
    $in = json_body();
    $items = $in['items'] ?? null;
    if (!is_array($items) || !$items || count($items) > 300) {
        fail('가져올 공수표 목록은 1~300건 사이여야 해요.');
    }
    $now = date('Y-m-d H:i:s');
    $imported = 0;
    $skipped = 0;
    $ids = [];
    $st = $pdo->prepare('INSERT INTO session_record_promises (board_id, title, rule, partner, role, scenario_url, promised_at, note, status, linked_entry_id, sort_order, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,0,?,?,?)');
    $top = session_record_promise_top($pdo, (int) $board['id']);

    $pdo->beginTransaction();
    try {
        foreach ($items as $raw) {
            if (!is_array($raw)) { fail('가져올 공수표 항목 형식이 올바르지 않아요.'); }
            $d = session_record_prepare_promise($raw, true);
            if ($d === null) {
                $skipped++;
                continue;
            }
            $st->execute([
                $board['id'], $d['title'], $d['rule'], $d['partner'], $d['role'],
                $d['scenario_url'], $d['promised_at'], $d['note'], $d['status'], $top--, $now, $now,
            ]);
            $ids[] = (int) $pdo->lastInsertId();
            $imported++;
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) { $pdo->rollBack(); }
        throw $e;
    }

    ok(['imported' => $imported, 'skipped' => $skipped, 'ids' => $ids]);
}

function session_record_promise_toggle(): void
{
    require_admin();
    $board = session_record_board();
    $pdo = db();
    $id = (int) (json_body()['id'] ?? 0);
    $st = $pdo->prepare('SELECT status FROM session_record_promises WHERE id = ? AND board_id = ?');
    $st->execute([$id, $board['id']]);
    $cur = $st->fetchColumn();
    if ($cur === false) { fail('공수표 항목을 찾을 수 없어요.', 404); }
    $next = $cur === 'cleared' ? 'waiting' : 'cleared';
    $pdo->prepare('UPDATE session_record_promises SET status = ?, updated_at = ? WHERE id = ? AND board_id = ?')
        ->execute([$next, date('Y-m-d H:i:s'), $id, $board['id']]);
    ok(['id' => $id, 'status' => $next]);
}

function session_record_promise_delete(): void
{
    require_admin();
    $board = session_record_board();
    $pdo = db();
    $id = (int) (json_body()['id'] ?? 0);
    $st = $pdo->prepare('DELETE FROM session_record_promises WHERE id = ? AND board_id = ?');
    $st->execute([$id, $board['id']]);
    if (!$st->rowCount()) { fail('공수표 항목을 찾을 수 없어요.', 404); }
    $pdo->prepare('UPDATE session_record_entries SET promise_id = 0 WHERE promise_id = ? AND board_id = ?')->execute([$id, $board['id']]);
    ok(['id' => $id]);
}

function session_record_clear(): void
{
    require_admin();
    $board = session_record_board();
    $pdo = db();
    $in = json_body();
    $scope = (string) ($in['scope'] ?? '');
    if (!in_array($scope, ['entries', 'promises', 'all'], true)) {
        fail('초기화 범위를 확인해 주세요.');
    }
    $resetColumns = !empty($in['reset_columns']);

    $deletedEntries = 0;
    $deletedPromises = 0;

    $pdo->beginTransaction();
    try {
        if ($scope === 'entries' || $scope === 'all') {
            $eSt = $pdo->prepare('SELECT dates_json, cal_board_id FROM session_record_entries WHERE board_id = ?');
            $eSt->execute([$board['id']]);
            $delCal = $pdo->prepare("DELETE FROM calendar_events WHERE id = ? AND board_id = ? AND frequency = 'none'");
            foreach ($eSt->fetchAll() as $row) {
                $calId = (int) ($row['cal_board_id'] ?? 0);
                if ($calId < 1) { continue; }
                $rounds = json_decode((string) ($row['dates_json'] ?? ''), true);
                if (!is_array($rounds)) { continue; }
                foreach ($rounds as $r) {
                    $eid = (int) ($r['cal_event_id'] ?? 0);
                    if ($eid > 0) { $delCal->execute([$eid, $calId]); }
                }
            }
            $pdo->prepare('UPDATE session_record_promises SET linked_entry_id = 0 WHERE board_id = ?')->execute([$board['id']]);
            $delE = $pdo->prepare('DELETE FROM session_record_entries WHERE board_id = ?');
            $delE->execute([$board['id']]);
            $deletedEntries = $delE->rowCount();
        }
        if ($scope === 'promises' || $scope === 'all') {
            $pdo->prepare('UPDATE session_record_entries SET promise_id = 0 WHERE board_id = ?')->execute([$board['id']]);
            $delP = $pdo->prepare('DELETE FROM session_record_promises WHERE board_id = ?');
            $delP->execute([$board['id']]);
            $deletedPromises = $delP->rowCount();
        }
        if ($resetColumns) {
            $cur = session_record_settings($pdo, (int) $board['id']);
            $cur['columns'] = [];
            $cur['promise_columns'] = [];
            $cur['hidden_columns'] = ['entries' => [], 'promises' => []];
            unset($cur['column_widths']['entries'], $cur['column_widths']['promises']);
            $key = 'session-record:' . $board['id'];
            $pdo->prepare('DELETE FROM settings WHERE name = ?')->execute([$key]);
            $pdo->prepare('INSERT INTO settings (name, value) VALUES (?, ?)')->execute([$key, json_encode($cur)]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) { $pdo->rollBack(); }
        throw $e;
    }

    ok([
        'deleted_entries' => $deletedEntries,
        'deleted_promises' => $deletedPromises,
        'reset_columns' => $resetColumns,
    ]);
}

return [
    'list' => [false, 'session_record_list'],
    'reveal' => [false, 'session_record_reveal'],
    'save' => [true, 'session_record_save'],
    'bulk_save' => [true, 'session_record_bulk_save'],
    'delete' => [true, 'session_record_delete'],
    'clear' => [true, 'session_record_clear'],
    'settings_save' => [true, 'session_record_settings_save'],
    'cal_events' => [false, 'session_record_cal_events'],
    'trpg_logs' => [false, 'session_record_trpg_logs'],
    'promise_save' => [true, 'session_record_promise_save'],
    'promise_bulk_save' => [true, 'session_record_promise_bulk_save'],
    'promise_toggle' => [true, 'session_record_promise_toggle'],
    'promise_delete' => [true, 'session_record_promise_delete'],
    'promise_reorder' => [true, 'session_record_promise_reorder'],
];
