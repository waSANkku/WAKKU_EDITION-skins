'use strict';
// WAKKU HOME 독립 캐릭터 스킨
//  · #/              룰별 캐릭터 모아보기 / 전체 그리드 (두상 + SD 카드)
//  · #/rule/<name>   특정 룰 필터 목록
//  · #/char/<id>     캐릭터 상세 (세부 탭: 캐릭터 시트 [구글 시트 연동 / 업로드 시트·자유 편집·프리셋] | 프로필 · 설정)
//  · #/write         신규 캐릭터 등록 (관리자)
//  · #/edit/<id>     캐릭터 정보 수정 (관리자)
//  · #/presets[/<id>] 시트 양식 관리 · 특정 양식 편집 (관리자)
// board/board.js 전역 도우미(h, api, S, view, toast, btn, uploadFile, NHFilePicker, cleanups)를 사용해요.
(() => {
  const MAX_ROWS = 300;
  const MAX_COLS = 80;
  const MAX_TABS = 20;
  // 색 견본: 무채색 → 옅은 색 → 기본 색 → 짙은 색
  const SWATCHES = [
    '#000000', '#374151', '#6B7280', '#9CA3AF', '#D1D5DB', '#E5E7EB', '#F3F4F6', '#FFFFFF',
    '#FEE2E2', '#FFEDD5', '#FEF9C3', '#DCFCE7', '#CFFAFE', '#DBEAFE', '#EDE9FE', '#FCE7F3',
    '#EF4444', '#F97316', '#EAB308', '#22C55E', '#06B6D4', '#3B82F6', '#8B5CF6', '#EC4899',
    '#991B1B', '#9A3412', '#854D0E', '#166534', '#155E75', '#1E40AF', '#5B21B6', '#9D174D',
  ];
  const DEFAULT_COL_W = 92;
  const DEFAULT_ROW_H = 26;
  const MIN_CELL = 4;   // 좁은 칸을 격자처럼 쌓아 만든 시트가 많아서 거의 제한하지 않아요
  // bust_color는 캐릭터 포인트 컬러예요 (칸 이름은 예전에 두상 바탕색으로 쓰던 흔적)
  const DEFAULT_BUST_COLOR = '#6C7CE0';
  // 목록 카드의 이미지는 어떤 프리셋이든 두상·SD뿐이에요. id는 api.php의 CHAR_LIST_STYLES와 같아야 해요.
  const LIST_STYLE_PRESETS = [
    { id: 'archive', label: '미니멀 도감 (기본)', desc: '이미지와 얇은 선, 그 위에 걸친 필기체', dir: 'tall' },
    { id: 'operator', label: '오퍼레이터', desc: '카드 전체가 두상, 큰 이름 위에 필기체', dir: 'tall' },
    { id: 'terminal', label: '터미널', desc: '뒤집은 색의 정보 패널, 위쪽에 큰 필기체', dir: 'tall' },
    { id: 'column', label: '셀렉트', desc: '사선으로 맞물린 캐릭터 선택 화면', dir: 'tall' },
    { id: 'cover', label: '커버', desc: '포인트 컬러 띠를 비스듬히 두른 잡지 표지', dir: 'tall' },
    { id: 'console', label: '콘솔', desc: '사선으로 잘린 이미지의 가로 카드', dir: 'wide' },
    { id: 'index', label: '인덱스', desc: '넓은 이미지 아래, 이름이 색인 탭처럼 솟은 카드', dir: 'wide' },
    { id: 'signature', label: '시그니처', desc: '필기체가 주인공인 명함', dir: 'wide' },
    { id: 'lineup', label: '라인업', desc: '한 줄에 한 명, 큰 이름과 사선 이미지 띠', dir: 'wide' },
  ];
  // 카드에 마우스를 올렸을 때의 효과. fx는 api.php의 CHAR_HOVER_FX와 같아야 해요. 움직임은 CSS의 .fx-*가 맡아요
  const HOVER_FX = [
    { fx: 'auto', label: '추천', desc: '리스트 스킨마다 어울리는 효과를 알아서 골라요' },
    { fx: 'none', label: '없음', desc: '움직임 없이 색만 바뀌어요' },
    { fx: 'reveal', label: '등장', desc: '평소에는 이름만, 올리면 SD와 글이 나타나요' },
    { fx: 'hop', label: '폴짝', desc: 'SD가 제자리에서 뛰어올라요' },
    { fx: 'echo', label: '잔상', desc: 'SD 뒤로 포인트 컬러 실루엣이 갈라져 나와요' },
    { fx: 'sweep', label: '반짝', desc: '그림 위로 빛이 한 번 훑고 지나가요' },
    { fx: 'write', label: '서명', desc: '필기체 루비를 손으로 쓰듯 그려요' },
    { fx: 'tilt', label: '기울임', desc: '마우스를 따라 카드가 입체로 기울어요' },
  ];
  const AUTO_FX = { archive: 'write', operator: 'sweep', terminal: 'echo', column: 'reveal', cover: 'hop', console: 'echo', index: 'hop', signature: 'write', lineup: 'hop' };
  const fxOf = settings => (settings.hover_fx === 'auto' ? AUTO_FX[settings.list_style] : settings.hover_fx);
  // 카드에 보일 항목: [키, 이름, 기본 표시]. 키는 api.php의 CHAR_LIST_FIELDS와 같아야 해요.
  const LIST_FIELDS = [
    ['name', '이름', true],
    ['original', '이름 원어 표기', true],
    ['ruby', '부제 루비(필기체)', true],
    ['sd', 'SD 이미지', true],
    ['tagline', '캐치프레이즈', true],
    ['rule', '룰', true],
    ['subtitle', '부제', false],
    ['tags', '태그', false],
  ];
  // 한 줄 인원 상한 (0 = 자동). 가로형은 카드가 넓어서 더 적게 제한해요. 전체 상한은 api.php의 CHAR_PER_ROW_*와 같아야 해요.
  const PER_ROW_MAX = 8;
  const PER_ROW_MOBILE_MAX = 3;
  const PER_ROW_WIDE_MAX = 4;
  const PER_ROW_WIDE_MOBILE_MAX = 1;
  const LIST_STYLE_DIRS = [['tall', '세로형', '세로로 긴 카드'], ['wide', '가로형', '가로로 넓은 카드 · 호버하면 캐릭터 포인트 컬러로 바뀌어요']];
  const LIST_STYLE_IDS = LIST_STYLE_PRESETS.map(p => p.id);
  // 순서 번호가 있는(고정한) 캐릭터가 번호순으로 먼저, 0은 그 뒤에 최근 등록순
  const byPinnedOrder = (a, b) => (a.sort_order === 0) - (b.sort_order === 0) || a.sort_order - b.sort_order || b.id - a.id;
  const listGridClass = id => `ch-grid ch-grid-${id}` + (LIST_STYLE_PRESETS.find(p => p.id === id)?.dir === 'wide' ? ' ch-wide' : '');
  const HEIGHT_PRESETS = [600, 760, 960, 1200];
  const ZOOM_PRESETS = [0.75, 1, 1.25, 1.5];

  const BORDER_SIDES = ['bt', 'br', 'bb', 'bl'];
  const OOXML_INDEXED = [
    '000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF',
    '000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF',
    '800000', '008000', '000080', '808000', '800080', '008080', 'C0C0C0', '808080',
    '9999FF', '993366', 'FFFFCC', 'CCFFFF', '660066', 'FF8080', '0066CC', 'CCCCFF',
    '000080', 'FF00FF', 'FFFF00', '00FFFF', '800080', '800000', '008080', '0000FF',
    '00CCFF', 'CCFFFF', 'CCFFCC', 'FFFF99', '99CCFF', 'FF99CC', 'CC99FF', 'FFCC99',
    '3366FF', '33CCCC', '99CC00', 'FFCC00', 'FF9900', 'FF6600', '666699', '969696',
    '003366', '339966', '003300', '333300', '993300', '993366', '333399', '333333',
  ];

  // ── 공통 유틸 ────────────────────────────────────────────
  const get = (route, params) => {
    const clean = {};
    for (const [k, v] of Object.entries(params || {})) {
      if (v !== '' && v != null) clean[k] = v;
    }
    const qs = new URLSearchParams(clean).toString();
    return api(route, { query: qs ? '&' + qs : '' });
  };
  const post = (route, json) => api(route, { method: 'POST', json });
  const fill = (el, ...kids) => el.replaceChildren(...kids.filter(Boolean));   // null을 그대로 넣으면 "null" 글자가 찍혀요
  const deepClone = obj => JSON.parse(JSON.stringify(obj));
  const cellKey = (r, c) => r + ',' + c;
  const parseCellKey = k => {
    const i = k.indexOf(',');
    return [Number(k.slice(0, i)), Number(k.slice(i + 1))];
  };
  const colLabel = idx => {
    let n = idx + 1, out = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      out = String.fromCharCode(65 + rem) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  };
  const colIndexFromRef = letters => {
    let n = 0;
    for (let i = 0; i < letters.length; i++) {
      n = n * 26 + (letters.charCodeAt(i) - 64);
    }
    return n - 1;
  };
  const parseCellRef = ref => {
    const m = String(ref || '').toUpperCase().match(/^([A-Z]+)(\d+)$/);
    if (!m) return null;
    return { r: Number(m[2]) - 1, c: colIndexFromRef(m[1]) };
  };
  const hexColor = (val, fallback = '') => {
    if (!val) return fallback;
    const s = String(val).trim();
    if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
    if (/^#[0-9a-fA-F]{3}$/.test(s)) {
      return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toUpperCase();
    }
    const rgb = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (rgb) {
      const hex = n => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
      return ('#' + hex(rgb[1]) + hex(rgb[2]) + hex(rgb[3])).toUpperCase();
    }
    return fallback;
  };
  const safeHref = url => {
    const v = String(url || '').trim();
    return /^https?:\/\/[^\s<>"']+$/i.test(v) ? v : '';
  };
  // 부제 루비는 부제와 한 칸에 '부제《루비》'로 저장해요(DB 칸을 늘리지 않으려고)
  const splitSubtitle = raw => {
    const m = /^(.*?)\s*《([^《》]*)》$/.exec(String(raw || ''));
    return m ? { text: m[1], ruby: m[2] } : { text: String(raw || ''), ruby: '' };
  };
  const joinSubtitle = (text, ruby) => {
    const base = String(text || '').trim();
    const over = String(ruby || '').replace(/[《》]/g, '').trim();
    return base && over ? `${base}《${over}》` : base;
  };
  const splitTags = raw => [...new Set(String(raw || '').split(/[,，#]+/).map(s => s.trim()).filter(Boolean))];

  // 칸 값은 보통 글자 그대로지만, 이미지와 칸 안 일부만 꾸민 글자는 표시 문자 뒤에 JSON으로 적어요.
  // 서버와 양식 비교는 그냥 문자열로 다루면 되고, 그릴 때만 풀어요.  {img, w, h} | {rt: [[글자, 서식], ...]}
  const RICH_MARK = '\u0001';
  const richValue = data => RICH_MARK + JSON.stringify(data);
  const parseRich = v => {
    if (typeof v !== 'string' || v[0] !== RICH_MARK) return null;
    try { return JSON.parse(v.slice(1)); } catch (err) { return null; }
  };
  const cellText = v => {
    const rich = parseRich(v);
    if (!rich) return v ?? '';
    return Array.isArray(rich.rt) ? rich.rt.map(run => run[0]).join('') : '';
  };
  const CHECK_ON = '☑';
  const CHECK_OFF = '☐';
  const isCheckbox = v => v === CHECK_ON || v === CHECK_OFF;

  // 구글 시트 HTML은 칸마다 오른쪽·아래 선만 그려요. grid: 원본에서 눈금선을 켜 뒀는지
  const googleHtmlTheme = html => ({
    bg: '#FFFFFF', fg: '#000000', borderColor: '#D1D5DB', fontFamily: 'Arial, sans-serif', fontSize: 13.3,
    html: true, grid: !/class="waffle[^"]*no-grid/.test(html),
  });

  const SYSTEM_FONTS = /^(Arial|Verdana|Times New Roman|Georgia|Courier New|Trebuchet MS|Impact|Comic Sans MS)$/i;
  function loadSheetFonts(doc) {
    const names = new Set();
    doc.tabs.forEach(tab => Object.values(tab.cells).forEach(cell => {
      if (cell.s?.ff) names.add(cell.s.ff);
      parseRich(cell.v)?.rt?.forEach(run => { if (run[1]?.ff) names.add(run[1].ff); });
    }));
    names.forEach(name => {
      if (SYSTEM_FONTS.test(name) || document.querySelector(`link[data-ch-font="${name}"]`)) return;
      const link = h('link', { rel: 'stylesheet', href: `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name).replace(/%20/g, '+')}&display=swap`, 'data-ch-font': name });
      document.head.append(link);
    });
  }

  function defaultTheme() {
    return {
      bg: '#FFFFFF',
      fg: '#1F2937',
      borderColor: '#D1D5DB',
      fontFamily: "'Pretendard Variable', Pretendard, 'Apple SD Gothic Neo', sans-serif",
      fontSize: 12,
    };
  }

  function formatSize(bytes) {
    if (!bytes) return '0B';
    if (bytes < 1024) return bytes + 'B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + 'KB';
    return (bytes / (1024 * 1024)).toFixed(2) + 'MB';
  }

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  // 구글 시트 URL → embed URL 정규화
  function normalizeGoogleSheetEmbed(rawUrl, mode = 'embed') {
    const url = String(rawUrl || '').trim();
    if (!/^https:\/\/docs\.google\.com\/spreadsheets\//i.test(url)) return '';
    const pubMatch = url.match(/^(https:\/\/docs\.google\.com\/spreadsheets\/d\/e\/[A-Za-z0-9_-]+)/i);
    if (pubMatch) {
      return pubMatch[1] + '/pubhtml?widget=true&headers=false';
    }
    const idMatch = url.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]{10,120})/i);
    if (!idMatch) return url;
    const gidMatch = url.match(/[#?&]gid=(\d+)/i);
    const gid = gidMatch ? gidMatch[1] : '';
    const base = 'https://docs.google.com/spreadsheets/d/' + idMatch[1];
    if (mode === 'preview') {
      return base + '/preview' + (gid ? '#gid=' + gid : '');
    }
    return base + '/htmlembed?widget=true&chrome=false' + (gid ? '&gid=' + gid : '');
  }

  // 텍스트 내 URL을 안전한 <a> 노드로 분리 렌더링
  function richMemoNodes(text) {
    const frag = document.createDocumentFragment();
    const lines = String(text || '').split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (idx > 0) frag.append(document.createElement('br'));
      const re = /https?:\/\/[^\s<>"']+/gi;
      let last = 0, m;
      while ((m = re.exec(line)) !== null) {
        if (m.index > last) frag.append(document.createTextNode(line.slice(last, m.index)));
        const u = safeHref(m[0]);
        if (u) {
          frag.append(h('a', { href: u, target: '_blank', rel: 'noopener noreferrer nofollow', class: 'ch-link' }, u));
        } else {
          frag.append(document.createTextNode(m[0]));
        }
        last = m.index + m[0].length;
      }
      if (last < line.length) frag.append(document.createTextNode(line.slice(last)));
    });
    return frag;
  }

  // ── 모달 도우미 ──────────────────────────────────────────
  function openModal({ title, body, actions = [], wide = false, onClose }) {
    const overlay = h('div', { class: 'ch-modal-bg', role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
    const close = () => {
      overlay.remove();
      document.removeEventListener('keydown', onKey);
      if (onClose) onClose();
    };
    const onKey = e => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('click', e => {
      if (e.target === overlay) close();
    });
    const box = h('div', { class: 'ch-modal' + (wide ? ' wide' : '') },
      h('div', { class: 'ch-modal-head' },
        h('h3', null, title),
        h('button', { type: 'button', class: 'ch-modal-x', 'aria-label': '닫기', onclick: close }, '×')),
      h('div', { class: 'ch-modal-body' }, body),
      actions.length ? h('div', { class: 'ch-modal-foot' }, ...actions.map(a => a(close))) : null);
    overlay.append(box);
    document.body.append(overlay);
    return { overlay, box, close };
  }

  // ── 아이콘과 펼침 메뉴 (시트 편집기) ──
  const ICONS = {
    undo: 'M9 14 4 9l5-5M4 9h10a5.5 5.5 0 0 1 0 11h-3',
    redo: 'm15 14 5-5-5-5M20 9H10a5.5 5.5 0 0 0 0 11h3',
    bold: 'M7 12h7.5a4 4 0 0 1 0 8H7V4h6.5a4 4 0 0 1 0 8',
    italic: 'M19 4h-9M14 20H5M15 4 9 20',
    underline: 'M6 4v6a6 6 0 0 0 12 0V4M4 21h16',
    strike: 'M16 5H9.5a3 3 0 0 0-2.8 4M13 12c5 0 5 8 0 8H6M4 12h16',
    textColor: 'm6.5 16 5.5-13 5.5 13M8.6 11.5h6.8',
    fill: 'm18 9-7.5-7L3 9.5a1.5 1.5 0 0 0 0 2L7.5 16a1.5 1.5 0 0 0 2 0zM3.5 10.5h13M21 16a1.6 1.6 0 1 1-3.2 0c0-1.2 1.3-1.9 1.6-3.2.3 1.3 1.6 2 1.6 3.2z',
    borderAll: 'M3 3h18v18H3zM12 3v18M3 12h18',
    borderOuter: 'M3 3h18v18H3zM12 7.5v.01M12 12v.01M12 16.5v.01M7.5 12v.01M16.5 12v.01',
    borderBottom: 'M3 21h18M3 3v.01M7.5 3v.01M12 3v.01M16.5 3v.01M21 3v.01M3 7.5v.01M3 12v.01M3 16.5v.01M21 7.5v.01M21 12v.01M21 16.5v.01M12 7.5v.01M12 12v.01M12 16.5v.01M7.5 12v.01M16.5 12v.01',
    borderNone: 'M3 3v.01M7.5 3v.01M12 3v.01M16.5 3v.01M21 3v.01M3 7.5v.01M3 12v.01M3 16.5v.01M21 7.5v.01M21 12v.01M21 16.5v.01M3 21v.01M7.5 21v.01M12 21v.01M16.5 21v.01M21 21v.01M12 7.5v.01M12 12v.01M12 16.5v.01M7.5 12v.01M16.5 12v.01',
    merge: 'M3 4h18v16H3zM3 12h6.5m-2.5-2.5L9.5 12 7 14.5M21 12h-6.5m2.5-2.5L14.5 12l2.5 2.5',
    unmerge: 'M3 4h18v16H3zM12 4v16M9.5 12h-4m1.5-1.5L5.5 12 7 13.5M14.5 12h4M17 10.5l1.5 1.5-1.5 1.5',
    left: 'M3 5h18M3 10h11M3 15h18M3 20h11',
    center: 'M3 5h18M6.5 10h11M3 15h18M6.5 20h11',
    right: 'M3 5h18M10 10h11M3 15h18M10 20h11',
    top: 'M4 4h16M12 20V9m-4 4 4-4 4 4',
    middle: 'M4 12h16M12 2v6.5M9.5 6 12 8.5 14.5 6M12 22v-6.5M9.5 18l2.5-2.5 2.5 2.5',
    bottom: 'M4 20h16M12 4v11m-4-4 4 4 4-4',
    wrap: 'M3 5h18M3 12h14.5a3.5 3.5 0 0 1 0 7H13m2.5-2.5L13 19l2.5 2.5M3 19h6',
    image: 'M3 4h18v16H3zM8.5 10.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M21 16l-5-5L7 20',
    person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0',
    fit: 'M3 4h18v16H3zM8 8h8v8H8z',
    cover: 'M3 4h18v16H3zM7 8V7h2M17 8V7h-2M7 16v1h2M17 16v1h-2',
    table: 'M3 3h18v18H3zM3 9h18M9 3v18',
    rowAbove: 'M3 14h18v6H3zM12 3v7M8.5 6.5h7',
    rowBelow: 'M3 4h18v6H3zM12 14v7M8.5 17.5h7',
    colLeft: 'M14 3h6v18h-6zM3 12h7M6.5 8.5v7',
    colRight: 'M4 3h6v18H4zM14 12h7M17.5 8.5v7',
    trash: 'M4 6h16M9 6V3.5h6V6M6 6l1 15h10l1-15M10 10.5v6M14 10.5v6',
    hide: 'M3 3l18 18M10.5 5.2C17.5 4.3 22 12 22 12a16 16 0 0 1-2.5 3.3M6.5 6.5A15 15 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 5.3-1.6',
    show: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
    role: 'M3 12V4h8l10 10-8 7.5zM7.5 8.5v.01',
    theme: 'M12 3a9 9 0 1 0 0 18c1.6 0 2.1-1.1 1.6-2.3-.6-1.5.3-2.7 1.9-2.7H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10M7.5 11.5v.01M11 7.5v.01M15.5 9v.01',
    erase: 'M6 6l12 12M18 6 6 18',
    pencil: 'M4 20l1-4.5L16.5 4 20 7.5 8.5 19z',
    check: 'm5 12.5 5 5L19.5 7',
  };
  const icon = name => {
    const box = h('span', { class: 'ch-ico', 'aria-hidden': 'true' });
    box.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ICONS[name]}"/></svg>`;   // 위 고정 목록만 들어가요
    return box;
  };

  // 버튼 아래(at을 주면 그 좌표)에 펼치는 메뉴. 한 번에 하나만 열려요
  let openPop = null;
  function popMenu(source, kids, at = null) {
    const wasMine = openPop?.source === source && !at;
    openPop?.close();
    if (wasMine) return;   // 같은 버튼을 다시 누르면 닫기만
    const pop = h('div', { class: 'ch-pop', role: 'menu', popover: 'manual' }, ...kids.filter(Boolean));
    const close = () => {
      if (openPop?.pop !== pop) return;
      openPop = null;
      const hadFocus = pop.contains(document.activeElement);
      pop.remove();
      source.removeAttribute('data-open');
      if (hadFocus && !at && source.isConnected) source.focus({ preventScroll: true });
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('hashchange', close);
    };
    const outside = e => { if (!pop.contains(e.target) && (at || !source.contains(e.target))) close(); };
    const onKey = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step) {
        e.preventDefault();
        const items = [...pop.querySelectorAll('button:not(:disabled)')];
        items[(items.indexOf(document.activeElement) + step + items.length) % items.length]?.focus();
      }
      e.stopPropagation();   // 시트 단축키로 넘어가지 않게
    };
    (source.closest('.ch-root') || document.body).append(pop);
    openPop = { source, pop, close };
    pop.showPopover?.();
    const box = source.getBoundingClientRect();
    const x = at ? at.x : box.left;
    let y = at ? at.y : box.bottom + 4;
    if (y + pop.offsetHeight > innerHeight - 8) y = at ? innerHeight - 8 - pop.offsetHeight : box.top - 4 - pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(x, innerWidth - 8 - pop.offsetWidth)) + 'px';
    pop.style.top = Math.max(8, y) + 'px';
    source.setAttribute('data-open', '');
    pop.querySelector('button')?.focus({ preventScroll: true });
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', close);
    window.addEventListener('hashchange', close);
  }
  const popItem = (ico, label, run, { danger = false, on = false } = {}) => h('button', {
    type: 'button', role: 'menuitem', class: 'ch-pop-item' + (danger ? ' danger' : '') + (on ? ' on' : ''),
    onclick: () => { openPop?.close(); run(); },
  }, icon(ico), h('span', null, label), on ? icon('check') : null);
  const popLine = () => h('hr', { class: 'ch-pop-line' });

  // 칸 이미지 메뉴 내용. value: 지금 칸 값, set: 새 값을 받는 함수
  function cellImageItems(value, set) {
    const rich = parseRich(value);
    const cover = rich?.fit ? rich.fit === 'cover' : rich?.img === PORTRAIT;
    return [
      popItem('image', rich?.img ? '다른 이미지로 바꾸기' : '이미지 넣기', () => openCellImageModal(url => set(richValue({ img: url, fit: 'contain' })))),
      popItem('person', '이 캐릭터의 두상 넣기', () => set(portraitValue), { on: rich?.img === PORTRAIT }),
      ...(rich?.img ? [
        popLine(),
        popItem('fit', '전체가 보이게', () => set(richValue({ ...rich, fit: 'contain' })), { on: !cover }),
        popItem('cover', '칸에 꽉 채우기', () => set(richValue({ ...rich, fit: 'cover' })), { on: cover }),
        popLine(),
        popItem('trash', '이미지 빼기', () => set(''), { danger: true }),
      ] : []),
    ];
  }
  function openCellImageModal(onPick) {
    const picker = imagePicker({ label: '칸에 넣을 이미지' });
    openModal({
      title: '이미지 넣기',
      body: picker.el,
      actions: [
        close => btn('취소', close),
        close => btn('넣기', () => {
          if (!picker.image) { toast('넣을 이미지를 먼저 올려 주세요.', true); return; }
          onPick(picker.image);
          close();
        }, 'solid'),
      ],
    });
  }

  function showLightbox(src, title) {
    if (!src) return;
    const overlay = h('div', { class: 'ch-lightbox', role: 'dialog', 'aria-modal': 'true', 'aria-label': title || '이미지 보기' });
    const close = () => {
      overlay.remove();
      document.removeEventListener('keydown', onKey);
    };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('click', close);
    overlay.append(
      h('button', { type: 'button', class: 'ch-lightbox-x', 'aria-label': '닫기', onclick: close }, '×'),
      h('img', { src, alt: title || '', referrerpolicy: 'no-referrer', onclick: e => e.stopPropagation() }));
    document.body.append(overlay);
  }

  // ── 모듈 A: 0-dependency 시트 파서 ───────────────────────
  async function inflateRaw(compressedBytes) {
    if (typeof DecompressionStream === 'function') {
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      writer.write(compressedBytes);
      writer.close();
      const buf = await new Response(ds.readable).arrayBuffer();
      return new Uint8Array(buf);
    }
    throw new Error('이 브라우저에서는 압축(.xlsx/.zip) 해제를 지원하지 않아요. 최신 브라우저를 사용하거나 .html/.csv로 업로드해 주세요.');
  }

  async function unzipEntries(arrayBuffer) {
    const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // EOCD 탐색 (끝에서 최대 65KB + 22B)
    let eocdOffset = -1;
    const minOff = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= minOff; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset < 0) {
      throw new Error('ZIP 형식이 올바르지 않아요.');
    }
    const totalEntries = dv.getUint16(eocdOffset + 10, true);
    const cdOffset = dv.getUint32(eocdOffset + 16, true);
    const dec = new TextDecoder('utf-8');
    const files = new Map();
    let ptr = cdOffset;
    for (let i = 0; i < totalEntries; i++) {
      if (ptr + 46 > bytes.length || dv.getUint32(ptr, true) !== 0x02014b50) {
        break;
      }
      const method = dv.getUint16(ptr + 10, true);
      const compSize = dv.getUint32(ptr + 20, true);
      const nameLen = dv.getUint16(ptr + 28, true);
      const extraLen = dv.getUint16(ptr + 30, true);
      const commentLen = dv.getUint16(ptr + 32, true);
      const localHeaderOff = dv.getUint32(ptr + 42, true);
      const name = dec.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen)).replace(/\\/g, '/');
      ptr += 46 + nameLen + extraLen + commentLen;

      if (name.endsWith('/')) continue;
      if (localHeaderOff + 30 > bytes.length || dv.getUint32(localHeaderOff, true) !== 0x04034b50) continue;
      const lNameLen = dv.getUint16(localHeaderOff + 26, true);
      const lExtraLen = dv.getUint16(localHeaderOff + 28, true);
      const dataStart = localHeaderOff + 30 + lNameLen + lExtraLen;
      const rawSlice = bytes.subarray(dataStart, dataStart + compSize);
      if (method === 0) {
        files.set(name, new Uint8Array(rawSlice));
      } else if (method === 8) {
        files.set(name, await inflateRaw(rawSlice));
      }
    }
    return files;
  }

  // 경량 순수 JS XML 파서 (브라우저·Node.js 공용)
  function decodeXmlEntities(str) {
    if (str.indexOf('&') < 0) return str;
    return str.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|lt|gt|amp|quot|apos);/g, (_, ent) => {
      if (ent === 'lt') return '<';
      if (ent === 'gt') return '>';
      if (ent === 'amp') return '&';
      if (ent === 'quot') return '"';
      if (ent === 'apos') return "'";
      if (ent.startsWith('#x')) return String.fromCodePoint(parseInt(ent.slice(2), 16));
      if (ent.startsWith('#')) return String.fromCodePoint(parseInt(ent.slice(1), 10));
      return _;
    });
  }

  function localTagName(name) {
    const i = name.indexOf(':');
    return i >= 0 ? name.slice(i + 1) : name;
  }

  function parseXml(xmlText) {
    const root = { tag: '#root', attrs: {}, children: [], text: '' };
    const stack = [root];
    const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<\/([A-Za-z_][\w.:-]*)\s*>|<([A-Za-z_][\w.:-]*)((?:\s+[A-Za-z_][\w.:-]*\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
    let m;
    while ((m = re.exec(xmlText)) !== null) {
      const top = stack[stack.length - 1];
      if (m[1] !== undefined) {
        top.text += m[1];
      } else if (m[2] !== undefined) {
        const closeName = localTagName(m[2]);
        for (let i = stack.length - 1; i > 0; i--) {
          if (stack[i].tag === closeName) {
            stack.length = i;
            break;
          }
        }
      } else if (m[3] !== undefined) {
        const attrs = {};
        if (m[4]) {
          const are = /([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
          let am;
          while ((am = are.exec(m[4])) !== null) {
            attrs[localTagName(am[1])] = decodeXmlEntities(am[2] !== undefined ? am[2] : am[3]);
          }
        }
        const node = { tag: localTagName(m[3]), attrs, children: [], text: '' };
        top.children.push(node);
        if (!m[5]) stack.push(node);
      } else if (m[6] !== undefined) {
        top.text += decodeXmlEntities(m[6]);
      }
    }
    return root;
  }

  const xmlChild = (node, tag) => node?.children?.find(c => c.tag === tag) || null;
  const xmlChildren = (node, tag) => node?.children?.filter(c => c.tag === tag) || [];
  function xmlTextDeep(node) {
    if (!node) return '';
    let s = node.text || '';
    for (const c of node.children || []) {
      if (c.tag === 'rPh') continue; // 일본어 후리가나 보조 노드 제외
      s += xmlTextDeep(c);
    }
    return s;
  }

  // OOXML HLS tint 계산
  function applyTint(hex, tint) {
    const clean = hexColor(hex);
    const t = Number(tint);
    if (!clean || !t || Number.isNaN(t)) return clean;
    let r = parseInt(clean.slice(1, 3), 16) / 255;
    let g = parseInt(clean.slice(3, 5), 16) / 255;
    let b = parseInt(clean.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    if (t < 0) l = l * (1 + t);
    else l = l * (1 - t) + t;
    l = Math.max(0, Math.min(1, l));
    const hue2rgb = (p, q, tt) => {
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 1 / 2) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    };
    if (s === 0) {
      r = g = b = l;
    } else {
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1 / 3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1 / 3);
    }
    const toHex = x => Math.round(x * 255).toString(16).padStart(2, '0');
    return ('#' + toHex(r) + toHex(g) + toHex(b)).toUpperCase();
  }

  function resolveOoxmlColor(node, themeColors, indexedColors) {
    if (!node) return '';
    const a = node.attrs || {};
    let base = '';
    if (a.rgb) {
      const raw = a.rgb.replace(/^#/, '');
      if (raw.length === 8) base = '#' + raw.slice(2).toUpperCase();
      else if (raw.length === 6) base = '#' + raw.toUpperCase();
    } else if (a.theme !== undefined) {
      const idx = Number(a.theme);
      base = themeColors[idx] || '';
    } else if (a.indexed !== undefined) {
      const idx = Number(a.indexed);
      if (idx === 64 || idx === 65) return '';
      const raw = indexedColors[idx] || OOXML_INDEXED[idx] || '';
      base = raw ? '#' + raw.replace(/^#/, '').slice(-6).toUpperCase() : '';
    }
    if (!base) return '';
    if (a.tint !== undefined && Number(a.tint) !== 0) {
      base = applyTint(base, Number(a.tint));
    }
    return base;
  }

  function parseThemeColors(xmlText) {
    const out = ['#000000', '#FFFFFF', '#1F497D', '#EEECE1', '#4F81BD', '#C0504D', '#9BBB59', '#8064A2', '#4BACC6', '#F79646', '#0000FF', '#800080'];
    if (!xmlText) return out;
    const doc = parseXml(xmlText);
    const findClrScheme = n => {
      if (n.tag === 'clrScheme') return n;
      for (const c of n.children || []) {
        const found = findClrScheme(c);
        if (found) return found;
      }
      return null;
    };
    const scheme = findClrScheme(doc);
    if (!scheme) return out;
    const order = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];
    order.forEach((key, idx) => {
      const node = xmlChild(scheme, key);
      if (!node) return;
      const srgb = xmlChild(node, 'srgbClr');
      const sys = xmlChild(node, 'sysClr');
      if (srgb?.attrs?.val) out[idx] = '#' + srgb.attrs.val.toUpperCase();
      else if (sys?.attrs?.lastClr) out[idx] = '#' + sys.attrs.lastClr.toUpperCase();
    });
    return out;
  }

  function borderCssFromOoxml(sideNode, themeColors, indexedColors) {
    if (!sideNode) return '';
    const style = String(sideNode.attrs?.style || '').toLowerCase();
    if (!style || style === 'none') return '';
    const color = resolveOoxmlColor(xmlChild(sideNode, 'color'), themeColors, indexedColors) || '#1F2937';
    if (style === 'medium' || style === 'mediumdashed' || style === 'mediumdashdot') {
      return `2px ${style.includes('dash') ? 'dashed' : 'solid'} ${color}`;
    }
    if (style === 'thick') return `3px solid ${color}`;
    if (style === 'double') return `3px double ${color}`;
    if (style === 'dashed' || style === 'dashdot' || style === 'dashdotdot') return `1px dashed ${color}`;
    if (style === 'dotted' || style === 'hair') return `1px dotted ${color}`;
    return `1px solid ${color}`;
  }

  function parseXlsxStyles(xmlText, themeColors) {
    if (!xmlText) return { cellXfs: [] };
    const doc = parseXml(xmlText);
    const ss = xmlChild(doc, 'styleSheet') || doc;
    const indexedColors = OOXML_INDEXED.slice();
    const customIndexed = xmlChild(xmlChild(ss, 'colors'), 'indexedColors');
    if (customIndexed) {
      xmlChildren(customIndexed, 'rgbColor').forEach((n, i) => {
        if (n.attrs?.rgb) indexedColors[i] = n.attrs.rgb.slice(-6).toUpperCase();
      });
    }

    const fonts = xmlChildren(xmlChild(ss, 'fonts'), 'font').map(f => {
      const sz = xmlChild(f, 'sz');
      const clr = xmlChild(f, 'color');
      const u = xmlChild(f, 'u');
      const b = xmlChild(f, 'b');
      const it = xmlChild(f, 'i');
      const st = xmlChild(f, 'strike');
      return {
        b: !!b && b.attrs?.val !== '0' && b.attrs?.val !== 'false',
        i: !!it && it.attrs?.val !== '0' && it.attrs?.val !== 'false',
        u: !!u && u.attrs?.val !== 'none',
        s: !!st && st.attrs?.val !== '0' && st.attrs?.val !== 'false',
        fs: sz?.attrs?.val ? Math.round(Number(sz.attrs.val) * 1.15) : 0,
        fg: resolveOoxmlColor(clr, themeColors, indexedColors),
      };
    });

    const fills = xmlChildren(xmlChild(ss, 'fills'), 'fill').map(fl => {
      const pf = xmlChild(fl, 'patternFill');
      if (!pf) return '';
      const pt = String(pf.attrs?.patternType || 'none').toLowerCase();
      if (pt === 'none') return '';
      const fg = resolveOoxmlColor(xmlChild(pf, 'fgColor'), themeColors, indexedColors);
      const bg = resolveOoxmlColor(xmlChild(pf, 'bgColor'), themeColors, indexedColors);
      return fg || bg || '';
    });

    const borders = xmlChildren(xmlChild(ss, 'borders'), 'border').map(bd => ({
      bt: borderCssFromOoxml(xmlChild(bd, 'top'), themeColors, indexedColors),
      br: borderCssFromOoxml(xmlChild(bd, 'right'), themeColors, indexedColors),
      bb: borderCssFromOoxml(xmlChild(bd, 'bottom'), themeColors, indexedColors),
      bl: borderCssFromOoxml(xmlChild(bd, 'left'), themeColors, indexedColors),
    }));

    const cellXfs = xmlChildren(xmlChild(ss, 'cellXfs'), 'xf').map(xf => {
      const f = fonts[Number(xf.attrs?.fontId || 0)] || {};
      const bg = fills[Number(xf.attrs?.fillId || 0)] || '';
      const bd = borders[Number(xf.attrs?.borderId || 0)] || {};
      const al = xmlChild(xf, 'alignment');
      const style = {};
      if (bg) style.bg = bg;
      if (f.fg) style.fg = f.fg;
      if (f.b) style.b = true;
      if (f.i) style.i = true;
      if (f.u) style.u = true;
      if (f.s) style.s = true;
      if (f.fs && f.fs !== 12) style.fs = Math.max(8, Math.min(48, f.fs));
      if (al?.attrs?.horizontal) {
        const ha = al.attrs.horizontal.toLowerCase();
        if (['left', 'center', 'right', 'justify'].includes(ha)) style.ha = ha;
      }
      if (al?.attrs?.vertical) {
        const va = al.attrs.vertical.toLowerCase();
        style.va = va === 'center' ? 'middle' : (va === 'top' || va === 'bottom' ? va : 'middle');
      }
      if (al?.attrs?.wrapText === '1' || al?.attrs?.wrapText === 'true') style.wrap = true;
      if (bd.bt) style.bt = bd.bt;
      if (bd.br) style.br = bd.br;
      if (bd.bb) style.bb = bd.bb;
      if (bd.bl) style.bl = bd.bl;
      return style;
    });

    return { cellXfs };
  }

  function resolveZipPath(zip, baseDir, target) {
    const clean = String(target || '').replace(/\\/g, '/');
    if (clean.startsWith('/')) {
      const stripped = clean.slice(1);
      if (zip.has(stripped)) return stripped;
    }
    const parts = (baseDir + '/' + clean).split('/');
    const resolved = [];
    for (const p of parts) {
      if (!p || p === '.') continue;
      if (p === '..') resolved.pop();
      else resolved.push(p);
    }
    const joined = resolved.join('/');
    if (zip.has(joined)) return joined;
    const alt = clean.replace(/^\/+/, '');
    if (zip.has(alt)) return alt;
    return joined;
  }

  function trimAndNormalizeTab(tab) {
    let maxR = 0, maxC = 0;
    for (const [k, cell] of Object.entries(tab.cells || {})) {
      const hasVal = cell.v !== undefined && cell.v !== '';
      const hasStyle = cell.s && Object.keys(cell.s).length > 0;
      if (!hasVal && !hasStyle && !cell.k) {   // 칸ID가 있는 양식의 빈 칸은 값을 넣을 자리라 남겨요
        delete tab.cells[k];
        continue;
      }
      const [r, c] = parseCellKey(k);
      if (r > maxR) maxR = r;
      if (c > maxC) maxC = c;
    }
    for (const m of tab.merges || []) {
      if (m.r + m.rs - 1 > maxR) maxR = m.r + m.rs - 1;
      if (m.c + m.cs - 1 > maxC) maxC = m.c + m.cs - 1;
    }
    tab.rows = Math.max(1, Math.min(MAX_ROWS, maxR + 1));
    tab.cols = Math.max(1, Math.min(MAX_COLS, maxC + 1));
    // 범위 밖 셀/병합 정리
    for (const k of Object.keys(tab.cells)) {
      const [r, c] = parseCellKey(k);
      if (r >= tab.rows || c >= tab.cols) delete tab.cells[k];
    }
    tab.merges = (tab.merges || []).filter(m =>
      m.r >= 0 && m.c >= 0 && m.r < tab.rows && m.c < tab.cols && (m.rs > 1 || m.cs > 1)
    ).map(m => ({
      r: m.r,
      c: m.c,
      rs: Math.min(m.rs, tab.rows - m.r),
      cs: Math.min(m.cs, tab.cols - m.c),
    }));
    const colWidths = [];
    for (let c = 0; c < tab.cols; c++) {
      colWidths.push(Math.max(MIN_CELL, Math.min(600, Math.round(tab.colWidths?.[c] || DEFAULT_COL_W))));
    }
    tab.colWidths = colWidths;
    const rowHeights = [];
    for (let r = 0; r < tab.rows; r++) {
      rowHeights.push(Math.max(MIN_CELL, Math.min(480, Math.round(tab.rowHeights?.[r] || DEFAULT_ROW_H))));
    }
    tab.rowHeights = rowHeights;
    tab.hiddenRows = [...new Set((tab.hiddenRows || []).filter(r => r >= 0 && r < tab.rows))].sort((a, b) => a - b);
    tab.hiddenCols = [...new Set((tab.hiddenCols || []).filter(c => c >= 0 && c < tab.cols))].sort((a, b) => a - b);
    return tab;
  }

  async function parseXlsx(arrayBuffer) {
    const zip = await unzipEntries(arrayBuffer);
    const dec = new TextDecoder('utf-8');
    const readText = path => (zip.has(path) ? dec.decode(zip.get(path)) : '');

    const wbXml = readText('xl/workbook.xml');
    if (!wbXml) throw new Error('.xlsx 파일에 workbook.xml이 없어요.');
    const wbDoc = parseXml(wbXml);
    const relsDoc = parseXml(readText('xl/_rels/workbook.xml.rels'));
    const relMap = {};
    for (const rel of xmlChildren(xmlChild(relsDoc, 'Relationships') || relsDoc, 'Relationship')) {
      if (rel.attrs?.Id && rel.attrs?.Target) relMap[rel.attrs.Id] = rel.attrs.Target;
    }

    const themeColors = parseThemeColors(readText('xl/theme/theme1.xml'));
    const { cellXfs } = parseXlsxStyles(readText('xl/styles.xml'), themeColors);

    const sharedStrings = [];
    const sstXml = readText('xl/sharedStrings.xml');
    if (sstXml) {
      const sstDoc = parseXml(sstXml);
      const sstRoot = xmlChild(sstDoc, 'sst') || sstDoc;
      for (const si of xmlChildren(sstRoot, 'si')) {
        sharedStrings.push(xmlTextDeep(si));
      }
    }

    const sheetsParent = xmlChild(xmlChild(wbDoc, 'workbook') || wbDoc, 'sheets');
    const sheetNodes = xmlChildren(sheetsParent, 'sheet').slice(0, MAX_TABS);
    const tabs = [];

    sheetNodes.forEach((sn, tabIdx) => {
      const name = sn.attrs?.name || ('시트' + (tabIdx + 1));
      const relId = sn.attrs?.id || '';
      const target = relMap[relId];
      if (!target) return;
      const sheetPath = resolveZipPath(zip, 'xl', target);
      const sheetXml = readText(sheetPath);
      if (!sheetXml) return;

      const sDoc = parseXml(sheetXml);
      const ws = xmlChild(sDoc, 'worksheet') || sDoc;
      const colWidths = [];
      const hiddenCols = [];
      const colsNode = xmlChild(ws, 'cols');
      if (colsNode) {
        for (const col of xmlChildren(colsNode, 'col')) {
          const min = Math.max(0, Number(col.attrs?.min || 1) - 1);
          const max = Math.min(MAX_COLS - 1, Number(col.attrs?.max || min + 1) - 1);
          const width = Number(col.attrs?.width || 0);
          const px = width > 0 ? Math.max(MIN_CELL, Math.min(600, Math.round(width * 7.5 + 8))) : DEFAULT_COL_W;
          const hidden = col.attrs?.hidden === '1' || col.attrs?.hidden === 'true';
          for (let c = min; c <= max; c++) {
            colWidths[c] = px;
            if (hidden) hiddenCols.push(c);
          }
        }
      }

      const rowHeights = [];
      const hiddenRows = [];
      const cells = {};
      const sheetData = xmlChild(ws, 'sheetData');
      if (sheetData) {
        for (const row of xmlChildren(sheetData, 'row')) {
          const r = Number(row.attrs?.r || 0) - 1;
          if (r < 0 || r >= MAX_ROWS) continue;
          if (row.attrs?.ht) {
            rowHeights[r] = Math.max(MIN_CELL, Math.min(480, Math.round(Number(row.attrs.ht) * 1.333)));
          }
          if (row.attrs?.hidden === '1' || row.attrs?.hidden === 'true') {
            hiddenRows.push(r);
          }
          for (const cNode of xmlChildren(row, 'c')) {
            const coord = parseCellRef(cNode.attrs?.r);
            if (!coord || coord.r >= MAX_ROWS || coord.c >= MAX_COLS) continue;
            const t = cNode.attrs?.t || '';
            const sIdx = cNode.attrs?.s !== undefined ? Number(cNode.attrs.s) : -1;
            const style = (sIdx >= 0 && cellXfs[sIdx]) ? deepClone(cellXfs[sIdx]) : {};

            let val = '';
            if (t === 's') {
              const vNode = xmlChild(cNode, 'v');
              if (vNode) {
                const idx = Number(vNode.text);
                val = sharedStrings[idx] !== undefined ? String(sharedStrings[idx]) : '';
              }
            } else if (t === 'inlineStr') {
              val = xmlTextDeep(xmlChild(cNode, 'is'));
            } else if (t === 'b') {
              const vNode = xmlChild(cNode, 'v');
              val = vNode && vNode.text === '1' ? 'TRUE' : 'FALSE';
            } else {
              const vNode = xmlChild(cNode, 'v');
              val = vNode ? String(vNode.text) : '';
            }

            if (val === '' && Object.keys(style).length === 0) continue;
            const entry = { v: val, o: [tabIdx, coord.r, coord.c], ov: val, role: 'auto' };
            if (Object.keys(style).length > 0) entry.s = style;
            cells[cellKey(coord.r, coord.c)] = entry;
          }
        }
      }

      const merges = [];
      const mergesNode = xmlChild(ws, 'mergeCells');
      if (mergesNode) {
        for (const mc of xmlChildren(mergesNode, 'mergeCell')) {
          const ref = String(mc.attrs?.ref || '');
          const parts = ref.split(':');
          if (parts.length !== 2) continue;
          const a = parseCellRef(parts[0]);
          const b = parseCellRef(parts[1]);
          if (!a || !b) continue;
          merges.push({
            r: Math.min(a.r, b.r),
            c: Math.min(a.c, b.c),
            rs: Math.abs(b.r - a.r) + 1,
            cs: Math.abs(b.c - a.c) + 1,
          });
        }
      }

      tabs.push(trimAndNormalizeTab({
        name,
        origName: name,
        origIndex: tabIdx,
        rows: 1,
        cols: 1,
        colWidths,
        rowHeights,
        hiddenRows,
        hiddenCols,
        merges,
        cells,
      }));
    });

    if (!tabs.length) throw new Error('.xlsx 파일에서 읽을 수 있는 시트를 찾지 못했어요.');
    return { version: 1, source: 'xlsx', theme: defaultTheme(), tabs };
  }

  // HTML CSS 규칙 파서 (구글 시트 HTML 내보내기용)
  function parseCssClassMap(cssText) {
    const map = {};
    if (!cssText) return map;
    const cleaned = String(cssText).replace(/\/\*[\s\S]*?\*\//g, '');
    const re = /([^{}]+)\{([^{}]+)\}/g;
    let m;
    while ((m = re.exec(cleaned)) !== null) {
      const selectors = m[1].split(',');
      const decls = parseInlineStyle(m[2]);
      if (Object.keys(decls).length === 0) continue;
      for (const rawSel of selectors) {
        const clsMatch = rawSel.trim().match(/\.([A-Za-z0-9_-]+)\s*$/);
        if (!clsMatch) continue;
        const name = clsMatch[1];
        map[name] = Object.assign({}, map[name] || {}, decls);
      }
    }
    return map;
  }

  function parseInlineStyle(styleStr) {
    const out = {};
    for (const part of String(styleStr || '').split(';')) {
      const i = part.indexOf(':');
      if (i < 0) continue;
      const prop = part.slice(0, i).trim().toLowerCase();
      const val = part.slice(i + 1).trim();
      if (prop && val) out[prop] = val;
    }
    return out;
  }

  function cssDeclsToCellStyle(decls) {
    const s = {};
    const bg = hexColor(decls['background-color'] || decls['background']);
    if (bg && bg !== 'TRANSPARENT') s.bg = bg;
    const fg = hexColor(decls['color']);
    if (fg) s.fg = fg;
    const fw = String(decls['font-weight'] || '').toLowerCase();
    if (fw === 'bold' || Number(fw) >= 600) s.b = true;
    if (String(decls['font-style'] || '').toLowerCase() === 'italic') s.i = true;
    const td = String(decls['text-decoration'] || '').toLowerCase();
    if (td.includes('underline')) s.u = true;
    if (td.includes('line-through')) s.s = true;
    if (decls['font-size']) {
      const fm = String(decls['font-size']).match(/^([\d.]+)\s*(pt|px)?$/i);
      if (fm) {
        const num = Number(fm[1]);
        const px = Math.round(((fm[2] || '').toLowerCase() === 'pt' ? num * 4 / 3 : num) * 10) / 10;
        if (px >= 4 && px <= 120) s.fs = px;
      }
    }
    const font = String(decls['font-family'] || '').split(',')[0].replace(/["']/g, '').trim().replace(/^docs-/, '');
    if (/^[\p{L}\d _-]{1,50}$/u.test(font) && font !== 'Arial') s.ff = font;
    const ta = String(decls['text-align'] || '').toLowerCase();
    if (['left', 'center', 'right', 'justify'].includes(ta)) s.ha = ta;
    const va = String(decls['vertical-align'] || '').toLowerCase();
    if (['top', 'middle', 'bottom'].includes(va)) s.va = va;
    const ws = String(decls['white-space'] || '').toLowerCase();
    if (ws === 'normal') s.wrap = true;
    if (ws === 'nowrap') s.nw = true;

    const normBorder = v => {
      if (!v) return '';
      const str = String(v).trim();
      if (/^(none|0)$/i.test(str) || /transparent/i.test(str)) return '';
      const bm = str.match(/([\d.]+px)\s+(solid|dashed|dotted|double)\s+(.+)/i);
      if (bm) {
        const c = hexColor(bm[3].trim(), '#1F2937');
        return `${bm[1]} ${bm[2].toLowerCase()} ${c}`;
      }
      return '';
    };
    const allB = normBorder(decls['border']);
    if (allB) { s.bt = allB; s.br = allB; s.bb = allB; s.bl = allB; }
    const bt = normBorder(decls['border-top']); if (bt) s.bt = bt;
    const br = normBorder(decls['border-right']); if (br) s.br = br;
    const bb = normBorder(decls['border-bottom']); if (bb) s.bb = bb;
    const bl = normBorder(decls['border-left']); if (bl) s.bl = bl;
    return s;
  }

  // <td> → 칸 값. 부분 서식·링크·이미지·체크박스를 살려요.
  function extractCellValue(td, base) {
    const img = td.querySelector('img');
    if (img) {
      const box = img.parentElement;
      return richValue({
        img: decodeURI(img.getAttribute('src') || ''),
        w: parseInt(box?.style?.width || '0', 10) || 0,
        h: parseInt(box?.style?.height || '0', 10) || 0,
        pos: /right|left/.exec(img.style.objectPosition)?.[0] || '',
      });
    }
    const runs = [];
    const push = (text, st) => {
      const last = runs[runs.length - 1];
      if (last && JSON.stringify(last[1]) === JSON.stringify(st)) last[0] += text;
      else runs.push([text, st]);
    };
    const walk = (node, st) => {
      if (node.nodeType === 3) { push((node.nodeValue || '').replace(/\u00A0/g, ' '), st); return; }
      if (node.nodeType !== 1) return;
      const tag = node.tagName.toLowerCase();
      if (tag === 'br') { push('\n', st); return; }
      if (tag === 'svg') {
        const ref = node.querySelector('use')?.getAttribute('href') || '';
        if (ref.includes('checkbox')) push(ref.includes('unchecked') ? CHECK_OFF : CHECK_ON, st);
        return;
      }
      let next = st;
      if (tag === 'span' || tag === 'a') {
        const own = cssDeclsToCellStyle(parseInlineStyle(node.getAttribute('style') || ''));
        next = { ...st };
        for (const key of ['fg', 'b', 'i', 'u', 's', 'fs', 'ff']) if (own[key] !== undefined && own[key] !== base[key]) next[key] = own[key];
        const href = tag === 'a' ? safeHref(node.getAttribute('href')) : '';
        if (href) next.href = href;
      }
      for (const child of node.childNodes) walk(child, next);
      if (tag === 'p' || tag === 'div') push('\n', st);
    };
    for (const child of td.childNodes) walk(child, {});
    while (runs.length && !runs[0][0].trim()) runs.shift();
    while (runs.length && !runs[runs.length - 1][0].trim()) runs.pop();
    if (!runs.length) return '';
    runs[0][0] = runs[0][0].trimStart();
    runs[runs.length - 1][0] = runs[runs.length - 1][0].trimEnd();
    return runs.some(run => Object.keys(run[1]).length) ? richValue({ rt: runs }) : runs.map(run => run[0]).join('');
  }

  function parseHtmlTab(htmlText, extraCss, tabName, tabIdx, customDOMParser) {
    const ParserCtor = customDOMParser || (typeof DOMParser !== 'undefined' ? DOMParser : null);
    if (!ParserCtor) throw new Error('HTML 파싱에는 DOMParser가 필요해요.');
    const doc = new ParserCtor().parseFromString(String(htmlText || ''), 'text/html');
    let cssText = String(extraCss || '');
    doc.querySelectorAll('style').forEach(st => { cssText += '\n' + (st.textContent || ''); });
    const classMap = parseCssClassMap(cssText);

    const table = doc.querySelector('table');
    if (!table) throw new Error('HTML 파일에서 표(<table>)를 찾지 못했어요.');

    const colWidths = [];
    const cols = table.querySelectorAll('col');
    cols.forEach((col, i) => {
      const w = parseInt(col.style?.width || col.getAttribute('width') || '0', 10);
      if (w > 0 && i < MAX_COLS) colWidths[i] = Math.max(MIN_CELL, Math.min(600, w));
    });

    // 구글 시트 내보내기에는 행·열 머리글(A B C, 1 2 3)과 틀 고정 손잡이가 표 안에 섞여 있어요.
    // 내용 칸은 항상 <td>라서 <th>는 전부 건너뛰고, 열 너비만 머리글에서 읽어요.
    const isGoogle = table.classList.contains('waffle');
    const chromeCell = el => isGoogle && (el.tagName.toLowerCase() === 'th' || el.classList.contains('freezebar-cell'));
    if (isGoogle) {
      [...table.querySelectorAll('thead th')].filter(th => /C\d+$/.test(th.id)).slice(0, MAX_COLS).forEach((th, i) => {
        colWidths[i] = Math.max(MIN_CELL, Math.min(600, parseInt(th.style?.width || '0', 10) || 100));
      });
    }

    const occupied = new Set();
    const cells = {};
    const merges = [];
    const rowHeights = [];
    const trs = [...table.querySelectorAll('tr')].filter(tr =>
      !isGoogle || !(tr.closest('thead') || tr.querySelector('.freezebar-horizontal-handle')));

    let r = 0;
    for (const tr of trs) {
      if (r >= MAX_ROWS) break;
      const rh = parseInt(tr.style?.height || tr.getAttribute('height') || '0', 10);
      if (isGoogle) rowHeights[r] = 20;   // 높이를 안 적은 행의 구글 기본값
      if (rh > 0) rowHeights[r] = Math.max(MIN_CELL, Math.min(480, rh));
      let c = 0;
      const tds = [...tr.querySelectorAll(':scope > td, :scope > th')].filter(el => !chromeCell(el));
      for (const td of tds) {
        while (occupied.has(cellKey(r, c))) c++;
        if (c >= MAX_COLS) break;
        const rs = Math.max(1, Math.min(MAX_ROWS - r, parseInt(td.getAttribute('rowspan') || '1', 10) || 1));
        const cs = Math.max(1, Math.min(MAX_COLS - c, parseInt(td.getAttribute('colspan') || '1', 10) || 1));
        for (let dr = 0; dr < rs; dr++) {
          for (let dc = 0; dc < cs; dc++) {
            occupied.add(cellKey(r + dr, c + dc));
          }
        }
        if (rs > 1 || cs > 1) merges.push({ r, c, rs, cs });

        const mergedDecls = {};
        if (td.className && typeof td.className === 'string') {
          for (const cls of td.className.split(/\s+/)) {
            if (classMap[cls]) Object.assign(mergedDecls, classMap[cls]);
          }
        }
        Object.assign(mergedDecls, parseInlineStyle(td.getAttribute('style') || ''));
        const style = cssDeclsToCellStyle(mergedDecls);
        if (td.tagName.toLowerCase() === 'th' && !style.b) style.b = true;
        const soft = td.querySelector('.softmerge-inner');   // 옆 빈 칸으로 넘쳐 보이는 글자
        if (soft) style.sm = [parseInt(soft.style.width, 10) || 0, parseInt(soft.style.left, 10) || 0];
        const val = extractCellValue(td, style);
        if (val !== '' || Object.keys(style).length > 0) {
          const entry = { v: val, o: [tabIdx, r, c], ov: val, role: 'auto' };
          if (Object.keys(style).length > 0) entry.s = style;
          cells[cellKey(r, c)] = entry;
        }
        c += cs;
      }
      r++;
    }

    return trimAndNormalizeTab(dropBlankEdges({
      name: tabName || ('시트' + (tabIdx + 1)),
      origName: tabName || ('시트' + (tabIdx + 1)),
      origIndex: tabIdx,
      rows: 1,
      cols: 1,
      colWidths,
      rowHeights,
      hiddenRows: [],
      hiddenCols: [],
      merges,
      cells,
    }));
  }

  // 내보낸 HTML은 안 쓰는 빈 줄(보통 1000행)까지 들어 있어서, 글자·배경·테두리가 없는 아래쪽/오른쪽 끝을 잘라요.
  function dropBlankEdges(tab) {
    const seen = cell => cell.v || ['bt', 'br', 'bb', 'bl'].some(k => cell.s?.[k]) || (cell.s?.bg && cell.s.bg !== '#FFFFFF');
    let lastR = 0, lastC = 0;
    for (const [k, cell] of Object.entries(tab.cells)) {
      if (!seen(cell)) continue;
      const [r, c] = parseCellKey(k);
      const m = tab.merges.find(x => x.r === r && x.c === c);
      lastR = Math.max(lastR, r + (m ? m.rs - 1 : 0));
      lastC = Math.max(lastC, c + (m ? m.cs - 1 : 0));
    }
    const inside = (r, c) => r <= lastR && c <= lastC;
    return {
      ...tab,
      cells: Object.fromEntries(Object.entries(tab.cells).filter(([k]) => inside(...parseCellKey(k)))),
      merges: tab.merges.filter(m => inside(m.r, m.c)),
    };
  }

  async function parseHtmlZip(arrayBuffer, customDOMParser) {
    const zip = await unzipEntries(arrayBuffer);
    const dec = new TextDecoder('utf-8');
    let extraCss = '';
    const htmlEntries = [];
    for (const [name, data] of zip.entries()) {
      const low = name.toLowerCase();
      if (low.endsWith('.css')) extraCss += '\n' + dec.decode(data);
      else if (low.endsWith('.html') || low.endsWith('.htm')) htmlEntries.push([name, dec.decode(data)]);
    }
    htmlEntries.sort((a, b) => a[0].localeCompare(b[0], 'ko'));
    if (!htmlEntries.length) throw new Error('ZIP 파일 안에 시트 HTML 파일이 없어요.');
    const tabs = htmlEntries.slice(0, MAX_TABS).map(([name, html], idx) => {
      const base = name.split('/').pop().replace(/\.(html?|htm)$/i, '');
      return parseHtmlTab(html, extraCss, base || ('시트' + (idx + 1)), idx, customDOMParser);
    });
    return { version: 1, source: 'html', theme: googleHtmlTheme(htmlEntries[0][1]), tabs };
  }

  function parseDelimited(text, delimiter = ',', tabName = '시트1') {
    const clean = String(text || '').replace(/^\uFEFF/, '');
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inQuotes) {
        if (ch === '"') {
          if (clean[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field);
        field = '';
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && clean[i + 1] === '\n') i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    if (field !== '' || row.length > 0) {
      row.push(field);
      rows.push(row);
    }

    const cells = {};
    rows.slice(0, MAX_ROWS).forEach((cols, r) => {
      cols.slice(0, MAX_COLS).forEach((val, c) => {
        if (val === '') return;
        cells[cellKey(r, c)] = { v: val, o: [0, r, c], ov: val, role: 'auto' };
      });
    });

    const tab = trimAndNormalizeTab({
      name: tabName,
      origName: tabName,
      origIndex: 0,
      rows: 1,
      cols: 1,
      colWidths: [],
      rowHeights: [],
      hiddenRows: [],
      hiddenCols: [],
      merges: [],
      cells,
    });
    return { version: 1, source: delimiter === '\t' ? 'tsv' : 'csv', theme: defaultTheme(), tabs: [tab] };
  }

  async function parseSheetBuffer(buffer, filename = '') {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const low = String(filename || '').toLowerCase();
    const isZip = bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4B;

    if (isZip || low.endsWith('.xlsx') || low.endsWith('.zip')) {
      const zip = await unzipEntries(bytes);
      if (zip.has('xl/workbook.xml')) {
        return parseXlsx(bytes);
      }
      for (const name of zip.keys()) {
        if (/\.html?$/i.test(name)) {
          return parseHtmlZip(bytes);
        }
      }
      throw new Error('지원하지 않는 ZIP 형식이에요. 구글 시트에서 Excel(.xlsx) 또는 웹페이지(.html, 압축됨)로 내보내기해 주세요.');
    }

    const text = new TextDecoder('utf-8').decode(bytes);
    const tabName = String(filename || '시트1').replace(/^.*[\\/]/, '').replace(/\.(html?|csv|tsv)$/i, '') || '시트1';
    if (low.endsWith('.html') || low.endsWith('.htm') || /<table[\s>]/i.test(text)) {
      return {
        version: 1,
        source: 'html',
        theme: /class="waffle/.test(text) ? googleHtmlTheme(text) : defaultTheme(),
        tabs: [parseHtmlTab(text, '', tabName, 0)],
      };
    }
    if (low.endsWith('.tsv')) return parseDelimited(text, '\t', tabName);
    return parseDelimited(text, ',', tabName);
  }

  // 올린 파일(들)을 열어 탭 목록만 먼저 보여주고, 고른 탭만 읽어요. (한 파일에 캐릭터가 탭마다 들어 있는 경우가 많아요)
  // ZIP·XLSX·HTML은 파일 이름이 아니라 내용으로 구분해요. 압축을 푼 HTML과 이미지를 함께 골라도 돼요.
  async function openSheetSource(files) {
    const base = name => name.split('/').pop();
    const byName = (a, b) => a[0].localeCompare(b[0], 'ko', { numeric: true });
    const fromHtml = (entries, css, images) => ({
      images,
      tabs: entries.sort(byName).map(([name]) => base(name).replace(/\.html?$/i, '')),
      read: async picks => {
        const texts = await Promise.all(picks.map(i => entries[i][1]()));
        return {
          version: 1, source: 'html', theme: googleHtmlTheme(texts[0]),
          tabs: texts.map((text, i) => parseHtmlTab(text, css, base(entries[picks[i]][0]).replace(/\.html?$/i, ''), i)),
        };
      },
    });
    if (files.length === 1) {
      const bytes = new Uint8Array(await files[0].arrayBuffer());
      if (bytes[0] === 0x50 && bytes[1] === 0x4B) {
        const zip = await unzipEntries(bytes);
        const html = [...zip].filter(([name]) => /\.html?$/i.test(name));
        if (!zip.has('xl/workbook.xml') && html.length) {
          const dec = new TextDecoder();
          const images = new Map([...zip].filter(([name]) => /\.(jpe?g|png|gif|webp)$/i.test(name))
            .map(([name, data]) => [base(name), new File([data], base(name), { type: /\.jpe?g$/i.test(name) ? 'image/jpeg' : 'image/' + name.split('.').pop().toLowerCase() })]));
          return fromHtml(html.map(([name, data]) => [name, async () => dec.decode(data)]), '', images);
        }
      }
      const doc = await parseSheetBuffer(bytes, files[0].name || 'sheet');
      return {
        images: new Map(),
        tabs: doc.tabs.map(t => t.name),
        read: async picks => ({ ...doc, tabs: picks.map((p, i) => ({ ...deepClone(doc.tabs[p]), origIndex: i })).map((tab, i) => reindexTab(tab, i)) }),
      };
    }
    const html = files.filter(f => /\.html?$/i.test(f.name));
    const pics = files.filter(f => /^image\//.test(f.type));
    if (!html.length || html.length + pics.length !== files.length) throw new Error('여러 개를 고를 때는 HTML 파일(과 그 이미지)만 함께 올릴 수 있어요.');
    return fromHtml(html.map(f => [f.name, () => f.text()]), '', new Map(pics.map(f => [f.name, f])));
  }

  // 통합 문서에서 일부 탭만 고르면 칸의 원본 좌표(o)도 새 탭 번호로 맞춰요
  function reindexTab(tab, index) {
    Object.values(tab.cells).forEach(cell => { if (Array.isArray(cell.o)) cell.o = [index, cell.o[1], cell.o[2]]; });
    return tab;
  }

  // 시트 안 이미지는 서버에 올리고 주소로 바꿔요. 파일이 없으면(HTML만 올린 경우) 빈 칸으로 둬요.
  const localImages = doc => doc.tabs.flatMap(tab => Object.values(tab.cells)).filter(cell => /^resources\//.test(parseRich(cell.v)?.img || ''));
  async function uploadSheetImages(doc, images, onProgress) {
    const cells = localImages(doc);
    let done = 0;
    for (const cell of cells) {
      const rich = parseRich(cell.v);
      const file = images.get(rich.img.split('/').pop());
      onProgress(++done, cells.length);
      const url = file ? (await uploadFile(file, () => {})).url : '';
      cell.v = url ? richValue({ ...rich, img: url }) : '';
      cell.ov = cell.v;
    }
  }

  // ── 모듈 B: 프리셋 양식 생성 & 데이터만 반영 머지 엔진 ──
  // 저장용 압축: 같은 서식은 styles에 한 번만 두고, 기본값(빈 칸·원래 좌표·기본 칸ID)은 생략해요.
  function packDoc(source) {
    const doc = createPresetTemplate(source);
    const styles = [];
    const styleIdx = new Map();
    const styleRef = st => {
      const json = JSON.stringify(st);
      if (!styleIdx.has(json)) { styleIdx.set(json, styles.length); styles.push(st); }
      return styleIdx.get(json);
    };
    const tabs = doc.tabs.map(tab => {
      const { covered } = buildMergeMaps(tab);
      const cells = {};
      for (const [pos, cell] of Object.entries(tab.cells)) {
        const base = [tab.origIndex, ...parseCellKey(pos)];
        const out = {};
        const v = cell.v ?? '';
        if (v !== '') out.v = v;
        if (cell.s && Object.keys(cell.s).length) out.s = styleRef(cell.s);
        if (cell.role !== 'auto') out.role = cell.role;
        if (cell.ov !== v) out.ov = cell.ov;
        if (cell.o.join() !== base.join()) out.o = cell.o;
        if (cell.k !== base.join(':')) out.k = cell.k;
        if (Object.keys(out).length || covered.has(pos)) cells[pos] = out;
      }
      return { ...tab, cells };
    });
    return { version: 1, packed: 1, keyed: true, source: doc.source, theme: doc.theme, styles, tabs };
  }

  function unpackDoc({ styles = [], packed, ...doc }) {
    return {
      ...doc,
      tabs: doc.tabs.map((tab, idx) => {
        const origIndex = tab.origIndex ?? idx;
        const { covered } = buildMergeMaps(tab);
        const cells = {};
        for (let r = 0; r < tab.rows; r++) {
          for (let c = 0; c < tab.cols; c++) {
            const pos = cellKey(r, c);
            const raw = tab.cells?.[pos];
            if (!raw && covered.has(pos)) continue;
            const v = raw?.v ?? '';
            const cell = { v, ov: raw?.ov ?? v, o: raw?.o ?? [origIndex, r, c], k: raw?.k ?? `${origIndex}:${r}:${c}`, role: raw?.role ?? 'auto' };
            if (styles[raw?.s]) cell.s = { ...styles[raw.s] };
            cells[pos] = cell;
          }
        }
        return { ...tab, origIndex, cells };
      }),
    };
  }

  function normalizeDoc(doc) {
    const base = doc?.packed ? unpackDoc(deepClone(doc)) : deepClone(doc || {});
    if (!base.theme) base.theme = defaultTheme();
    base.version = 1;
    base.tabs = Array.isArray(base.tabs) && base.tabs.length
      ? base.tabs.map((t, idx) => {
        t.name = t.name || ('시트' + (idx + 1));
        if (t.origName === undefined) t.origName = t.name;
        if (t.origIndex === undefined) t.origIndex = idx;
        if (!t.cells) t.cells = {};
        if (!Array.isArray(t.merges)) t.merges = [];
        return trimAndNormalizeTab(t);
      })
      : [trimAndNormalizeTab({ name: '시트1', origName: '시트1', origIndex: 0, rows: 10, cols: 6, colWidths: [], rowHeights: [], hiddenRows: [], hiddenCols: [], merges: [], cells: {} })];
    return base;
  }

  // 모든 칸에 고유한 칸ID(k)를 붙여요. 행·열을 옮겨도 ID는 그대로라, 캐릭터 값이 엉뚱한 칸으로 밀리지 않아요.
  // 기본 ID는 원본 좌표(탭:행:열)이고, 이미 ID가 붙은 양식에 새로 넣은 칸은 겹치지 않는 임의 ID를 받아요.
  // api.php의 character_template_cells와 규칙이 같아야 해요.
  function createPresetTemplate(sheetDoc) {
    const doc = normalizeDoc(sheetDoc);
    const keyed = doc.keyed === true;
    const used = new Set();
    doc.tabs.forEach(tab => Object.values(tab.cells).forEach(cell => {
      if (cell.k && !used.has(cell.k)) used.add(cell.k);
      else delete cell.k;
    }));
    const NO_SOURCE = [-1, -1, -1];
    doc.tabs.forEach((tab, tabIdx) => {
      const { covered } = buildMergeMaps(tab);
      for (let r = 0; r < tab.rows; r++) {
        for (let c = 0; c < tab.cols; c++) {
          const pos = cellKey(r, c);
          if (!tab.cells[pos] && !covered.has(pos)) tab.cells[pos] = { v: '' };
        }
      }
      for (const [pos, cell] of Object.entries(tab.cells)) {
        const [r, c] = parseCellKey(pos);
        cell.v = cell.v ?? '';
        if (cell.ov === undefined) cell.ov = cell.v;
        if (!['auto', 'data', 'fixed'].includes(cell.role)) cell.role = 'auto';
        const hasSource = Array.isArray(cell.o) && cell.o.length === 3;
        if (cell.k) {
          if (!hasSource) cell.o = NO_SOURCE.slice();
          continue;
        }
        if (!keyed) {
          if (!hasSource) cell.o = [tab.origIndex, r, c];
          cell.k = cell.o.join(':');
          if (used.has(cell.k)) {
            cell.o = NO_SOURCE.slice();
            cell.k = `x@${tabIdx}:${r}:${c}`;
          }
        } else {
          cell.o = NO_SOURCE.slice();
          cell.k = 'n' + Math.random().toString(36).slice(2, 12);
        }
        used.add(cell.k);
      }
    });
    doc.keyed = true;
    return doc;
  }

  const eachCell = (doc, fn) => doc.tabs.forEach(tab => Object.entries(tab.cells).forEach(([pos, cell]) => fn(cell, pos, tab)));

  // 스포일러 칸: 서식의 sp로 표시해요. 양식에 연결된 시트는 양식과 다를 때만 값 목록에 '칸ID:sp' = '1' | '0'으로 적어 둬요
  const spoilerKey = k => k + ':sp';
  function setSpoiler(cell, on) {
    if (on) cell.s = { ...cell.s, sp: true };
    else if (cell.s) delete cell.s.sp;
  }

  // 양식 + 캐릭터 값 → 화면에 보일 시트
  function composeSheet(template, values) {
    const doc = createPresetTemplate(template);
    eachCell(doc, cell => {
      if (Object.hasOwn(values, cell.k)) cell.v = values[cell.k];
      if (Object.hasOwn(values, spoilerKey(cell.k))) setSpoiler(cell, values[spoilerKey(cell.k)] === '1');
    });
    return doc;
  }

  // 시트에서 양식과 다른 칸만 뽑아요 (캐릭터에 저장되는 전부)
  function extractValues(template, sheet) {
    const current = new Map();
    eachCell(createPresetTemplate(sheet), cell => current.set(cell.k, cell));
    const values = {};
    eachCell(createPresetTemplate(template), cell => {
      const now = current.get(cell.k);
      if (!now) return;
      if (now.v !== cell.v) values[cell.k] = now.v;
      if (!!now.s?.sp !== !!cell.s?.sp) values[spoilerKey(cell.k)] = now.s?.sp ? '1' : '0';
    });
    return values;
  }

  // 업로드로 값이 달라진 일반 칸은 "데이터 칸"으로 기억해서, 값 수정 때 라벨과 구분해요
  function learnDataCells(template, values) {
    const doc = createPresetTemplate(template);
    let learned = 0;
    eachCell(doc, cell => {
      if (cell.role === 'auto' && Object.hasOwn(values, cell.k)) { cell.role = 'data'; learned++; }
    });
    return { doc, learned };
  }

  // 업로드한 시트가 이 양식과 같은 폼인지: 데이터 칸을 뺀 글자들이 같은 자리에 얼마나 그대로 있는지(score 0~1)
  // lost: 글자가 있는데 양식에 자리가 없어 저장되지 않을 칸 수
  const SAME_FORM_SCORE = 0.25;
  function compareWithTemplate(template, uploaded) {
    const tpl = createPresetTemplate(template);
    const inc = normalizeDoc(uploaded);
    const tabFor = pTab => inc.tabs.find(t => t.name.trim() === String(pTab.origName).trim()) || inc.tabs[pTab.origIndex] || null;
    const mapped = new Set();
    let same = 0, total = 0, lost = 0;
    eachCell(tpl, (cell, pos, tab) => {
      const src = tabFor(tab);
      if (!src || cell.o[0] < 0) return;
      const at = cellKey(cell.o[1], cell.o[2]);
      mapped.add(inc.tabs.indexOf(src) + '|' + at);
      if (cell.role === 'data') return;
      const now = src.cells[at]?.v ?? '';
      if (!now && !cell.ov) return;
      total++;
      if (now === cell.ov) same++;
    });
    const extraTabs = [];   // 양식에 아예 없는 탭
    inc.tabs.forEach((tab, i) => {
      const filled = Object.entries(tab.cells).filter(([, cell]) => cell.v).map(([pos]) => mapped.has(i + '|' + pos));
      lost += filled.filter(ok => !ok).length;
      if (filled.length && !filled.includes(true)) extraTabs.push(tab.name);
    });
    return { score: total + lost ? same / (total + lost) : 0, lost, extraTabs };
  }

  // 화면에 보이는 모습이 완전히 같은지 (예전 방식으로 저장된 시트를 양식 연결로 바꿔도 되는지 확인)
  function sameLook(a, b) {
    const look = doc => JSON.stringify([doc.theme, doc.tabs.map(t => [t.name, t.rows, t.cols, t.colWidths, t.rowHeights, t.hiddenRows, t.hiddenCols, t.merges,
      Object.keys(t.cells).sort().map(pos => [pos, t.cells[pos].v, Object.entries(t.cells[pos].s || {}).sort()])])]);
    return look(createPresetTemplate(a)) === look(createPresetTemplate(b));
  }

  // 서버에서 받은 캐릭터 → { template: 연결된 양식(없으면 null), sheet: 보일 시트 }
  function hydrateSheet(entry) {
    if (entry.template) {
      const template = createPresetTemplate(entry.template);
      return { ...entry, template, sheet: composeSheet(template, entry.sheet_values || {}) };
    }
    return { ...entry, template: null, sheet: entry.sheet?.tabs?.length ? createPresetTemplate(entry.sheet) : null };
  }

  function applyDataToPreset(presetTemplate, uploadedDoc) {
    const result = createPresetTemplate(presetTemplate);
    const incoming = normalizeDoc(uploadedDoc);

    // 업로드 시트에서 (origTabIdx, r, c) 및 이름별 값 룩업 테이블 생성
    const lookupByIndex = new Map();
    const lookupByName = new Map();
    incoming.tabs.forEach((uTab, uIdx) => {
      const m = new Map();
      for (const [k, cell] of Object.entries(uTab.cells || {})) {
        const [r, c] = parseCellKey(k);
        m.set(r + ',' + c, cell.v ?? '');
      }
      lookupByIndex.set(uIdx, m);
      if (uTab.name) lookupByName.set(uTab.name.trim(), m);
      if (uTab.origName) lookupByName.set(uTab.origName.trim(), m);
    });

    let updatedCells = 0;
    let totalChecked = 0;
    let matchedLabels = 0;
    let totalLabels = 0;

    result.tabs.forEach((pTab, pIdx) => {
      const origIdx = Number.isInteger(pTab.origIndex) ? pTab.origIndex : pIdx;
      const srcTab =
        (pTab.origName && lookupByName.get(pTab.origName.trim())) ||
        (pTab.name && lookupByName.get(pTab.name.trim())) ||
        lookupByIndex.get(origIdx) ||
        lookupByIndex.get(pIdx) ||
        null;
      if (!srcTab) return;

      for (const [k, cell] of Object.entries(pTab.cells || {})) {
        const [r, c] = parseCellKey(k);
        const o = Array.isArray(cell.o) && cell.o.length === 3 ? cell.o : [origIdx, r, c];
        const coordKey = o[1] + ',' + o[2];
        const altTab = o[0] !== origIdx ? lookupByIndex.get(o[0]) : srcTab;
        const activeSrc = altTab || srcTab;
        const newVal = activeSrc.has(coordKey) ? activeSrc.get(coordKey) : '';
        const origVal = cell.ov !== undefined ? String(cell.ov) : '';
        const role = cell.role || 'auto';

        totalChecked++;
        if (role === 'fixed') {
          totalLabels++;
          if (newVal === origVal) matchedLabels++;
          continue;
        }
        if (role === 'data') {
          if (cell.v !== newVal) updatedCells++;
          cell.v = newVal;
          continue;
        }
        // role === 'auto': 원본값과 다르면 데이터 칸 → 새 값 반영, 같으면 라벨/고정값 → 프리셋 값 유지
        totalLabels++;
        // 양식에서 예시 값을 지운 칸은 라벨이 아니라 값 칸으로 보고, 같은 값이 다시 올라와도 받아요
        if (newVal !== origVal || (cell.v === '' && newVal !== '')) {
          if (cell.v !== newVal) updatedCells++;
          cell.v = newVal;
        } else {
          matchedLabels++;
        }
      }
    });

    const matchRate = totalLabels > 0 ? matchedLabels / totalLabels : 1;
    return {
      doc: result,
      stats: { updatedCells, totalChecked, matchedLabels, totalLabels, matchRate },
    };
  }

  // ── 시트 렌더러 (열람 모드) ──────────────────────────────
  function cellInlineCss(cell, theme) {
    const s = cell?.s || {};
    const st = [];
    if (s.bg) st.push('background-color:' + s.bg);
    if (s.fg) st.push('color:' + s.fg);
    if (s.b) st.push('font-weight:700');
    if (s.i) st.push('font-style:italic');
    const dec = [];
    if (s.u) dec.push('underline');
    if (s.s) dec.push('line-through');
    if (dec.length) st.push('text-decoration:' + dec.join(' '));
    if (s.fs) st.push('font-size:' + s.fs + 'px');
    if (s.ha) st.push('text-align:' + s.ha);
    if (s.ha === 'center' && theme?.html) st.push('padding-inline:0');   // 좁은 표 제목이 한 글자 때문에 줄바꿈되지 않게
    if (s.va) st.push('vertical-align:' + s.va);
    if (s.ff) st.push(`font-family:"${s.ff}",${theme?.fontFamily || 'sans-serif'}`);
    if (s.nw) st.push('white-space:pre');
    else if (s.wrap) st.push('white-space:pre-wrap;word-break:break-word');
    else st.push('white-space:pre-wrap');
    if (s.bt) st.push('border-top:' + s.bt);
    if (s.br) st.push('border-right:' + s.br);
    if (s.bb) st.push('border-bottom:' + s.bb);
    if (s.bl) st.push('border-left:' + s.bl);
    if (theme?.borderColor && !theme.html && !s.bt && !s.br && !s.bb && !s.bl) {
      st.push('border-color:' + theme.borderColor);
    }
    return st.join(';');
  }

  // 두상 칸: 이미지 주소 대신 '@bust'만 저장해서, 두상을 바꾸면 시트에도 바로 반영돼요. 양식에 넣으면 캐릭터마다 자기 두상이 나와요
  const PORTRAIT = '@bust';
  const portraitValue = richValue({ img: PORTRAIT });
  let sheetPortrait = null;   // 지금 보는 캐릭터의 { src, pos }. 상세 화면이 채워요
  // 칸을 늘리지 않고 칸 크기에 맞추는 이미지. fit: contain(전체가 보이게) | cover(꽉 채우기)
  function filledImageNode({ img: src, fit }) {
    const portrait = src === PORTRAIT;
    if (portrait && !sheetPortrait?.src) return h('span', { class: 'ch-cell-fill is-empty' }, '두상');
    const cover = fit ? fit === 'cover' : portrait;
    const img = h('img', { src: portrait ? sheetPortrait.src : src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
    if (portrait && cover) applyPos(img, parsePos(sheetPortrait.pos));
    return h('span', { class: 'ch-cell-fill' + (cover ? ' is-cover' : '') }, img);
  }

  // 칸 값 → 화면에 그릴 노드
  function cellNodes(cell, theme) {
    if (isCheckbox(cell.v)) return [h('span', { class: 'ch-check' + (cell.v === CHECK_ON ? ' is-on' : ''), role: 'img', 'aria-label': cell.v === CHECK_ON ? '체크됨' : '체크 안 됨' })];
    const rich = parseRich(cell.v);
    if (rich?.img === PORTRAIT || rich?.fit) return [filledImageNode(rich)];
    let nodes = [document.createTextNode(cellText(cell.v))];
    if (rich?.img) {
      nodes = [h('img', {
        class: 'ch-cell-img', src: rich.img, alt: '', loading: 'lazy',
        style: `${rich.w ? `width:${rich.w}px;` : ''}${rich.h ? `height:${rich.h}px;` : ''}object-position:${rich.pos || 'center'} center`,
      })];
    } else if (Array.isArray(rich?.rt)) {
      nodes = rich.rt.map(([text, st = {}]) => {
        const href = st.href ? safeHref(st.href) : '';
        const style = cellInlineCss({ s: { fg: st.fg, b: st.b, i: st.i, u: st.u, s: st.s, fs: st.fs, ff: st.ff } }, { fontFamily: theme?.fontFamily, html: true });
        const node = href
          ? h('a', { href, target: '_blank', rel: 'noopener noreferrer nofollow', style }, text)
          : h('span', { style }, text);
        node.chRun = st;   // 시트 위에서 고칠 때 서식을 되살리는 표시 (readEditedCell)
        return node;
      });
    }
    return cell.s?.sm ? [h('span', { class: 'ch-softmerge', style: `width:${cell.s.sm[0]}px;left:${cell.s.sm[1]}px` }, ...nodes)] : nodes;
  }

  const sheetTableAttrs = (theme, cls = '') => ({
    class: `ch-sheet-table ${cls}` + (theme.html ? ' is-html' : '') + (theme.html && !theme.grid ? ' no-grid' : ''),
    style: `background:${theme.bg};color:${theme.fg};font-family:${theme.fontFamily};font-size:${theme.fontSize}px;--ch-sheet-bd:${theme.borderColor}`,
  });

  function buildMergeMaps(tab) {
    const master = new Map();
    const covered = new Set();
    for (const m of tab.merges || []) {
      master.set(cellKey(m.r, m.c), m);
      for (let dr = 0; dr < m.rs; dr++) {
        for (let dc = 0; dc < m.cs; dc++) {
          if (dr === 0 && dc === 0) continue;
          covered.add(cellKey(m.r + dr, m.c + dc));
        }
      }
    }
    return { master, covered };
  }

  // 행(axis 'r')이나 열('c')을 from~to까지 한꺼번에 지워요. 걸친 병합은 남은 만큼 줄이고, 병합의 첫 줄이 지워지면 내용을 남은 첫 줄로 옮겨요
  function removeLines(tab, axis, from, to) {
    const isRow = axis === 'r';
    const count = to - from + 1;
    const span = isRow ? 'rs' : 'cs';
    const cells = { ...tab.cells };
    for (const m of tab.merges || []) {
      if (m[axis] < from || m[axis] > to || m[axis] + m[span] - 1 <= to) continue;
      const head = cells[cellKey(m.r, m.c)];
      if (head) cells[isRow ? cellKey(to + 1, m.c) : cellKey(m.r, to + 1)] = head;
    }
    const moved = i => (i > to ? i - count : i);
    const inside = i => i >= from && i <= to;
    tab.cells = {};
    for (const [pos, cell] of Object.entries(cells)) {
      const [r, c] = parseCellKey(pos);
      if (inside(isRow ? r : c)) continue;
      tab.cells[isRow ? cellKey(moved(r), c) : cellKey(r, moved(c))] = cell;
    }
    tab.merges = (tab.merges || []).map(m => {
      const end = m[axis] + m[span] - 1;
      const cut = Math.max(0, Math.min(end, to) - Math.max(m[axis], from) + 1);
      return { ...m, [axis]: inside(m[axis]) ? from : moved(m[axis]), [span]: m[span] - cut };
    }).filter(m => m.rs > 0 && m.cs > 0 && (m.rs > 1 || m.cs > 1));
    tab[isRow ? 'rows' : 'cols'] -= count;
    tab[isRow ? 'rowHeights' : 'colWidths'].splice(from, count);
    const hidden = isRow ? 'hiddenRows' : 'hiddenCols';
    tab[hidden] = (tab[hidden] || []).filter(i => !inside(i)).map(moved);
  }

  // 아직 어떤 칸ID에도 쓰이지 않은 탭 번호
  function freeTabIndex(doc) {
    let next = 0;
    const seen = n => { if (Number.isInteger(n) && n >= next) next = n + 1; };
    doc.tabs.forEach(tab => seen(tab.origIndex));
    eachCell(doc, cell => seen(Number.parseInt(cell.k, 10)));
    return next;
  }

  function blankTab(doc, rows = 10, cols = 6) {
    const index = freeTabIndex(doc);
    let n = doc.tabs.length + 1;
    while (doc.tabs.some(tab => tab.name === '시트' + n)) n++;
    const cells = {};
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells[cellKey(r, c)] = { v: '', ov: '', o: [index, r, c], k: `${index}:${r}:${c}`, role: 'auto' };
    return trimAndNormalizeTab({ name: '시트' + n, origName: '', origIndex: index, cells, merges: [] });
  }

  // 지금 시트 뒤에 가져온 시트의 탭을 그대로 덧붙여요. 칸ID가 겹치지 않게 새 탭 번호를 주고, 이름이 같으면 (2)를 붙여요
  function appendTabs(base, added) {
    const doc = createPresetTemplate(base);
    const more = normalizeDoc(added);
    if (doc.tabs.length + more.tabs.length > MAX_TABS) throw new Error(`탭은 최대 ${MAX_TABS}개까지 넣을 수 있어요. (지금 ${doc.tabs.length}개)`);
    let nextIndex = freeTabIndex(doc);
    const names = new Set(doc.tabs.map(tab => tab.name));
    const sameTheme = JSON.stringify(more.theme) === JSON.stringify(doc.theme);
    for (const tab of more.tabs) {
      let name = tab.name;
      for (let n = 2; names.has(name); n++) name = `${tab.name} (${n})`;
      names.add(name);
      const index = nextIndex++;
      const cells = Object.fromEntries(Object.entries(tab.cells).map(([pos, cell]) => {
        const at = [index, ...parseCellKey(pos)];
        return [pos, { ...cell, o: at, k: at.join(':') }];
      }));
      const { covered } = buildMergeMaps(tab);
      for (let r = 0; r < tab.rows; r++) {
        for (let c = 0; c < tab.cols; c++) {
          const pos = cellKey(r, c);
          if (!cells[pos] && !covered.has(pos)) cells[pos] = { v: '', o: [index, r, c], k: `${index}:${r}:${c}` };
        }
      }
      doc.tabs.push({ ...tab, name, origName: name, origIndex: index, cells, ...(sameTheme ? {} : { theme: tab.theme || more.theme }) });
    }
    return createPresetTemplate(doc);
  }

  // 고친 칸 → 저장할 값. 색·굵기를 섞어 쓴 글은 남아 있는 조각의 서식을 그대로 살려요.
  function readEditedCell(td) {
    const runs = [];
    const push = (text, st) => {
      const last = runs[runs.length - 1];
      if (last && last[1] === st) last[0] += text;
      else if (text) runs.push([text, st]);
    };
    const plainStyle = {};
    const walk = (node, st) => {
      if (node.nodeType === 3) push(node.nodeValue.replace(/\u00A0/g, ' '), st);
      else if (node.nodeName === 'BR') push('\n', st);
      else node.childNodes.forEach(child => walk(child, node.chRun || st));
    };
    walk(td, plainStyle);
    if (runs.length) runs[runs.length - 1][0] = runs[runs.length - 1][0].replace(/\n$/, '');
    const kept = runs.filter(run => run[0]);
    return kept.some(run => Object.keys(run[1]).length) ? richValue({ rt: kept }) : kept.map(run => run[0]).join('');
  }

  // 이미지가 든 칸은 고르기만 되고 글자는 못 써요
  function setCellEditable(td, cell) {
    if (parseRich(cell.v)?.img) { td.contentEditable = 'false'; return; }
    try { td.contentEditable = 'plaintext-only'; } catch (err) { td.contentEditable = 'true'; }   // 구형 브라우저
  }

  function makeEditableCell(td, cell, onInput) {
    td.classList.add('ch-val-cell');
    if (cell.role === 'data') td.classList.add('is-data');
    if (isCheckbox(cell.v)) {
      const toggle = () => { onInput(cell, cell.v === CHECK_ON ? CHECK_OFF : CHECK_ON, td); td.replaceChildren(...cellNodes(cell)); };
      td.tabIndex = 0;
      td.setAttribute('role', 'checkbox');
      td.style.cursor = 'pointer';
      td.addEventListener('click', toggle);
      td.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); } });
      return;
    }
    setCellEditable(td, cell);
    td.tabIndex = 0;
    td.spellcheck = false;
    td.addEventListener('input', () => onInput(cell, readEditedCell(td), td));
    td.addEventListener('paste', e => {
      if (td.contentEditable !== 'true') return;
      e.preventDefault();
      document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
    });
    td.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      e.preventDefault();
      const all = [...td.closest('table').querySelectorAll('.ch-val-cell')];
      (all[all.indexOf(td) + 1] || td).focus();
    });
    td.addEventListener('focus', () => {
      if (parseRich(cell.v) || cellText(cell.v).length > 30) return;   // 긴 글은 누른 자리부터 고쳐요
      const range = document.createRange();
      range.selectNodeContents(td);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    });
  }

  // 스포일러 칸은 흐리게만 보여요. 시트 위쪽의 '스포일러 해제'로만 열려요
  function blurSpoilerCell(td) {
    td.classList.add('ch-spoiler');
    td.title = '스포일러 · 위쪽의 스포일러 해제를 누르면 보여요';
    td.setAttribute('aria-label', '스포일러');
    const nodes = [...td.childNodes].map(n => (n.nodeType === Node.TEXT_NODE ? h('span', null, n.textContent) : n));
    nodes.forEach(n => { n.inert = true; });   // 긁거나 링크를 눌러 엿볼 수 없게
    td.replaceChildren(...nodes);
  }

  // edit = { canEdit(cell), onInput(cell, value) }를 주면 해당 칸을 시트 위에서 바로 고칠 수 있어요
  function renderReadonlySheet(doc, activeTabIdx, zoom = 1, edit = null, showSpoilers = false) {
    const tab = doc.tabs[activeTabIdx] || doc.tabs[0];
    const theme = tab.theme || doc.theme || defaultTheme();
    const hiddenR = new Set(tab.hiddenRows || []);
    const hiddenC = new Set(tab.hiddenCols || []);
    const visibleCols = [];
    for (let c = 0; c < tab.cols; c++) if (!hiddenC.has(c)) visibleCols.push(c);
    const { master, covered } = buildMergeMaps(tab);

    const colgroup = h('colgroup', null,
      ...visibleCols.map(c => h('col', { style: `width:${tab.colWidths[c] || DEFAULT_COL_W}px` })));

    const totalW = visibleCols.reduce((acc, c) => acc + (tab.colWidths[c] || DEFAULT_COL_W), 0);
    const tbody = h('tbody');

    for (let r = 0; r < tab.rows; r++) {
      if (hiddenR.has(r)) continue;
      const tr = h('tr', { style: `height:${tab.rowHeights[r] || DEFAULT_ROW_H}px` });
      for (const c of visibleCols) {
        const k = cellKey(r, c);
        if (covered.has(k)) continue;
        const m = master.get(k);
        let rs = 1, cs = 1;
        if (m) {
          rs = 0;
          for (let dr = 0; dr < m.rs; dr++) if (!hiddenR.has(r + dr)) rs++;
          cs = 0;
          for (let dc = 0; dc < m.cs; dc++) if (!hiddenC.has(c + dc)) cs++;
          if (rs < 1 || cs < 1) continue;
        }
        const cell = tab.cells?.[k] || {};
        const td = h('td', {
          rowspan: rs > 1 ? rs : null,
          colspan: cs > 1 ? cs : null,
          style: cellInlineCss(cell, theme),
        }, ...cellNodes(cell, theme));
        if (cell.s?.sp) {
          if (edit) td.classList.add('is-spoiler');
          else if (cell.v && !showSpoilers) blurSpoilerCell(td);
        }
        if (edit?.canEdit(cell)) {
          makeEditableCell(td, cell, edit.onInput);
          td.addEventListener('focus', () => edit.onPick(cell, td, theme));
          td.addEventListener('mousedown', e => {   // Ctrl+클릭: 떨어진 칸을 더 고르거나 빼요
            if (e.button !== 0 || !(e.ctrlKey || e.metaKey)) return;
            e.preventDefault();
            edit.onPick(cell, td, theme, true);
          });
        }
        tr.append(td);
      }
      tbody.append(tr);
    }

    const attrs = sheetTableAttrs(theme);
    const table = h('table', { ...attrs, style: `width:${totalW}px;${attrs.style}` }, colgroup, tbody);
    loadSheetFonts(doc);

    const zoomEl = h('div', { class: 'ch-sheet-zoom', style: `width:${totalW}px;zoom:${zoom === 'fit' ? 1 : zoom}` }, table);
    const wrap = h('div', { class: 'ch-sheet-canvas', style: `background:${theme.bg}` }, zoomEl);
    if (zoom === 'fit') {
      // 화면 폭에 맞춤. 좁은 시트는 글자가 과하게 커지지 않게 1.6배까지만 키워요.
      const fit = () => {
        const cs = getComputedStyle(wrap);
        const room = wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        // 휴대폰에서 값을 고칠 때는 칸을 누를 수 있게 70%보다 작게 줄이지 않아요 (옆으로 밀어서 봐요)
        const min = edit && matchMedia('(max-width: 760px), (max-height: 500px)').matches ? 0.7 : 0;
        if (room > 0) zoomEl.style.zoom = String(Math.min(1.6, Math.max(min, room / totalW)));
      };
      const watcher = new ResizeObserver(fit);
      watcher.observe(wrap);
      cleanups.push(() => watcher.disconnect());
    }
    return wrap;
  }

  // ── 인터랙티브 시트 자유 편집기 ──────────────────────────
  function createSheetEditor(initialDoc, { onSave, onCancel, saveLabel = '편집 저장', presetMode = false }) {
    let doc = createPresetTemplate(initialDoc);
    let tabIdx = 0;
    let selA = { r: 0, c: 0 };
    let selB = { r: 0, c: 0 };
    let history = [];
    let future = [];
    let editingKey = null;

    const pushHistory = () => {
      history.push(JSON.stringify(doc));
      if (history.length > 40) history.shift();
      future = [];
      syncToolbar();
    };
    const undo = () => {
      if (!history.length) return;
      future.push(JSON.stringify(doc));
      doc = JSON.parse(history.pop());
      if (tabIdx >= doc.tabs.length) tabIdx = 0;
      renderAll();
    };
    const redo = () => {
      if (!future.length) return;
      history.push(JSON.stringify(doc));
      doc = JSON.parse(future.pop());
      if (tabIdx >= doc.tabs.length) tabIdx = 0;
      renderAll();
    };

    const curTab = () => doc.tabs[tabIdx];
    const curTheme = () => curTab().theme || doc.theme || defaultTheme();   // 다른 파일에서 가져온 탭은 자기 테마를 가져요
    const selRect = () => ({
      r1: Math.min(selA.r, selB.r),
      c1: Math.min(selA.c, selB.c),
      r2: Math.max(selA.r, selB.r),
      c2: Math.max(selA.c, selB.c),
    });
    // Ctrl로 더 고른 범위들. selA가 새로 정해지면(그냥 클릭·방향키 등) 저절로 풀려요
    let extra = { of: null, list: [] };
    const allRects = () => (extra.of === selA ? [...extra.list, selRect()] : [selRect()]);
    const inRect = (q, r, c) => r >= q.r1 && r <= q.r2 && c >= q.c1 && c <= q.c2;
    const setSelection = (a, b, others = []) => { selA = a; selB = b; extra = { of: a, list: others }; };
    const toggleSelection = (a, b) => {
      const cut = { r1: a.r, c1: a.c, r2: b.r, c2: b.c };
      const rects = allRects();
      if (!rects.some(q => inRect(q, cut.r1, cut.c1) && inRect(q, cut.r2, cut.c2))) { setSelection(a, b, rects); return; }
      // 이미 고른 곳을 다시 누르면 그 자리만 빼요
      const left = rects.flatMap(q => {
        const r1 = Math.max(q.r1, cut.r1), r2 = Math.min(q.r2, cut.r2), c1 = Math.max(q.c1, cut.c1), c2 = Math.min(q.c2, cut.c2);
        if (r1 > r2 || c1 > c2) return [q];
        return [
          { ...q, r2: r1 - 1 }, { ...q, r1: r2 + 1 },
          { r1, r2, c1: q.c1, c2: c1 - 1 }, { r1, r2, c1: c2 + 1, c2: q.c2 },
        ].filter(x => x.r1 <= x.r2 && x.c1 <= x.c2);
      });
      if (!left.length) { setSelection(a, b); return; }
      const last = left.pop();
      setSelection({ r: last.r1, c: last.c1 }, { r: last.r2, c: last.c2 }, left);
    };
    const pickedLines = axis => [...new Set(allRects().flatMap(q =>
      Array.from({ length: q[axis + '2'] - q[axis + '1'] + 1 }, (_, i) => q[axis + '1'] + i)))].sort((a, b) => a - b);
    const ensureCell = (tab, r, c) => {
      const k = cellKey(r, c);
      if (!tab.cells[k]) tab.cells[k] = { v: '', o: [tab.origIndex ?? tabIdx, r, c], ov: '', role: 'auto' };
      return tab.cells[k];
    };
    const eachSelected = fn => {
      const tab = curTab();
      const seen = new Set();
      for (const rect of allRects()) {
        for (let r = rect.r1; r <= rect.r2; r++) {
          for (let c = rect.c1; c <= rect.c2; c++) {
            if (seen.has(cellKey(r, c))) continue;
            seen.add(cellKey(r, c));
            fn(ensureCell(tab, r, c), r, c);
          }
        }
      }
    };
    const toggleStyle = (prop) => {
      pushHistory();
      const first = curTab().cells[cellKey(selA.r, selA.c)]?.s?.[prop];
      const next = !first;
      eachSelected(cell => {
        if (!cell.s) cell.s = {};
        if (next) cell.s[prop] = true;
        else delete cell.s[prop];
      });
      renderGrid();
      syncToolbar();
    };
    const setStyle = (prop, val) => {
      pushHistory();
      eachSelected(cell => {
        if (!cell.s) cell.s = {};
        if (val === '' || val == null) delete cell.s[prop];
        else cell.s[prop] = val;
      });
      renderGrid();
      syncToolbar();
    };
    const setRole = role => {
      pushHistory();
      eachSelected(cell => { cell.role = role; });
      renderGrid();
      syncToolbar();
    };

    const borderColorInput = h('input', { type: 'color', value: '#1F2937', title: '테두리 색', class: 'ch-tb-color' });
    const applyBorder = mode => {
      pushHistory();
      const c = borderColorInput.value || '#1F2937';
      const css = `1px solid ${c}`;
      const tab = curTab();
      for (const rect of allRects()) {
        if (mode === 'none') {
          for (let r = rect.r1; r <= rect.r2; r++) {
            for (let col = rect.c1; col <= rect.c2; col++) {
              const cell = tab.cells[cellKey(r, col)];
              if (!cell?.s) continue;
              BORDER_SIDES.forEach(s => delete cell.s[s]);
            }
          }
        } else if (mode === 'all') {
          eachSelected(cell => {
            cell.s = Object.assign(cell.s || {}, { bt: css, br: css, bb: css, bl: css });
          });
        } else if (mode === 'outer') {
          for (let r = rect.r1; r <= rect.r2; r++) {
            for (let col = rect.c1; col <= rect.c2; col++) {
              const cell = ensureCell(tab, r, col);
              if (!cell.s) cell.s = {};
              if (r === rect.r1) cell.s.bt = css;
              if (r === rect.r2) cell.s.bb = css;
              if (col === rect.c1) cell.s.bl = css;
              if (col === rect.c2) cell.s.br = css;
            }
          }
        } else if (mode === 'bottom') {
          for (let col = rect.c1; col <= rect.c2; col++) {
            const cell = ensureCell(tab, rect.r2, col);
            if (!cell.s) cell.s = {};
            cell.s.bb = css;
          }
        }
      }
      renderGrid();
    };

    const mergeCells = () => {
      if (allRects().length > 1) { toast('떨어져 있는 칸은 병합할 수 없어요. 붙어 있는 칸을 끌어서 골라 주세요.', true); return; }
      const rect = selRect();
      if (rect.r1 === rect.r2 && rect.c1 === rect.c2) { toast('병합할 셀을 2개 이상 선택해 주세요.', true); return; }
      pushHistory();
      const tab = curTab();
      tab.merges = (tab.merges || []).filter(m =>
        m.r + m.rs - 1 < rect.r1 || m.r > rect.r2 || m.c + m.cs - 1 < rect.c1 || m.c > rect.c2
      );
      tab.merges.push({ r: rect.r1, c: rect.c1, rs: rect.r2 - rect.r1 + 1, cs: rect.c2 - rect.c1 + 1 });
      selA = { r: rect.r1, c: rect.c1 };
      selB = { r: rect.r1, c: rect.c1 };
      renderGrid();
    };
    // 고른 칸에 이미지를 넣거나 빼요. 여러 칸을 골랐으면 하나로 합쳐서 넣어요
    const setCellImage = value => {
      if (allRects().length > 1) {   // 떨어진 칸을 골랐으면 칸마다 넣어요
        pushHistory();
        eachSelected(cell => { if (value || parseRich(cell.v)?.img) cell.v = value; });
        renderGrid();
        syncToolbar();
        return;
      }
      const rect = selRect();
      if (value && (rect.r1 !== rect.r2 || rect.c1 !== rect.c2)) mergeCells();
      else pushHistory();
      ensureCell(curTab(), selA.r, selA.c).v = value;
      renderGrid();
      syncToolbar();
    };
    // 한 칸이면 병합을 풀고, 여러 칸이면 합쳐요
    const mergedHere = () => {
      const rect = selRect();
      return allRects().length === 1 && rect.r1 === rect.r2 && rect.c1 === rect.c2 && (curTab().merges || []).some(m => m.r === rect.r1 && m.c === rect.c1);
    };
    const unmergeCells = () => {
      const rect = selRect();
      pushHistory();
      const tab = curTab();
      tab.merges = (tab.merges || []).filter(m =>
        m.r + m.rs - 1 < rect.r1 || m.r > rect.r2 || m.c + m.cs - 1 < rect.c1 || m.c > rect.c2
      );
      renderGrid();
    };

    const insertRow = (offset) => {
      const tab = curTab();
      if (tab.rows >= MAX_ROWS) { toast('행은 최대 ' + MAX_ROWS + '개까지 추가할 수 있어요.', true); return; }
      pushHistory();
      const at = offset ? selRect().r2 + 1 : selRect().r1;
      const next = {};
      for (const [k, cell] of Object.entries(tab.cells)) {
        const [r, c] = parseCellKey(k);
        next[cellKey(r >= at ? r + 1 : r, c)] = cell;
      }
      tab.cells = next;
      tab.rows++;
      tab.rowHeights.splice(at, 0, DEFAULT_ROW_H);
      tab.hiddenRows = (tab.hiddenRows || []).map(r => (r >= at ? r + 1 : r));
      tab.merges = (tab.merges || []).map(m => {
        if (m.r >= at) return { ...m, r: m.r + 1 };
        if (m.r < at && m.r + m.rs > at) return { ...m, rs: m.rs + 1 };
        return m;
      });
      selA = { r: at, c: selA.c };
      selB = { ...selA };
      renderGrid();
    };
    // 선택한 범위의 행(axis 'r')·열('c')을 모두 지워요
    const deleteSelected = axis => {
      const tab = curTab();
      const rect = selRect();
      const lines = pickedLines(axis);
      const [total, label] = axis === 'r' ? [tab.rows, '행'] : [tab.cols, '열'];
      if (lines.length >= total) { toast(`${label}을 모두 지울 수는 없어요. 한 줄은 남겨 주세요.`, true); return; }
      pushHistory();
      while (lines.length) {   // 붙어 있는 줄끼리 묶어 뒤에서부터 지워요
        const to = lines.pop();
        let from = to;
        while (lines.length && lines[lines.length - 1] === from - 1) from = lines.pop();
        removeLines(tab, axis, from, to);
      }
      selA = { r: Math.min(rect.r1, tab.rows - 1), c: Math.min(rect.c1, tab.cols - 1) };
      selB = { ...selA };
      renderGrid();
      syncToolbar();
    };
    const insertCol = (offset) => {
      const tab = curTab();
      if (tab.cols >= MAX_COLS) { toast('열은 최대 ' + MAX_COLS + '개까지 추가할 수 있어요.', true); return; }
      pushHistory();
      const at = offset ? selRect().c2 + 1 : selRect().c1;
      const next = {};
      for (const [k, cell] of Object.entries(tab.cells)) {
        const [r, c] = parseCellKey(k);
        next[cellKey(r, c >= at ? c + 1 : c)] = cell;
      }
      tab.cells = next;
      tab.cols++;
      tab.colWidths.splice(at, 0, DEFAULT_COL_W);
      tab.hiddenCols = (tab.hiddenCols || []).map(c => (c >= at ? c + 1 : c));
      tab.merges = (tab.merges || []).map(m => {
        if (m.c >= at) return { ...m, c: m.c + 1 };
        if (m.c < at && m.c + m.cs > at) return { ...m, cs: m.cs + 1 };
        return m;
      });
      selA = { r: selA.r, c: at };
      selB = { ...selA };
      renderGrid();
    };
    const hideSelectedRows = () => {
      pushHistory();
      const tab = curTab();
      const set = new Set([...(tab.hiddenRows || []), ...pickedLines('r')]);
      tab.hiddenRows = [...set].sort((a, b) => a - b);
      renderGrid();
    };
    const hideSelectedCols = () => {
      pushHistory();
      const tab = curTab();
      const set = new Set([...(tab.hiddenCols || []), ...pickedLines('c')]);
      tab.hiddenCols = [...set].sort((a, b) => a - b);
      renderGrid();
    };
    const unhideAll = () => {
      pushHistory();
      curTab().hiddenRows = [];
      curTab().hiddenCols = [];
      renderGrid();
    };

    const openThemeModal = () => {
      const t = curTheme();
      const bg = h('input', { type: 'color', value: hexColor(t.bg, '#FFFFFF') });
      const fg = h('input', { type: 'color', value: hexColor(t.fg, '#1F2937') });
      const bd = h('input', { type: 'color', value: hexColor(t.borderColor, '#D1D5DB') });
      const fs = h('input', { type: 'number', class: 'in', min: 9, max: 24, value: t.fontSize || 12 });
      const ff = h('select', { class: 'in' },
        h('option', { value: "'Pretendard Variable', Pretendard, sans-serif" }, 'Pretendard (기본 고딕)'),
        h('option', { value: "'Noto Serif KR', serif" }, 'Noto Serif KR (명조)'),
        h('option', { value: "'Chakra Petch', sans-serif" }, 'Chakra Petch (디스플레이)'),
        h('option', { value: 'ui-monospace, Consolas, monospace' }, 'Monospace (고정폭)'));
      ff.value = t.fontFamily || "'Pretendard Variable', Pretendard, sans-serif";
      openModal({
        title: '시트 전체 스타일 설정',
        body: h('div', { class: 'ch-form-grid' },
          h('label', null, h('span', null, '배경색'), bg),
          h('label', null, h('span', null, '기본 글자색'), fg),
          h('label', null, h('span', null, '기본 테두리색'), bd),
          h('label', null, h('span', null, '기본 글자 크기(px)'), fs),
          h('label', { class: 'full' }, h('span', null, '기본 글꼴'), ff)),
        actions: [
          close => btn('취소', close),
          close => btn('적용', () => {
            pushHistory();
            const next = {
              ...t,
              bg: bg.value, fg: fg.value, borderColor: bd.value,
              fontSize: Math.max(9, Math.min(24, Number(fs.value) || 12)),
              fontFamily: ff.value,
            };
            if (curTab().theme) curTab().theme = next; else doc.theme = next;
            renderGrid();
            close();
          }, 'solid'),
        ],
      });
    };

    // 툴바 컨트롤
    const tool = (ico, label, run) => h('button', { type: 'button', class: 'ch-tb-btn', title: label, 'aria-label': label, onclick: run }, icon(ico));
    // 펼침 버튼: 누를 때마다 지금 선택에 맞춰 메뉴를 새로 만들어요
    const drop = (ico, label, build) => {
      const el = h('button', { type: 'button', class: 'ch-tb-btn has-menu', title: label, 'aria-label': label, 'aria-haspopup': 'menu', onclick: () => popMenu(el, build()) }, icon(ico));
      return el;
    };
    const curCell = () => curTab().cells[cellKey(selA.r, selA.c)] || {};
    const act = fn => () => { fn(); syncToolbar(); };

    const undoBtn = tool('undo', '실행취소 (Ctrl+Z)', undo);
    const redoBtn = tool('redo', '다시실행 (Ctrl+Y)', redo);
    const bBtn = tool('bold', '굵게', () => toggleStyle('b'));
    const iBtn = tool('italic', '기울임', () => toggleStyle('i'));
    const uBtn = tool('underline', '밑줄', () => toggleStyle('u'));
    const sBtn = tool('strike', '취소선', () => toggleStyle('s'));
    const wrapBtn = tool('wrap', '칸 안에서 줄바꿈', () => toggleStyle('wrap'));
    const fsSelect = h('select', { class: 'ch-tb-sel', title: '글자 크기', 'aria-label': '글자 크기', onchange: e => setStyle('fs', e.target.value ? Number(e.target.value) : '') },
      h('option', { value: '' }, '기본'),
      ...[9, 10, 11, 12, 13, 14, 16, 18, 22, 26, 32].map(n => h('option', { value: String(n) }, String(n))));

    const spoilerChk = h('input', { type: 'checkbox', onchange: () => toggleStyle('sp') });
    const spoilerBox = h('label', { class: 'ch-chk-row ch-tb-chk', title: '고른 칸을 흐리게 가려요. 회원이 스포일러 해제를 눌러야 보여요' }, spoilerChk, h('span', null, '스포일러'));

    // 색 고르기: 견본 + 직접 고르기 + 지우기
    const colorDrop = (ico, label, prop, fallback, clearLabel) => {
      const bar = h('span', { class: 'ch-tb-bar' });
      const el = drop(ico, label, () => {
        const now = hexColor(curCell().s?.[prop], '');
        const pick = color => { openPop?.close(); setStyle(prop, color); };
        return [
          h('div', { class: 'ch-swatches' }, ...SWATCHES.map(color => h('button', {
            type: 'button', class: 'ch-swatch' + (color === now ? ' on' : ''), style: `background:${color}`, title: color, 'aria-label': color, onclick: () => pick(color),
          }))),
          popLine(),
          h('label', { class: 'ch-pop-item' }, h('input', { type: 'color', class: 'ch-tb-color', value: now || fallback(), onchange: e => pick(e.target.value.toUpperCase()) }), h('span', null, '직접 고르기')),
          popItem('erase', clearLabel, () => setStyle(prop, '')),
        ];
      });
      el.classList.add('is-color');
      el.append(bar);
      return { el, sync: () => { bar.style.background = hexColor(curCell().s?.[prop], '') || fallback(); } };
    };
    const fgDrop = colorDrop('textColor', '글자색', 'fg', () => hexColor(curTheme().fg, '#1F2937'), '기본 글자색');
    const bgDrop = colorDrop('fill', '칸 배경색', 'bg', () => hexColor(curTheme().bg, '#FFFFFF'), '배경 없음');

    const borderDrop = drop('borderAll', '테두리', () => [
      popItem('borderAll', '모든 테두리', () => applyBorder('all')),
      popItem('borderOuter', '바깥쪽 테두리', () => applyBorder('outer')),
      popItem('borderBottom', '아래쪽 테두리', () => applyBorder('bottom')),
      popItem('borderNone', '테두리 없음', () => applyBorder('none')),
      popLine(),
      h('label', { class: 'ch-pop-item' }, borderColorInput, h('span', null, '선 색')),
    ]);
    const mergeBtn = tool('merge', '셀 병합', () => (mergedHere() ? unmergeCells() : mergeCells(), syncToolbar()));

    const alignDrop = (label, prop, options) => {
      const el = drop(options[0][0], label, () => options.map(([value, text]) => popItem(value, text, () => setStyle(prop, value), { on: curCell().s?.[prop] === value })));
      return { el, sync: () => el.replaceChildren(icon(curCell().s?.[prop] || options[0][0])) };
    };
    const haDrop = alignDrop('가로 맞춤', 'ha', [['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽']]);
    const vaDrop = alignDrop('세로 맞춤', 'va', [['top', '위'], ['middle', '가운데'], ['bottom', '아래']]);

    const imageItems = () => cellImageItems(curCell().v, setCellImage);
    const imageDrop = drop('image', '이미지', imageItems);

    const lineItems = () => {
      const rowN = pickedLines('r').length, colN = pickedLines('c').length;
      const tab = curTab();
      const many = n => (n > 1 ? ` ${n}개` : '');
      return [
        popItem('rowAbove', '위에 행 추가', act(() => insertRow(0))),
        popItem('rowBelow', '아래에 행 추가', act(() => insertRow(1))),
        popItem('colLeft', '왼쪽에 열 추가', act(() => insertCol(0))),
        popItem('colRight', '오른쪽에 열 추가', act(() => insertCol(1))),
        popLine(),
        popItem('trash', `행${many(rowN)} 삭제`, () => deleteSelected('r'), { danger: true }),
        popItem('trash', `열${many(colN)} 삭제`, () => deleteSelected('c'), { danger: true }),
        popLine(),
        popItem('hide', `행${many(rowN)} 숨기기`, hideSelectedRows),
        popItem('hide', `열${many(colN)} 숨기기`, hideSelectedCols),
        tab.hiddenRows?.length || tab.hiddenCols?.length ? popItem('show', '숨긴 행·열 모두 보이기', unhideAll) : null,
      ];
    };
    const lineDrop = drop('table', '행·열', lineItems);

    const ROLES = [['auto', '자동 판별'], ['data', '값 칸 (캐릭터마다 다름)'], ['fixed', '고정 라벨 (캐릭터에서 수정 불가)']];
    const roleDrop = drop('role', '칸 역할', () => ROLES.map(([value, text]) => popItem('role', text, () => setRole(value), { on: (curCell().role || 'auto') === value })));
    const clearSelected = () => { pushHistory(); eachSelected(cell => { cell.v = ''; }); renderGrid(); syncToolbar(); };

    const toolbar = h('div', { class: 'ch-ed-toolbar', role: 'toolbar', 'aria-label': '시트 편집 도구' },
      h('div', { class: 'ch-tb-grp' }, undoBtn, redoBtn),
      h('div', { class: 'ch-tb-grp' }, fsSelect),
      h('div', { class: 'ch-tb-grp' }, bBtn, iBtn, uBtn, sBtn, fgDrop.el),
      h('div', { class: 'ch-tb-grp' }, bgDrop.el, borderDrop, mergeBtn),
      h('div', { class: 'ch-tb-grp' }, haDrop.el, vaDrop.el, wrapBtn),
      h('div', { class: 'ch-tb-grp' }, imageDrop, lineDrop),
      h('div', { class: 'ch-tb-grp' }, spoilerBox),
      h('div', { class: 'ch-tb-grp' }, roleDrop, tool('theme', '시트 전체 스타일', openThemeModal)));

    const addrEl = h('span', { class: 'ch-formula-addr' }, 'A1');
    const formulaInput = h('textarea', {
      class: 'ch-formula-in',
      rows: 1,
      placeholder: '셀 내용 입력 (Shift+Enter 줄바꿈)',
      oninput: () => {
        const tab = curTab();
        const cell = ensureCell(tab, selA.r, selA.c);
        cell.v = formulaInput.value;
        const td = gridHost.querySelector(`td[data-r="${selA.r}"][data-c="${selA.c}"] .ch-cell-txt`);
        if (td) td.replaceChildren(...cellNodes(cell, curTheme()));
      },
      onfocus: () => pushHistory(),
    });
    const formulaBar = h('div', { class: 'ch-formula-bar' }, addrEl, formulaInput);

    const tabsBar = h('div', { class: 'ch-sheet-tabs' });
    const gridHost = h('div', { class: 'ch-ed-grid-wrap' });

    const syncToolbar = () => {
      undoBtn.disabled = history.length === 0;
      redoBtn.disabled = future.length === 0;
      const cell = curTab().cells[cellKey(selA.r, selA.c)] || {};
      const s = cell.s || {};
      bBtn.classList.toggle('on', !!s.b);
      iBtn.classList.toggle('on', !!s.i);
      uBtn.classList.toggle('on', !!s.u);
      sBtn.classList.toggle('on', !!s.s);
      wrapBtn.classList.toggle('on', !!s.wrap);
      spoilerChk.checked = !!s.sp;
      fsSelect.value = s.fs ? String(s.fs) : '';
      [fgDrop, bgDrop, haDrop, vaDrop].forEach(part => part.sync());
      const unmerge = mergedHere();
      mergeBtn.replaceChildren(icon(unmerge ? 'unmerge' : 'merge'));
      mergeBtn.title = unmerge ? '병합 해제' : '셀 병합';
      mergeBtn.setAttribute('aria-label', mergeBtn.title);
      mergeBtn.classList.toggle('on', unmerge);
      imageDrop.classList.toggle('on', !!parseRich(cell.v)?.img);
      const rect = selRect();
      addrEl.textContent = (rect.r1 === rect.r2 && rect.c1 === rect.c2)
        ? colLabel(selA.c) + (selA.r + 1)
        : `${colLabel(rect.c1)}${rect.r1 + 1}:${colLabel(rect.c2)}${rect.r2 + 1}`;
      if (allRects().length > 1) addrEl.textContent += ` 외 ${allRects().length - 1}곳`;
      if (document.activeElement !== formulaInput) {
        formulaInput.value = cellText(cell.v);
      }
    };

    let renamingTab = false;
    const deleteTab = () => {
      if (!confirm(`"${curTab().name}" 탭을 지울까요? 저장하기 전에는 실행취소로 되돌릴 수 있어요.`)) return;
      pushHistory();
      doc.tabs.splice(tabIdx, 1);
      tabIdx = Math.max(0, tabIdx - 1);
      selA = { r: 0, c: 0 };
      selB = { r: 0, c: 0 };
      renderAll();
    };
    const tabNameInput = () => {
      const tab = curTab();
      const input = h('input', { class: 'in ch-tab-name', maxlength: 60, value: tab.name, 'aria-label': '탭 이름' });
      const finish = keep => {
        if (!renamingTab) return;
        renamingTab = false;
        const name = input.value.trim();
        if (keep && name && name !== tab.name) { pushHistory(); tab.name = name; }
        renderTabs();
      };
      input.addEventListener('blur', () => finish(true));
      input.addEventListener('keydown', e => {
        e.stopPropagation();   // 시트 단축키(Enter = 칸 입력)로 넘어가지 않게
        if (e.isComposing) return;
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
        else if (e.key === 'Escape') finish(false);
      });
      setTimeout(() => { input.focus(); input.select(); }, 0);
      return input;
    };
    const startRename = () => { renamingTab = true; renderTabs(); };
    // 지금 탭 옆 ⋯ 메뉴
    const tabMenu = () => {
      const more = h('button', { type: 'button', class: 'ch-tab-more', title: '탭 메뉴', 'aria-label': '탭 메뉴', 'aria-haspopup': 'menu', onclick: () => popMenu(more, [
        popItem('pencil', '이름 변경', startRename),
        doc.tabs.length > 1 ? popItem('trash', '탭 삭제', deleteTab, { danger: true }) : null,
      ]) }, '⋯');
      return more;
    };
    const renderTabs = () => {
      tabsBar.replaceChildren(
        ...doc.tabs.map((t, i) => {
          if (renamingTab && i === tabIdx) return tabNameInput();
          const tabBtn = h('button', {
            type: 'button',
            class: 'ch-tab-btn' + (i === tabIdx ? ' on' : ''),
            onclick: () => { if (i === tabIdx) return; tabIdx = i; selA = { r: 0, c: 0 }; selB = { r: 0, c: 0 }; renderAll(); },
            ondblclick: startRename,
          }, t.name);
          return i === tabIdx ? h('span', { class: 'ch-tab-cur' }, tabBtn, tabMenu()) : tabBtn;
        }),
        h('button', {
          type: 'button',
          class: 'ch-tab-add',
          onclick: () => {
            if (doc.tabs.length >= MAX_TABS) { toast(`탭은 최대 ${MAX_TABS}개까지 넣을 수 있어요.`, true); return; }
            pushHistory();
            doc.tabs.push(blankTab(doc));
            tabIdx = doc.tabs.length - 1;
            renderAll();
          },
        }, '+ 탭'));
    };

    const startColResize = (e, colIdx) => {
      e.preventDefault();
      e.stopPropagation();
      pushHistory();
      const tab = curTab();
      const startX = e.clientX;
      const startW = tab.colWidths[colIdx] || DEFAULT_COL_W;
      const onMove = mv => {
        const nextW = Math.max(MIN_CELL, Math.min(600, Math.round(startW + (mv.clientX - startX))));
        tab.colWidths[colIdx] = nextW;
        const colEl = gridHost.querySelector(`col[data-col="${colIdx}"]`);
        if (colEl) colEl.style.width = nextW + 'px';
      };
      const onUp = () => {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
      };
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
    };

    const startRowResize = (e, rowIdx) => {
      e.preventDefault();
      e.stopPropagation();
      pushHistory();
      const tab = curTab();
      const startY = e.clientY;
      const startH = tab.rowHeights[rowIdx] || DEFAULT_ROW_H;
      const onMove = mv => {
        const nextH = Math.max(MIN_CELL, Math.min(480, Math.round(startH + (mv.clientY - startY))));
        tab.rowHeights[rowIdx] = nextH;
        const trEl = gridHost.querySelector(`tr[data-row="${rowIdx}"]`);
        if (trEl) trEl.style.height = nextH + 'px';
      };
      const onUp = () => {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
      };
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
    };

    const renderGrid = () => {
      const tab = curTab();
      const theme = curTheme();
      const hiddenR = new Set(tab.hiddenRows || []);
      const hiddenC = new Set(tab.hiddenCols || []);
      const { master, covered } = buildMergeMaps(tab);
      const rects = allRects();

      const colgroup = h('colgroup', null,
        h('col', { style: 'width:38px' }),
        ...Array.from({ length: tab.cols }, (_, c) =>
          h('col', { 'data-col': String(c), style: `width:${tab.colWidths[c] || DEFAULT_COL_W}px` })));

      const theadRow = h('tr', null,
        h('th', { class: 'ch-hdr-corner', title: '전체 선택', onclick: () => {
          selA = { r: 0, c: 0 }; selB = { r: tab.rows - 1, c: tab.cols - 1 }; renderGrid(); syncToolbar();
        } }),
        ...Array.from({ length: tab.cols }, (_, c) =>
          h('th', {
            'data-hc': String(c),
            class: 'ch-hdr-col' + (hiddenC.has(c) ? ' hidden-mark' : '') + (rects.some(q => c >= q.c1 && c <= q.c2) ? ' active' : ''),
            onclick: e => {
              if (addKey(e)) { if (!dragFrom?.moved) toggleSelection({ r: 0, c }, { r: tab.rows - 1, c }); }
              else if (e.shiftKey) selB = { r: tab.rows - 1, c };
              else { selA = { r: 0, c }; selB = { r: tab.rows - 1, c }; }
              renderGrid(); syncToolbar();
            },
          }, colLabel(c), hiddenC.has(c) ? ' (숨김)' : '',
            h('span', { class: 'ch-col-rz', onpointerdown: e => startColResize(e, c) }))));

      const tbody = h('tbody');
      for (let r = 0; r < tab.rows; r++) {
        const tr = h('tr', {
          'data-row': String(r),
          class: hiddenR.has(r) ? 'hidden-row' : '',
          style: `height:${tab.rowHeights[r] || DEFAULT_ROW_H}px`,
        });
        tr.append(h('th', {
          'data-hr': String(r),
          class: 'ch-hdr-row' + (rects.some(q => r >= q.r1 && r <= q.r2) ? ' active' : ''),
          onclick: e => {
            if (addKey(e)) { if (!dragFrom?.moved) toggleSelection({ r, c: 0 }, { r, c: tab.cols - 1 }); }
            else if (e.shiftKey) selB = { r, c: tab.cols - 1 };
            else { selA = { r, c: 0 }; selB = { r, c: tab.cols - 1 }; }
            renderGrid(); syncToolbar();
          },
        }, String(r + 1),
          h('span', { class: 'ch-row-rz', onpointerdown: e => startRowResize(e, r) })));

        for (let c = 0; c < tab.cols; c++) {
          const k = cellKey(r, c);
          if (covered.has(k)) continue;
          const m = master.get(k);
          const cell = tab.cells[k] || {};
          const inSel = rects.some(q => inRect(q, r, c));
          const isPrimary = r === selA.r && c === selA.c;
          const role = cell.role || 'auto';
          const cls = 'ch-ed-cell' +
            (inSel ? ' in-sel' : '') +
            (isPrimary ? ' is-primary' : '') +
            (hiddenC.has(c) ? ' hidden-col' : '') +
            (cell.s?.sp ? ' is-spoiler' : '') +
            (role === 'data' ? ' role-data' : role === 'fixed' ? ' role-fixed' : '');

          const td = h('td', {
            class: cls,
            'data-r': String(r),
            'data-c': String(c),
            rowspan: m && m.rs > 1 ? m.rs : null,
            colspan: m && m.cs > 1 ? m.cs : null,
            style: cellInlineCss(cell, theme),
            onclick: e => {
              if (addKey(e)) { if (!dragFrom?.moved) toggleSelection({ r, c }, { r, c }); }
              else if (e.shiftKey) selB = { r, c };
              else { selA = { r, c }; selB = { r, c }; }
              editingKey = null;
              renderGrid();
              syncToolbar();
            },
            ondblclick: e => {
              if (addKey(e)) return;
              selA = { r, c }; selB = { r, c };
              editingKey = k;
              renderGrid();
            },
          });

          if (editingKey === k) {
            const ta = h('textarea', { class: 'ch-cell-input' }, cellText(cell.v));
            let saved = false;
            const commit = () => {
              if (saved) return;
              saved = true;
              const target = ensureCell(tab, r, c);
              if (cellText(target.v) !== ta.value) {
                pushHistory();
                target.v = ta.value;
              }
              editingKey = null;
              renderGrid();
              syncToolbar();
            };
            ta.addEventListener('blur', commit);
            ta.addEventListener('keydown', e => {
              if (e.key === 'Escape') { saved = true; editingKey = null; renderGrid(); }
              else if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                commit();
                selA = { r: Math.min(tab.rows - 1, r + 1), c };
                selB = { ...selA };
                renderGrid(); syncToolbar();
              } else if (e.key === 'Tab') {
                e.preventDefault();
                commit();
                selA = { r, c: Math.min(tab.cols - 1, c + (e.shiftKey ? -1 : 1)) };
                selA.c = Math.max(0, selA.c);
                selB = { ...selA };
                renderGrid(); syncToolbar();
              }
            });
            td.append(ta);
            setTimeout(() => { ta.focus(); ta.select(); }, 0);
          } else {
            td.append(h('div', { class: 'ch-cell-txt' }, ...cellNodes(cell, theme)));
          }
          tr.append(td);
        }
        tbody.append(tr);
      }

      const table = h('table', {
        ...sheetTableAttrs(theme, 'ch-ed-table'),
      }, colgroup, h('thead', null, theadRow), tbody);

      gridHost.replaceChildren(table);
    };

    // 머리글(A·B / 1·2)이나 칸을 끌어서 여러 줄·여러 칸 선택. 끄는 동안은 표를 다시 그리지 않고 표시만 바꿔요
    const paintSelection = () => {
      const rects = allRects();
      gridHost.querySelectorAll('[data-hc]').forEach(el => el.classList.toggle('active', rects.some(q => +el.dataset.hc >= q.c1 && +el.dataset.hc <= q.c2)));
      gridHost.querySelectorAll('[data-hr]').forEach(el => el.classList.toggle('active', rects.some(q => +el.dataset.hr >= q.r1 && +el.dataset.hr <= q.r2)));
      gridHost.querySelectorAll('td[data-r]').forEach(el => {
        const r = +el.dataset.r, c = +el.dataset.c;
        el.classList.toggle('in-sel', rects.some(q => inRect(q, r, c)));
        el.classList.toggle('is-primary', r === selA.r && c === selA.c);
      });
    };
    let dragFrom = null;
    const addKey = e => e.ctrlKey || e.metaKey;
    const hitOf = target => {
      const el = target.closest?.('[data-hc], [data-hr], td[data-r]');
      if (!el || target.closest('.ch-col-rz, .ch-row-rz, .ch-cell-input')) return null;
      if (el.dataset.hc) return { kind: 'col', r: 0, c: +el.dataset.hc };
      if (el.dataset.hr) return { kind: 'row', r: +el.dataset.hr, c: 0 };
      return { kind: 'cell', r: +el.dataset.r, c: +el.dataset.c };
    };
    // 오른쪽 클릭 메뉴. 선택 밖을 누르면 그 자리를 먼저 골라요
    gridHost.addEventListener('contextmenu', e => {
      const at = hitOf(e.target);
      if (!at) return;
      e.preventDefault();
      const tab = curTab();
      const inside = allRects().some(({ r1, r2, c1, c2 }) =>
        (at.kind === 'col' ? r1 === 0 && r2 === tab.rows - 1 : at.r >= r1 && at.r <= r2)
        && (at.kind === 'row' ? c1 === 0 && c2 === tab.cols - 1 : at.c >= c1 && at.c <= c2));
      if (!inside) {
        selA = { r: at.r, c: at.c };
        selB = { r: at.kind === 'col' ? tab.rows - 1 : at.r, c: at.kind === 'row' ? tab.cols - 1 : at.c };
        renderGrid();
        syncToolbar();
      }
      popMenu(gridHost, [
        ...(at.kind === 'cell' ? [
          ...imageItems(),
          popItem('hide', '스포일러', () => toggleStyle('sp'), { on: !!curCell().s?.sp }),
          popItem('erase', '내용 지우기', clearSelected),
          popItem(mergedHere() ? 'unmerge' : 'merge', mergedHere() ? '병합 해제' : '셀 병합', () => mergeBtn.click()),
          popLine(),
        ] : []),
        ...lineItems(),
      ], { x: e.clientX, y: e.clientY });
    });
    gridHost.addEventListener('pointerdown', e => { dragFrom = e.button === 0 && e.pointerType === 'mouse' && !e.shiftKey ? hitOf(e.target) : null; if (dragFrom) dragFrom.keep = addKey(e) ? allRects() : []; });
    gridHost.addEventListener('pointerover', e => {
      if (!dragFrom || !(e.buttons & 1)) return;
      const at = hitOf(e.target);
      if (!at || (at.r === dragFrom.r && at.c === dragFrom.c && !dragFrom.moved)) return;
      dragFrom.moved = true;
      const tab = curTab();
      setSelection({ r: dragFrom.r, c: dragFrom.c },
        { r: dragFrom.kind === 'col' ? tab.rows - 1 : at.r, c: dragFrom.kind === 'row' ? tab.cols - 1 : at.c }, dragFrom.keep);
      paintSelection();
      syncToolbar();
    });

    const renderAll = () => {
      renderTabs();
      renderGrid();
      syncToolbar();
    };

    const onKey = e => {
      if (editingKey || document.querySelector('.ch-modal-bg')) return;
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (tag === 'button' && e.key === 'Enter') return;   // 툴바 버튼을 키보드로 누를 때
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo(); else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      const tab = curTab();
      if (e.key === 'ArrowUp') { e.preventDefault(); selA = { r: Math.max(0, selA.r - 1), c: selA.c }; if (!e.shiftKey) selB = { ...selA }; renderGrid(); syncToolbar(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); selA = { r: Math.min(tab.rows - 1, selA.r + 1), c: selA.c }; if (!e.shiftKey) selB = { ...selA }; renderGrid(); syncToolbar(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); selA = { r: selA.r, c: Math.max(0, selA.c - 1) }; if (!e.shiftKey) selB = { ...selA }; renderGrid(); syncToolbar(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); selA = { r: selA.r, c: Math.min(tab.cols - 1, selA.c + 1) }; if (!e.shiftKey) selB = { ...selA }; renderGrid(); syncToolbar(); }
      else if (e.key === 'Enter' || e.key === 'F2') {
        e.preventDefault();
        editingKey = cellKey(selA.r, selA.c);
        renderGrid();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        clearSelected();
      }
    };
    document.addEventListener('keydown', onKey);
    cleanups.push(() => document.removeEventListener('keydown', onKey));

    const headerBar = h('div', { class: 'ch-ed-head' },
      h('div', { class: 'ch-ed-hint' },
        presetMode
          ? '양식 편집 중 · 파란 표시 = 값 칸(캐릭터마다 다름), 회색 표시 = 고정 라벨(캐릭터에서 수정 불가)'
          : '더블클릭으로 입력 · 끌어서 여러 칸 선택 · Ctrl+클릭으로 떨어진 칸 추가 · 오른쪽 클릭으로 메뉴'),
      h('div', { class: 'ch-ed-actions' },
        onCancel ? btn('취소', onCancel, 'sm') : null,
        btn(saveLabel, () => onSave(createPresetTemplate(doc)), 'sm solid')));

    renderAll();

    return {
      el: h('div', { class: 'ch-ed-shell' }, headerBar, toolbar, formulaBar, gridHost, tabsBar),
      getDoc: () => createPresetTemplate(doc),
      setDoc: next => { doc = createPresetTemplate(next); tabIdx = 0; renderAll(); },
    };
  }

  // ── 공통 UI 조각: 두상(BUST) / SD(전신) 역할 분리 슬롯 ───
  // 그림에서 보일 위치 "가로% 세로% 확대%". 빈 값이면 자리마다 정해 둔 기본 위치를 써요.
  const parsePos = raw => {
    const m = /^(\d{1,3}) (\d{1,3}) (\d{3})$/.exec(raw || '');
    return m ? { x: Math.min(100, +m[1]), y: Math.min(100, +m[2]), zoom: Math.min(300, Math.max(100, +m[3])) } : null;
  };
  const applyPos = (img, pos) => {
    if (!pos) return;
    const at = `${pos.x}% ${pos.y}%`;
    img.style.objectPosition = at;
    img.style.transformOrigin = at;
    img.style.scale = String(pos.zoom / 100);
  };

  // 이미지가 없거나 불러오지 못하면 빈 채로 투명하게 둬요
  function buildImageSlot(imgSrc, cls, label, charName, clickable, pos = '') {
    const slot = h('div', { class: `ch-img-slot ${cls}` });
    if (!imgSrc) return slot;
    const img = h('img', {
      src: imgSrc,
      alt: `${charName || '캐릭터'} ${label}`,
      loading: 'lazy',
      referrerpolicy: 'no-referrer',
      onerror: () => { img.remove(); slot.classList.remove('clickable'); },
    });
    applyPos(img, parsePos(pos));
    if (clickable) makeZoomable(slot, img, `${charName || '캐릭터'} · ${label}`);
    slot.append(img);
    return slot;
  }

  function makeZoomable(box, img, title) {
    box.classList.add('clickable');
    box.addEventListener('click', e => {
      if (!img.isConnected) return;
      e.stopPropagation();
      e.preventDefault();
      showLightbox(img.src, title);
    });
  }

  const bustSlot = (ch, { cls = '', clickable = false } = {}) =>
    buildImageSlot(ch.bust_image, `ch-bust-slot ${cls}`.trim(), '두상', ch.name, clickable, ch.bust_pos);

  // SD 그림에서 투명한 여백을 뺀 실제 자리(0~1). 다른 사이트 그림이라 읽을 수 없으면 null
  const sdBounds = new Map();
  function readSdBounds(src) {
    if (!sdBounds.has(src)) sdBounds.set(src, new Promise(resolve => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
      img.onerror = () => resolve(null);
      img.onload = () => {
        try {
          const scale = Math.min(1, 240 / Math.max(img.naturalWidth, img.naturalHeight));
          const w = Math.max(1, Math.round(img.naturalWidth * scale)), ht = Math.max(1, Math.round(img.naturalHeight * scale));
          const ctx = h('canvas', { width: w, height: ht }).getContext('2d');
          ctx.drawImage(img, 0, 0, w, ht);
          const px = ctx.getImageData(0, 0, w, ht).data;
          let x0 = w, y0 = ht, x1 = 0, y1 = 0;
          for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) {
            if (px[(y * w + x) * 4 + 3] < 40) continue;
            x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
          }
          resolve(x1 > x0 && y1 > y0 ? { right: x1 / w, top: y0 / ht, bottom: y1 / ht, ratio: (x1 - x0) / (y1 - y0) } : null);
        } catch { resolve(null); }
      };
      img.src = src;
    }));
    return sdBounds.get(src);
  }
  // 라인업: SD의 머리끝부터 발끝까지가 줄 높이에 꽉 차게. 아주 넓은 그림은 이름을 가리지 않는 폭까지만 키워요
  const SD_FILL_RATIO = 1.25;
  async function fillSdRow(wrap, img) {
    if (!wrap.closest('.ch-grid-lineup')) return;
    const b = await readSdBounds(img.src);
    if (!b) return;
    const k = Math.min(1, SD_FILL_RATIO / b.ratio) / (b.bottom - b.top);
    wrap.style.setProperty('--sd-h', k.toFixed(4));
    wrap.style.setProperty('--sd-b', ((b.bottom - 1) * k).toFixed(4));
    wrap.style.setProperty('--sd-x', ((1 - b.right) * 100).toFixed(2) + '%');
    wrap.classList.add('is-filled');
  }

  // 칸 없이 서 있는 SD. 입체감(흰 테두리·색 그림자)은 CSS가 맡아요
  function sdFloat(ch, { cls = '', clickable = false } = {}) {
    const wrap = h('div', { class: `ch-sd-float ${cls}`.trim() });
    if (!ch.sd_image) return wrap;
    const img = h('img', {
      src: ch.sd_image,
      alt: `${ch.name || '캐릭터'} SD`,
      loading: 'lazy',
      referrerpolicy: 'no-referrer',
      onload: () => fillSdRow(wrap, img),
      onerror: () => { img.remove(); wrap.classList.remove('has-img', 'clickable'); },
    });
    wrap.classList.add('has-img');
    if (clickable) makeZoomable(wrap, img, `${ch.name || '캐릭터'} · SD`);
    wrap.append(img);
    return wrap;
  }

  // ── 룰 관리 모달 (게시판 전용 독립 룰 관리) ───────────────
  function openRuleManagerModal(initialRules, onChanged) {
    let rules = initialRules.map(r => ({ ...r }));
    const addInput = h('textarea', {
      class: 'in ch-rule-add-in',
      rows: 2,
      placeholder: '새 룰 이름 입력 (쉼표 또는 줄바꿈으로 여러 개 한 번에 추가)',
    });
    const listWrap = h('div', { class: 'ch-rule-mgr-list' });

    const applyUpdate = async nextRules => {
      rules = nextRules.map(r => ({ ...r }));
      renderRows();
      if (onChanged) await onChanged(rules);
    };

    const addRules = async () => {
      const names = addInput.value.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
      if (!names.length) { toast('추가할 룰 이름을 입력해 주세요.', true); addInput.focus(); return; }
      try {
        const { data } = await post('character_rule_save', { names });
        addInput.value = '';
        toast(data.added ? `룰 ${data.added}개를 추가했어요.` : '이미 등록된 룰이에요.');
        await applyUpdate(data.rules || []);
      } catch (err) { toast(err.message, true); }
    };

    const moveRule = async (idx, delta) => {
      const nextIdx = idx + delta;
      if (nextIdx < 0 || nextIdx >= rules.length) return;
      const reordered = rules.slice();
      const [item] = reordered.splice(idx, 1);
      reordered.splice(nextIdx, 0, item);
      try {
        const { data } = await post('character_rule_save', { order: reordered.map(r => r.id) });
        await applyUpdate(data.rules || []);
      } catch (err) { toast(err.message, true); }
    };

    const renderRows = () => {
      if (!rules.length) {
        listWrap.replaceChildren(h('p', { class: 'ch-dim ch-rule-empty' }, '아직 등록된 룰이 없어요. 위 입력창에서 룰을 추가해 주세요.'));
        return;
      }
      listWrap.replaceChildren(...rules.map((r, idx) => {
        const nameIn = h('input', { class: 'in ch-rule-row-in', maxlength: 80, value: r.name, 'aria-label': `${r.name} 이름` });
        const saveName = async () => {
          const nextName = nameIn.value.trim();
          if (!nextName) { toast('룰 이름을 입력해 주세요.', true); nameIn.focus(); return; }
          if (nextName === r.name) return;
          try {
            const { data } = await post('character_rule_save', { id: r.id, name: nextName });
            toast(`"${r.name}" → "${nextName}" 변경했어요.`);
            await applyUpdate(data.rules || []);
          } catch (err) { toast(err.message, true); }
        };
        nameIn.addEventListener('keydown', e => {
          if (e.key === 'Enter') { e.preventDefault(); saveName(); }
        });
        const upBtn = h('button', { type: 'button', class: 'btn sm ch-icon-btn', title: '위로', disabled: idx === 0, onclick: () => moveRule(idx, -1) }, '▲');
        const downBtn = h('button', { type: 'button', class: 'btn sm ch-icon-btn', title: '아래로', disabled: idx === rules.length - 1, onclick: () => moveRule(idx, 1) }, '▼');
        return h('div', { class: 'ch-rule-row' },
          h('div', { class: 'ch-rule-order' }, upBtn, downBtn),
          nameIn,
          h('span', { class: 'ch-rule-cnt' }, `${r.count}명`),
          btn('변경', saveName, 'sm'),
          btn('삭제', async () => {
            const msg = r.count > 0
              ? `"${r.name}" 룰을 삭제할까요?\n소속 캐릭터 ${r.count}명은 '미분류'로 바뀝니다.`
              : `"${r.name}" 룰을 삭제할까요?`;
            if (!confirm(msg)) return;
            try {
              const { data } = await post('character_rule_delete', { id: r.id });
              toast(`"${r.name}" 룰을 삭제했어요.`);
              await applyUpdate(data.rules || []);
            } catch (err) { toast(err.message, true); }
          }, 'sm danger'));
      }));
    };

    renderRows();
    openModal({
      title: '룰 관리',
      wide: true,
      body: h('div', { class: 'ch-stack ch-rule-mgr' },
        h('div', { class: 'ch-rule-add-bar' },
          addInput,
          btn('룰 추가', addRules, 'solid')),
        h('p', { class: 'ch-modal-hint' },
          '여기에 등록한 룰만 이 캐릭터 게시판의 필터·그룹·등록 폼 칩에 표시돼요. 순서를 바꾸면 목록의 룰 정렬 순서에도 그대로 반영됩니다.'),
        listWrap),
      actions: [close => btn('닫기', close, 'solid')],
    });
  }

  // ── 리스트 스킨 설정 모달 (관리자) ────────────────────────
  const SAMPLE_CHARACTER = {
    name: '캐릭터 이름', name_orig: 'Character', subtitle: '부제《Signature》', rule: '룰 이름', tagline: '캐치프레이즈가 여기에 표시돼요.', tags: '태그',
    bust_color: DEFAULT_BUST_COLOR,
  };

  function normalizeListSettings(raw) {
    return {
      list_style: LIST_STYLE_IDS.includes(raw?.list_style) ? raw.list_style : 'archive',
      group_by_rule: raw?.group_by_rule !== false,
      char_accent: raw?.char_accent === true,
      hover_fx: HOVER_FX.some(x => x.fx === raw?.hover_fx) ? raw.hover_fx : 'auto',
      per_row: Number(raw?.per_row) || 0,
      per_row_mobile: Number(raw?.per_row_mobile) || 0,
      show: Object.fromEntries(LIST_FIELDS.map(([key, , shown]) => [key, raw?.show?.[key] ?? shown])),
    };
  }

  function listGridAttrs(settings) {
    const wide = LIST_STYLE_PRESETS.find(p => p.id === settings.list_style)?.dir === 'wide';
    const pc = Math.min(settings.per_row, wide ? PER_ROW_WIDE_MAX : PER_ROW_MAX);
    const mobile = Math.min(settings.per_row_mobile, wide ? PER_ROW_WIDE_MOBILE_MAX : PER_ROW_MOBILE_MAX);
    return {
      class: `${listGridClass(settings.list_style)} fx-${fxOf(settings)}` + (pc ? ' has-cols' : '') + (mobile ? ' has-cols-m' : ''),
      style: `--ch-cols:${pc || 1};--ch-cols-m:${mobile || 1}`,
    };
  }

  // ── 순서 관리 모달: 대표 캐릭터를 앞에 고정 ─────────────────
  function openOrderModal(entries, onSaved) {
    const sorted = entries.slice().sort(byPinnedOrder);
    let pinned = sorted.filter(ch => ch.sort_order !== 0);
    const pinnedBox = h('div', { class: 'ch-order-list' });
    const restBox = h('div', { class: 'ch-order-list' });
    const setPinned = next => { pinned = next; render(); };
    const swap = (i, j) => setPinned(pinned.map((ch, k) => (k === i ? pinned[j] : k === j ? pinned[i] : ch)));
    const iconBtn = (label, title, disabled, onclick) =>
      h('button', { type: 'button', class: 'btn sm ch-icon-btn', title, 'aria-label': title, disabled, onclick }, label);
    const row = (ch, num, ...controls) => h('div', { class: 'ch-order-row' },
      h('span', { class: 'ch-order-no' }, num),
      bustSlot(ch, { cls: 'ch-order-thumb' }),
      h('span', { class: 'ch-order-name' }, h('strong', null, ch.name), h('small', null, ch.rule || '미분류')),
      ...controls);
    const render = () => {
      pinnedBox.replaceChildren(...(pinned.length
        ? pinned.map((ch, i) => row(ch, String(i + 1),
          iconBtn('▲', `${ch.name} 앞으로`, i === 0, () => swap(i, i - 1)),
          iconBtn('▼', `${ch.name} 뒤로`, i === pinned.length - 1, () => swap(i, i + 1)),
          btn('해제', () => setPinned(pinned.filter(x => x !== ch)), 'sm')))
        : [h('p', { class: 'ch-dim' }, '아직 고정한 캐릭터가 없어요. 아래에서 "앞에 고정"을 눌러 주세요.')]));
      restBox.replaceChildren(...sorted.filter(ch => !pinned.includes(ch)).sort((a, b) => b.id - a.id)
        .map(ch => row(ch, '', btn('앞에 고정', () => setPinned([...pinned, ch]), 'sm'))));
    };
    render();
    openModal({
      title: '순서 관리',
      wide: true,
      body: h('div', { class: 'ch-stack' },
        h('p', { class: 'ch-modal-hint' }, '고정한 캐릭터가 번호 순서대로 맨 앞에 나오고, 나머지는 그 뒤에 최근 등록순으로 나와요. 룰별로 모아 볼 때는 각 룰 안에서 적용돼요.'),
        h('h4', { class: 'ch-style-dir' }, '대표 캐릭터', h('span', null, '1번이 맨 앞')),
        pinnedBox,
        h('h4', { class: 'ch-style-dir' }, '나머지', h('span', null, '최근 등록순')),
        restBox),
      actions: [
        close => btn('취소', close),
        close => btn('순서 저장', async () => {
          try {
            await post('character_order_save', { ids: pinned.map(ch => ch.id) });
            toast('캐릭터 순서를 저장했어요.');
            close();
            if (onSaved) await onSaved();
          } catch (err) { toast(err.message, true); }
        }, 'solid'),
      ],
    });
  }

  // 미리보기는 실제 목록과 같은 카드를 그대로 그려요
  function openSkinSettingsModal(currentSettings, sample, onSaved) {
    const initial = normalizeListSettings(currentSettings);
    let selectedStyle = initial.list_style;
    let show = initial.show;
    const groupChk = h('input', { type: 'checkbox', checked: initial.group_by_rule });
    const accentChk = h('input', { type: 'checkbox', checked: initial.char_accent, onchange: () => renderPreviews() });

    const cards = LIST_STYLE_PRESETS.map(preset => {
      const preview = h('div', { class: `${listGridClass(preset.id)} ch-style-preview`, 'aria-hidden': 'true' });
      const card = h('button', {
        type: 'button',
        class: `ch-style-card is-${preset.id}` + (selectedStyle === preset.id ? ' on' : ''),
        'aria-pressed': String(selectedStyle === preset.id),
        onclick: () => {
          selectedStyle = preset.id;
          renderStage();
          cards.forEach(c => {
            c.el.classList.toggle('on', c.id === preset.id);
            c.el.setAttribute('aria-pressed', String(c.id === preset.id));
          });
        },
      },
        preview,
        h('div', { class: 'ch-style-info' },
          h('strong', null, preset.label),
          h('span', null, preset.desc)));
      return { id: preset.id, dir: preset.dir, el: card, preview };
    });
    // 루비를 아직 안 쓴 캐릭터라도 필기체 자리가 보이게 예시를 채워요
    const shown = sample ? { ...sample, subtitle: splitSubtitle(sample.subtitle).ruby ? sample.subtitle : joinSubtitle(splitSubtitle(sample.subtitle).text || '부제', 'Signature') } : SAMPLE_CHARACTER;
    const renderPreviews = () => {
      cards.forEach(c => c.preview.replaceChildren(codexCard(shown, { show, char_accent: accentChk.checked }, 'div')));
      renderStage();
    };

    // 호버 효과: 고른 리스트 스킨에 적용한 모습을 되풀이해서 보여줘요
    let hoverFx = initial.hover_fx;
    const stage = h('div', { class: 'ch-fx-stage', 'aria-hidden': 'true' });
    const fxBtns = HOVER_FX.map(({ fx, label, desc }) => h('button', { type: 'button', class: 'ch-style-card ch-fx-item', onclick: () => { hoverFx = fx; renderStage(); } },
      h('div', { class: 'ch-style-info' }, h('strong', null, label), h('span', null, desc))));
    let beat = 0;
    const setLive = on => {
      const card = stage.querySelector('.ch-codex-card');
      if (!card) return;
      card.classList.toggle('is-live', on);
      card.style.setProperty('--mx', on ? '.9' : '0');
      card.style.setProperty('--my', on ? '-.7' : '0');
    };
    const renderStage = () => {
      const real = fxOf({ hover_fx: hoverFx, list_style: selectedStyle });
      fxBtns.forEach((b, i) => { b.classList.toggle('on', HOVER_FX[i].fx === hoverFx); b.setAttribute('aria-pressed', String(HOVER_FX[i].fx === hoverFx)); });
      const auto = HOVER_FX.find(x => x.fx === AUTO_FX[selectedStyle]).label;
      fxBtns[0].querySelector('span').textContent = `스킨마다 어울리는 효과 · 지금 스킨은 ${auto}`;
      const wide = LIST_STYLE_PRESETS.find(p => p.id === selectedStyle)?.dir === 'wide';
      stage.className = `ch-fx-stage ${wide ? 'is-wide' : 'is-tall'}`;
      stage.replaceChildren(h('div', { class: `${listGridClass(selectedStyle)} ch-style-preview fx-${real}` }, codexCard(shown, { show, char_accent: accentChk.checked }, 'div')));
      clearInterval(beat);
      let on = false;
      setTimeout(() => setLive(on = true), 350);
      beat = setInterval(() => {
        if (!stage.isConnected) { clearInterval(beat); return; }
        setLive(on = !on);
      }, 1500);
    };

    const perRowSelect = (max, value) => {
      const sel = h('select', { class: 'in ch-compact-sel' },
        h('option', { value: '0' }, '자동'),
        ...Array.from({ length: max }, (_, i) => h('option', { value: String(i + 1) }, `${i + 1}명`)));
      sel.value = String(value);
      return sel;
    };
    const perRowSel = perRowSelect(PER_ROW_MAX, initial.per_row);
    const perRowMobileSel = perRowSelect(PER_ROW_MOBILE_MAX, initial.per_row_mobile);

    const fieldChecks = LIST_FIELDS.map(([key, label]) => h('label', { class: 'ch-chk-row' },
      h('input', {
        type: 'checkbox',
        checked: show[key],
        onchange: e => { show = { ...show, [key]: e.target.checked }; renderPreviews(); },
      }),
      h('span', null, label)));

    renderPreviews();
    openModal({
      title: '리스트 스킨 설정',
      wide: true,
      body: h('div', { class: 'ch-stack' },
        h('div', { class: 'ch-field-row', role: 'group', 'aria-label': '표시 항목' },
          h('strong', null, '표시 항목'), ...fieldChecks),
        h('div', { class: 'ch-field-row', role: 'group', 'aria-label': '한 줄 인원' },
          h('strong', null, '한 줄 인원'),
          h('label', { class: 'ch-chk-row' }, h('span', null, 'PC'), perRowSel),
          h('label', { class: 'ch-chk-row' }, h('span', null, '모바일'), perRowMobileSel),
          h('small', { class: 'ch-dim' }, `가로형은 PC ${PER_ROW_WIDE_MAX}명, 모바일 ${PER_ROW_WIDE_MOBILE_MAX}명까지만 적용돼요. 창 폭이 760px 이하면 모바일 값을 써요.`)),
        ...LIST_STYLE_DIRS.flatMap(([dir, label, desc]) => [
          h('h4', { class: 'ch-style-dir' }, label, h('span', null, desc)),
          h('div', { class: `ch-style-grid is-${dir}`, role: 'group', 'aria-label': label },
            ...cards.filter(c => c.dir === dir).map(c => c.el)),
        ]),
        h('h4', { class: 'ch-style-dir' }, '호버 효과', h('span', null, '마우스를 올렸을 때의 움직임 · 터치 기기에서는 나오지 않아요')),
        h('div', { class: 'ch-fx-row' },
          h('div', { class: 'ch-fx-list', role: 'group', 'aria-label': '호버 효과' }, ...fxBtns),
          stage),
        h('label', { class: 'ch-chk-row' },
          accentChk,
          h('span', null, '선 장식도 캐릭터 포인트 컬러로 (끄면 홈페이지 테마색)')),
        h('label', { class: 'ch-chk-row' },
          groupChk,
          h('span', null, '기본으로 룰별 모아보기 사용'))),
      actions: [
        close => btn('취소', close),
        close => btn('스킨 적용', async () => {
          try {
            const { data } = await post('character_settings_save', {
              list_style: selectedStyle,
              group_by_rule: !!groupChk.checked,
              char_accent: accentChk.checked,
              hover_fx: hoverFx,
              per_row: Number(perRowSel.value),
              per_row_mobile: Number(perRowMobileSel.value),
              show,
            });
            toast('리스트 스킨 설정을 저장했어요.');
            if (onSaved) onSaved(data.settings);
            close();
          } catch (err) { toast(err.message, true); }
        }, 'solid'),
      ],
    });
  }

  // ── 시트 업로드 / 프리셋 머지 모달 ───────────────────────
  // onApply({ doc, presetId, template, values }): presetId가 있으면 양식 연결(값만 저장), 0이면 doc을 통째로 저장
  // templateOnly: 양식 관리 화면처럼 시트를 읽기만 할 때
  async function openUploadSheetModal({ presets = [], templateOnly = false, defaultPresetId = 0, rule = '', charName = '', initial = null, existing = null, onApply }) {
    let parsedDoc = null;
    let parsedName = '';
    let source = null;
    let templates = [];
    const templatesReady = templateOnly || !presets.length
      ? Promise.resolve()
      : get('character_presets', { full: '1' }).then(({ data }) => { templates = data.filter(p => p.template); });
    templatesReady.catch(() => { /* 파일을 고른 뒤 handleFiles에서 알려요 */ });

    const modeSel = h('select', { class: 'in' });
    const nameIn = h('input', { class: 'in', maxlength: 120, placeholder: '예: CoC 7판 탐사자 시트' });
    const tabSel = h('select', { class: 'in' });
    const tabField = h('label', { class: 'ch-field', hidden: true }, h('span', null, '가져올 탭'), tabSel);
    const modeField = h('label', { class: 'ch-field', hidden: true }, h('span', null, '저장 방식'), modeSel);
    const nameField = h('label', { class: 'ch-field', hidden: true }, h('span', null, '양식 이름 *'), nameIn);
    // 이미 시트가 있으면 새 탭으로 덧붙이는 게 기본이에요
    const current = existing?.tabs?.length ? existing : null;
    const placeSel = h('select', { class: 'in' },
      h('option', { value: 'add' }, '지금 시트는 두고 새 탭으로 추가'),
      h('option', { value: 'replace' }, '지금 시트를 지우고 바꾸기'));
    const placeField = h('label', { class: 'ch-field', hidden: true }, h('span', null, '넣을 위치'), placeSel);
    const adding = () => !!current && placeSel.value === 'add';
    const statusEl = h('p', { class: 'ch-modal-note' }, '구글 시트에서 [파일 → 다운로드 → 웹페이지(.html)]로 받은 ZIP 파일을 그대로 올려 주세요. 캐릭터가 탭마다 들어 있으면 올린 뒤에 고를 수 있어요.');
    const resultEl = h('div', { class: 'ch-upload-ok', hidden: true });
    const applyBtn = btn('시트 적용', () => apply(), 'solid');
    applyBtn.disabled = true;

    const chosen = () => (adding() ? null : templates.find(p => 'preset:' + p.id === modeSel.value) || null);
    const syncMode = () => {
      if (!parsedDoc) return;
      placeField.hidden = !current;
      modeField.hidden = templateOnly || adding();
      nameField.hidden = templateOnly || adding() || modeSel.value !== 'new';
      const p = chosen();
      const lines = [`탭 ${parsedDoc.tabs.length}개 · ${parsedDoc.tabs.map(t => `${t.name} (${t.rows}×${t.cols})`).join(', ')}`];
      if (p) {
        const { score, lost, extraTabs } = compareWithTemplate(p.template, parsedDoc);
        if (score < SAME_FORM_SCORE) lines.push('이 양식과 라벨 위치가 많이 달라요. 다른 양식이면 "새 양식으로 저장"을 골라 주세요.');
        else lines.push('같은 양식이에요. 양식과 다른 값만 저장해요.');
        if (extraTabs.length) lines.push(`양식에 없는 탭: ${extraTabs.join(', ')}`);
        if (lost) lines.push(`양식에 자리가 없는 ${lost}칸은 저장되지 않아요.`);
      } else if (adding()) {
        lines.push(`지금 있는 탭 ${current.tabs.length}개(${current.tabs.map(t => t.name).join(', ')})는 그대로 두고 뒤에 추가해요.`);
        if (existing.linked) lines.push('탭을 추가하면 이 캐릭터의 시트는 양식에서 떨어져 따로 저장돼요. 내용은 그대로예요.');
      } else if (!templateOnly && modeSel.value === 'new') {
        lines.push('이 시트의 디자인을 양식으로 한 번만 저장해요. 다음 캐릭터부터는 값만 저장돼요.');
      } else if (!templateOnly) {
        lines.push('이 시트의 디자인 그대로 이 캐릭터에 저장해요.');
      }
      const pics = localImages(parsedDoc);
      const missing = pics.filter(cell => !source?.images.has(parseRich(cell.v).img.split('/').pop())).length;
      if (pics.length > missing) lines.push(`시트 안 이미지 ${pics.length - missing}개도 함께 올려요.`);
      if (missing) lines.push(`이미지 ${missing}개는 파일이 없어서 비워 둬요. ZIP으로 올리면 함께 들어가요.`);
      resultEl.replaceChildren(h('strong', null, parsedName), ...lines.map(t => h('span', null, t)));
      resultEl.hidden = false;
      applyBtn.disabled = false;
    };
    modeSel.addEventListener('change', syncMode);
    placeSel.addEventListener('change', syncMode);

    const accept = (doc, name) => {
      parsedDoc = doc;
      parsedName = name;
      if (!templateOnly) {
        const ranked = templates.map(p => ({ p, ...compareWithTemplate(p.template, doc) }))
          .sort((a, b) => b.score - a.score || (b.p.id === defaultPresetId) - (a.p.id === defaultPresetId));
        modeSel.replaceChildren(
          ...ranked.map(({ p }) => h('option', { value: 'preset:' + p.id }, `"${p.name}" 양식에 값만 저장`)),
          h('option', { value: 'solo' }, '이 캐릭터에 디자인 그대로 저장'),
          h('option', { value: 'new' }, '양식으로 저장 (똑같은 양식을 여러 명이 쓸 때)'));
        modeSel.value = ranked[0]?.score >= SAME_FORM_SCORE && !ranked[0].extraTabs.length ? 'preset:' + ranked[0].p.id : 'solo';
        nameIn.value = rule ? `${rule} 시트` : name.replace(/\.[^.]+$/, '');
      }
      statusEl.textContent = '시트를 읽었어요. 내용을 확인하고 적용해 주세요.';
      syncMode();
    };

    // 탭이 여러 개면 캐릭터 이름과 맞는 탭을 먼저 골라 두고, 못 찾으면 직접 고르게 해요
    const ALL_TABS = 'all';
    const plain = text => String(text).replace(/\(.*?\)/g, '').replace(/[\s_·.-]/g, '').toLowerCase();
    const guessTab = names => {
      const who = plain(charName);
      if (!who) return -1;
      const only = test => {   // 이름이 같은 탭이 둘 이상이면 넘겨짚지 않아요
        const hits = names.map((n, i) => (plain(n) && test(plain(n)) ? i : -1)).filter(i => i >= 0);
        return hits.length === 1 ? hits[0] : hits.length ? -2 : -1;
      };
      const exact = only(n => n === who);
      return exact === -1 ? only(n => who.includes(n) || n.includes(who)) : exact;
    };
    const readTab = async () => {
      parsedDoc = null;
      applyBtn.disabled = true;
      if (tabSel.value === '') { for (const el of [resultEl, placeField, modeField, nameField]) el.hidden = true; return; }
      const picks = tabSel.value === ALL_TABS ? source.tabs.map((_, i) => i).slice(0, MAX_TABS) : [Number(tabSel.value)];
      const doc = await source.read(picks);
      accept(doc, picks.length > 1 ? parsedName : source.tabs[picks[0]]);
    };
    const showError = err => {
      parsedDoc = null;
      applyBtn.disabled = true;
      for (const el of [resultEl, tabField, placeField, modeField, nameField]) el.hidden = true;
      statusEl.textContent = err.message || '시트를 읽지 못했어요.';
    };
    tabSel.addEventListener('change', () => readTab().catch(showError));

    const handleFiles = async files => {
      if (!files?.length) return;
      parsedName = files.length > 1 ? `${files[0].name} 외 ${files.length - 1}개` : files[0].name;
      statusEl.textContent = `읽는 중… (${parsedName})`;
      try {
        [source] = await Promise.all([openSheetSource([...files]), templatesReady]);
        const many = source.tabs.length > 1;
        const guess = guessTab(source.tabs);
        fill(tabSel,
          many ? h('option', { value: '' }, `탭 ${source.tabs.length}개 중에서 고르세요`) : null,
          ...source.tabs.map((name, i) => h('option', { value: String(i) }, name)),
          many ? h('option', { value: ALL_TABS }, `탭 ${source.tabs.length}개 모두 (각각 탭으로)`) : null);
        // HTML 파일을 여러 개 골랐으면 전부 가져오려는 것이니, 파일마다 탭으로 넣어요
        const severalFiles = [...files].filter(f => /\.html?$/i.test(f.name)).length > 1;
        tabSel.value = !many ? '0' : severalFiles ? ALL_TABS : guess >= 0 ? String(guess) : '';
        tabField.hidden = !many;
        if (many && tabSel.value === '') statusEl.textContent = '파일에 탭이 여러 개 있어요. 이 캐릭터의 탭을 골라 주세요.';
        await readTab();
      } catch (err) { showError(err); }
    };

    const applyToPreset = async p => {
      const template = createPresetTemplate(p.template);
      const merged = applyDataToPreset(template, parsedDoc).doc;
      if (existing?.tabs && p.id === defaultPresetId) {   // 같은 양식으로 다시 올려도 이 캐릭터에 걸어 둔 스포일러는 남겨요
        const before = new Map();
        eachCell(existing, cell => before.set(cell.k, !!cell.s?.sp));
        eachCell(merged, cell => { if (before.has(cell.k)) setSpoiler(cell, before.get(cell.k)); });
      }
      const values = extractValues(template, merged);
      const { doc: smarter, learned } = learnDataCells(template, values);
      const looksSame = compareWithTemplate(template, parsedDoc).score >= SAME_FORM_SCORE;
      if (learned && looksSame) {
        await post('character_preset_save', { id: p.id, name: p.name, rule: p.rule, description: p.description, template: packDoc(smarter) });
      }
      return { doc: merged, presetId: p.id, template: learned && looksSame ? smarter : template, values };
    };
    const applyAsNew = async () => {
      const name = nameIn.value.trim();
      if (!name) { nameIn.focus(); throw new Error('양식 이름을 입력해 주세요.'); }
      const template = createPresetTemplate(parsedDoc);
      const { data } = await post('character_preset_save', { id: 0, name, rule, description: '', template: packDoc(template) });
      presets.push({ id: data.id, name, rule, description: '', used: 0 });
      return { doc: template, presetId: data.id, template, values: {} };
    };
    const apply = async () => {
      if (!parsedDoc) return;
      applyBtn.disabled = true;
      try {
        if (adding()) appendTabs(current, parsedDoc);   // 탭 수를 넘기면 이미지를 올리기 전에 알려요
        await uploadSheetImages(parsedDoc, source?.images || new Map(), (n, all) => { statusEl.textContent = `이미지 올리는 중… ${n}/${all}`; });
        const p = chosen();
        const result = adding() ? { doc: appendTabs(current, parsedDoc), presetId: 0, template: null, values: null, firstTab: current.tabs.length }
          : p ? await applyToPreset(p)
          : !templateOnly && modeSel.value === 'new' ? await applyAsNew()
            : { doc: parsedDoc, presetId: 0, template: null, values: null };
        await onApply(result);
        modal.close();
      } catch (err) {
        toast(err.message, true);
        applyBtn.disabled = false;
      }
    };

    const dropBtn = h('button', { type: 'button', class: 'ch-dropzone' }, '클릭하거나 시트 파일을 끌어다 놓으세요 (.zip · .html · .xlsx · .csv · .tsv)');
    dropBtn.addEventListener('click', async () => handleFiles(await NHFilePicker.choose('.zip,.html,.htm,.xlsx,.csv,.tsv,.jpg,.jpeg,.png,.webp,.gif', true)));
    for (const ev of ['dragenter', 'dragover']) dropBtn.addEventListener(ev, e => { e.preventDefault(); dropBtn.classList.add('over'); });
    for (const ev of ['dragleave', 'drop']) dropBtn.addEventListener(ev, e => { e.preventDefault(); dropBtn.classList.remove('over'); });
    dropBtn.addEventListener('drop', e => handleFiles(e.dataTransfer?.files));

    const modal = openModal({
      title: '시트 파일 업로드',
      body: h('div', { class: 'ch-stack' }, initial ? null : dropBtn, statusEl, tabField, placeField, resultEl, modeField, nameField),
      actions: [close => btn('취소', close), () => applyBtn],
    });
    if (initial) {
      statusEl.textContent = '저장된 양식과 비교하는 중…';
      try { await templatesReady; accept(initial.doc, initial.name); } catch (err) { statusEl.textContent = err.message; }
    }
    return modal;
  }

  function openSavePresetModal({ templateDoc, defaultRule = '', onSaved }) {
    const nameIn = h('input', { class: 'in', maxlength: 120, placeholder: '예: CoC 7판 탐사자 시트' });
    const ruleIn = h('input', { class: 'in', maxlength: 80, placeholder: '예: CoC 7판', value: defaultRule });
    const descIn = h('input', { class: 'in', maxlength: 300, placeholder: '간단한 설명 (선택)' });
    openModal({
      title: '이 시트를 양식으로 저장',
      body: h('div', { class: 'ch-stack' },
        h('label', { class: 'ch-field' }, h('span', null, '양식 이름 *'), nameIn),
        h('label', { class: 'ch-field' }, h('span', null, '연결 룰'), ruleIn),
        h('label', { class: 'ch-field' }, h('span', null, '설명'), descIn),
        h('p', { class: 'ch-modal-hint' }, '디자인은 양식에 한 번만 저장되고, 이 캐릭터에는 값만 남아요.')),
      actions: [
        close => btn('취소', close),
        close => btn('저장', async () => {
          const name = nameIn.value.trim();
          if (!name) { toast('양식 이름을 입력해 주세요.', true); nameIn.focus(); return; }
          try {
            const template = createPresetTemplate(templateDoc);
            const { data } = await post('character_preset_save', { id: 0, name, rule: ruleIn.value.trim(), description: descIn.value.trim(), template: packDoc(template) });
            await onSaved(data.id, name, template);
            toast(`양식 "${name}"을(를) 저장했어요.`);
            close();
          } catch (err) { toast(err.message, true); }
        }, 'solid'),
      ],
    });
  }

  // ── 이미지 첨부 칸 (등록·수정 폼용) ──────────────────
  // 이미지 첨부 칸은 페어 게시판(skins/pair)의 pairImagePicker와 구성·문구를 같게 유지해요:
  // 첨부 방식(IMGUR · 직접 첨부 · 주소 입력) → 파일 + 비우기 → 상태 → 미리보기 + 위치 슬라이더 → 안내
  const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  const IMAGE_MAX = 5 * 1024 * 1024;
  const MAX_ZOOM = 300;
  const ROOM_ZOOM = 125;   // 움직일 여유가 없는 방향으로 옮기려 할 때 이만큼 확대해서 자리를 만들어요

  async function uploadToImgur(file) {
    const form = new FormData();
    form.append('file', file);
    let res;
    try {
      res = await fetch(`${API}?r=thumb_upload&host=imgur&board=${encodeURIComponent(BOARD)}`, {
        method: 'POST', credentials: 'same-origin', headers: { 'X-CSRF-Token': S.csrf }, body: form, signal: AbortSignal.timeout(60000),
      });
    } catch (err) {
      throw new Error(err.name === 'TimeoutError' ? 'IMGUR 응답이 60초 안에 오지 않았어요. 잠시 후 다시 시도해 주세요.' : '업로드 서버에 연결하지 못했어요. 네트워크를 확인하고 다시 시도해 주세요.');
    }
    const result = await res.json().catch(() => null);
    if (!result?.success) throw new Error(result?.error || `업로드 서버 응답 오류 (HTTP ${res.status})`);
    return result.data.url;
  }

  // 이미지 주소 확인. Imgur 페이지 주소(imgur.com/abc)는 이미지 주소로 바꿔 줘요.
  function normalizeImageUrl(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    let u;
    try { u = new URL(raw); } catch (err) { throw new Error('이미지 주소를 확인해 주세요.'); }
    if (!['https:', 'http:'].includes(u.protocol)) throw new Error('http(s)로 시작하는 이미지 주소를 넣어 주세요.');
    if (/^(www\.)?imgur\.com$/.test(u.hostname)) {
      if (!/^\/[a-z0-9]+\/?$/i.test(u.pathname)) throw new Error('앨범 주소 대신 i.imgur.com으로 시작하는 이미지 주소를 붙여넣어 주세요.');
      return `https://i.imgur.com/${u.pathname.split('/')[1]}.png`;
    }
    return u.href;
  }

  // 보일 위치: 미리보기를 끌거나 슬라이더로 조절해요. 틀이 여러 개면 같은 위치를 함께 써요.
  function cropEditor({ frames, initial, auto }) {
    let pos = parsePos(initial);
    const clamp = v => Math.max(0, Math.min(100, v));
    const cur = () => pos || auto;
    const slider = (label, min, max, step) => h('input', { type: 'range', min, max, step, 'aria-label': label });
    const x = slider('이미지 가로 위치', 0, 100, 1), y = slider('이미지 세로 위치', 0, 100, 1), z = slider('이미지 확대 축소', 100, MAX_ZOOM, 5);
    const readout = h('output');
    const paint = () => {
      const at = cur();
      views.forEach(({ img }) => applyPos(img, at));
      x.value = at.x; y.value = at.y; z.value = at.zoom;
      readout.textContent = `${Math.round(at.x)}% / ${Math.round(at.y)}% / ${at.zoom}%`;
    };
    const set = next => { pos = { ...cur(), ...next }; paint(); };
    // 그림이 틀보다 큰 만큼(px)이 옮길 수 있는 거리예요
    const spare = ({ frame, img }, zoom) => {
      const W = frame.clientWidth, H = frame.clientHeight;
      const cover = Math.max(W / img.naturalWidth, H / img.naturalHeight) * zoom / 100;
      return { x: img.naturalWidth * cover - W, y: img.naturalHeight * cover - H };
    };
    const withRoom = axis => (views.every(v => !v.img.naturalWidth || spare(v, cur().zoom)[axis] <= 1) ? { zoom: ROOM_ZOOM } : {});
    x.addEventListener('input', () => set({ x: Number(x.value), ...withRoom('x') }));
    y.addEventListener('input', () => set({ y: Number(y.value), ...withRoom('y') }));
    z.addEventListener('input', () => set({ zoom: Number(z.value) }));

    const views = frames.map(({ label, ratio, wide }) => {
      const img = h('img', { alt: `${label} 미리보기`, referrerpolicy: 'no-referrer', draggable: 'false' });
      const frame = h('div', { class: 'ch-crop-frame' + (wide ? ' is-wide' : ''), style: `aspect-ratio:${ratio}` }, img);
      const view = { frame, img, el: h('figure', { class: 'ch-crop-view' }, frame, h('figcaption', null, label)) };
      frame.addEventListener('pointerdown', e => {
        if (e.button !== 0 || !img.naturalWidth) return;
        e.preventDefault();
        frame.setPointerCapture(e.pointerId);
        let last = { x: e.clientX, y: e.clientY };
        const move = ev => {
          const d = { x: ev.clientX - last.x, y: ev.clientY - last.y };
          let at = cur();
          let room = spare(view, at.zoom);
          const total = { x: Math.abs(ev.clientX - e.clientX), y: Math.abs(ev.clientY - e.clientY) };
          const stuck = (room.x <= 1 && total.x > 8 && total.x > total.y) || (room.y <= 1 && total.y > 8 && total.y > total.x);
          if (stuck) {
            at = { ...at, zoom: Math.max(at.zoom, ROOM_ZOOM) };
            room = spare(view, at.zoom);
          }
          last = { x: ev.clientX, y: ev.clientY };
          set({
            zoom: at.zoom,
            x: room.x > 1 ? clamp(at.x - d.x / room.x * 100) : at.x,
            y: room.y > 1 ? clamp(at.y - d.y / room.y * 100) : at.y,
          });
        };
        const end = () => frame.removeEventListener('pointermove', move);
        frame.addEventListener('pointermove', move);
        frame.addEventListener('pointerup', end, { once: true });
        frame.addEventListener('pointercancel', end, { once: true });
      });
      return view;
    });

    const el = h('div', { class: 'ch-crop' },
      h('div', { class: 'ch-crop-views' }, ...views.map(v => v.el)),
      h('div', { class: 'ch-crop-controls' },
        h('p', { class: 'ch-dim' }, '미리보기를 끌거나 슬라이더로 위치를 맞추세요. 프레임 밖은 잘립니다.'),
        h('label', { class: 'ch-field' }, h('span', null, '가로 위치'), x),
        h('label', { class: 'ch-field' }, h('span', null, '세로 위치'), y),
        h('label', { class: 'ch-field ch-crop-zoom' }, h('span', null, '확대 / 축소'), z),
        h('div', { class: 'ch-btn-row' }, readout, btn('기본 위치로', () => { pos = null; paint(); }, 'sm'))));
    return {
      el,
      show: src => {
        el.hidden = !src;
        views.forEach(({ img }) => { if (src && img.getAttribute('src') !== src) img.src = src; });
        paint();
      },
      reset: () => { pos = null; },
      get value() { return pos ? `${Math.round(pos.x)} ${Math.round(pos.y)} ${pos.zoom}` : ''; },
    };
  }

  // color: 캐릭터 포인트 컬러(없으면 색 칸 숨김) · crop: { frames, initial, auto, fallback } · onChange: 이미지가 바뀔 때
  function imagePicker({ label, image = '', color = '', crop = null, onChange }) {
    let current = image || '';
    let point = color;
    let mode = 'imgur';
    const HINTS = {
      imgur: 'IMGUR 파일 첨부에는 관리자 설정의 Client-ID를 사용합니다.',
      local: '홈페이지 서버에 이미지를 저장합니다.',
      link: '이미지 주소는 https로 시작하는 주소를 붙여넣으세요.',
    };
    const file = h('input', { type: 'file', class: 'in', accept: IMAGE_TYPES.join(','), 'aria-label': label + ' 파일' });
    const url = h('input', { type: 'url', class: 'in', maxlength: 2048, placeholder: 'https://i.imgur.com/…png', value: /^https?:/.test(current) ? current : '' });
    const status = h('p', { class: 'ch-picker-status', role: 'status' });
    const hint = h('small', { class: 'ch-dim' }, HINTS.imgur);
    const preview = h('div', { class: 'ch-slot-preview' });
    const cropper = crop ? cropEditor(crop) : null;
    const say = (text, state = '') => { status.textContent = text; status.dataset.state = state; };

    const render = () => {
      const shown = current || crop?.fallback?.() || '';
      cropper?.show(shown);
      preview.hidden = !!cropper && !!shown;
      preview.replaceChildren(current
        ? h('img', { src: current, alt: label + ' 미리보기', referrerpolicy: 'no-referrer', onerror: () => say('이미지를 불러오지 못했어요. 주소와 공개 여부를 확인해 주세요.', 'error') })
        : '');
    };
    const setImage = next => {
      if (next !== current) cropper?.reset();   // 그림이 바뀌면 예전 위치는 의미가 없어요
      current = next;
      render();
      onChange?.();
    };

    const applyUrl = () => {
      try {
        const next = normalizeImageUrl(url.value);
        if (!next) { say('이미지 주소를 붙여넣어 주세요.'); return; }
        url.value = next;
        setImage(next);
        say('주소를 적용했어요. 미리보기를 확인하고 저장해 주세요.');
      } catch (err) { say(err.message, 'error'); }
    };
    url.addEventListener('change', applyUrl);
    url.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); applyUrl(); } });

    const upload = async () => {
      const chosen = file.files[0];
      if (!chosen) return;
      retryBtn.hidden = true;
      if (!IMAGE_TYPES.includes(chosen.type) || chosen.size > IMAGE_MAX) { say('5MB 이하의 JPG, PNG, GIF, WebP 파일을 선택해 주세요.', 'error'); return; }
      const controls = [...box.querySelectorAll('button, input')];
      controls.forEach(el => { el.disabled = true; });
      say(mode === 'imgur' ? 'IMGUR 업로드 중… 서버 응답까지 수십 초 걸릴 수 있어요.' : '업로드 중…', 'uploading');
      try {
        const next = mode === 'imgur' ? await uploadToImgur(chosen) : (await uploadFile(chosen, p => say(`업로드 중… ${p}%`, 'uploading'))).url;
        url.value = /^https?:/.test(next) ? next : '';
        setImage(next);
        say('업로드 완료 · 저장하면 캐릭터에 반영됩니다.', 'success');
      } catch (err) {
        retryBtn.hidden = false;
        say('업로드 실패 · ' + err.message, 'error');
      } finally { controls.forEach(el => { el.disabled = false; }); }
    };
    file.addEventListener('change', upload);

    const tabs = h('div', { class: 'ch-source-tabs', role: 'group', 'aria-label': label + ' 첨부 방식' },
      ...[['imgur', 'IMGUR'], ['local', '직접 첨부'], ['link', '주소 입력']].map(([key, text]) =>
        h('button', { type: 'button', 'data-source': key, 'aria-pressed': String(key === mode), onclick: () => {
          mode = key;
          tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.source === key)));
          file.hidden = key === 'link';
          urlField.hidden = applyBtn.hidden = key !== 'link';
          hint.textContent = HINTS[key];
        } }, text)));
    const clearBtn = h('button', { type: 'button', class: 'btn sm ch-clear-btn', title: '이미지 비우기', 'aria-label': '이미지 비우기', onclick: () => {
      file.value = '';
      url.value = '';
      retryBtn.hidden = true;
      setImage('');
      say('이미지를 비웠어요. 저장하면 반영됩니다.');
    } }, '✕');
    const urlField = h('label', { class: 'ch-field', hidden: true }, h('span', null, '이미지 주소'), url);
    const applyBtn = btn('주소 미리보기', applyUrl, 'sm');
    const retryBtn = btn('다시 업로드', upload, 'sm');
    applyBtn.hidden = retryBtn.hidden = true;

    const box = h('section', { class: 'ch-image-picker' },
      h('h4', null, label),
      tabs,
      h('div', { class: 'ch-file-row' }, file, clearBtn),
      urlField,
      status,
      h('div', { class: 'ch-btn-row' }, applyBtn, retryBtn),
      preview,
      cropper?.el,
      hint,
      color ? colorField(color, next => { point = next; }) : null);
    render();
    return {
      el: box,
      get color() { return point; },
      get image() { return current; },
      get pos() { return cropper?.value || ''; },
      refresh: render,
    };
  }

  // 색상표 + HEX 코드 (페어 게시판의 포인트 컬러 칸과 같은 구성)
  function colorField(initial, onPick) {
    const picker = h('input', { type: 'color', class: 'ch-color-in', value: initial, 'aria-label': '포인트 컬러 선택' });
    const code = h('input', { type: 'text', class: 'in ch-hex-in', value: initial, maxlength: 7, spellcheck: 'false', 'aria-label': '포인트 컬러 코드' });
    picker.addEventListener('input', () => { code.value = picker.value.toUpperCase(); onPick(code.value); });
    code.addEventListener('input', () => {
      const next = hexColor(code.value);
      if (next) { picker.value = next; onPick(next); }
    });
    return h('div', { class: 'ch-field' }, h('span', null, '포인트 컬러'), h('div', { class: 'ch-color-row' }, picker, code),
      h('small', { class: 'ch-dim' }, '색상표를 누르거나 HEX 코드를 입력하세요. 마우스를 올렸을 때 카드와 상세 상단에 채워지는 색이에요.'));
  }

  // ── 화면 1: 목록 (두상 + SD 이미지와, 설정에서 켠 글자 항목) ──
  function codexInfo(ch, show) {
    const text = {
      rule: ch.rule || '미분류',
      name: ch.name,
      original: ch.name_orig,
      subtitle: splitSubtitle(ch.subtitle).text,
      tagline: ch.tagline,
      tags: splitTags(ch.tags).map(t => '#' + t).join(' '),
    };
    const lines = Object.keys(text).filter(key => show[key] && text[key]);
    return lines.length
      ? h('div', { class: 'ch-codex-info' }, ...lines.map(key =>
        h(key === 'name' ? 'h3' : 'p', { class: 'ch-codex-' + key, style: `--t:${nameWidth(text[key])}` }, text[key])))
      : null;
  }

  // 호버 때 채워지는 캐릭터 포인트 컬러
  const pointStyle = ch => `--ch-point:${hexColor(ch.bust_color, DEFAULT_BUST_COLOR)}`;

  // 이름 폭 어림값(em). 카드에서 이름이 한 줄에 들어가게 글자 크기를 맞출 때 써요
  const nameWidth = name => Math.max(1, [...String(name)].reduce((sum, c) => sum + (c === ' ' ? .3 : c.codePointAt(0) < 0x2e80 && !/[ᄀ-ᇿ]/.test(c) ? .58 : .92), 0)).toFixed(2);

  const codexRuby = (ch, show) => {
    const { ruby } = splitSubtitle(ch.subtitle);
    return show.ruby && ruby ? rubySignature(ruby, 'ch-codex-ruby') : null;
  };

  // 투명하지 않은 흰 바탕 두상은 뒤에 깐 배경을 통째로 가려요. 가장자리와 이어진 흰색만 지운 그림을 만들어요(눈·옷 안쪽 흰색은 남아요).
  // 흰 바탕이 아니거나, 다른 사이트 그림이라 읽을 수 없으면 null
  const clearedWhite = new Map();
  function clearWhite(src) {
    if (!clearedWhite.has(src)) clearedWhite.set(src, new Promise(resolve => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
      img.onerror = () => resolve(null);
      img.onload = () => {
        try {
          const scale = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
          const w = Math.max(1, Math.round(img.naturalWidth * scale)), ht = Math.max(1, Math.round(img.naturalHeight * scale));
          const canvas = h('canvas', { width: w, height: ht });
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, ht);
          const data = ctx.getImageData(0, 0, w, ht), px = data.data;
          const low = i => Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
          const white = i => px[i * 4 + 3] > 250 && low(i) >= 244;
          const edge = [];
          for (let x = 0; x < w; x++) edge.push(x);
          for (let y = 1; y < ht; y++) edge.push(y * w, y * w + w - 1);
          const start = edge.filter(white);
          if (start.length < edge.length * .5) { resolve(null); return; }
          const seen = new Uint8Array(w * ht);
          const queue = start.slice();
          queue.forEach(i => { seen[i] = 1; });
          while (queue.length) {
            const i = queue.pop(), x = i % w;
            for (const n of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
              if (n < 0 || n >= seen.length || seen[n]) continue;
              if (white(n)) { seen[n] = 1; queue.push(n); }
              else seen[n] = 2;   // 그림의 테두리: 흰색이 섞인 만큼만 비쳐 보이게
            }
          }
          for (let i = 0; i < seen.length; i++) {
            if (seen[i] === 1) px[i * 4 + 3] = 0;
            else if (seen[i] === 2) px[i * 4 + 3] = Math.min(px[i * 4 + 3], Math.max(70, 255 - Math.max(0, low(i) - 150) * 2));
          }
          ctx.putImageData(data, 0, 0);
          canvas.toBlob(blob => resolve(blob ? URL.createObjectURL(blob) : null), 'image/png');
        } catch { resolve(null); }
      };
      img.src = src;
    }));
    return clearedWhite.get(src);
  }
  function codexBust(ch) {
    const slot = bustSlot(ch, { cls: 'ch-codex-bust' });
    const img = ch.hero_image ? slot.querySelector('img') : null;
    if (img) {
      img.style.visibility = 'hidden';   // 흰 바탕이 잠깐 비치지 않게
      img.addEventListener('load', async () => {
        const cut = await clearWhite(img.src);
        if (cut) img.src = cut;
        img.style.visibility = '';
      }, { once: true });
    }
    return slot;
  }

  // 두상 뒤에 까는 상단 이미지. 두상 그림의 투명한 자리로 비쳐 보여요
  function codexBack(ch) {
    if (!ch.hero_image) return null;
    const img = h('img', { class: 'ch-codex-back', src: ch.hero_image, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: () => img.remove() });
    applyPos(img, parsePos(ch.hero_pos));
    return img;
  }

  const codexCard = (ch, { show, char_accent: charAccent }, tag = 'a') => h(tag, {
    class: 'ch-codex-card',
    href: tag === 'a' ? '#/char/' + ch.id : null,
    'aria-label': tag === 'a' && !show.name ? ch.name : null,
    style: `${pointStyle(ch)};--n:${nameWidth(ch.name)}` + (charAccent ? ';--ch-accent:var(--ch-point)' : ''),
  },
    h('div', { class: 'ch-codex-visual' },
      h('div', { class: 'ch-codex-art' }, codexBack(ch), codexBust(ch)),
      show.sd ? sdFloat(ch, { cls: 'ch-codex-sd' }) : null,
      codexRuby(ch, show)),
    codexInfo(ch, show));

  async function showList(ruleParam) {
    view.replaceChildren(h('p', { class: 'dim' }, '캐릭터를 불러오는 중…'));
    const { data } = await get('character_list');
    let allEntries = data.entries || [];
    let ruleList = Array.isArray(data.rules) ? data.rules : [];
    let settings = normalizeListSettings(data.settings);
    const collapsed = new Set();

    let activeRule = ruleParam ? decodeURIComponent(ruleParam) : '__all__';
    let groupMode = settings.group_by_rule;
    let keyword = '';
    let sortBy = 'order';

    const searchIn = h('input', { class: 'in ch-search', type: 'search', placeholder: '이름 · 부제 · 태그 검색' });
    const sortSel = h('select', { class: 'in ch-sort' },
      h('option', { value: 'order' }, '기본 순서'),
      h('option', { value: 'recent' }, '최근 등록순'),
      h('option', { value: 'name' }, '이름순'));
    const groupBtn = h('button', { type: 'button', class: 'btn sm', onclick: () => { groupMode = true; syncToggles(); renderContent(); } }, '룰별');
    const flatBtn = h('button', { type: 'button', class: 'btn sm', onclick: () => { groupMode = false; syncToggles(); renderContent(); } }, '전체');

    const syncToggles = () => {
      groupBtn.classList.toggle('solid', groupMode);
      flatBtn.classList.toggle('solid', !groupMode);
    };

    const reloadData = async () => {
      const fresh = await get('character_list');
      allEntries = fresh.data.entries || [];
      ruleList = Array.isArray(fresh.data.rules) ? fresh.data.rules : [];
      if (activeRule !== '__all__' && activeRule !== '__none__' && !ruleList.some(r => r.name === activeRule)) {
        activeRule = '__all__';
      }
      renderRuleBar();
      renderContent();
    };

    const ruleBar = h('div', { class: 'ch-rule-bar', role: 'tablist', 'aria-label': '룰 필터' });
    const renderRuleBar = () => {
      const countByRule = new Map();
      let uncat = 0;
      allEntries.forEach(ch => {
        if (!ch.rule) uncat++;
        else countByRule.set(ch.rule, (countByRule.get(ch.rule) || 0) + 1);
      });
      const chips = [
        h('button', {
          type: 'button',
          class: 'ch-rule-chip' + (activeRule === '__all__' ? ' on' : ''),
          onclick: () => { activeRule = '__all__'; renderRuleBar(); renderContent(); },
        }, '전체', h('span', { class: 'ch-rule-chip-n' }, String(allEntries.length))),
      ];
      ruleList.forEach(r => {
        const cnt = countByRule.get(r.name) || 0;
        chips.push(h('button', {
          type: 'button',
          class: 'ch-rule-chip' + (activeRule === r.name ? ' on' : ''),
          onclick: () => { activeRule = r.name; renderRuleBar(); renderContent(); },
        }, r.name, h('span', { class: 'ch-rule-chip-n' }, String(cnt))));
      });
      if (uncat > 0) {
        chips.push(h('button', {
          type: 'button',
          class: 'ch-rule-chip' + (activeRule === '__none__' ? ' on' : ''),
          onclick: () => { activeRule = '__none__'; renderRuleBar(); renderContent(); },
        }, '미분류', h('span', { class: 'ch-rule-chip-n' }, String(uncat))));
      }
      ruleBar.replaceChildren(...chips);
    };

    const listHost = h('div', { class: 'ch-list-host' });
    const orderedRuleGroups = items => {
      const ruleOrder = new Map(ruleList.map((r, i) => [r.name, i]));
      const groups = new Map();
      items.forEach(ch => {
        const key = ch.rule || '미분류';
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(ch);
      });
      const keys = [...groups.keys()].sort((a, b) => {
        if (a === '미분류') return 1;
        if (b === '미분류') return -1;
        const oa = ruleOrder.has(a) ? ruleOrder.get(a) : 99999;
        const ob = ruleOrder.has(b) ? ruleOrder.get(b) : 99999;
        if (oa !== ob) return oa - ob;
        return a.localeCompare(b, 'ko');
      });
      return keys.map(k => ({ name: k, members: groups.get(k) }));
    };

    const renderContent = () => {
      const q = keyword.trim().toLowerCase();
      let items = allEntries.filter(ch => {
        if (activeRule === '__none__' && ch.rule !== '') return false;
        if (activeRule !== '__all__' && activeRule !== '__none__' && ch.rule !== activeRule) return false;
        if (q) {
          const hay = [ch.name, ch.name_orig, ch.subtitle, ch.rule, ch.tagline, ch.tags].join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      if (sortBy === 'name') items = items.slice().sort((a, b) => a.name.localeCompare(b.name, 'ko'));
      else if (sortBy === 'recent') items = items.slice().sort((a, b) => b.id - a.id);
      else items = items.slice().sort(byPinnedOrder);

      if (!items.length) {
        listHost.replaceChildren(
          h('div', { class: 'ch-empty' },
            h('p', null, allEntries.length ? '조건에 맞는 캐릭터가 없어요.' : '아직 등록된 캐릭터가 없어요.'),
            S.admin ? h('a', { class: 'btn solid', href: '#/write' }, '+ 첫 캐릭터 등록하기') : null));
        return;
      }

      const gridAttrs = listGridAttrs(settings);
      const listCard = ch => {
        const card = codexCard(ch, settings);
        if (fxOf(settings) === 'tilt') followPointer(card);
        return card;
      };
      if (!groupMode || activeRule !== '__all__') {
        listHost.replaceChildren(h('div', gridAttrs, ...items.map(ch => listCard(ch))));
        return;
      }

      const sections = orderedRuleGroups(items).map(g => {
        const isClosed = collapsed.has(g.name);
        const body = h('div', { ...gridAttrs, hidden: isClosed }, ...g.members.map(ch => listCard(ch)));
        const toggleBtn = h('button', {
          type: 'button',
          class: 'ch-group-toggle',
          onclick: () => {
            if (collapsed.has(g.name)) collapsed.delete(g.name);
            else collapsed.add(g.name);
            body.hidden = collapsed.has(g.name);
            toggleBtn.textContent = collapsed.has(g.name) ? '펼치기 ▾' : '접기 ▴';
          },
        }, isClosed ? '펼치기 ▾' : '접기 ▴');
        return h('section', { class: 'ch-group' },
          h('div', { class: 'ch-group-head' },
            h('div', { class: 'ch-group-title' },
              h('h2', null, g.name),
              h('span', { class: 'ch-count-pill' }, String(g.members.length))),
            toggleBtn),
          body);
      });
      listHost.replaceChildren(...sections);
    };

    searchIn.addEventListener('input', () => { keyword = searchIn.value; renderContent(); });
    sortSel.addEventListener('change', () => { sortBy = sortSel.value; renderContent(); });

    const topTools = h('div', { class: 'ch-toolbar' },
      ruleBar,
      h('div', { class: 'ch-toolbar-right' },
        searchIn,
        sortSel,
        h('div', { class: 'ch-view-tog' }, groupBtn, flatBtn),
        S.admin ? btn('순서 관리', () => openOrderModal(allEntries, () => reloadData()), 'sm') : null,
        S.admin ? btn('룰 관리', () => openRuleManagerModal(ruleList, () => reloadData()), 'sm') : null,
        S.admin ? btn('스킨 설정', () => openSkinSettingsModal(settings, allEntries.find(ch => ch.bust_image && ch.sd_image) || allEntries[0], next => {
          settings = normalizeListSettings(next);
          groupMode = settings.group_by_rule;
          syncToggles();
          renderContent();
        }), 'sm') : null,
        S.admin ? h('a', { class: 'btn sm', href: '#/presets' }, '양식 관리') : null));

    const root = h('div', { class: 'ch-root ch-list-root' }, topTools, listHost);
    syncToggles();
    renderRuleBar();
    renderContent();
    view.replaceChildren(root);
  }

  // 마우스를 따라 층마다 다른 깊이로 움직여요. 위치만 --mx/--my(-1~1)로 넘기고 움직임은 CSS가 맡아요.
  function followPointer(el) {
    if (!matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return;
    const move = (x, y) => { el.style.setProperty('--mx', x.toFixed(3)); el.style.setProperty('--my', y.toFixed(3)); };
    el.addEventListener('pointermove', e => {
      const box = el.getBoundingClientRect();
      move((e.clientX - box.left) / box.width * 2 - 1, (e.clientY - box.top) / box.height * 2 - 1);
    });
    el.addEventListener('pointerleave', () => move(0, 0));
  }

  // 부제 루비: 그림 위에 서명처럼 얹는 필기체. 글꼴은 루비가 있을 때만 불러와요(영문 · 가나 · 한자 · 한글 순서로 맞는 글꼴이 쓰여요)
  const SCRIPT_FONTS = 'https://fonts.googleapis.com/css2?family=Mr+Dafoe&family=Slackside+One&family=Yusei+Magic&family=Nanum+Brush+Script&display=swap';
  function rubySignature(text, cls = 'ch-hero-ruby') {
    if (!document.getElementById('chScriptFonts')) {
      document.head.append(h('link', { id: 'chScriptFonts', rel: 'stylesheet', href: SCRIPT_FONTS }));
    }
    // 글자 폭 어림값(em)의 합. 긴 루비일수록 작게 써서 그림 밖으로 넘치지 않게 해요
    const width = [...text].reduce((sum, c) => sum + (/[가-힣]/.test(c) ? .62 : /[ぁ-ヿ]/.test(c) ? .72 : c.codePointAt(0) > 0x2e80 ? 1 : /[A-Z]/.test(c) ? .62 : .42), 0);
    return h('p', { class: cls, style: `--w:${Math.max(width, 1).toFixed(2)}` }, text);
  }

  // 상세 상단 포스터: 오른쪽에 큰 그림(상단 이미지, 없으면 두상), 호버하면 걷히며 그림을 드러내는 왼쪽 배색에 SD와 이름·캐치프레이즈·인용구(한마디), 오른쪽에 루비 필기체
  function detailHero(ch) {
    const tags = splitTags(ch.tags);
    const subtitle = splitSubtitle(ch.subtitle);
    const lines = String(ch.quotes || '').split('\n').map(t => t.trim()).filter(Boolean);
    const line = h('span', { class: 'ch-hero-line', 'aria-live': 'polite' }, lines[0] || '');
    let at = 0;
    const speakNext = () => {
      at = (at + 1) % lines.length;
      line.textContent = lines[at];
      line.getAnimations().forEach(a => a.cancel());
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        line.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
      }
    };
    const many = lines.length > 1;
    const sayMore = cls => (many
      ? { type: 'button', class: cls, title: '다른 한마디 보기', 'aria-label': `${ch.name}의 다른 한마디 보기`, onclick: speakNext }
      : { class: cls });
    const tag = many ? 'button' : 'div';
    const heroSrc = ch.hero_image || ch.bust_image;
    // 배색을 채우는 반투명 두상
    const bust = ch.bust_image
      ? h('img', { src: ch.bust_image, alt: '', referrerpolicy: 'no-referrer', onerror: () => bust.closest('.ch-hero-bust')?.remove() }) : null;
    if (bust) applyPos(bust, parsePos(ch.bust_pos));
    const hero = h('header', { class: `ch-hero${bust ? ' has-bust' : ''}${ch.sd_image ? ' has-sd' : ''}${heroSrc ? ' has-art' : ''}${ch.name.length > 5 ? ' is-long' : ''}`, style: pointStyle(ch) },
      h('div', { class: 'ch-hero-art' },
        buildImageSlot(heroSrc, 'ch-hero-img', '상단 이미지', ch.name, true, ch.hero_pos)),
      bust ? h('div', { class: 'ch-hero-bust', 'aria-hidden': 'true' }, h('span', null, bust)) : null,
      h('p', { class: 'ch-hero-rule' }, ch.rule || '미분류',
        tags.length ? h('span', { class: 'ch-hero-tags' }, tags.map(t => '#' + t).join('  ')) : null),
      ch.sd_image ? h(tag, sayMore('ch-hero-stand'), sdFloat(ch, { cls: 'ch-hero-sd', clickable: !many })) : null,
      h('div', { class: 'ch-hero-info' },
        subtitle.text ? h('p', { class: 'ch-hero-sub' }, subtitle.text) : null,
        h('h2', { class: 'ch-hero-name' }, ch.name),
        ch.name_orig ? h('p', { class: 'ch-hero-original' }, ch.name_orig) : null,
        ch.tagline ? h('p', { class: 'ch-hero-tag', style: `--t:${nameWidth(ch.tagline)}` }, ch.tagline) : null,
        lines.length ? h(tag, sayMore('ch-hero-quote'), line) : null),
      subtitle.ruby ? rubySignature(subtitle.ruby) : null);
    followPointer(hero);
    return hero;
  }

  // ── 선택 탭: 포트레이트 ──────────────────────────────────
  // 어떤 탭을 어떤 순서로 보일지는 캐릭터마다 '탭 설정'에서 정해요. 숨겨도 내용은 남아서 다시 켜면 그대로 보여요.
  // 저장 형식 { show: ['profile', 'sheet'], portrait: { face: [x, y, 크기], items: [{ img, label, face? }] }, trpg: { alias: '이름, 이름' } }
  const TABS = { sheet: '캐릭터 시트', portrait: '포트레이트', trpg: 'TRPG 로그', profile: '프로필' };
  // 탭 설정을 저장한 적이 없으면 시트 · 예전에 추가한 탭(on) · 프로필 순서 (api.php의 character_visible_tabs와 같은 규칙)
  const visibleTabs = ch => {
    const list = (ch.tabs?.show || ['sheet', ...(ch.tabs?.on || []), 'profile']).filter(id => TABS[id]);
    return list.length ? list : ['sheet'];
  };
  const DEFAULT_FACE = [50, 18, 30];   // 전신 그림에서 얼굴이 흔히 있는 자리
  const PORTRAIT_MAX = 60;             // api.php의 CHAR_PORTRAIT_MAX와 같아야 해요
  const faceOf = (data, item) => item.face || data.face || DEFAULT_FACE;

  // 얼굴 범위(가로 중심%, 세로 중심%, 그림 폭 대비 크기%)만 정사각형으로 보여줘요. 그림 크기를 몰라도 되게 %로만 계산해요
  function placeFace(img, [x, y, size]) {
    img.style.width = `${10000 / size}%`;
    img.style.transform = `translate(${-x}%, ${-y}%)`;
    return img;
  }
  const faceCrop = (src, face, cls = '') => h('span', { class: `ch-face ${cls}`.trim() },
    placeFace(h('img', { src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', draggable: 'false' }), face));

  // 포스터: 왼쪽에 크게 잡은 그림, 오른쪽에 고른 표정의 이름과 표정 격자. actions: 관리자 버튼
  function portraitView(ch, data, actions = null) {
    const { items } = data;
    const two = n => String(n).padStart(2, '0');
    // 전신처럼 긴 그림은 크게 잡고, 상반신·정사각 그림은 아래에 맞춰 다 보여줘요
    const figure = h('img', { alt: '', referrerpolicy: 'no-referrer', draggable: 'false', onload: () => figure.classList.toggle('is-short', figure.naturalWidth / figure.naturalHeight > .62) });
    const count = h('span', { class: 'ch-pt-no' });
    const caption = h('strong');
    const tiles = items.map((item, i) => h('button', {
      type: 'button', class: 'ch-pt-tile', 'aria-label': item.label || `표정 ${i + 1}`, onclick: () => pick(i),
    }, faceCrop(item.img, faceOf(data, item)), item.label ? h('span', { class: 'ch-pt-tag' }, item.label) : null));
    const pick = (i, first = false) => {
      const item = items[i];
      figure.src = item.img;
      figure.alt = `${ch.name} ${item.label || `표정 ${i + 1}`}`;
      count.textContent = `${two(i + 1)} / ${two(items.length)}`;
      caption.textContent = item.label || ch.name;
      tiles.forEach((tile, n) => { tile.classList.toggle('on', n === i); tile.setAttribute('aria-pressed', String(n === i)); });
      if (first || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const ease = { duration: 260, easing: 'cubic-bezier(.2, .8, .3, 1)' };
      figure.animate([{ opacity: .25, transform: 'translateX(-10px)' }, { opacity: 1, transform: 'none' }], ease);
      caption.animate([{ opacity: 0, transform: 'translateX(-8px)' }, { opacity: 1, transform: 'none' }], ease);
    };
    pick(0, true);
    const cols = items.length <= 6 ? 3 : items.length <= 16 ? 4 : 5;   // 표정이 적으면 칸을 크게
    return h('div', { class: 'ch-portrait', style: `${pointStyle(ch)};--cols:${cols}` },
      h('div', { class: 'ch-pt-stage' }, figure),
      h('div', { class: 'ch-pt-side' },
        h('header', { class: 'ch-pt-head' }, h('p', { class: 'ch-pt-now', 'aria-live': 'polite' }, count, caption), actions),
        h('div', { class: 'ch-pt-grid' }, ...tiles)));
  }

  // ── 프로필 탭: 위키 문서처럼 요약표 · 목차 · 문단 ──────────
  // 항목 표는 페어 게시판의 캐릭터 프로필과 같은 구성(라벨 + 내용 + 스포일러)이에요
  const DEFAULT_FACTS = ['나이', '성별', '키', '직업'];
  const FACTS_MAX = 30;   // api.php의 CHAR_FACTS_MAX와 같아야 해요
  // 본문은 사이트 글쓰기 에디터(NHRich)의 HTML이에요. 서버가 허용 목록으로 걸러서 보내요
  const isRichMemo = memo => /^\s*<(p|h[1-6]|ul|ol|blockquote|pre|hr|div)[\s>/]/i.test(memo);
  // 에디터가 생기기 전에 글자로만 적은 메모를 같은 모양의 HTML로 바꿔요 (== 제목 ==, === 소제목 ===, - 목록, **굵게**)
  function memoHtml(memo) {
    const text = String(memo || '');
    if (isRichMemo(text)) return text;
    if (!text.trim()) return '';
    const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/https?:\/\/[^\s<>"']+/gi, u => `<a href="${u}" target="_blank" rel="noopener noreferrer nofollow">${u}</a>`);
    return text.split(/\r?\n/).map(line => {
      const head = /^(={2,3})\s*(.+?)\s*\1\s*$/.exec(line);
      if (head) return `<h${head[1].length}>${inline(head[2])}</h${head[1].length}>`;
      const item = /^\s*[-*]\s+(.+)$/.exec(line);
      if (item) return `<ul><li>${inline(item[1])}</li></ul>`;
      return `<p>${inline(line) || '<br>'}</p>`;
    }).join('').replace(/<\/ul><ul>/g, '');
  }
  const factValue = f => {
    if (!f.spoiler) return h('dd', null, richMemoNodes(f.value));
    return h('dd', null, h('details', { class: 'ch-fact-sp' }, h('summary', null, '스포일러'), h('div', null, richMemoNodes(f.value))));
  };
  const NAME_PARTS = ['epithet', 'name', 'orig'];   // 이름 칸의 기본 순서(위에서부터)
  const nameOrder = ch => (ch.name_order ? ch.name_order.split(',') : NAME_PARTS);
  const wikiName = ch => nameOrder(ch).map(part => (part === 'name' ? h('strong', null, ch.name)
    : part === 'epithet' ? (ch.epithet ? h('span', { class: 'ch-wiki-epithet' }, ch.epithet) : null)
      : ch.name_orig ? h('span', null, ch.name_orig) : null));
  // 편집 화면의 이름 칸: 위쪽 미리보기를 보면서 이명 · 이름 · 원문을 고치고, 화살표로 위아래 순서를 바꿔요
  function nameEditor(ch) {
    const field = (value, label, max) => h('input', { type: 'text', maxlength: String(max), value: value || '', placeholder: label, 'aria-label': label, oninput: () => draw(), onkeydown: e => { if (e.key === 'Enter') e.preventDefault(); } });
    const epithet = field(ch.epithet, '이명', 120), name = field(ch.name, '이름', 120), orig = field(ch.name_orig, '이름 원문', 200);
    name.required = true;
    const preview = h('div', { class: 'ch-wiki-name-view', 'aria-live': 'polite' }), rows = h('div', { class: 'ch-name-rows' });
    const read = () => ({ name: name.value.trim(), name_orig: orig.value.trim(), epithet: epithet.value.trim(), name_order: [...rows.children].map(row => row.dataset.part).join(',') });
    const draw = () => {
      preview.replaceChildren(...wikiName(read()).filter(Boolean));
      [...rows.children].forEach(row => { const [up, down] = row.querySelectorAll('button'); up.disabled = !row.previousElementSibling; down.disabled = !row.nextElementSibling; });
    };
    const row = (part, label, input) => {
      const move = (text, title, go) => h('button', { type: 'button', class: 'ch-name-move', title, 'aria-label': `${label} ${title}`, onclick: () => { go(); draw(); } }, text);
      const el = h('div', { class: 'ch-name-row', 'data-part': part }, input,
        move('▲', '위로', () => el.previousElementSibling?.before(el)), move('▼', '아래로', () => el.nextElementSibling?.after(el)));
      return el;
    };
    const all = { epithet: row('epithet', '이명', epithet), name: row('name', '이름', name), orig: row('orig', '이름 원문', orig) };
    rows.append(...nameOrder(ch).map(part => all[part]));
    draw();
    return { els: [preview, rows], read };
  }
  const wikiBox = (ch, facts, name = wikiName(ch)) => h('aside', { class: 'ch-wiki-box', 'aria-label': `${ch.name} 요약` },
    h('div', { class: 'ch-wiki-name' }, ...name),
    ch.bust_image ? bustSlot(ch, { cls: 'ch-wiki-img', clickable: true }) : null,
    facts);

  // 목차 규칙은 보기 · 편집 화면이 함께 써요. 제목(h1·h2)은 1, 소제목(h3~)은 2, 빈 제목과 나머지는 0
  const headTitle = node => { const copy = node.cloneNode(true); copy.querySelectorAll('.ql-fn').forEach(n => n.remove()); return copy.textContent.replace(/\uFEFF/g, '').trim(); };   // 제목에 단 각주는 목차에서 빼요
  const headLevel = node => (/^H[1-6]$/.test(node.nodeName) && node.textContent.trim() ? (Number(node.nodeName[1]) <= 2 ? 1 : 2) : 0);
  function headNumbers() {
    let top = 0, sub = 0;
    return level => {
      if (level === 1) { top++; sub = 0; } else sub++;
      return level === 1 || !top ? `${level === 1 ? top : sub}.` : `${top}.${sub}.`;
    };
  }
  const tocNav = (heads, jump) => h('nav', { class: 'ch-wiki-toc', 'aria-label': '목차' },
    h('strong', null, '목차'),
    ...heads.map(item => h('button', { type: 'button', class: [item.level === 2 && 'is-sub', item.spoiler && 'is-sp'].filter(Boolean).join(' '), onclick: () => jump(item) }, h('span', { class: 'ch-wiki-no' }, item.no), item.title)));

  // ── 인물 관계 카드 ──────────────────────────────────────
  // 본문 HTML 안에 그대로 저장해요(서버는 ql-로 시작하는 class와 color만 남겨요). 그림 위치는 ql-rel-at-가로-세로-확대 class에 적어요.
  // 값: { now, title, a, b: { name, face, pos, color }, ab, ba: { label, text }, past: [{ when, title, ab, ba }], says: [{ by: 'a' | 'b', text }] }
  // now = 지금 시기의 이름. past = 지난 관계(적은 순서대로). 지금 관계만 크게, 지난 관계는 작게 보여줘요
  const REL_COLORS = { a: DEFAULT_BUST_COLOR, b: '#D9738C' };
  const REL_SAYS_MAX = 10, REL_PAST_MAX = 12;
  function relCard(v) {
    const tint = by => `color:${hexColor(v[by].color, REL_COLORS[by])}`;
    const portrait = by => {
      const { name, face, pos } = v[by], at = parsePos(pos);
      const img = face ? h('img', { src: face, alt: name ? `${name} 얼굴` : '', class: at ? `ql-rel-at-${at.x}-${at.y}-${at.zoom}` : null, referrerpolicy: 'no-referrer', draggable: 'false' }) : null;
      if (img) applyPos(img, at);
      return img || h('span', { 'aria-hidden': 'true' }, [...name][0] || '');
    };
    const who = by => h('div', { class: `ql-rel-who ql-rel-${by}`, style: tint(by) }, h('div', { class: 'ql-rel-face' }, h('div', null, portrait(by))), h('strong', null, v[by].name));
    const way = (key, by) => (v[key].label || v[key].text
      ? h('div', { class: `ql-rel-way ql-rel-${key}`, style: tint(by) }, v[key].label ? h('strong', null, v[key].label) : null, v[key].text ? h('p', null, v[key].text) : null) : null);
    const old = (key, by, from, to, { label, text }) => (label || text
      ? h('div', { class: `ql-rel-old-${key}`, style: tint(by), 'data-to': `${v[from].name} → ${v[to].name}` }, label ? h('strong', null, label) : null, text ? h('p', null, text) : null) : null);
    const then = p => h('div', { class: 'ql-rel-then' },
      h('div', { class: 'ql-rel-when' }, p.when ? h('strong', null, p.when) : null, p.title ? h('span', null, p.title) : null),
      old('ab', 'a', 'a', 'b', p.ab), old('ba', 'b', 'b', 'a', p.ba));
    const now = v.now || (v.past.length ? '현재' : '');
    return h('div', { class: 'ql-rel' }, h('div', { class: 'ql-rel-in' },
      h('div', { class: 'ql-rel-stage' },
        who('a'),
        h('div', { class: 'ql-rel-mid' }, way('ab', 'a'), way('ba', 'b')),
        who('b'),
        now || v.title ? h('div', { class: 'ql-rel-sum' }, now ? h('span', { class: 'ql-rel-now' }, now) : null, v.title ? h('strong', { class: 'ql-rel-title' }, v.title) : null) : null),
      v.past.length ? h('div', { class: 'ql-rel-past' }, ...v.past.map(then)) : null,
      v.says.length ? h('div', { class: 'ql-rel-says' }, ...v.says.map(({ by, text }) => h('p', { class: `ql-rel-say-${by}`, style: tint(by), 'data-name': v[by].name }, h('span', { class: 'ql-rel-pic' }, portrait(by)), h('span', { class: 'ql-rel-line' }, text)))) : null));
  }
  const cssHex = value => {
    const m = /^rgb\((\d+), ?(\d+), ?(\d+)\)$/.exec(value || '');
    return m ? '#' + m.slice(1).map(n => Number(n).toString(16).padStart(2, '0')).join('') : value || '';
  };
  function relValue(el) {
    const text = selector => el.querySelector(selector)?.textContent.trim() || '';
    const who = by => {
      const img = el.querySelector(`.ql-rel-${by} img`), at = /ql-rel-at-(\d+)-(\d+)-(\d+)/.exec(img?.className || '');
      return { name: text(`.ql-rel-${by} > strong`), face: relFace(img?.getAttribute('src')), pos: at ? at.slice(1).join(' ') : '', color: hexColor(cssHex(el.querySelector(`.ql-rel-${by}`)?.style.color), REL_COLORS[by]) };
    };
    const way = key => ({ label: text(`.ql-rel-${key} > strong`), text: text(`.ql-rel-${key} > p`) });
    return {
      now: text('.ql-rel-now'), past: [...el.querySelectorAll('.ql-rel-then')].slice(0, REL_PAST_MAX).map(row => {
        const inner = selector => row.querySelector(selector)?.textContent.trim() || '';
        const was = key => ({ label: inner(`.ql-rel-old-${key} > strong`), text: inner(`.ql-rel-old-${key} > p`) });
        return { when: inner('.ql-rel-when > strong'), title: inner('.ql-rel-when > span'), ab: was('ab'), ba: was('ba') };
      }),
      title: text('.ql-rel-title'), a: who('a'), b: who('b'), ab: way('ab'), ba: way('ba'),
      says: [...el.querySelectorAll('.ql-rel-says > p')].slice(0, REL_SAYS_MAX).map(p => ({ by: p.classList.contains('ql-rel-say-b') ? 'b' : 'a', text: (p.querySelector('.ql-rel-line') || p).textContent.trim() })),
    };
  }
  // 본문에 저장할 수 있는 주소(https · 사이트에 올린 파일)만 써요
  const relFace = src => (/^https:\/\/|^\.\.\/uploads\/[\w.-]+$/i.test(src || '') ? src : '');

  // 에디터에 관계 카드를 등록하고 버튼을 달아요. 카드를 누르면 다시 고칠 수 있어요
  function addRelations({ quill, el: bar }, makeFirst) {
    const button = h('button', { type: 'button', class: 'rt-b', title: '인물 관계 카드 넣기', onmousedown: e => e.preventDefault(), onclick: () => {
      const at = quill.getSelection(true).index;
      openRelationModal(makeFirst(), false, (value, spoiler) => {
        const [line, offset] = quill.getLine(at);
        const pos = line.length() <= 1 ? at - offset : at - offset + line.length();   // 쓰던 줄을 가르지 않고 다음 줄에 넣어요
        quill.insertEmbed(pos, 'relation', value, 'user');
        if (spoiler) quill.formatLine(pos, 1, 'spoiler', '1', 'user');
        if (pos + 1 >= quill.getLength()) quill.insertText(pos + 1, '\n', 'user');
        quill.setSelection(pos + 1, 0, 'user');
      });
    } }, '관계');
    bar.querySelector('.rt-b[title="박스"]')?.closest('.rt-g').append(button);
    quill.root.addEventListener('click', e => {
      const node = e.target.closest('.ql-rel'), blot = node && Quill.find(node);
      if (!blot) return;
      const pos = quill.getIndex(blot);
      openRelationModal(relValue(node), node.classList.contains('ql-sp-1'), (value, spoiler) => {
        quill.deleteText(pos, 1, 'user');
        quill.insertEmbed(pos, 'relation', value, 'user');
        if (spoiler) quill.formatLine(pos, 1, 'spoiler', '1', 'user');
      }, () => quill.deleteText(pos, 1, 'user'));
    });
  }
  function registerRelation() {
    if (registerRelation.done === Quill) return;
    registerRelation.done = Quill;
    const BlockEmbed = Quill.import('blots/block/embed');
    class Relation extends BlockEmbed {
      static create(value) {
        const node = super.create();
        node.append(...relCard(value).childNodes);
        node.setAttribute('contenteditable', 'false');
        return node;
      }
      static value(node) { return relValue(node); }
    }
    Relation.blotName = 'relation'; Relation.tagName = 'div'; Relation.className = 'ql-rel';
    Quill.register(Relation, true);
  }

  function openRelationModal(first, isSpoiler, onSave, onDelete) {
    const field = (label, control) => h('label', { class: 'ch-field' }, h('span', null, label), control);
    const input = (value, max, placeholder) => h('input', { class: 'in', type: 'text', maxlength: String(max), value, placeholder, oninput: () => draw() });
    const area = (value, placeholder) => h('textarea', { class: 'in', rows: '3', maxlength: '300', placeholder, oninput: () => draw() }, value);
    const preview = h('div', { class: 'ch-rel-preview' });
    const title = input(first.title, 40, '예: 숙적, 소꿉친구 (선택)');
    const person = (by, label) => {
      const name = input(first[by].name, 60, '이름');
      const face = imagePicker({
        label: '얼굴 이미지', image: first[by].face, color: hexColor(first[by].color, REL_COLORS[by]), onChange: () => draw(),
        crop: { initial: first[by].pos, auto: { x: 50, y: 20, zoom: 100 }, frames: [{ label: '카드에 보이는 모습', ratio: '4 / 5' }] },
      });
      face.el.addEventListener('input', () => draw());                 // 위치 · 색을 바꿀 때
      face.el.addEventListener('pointerup', () => draw());
      face.el.addEventListener('click', () => draw());
      return { name, face, el: h('section', { class: 'ch-rel-person' }, h('h4', null, label), field('이름', name), face.el) };
    };
    const a = person('a', '왼쪽 인물'), b = person('b', '오른쪽 인물');
    const way = key => ({ label: input(first[key].label, 40, '한마디 (예: 지켜 주고 싶은 사람)'), text: area(first[key].text, '어떻게 생각하는지 (선택)'), head: h('h4') });
    const ab = way('ab'), ba = way('ba');
    const now = input(first.now, 30, '예: 현재, 고3 겨울 (비우면 ‘현재’)');
    const spoiler = h('input', { type: 'checkbox', checked: isSpoiler });
    // 지난 관계: 시기마다 한마디와 생각을 남겨요
    const pastRows = h('div', { class: 'ch-rel-lines' });
    const addPast = (p = { when: '', title: '', ab: { label: '', text: '' }, ba: { label: '', text: '' } }, focus = false) => {
      if (pastRows.children.length >= REL_PAST_MAX) { toast(`지난 관계는 ${REL_PAST_MAX}개까지 넣을 수 있어요.`, true); return false; }
      const when = input(p.when, 30, '시기 (예: 첫 만남)'), was = input(p.title, 40, '그때의 관계 (선택)');
      const pair = key => { const label = input(p[key].label, 40, '한마디'), text = area(p[key].text, '생각 (선택)'), head = h('h5'); text.rows = 2; return { label, text, head, el: h('div', { class: 'ch-rel-person' }, head, label, text) }; };
      const pab = pair('ab'), pba = pair('ba');
      const tool = (mark, label, run) => h('button', { type: 'button', class: 'btn sm ch-clear-btn', title: label, 'aria-label': label, onclick: () => { run(); draw(); } }, mark);
      const row = h('section', { class: 'ch-rel-then' },
        h('div', { class: 'ch-rel-then-head' }, when, was,
          tool('▲', '위로', () => row.previousElementSibling?.before(row)), tool('▼', '아래로', () => row.nextElementSibling?.after(row)), tool('✕', '지난 관계 삭제', () => row.remove())),
        h('div', { class: 'ch-rel-cols' }, pab.el, pba.el));
      row.heads = [pab.head, pba.head];
      row.read = () => ({ when: when.value.trim(), title: was.value.trim(), ab: { label: pab.label.value.trim(), text: pab.text.value.trim() }, ba: { label: pba.label.value.trim(), text: pba.text.value.trim() } });
      pastRows.append(row);
      if (focus) { draw(); when.focus(); }
      return true;
    };
    // 관계가 달라졌을 때: 지금 적힌 내용을 지난 관계로 내리고 새로 적어요
    const archive = () => {
      const v = read();
      if (![v.title, v.ab.label, v.ab.text, v.ba.label, v.ba.text].some(Boolean)) { toast('옮길 내용이 없어요. 한마디나 생각을 먼저 적어 주세요.', true); return; }
      if (!addPast({ when: v.now, title: v.title, ab: v.ab, ba: v.ba })) return;
      [now, title, ab.label, ab.text, ba.label, ba.text].forEach(el => { el.value = ''; });
      draw();
      toast('지난 관계로 옮겼어요. 지금 관계를 새로 적어 주세요.');
      ab.label.focus();
    };
    const says = h('div', { class: 'ch-rel-lines' });
    const addSay = (say = { by: says.children.length % 2 ? 'b' : 'a', text: '' }, focus = false) => {
      if (says.children.length >= REL_SAYS_MAX) { toast(`대사는 ${REL_SAYS_MAX}개까지 넣을 수 있어요.`, true); return; }
      const by = h('select', { class: 'in', 'aria-label': '말하는 사람', onchange: () => draw() }, h('option', { value: 'a' }), h('option', { value: 'b' }));
      const text = input(say.text, 200, '대사');
      by.value = say.by;
      const row = h('div', { class: 'ch-rel-line' }, by, text, h('button', { type: 'button', class: 'btn sm ch-clear-btn', title: '대사 삭제', 'aria-label': '대사 삭제', onclick: () => { row.remove(); draw(); } }, '✕'));
      row.read = () => ({ by: by.value, text: text.value.trim() });
      says.append(row);
      if (focus) { draw(); text.focus(); }
    };
    const read = () => {
      const who = p => ({ name: p.name.value.trim(), face: p.face.image, pos: p.face.pos, color: p.face.color });
      const to = w => ({ label: w.label.value.trim(), text: w.text.value.trim() });
      const past = [...pastRows.children].map(row => row.read()).filter(p => p.when || p.title || p.ab.label || p.ab.text || p.ba.label || p.ba.text);
      return { now: now.value.trim(), past, title: title.value.trim(), a: who(a), b: who(b), ab: to(ab), ba: to(ba), says: [...says.children].map(row => row.read()).filter(line => line.text) };
    };
    const draw = () => {
      const v = read(), left = v.a.name || '왼쪽', right = v.b.name || '오른쪽';
      ab.head.textContent = `${left} → ${right}`;
      ba.head.textContent = `${right} → ${left}`;
      [...pastRows.children].forEach(row => { [ab, ba].forEach((w, i) => { row.heads[i].textContent = w.head.textContent; }); });
      says.querySelectorAll('select').forEach(el => { el.options[0].textContent = left; el.options[1].textContent = right; });
      preview.replaceChildren(relCard(v));
    };
    first.past.forEach(p => addPast(p));
    first.says.forEach(line => addSay(line));
    const modal = openModal({
      title: onDelete ? '인물 관계 고치기' : '인물 관계 넣기',
      wide: true,
      body: h('div', { class: 'ch-stack ch-rel-form' },
        preview,
        h('label', { class: 'ch-chk-row' }, spoiler, h('span', null, '스포일러로 접어 두기 (누르면 펼쳐져요)')),
        h('div', { class: 'ch-rel-cols' }, field('두 사람의 관계', title), field('지금 시기 (선택)', now)),
        h('div', { class: 'ch-rel-cols' }, a.el, b.el),
        h('div', { class: 'ch-rel-cols' }, ...[ab, ba].map(w => h('section', { class: 'ch-rel-person' }, w.head, field('한마디', w.label), field('생각', w.text)))),
        h('section', { class: 'ch-rel-person' }, h('h4', null, '지난 관계'),
          h('p', { class: 'ch-modal-hint' }, '시간이 흐르며 달라진 관계를 시기별로 남겨요. 카드에는 지금 관계만 크게, 지난 관계는 아래에 작게 보여요.'),
          pastRows, h('div', { class: 'ch-btn-row' }, btn('지금 내용을 지난 관계로 옮기기', archive, 'sm'), btn('+ 직접 추가', () => addPast(undefined, true), 'sm'))),
        h('section', { class: 'ch-rel-person' }, h('h4', null, '관계를 보여주는 대사'), says, btn('+ 대사 추가', () => addSay(undefined, true), 'sm'))),
      actions: [
        close => (onDelete ? btn('카드 삭제', () => { if (confirm('이 관계 카드를 삭제할까요?')) { onDelete(); close(); } }) : null),
        close => btn('취소', close),
        close => btn(onDelete ? '고치기' : '넣기', () => {
          const v = read();
          if (!v.a.name || !v.b.name) { toast('두 사람의 이름을 모두 입력해 주세요.', true); (v.a.name ? b : a).name.focus(); return; }
          if ([v.a, v.b].some(p => p.face && !relFace(p.face))) { toast('얼굴 이미지는 https로 시작하는 주소만 쓸 수 있어요.', true); return; }
          onSave(v, spoiler.checked);
          close();
        }, 'solid'),
      ],
    });
    modal.overlay.addEventListener('click', e => { if (e.target === modal.overlay) e.stopImmediatePropagation(); }, true);   // 적던 내용이 바깥 클릭으로 사라지지 않게
    draw();
    (first.a.name ? b : a).name.focus();
  }

  function wikiProfile(ch, actions) {
    const facts = ch.facts || [];
    const text = h('div', { class: 'ql-editor rich ch-wiki-text' });
    const source = h('div');
    source.innerHTML = memoHtml(ch.profile_memo);   // 서버가 거른 HTML이거나, 위에서 이스케이프한 글자
    source.querySelectorAll('.ql-rel').forEach(node => {
      const card = relCard(relValue(node));
      card.classList.toggle('ql-sp-1', node.classList.contains('ql-sp-1'));
      node.replaceWith(card);
    });
    loadCss(QUILL + 'quill.snow.css').catch(() => {});   // 게시판 글 보기와 같은 스타일. 못 불러와도 글은 보여요
    // 제목(h1·h2)과 소제목(h3~)에 번호를 붙여 접을 수 있게 해요. 소제목은 제목 안에 들어가고, 스포일러로 표시한 제목은 접힌 채로 시작해요
    const heads = [];
    const numberOf = headNumbers();
    let host = text, parent = text;
    for (const node of [...source.childNodes]) {
      const level = headLevel(node);
      if (!level) { host.append(node); continue; }
      while (host.lastChild?.nodeName === 'P' && !host.lastChild.textContent.trim() && !host.lastChild.querySelector('img')) host.lastChild.remove();   // 제목 앞 빈 줄은 간격이 겹쳐서 빼요
      const no = numberOf(level);
      const spoiler = node.classList.contains('ql-sp-1');
      const item = { level, no, spoiler, title: headTitle(node), el: h('summary', null, node) };
      heads.push(item);
      node.prepend(h('span', { class: 'ch-wiki-no' }, no));
      host = h('details', { class: `ch-wiki-sec${level === 2 ? ' is-sub' : ''}${spoiler ? ' is-sp' : ''}`, open: !spoiler }, item.el);
      if (level === 1) parent = host;
      (level === 1 ? text : parent).append(host);
    }
    for (const box of [text, ...text.querySelectorAll('.ch-wiki-sec')]) if (!box.closest('.is-sp')) window.NHActivity?.foldSpoilers?.(box);   // 이미 접힌 문단 안에서는 또 접지 않아요
    const jump = item => {
      const own = item.el.parentElement;
      if (!item.spoiler) own.open = true;   // 스포일러 문단은 목차로 가도 접어 둬요
      for (let box = own.parentElement.closest('details'); box; box = box.parentElement.closest('details')) box.open = true;
      item.el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    };
    const toc = heads.length > 1 ? tocNav(heads, jump) : null;
    const notes = window.NHActivity?.footnotes?.(text);
    if (window.NHActivity) NHActivity.emoticonize(text);
    const empty = !facts.length && !text.childNodes.length;
    // 첫 제목 앞의 머리말은 목차와 함께 요약표 옆에 둬요
    const lead = h('div', { class: 'ql-editor rich ch-wiki-text' });
    while (toc && text.firstChild && !text.firstChild.classList?.contains('ch-wiki-sec')) lead.append(text.firstChild);
    // 요약표는 세로로 길게, 그 옆 남는 자리에 머리말과 목차, 본문은 아래 전체 폭. 목차가 없으면 본문이 요약표를 감싸고 흘러요
    return h('div', { class: `ch-wiki paper${toc ? ' has-toc' : ' no-toc'}`, style: pointStyle(ch) },
      wikiBox(ch, facts.length ? h('dl', null, ...facts.map(f => h('div', { class: f.spoiler ? 'is-sp' : null }, h('dt', null, f.label), factValue(f)))) : null),
      toc ? h('div', { class: 'ch-wiki-side ql-snow' }, actions, lead.childNodes.length ? lead : null, toc) : null,
      h('article', { class: 'ch-wiki-body ql-snow' },
        toc ? null : actions,
        empty ? h('p', { class: 'ch-dim' }, S.admin ? '아직 작성한 프로필이 없어요. ‘프로필 편집’에서 채워 주세요.' : '아직 작성된 프로필이 없어요.') : text,
        notes,
        h('p', { class: 'ch-dim ch-wiki-foot' }, `조회 ${ch.views}`)));
  }

  // 요약표를 보이는 모습 그대로 고쳐요. Enter로 다음 칸, 마지막에서는 새 항목
  function factsEditor(saved) {
    const rows = h('dl', { class: 'ch-fact-rows' });
    const addRow = (f = {}, focus = false) => {
      if (rows.children.length >= FACTS_MAX) { toast(`프로필 항목은 ${FACTS_MAX}개까지 넣을 수 있어요.`, true); return; }
      let hidden = !!f.spoiler;
      const label = h('input', { type: 'text', maxlength: '30', value: f.label || '', placeholder: '항목', 'aria-label': '항목 이름' });
      const value = h('textarea', { rows: '1', maxlength: '300', placeholder: '내용', 'aria-label': '항목 내용' }, f.value || '');
      const hideBtn = h('button', { type: 'button', class: 'ch-fact-btn', onclick: () => { hidden = !hidden; sync(); } });
      const menuBtn = h('button', { type: 'button', class: 'ch-fact-btn', title: '옮기기 · 삭제', 'aria-label': '옮기기 · 삭제', 'aria-haspopup': 'menu', onclick: () => popMenu(menuBtn, [
        row.previousElementSibling ? popItem('top', '위로', () => row.previousElementSibling.before(row)) : null,
        row.nextElementSibling ? popItem('bottom', '아래로', () => row.nextElementSibling.after(row)) : null,
        popItem('trash', '항목 삭제', () => row.remove(), { danger: true }),
      ]) }, '⋮');
      const row = h('div', null, h('dt', null, label), h('dd', null, value, hideBtn, menuBtn));
      const sync = () => {
        row.classList.toggle('is-hidden', hidden);
        hideBtn.replaceChildren(icon(hidden ? 'hide' : 'show'));
        hideBtn.title = hidden ? '스포일러로 가리는 중 · 누르면 바로 보여요' : '스포일러로 가리기';
        hideBtn.setAttribute('aria-label', '스포일러로 가리기');
        hideBtn.setAttribute('aria-pressed', String(hidden));
      };
      sync();
      label.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); value.focus(); } });
      value.addEventListener('keydown', e => {
        if (e.key !== 'Enter' || e.isComposing) return;
        e.preventDefault();
        if (row.nextElementSibling) row.nextElementSibling.querySelector('textarea').focus();
        else addRow({}, true);
      });
      row.read = () => ({ label: label.value.trim(), value: value.value.replace(/\s*\n\s*/g, ' ').trim(), spoiler: hidden });
      rows.append(row);
      if (focus) label.focus();
    };
    (saved?.length ? saved : DEFAULT_FACTS.map(label => ({ label }))).forEach(f => addRow(f));
    return {
      els: [rows, h('button', { type: 'button', class: 'ch-fact-add', onclick: () => addRow({}, true) }, '+ 항목 추가')],
      read: () => [...rows.children].map(row => row.read()).filter(f => f.label && f.value),
      readAll: () => [...rows.children].map(row => row.read()).filter(f => f.label),
      // 양식의 항목을 순서대로 놓되, 이미 적은 내용은 지키고 양식에 없는 항목은 뒤에 남겨요
      applyForm(form) {
        const mine = this.read();
        const names = new Set(form.map(f => f.label));
        const next = [...form.map(f => ({ ...f, value: mine.find(m => m.label === f.label)?.value || f.value })), ...mine.filter(m => !names.has(m.label))];
        rows.replaceChildren();
        next.slice(0, FACTS_MAX).forEach(f => addRow(f));
        return Math.max(0, next.length - FACTS_MAX);
      },
    };
  }

  // ── 프로필 양식: 항목과 본문 틀을 저장해 두고 다른 캐릭터에서 불러와요 ──
  async function openSaveFormModal(facts, editor) {
    let forms;
    try { forms = (await get('character_profile_forms')).data; } catch (err) { toast(err.message, true); return; }
    const nameIn = h('input', { class: 'in', type: 'text', maxlength: '80', placeholder: '예: CoC 탐사자 프로필', list: 'ch-form-names' });
    const withText = h('input', { type: 'checkbox' });
    openModal({
      title: '프로필 양식으로 저장',
      body: h('div', { class: 'ch-stack' },
        h('label', { class: 'ch-field' }, h('span', null, '양식 이름 *'), nameIn),
        h('datalist', { id: 'ch-form-names' }, ...forms.map(f => h('option', { value: f.name }))),
        h('label', { class: 'ch-chk-row' }, withText, h('span', null, '적어 둔 내용도 함께 저장')),
        h('p', { class: 'ch-modal-hint' }, '체크하지 않으면 항목 이름과 본문의 제목만 저장해요. 여러 캐릭터가 같은 소개나 세계관 설명을 쓴다면 체크해 주세요.')),
      actions: [
        close => btn('취소', close),
        close => btn('저장', async () => {
          const name = nameIn.value.trim();
          if (!name) { toast('양식 이름을 입력해 주세요.', true); nameIn.focus(); return; }
          if (forms.some(f => f.name === name) && !confirm(`‘${name}’ 양식이 이미 있어요. 지금 내용으로 덮어쓸까요?`)) return;
          const heads = [...editor.quill.root.children].filter(el => /^H[1-6]$/.test(el.tagName) && el.textContent.trim());
          const body = withText.checked ? (editor.isEmpty() ? '' : editor.getHTML()) : heads.map(el => el.outerHTML + '<p><br></p>').join('');
          try {
            await post('character_profile_form_save', { name, facts: facts.readAll().map(f => (withText.checked ? f : { ...f, value: '' })), body });
            toast(`‘${name}’ 양식을 저장했어요.`);
            close();
          } catch (err) { toast(err.message, true); }
        }, 'solid'),
      ],
    });
    nameIn.focus();
  }

  async function openLoadFormModal(facts, editor) {
    let forms;
    try { forms = (await get('character_profile_forms')).data; } catch (err) { toast(err.message, true); return; }
    const hasText = !editor.isEmpty();
    const bodyMode = h('select', { class: 'in', 'aria-label': '본문에 넣는 방법' },
      h('option', { value: 'append' }, '지금 본문 뒤에 붙이기'),
      h('option', { value: 'replace' }, '지금 본문을 지우고 바꾸기'),
      h('option', { value: 'keep' }, '본문은 그대로 두고 항목만 가져오기'));
    const list = h('div', { class: 'ch-order-list' });
    let closeModal = null;
    const apply = form => {
      const lost = facts.applyForm(form.facts);
      const { quill } = editor;
      if (form.body && !(hasText && bodyMode.value === 'keep')) {
        if (hasText && bodyMode.value === 'append') quill.clipboard.dangerouslyPasteHTML(quill.getLength(), form.body, 'user');
        else quill.clipboard.dangerouslyPasteHTML(form.body, 'user');   // 'user'라서 실행 취소로 되돌릴 수 있어요
      }
      closeModal();
      toast(lost ? `양식을 불러왔어요. 항목이 ${FACTS_MAX}개를 넘어 ${lost}개는 빠졌어요.` : '양식을 불러왔어요. SAVE를 눌러야 저장돼요.', !!lost);
    };
    const render = () => list.replaceChildren(...(forms.length ? forms.map(form => h('div', { class: 'ch-order-row' },
      h('span', { class: 'ch-order-name' }, h('strong', null, form.name),
        h('small', null, [form.facts.map(f => f.label).join(' · '), form.body ? '본문 있음' : ''].filter(Boolean).join(' / '))),
      btn('불러오기', () => apply(form), 'sm solid'),
      btn('삭제', async () => {
        if (!confirm(`‘${form.name}’ 양식을 삭제할까요? 이미 작성한 프로필은 그대로예요.`)) return;
        try { await post('character_profile_form_delete', { id: form.id }); forms = forms.filter(f => f !== form); render(); }
        catch (err) { toast(err.message, true); }
      }, 'sm'))) : [h('p', { class: 'ch-dim' }, '저장한 양식이 아직 없어요. 프로필을 하나 작성한 뒤 ‘양식으로 저장’을 눌러 주세요.')]));
    render();
    openModal({
      title: '프로필 양식 불러오기',
      body: h('div', { class: 'ch-stack' },
        hasText && forms.length ? h('label', { class: 'ch-field' }, h('span', null, '본문'), bodyMode) : null,
        list,
        forms.length ? h('p', { class: 'ch-modal-hint' }, '이미 적은 항목 내용은 지워지지 않아요.') : null),
      actions: [close => { closeModal = close; return btn('닫기', close); }],
    });
  }

  // ── 화면: 프로필 편집. 보기 화면과 같은 배치에서 본문은 게시판 글쓰기 에디터로 써요 ──
  async function showProfileEditor(id) {
    if (!S.admin) { location.hash = '#/login'; return; }
    view.replaceChildren(h('p', { class: 'dim' }, '프로필을 불러오는 중…'));
    const { data: ch } = await get('character_entry', { id });
    const back = '#/char/' + ch.id;
    const facts = factsEditor(ch.facts), names = nameEditor(ch);
    const host = h('div', { class: 'ed-rich' }, h('div', { class: 'ed-loading' }, '에디터를 불러오는 중…'));
    const saveBtn = h('button', { class: 'btn solid', type: 'submit', disabled: true }, 'SAVE');
    let editor = null;
    const formBtns = [btn('양식 불러오기', () => openLoadFormModal(facts, editor), 'sm'), btn('양식으로 저장', () => openSaveFormModal(facts, editor), 'sm')];
    formBtns.forEach(b => { b.disabled = true; });   // 에디터가 준비되면 켜요

    // 보기 화면의 목차 자리. 본문을 고치는 대로 다시 그리고, 누르면 에디터 안의 그 제목으로 가요
    const side = h('div', { class: 'ch-wiki-side' });
    const drawToc = () => {
      const numberOf = headNumbers(), root = editor?.quill.root;
      const heads = [...(root?.children || [])].filter(headLevel).map(el => ({ el, level: headLevel(el), no: numberOf(headLevel(el)), title: headTitle(el), spoiler: el.classList.contains('ql-sp-1') }));
      side.replaceChildren(heads.length > 1
        ? tocNav(heads, item => { root.scrollTo({ top: item.el.offsetTop - 12 }); host.scrollIntoView({ block: 'nearest' }); })
        : h('p', { class: 'ch-dim' }, '제목을 두 개 이상 넣으면 여기에 목차가 생겨요.'));
    };
    drawToc();

    openOnProfile = true;   // 저장하든 취소하든 프로필 탭으로 돌아가요
    view.replaceChildren(h('div', { class: 'ch-root' }, h('div', { class: 'paper ch-wiki-paper' }, h('form', {
      class: 'editor',
      onsubmit: async e => {
        e.preventDefault();
        saveBtn.disabled = true;
        try {
          const memo = !editor ? ch.profile_memo : editor.isEmpty() ? '' : editor.getHTML();
          await post('character_profile_save', { id: ch.id, facts: facts.read(), profile_memo: memo, ...names.read() });
          toast('프로필을 저장했어요.');
          location.hash = back;
        } catch (err) { toast(err.message, true); saveBtn.disabled = false; }
      },
    },
    h('h2', { class: 'ed-title ch-wiki-edtitle' }, ch.name, h('small', null, '프로필 편집'), h('span', { class: 'ch-btn-row' }, ...formBtns)),
    h('div', { class: 'ch-wiki has-toc', style: pointStyle(ch) },
      wikiBox(ch, facts.els, names.els), side,
      h('div', { class: 'ch-wiki-body' }, host)),
    h('div', { class: 'ed-actions' }, h('a', { class: 'btn', href: back }, 'CANCEL'), saveBtn)))));

    try {
      editor = await NHRich.create(host, { spoiler: true, spoilerSections: true, footnote: true, pickImage });
      registerRelation();   // 관계 카드를 등록한 뒤에 본문을 넣어야 카드로 읽혀요
      const { quill, isEmpty } = editor;
      editor.isEmpty = () => isEmpty() && !quill.root.querySelector('.ql-rel');
      const saved = memoHtml(ch.profile_memo);
      if (saved) { quill.clipboard.dangerouslyPasteHTML(saved); quill.history.clear(); }
      addHeadingButtons(editor);
      addRelations(editor, () => {
        const now = names.read();
        return { now: '', past: [], title: '', a: { name: now.name, face: relFace(ch.bust_image), pos: ch.bust_pos, color: hexColor(ch.bust_color, REL_COLORS.a) }, b: { name: '', face: '', pos: '', color: REL_COLORS.b }, ab: { label: '', text: '' }, ba: { label: '', text: '' }, says: [] };
      });
      editor.quill.on('text-change', drawToc);
      drawToc();
      host.append(NHResize.attach(editor.quill.container, { min: 260, key: 'nhCharProfile' }));
      host.querySelector('.ed-loading')?.remove();
      formBtns.forEach(b => { b.disabled = false; });
    } catch (err) {
      host.textContent = '에디터를 불러오지 못했어요. 네트워크를 확인하고 새로고침해 주세요. 지금은 요약표만 저장할 수 있어요.';
    }
    saveBtn.disabled = false;
  }

  // 목차가 되는 제목은 자주 쓰니 도구 모음 앞쪽에 꺼내 둬요 (원래는 'Aa' 안에 있어요)
  function addHeadingButtons({ quill, el: bar }) {
    const make = (label, level) => h('button', {
      type: 'button', class: 'rt-b', title: `${label} (목차에 들어가요)`,
      onmousedown: e => e.preventDefault(),   // 고른 글이 풀리지 않게
      onclick: () => { const range = quill.getSelection(true); quill.format('header', quill.getFormat(range).header === level ? false : level, 'user'); },
    }, label);
    const buttons = [[make('제목', 2), 2], [make('소제목', 3), 3]];
    bar.querySelector('.rt-g').after(h('div', { class: 'rt-g' }, ...buttons.map(([b]) => b)));
    quill.on('editor-change', () => {
      const range = quill.getSelection();
      if (range) buttons.forEach(([b, level]) => b.classList.toggle('on', quill.getFormat(range).header === level));
    });
  }

  // 탭 설정: 켠 탭만 순서대로 보이고, 맨 위 탭이 처음 열려요
  function openTabSettings(ch, onSave) {
    const on = new Set(visibleTabs(ch));
    let order = [...visibleTabs(ch), ...Object.keys(TABS).filter(id => !on.has(id))];
    const list = h('div', { class: 'ch-order-list' });
    const move = (i, to) => { order = order.map((id, k) => (k === i ? order[to] : k === to ? order[i] : id)); render(); };
    const iconBtn = (label, title, disabled, onclick) => h('button', { type: 'button', class: 'btn sm ch-icon-btn', title, 'aria-label': title, disabled, onclick }, label);
    const render = () => list.replaceChildren(...order.map((id, i) => h('div', { class: 'ch-order-row' },
      h('label', { class: 'ch-chk-row ch-order-name' },
        h('input', { type: 'checkbox', checked: on.has(id), onchange: e => { on[e.target.checked ? 'add' : 'delete'](id); render(); } }),
        h('span', null, TABS[id], order.find(x => on.has(x)) === id ? h('small', null, ' · 처음 열리는 탭') : null)),
      iconBtn('▲', `${TABS[id]} 위로`, i === 0, () => move(i, i - 1)),
      iconBtn('▼', `${TABS[id]} 아래로`, i === order.length - 1, () => move(i, i + 1)))));
    render();
    openModal({
      title: '탭 설정',
      body: h('div', { class: 'ch-stack' },
        h('p', { class: 'ch-modal-hint' }, '켠 탭만 순서대로 보여요. 끈 탭의 내용은 지워지지 않고, 방문자에게는 보이지 않아요. 이 캐릭터에만 적용돼요.'),
        list),
      actions: [
        close => btn('취소', close),
        close => btn('저장', async () => {
          const show = order.filter(id => on.has(id));
          if (!show.length) { toast('탭을 하나 이상 켜 주세요.', true); return; }
          try { await onSave(show); close(); } catch (err) { toast(err.message, true); }
        }, 'solid'),
      ],
    });
  }

  // ── 선택 탭: TRPG 로그 ──────────────────────────────────
  // 페어 게시판의 TRPG 로그와 같은 구성(번호 · 썸네일 · 룰 · 제목 · 개요 · 날짜). 누르면 원래 글로 가요
  const lockIcon = () => {
    const box = h('span', { class: 'ch-log-lock', role: 'img', 'aria-label': '비밀번호 설정' });
    box.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><rect x="5" y="11" width="14" height="9"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
    return box;
  };
  const trpgLogRow = (log, i) => h('a', { class: 'ch-log', href: log.url },
    h('b', { class: 'ch-log-no' }, String(i + 1)),
    h('span', { class: 'ch-log-thumb' + (log.spoiler_thumb ? ' is-blur' : '') },
      log.thumb ? h('img', { src: log.thumb, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : null),
    h('span', { class: 'ch-log-copy' },
      h('span', { class: 'ch-log-top' },
        log.rule ? h('span', { class: 'ch-log-rule' }, log.rule) : null,
        log.has_password ? lockIcon() : null,
        h('strong', { class: log.spoiler ? 'is-spoiler' : null }, log.title)),
      log.synopsis ? h('small', { class: log.spoiler_syn ? 'is-spoiler' : null }, log.synopsis) : null),
    h('span', { class: 'ch-log-date' }, log.date));

  // 그림 위의 네모를 끌거나(위치) 모서리를 끌어(크기) 얼굴 범위를 정해요
  function faceRangeEditor(onChange) {
    let face = DEFAULT_FACE.slice();
    const img = h('img', { alt: '얼굴 범위를 정할 그림', referrerpolicy: 'no-referrer', draggable: 'false' });
    const grip = h('i', { class: 'ch-range-grip' });
    const box = h('div', { class: 'ch-range-box', tabindex: '0', role: 'group', 'aria-label': '얼굴 범위 · 방향키로 옮기기' }, grip);
    const size = h('input', { type: 'range', min: 5, max: 100, step: .5, 'aria-label': '얼굴 범위 크기' });
    const limit = (v, lo, hi) => Math.round(Math.max(lo, Math.min(hi, v)) * 10) / 10;
    const paint = () => {
      const [x, y, s] = face;
      Object.assign(box.style, { left: x + '%', top: y + '%', width: s + '%' });
      size.value = s;
    };
    const set = ([x, y, s]) => {
      face = [limit(x, 0, 100), limit(y, 0, 100), limit(s, 5, 100)];
      paint();
      onChange(face);
    };
    const drag = (el, step) => el.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      box.focus({ preventScroll: true });
      el.setPointerCapture(e.pointerId);
      const from = face.slice(), rect = img.getBoundingClientRect();
      const move = ev => set(step(from, (ev.clientX - e.clientX) / rect.width * 100, (ev.clientY - e.clientY) / rect.height * 100, rect));
      const end = () => el.removeEventListener('pointermove', move);
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', end, { once: true });
      el.addEventListener('pointercancel', end, { once: true });
    });
    drag(box, ([x, y, s], dx, dy) => [x + dx, y + dy, s]);
    // 모서리를 끌면 왼쪽 위를 고정하고 정사각형으로 커져요
    drag(grip, ([x, y, s], dx, dy, rect) => {
      const grow = Math.max(5 - s, Math.min(100 - s, Math.max(dx, dy * rect.height / rect.width)));
      return [x + grow / 2, y + grow / 2 * rect.width / rect.height, s + grow];
    });
    size.addEventListener('input', () => set([face[0], face[1], Number(size.value)]));
    box.addEventListener('keydown', e => {
      const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!by) return;
      e.preventDefault();
      set([face[0] + by[0], face[1] + by[1], face[2]]);
    });
    const stage = h('div', { class: 'ch-range-stage' }, h('div', { class: 'ch-range-img' }, img, box));
    return {
      el: h('div', { class: 'ch-range' }, stage, h('label', { class: 'ch-field' }, h('span', null, '범위 크기'), size)),
      show: (src, next) => { if (img.getAttribute('src') !== src) img.src = src; face = next.slice(); paint(); },
    };
  }

  // 이미지를 한꺼번에 여러 장 추가해요. 첨부 방식(IMGUR · 직접 첨부 · 주소 입력)은 다른 첨부 칸과 같아요
  function multiImageAdder({ room, onAdd }) {
    let mode = 'imgur';
    const file = h('input', { type: 'file', class: 'in', multiple: true, accept: IMAGE_TYPES.join(','), 'aria-label': '표정 이미지 파일' });
    const urls = h('textarea', { class: 'in', rows: 3, placeholder: '이미지 주소를 한 줄에 하나씩', 'aria-label': '표정 이미지 주소' });
    const status = h('p', { class: 'ch-picker-status', role: 'status' });
    const say = (text, state = '') => { status.textContent = text; status.dataset.state = state; };
    const addUrls = () => {
      const lines = urls.value.split(/\s+/).filter(Boolean);
      if (!lines.length) { say('이미지 주소를 붙여넣어 주세요.'); return; }
      try {
        const list = lines.slice(0, room()).map(normalizeImageUrl);
        list.forEach(url => onAdd(url, ''));
        urls.value = '';
        say(`${list.length}장을 추가했어요.${lines.length > list.length ? ` 최대 ${PORTRAIT_MAX}장이라 나머지는 빠졌어요.` : ''}`, 'success');
      } catch (err) { say(err.message, 'error'); }
    };
    const urlRow = h('div', { class: 'ch-stack', hidden: true }, urls, h('div', { class: 'ch-btn-row' }, btn('주소로 추가', addUrls, 'sm')));
    file.addEventListener('change', async () => {
      const files = [...file.files].slice(0, room());
      if (!files.length) return;
      const failed = [];
      file.disabled = true;
      for (const [i, one] of files.entries()) {
        say(`업로드 중… ${i + 1}/${files.length}`, 'uploading');
        try {
          if (!IMAGE_TYPES.includes(one.type) || one.size > IMAGE_MAX) throw new Error('5MB 이하의 JPG, PNG, GIF, WebP만 돼요');
          onAdd(mode === 'imgur' ? await uploadToImgur(one) : (await uploadFile(one, () => {})).url, one.name.replace(/\.[^.]+$/, ''));
        } catch (err) { failed.push(`${one.name}: ${err.message}`); }
      }
      file.disabled = false;
      file.value = '';
      if (failed.length) say(`${files.length - failed.length}장 추가, ${failed.length}장 실패 · ${failed.join(' / ')}`, 'error');
      else say(`${files.length}장을 추가했어요. 저장하면 반영돼요.`, 'success');
    });
    const tabs = h('div', { class: 'ch-source-tabs', role: 'group', 'aria-label': '첨부 방식' },
      ...[['imgur', 'IMGUR'], ['local', '직접 첨부'], ['link', '주소 입력']].map(([key, text]) => h('button', {
        type: 'button', 'data-source': key, 'aria-pressed': String(key === mode),
        onclick: () => {
          mode = key;
          tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.source === key)));
          file.hidden = key === 'link';
          urlRow.hidden = key !== 'link';
        },
      }, text)));
    return h('div', { class: 'ch-multi-add' }, tabs, file, urlRow, status);
  }

  function openPortraitEditor(saved, onSave) {
    const data = { face: (saved?.face || DEFAULT_FACE).slice(), items: (saved?.items || []).map(item => ({ ...item })) };
    let at = 0;
    const rows = h('div', { class: 'ch-pt-rows' });
    const range = faceRangeEditor(face => {
      const item = data.items[at];
      if (!item) return;
      if (item.face) item.face = face; else data.face = face;
      paintFaces();
    });
    const soloChk = h('input', { type: 'checkbox', onchange: () => {
      const item = data.items[at];
      if (soloChk.checked) item.face = faceOf(data, item).slice(); else delete item.face;
      select(at);
      paintFaces();
    } });
    const rangeCol = h('div', { class: 'ch-stack' },
      h('p', { class: 'ch-modal-hint' }, '네모를 끌어 얼굴에 맞추세요. 한 번만 맞추면 모든 이미지가 같은 자리로 잘려요.'),
      range.el,
      h('label', { class: 'ch-chk-row' }, soloChk, h('span', null, '이 이미지만 범위를 따로 맞추기')));
    const paintFaces = () => rows.querySelectorAll('.ch-face img').forEach((img, i) => placeFace(img, faceOf(data, data.items[i])));
    const select = i => {
      at = Math.max(0, Math.min(i, data.items.length - 1));
      const item = data.items[at];
      rangeCol.hidden = !item;
      if (!item) return;
      soloChk.checked = !!item.face;
      range.show(item.img, faceOf(data, item));
      [...rows.children].forEach((row, n) => row.classList.toggle('on', n === at));
    };
    const move = (i, by) => {
      const to = i + by;
      if (to < 0 || to >= data.items.length) return;
      [data.items[i], data.items[to]] = [data.items[to], data.items[i]];
      renderRows(at === i ? to : at === to ? i : at);
    };
    const mini = (text, label, run, cls = '') => h('button', { type: 'button', class: 'btn sm ' + cls, title: label, 'aria-label': label, onclick: run }, text);
    const renderRows = (next = at) => {
      rows.replaceChildren(...data.items.map((item, i) => h('div', { class: 'ch-pt-row' },
        h('button', { type: 'button', class: 'ch-pt-pick', title: '이 이미지로 범위 맞추기', 'aria-label': `${i + 1}번 이미지 고르기`, onclick: () => select(i) }, faceCrop(item.img, faceOf(data, item))),
        h('input', { class: 'in', maxlength: 40, value: item.label, placeholder: '표정 설명 (예: 미소)', 'aria-label': `${i + 1}번 표정 설명`, oninput: e => { item.label = e.target.value; }, onfocus: () => select(i) }),
        h('div', { class: 'ch-btn-row' },
          mini('↑', '위로', () => move(i, -1)),
          mini('↓', '아래로', () => move(i, 1)),
          mini('✕', '빼기', () => { data.items.splice(i, 1); renderRows(i < at ? at - 1 : at); }, 'danger')))));
      select(next);
    };
    const adder = multiImageAdder({
      room: () => PORTRAIT_MAX - data.items.length,
      onAdd: (img, label) => { data.items.push({ img, label: label.slice(0, 40) }); renderRows(); },
    });
    renderRows();
    openModal({
      title: '포트레이트 편집',
      wide: true,
      body: h('div', { class: 'ch-stack' }, adder, h('div', { class: 'ch-pt-edit' }, rangeCol, rows)),
      actions: [
        close => btn('취소', close),
        close => {
          const save = btn('저장', async () => {
            save.disabled = true;
            try { await onSave({ face: data.face, items: data.items.map(item => ({ ...item, label: item.label.trim() })) }); close(); }
            catch (err) { toast(err.message, true); save.disabled = false; }
          }, 'solid');
          return save;
        },
      ],
    });
  }

  // ── 커미션·저작권 표기 ── 한 줄에 '그림 | 작가 | 링크' 하나씩 저장해요
  const parseCredits = raw => String(raw || '').split('\n').map(line => {
    const [label = '', artist = '', url = ''] = line.split('|').map(t => t.trim());
    return { label, artist, url };
  }).filter(c => c.label || c.artist || c.url);
  const formatCredits = list => list
    .map(c => [c.label, c.artist, c.url].map(t => t.replace(/\s*\|\s*/g, '/').trim()))
    .filter(parts => parts.some(Boolean))
    .map(parts => parts.join(' | ')).join('\n');

  function creditsBox(raw) {
    const list = parseCredits(raw);
    if (!list.length) return null;
    return h('section', { class: 'ch-credits', 'aria-label': '커미션 저작권 정보' },
      h('h3', null, '© COMMISSION'),
      h('ul', null, ...list.map(c => {
        const href = safeHref(c.url);
        const name = c.artist || (href ? new URL(href).hostname.replace(/^www\./, '') : c.url);
        return h('li', null,
          c.label ? h('span', { class: 'ch-credit-label' }, c.label) : null,
          name ? (href ? h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, name) : h('span', null, name)) : null);
      })),
      h('p', null, '그림의 저작권은 각 작가에게 있어요. 무단 사용과 재배포를 금지해요.'));
  }

  // 정보 수정 화면의 입력 줄들
  function creditsField(raw) {
    const rows = h('div', { class: 'ch-stack' });
    const addRow = (c = { label: '', artist: '', url: '' }) => {
      const input = (key, placeholder, attrs = {}) => h('input', { class: 'in', 'data-credit': key, value: c[key], placeholder, 'aria-label': placeholder, maxlength: 120, ...attrs });
      const row = h('div', { class: 'ch-credit-row' },
        input('label', '그림 (예: 두상)'),
        input('artist', '작가 (예: @artist)'),
        input('url', '작가 링크 https://… (선택)', { type: 'url', maxlength: 500 }),
        btn('삭제', () => row.remove(), 'sm'));
      rows.append(row);
      return row;
    };
    const saved = parseCredits(raw);
    if (saved.length) saved.forEach(addRow); else addRow();
    return {
      el: h('section', { class: 'ch-ed-section' },
        h('h3', null, '커미션 · 저작권 정보'),
        h('p', { class: 'ch-dim' }, '상세 화면 아래에 표시돼요. 비워 두면 나오지 않아요.'),
        rows,
        h('div', { class: 'ch-btn-row' }, btn('+ 추가', () => addRow().querySelector('input').focus(), 'sm'))),
      get value() {
        return formatCredits([...rows.children].map(row =>
          Object.fromEntries([...row.querySelectorAll('[data-credit]')].map(el => [el.dataset.credit, el.value]))));
      },
    };
  }

  let openOnProfile = false;   // 프로필 편집에서 돌아올 때 프로필 탭을 열어요

  // ── 화면 2: 캐릭터 상세 (세부 탭) ─────────
  async function showDetail(id) {
    view.replaceChildren(h('p', { class: 'dim' }, '캐릭터 정보를 불러오는 중…'));
    const [{ data: entry }, { data: presets }] = await Promise.all([
      get('character_entry', { id, count: '1' }),
      get('character_presets'),
    ]);
    if (entry.spoiler_locked) S.admin = false;   // 관리자 로그인이 풀렸어요. 가려진 내용을 덮어 저장하지 않게 편집을 막아요
    const ch = hydrateSheet(entry);
    sheetPortrait = { src: ch.bust_image, pos: ch.bust_pos };

    let activeDetailTab = openOnProfile && visibleTabs(ch).includes('profile') ? 'profile' : visibleTabs(ch)[0];
    openOnProfile = false;
    let sheetEditing = false;   // 자유 편집(디자인까지)
    let valueDraft = null;      // 값 수정 중인 시트. null이면 보기 화면
    let unlockLabels = false;
    let sheetTabIdx = 0;
    let sheetZoom = 'fit';
    let spoilersOpen = false;   // 새로 들어올 때마다 다시 가려요
    let googleViewMode = 'embed';

    // 구글 시트 주소·높이처럼 시트 내용이 아닌 설정만 저장
    const saveSheetPatch = async patch => {
      await post('character_sheet_save', { id: ch.id, ...patch });
      Object.assign(ch, patch);
    };
    const showSheet = next => {
      Object.assign(ch, { sheet_mode: 'upload' }, next);
      ch.preset_name = presets.find(p => p.id === ch.preset_id)?.name || '';
      sheetEditing = false;
      valueDraft = null;
      renderSheetPane();
    };
    const saveLinked = async (presetId, template, values) => {
      await post('character_sheet_save', { id: ch.id, sheet_mode: 'upload', preset_id: presetId, sheet_values: values });
      showSheet({ preset_id: presetId, template, sheet: composeSheet(template, values) });
    };
    const saveSolo = async doc => {
      await post('character_sheet_save', { id: ch.id, sheet_mode: 'upload', preset_id: 0, sheet: packDoc(doc) });
      showSheet({ preset_id: 0, template: null, sheet: createPresetTemplate(doc) });
    };
    // 예전 방식(통째 저장)으로 양식에 연결된 시트가 양식과 똑같이 생겼으면, 저장할 때 값만 남기는 방식으로 바꿔요
    const saveValueDraft = async doc => {
      if (ch.template) return saveLinked(ch.preset_id, ch.template, extractValues(ch.template, doc));
      if (ch.preset_id) {
        const { data: p } = await get('character_preset', { id: ch.preset_id });
        if (p?.template) {
          const template = createPresetTemplate(p.template);
          const values = extractValues(template, doc);
          if (sameLook(composeSheet(template, values), doc)) return saveLinked(p.id, template, values);
        }
      }
      return saveSolo(doc);
    };

    const openGoogleConnectModal = () => {
      const urlIn = h('input', { class: 'in', type: 'url', value: ch.google_sheet_url || '', placeholder: 'https://docs.google.com/spreadsheets/d/... 또는 웹에 게시 URL' });
      const heightSel = h('select', { class: 'in' },
        ...HEIGHT_PRESETS.map(px => h('option', { value: String(px) }, px + 'px')));
      heightSel.value = String(ch.google_sheet_height || 760);
      openModal({
        title: '구글 시트 연동',
        body: h('div', { class: 'ch-stack' },
          h('label', { class: 'ch-field' }, h('span', null, '구글 시트 URL *'), urlIn),
          h('label', { class: 'ch-field' }, h('span', null, '표시 높이'), heightSel),
          h('p', { class: 'ch-modal-hint' },
            '공유 설정이 "링크가 있는 모든 사용자(뷰어)"이거나 [파일 → 공유 → 웹에 게시] URL이어야 외부에서 시트가 표시돼요.')),
        actions: [
          close => btn('취소', close),
          close => btn('연동 저장', async () => {
            const url = urlIn.value.trim();
            if (!url) { toast('구글 시트 주소를 입력해 주세요.', true); return; }
            try {
              await saveSheetPatch({ sheet_mode: 'google', google_sheet_url: url, google_sheet_height: Number(heightSel.value) || 760 });
              toast('구글 시트를 연동했어요.');
              close();
              renderSheetPane();
            } catch (err) { toast(err.message, true); }
          }, 'solid'),
        ],
      });
    };

    const fetchGoogleAsUpload = async () => {
      if (!ch.google_sheet_url) return;
      toast('구글 시트를 편집 가능한 양식으로 가져오는 중…');
      try {
        const { data } = await post('character_google_fetch', { url: ch.google_sheet_url });
        const bytes = b64ToBytes(data.data_b64);
        const doc = await parseSheetBuffer(bytes, data.filename || 'google-sheet.xlsx');
        handleUploadTrigger({ doc, name: ch.name + ' 구글 시트' });
      } catch (err) {
        toast(err.message, true);
      }
    };

    const handleUploadTrigger = (initial = null) => {
      openUploadSheetModal({
        presets,
        defaultPresetId: ch.preset_id,
        rule: ch.rule,
        charName: ch.name,
        initial,
        existing: ch.sheet ? { ...ch.sheet, linked: !!ch.template } : null,
        onApply: async ({ doc, presetId, template, values, firstTab = 0 }) => {
          sheetTabIdx = firstTab;
          if (presetId) await saveLinked(presetId, template, values);
          else await saveSolo(doc);
          toast(presetId ? `값 ${Object.keys(values).length}칸을 저장했어요.` : '시트를 저장했어요.');
        },
      });
    };

    const startValueEdit = () => { valueDraft = createPresetTemplate(ch.sheet); unlockLabels = false; renderSheetPane(); };
    const startFromPreset = async presetId => {
      try {
        const { data: p } = await get('character_preset', { id: presetId });
        if (!p?.template) throw new Error('양식이 비어 있어요.');
        const template = createPresetTemplate(p.template);
        const values = {};
        eachCell(template, cell => { if (cell.role === 'data' && cell.v) values[cell.k] = ''; });
        sheetTabIdx = 0;
        await saveLinked(p.id, template, values);
        startValueEdit();
      } catch (err) { toast(err.message, true); }
    };

    const sheetPane = h('div', { class: 'ch-pane' });
    const profilePane = h('div', { class: 'ch-pane' });
    const extraPane = h('div', { class: 'ch-pane' });
    const detailTabs = h('nav', { class: 'ch-detail-tabs', 'aria-label': '캐릭터 내용' });

    // 선택 탭
    const saveTabs = async next => {
      const { data } = await post('character_tabs_save', { id: ch.id, tabs: next });
      ch.tabs = data.tabs;
    };
    const editPortrait = () => openPortraitEditor(ch.tabs?.portrait, async portrait => {
      await saveTabs({ ...ch.tabs, portrait });
      toast('포트레이트를 저장했어요.');
      syncDetailTabs();
    });
    const editTrpgNames = () => {
      const aliasIn = h('input', { class: 'in', type: 'text', maxlength: '1000', value: ch.tabs?.trpg?.alias || '', placeholder: [ch.name, ch.name_orig].filter(Boolean).join(', ') });
      openModal({
        title: 'TRPG 연결 이름',
        body: h('div', { class: 'ch-stack' },
          h('label', { class: 'ch-field' }, h('span', null, '연결 이름 (쉼표로 구분)'), aliasIn),
          h('p', { class: 'ch-modal-hint' }, 'TRPG 게시판 글의 PC 칸에 적은 이름과 똑같아야 연결돼요. 비워 두면 캐릭터 이름과 원어 표기로 찾아요.')),
        actions: [
          close => btn('취소', close),
          close => btn('저장', async () => {
            try {
              await saveTabs({ ...ch.tabs, trpg: { alias: aliasIn.value.trim() } });
              trpgData = null;
              close();
              syncDetailTabs();
            } catch (err) { toast(err.message, true); }
          }, 'solid'),
        ],
      });
      aliasIn.focus();
    };
    let trpgData = null;   // { names, logs }. 탭을 처음 열 때 한 번만 불러와요
    const renderTrpgPane = async () => {
      const actions = () => (S.admin ? h('div', { class: 'ch-btn-row' }, btn('연결 이름 편집', editTrpgNames, 'sm')) : null);
      if (!trpgData) {
        fill(extraPane, h('p', { class: 'ch-dim' }, '참가한 세션을 찾는 중…'));
        let failed = '';
        try { trpgData = (await get('character_trpg_logs', { id: ch.id })).data; }
        catch (err) { failed = err.message; }
        if (activeDetailTab !== 'trpg') return;   // 기다리는 사이 다른 탭으로 옮긴 경우
        if (failed) { fill(extraPane, h('div', { class: 'ch-empty paper' }, h('p', null, failed), actions())); return; }
      }
      const { names, logs } = trpgData;
      fill(extraPane,
        h('div', { class: 'ch-log-head' },
          h('p', null, h('strong', null, `참가 세션 ${logs.length}`), h('span', { class: 'ch-dim' }, `연결 이름 · ${names.join(' / ')}`)),
          actions()),
        logs.length
          ? h('div', { class: 'ch-logs' }, ...logs.map(trpgLogRow))
          : h('div', { class: 'ch-empty paper' }, h('p', null, S.admin
            ? '연결된 세션이 없어요. TRPG 게시판 글의 PC 칸에 적은 이름과 연결 이름이 같은지 확인해 주세요.'
            : '아직 참가한 세션이 없어요.')));
    };
    const renderExtraPane = id => {
      if (id === 'trpg') { renderTrpgPane(); return; }
      const data = ch.tabs?.portrait;
      const actions = S.admin ? h('div', { class: 'ch-btn-row' }, btn('편집', editPortrait, 'sm')) : null;
      fill(extraPane, data?.items?.length
        ? portraitView(ch, data, actions)
        : h('div', { class: 'ch-empty paper' }, h('p', null, S.admin ? '아직 이미지가 없어요. ‘편집’에서 표정 이미지를 올려 주세요.' : '아직 등록된 포트레이트가 없어요.'), actions));
    };

    const syncDetailTabs = () => {
      const shown = visibleTabs(ch);
      if (!shown.includes(activeDetailTab)) activeDetailTab = shown[0];
      fill(detailTabs,
        ...shown.map(id => h('button', { type: 'button', class: 'ch-detail-tab' + (activeDetailTab === id ? ' on' : ''), 'aria-current': activeDetailTab === id ? 'true' : null, onclick: () => { activeDetailTab = id; syncDetailTabs(); } }, TABS[id])),
        S.admin ? h('button', { type: 'button', class: 'ch-detail-tab ch-tab-set', onclick: () => openTabSettings(ch, async show => {
          await saveTabs({ ...ch.tabs, show });
          activeDetailTab = show[0];
          syncDetailTabs();
        }) }, '탭 설정') : null);
      const current = detailTabs.querySelector('.on');
      detailTabs.scrollLeft = current.offsetLeft - (detailTabs.clientWidth - current.offsetWidth) / 2;   // 좁은 화면에서 고른 탭이 가운데 보이게
      sheetPane.hidden = activeDetailTab !== 'sheet';
      profilePane.hidden = activeDetailTab !== 'profile';
      extraPane.hidden = !['portrait', 'trpg'].includes(activeDetailTab);
      if (!extraPane.hidden) renderExtraPane(activeDetailTab);
    };

    const renderSheetPane = () => {
      if (ch.sheet_mode === 'google' && ch.google_sheet_url) {
        const embedUrl = normalizeGoogleSheetEmbed(ch.google_sheet_url, googleViewMode);
        const heightSel = h('select', {
          class: 'in ch-compact-sel',
          onchange: async e => {
            const hPx = Number(e.target.value) || 760;
            iframe.style.height = hPx + 'px';
            if (S.admin) {
              try { await saveSheetPatch({ google_sheet_height: hPx }); } catch (err) { /* 무시 */ }
            }
          },
        }, ...HEIGHT_PRESETS.map(px => h('option', { value: String(px) }, `높이 ${px}px`)));
        heightSel.value = String(ch.google_sheet_height || 760);

        const iframe = h('iframe', {
          class: 'ch-google-frame',
          src: embedUrl,
          title: ch.name + ' 구글 시트',
          style: `height:${ch.google_sheet_height || 760}px`,
          loading: 'lazy',
          referrerpolicy: 'no-referrer',
        });

        const bar = h('div', { class: 'ch-sheet-bar' },
          h('div', { class: 'ch-sheet-bar-left' },
            h('span', { class: 'ch-badge mode' }, '구글 시트 연동'),
            heightSel,
            btn(googleViewMode === 'embed' ? '미리보기 모드' : '시트 임베드 모드', () => {
              googleViewMode = googleViewMode === 'embed' ? 'preview' : 'embed';
              renderSheetPane();
            }, 'sm'),
            h('a', { class: 'btn sm', href: safeHref(ch.google_sheet_url), target: '_blank', rel: 'noopener noreferrer nofollow' }, '새 창 열기')),
          S.admin ? h('div', { class: 'ch-sheet-bar-right' },
            btn('URL 변경', openGoogleConnectModal, 'sm'),
            btn('편집 시트로 가져오기', fetchGoogleAsUpload, 'sm'),
            btn('파일 업로드로 전환', () => handleUploadTrigger(), 'sm')) : null);

        fill(sheetPane, bar,
          h('div', { class: 'ch-google-wrap' }, iframe),
          S.admin ? h('p', { class: 'ch-hint-line' }, '시트가 보이지 않으면 구글 시트의 공유 설정을 "링크가 있는 모든 사용자(뷰어)" 또는 [웹에 게시]로 변경해 주세요.') : null);
        return;
      }

      if (ch.sheet_mode === 'upload' && ch.sheet && Array.isArray(ch.sheet.tabs) && ch.sheet.tabs.length) {
        if (sheetEditing && S.admin) {
          const editor = createSheetEditor(ch.sheet, {
            saveLabel: '편집 저장',
            onSave: async nextDoc => {
              try {
                await saveSolo(nextDoc);
                toast('시트 수정 내용을 저장했어요.');
              } catch (err) { toast(err.message, true); }
            },
            onCancel: () => { sheetEditing = false; renderSheetPane(); },
          });
          fill(sheetPane, editor.el);
          return;
        }

        const doc = valueDraft || ch.sheet;
        if (sheetTabIdx >= doc.tabs.length) sheetTabIdx = 0;
        const zoomSel = h('select', {
          class: 'in ch-compact-sel',
          onchange: e => { sheetZoom = Number(e.target.value) || 'fit'; renderSheetPane(); },
        }, h('option', { value: 'fit' }, '화면 맞춤'), ...ZOOM_PRESETS.map(z => h('option', { value: String(z) }, Math.round(z * 100) + '%')));
        zoomSel.value = String(sheetZoom);

        const usedBy = presets.find(p => p.id === ch.preset_id)?.used || 1;
        const viewActions = () => [
          btn('값 수정', startValueEdit, 'sm solid'),
          btn('시트 가져오기', () => handleUploadTrigger(), 'sm'),
          ch.template ? h('a', { class: 'btn sm', href: '#/presets/' + ch.preset_id, title: `이 양식을 쓰는 캐릭터 ${usedBy}명에게 함께 반영돼요` }, '양식 편집') : null,
          ch.template ? btn('따로 꾸미기', () => {
            if (!confirm('이 캐릭터만 양식에서 떼어 디자인까지 자유롭게 편집할까요?\n저장하면 앞으로 양식을 고쳐도 이 캐릭터에는 반영되지 않아요.')) return;
            sheetEditing = true;
            renderSheetPane();
          }, 'sm') : btn('시트 자유 편집', () => { sheetEditing = true; renderSheetPane(); }, 'sm'),
          ch.template ? null : btn('양식으로 저장', () => openSavePresetModal({
            templateDoc: doc,
            defaultRule: ch.rule,
            onSaved: async (pid, name, template) => {
              presets.push({ id: pid, name, rule: ch.rule, description: '', used: 1 });
              await saveLinked(pid, template, {});
            },
          }), 'sm'),
          btn('구글 시트 연동', openGoogleConnectModal, 'sm'),
        ];

        const changed = new Set();
        const countEl = h('span', { class: 'ch-dim' }, '');
        const syncCount = () => { countEl.textContent = changed.size ? `${changed.size}칸 수정됨` : '고칠 칸을 누르세요 · Ctrl+클릭 여러 칸 · Enter 다음 칸 · Shift+Enter 줄바꿈'; };
        const originals = new Map();
        const stateOf = cell => (cell.s?.sp ? '1' : '0') + cell.v;   // 값과 스포일러 여부
        const markChange = (cell, td) => {
          const isChanged = originals.get(cell.k) !== stateOf(cell);
          changed[isChanged ? 'add' : 'delete'](cell.k);
          td.classList.toggle('is-edited', isChanged);
          syncCount();
        };
        if (valueDraft) {
          eachCell(ch.sheet, cell => originals.set(cell.k, stateOf(cell)));
          eachCell(valueDraft, cell => { if (originals.get(cell.k) !== stateOf(cell)) changed.add(cell.k); });
          syncCount();
        }
        const saveBtn = btn('값 저장', async () => {
          saveBtn.disabled = true;
          try { await saveValueDraft(valueDraft); toast('값을 저장했어요.'); }
          catch (err) { toast(err.message, true); saveBtn.disabled = false; }
        }, 'sm solid');
        const editActions = () => [
          countEl,
          imageBtn,
          h('label', { class: 'ch-chk-row', title: '고른 칸을 흐리게 가려요. 회원이 스포일러 해제를 눌러야 보여요' }, spoilerChk, h('span', null, '스포일러')),
          h('label', { class: 'ch-chk-row' },
            h('input', { type: 'checkbox', checked: unlockLabels, onchange: e => { unlockLabels = e.target.checked; renderSheetPane(); } }),
            h('span', null, '라벨도 수정')),
          btn('취소', () => {
            if (changed.size && !confirm(`수정한 ${changed.size}칸을 저장하지 않고 닫을까요?`)) return;
            valueDraft = null;
            renderSheetPane();
          }, 'sm'),
          saveBtn,
        ];

        // 업로드로 값 칸이 구분된 양식은 라벨을 잠가요. 아직 구분된 칸이 없으면 고정 칸만 빼고 모두 열어요.
        let knowsData = false;
        const templateText = new Map();
        eachCell(ch.template || doc, cell => { knowsData = knowsData || cell.role === 'data'; templateText.set(cell.k, cell.v); });
        let picks = [];   // 값 수정 중 고른 칸들. 마지막이 가장 최근에 누른 칸
        const imageBtn = btn('이미지 ▾', () => {
          if (!picks.length) { toast('이미지를 넣을 칸을 먼저 눌러 주세요.', true); return; }
          const targets = [...picks];
          popMenu(imageBtn, cellImageItems(targets[targets.length - 1].cell.v, value => targets.forEach(({ cell, td, theme }) => {
            if (!value && !parseRich(cell.v)?.img) return;   // 이미지 빼기는 글자 칸을 건드리지 않아요
            edit.onInput(cell, value, td);
            setCellEditable(td, cell);
            td.replaceChildren(...cellNodes(cell, theme));
          })));
        }, 'sm');
        const spoilerChk = h('input', { type: 'checkbox', onchange: () => {
          if (!picks.length) { spoilerChk.checked = false; toast('스포일러로 가릴 칸을 먼저 눌러 주세요.', true); return; }
          picks.forEach(({ cell, td }) => {
            setSpoiler(cell, spoilerChk.checked);
            td.classList.toggle('is-spoiler', spoilerChk.checked);
            markChange(cell, td);
          });
        } });
        const edit = valueDraft ? {
          onPick: (cell, td, theme, add = false) => {
            const had = picks.some(p => p.td === td);
            const next = add ? picks.filter(p => p.td !== td) : [];
            if (!add || !had) next.push({ cell, td, theme });
            picks.forEach(p => p.td.classList.remove('is-picked'));
            picks = next;
            picks.forEach(p => p.td.classList.add('is-picked'));
            spoilerChk.checked = !!picks[picks.length - 1]?.cell.s?.sp;
          },
          canEdit: cell => cell.k && cell.role !== 'fixed' && (parseRich(cell.v)?.img || unlockLabels || !knowsData || cell.role === 'data' || !templateText.get(cell.k)),
          onInput: (cell, value, td) => {
            cell.v = value;
            markChange(cell, td);
          },
        } : null;

        let hasSpoiler = false;
        eachCell(doc, cell => { hasSpoiler = hasSpoiler || !!(cell.s?.sp && cell.v); });
        const spoilerBtn = !hasSpoiler || valueDraft ? null : btn(spoilersOpen ? '스포일러 가리기' : '스포일러 해제', () => {
          if (spoilersOpen) { spoilersOpen = false; renderSheetPane(); return; }
          if (ch.spoiler_locked) {   // 비회원에게는 서버가 내용을 보내지 않아요
            openModal({
              title: '스포일러 해제',
              body: h('p', { style: 'margin:0' }, '스포일러는 회원만 볼 수 있어요. 로그인하시겠습니까?'),
              actions: [
                close => btn('취소', close),
                close => btn('회원 로그인 / 가입', () => {
                  close();
                  if (window.WakkuMemberOpen) window.WakkuMemberOpen('login');
                  else location.hash = '#/login';
                }, 'solid'),
              ],
            });
            return;
          }
          openModal({
            title: '스포일러 해제',
            body: h('p', { style: 'margin:0' }, '스포일러를 해제하시겠습니까?'),
            actions: [
              close => btn('취소', close),
              close => btn('해제', () => { close(); spoilersOpen = true; renderSheetPane(); }, 'solid'),
            ],
          });
        }, 'sm');

        const bar = h('div', { class: 'ch-sheet-bar' + (valueDraft ? ' is-editing' : '') },
          h('div', { class: 'ch-sheet-bar-left' },
            h('span', { class: 'ch-badge mode' }, ch.preset_name ? `양식: ${ch.preset_name}` : '따로 저장한 시트'),
            zoomSel, spoilerBtn),
          S.admin ? h('div', { class: 'ch-sheet-bar-right' }, ...(valueDraft ? editActions() : viewActions())) : null);

        const tabStrip = doc.tabs.length > 1
          ? h('div', { class: 'ch-sheet-tabs' },
            ...doc.tabs.map((t, i) => h('button', {
              type: 'button',
              class: 'ch-tab-btn' + (i === sheetTabIdx ? ' on' : ''),
              onclick: () => { sheetTabIdx = i; renderSheetPane(); },
            }, t.name)))
          : null;

        fill(sheetPane, bar, tabStrip, renderReadonlySheet(doc, sheetTabIdx, sheetZoom, edit, spoilersOpen));
        return;
      }

      // 시트가 없는 경우
      if (!S.admin) {
        fill(sheetPane, h('div', { class: 'ch-empty paper' }, h('p', null, '등록된 캐릭터 시트가 아직 없어요.')));
        return;
      }

      const presetBox = presets.length
        ? h('div', { class: 'ch-preset-quick' },
          ...presets.map(p => btn(`${p.name}${p.rule ? ' (' + p.rule + ')' : ''}`, () => startFromPreset(p.id), 'sm')))
        : h('p', { class: 'ch-dim' }, '저장된 양식이 아직 없어요. 시트 파일을 한 번 올리면 양식이 만들어져요.');

      fill(sheetPane, h('div', { class: 'ch-start-grid' },
          h('div', { class: 'ch-start-card paper' },
            h('h3', null, '구글 시트 연동'),
            h('p', null, '공유 또는 웹에 게시된 구글 시트 URL을 연결해 그대로 표시해요.'),
            btn('구글 시트 연결', openGoogleConnectModal, 'solid')),
          h('div', { class: 'ch-start-card paper' },
            h('h3', null, '시트 파일 업로드'),
            h('p', null, '구글 시트에서 웹페이지(.html)로 받은 ZIP을 그대로 올려요. 같은 양식이면 값만 저장돼요.'),
            btn('파일 업로드', () => handleUploadTrigger(), 'solid')),
          h('div', { class: 'ch-start-card paper' },
            h('h3', null, '빈 양식으로 시작'),
            h('p', null, '저장된 양식을 골라 시트 위에서 값을 바로 채워요.'),
            presetBox)));
    };

    const renderProfilePane = () => fill(profilePane, wikiProfile(ch, S.admin ? h('div', { class: 'ch-btn-row ch-wiki-tools' }, h('a', { class: 'btn sm', href: '#/profile/' + ch.id }, '프로필 편집')) : null));

    const topNav = h('div', { class: 'ch-detail-nav' },
      h('a', { class: 'btn sm', href: '#/' }, '← 목록으로'),
      S.admin ? h('div', { class: 'ch-btn-row' },
        h('a', { class: 'btn sm', href: '#/edit/' + ch.id }, '정보 수정'),
        btn('삭제', async () => {
          if (!confirm(`"${ch.name}" 캐릭터를 삭제할까요? 되돌릴 수 없어요.`)) return;
          try { await post('character_delete', { id: ch.id }); toast('삭제했어요.'); location.hash = '#/'; }
          catch (err) { toast(err.message, true); }
        }, 'sm danger')) : null);

    const hero = detailHero(ch);

    renderSheetPane();
    renderProfilePane();
    syncDetailTabs();

    view.replaceChildren(h('div', { class: 'ch-root' }, topNav, hero, detailTabs, sheetPane, extraPane, profilePane, creditsBox(ch.credits)));
  }

  // ── 화면 3: 캐릭터 등록 / 수정 ───────────────────────────
  async function showEditor(id) {
    if (!S.admin) { location.hash = '#/login'; return; }
    view.replaceChildren(h('p', { class: 'dim' }, '편집 화면을 준비 중…'));

    const listRes = await get('character_list');
    const boardRules = (Array.isArray(listRes.data.rules) ? listRes.data.rules : []).map(r => r.name).filter(Boolean);
    const presets = listRes.data.presets || [];

    let ch = {
      id: 0, name: '', name_orig: '', subtitle: '', rule: '', tagline: '', tags: '',
      bust_image: '', sd_image: '', bust_color: DEFAULT_BUST_COLOR,
      profile_memo: '', quotes: '', credits: '', hero_image: '', bust_pos: '', hero_pos: '', sheet_mode: 'none', google_sheet_url: '', google_sheet_height: 760,
      preset_id: 0, sheet: null, sort_order: 0,
    };
    if (id) {
      const { data } = await get('character_entry', { id });
      if (data.spoiler_locked) { S.admin = false; location.hash = '#/login'; return; }
      ch = Object.assign(ch, hydrateSheet(data));
    }

    const nameIn = h('input', { class: 'in', required: true, maxlength: 120, value: ch.name, placeholder: '캐릭터 이름' });
    const subtitle = splitSubtitle(ch.subtitle);
    const subIn = h('input', { class: 'in', maxlength: 120, value: subtitle.text, placeholder: '원명, 직업, 소속 등 (선택)' });
    const origIn = h('input', { class: 'in', maxlength: 200, value: ch.name_orig || '', placeholder: '예: Yeon Iseo / 延二瑞 (선택)' });
    const rubyIn = h('input', { class: 'in', maxlength: 30, value: subtitle.ruby, placeholder: '예: NIGHT WATCH (선택)' });
    const ruleIn = h('input', { class: 'in', maxlength: 80, value: ch.rule, placeholder: '직접 입력하거나 아래 등록된 룰에서 선택' });
    const taglineIn = h('input', { class: 'in', maxlength: 300, value: ch.tagline, placeholder: '캐릭터를 한 문장으로' });
    const tagsIn = h('input', { class: 'in', maxlength: 300, value: ch.tags, placeholder: '쉼표로 구분 · 예: 탐사자, 대학생, 생존' });
    const sortIn = h('input', { class: 'in', type: 'number', value: String(ch.sort_order || 0) });

    const credits = creditsField(ch.credits);
    const quotesIn = h('textarea', { class: 'in', rows: 3, maxlength: 2000, placeholder: '캐릭터가 하는 말 · 한 줄에 하나씩' }, ch.quotes || '');

    const ruleChips = boardRules.length
      ? h('div', { class: 'ch-chips' },
        ...boardRules.map(r => h('button', {
          type: 'button',
          class: 'ch-chip-btn' + (ruleIn.value === r ? ' on' : ''),
          onclick: e => {
            ruleIn.value = r;
            ruleChips.querySelectorAll('button').forEach(b => b.classList.remove('on'));
            e.currentTarget.classList.add('on');
          },
        }, r)))
      : h('small', { class: 'ch-dim' }, '아직 등록된 룰이 없어요. 위 입력란에 직접 입력하면 자동으로 이 게시판의 룰 목록에 추가돼요.');

    let heroPicker = null;
    const bustPicker = imagePicker({
      label: '두상 이미지',
      image: ch.bust_image,
      color: hexColor(ch.bust_color, DEFAULT_BUST_COLOR),
      onChange: () => heroPicker?.refresh(),
      crop: {
        initial: ch.bust_pos,
        auto: { x: 50, y: 20, zoom: 100 },
        frames: [{ label: '세로형 카드', ratio: '4 / 5' }, { label: '가로형 카드', ratio: '8 / 5' }],
      },
    });
    const sdPicker = imagePicker({
      label: 'SD(전신) 이미지',
      image: ch.sd_image,
    });
    heroPicker = imagePicker({
      label: '상단 이미지 (상세 화면 전용 · 비우면 두상 이미지를 써요)',
      image: ch.hero_image,
      crop: {
        initial: ch.hero_pos,
        auto: { x: 50, y: 22, zoom: 100 },
        fallback: () => bustPicker.image,
        frames: [{ label: '상세 화면 상단 (PC)', ratio: '15 / 4', wide: true }, { label: '상세 화면 상단 (모바일)', ratio: '3 / 5' }],
      },
    });

    let sheetMode = ch.sheet_mode || 'none';
    let sheetDoc = ch.sheet || null;
    let presetName = ch.preset_name || '';
    let sheetPayload = null;   // 시트를 새로 올리거나 비웠을 때만 채워요

    const googleUrlIn = h('input', { class: 'in', type: 'url', maxlength: 2048, value: ch.google_sheet_url || '', placeholder: 'https://docs.google.com/spreadsheets/d/...' });
    const googleHeightSel = h('select', { class: 'in' },
      ...HEIGHT_PRESETS.map(px => h('option', { value: String(px) }, px + 'px')));
    googleHeightSel.value = String(ch.google_sheet_height || 760);

    const sheetStatus = h('p', { class: 'ch-dim' });
    const syncSheetStatus = () => {
      if (sheetDoc?.tabs?.length) {
        sheetStatus.textContent = `준비된 시트: 탭 ${sheetDoc.tabs.length}개 (${sheetDoc.tabs.map(t => t.name).join(', ')})` +
          (presetName ? ` · 양식 "${presetName}"` : '');
      } else {
        sheetStatus.textContent = '아직 시트가 없어요. 저장한 뒤 상세 화면에서 올리거나, 저장된 양식에 값을 바로 채울 수도 있어요.';
      }
    };
    syncSheetStatus();

    const modePanels = {
      none: h('p', { class: 'ch-dim' }, '시트 없이 등록해요. 저장 후 상세 화면에서 구글 시트를 연동하거나 파일을 업로드할 수 있어요.'),
      google: h('div', { class: 'ch-form-grid' },
        h('label', { class: 'full' }, h('span', null, '구글 시트 URL'), googleUrlIn),
        h('label', null, h('span', null, '표시 높이'), googleHeightSel)),
      upload: h('div', { class: 'ch-stack' },
        h('div', { class: 'ch-btn-row' },
          btn('시트 파일 업로드 (.zip / .html / .xlsx / .csv)', () => {
            openUploadSheetModal({
              presets,
              defaultPresetId: ch.preset_id,
              rule: ruleIn.value.trim(),
              charName: nameIn.value.trim(),
              existing: sheetDoc,
              onApply: ({ doc, presetId, values }) => {
                sheetDoc = doc;
                presetName = presets.find(p => p.id === presetId)?.name || '';
                sheetPayload = presetId ? { preset_id: presetId, sheet_values: values } : { preset_id: 0, sheet: packDoc(doc) };
                syncSheetStatus();
              },
            });
          }, 'sm solid'),
          btn('시트 비우기', () => { sheetDoc = null; presetName = ''; sheetPayload = { preset_id: 0, sheet: null }; syncSheetStatus(); }, 'sm')),
        sheetStatus),
    };

    const modeBtns = {};
    const setMode = m => {
      sheetMode = m;
      for (const [k, el] of Object.entries(modePanels)) {
        el.hidden = k !== m;
        modeBtns[k].classList.toggle('solid', k === m);
      }
    };
    const modeRow = h('div', { class: 'ch-btn-row' });
    for (const [k, label] of [['none', '시트 없음'], ['google', '구글 시트 연동'], ['upload', '시트 파일 업로드']]) {
      modeBtns[k] = btn(label, () => setMode(k), 'sm');
      modeRow.append(modeBtns[k]);
    }
    setMode(sheetMode);

    const submitBtn = h('button', { type: 'submit', class: 'btn solid' }, id ? '수정 저장' : '캐릭터 등록');
    const form = h('form', {
      class: 'ch-editor paper',
      onsubmit: async e => {
        e.preventDefault();
        const name = nameIn.value.trim();
        if (!name) { toast('캐릭터 이름을 입력해 주세요.', true); nameIn.focus(); return; }
        if (sheetMode === 'google' && !googleUrlIn.value.trim()) {
          toast('구글 시트 주소를 입력해 주세요.', true); googleUrlIn.focus(); return;
        }
        submitBtn.disabled = true;
        try {
          const payload = {
            id: ch.id,
            name,
            name_orig: origIn.value.trim(),
            subtitle: joinSubtitle(subIn.value, rubyIn.value),
            rule: ruleIn.value.trim(),
            tagline: taglineIn.value.trim(),
            tags: tagsIn.value.trim(),
            bust_color: bustPicker.color,
            bust_image: bustPicker.image,
            sd_color: ch.sd_color,
            sd_image: sdPicker.image,
            hero_image: heroPicker.image,
            bust_pos: bustPicker.pos,
            hero_pos: heroPicker.pos,
            quotes: quotesIn.value,
            credits: credits.value,
            sheet_mode: sheetMode,
            google_sheet_url: googleUrlIn.value.trim(),
            google_sheet_height: Number(googleHeightSel.value) || 760,
            sort_order: Number(sortIn.value) || 0,
          };
          Object.assign(payload, sheetPayload);
          const { data } = await post('character_save', payload);
          toast(id ? '수정했어요.' : '캐릭터를 등록했어요.');
          location.hash = '#/char/' + data.id;
        } catch (err) {
          toast(err.message, true);
          submitBtn.disabled = false;
        }
      },
    },
      h('h2', { class: 'ch-ed-title' }, id ? '캐릭터 수정' : '새 캐릭터 등록'),
      h('div', { class: 'ch-form-grid' },
        h('label', null, h('span', null, '이름 *'), nameIn),
        h('label', null, h('span', null, '이름 원어 표기'), origIn),
        h('label', null, h('span', null, '부제'), subIn),
        h('label', null, h('span', null, '부제 루비 (상단 그림 위에 필기체로 표시)'), rubyIn),
        h('label', { class: 'full' }, h('span', null, '룰 (그룹 분류 기준)'), ruleIn, ruleChips),
        h('label', { class: 'full' }, h('span', null, '캐치프레이즈 (목록 카드와 상세 상단에 표시)'), taglineIn),
        h('label', { class: 'full' }, h('span', null, '한마디 (상단 인용구 · 여러 줄이면 누를 때마다 바뀌어요)'), quotesIn),
        h('label', null, h('span', null, '태그'), tagsIn),
        h('label', null, h('span', null, '순서 번호 (1이 맨 앞, 0은 자동)'), sortIn)),
      h('div', { class: 'ch-media-grid' }, bustPicker.el, sdPicker.el, heroPicker.el),
      credits.el,
      h('section', { class: 'ch-ed-section' },
        h('h3', null, '캐릭터 시트 설정'),
        modeRow,
        modePanels.none,
        modePanels.google,
        modePanels.upload),
      h('p', { class: 'ch-hint-line' }, '나이·직업 같은 항목과 프로필 본문은 저장한 뒤 상세 화면의 ‘프로필’ 탭에서 편집해요.'),
      h('div', { class: 'ch-ed-foot' },
        h('a', { class: 'btn', href: id ? '#/char/' + id : '#/' }, '취소'),
        submitBtn));

    view.replaceChildren(h('div', { class: 'ch-root' }, form));
  }

  // ── 화면 4: 양식 프리셋 관리 (관리자) ────────────────────
  async function showPresets(openId = 0) {
    if (!S.admin) { location.hash = '#/login'; return; }
    view.replaceChildren(h('p', { class: 'dim' }, '양식 목록을 불러오는 중…'));
    const { data: presets } = await get('character_presets');
    sheetPortrait = null;   // 양식에는 주인이 없어서 '두상' 자리 표시만 보여요

    const host = h('div', { class: 'ch-stack' });
    const leaveEditor = () => { if (openId) history.back(); else showPresets(); };
    const openPresetEditor = async (presetId, initialDoc = null, meta = null) => {
      let p = { id: presetId || 0, name: meta?.name || '', rule: meta?.rule || '', description: meta?.description || '', template: initialDoc };
      if (presetId && !initialDoc) {
        const { data } = await get('character_preset', { id: presetId });
        p = data;
      }
      const nameIn = h('input', { class: 'in', maxlength: 120, value: p.name, placeholder: '양식 이름 *' });
      const ruleIn = h('input', { class: 'in', maxlength: 80, value: p.rule, placeholder: '룰 (선택)' });
      const descIn = h('input', { class: 'in', maxlength: 300, value: p.description, placeholder: '설명 (선택)' });

      const ed = createSheetEditor(p.template, {
        presetMode: true,
        saveLabel: '양식 저장',
        onCancel: () => leaveEditor(),
        onSave: async nextTpl => {
          const name = nameIn.value.trim();
          if (!name) { toast('양식 이름을 입력해 주세요.', true); nameIn.focus(); return; }
          try {
            await post('character_preset_save', {
              id: p.id,
              name,
              rule: ruleIn.value.trim(),
              description: descIn.value.trim(),
              template: packDoc(nextTpl),
            });
            toast('양식을 저장했어요.');
            leaveEditor();
          } catch (err) { toast(err.message, true); }
        },
      });

      const used = presets.find(x => x.id === p.id)?.used || 0;
      fill(host,
        used ? h('p', { class: 'ch-hint-line' }, `이 양식을 쓰는 캐릭터 ${used}명에게 디자인과 라벨이 함께 반영돼요. 캐릭터가 입력한 값은 그대로 남아요.`) : null,
        h('div', { class: 'paper ch-preset-meta' },
          h('div', { class: 'ch-form-grid' },
            h('label', null, h('span', null, '양식 이름 *'), nameIn),
            h('label', null, h('span', null, '룰'), ruleIn),
            h('label', { class: 'full' }, h('span', null, '설명'), descIn))),
        ed.el);
    };

    const createFromFile = () => {
      openUploadSheetModal({
        templateOnly: true,
        onApply: ({ doc }) => openPresetEditor(0, createPresetTemplate(doc), { name: '새 양식', rule: '', description: '' }),
      });
    };

    const listEl = presets.length
      ? h('div', { class: 'ch-preset-list' }, ...presets.map(p =>
        h('div', { class: 'ch-preset-row paper' },
          h('div', { class: 'ch-preset-info' },
            h('div', { class: 'ch-card-badges' },
              h('span', { class: 'ch-badge rule' }, p.rule || '공통'),
              h('span', { class: 'ch-dim' }, `캐릭터 ${p.used || 0}명 사용 · ${(p.updated_at || '').slice(0, 10)}`)),
            h('h3', null, p.name),
            p.description ? h('p', { class: 'ch-dim' }, p.description) : null),
          h('div', { class: 'ch-btn-row' },
            btn('양식 편집', () => openPresetEditor(p.id), 'sm solid'),
            btn('삭제', async () => {
              if (!confirm(`"${p.name}" 양식을 삭제할까요? 되돌릴 수 없어요.`)) return;
              try { await post('character_preset_delete', { id: p.id }); toast('삭제했어요.'); showPresets(); }
              catch (err) { toast(err.message, true); }
            }, 'sm danger')))))
      : h('div', { class: 'ch-empty paper' }, h('p', null, '아직 저장된 양식이 없어요. 시트 파일을 올려 첫 양식을 만들어 보세요.'));

    host.replaceChildren(
      h('div', { class: 'ch-detail-nav' },
        h('a', { class: 'btn sm', href: '#/' }, '← 목록으로'),
        btn('+ 시트 파일로 양식 만들기', createFromFile, 'sm solid')),
      listEl);

    view.replaceChildren(h('div', { class: 'ch-root' }, host));
    if (openId) await openPresetEditor(openId);
  }

  // ── 라우터 ───────────────────────────────────────────────
  async function route(a, b) {
    if (a === 'char') return showDetail(+b || 0);
    if (a === 'rule') return showList(b || '');
    if (a === 'write') return showEditor(0);
    if (a === 'edit') return showEditor(+b || 0);
    if (a === 'profile') return showProfileEditor(+b || 0);
    if (a === 'presets') return showPresets(+b || 0);
    return showList('');
  }

  const internals = {
    splitSubtitle,
    joinSubtitle,
    parsers: {
      unzipEntries,
      parseXml,
      applyTint,
      parseXlsx,
      parseHtmlTab,
      parseHtmlZip,
      parseDelimited,
      parseSheetBuffer,
    },
    preset: {
      createPresetTemplate,
      applyDataToPreset,
      packDoc,
      composeSheet,
      extractValues,
      learnDataCells,
      compareWithTemplate,
      sameLook,
      appendTabs,
      blankTab,
      removeLines,
    },
    normalizeGoogleSheetEmbed,
    normalizeDoc,
    openSheetSource,
    renderReadonlySheet,
  };

  if (typeof window !== 'undefined') {
    window.NHCharacter = { route, _internals: internals };
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = internals;
  }
})();
