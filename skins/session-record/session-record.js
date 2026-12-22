'use strict';
// 세션 기록 스킨
//  · 노션/시트 스타일 표 보기 · 스마트칩(커스텀 색상)·역할 피커 · 인라인 빠른 추가 및 셀 즉시 수정 · 편집 팝업
//  · 맞춤 대시보드 카운터 위젯(GM/PL, 룰별, 룰+PC 조합 등) · 부분 [스포일러] 마스킹 · CSV/TSV 일괄 가져오기/내보내기
//  · 캘린더 연동(기본 캘린더 자동 동기화 · 기존 일정 불러오기) 및 공수표 원클릭 세션 전환
// board/board.js의 전역 도우미(h, api, S, view, toast, btn, BOARD, cleanups)를 사용해요.
(() => {
const boardApi = api;
// 기록 용도(TRPG / 범용)를 알아낸 뒤에 화면을 만든다. 용도를 바꾸면 restart로 다시 만든다.
const createSkin = (seed, restart) => {
  const GENERAL = seed.settings?.mode === 'general';
  // 범용 모드에서 바꿔 부르는 말. 긴 구절이 먼저 와야 한다.
  const TERMS = {
    'THANK YOU FOR PLAYING': 'THANK YOU',
    'SESSION RECEIPT': 'RECEIPT',
    'TOTAL SESSIONS': 'TOTAL RECORDS',
    'SESSION RECORD': 'RECORD',
    'PL, GM, GM+PL': '종이책, 전자책, 극장',
    'A룰, PC1, GM': '소설, 작가 이름',
    '공수표가 자동으로': '볼 목록에서 자동으로',
    'A룰 PC1 횟수': '소설 횟수',
    'GM/PL, PC': '작가, 별점',
    '시나리오 제목': '제목',
    '시나리오 링크': '작품 링크',
    '공수표를 추가': '볼 목록에 추가',
    '다인 PC번호': '읽은 권수',
    '예: PC1)': '예: 상권)',
    '룰      ': '분류    ',
    'SESSION': 'RECORD',
    '공수표 목록': '볼 목록',
    '대기 공수표': '볼 목록',
    '공수표 제목': '볼 작품 제목',
    '누적 플레이': '누적 시간',
    '함께할 멤버': '함께할 사람',
    '세션 기록': '기록',
    '청산 완료': '완료',
    '대기/청산': '대기/완료',
    '진행 날짜': '날짜',
    '공수표를': '볼 목록을',
    '공수표가': '볼 목록이',
    '공수표': '볼 목록',
    '약속일': '예정일',
    '세션': '기록',
    '룰을': '분류를',
    '완주': '완료',
    '멤버': '동행',
    '룰': '분류',
  };
  const TERM_RE = new RegExp(Object.keys(TERMS).join('|').replace(/[+]/g, '\\+').replace(/[)]/g, '\\)'), 'g');
  const term = s => GENERAL ? s.replace(TERM_RE, k => TERMS[k]) : s;
  // L('문구') 또는 L`문구 ${값}`. 값(사용자가 쓴 글)은 바꾸지 않는다.
  const L = (s, ...vals) => typeof s === 'string' ? term(s) : s.map((part, i) => term(part) + (i < vals.length ? vals[i] : '')).join('');
  const api = async (...args) => {
    try { return await boardApi(...args); }
    catch (err) { if (err instanceof Error) err.message = term(err.message); throw err; }
  };

  const STATUS_LABEL = { planned: '예정', playing: '진행 중', done: L('완주'), dropped: '중단' };
  const ROLE_LABEL = { pl: 'PL', gm: 'GM', both: 'GM+PL', undecided: '미정', '': '' };
  const PROMISE_STATUS = { waiting: '대기 중', cleared: L('청산 완료') };
  const DEFAULT_TOOLS = ['코코포리아', 'Roll20', 'FVTT', '오프라인', '디스코드'];
  const CHIP_PALETTES = [
    { name: '수채화', colors: ['#738AE0', '#DB799C', '#40A691', '#D68C57', '#A181D6', '#4A9ACB', '#94A452', '#CC6C64', '#738897'] },
    { name: '보석', colors: ['#6252C7', '#008675', '#C33A68', '#3374CE', '#C26324', '#942EB0', '#107C9B', '#A57B17', '#484D74'] },
    { name: '숲과 흙', colors: ['#487662', '#BB6A4B', '#657E9A', '#A58A43', '#96607A', '#73824B', '#795E50', '#467F85', '#675C7D'] }
  ];

  const SVG = {
    grip: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>',
    cal: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
    log: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/></svg>',
    upload: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
    download: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    chev: '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>',
    filter: '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    receipt: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 3h16v18l-2.5-1.5L15 21l-3-1.5L9 21l-2.5-1.5L4 21z"/><line x1="8" y1="8" x2="16" y2="8"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="8" y1="16" x2="12" y2="16"/></svg>',
    copy: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="1.5"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>',
    image: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="1.5"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 16l-5-5-8 8"/></svg>',
  };

  const COL_TYPES = [
    ['text', '텍스트'],
    ['chip', '스마트칩 (단일)'],
    ['multi_chip', '스마트칩 (다중)'],
    ['date', '날짜'],
    ['number', '숫자'],
    ['url', '링크 (URL)'],
    ['checkbox', '체크박스'],
  ];
  const COL_TYPE_LABEL = Object.fromEntries(COL_TYPES);
  const COL_PRESETS = GENERAL ? [
    { name: '작가·감독', type: 'text', options: [] },
    { name: '별점', type: 'chip', options: ['★★★★★', '★★★★', '★★★', '★★', '★'] },
    { name: '장르', type: 'multi_chip', options: [] },
    { name: '플랫폼', type: 'chip', options: ['종이책', '전자책', '극장', 'OTT'] },
    { name: '쪽수', type: 'number', options: [] },
    { name: '작품 링크', type: 'url', options: [] },
    { name: '메모', type: 'text', options: [] },
  ] : [
    { name: 'GM/PL', type: 'chip', options: ['PL', 'GM', 'GM+PL'] },
    { name: 'PC', type: 'text', options: [] },
    { name: '함께한 멤버', type: 'multi_chip', options: [] },
    { name: '사용 툴', type: 'chip', options: DEFAULT_TOOLS.slice() },
    { name: '진행 시간', type: 'text', options: [] },
    { name: '시나리오 링크', type: 'url', options: [] },
    { name: '메모', type: 'text', options: [] },
  ];

  const icon = (svg, cls = 'sr-ic') => { const s = h('span', { class: cls }); s.innerHTML = svg; return s; };
  const dotDate = d => (d || '').replaceAll('-', '.');
  const clampStr = (s, max) => Array.from(String(s || '').trim()).slice(0, max).join('');
  const cleanUrl = s => {
    const v = String(s || '').trim();
    return /^https?:\/\/[^\s<>"']+$/i.test(v) ? v.slice(0, 2048) : '';
  };

  function pad(n) { return String(n).padStart(2, '0'); }
  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function formatDuration(minutes) {
    const m = Math.max(0, Math.round(Number(minutes) || 0));
    const hVal = Math.floor(m / 60), rem = m % 60;
    if (!hVal) return `${rem}분`;
    if (!rem) return `${hVal}시간`;
    return `${hVal}시간 ${rem}분`;
  }
  function calcRoundMinutes(r) {
    if (!r || r.all_day) return Math.max(0, Math.round(Number(r?.minutes) || 0));
    const a = String(r.start_time || ''), b = String(r.end_time || '');
    if (!/^\d{2}:\d{2}$/.test(a) || !/^\d{2}:\d{2}$/.test(b)) return 0;
    const sMin = Number(a.slice(0, 2)) * 60 + Number(a.slice(3));
    const eMin = Number(b.slice(0, 2)) * 60 + Number(b.slice(3));
    return eMin > sMin ? (eMin - sMin) : ((1440 - sMin) + eMin);
  }
  function formatRoundDate(r, useDot = false) {
    if (!r || !r.date) return '';
    const f = useDot ? dotDate : d => d;
    return (r.end_date && r.end_date > r.date) ? `${f(r.date)} ~ ${f(r.end_date)}` : f(r.date);
  }
  function scheduleSummary(entry) {
    const rounds = Array.isArray(entry.dates) ? entry.dates : [];
    if (!rounds.length) return entry.first_date ? dotDate(entry.first_date) : '';
    if (rounds.length === 1) {
      const r = rounds[0];
      const base = formatRoundDate(r, true);
      return r.all_day ? base : `${base} (${r.start_time}~${r.end_time})`;
    }
    const last = rounds[rounds.length - 1];
    const endStr = last.end_date && last.end_date > last.date ? last.end_date : last.date;
    return `${dotDate(rounds[0].date)} ~ ${dotDate(endStr)} (${rounds.length}회)`;
  }

  // ---------------------------------------------------------------- 스마트칩 & 플로팅 팝오버 메뉴
  function ruleTone(rule) {
    let hash = 0;
    for (const ch of String(rule || '')) {
      hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
    }
    return hash % CHIP_PALETTES[0].colors.length;
  }

  function getChipColorMap(dataObj = null) {
    const src = dataObj || cache;
    const map = src && src.settings && src.settings.chip_colors;
    return (map && typeof map === 'object') ? map : {};
  }
  const chipKeyStatus = cls => 'status:' + cls;
  const chipKeyRule = rule => `rule:${String(rule || '').trim()}`;
  const chipKeyCol = (colId, val) => `col:${colId}:${String(val || '').trim()}`;
  function getChipColor(key, dataObj = null) {
    const c = getChipColorMap(dataObj)[key];
    return /^#[0-9A-F]{6}$/i.test(String(c || '')) ? String(c).toUpperCase() : '';
  }
  async function saveChipColor(key, colorHex, dataObj = null) {
    const cur = { ...getChipColorMap(dataObj) };
    if (colorHex && /^#[0-9A-F]{6}$/i.test(colorHex)) cur[key] = colorHex.toUpperCase();
    else delete cur[key];
    if (cache && cache.settings) cache.settings.chip_colors = cur;
    if (dataObj && dataObj.settings) dataObj.settings.chip_colors = cur;
    await api('session-record_settings_save', { method: 'POST', json: { chip_colors: cur } });
  }

  function buildColorSwatchBar(curColor, onPick, colors = CHIP_PALETTES[0].colors) {
    const customIn = h('input', {
      type: 'color', class: 'sr-swatch-in',
      value: /^#[0-9A-F]{6}$/i.test(curColor || '') ? curColor : '#3556C9',
      title: '직접 색상 지정', 'aria-label': '직접 색상 지정'
    });
    customIn.addEventListener('change', () => onPick(customIn.value.toUpperCase()));
    return h('div', { class: 'sr-swatch-bar' },
      h('button', {
        type: 'button', class: 'sr-swatch-reset' + (!curColor ? ' on' : ''),
        onclick: () => onPick('')
      }, '기본'),
      colors.map(c => h('button', {
        type: 'button',
        class: 'sr-swatch-sm' + (curColor === c ? ' on' : ''),
        style: `background:${c}`,
        title: c, 'aria-pressed': String(curColor === c), 'aria-label': `색상 ${c}`,
        onclick: () => onPick(c)
      })),
      customIn);
  }
  function tableTitle(entry) {
    return entry.spoiler ? (entry.masked_title || '■■■') : (entry.display_title || entry.title);
  }

  function skinRoot(data, ...nodes) {
    const root = h('div', { class: 'sr-root' }, nodes);
    applyFont(root, data.settings?.font_pt);
    return root;
  }

  function applyFont(node, pt) {
    if (node) node.style.setProperty('--sr-scale', String((Number(pt) || 10.5) / 10.5));
  }

  function inheritFont(node) {
    const scale = view.querySelector('.sr-root')?.style.getPropertyValue('--sr-scale');
    if (scale) node.style.setProperty('--sr-scale', scale);
  }

  let activeModal = null;
  function closeModal() {
    while (activeModal) activeModal();
  }
  function openModal({ title = '', bodyNode, onClose, confirmation = false, modalClass = '' } = {}) {
    closeActivePopover();
    if (!confirmation) closeModal();
    const previous = activeModal;
    const focusBefore = document.activeElement;
    const dismiss = () => {
      if (activeModal !== dismiss) return;
      activeModal = previous;
      backdrop.remove();
      document.removeEventListener('keydown', onKey);
      if (parent) parent.inert = false;
      focusBefore?.focus({ preventScroll: true });
      onClose?.();
    };
    const parent = previous ? previous.backdrop : null;
    if (parent) parent.inert = true;
    const closeBtn = h('button', {
      type: 'button', class: 'btn sm', 'aria-label': '닫기',
      onclick: dismiss
    }, '✕ 닫기');
    const modal = h('div', {
      class: 'paper sr-modal' + (confirmation ? ' sr-confirm' : '') + (modalClass ? ' ' + modalClass : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title || L('세션')
    },
    h('div', { class: 'sr-modal-head' }, h('strong', null, title || ''), closeBtn),
    h('div', { class: 'sr-modal-body' }, bodyNode));
    const backdrop = h('div', { class: 'sr-modal-backdrop' }, modal);
    backdrop.addEventListener('pointerdown', e => {
      if (e.target === backdrop) dismiss();
    });
    const onKey = e => {
      if (activeModal !== dismiss || activePopover) return;
      if (e.key === 'Escape') dismiss();
      if (confirmation && e.key === 'Tab') {
        const buttons = modal.querySelectorAll('button');
        const last = buttons[buttons.length - 1];
        if (e.shiftKey && document.activeElement === closeBtn) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); closeBtn.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    inheritFont(modal);
    document.body.append(backdrop);
    dismiss.backdrop = backdrop;
    activeModal = dismiss;
    return dismiss;
  }

  function askSession(message, action = '삭제', title = '삭제 확인') {
    return new Promise(resolve => {
      let accepted = false;
      const cancel = btn('취소', () => dismiss());
      const accept = btn(action, () => { accepted = true; dismiss(); }, 'solid');
      const dismiss = openModal({
        title, confirmation: true, onClose: () => resolve(accepted),
        bodyNode: h('div', null, h('p', { class: 'sr-confirm-message' }, message),
          h('div', { class: 'sr-set-acts' }, cancel, accept))
      });
      cancel.focus();
    });
  }

  function openChipColorModal({ title, items = [], dataObj = null, onSaved } = {}) {
    const draft = {};
    for (const item of items) {
      draft[item.key] = getChipColor(item.key, dataObj);
    }
    let palette = CHIP_PALETTES[0];
    const listHost = h('div', { class: 'sr-cc-list' });
    const paintRows = () => {
      if (!items.length) {
        listHost.replaceChildren(h('p', { class: 'dim sr-col-empty' }, '이 열에 등록된 칩이 아직 없어요. 표에 값을 입력하거나 선택지를 추가하면 색상을 지정할 수 있어요.'));
        return;
      }
      listHost.replaceChildren(...items.map(item => {
        const cur = draft[item.key] || '';
        return h('div', { class: 'sr-cc-row' },
          smartChip(item.label, item.cls, { color: cur, dot: item.dot }),
          buildColorSwatchBar(cur, hex => {
            draft[item.key] = hex;
            paintRows();
          }, palette.colors));
      }));
    };
    paintRows();

    const saveBtn = btn('색상 저장', async () => {
      const merged = { ...getChipColorMap(dataObj) };
      for (const item of items) {
        const c = draft[item.key];
        if (c && /^#[0-9A-F]{6}$/i.test(c)) merged[item.key] = c.toUpperCase();
        else delete merged[item.key];
      }
      saveBtn.disabled = true;
      try {
        await api('session-record_settings_save', { method: 'POST', json: { chip_colors: merged } });
        if (cache && cache.settings) cache.settings.chip_colors = merged;
        if (dataObj && dataObj.settings) dataObj.settings.chip_colors = merged;
        closeModal();
        toast('칩 색상을 저장했어요.');
        if (onSaved) await onSaved();
      } catch (err) {
        toast(err.message, true);
        saveBtn.disabled = false;
      }
    }, 'solid');
    if (!items.length) saveBtn.disabled = true;

    const resetAllBtn = items.length ? btn('이 열 기본색으로', () => {
      for (const item of items) draft[item.key] = '';
      paintRows();
    }, 'sm sr-cc-reset-all') : null;

    const paletteButtons = CHIP_PALETTES.map(p => h('button', {
      type: 'button', class: 'sr-palette-choice', 'aria-pressed': String(p === palette),
      onclick: () => {
        palette = p;
        paletteButtons.forEach((el, i) => el.setAttribute('aria-pressed', String(CHIP_PALETTES[i] === p)));
        paintRows();
      }
    }, p.name, h('span', { class: 'sr-palette-strip' },
      p.colors.map(c => h('i', { style: 'background:' + c })))));
    const bodyNode = h('div', { class: 'sr-cc-wrap' },
      items.length ? h('div', { class: 'sr-palette-list' }, paletteButtons) : null,
      items.length ? h('div', { class: 'sr-palette-tools' },
        h('small', { class: 'dim' }, '칩마다 색을 고르거나 선택한 팔레트를 순서대로 배정하세요.'),
        btn('이 열에 일괄 배정', () => {
          items.forEach((item, i) => { draft[item.key] = palette.colors[i % palette.colors.length]; });
          paintRows();
        }, 'sm')) : null,
      listHost,
      h('div', { class: 'sr-cc-acts' },
        resetAllBtn,
        btn('닫기', closeModal, ''),
        saveBtn));

    openModal({ title: `${title} · 스마트칩 색상`, bodyNode });
  }

  function smartChip(label, cls = '', { interactive = false, dot = false, chevron = false, title = '', color, onclick } = {}) {
    // 색상 편집에서 빈 문자열은 기본색 미리보기를 뜻한다.
    if (color === undefined && /^(st|pst)-/.test(cls)) color = getChipColor(chipKeyStatus(cls));
    const tone = cls.match(/(?:^| )tone-(\d+)/);
    if (!color && tone) color = CHIP_PALETTES[0].colors[Number(tone[1])];
    const attrs = {
      class: `sr-smart ${cls}` + (color ? ' has-custom-color' : '') + (interactive ? ' interactive' : ''),
      title: title || null,
      style: color ? `--chip-c:${color}` : null,
    };
    if (interactive) {
      attrs.type = 'button';
      if (onclick) attrs.onclick = onclick;
    }
    return h(interactive ? 'button' : 'span', attrs,
      dot ? h('span', { class: 'sr-dot', 'aria-hidden': 'true' }) : null,
      h('span', { class: 'sr-smart-lbl' }, label),
      chevron ? icon(SVG.chev, 'sr-chev') : null);
  }

  const ENTRY_STATUS_OPTS = ['done', 'playing', 'planned', 'dropped'].map(v => ({
    value: v, label: STATUS_LABEL[v], cls: `st-${v}`, dot: true
  }));
  const ENTRY_ROLE_OPTS = [
    { value: '', label: '미지정', cls: 'role-empty', dot: false },
    { value: 'pl', label: 'PL', cls: 'role-pl', dot: false },
    { value: 'gm', label: 'GM', cls: 'role-gm', dot: false },
    { value: 'both', label: 'GM+PL', cls: 'role-both', dot: false },
  ];
  const PROMISE_STATUS_OPTS = [
    { value: 'waiting', label: '대기 중', cls: 'pst-waiting', dot: true },
    { value: 'cleared', label: L('청산 완료'), cls: 'pst-cleared', dot: true },
  ];
  const PROMISE_ROLE_OPTS = [
    { value: 'undecided', label: '미정', cls: 'role-empty', dot: false },
    { value: 'pl', label: 'PL', cls: 'role-pl', dot: false },
    { value: 'gm', label: 'GM', cls: 'role-gm', dot: false },
    { value: 'both', label: 'GM+PL', cls: 'role-both', dot: false },
  ];

  // 터치 기기에선 칩 팝업을 열 때 키보드가 자동으로 올라오지 않게 검색칸에 바로 포커스하지 않는다.
  const isTouch = () => window.matchMedia?.('(pointer: coarse)').matches;
  const focusSoon = el => { if (!isTouch()) requestAnimationFrame(() => el.focus()); };
  let activePopover = null;
  function closeActivePopover() {
    if (activePopover) { activePopover(); activePopover = null; }
  }

  function mountPopover(anchor, pop, { widthHint = 0, onClose = null } = {}) {
    inheritFont(pop);
    document.body.append(pop);
    if (widthHint) pop.style.minWidth = `${widthHint}px`;
    // 모바일 키보드가 올라오면 보이는 영역(visualViewport)이 줄어든다. 그 안에 맞춰 놓는다.
    const place = () => {
      const vv = window.visualViewport;
      const vw = vv ? vv.width : window.innerWidth, vh = vv ? vv.height : window.innerHeight;
      const ox = vv ? vv.offsetLeft : 0, oy = vv ? vv.offsetTop : 0;
      pop.style.maxHeight = '';
      const rect = anchor.getBoundingClientRect();
      const pRect = pop.getBoundingClientRect();
      const left = Math.min(ox + vw - pRect.width - 12, Math.max(ox + 12, rect.left));
      const spaceBelow = oy + vh - 12 - (rect.bottom + 6), spaceAbove = rect.top - 6 - (oy + 12);
      let top;
      if (pRect.height <= spaceBelow) top = rect.bottom + 6;
      else if (pRect.height <= spaceAbove) top = rect.top - pRect.height - 6;
      else {
        // 위아래 어디에도 다 안 들어가면 넓은 쪽에 붙이고 높이를 줄여 안에서 스크롤한다.
        const useBelow = spaceBelow >= spaceAbove;
        pop.style.maxHeight = `${Math.max(140, Math.floor(useBelow ? spaceBelow : spaceAbove))}px`;
        top = useBelow ? rect.bottom + 6 : Math.max(oy + 12, rect.top - pop.getBoundingClientRect().height - 6);
      }
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;
    };
    place();
    anchor.setAttribute('aria-expanded', 'true');

    const typing = () => pop.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    const onDown = e => {
      if (!pop.contains(e.target) && !anchor.contains(e.target)) closeActivePopover();
    };
    const onKey = e => {
      if (e.key === 'Escape') { closeActivePopover(); anchor.focus(); }
    };
    const onScroll = e => {
      if (pop.contains(e.target)) return;
      // 팝업 입력칸에 글을 쓰는 중이면 키보드 때문에 생긴 스크롤이라 닫지 않고 자리만 다시 잡는다.
      if (typing() || !anchor.isConnected) { if (anchor.isConnected) place(); return; }
      closeActivePopover();
    };
    const onResize = () => { if (typing()) place(); else closeActivePopover(); };
    const vv = window.visualViewport;
    if (vv) { vv.addEventListener('resize', onResize); vv.addEventListener('scroll', onScroll); }

    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);

    const teardown = () => {
      pop.remove();
      anchor.removeAttribute('aria-expanded');
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
      if (vv) { vv.removeEventListener('resize', onResize); vv.removeEventListener('scroll', onScroll); }
      if (onClose) onClose();
    };
    teardown.anchor = anchor;
    activePopover = teardown;
  }

  function openChipMenu(anchor, options, currentVal, onSelect) {
    if (activePopover && activePopover.anchor === anchor) {
      closeActivePopover();
      return;
    }
    closeActivePopover();

    const pop = h('div', { class: 'sr-popover', role: 'listbox', 'aria-label': '선택 메뉴' },
      options.map(opt => {
        const selected = opt.value === currentVal;
        return h('button', {
          type: 'button',
          role: 'option',
          class: 'sr-pop-opt' + (selected ? ' on' : ''),
          'aria-selected': String(selected),
          onclick: () => { closeActivePopover(); if (opt.value !== currentVal) onSelect(opt.value); }
        },
        smartChip(opt.label, opt.cls, { dot: !!opt.dot }),
        selected ? icon(SVG.check, 'sr-pop-chk') : null);
      }));

    mountPopover(anchor, pop);
  }

  function openColumnFilter(anchor, spec) {
    if (activePopover && activePopover.anchor === anchor) {
      closeActivePopover();
      return;
    }
    closeActivePopover();

    const pop = h('div', { class: 'sr-popover sr-col-pop', role: 'dialog', 'aria-label': `${spec.title} 필터` },
      h('div', { class: 'sr-pop-head' },
        h('span', null, spec.title),
        spec.hasActive ? h('button', {
          type: 'button', class: 'sr-pop-reset',
          onclick: () => { closeActivePopover(); spec.onReset(); }
        }, '초기화') : null));

    const addOptionList = (items, current, onPick) => {
      const list = h('div', { class: 'sr-pop-list' });
      for (const opt of items) {
        const selected = opt.value === current;
        list.append(h('button', {
          type: 'button',
          class: 'sr-pop-opt' + (selected ? ' on' : ''),
          onclick: () => { closeActivePopover(); onPick(opt.value); }
        },
        h('span', { class: 'sr-pop-opt-main' },
          opt.chip ? smartChip(opt.chip.label, opt.chip.cls, { dot: !!opt.chip.dot, color: opt.chip.color }) : h('span', null, opt.label),
          opt.count != null ? h('em', { class: 'sr-pop-cnt' }, String(opt.count)) : null),
        selected ? icon(SVG.check, 'sr-pop-chk') : null));
      }
      pop.append(list);
    };

    if (spec.kind === 'chips') {
      addOptionList(spec.options, spec.value, spec.onChange);
    } else if (spec.kind === 'sort') {
      pop.append(h('div', { class: 'sr-pop-sec' }, '정렬'));
      addOptionList(spec.options, spec.value, spec.onChange);
    } else if (spec.kind === 'date') {
      pop.append(h('div', { class: 'sr-pop-sec' }, '정렬'));
      addOptionList(spec.sortOptions, spec.sort, spec.onSortChange);
      if (spec.yearOptions && spec.yearOptions.length > 1) {
        pop.append(h('div', { class: 'sr-pop-sec' }, '연도'));
        addOptionList(spec.yearOptions, spec.year, spec.onYearChange);
      }
    } else if (spec.kind === 'text') {
      const txtIn = h('input', {
        class: 'sr-pop-in', type: 'search', value: spec.value || '',
        placeholder: spec.placeholder || `${spec.title} 검색…`, 'aria-label': `${spec.title} 검색`
      });
      const apply = () => { closeActivePopover(); spec.onChange(txtIn.value.trim()); };
      const form = h('form', {
        class: 'sr-pop-form',
        onsubmit: e => { e.preventDefault(); apply(); }
      },
      txtIn,
      h('div', { class: 'sr-pop-acts' },
        h('button', { type: 'button', class: 'btn sm', onclick: () => { closeActivePopover(); spec.onChange(''); } }, '초기화'),
        h('button', { type: 'submit', class: 'btn sm solid' }, '적용')));
      pop.append(form);

      if (spec.suggestions && spec.suggestions.length) {
        pop.append(h('div', { class: 'sr-pop-sec' }, '빠른 선택'));
        const quick = h('div', { class: 'sr-pop-tags' });
        for (const s of spec.suggestions) {
          quick.append(h('button', {
            type: 'button',
            class: 'sr-pop-tag' + (String(spec.value || '').trim().toLowerCase() === s.toLowerCase() ? ' on' : ''),
            onclick: () => { closeActivePopover(); spec.onChange(spec.value === s ? '' : s); }
          }, s));
        }
        pop.append(quick);
      }
      if (spec.adminFooter) {
        const ft = spec.adminFooter();
        if (ft) pop.append(ft);
      }
      mountPopover(anchor, pop, { widthHint: 224 });
      if (!isTouch()) requestAnimationFrame(() => { txtIn.focus(); txtIn.select(); });
      return;
    } else if (spec.kind === 'number') {
      pop.append(h('div', { class: 'sr-pop-sec' }, '정렬'));
      addOptionList(spec.sortOptions, spec.sort, spec.onSortChange);
      pop.append(h('div', { class: 'sr-pop-sec' }, '값 필터'));
      const txtIn = h('input', {
        class: 'sr-pop-in', type: 'search', value: spec.value || '',
        placeholder: '값 검색…', 'aria-label': `${spec.title} 값 검색`
      });
      pop.append(h('form', {
        class: 'sr-pop-form',
        onsubmit: e => { e.preventDefault(); closeActivePopover(); spec.onChange(txtIn.value.trim()); }
      },
      txtIn,
      h('div', { class: 'sr-pop-acts' },
        h('button', { type: 'button', class: 'btn sm', onclick: () => { closeActivePopover(); spec.onChange(''); } }, '초기화'),
        h('button', { type: 'submit', class: 'btn sm solid' }, '적용'))));
      if (spec.adminFooter) {
        const ft = spec.adminFooter();
        if (ft) pop.append(ft);
      }
      mountPopover(anchor, pop, { widthHint: 216 });
      if (!isTouch()) requestAnimationFrame(() => { txtIn.focus(); txtIn.select(); });
      return;
    }

    if (spec.adminFooter) {
      const ft = spec.adminFooter();
      if (ft) pop.append(ft);
    }
    mountPopover(anchor, pop, { widthHint: 196 });
  }

  // 숨길 수 있는 기본 열 (제목 · 관리 열은 항상 표시)
  const BASE_COL_LABELS = {
    entries: { status: '상태', rule: L('룰'), date: L('진행 날짜') },
    promises: { status: '상태', rule: L('룰'), partner: L('함께할 멤버'), role: '예정 역할', date: L('약속일'), link: '링크', note: '메모' },
  };
  const hiddenBaseCols = (data, scope) => {
    const list = data?.settings?.hidden_columns?.[scope];
    return new Set(Array.isArray(list) ? list.filter(k => BASE_COL_LABELS[scope][k]) : []);
  };
  // 화면에서 뺄 열. 범용 모드의 '예정 역할'은 설정에 저장하지 않고 여기서만 뺀다.
  const viewHiddenCols = (data, scope) => {
    const hidden = hiddenBaseCols(data, scope);
    if (GENERAL && scope === 'promises') hidden.add('role');
    return hidden;
  };
  async function setBaseColHidden(data, scope, key, hide) {
    const all = { entries: [...hiddenBaseCols(data, 'entries')], promises: [...hiddenBaseCols(data, 'promises')] };
    const cur = new Set(all[scope]);
    if (hide) cur.add(key); else cur.delete(key);
    all[scope] = [...cur];
    const res = await api('session-record_settings_save', { method: 'POST', json: { hidden_columns: all } });
    if (!res.data?.settings?.hidden_columns) throw new Error(OLD_API_MSG);
    data.settings.hidden_columns = all;
  }
  // 각 셀에 열 키를 붙이고 숨긴 열을 뺀다. 셀 갱신은 data-col 로 찾는다.
  function tagRow(row, keys, hidden) {
    const cells = Array.from(row.cells);
    if (cells.length !== keys.length) return row;
    cells.forEach((td, i) => {
      td.dataset.col = keys[i];
      if (hidden.has(keys[i])) td.remove();
    });
    return row;
  }
  const colCell = (row, key) => row && Array.from(row.cells).find(td => td.dataset.col === key);
  function swapCell(row, next, key) {
    const old = colCell(row, key), fresh = colCell(next, key);
    if (old && fresh) old.replaceWith(fresh);
  }

  function makeColId() {
    return 'c_' + Math.random().toString(36).slice(2, 10);
  }

  function openAddColumnPopover(anchor, existingCols, onAddCol, { hiddenBase = [], onShowBase = null } = {}) {
    if (activePopover && activePopover.anchor === anchor) { closeActivePopover(); return; }
    closeActivePopover();

    const nameIn = h('input', { class: 'sr-pop-in', type: 'text', maxlength: '40', placeholder: L('새 열 이름 (예: GM/PL, PC)'), 'aria-label': '새 열 이름' });
    const typeSel = h('select', { class: 'sr-pop-in', 'aria-label': '열 변수 타입' },
      COL_TYPES.map(([v, l]) => h('option', { value: v }, l)));
    const optIn = h('input', { class: 'sr-pop-in', type: 'text', maxlength: '400', placeholder: L('선택지 쉼표 구분 (예: PL, GM, GM+PL)'), 'aria-label': '선택 칩 목록' });
    const optWrap = h('div', { hidden: true }, optIn);
    typeSel.addEventListener('change', () => {
      optWrap.hidden = !(typeSel.value === 'chip' || typeSel.value === 'multi_chip');
    });

    const existingNames = new Set((existingCols || []).map(c => c.name.trim().toLowerCase()));
    const availPresets = COL_PRESETS.filter(p => !existingNames.has(p.name.trim().toLowerCase()));

    const pop = h('div', { class: 'sr-popover sr-col-pop', role: 'dialog', 'aria-label': '표 열 추가' },
      h('div', { class: 'sr-pop-head' }, h('span', null, '표 열 추가')),
      (hiddenBase.length && onShowBase) ? [
        h('div', { class: 'sr-pop-sec' }, '숨긴 기본 열 다시 표시'),
        h('div', { class: 'sr-pop-tags' }, hiddenBase.map(b => h('button', {
          type: 'button', class: 'sr-pop-tag',
          onclick: () => { closeActivePopover(); onShowBase(b.key); }
        }, `+ ${b.label}`)))
      ] : null,
      availPresets.length ? [
        h('div', { class: 'sr-pop-sec' }, '추천 열 바로 추가'),
        h('div', { class: 'sr-pop-tags' }, availPresets.map(p => h('button', {
          type: 'button', class: 'sr-pop-tag',
          title: `${p.name} (${COL_TYPE_LABEL[p.type]})`,
          onclick: () => {
            closeActivePopover();
            onAddCol({ id: makeColId(), name: p.name, type: p.type, options: p.options.slice() });
          }
        }, `+ ${p.name}`)))
      ] : null,
      h('div', { class: 'sr-pop-sec' }, '직접 만들기'),
      h('form', {
        class: 'sr-pop-form',
        onsubmit: e => {
          e.preventDefault();
          const name = nameIn.value.trim();
          if (!name) { toast('열 이름을 입력해 주세요.', true); nameIn.focus(); return; }
          const t = typeSel.value;
          const opts = (t === 'chip' || t === 'multi_chip')
            ? [...new Set(optIn.value.split(',').map(x => x.trim()).filter(Boolean))].slice(0, 60)
            : [];
          closeActivePopover();
          onAddCol({ id: makeColId(), name, type: t, options: opts });
        }
      },
      nameIn,
      typeSel,
      optWrap,
      h('div', { class: 'sr-pop-acts' },
        h('button', { type: 'button', class: 'btn sm', onclick: closeActivePopover }, '닫기'),
        h('button', { type: 'submit', class: 'btn sm solid' }, '열 추가'))));

    mountPopover(anchor, pop, { widthHint: 254 });
    focusSoon(nameIn);
  }

  // 표 열 관리 팝업: 이름 · 타입 · 칩 선택지 수정, 순서 변경, 삭제. (공수표 표에서 사용)
  function openColumnsModal(data, scope, onSaved) {
    const draft = scopeColumns(data, scope).map(c => ({
      id: c.id, name: c.name, type: c.type || 'text',
      optionsText: Array.isArray(c.options) ? c.options.join(', ') : '',
    }));
    const listHost = h('div', { class: 'sr-col-list' });
    const draw = () => {
      if (!draft.length) {
        listHost.replaceChildren(h('p', { class: 'dim sr-col-empty' }, '추가한 열이 없어요. 아래 버튼으로 필요한 열을 추가해 보세요.'));
        return;
      }
      listHost.replaceChildren(...draft.map((col, idx) => {
        const nameIn = h('input', { class: 'sr-in', type: 'text', maxlength: '40', value: col.name, placeholder: '열 이름 (필수)', 'aria-label': `${idx + 1}번 열 이름` });
        const typeSel = h('select', { class: 'sr-in', 'aria-label': `${idx + 1}번 열 타입` },
          COL_TYPES.map(([v, l]) => h('option', { value: v, selected: col.type === v }, l)));
        const optIn = h('input', { class: 'sr-in', type: 'text', maxlength: '400', value: col.optionsText, placeholder: '칩 선택지 (쉼표 구분, 비워두면 입력 시 자동 생성)', 'aria-label': '스마트칩 선택지' });
        optIn.hidden = !(col.type === 'chip' || col.type === 'multi_chip');
        nameIn.addEventListener('input', () => { col.name = nameIn.value; });
        typeSel.addEventListener('change', () => { col.type = typeSel.value; optIn.hidden = !(col.type === 'chip' || col.type === 'multi_chip'); });
        optIn.addEventListener('input', () => { col.optionsText = optIn.value; });
        return h('div', { class: 'sr-col-row' },
          h('div', { class: 'sr-col-order' },
            btn('↑', () => { if (idx > 0) { [draft[idx - 1], draft[idx]] = [draft[idx], draft[idx - 1]]; draw(); } }, 'sm'),
            btn('↓', () => { if (idx < draft.length - 1) { [draft[idx + 1], draft[idx]] = [draft[idx], draft[idx + 1]]; draw(); } }, 'sm')),
          nameIn, typeSel, optIn,
          h('div', { class: 'sr-col-acts' }, btn('삭제', () => { draft.splice(idx, 1); draw(); }, 'sm danger')));
      }));
    };
    draw();
    const addRow = (preset = null) => {
      if (draft.length >= 25) { toast('사용자 열은 최대 25개까지 추가할 수 있어요.', true); return; }
      draft.push(preset
        ? { id: makeColId(), name: preset.name, type: preset.type, optionsText: preset.options.join(', ') }
        : { id: makeColId(), name: '', type: 'text', optionsText: '' });
      draw();
      if (!preset) listHost.querySelector('.sr-col-row:last-child input')?.focus();
    };
    const saveBtn = btn('저장', async () => {
      if (draft.some(c => !c.name.trim())) { toast('열 이름을 모두 입력해 주세요.', true); return; }
      const next = draft.map(c => ({
        id: c.id, name: c.name.trim(), type: c.type || 'text',
        options: (c.type === 'chip' || c.type === 'multi_chip')
          ? [...new Set(c.optionsText.split(',').map(x => x.trim()).filter(Boolean))].slice(0, 60) : [],
      }));
      saveBtn.disabled = true;
      try {
        await saveBoardColumns(next, '표 열 구성을 저장했어요.', scope);
        closeModal();
        if (onSaved) await onSaved();
      } catch (e) { toast(e.message, true); saveBtn.disabled = false; }
    }, 'solid');
    const body = h('div', { class: 'sr-settings-panel sr-cols-modal' },
      h('small', { class: 'dim' }, '열을 삭제하면 그 열에 적은 값도 표에서 사라져요.'),
      listHost,
      h('div', { class: 'sr-col-presets' },
        COL_PRESETS.map(p => btn(`+ ${p.name}`, () => addRow(p), 'sm')),
        btn('+ 직접 열 추가', () => addRow(), 'sm solid')),
      h('div', { class: 'sr-set-acts' }, btn('취소', closeModal, ''), saveBtn));
    openModal({ title: scope === 'promises' ? L('공수표 표 열 관리') : '표 열 관리', bodyNode: body });
  }

  function filterableTh(label, { active = false, sortTag = '', spec = null, onHide = null } = {}) {
    if (!spec) return h('th', null, label);
    const withHide = () => {
      if (!onHide || !S.admin) return spec;
      return {
        ...spec,
        adminFooter: () => {
          const ft = (spec.adminFooter && spec.adminFooter()) || h('div', { class: 'sr-pop-footer' });
          ft.append(h('button', {
            type: 'button', class: 'btn sm', title: '값은 지우지 않고 표에서만 숨겨요.',
            onclick: () => { closeActivePopover(); onHide(); }
          }, '열 숨기기'));
          return ft;
        }
      };
    };
    const thBtn = h('button', {
      type: 'button',
      class: 'sr-th-btn' + (active ? ' is-active' : ''),
      'aria-haspopup': 'dialog',
      title: `${label} 필터·정렬`,
      onclick: () => openColumnFilter(thBtn, withHide())
    },
    h('span', { class: 'sr-th-lbl' }, label, sortTag ? h('em', { class: 'sr-th-sort' }, sortTag) : null),
    icon(SVG.filter, 'sr-th-ic'));
    return h('th', { class: 'sr-th-filterable' }, thBtn);
  }

  function renderActiveFilterStrip(items, onResetAll) {
    if (!items.length) return null;
    return h('div', { class: 'sr-active-filters', 'aria-label': '적용 중인 열 필터' },
      h('span', { class: 'sr-af-label' }, 'FILTER'),
      items.map(it => h('button', {
        type: 'button', class: 'sr-af-tag', title: '클릭해서 해제',
        onclick: it.onRemove
      }, h('span', null, `${it.label}: ${it.value}`), icon(SVG.close, 'sr-af-x'))),
      h('button', { type: 'button', class: 'btn sm sr-af-clear', onclick: onResetAll }, '전체 초기화'));
  }

  // ---------------------------------------------------------------- 스마트 파싱 & CSV/TSV 유틸
  function parseDurationText(raw) {
    const s = String(raw || '').trim().toLowerCase();
    if (!s) return 0;
    const hm = s.match(/(\d+(?:\.\d+)?)\s*(?:시간|h(?:r|ours?)?)\s*(?:(\d+)\s*(?:분|m(?:in)?))?/);
    if (hm) return Math.min(600000, Math.round(parseFloat(hm[1]) * 60 + (Number(hm[2]) || 0)));
    const colon = s.match(/^(\d{1,4}):([0-5]?\d)$/);
    if (colon) return Math.min(600000, Number(colon[1]) * 60 + Number(colon[2]));
    const minOnly = s.match(/^(\d+)\s*(?:분|m(?:in)?)$/);
    if (minOnly) return Math.min(600000, Number(minOnly[1]));
    const num = parseFloat(s.replace(/,/g, ''));
    if (!Number.isFinite(num) || num <= 0) return 0;
    return Math.min(600000, num <= 24 ? Math.round(num * 60) : Math.round(num));
  }

  function validYmd(y, m, d) {
    if (y < 1900 || y > 9999 || m < 1 || m > 12 || d < 1 || d > 31) return '';
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== m || dt.getUTCDate() !== d) return '';
    return `${y}-${pad(m)}-${pad(d)}`;
  }

  function extractOneDate(part) {
    const s = String(part || '').trim();
    if (!s) return '';
    let m = s.match(/(?:^|\D)(20\d{2}|19\d{2})[-./년\s]+(0?[1-9]|1[0-2])[-./월\s]+(0?[1-9]|[12]\d|3[01])일?(?:\D|$)/);
    if (m) return validYmd(Number(m[1]), Number(m[2]), Number(m[3]));
    m = s.match(/(?:^|\D)(\d{2})[-./](0?[1-9]|1[0-2])[-./](0?[1-9]|[12]\d|3[01])(?:\D|$)/);
    if (m) return validYmd(2000 + Number(m[1]), Number(m[2]), Number(m[3]));
    return '';
  }

  function extractEndDate(right, start) {
    const r = String(right || '').trim();
    if (!r) return '';
    const full = extractOneDate(r);
    if (full) return full;
    if (!start) return '';
    const y = Number(start.slice(0, 4)), m0 = Number(start.slice(5, 7));
    const md = r.match(/^(0?[1-9]|1[0-2])[-./월\s]+(0?[1-9]|[12]\d|3[01])일?$/);
    if (md) return validYmd(y, Number(md[1]), Number(md[2]));
    const dd = r.match(/^(0?[1-9]|[12]\d|3[01])일?$/);
    if (dd) return validYmd(y, m0, Number(dd[1]));
    return '';
  }

  function parseDateList(raw) {
    const s = String(raw || '').trim();
    if (!s) return [];
    const timeMatch = s.match(/([01]?\d|2[0-3]):([0-5]\d)\s*[~-]\s*([01]?\d|2[0-3]):([0-5]\d)/);
    const hasTime = !!timeMatch;
    const startTime = hasTime ? `${pad(Number(timeMatch[1]))}:${timeMatch[2]}` : '';
    const endTime = hasTime ? `${pad(Number(timeMatch[3]))}:${timeMatch[4]}` : '';
    const stripped = hasTime ? s.replace(timeMatch[0], ' ') : s;
    const seen = new Set();
    const out = [];
    for (const seg of stripped.split(/[\n,;]+/)) {
      const idx = seg.indexOf('~') !== -1 ? seg.indexOf('~') : seg.indexOf('～');
      let start = '', end = '';
      if (idx !== -1) {
        start = extractOneDate(seg.slice(0, idx));
        if (start) {
          const cand = extractEndDate(seg.slice(idx + 1), start);
          if (cand && cand > start) end = cand;
        }
      } else {
        start = extractOneDate(seg);
      }
      if (!start) continue;
      const key = `${start}|${end}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const r = { date: start, end_date: end, all_day: !hasTime, start_time: startTime, end_time: endTime, minutes: 0, cal_event_id: 0 };
      if (hasTime) r.minutes = calcRoundMinutes(r);
      out.push(r);
    }
    out.sort((a, b) => a.date.localeCompare(b.date));
    return out.slice(0, 50);
  }

  function parseStatus(raw, fallback = 'done') {
    const s = String(raw || '').trim().toLowerCase();
    if (!s) return fallback;
    if (/완주|완료|클리어|엔딩|done|clear|^[o○✓✔]$/i.test(s)) return 'done';
    if (/중단|보류|폭파|드랍|취소|drop|cancel/i.test(s)) return 'dropped';
    if (/진행|^중$|playing|ongoing/i.test(s)) return 'playing';
    if (/예정|확정|대기|plan|upcoming/i.test(s)) return 'planned';
    return fallback;
  }

  function parsePromiseStatus(raw) {
    const s = String(raw || '').trim().toLowerCase();
    if (!s) return 'waiting';
    if (/청산|완료|완주|클리어|done|clear|^[o○✓✔]$/i.test(s)) return 'cleared';
    return 'waiting';
  }

  function parseRole(raw, isPromise = false) {
    const s = String(raw || '').trim().toLowerCase();
    if (!s) return isPromise ? 'undecided' : '';
    if ((s.includes('gm') || s.includes('kp')) && s.includes('pl')) return 'both';
    if (/둘\s*다|겸임|gm\+pl|both/i.test(s)) return 'both';
    if (/gm|kp|마스터|키퍼|진행/i.test(s)) return 'gm';
    if (/pl|pc|탐사자|플레이어/i.test(s)) return 'pl';
    return isPromise ? 'undecided' : '';
  }

  function parseCSVText(text) {
    const clean = String(text || '').replace(/^\uFEFF/, '');
    const firstLine = clean.split(/\r?\n/).find(l => l.trim() !== '') || '';
    const tabCount = (firstLine.match(/\t/g) || []).length;
    const commaCount = (firstLine.match(/,/g) || []).length;
    const delim = tabCount > commaCount ? '\t' : ',';

    const rows = [];
    let row = [], cell = '', inQuotes = false;
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i], next = clean[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') { cell += '"'; i++; }
        else if (ch === '"') inQuotes = false;
        else cell += ch;
      } else {
        if (ch === '"') inQuotes = true;
        else if (ch === delim) { row.push(cell); cell = ''; }
        else if (ch === '\r' && next === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; }
        else if (ch === '\n' || ch === '\r') { row.push(cell); rows.push(row); row = []; cell = ''; }
        else cell += ch;
      }
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(c => String(c).trim() !== ''));
  }

  async function readUploadedCSV(file) {
    const buf = await file.arrayBuffer();
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^\uFEFF/, '');
    } catch (e) {
      return new TextDecoder('euc-kr').decode(buf);
    }
  }

  function exportCSV(filename, headers, rows) {
    const esc = v => {
      const s = String(v == null ? '' : v);
      return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
    };
    const body = [headers, ...rows].map(r => r.map(esc).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF' + body], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  let cache = seed;
  let seedFresh = true;

  const DEFAULT_ENTRY_FILTER = {
    status: '', rule: '', title: '', year: '', sort: 'date_desc', q: '', custom: {}
  };
  const DEFAULT_PROMISE_FILTER = {
    status: '', rule: '', title: '', partner: '', role: '', note: '', link: '', sort: 'default', q: '', custom: {}
  };
  const entryFilter = { ...DEFAULT_ENTRY_FILTER, custom: {} };
  const promiseFilter = { ...DEFAULT_PROMISE_FILTER, custom: {} };
  const resetEntryFilters = () => Object.assign(entryFilter, { ...DEFAULT_ENTRY_FILTER, custom: {} });
  const resetPromiseFilters = () => Object.assign(promiseFilter, { ...DEFAULT_PROMISE_FILTER, custom: {} });

  function parseCustomCellValue(col, raw) {
    if (!col) return '';
    if (col.type === 'checkbox') {
      if (typeof raw === 'boolean') return raw;
      const s = String(raw || '').trim().toLowerCase();
      return /^(1|true|y|yes|o|○|✓|✔|예|완료|체크|함)$/i.test(s);
    }
    if (col.type === 'multi_chip') {
      const arr = Array.isArray(raw) ? raw : String(raw || '').split(/[,]+/);
      return [...new Set(arr.map(x => clampStr(x, 60)).filter(Boolean))].slice(0, 20);
    }
    const s = String(raw || '').trim();
    if (!s) return '';
    if (col.type === 'date') {
      const rs = parseDateList(s);
      if (rs.length) return formatRoundDate(rs[0], false);
      return '';
    }
    if (col.type === 'number') {
      const cleaned = s.replace(/,/g, '');
      const m = cleaned.match(/-?\d+(?:\.\d{1,4})?/);
      return m ? m[0].slice(0, 20) : '';
    }
    if (col.type === 'url') return cleanUrl(s);
    if (col.type === 'chip') return clampStr(s, 80);
    return clampStr(s, 2000);
  }

  function formatCustomValue(col, val) {
    if (val == null || val === '' || val === false) return '';
    if (!col) return String(val);
    if (col.type === 'checkbox') return val ? '예' : '';
    if (col.type === 'multi_chip') return Array.isArray(val) ? val.join(', ') : String(val);
    if (col.type === 'date') return dotDate(String(val));
    return String(val);
  }

  function distinctCustomTags(col, entries) {
    const set = new Set(Array.isArray(col.options) ? col.options : []);
    for (const e of (entries || [])) {
      const v = e.custom && e.custom[col.id];
      if (Array.isArray(v)) v.forEach(t => { if (t) set.add(t); });
      else if (typeof v === 'string' && v) set.add(v);
    }
    return [...set];
  }

  // scope: 'entries' → 세션 기록 표 열(columns) · 'promises' → 공수표 표 열(promise_columns)
  const colSettingKey = scope => scope === 'promises' ? 'promise_columns' : 'columns';
  const scopeColumns = (data, scope) => {
    const cols = data?.settings?.[colSettingKey(scope)];
    return Array.isArray(cols) ? cols : [];
  };
  // 서버 api.php 가 예전 버전이면 새 설정을 버리고 성공으로 답한다. 조용히 실패하지 않게 알린다.
  const OLD_API_MSG = '서버의 api.php가 예전 버전이라 저장되지 않았어요. 스킨 폴더의 api.php도 함께 올려 주세요.';
  async function saveBoardColumns(nextCols, toastMsg = '표 열 구성을 저장했어요.', scope = 'entries') {
    const res = await api('session-record_settings_save', { method: 'POST', json: { [colSettingKey(scope)]: nextCols } });
    if (!Array.isArray(res.data?.settings?.[colSettingKey(scope)])) throw new Error(OLD_API_MSG);
    await load(true);
    if (toastMsg) toast(toastMsg);
  }

  async function addOptionsToColumn(data, colId, newTags, scope = 'entries') {
    const tags = (newTags || []).map(x => String(x || '').trim()).filter(Boolean);
    if (!tags.length) return;
    const cols = scopeColumns(data, scope).map(c => ({ ...c, options: (c.options || []).slice() }));
    const col = cols.find(c => c.id === colId);
    if (!col || (col.type !== 'chip' && col.type !== 'multi_chip')) return;
    let changed = false;
    for (const t of tags) {
      if (!col.options.includes(t) && col.options.length < 60) {
        col.options.push(t);
        changed = true;
      }
    }
    if (changed) {
      await api('session-record_settings_save', { method: 'POST', json: { [colSettingKey(scope)]: cols } });
      data.settings[colSettingKey(scope)] = cols;
    }
  }

  // 단일 스마트칩 선택 팝오버: 이미 값이 있어도 다른 칩을 바로 눌러 바꿀 수 있고, 입력란은 검색 겸 새 칩 추가로 쓴다.
  function openTagPicker(anchor, { title, choices = [], currentVal = '', keyFn, chipCls = t => `tone-${ruleTone(t)}`, dataObj = null, onColorChange, onSelect, allowClear = true, maxLength = 50 }) {
    if (activePopover && activePopover.anchor === anchor) { closeActivePopover(); return; }
    closeActivePopover();
    const all = [...new Set([...(choices || []), ...(currentVal ? [currentVal] : [])].filter(Boolean))];
    const listHost = h('div', { class: 'sr-pop-list' });
    let openColorFor = null;
    let query = '';
    const pick = (v, isNew = false) => { closeActivePopover(); if (v !== currentVal) onSelect(v, isNew); };

    const drawList = () => {
      const q = query.trim().toLowerCase();
      const shown = q ? all.filter(t => t.toLowerCase().includes(q)) : all;
      // replaceChildren 은 배열을 펼치지 않으므로 평탄화하고 빈 값은 뺀다.
      listHost.replaceChildren(...[
        (allowClear && !q) ? h('button', {
          type: 'button', class: 'sr-pop-opt' + (!currentVal ? ' on' : ''),
          onclick: () => pick('', false)
        }, h('span', { class: 'dim' }, '선택 해제'), !currentVal ? icon(SVG.check, 'sr-pop-chk') : null) : null,
        shown.map(opt => {
          const cKey = keyFn(opt);
          const curC = getChipColor(cKey, dataObj);
          const row = h('div', { class: 'sr-pop-opt-row' },
            h('button', {
              type: 'button', class: 'sr-pop-opt' + (currentVal === opt ? ' on' : ''),
              onclick: () => pick(opt, false)
            }, smartChip(opt, chipCls(opt), { color: curC }), currentVal === opt ? icon(SVG.check, 'sr-pop-chk') : null),
            S.admin ? h('button', {
              type: 'button', class: 'sr-pop-clr' + (openColorFor === opt ? ' on' : ''),
              style: curC ? `background:${curC}` : null,
              title: `${opt} 칩 색상 변경`, 'aria-label': `${opt} 칩 색상 변경`,
              onclick: e => { e.stopPropagation(); openColorFor = openColorFor === opt ? null : opt; drawList(); }
            }) : null);
          if (S.admin && openColorFor === opt) {
            return h('div', { class: 'sr-pop-opt-block' },
              row,
              buildColorSwatchBar(curC, async hex => {
                try {
                  await saveChipColor(cKey, hex, dataObj);
                  drawList();
                  if (onColorChange) onColorChange();
                } catch (err) { toast(err.message, true); }
              }));
          }
          return row;
        }),
        (q && !all.some(t => t.toLowerCase() === q)) ? h('button', {
          type: 'button', class: 'sr-pop-opt', onclick: () => pick(query.trim(), true)
        }, h('span', { class: 'sr-pop-opt-main' }, h('span', { class: 'dim' }, '새 칩'), smartChip(query.trim(), chipCls(query.trim())))) : null,
        (!shown.length && !q) ? h('p', { class: 'dim sr-pop-empty' }, '아래에 새 칩을 입력해 추가하세요.') : null].flat().filter(Boolean));
    };
    drawList();

    const pop = h('div', { class: 'sr-popover sr-col-pop', role: 'dialog', 'aria-label': `${title} 선택` },
      h('div', { class: 'sr-pop-head' }, h('span', null, title)),
      listHost);

    const addIn = h('input', { class: 'sr-pop-in', type: 'text', maxlength: String(maxLength), placeholder: '검색 · 새 칩 입력 후 Enter…', 'aria-label': `${title} 검색 또는 새 칩 이름` });
    addIn.addEventListener('input', () => { query = addIn.value; drawList(); });
    pop.append(h('form', {
      class: 'sr-pop-form sr-pop-add',
      onsubmit: e => {
        e.preventDefault();
        const v = addIn.value.trim();
        if (!v) return;
        const hit = all.find(t => t.toLowerCase() === v.toLowerCase());
        pick(hit || v, !hit);
      }
    }, addIn));
    mountPopover(anchor, pop, { widthHint: 230 });
    focusSoon(addIn);
  }

  function openCustomChipPicker(anchor, col, allEntries, currentVal, onSelect, { dataObj = null, onColorChange } = {}) {
    openTagPicker(anchor, {
      title: col.name, choices: distinctCustomTags(col, allEntries), currentVal,
      keyFn: t => chipKeyCol(col.id, t), dataObj, onColorChange, onSelect
    });
  }

  const ruleChipCls = v => `sr-rule-chip tone-${ruleTone(v)}`;
  function openRulePicker(anchor, data, currentVal, onSelect, onColorChange) {
    openTagPicker(anchor, {
      title: L('룰'), choices: data.rules || [], currentVal, keyFn: chipKeyRule, chipCls: ruleChipCls,
      dataObj: data, onColorChange, onSelect, maxLength: 80
    });
  }

  // 표의 룰 셀: 클릭하면 룰 칩 목록이 열리고, 다른 룰을 바로 눌러 바꾼다.
  function ruleChipCell(rule, data, onSave, onColorChange) {
    const td = h('td', { class: 'sr-td-rule' });
    if (!S.admin) {
      td.append(rule ? smartChip(rule, ruleChipCls(rule), { color: getChipColor(chipKeyRule(rule), data) }) : h('span', { class: 'dim' }, '—'));
      return td;
    }
    const chip = smartChip(rule || '—', rule ? ruleChipCls(rule) : 'role-empty', {
      interactive: true, chevron: true, title: L('클릭해서 룰 변경'),
      color: rule ? getChipColor(chipKeyRule(rule), data) : undefined,
      onclick: () => openRulePicker(chip, data, rule, v => { onSave(v).catch(e => toast(e.message, true)); }, onColorChange)
    });
    td.append(chip);
    return td;
  }

  // 빠른 추가 줄 · 편집 팝업용 단일 칩 입력. .value 로 현재 값을 읽는다.
  function chipPickField({ value = '', emptyLabel = '선택', styleOf, open, inline = false }) {
    let cur = value || '';
    const host = h(inline ? 'span' : 'div', { class: inline ? '' : 'sr-chip-field' });
    const field = {
      node: host,
      get value() { return cur; },
      set value(v) { cur = v || ''; paint(); },
    };
    const paint = () => {
      const { cls, color } = styleOf(cur);
      const b = smartChip(cur || emptyLabel, cur ? cls : 'role-empty', {
        interactive: true, chevron: true, color: cur ? color : undefined,
        onclick: () => open(b, cur, (next, isNew) => { field.value = next; if (isNew && field.onNew) field.onNew(next); })
      });
      host.replaceChildren(b);
    };
    if (!inline) host.addEventListener('click', e => { if (e.target === host) host.querySelector('button')?.click(); });
    paint();
    return field;
  }

  function rulePickField(data, value, { emptyLabel = L('룰'), inline = false } = {}) {
    return chipPickField({
      value, emptyLabel, inline,
      styleOf: v => ({ cls: ruleChipCls(v), color: getChipColor(chipKeyRule(v), data) }),
      open: (b, cur, set) => openRulePicker(b, data, cur, set)
    });
  }

  function openMultiChipPicker(anchor, col, allEntries, currentArr, onCommit, { dataObj = null, onColorChange } = {}) {
    if (activePopover && activePopover.anchor === anchor) { closeActivePopover(); return; }
    closeActivePopover();

    const initial = Array.isArray(currentArr) ? currentArr : [];
    const selected = new Set(initial);
    const allTags = new Set(distinctCustomTags(col, allEntries));
    const addedNew = [];
    // 칩을 누를 때마다 켜고 끄며, 팝업을 닫으면(바깥 클릭 · Esc · 적용) 바뀐 내용을 저장한다. 취소만 버린다.
    let settled = false;
    const commit = () => {
      if (settled) return;
      settled = true;
      const next = [...selected];
      if (next.length !== initial.length || next.some((t, i) => t !== initial[i])) onCommit(next, addedNew.filter(t => selected.has(t)));
    };
    const listHost = h('div', { class: 'sr-pop-list' });
    let openColorFor = null;

    const drawOpts = () => {
      listHost.replaceChildren(
        ...[...allTags].map(tag => {
          const on = selected.has(tag);
          const cKey = chipKeyCol(col.id, tag);
          const curC = getChipColor(cKey, dataObj);
          const row = h('div', { class: 'sr-pop-opt-row' },
            h('button', {
              type: 'button', class: 'sr-pop-opt' + (on ? ' on' : ''),
              onclick: () => {
                if (selected.has(tag)) selected.delete(tag); else selected.add(tag);
                drawOpts();
              }
            }, smartChip(tag, `tone-${ruleTone(tag)}`, { color: curC }), on ? icon(SVG.check, 'sr-pop-chk') : null),
            S.admin ? h('button', {
              type: 'button', class: 'sr-pop-clr' + (openColorFor === tag ? ' on' : ''),
              style: curC ? `background:${curC}` : null,
              title: `${tag} 칩 색상 변경`, 'aria-label': `${tag} 칩 색상 변경`,
              onclick: e => { e.stopPropagation(); openColorFor = openColorFor === tag ? null : tag; drawOpts(); }
            }) : null);
          if (S.admin && openColorFor === tag) {
            return h('div', { class: 'sr-pop-opt-block' },
              row,
              buildColorSwatchBar(curC, async hex => {
                try {
                  await saveChipColor(cKey, hex, dataObj);
                  drawOpts();
                  if (onColorChange) onColorChange();
                } catch (err) { toast(err.message, true); }
              }));
          }
          return row;
        }));
      if (!allTags.size) listHost.append(h('p', { class: 'dim sr-pop-empty' }, '아래에 새 태그를 입력해 추가하세요.'));
    };
    drawOpts();

    const addIn = h('input', { class: 'sr-pop-in', type: 'text', maxlength: '50', placeholder: '새 태그 추가 후 Enter…', 'aria-label': '새 태그 입력' });
    const addTag = () => {
      const v = addIn.value.trim();
      if (!v) return;
      if (!allTags.has(v)) addedNew.push(v);
      allTags.add(v);
      selected.add(v);
      addIn.value = '';
      drawOpts();
    };
    addIn.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); addTag(); }
    });

    const pop = h('div', { class: 'sr-popover sr-col-pop', role: 'dialog', 'aria-label': `${col.name} 다중 선택` },
      h('div', { class: 'sr-pop-head' },
        h('span', null, col.name),
        selected.size ? h('button', { type: 'button', class: 'sr-pop-reset', onclick: () => { selected.clear(); drawOpts(); } }, '비우기') : null),
      listHost,
      h('div', { class: 'sr-pop-form sr-pop-add' },
        addIn,
        h('div', { class: 'sr-pop-acts' },
          h('button', { type: 'button', class: 'btn sm', onclick: () => { settled = true; closeActivePopover(); } }, '취소'),
          h('button', { type: 'button', class: 'btn sm solid', onclick: closeActivePopover }, '적용'))));

    mountPopover(anchor, pop, { widthHint: 230, onClose: commit });
    focusSoon(addIn);
  }

  let showEntryImport = false;
  let showPromiseImport = false;
  let showSettings = false;

  function syncWriteLabel() {
    const link = document.querySelector('#admin a[href="#/write"]');
    if (!link) return;
    link.dataset.srLabel ??= link.textContent;
    link.textContent = GENERAL ? '+ 기록' : link.dataset.srLabel;
  }

  function clearHeaderActions() {
    const box = document.getElementById('admin');
    if (!box) return;
    box.querySelectorAll('[data-sr-head-btn]').forEach(el => el.remove());
  }

  function syncHeaderActions({ canImport = false, importOpen = false, onToggleImport, canExport = false, onExport, canSettings = false, settingsOpen = false, onToggleSettings } = {}) {
    clearHeaderActions();
    syncWriteLabel();
    const box = document.getElementById('admin');
    if (!box) return;
    if (canImport && onToggleImport) {
      box.append(h('button', {
        type: 'button',
        class: 'btn' + (importOpen ? ' solid' : ''),
        'data-sr-head-btn': '1',
        'aria-pressed': String(!!importOpen),
        onclick: onToggleImport
      }, 'CSV 불러오기'));
    }
    if (canExport && onExport) {
      box.append(h('button', {
        type: 'button',
        class: 'btn',
        'data-sr-head-btn': '1',
        onclick: onExport
      }, 'CSV 내보내기'));
    }
    if (canSettings && onToggleSettings) {
      box.append(h('button', {
        type: 'button',
        class: 'btn' + (settingsOpen ? ' solid' : ''),
        'data-sr-head-btn': '1',
        'aria-pressed': String(!!settingsOpen),
        onclick: onToggleSettings
      }, '설정'));
    }
  }

  async function load(force = false) {
    if (!cache || (force && !seedFresh)) {
      cache = (await api('session-record_list')).data;
    }
    seedFresh = false;
    return cache;
  }

  function ruleDatalist(rules, listId) {
    return h('datalist', { id: listId }, rules.map(r => h('option', { value: r })));
  }

  function refreshRuleList(data, row, listId) {
    data.rules = [...new Set([...(data.entries || []), ...(data.promises || [])].map(e => e.rule).filter(Boolean))].sort();
    row.closest('.sr-table-wrap')?.querySelector('datalist')?.replaceWith(ruleDatalist(data.rules, listId));
  }

  function promiseSavePayload(p, overrides = {}) {
    const next = Object.assign({}, p, overrides);
    return {
      id: next.id || 0,
      title: next.title,
      rule: next.rule || '',
      partner: next.partner || '',
      role: next.role || 'undecided',
      promised_at: next.promised_at || '',
      scenario_url: next.scenario_url || '',
      note: next.note || '',
      status: next.status || 'waiting',
      ...(next.custom && typeof next.custom === 'object' ? { custom: next.custom } : {}),
    };
  }

  // ---------------------------------------------------------------- 상단 대시보드 · 탭 · 설정 패널
  const DASH_ITEMS = [
    ['total', 'kpi-total', L('전체 세션'), st => String(st.total_entries || 0)],
    ['done', 'kpi-done', L('완주'), st => String(st.done_count || 0)],
    ['time', 'kpi-time', L('누적 플레이'), st => (st.total_minutes ? formatDuration(st.total_minutes) : '0분')],
    ['promises', 'kpi-wait', L('대기 공수표'), st => String(st.waiting_promises || 0)],
  ];

  const DASH_STYLES = [
    { id: 'editorial', name: '에디토리얼', desc: '세리프 숫자와 얇은 구분선', sampleNum: '42', sampleUnit: '회', sampleLbl: L('전체 세션') },
    { id: 'swiss', name: '스위스 포스터', desc: '굵은 숫자와 반전 배경', sampleNum: '42', sampleUnit: '회', sampleLbl: L('전체 세션') },
    { id: 'specimen', name: '스펙시트', desc: '각진 숫자와 컬러 밑줄', sampleNum: '42', sampleUnit: '회', sampleLbl: L('전체 세션') },
    { id: 'marquee', name: '타이포 스트립', desc: '기울인 숫자와 사선 구분', sampleNum: '42', sampleUnit: '회', sampleLbl: L('전체 세션') },
    { id: 'arcade', name: '도트 레트로', desc: '픽셀 숫자와 하트 점수판', sampleNum: '42', sampleUnit: '회', sampleLbl: L('전체 세션') },
  ];

  function getDashStyle(settings) {
    const raw = String((settings && settings.dashboard_style) || 'editorial');
    return DASH_STYLES.some(s => s.id === raw) ? raw : 'editorial';
  }

  const DASH_PALETTES = [
    ['잉크', '#F7F3E9', '#343334', '#201E20', '#ED492C'],
    ['오락실', '#191831', '#E2DFFE', '#94F6D3', '#FF819F'],
    ['라일락', '#F1ECFF', '#574B78', '#5131A2', '#AB62CF'],
    ['녹차', '#E9F0DD', '#38553B', '#1B493E', '#A66826'],
    ['심해', '#0D2334', '#B3D6E6', '#F0FAFF', '#59CFDB']
  ];
  const DASH_COLOR_KEYS = { bg: '배경', label: '항목명', number: '숫자', accent: '포인트' };

  // 5×7 숫자. 외부 픽셀 폰트가 없어도 같은 자폭을 유지한다.
  const PIXEL_DIGITS = [
    [14,27,27,27,27,27,14], [4,12,28,12,12,12,31],
    [30,3,3,14,24,24,31], [30,3,3,14,3,3,30],
    [6,14,30,22,31,6,6], [31,24,24,30,3,3,30],
    [14,24,24,30,27,27,14], [31,3,6,6,12,12,12],
    [14,27,27,14,27,27,14], [14,27,27,15,3,3,14]
  ];
  function pixelNumber(value) {
    const node = h('span', { class: 'sr-pixels' }, h('span', null, value));
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    const path = document.createElementNS(ns, 'path');
    const width = value.length * 6 - 1;
    svg.setAttribute('viewBox', '0 0 ' + width + ' 7');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.width = width / 7 + 'em';
    let d = '';
    [...value].forEach((digit, i) => PIXEL_DIGITS[Number(digit)].forEach((row, y) => {
      for (let x = 0; x < 5; x++) if (row & (16 >> x)) d += 'M' + (i * 6 + x) + ' ' + y + 'h1v1h-1z';
    }));
    path.setAttribute('d', d);
    svg.append(path);
    node.append(svg);
    return node;
  }

  function renderKpiValueNodes(rawStr, style) {
    const groups = String(rawStr || '0').match(/\d+(?:[.,]\d+)*[^\d]*/g);
    if (!groups) return [String(rawStr)];
    return groups.map(group => {
      const [, number, unit] = group.match(/^(\d+(?:[.,]\d+)*)(.*)$/);
      return h('span', { class: 'sr-kpi-group' },
        style === 'arcade' && /^\d+$/.test(number) ? pixelNumber(number) : h('span', { class: 'sr-kpi-num' }, number),
        unit.trim() ? h('em', { class: 'sr-kpi-unit' }, unit.trim()) : null);
    });
  }

  function getDashPrefs(settings) {
    const raw = (settings && settings.dashboard) || {};
    return {
      total: raw.total !== false,
      done: raw.done !== false,
      time: raw.time !== false,
      promises: raw.promises !== false,
    };
  }

  const WIDGET_OPS = [
    ['eq', '같음 (=)'],
    ['neq', '다름 (≠)'],
    ['has', '포함'],
    ['empty', '비어있음'],
    ['not_empty', '값 있음'],
  ];

  function getWidgetFieldOptions(cols = []) {
    return [
      { id: 'status', name: '상태', type: 'status' },
      { id: 'rule', name: L('룰'), type: 'rule' },
      { id: 'title', name: L('시나리오 제목'), type: 'text' },
      { id: 'year', name: '연도', type: 'text' },
      ...(GENERAL ? [] : [{ id: 'role', name: '내 역할 (레거시)', type: 'role' }]),
      ...(cols || []).filter(c => c && c.id && c.name).map(c => ({ id: `c:${c.id}`, name: c.name, type: c.type || 'text', col: c })),
    ];
  }

  function readWidgetFieldVal(entry, fieldId) {
    if (!entry) return '';
    if (fieldId === 'status') return entry.status || '';
    if (fieldId === 'rule') return entry.rule || '';
    if (fieldId === 'year') return (entry.last_date || entry.created_at || '').slice(0, 4);
    const masked = !!entry.spoiler && !S.admin;
    if (fieldId === 'title') return masked ? '' : (entry.display_title || entry.title || '');
    if (fieldId === 'role') return entry.role || '';
    if (fieldId.startsWith('c:')) {
      const cid = fieldId.slice(2);
      return (entry.custom && entry.custom[cid] !== undefined) ? entry.custom[cid] : '';
    }
    return '';
  }

  function evalWidgetCond(entry, cond) {
    if (!cond || !cond.field) return true;
    const raw = readWidgetFieldVal(entry, cond.field);
    const op = cond.op || 'eq';
    const isEmpty = raw == null || raw === '' || raw === false || (Array.isArray(raw) && !raw.length);
    if (op === 'empty') return isEmpty;
    if (op === 'not_empty') return !isEmpty;

    const target = String(cond.value ?? '').trim().toLowerCase();
    const matchOne = v => {
      if (typeof v === 'boolean') return (target === '예' || target === 'true' || target === '1') === v;
      return String(v ?? '').trim().toLowerCase() === target;
    };
    const matchHas = v => String(v ?? '').toLowerCase().includes(target);

    if (op === 'eq') return Array.isArray(raw) ? raw.some(matchOne) : matchOne(raw);
    if (op === 'neq') return Array.isArray(raw) ? !raw.some(matchOne) : !matchOne(raw);
    if (op === 'has') return Array.isArray(raw) ? raw.some(matchHas) : matchHas(raw);
    return true;
  }

  function evalDashboardWidget(widget, entries) {
    const conds = Array.isArray(widget?.conditions) ? widget.conditions : [];
    const matched = (entries || []).filter(e => conds.every(c => evalWidgetCond(e, c)));
    if (widget?.metric === 'duration') {
      const mins = matched.reduce((acc, e) => acc + (Number(e.total_minutes) || 0), 0);
      return mins ? formatDuration(mins) : '0분';
    }
    return `${matched.length}회`;
  }

  // ---------------------------------------------------------------- 영수증 (룰별 열 값 SUM / COUNT / 분포 조회)
  const RECEIPT_OPS = [
    ['sum', 'SUM · 합계'],
    ['count', 'COUNT · 건수'],
    ['count_by', '값별 COUNT'],
  ];
  const RECEIPT_SUMMARY_OPTS = [
    ['total', L('전체 세션')],
    ['done', L('완주')],
    ['time', L('누적 플레이')],
    ['promises', L('대기 공수표')],
    ['rounds', '총 회차'],
    ['playing', '진행 중'],
  ];

  function widgetConflictsWithRule(widget, rule) {
    if (!widget || !rule || !String(rule).trim()) return false;
    const ruleLower = String(rule).trim().toLowerCase();
    const conds = Array.isArray(widget.conditions) ? widget.conditions : [];
    for (const c of conds) {
      if (!c || c.field !== 'rule') continue;
      const op = c.op || 'eq';
      const valLower = String(c.value ?? '').trim().toLowerCase();
      if (op === 'eq' && valLower && valLower !== ruleLower) return true;
      if (op === 'neq' && valLower && valLower === ruleLower) return true;
      if (op === 'has' && valLower && !ruleLower.includes(valLower)) return true;
      if (op === 'empty') return true;
    }
    return false;
  }

  function getDashboardSyncedSummaryKeys(settings, { rule = '', scope = 'rule' } = {}) {
    const prefs = getDashPrefs(settings);
    const out = [];
    for (const k of ['total', 'done', 'time', 'promises']) {
      if (prefs[k]) out.push(k);
    }
    const widgets = Array.isArray(settings?.widgets) ? settings.widgets : [];
    for (const w of widgets) {
      if (!w || !w.id || !w.label) continue;
      if (scope === 'rule' && rule && widgetConflictsWithRule(w, rule)) continue;
      out.push(`w:${w.id}`);
      if (out.length >= 24) break;
    }
    return out;
  }

  function getReceiptSummaryOptions(settings) {
    const opts = RECEIPT_SUMMARY_OPTS.slice();
    const widgets = Array.isArray(settings?.widgets) ? settings.widgets : [];
    for (const w of widgets) {
      if (w && w.id && w.label) opts.push([`w:${w.id}`, w.label]);
    }
    return opts;
  }
  const RECEIPT_OP_BADGE = { sum: 'SUM', count: 'CNT', count_by: '분포' };
  const RECEIPT_MAX_PNG_ENTRIES = 100;

  function makeReceiptItemId() {
    return 'r_' + Math.random().toString(36).slice(2, 8);
  }

  function getReceiptFieldOptions(cols = []) {
    return [
      { id: 'total_minutes', name: '진행 시간', type: 'duration' },
      { id: 'rounds', name: '진행 회차 수', type: 'rounds' },
      { id: 'status', name: '상태', type: 'status' },
      { id: 'rule', name: L('룰'), type: 'rule' },
      { id: 'year', name: '연도', type: 'year' },
      ...(cols || []).filter(c => c && c.id && c.name).map(c => ({
        id: `c:${c.id}`,
        name: c.name,
        type: c.type || 'text',
        col: c,
      })),
    ];
  }

  function defaultReceiptOpForField(fieldDef) {
    const t = fieldDef?.type || 'text';
    if (t === 'number' || t === 'duration' || t === 'rounds') return 'sum';
    if (t === 'chip' || t === 'multi_chip' || t === 'status' || t === 'rule' || t === 'year') return 'count_by';
    return 'count';
  }

  function readReceiptRawValue(entry, fieldId) {
    if (!entry) return '';
    if (fieldId === 'total_minutes') return Number(entry.total_minutes) || 0;
    if (fieldId === 'rounds') return Array.isArray(entry.dates) ? entry.dates.length : 0;
    if (fieldId === 'status') return entry.status || '';
    if (fieldId === 'rule') return entry.rule || '';
    if (fieldId === 'year') return (entry.last_date || entry.created_at || '').slice(0, 4);
    if (String(fieldId || '').startsWith('c:')) {
      const cid = fieldId.slice(2);
      return (entry.custom && entry.custom[cid] !== undefined) ? entry.custom[cid] : '';
    }
    return '';
  }

  function parseReceiptNumbers(val, fieldType) {
    if (fieldType === 'duration' || fieldType === 'rounds') {
      const n = Number(val);
      return Number.isFinite(n) && n > 0 ? [n] : [];
    }
    if (fieldType === 'checkbox') {
      return val ? [1] : [];
    }
    if (val == null || val === '' || val === false) return [];
    if (fieldType === 'number') {
      const n = Number(String(val).replace(/,/g, '').trim());
      return Number.isFinite(n) ? [n] : [];
    }
    const items = Array.isArray(val) ? val : [val];
    const out = [];
    for (const part of items) {
      const s = String(part ?? '').replace(/,/g, '');
      const m = s.match(/[-+]?\d+(?:\.\d+)?/);
      if (!m) continue;
      const n = Number(m[0]);
      if (Number.isFinite(n)) out.push(n);
    }
    return out;
  }

  function formatReceiptNumber(num) {
    const rounded = Math.round((Number(num) || 0) * 10000) / 10000;
    return rounded.toLocaleString('ko-KR', { maximumFractionDigits: 4 });
  }

  function getActiveReceiptConditions(item) {
    const conds = Array.isArray(item?.conditions) ? item.conditions : [];
    return conds.filter(c => c && c.field && (['empty', 'not_empty'].includes(c.op) || String(c.value ?? '').trim() !== ''));
  }

  function evalReceiptCond(entry, cond) {
    if (!cond || !cond.field) return true;
    const raw = readReceiptRawValue(entry, cond.field);
    const op = cond.op || 'eq';
    const isEmpty = (cond.field === 'total_minutes' || cond.field === 'rounds')
      ? (Number(raw) || 0) <= 0
      : (raw == null || raw === '' || raw === false || (Array.isArray(raw) && !raw.length));
    if (op === 'empty') return isEmpty;
    if (op === 'not_empty') return !isEmpty;

    const target = String(cond.value ?? '').trim().toLowerCase();
    if (!target) return true;

    if (typeof raw === 'boolean') {
      const truthy = ['예', '체크', '체크됨', 'true', '1', 'o'].includes(target);
      const falsy = ['아니오', '미체크', 'false', '0', 'x'].includes(target);
      if (!truthy && !falsy) return op === 'neq';
      const expected = truthy ? true : false;
      return op === 'neq' ? (raw !== expected) : (raw === expected);
    }

    const candidates = (cond.field === 'status')
      ? [String(raw || ''), String(STATUS_LABEL[raw] || '')].filter(Boolean)
      : (Array.isArray(raw) ? raw.map(v => String(v ?? '')) : [String(raw ?? '')]);

    const matchEq = v => v.trim().toLowerCase() === target;
    const matchHas = v => v.toLowerCase().includes(target);

    if (op === 'eq') return candidates.some(matchEq);
    if (op === 'neq') return !candidates.some(matchEq);
    if (op === 'has') return candidates.some(matchHas);
    return true;
  }

  function formatReceiptCondSummary(conds, fieldMap) {
    if (!Array.isArray(conds) || !conds.length) return '';
    return conds.map(c => {
      const fd = fieldMap.get(c.field);
      const name = fd ? fd.name : c.field;
      const v = String(c.value ?? '').trim();
      if (c.op === 'empty') return `${name} 비어있음`;
      if (c.op === 'not_empty') return `${name} 값 있음`;
      if (c.op === 'neq') return `${name}≠${v}`;
      if (c.op === 'has') return `${name}∋${v}`;
      return `${name}=${v}`;
    }).join(' · ');
  }

  function parseReceiptOffset(raw) {
    if (raw == null || raw === '') return 0;
    const n = Number(String(raw).replace(/,/g, '').trim());
    if (!Number.isFinite(n)) return 0;
    const rounded = Math.round(n * 10000) / 10000;
    return rounded === 0 ? 0 : rounded;
  }

  function getActiveReceiptAdjustments(item) {
    const raw = Array.isArray(item?.adjustments) ? item.adjustments : [];
    const out = [];
    for (const a of raw) {
      if (!a) continue;
      const key = String(a.key ?? '').trim();
      const delta = Math.trunc(Number(a.delta) || 0);
      if (!key || delta === 0) continue;
      out.push({ key, delta });
    }
    return out;
  }

  function formatSignedDelta(num, isDuration = false) {
    const abs = Math.abs(num);
    const valStr = isDuration ? formatDuration(abs) : formatReceiptNumber(abs);
    return num > 0 ? `+ ${valStr}` : `- ${valStr}`;
  }

  function evalReceiptItem(item, matchedEntries, fieldMap) {
    const entries = Array.isArray(matchedEntries) ? matchedEntries : [];
    const activeConds = getActiveReceiptConditions(item);
    const scoped = activeConds.length
      ? entries.filter(e => activeConds.every(c => evalReceiptCond(e, c)))
      : entries;
    const condSummary = formatReceiptCondSummary(activeConds, fieldMap);
    const fieldDef = fieldMap.get(item.field) || { id: item.field, name: '(삭제된 열)', type: 'text', missing: true };
    const op = ['sum', 'count', 'count_by'].includes(item.op) ? item.op : 'count';
    const label = String(item.label || '').trim() || fieldDef.name;
    const unit = String(item.unit || '').trim();
    const t = fieldDef.type || 'text';
    const offset = parseReceiptOffset(item.offset);

    if (op === 'sum') {
      let baseSum = 0;
      let numericCount = 0;
      for (const e of scoped) {
        const nums = parseReceiptNumbers(readReceiptRawValue(e, item.field), t);
        if (nums.length) {
          numericCount++;
          for (const n of nums) baseSum += n;
        }
      }
      const finalSum = (t === 'duration' || t === 'rounds') ? Math.max(0, baseSum + offset) : (baseSum + offset);
      let display = '';
      if (t === 'duration') {
        display = unit ? `${formatReceiptNumber(finalSum)}${unit}` : (finalSum > 0 ? formatDuration(finalSum) : '0분');
      } else if (t === 'rounds') {
        display = `${formatReceiptNumber(finalSum)}${unit || '회'}`;
      } else {
        display = `${formatReceiptNumber(finalSum)}${unit}`;
      }
      const adjNote = offset !== 0
        ? (t === 'duration'
            ? `표 ${baseSum > 0 ? formatDuration(baseSum) : '0분'} ${formatSignedDelta(offset, true)}`
            : `표 ${formatReceiptNumber(baseSum)} ${formatSignedDelta(offset, false)}`)
        : '';
      return {
        id: item.id,
        field: item.field,
        fieldDef,
        op,
        label,
        unit,
        display,
        sum: finalSum,
        baseSum,
        offset,
        adjNote,
        numericCount,
        total: entries.length,
        scopedTotal: scoped.length,
        condSummary,
        sub: [condSummary, adjNote].filter(Boolean).join(' · '),
        dist: [],
      };
    }

    if (op === 'count') {
      let baseCount = 0;
      for (const e of scoped) {
        const v = readReceiptRawValue(e, item.field);
        if (t === 'duration' || t === 'rounds') {
          if (Number(v) > 0) baseCount++;
        } else if (t === 'checkbox') {
          if (Boolean(v) === true) baseCount++;
        } else if (t === 'multi_chip') {
          if (Array.isArray(v) && v.length > 0) baseCount++;
        } else {
          if (v != null && String(v).trim() !== '') baseCount++;
        }
      }
      const intOffset = Math.trunc(offset);
      const finalCount = Math.max(0, baseCount + intOffset);
      const adjNote = intOffset !== 0 ? `표 ${baseCount} ${formatSignedDelta(intOffset, false)}` : '';
      return {
        id: item.id,
        field: item.field,
        fieldDef,
        op,
        label,
        unit,
        display: `${finalCount.toLocaleString('ko-KR')}${unit || '건'}`,
        count: finalCount,
        baseCount,
        offset: intOffset,
        adjNote,
        total: entries.length,
        scopedTotal: scoped.length,
        condSummary,
        sub: [condSummary, adjNote].filter(Boolean).join(' · '),
        dist: [],
      };
    }

    // count_by: 값별 COUNT 분포 (이름 자연 오름차순 정렬)
    const map = new Map();
    let nonEmptyEntries = 0;
    const bump = key => {
      const k = String(key ?? '').trim();
      if (!k) return false;
      map.set(k, (map.get(k) || 0) + 1);
      return true;
    };

    for (const e of scoped) {
      const v = readReceiptRawValue(e, item.field);
      if (t === 'checkbox') {
        bump(v ? '체크됨' : '미체크');
        nonEmptyEntries++;
      } else if (t === 'multi_chip') {
        if (Array.isArray(v) && v.length) {
          let hit = false;
          for (const tag of v) { if (bump(tag)) hit = true; }
          if (hit) nonEmptyEntries++;
        }
      } else if (t === 'status') {
        if (bump(STATUS_LABEL[v] || v)) nonEmptyEntries++;
      } else if (t === 'year') {
        if (bump(v ? `${v}년` : '')) nonEmptyEntries++;
      } else if (t === 'date') {
        if (bump(v ? dotDate(String(v)) : '')) nonEmptyEntries++;
      } else if (t === 'duration') {
        if (Number(v) > 0 && bump(formatDuration(Number(v)))) nonEmptyEntries++;
      } else if (t === 'rounds') {
        if (Number(v) > 0 && bump(`${Number(v)}회`)) nonEmptyEntries++;
      } else {
        if (bump(v)) nonEmptyEntries++;
      }
    }

    const activeAdjs = getActiveReceiptAdjustments(item);
    let netDelta = 0;
    const mergedAdj = new Map();
    for (const a of activeAdjs) {
      const next = Math.max(0, (map.get(a.key) || 0) + a.delta);
      if (next > 0) map.set(a.key, next);
      else map.delete(a.key);
      netDelta += a.delta;
      mergedAdj.set(a.key, (mergedAdj.get(a.key) || 0) + a.delta);
    }

    let totalCount = 0;
    for (const cnt of map.values()) totalCount += cnt;

    const denomBase = Math.max(0, scoped.length + netDelta);
    const denom = denomBase || 1;
    const dist = [...map.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], 'ko', { numeric: true, sensitivity: 'base' }))
      .map(([key, count]) => ({
        key,
        count,
        pct: denomBase ? Math.round((count / denom) * 100) : 0,
      }));

    const adjParts = [...mergedAdj.entries()]
      .filter(([, d]) => d !== 0)
      .map(([k, d]) => `${k} ${d > 0 ? '+' : ''}${d}`);
    const adjNote = adjParts.length ? `직접 가산 ${adjParts.join(', ')}` : '';

    return {
      id: item.id,
      field: item.field,
      fieldDef,
      op,
      label,
      unit,
      display: `${totalCount.toLocaleString('ko-KR')}${unit || '건'}`,
      nonEmptyEntries,
      totalCount,
      adjNote,
      total: entries.length,
      scopedTotal: scoped.length,
      condSummary,
      sub: [condSummary, adjNote].filter(Boolean).join(' · '),
      dist,
    };
  }

  function buildDefaultReceiptItems(cols = []) {
    const out = [];
    const safeCols = (cols || []).filter(c => c && c.id && c.name);
    for (const c of safeCols) {
      if (c.type === 'number') {
        out.push({ id: makeReceiptItemId(), field: `c:${c.id}`, op: 'sum', label: '', unit: '' });
      }
    }
    let chipAdded = 0;
    for (const c of safeCols) {
      if ((c.type === 'chip' || c.type === 'multi_chip') && chipAdded < 3) {
        out.push({ id: makeReceiptItemId(), field: `c:${c.id}`, op: 'count_by', label: '', unit: '' });
        chipAdded++;
      }
    }
    let chkAdded = 0;
    for (const c of safeCols) {
      if (c.type === 'checkbox' && chkAdded < 2) {
        out.push({ id: makeReceiptItemId(), field: `c:${c.id}`, op: 'count', label: '', unit: '' });
        chkAdded++;
      }
    }
    if (!out.length) {
      out.push(
        { id: makeReceiptItemId(), field: 'total_minutes', op: 'sum', label: '', unit: '' },
        { id: makeReceiptItemId(), field: 'rounds', op: 'sum', label: '', unit: '' },
        { id: makeReceiptItemId(), field: 'status', op: 'count_by', label: '', unit: '' },
      );
    }
    return out;
  }

  function buildDefaultInfoFields(items = []) {
    const out = [];
    const seen = new Set();
    for (const it of (items || [])) {
      if (!it || !it.field || it.field === '__manual__' || seen.has(it.field)) continue;
      seen.add(it.field);
      out.push(it.field);
      if (out.length >= 2) break;
    }
    return out;
  }

  function formatEntryReceiptLineValues(entry, selectedFields, items, fieldMap) {
    const fields = Array.isArray(selectedFields) ? selectedFields : buildDefaultInfoFields(items);
    if (!fields.length) return '';
    const unitByField = new Map();
    for (const it of (items || [])) {
      if (!it || !it.field) continue;
      const u = String(it.unit || '').trim();
      if (u && !unitByField.has(it.field)) unitByField.set(it.field, u);
    }
    const parts = [];
    const seen = new Set();
    for (const fid of fields) {
      if (!fid || fid === '__manual__' || seen.has(fid)) continue;
      seen.add(fid);
      const fd = fieldMap.get(fid);
      if (!fd) continue;
      const unit = unitByField.get(fid) || '';
      const raw = readReceiptRawValue(entry, fid);
      let text = '';
      if (fd.type === 'duration') text = Number(raw) > 0 ? formatDuration(Number(raw)) : '';
      else if (fd.type === 'rounds') text = Number(raw) > 0 ? `${Number(raw)}회` : '';
      else if (fd.type === 'status') text = STATUS_LABEL[raw] || raw || '';
      else if (fd.type === 'year') text = raw ? `${raw}년` : '';
      else if (fd.type === 'checkbox') text = raw ? fd.name : '';
      else if (fd.type === 'multi_chip') text = Array.isArray(raw) ? raw.filter(Boolean).join(', ') : '';
      else if (fd.type === 'date') text = raw ? dotDate(String(raw)) : '';
      else if (fd.type === 'number') {
        if (raw != null && raw !== '') {
          const numStr = formatReceiptNumber(Number(String(raw).replace(/,/g, '')));
          text = unit ? `${numStr}${unit}` : `${fd.name} ${numStr}`;
        }
      } else {
        text = String(raw ?? '').trim();
      }
      if (text) parts.push(text);
    }
    return parts.join(' · ');
  }

  function makeReceiptBarcodeBars(seedStr) {
    let hash = 2166136261;
    const s = String(seedStr || 'SESSION-RECEIPT');
    for (let i = 0; i < s.length; i++) {
      hash ^= s.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const bars = [];
    let x = 0;
    const total = 44;
    for (let i = 0; i < total; i++) {
      hash = Math.imul(hash ^ (i * 131 + 17), 1664525) + 1013904223;
      const v = Math.abs(hash >>> 0);
      const w = (i === 0 || i === 1 || i === total - 1 || i === total - 2) ? 2 : (1 + (v % 3));
      const gap = (i === 0 || i === total - 2) ? 1 : (1 + ((v >>> 3) % 2));
      bars.push({ x, w });
      x += w + gap;
    }
    return { bars, width: x };
  }

  function createReceiptBarcodeSvg(seedStr) {
    const { bars, width } = makeReceiptBarcodeBars(seedStr);
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${width} 38`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    for (const b of bars) {
      const rect = document.createElementNS(ns, 'rect');
      rect.setAttribute('x', String(b.x));
      rect.setAttribute('y', '0');
      rect.setAttribute('width', String(b.w));
      rect.setAttribute('height', '38');
      rect.setAttribute('fill', 'currentColor');
      svg.appendChild(rect);
    }
    return svg;
  }

  function normalizeReceiptRange(dateFrom, dateTo) {
    const isYmd = v => /^\d{4}-\d{2}-\d{2}$/.test(v);
    let from = String(dateFrom || '').trim();
    let to = String(dateTo || '').trim();
    if (!isYmd(from)) from = '';
    if (!isYmd(to)) to = '';
    if (from && to && from > to) {
      const tmp = from;
      from = to;
      to = tmp;
    }
    return { from, to };
  }

  function entryMatchesReceiptPeriod(entry, dateFrom, dateTo) {
    const { from, to } = normalizeReceiptRange(dateFrom, dateTo);
    if (!from && !to) return true;
    const overlaps = (start, end) => {
      const s = String(start || '').slice(0, 10);
      const e = String(end || s || '').slice(0, 10);
      if (!s) return false;
      if (from && e < from) return false;
      if (to && s > to) return false;
      return true;
    };
    const rounds = Array.isArray(entry?.dates) ? entry.dates.filter(r => r && r.date) : [];
    if (rounds.length) {
      return rounds.some(r => overlaps(r.date, r.end_date || r.date));
    }
    const fallbackStart = entry?.first_date || entry?.last_date || entry?.created_at || '';
    const fallbackEnd = entry?.last_date || entry?.first_date || entry?.created_at || '';
    return overlaps(fallbackStart, fallbackEnd);
  }

  function lastDayOfMonth(year, month) {
    return new Date(year, month, 0).getDate();
  }

  function formatReceiptPeriodLabel(dateFrom, dateTo) {
    const { from, to } = normalizeReceiptRange(dateFrom, dateTo);
    if (!from && !to) return '전체 기간';
    if (from && to) {
      const fy = from.slice(0, 4), fm = from.slice(5, 7), fd = from.slice(8, 10);
      const ty = to.slice(0, 4), tm = to.slice(5, 7), td = to.slice(8, 10);
      if (fy === ty && fm === '01' && fd === '01' && tm === '12' && td === '31') {
        return `${fy}년 전체`;
      }
      if (fy === ty && fm === tm && fd === '01' && Number(td) === lastDayOfMonth(Number(fy), Number(fm))) {
        return `${fy}년 ${Number(fm)}월`;
      }
      return `${dotDate(from)} ~ ${dotDate(to)}`;
    }
    return from ? `${dotDate(from)} ~` : `~ ${dotDate(to)}`;
  }

  function getReceiptEntrySchedule(entry) {
    const rounds = Array.isArray(entry?.dates) ? entry.dates.filter(d => d && d.date) : [];
    const sortedRounds = rounds.slice().sort((a, b) => {
      const da = String(a.date || '').slice(0, 10);
      const db = String(b.date || '').slice(0, 10);
      if (da !== db) return da.localeCompare(db);
      const ta = a.all_day ? '' : String(a.start_time || '');
      const tb = b.all_day ? '' : String(b.start_time || '');
      return ta.localeCompare(tb);
    });
    let rawStart = String(entry?.first_date || '').slice(0, 10);
    let rawEnd = String(entry?.last_date || '').slice(0, 10);
    if (sortedRounds.length) {
      const starts = sortedRounds.map(d => String(d.date || '').slice(0, 10)).filter(Boolean).sort();
      const ends = sortedRounds.map(d => String(d.end_date || d.date || '').slice(0, 10)).filter(Boolean).sort();
      if (!rawStart && starts.length) rawStart = starts[0];
      if (!rawEnd && ends.length) rawEnd = ends[ends.length - 1];
    }
    if (!rawStart && rawEnd) rawStart = rawEnd;
    if (!rawEnd && rawStart) rawEnd = rawStart;
    const firstRound = sortedRounds.find(d => String(d.date || '').slice(0, 10) === rawStart) || sortedRounds[0];
    const startTime = (firstRound && !firstRound.all_day) ? String(firstRound.start_time || '') : '';
    return { rawStart, rawEnd, startTime };
  }

  function buildReceiptModel({ data, rule, dateFrom = '', dateTo = '', title, items, showEntries, entryInfoFields = null, summaryFields = null, summaryScope = 'rule' }) {
    const cols = scopeColumns(data, 'entries');
    const fieldOpts = getReceiptFieldOptions(cols);
    const fieldMap = new Map(fieldOpts.map(f => [f.id, f]));
    const allEntries = Array.isArray(data?.entries) ? data.entries : [];
    const { from: normFrom, to: normTo } = normalizeReceiptRange(dateFrom, dateTo);
    const normSummaryScope = summaryScope === 'all' ? 'all' : 'rule';
    const periodMatched = allEntries.filter(e => entryMatchesReceiptPeriod(e, normFrom, normTo));
    const matched = rule ? periodMatched.filter(e => e.rule === rule) : periodMatched.slice();
    const schedCache = new Map(matched.map(e => [e, getReceiptEntrySchedule(e)]));
    matched.sort((a, b) => {
      const sa = schedCache.get(a);
      const sb = schedCache.get(b);
      const hasA = !!sa.rawStart;
      const hasB = !!sb.rawStart;
      if (hasA !== hasB) return hasA ? -1 : 1;
      if (sa.rawStart !== sb.rawStart) return sa.rawStart.localeCompare(sb.rawStart);
      if (sa.startTime !== sb.startTime) return sa.startTime.localeCompare(sb.startTime);
      if (sa.rawEnd !== sb.rawEnd) return sa.rawEnd.localeCompare(sb.rawEnd);
      return (Number(a.id) || 0) - (Number(b.id) || 0);
    });

    const results = (items || [])
      .filter(it => it && it.field && it.field !== '__manual__')
      .map(it => evalReceiptItem(it, matched, fieldMap));
    const effectiveInfoFields = Array.isArray(entryInfoFields) ? entryInfoFields.slice() : buildDefaultInfoFields(items);
    const totalMinutes = matched.reduce((acc, e) => acc + (Number(e.total_minutes) || 0), 0);
    const totalRounds = matched.reduce((acc, e) => acc + (Array.isArray(e.dates) ? e.dates.length : 0), 0);
    const doneCount = matched.filter(e => e.status === 'done').length;
    const playingCount = matched.filter(e => e.status === 'playing').length;
    const totalTimeText = totalMinutes > 0 ? formatDuration(totalMinutes) : '0분';

    const sumEntries = normSummaryScope === 'all' ? periodMatched : matched;
    const sumTotalMinutes = sumEntries.reduce((acc, e) => acc + (Number(e.total_minutes) || 0), 0);
    const sumTotalRounds = sumEntries.reduce((acc, e) => acc + (Array.isArray(e.dates) ? e.dates.length : 0), 0);
    const sumDoneCount = sumEntries.filter(e => e.status === 'done').length;
    const sumPlayingCount = sumEntries.filter(e => e.status === 'playing').length;
    const sumWaitingPromises = (Array.isArray(data?.promises) ? data.promises : [])
      .filter(p => p && p.status === 'waiting' && (normSummaryScope === 'all' || !rule || p.rule === rule)).length;
    const sumTotalTimeText = sumTotalMinutes > 0 ? formatDuration(sumTotalMinutes) : '0분';
    const summaryMap = {
      total: [L('전체 세션'), `${sumEntries.length}건`],
      done: [L('완주'), `${sumDoneCount}건`],
      time: [L('누적 플레이'), sumTotalTimeText],
      promises: [L('대기 공수표'), `${sumWaitingPromises}건`],
      rounds: ['총 회차', `${sumTotalRounds}회`],
      playing: ['진행 중', `${sumPlayingCount}건`],
    };
    const widgetsById = new Map(
      (Array.isArray(data?.settings?.widgets) ? data.settings.widgets : [])
        .filter(w => w && w.id && w.label)
        .map(w => [String(w.id), w])
    );
    const isSynced = summaryFields == null;
    const rawKeys = Array.isArray(summaryFields)
      ? summaryFields
      : getDashboardSyncedSummaryKeys(data?.settings, { rule, scope: normSummaryScope });
    const summaryItems = [];
    const effectiveSummaryKeys = [];
    const seenSum = new Set();
    for (const k of rawKeys) {
      if (typeof k !== 'string' || seenSum.has(k)) continue;
      if (Object.prototype.hasOwnProperty.call(summaryMap, k)) {
        seenSum.add(k);
        effectiveSummaryKeys.push(k);
        summaryItems.push({ key: k, label: summaryMap[k][0], value: summaryMap[k][1] });
      } else if (k.startsWith('w:')) {
        const w = widgetsById.get(k.slice(2));
        if (!w) continue;
        seenSum.add(k);
        effectiveSummaryKeys.push(k);
        summaryItems.push({ key: k, label: w.label, value: evalDashboardWidget(w, sumEntries) });
      }
    }
    const summaryScopeNote = (normSummaryScope === 'all' && !!rule) ? L('전체 룰 기준') : '';
    const now = new Date();
    const issuedAt = `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const ymd = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
    const boardLabel = (document.querySelector('.head h1, header h1, h1')?.textContent || '').trim() || BOARD || L('SESSION RECORD');
    const receiptNo = `SR-${ymd}-${String(matched.length).padStart(3, '0')}`;
    const heading = String(title || '').trim() || L('SESSION RECEIPT');
    const ruleLabel = rule || L('전체 룰');
    const periodLabel = formatReceiptPeriodLabel(normFrom, normTo);
    const entryLines = matched.map((e, i) => {
      const { rawStart, rawEnd } = schedCache.get(e) || getReceiptEntrySchedule(e);
      const toShort = ymd => /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? dotDate(ymd.slice(2)) : (ymd ? dotDate(ymd) : '');
      const shortStart = toShort(rawStart);
      const shortEnd = toShort(rawEnd);
      const dateLines = (shortStart && shortEnd && shortStart !== shortEnd)
        ? [shortStart, `~${shortEnd}`]
        : [shortEnd || shortStart || '—'];
      const shortDate = dateLines.length === 2 ? `${shortStart}~${shortEnd}` : dateLines[0];
      return {
        no: pad(i + 1),
        date: dotDate(rawEnd || rawStart),
        shortDate,
        dateLines,
        title: tableTitle(e) || '(제목 없음)',
        status: STATUS_LABEL[e.status] || e.status || '',
        values: formatEntryReceiptLineValues(e, effectiveInfoFields, items, fieldMap),
        duration: Number(e.total_minutes) > 0 ? formatDuration(Number(e.total_minutes)) : '',
      };
    });
    const hasEntryValues = entryLines.some(row => !!row.values);

    return {
      heading,
      boardLabel,
      rule,
      ruleLabel,
      dateFrom: normFrom,
      dateTo: normTo,
      periodLabel,
      issuedAt,
      ymd,
      receiptNo,
      totalEntries: matched.length,
      doneCount,
      playingCount,
      totalRounds,
      totalMinutes,
      totalTimeText,
      summaryFields: isSynced ? null : effectiveSummaryKeys,
      summaryScope: normSummaryScope,
      summaryScopeNote,
      summaryItems,
      results,
      showEntries: !!showEntries,
      entryInfoFields: effectiveInfoFields,
      entryLines,
      hasEntryValues,
      barcodeSeed: `${receiptNo}|${ruleLabel}|${periodLabel}|${matched.length}|${totalMinutes}|${results.length}`,
    };
  }

  function buildReceiptPlainText(model) {
    const line = '--------------------------------';
    const dbl = '================================';
    const out = [
      dbl,
      model.heading,
      `${model.boardLabel}`,
      line,
      L`룰      : ${model.ruleLabel}`,
      `집계기간 : ${model.periodLabel}`,
      `발급일시 : ${model.issuedAt}`,
      `영수번호 : ${model.receiptNo}`,
      line,
    ];
    if (Array.isArray(model.summaryItems) && model.summaryItems.length) {
      if (model.summaryScopeNote) out.push(`[${model.summaryScopeNote}]`);
      for (const s of model.summaryItems) {
        out.push(`${s.label} : ${s.value}`);
      }
      out.push(line);
    }
    if (!model.results.length) {
      out.push('(선택된 집계 항목 없음)');
    } else {
      for (const r of model.results) {
        if (r.op === 'count_by') {
          const head = r.condSummary ? `-- ${r.label} (${r.condSummary}) --` : `-- ${r.label} --`;
          out.push(head);
          if (!r.dist.length) {
            out.push('  (내역 없음)');
          } else {
            for (const d of r.dist) {
              const qty = r.unit ? `${d.count.toLocaleString('ko-KR')}${r.unit}` : `× ${d.count.toLocaleString('ko-KR')}`;
              out.push(`  ${d.key} : ${qty} (${d.pct}%)`);
            }
          }
          out.push(`  SUBTOTAL : ${r.display}`);
          if (r.adjNote) out.push(`  (${r.adjNote})`);
        } else {
          const extras = [r.condSummary, r.adjNote].filter(Boolean).join(' · ');
          const extraSuffix = extras ? ` (${extras})` : '';
          out.push(`${r.label}${extraSuffix} : ${r.display}`);
        }
      }
    }
    if (model.showEntries) {
      out.push(line, L`세부 세션 내역 (${model.entryLines.length}건)`);
      if (!model.entryLines.length) {
        out.push(L('(표시할 세션 없음)'));
      } else {
        for (const row of model.entryLines) {
          out.push(row.values
            ? `${row.no}. [${row.shortDate}] ${row.title} (${row.values})`
            : `${row.no}. [${row.shortDate}] ${row.title}`);
        }
      }
    }
    out.push(dbl, L('* THANK YOU FOR PLAYING *'));
    return out.join('\n');
  }

  async function copyTextFallback(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return;
      } catch (_) {}
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (!ok) throw new Error('클립보드 복사에 실패했어요.');
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    const s = String(text ?? '');
    if (!s) return [''];
    const chars = Array.from(s);
    const lines = [];
    let cur = '';
    for (const ch of chars) {
      if (ch === '\n') {
        lines.push(cur);
        cur = '';
        continue;
      }
      const next = cur + ch;
      if (cur && ctx.measureText(next).width > maxWidth) {
        lines.push(cur);
        cur = ch === ' ' ? '' : ch;
      } else {
        cur = next;
      }
    }
    if (cur || !lines.length) lines.push(cur);
    return lines;
  }

  function truncateCanvasText(ctx, text, maxWidth) {
    const s = String(text ?? '');
    if (!s || maxWidth <= 0) return '';
    if (ctx.measureText(s).width <= maxWidth) return s;
    const ell = '…';
    const ellW = ctx.measureText(ell).width;
    if (ellW >= maxWidth) return '';
    const chars = Array.from(s);
    let out = '';
    for (const ch of chars) {
      if (ctx.measureText(out + ch).width + ellW > maxWidth) break;
      out += ch;
    }
    return out + ell;
  }

  function wrapCanvasLinesClamped(ctx, text, maxWidth, maxLines = 2) {
    const s = String(text ?? '');
    if (!s) return [''];
    const all = wrapCanvasText(ctx, s, maxWidth);
    if (all.length <= maxLines) return all;
    const head = all.slice(0, maxLines - 1);
    const tail = all.slice(maxLines - 1).join('');
    head.push(truncateCanvasText(ctx, tail, maxWidth));
    return head;
  }

  async function renderReceiptToCanvas(model) {
    try { await document.fonts?.ready; } catch (_) {}
    const scale = 2;
    const outerPad = 18;
    const paperW = 404;
    const W = paperW + outerPad * 2;
    const padX = 24;
    const contentW = paperW - padX * 2;
    const toothH = 8;
    const toothW = 12;
    const sansFont = "'Pretendard Variable', Pretendard, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
    const monoFont = "'SFMono-Regular', Consolas, 'Courier New', monospace";

    const probe = document.createElement('canvas');
    const pctx = probe.getContext('2d');

    const ops = [];
    let y = 26;
    const pushSpacer = h => { y += h; };
    const pushHr = (dbl = false) => {
      pushSpacer(6);
      ops.push({ kind: 'hr', y, dbl });
      pushSpacer(10);
    };
    const pushCenter = (text, font, color, lh) => {
      pctx.font = font;
      for (const ln of wrapCanvasText(pctx, text, contentW)) {
        ops.push({ kind: 'center', text: ln, y, font, color });
        y += lh;
      }
    };
    const pushKv = (left, right, lFont, rFont, lColor, rColor, lh, dotLeader = false) => {
      pctx.font = rFont;
      const rw = pctx.measureText(right).width;
      pctx.font = lFont;
      const lLines = wrapCanvasText(pctx, left, Math.max(80, contentW - rw - 18));
      lLines.forEach((ln, idx) => {
        ops.push({
          kind: 'kv',
          left: ln,
          right: idx === 0 ? right : '',
          y,
          lFont,
          rFont,
          lColor,
          rColor,
          dotLeader: dotLeader && idx === 0,
        });
        y += lh;
      });
    };

    // Header
    pushCenter(model.heading, `800 18px ${sansFont}`, '#1a1d24', 24);
    pushCenter(model.boardLabel, `500 11px ${monoFont}`, '#5b6270', 16);
    pushSpacer(6);
    ops.push({ kind: 'ruleBadge', text: model.ruleLabel, y });
    pushSpacer(30);
    pushHr(true);

    // Meta
    pushKv('집계기간', model.periodLabel, `500 11px ${sansFont}`, `500 11px ${monoFont}`, '#5b6270', '#1a1d24', 18);
    pushKv('발급일시', model.issuedAt, `500 11px ${sansFont}`, `500 11px ${monoFont}`, '#5b6270', '#1a1d24', 18);
    pushKv('영수번호', model.receiptNo, `500 11px ${sansFont}`, `500 11px ${monoFont}`, '#5b6270', '#1a1d24', 18);
    pushHr(false);

    // Summary row (multi-row grid support)
    if (Array.isArray(model.summaryItems) && model.summaryItems.length) {
      if (model.summaryScopeNote) {
        pushCenter(model.summaryScopeNote, `600 9.5px ${sansFont}`, '#6b7280', 14);
      }
      const colsPerRow = model.summaryItems.length === 4 ? 2 : Math.min(3, model.summaryItems.length);
      const rowsCount = Math.ceil(model.summaryItems.length / colsPerRow);
      ops.push({ kind: 'summary', y, colsPerRow, rowsCount });
      pushSpacer(rowsCount * 42 + 6);
      pushHr(false);
    }

    // Items
    if (!model.results.length) {
      pushCenter('선택된 집계 항목이 없습니다.', `500 12px ${sansFont}`, '#6b7280', 22);
    } else {
      model.results.forEach((r, rIdx) => {
        if (r.op === 'count_by') {
          if (rIdx > 0) {
            pushSpacer(4);
            ops.push({ kind: 'hr', y, dbl: false });
            pushSpacer(8);
          }
          ops.push({ kind: 'catHead', label: r.label, cond: r.condSummary || '', y });
          y += 18;
          ops.push({ kind: 'solidHr', y, color: '#1a1d24' });
          y += 5;
          ops.push({ kind: 'catCols', y });
          y += 15;
          if (!r.dist.length) {
            pushCenter('(내역 없음)', `500 11px ${sansFont}`, '#6b7280', 18);
          } else {
            const qtyX = paperW - padX - 42;
            for (const d of r.dist) {
              const qtyStr = r.unit ? `${d.count.toLocaleString('ko-KR')}${r.unit}` : `× ${d.count.toLocaleString('ko-KR')}`;
              const rateStr = `${d.pct}%`;
              pctx.font = `500 11.5px ${sansFont}`;
              const maxKeyW = Math.max(80, contentW - 104);
              const kLines = wrapCanvasText(pctx, d.key, maxKeyW);
              kLines.forEach((ln, idx) => {
                ops.push({
                  kind: 'catRow',
                  key: ln,
                  qty: idx === 0 ? qtyStr : '',
                  rate: idx === 0 ? rateStr : '',
                  qtyX,
                  y,
                });
                y += 16;
              });
            }
          }
          ops.push({ kind: 'dotHr', y: y + 1 });
          y += 6;
          pushKv('SUBTOTAL', r.display, `700 10px ${monoFont}`, `800 12px ${monoFont}`, '#4b5563', '#1a1d24', 17, false);
          if (r.adjNote) {
            pctx.font = `400 10px ${sansFont}`;
            ops.push({ kind: 'right', x: paperW - padX, text: r.adjNote, y, font: `400 10px ${sansFont}`, color: '#6b7280' });
            y += 13;
          }
          pushSpacer(6);
        } else {
          pushKv(r.label, r.display, `700 12.5px ${sansFont}`, `800 13px ${monoFont}`, '#1a1d24', '#111827', 19, true);
          if (r.sub) {
            pctx.font = `400 10px ${sansFont}`;
            for (const sl of wrapCanvasText(pctx, r.sub, contentW)) {
              ops.push({ kind: 'left', x: padX, text: sl, y, font: `400 10px ${sansFont}`, color: '#6b7280' });
              y += 13;
            }
          }
          pushSpacer(6);
        }
      });
    }

    // Total box
    pushHr(true);
    ops.push({ kind: 'total', y });
    pushSpacer(38);

    // Entry details (1-line receipt table)
    if (model.showEntries) {
      pushHr(false);
      ops.push({ kind: 'left', x: padX, text: L`세부 세션 내역 (${model.entryLines.length}건)`, y, font: `700 11.5px ${sansFont}`, color: '#1a1d24' });
      y += 18;
      const shown = model.entryLines.slice(0, RECEIPT_MAX_PNG_ENTRIES);
      if (!shown.length) {
        pushCenter(L('표시할 세션이 없습니다.'), `500 11px ${sansFont}`, '#6b7280', 18);
      } else {
        const hasInfo = !!model.hasEntryValues;
        const noW = 20;
        const gap = 6;
        const dateW = 60;
        const infoW = hasInfo ? 88 : 0;
        const titleW = contentW - noW - gap - dateW - (hasInfo ? (infoW + gap * 2) : gap);
        const colNoX = padX;
        const colTitleX = colNoX + noW + gap;
        const colInfoRight = paperW - padX - dateW - gap;
        const colDateRight = paperW - padX;

        ops.push({
          kind: 'erow',
          head: true,
          y,
          no: 'NO',
          title: L('SESSION'),
          info: hasInfo ? 'INFO' : '',
          date: 'DATE',
          hasInfo,
          colNoX,
          colTitleX,
          colInfoRight,
          colDateRight,
          titleW,
          infoW,
        });
        y += 15;
        ops.push({ kind: 'hr', y: y - 2, dbl: false });
        y += 5;

        shown.forEach((row, rIdx) => {
          pctx.font = `600 11px ${sansFont}`;
          const titleLines = wrapCanvasLinesClamped(pctx, row.title, titleW, 2);
          let infoLines = [];
          if (hasInfo) {
            pctx.font = `500 10.5px ${sansFont}`;
            infoLines = wrapCanvasLinesClamped(pctx, row.values || '—', infoW, 2);
          }
          const dateLines = (Array.isArray(row.dateLines) && row.dateLines.length)
            ? row.dateLines
            : [row.shortDate || '—'];
          const lineCount = Math.max(1, titleLines.length, infoLines.length, dateLines.length);
          const rowH = lineCount * 14;
          const isLast = rIdx === shown.length - 1;
          ops.push({
            kind: 'erow',
            head: false,
            y,
            rowH,
            no: row.no,
            titleLines,
            infoLines,
            dateLines,
            hasInfo,
            colNoX,
            colTitleX,
            colInfoRight,
            colDateRight,
            sepY: isLast ? -1 : (y + rowH + 2),
          });
          y += rowH + (isLast ? 3 : 7);
        });
        if (model.entryLines.length > shown.length) {
          pushSpacer(2);
          pushCenter(`... 외 ${model.entryLines.length - shown.length}건`, `500 11px ${sansFont}`, '#6b7280', 18);
        }
      }
    }

    pushHr(false);
    ops.push({ kind: 'barcode', y });
    pushSpacer(54);
    pushCenter(L('* THANK YOU FOR PLAYING *'), `600 10.5px ${monoFont}`, '#5b6270', 16);
    pushSpacer(18);

    const paperH = y;
    const H = outerPad * 2 + toothH * 2 + paperH;

    const canvas = document.createElement('canvas');
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.textBaseline = 'top';

    // Outer matte
    ctx.fillStyle = '#eceef2';
    ctx.fillRect(0, 0, W, H);

    // Paper silhouette with sawtooth top & bottom
    const px = outerPad;
    const py = outerPad + toothH;
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = '#fcfbf7';
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let x = 0; x < paperW; x += toothW) {
      const next = Math.min(paperW, x + toothW);
      const mid = (x + next) / 2;
      ctx.lineTo(px + mid, py - toothH);
      ctx.lineTo(px + next, py);
    }
    ctx.lineTo(px + paperW, py + paperH);
    for (let x = paperW; x > 0; x -= toothW) {
      const prev = Math.max(0, x - toothW);
      const mid = (x + prev) / 2;
      ctx.lineTo(px + mid, py + paperH + toothH);
      ctx.lineTo(px + prev, py + paperH);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const ox = px;
    const oy = py;

    for (const op of ops) {
      if (op.kind === 'hr') {
        ctx.save();
        ctx.strokeStyle = op.dbl ? '#1a1d24' : '#9aa1ad';
        ctx.lineWidth = 1;
        if (op.dbl) {
          ctx.beginPath();
          ctx.moveTo(ox + padX, oy + op.y);
          ctx.lineTo(ox + paperW - padX, oy + op.y);
          ctx.moveTo(ox + padX, oy + op.y + 3);
          ctx.lineTo(ox + paperW - padX, oy + op.y + 3);
          ctx.stroke();
        } else {
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(ox + padX, oy + op.y);
          ctx.lineTo(ox + paperW - padX, oy + op.y);
          ctx.stroke();
        }
        ctx.restore();
      } else if (op.kind === 'center') {
        ctx.font = op.font;
        ctx.fillStyle = op.color;
        ctx.textAlign = 'center';
        ctx.fillText(op.text, ox + paperW / 2, oy + op.y);
      } else if (op.kind === 'left') {
        ctx.font = op.font;
        ctx.fillStyle = op.color;
        ctx.textAlign = 'left';
        ctx.fillText(op.text, ox + op.x, oy + op.y);
      } else if (op.kind === 'ruleBadge') {
        ctx.font = `700 12px ${sansFont}`;
        const bw = Math.min(contentW, ctx.measureText(op.text).width + 24);
        const bx = ox + (paperW - bw) / 2;
        ctx.fillStyle = '#1a1d24';
        ctx.fillRect(bx, oy + op.y, bw, 22);
        ctx.fillStyle = '#fcfbf7';
        ctx.textAlign = 'center';
        ctx.fillText(op.text, ox + paperW / 2, oy + op.y + 5);
      } else if (op.kind === 'kv') {
        ctx.font = op.lFont;
        ctx.fillStyle = op.lColor;
        ctx.textAlign = 'left';
        ctx.fillText(op.left, ox + padX, oy + op.y);
        if (op.right) {
          const lw = ctx.measureText(op.left).width;
          ctx.font = op.rFont;
          const rw = ctx.measureText(op.right).width;
          ctx.fillStyle = op.rColor;
          ctx.textAlign = 'right';
          ctx.fillText(op.right, ox + paperW - padX, oy + op.y);
          if (op.dotLeader) {
            const x1 = ox + padX + lw + 6;
            const x2 = ox + paperW - padX - rw - 6;
            if (x2 > x1 + 8) {
              ctx.save();
              ctx.strokeStyle = '#c5cbd5';
              ctx.lineWidth = 1;
              ctx.setLineDash([1.5, 3]);
              ctx.beginPath();
              ctx.moveTo(x1, oy + op.y + 11);
              ctx.lineTo(x2, oy + op.y + 11);
              ctx.stroke();
              ctx.restore();
            }
          }
        }
      } else if (op.kind === 'right') {
        ctx.font = op.font;
        ctx.fillStyle = op.color;
        ctx.textAlign = 'right';
        ctx.fillText(op.text, ox + op.x, oy + op.y);
      } else if (op.kind === 'solidHr') {
        ctx.save();
        ctx.strokeStyle = op.color || '#1a1d24';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ox + padX, oy + op.y);
        ctx.lineTo(ox + paperW - padX, oy + op.y);
        ctx.stroke();
        ctx.restore();
      } else if (op.kind === 'dotHr') {
        ctx.save();
        ctx.strokeStyle = '#b8bfcc';
        ctx.lineWidth = 1;
        ctx.setLineDash([1.5, 2.5]);
        ctx.beginPath();
        ctx.moveTo(ox + padX, oy + op.y);
        ctx.lineTo(ox + paperW - padX, oy + op.y);
        ctx.stroke();
        ctx.restore();
      } else if (op.kind === 'catHead') {
        ctx.font = `800 12px ${sansFont}`;
        ctx.fillStyle = '#1a1d24';
        ctx.textAlign = 'left';
        const condW = op.cond ? (ctx.measureText(op.cond).width + 8) : 0;
        ctx.fillText(truncateCanvasText(ctx, op.label, Math.max(100, contentW - Math.min(condW, contentW * 0.5))), ox + padX, oy + op.y);
        if (op.cond) {
          ctx.font = `500 10px ${sansFont}`;
          ctx.fillStyle = '#6b7280';
          ctx.textAlign = 'right';
          ctx.fillText(truncateCanvasText(ctx, op.cond, contentW * 0.5), ox + paperW - padX, oy + op.y + 1);
        }
      } else if (op.kind === 'catCols') {
        ctx.font = `700 9px ${monoFont}`;
        ctx.fillStyle = '#7a8290';
        ctx.textAlign = 'left';
        ctx.fillText('ITEM', ox + padX, oy + op.y);
        ctx.textAlign = 'right';
        ctx.fillText('QTY', ox + paperW - padX - 42, oy + op.y);
        ctx.fillText('RATE', ox + paperW - padX, oy + op.y);
      } else if (op.kind === 'catRow') {
        ctx.font = `500 11.5px ${sansFont}`;
        ctx.fillStyle = '#1a1d24';
        ctx.textAlign = 'left';
        ctx.fillText(op.key, ox + padX, oy + op.y);
        if (op.qty) {
          ctx.font = `700 11.5px ${monoFont}`;
          ctx.fillStyle = '#1a1d24';
          ctx.textAlign = 'right';
          ctx.fillText(op.qty, ox + op.qtyX, oy + op.y);
        }
        if (op.rate) {
          ctx.font = `500 10.5px ${monoFont}`;
          ctx.fillStyle = '#6b7280';
          ctx.textAlign = 'right';
          ctx.fillText(op.rate, ox + paperW - padX, oy + op.y + 1);
        }
      } else if (op.kind === 'erow') {
        if (op.head) {
          ctx.font = `700 9.5px ${monoFont}`;
          ctx.fillStyle = '#6b7280';
          ctx.textAlign = 'left';
          ctx.fillText(op.no, ox + op.colNoX, oy + op.y);
          ctx.fillText(op.title, ox + op.colTitleX, oy + op.y);
          ctx.textAlign = 'right';
          if (op.hasInfo) ctx.fillText(op.info, ox + op.colInfoRight, oy + op.y);
          ctx.fillText(op.date, ox + op.colDateRight, oy + op.y);
        } else {
          const rowH = op.rowH || 14;
          const noY = oy + op.y + (rowH - 14) / 2 + 1;
          const titleY = oy + op.y + (rowH - op.titleLines.length * 14) / 2;
          const infoY = oy + op.y + (rowH - op.infoLines.length * 14) / 2;
          const dateY = oy + op.y + (rowH - op.dateLines.length * 14) / 2 + 1;
          ctx.font = `500 10px ${monoFont}`;
          ctx.fillStyle = '#6b7280';
          ctx.textAlign = 'left';
          ctx.fillText(op.no, ox + op.colNoX, noY);
          ctx.font = `600 11px ${sansFont}`;
          ctx.fillStyle = '#1a1d24';
          op.titleLines.forEach((ln, idx) => {
            ctx.fillText(ln, ox + op.colTitleX, titleY + idx * 14);
          });
          ctx.textAlign = 'right';
          if (op.hasInfo) {
            ctx.font = `500 10.5px ${sansFont}`;
            ctx.fillStyle = '#4b5563';
            op.infoLines.forEach((ln, idx) => {
              ctx.fillText(ln, ox + op.colInfoRight, infoY + idx * 14);
            });
          }
          ctx.font = `500 10px ${monoFont}`;
          ctx.fillStyle = '#6b7280';
          op.dateLines.forEach((ln, idx) => {
            ctx.fillText(ln, ox + op.colDateRight, dateY + idx * 14);
          });
          if (typeof op.sepY === 'number' && op.sepY >= 0) {
            ctx.save();
            ctx.strokeStyle = '#e5e2d9';
            ctx.lineWidth = 1;
            ctx.setLineDash([1.5, 2.5]);
            ctx.beginPath();
            ctx.moveTo(ox + padX, oy + op.sepY);
            ctx.lineTo(ox + paperW - padX, oy + op.sepY);
            ctx.stroke();
            ctx.restore();
          }
        }
      } else if (op.kind === 'summary') {
        const items = Array.isArray(model.summaryItems) ? model.summaryItems : [];
        const colsPerRow = op.colsPerRow || (items.length === 4 ? 2 : Math.min(3, items.length || 1));
        const rowsCount = op.rowsCount || Math.ceil(items.length / colsPerRow);
        for (let r = 0; r < rowsCount; r++) {
          const rowItems = items.slice(r * colsPerRow, (r + 1) * colsPerRow);
          const cw = contentW / rowItems.length;
          const rowY = oy + op.y + r * 42;
          const valFont = rowItems.length >= 3 ? `800 13px ${monoFont}` : `800 13.5px ${monoFont}`;
          rowItems.forEach((s, i) => {
            const cx = ox + padX + cw * i + cw / 2;
            ctx.textAlign = 'center';
            ctx.font = `600 10px ${sansFont}`;
            ctx.fillStyle = '#6b7280';
            ctx.fillText(truncateCanvasText(ctx, s.label, cw - 6), cx, rowY + 2);
            ctx.font = valFont;
            ctx.fillStyle = '#1a1d24';
            ctx.fillText(truncateCanvasText(ctx, s.value, cw - 6), cx, rowY + 19);
          });
        }
      } else if (op.kind === 'total') {
        ctx.font = `800 13px ${sansFont}`;
        ctx.fillStyle = '#1a1d24';
        ctx.textAlign = 'left';
        ctx.fillText(L('TOTAL SESSIONS'), ox + padX, oy + op.y + 6);
        ctx.font = `800 17px ${monoFont}`;
        ctx.textAlign = 'right';
        ctx.fillText(`${model.totalEntries}건`, ox + paperW - padX, oy + op.y + 4);
      } else if (op.kind === 'barcode') {
        const { bars, width } = makeReceiptBarcodeBars(model.barcodeSeed);
        const targetW = Math.min(220, contentW);
        const bx = ox + (paperW - targetW) / 2;
        const unit = targetW / width;
        ctx.fillStyle = '#1a1d24';
        for (const b of bars) {
          ctx.fillRect(bx + b.x * unit, oy + op.y, Math.max(1, b.w * unit), 32);
        }
        ctx.font = `500 9.5px ${monoFont}`;
        ctx.fillStyle = '#6b7280';
        ctx.textAlign = 'center';
        ctx.fillText(model.receiptNo, ox + paperW / 2, oy + op.y + 37);
      }
    }

    return canvas;
  }

  function renderReceiptPaperNode(model) {
    const itemNodes = model.results.length
      ? model.results.map(r => {
          if (r.op === 'count_by') {
            return h('div', { class: 'sr-rcpt-cat' },
              h('div', { class: 'sr-rcpt-cat-head' },
                h('span', { class: 'sr-rcpt-cat-title' }, r.label),
                r.condSummary ? h('span', { class: 'sr-rcpt-cat-cond' }, r.condSummary) : null),
              h('div', { class: 'sr-rcpt-cat-cols' },
                h('span', null, 'ITEM'),
                h('span', null, 'QTY'),
                h('span', null, 'RATE')),
              r.dist.length
                ? r.dist.map(d => {
                    const qty = r.unit ? `${d.count.toLocaleString('ko-KR')}${r.unit}` : `× ${d.count.toLocaleString('ko-KR')}`;
                    return h('div', { class: 'sr-rcpt-cat-row' },
                      h('span', { class: 'sr-rcpt-cat-key' }, d.key),
                      h('span', { class: 'sr-rcpt-cat-qty' }, qty),
                      h('span', { class: 'sr-rcpt-cat-rate' }, `${d.pct}%`));
                  })
                : h('div', { class: 'sr-rcpt-cat-none' }, '(내역 없음)'),
              h('div', { class: 'sr-rcpt-cat-sub' },
                h('span', null, 'SUBTOTAL'),
                h('strong', null, r.display)),
              r.adjNote ? h('div', { class: 'sr-rcpt-cat-note' }, r.adjNote) : null);
          }
          return h('div', { class: 'sr-rcpt-item' },
            h('div', { class: 'sr-rcpt-line' },
              h('span', { class: 'sr-rcpt-line-lbl' }, r.label),
              h('span', { class: 'sr-rcpt-leader', 'aria-hidden': 'true' }),
              h('strong', { class: 'sr-rcpt-line-val' }, r.display)),
            r.sub ? h('div', { class: 'sr-rcpt-sub' }, r.sub) : null);
        })
      : [h('p', { class: 'sr-rcpt-empty' }, '집계할 항목을 추가해 주세요.')];

    const hasInfo = !!model.hasEntryValues;
    const entrySection = model.showEntries
      ? h('div', { class: 'sr-rcpt-entries' },
          h('div', { class: 'sr-rcpt-hr' }),
          h('div', { class: 'sr-rcpt-sec-lbl' }, L`세부 세션 내역 (${model.entryLines.length}건)`),
          model.entryLines.length
            ? h('div', { class: 'sr-rcpt-etable' + (hasInfo ? ' has-info' : '') },
                h('div', { class: 'sr-rcpt-erow head' },
                  h('span', { class: 'sr-rcpt-eno' }, 'NO'),
                  h('span', null, L('SESSION')),
                  hasInfo ? h('span', { class: 'sr-rcpt-einfo' }, 'INFO') : null,
                  h('span', { class: 'sr-rcpt-edate' }, 'DATE')),
                model.entryLines.map(row => {
                  const dLines = (Array.isArray(row.dateLines) && row.dateLines.length) ? row.dateLines : [row.shortDate || '—'];
                  return h('div', { class: 'sr-rcpt-erow' },
                    h('span', { class: 'sr-rcpt-eno' }, row.no),
                    h('span', { class: 'sr-rcpt-etitle', title: row.title }, row.title),
                    hasInfo ? h('span', { class: 'sr-rcpt-einfo', title: row.values || '' }, row.values || '—') : null,
                    h('span', { class: 'sr-rcpt-edate' }, dLines.map(dl => h('span', null, dl))));
                }))
            : h('p', { class: 'sr-rcpt-empty' }, L('해당 조건의 세션이 없어요.')))
      : null;

    return h('article', { class: 'sr-receipt-paper', 'aria-label': L('세션 영수증 미리보기') },
      h('header', { class: 'sr-rcpt-head' },
        h('div', { class: 'sr-rcpt-title' }, model.heading),
        h('div', { class: 'sr-rcpt-board' }, model.boardLabel),
        h('div', { class: 'sr-rcpt-rule-tag' }, model.ruleLabel)),
      h('div', { class: 'sr-rcpt-hr double' }),
      h('div', { class: 'sr-rcpt-meta' },
        h('div', null, h('span', null, '집계기간'), h('span', null, model.periodLabel)),
        h('div', null, h('span', null, '발급일시'), h('span', null, model.issuedAt)),
        h('div', null, h('span', null, '영수번호'), h('span', null, model.receiptNo))),
      h('div', { class: 'sr-rcpt-hr' }),
      (Array.isArray(model.summaryItems) && model.summaryItems.length && model.summaryScopeNote)
        ? h('div', { class: 'sr-rcpt-summary-cap' }, model.summaryScopeNote)
        : null,
      (Array.isArray(model.summaryItems) && model.summaryItems.length)
        ? h('div', {
            class: 'sr-rcpt-summary',
            style: `--rcpt-sum-cols:${model.summaryItems.length === 4 ? 2 : Math.min(3, model.summaryItems.length)}`
          },
            model.summaryItems.map(s => h('div', null, h('span', null, s.label), h('strong', null, s.value))))
        : null,
      (Array.isArray(model.summaryItems) && model.summaryItems.length)
        ? h('div', { class: 'sr-rcpt-hr' })
        : null,
      h('div', { class: 'sr-rcpt-items' }, itemNodes),
      h('div', { class: 'sr-rcpt-hr double' }),
      h('div', { class: 'sr-rcpt-total' },
        h('span', null, L('TOTAL SESSIONS')),
        h('strong', null, `${model.totalEntries}건`)),
      entrySection,
      h('div', { class: 'sr-rcpt-hr' }),
      h('div', { class: 'sr-rcpt-barcode' },
        createReceiptBarcodeSvg(model.barcodeSeed),
        h('div', { class: 'sr-rcpt-barcode-txt' }, model.receiptNo)),
      h('footer', { class: 'sr-rcpt-foot' }, L('* THANK YOU FOR PLAYING *')));
  }

  function openReceiptModal(data, onSaved) {
    const cols = scopeColumns(data, 'entries');
    const fieldOpts = getReceiptFieldOptions(cols);
    const fieldMap = new Map(fieldOpts.map(f => [f.id, f]));
    const allEntries = Array.isArray(data?.entries) ? data.entries : [];

    // 전체 룰 이름 목록 및 기록 연도 추출
    const ruleNameSet = new Set();
    const yearSet = new Set();
    for (const e of allEntries) {
      const r = String(e.rule || '').trim();
      if (r) ruleNameSet.add(r);
      const rounds = Array.isArray(e.dates) ? e.dates.filter(d => d && d.date) : [];
      if (rounds.length) {
        for (const d of rounds) {
          const y1 = String(d.date || '').slice(0, 4);
          const y2 = String(d.end_date || '').slice(0, 4);
          if (/^\d{4}$/.test(y1)) yearSet.add(y1);
          if (/^\d{4}$/.test(y2)) yearSet.add(y2);
        }
      } else {
        const y = String(e.last_date || e.first_date || e.created_at || '').slice(0, 4);
        if (/^\d{4}$/.test(y)) yearSet.add(y);
      }
    }
    const ruleNames = [...ruleNameSet].sort((a, b) => a.localeCompare(b, 'ko'));
    const now = new Date();
    const thisYear = now.getFullYear();
    const thisMonth = now.getMonth() + 1;
    const prevMonthYear = thisMonth === 1 ? thisYear - 1 : thisYear;
    const prevMonth = thisMonth === 1 ? 12 : thisMonth - 1;
    const thisMonthRange = [
      `${thisYear}-${pad(thisMonth)}-01`,
      `${thisYear}-${pad(thisMonth)}-${pad(lastDayOfMonth(thisYear, thisMonth))}`,
    ];
    const prevMonthRange = [
      `${prevMonthYear}-${pad(prevMonth)}-01`,
      `${prevMonthYear}-${pad(prevMonth)}-${pad(lastDayOfMonth(prevMonthYear, prevMonth))}`,
    ];
    const thisYearRange = [`${thisYear}-01-01`, `${thisYear}-12-31`];
    const extraYears = [...yearSet]
      .filter(y => Number(y) !== thisYear)
      .sort((a, b) => b.localeCompare(a))
      .slice(0, 3);
    const quickPeriods = [
      { label: '전체', from: '', to: '' },
      { label: '이번 달', from: thisMonthRange[0], to: thisMonthRange[1] },
      { label: '지난 달', from: prevMonthRange[0], to: prevMonthRange[1] },
      { label: '올해', from: thisYearRange[0], to: thisYearRange[1] },
      ...extraYears.map(y => ({ label: `${y}년`, from: `${y}-01-01`, to: `${y}-12-31` })),
    ];

    const saved = data?.settings?.receipt_config || {};
    let presets = Array.isArray(saved.presets) ? saved.presets.map(p => ({
      ...p,
      date_from: p.date_from || '',
      date_to: p.date_to || '',
      items: Array.isArray(p.items) ? p.items.map(it => ({ ...it })) : [],
    })) : [];

    const cloneItems = arr => (arr || [])
      .filter(it => it && it.field !== '__manual__' && it.op !== 'manual')
      .map(it => {
        const rawOff = parseReceiptOffset(it.offset);
        return {
          id: it.id || makeReceiptItemId(),
          field: it.field || (fieldOpts[0]?.id || 'total_minutes'),
          op: ['sum', 'count', 'count_by'].includes(it.op) ? it.op : 'count',
          label: it.label || '',
          unit: it.unit || '',
          offset: rawOff === 0 ? '' : rawOff,
          adjustments: Array.isArray(it.adjustments)
            ? it.adjustments.map(a => ({
                key: String(a.key ?? ''),
                delta: Math.trunc(Number(a.delta) || 0),
              }))
            : [],
          conditions: Array.isArray(it.conditions)
            ? it.conditions.map(c => ({
                field: c.field || 'status',
                op: ['eq', 'neq', 'has', 'empty', 'not_empty'].includes(c.op) ? c.op : 'eq',
                value: c.value || '',
              }))
            : [],
        };
      });

    const serializeItems = arr => cloneItems(arr).map(it => ({
      id: it.id,
      field: it.field,
      op: it.op,
      label: String(it.label || '').trim(),
      unit: String(it.unit || '').trim(),
      offset: parseReceiptOffset(it.offset),
      adjustments: getActiveReceiptAdjustments(it),
      conditions: getActiveReceiptConditions(it).map(c => ({
        field: c.field,
        op: c.op,
        value: ['empty', 'not_empty'].includes(c.op) ? '' : String(c.value ?? '').trim(),
      })),
    }));

    const collectFieldHints = fieldId => {
      const fd = fieldMap.get(fieldId);
      if (!fd) return [];
      if (fieldId === 'status') return Object.values(STATUS_LABEL);
      if (fieldId === 'rule') return ruleNames;
      if (fieldId === 'year') return [...yearSet].sort((a, b) => b.localeCompare(a));
      if (fd.col && fd.col.type === 'checkbox') return ['예', '아니오'];
      if (fd.col && (fd.col.type === 'chip' || fd.col.type === 'multi_chip')) {
        return distinctCustomTags(fd.col, allEntries);
      }
      if (fd.col) {
        const vals = new Set();
        for (const e of allEntries) {
          const v = readReceiptRawValue(e, fieldId);
          if (v == null || v === '' || v === false) continue;
          const s = String(v).trim();
          if (s) vals.add(s);
          if (vals.size >= 40) break;
        }
        return [...vals];
      }
      return [];
    };

    let state;
    if (presets.length > 0) {
      const first = presets[0];
      const fItems = first.items.length ? cloneItems(first.items) : buildDefaultReceiptItems(cols);
      state = {
        rule: first.rule || '',
        dateFrom: first.date_from || '',
        dateTo: first.date_to || '',
        title: first.title || '',
        showEntries: first.show_entries !== false,
        entryInfoFields: Array.isArray(first.entry_info_fields) ? first.entry_info_fields.slice() : buildDefaultInfoFields(fItems),
        summaryFields: Array.isArray(first.summary_fields) ? first.summary_fields.slice() : null,
        summaryScope: first.summary_scope === 'all' ? 'all' : 'rule',
        items: fItems,
        activePresetId: first.id,
      };
    } else if (Array.isArray(saved.items) && saved.items.length > 0) {
      const sItems = cloneItems(saved.items);
      state = {
        rule: saved.default_rule || '',
        dateFrom: saved.date_from || '',
        dateTo: saved.date_to || '',
        title: saved.title || '',
        showEntries: saved.show_entries !== false,
        entryInfoFields: Array.isArray(saved.entry_info_fields) ? saved.entry_info_fields.slice() : buildDefaultInfoFields(sItems),
        summaryFields: Array.isArray(saved.summary_fields) ? saved.summary_fields.slice() : null,
        summaryScope: saved.summary_scope === 'all' ? 'all' : 'rule',
        items: sItems,
        activePresetId: '',
      };
    } else {
      const dItems = buildDefaultReceiptItems(cols);
      state = {
        rule: saved.default_rule || ruleNames[0] || '',
        dateFrom: saved.date_from || '',
        dateTo: saved.date_to || '',
        title: saved.title || '',
        showEntries: saved.show_entries !== false,
        entryInfoFields: Array.isArray(saved.entry_info_fields) ? saved.entry_info_fields.slice() : buildDefaultInfoFields(dItems),
        summaryFields: Array.isArray(saved.summary_fields) ? saved.summary_fields.slice() : null,
        summaryScope: saved.summary_scope === 'all' ? 'all' : 'rule',
        items: dItems,
        activePresetId: '',
      };
    }

    const presetHost = h('div', { class: 'sr-rcpt-presets' });
    const ruleSel = h('select', { class: 'sr-in', 'aria-label': L('조회할 룰') });
    const fromIn = h('input', {
      type: 'date', class: 'sr-in', value: state.dateFrom, 'aria-label': '집계 시작일'
    });
    const toIn = h('input', {
      type: 'date', class: 'sr-in', value: state.dateTo, 'aria-label': '집계 종료일'
    });
    const periodQuickHost = h('div', { class: 'sr-rcpt-period-quick' });
    const titleInput = h('input', {
      type: 'text', class: 'sr-in', maxlength: '60',
      placeholder: L('SESSION RECEIPT'), value: state.title, 'aria-label': '영수증 제목'
    });
    const showEntriesChk = h('input', { type: 'checkbox', checked: state.showEntries });
    const summaryPillsHost = h('div', { class: 'sr-rcpt-info-pills' });
    const summaryScopeHint = h('small', { class: 'sr-rcpt-scope-hint', hidden: true });
    const summaryScopeRuleBtn = h('button', {
      type: 'button',
      class: 'sr-rcpt-period-pill',
      onclick: () => {
        state.summaryScope = 'rule';
        state.activePresetId = '';
        drawSummaryPicker();
        drawPresets();
        drawPreview();
      }
    }, L('이 룰 기준'));
    const summaryScopeAllBtn = h('button', {
      type: 'button',
      class: 'sr-rcpt-period-pill',
      onclick: () => {
        state.summaryScope = 'all';
        state.activePresetId = '';
        drawSummaryPicker();
        drawPresets();
        drawPreview();
      }
    }, L('전체 룰'));
    const summarySyncBtn = btn('대시보드 연동', () => {
      state.summaryFields = null;
      state.activePresetId = '';
      drawSummaryPicker();
      drawPresets();
      drawPreview();
    }, 'sm');
    const summaryClearBtn = btn('표시 안 함', () => {
      state.summaryFields = [];
      state.activePresetId = '';
      drawSummaryPicker();
      drawPresets();
      drawPreview();
    }, 'sm');
    const summaryBox = h('div', { class: 'sr-rcpt-info-box' },
      h('div', { class: 'sr-rcpt-info-head' },
        h('span', { class: 'sr-rcpt-lbl' }, '상단 요약 표시 항목'),
        h('div', { class: 'sr-rcpt-info-acts' }, summarySyncBtn, summaryClearBtn)),
      h('div', { class: 'sr-rcpt-scope-row' },
        h('span', { class: 'sr-rcpt-scope-lbl' }, '집계 범위'),
        summaryScopeRuleBtn,
        summaryScopeAllBtn,
        summaryScopeHint),
      summaryPillsHost);
    const infoPillsHost = h('div', { class: 'sr-rcpt-info-pills' });
    const infoClearBtn = btn('표시 안 함', () => {
      state.entryInfoFields = [];
      state.activePresetId = '';
      drawInfoPicker();
      drawPresets();
      drawPreview();
    }, 'sm');
    const infoBox = h('div', { class: 'sr-rcpt-info-box' },
      h('div', { class: 'sr-rcpt-info-head' },
        h('span', { class: 'sr-rcpt-lbl' }, '세부 내역 INFO 표시 열'),
        infoClearBtn),
      infoPillsHost);
    const itemsHost = h('div', { class: 'sr-rcpt-items-ed' });
    const previewStage = h('div', { class: 'sr-receipt-stage' });

    let currentModel = null;

    const rebuildRuleSelect = () => {
      const { from, to } = normalizeReceiptRange(state.dateFrom, state.dateTo);
      const periodEntries = allEntries.filter(e => entryMatchesReceiptPeriod(e, from, to));
      const counts = new Map();
      for (const e of periodEntries) {
        const r = String(e.rule || '').trim();
        if (!r) continue;
        counts.set(r, (counts.get(r) || 0) + 1);
      }
      const opts = [
        h('option', { value: '', selected: state.rule === '' }, L`전체 룰 (${periodEntries.length}건)`),
        ...ruleNames.map(r => h('option', { value: r, selected: state.rule === r }, `${r} (${counts.get(r) || 0}건)`)),
      ];
      if (state.rule && !ruleNameSet.has(state.rule)) {
        opts.push(h('option', { value: state.rule, selected: true }, `${state.rule} (0건)`));
      }
      ruleSel.replaceChildren(...opts);
    };

    const drawPeriodQuick = () => {
      const { from, to } = normalizeReceiptRange(state.dateFrom, state.dateTo);
      periodQuickHost.replaceChildren(...quickPeriods.map(qp => {
        const isActive = qp.from === from && qp.to === to;
        return h('button', {
          type: 'button',
          class: 'sr-rcpt-period-pill' + (isActive ? ' on' : ''),
          'aria-pressed': String(isActive),
          onclick: () => {
            state.dateFrom = qp.from;
            state.dateTo = qp.to;
            fromIn.value = qp.from;
            toIn.value = qp.to;
            state.activePresetId = '';
            drawPeriodQuick();
            rebuildRuleSelect();
            drawPresets();
            drawPreview();
          }
        }, qp.label);
      }));
    };

    const drawSummaryPicker = () => {
      const isSynced = state.summaryFields == null;
      const scope = state.summaryScope === 'all' ? 'all' : 'rule';
      const activeKeys = isSynced
        ? getDashboardSyncedSummaryKeys(data.settings, { rule: state.rule, scope })
        : state.summaryFields;
      const selected = new Set(Array.isArray(activeKeys) ? activeKeys : []);
      const allOpts = getReceiptSummaryOptions(data.settings);
      summaryScopeRuleBtn.classList.toggle('on', scope === 'rule');
      summaryScopeRuleBtn.setAttribute('aria-pressed', String(scope === 'rule'));
      summaryScopeAllBtn.classList.toggle('on', scope === 'all');
      summaryScopeAllBtn.setAttribute('aria-pressed', String(scope === 'all'));
      const excludedCount = (isSynced && scope === 'rule' && state.rule)
        ? (Array.isArray(data.settings?.widgets) ? data.settings.widgets : [])
            .filter(w => w && w.id && w.label && widgetConflictsWithRule(w, state.rule)).length
        : 0;
      summaryScopeHint.textContent = excludedCount ? L`다른 룰 위젯 ${excludedCount}개 자동 제외` : '';
      summaryScopeHint.hidden = !excludedCount;
      summarySyncBtn.classList.toggle('solid', isSynced);
      summarySyncBtn.setAttribute('aria-pressed', String(isSynced));
      summaryClearBtn.disabled = !isSynced && selected.size === 0;
      summaryPillsHost.replaceChildren(...allOpts.map(([id, label]) => {
        const on = selected.has(id);
        return h('button', {
          type: 'button',
          class: 'sr-rcpt-period-pill' + (on ? ' on' : ''),
          'aria-pressed': String(on),
          onclick: () => {
            const cur = Array.isArray(state.summaryFields)
              ? state.summaryFields.slice()
              : getDashboardSyncedSummaryKeys(data.settings, { rule: state.rule, scope: state.summaryScope });
            const idx = cur.indexOf(id);
            if (idx >= 0) cur.splice(idx, 1);
            else if (cur.length >= 24) { toast('요약 항목은 최대 24개까지 고를 수 있어요.', true); return; }
            else cur.push(id);
            const order = allOpts.map(([k]) => k);
            cur.sort((a, b) => order.indexOf(a) - order.indexOf(b));
            state.summaryFields = cur;
            state.activePresetId = '';
            drawSummaryPicker();
            drawPresets();
            drawPreview();
          }
        }, label);
      }));
    };

    const drawInfoPicker = () => {
      infoBox.hidden = !state.showEntries;
      const selected = new Set(Array.isArray(state.entryInfoFields) ? state.entryInfoFields : []);
      infoClearBtn.disabled = selected.size === 0;
      infoPillsHost.replaceChildren(...fieldOpts.map(f => {
        const on = selected.has(f.id);
        return h('button', {
          type: 'button',
          class: 'sr-rcpt-period-pill' + (on ? ' on' : ''),
          'aria-pressed': String(on),
          onclick: () => {
            const cur = Array.isArray(state.entryInfoFields) ? state.entryInfoFields.slice() : [];
            const idx = cur.indexOf(f.id);
            if (idx >= 0) cur.splice(idx, 1);
            else if (cur.length >= 8) { toast('INFO 표시 열은 최대 8개까지 고를 수 있어요.', true); return; }
            else cur.push(f.id);
            state.entryInfoFields = cur;
            state.activePresetId = '';
            drawInfoPicker();
            drawPresets();
            drawPreview();
          }
        }, f.name);
      }));
    };

    const drawPreview = () => {
      currentModel = buildReceiptModel({
        data,
        rule: state.rule,
        dateFrom: state.dateFrom,
        dateTo: state.dateTo,
        title: state.title,
        items: state.items,
        showEntries: state.showEntries,
        entryInfoFields: state.entryInfoFields,
        summaryFields: state.summaryFields,
        summaryScope: state.summaryScope,
      });
      previewStage.replaceChildren(renderReceiptPaperNode(currentModel));
    };

    const persistReceiptConfig = async (nextConfig, okMsg) => {
      const res = await api('session-record_settings_save', {
        method: 'POST',
        json: { receipt_config: nextConfig },
      });
      const savedCfg = res.data?.settings?.receipt_config;
      if (!savedCfg || typeof savedCfg !== 'object') {
        throw new Error(OLD_API_MSG);
      }
      if (!data.settings) data.settings = {};
      data.settings.receipt_config = savedCfg;
      presets = Array.isArray(savedCfg.presets) ? savedCfg.presets.map(p => ({
        ...p,
        date_from: p.date_from || '',
        date_to: p.date_to || '',
        items: Array.isArray(p.items) ? cloneItems(p.items) : [],
      })) : [];
      await load(true);
      if (onSaved) onSaved();
      if (okMsg) toast(okMsg);
      drawPresets();
    };

    const drawPresets = () => {
      if (!presets.length && !S.admin) {
        presetHost.hidden = true;
        presetHost.replaceChildren();
        return;
      }
      presetHost.hidden = false;
      const nodes = presets.map(p => h('div', { class: 'sr-rcpt-preset-chip' + (state.activePresetId === p.id ? ' on' : '') },
        h('button', {
          type: 'button', class: 'sr-rcpt-preset-btn',
          onclick: () => {
            state.rule = p.rule || '';
            state.dateFrom = p.date_from || '';
            state.dateTo = p.date_to || '';
            state.title = p.title || '';
            state.showEntries = p.show_entries !== false;
            const pItems = p.items.length ? cloneItems(p.items) : buildDefaultReceiptItems(cols);
            state.items = pItems;
            state.entryInfoFields = Array.isArray(p.entry_info_fields) ? p.entry_info_fields.slice() : buildDefaultInfoFields(pItems);
            state.summaryFields = Array.isArray(p.summary_fields) ? p.summary_fields.slice() : null;
            state.summaryScope = p.summary_scope === 'all' ? 'all' : 'rule';
            state.activePresetId = p.id;
            fromIn.value = state.dateFrom;
            toIn.value = state.dateTo;
            titleInput.value = state.title;
            showEntriesChk.checked = state.showEntries;
            drawPeriodQuick();
            drawSummaryPicker();
            drawInfoPicker();
            rebuildRuleSelect();
            drawPresets();
            drawItemsEditor();
            drawPreview();
          }
        }, p.name),
        S.admin ? h('button', {
          type: 'button', class: 'sr-rcpt-preset-del', title: `${p.name} 삭제`, 'aria-label': `${p.name} 삭제`,
          onclick: async () => {
            if (!await askSession(`'${p.name}' 프리셋을 삭제할까요?`, '삭제', '프리셋 삭제')) return;
            const nextPresets = presets.filter(x => x.id !== p.id);
            try {
              if (state.activePresetId === p.id) state.activePresetId = '';
              await persistReceiptConfig({
                default_rule: data.settings?.receipt_config?.default_rule || '',
                date_from: data.settings?.receipt_config?.date_from || '',
                date_to: data.settings?.receipt_config?.date_to || '',
                title: data.settings?.receipt_config?.title || '',
                show_entries: data.settings?.receipt_config?.show_entries !== false,
                entry_info_fields: Array.isArray(data.settings?.receipt_config?.entry_info_fields)
                  ? data.settings.receipt_config.entry_info_fields
                  : null,
                summary_fields: Array.isArray(data.settings?.receipt_config?.summary_fields)
                  ? data.settings.receipt_config.summary_fields
                  : null,
                summary_scope: data.settings?.receipt_config?.summary_scope === 'all' ? 'all' : 'rule',
                items: data.settings?.receipt_config?.items || [],
                presets: nextPresets,
              }, '프리셋을 삭제했어요.');
            } catch (err) { toast(err.message, true); }
          }
        }, '×') : null));

      if (!nodes.length) {
        nodes.push(h('small', { class: 'dim' }, '저장된 프리셋이 없어요. 아래에서 현재 구성을 프리셋으로 저장할 수 있어요.'));
      }
      presetHost.replaceChildren(...nodes);
    };

    const drawItemsEditor = () => {
      if (!state.items.length) {
        itemsHost.replaceChildren(h('p', { class: 'sr-col-empty' }, '아래 "+ 항목 추가"로 SUM/COUNT 할 열을 골라 보세요.'));
        return;
      }
      const rows = state.items.map((item, idx) => {
        const upBtn = btn('↑', () => {
          if (idx === 0) return;
          [state.items[idx - 1], state.items[idx]] = [state.items[idx], state.items[idx - 1]];
          drawItemsEditor(); drawPreview();
        }, 'sm');
        upBtn.disabled = idx === 0;
        const dnBtn = btn('↓', () => {
          if (idx >= state.items.length - 1) return;
          [state.items[idx], state.items[idx + 1]] = [state.items[idx + 1], state.items[idx]];
          drawItemsEditor(); drawPreview();
        }, 'sm');
        dnBtn.disabled = idx >= state.items.length - 1;
        const delBtn = btn('×', () => { state.items.splice(idx, 1); drawItemsEditor(); drawPreview(); }, 'sm danger');

        if (!Array.isArray(item.conditions)) item.conditions = [];
        if (!Array.isArray(item.adjustments)) item.adjustments = [];
        const fOpts = fieldOpts.map(f => h('option', { value: f.id, selected: f.id === item.field }, f.name));
        if (item.field && !fieldMap.has(item.field)) {
          fOpts.push(h('option', { value: item.field, selected: true }, '(삭제된 열)'));
        }
        const fieldSel = h('select', { class: 'sr-in', 'aria-label': '집계 열' }, fOpts);
        const opSel = h('select', { class: 'sr-in', 'aria-label': '집계 방식' },
          RECEIPT_OPS.map(([v, l]) => h('option', { value: v, selected: v === item.op }, l)));
        const unitIn = h('input', {
          type: 'text', class: 'sr-in sr-rcpt-unit-in', maxlength: '16',
          placeholder: '단위', value: item.unit || '', 'aria-label': '단위'
        });
        const labelIn = h('input', {
          type: 'text', class: 'sr-in sr-rcpt-label-in', maxlength: '40',
          placeholder: L('표시명 (선택, 예: 다인 PC번호)'), value: item.label || '', 'aria-label': '항목 표시명'
        });
        const curFd = fieldMap.get(item.field);

        fieldSel.addEventListener('change', () => {
          item.field = fieldSel.value;
          const fd = fieldMap.get(item.field);
          if (fd) {
            item.op = defaultReceiptOpForField(fd);
            opSel.value = item.op;
          }
          state.activePresetId = '';
          drawPresets();
          drawItemsEditor();
          drawPreview();
        });
        opSel.addEventListener('change', () => {
          item.op = opSel.value;
          state.activePresetId = '';
          drawPresets();
          drawItemsEditor();
          drawPreview();
        });
        unitIn.addEventListener('input', () => {
          item.unit = unitIn.value;
          drawPreview();
        });
        labelIn.addEventListener('input', () => {
          item.label = labelIn.value;
          state.activePresetId = '';
          drawPresets();
          drawPreview();
        });

        let adjControl = null;
        let adjListNode = null;
        if (item.op === 'sum' || item.op === 'count') {
          const isDur = curFd?.type === 'duration';
          const isInt = item.op === 'count' || curFd?.type === 'rounds' || isDur;
          const offsetIn = h('input', {
            type: 'number',
            class: 'sr-in sr-rcpt-offset-in',
            step: isInt ? '1' : 'any',
            placeholder: isDur ? '분 가산' : '가산 (±)',
            value: (item.offset === '' || item.offset == null || Number(item.offset) === 0) ? '' : String(item.offset),
            'aria-label': isDur ? '직접 가산 분' : '직접 가산 보정값',
          });
          offsetIn.addEventListener('input', () => {
            item.offset = offsetIn.value;
            state.activePresetId = '';
            drawPresets();
            drawPreview();
          });
          adjControl = h('label', { class: 'sr-rcpt-offset-wrap', title: isDur ? '집계 시간에 직접 더할 분 (음수는 차감)' : '집계 결과에 직접 더할 값 (음수는 차감)' },
            h('span', { class: 'sr-rcpt-offset-sign' }, '+'),
            offsetIn);
        } else if (item.op === 'count_by') {
          const adjCount = getActiveReceiptAdjustments(item).length;
          adjControl = btn(adjCount ? `+ 값 가산 (${adjCount})` : '+ 값 가산', () => {
            if (item.adjustments.length >= 24) { toast('값 가산은 최대 24개까지 추가할 수 있어요.', true); return; }
            item.adjustments.push({ key: '', delta: 1 });
            state.activePresetId = '';
            drawPresets();
            drawItemsEditor();
            drawPreview();
          }, 'sm');

          if (item.adjustments.length) {
            const adjDlId = `sr-rcpt-adjdl-${idx}`;
            const adjDl = h('datalist', { id: adjDlId },
              collectFieldHints(item.field).map(v => h('option', { value: v })));
            adjListNode = h('div', { class: 'sr-rcpt-adj-list' },
              adjDl,
              item.adjustments.map((a, aIdx) => {
                const aKeyIn = h('input', {
                  type: 'text', class: 'sr-in', maxlength: '60', list: adjDlId,
                  value: a.key || '', placeholder: L('값 이름 (예: PC1)'), 'aria-label': '가산할 값 이름'
                });
                const aDeltaIn = h('input', {
                  type: 'number', class: 'sr-in sr-rcpt-offset-in', step: '1',
                  value: a.delta ? String(a.delta) : '', placeholder: '+1', 'aria-label': '가산 건수'
                });
                aKeyIn.addEventListener('input', () => {
                  a.key = aKeyIn.value;
                  state.activePresetId = '';
                  drawPresets();
                  drawPreview();
                });
                aDeltaIn.addEventListener('input', () => {
                  a.delta = aDeltaIn.value;
                  state.activePresetId = '';
                  drawPresets();
                  drawPreview();
                });
                return h('div', { class: 'sr-rcpt-adj-row' },
                  h('span', { class: 'sr-rcpt-adj-tag' }, '가산'),
                  aKeyIn,
                  aDeltaIn,
                  btn('×', () => {
                    item.adjustments.splice(aIdx, 1);
                    state.activePresetId = '';
                    drawPresets();
                    drawItemsEditor();
                    drawPreview();
                  }, 'sm danger'));
              }));
          }
        }

        const addCondBtn = btn(item.conditions.length ? `+ 조건 (${item.conditions.length})` : '+ 조건', () => {
          if (item.conditions.length >= 8) { toast('조건은 최대 8개까지 추가할 수 있어요.', true); return; }
          const pickChip = fieldOpts.find(f => f.id !== item.field && f.col && (f.col.type === 'chip' || f.col.type === 'multi_chip'));
          item.conditions.push({
            field: pickChip ? pickChip.id : 'status',
            op: 'eq',
            value: '',
          });
          state.activePresetId = '';
          drawPresets();
          drawItemsEditor();
          drawPreview();
        }, 'sm');

        const condListNode = item.conditions.length
          ? h('div', { class: 'sr-rcpt-cond-list' },
              item.conditions.map((c, cIdx) => {
                const cFieldOpts = fieldOpts.map(f => h('option', { value: f.id, selected: f.id === c.field }, f.name));
                if (c.field && !fieldMap.has(c.field)) {
                  cFieldOpts.push(h('option', { value: c.field, selected: true }, '(삭제된 열)'));
                }
                const cFieldSel = h('select', { class: 'sr-in', 'aria-label': '조건 열' }, cFieldOpts);
                const cOpSel = h('select', { class: 'sr-in', 'aria-label': '비교 방식' },
                  WIDGET_OPS.map(([v, l]) => h('option', { value: v, selected: v === c.op }, l)));
                const dlId = `sr-rcpt-dl-${idx}-${cIdx}`;
                const cValIn = h('input', {
                  type: 'text', class: 'sr-in', maxlength: '120', list: dlId,
                  value: c.value || '', placeholder: '조건 값 (예: 다인)', 'aria-label': '조건 값'
                });
                cValIn.hidden = (c.op === 'empty' || c.op === 'not_empty');
                const dl = h('datalist', { id: dlId });
                const refreshHints = () => {
                  dl.replaceChildren(...collectFieldHints(c.field).map(v => h('option', { value: v })));
                };
                refreshHints();

                cFieldSel.addEventListener('change', () => {
                  c.field = cFieldSel.value;
                  refreshHints();
                  state.activePresetId = '';
                  drawPresets();
                  drawPreview();
                });
                cOpSel.addEventListener('change', () => {
                  c.op = cOpSel.value;
                  cValIn.hidden = (c.op === 'empty' || c.op === 'not_empty');
                  state.activePresetId = '';
                  drawPresets();
                  drawPreview();
                });
                cValIn.addEventListener('input', () => {
                  c.value = cValIn.value;
                  state.activePresetId = '';
                  drawPresets();
                  drawPreview();
                });

                return h('div', { class: 'sr-rcpt-cond-row' },
                  h('span', { class: 'sr-rcpt-cond-tag' }, cIdx === 0 ? '조건' : 'AND'),
                  cFieldSel,
                  cOpSel,
                  cValIn,
                  dl,
                  btn('×', () => {
                    item.conditions.splice(cIdx, 1);
                    state.activePresetId = '';
                    drawPresets();
                    drawItemsEditor();
                    drawPreview();
                  }, 'sm danger'));
              }))
          : null;

        return h('div', { class: 'sr-rcpt-item-card' },
          h('div', { class: 'sr-rcpt-item-row' },
            fieldSel,
            opSel,
            unitIn,
            h('div', { class: 'sr-col-acts' },
              upBtn, dnBtn, delBtn)),
          h('div', { class: 'sr-rcpt-item-subrow' }, labelIn, adjControl, addCondBtn),
          adjListNode,
          condListNode);
      });
      itemsHost.replaceChildren(...rows);
    };

    const onDateChange = () => {
      state.dateFrom = fromIn.value || '';
      state.dateTo = toIn.value || '';
      state.activePresetId = '';
      drawPeriodQuick();
      rebuildRuleSelect();
      drawPresets();
      drawPreview();
    };
    fromIn.addEventListener('change', onDateChange);
    toIn.addEventListener('change', onDateChange);

    ruleSel.addEventListener('change', () => {
      state.rule = ruleSel.value;
      state.activePresetId = '';
      drawSummaryPicker();
      drawPresets();
      drawPreview();
    });
    titleInput.addEventListener('input', () => {
      state.title = titleInput.value;
      drawPreview();
    });
    showEntriesChk.addEventListener('change', () => {
      state.showEntries = showEntriesChk.checked;
      drawInfoPicker();
      drawPreview();
    });

    const addItemBtn = btn('+ 항목 추가', () => {
      if (state.items.length >= 24) { toast('항목은 최대 24개까지 추가할 수 있어요.', true); return; }
      const used = new Set(state.items.map(it => it.field));
      const next = fieldOpts.find(f => !used.has(f.id)) || fieldOpts[0];
      state.items.push({
        id: makeReceiptItemId(),
        field: next ? next.id : 'total_minutes',
        op: defaultReceiptOpForField(next),
        label: '',
        unit: '',
        offset: '',
        adjustments: [],
        conditions: [],
      });
      drawItemsEditor();
      drawPreview();
    }, 'sm');

    const autoFillBtn = btn('자동 추천 채우기', () => {
      state.items = buildDefaultReceiptItems(cols);
      state.activePresetId = '';
      drawPresets();
      drawItemsEditor();
      drawPreview();
    }, 'sm');

    let adminBox = null;
    if (S.admin) {
      const presetNameIn = h('input', {
        type: 'text', class: 'sr-in', maxlength: '40',
        placeholder: '프리셋 이름 (예: CoC 정산)', 'aria-label': '프리셋 이름'
      });
      const saveDefaultBtn = btn('기본 구성으로 저장', async () => {
        saveDefaultBtn.disabled = true;
        const { from, to } = normalizeReceiptRange(state.dateFrom, state.dateTo);
        try {
          await persistReceiptConfig({
            default_rule: state.rule,
            date_from: from,
            date_to: to,
            title: state.title,
            show_entries: state.showEntries,
            entry_info_fields: Array.isArray(state.entryInfoFields) ? state.entryInfoFields.slice() : [],
            summary_fields: Array.isArray(state.summaryFields) ? state.summaryFields.slice() : null,
            summary_scope: state.summaryScope === 'all' ? 'all' : 'rule',
            items: serializeItems(state.items),
            presets,
          }, '영수증 기본 구성을 저장했어요. 방문자에게도 기본으로 표시돼요.');
        } catch (err) { toast(err.message, true); }
        finally { saveDefaultBtn.disabled = false; }
      }, 'sm solid');

      const savePresetBtn = btn('프리셋 저장', async () => {
        const name = presetNameIn.value.trim();
        if (!name) { toast('프리셋 이름을 입력해 주세요.', true); presetNameIn.focus(); return; }
        const { from, to } = normalizeReceiptRange(state.dateFrom, state.dateTo);
        const existing = presets.find(p => p.name === name);
        const nextPresets = presets.slice();
        let nextId = '';
        if (existing) {
          nextId = existing.id;
          const i = nextPresets.indexOf(existing);
          nextPresets[i] = {
            id: existing.id, name,
            rule: state.rule,
            date_from: from,
            date_to: to,
            title: state.title,
            show_entries: state.showEntries,
            entry_info_fields: Array.isArray(state.entryInfoFields) ? state.entryInfoFields.slice() : [],
            summary_fields: Array.isArray(state.summaryFields) ? state.summaryFields.slice() : null,
            summary_scope: state.summaryScope === 'all' ? 'all' : 'rule',
            items: serializeItems(state.items),
          };
        } else {
          if (nextPresets.length >= 12) { toast('프리셋은 최대 12개까지 저장할 수 있어요.', true); return; }
          nextId = 'rp_' + Math.random().toString(36).slice(2, 8);
          nextPresets.push({
            id: nextId, name,
            rule: state.rule,
            date_from: from,
            date_to: to,
            title: state.title,
            show_entries: state.showEntries,
            entry_info_fields: Array.isArray(state.entryInfoFields) ? state.entryInfoFields.slice() : [],
            summary_fields: Array.isArray(state.summaryFields) ? state.summaryFields.slice() : null,
            summary_scope: state.summaryScope === 'all' ? 'all' : 'rule',
            items: serializeItems(state.items),
          });
        }
        savePresetBtn.disabled = true;
        try {
          await persistReceiptConfig({
            default_rule: data.settings?.receipt_config?.default_rule || '',
            date_from: data.settings?.receipt_config?.date_from || '',
            date_to: data.settings?.receipt_config?.date_to || '',
            title: data.settings?.receipt_config?.title || '',
            show_entries: data.settings?.receipt_config?.show_entries !== false,
            entry_info_fields: Array.isArray(data.settings?.receipt_config?.entry_info_fields)
              ? data.settings.receipt_config.entry_info_fields
              : null,
            summary_fields: Array.isArray(data.settings?.receipt_config?.summary_fields)
              ? data.settings.receipt_config.summary_fields
              : null,
            summary_scope: data.settings?.receipt_config?.summary_scope === 'all' ? 'all' : 'rule',
            items: data.settings?.receipt_config?.items || [],
            presets: nextPresets,
          }, existing ? `'${name}' 프리셋을 업데이트했어요.` : `'${name}' 프리셋을 저장했어요.`);
          state.activePresetId = nextId;
          presetNameIn.value = '';
          drawPresets();
        } catch (err) { toast(err.message, true); }
        finally { savePresetBtn.disabled = false; }
      }, 'sm');

      adminBox = h('div', { class: 'sr-rcpt-sec sr-rcpt-admin-bar' },
        h('div', { class: 'sr-set-title' }, '관리자 · 구성 저장'),
        h('div', { class: 'sr-rcpt-admin-row' }, saveDefaultBtn),
        h('div', { class: 'sr-rcpt-admin-row' }, presetNameIn, savePresetBtn),
        h('small', { class: 'dim' }, '저장한 기본 구성과 프리셋은 방문자에게도 보여요.'));
    }

    const canCopyImage = typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof window.ClipboardItem === 'function';

    const savePngBtn = h('button', {
      type: 'button', class: 'btn sm solid',
      onclick: async () => {
        if (!currentModel) return;
        savePngBtn.disabled = true;
        try {
          const canvas = await renderReceiptToCanvas(currentModel);
          const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
          if (!blob) throw new Error('PNG 이미지를 만들지 못했어요.');
          const url = URL.createObjectURL(blob);
          const safeRule = (currentModel.rule || 'all').replace(/[^\w가-힣-]+/g, '_').slice(0, 32) || 'all';
          const a = h('a', { href: url, download: `receipt-${safeRule}-${currentModel.ymd}.png` });
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          toast('영수증 PNG를 저장했어요.');
        } catch (err) { toast(err.message || '이미지 저장에 실패했어요.', true); }
        finally { savePngBtn.disabled = false; }
      }
    }, icon(SVG.image), 'PNG 저장');

    const copyImgBtn = canCopyImage ? h('button', {
      type: 'button', class: 'btn sm',
      onclick: async () => {
        if (!currentModel) return;
        copyImgBtn.disabled = true;
        try {
          const canvas = await renderReceiptToCanvas(currentModel);
          const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
          if (!blob) throw new Error('이미지를 만들지 못했어요.');
          await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
          toast('영수증 이미지를 복사했어요.');
        } catch (err) { toast(err.message || '이미지 복사에 실패했어요.', true); }
        finally { copyImgBtn.disabled = false; }
      }
    }, icon(SVG.copy), '이미지 복사') : null;

    const copyTxtBtn = h('button', {
      type: 'button', class: 'btn sm',
      onclick: async () => {
        if (!currentModel) return;
        try {
          await copyTextFallback(buildReceiptPlainText(currentModel));
          toast('영수증 텍스트를 복사했어요.');
        } catch (err) { toast(err.message || '텍스트 복사에 실패했어요.', true); }
      }
    }, icon(SVG.copy), '텍스트 복사');

    const ctrlCol = h('div', { class: 'sr-rcpt-ctrl' },
      h('div', { class: 'sr-rcpt-sec' },
        h('div', { class: 'sr-set-title' }, '프리셋'),
        presetHost),
      h('div', { class: 'sr-rcpt-sec' },
        h('div', { class: 'sr-set-title' }, L('룰 & 영수증 헤더')),
        h('div', { class: 'sr-rcpt-field-grid' },
          h('label', { class: 'sr-rcpt-lbl' }, h('span', null, L('룰 선택')), ruleSel),
          h('label', { class: 'sr-rcpt-lbl' }, h('span', null, '영수증 제목'), titleInput)),
        h('div', { class: 'sr-rcpt-period-box' },
          h('span', { class: 'sr-rcpt-lbl' }, '집계 기간'),
          h('div', { class: 'sr-rcpt-period-row' }, fromIn, h('span', { class: 'sr-rcpt-period-sep' }, '~'), toIn),
          periodQuickHost),
        summaryBox,
        h('label', { class: 'sr-check-inline' }, showEntriesChk, L('하단에 세부 세션 내역 함께 표시')),
        infoBox),
      h('div', { class: 'sr-rcpt-sec' },
        h('div', { class: 'sr-set-title' }, '집계 항목 (SUM / COUNT)'),
        itemsHost,
        h('div', { class: 'sr-rcpt-item-tools' }, addItemBtn, autoFillBtn)),
      adminBox);

    const previewCol = h('div', { class: 'sr-rcpt-preview-col' },
      h('div', { class: 'sr-rcpt-actions' }, savePngBtn, copyImgBtn, copyTxtBtn),
      previewStage);

    drawPeriodQuick();
    drawSummaryPicker();
    drawInfoPicker();
    rebuildRuleSelect();
    drawPresets();
    drawItemsEditor();
    drawPreview();

    openModal({
      title: L('세션 영수증'),
      modalClass: 'sr-receipt-modal',
      bodyNode: h('div', { class: 'sr-receipt-layout' }, ctrlCol, previewCol),
    });
  }
  function renderSettingsPanel(data, onSaved, onClose, { onPreview, onChipColorsSaved } = {}) {
    const prefs = getDashPrefs(data.settings);
    let selectedDashStyle = getDashStyle(data.settings);
    const cals = data.calendars || [];
    const curCalId = Number(data.settings?.cal_board_id || 0);
    const syncDefVal = data.settings?.cal_sync_default !== false;

    const styleCards = [];
    const paintStyleCards = () => {
      styleCards.forEach(({ id, el }) => {
        const on = selectedDashStyle === id;
        el.classList.toggle('on', on);
        el.setAttribute('aria-pressed', String(on));
      });
    };
    const styleGrid = h('div', { class: 'sr-style-grid', role: 'group', 'aria-label': '대시보드 타이포그래피 스타일 선택' },
      DASH_STYLES.map(st => {
        const card = h('button', {
          type: 'button',
          class: 'sr-style-card' + (selectedDashStyle === st.id ? ' on' : ''),
          'data-style': st.id,
          'aria-pressed': String(selectedDashStyle === st.id),
          onclick: () => {
            selectedDashStyle = st.id;
            paintStyleCards();
            paintDashColors();
            preview();
          }
        },
        h('span', { class: `sr-style-prev prev-${st.id}`, 'aria-hidden': 'true' },
          h('span', { class: 'sr-sp-lbl' }, st.sampleLbl),
          h('strong', { class: 'sr-sp-num' }, st.id === 'arcade' ? pixelNumber(st.sampleNum) : st.sampleNum, h('em', null, st.sampleUnit))),
        h('span', { class: 'sr-style-meta' },
          h('strong', null, st.name),
          h('small', { class: 'dim' }, st.desc)));
        styleCards.push({ id: st.id, el: card });
        return card;
      }));

    let dashColors = { ...data.settings?.dashboard_colors };
    const colorFields = h('div', { class: 'sr-dash-fields' });
    const paletteButtons = DASH_PALETTES.map(([name, ...colors]) => h('button', {
      type: 'button', class: 'sr-dash-preset', onclick: () => {
        dashColors = Object.fromEntries(Object.keys(DASH_COLOR_KEYS).map((key, i) => [key, colors[i]]));
        paintDashColors();
        preview();
      }
    }, h('span', { 'aria-hidden': 'true' }, colors.map(c => h('i', { style: 'background:' + c }))), name));
    function paintDashColors() {
      const preset = selectedDashStyle === 'arcade' ? 1 : selectedDashStyle === 'marquee' ? 0 : 4;
      const keys = Object.keys(DASH_COLOR_KEYS);
      paletteButtons.forEach((b, i) => b.setAttribute('aria-pressed',
        String(keys.every((k, j) => dashColors[k] === DASH_PALETTES[i][j + 1]))));
      colorFields.replaceChildren(...keys.map((key, i) => {
        const input = h('input', { type: 'color', value: dashColors[key] || DASH_PALETTES[preset][i + 1] });
        const code = h('small', null, dashColors[key] || '자동');
        input.addEventListener('input', () => {
          dashColors[key] = input.value.toUpperCase();
          code.textContent = dashColors[key];
          paletteButtons.forEach(b => b.setAttribute('aria-pressed', 'false'));
          preview();
        });
        return h('label', null, input, h('span', null, DASH_COLOR_KEYS[key], code));
      }));
    }
    paintDashColors();

    const dashChecks = {};
    const toggleCards = DASH_ITEMS.map(([key, _, label]) => {
      const cb = h('input', { type: 'checkbox', class: 'sr-toggle-cb', checked: !!prefs[key] });
      const stateBadge = h('span', { class: 'sr-toggle-state' }, cb.checked ? 'ON' : 'OFF');
      const card = h('label', { class: 'sr-toggle-card' + (cb.checked ? ' on' : '') },
        cb,
        h('div', { class: 'sr-toggle-meta' },
          h('span', { class: 'sr-toggle-lbl' }, label),
          stateBadge),
        h('span', { class: 'sr-switch', 'aria-hidden': 'true' }, h('i')));
      cb.addEventListener('change', () => {
        card.classList.toggle('on', cb.checked);
        preview();
        stateBadge.textContent = cb.checked ? 'ON' : 'OFF';
      });
      dashChecks[key] = cb;
      return card;
    });

    // 표 열 편집 상태
    const draftCols = (data.settings?.columns || []).map(c => ({
      id: c.id,
      name: c.name,
      type: c.type || 'text',
      optionsText: Array.isArray(c.options) ? c.options.join(', ') : '',
    }));

    // 맞춤 대시보드 카운터 위젯 편집 상태
    const draftWidgets = (data.settings?.widgets || []).map((w, idx) => ({
      id: w.id || `w_${idx + 1}`,
      label: w.label || '',
      metric: w.metric === 'duration' ? 'duration' : 'count',
      conditions: Array.isArray(w.conditions)
        ? w.conditions.map(c => ({ field: c.field || 'rule', op: c.op || 'eq', value: c.value || '' }))
        : [],
    }));
    const widgetListHost = h('div', { class: 'sr-widget-list' });

    const parseDraftCols = () => draftCols.filter(c => c.name.trim()).map(c => ({
      id: c.id,
      name: c.name.trim(),
      type: c.type || 'text',
      options: (c.type === 'chip' || c.type === 'multi_chip')
        ? [...new Set(c.optionsText.split(',').map(x => x.trim()).filter(Boolean))].slice(0, 60)
        : [],
    }));
    const readWidgets = () => draftWidgets.filter(w => w.label.trim()).map(w => ({
      ...w, label: w.label.trim(),
      conditions: w.conditions.filter(c => c.field && (['empty', 'not_empty'].includes(c.op) || String(c.value ?? '').trim()))
        .map(c => ({ ...c, value: String(c.value ?? '').trim() }))
    }));
    const preview = () => {
      const widgets = readWidgets();
      const dashboard = Object.fromEntries(Object.entries(dashChecks).map(([key, cb]) => [key, cb.checked]));
      onPreview?.({ dashboard, dashboard_style: selectedDashStyle, dashboard_colors: dashColors, widgets });
      const counts = new Map(widgets.map(w => [w.id, evalDashboardWidget(w, data.entries || [])]));
      widgetListHost.querySelectorAll('.sr-widget-prev').forEach((el, i) => {
        const count = counts.get(draftWidgets[i].id);
        el.textContent = count == null ? '이름을 입력하세요' : '현재 ' + count;
      });
    };
    widgetListHost.addEventListener('input', e => { if (e.target.matches('input')) preview(); });
    widgetListHost.addEventListener('change', e => { if (e.target.matches('select')) preview(); });
    const drawWidgetsEditor = () => {
      const fieldOpts = getWidgetFieldOptions(parseDraftCols());
      if (!draftWidgets.length) {
        widgetListHost.replaceChildren(h('p', { class: 'dim sr-col-empty' }, '위젯을 추가하면 상단에서 집계 결과를 바로 확인할 수 있어요.'));
        preview();
        return;
      }
      widgetListHost.replaceChildren(...draftWidgets.map((w, idx) => {
        const lblIn = h('input', {
          class: 'sr-in', type: 'text', maxlength: '40', value: w.label,
          placeholder: L('위젯 이름 (예: A룰 PC1 횟수)'), 'aria-label': `${idx + 1}번 위젯 이름`
        });
        lblIn.addEventListener('input', () => { w.label = lblIn.value; });

        const metSel = h('select', { class: 'sr-in', 'aria-label': `${idx + 1}번 위젯 지표` },
          h('option', { value: 'count', selected: w.metric !== 'duration' }, L('세션 횟수')),
          h('option', { value: 'duration', selected: w.metric === 'duration' }, '진행 시간 합계'));
        metSel.addEventListener('change', () => { w.metric = metSel.value; });

        const condRows = w.conditions.map((c, cIdx) => {
          if (!fieldOpts.some(f => f.id === c.field)) fieldOpts.push({ id: c.field, name: c.field, type: 'text' });
          const fSel = h('select', { class: 'sr-in', 'aria-label': '조건 열' },
            fieldOpts.map(f => h('option', { value: f.id, selected: f.id === c.field }, f.name)));
          const oSel = h('select', { class: 'sr-in', 'aria-label': '비교 방식' },
            WIDGET_OPS.map(([v, l]) => h('option', { value: v, selected: v === c.op }, l)));
          const dlId = `sr-wdl-${idx}-${cIdx}`;
          const vIn = h('input', {
            class: 'sr-in', type: 'text', maxlength: '120', list: dlId, value: c.value || '',
            placeholder: L('비교 값 (예: A룰, PC1, GM)'), 'aria-label': '비교 값'
          });
          vIn.hidden = (c.op === 'empty' || c.op === 'not_empty');
          const dl = h('datalist', { id: dlId });
          const refreshHints = () => {
            const fo = fieldOpts.find(f => f.id === c.field);
            let hints = [];
            if (fo) {
              if (fo.id === 'status') hints = Object.keys(STATUS_LABEL);
              else if (fo.id === 'rule') hints = [...new Set([...(data.rules || []), ...(data.entries || []).map(e => e.rule).filter(Boolean)])];
              else if (fo.id === 'role') hints = ['gm', 'pl', 'both'];
              else if (fo.col && (fo.col.type === 'chip' || fo.col.type === 'multi_chip')) hints = distinctCustomTags(fo.col, data.entries || []);
            }
            dl.replaceChildren(...hints.map(v => h('option', { value: v })));
          };
          refreshHints();

          fSel.addEventListener('change', () => { c.field = fSel.value; refreshHints(); });
          oSel.addEventListener('change', () => {
            c.op = oSel.value;
            vIn.hidden = (c.op === 'empty' || c.op === 'not_empty');
          });
          vIn.addEventListener('input', () => { c.value = vIn.value; });

          return h('div', { class: 'sr-cond-row' },
            fSel, oSel, vIn, dl,
            btn('삭제', () => { w.conditions.splice(cIdx, 1); drawWidgetsEditor(); }, 'sm danger'));
        });

        const previewCount = evalDashboardWidget(w, data.entries || []);
        return h('div', { class: 'sr-widget-card' },
          h('div', { class: 'sr-widget-head' },
            h('div', { class: 'sr-col-order' },
              btn('↑', () => { if (idx > 0) { [draftWidgets[idx - 1], draftWidgets[idx]] = [draftWidgets[idx], draftWidgets[idx - 1]]; drawWidgetsEditor(); } }, 'sm'),
              btn('↓', () => { if (idx < draftWidgets.length - 1) { [draftWidgets[idx + 1], draftWidgets[idx]] = [draftWidgets[idx], draftWidgets[idx + 1]]; drawWidgetsEditor(); } }, 'sm')),
            lblIn,
            metSel,
            h('span', { class: 'sr-widget-prev dim' }, `현재 ${previewCount}`),
            btn('위젯 삭제', () => { draftWidgets.splice(idx, 1); drawWidgetsEditor(); }, 'sm danger')),
          h('div', { class: 'sr-cond-list' },
            condRows.length ? condRows : h('p', { class: 'dim sr-cond-empty' }, L('조건이 없으면 전체 세션을 집계해요.'))),
          h('div', { class: 'sr-widget-foot' },
            btn('+ AND 조건 추가', () => {
              if (w.conditions.length >= 8) { toast('조건은 최대 8개까지 추가할 수 있어요.', true); return; }
              w.conditions.push({ field: 'rule', op: 'eq', value: '' });
              drawWidgetsEditor();
            }, 'sm')));
      }));
      preview();
    };

    const colListHost = h('div', { class: 'sr-col-list' });
    const drawColsEditor = () => {
      if (!draftCols.length) {
        colListHost.replaceChildren(h('p', { class: 'dim sr-col-empty' }, L('현재 기본 4개 열(상태 · 룰 · 시나리오 제목 · 진행 날짜)만 표시 중이에요. 아래 버튼으로 필요한 열을 자유롭게 추가해 보세요.')));
        drawWidgetsEditor();
        return;
      }
      colListHost.replaceChildren(...draftCols.map((col, idx) => {
        const nameIn = h('input', { class: 'sr-in', type: 'text', maxlength: '40', value: col.name, placeholder: '열 이름 (필수)', 'aria-label': `${idx + 1}번 추가 열 이름` });
        const typeSel = h('select', { class: 'sr-in', 'aria-label': `${idx + 1}번 추가 열 타입` },
          COL_TYPES.map(([v, l]) => h('option', { value: v, selected: col.type === v }, l)));
        const optIn = h('input', { class: 'sr-in', type: 'text', maxlength: '400', value: col.optionsText, placeholder: '칩 선택지 (쉼표 구분, 비워두면 입력 시 자동 생성)', 'aria-label': '스마트칩 선택지' });
        optIn.hidden = !(col.type === 'chip' || col.type === 'multi_chip');

        nameIn.addEventListener('input', () => { col.name = nameIn.value; });
        typeSel.addEventListener('change', () => {
          col.type = typeSel.value;
          const isChip = col.type === 'chip' || col.type === 'multi_chip';
          optIn.hidden = !isChip;
        });
        optIn.addEventListener('input', () => { col.optionsText = optIn.value; });

        return h('div', { class: 'sr-col-row' },
          h('div', { class: 'sr-col-order' },
            btn('↑', () => { if (idx > 0) { [draftCols[idx - 1], draftCols[idx]] = [draftCols[idx], draftCols[idx - 1]]; drawColsEditor(); } }, 'sm'),
            btn('↓', () => { if (idx < draftCols.length - 1) { [draftCols[idx + 1], draftCols[idx]] = [draftCols[idx], draftCols[idx + 1]]; drawColsEditor(); } }, 'sm')),
          nameIn,
          typeSel,
          optIn,
          h('div', { class: 'sr-col-acts' },
            btn('삭제', () => { draftCols.splice(idx, 1); drawColsEditor(); }, 'sm danger')));
      }));
      drawWidgetsEditor();
    };
    drawColsEditor();

    const addPresetWidget = (presetName, targetVal) => {
      if (draftWidgets.length >= 24) { toast('위젯은 최대 24개까지 추가할 수 있어요.', true); return; }
      const roleCol = parseDraftCols().find(c => /gm|pl|역할|role/i.test(c.name));
      draftWidgets.push({
        id: `w_${Date.now().toString(36).slice(-4)}_${draftWidgets.length + 1}`,
        label: presetName,
        metric: 'count',
        conditions: [{ field: roleCol ? `c:${roleCol.id}` : 'role', op: 'eq', value: targetVal }],
      });
      drawWidgetsEditor();
    };

    const widgetBtnRow = h('div', { class: 'sr-col-presets' },
      GENERAL ? null : btn('+ GM 횟수 위젯', () => addPresetWidget('GM 횟수', 'GM'), 'sm'),
      GENERAL ? null : btn('+ PL 횟수 위젯', () => addPresetWidget('PL 횟수', 'PL'), 'sm'),
      btn('+ 맞춤 위젯 추가', () => {
        if (draftWidgets.length >= 24) { toast('위젯은 최대 24개까지 추가할 수 있어요.', true); return; }
        draftWidgets.push({
          id: `w_${Date.now().toString(36).slice(-4)}_${draftWidgets.length + 1}`,
          label: '새 위젯 ' + (draftWidgets.length + 1),
          metric: 'count',
          conditions: [{ field: 'rule', op: 'eq', value: '' }],
        });
        drawWidgetsEditor();
        widgetListHost.querySelector('.sr-widget-card:last-child input')?.select();
      }, 'sm solid'));

    const presetRow = h('div', { class: 'sr-col-presets' },
      COL_PRESETS.map(p => btn(`+ ${p.name}`, () => {
        if (draftCols.length >= 25) { toast('사용자 열은 최대 25개까지 추가할 수 있어요.', true); return; }
        draftCols.push({ id: makeColId(), name: p.name, type: p.type, optionsText: p.options.join(', ') });
        drawColsEditor();
      }, 'sm')),
      btn('+ 직접 열 추가', () => {
        if (draftCols.length >= 25) { toast('사용자 열은 최대 25개까지 추가할 수 있어요.', true); return; }
        draftCols.push({ id: makeColId(), name: '', type: 'text', optionsText: '' });
        drawColsEditor();
        colListHost.querySelector('.sr-col-row:last-child input')?.focus();
      }, 'sm solid'),
      btn('추가 열 모두 비우기', () => {
        if (!draftCols.length) return;
        draftCols.length = 0;
        drawColsEditor();
      }, 'sm danger'));

    const colorGroups = h('div', { class: 'sr-color-groups' });
    const drawColorGroups = () => {
      const rules = [...new Set([...(data.rules || []), ...(data.entries || []).map(e => e.rule),
        ...(data.promises || []).map(e => e.rule)].filter(Boolean))];
      const groups = [{ title: L('룰'), type: '기본 열', items: rules.map(r => ({
        key: chipKeyRule(r), label: r, cls: 'sr-rule-chip tone-' + ruleTone(r)
      })) }];
      for (const [title, options] of [[L('세션 상태'), ENTRY_STATUS_OPTS], [L('공수표 상태'), PROMISE_STATUS_OPTS]]) {
        groups.push({
          title, type: '기본 열',
          items: options.map(opt => ({ ...opt, key: chipKeyStatus(opt.cls) }))
        });
      }
      for (const col of parseDraftCols()) {
        if (!['chip', 'multi_chip'].includes(col.type)) continue;
        groups.push({
          title: col.name, type: col.type === 'chip' ? '단일 칩' : '다중 칩',
          items: distinctCustomTags(col, data.entries || []).map(t => ({
            key: chipKeyCol(col.id, t), label: t, cls: 'tone-' + ruleTone(t)
          }))
        });
      }
      colorGroups.replaceChildren(...groups.map(({ title, type, items }) => {
        const edit = btn('색상 편집', () => openChipColorModal({
          title, items, dataObj: data,
          onSaved: () => { drawColorGroups(); onChipColorsSaved?.(); }
        }), 'sm');
        edit.setAttribute('aria-label', title + ' 칩 색상 편집');
        edit.disabled = !items.length;
        return h('div', { class: 'sr-color-group' },
          h('div', null, h('strong', null, title), h('small', { class: 'dim' }, type + ' · ' + items.length + '개')),
          h('div', { class: 'sr-color-samples' },
            items.slice(0, 8).map(t => smartChip(t.label, t.cls, { color: getChipColor(t.key, data), dot: t.dot })),
            items.length > 8 ? h('small', { class: 'dim' }, '+' + (items.length - 8)) : null,
            !items.length ? h('small', { class: 'dim' }, '표에 값을 추가하면 색상을 고를 수 있어요.') : null),
          edit);
      }));
    };

    const entryCount = Array.isArray(data.entries) ? data.entries.length : 0;
    const promiseCount = Array.isArray(data.promises) ? data.promises.length : 0;
    const colCount = scopeColumns(data, 'entries').length + scopeColumns(data, 'promises').length;

    const runClear = async (scope, resetColumns, confirmMsg, doneMsg) => {
      if (!await askSession(confirmMsg, '초기화', '데이터 초기화')) return;
      try {
        const res = (await api('session-record_clear', {
          method: 'POST',
          json: { scope, reset_columns: !!resetColumns }
        })).data;
        await load(true);
        toast(doneMsg(res));
        await onSaved();
      } catch (err) { toast(err.message, true); }
    };

    const clearEntriesBtn = btn(L`세션 기록 전체 초기화 (${entryCount}건)`, () => runClear(
      'entries', false,
      L`등록된 세션 기록 ${entryCount}건을 모두 삭제할까요?\n연동된 캘린더 일정도 함께 삭제되며 되돌릴 수 없어요.`,
      res => L`세션 기록 ${res.deleted_entries || 0}건을 초기화했어요.`
    ), 'sm danger');
    clearEntriesBtn.disabled = entryCount === 0;

    const clearPromisesBtn = btn(L`공수표 전체 초기화 (${promiseCount}건)`, () => runClear(
      'promises', false,
      L`등록된 공수표 ${promiseCount}건을 모두 삭제할까요? 되돌릴 수 없어요.`,
      res => L`공수표 ${res.deleted_promises || 0}건을 초기화했어요.`
    ), 'sm danger');
    clearPromisesBtn.disabled = promiseCount === 0;

    const clearAllBtn = btn(L('전체 초기화 (기록 · 공수표 · 추가 열)'), () => runClear(
      'all', true,
      L('세션 기록, 공수표, 추가한 표 열 구성을 모두 초기 상태로 되돌릴까요?\n연동된 캘린더 일정도 함께 삭제되며 되돌릴 수 없어요.'),
      res => L`세션 ${res.deleted_entries || 0}건 · 공수표 ${res.deleted_promises || 0}건 · 표 열 구성을 초기화했어요.`
    ), 'sm danger');
    clearAllBtn.disabled = entryCount === 0 && promiseCount === 0 && colCount === 0;

    const modeSel = h('select', { class: 'sr-in', 'aria-label': '기록 용도' },
      h('option', { value: 'trpg', selected: !GENERAL }, 'TRPG 세션'),
      h('option', { value: 'general', selected: GENERAL }, '범용 (소설 · 영화 등)'));
    const calSel = h('select', { class: 'sr-in', 'aria-label': '기본 연동 캘린더' },
      h('option', { value: '0' }, cals.length ? '캘린더 연동 안 함' : '등록된 캘린더 없음'),
      cals.map(c => h('option', { value: String(c.id), selected: c.id === curCalId }, `${c.title} (${c.slug})`)));
    const syncDefChk = h('input', { type: 'checkbox', checked: syncDefVal });
    const curCal = cals.find(c => c.id === curCalId);
    const fontSelect = h('select', { class: 'sr-in', 'aria-label': '글자 크기' },
      [8, 9, 10, 10.5, 11, 12, 13, 14].map(pt => h('option', {
        value: String(pt), selected: pt === (data.settings?.font_pt || 10.5)
      }, pt + 'pt' + (pt === 10.5 ? ' (기본)' : ''))));
    fontSelect.addEventListener('change', () => applyFont(fontSelect.closest('.sr-root'), fontSelect.value));
    const heightInput = h('input', {
      class: 'sr-in', type: 'number', min: '120', max: '2400', step: '1',
      placeholder: '자동', value: data.settings?.table_height || '', 'aria-label': '기본 표 높이 (px)'
    });
    const saveBtn = h('button', { type: 'submit', class: 'btn solid' }, '설정 저장');
    const selectSection = key => {
      if (key === 'colors') drawColorGroups();
      panel.querySelectorAll('[data-section]').forEach(el => { el.hidden = el.dataset.section !== key; });
      buttons.forEach(([id, el]) => {
        el.classList.toggle('solid', id === key);
        el.setAttribute('aria-pressed', String(id === key));
      });
    };
    const buttons = [['dashboard', '대시보드 관리'], ['columns', '표/열 관리'], ['colors', '칩 색상'], ['general', '캘린더 · 데이터']]
      .map(([key, label]) => [key, btn(label, () => selectSection(key), 'sm')]);
    buttons.forEach(([key, el]) => { el.dataset.menu = key; });
    const navigation = h('div', { class: 'sr-col-presets', role: 'group', 'aria-label': '설정 메뉴' }, buttons.map(([, el]) => el));
    const panel = h('form', {
      class: 'paper sr-settings-panel',
      'aria-label': L('세션 기록 설정'),
      onsubmit: async e => {
        e.preventDefault();
        const colsPayload = parseDraftCols();
        const widgetsPayload = readWidgets();
        saveBtn.disabled = true;
        try {
          const res = await api('session-record_settings_save', {
            method: 'POST',
            json: {
              mode: modeSel.value,
              cal_board_id: Number(calSel.value) || 0,
              cal_sync_default: syncDefChk.checked,
              dashboard: {
                total: dashChecks.total.checked,
                done: dashChecks.done.checked,
                time: dashChecks.time.checked,
                promises: dashChecks.promises.checked,
              },
              dashboard_style: selectedDashStyle,
              dashboard_colors: dashColors,
              font_pt: Number(fontSelect.value),
              table_height: Number(heightInput.value) || 0,
              columns: colsPayload,
              widgets: widgetsPayload,
            }
          });
          if (!res.data?.settings?.mode) throw new Error(OLD_API_MSG);
          if ((res.data.settings.mode === 'general') !== GENERAL) {
            toast('기록 용도를 바꿨어요.');
            await restart();
            return;
          }
          if (Number(heightInput.value) !== (data.settings?.table_height || 0)) localHeights.clear();
          await load(true);
          toast('설정을 저장했어요.');
          await onSaved();
        } catch (err) { toast(err.message, true); saveBtn.disabled = false; }
      }
    },
    h('div', { class: 'sr-pform-head' }, navigation, h('small', { class: 'dim' }, '변경 사항은 설정 저장을 누르면 적용돼요.')),
    h('div', { class: 'sr-set-sec' },
      h('label', { class: 'sr-font-setting' },
        h('span', { class: 'sr-set-title' }, '기록 용도'), modeSel,
        h('small', { class: 'dim' }, '화면에 쓰는 말과 추천 열이 바뀌어요. 저장된 기록은 그대로예요.'))),
    h('div', { 'data-section': 'dashboard', class: 'sr-set-sec' },
      h('div', { class: 'sr-set-title' }, '대시보드 스타일'),
      styleGrid,
      h('div', { class: 'sr-set-title' }, '대시보드 색상'),
      h('div', { class: 'sr-dash-palettes' }, paletteButtons,
        btn('기본색 복원', () => { dashColors = {}; paintDashColors(); preview(); }, 'sm')),
      colorFields),
    h('div', { 'data-section': 'dashboard', class: 'sr-set-sec' },
      h('div', { class: 'sr-set-title' }, '기본 대시보드 표시 항목'),
      h('div', { class: 'sr-toggle-grid' }, toggleCards)),
    h('div', { 'data-section': 'dashboard', class: 'sr-set-sec' },
      h('div', { class: 'sr-set-title' }, '맞춤 위젯 · 상단에 바로 미리보기'),
      widgetBtnRow,
      widgetListHost),
    h('div', { 'data-section': 'columns', class: 'sr-set-sec' },
      h('label', { class: 'sr-font-setting' },
        h('span', { class: 'sr-set-title' }, '글자 크기'), fontSelect,
        h('span', { class: 'sr-font-sample' }, L('세션 기록 · 공수표 123'))),
      h('div', { class: 'sr-font-setting' },
        h('label', { class: 'sr-height-field' }, h('span', { class: 'sr-set-title' }, '기본 표 높이'), heightInput, 'px'),
        btn('자동', () => { heightInput.value = ''; }, 'sm'),
        h('small', { class: 'dim' }, '120~2400px · 비워 두면 화면과 내용에 맞춰져요.')),
      h('div', { class: 'sr-set-title' }, '열 추가 및 유형 설정'),
      colListHost,
      presetRow),
    h('div', { 'data-section': 'colors', class: 'sr-set-sec' },
      h('div', { class: 'sr-set-title' }, '칩 색상'),
      h('small', { class: 'dim' }, '색상 편집에서 저장하면 바로 적용돼요. 새로 추가한 열은 설정 저장도 눌러 주세요.'),
      colorGroups),
    h('div', { 'data-section': 'general', class: 'sr-set-sec' },
      h('div', { class: 'sr-set-title' }, '캘린더 연동'),
      h('div', { class: 'sr-set-calrow' },
        calSel,
        curCal ? h('a', { class: 'btn sm', href: `../calendar/?calendar=${encodeURIComponent(curCal.slug)}` }, icon(SVG.cal), '캘린더 열기 ↗') : null),
      h('label', { class: 'sr-check-inline' }, syncDefChk, L('새 세션 추가 시 기본 연동 캘린더에 자동 등록'))),
    h('div', { 'data-section': 'general', class: 'sr-set-sec sr-danger-sec' },
      h('div', { class: 'sr-set-title' }, '데이터 초기화'),
      h('small', { class: 'dim' }, '잘못 가져온 데이터나 테스트 기록을 한 번에 비울 수 있어요. (삭제한 데이터와 연동 캘린더 일정은 복구할 수 없어요.)'),
      h('div', { class: 'sr-danger-row' }, clearEntriesBtn, clearPromisesBtn, clearAllBtn)),
    h('div', { class: 'sr-set-acts' }, btn('닫기', onClose), saveBtn));
    selectSection('dashboard');
    return panel;
  }
  function renderTopBar(data, tab, draft = null) {
    const baseData = data;
    if (draft) data = { ...data, settings: { ...data.settings, ...draft } };
    const st = data.stats || {};
    const prefs = getDashPrefs(data.settings);
    const dashStyle = getDashStyle(data.settings);
    const rawItems = DASH_ITEMS
      .filter(([key]) => prefs[key])
      .map(([, cls, label, getVal]) => [cls, label, getVal(st)]);

    const customWidgets = Array.isArray(data.settings?.widgets) ? data.settings.widgets : [];
    for (const w of customWidgets) {
      if (!w || !w.label) continue;
      rawItems.push(['kpi-custom', w.label, evalDashboardWidget(w, data.entries || [])]);
    }

    const kpiNodes = rawItems.map(([cls, label, valStr], idx) => {
      const idxStr = pad(idx + 1);
      return h('div', { class: `sr-kpi ${cls}`, 'data-idx': idxStr },
        h('div', { class: 'sr-kpi-meta' },
          h('span', { class: 'sr-kpi-idx' }, idxStr),
          h('span', { class: 'sr-kpi-lbl' },
            h('i', { class: 'sr-kpi-dot', 'aria-hidden': 'true' }),
            h('span', null, label))),
        h('strong', { class: 'sr-kpi-val' + (valStr.length > 4 ? ' sr-long-value' : ''), 'data-val': valStr }, renderKpiValueNodes(valStr, dashStyle)));
    });

    // 60칸을 1~5등분해 마지막 줄도 전체 폭을 채운다.
    for (const limit of [2, 3, 4, 5]) {
      const rows = Math.ceil(kpiNodes.length / limit);
      let start = 0;
      for (let row = 0; row < rows; row++) {
        const count = Math.ceil((kpiNodes.length - start) / (rows - row));
        for (let i = 0; i < count; i++) {
          const node = kpiNodes[start++];
          node.style.setProperty('--span-' + limit, String(60 / count));
        }
      }
    }
    const kpis = kpiNodes.length
      ? h('section', {
        class: `sr-kpis sr-dash-${dashStyle}`,
        'data-dash-style': dashStyle,
        'aria-label': L('세션 요약')
      }, kpiNodes)
      : null;

    if (kpis) {
      for (const key of Object.keys(DASH_COLOR_KEYS)) {
        const color = data.settings?.dashboard_colors?.[key];
        if (/^#[0-9a-f]{6}$/i.test(color || '')) kpis.style.setProperty('--dash-' + key, color);
      }
    }
    const tabs = h('nav', { class: 'tabs sr-tabs', 'aria-label': '보기 전환' },
      h('a', { class: 'tab' + (tab === 'entries' ? ' on' : ''), href: '#/', 'aria-current': tab === 'entries' ? 'page' : null },
        L('세션 기록'), h('em', null, String(st.total_entries || 0))),
      h('a', { class: 'tab' + (tab === 'promises' ? ' on' : ''), href: '#/promises', 'aria-current': tab === 'promises' ? 'page' : null },
        L('공수표 목록'), h('em', null, String(st.waiting_promises || 0))));

    const receiptBtn = h('button', {
      type: 'button',
      class: 'btn sm sr-receipt-btn',
      title: L('룰별 열 값 SUM/COUNT 영수증 조회'),
      onclick: () => openReceiptModal(baseData)
    }, icon(SVG.receipt), '영수증');

    const curCalId = Number(data.settings?.cal_board_id || 0);
    const curCal = curCalId > 0 ? (data.calendars || []).find(c => c.id === curCalId) : null;
    const calShortcut = curCal
      ? h('a', { class: 'btn sm', href: `../calendar/?calendar=${encodeURIComponent(curCal.slug)}`, title: `${curCal.title} 열기` }, icon(SVG.cal), '캘린더 ↗')
      : null;

    const rightBox = h('div', { class: 'sr-tabbar-right' }, receiptBtn, calShortcut);
    return h('div', { class: 'sr-top' }, kpis, h('div', { class: 'sr-tabbar' }, tabs, rightBox));
  }

  // ---------------------------------------------------------------- 인라인 편집 셀 도우미
  function editableTextCell(text, { placeholder = '—', inputType = 'text', value, maxLength = 200, listId, multiline = false, cls = '', renderDisplay, beforeEdit, onSave }) {
    const td = h('td', { class: 'sr-cell-edit ' + cls, title: S.admin ? '클릭해서 수정' : null });
    const displayNode = renderDisplay
      ? renderDisplay(text)
      : h('span', { class: 'sr-cell-val' + (!text ? ' dim' : '') }, text || placeholder);
    td.append(displayNode);
    if (!S.admin) return td;

    td.tabIndex = 0;
    let active = false;
    const startEdit = async () => {
      if (active) return;
      active = true;
      if (beforeEdit && !await beforeEdit()) { active = false; return; }
      if (!td.isConnected) return;
      const orig = String(value ?? '');
      const input = document.createElement(multiline ? 'textarea' : 'input');
      if (!multiline) input.type = inputType;
      input.className = 'sr-cell-in';
      input.value = orig;
      if (maxLength) input.maxLength = maxLength;
      if (listId) input.setAttribute('list', listId);
      if (multiline) input.rows = 2;

      let settled = false;
      const finish = async commit => {
        if (settled) return;
        settled = true;
        const next = input.value.trim();
        if (!commit || next === orig.trim()) {
          active = false;
          td.replaceChildren(displayNode);
          return;
        }
        input.disabled = true;
        try {
          await onSave(next);
        } catch (err) {
          active = false;
          toast(err.message, true);
          td.replaceChildren(displayNode);
        }
      };

      input.addEventListener('keydown', e => {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Escape') { e.preventDefault(); finish(false); }
        else if (e.key === 'Enter' && !multiline) { e.preventDefault(); finish(true); }
        else if (e.key === 'Enter' && multiline && (e.ctrlKey || e.metaKey)) { e.preventDefault(); finish(true); }
      });
      input.addEventListener('blur', () => finish(true));
      td.replaceChildren(input);
      input.focus({ preventScroll: true });
      if (!multiline && inputType !== 'date' && input.select) input.select();
    };
    td.addEventListener('click', e => { if (!e.target.closest('a,button')) startEdit(); });
    td.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === td) { e.preventDefault(); startEdit(); } });
    return td;
  }

  // ---------------------------------------------------------------- CSV / TSV 가져오기 패널
  const ENTRY_CORE_FIELDS = [
    ['', '무시'],
    ['title', L('시나리오 제목 *')],
    ['status', '상태'],
    ['rule', L('룰')],
    ['date', L('진행 날짜')],
    ['duration', '진행 시간 (통계용)'],
    ['note', '상세 메모 (본문)'],
  ];

  const PROMISE_FIELDS = [
    ['', '무시'],
    ['title', L('시나리오 제목 *')],
    ['rule', L('룰')],
    ['partner', L('함께할 멤버')],
    ...(GENERAL ? [] : [['role', '예정 역할']]),
    ['promised_at', L('약속일')],
    ['status', L('상태 (대기/청산)')],
    ['scenario_url', L('시나리오 링크')],
    ['note', '메모'],
  ];

  function getColumnSamples(dataRows, colIdx, limit = 3) {
    const out = [];
    const seen = new Set();
    for (const r of dataRows) {
      const raw = String(r[colIdx] ?? '').trim();
      if (!raw || seen.has(raw)) continue;
      seen.add(raw);
      const arr = Array.from(raw);
      out.push(arr.length > 26 ? arr.slice(0, 26).join('') + '…' : raw);
      if (out.length >= limit) break;
    }
    return out;
  }

  function guessColumnField(headerText, mode, existingCols = []) {
    const s = String(headerText || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!s) return '';
    if (/시나리오|제목|세션명|title|session|scenario(?!url|link|링크)/.test(s) && !/링크|url/.test(s)) return 'title';
    if (/룰|시스템|rule|system/.test(s)) return 'rule';
    if (GENERAL && /분류|매체|종류|category/.test(s)) return 'rule';
    if (/상태|진행여부|완주|청산|status|state/.test(s)) return 'status';
    if (mode === 'promises') {
      if (!GENERAL && /역할|포지션|담당|role|position/.test(s)) return 'role';
      if (/링크|주소|url|link/.test(s)) return 'scenario_url';
      if (/메모|후기|비고|감상|기록|코멘트|note|memo|comment|review/.test(s)) return 'note';
      if (/약속|예정일|날짜|일정|date/.test(s)) return 'promised_at';
      if (/멤버|사람|동탁|파트너|상대|gm|kp|pl|partner|member/.test(s)) return 'partner';
      return '';
    }
    if (/날짜|일시|진행일|플레이일|date|day/.test(s)) return 'date';
    if (/시간|플레이타임|소요|분|duration|time|hour/.test(s)) return 'duration';

    // 사용자 정의 열 이름 우선 매칭
    const matchCustom = (existingCols || []).find(c => c.name.trim().toLowerCase().replace(/\s+/g, '') === s);
    if (matchCustom) return `custom:${matchCustom.id}`;

    if (/gm|kp|pl|역할|포지션|담당|구분|role|position/.test(s)) return 'new:chip';
    if (/pc|캐릭터|탐사자|character/.test(s)) return 'new:text';
    if (/툴|플랫폼|매체|vtt|tool|platform/.test(s)) return 'new:chip';
    if (/멤버|참여|동탁|인원|함께|member|player/.test(s)) return 'new:multi_chip';
    if (/링크|주소|url|link/.test(s)) return 'new:url';
    if (/메모|후기|비고|감상|기록|코멘트|note|memo|comment|review/.test(s)) return 'new:text';
    return '';
  }

  function renderImportPanel(mode, data, onDone, onClose) {
    const isPromises = mode === 'promises';
    const existingCols = (data.settings && Array.isArray(data.settings.columns)) ? data.settings.columns : [];
    const panel = h('section', { class: 'paper sr-import-panel', 'aria-label': 'CSV 가져오기' });
    const statusSel = h('select', { class: 'sr-in' },
      ['done', 'playing', 'planned', 'dropped'].map(s => h('option', { value: s, selected: s === 'done' }, `기본 상태: ${STATUS_LABEL[s]}`)));
    const calChk = h('input', { type: 'checkbox', checked: false });
    const hasHeaderChk = h('input', { type: 'checkbox', checked: true });
    const pasteArea = h('textarea', {
      class: 'sr-in sr-import-paste', rows: '4',
      placeholder: '또는 구글 시트 / 엑셀에서 표 범위를 복사해 여기에 붙여넣기 (Ctrl+V)'
    });
    const fileInput = h('input', { type: 'file', accept: '.csv,.tsv,.txt,text/csv,text/tab-separated-values', hidden: true });
    const mapHost = h('div');
    const prevHost = h('div');
    const actBar = h('div', { class: 'sr-import-acts' });

    let rawText = '';
    let parsedRows = [];
    let colMap = [];
    let newNames = [];
    let checkedRows = [];

    const buildEntryOptionNodes = curVal => {
      const nodes = ENTRY_CORE_FIELDS.map(([val, label]) =>
        h('option', { value: val, selected: curVal === val }, label));
      if (existingCols.length) {
        nodes.push(h('optgroup', { label: '내 표 열에 넣기' },
          existingCols.map(c => h('option', {
            value: `custom:${c.id}`,
            selected: curVal === `custom:${c.id}`
          }, `${c.name} (${COL_TYPE_LABEL[c.type] || c.type})`))));
      }
      nodes.push(h('optgroup', { label: '+ 새 열로 자동 추가' },
        COL_TYPES.map(([tVal, tLbl]) => h('option', {
          value: `new:${tVal}`,
          selected: curVal === `new:${tVal}`
        }, `+ 새 열: ${tLbl}`))));
      return nodes;
    };

    const activeCustomSpecs = () => {
      const list = [];
      colMap.forEach((f, idx) => {
        if (!f) return;
        if (f.startsWith('custom:')) {
          const cid = f.slice(7);
          const col = existingCols.find(c => c.id === cid);
          if (col) list.push({ idx, mapKey: f, col });
        } else if (f.startsWith('new:')) {
          const t = f.slice(4);
          const nm = (newNames[idx] || '').trim() || `추가 열 ${idx + 1}`;
          list.push({ idx, mapKey: f, col: { id: `new_${idx}`, name: nm, type: t, options: [] }, isNew: true });
        }
      });
      return list;
    };

    const buildMappedItem = (row, colSpecs) => {
      const bag = {};
      colMap.forEach((f, idx) => {
        if (!f || f.startsWith('custom:') || f.startsWith('new:')) return;
        const val = String(row[idx] ?? '').trim();
        if (!val) return;
        bag[f] = bag[f] ? (bag[f] + (f === 'note' ? '\n' : ', ') + val) : val;
      });
      const title = clampStr(bag.title || '', 200);
      if (!title) return null;
      if (isPromises) {
        return {
          title,
          rule: clampStr(bag.rule || '', 80),
          partner: clampStr(bag.partner || '', 200),
          role: parseRole(bag.role, true),
          promised_at: extractOneDate(bag.promised_at || ''),
          status: parsePromiseStatus(bag.status),
          scenario_url: cleanUrl(bag.scenario_url),
          note: clampStr(bag.note || '', 3000),
        };
      }
      const rounds = parseDateList(bag.date || '');
      const durMin = parseDurationText(bag.duration || '');
      const useManual = durMin > 0 || !rounds.length;
      const customPreview = {};
      for (const spec of (colSpecs || [])) {
        const rawCell = row[spec.idx];
        const parsed = parseCustomCellValue(spec.col, rawCell);
        if (parsed !== '' && parsed !== false && !(Array.isArray(parsed) && !parsed.length)) {
          customPreview[spec.col.id] = parsed;
        }
      }
      return {
        title,
        rule: clampStr(bag.rule || '', 80),
        status: parseStatus(bag.status, statusSel.value),
        role: '',
        dates: rounds,
        manual_minutes: useManual,
        total_minutes: durMin,
        members: '',
        pcs: '',
        tool: '',
        scenario_url: '',
        note: clampStr(bag.note || '', 10000),
        custom: customPreview,
        color: (data.palette && data.palette[0]) || '#BFD7FF',
      };
    };

    const drawPreview = () => {
      if (!parsedRows.length) {
        mapHost.replaceChildren();
        prevHost.replaceChildren();
        actBar.replaceChildren(btn('닫기', onClose, ''));
        return;
      }
      const dataRows = hasHeaderChk.checked ? parsedRows.slice(1) : parsedRows;
      const colSpecs = isPromises ? [] : activeCustomSpecs();
      if (checkedRows.length !== dataRows.length) {
        checkedRows = dataRows.map(r => !!buildMappedItem(r, colSpecs));
      }

      const headers = parsedRows[0] || [];
      mapHost.replaceChildren(
        h('div', { class: 'sr-map-title' }, '컬럼 매핑 확인 (각 열의 실제 데이터 예시를 보고 연결할 변수 타입을 선택하세요)'),
        h('div', { class: 'sr-map-grid' }, headers.map((head, idx) => {
          const samples = getColumnSamples(dataRows, idx, 3);
          const curMap = colMap[idx] || '';
          const sel = h('select', { class: 'sr-in', 'aria-label': `${idx + 1}열 매핑` },
            isPromises
              ? PROMISE_FIELDS.map(([val, label]) => h('option', { value: val, selected: curMap === val }, label))
              : buildEntryOptionNodes(curMap));

          sel.addEventListener('change', () => {
            colMap[idx] = sel.value;
            if (sel.value.startsWith('new:') && !newNames[idx]) {
              newNames[idx] = (hasHeaderChk.checked ? String(head || '').trim() : '') || `열 ${idx + 1}`;
            }
            const nextSpecs = isPromises ? [] : activeCustomSpecs();
            checkedRows = dataRows.map(r => !!buildMappedItem(r, nextSpecs));
            drawPreview();
          });

          const isNew = !isPromises && curMap.startsWith('new:');
          const newNameIn = isNew ? h('input', {
            class: 'sr-in sr-map-newname', type: 'text', maxlength: '40',
            value: newNames[idx] || '', placeholder: '추가할 열 이름',
            'aria-label': `${idx + 1}열 새 열 이름`,
            oninput: () => { newNames[idx] = newNameIn.value; },
            onchange: () => drawPreview(),
          }) : null;

          const colTitle = hasHeaderChk.checked ? (String(head || '').trim() || `열 ${idx + 1}`) : `열 ${idx + 1}`;
          return h('div', { class: 'sr-map-cell' },
            h('div', { class: 'sr-map-head' },
              h('span', { class: 'sr-map-colname', title: colTitle }, colTitle),
              h('em', { class: 'sr-map-idx' }, `#${idx + 1}`)),
            h('div', { class: 'sr-map-samples', title: '실제 데이터 샘플' },
              samples.length
                ? samples.map(sv => h('span', { class: 'sr-map-sample' }, sv))
                : h('span', { class: 'sr-map-sample dim' }, '(빈 열)')),
            sel,
            newNameIn);
        })));

      const mappedList = dataRows.map(r => buildMappedItem(r, colSpecs));
      const selectedCount = mappedList.filter((item, i) => item && checkedRows[i]).length;

      const allBox = h('input', {
        type: 'checkbox',
        checked: selectedCount > 0 && selectedCount === mappedList.filter(Boolean).length,
        onchange: () => {
          checkedRows = mappedList.map(item => !!item && allBox.checked);
          drawPreview();
        }
      });

      const showDurCol = !isPromises && colMap.includes('duration');
      const prevRows = dataRows.slice(0, 100).map((r, i) => {
        const item = mappedList[i];
        const cb = h('input', {
          type: 'checkbox',
          checked: !!item && checkedRows[i],
          disabled: !item,
          onchange: () => { checkedRows[i] = cb.checked; syncSubmitCount(); }
        });
        if (!item) {
          const skipCols = isPromises ? 5 : (4 + (showDurCol ? 1 : 0) + colSpecs.length);
          return h('tr', { class: 'dim' },
            h('td', null, cb),
            h('td', { colspan: String(skipCols) }, '제목이 비어 있어 건너뜁니다.'));
        }
        if (isPromises) {
          return h('tr', null,
            h('td', null, cb),
            h('td', null, smartChip(PROMISE_STATUS[item.status] || item.status, `pst-${item.status}`, { dot: true })),
            h('td', null, item.rule ? smartChip(item.rule, `sr-rule-chip tone-${ruleTone(item.rule)}`, { color: getChipColor(chipKeyRule(item.rule), data) }) : '—'),
            h('td', null, item.title),
            h('td', null, item.partner || '—'),
            h('td', null, item.promised_at || '—'));
        }
        return h('tr', null,
          h('td', null, cb),
          h('td', null, smartChip(STATUS_LABEL[item.status] || item.status, `st-${item.status}`, { dot: true })),
          h('td', null, item.rule ? smartChip(item.rule, `sr-rule-chip tone-${ruleTone(item.rule)}`, { color: getChipColor(chipKeyRule(item.rule), data) }) : '—'),
          h('td', null, item.title),
          h('td', null, item.dates.map(d => formatRoundDate(d, false)).join(', ') || '—'),
          showDurCol ? h('td', null, item.total_minutes ? formatDuration(item.total_minutes) : '—') : null,
          ...colSpecs.map(sp => {
            const v = item.custom[sp.col.id];
            if (sp.col.type === 'chip' && v) return h('td', null, smartChip(v, `tone-${ruleTone(v)}`, { color: getChipColor(chipKeyCol(sp.col.id, v), data) }));
            if (sp.col.type === 'multi_chip' && Array.isArray(v) && v.length) {
              return h('td', null, h('div', { class: 'sr-multi-chips' }, v.map(t => smartChip(t, `tone-${ruleTone(t)}`, { color: getChipColor(chipKeyCol(sp.col.id, t), data) }))));
            }
            if (sp.col.type === 'checkbox') return h('td', null, v ? '✓' : '—');
            return h('td', null, formatCustomValue(sp.col, v) || '—');
          }));
      });

      prevHost.replaceChildren(
        h('div', { class: 'sr-prev-meta' },
          h('span', null, `총 ${dataRows.length}행 중 유효 ${mappedList.filter(Boolean).length}건` + (dataRows.length > 100 ? ' (미리보기는 상위 100행 표시)' : ''))),
        h('div', { class: 'sr-prev-wrap' },
          h('table', { class: 'sr-table sr-prev-table' },
            h('thead', null, isPromises
              ? h('tr', null, h('th', null, allBox), h('th', null, '상태'), h('th', null, L('룰')), h('th', null, '제목'), h('th', null, L('멤버')), h('th', null, L('약속일')))
              : h('tr', null,
                h('th', null, allBox),
                h('th', null, '상태'),
                h('th', null, L('룰')),
                h('th', null, '제목'),
                h('th', null, '날짜'),
                showDurCol ? h('th', null, '시간') : null,
                ...colSpecs.map(sp => h('th', null, sp.col.name, sp.isNew ? h('em', { class: 'sr-prev-new' }, 'NEW') : null)))),
            h('tbody', null, prevRows))));

      const submitBtn = btn(`${selectedCount}건 한 번에 가져오기`, async () => {
        const chosenEntries = [];
        mappedList.forEach((item, i) => {
          if (item && checkedRows[i]) chosenEntries.push({ item, rawRow: dataRows[i] });
        });
        if (!chosenEntries.length) { toast('가져올 행을 하나 이상 선택해 주세요.', true); return; }
        submitBtn.disabled = true;
        try {
          if (!isPromises) {
            const nextCols = existingCols.map(c => ({ ...c, options: (c.options || []).slice() }));
            let colsChanged = false;
            const resolvedSpecId = {};

            for (const sp of colSpecs) {
              if (sp.isNew) {
                const newId = makeColId();
                const colObj = { id: newId, name: sp.col.name.slice(0, 40), type: sp.col.type, options: [] };
                nextCols.push(colObj);
                resolvedSpecId[sp.col.id] = colObj;
                colsChanged = true;
              } else {
                const target = nextCols.find(c => c.id === sp.col.id);
                if (target) resolvedSpecId[sp.col.id] = target;
              }
            }

            const finalItems = chosenEntries.map(({ item }) => {
              const outCustom = {};
              for (const sp of colSpecs) {
                const realCol = resolvedSpecId[sp.col.id];
                if (!realCol) continue;
                const val = item.custom[sp.col.id];
                if (val === undefined || val === '' || val === false) continue;
                outCustom[realCol.id] = val;
                if (realCol.type === 'chip' && typeof val === 'string' && !realCol.options.includes(val) && realCol.options.length < 60) {
                  realCol.options.push(val);
                  colsChanged = true;
                } else if (realCol.type === 'multi_chip' && Array.isArray(val)) {
                  for (const t of val) {
                    if (!realCol.options.includes(t) && realCol.options.length < 60) {
                      realCol.options.push(t);
                      colsChanged = true;
                    }
                  }
                }
              }
              return { ...item, custom: outCustom };
            });

            if (colsChanged) {
              await api('session-record_settings_save', { method: 'POST', json: { columns: nextCols.slice(0, 25) } });
            }

            let totalImported = 0, totalSkipped = 0;
            for (let i = 0; i < finalItems.length; i += 300) {
              const chunk = finalItems.slice(i, i + 300);
              const res = (await api('session-record_bulk_save', {
                method: 'POST',
                json: { items: chunk, cal_sync: calChk.checked, cal_board_id: Number(data.settings?.cal_board_id || 0) }
              })).data;
              totalImported += res.imported || 0;
              totalSkipped += res.skipped || 0;
            }
            toast(`${totalImported}건 가져왔어요.` + (totalSkipped ? ` (${totalSkipped}건 건너뜀)` : ''));
            await onDone();
            return;
          }

          let totalImported = 0, totalSkipped = 0;
          const pChosen = chosenEntries.map(x => x.item);
          for (let i = 0; i < pChosen.length; i += 300) {
            const chunk = pChosen.slice(i, i + 300);
            const res = (await api('session-record_promise_bulk_save', {
              method: 'POST', json: { items: chunk }
            })).data;
            totalImported += res.imported || 0;
            totalSkipped += res.skipped || 0;
          }
          toast(`${totalImported}건 가져왔어요.` + (totalSkipped ? ` (${totalSkipped}건 건너뜀)` : ''));
          await onDone();
        } catch (err) { toast(err.message, true); submitBtn.disabled = false; }
      }, 'solid');

      const syncSubmitCount = () => {
        const n = mappedList.filter((item, i) => item && checkedRows[i]).length;
        submitBtn.textContent = `${n}건 한 번에 가져오기`;
      };

      const resetInputBtn = btn('입력 초기화', () => {
        pasteArea.value = '';
        rawText = '';
        parsedRows = [];
        colMap = [];
        newNames = [];
        checkedRows = [];
        drawPreview();
      }, '');

      actBar.replaceChildren(btn('닫기', onClose, ''), resetInputBtn, submitBtn);
    };

    const parseInput = text => {
      rawText = text;
      parsedRows = parseCSVText(rawText);
      const maxCols = parsedRows.reduce((m, r) => Math.max(m, r.length), 0);
      const firstRow = parsedRows[0] || [];
      colMap = Array.from({ length: maxCols }, (_, i) => hasHeaderChk.checked ? guessColumnField(firstRow[i], mode, existingCols) : (i === 0 ? 'title' : ''));
      const usedSingle = new Set();
      colMap = colMap.map(f => {
        if (!f || f === 'note' || f.startsWith('new:')) return f;
        if (usedSingle.has(f)) return '';
        usedSingle.add(f);
        return f;
      });
      newNames = Array.from({ length: maxCols }, (_, i) =>
        hasHeaderChk.checked ? (String(firstRow[i] ?? '').trim() || `열 ${i + 1}`) : `열 ${i + 1}`);
      checkedRows = [];
      drawPreview();
    };

    const handleFile = async file => {
      if (!file) return;
      try {
        const txt = await readUploadedCSV(file);
        pasteArea.value = txt;
        parseInput(txt);
      } catch (err) { toast('파일을 읽지 못했어요: ' + err.message, true); }
    };

    fileInput.addEventListener('change', () => { handleFile(fileInput.files[0]); fileInput.value = ''; });
    pasteArea.addEventListener('input', () => parseInput(pasteArea.value));
    hasHeaderChk.addEventListener('change', () => parseInput(rawText));
    statusSel.addEventListener('change', drawPreview);

    const dropzone = h('button', {
      type: 'button', class: 'sr-dropzone',
      onclick: () => fileInput.click(),
      ondragover: e => { e.preventDefault(); dropzone.classList.add('over'); },
      ondragleave: () => dropzone.classList.remove('over'),
      ondrop: e => { e.preventDefault(); dropzone.classList.remove('over'); handleFile(e.dataTransfer?.files?.[0]); }
    },
    h('strong', null, icon(SVG.upload), ' CSV · TSV 파일 선택 또는 여기로 끌어다 놓기'),
    h('span', { class: 'dim' }, '구글 스프레드시트 · 엑셀 CSV (UTF-8 / EUC-KR 자동 인식) 지원'));

    panel.append(
      h('div', { class: 'sr-pform-head' },
        h('strong', null, isPromises ? L('공수표 목록 CSV / 시트 가져오기') : L('세션 기록 CSV / 시트 가져오기')),
        h('small', { class: 'dim' }, '시트에서 복사한 표를 그대로 붙여넣거나 .csv 파일을 올리면 컬럼을 자동으로 맞춰 줘요.')),
      fileInput,
      dropzone,
      pasteArea,
      h('div', { class: 'sr-import-opts' },
        h('label', { class: 'sr-check-inline' }, hasHeaderChk, '첫 번째 줄은 컬럼 제목(헤더)이에요'),
        !isPromises ? statusSel : null,
        (!isPromises && Number(data.settings?.cal_board_id || 0) > 0)
          ? h('label', { class: 'sr-check-inline' }, calChk, '가져올 때 연동 캘린더에도 자동 등록')
          : null),
      mapHost,
      prevHost,
      actBar);

    drawPreview();
    return panel;
  }

  // ---------------------------------------------------------------- 세션 기록 표
  function renderCustomCell(entry, col, allEntries, data, patchEntry, onColorChange, scope = 'entries') {
    const customMap = entry.custom && typeof entry.custom === 'object' ? entry.custom : {};
    const curVal = customMap[col.id];
    const saveVal = async (nextVal, newTags = []) => {
      if (newTags.length) await addOptionsToColumn(data, col.id, newTags, scope);
      await patchEntry(entry, 'c:' + col.id, nextVal);
    };

    if (col.type === 'checkbox') {
      const checked = !!curVal;
      if (!S.admin) return h('td', { class: 'sr-td-chk' }, checked ? '✓' : '—');
      const cb = h('input', {
        type: 'checkbox', checked, 'aria-label': col.name,
        onchange: () => saveVal(cb.checked).catch(e => { cb.checked = checked; toast(e.message, true); })
      });
      return h('td', { class: 'sr-td-chk' }, cb);
    }

    if (col.type === 'chip') {
      const val = typeof curVal === 'string' ? curVal : '';
      const valClr = val ? getChipColor(chipKeyCol(col.id, val), data) : '';
      if (!S.admin) {
        return h('td', null, val ? smartChip(val, `tone-${ruleTone(val)}`, { color: valClr }) : h('span', { class: 'dim' }, '—'));
      }
      const chipBtn = smartChip(val || '—', val ? `tone-${ruleTone(val)}` : 'role-empty', {
        interactive: true, chevron: true, title: `${col.name} 선택`, color: valClr,
        onclick: () => openCustomChipPicker(chipBtn, col, allEntries, val, (next, isNewOpt) => {
          saveVal(next, isNewOpt && next ? [next] : []).catch(e => toast(e.message, true));
        }, { dataObj: data, onColorChange })
      });
      return h('td', null, chipBtn);
    }

    if (col.type === 'multi_chip') {
      const arr = Array.isArray(curVal) ? curVal : [];
      if (!S.admin) {
        return h('td', null, arr.length
          ? h('div', { class: 'sr-multi-chips' }, arr.map(t => smartChip(t, `tone-${ruleTone(t)}`, { color: getChipColor(chipKeyCol(col.id, t), data) })))
          : h('span', { class: 'dim' }, '—'));
      }
      const trigger = h('button', {
        type: 'button', class: 'sr-multi-trigger', title: `${col.name} 편집`,
        onclick: () => openMultiChipPicker(trigger, col, allEntries, arr, (nextArr, addedNew) => {
          saveVal(nextArr, addedNew).catch(e => toast(e.message, true));
        }, { dataObj: data, onColorChange })
      },
      arr.length
        ? h('div', { class: 'sr-multi-chips' }, arr.map(t => smartChip(t, `tone-${ruleTone(t)}`, { color: getChipColor(chipKeyCol(col.id, t), data) })))
        : h('span', { class: 'dim' }, '+ 선택'));
      return h('td', null, trigger);
    }

    const raw = String(curVal ?? '');
    const isDate = col.type === 'date';
    const isUrl = col.type === 'url';
    const cls = isDate ? 'sr-td-date' : isUrl ? 'sr-td-url' : col.type === 'number' ? 'sr-td-num' : 'sr-td-custom-txt';
    return editableTextCell(isDate ? dotDate(raw) : raw, {
      value: raw, cls, maxLength: isUrl ? 2048 : col.type === 'number' ? 20 : 2000,
      inputType: isDate && !raw.includes('~') ? 'date' : isUrl ? 'url' : 'text',
      multiline: col.type === 'text' && raw.includes('\n'),
      renderDisplay: isUrl && raw ? () => h('span', { class: 'sr-link-cell' },
        S.admin ? h('span', null, '주소 수정') : null,
        h('a', { class: 'sr-ext-link', href: raw, target: '_blank', rel: 'noopener noreferrer' }, '링크 ↗')) : null,
      onSave: v => saveVal(v)
    });
  }

  function dateCellEditor(entry, save) {
    const text = scheduleSummary(entry);
    const dates = entry.dates || [];
    if (!S.admin) return h('td', { class: 'sr-td-date' }, text || '—');
    if (dates.length <= 1 && !dates[0]?.end_date && (!dates.length || dates[0].all_day)) {
      return editableTextCell(text, {
        inputType: 'date', value: dates[0]?.date || '', cls: 'sr-td-date',
        onSave: async date => {
          if (!date && dates[0]?.cal_event_id && !await askSession('연동된 캘린더 일정도 삭제돼요. 날짜를 지울까요?', '날짜 지우기', L('진행 날짜'))) {
            throw new Error('날짜를 유지했어요.');
          }
          return save(date ? [{ ...(dates[0] || { all_day: true }), date }] : []);
        }
      });
    }
    const trigger = h('button', { type: 'button', class: 'sr-date-trigger', onclick: () => {
      const draft = dates.map(d => ({ ...d }));
      const fields = draft.map((round, index) => {
        const field = (key, label, type = 'date') => h('input', {
          class: 'sr-pop-in', type, value: round[key] || '', 'aria-label': (index + 1) + '회차 ' + label,
          oninput: e => { round[key] = e.target.value; }
        });
        return h('div', { class: 'sr-date-round' }, h('strong', null, (index + 1) + '회차'),
          h('div', null, field('date', '시작일'), field('end_date', '종료일')),
          round.all_day ? null : h('div', null, field('start_time', '시작 시간', 'time'), field('end_time', '종료 시간', 'time')));
      });
      const apply = btn('적용', async () => {
        if (draft.some(r => !r.date || (r.end_date && r.end_date < r.date) || (!r.all_day && (!r.start_time || !r.end_time)))) {
          toast('회차 날짜와 시간을 확인해 주세요.', true); return;
        }
        apply.disabled = true;
        try {
          if (JSON.stringify(draft) !== JSON.stringify(dates)) await save(draft);
          if (activePopover?.anchor === trigger) closeActivePopover();
        } catch (err) { toast(err.message, true); apply.disabled = false; }
      }, 'sm solid');
      mountPopover(trigger, h('div', { class: 'sr-popover sr-date-pop', role: 'dialog', 'aria-label': L('진행 날짜 수정') },
        fields, h('div', { class: 'sr-set-acts' }, btn('취소', closeActivePopover, 'sm'), apply)));
    } }, text);
    return h('td', { class: 'sr-td-date' }, trigger);
  }

  function preserveScroll(host, render) {
    const old = host.querySelector('.sr-table-wrap');
    const x = old?.scrollLeft || 0, y = old?.scrollTop || 0;
    const pageX = window.scrollX, pageY = window.scrollY;
    render();
    const next = host.querySelector('.sr-table-wrap');
    if (old && next) {
      next.scrollLeft = x;
      next.scrollTop = y;
      if (window.scrollX !== pageX || window.scrollY !== pageY) window.scrollTo({ left: pageX, top: pageY, behavior: 'instant' });
    }
  }

  // 개인 조절값은 이 페이지에서만 유지하고 게시판 설정에는 쓰지 않는다.
  const localHeights = new Map();
  function tableHeightBar(wrap, scope, defaultHeight) {
    const key = BOARD + ':' + scope;
    const grip = h('button', {
      type: 'button', class: 'sr-height-grip',
      'aria-label': '표 높이 조절', title: '위아래로 드래그하거나 방향키로 높이 조절 · 두 번 클릭하면 기본 높이'
    });
    const readout = h('span', { class: 'sr-height-value' });
    const restore = btn('기본 높이', () => apply(0), 'sm sr-height-reset');
    const apply = value => {
      if (value) localHeights.set(key, Math.max(120, Math.min(2400, Math.round(value))));
      else localHeights.delete(key);
      const height = localHeights.get(key) || defaultHeight;
      wrap.style.height = height ? height + 'px' : '';
      wrap.classList.toggle('sr-height-fixed', !!height);
      readout.textContent = height ? height + 'px' : '자동';
      restore.disabled = !localHeights.has(key);
    };
    let drag;
    grip.addEventListener('pointerdown', e => {
      if (drag || e.button !== 0) return;
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, y: e.pageY, height: wrap.offsetHeight, before: localHeights.get(key) };
    });
    grip.addEventListener('pointermove', e => {
      if (drag?.id === e.pointerId) apply(Math.max(120, drag.height + e.pageY - drag.y));
    });
    grip.addEventListener('pointerup', e => { if (drag?.id === e.pointerId) drag = null; });
    grip.addEventListener('lostpointercapture', e => {
      if (drag?.id !== e.pointerId) return;
      apply(drag.before);
      drag = null;
    });
    grip.addEventListener('dblclick', () => apply(0));
    grip.addEventListener('keydown', e => {
      if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      apply(Math.max(120, wrap.offsetHeight + (e.key === 'ArrowDown' ? 20 : -20)));
    });
    grip.addEventListener('click', e => { if (!e.detail) apply(wrap.offsetHeight + 20); });
    apply(localHeights.get(key));
    return h('div', { class: 'sr-height-bar' }, readout, grip, restore);
  }

  // 너비를 조절하지 않는 고정 열 (순서 핸들)
  const FIXED_COL_W = { handle: 32 };
  function sizedTable(data, scope, allKeys, suggestions, table) {
    const hidden = viewHiddenCols(data, scope);
    for (const row of Array.from(table.rows)) if (!row.cells[0]?.dataset.col) tagRow(row, allKeys, hidden);
    const keys = allKeys.filter(k => !hidden.has(k));
    const headers = Array.from(table.tHead.rows[0].cells);
    const cols = keys.map(() => h('col'));
    table.prepend(h('colgroup', null, cols));
    const wrap = h('div', { class: 'sr-table-wrap' }, suggestions, table);
    const saved = data.settings.column_widths?.[scope] || {};
    const clamp = value => Math.max(64, Math.min(1600, Math.round(value)));
    let widths = Object.keys(saved).length ? keys.map(key => FIXED_COL_W[key] || saved[key] || 140) : null;
    const apply = values => {
      table.classList.toggle('sr-fixed', !!values);
      table.style.width = values ? values.reduce((sum, w) => sum + w, 0) + 'px' : '';
      cols.forEach((col, i) => { col.style.width = values ? values[i] + 'px' : ''; });
    };
    apply(widths);
    const heightBar = tableHeightBar(wrap, scope, data.settings.table_height);
    if (!S.admin) return h('div', { class: 'sr-sized-table' }, wrap, heightBar);

    const hint = h('span', { 'aria-live': 'polite' });
    const reset = btn('자동 너비로 복원', () => save(null), 'sm');
    let saving = false;
    let drag = null;
    const update = () => {
      reset.disabled = !widths || saving;
      hint.textContent = saving ? '너비 저장 중…' : '열 제목 오른쪽 경계를 드래그하면 너비가 저장돼요.';
    };
    const measure = () => widths || headers.map((th, i) => FIXED_COL_W[keys[i]] || clamp(th.getBoundingClientRect().width));
    const save = async next => {
      if (saving) return;
      saving = true;
      update();
      apply(next);
      const values = next ? Object.fromEntries(keys.map((k, i) => [k, next[i]]).filter(([k]) => !FIXED_COL_W[k])) : {};
      try {
        await api('session-record_settings_save', {
          method: 'POST', json: { column_widths: { [scope]: values } }
        });
        widths = next;
        data.settings.column_widths = { ...data.settings.column_widths, [scope]: values };
      } catch (err) {
        apply(widths);
        toast('너비 저장 실패 · ' + err.message, true);
      } finally {
        saving = false;
        update();
      }
    };
    headers.forEach((th, i) => {
      if (FIXED_COL_W[keys[i]]) return;
      const label = th.querySelector('.sr-th-lbl')?.textContent || th.textContent;
      const grip = h('button', {
        type: 'button', class: 'sr-resizer', title: '드래그 또는 좌우 방향키로 너비 조절',
        'aria-label': label + ' 열 너비 조절',
        onpointerdown: e => {
          if (saving || drag || e.button !== 0) return;
          e.preventDefault();
          closeActivePopover();
          grip.setPointerCapture(e.pointerId);
          drag = { id: e.pointerId, start: e.clientX, base: measure(), next: null };
          grip.classList.add('active');
        },
        onpointermove: e => {
          if (drag?.id !== e.pointerId) return;
          const next = drag.base.slice();
          next[i] = clamp(next[i] + e.clientX - drag.start);
          drag.next = next;
          apply(next);
          hint.textContent = label + ' · ' + next[i] + 'px';
        },
        onpointerup: e => {
          if (drag?.id !== e.pointerId) return;
          const { next, base } = drag;
          drag = null;
          grip.classList.remove('active');
          if (next && next[i] !== base[i]) save(next);
          else { apply(widths); update(); }
        },
        onlostpointercapture: e => {
          if (drag?.id !== e.pointerId) return;
          drag = null;
          grip.classList.remove('active');
          apply(widths);
          update();
        },
        onkeydown: e => {
          if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
          e.preventDefault();
          if (saving || drag) return;
          const next = measure().slice();
          next[i] = clamp(next[i] + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 1 : 10));
          save(next);
        }
      });
      th.append(grip);
    });
    update();
    return h('div', { class: 'sr-sized-table' }, h('div', { class: 'sr-width-tools' }, hint, reset), wrap, heightBar);
  }

  // 사용자 정의 열 머리글(필터·정렬·열 관리 팝오버). 세션 기록 표와 공수표 표가 함께 쓴다.
  function buildCustomThs({ cols, all, f, defSort, data, scope, onFilterChange, redraw, onOpenColSettings }) {
    const setField = (key, val) => { f[key] = val; onFilterChange(); };
    const setCustomFilter = (colId, val) => {
      if (val) f.custom[colId] = val;
      else delete f.custom[colId];
      onFilterChange();
    };
    return cols.map(col => {
      const fVal = f.custom[col.id] || '';
      const isDesc = f.sort === `c_desc:${col.id}`;
      const isAsc = f.sort === `c_asc:${col.id}`;
      const sortTag = isDesc ? '↓' : (isAsc ? '↑' : '');
      const adminFooter = () => {
        if (!S.admin) return null;
        const isChipCol = col.type === 'chip' || col.type === 'multi_chip';
        return h('div', { class: 'sr-pop-footer' },
          isChipCol ? h('button', {
            type: 'button', class: 'btn sm',
            onclick: () => {
              closeActivePopover();
              const tags = distinctCustomTags(col, all);
              openChipColorModal({
                title: col.name,
                items: tags.map(t => ({ key: chipKeyCol(col.id, t), label: t, cls: `tone-${ruleTone(t)}` })),
                dataObj: data,
                onSaved: () => onFilterChange()
              });
            }
          }, '칩 색상') : null,
          h('button', {
            type: 'button', class: 'btn sm',
            onclick: () => { closeActivePopover(); if (onOpenColSettings) onOpenColSettings(); }
          }, '열 설정'),
          h('button', {
            type: 'button', class: 'btn sm danger',
            onclick: async () => {
              closeActivePopover();
              if (!await askSession(`“${col.name}” 열을 표에서 숨길까요? (설정의 표 열 관리에서 다시 추가할 수 있어요.)`, '열 숨기기', '열 숨기기 확인')) return;
              try {
                await saveBoardColumns(cols.filter(c => c.id !== col.id), `“${col.name}” 열을 삭제했어요.`, scope);
                delete f.custom[col.id];
                if (f.sort === `c_desc:${col.id}` || f.sort === `c_asc:${col.id}`) f.sort = defSort;
                redraw();
              } catch (e) { toast(e.message, true); }
            }
          }, '열 삭제'));
      };

      if (col.type === 'chip' || col.type === 'multi_chip') {
        const tags = distinctCustomTags(col, all);
        return filterableTh(col.name, {
          active: !!fVal,
          spec: {
            title: `${col.name} 필터`, kind: 'chips', value: fVal, hasActive: !!fVal,
            onReset: () => setCustomFilter(col.id, ''),
            onChange: v => setCustomFilter(col.id, v),
            adminFooter,
            options: [
              { value: '', label: '전체', count: all.length },
              ...tags.map(t => ({
                value: t,
                count: all.filter(e => {
                  const v = e.custom && e.custom[col.id];
                  return Array.isArray(v) ? v.includes(t) : v === t;
                }).length,
                chip: { label: t, cls: `tone-${ruleTone(t)}`, color: getChipColor(chipKeyCol(col.id, t), data) }
              }))
            ]
          }
        });
      }

      if (col.type === 'checkbox') {
        return filterableTh(col.name, {
          active: !!fVal,
          spec: {
            title: `${col.name} 필터`, kind: 'chips', value: fVal, hasActive: !!fVal,
            onReset: () => setCustomFilter(col.id, ''),
            onChange: v => setCustomFilter(col.id, v),
            adminFooter,
            options: [
              { value: '', label: '전체', count: all.length },
              { value: '__YES__', label: '✓ 체크됨', count: all.filter(e => !!(e.custom && e.custom[col.id])).length },
              { value: '__NO__', label: '미체크', count: all.filter(e => !(e.custom && e.custom[col.id])).length },
            ]
          }
        });
      }

      if (col.type === 'date') {
        const colYears = [...new Set(all.map(e => String((e.custom && e.custom[col.id]) || '').slice(0, 4)).filter(y => /^\d{4}$/.test(y)))].sort().reverse();
        return filterableTh(col.name, {
          active: !!fVal || isDesc || isAsc,
          sortTag,
          spec: {
            title: `${col.name} · 날짜`, kind: 'date',
            sort: (isDesc || isAsc) ? f.sort : defSort,
            year: fVal,
            hasActive: !!fVal || isDesc || isAsc,
            onReset: () => { delete f.custom[col.id]; if (isDesc || isAsc) f.sort = defSort; onFilterChange(); },
            onSortChange: v => setField('sort', v),
            onYearChange: v => setCustomFilter(col.id, v),
            adminFooter,
            sortOptions: [
              { value: defSort, label: '기본 정렬' },
              { value: `c_desc:${col.id}`, label: '최신순' },
              { value: `c_asc:${col.id}`, label: '오래된순' },
            ],
            yearOptions: [
              { value: '', label: '전체 연도', count: all.length },
              ...colYears.map(y => ({
                value: y, label: `${y}년`,
                count: all.filter(e => String((e.custom && e.custom[col.id]) || '').startsWith(y)).length
              }))
            ]
          }
        });
      }

      if (col.type === 'number') {
        return filterableTh(col.name, {
          active: !!fVal || isDesc || isAsc,
          sortTag,
          spec: {
            title: `${col.name} · 숫자`, kind: 'number',
            value: fVal,
            sort: (isDesc || isAsc) ? f.sort : defSort,
            hasActive: !!fVal || isDesc || isAsc,
            onReset: () => { delete f.custom[col.id]; if (isDesc || isAsc) f.sort = defSort; onFilterChange(); },
            onSortChange: v => setField('sort', v),
            onChange: v => setCustomFilter(col.id, v),
            adminFooter,
            sortOptions: [
              { value: defSort, label: '기본 정렬' },
              { value: `c_desc:${col.id}`, label: '큰 순' },
              { value: `c_asc:${col.id}`, label: '작은 순' },
            ]
          }
        });
      }

      return filterableTh(col.name, {
        active: !!fVal,
        spec: {
          title: `${col.name} 검색`, kind: 'text', value: fVal, hasActive: !!fVal,
          adminFooter,
          onReset: () => setCustomFilter(col.id, ''),
          onChange: v => setCustomFilter(col.id, v)
        }
      });
    });
  }

  // 사용자 정의 열 필터 · 정렬 (세션 기록 · 공수표 공용)
  function matchCustomFilters(item, cols, f) {
    for (const col of cols) {
      const fv = f.custom[col.id];
      if (!fv) continue;
      const cv = item.custom && item.custom[col.id];
      if (col.type === 'chip') {
        if (cv !== fv) return false;
      } else if (col.type === 'multi_chip') {
        if (!Array.isArray(cv) || !cv.includes(fv)) return false;
      } else if (col.type === 'checkbox') {
        if (fv === '__YES__' && !cv) return false;
        if (fv === '__NO__' && !!cv) return false;
      } else if (col.type === 'date') {
        if (!String(cv || '').startsWith(fv)) return false;
      } else {
        if (!String(cv || '').toLowerCase().includes(String(fv).trim().toLowerCase())) return false;
      }
    }
    return true;
  }
  function compareCustomSort(a, b, cols, sort) {
    const isDesc = sort.startsWith('c_desc:');
    const cid = sort.split(':')[1];
    const col = cols.find(c => c.id === cid);
    const va = (a.custom && a.custom[cid]);
    const vb = (b.custom && b.custom[cid]);
    const ha = va != null && va !== '';
    const hb = vb != null && vb !== '';
    if (ha !== hb) return ha ? -1 : 1;
    if (col && col.type === 'number') {
      const diff = (Number(va) || 0) - (Number(vb) || 0);
      if (diff !== 0) return isDesc ? -diff : diff;
    } else {
      const cmp = String(va || '').localeCompare(String(vb || ''));
      if (cmp !== 0) return isDesc ? -cmp : cmp;
    }
    return b.id - a.id;
  }
  const isCustomSort = sort => sort.startsWith('c_desc:') || sort.startsWith('c_asc:');
  function customFilterTags(cols, f, refresh) {
    const tags = [];
    for (const col of cols) {
      const v = f.custom[col.id];
      if (!v) continue;
      const shown = col.type === 'checkbox' ? (v === '__YES__' ? '체크됨' : '미체크') : (col.type === 'date' ? `${v}년` : v);
      tags.push({ label: col.name, value: shown, onRemove: () => { delete f.custom[col.id]; refresh(); } });
    }
    return tags;
  }
  function customSortLabel(cols, sort) {
    if (!isCustomSort(sort)) return '';
    const cid = sort.split(':')[1];
    const cObj = cols.find(c => c.id === cid);
    return `${cObj ? cObj.name : cid} ${sort.startsWith('c_desc:') ? '내림차순' : '오름차순'}`;
  }

  function renderEntriesTable(filtered, allEntries, data, redraw, onFilterChange, onOpenSettings, { onOpenEdit, revealedMap, onReveal, onCellSaved } = {}) {
    const ruleListId = 'sr-tbl-rules';
    const customCols = (data.settings && Array.isArray(data.settings.columns)) ? data.settings.columns : [];
    const defCalId = Number(data.settings?.cal_board_id || 0);
    const defCalSync = defCalId > 0 && !!data.settings?.cal_sync_default;

    const rules = [...new Set(allEntries.map(e => e.rule).filter(Boolean))];
    const rowKeys = ['status', 'rule', 'title', 'date', ...customCols.map(c => 'c:' + c.id), 'actions'];
    const hiddenCols = hiddenBaseCols(data, 'entries');
    const hideCol = (key, clear) => async () => {
      try {
        await setBaseColHidden(data, 'entries', key, true);
        if (clear) clear();
        toast(`“${BASE_COL_LABELS.entries[key]}” 열을 숨겼어요. 관리 열의 + 열 버튼에서 다시 표시할 수 있어요.`);
        redraw();
      } catch (e) { toast(e.message, true); }
    };
    const years = [...new Set(allEntries.map(e => (e.last_date || e.created_at || '').slice(0, 4)).filter(Boolean))].sort().reverse();

    const rows = [];

    // 관리자 인라인 빠른 추가 행 (기본 4열 + 사용자 정의 열)
    if (S.admin) {
      let quickStatusVal = 'done';
      const qStatusHost = h('span');
      const paintQuickStatus = () => {
        const sBtn = smartChip(STATUS_LABEL[quickStatusVal], `st-${quickStatusVal}`, {
          interactive: true, dot: true, chevron: true,
          onclick: () => openChipMenu(sBtn, ENTRY_STATUS_OPTS, quickStatusVal, next => { quickStatusVal = next; paintQuickStatus(); })
        });
        qStatusHost.replaceChildren(sBtn);
      };
      paintQuickStatus();

      const qRule = rulePickField(data, '', { inline: true });
      const qTitle = h('input', { class: 'sr-q-in sr-q-title', type: 'text', maxlength: '200', placeholder: L('+ 새 세션 제목 입력 후 Enter…'), 'aria-label': L('새 세션 제목') });
      const qDate = h('input', { class: 'sr-q-in', type: 'date', 'aria-label': L('진행 날짜') });

      const quickCustomState = {};
      const quickCustomNewOpts = {};
      const quickEnterInputs = [qTitle, qDate];
      const quickCustomCells = customCols.map(col => {
        if (col.type === 'checkbox') {
          const cb = h('input', { type: 'checkbox', 'aria-label': col.name, onchange: () => { quickCustomState[col.id] = cb.checked; } });
          return h('td', { class: 'sr-td-chk' }, cb);
        }
        if (col.type === 'chip') {
          const host = h('span');
          const paint = () => {
            const val = quickCustomState[col.id] || '';
            const cBtn = smartChip(val || col.name, val ? `tone-${ruleTone(val)}` : 'role-empty', {
              interactive: true, chevron: true, color: val ? getChipColor(chipKeyCol(col.id, val), data) : '',
              onclick: () => openCustomChipPicker(cBtn, col, allEntries, val, (next, isNewOpt) => {
                quickCustomState[col.id] = next;
                if (isNewOpt && next) quickCustomNewOpts[col.id] = [...(quickCustomNewOpts[col.id] || []), next];
                paint();
              }, { dataObj: data, onColorChange })
            });
            host.replaceChildren(cBtn);
          };
          paint();
          return h('td', null, host);
        }
        if (col.type === 'multi_chip') {
          const host = h('div');
          const paint = () => {
            const arr = quickCustomState[col.id] || [];
            const tBtn = h('button', {
              type: 'button', class: 'sr-multi-trigger',
              onclick: () => openMultiChipPicker(tBtn, col, allEntries, arr, (nextArr, addedNew) => {
                quickCustomState[col.id] = nextArr;
                if (addedNew.length) quickCustomNewOpts[col.id] = [...(quickCustomNewOpts[col.id] || []), ...addedNew];
                paint();
              }, { dataObj: data, onColorChange })
            }, arr.length ? h('div', { class: 'sr-multi-chips' }, arr.map(t => smartChip(t, `tone-${ruleTone(t)}`, { color: getChipColor(chipKeyCol(col.id, t), data) }))) : h('span', { class: 'dim' }, '+ 선택'));
            host.replaceChildren(tBtn);
          };
          paint();
          return h('td', null, host);
        }
        const typeAttr = col.type === 'date' ? 'date' : (col.type === 'number' ? 'number' : (col.type === 'url' ? 'url' : 'text'));
        const inp = h('input', {
          class: 'sr-q-in', type: typeAttr, step: col.type === 'number' ? 'any' : null,
          placeholder: col.type === 'url' ? 'https://…' : col.name, 'aria-label': col.name
        });
        inp.addEventListener('input', () => { quickCustomState[col.id] = inp.value; });
        quickEnterInputs.push(inp);
        return h('td', null, inp);
      });

      const addBtn = btn('+ 추가', () => submitQuick(), 'sm solid');
      const submitQuick = async () => {
        const t = qTitle.value.trim();
        if (!t) { toast(L('시나리오 제목을 입력해 주세요.'), true); qTitle.focus(); return; }
        const rounds = qDate.value ? [{ date: qDate.value, all_day: true, start_time: '', end_time: '', minutes: 0, cal_event_id: 0 }] : [];
        addBtn.disabled = true;
        try {
          for (const [cid, newTags] of Object.entries(quickCustomNewOpts)) {
            if (newTags.length) await addOptionsToColumn(data, cid, newTags);
          }
          const customPayload = {};
          for (const col of customCols) {
            const parsed = parseCustomCellValue(col, quickCustomState[col.id]);
            if (parsed !== '' && parsed !== false && !(Array.isArray(parsed) && !parsed.length)) {
              customPayload[col.id] = parsed;
            }
          }
          await api('session-record_save', {
            method: 'POST',
            json: {
              id: 0,
              title: t,
              rule: qRule.value.trim(),
              status: quickStatusVal,
              role: '',
              dates: rounds,
              manual_minutes: true,
              total_minutes: 0,
              members: '',
              pcs: '',
              tool: '',
              note: '',
              custom: customPayload,
              color: (data.palette && data.palette[0]) || '#BFD7FF',
              cal_sync: rounds.length > 0 && defCalSync,
              cal_board_id: rounds.length > 0 && defCalSync ? defCalId : 0,
            }
          });
          toast(L('세션을 추가했어요.'));
          await load(true);
          redraw('focusQuickTitle');
        } catch (err) { toast(err.message, true); addBtn.disabled = false; }
      };

      quickEnterInputs.forEach(el => {
        el.addEventListener('keydown', e => {
          if (e.key === 'Enter') { e.preventDefault(); submitQuick(); }
        });
      });

      rows.push(h('tr', { class: 'sr-quick-row', id: 'sr-quick-entry' },
        h('td', { class: 'sr-td-status' }, qStatusHost),
        h('td', { class: 'sr-td-rule' }, qRule.node),
        h('td', null, qTitle),
        h('td', null, qDate),
        ...quickCustomCells,
        h('td', { class: 'sr-td-acts' }, addBtn)));
    }

    const visibleRows = new Map();
    const fields = ['status', 'rule', 'title', 'dates', ...customCols.map(c => 'c:' + c.id)];
    let pending = Promise.resolve();
    const patchEntry = (entry, cell, value) => {
      const task = pending.then(async () => {
        const res = await api('session-record_save', { method: 'POST', json: { id: entry.id, cell, value } });
        const updated = res.data.entry;
        const stats = data.stats || {};
        if (entry.status !== updated.status) {
          const oldKey = entry.status + '_count', newKey = updated.status + '_count';
          stats[oldKey] = Math.max(0, (stats[oldKey] || 0) - 1);
          stats[newKey] = (stats[newKey] || 0) + 1;
        }
        stats.total_minutes = (stats.total_minutes || 0) + (updated.total_minutes || 0) - (entry.total_minutes || 0);
        const links = { cal_slug: entry.cal_slug, cal_title: entry.cal_title, trpg_url: entry.trpg_url, trpg_title: entry.trpg_title };
        Object.assign(entry, updated, links);
        const row = visibleRows.get(entry.id);
        if (cell === 'rule') refreshRuleList(data, row, ruleListId);
        swapCell(row, renderRow(entry), rowKeys[fields.indexOf(cell)]);
        onCellSaved();
      });
      pending = task.catch(() => {});
      return task;
    };

    const renderRow = entry => {
      const rev = revealedMap && revealedMap[entry.id];
      const masked = !!entry.spoiler && !S.admin && !rev;

      let statusChip;
      if (S.admin) {
        statusChip = smartChip(STATUS_LABEL[entry.status] || entry.status, `st-${entry.status}`, {
          interactive: true, dot: true, chevron: true, title: '클릭해서 상태 변경',
          onclick: () => openChipMenu(statusChip, ENTRY_STATUS_OPTS, entry.status, next => {
            patchEntry(entry, 'status', next).catch(e => toast(e.message, true));
          })
        });
      } else {
        statusChip = smartChip(STATUS_LABEL[entry.status] || entry.status, `st-${entry.status}`, { dot: true });
      }
      const statusCell = h('td', { class: 'sr-td-status', style: `--sr-color:${entry.color || '#BFD7FF'}` }, statusChip);
      const ruleCell = ruleChipCell(entry.rule, data, v => patchEntry(entry, 'rule', v), () => onFilterChange());
      const titleCell = S.admin
        ? editableTextCell(tableTitle(entry), {
          value: entry.title, maxLength: 200, cls: 'sr-td-title',
          beforeEdit: entry.spoiler ? () => askSession('가려진 제목을 이 셀에서 수정할까요?', '제목 수정', '스포일러 확인') : null,
          renderDisplay: v => h('span', { class: 'sr-cell-val' }, v, entry.spoiler ? smartChip('스포', 'spoil sr-mini-chip') : null),
          onSave: v => { if (!v) throw new Error('제목은 비울 수 없어요.'); return patchEntry(entry, 'title', v); }
        })
        : h('td', { class: 'sr-td-title' + (masked ? ' sr-masked' : '') },
          masked
            ? h('button', {
              type: 'button', class: 'sr-spoil-btn', title: '클릭해서 스포일러 보기',
              onclick: () => onReveal && onReveal(entry)
            }, entry.title)
            : h('span', { class: 'sr-cell-val' }, rev ? [String(rev.title || '')] : tableTitle(entry)));
      const dateCell = dateCellEditor(entry, dates => patchEntry(entry, 'dates', dates));
      const customCells = customCols.map(col => renderCustomCell(entry, col, allEntries, data, patchEntry, () => onFilterChange()));

      const actCell = h('td', { class: 'sr-td-acts' },
        h('div', { class: 'sr-act-wrap' },
          (!GENERAL && entry.trpg_url) ? h('a', { class: 'sr-smart log interactive', href: entry.trpg_url, title: entry.trpg_title || '로그' }, icon(SVG.log), h('span', { class: 'sr-smart-lbl' }, '로그')) : null,
          (entry.cal_sync && entry.cal_slug) ? h('a', { class: 'sr-smart cal interactive', href: `../calendar/?calendar=${encodeURIComponent(entry.cal_slug)}`, title: '캘린더' }, icon(SVG.cal), h('span', { class: 'sr-smart-lbl' }, '캘린더')) : null,
          S.admin ? h('a', {
            class: 'btn sm', href: `#/edit/${entry.id}`,
            onclick: onOpenEdit ? async e => { e.preventDefault(); await pending; onOpenEdit(entry.id); } : null
          }, '편집') : null,
          S.admin ? btn('삭제', async () => {
            if (!await askSession(L`“${tableTitle(entry)}” 세션 기록을 삭제할까요?\n연동된 캘린더 일정도 함께 삭제됩니다.`)) return;
            try {
              await api('session-record_delete', { method: 'POST', json: { id: entry.id } });
              toast('삭제했어요.');
              await load(true);
              redraw();
            } catch (e) { toast(e.message, true); }
          }, 'sm sr-quiet-danger') : null));

      const row = h('tr', { 'data-entry-id': entry.id }, statusCell, ruleCell, titleCell, dateCell, ...customCells, actCell);
      if (S.admin) {
        for (const td of Array.from(row.cells).slice(0, -1)) {
          const control = td.querySelector('button, input[type=checkbox]');
          if (control) td.addEventListener('click', e => { if (e.target === td) control.click(); });
        }
      }
      return tagRow(row, rowKeys, hiddenCols);
    };
    for (const entry of filtered) {
      const row = renderRow(entry);
      visibleRows.set(entry.id, row);
      rows.push(row);
    }

    if (!filtered.length) {
      rows.push(h('tr', null, h('td', { colspan: String(5 + customCols.length), class: 'sr-table-empty dim' },
        allEntries.length ? L('조건에 맞는 세션 기록이 없어요.') : L('아직 등록된 세션 기록이 없어요. 위 입력 줄에 제목을 적어 바로 추가하거나 상단 CSV 불러오기를 이용해 보세요.'))));
    }

    const setField = (key, val) => { entryFilter[key] = val; onFilterChange(); };
    const dateSortTag = entryFilter.sort === 'date_asc' ? '↑' : (entryFilter.sort === 'id_desc' ? '등록' : '');

    const customThs = buildCustomThs({
      cols: customCols, all: allEntries, f: entryFilter, defSort: 'date_desc', data, scope: 'entries',
      onFilterChange, redraw, onOpenColSettings: onOpenSettings
    });

    const addColBtn = S.admin ? h('button', {
      type: 'button', class: 'sr-th-add-btn', title: '표에 새 열 추가',
      onclick: () => openAddColumnPopover(addColBtn, customCols, async newCol => {
        if (customCols.length >= 25) { toast('사용자 열은 최대 25개까지 추가할 수 있어요.', true); return; }
        try {
          await saveBoardColumns([...customCols, newCol], `“${newCol.name}” 열을 추가했어요.`);
          redraw();
        } catch (e) { toast(e.message, true); }
      }, {
        hiddenBase: [...hiddenCols].map(key => ({ key, label: BASE_COL_LABELS.entries[key] })),
        onShowBase: async key => {
          try { await setBaseColHidden(data, 'entries', key, false); redraw(); } catch (e) { toast(e.message, true); }
        }
      })
    }, icon(SVG.plus), '열') : null;

    return sizedTable(data, 'entries',
      ['status', 'rule', 'title', 'date', ...customCols.map(c => 'c:' + c.id), 'actions'],
      ruleDatalist(data.rules || [], ruleListId),
      h('table', { class: 'sr-table' + (customCols.length ? ' has-custom' : '') },
        h('thead', null, h('tr', null,
          filterableTh('상태', {
            onHide: hideCol('status', () => { entryFilter.status = ''; }),
            active: !!entryFilter.status,
            spec: {
              title: '상태 필터', kind: 'chips', value: entryFilter.status, hasActive: !!entryFilter.status,
              onReset: () => setField('status', ''),
              onChange: v => setField('status', v),
              options: [
                { value: '', label: '전체', count: allEntries.length },
                ...['done', 'playing', 'planned', 'dropped'].map(st => ({
                  value: st, count: allEntries.filter(e => e.status === st).length,
                  chip: { label: STATUS_LABEL[st], cls: `st-${st}`, dot: true }
                }))
              ]
            }
          }),
          filterableTh(L('룰'), {
            onHide: hideCol('rule', () => { entryFilter.rule = ''; }),
            active: !!entryFilter.rule,
            spec: {
              title: L('룰 필터'), kind: 'chips', value: entryFilter.rule, hasActive: !!entryFilter.rule,
              onReset: () => setField('rule', ''),
              onChange: v => setField('rule', v),
              adminFooter: () => {
                if (!S.admin) return null;
                return h('div', { class: 'sr-pop-footer' },
                  h('button', {
                    type: 'button', class: 'btn sm',
                    onclick: () => {
                      closeActivePopover();
                      const rList = [...new Set([...(data.rules || []), ...rules])];
                      openChipColorModal({
                        title: L('룰'),
                        items: rList.map(r => ({ key: chipKeyRule(r), label: r, cls: `sr-rule-chip tone-${ruleTone(r)}` })),
                        dataObj: data,
                        onSaved: () => onFilterChange()
                      });
                    }
                  }, '칩 색상'));
              },
              options: [
                { value: '', label: L('전체 룰'), count: allEntries.length },
                ...rules.map(r => ({
                  value: r, count: allEntries.filter(e => e.rule === r).length,
                  chip: { label: r, cls: `tone-${ruleTone(r)}`, color: getChipColor(chipKeyRule(r), data) }
                }))
              ]
            }
          }),
          filterableTh(L('시나리오 제목'), {
            active: !!entryFilter.title,
            spec: {
              title: '제목 검색', kind: 'text', value: entryFilter.title, hasActive: !!entryFilter.title,
              onReset: () => setField('title', ''), onChange: v => setField('title', v)
            }
          }),
          filterableTh(L('진행 날짜'), {
            onHide: hideCol('date', () => { entryFilter.year = ''; if (!isCustomSort(entryFilter.sort)) entryFilter.sort = 'date_desc'; }),
            active: !!entryFilter.year || entryFilter.sort === 'date_asc' || entryFilter.sort === 'id_desc',
            sortTag: dateSortTag,
            spec: {
              title: '날짜 · 연도', kind: 'date', sort: entryFilter.sort, year: entryFilter.year,
              hasActive: !!entryFilter.year || entryFilter.sort !== 'date_desc',
              onReset: () => { entryFilter.year = ''; entryFilter.sort = 'date_desc'; onFilterChange(); },
              onSortChange: v => setField('sort', v),
              onYearChange: v => setField('year', v),
              sortOptions: [
                { value: 'date_desc', label: '최신순' },
                { value: 'date_asc', label: '오래된순' },
                { value: 'id_desc', label: '등록 최신순' },
              ],
              yearOptions: [
                { value: '', label: '전체 연도', count: allEntries.length },
                ...years.map(y => ({ value: y, label: `${y}년`, count: allEntries.filter(e => (e.last_date || e.created_at || '').slice(0, 4) === y).length }))
              ]
            }
          }),
          ...customThs,
          h('th', { class: 'sr-th-manage' }, h('div', { class: 'sr-th-manage-in' }, h('span', null, '관리'), addColBtn)))),
        h('tbody', null, rows)));
  }

  async function showEntries(focusAction = '', openEditId = 0) {
    view.replaceChildren(h('p', { class: 'dim' }, '불러오는 중…'));
    let data = await load(true);
    let entries = data.entries || [];
    let customCols = (data.settings && Array.isArray(data.settings.columns)) ? data.settings.columns : [];

    const topHost = h('div');
    const settingsHost = h('div');
    const importHost = h('div');
    const activeStripHost = h('div');
    const listHost = h('div');
    let dashDraft = null;
    const revealedMap = {};
    const drawTop = () => topHost.replaceChildren(renderTopBar(data, 'entries', dashDraft));
    const refreshInPlace = async (nextAction = '') => {
      data = await load(true);
      entries = data.entries || [];
      customCols = (data.settings && Array.isArray(data.settings.columns)) ? data.settings.columns : [];
      if (!showSettings) dashDraft = null;
      updateHeadBtns();
      drawTop();
      drawSettings();
      drawImport();
      drawActiveStrip();
      preserveScroll(listHost, drawList);
      if (nextAction === 'focusQuickTitle') {
        document.querySelector('#sr-quick-entry .sr-q-title')?.focus();
      }
    };

    const openEditorModal = (entryId, promiseId = 0) => {
      if (!S.admin) return;
      const formNode = buildEditorForm(entryId, promiseId, data, {
        isModal: true,
        onClose: closeModal,
        onSaved: async () => {
          closeModal();
          await refreshInPlace();
        },
        onDeleted: async () => {
          closeModal();
          await refreshInPlace();
        }
      });
      if (formNode) openModal({ title: entryId ? L('세션 기록 수정') : L('새 세션 기록'), bodyNode: formNode });
    };

    const drawSettings = () => {
      applyFont(settingsHost.closest('.sr-root'), data.settings?.font_pt);
      if (!S.admin || !showSettings) { settingsHost.replaceChildren(); return; }
      settingsHost.replaceChildren(renderSettingsPanel(data, async () => {
        showSettings = false;
        dashDraft = null;
        await refreshInPlace();
      }, () => {
        showSettings = false;
        dashDraft = null;
        drawTop();
        drawSettings();
        updateHeadBtns();
      }, {
        onPreview: draft => { dashDraft = draft; drawTop(); },
        onChipColorsSaved: () => drawList()
      }));
    };

    const drawImport = () => {
      if (!S.admin || !showEntryImport) { importHost.replaceChildren(); return; }
      importHost.replaceChildren(renderImportPanel('entries', data, async () => {
        showEntryImport = false;
        await refreshInPlace();
      }, () => { showEntryImport = false; drawImport(); updateHeadBtns(); }));
    };

    const openSettingsFromTable = () => {
      if (!showSettings) {
        showSettings = true;
        showEntryImport = false;
        drawImport();
        drawSettings();
      }
      settingsHost.querySelector('button[data-menu=columns]')?.click();
      updateHeadBtns();
      settingsHost.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    };

    const updateHeadBtns = () => syncHeaderActions({
      canImport: S.admin,
      importOpen: showEntryImport,
      onToggleImport: () => {
        showEntryImport = !showEntryImport;
        if (showEntryImport) { showSettings = false; dashDraft = null; drawTop(); }
        drawSettings(); drawImport(); updateHeadBtns();
      },
      canExport: entries.length > 0,
      onExport: () => exportCSV(`session-record-${BOARD}.csv`,
        ['상태', L('룰'), L('시나리오 제목'), '날짜', ...customCols.map(c => c.name)],
        entries.map(e => [
          STATUS_LABEL[e.status] || e.status, e.rule, e.title,
          (e.dates || []).map(d => d.all_day ? formatRoundDate(d, false) : `${formatRoundDate(d, false)} ${d.start_time}~${d.end_time}`).join(', '),
          ...customCols.map(c => formatCustomValue(c, e.custom && e.custom[c.id])),
        ])),
      canSettings: S.admin,
      settingsOpen: showSettings,
      onToggleSettings: () => {
        showSettings = !showSettings;
        if (showSettings) showEntryImport = false;
        else { dashDraft = null; drawTop(); }
        drawImport(); drawSettings(); updateHeadBtns();
      }
    });

    const drawActiveStrip = () => {
      const refresh = () => { drawActiveStrip(); drawList(); };
      const tags = [];
      if (entryFilter.status) tags.push({ label: '상태', value: STATUS_LABEL[entryFilter.status] || entryFilter.status, onRemove: () => { entryFilter.status = ''; refresh(); } });
      if (entryFilter.rule) tags.push({ label: L('룰'), value: entryFilter.rule, onRemove: () => { entryFilter.rule = ''; refresh(); } });
      if (entryFilter.title) tags.push({ label: '제목', value: entryFilter.title, onRemove: () => { entryFilter.title = ''; refresh(); } });
      if (entryFilter.year) tags.push({ label: '연도', value: `${entryFilter.year}년`, onRemove: () => { entryFilter.year = ''; refresh(); } });

      for (const col of customCols) {
        const v = entryFilter.custom[col.id];
        if (!v) continue;
        const shown = col.type === 'checkbox' ? (v === '__YES__' ? '체크됨' : '미체크') : (col.type === 'date' ? `${v}년` : v);
        tags.push({ label: col.name, value: shown, onRemove: () => { delete entryFilter.custom[col.id]; refresh(); } });
      }

      if (entryFilter.sort !== 'date_desc') {
        let sLbl = { date_asc: '오래된순', id_desc: '등록 최신순', dur_desc: '시간 긴 순', dur_asc: '시간 짧은 순' }[entryFilter.sort] || '';
        if (!sLbl && (entryFilter.sort.startsWith('c_desc:') || entryFilter.sort.startsWith('c_asc:'))) {
          const cid = entryFilter.sort.split(':')[1];
          const cObj = customCols.find(c => c.id === cid);
          sLbl = `${cObj ? cObj.name : cid} ${entryFilter.sort.startsWith('c_desc:') ? '내림차순' : '오름차순'}`;
        }
        if (sLbl) tags.push({ label: '정렬', value: sLbl, onRemove: () => { entryFilter.sort = 'date_desc'; refresh(); } });
      }
      const strip = renderActiveFilterStrip(tags, () => { resetEntryFilters(); refresh(); });
      activeStripHost.replaceChildren(...(strip ? [strip] : []));
    };

    const drawList = () => {
      const ftTitle = entryFilter.title.trim().toLowerCase();

      const filtered = entries.filter(e => {
        if (entryFilter.status && e.status !== entryFilter.status) return false;
        if (entryFilter.rule && e.rule !== entryFilter.rule) return false;
        if (entryFilter.year && (e.last_date || e.created_at || '').slice(0, 4) !== entryFilter.year) return false;
        if (ftTitle && !String(e.title || '').toLowerCase().includes(ftTitle)) return false;

        for (const col of customCols) {
          const fv = entryFilter.custom[col.id];
          if (!fv) continue;
          const cv = e.custom && e.custom[col.id];
          if (col.type === 'chip') {
            if (cv !== fv) return false;
          } else if (col.type === 'multi_chip') {
            if (!Array.isArray(cv) || !cv.includes(fv)) return false;
          } else if (col.type === 'checkbox') {
            if (fv === '__YES__' && !cv) return false;
            if (fv === '__NO__' && !!cv) return false;
          } else if (col.type === 'date') {
            if (!String(cv || '').startsWith(fv)) return false;
          } else {
            if (!String(cv || '').toLowerCase().includes(String(fv).trim().toLowerCase())) return false;
          }
        }
        return true;
      });

      filtered.sort((a, b) => {
        if (entryFilter.sort === 'id_desc') return b.id - a.id;
        if (entryFilter.sort === 'dur_desc') return (b.total_minutes - a.total_minutes) || (b.id - a.id);
        if (entryFilter.sort === 'dur_asc') {
          if ((a.total_minutes > 0) !== (b.total_minutes > 0)) return a.total_minutes > 0 ? -1 : 1;
          return (a.total_minutes - b.total_minutes) || (b.id - a.id);
        }
        if (entryFilter.sort.startsWith('c_desc:') || entryFilter.sort.startsWith('c_asc:')) {
          const isDesc = entryFilter.sort.startsWith('c_desc:');
          const cid = entryFilter.sort.split(':')[1];
          const col = customCols.find(c => c.id === cid);
          const va = (a.custom && a.custom[cid]);
          const vb = (b.custom && b.custom[cid]);
          const ha = va != null && va !== '';
          const hb = vb != null && vb !== '';
          if (ha !== hb) return ha ? -1 : 1;
          if (col && col.type === 'number') {
            const diff = (Number(va) || 0) - (Number(vb) || 0);
            if (diff !== 0) return isDesc ? -diff : diff;
          } else {
            const cmp = String(va || '').localeCompare(String(vb || ''));
            if (cmp !== 0) return isDesc ? -cmp : cmp;
          }
          return b.id - a.id;
        }
        const da = a.last_date || a.created_at.slice(0, 10);
        const db = b.last_date || b.created_at.slice(0, 10);
        if (entryFilter.sort === 'date_asc') return da !== db ? da.localeCompare(db) : (a.id - b.id);
        return da !== db ? db.localeCompare(da) : (b.id - a.id);
      });

      const onReveal = async entry => {
        if (!await askSession('이 제목에는 스포일러가 있어요. 가려진 부분을 볼까요?', '제목 보기', '스포일러 확인')) return;
        try {
          revealedMap[entry.id] = (await api('session-record_reveal', { query: `&id=${entry.id}` })).data;
          drawList();
        } catch (e) { toast(e.message, true); }
      };

      listHost.replaceChildren(renderEntriesTable(filtered, entries, data, nextAction => refreshInPlace(nextAction), () => {
        drawActiveStrip();
        drawList();
      }, openSettingsFromTable, {
        onOpenEdit: entryId => openEditorModal(entryId, 0),
        onCellSaved: drawTop,
        revealedMap,
        onReveal
      }));
    };

    const adminBox = document.getElementById('admin');
    if (adminBox && S.admin) {
      const onAdminClick = e => {
        const a = e.target && e.target.closest ? e.target.closest('a[href="#/write"]') : null;
        if (!a) return;
        e.preventDefault();
        openEditorModal(0, 0);
      };
      adminBox.addEventListener('click', onAdminClick);
      if (Array.isArray(cleanups)) cleanups.push(() => adminBox.removeEventListener('click', onAdminClick));
    }

    updateHeadBtns();
    drawTop();
    drawSettings();
    drawImport();
    drawActiveStrip();
    drawList();
    view.replaceChildren(skinRoot(data,
      topHost,
      settingsHost,
      importHost,
      activeStripHost,
      listHost));
    if (openEditId > 0 && S.admin) {
      openEditorModal(openEditId, 0);
    }
    if (focusAction === 'focusQuickTitle') {
      document.querySelector('#sr-quick-entry .sr-q-title')?.focus();
    }
  }

  // ---------------------------------------------------------------- 공수표 목록 (#/promises)
  function renderPromisesTable(filtered, allPromises, data, redraw, onFilterChange, { onOpenEdit, onConvert, onCellSaved, onOpenColSettings, onReorder } = {}) {
    const ruleListId = 'sr-ptbl-rules';
    const customCols = scopeColumns(data, 'promises');
    // 관리자에게만 맨 앞 순서 핸들 열을 보인다. 직접 정한 순서(기본 정렬)일 때만 옮길 수 있다.
    const canReorder = S.admin && !!onReorder;
    const reorderOn = canReorder && promiseFilter.sort === 'default';
    const lead = canReorder ? ['handle'] : [];
    const rowKeys = [...lead, 'status', 'rule', 'title', 'partner', 'role', 'date', 'link', 'note', ...customCols.map(c => 'c:' + c.id), 'actions'];
    const hiddenCols = viewHiddenCols(data, 'promises');
    const hideCol = (key, clear) => async () => {
      try {
        await setBaseColHidden(data, 'promises', key, true);
        if (clear) clear();
        toast(`“${BASE_COL_LABELS.promises[key]}” 열을 숨겼어요. 관리 열의 + 열 버튼에서 다시 표시할 수 있어요.`);
        redraw();
      } catch (e) { toast(e.message, true); }
    };
    const rules = [...new Set(allPromises.map(p => p.rule).filter(Boolean))];
    const rows = [];

    if (S.admin) {
      let quickRoleVal = 'undecided';
      const qRoleHost = h('span');
      const paintQuickRole = () => {
        const opt = PROMISE_ROLE_OPTS.find(o => o.value === quickRoleVal) || PROMISE_ROLE_OPTS[0];
        const rBtn = smartChip(opt.label, opt.cls, {
          interactive: true, chevron: true,
          onclick: () => openChipMenu(rBtn, PROMISE_ROLE_OPTS, quickRoleVal, next => { quickRoleVal = next; paintQuickRole(); })
        });
        qRoleHost.replaceChildren(rBtn);
      };
      paintQuickRole();

      const qRule = rulePickField(data, '', { inline: true });
      const qTitle = h('input', { class: 'sr-q-in sr-q-title', type: 'text', maxlength: '200', placeholder: L('+ 공수표 제목 입력 후 Enter…'), 'aria-label': L('새 공수표 제목') });
      const qPartner = h('input', { class: 'sr-q-in', type: 'text', maxlength: '200', placeholder: L('함께할 멤버'), 'aria-label': L('함께할 멤버') });
      const qDate = h('input', { class: 'sr-q-in', type: 'date', 'aria-label': L('약속일') });
      const qUrl = h('input', { class: 'sr-q-in', type: 'url', maxlength: '2048', placeholder: 'https://…', 'aria-label': L('시나리오 링크') });
      const qNote = h('input', { class: 'sr-q-in', type: 'text', maxlength: '3000', placeholder: '메모', 'aria-label': '메모' });
      const addBtn = btn('+ 추가', () => submitQuick(), 'sm solid');

      const submitQuick = async () => {
        const t = qTitle.value.trim();
        if (!t) { toast(L('시나리오 제목을 입력해 주세요.'), true); qTitle.focus(); return; }
        addBtn.disabled = true;
        try {
          await api('session-record_promise_save', {
            method: 'POST',
            json: {
              id: 0, title: t, rule: qRule.value.trim(), partner: qPartner.value.trim(),
              role: quickRoleVal, promised_at: qDate.value, scenario_url: qUrl.value.trim(),
              note: qNote.value.trim(), status: 'waiting',
            }
          });
          toast(L('공수표를 추가했어요.'));
          await load(true);
          redraw('focusQuickPromise');
        } catch (err) { toast(err.message, true); addBtn.disabled = false; }
      };

      [qTitle, qPartner, qDate, qUrl, qNote].forEach(el => {
        el.addEventListener('keydown', e => {
          if (e.key === 'Enter') { e.preventDefault(); submitQuick(); }
        });
      });

      rows.push(h('tr', { class: 'sr-quick-row', id: 'sr-quick-promise' },
        canReorder ? h('td', { class: 'sr-td-handle' }) : null,
        h('td', { class: 'sr-td-status' }, smartChip('대기 중', 'pst-waiting', { dot: true })),
        h('td', { class: 'sr-td-rule' }, qRule.node),
        h('td', null, qTitle),
        h('td', null, qPartner),
        h('td', null, qRoleHost),
        h('td', null, qDate),
        h('td', null, qUrl),
        h('td', null, qNote),
        ...customCols.map(() => h('td', { class: 'dim' })),
        h('td', { class: 'sr-td-acts' }, addBtn)));
    }

    const visibleRows = new Map();
    const fields = [...lead, 'status', 'rule', 'title', 'partner', 'role', 'promised_at', 'scenario_url', 'note', ...customCols.map(c => 'c:' + c.id)];
    let pending = Promise.resolve();
    const patchPromise = (p, overrides, cellKey = Object.keys(overrides)[0]) => {
      const task = pending.then(async () => {
        const res = await api('session-record_promise_save', { method: 'POST', json: promiseSavePayload(p, overrides) });
        const updated = res.data.promise;
        if (updated.status !== p.status) {
          const delta = updated.status === 'waiting' ? 1 : -1;
          data.stats.waiting_promises += delta;
          data.stats.cleared_promises -= delta;
        }
        Object.assign(p, updated);
        const field = cellKey;
        const row = visibleRows.get(p.id);
        const next = renderRow(p);
        if (field === 'rule') refreshRuleList(data, row, ruleListId);
        if (field === 'status' || field === 'scenario_url') {
          row.className = next.className;
          row.lastElementChild.replaceWith(next.lastElementChild);
        }
        swapCell(row, next, rowKeys[fields.indexOf(field)]);
        onCellSaved();
      });
      pending = task.catch(() => {});
      return task;
    };

    // 순서 핸들: 드래그하거나, 핸들에 포커스를 두고 ↑ ↓ 키로 한 칸씩 옮긴다.
    const moveTo = (id, targetId, after) => {
      const order = allPromises.map(x => x.id).filter(x => x !== id);
      let at = order.indexOf(targetId);
      if (at < 0) return;
      if (after) at++;
      order.splice(at, 0, id);
      onReorder(order, id);
    };
    const rowHandle = p => {
      const handle = h('button', {
        type: 'button', class: 'sr-row-handle', disabled: !reorderOn,
        'aria-label': `“${p.title}” 순서 옮기기`,
        title: reorderOn ? '드래그해서 순서 바꾸기 · ↑ ↓ 키로 한 칸씩' : L('약속일 정렬을 “기본 순서”로 바꾸면 옮길 수 있어요.')
      }, icon(SVG.grip));
      if (!reorderOn) return handle;
      let drag = null;
      const clearMarks = () => tbody()?.querySelectorAll('.sr-drop-before, .sr-drop-after').forEach(el => el.classList.remove('sr-drop-before', 'sr-drop-after'));
      const tbody = () => handle.closest('tbody');
      const targetAt = y => {
        const list = Array.from(tbody()?.querySelectorAll('tr[data-promise-id]') || []);
        for (const tr of list) {
          const r = tr.getBoundingClientRect();
          if (y < r.top + r.height / 2) return { tr, after: false };
        }
        const last = list[list.length - 1];
        return last ? { tr: last, after: true } : null;
      };
      handle.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.preventDefault();
        closeActivePopover();
        handle.setPointerCapture(e.pointerId);
        drag = { id: e.pointerId, target: null };
        handle.closest('tr').classList.add('sr-dragging');
      });
      handle.addEventListener('pointermove', e => {
        if (drag?.id !== e.pointerId) return;
        clearMarks();
        const t = targetAt(e.clientY);
        drag.target = t;
        if (t && Number(t.tr.dataset.promiseId) !== p.id) t.tr.classList.add(t.after ? 'sr-drop-after' : 'sr-drop-before');
        const wrap = handle.closest('.sr-table-wrap');
        if (wrap) {
          const r = wrap.getBoundingClientRect();
          if (e.clientY < r.top + 30) wrap.scrollTop -= 12;
          else if (e.clientY > r.bottom - 30) wrap.scrollTop += 12;
        }
      });
      const end = commit => e => {
        if (drag?.id !== e.pointerId) return;
        const t = drag.target;
        drag = null;
        clearMarks();
        handle.closest('tr')?.classList.remove('sr-dragging');
        if (commit && t && Number(t.tr.dataset.promiseId) !== p.id) moveTo(p.id, Number(t.tr.dataset.promiseId), t.after);
      };
      handle.addEventListener('pointerup', end(true));
      handle.addEventListener('pointercancel', end(false));
      handle.addEventListener('keydown', e => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        const vis = filtered.map(x => x.id);
        const i = vis.indexOf(p.id);
        const j = e.key === 'ArrowUp' ? i - 1 : i + 1;
        if (i < 0 || j < 0 || j >= vis.length) return;
        moveTo(p.id, vis[j], e.key === 'ArrowDown');
      });
      return handle;
    };

    const renderRow = p => {
      let statusChip;
      if (S.admin) {
        statusChip = smartChip(PROMISE_STATUS[p.status] || p.status, `pst-${p.status}`, {
          interactive: true, dot: true, chevron: true, title: '클릭해서 상태 변경',
          onclick: () => openChipMenu(statusChip, PROMISE_STATUS_OPTS, p.status, next => {
            patchPromise(p, { status: next }).catch(e => toast(e.message, true));
          })
        });
      } else {
        statusChip = smartChip(PROMISE_STATUS[p.status] || p.status, `pst-${p.status}`, { dot: true });
      }

      let roleChip;
      if (S.admin) {
        const curRole = p.role || 'undecided';
        roleChip = smartChip(ROLE_LABEL[curRole] || '미정', curRole === 'undecided' ? 'role-empty' : `role-${curRole}`, {
          interactive: true, chevron: true, title: '클릭해서 예정 역할 변경',
          onclick: () => openChipMenu(roleChip, PROMISE_ROLE_OPTS, curRole, next => {
            patchPromise(p, { role: next }).catch(e => toast(e.message, true));
          })
        });
      } else {
        roleChip = (p.role && p.role !== 'undecided')
          ? smartChip(ROLE_LABEL[p.role] || p.role, `role-${p.role}`)
          : h('span', { class: 'dim' }, '미정');
      }

      const ruleCell = ruleChipCell(p.rule, data, v => patchPromise(p, { rule: v }), () => onFilterChange());

      // 세션 기록 표의 링크(URL) 열과 같은 표시 방식
      const urlCell = editableTextCell(p.scenario_url, {
        value: p.scenario_url, inputType: 'url', maxLength: 2048, cls: 'sr-td-url',
        renderDisplay: p.scenario_url ? () => h('span', { class: 'sr-link-cell' },
          S.admin ? h('span', null, '주소 수정') : null,
          h('a', { class: 'sr-ext-link', href: p.scenario_url, target: '_blank', rel: 'noopener noreferrer' }, '링크 ↗')) : null,
        onSave: v => patchPromise(p, { scenario_url: v })
      });

      const actCell = h('td', { class: 'sr-td-acts' },
        h('div', { class: 'sr-act-wrap' },
          (S.admin && p.status === 'waiting') ? h('a', {
            class: 'btn sm solid', href: `#/write/promise-${p.id}`,
            onclick: onConvert ? async e => { e.preventDefault(); await pending; onConvert(p.id); } : null
          }, L('세션 전환')) : null,
          (S.admin && p.linked_entry_id > 0) ? h('a', {
            class: 'btn sm', href: `#/edit/${p.linked_entry_id}`,
            onclick: onOpenEdit ? e => { e.preventDefault(); onOpenEdit(p.linked_entry_id); } : null
          }, L('세션 편집')) : null,
          S.admin ? btn('삭제', async () => {
            if (!await askSession(L`공수표 “${p.title}”을 삭제할까요?`)) return;
            try {
              await api('session-record_promise_delete', { method: 'POST', json: { id: p.id } });
              toast('삭제했어요.');
              await load(true);
              redraw();
            } catch (e) { toast(e.message, true); }
          }, 'sm sr-quiet-danger') : null));

      const row = h('tr', { class: p.status === 'cleared' ? 'is-cleared-row' : '', 'data-promise-id': p.id },
        canReorder ? h('td', { class: 'sr-td-handle' }, rowHandle(p)) : null,
        h('td', { class: 'sr-td-status' }, statusChip),
        ruleCell,
        editableTextCell(p.title, {
          value: p.title, maxLength: 200, cls: 'sr-td-title',
          onSave: v => { if (!v) throw new Error('제목은 비울 수 없어요.'); return patchPromise(p, { title: v }); }
        }),
        editableTextCell(p.partner, { value: p.partner, maxLength: 200, cls: 'sr-td-custom-txt', onSave: v => patchPromise(p, { partner: v }) }),
        h('td', null, roleChip),
        editableTextCell(p.promised_at ? dotDate(p.promised_at) : '', {
          placeholder: '—', inputType: 'date', value: p.promised_at, cls: 'sr-td-date',
          onSave: v => patchPromise(p, { promised_at: v })
        }),
        urlCell,
        editableTextCell(p.note, { value: p.note, maxLength: 3000, multiline: true, cls: 'sr-td-custom-txt', onSave: v => patchPromise(p, { note: v }) }),
        ...customCols.map(col => renderCustomCell(p, col, allPromises, data,
          (item, cell, value) => patchPromise(item, { custom: { ...(item.custom || {}), [col.id]: value } }, cell),
          () => onFilterChange(), 'promises')),
        actCell);
      if (S.admin) {
        for (const td of Array.from(row.cells).slice(0, -1)) {
          const control = td.querySelector('button, input[type=checkbox]');
          if (control) td.addEventListener('click', e => { if (e.target === td) control.click(); });
        }
      }
      return tagRow(row, rowKeys, hiddenCols);
    };
    for (const p of filtered) {
      const row = renderRow(p);
      visibleRows.set(p.id, row);
      rows.push(row);
    }

    if (!filtered.length) {
      rows.push(h('tr', null, h('td', { colspan: String(rowKeys.length), class: 'sr-table-empty dim' },
        allPromises.length ? L('조건에 맞는 공수표가 없어요.') : L('등록된 공수표가 없어요. 위 입력 줄에 제목을 적어 바로 추가하거나 상단 CSV 불러오기를 이용해 보세요.'))));
    }

    const setField = (key, val) => { promiseFilter[key] = val; onFilterChange(); };
    const sortTag = promiseFilter.sort === 'date_desc' ? '↓' : (promiseFilter.sort === 'date_asc' ? '↑' : '');

    const customThs = buildCustomThs({
      cols: customCols, all: allPromises, f: promiseFilter, defSort: 'default', data, scope: 'promises',
      onFilterChange, redraw, onOpenColSettings
    });
    const addColBtn = S.admin ? h('button', {
      type: 'button', class: 'sr-th-add-btn', title: '표에 새 열 추가',
      onclick: () => openAddColumnPopover(addColBtn, customCols, async newCol => {
        if (customCols.length >= 25) { toast('사용자 열은 최대 25개까지 추가할 수 있어요.', true); return; }
        try {
          await saveBoardColumns([...customCols, newCol], `“${newCol.name}” 열을 추가했어요.`, 'promises');
          redraw();
        } catch (e) { toast(e.message, true); }
      }, {
        hiddenBase: [...hiddenCols].filter(key => !(GENERAL && key === 'role')).map(key => ({ key, label: BASE_COL_LABELS.promises[key] })),
        onShowBase: async key => {
          try { await setBaseColHidden(data, 'promises', key, false); redraw(); } catch (e) { toast(e.message, true); }
        }
      })
    }, icon(SVG.plus), '열') : null;

    return sizedTable(data, 'promises',
      rowKeys,
      ruleDatalist(data.rules || [], ruleListId),
      h('table', { class: 'sr-table' },
        h('thead', null, h('tr', null,
          canReorder ? h('th', { class: 'sr-th-handle', title: '맨 앞 핸들을 드래그해 순서를 바꿔요.' }, h('span', { class: 'sr-sr-only' }, '순서')) : null,
          filterableTh('상태', {
            onHide: hideCol('status', () => { promiseFilter.status = ''; }),
            active: !!promiseFilter.status,
            spec: {
              title: '상태 필터', kind: 'chips', value: promiseFilter.status, hasActive: !!promiseFilter.status,
              onReset: () => setField('status', ''), onChange: v => setField('status', v),
              options: [
                { value: '', label: '전체', count: allPromises.length },
                ...PROMISE_STATUS_OPTS.map(o => ({
                  value: o.value, count: allPromises.filter(p => p.status === o.value).length,
                  chip: { label: o.label, cls: o.cls, dot: true }
                }))
              ]
            }
          }),
          filterableTh(L('룰'), {
            onHide: hideCol('rule', () => { promiseFilter.rule = ''; }),
            active: !!promiseFilter.rule,
            spec: {
              title: L('룰 필터'), kind: 'chips', value: promiseFilter.rule, hasActive: !!promiseFilter.rule,
              onReset: () => setField('rule', ''), onChange: v => setField('rule', v),
              adminFooter: () => {
                if (!S.admin) return null;
                return h('div', { class: 'sr-pop-footer' },
                  h('button', {
                    type: 'button', class: 'btn sm',
                    onclick: () => {
                      closeActivePopover();
                      const rList = [...new Set([...(data.rules || []), ...rules])];
                      openChipColorModal({
                        title: L('룰'),
                        items: rList.map(r => ({ key: chipKeyRule(r), label: r, cls: `sr-rule-chip tone-${ruleTone(r)}` })),
                        dataObj: data,
                        onSaved: () => onFilterChange()
                      });
                    }
                  }, '칩 색상'));
              },
              options: [
                { value: '', label: L('전체 룰'), count: allPromises.length },
                ...rules.map(r => ({
                  value: r, count: allPromises.filter(p => p.rule === r).length,
                  chip: { label: r, cls: `tone-${ruleTone(r)}`, color: getChipColor(chipKeyRule(r), data) }
                }))
              ]
            }
          }),
          filterableTh(L('시나리오 제목'), {
            active: !!promiseFilter.title,
            spec: {
              title: '제목 검색', kind: 'text', value: promiseFilter.title, hasActive: !!promiseFilter.title,
              onReset: () => setField('title', ''), onChange: v => setField('title', v)
            }
          }),
          filterableTh(L('함께할 멤버'), {
            onHide: hideCol('partner', () => { promiseFilter.partner = ''; }),
            active: !!promiseFilter.partner,
            spec: {
              title: L('멤버 검색'), kind: 'text', value: promiseFilter.partner, hasActive: !!promiseFilter.partner,
              onReset: () => setField('partner', ''), onChange: v => setField('partner', v)
            }
          }),
          filterableTh('예정 역할', {
            onHide: hideCol('role', () => { promiseFilter.role = ''; }),
            active: !!promiseFilter.role,
            spec: {
              title: '예정 역할 필터', kind: 'chips', value: promiseFilter.role, hasActive: !!promiseFilter.role,
              onReset: () => setField('role', ''), onChange: v => setField('role', v),
              options: [
                { value: '', label: '전체 역할', count: allPromises.length },
                ...PROMISE_ROLE_OPTS.map(o => ({
                  value: o.value, count: allPromises.filter(p => (p.role || 'undecided') === o.value).length,
                  chip: { label: o.label, cls: o.cls }
                }))
              ]
            }
          }),
          filterableTh(L('약속일'), {
            onHide: hideCol('date', () => { if (!isCustomSort(promiseFilter.sort)) promiseFilter.sort = 'default'; }),
            active: promiseFilter.sort !== 'default',
            sortTag,
            spec: {
              title: L('약속일 정렬'), kind: 'sort', value: promiseFilter.sort, hasActive: promiseFilter.sort !== 'default',
              onReset: () => setField('sort', 'default'), onChange: v => setField('sort', v),
              options: [
                { value: 'default', label: '기본 순서 (핸들로 직접 정한 순서)' },
                { value: 'date_desc', label: L('약속일 최신순') },
                { value: 'date_asc', label: L('약속일 오래된순') },
              ]
            }
          }),
          filterableTh('링크', {
            onHide: hideCol('link', () => { promiseFilter.link = ''; }),
            active: !!promiseFilter.link,
            spec: {
              title: '링크 검색', kind: 'text', value: promiseFilter.link, hasActive: !!promiseFilter.link,
              onReset: () => setField('link', ''), onChange: v => setField('link', v)
            }
          }),
          filterableTh('메모', {
            onHide: hideCol('note', () => { promiseFilter.note = ''; }),
            active: !!promiseFilter.note,
            spec: {
              title: '메모 검색', kind: 'text', value: promiseFilter.note, hasActive: !!promiseFilter.note,
              onReset: () => setField('note', ''), onChange: v => setField('note', v)
            }
          }),
          ...customThs,
          h('th', { class: 'sr-th-manage' }, h('div', { class: 'sr-th-manage-in' }, h('span', null, '관리'), addColBtn)))),
        h('tbody', null, rows)));
  }

  async function showPromises(focusAction = '') {
    view.replaceChildren(h('p', { class: 'dim' }, '불러오는 중…'));
    let data = await load(true);
    let promises = data.promises || [];
    const topHost = h('div');
    const settingsHost = h('div');
    const importHost = h('div');
    const activeStripHost = h('div');
    const listHost = h('div');
    let dashDraft = null;
    const drawTop = () => topHost.replaceChildren(renderTopBar(data, 'promises', dashDraft));
    const refreshInPlace = async (nextAction = '') => {
      data = await load(true);
      promises = data.promises || [];
      if (!showSettings) dashDraft = null;
      updateHeadBtns();
      drawTop();
      drawSettings();
      drawImport();
      drawActiveStrip();
      preserveScroll(listHost, drawList);
      if (nextAction === 'focusQuickPromise') {
        document.querySelector('#sr-quick-promise .sr-q-title')?.focus();
      }
    };

    const openEditorModal = (entryId, promiseId = 0) => {
      if (!S.admin) return;
      const formNode = buildEditorForm(entryId, promiseId, data, {
        isModal: true,
        onClose: closeModal,
        onSaved: async () => { closeModal(); await refreshInPlace(); },
        onDeleted: async () => { closeModal(); await refreshInPlace(); }
      });
      if (formNode) openModal({ title: entryId ? L('세션 기록 수정') : L('새 세션 기록'), bodyNode: formNode });
    };

    const drawSettings = () => {
      applyFont(settingsHost.closest('.sr-root'), data.settings?.font_pt);
      if (!S.admin || !showSettings) { settingsHost.replaceChildren(); return; }
      settingsHost.replaceChildren(renderSettingsPanel(data, async () => {
        showSettings = false;
        dashDraft = null;
        await refreshInPlace();
      }, () => {
        showSettings = false;
        dashDraft = null;
        drawTop();
        drawSettings();
        updateHeadBtns();
      }, {
        onPreview: draft => { dashDraft = draft; drawTop(); },
        onChipColorsSaved: () => drawList()
      }));
    };

    const drawImport = () => {
      if (!S.admin || !showPromiseImport) { importHost.replaceChildren(); return; }
      importHost.replaceChildren(renderImportPanel('promises', data, async () => {
        showPromiseImport = false;
        await refreshInPlace();
      }, () => { showPromiseImport = false; drawImport(); updateHeadBtns(); }));
    };

    const updateHeadBtns = () => syncHeaderActions({
      canImport: S.admin,
      importOpen: showPromiseImport,
      onToggleImport: () => {
        showPromiseImport = !showPromiseImport;
        if (showPromiseImport) { showSettings = false; dashDraft = null; drawTop(); }
        drawSettings(); drawImport(); updateHeadBtns();
      },
      canExport: promises.length > 0,
      onExport: () => exportCSV(`session-promises-${BOARD}.csv`,
        ['상태', L('룰'), L('시나리오 제목'), L('함께할 멤버'), ...(GENERAL ? [] : ['예정 역할']), L('약속일'), L('시나리오 링크'), '메모', ...scopeColumns(data, 'promises').map(c => c.name)],
        promises.map(p => [
          PROMISE_STATUS[p.status] || p.status,
          p.rule, p.title, p.partner, ...(GENERAL ? [] : [ROLE_LABEL[p.role] || p.role]), p.promised_at, p.scenario_url, p.note,
          ...scopeColumns(data, 'promises').map(c => formatCustomValue(c, p.custom && p.custom[c.id])),
        ])),
      canSettings: S.admin,
      settingsOpen: showSettings,
      onToggleSettings: () => {
        showSettings = !showSettings;
        if (showSettings) showPromiseImport = false;
        else { dashDraft = null; drawTop(); }
        drawImport(); drawSettings(); updateHeadBtns();
      }
    });

    const drawActiveStrip = () => {
      const refresh = () => { drawActiveStrip(); drawList(); };
      const tags = [];
      if (promiseFilter.status) tags.push({ label: '상태', value: PROMISE_STATUS[promiseFilter.status] || promiseFilter.status, onRemove: () => { promiseFilter.status = ''; refresh(); } });
      if (promiseFilter.rule) tags.push({ label: L('룰'), value: promiseFilter.rule, onRemove: () => { promiseFilter.rule = ''; refresh(); } });
      if (promiseFilter.title) tags.push({ label: '제목', value: promiseFilter.title, onRemove: () => { promiseFilter.title = ''; refresh(); } });
      if (promiseFilter.partner) tags.push({ label: L('멤버'), value: promiseFilter.partner, onRemove: () => { promiseFilter.partner = ''; refresh(); } });
      if (promiseFilter.role) tags.push({ label: '역할', value: ROLE_LABEL[promiseFilter.role] || '미정', onRemove: () => { promiseFilter.role = ''; refresh(); } });
      if (promiseFilter.note) tags.push({ label: '메모', value: promiseFilter.note, onRemove: () => { promiseFilter.note = ''; refresh(); } });
      if (promiseFilter.link) tags.push({ label: '링크', value: promiseFilter.link, onRemove: () => { promiseFilter.link = ''; refresh(); } });
      tags.push(...customFilterTags(scopeColumns(data, 'promises'), promiseFilter, refresh));
      if (promiseFilter.sort !== 'default') {
        const sLbl = customSortLabel(scopeColumns(data, 'promises'), promiseFilter.sort)
          || (promiseFilter.sort === 'date_asc' ? L('약속일 오래된순') : L('약속일 최신순'));
        tags.push({ label: '정렬', value: sLbl, onRemove: () => { promiseFilter.sort = 'default'; refresh(); } });
      }
      const strip = renderActiveFilterStrip(tags, () => { resetPromiseFilters(); refresh(); });
      activeStripHost.replaceChildren(...(strip ? [strip] : []));
    };

    const drawList = () => {
      const ftTitle = promiseFilter.title.trim().toLowerCase();
      const ftPartner = promiseFilter.partner.trim().toLowerCase();
      const ftNote = promiseFilter.note.trim().toLowerCase();

      const filtered = promises.filter(p => {
        if (promiseFilter.status && p.status !== promiseFilter.status) return false;
        if (promiseFilter.rule && p.rule !== promiseFilter.rule) return false;
        if (promiseFilter.role && (p.role || 'undecided') !== promiseFilter.role) return false;
        if (ftTitle && !String(p.title || '').toLowerCase().includes(ftTitle)) return false;
        if (ftPartner && !String(p.partner || '').toLowerCase().includes(ftPartner)) return false;
        if (ftNote && !String(p.note || '').toLowerCase().includes(ftNote)) return false;
        if (promiseFilter.link && !String(p.scenario_url || '').toLowerCase().includes(promiseFilter.link.trim().toLowerCase())) return false;
        if (!matchCustomFilters(p, scopeColumns(data, 'promises'), promiseFilter)) return false;
        return true;
      });

      if (isCustomSort(promiseFilter.sort)) {
        filtered.sort((a, b) => compareCustomSort(a, b, scopeColumns(data, 'promises'), promiseFilter.sort));
      } else if (promiseFilter.sort === 'date_desc' || promiseFilter.sort === 'date_asc') {
        filtered.sort((a, b) => {
          const da = a.promised_at || '', db = b.promised_at || '';
          if (!!da !== !!db) return da ? -1 : 1;
          if (da !== db) return promiseFilter.sort === 'date_asc' ? da.localeCompare(db) : db.localeCompare(da);
          return b.id - a.id;
        });
      }

      listHost.replaceChildren(renderPromisesTable(filtered, promises, data, nextAction => refreshInPlace(nextAction), () => {
        drawActiveStrip();
        drawList();
      }, {
        onOpenEdit: entryId => openEditorModal(entryId, 0),
        onCellSaved: drawTop,
        onConvert: pId => openEditorModal(0, pId),
        onReorder: async (ids, movedId) => {
          const byId = new Map(promises.map(x => [x.id, x]));
          const prev = promises.slice();
          promises = ids.map(id => byId.get(id)).filter(Boolean);
          data.promises = promises;
          preserveScroll(listHost, drawList);
          listHost.querySelector(`tr[data-promise-id="${movedId}"] .sr-row-handle`)?.focus({ preventScroll: true });
          try {
            await api('session-record_promise_reorder', { method: 'POST', json: { ids } });
          } catch (e) {
            promises = prev;
            data.promises = prev;
            preserveScroll(listHost, drawList);
            toast('순서 저장 실패 · ' + e.message, true);
          }
        },
        onOpenColSettings: () => openColumnsModal(data, 'promises', () => refreshInPlace())
      }));
    };

    const adminBox = document.getElementById('admin');
    if (adminBox && S.admin) {
      const onAdminClick = e => {
        const a = e.target && e.target.closest ? e.target.closest('a[href="#/write"]') : null;
        if (!a) return;
        e.preventDefault();
        openEditorModal(0, 0);
      };
      adminBox.addEventListener('click', onAdminClick);
      if (Array.isArray(cleanups)) cleanups.push(() => adminBox.removeEventListener('click', onAdminClick));
    }

    updateHeadBtns();
    drawTop();
    drawSettings();
    drawImport();
    drawActiveStrip();
    drawList();
    view.replaceChildren(skinRoot(data,
      topHost,
      settingsHost,
      importHost,
      activeStripHost,
      listHost));
    if (focusAction === 'focusQuickPromise') {
      document.querySelector('#sr-quick-promise .sr-q-title')?.focus();
    }
  }

  // ---------------------------------------------------------------- 세션 작성 / 수정 에디터 (모달 & #/write · #/edit/:id)
  function buildEditorForm(id, promiseId, data, { isModal = false, onClose, onSaved, onDeleted } = {}) {
    let initial = null;
    let sourcePromise = null;
    if (id > 0) {
      initial = (data.entries || []).find(e => e.id === id);
      if (!initial) return null;
    } else if (promiseId > 0) {
      sourcePromise = (data.promises || []).find(p => p.id === promiseId) || null;
    }

    const defCalId = Number(data.settings?.cal_board_id || 0);
    const entry = initial ? { ...initial, dates: (initial.dates || []).map(d => ({ ...d })) } : {
      id: 0,
      title: sourcePromise ? sourcePromise.title : '',
      rule: sourcePromise ? sourcePromise.rule : '',
      status: 'done',
      role: sourcePromise && sourcePromise.role !== 'undecided' ? sourcePromise.role : '',
      dates: sourcePromise && sourcePromise.promised_at
        ? [{ date: sourcePromise.promised_at, all_day: true, start_time: '20:00', end_time: '23:00', minutes: 0, cal_event_id: 0 }]
        : [],
      total_minutes: 0,
      manual_minutes: false,
      members: sourcePromise ? sourcePromise.partner : '',
      pcs: '',
      tool: '',
      scenario_url: sourcePromise ? sourcePromise.scenario_url : '',
      trpg_post_id: 0,
      note: sourcePromise ? sourcePromise.note : '',
      spoiler: false,
      color: (data.palette && data.palette[0]) || '#BFD7FF',
      cal_sync: defCalId > 0 && !!data.settings?.cal_sync_default,
      cal_board_id: defCalId,
      promise_id: sourcePromise ? sourcePromise.id : 0,
    };

    const ruleListId = 'sr-ed-rules';
    const titleIn = h('input', { class: 'sr-in sr-title-in', type: 'text', maxlength: '200', required: true, value: entry.title, placeholder: L('시나리오 제목을 입력하세요') });
    const ruleIn = rulePickField(data, entry.rule, { emptyLabel: L('룰 선택') });
    const statusSel = h('select', { class: 'sr-in' },
      ['done', 'playing', 'planned', 'dropped'].map(s => h('option', { value: s, selected: entry.status === s }, STATUS_LABEL[s])));
    const spoilerChk = h('input', { type: 'checkbox', checked: !!entry.spoiler });

    let selectedColor = entry.color || '#BFD7FF';
    const colorCustom = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(selectedColor) ? selectedColor : '#BFD7FF', 'aria-label': '직접 색상 선택' });
    const paletteBtns = [];
    const paintColorState = () => {
      paletteBtns.forEach(b => b.classList.toggle('on', b.dataset.c === selectedColor));
      colorCustom.value = /^#[0-9a-f]{6}$/i.test(selectedColor) ? selectedColor : '#BFD7FF';
    };
    const paletteWrap = h('div', { class: 'sr-colors' },
      (data.palette || ['#BFD7FF']).map(c => {
        const b = h('button', {
          type: 'button', class: 'sr-swatch', 'data-c': c, style: `background:${c}`,
          'aria-label': `색상 ${c}`, onclick: () => { selectedColor = c; paintColorState(); }
        });
        paletteBtns.push(b);
        return b;
      }),
      colorCustom);
    colorCustom.addEventListener('input', () => { selectedColor = colorCustom.value.toUpperCase(); paintColorState(); });
    paintColorState();

    const noteIn = h('textarea', { class: 'sr-in', rows: '3', maxlength: '10000', placeholder: '메모를 입력하세요' }, entry.note || '');

    const customCols = (data.settings && Array.isArray(data.settings.columns)) ? data.settings.columns : [];
    const customGetters = {};
    const customLists = [];
    const customFieldNodes = customCols.map((col, idx) => {
      const initVal = entry.custom && entry.custom[col.id];
      if (col.type === 'checkbox') {
        const cb = h('input', { type: 'checkbox', checked: !!initVal });
        customGetters[col.id] = () => cb.checked;
        return h('label', { class: 'sr-check-inline sr-ed-custom-chk' }, cb, col.name);
      }
      if (col.type === 'chip') {
        const field = chipPickField({
          value: typeof initVal === 'string' ? initVal : '', emptyLabel: `${col.name} 선택`,
          styleOf: v => ({ cls: `tone-${ruleTone(v)}`, color: getChipColor(chipKeyCol(col.id, v), data) }),
          open: (b, cur, set) => openCustomChipPicker(b, col, data.entries || [], cur, set, { dataObj: data })
        });
        customGetters[col.id] = () => field.value.trim();
        return h('div', { class: 'sr-field' }, h('span', null, `${col.name} (스마트칩)`), field.node);
      }
      if (col.type === 'multi_chip') {
        let arr = Array.isArray(initVal) ? initVal.slice() : [];
        const host = h('div', { class: 'sr-chip-field' });
        const paint = () => {
          const trigger = h('button', {
            type: 'button', class: 'sr-multi-trigger', title: `${col.name} 편집`,
            onclick: () => openMultiChipPicker(trigger, col, data.entries || [], arr, next => { arr = next; paint(); }, { dataObj: data })
          }, arr.length
            ? h('div', { class: 'sr-multi-chips' }, arr.map(t => smartChip(t, `tone-${ruleTone(t)}`, { color: getChipColor(chipKeyCol(col.id, t), data) })))
            : h('span', { class: 'dim' }, '+ 선택'));
          host.replaceChildren(trigger);
        };
        paint();
        customGetters[col.id] = () => parseCustomCellValue(col, arr);
        return h('div', { class: 'sr-field' }, h('span', null, `${col.name} (다중 칩)`), host);
      }
      const typeAttr = col.type === 'date' ? 'text' : (col.type === 'number' ? 'number' : (col.type === 'url' ? 'url' : 'text'));
      const ph = col.type === 'date' ? 'YYYY-MM-DD 또는 YYYY-MM-DD ~ YYYY-MM-DD' : (col.type === 'url' ? 'https://…' : '');
      const inp = h('input', { class: 'sr-in', type: typeAttr, step: col.type === 'number' ? 'any' : null, value: initVal != null ? String(initVal) : '', placeholder: ph });
      customGetters[col.id] = () => parseCustomCellValue(col, inp.value);
      return h('label', { class: 'sr-field' }, h('span', null, col.name), inp);
    });

    const rounds = entry.dates;
    const roundsList = h('div', { class: 'sr-rounds-ed' });
    const manualMinChk = h('input', { type: 'checkbox', checked: !!entry.manual_minutes || (!rounds.length && entry.total_minutes > 0) });
    const manualHrIn = h('input', { class: 'sr-in sr-num', type: 'number', min: '0', max: '9999', value: String(Math.floor((entry.total_minutes || 0) / 60)), 'aria-label': '총 시간' });
    const manualMinIn = h('input', { class: 'sr-in sr-num', type: 'number', min: '0', max: '59', value: String((entry.total_minutes || 0) % 60), 'aria-label': '총 분' });
    const totalReadout = h('strong', { class: 'sr-dur-total' }, '0분');
    const manualBox = h('div', { class: 'sr-manual-dur' }, manualHrIn, h('span', null, '시간'), manualMinIn, h('span', null, '분'));

    const updateDurationSummary = () => {
      const roundSum = rounds.reduce((acc, r) => acc + calcRoundMinutes(r), 0);
      const useManual = manualMinChk.checked || !rounds.length;
      manualBox.hidden = !useManual;
      const shownMin = useManual
        ? Math.max(0, (Number(manualHrIn.value) || 0) * 60 + Math.min(59, Math.max(0, Number(manualMinIn.value) || 0)))
        : roundSum;
      totalReadout.textContent = formatDuration(shownMin);
    };
    manualMinChk.addEventListener('change', updateDurationSummary);
    manualHrIn.addEventListener('input', updateDurationSummary);
    manualMinIn.addEventListener('input', updateDurationSummary);

    const drawRounds = () => {
      if (!rounds.length) {
        roundsList.replaceChildren(h('p', { class: 'dim sr-rounds-empty' }, '아직 등록된 회차가 없어요. 위 버튼으로 날짜를 추가하거나 캘린더 일정을 불러와 보세요.'));
        updateDurationSummary();
        return;
      }
      roundsList.replaceChildren(...rounds.map((r, idx) => {
        const dIn = h('input', { class: 'sr-in', type: 'date', value: r.date || todayStr(), 'aria-label': `${idx + 1}회차 시작 날짜` });
        const endDIn = h('input', { class: 'sr-in', type: 'date', value: r.end_date || '', 'aria-label': `${idx + 1}회차 종료 날짜 (선택)` });
        const endWrap = h('label', { class: 'sr-r-allmin' }, h('span', { class: 'dim' }, '~'), endDIn);
        const allChk = h('input', { type: 'checkbox', checked: !!r.all_day });
        const sIn = h('input', { class: 'sr-in', type: 'time', value: r.start_time || '20:00', 'aria-label': `${idx + 1}회차 시작 시각` });
        const eIn = h('input', { class: 'sr-in', type: 'time', value: r.end_time || '23:00', 'aria-label': `${idx + 1}회차 종료 시각` });
        const alldayMin = h('input', { class: 'sr-in sr-num', type: 'number', min: '0', max: '1440', value: String(r.minutes || 0), placeholder: '분', 'aria-label': `${idx + 1}회차 진행 시간(분)` });
        const durTag = h('span', { class: 'sr-r-dur' });
        const timeBox = h('div', { class: 'sr-r-times' }, sIn, h('span', null, '~'), eIn);
        const minBox = h('label', { class: 'sr-r-allmin' }, alldayMin, h('span', null, '분'));

        const syncRow = () => {
          r.date = dIn.value;
          r.end_date = (endDIn.value && r.date && endDIn.value > r.date) ? endDIn.value : '';
          r.all_day = allChk.checked;
          endWrap.hidden = !(r.all_day || r.end_date);
          timeBox.hidden = r.all_day;
          minBox.hidden = !r.all_day;
          if (!r.all_day) {
            r.start_time = sIn.value || '20:00';
            r.end_time = eIn.value || '23:00';
            r.minutes = calcRoundMinutes(r);
          } else {
            r.minutes = Math.max(0, Math.min(10080, Number(alldayMin.value) || 0));
          }
          durTag.textContent = r.all_day ? (r.minutes > 0 ? formatDuration(r.minutes) : '하루 종일') : formatDuration(r.minutes);
          updateDurationSummary();
        };
        dIn.addEventListener('input', syncRow);
        endDIn.addEventListener('input', syncRow);
        allChk.addEventListener('change', syncRow);
        sIn.addEventListener('input', syncRow);
        eIn.addEventListener('input', syncRow);
        alldayMin.addEventListener('input', syncRow);
        syncRow();

        return h('div', { class: 'sr-round-row' },
          h('span', { class: 'sr-round-idx' }, `${idx + 1}회차`),
          dIn,
          endWrap,
          h('label', { class: 'sr-check-inline' }, allChk, '하루 종일'),
          timeBox,
          minBox,
          durTag,
          r.repeat_source_id ? smartChip('반복 사본', 'cal', { title: '원본 반복 일정은 변경되지 않아요.' }) :
          r.cal_event_id > 0 ? smartChip('CAL', 'cal', { title: `연결된 캘린더 일정 #${r.cal_event_id}` }) : null,
          btn('삭제', () => { rounds.splice(idx, 1); drawRounds(); }, 'sm sr-quiet-danger'));
      }));
    };

    const cals = data.calendars || [];
    const calSyncChk = h('input', { type: 'checkbox', checked: !!entry.cal_sync });
    const calTargetSel = h('select', { class: 'sr-in', 'aria-label': '연동할 캘린더 선택' },
      h('option', { value: '0' }, cals.length ? '캘린더 선택' : '등록된 캘린더 없음'),
      cals.map(c => h('option', { value: String(c.id), selected: Number(entry.cal_board_id || defCalId) === c.id }, `${c.title} (${c.slug})`)));
    const syncCalFields = () => { calTargetSel.disabled = !calSyncChk.checked; };
    calSyncChk.addEventListener('change', syncCalFields);
    syncCalFields();

    const pickerMonth = h('input', { class: 'sr-in', type: 'month', value: todayStr().slice(0, 7), 'aria-label': '캘린더 월 선택' });
    const pickerSearch = h('input', { class: 'sr-in', type: 'search', maxlength: '200', autocomplete: 'off',
      placeholder: '일정 제목 검색 · 전체 기간', 'aria-label': '전체 기간 일정 제목 검색' });
    const pickerList = h('div', { class: 'sr-picker-list' });
    const pickerStatus = h('small', { class: 'dim', role: 'status' });
    const moreEvents = btn('더 보기', () => loadCalPicker(pickerList.childElementCount), 'sm');
    const pickerHost = h('div', { class: 'sr-cal-picker', hidden: true },
      h('div', { class: 'sr-picker-head' }, h('strong', null, '불러올 캘린더 일정'), pickerMonth,
        btn('닫기', () => { pickerHost.hidden = true; }, 'sm')),
      pickerSearch, pickerStatus, pickerList, moreEvents);
    let pickerVersion = 0;
    let pickerTimer;
    const loadCalPicker = async (offset = 0) => {
      clearTimeout(pickerTimer);
      const version = ++pickerVersion;
      const cid = Number(calTargetSel.value) || defCalId || (cals[0]?.id || 0);
      const q = pickerSearch.value.trim();
      const month = pickerMonth.value || todayStr().slice(0, 7);
      pickerMonth.disabled = !!q;
      moreEvents.hidden = true;
      if (!offset) pickerList.replaceChildren();
      if (!cid) { pickerStatus.textContent = '먼저 캘린더를 등록해 주세요.'; return; }
      pickerStatus.textContent = '일정을 불러오는 중…';
      try {
        const params = new URLSearchParams({ cal_board_id: cid, month, q, offset });
        const res = await api('session-record_cal_events', { query: '&' + params });
        if (version !== pickerVersion) return;
        const evs = res.data?.events || [];
        pickerList.append(...evs.map(ev => btn(
            `${ev.repeating ? '[반복] ' : ''}${ev.start_date}${ev.end_date && ev.end_date > ev.start_date ? ' ~ ' + ev.end_date : ''} ${ev.all_day ? '(종일)' : `${ev.start_time}~${ev.end_time}`} · ${ev.title}`,
            () => {
              if (ev.repeating && rounds.some(r => r.repeat_source_id === ev.id && r.date === ev.start_date)) {
                toast('이미 불러온 회차예요.', true);
                return;
              }
              const newRound = {
                date: ev.start_date,
                end_date: ev.end_date && ev.end_date > ev.start_date ? ev.end_date : '',
                all_day: !!ev.all_day,
                start_time: ev.start_time || '20:00', end_time: ev.end_time || '23:00',
                minutes: 0, cal_event_id: ev.repeating ? 0 : ev.id, repeat_source_id: ev.repeating ? ev.id : 0,
              };
              newRound.minutes = calcRoundMinutes(newRound);
              rounds.push(newRound);
              if (!titleIn.value.trim()) titleIn.value = ev.title;
              if (/^#[0-9a-f]{6}$/i.test(ev.color || '')) { selectedColor = ev.color.toUpperCase(); paintColorState(); }
              if (!ev.repeating) {
                calSyncChk.checked = true;
                calTargetSel.value = String(cid);
                syncCalFields();
              }
              drawRounds();
              pickerHost.hidden = true;
              toast(ev.repeating ? '선택한 회차를 복사했어요. 원본 반복 일정은 유지돼요.' : '캘린더 일정을 회차로 불러왔어요.');
            }, 'sm')));
        const count = pickerList.childElementCount;
        pickerStatus.textContent = count
          ? (q ? '전체 기간 · 오늘과 가까운 순' : month) + ' · ' + count + '건 표시'
          : (q ? '제목이 일치하는 일정이 없어요.' : month + '에 등록된 일정이 없어요.');
        moreEvents.hidden = !res.data?.has_more;
      } catch (e) {
        if (version !== pickerVersion) return;
        pickerStatus.textContent = e.message;
        moreEvents.hidden = !offset;
      }
    };
    pickerSearch.addEventListener('input', () => {
      ++pickerVersion;
      clearTimeout(pickerTimer);
      pickerList.replaceChildren();
      moreEvents.hidden = true;
      pickerMonth.disabled = !!pickerSearch.value.trim();
      pickerStatus.textContent = '검색 중…';
      pickerTimer = setTimeout(loadCalPicker, 220);
    });
    pickerSearch.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!e.isComposing) loadCalPicker();
      }
    });
    pickerMonth.addEventListener('change', () => loadCalPicker());
    calTargetSel.addEventListener('change', () => { if (!pickerHost.hidden) loadCalPicker(); });

    const addRoundBtn = btn('+ 회차 추가', () => {
      const lastDate = rounds.length ? rounds[rounds.length - 1].date : todayStr();
      const prev = rounds.length ? rounds[rounds.length - 1] : null;
      rounds.push({
        date: lastDate || todayStr(), all_day: false,
        start_time: prev && !prev.all_day ? prev.start_time : '20:00',
        end_time: prev && !prev.all_day ? prev.end_time : '23:00',
        minutes: 180, cal_event_id: 0,
      });
      drawRounds();
    }, 'sm');
    const importCalBtn = btn('캘린더 일정에서 불러오기', () => {
      pickerHost.hidden = !pickerHost.hidden;
      if (!pickerHost.hidden) { loadCalPicker(); pickerSearch.focus(); }
    }, 'sm');

    drawRounds();

    const submitBtn = h('button', { class: 'btn solid', type: 'submit' }, entry.id ? '수정 저장' : L('세션 저장'));
    const cancelHref = sourcePromise ? '#/promises' : '#/';
    const cancelNode = (isModal && onClose)
      ? btn('취소', onClose, '')
      : h('a', { class: 'btn', href: cancelHref }, '취소');
    const delBtn = entry.id ? btn('삭제', async () => {
      if (!await askSession(L`“${entry.display_title || entry.title}” 세션 기록을 삭제할까요?\n연동된 캘린더 일정도 함께 삭제됩니다.`)) return;
      delBtn.disabled = true;
      try {
        await api('session-record_delete', { method: 'POST', json: { id: entry.id } });
        await load(true);
        toast(L('세션 기록을 삭제했어요.'));
        if (onDeleted) await onDeleted();
        else location.hash = '#/';
      } catch (e) { toast(e.message, true); delBtn.disabled = false; }
    }, 'danger') : null;

    const form = h('form', {
      class: isModal ? 'sr-editor sr-editor-in-modal' : 'paper sr-editor',
      onsubmit: async e => {
        e.preventDefault();
        const t = titleIn.value.trim();
        if (!t) { toast(L('시나리오 제목을 입력해 주세요.'), true); titleIn.focus(); return; }
        const calIdNum = calSyncChk.checked ? (Number(calTargetSel.value) || 0) : 0;
        if (calSyncChk.checked && calIdNum <= 0) {
          toast('연동할 캘린더를 선택하거나 캘린더 연동 체크를 해제해 주세요.', true);
          return;
        }
        const useManual = manualMinChk.checked || !rounds.length;
        const manualTotal = Math.max(0, (Number(manualHrIn.value) || 0) * 60 + Math.min(59, Math.max(0, Number(manualMinIn.value) || 0)));
        submitBtn.disabled = true;
        try {
          const customOut = {};
          for (const col of customCols) {
            const val = customGetters[col.id] ? customGetters[col.id]() : '';
            if (val !== '' && val !== false && !(Array.isArray(val) && !val.length)) {
              customOut[col.id] = val;
              if (col.type === 'chip' && typeof val === 'string') await addOptionsToColumn(data, col.id, [val]);
              if (col.type === 'multi_chip' && Array.isArray(val)) await addOptionsToColumn(data, col.id, val);
            }
          }
          const payload = {
            id: entry.id || 0, title: t, rule: ruleIn.value.trim(), status: statusSel.value, role: entry.role || '',
            dates: rounds, manual_minutes: useManual, total_minutes: manualTotal,
            members: entry.members || '', pcs: entry.pcs || '', tool: entry.tool || '',
            scenario_url: entry.scenario_url || '', trpg_post_id: Number(entry.trpg_post_id) || 0,
            note: noteIn.value.trim(), custom: customOut, spoiler: spoilerChk.checked, color: selectedColor,
            cal_sync: calSyncChk.checked, cal_board_id: calIdNum, promise_id: entry.promise_id || 0,
          };
          const saved = (await api('session-record_save', { method: 'POST', json: payload })).data;
          await load(true);
          toast(L('세션 기록을 저장했어요.'));
          if (onSaved) await onSaved(saved);
          else location.hash = '#/';
        } catch (err) { toast(err.message, true); submitBtn.disabled = false; }
      }
    },
    ruleDatalist(data.rules || [], ruleListId),
    ...customLists,
    sourcePromise
      ? h('div', { class: 'sr-convert-banner' }, L`공수표 「${sourcePromise.title}」에서 세션 기록으로 전환 중 — 저장하면 공수표가 자동으로 청산 완료 처리됩니다.`)
      : null,
    isModal ? null : h('h2', { class: 'sr-ed-title' }, entry.id ? L('세션 기록 수정') : L('새 세션 기록')),
    h('fieldset', { class: 'sr-sec-f' },
      h('legend', null, '기본 정보'),
      h('label', { class: 'sr-field' }, h('span', null, L('시나리오 제목 '), h('span', { class: 'sr-req', 'aria-hidden': 'true' }, '*')), titleIn),
      h('div', { class: 'sr-ed-grid2' },
        h('div', { class: 'sr-field' }, h('span', null, L('룰')), ruleIn.node),
        h('label', { class: 'sr-field' }, h('span', null, '상태'), statusSel)),
      h('div', { class: 'sr-field' }, h('span', null, L('세션 · 캘린더 색상')), paletteWrap),
      h('label', { class: 'sr-check' }, spoilerChk, '제목 스포일러 · 제목만 ■로 가려요. [비밀]처럼 표시하면 해당 부분만 가려요. (최대 9칸)')),
    customFieldNodes.length
      ? h('fieldset', { class: 'sr-sec-f' },
        h('legend', null, '사용자 정의 열'),
        h('div', { class: 'sr-ed-grid2' }, customFieldNodes))
      : null,
    h('fieldset', { class: 'sr-sec-f' },
      h('legend', null, L('진행 날짜 · 시간 · 캘린더 연동')),
      h('div', { class: 'sr-rounds-bar' }, addRoundBtn, importCalBtn),
      pickerHost,
      roundsList,
      h('div', { class: 'sr-dur-row' },
        h('span', null, '총 진행 시간: ', totalReadout),
        h('label', { class: 'sr-check-inline' }, manualMinChk, '총 시간 직접 입력'),
        manualBox),
      h('div', { class: 'sr-calsync-row' },
        h('label', { class: 'sr-check-inline' }, calSyncChk, L('캘린더에 세션 일정 자동 등록/수정')),
        calTargetSel)),
    h('label', { class: 'sr-field' }, h('span', null, '메모'), noteIn),
    h('div', { class: 'sr-ed-acts' },
      cancelNode,
      delBtn,
      submitBtn));

    return form;
  }

  async function showEditor(id, promiseId = 0) {
    if (!S.admin) throw new Error(L('관리자만 세션 기록을 작성·수정할 수 있어요.'));
    view.replaceChildren(h('p', { class: 'dim' }, '에디터를 준비하는 중…'));
    let data = await load(false);
    if (id > 0 && !(data.entries || []).find(e => e.id === id)) {
      data = await load(true);
    }
    const form = buildEditorForm(id, promiseId, data, { isModal: false });
    if (!form) {
      view.replaceChildren(skinRoot(data,
        h('p', { class: 'dim empty' }, L('수정할 세션 기록을 찾을 수 없어요.')),
        h('a', { class: 'btn', href: '#/' }, icon(SVG.back), '목록으로')));
      return;
    }
    view.replaceChildren(skinRoot(data, form));
  }

  // ---------------------------------------------------------------- 라우터
  function syncPageHead() {
    if (!S.board) return;
    const h1 = document.querySelector('.head h1');
    if (h1 && S.board.title) h1.textContent = S.board.title;
    const crumb = document.querySelector('.crumb');
    if (crumb) crumb.textContent = S.board.label || L('SESSION RECORD');
  }

  async function route(a, b) {
    closeActivePopover();
    closeModal();
    clearHeaderActions();
    if (Array.isArray(cleanups)) cleanups.push(closeActivePopover, closeModal, clearHeaderActions);
    syncPageHead();
    syncWriteLabel();
    if (a === 'promises') await showPromises();
    else if (a === 'entry' || a === 'edit') { showSettings = false; await showEntries('', Number(b) || 0); }
    else if (a === 'write') {
      showSettings = false;
      const m = /^promise-(\d+)$/.exec(b || '');
      await showEditor(0, m ? Number(m[1]) : 0);
    }
    else await showEntries();
  }

  return { route };
};

let skin = null;
async function route(a, b) {
  if (!skin) {
    const { data } = await boardApi('session-record_list');
    skin ??= createSkin(data, restart);
  }
  await skin.route(a, b);
}
async function restart() {
  skin = null;
  const [, a, b] = location.hash.split('/');
  await route(a, b);
}
window.NHSessionRecord = { route };
})();
