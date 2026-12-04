'use strict';
// Roll20 커스텀 시트 쇼케이스 스킨
//  #/            목록 (카드마다 축소 미리보기)
//  #/p/2         목록 2쪽
//  #/sheet/12    미리보기 + (관리자만) HTML / CSS / translation 복사
//  #/write  #/edit/12
// 미리보기는 github.com/roll20/roll20-character-sheets 의 시트 구조를 따라요:
//  .charsheet 안에 렌더, name="attr_*" 입력, fieldset.repeating_* 반복 섹션, button[type=roll]/[type=action],
//  translation.json(data-i18n*), 시트 워커(<script type="text/worker">)는 Roll20 API를 흉내 낸 런타임 위에서 실행해요.
//  <rolltemplate>은 롤 버튼을 누르면 Roll20 채팅 카드처럼 그려요. class마다 sheet- 짝을 붙여서 .sheet-foo / .foo CSS가 둘 다 먹어요.
(() => {
  const get = (name, params) => api(name, { query: '&' + new URLSearchParams(params) });
  const post = (name, json) => api(name, { method: 'POST', json });
  const VOID_TAGS = /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i;
  const RESERVED =/^(sheet-|repeating_|repcontainer$|repitem$|repcontrol|itemcontrol$|charsheet$|btn$|pictos$|ui-|nh-)/;

  function parseTranslation(text) {
    if (!String(text || '').trim()) return {};
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('translation.json은 { "키": "문장" } 형태여야 해요.');
    return data;
  }

  // translation.json 적용: data-i18n(글자), data-i18n-placeholder/title/label/aria-label/alt(속성), data-i18n-list(순서)
  function applyI18n(doc, tr) {
    const low = {};
    for (const k of Object.keys(tr)) if (typeof tr[k] === 'string' && !(k.trim().toLowerCase() in low)) low[k.trim().toLowerCase()] = tr[k];
    const t = key => { key = String(key || '').trim(); return typeof tr[key] === 'string' ? tr[key] : low[key.toLowerCase()] ?? null; };   // 대소문자·공백만 다른 키도 찾아요
    doc.querySelectorAll('[data-i18n]').forEach(el => { const v = t(el.getAttribute('data-i18n')); if (v !== null) el.textContent = v; });
    for (const a of ['placeholder', 'title', 'label', 'aria-label', 'alt']) {
      doc.querySelectorAll(`[data-i18n-${a}]`).forEach(el => { const v = t(el.getAttribute('data-i18n-' + a)); if (v !== null) el.setAttribute(a, v); });
    }
    doc.querySelectorAll('[data-i18n-list]').forEach(list => {
      const order = t(list.getAttribute('data-i18n-list'));
      if (order === null) return;
      for (const key of order.split(',').map(s => s.trim()).filter(Boolean)) {
        const item = [...list.children].find(c => c.getAttribute('data-i18n-list-item') === key);
        if (item) list.append(item);
      }
    });
  }

  // ── 미리보기 문서 만들기 ─────────────────────────────────
  function sheetBody(html, tr) {
    // 굴림 템플릿은 표 안에 {{#조건}} 글자가 섞여 있어서 DOM으로 파싱하면 깨져요. 원문 그대로 떼어 둬요.
    const templates = {};
    html = String(html).replace(/<rolltemplate\b([^>]*)>([\s\S]*?)<\/rolltemplate\s*>/gi, (_, attrs, inner) => {
      const m = attrs.match(/class\s*=\s*["']?[^"'>]*?(?:sheet-)?rolltemplate-([\w-]+)/i);
      if (m) templates[m[1].toLowerCase()] = inner;
      return '';
    });
    // Roll20은 <button ... /> 같은 스스로 닫는 태그를 그 자리에서 닫아요. 브라우저는 "/"를 무시하고 열린 채로 둬서
    // 뒤에 오는 label·input을 버튼 안에 삼켜 버리니, 미리 <button ...></button>으로 바꿔 둬요.
    html = html.replace(/<([a-zA-Z][\w-]*)((?:\s+[^\s>"'=\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>"']+))?)*)\s*\/>/g,
      (all, tag, attrs) => VOID_TAGS.test(tag) ? all : '<' + tag + attrs + '></' + tag + '>');
    const doc = new DOMParser().parseFromString('<body>' + html + '</body>', 'text/html');  // 파싱만 해요(실행·로딩 없음)
    const workers = [...doc.querySelectorAll('script')]
      .filter(s => (s.getAttribute('type') || '').toLowerCase() === 'text/worker').map(s => s.textContent);
    doc.querySelectorAll('script, rolltemplate, iframe, object, embed, base, meta, link').forEach(n => n.remove());
    doc.querySelectorAll('*').forEach(el => {
      for (const a of [...el.attributes]) if (/^on/i.test(a.name)) el.removeAttribute(a.name);
      // sheet- 접두사 짝을 더해서 예전 방식(.sheet-foo)·새 방식(.foo) CSS가 둘 다 먹게 해요
      for (const c of [...el.classList]) if (!RESERVED.test(c)) el.classList.add('sheet-' + c);
    });
    applyI18n(doc, tr);
    // 반복 섹션: Roll20처럼 원본 fieldset은 틀로만 숨기고 repcontainer + Add/Modify 버튼을 만들어요
    doc.querySelectorAll('fieldset').forEach(fs => {
      const group = [...fs.classList].find(c => c.startsWith('repeating_'));
      if (!group) return;
      fs.classList.add('nh-tpl');
      fs.style.display = 'none';
      const box = doc.createElement('div');
      box.className = 'repcontainer'; box.dataset.groupname = group;
      const ctl = doc.createElement('div');
      ctl.className = 'repcontrol'; ctl.dataset.groupname = group;
      ctl.innerHTML = '<button type="button" class="btn repcontrol_edit">Modify</button><button type="button" class="btn repcontrol_add">+Add</button>';
      fs.after(box, ctl);
    });
    return { html: doc.body.innerHTML, workers, templates };
  }

  const BASE_CSS = `html,body{margin:0;background:#fff;color:#000}
:where(body){font:13px/1.4 "Helvetica Neue",Helvetica,Arial,sans-serif;padding:12px}
:where(.charsheet){position:relative}
:where(.charsheet label){display:inline-block;vertical-align:middle}
:where(.charsheet ul,.charsheet ol){padding:0;margin:0 0 10px 25px}
:where(.charsheet input[type=text],.charsheet input[type=number],.charsheet select,.charsheet textarea){box-sizing:border-box;border:1px solid #ccc;border-radius:3px;padding:3px 5px;font:inherit;background:#fff}
:where(.charsheet input[type=number]){width:4.5em}:where(.charsheet textarea){width:100%;min-height:60px}
:where(.charsheet button[type=roll],.charsheet button[type=action]){white-space:nowrap}
:where(.charsheet button[type=roll]){cursor:pointer;border:1px solid #aaa;border-radius:4px;background-color:#eee;padding:2px 8px;font:inherit}
:where(.charsheet button[type=roll])::before{content:"\\2685  "}
:where(.charsheet button.nh-own-icon){padding:0}.charsheet button.nh-own-icon::before{content:none}
:where(.charsheet .repitem){position:relative;padding:3px 0}
:where(.charsheet .itemcontrol){display:none;position:absolute;inset:0;background:#0001;z-index:5;text-align:right}
:where(.charsheet.nh-editing .itemcontrol){display:block}
:where(.charsheet .repcontrol){overflow:hidden;margin:4px 0}
:where(.charsheet .repcontrol .btn,.charsheet .itemcontrol .btn){font:12px Arial,sans-serif;border:1px solid #bbb;border-radius:3px;background:#f5f5f5;padding:3px 9px;cursor:pointer;margin-left:4px}
:where(.charsheet .repcontrol .repcontrol_add){float:left;margin:0}:where(.charsheet .repcontrol .repcontrol_edit){float:right}
#nh-roll{position:absolute;left:12px;top:12px;background:#222;color:#fff;padding:8px 14px;border-radius:6px;font:12px/1.5 monospace;opacity:0;transition:opacity .2s;pointer-events:none;max-width:90%;white-space:pre-wrap;word-break:break-all;z-index:99999}
#nh-roll.on{opacity:1}#nh-roll.bad{background:#a12a2a}
#nh-chat{position:absolute;z-index:99998;width:260px;background:#fff;border:1px solid #ccc;border-radius:4px;box-shadow:0 6px 20px #0004;font:13px/1.4 "Helvetica Neue",Helvetica,Arial,sans-serif;color:#000}
#nh-chat[hidden]{display:none}#nh-chat .message{padding:6px 8px 8px;position:relative}#nh-chat .by{font-weight:bold;margin-bottom:4px;color:#333}
.nh-chat-x{position:absolute;top:2px;right:4px;border:0;background:none;font-size:16px;line-height:1;cursor:pointer;color:#888}
.nh-missing{color:#a12a2a;font-size:11px;margin-bottom:4px;white-space:pre-line}
.inlinerollresult{display:inline-block;min-width:1.5em;text-align:center;padding:0 3px;border:2px solid #fef68e;background:#fef68e;border-radius:3px;font-weight:bold;cursor:help}
.inlinerollresult.fullcrit{border-color:#3fb315}.inlinerollresult.fullfail{border-color:#b31515}.inlinerollresult.importantroll{border-color:#4a57ed}
.sheet-rolltemplate-default table{width:100%;border:1px solid #000;border-collapse:separate;border-spacing:0;background:#fff}
.sheet-rolltemplate-default caption{background:#7e2d40;color:#fff;font-weight:bold;padding:4px;text-align:left;border-radius:3px 3px 0 0}
.sheet-rolltemplate-default td{padding:4px;vertical-align:top}.sheet-rolltemplate-default tr:nth-child(odd){background:#eee}.sheet-rolltemplate-default .sheet-key{font-weight:bold;white-space:nowrap}`;

  // 시트 안(iframe, 사이트와 분리됨)에서 도는 Roll20 흉내 런타임.
  //  속성 저장소 + DOM 동기화, 반복 섹션, 시트 워커 API(on/getAttrs/setAttrs/getSectionIDs/generateRowID/
  //  removeRepeatingRow/getTranslationByKey/startRoll…), 롤 버튼 주사위 계산.
  function runtime(TR, TPL) {
    var root = document.querySelector('.charsheet'), vals = {}, handlers = {}, ctx = null, rollN = 0;
    var lc = function (s) { return String(s).toLowerCase(); };
    var later = function (fn) { var c = ctx; setTimeout(function () { var o = ctx; ctx = c; try { fn(); } finally { ctx = o; } }, 0); };
    var tip = document.createElement('div'); tip.id = 'nh-roll'; document.body.appendChild(tip);
    var lastBtn = null;
    function say(t, bad) {
      var r = lastBtn && lastBtn.isConnected ? lastBtn.getBoundingClientRect() : null;   // 누른 버튼 바로 아래에 띄워요(미리보기 틀이 길어서)
      tip.style.top = (r ? r.bottom + scrollY + 6 : scrollY + 12) + 'px';
      tip.style.left = (r ? Math.max(8, Math.min(r.left + scrollX, document.documentElement.clientWidth - 320)) : 12) + 'px';
      tip.textContent = t; tip.className = 'on' + (bad ? ' bad' : ''); clearTimeout(tip.t); tip.t = setTimeout(function () { tip.className = ''; }, bad ? 6000 : 3500); }
    window.addEventListener('error', function (e) { say('시트 워커 오류: ' + (e.message || e.error), true); });

    function attrName(el) { var n = el.getAttribute('name') || ''; return n.indexOf('attr_') === 0 ? lc(n.slice(5)) : ''; }
    function rowOf(el) { return el.closest('.repitem'); }
    function sectionOf(row) { return lc(row.parentNode.getAttribute('data-groupname')); }
    function fullName(el) { var row = rowOf(el); return row ? sectionOf(row) + '_' + lc(row.getAttribute('data-reprowid')) + '_' + attrName(el) : attrName(el); }
    function isField(el) { return /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName); }
    function readEl(el) { return el.type === 'checkbox' ? (el.checked ? el.value : '0') : el.value; }
    function container(section) {
      return [].filter.call(root.querySelectorAll('.repcontainer'), function (c) { return lc(c.getAttribute('data-groupname')) === section; })[0];
    }
    function findRow(section, id) {
      var c = container(section);
      return c ? [].filter.call(c.children, function (r) { return lc(r.getAttribute('data-reprowid')) === id; })[0] : null;
    }
    function split(name) { var m = name.match(/^(repeating_[^_]+)_(-[a-z0-9-]+)_(.+)$/); return m ? { section: m[1], id: m[2], field: m[3] } : null; }
    function resolve(name) {
      name = lc(name);
      if (split(name)) return name;
      var m = name.match(/^(repeating_[^_]+)_(.+)$/);
      if (m && ctx && ctx.section === m[1]) return m[1] + '_' + ctx.id + '_' + m[2];
      return name;
    }
    function elsFor(name) {
      var p = split(name), scope = root, field = name;
      if (p) { scope = findRow(p.section, p.id); field = p.field; if (!scope) return []; }
      return [].filter.call(scope.querySelectorAll('[name]'), function (el) {
        return attrName(el) === field && !el.closest('.nh-tpl') && (p || !rowOf(el));
      });
    }
    function writeDom(name, v) {
      elsFor(name).forEach(function (el) {
        if (el.type === 'checkbox' || el.type === 'radio') el.checked = el.value === v;
        else if (el.hasAttribute('data-nh-formula')) return;   // 자동 계산 칸은 autocalc()가 채워요
        else if (isField(el)) el.value = v;
        else if (el.tagName !== 'BUTTON') el.textContent = v;
      });
    }
    // Roll20 autocalc: disabled 입력칸의 value="@{a}+@{b}" 공식을 계산해서 보여 줘요(속성 값은 공식 그대로)
    function autocalc() {
      [].forEach.call(root.querySelectorAll('[data-nh-formula]'), function (el) {
        if (el.closest('.nh-tpl')) return;
        var r = calc(fill(el.getAttribute('data-nh-formula'), rowOf(el)));
        el.value = isNaN(r.result) ? '' : String(Math.round(r.result * 100) / 100);
      });
    }
    function initFrom(scope) {
      [].forEach.call(scope.querySelectorAll('[name^="attr_"]'), function (el) {
        if (el.closest('.nh-tpl') || !isField(el)) return;
        // type="number" 칸은 브라우저가 "@{a}+@{b}" 같은 글자 값을 비워 버려서, 원래 value 속성에서 공식을 읽어요
        var raw = el.getAttribute('value') || '';
        if (el.disabled && /@\{/.test(raw)) el.setAttribute('data-nh-formula', raw);
        if (el.type === 'radio' && !el.checked) return;
        var n = fullName(el);
        if (!(n in vals) || el.type === 'radio') vals[n] = el.hasAttribute('data-nh-formula') ? raw : readEl(el);
      });
      [].forEach.call(scope.querySelectorAll('[name^="attr_"]'), function (el) {
        if (el.closest('.nh-tpl')) return;
        var n = fullName(el); if (n in vals) writeDom(n, vals[n]);
      });
    }
    function newId() {
      var s = '-', abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
      for (var i = 0; i < 19; i++) s += abc[Math.floor(Math.random() * abc.length)];
      return s;
    }
    function addRow(section, id) {
      var c = container(section); if (!c) return null;
      var fs = c.previousElementSibling; if (!fs || fs.tagName !== 'FIELDSET') return null;
      var row = document.createElement('div');
      row.className = 'repitem'; row.setAttribute('data-reprowid', id || newId());
      row.innerHTML = '<div class="itemcontrol"><button type="button" class="btn btn-danger pictos repcontrol_del">삭제</button></div>' + fs.innerHTML;
      c.appendChild(row);
      initFrom(row);
      if (typeof cmp === "function") { autocalc(); ownIcons(); }
      return row;
    }
    function fire(trigger, info) {
      (handlers[lc(trigger)] || []).forEach(function (cb) {
        try { cb(info); } catch (e) { say('시트 워커 오류: ' + e.message, true); console.error(e); }
      });
    }
    function changed(name, prev, v, sourceType) {
      var p = split(name), info = { sourceAttribute: name, sourceType: sourceType, previousValue: prev, newValue: v, triggerName: name };   // Roll20처럼 triggerName은 속성 이름 그대로("change:" 없이)
      autocalc();
      later(function () {
        if (p) {
          ctx = { section: p.section, id: p.id };
          fire('change:' + p.section + ':' + p.field, info);
          fire('change:' + p.section, info);
        } else fire('change:' + name, info);
      });
    }

    // ── Roll20 시트 워커 API ──
    window.on = function (events, cb) { String(events).split(/\s+/).filter(Boolean).forEach(function (e) { (handlers[lc(e)] = handlers[lc(e)] || []).push(cb); }); };
    window.getAttrs = function (names, cb) {
      var out = {};
      (names || []).forEach(function (n) { var k = resolve(n); out[n] = k in vals ? vals[k] : undefined; });
      if (cb) later(function () { cb(out); });
    };
    window.setAttrs = function (obj, opts, cb) {
      if (typeof opts === 'function') { cb = opts; opts = {}; }
      opts = opts || {};
      Object.keys(obj || {}).forEach(function (k) {
        var name = resolve(k), p = split(name), v = obj[k] == null ? '' : String(obj[k]), prev = vals[name];
        if (p && !findRow(p.section, p.id)) addRow(p.section, p.id);
        vals[name] = v; writeDom(name, v);
        if (!opts.silent && prev !== v) changed(name, prev, v, 'sheetworker');
      });
      if (cb) later(cb);
    };
    window.getSectionIDs = function (section, cb) {
      section = lc(section); if (section.indexOf('repeating_') !== 0) section = 'repeating_' + section;
      var c = container(section), ids = c ? [].map.call(c.children, function (r) { return r.getAttribute('data-reprowid'); }) : [];
      later(function () { cb(ids); });
    };
    window.generateRowID = newId;
    window.removeRepeatingRow = function (rowName) {
      var m = lc(rowName).match(/^(repeating_[^_]+)_(-[a-z0-9-]+)$/); if (!m) return;
      var row = findRow(m[1], m[2]); if (!row) return;
      var prefix = m[1] + '_' + m[2] + '_', removed = {};
      Object.keys(vals).forEach(function (k) { if (k.indexOf(prefix) === 0) { removed[k] = vals[k]; delete vals[k]; } });
      row.remove();
      later(function () { fire('remove:' + m[1], { sourceAttribute: m[1] + '_' + m[2], sourceType: 'sheetworker', removedInfo: removed, triggerName: 'remove:' + m[1] + '_' + m[2] }); });
    };
    window.getTranslationByKey = function (key) { var v = tr(key); return v === null ? false : v; };
    window.getTranslationLanguage = function () { return 'ko'; };
    window.getActiveCharacterId = function () { return '-nhpreview'; };
    window.setActiveCharacterId = function () { return '-nhpreview'; };   // 캐릭터가 하나뿐이라 이전 값도 같아요
    window.setDefaultToken = window.setSectionOrder = function () {};

    // ── 주사위 (Roll20 인라인 롤 문법) ──
    //  NdF, 수정자 cs/cf(크리·펌블 범위), k/kh/kl/d/dh/dl(남기기·버리기), r/ro(다시 굴림), !(폭발),
    //  >N <N =N(성공 개수), [라벨], floor/ceil/round/abs, 겹친 [[ ]]
    var cmp = function (op, n, v) { return op === '>' ? v >= n : op === '<' ? v <= n : v === n; };
    function rollDice(count, faces, mods) {
      var fate = /^f$/i.test(faces), f = fate ? 1 : Math.max(1, +faces || 1), lo = fate ? -1 : 1;
      var m = { cs: null, cf: null, keep: null, drop: null, reroll: null, once: false, explode: null, succ: null };
      var re = /(cs|cf|kh|kl|dh|dl|k|d|ro|r|!!|!p|!|)([<>=]?)(\d*)/gi, x;
      while ((x = re.exec(mods)) && x[0] !== '') {
        var key = lc(x[1]), op = x[2] || '=', val = x[3] === '' ? null : +x[3];
        if (key === 'cs') m.cs = { op: op, n: val == null ? f : val };
        else if (key === 'cf') m.cf = { op: op, n: val == null ? lo : val };
        else if (key === 'k' || key === 'kh') m.keep = { hi: true, n: val || 1 };
        else if (key === 'kl') m.keep = { hi: false, n: val || 1 };
        else if (key === 'd' || key === 'dl') m.drop = { hi: false, n: val || 1 };
        else if (key === 'dh') m.drop = { hi: true, n: val || 1 };
        else if (key === 'r' || key === 'ro') { m.reroll = { op: op, n: val == null ? lo : val }; m.once = key === 'ro'; }
        else if (key.charAt(0) === '!') m.explode = { op: x[2] ? op : '=', n: val == null ? f : val };
        else if (!key && x[2]) m.succ = { op: op, n: val == null ? 0 : val };
      }
      var one = function () { return fate ? Math.floor(Math.random() * 3) - 1 : 1 + Math.floor(Math.random() * f); };
      var dice = [];
      for (var i = 0; i < Math.min(+count || 1, 200); i++) {
        var v = one(), guard = 0;
        if (m.reroll) while (cmp(m.reroll.op, m.reroll.n, v) && guard++ < (m.once ? 1 : 50)) v = one();
        dice.push(v);
        if (m.explode && !fate) { guard = 0; while (cmp(m.explode.op, m.explode.n, v) && guard++ < 50 && dice.length < 400) { v = one(); dice.push(v); } }
      }
      var used = dice.map(function (v, i) { return { v: v, i: i, on: true }; });
      var sorted = used.slice().sort(function (a, b) { return a.v - b.v; });
      if (m.keep) (m.keep.hi ? sorted.slice(0, Math.max(0, sorted.length - m.keep.n)) : sorted.slice(m.keep.n)).forEach(function (d) { d.on = false; });
      if (m.drop) (m.drop.hi ? sorted.slice(sorted.length - m.drop.n) : sorted.slice(0, m.drop.n)).forEach(function (d) { d.on = false; });
      var crit = false, fumble = false, total = 0;
      used.forEach(function (d) {
        if (!d.on) return;
        if (m.cs ? cmp(m.cs.op, m.cs.n, d.v) : (!fate && f > 1 && d.v === f)) crit = true;
        if (m.cf ? cmp(m.cf.op, m.cf.n, d.v) : (!fate && f > 1 && d.v === 1)) fumble = true;
        total += m.succ ? (cmp(m.succ.op, m.succ.n, d.v) ? 1 : 0) : d.v;
      });
      return { total: total, dice: dice, crit: crit, fumble: fumble,
        text: '(' + used.map(function (d) { return d.on ? d.v : '~~' + d.v + '~~'; }).join('+') + ')' };
    }
    function calc(expr) {
      var src = String(expr).trim(), dice = [], crit = false, fumble = false, shown = [];
      var e = src.replace(/\[[^\[\]]*\]/g, '')                       // 라벨 [STR] 빼기
        .replace(/[{}]/g, '')
        .replace(/(\d*)d(\d+|f)((?:(?:cs|cf|kh|kl|dh|dl|k|d|ro|r|!!|!p|!)?[<>=]?\d*)*)/gi, function (all, n, f, mods) {
          var r = rollDice(n === '' ? 1 : n, f, mods);
          dice = dice.concat(r.dice); crit = crit || r.crit; fumble = fumble || r.fumble; shown.push(r.text);
          return '(' + r.total + ')';
        })
        .replace(/\b(floor|ceil|round|abs)\(/gi, function (_, fn) { return 'Math.' + lc(fn) + '('; })
        .replace(/(^|[+\-*/%(])(\s*)(?=[+*/%)]|\s*$)/g, '$1$2 0 ');   // 빈 속성 값 자리(예: 1d20+ )는 0으로
      var result = NaN;
      if (/^[\d+\-*/%().\s]*$/.test(e.replace(/Math\.(floor|ceil|round|abs)/g, ''))) { try { result = Function('return (' + e + ')')(); } catch (x) { /* NaN */ } }
      if (typeof result !== 'number' || !isFinite(result)) result = NaN;
      return { result: result, expression: src, dice: dice, crit: crit, fumble: fumble, detail: shown.length ? shown.join(' ') + ' → ' + e : e };
    }
    // 겹친 인라인 롤: 바깥 [[ ]]만 결과 칸으로 보이고, 안쪽은 숫자로 바꿔서 계산해요
    function inlineRolls(text, each) {
      var out = '', i = 0;
      while (i < text.length) {
        var s = text.indexOf('[[', i);
        if (s < 0) { out += each(null, text.slice(i)); break; }
        out += each(null, text.slice(i, s));
        var depth = 0, j = s, end = -1;
        while (j < text.length) {
          if (text.substr(j, 2) === '[[') { depth++; j += 2; }
          else if (text.substr(j, 2) === ']]') { depth--; j += 2; if (!depth) { end = j; break; } }
          else j++;
        }
        if (end < 0) { out += each(null, text.slice(s)); break; }
        var inner = text.slice(s + 2, end - 2);
        while (inner.indexOf('[[') >= 0) inner = inlineRolls(inner, function (r, plain) { return r ? String(isNaN(r.result) ? 0 : r.result) : plain; });
        out += each(calc(inner), null);
        i = end;
      }
      return out;
    }
    // 번역 찾기: 정확히 같은 키 → 대소문자·앞뒤 공백만 다른 키 순서로 찾고, 없으면 null
    var TRL = {};
    Object.keys(TR).forEach(function (k) { if (typeof TR[k] === 'string' && !(lc(k.trim()) in TRL)) TRL[lc(k.trim())] = TR[k]; });
    function tr(key, miss) {
      key = String(key).trim();
      if (typeof TR[key] === 'string') return TR[key];
      if (lc(key) in TRL) return TRL[lc(key)];
      if (miss && miss.indexOf(key) < 0) miss.push(key);
      return null;
    }
    function i18n(text, miss) { return String(text).replace(/\^\{([^}]+)\}/g, function (_, k) { var v = tr(k, miss); return v === null ? k.trim() : v; }); }
    // 굴림 템플릿 안의 data-i18n* 도 Roll20처럼 번역해요
    function i18nDom(scope, miss) {
      [].forEach.call(scope.querySelectorAll('[data-i18n]'), function (el) { var v = tr(el.getAttribute('data-i18n'), miss); if (v !== null) el.textContent = v; });
      ['placeholder', 'title', 'label', 'aria-label', 'alt'].forEach(function (a) {
        [].forEach.call(scope.querySelectorAll('[data-i18n-' + a + ']'), function (el) { var v = tr(el.getAttribute('data-i18n-' + a), miss); if (v !== null) el.setAttribute(a, v); });
      });
    }
    // @{이름} 하나 찾기. 반복 섹션 안이면 그 줄 → 전체 순서로 찾고, 못 찾으면 null
    function lookup(k, row) {
      k = lc(k.trim());
      if (k === 'character_name') return vals.character_name || '미리보기 캐릭터';
      if (k === 'character_id') return '-nhpreview';
      if (row) {
        var sec = sectionOf(row), id = lc(row.getAttribute('data-reprowid'));
        var field = k.indexOf(sec + '_') === 0 ? k.slice(sec.length + 1) : k;   // @{repeating_skills_name}처럼 섹션 이름을 붙여 써도 돼요
        var rk = sec + '_' + id + '_' + field;
        if (rk in vals) return vals[rk];
      }
      var gk = resolve(k);
      return gk in vals ? vals[gk] : null;
    }
    function fill(text, row, missing, missTr) {   // @{속성} 값 · ^{번역} · ?{질문|기본값} 채우기 (반복 섹션 안이면 그 줄 기준)
      for (var i = 0; i < 5 && /@\{[^}]+\}/.test(text); i++) {
        text = text.replace(/@\{([^}]+)\}/g, function (all, ref) {
          // @{이름}, @{이름|max}, @{캐릭터|이름}, @{selected|이름}, @{캐릭터|이름|max}
          var p = ref.split('|').map(function (x) { return x.trim(); }), max = lc(p[p.length - 1]) === 'max';
          if (max) p.pop();
          var name = p[p.length - 1] + (max ? '_max' : '');
          var v = lookup(name, row);
          if (v === null) { if (missing && missing.indexOf(name) < 0) missing.push(name); return '0'; }
          return v;
        });
      }
      text = i18n(text, missTr);
      for (i = 0; i < 5 && /\?\{[^{}]*\}/.test(text); i++) {   // 질문 창 대신 기본값(첫 번째 선택지)
        text = text.replace(/\?\{([^{}]*)\}/g, function (_, q) {
          var parts = q.split('|');
          if (parts.length < 2) return '';
          var first = parts[1], comma = first.indexOf(',');
          return parts.length > 2 ? (comma >= 0 ? first.slice(comma + 1) : first) : first;
        });
      }
      return text.replace(/&\{(noerror|tracker)[^}]*\}/gi, '').replace(/%\{[^}]*\}/g, '');
    }
    var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    // 인라인 롤 결과: Roll20 채팅처럼 span.inlinerollresult (+ fullcrit / fullfail / importantroll)
    function inline(r, shown) {
      var cls = r.crit && r.fumble ? ' importantroll' : r.crit ? ' fullcrit' : r.fumble ? ' fullfail' : '';
      var v = shown != null ? shown : isNaN(r.result) ? r.expression : Math.round(r.result * 100) / 100;
      return '<span class="inlinerollresult showtip tipsy-n-right' + cls + '" title="' + esc('Rolling ' + r.expression + ' = ' + r.detail) + '">' + esc(v) + '</span>';
    }
    // "&{template:x} {{k=v}} …" → { tpl, props(이름→html), rolls(이름→결과) }
    function parseRoll(str) {
      var tpl = '', props = {}, rolls = {}, order = [], n = 0;
      str = String(str).replace(/&\{template:([^}]*)\}/i, function (_, t) { tpl = lc(t.trim()); return ''; });
      var rest = str.replace(/\{\{([\s\S]*?)\}\}(?!\])/g, function (_, body) {
        var at = body.indexOf('='), key = (at < 0 ? body : body.slice(0, at)).trim(), val = at < 0 ? '' : body.slice(at + 1);
        var html = inlineRolls(val, function (r, plain) {
          if (!r) return esc(plain);
          if (!(key in rolls)) rolls[key] = r;
          return inline(r);
        });
        if (!(key in props)) order.push(key);
        props[key] = html.trim();
        return '';
      }).trim();
      if (!tpl) {          // 템플릿이 없는 일반 롤: "/roll 1d20+3" 또는 [[ ]] 섞인 문장
        var plain = rest.match(/^\/(?:r|roll)\s+([\s\S]+)$/i), r;
        if (plain) { r = calc(plain[1]); return { plain: '<span class="formula">' + esc(plain[1]) + '</span> = ' + inline(r), rolls: { roll0: r } }; }
        var out = inlineRolls(rest, function (q, p) { if (!q) return esc(p); rolls['roll' + (n++)] = q; return inline(q); });
        return { plain: out, rolls: rolls };
      }
      return { tpl: tpl, props: props, rolls: rolls, order: order };
    }

    // ── 굴림 템플릿 (<rolltemplate class="sheet-rolltemplate-이름">) ──
    var DEFAULT_TPL = '<table><caption>{{name}}</caption>{{#allprops() name}}<tr><td class="sheet-key">{{key}}</td><td>{{value}}</td></tr>{{/allprops() name}}</table>';
    // 비교 대상 값: 롤 결과 → 결과값, 일반 속성 → 숫자로 읽은 값, 그 밖엔 숫자
    // computed::이름 → finishRoll로 넘긴 값(없으면 원래 굴림 결과)
    var bare = function (k) { return k.replace(/^computed::/, ''); };
    function valueOf(d, k) {
      var c = /^computed::/.test(k);
      k = bare(k);
      if (k in d.computed) return parseFloat(d.computed[k]);
      if (d.rolls[k]) return d.rolls[k].result;
      if (k in d.props) return parseFloat(String(d.props[k]).replace(/<[^>]*>/g, ''));
      return c ? NaN : parseFloat(k);
    }
    function test(expr, d) {
      var parts = expr.trim().split(/\s+/), fn = parts[0];
      if (!/\(\)$/.test(fn)) { var pk = bare(expr.trim()); return pk in d.props || pk in d.computed; }
      var args = parts.slice(1);
      var nArgs = { 'rollTotal()': 1, 'rollGreater()': 1, 'rollLess()': 1, 'rollBetween()': 2, 'rollWasCrit()': 0, 'rollWasFumble()': 0 }[fn];
      if (nArgs == null) return false;
      var key = args.slice(0, args.length - nArgs).join(' '), r = d.rolls[bare(key)];   // 속성 이름에 공백이 있어도 돼요
      var tot = valueOf(d, key);
      var a = args.slice(args.length - nArgs).map(function (x) { return valueOf(d, x); });
      switch (fn) {
        case 'rollTotal()': return tot === a[0];
        case 'rollGreater()': return tot > a[0];
        case 'rollLess()': return tot < a[0];
        case 'rollBetween()': return tot >= a[0] && tot <= a[1];
        case 'rollWasCrit()': return !!(r && r.crit);
        case 'rollWasFumble()': return !!(r && r.fumble);
      }
      return false;
    }
    function render(src, d, loop) {
      var out = '', i = 0;
      while (i < src.length) {
        var open = src.indexOf('{{', i);
        if (open < 0) { out += src.slice(i); break; }
        out += src.slice(i, open);
        var close = src.indexOf('}}', open);
        if (close < 0) { out += src.slice(open); break; }
        var tag = src.slice(open + 2, close).trim();
        i = close + 2;
        var m = tag.match(/^(#\^|#|\^)\s*([\s\S]+)$/);
        if (!m) {                                   // {{key}} · {{computed::key}} · allprops 안의 {{key}}/{{value}}
          if (tag.charAt(0) === '/') continue;
          if (loop && tag === 'key') out += esc(loop.key);
          else if (loop && tag === 'value') out += loop.value;
          else if (/^computed::/.test(tag)) { var ck = tag.slice(10); out += ck in d.computed ? esc(d.computed[ck]) : (d.props[ck] || ''); }
          else out += d.props[tag] || '';
          continue;
        }
        var neg = m[1] !== '#', body = m[2].trim();
        var endTag = '{{/' + (m[1] === '#' ? '' : '^') + body + '}}';
        var startTag = src.slice(open, i), depth = 1, j = i, end = -1;
        while (j < src.length) {                    // 같은 블록이 겹쳐 있어도 짝을 맞춰요
          var nx = src.indexOf(startTag, j), ne = src.indexOf(endTag, j);
          if (ne < 0) break;
          if (nx >= 0 && nx < ne) { depth++; j = nx + startTag.length; continue; }
          if (--depth === 0) { end = ne; break; }
          j = ne + endTag.length;
        }
        if (end < 0) end = src.length;
        var inner = src.slice(i, end);
        i = end < src.length ? end + endTag.length : src.length;
        if (/^allprops\(\)/.test(body)) {
          var skip = body.slice(10).trim().split(/\s+/).filter(Boolean);
          if (neg) continue;
          d.order.forEach(function (k) { if (skip.indexOf(k) < 0) out += render(inner, d, { key: k, value: d.props[k] }); });
          continue;
        }
        if (test(body, d) !== neg) out += render(inner, d, loop);
      }
      return out;
    }
    // 화면에 붙이기 전에 class마다 sheet- 접두사 짝을 더해요(예전 방식 CSS와 새 방식 CSS 둘 다 먹게)
    function dual(scope) {
      [].forEach.call(scope.querySelectorAll('[class]'), function (el) {
        [].slice.call(el.classList).forEach(function (c) { if (!/^(sheet-|inlinerollresult|showtip|tipsy-|fullcrit|fullfail|importantroll)/.test(c)) el.classList.add('sheet-' + c); });
      });
    }

    // Roll20 채팅 메시지처럼 보여 주는 카드(누른 버튼 아래)
    var chat = document.createElement('div');
    chat.id = 'nh-chat'; chat.className = 'textchatcontainer';
    chat.hidden = true;
    document.body.appendChild(chat);
    var cards = {};
    function show(rollId) {
      var d = cards[rollId]; if (!d) return;
      var inner;
      if (d.plain != null) inner = '<div class="formattedformula">' + d.plain + '</div>';
      else {
        var src = TPL[d.tpl] != null ? i18n(TPL[d.tpl], d.missTr) : d.tpl === 'default' ? DEFAULT_TPL : null;   // 템플릿 안의 ^{키}도 번역해요
        inner = src == null
          ? '<div class="nh-missing">굴림 템플릿 “' + esc(d.tpl) + '”을(를) 찾을 수 없어요.</div>' + render(DEFAULT_TPL, d)
          : '<div class="sheet-rolltemplate-' + esc(d.tpl) + '">' + render(src, d) + '</div>';
      }
      chat.innerHTML = '<div class="content"><div class="message rollresult you"><div class="spacer"></div>' +
        '<div class="by">미리보기:</div><div class="nh-missing" hidden></div>' + inner + '</div></div><button type="button" class="nh-chat-x" aria-label="닫기">×</button>';
      var msg = chat.querySelector('.message');
      i18nDom(msg, d.missTr);
      // Roll20의 "No attribute was found"처럼 못 찾은 속성·번역 키를 빨간 줄로 알려 줘요
      var lines = [];
      if (d.missing.length) lines.push('못 찾은 속성: ' + d.missing.map(function (m) { return '@{' + m + '}'; }).join(', '));
      if (d.missTr.length) lines.push('translation.json에 없는 키: ' + d.missTr.join(', '));
      var warn = msg.querySelector('.nh-missing');
      if (lines.length) { warn.textContent = lines.join('\n'); warn.hidden = false; }
      dual(msg);
      var r = lastBtn && lastBtn.isConnected ? lastBtn.getBoundingClientRect() : null;
      chat.hidden = false;
      chat.style.top = (r ? r.bottom + scrollY + 6 : scrollY + 12) + 'px';
      chat.style.left = Math.max(6, Math.min(r ? r.left + scrollX : 12, document.documentElement.clientWidth - chat.offsetWidth - 6)) + 'px';
    }
    function roll(str, row) {
      var missing = [], missTr = [], d = parseRoll(fill(String(str), row, missing, missTr));
      d.missing = missing; d.missTr = missTr;
      d.computed = {}; d.rollId = 'nh' + (++rollN);
      cards[d.rollId] = d;
      show(d.rollId);
      return d;
    }
    window.startRoll = function (str, cb) {
      var d = roll(str, ctx ? findRow(ctx.section, ctx.id) : null), results = {};
      Object.keys(d.rolls).forEach(function (k) { var r = d.rolls[k]; results[k] = { result: r.result, dice: r.dice, expression: r.expression }; });
      var res = { rollId: d.rollId, results: results };
      if (cb) later(function () { cb(res); });
      return Promise.resolve(res);
    };
    window.finishRoll = function (rollId, computed) {
      var d = cards[rollId]; if (!d) return;
      Object.keys(computed || {}).forEach(function (k) {
        d.computed[k] = computed[k];
        if (d.rolls[k]) d.props[k] = d.props[k].replace(/<span class="inlinerollresult[\s\S]*?<\/span>/, inline(d.rolls[k], computed[k]));
      });
      show(rollId);
    };

    // ── 사용자 조작 ──
    function userChange(el) {
      if (!el.getAttribute || el.closest('.nh-tpl') || !attrName(el) || !isField(el)) return;
      if (el.type === 'radio' && !el.checked) return;
      var n = fullName(el), prev = vals[n], v = readEl(el);
      if (prev === v) return;
      vals[n] = v; writeDom(n, v);
      changed(n, prev, v, 'player');
    }
    document.addEventListener('change', function (e) { userChange(e.target); });
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button');
      if (b && b.classList.contains('nh-chat-x')) { chat.hidden = true; return; }
      if (!chat.contains(e.target)) chat.hidden = true;
      if (!b) return;
      var row = rowOf(b);
      lastBtn = b;
      if (b.classList.contains('repcontrol_add')) {
        e.preventDefault();
        var c = b.parentNode.previousElementSibling, sec = lc(c.getAttribute('data-groupname')), nr = addRow(sec);
        if (nr) later(function () { ctx = { section: sec, id: lc(nr.getAttribute('data-reprowid')) }; fire('change:' + sec, { sourceAttribute: sec + '_' + ctx.id, sourceType: 'player', triggerName: sec + '_' + ctx.id }); });
      } else if (b.classList.contains('repcontrol_edit')) {
        e.preventDefault(); root.classList.toggle('nh-editing'); b.textContent = root.classList.contains('nh-editing') ? 'Done' : 'Modify';
      } else if (b.classList.contains('repcontrol_del')) {
        e.preventDefault(); window.removeRepeatingRow(sectionOf(row) + '_' + row.getAttribute('data-reprowid'));
      } else if (lc(b.getAttribute('type')) === 'roll') {
        e.preventDefault();
        var v = b.getAttribute('value') || '';
        if (v) roll(v, row); else say('(공식 없음)');
      } else if (lc(b.getAttribute('type')) === 'action') {
        e.preventDefault();
        var act = lc((b.getAttribute('name') || '').replace(/^act_/i, ''));
        if (!act) return;
        var info = { sourceType: 'player', triggerName: 'clicked:' + act };
        if (row) {
          var sec2 = sectionOf(row), id = lc(row.getAttribute('data-reprowid'));
          info.sourceAttribute = sec2 + '_' + id + '_' + act; info.triggerName = 'clicked:' + info.sourceAttribute;
          later(function () { ctx = { section: sec2, id: id }; fire('clicked:' + sec2 + ':' + act, info); });
        } else { info.sourceAttribute = act; later(function () { fire('clicked:' + act, info); }); }
      }
    });

    initFrom(root);
    // 맞춤: 고정 너비 시트가 틀보다 넓으면 시트 전체를 틀 너비에 맞게 줄여요(가로 스크롤 없이)
    function fit() {
      root.style.zoom = '';
      var avail = document.documentElement.clientWidth - 24, w = Math.max(root.scrollWidth, root.offsetWidth);
      if (w > avail + 1) root.style.zoom = String(Math.max(0.2, avail / w));
    }
    fit();
    addEventListener('resize', fit);
    addEventListener('load', fit);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    setTimeout(fit, 400);
    [].forEach.call(root.querySelectorAll('.repcontainer'), function (c) { addRow(lc(c.getAttribute('data-groupname'))); });   // 보여주기용 첫 줄
    autocalc();
    // 시트가 버튼에 주사위 그림(background-image)을 직접 넣었으면, 미리보기용 ⚅ 글자와 기본 여백을 빼요(겹침 방지)
    function ownIcons() {
      [].forEach.call(root.querySelectorAll('button[type=roll]'), function (b) {
        if (!b.closest('.nh-tpl')) b.classList.toggle('nh-own-icon', getComputedStyle(b).backgroundImage !== 'none');
      });
    }
    ownIcons();
    addEventListener('load', ownIcons);
    window.__nhStart = function () { later(function () { fire('sheet:opened', { sourceType: 'sheetworker', triggerName: 'sheet:opened' }); }); };
  }

  const scriptSafe = s => String(s).replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  function buildDoc(sheet, id, auto) {
    let tr = {};
    try { tr = parseTranslation(sheet.translation); } catch (e) { tr = {}; }
    const body = sheetBody(sheet.html || '', tr);
    const css = String(sheet.css || '').replace(/<\/style/gi, '<\\/style');
    // 높이는 body(시트) 끝과 롤 카드 끝 중 더 아래로 재요. documentElement.scrollHeight는 틀 높이보다 작아지지 않아서 줄어들지 못해요.
    const size = auto ? `<script>(function(){var c=document.getElementById('nh-chat');function s(){var b=document.body.getBoundingClientRect().bottom;if(c&&!c.hidden)b=Math.max(b,c.getBoundingClientRect().bottom+8);parent.postMessage({nhR20:'${id}',h:Math.ceil(b+scrollY)},'*')}addEventListener('load',s);if(window.ResizeObserver){var o=new ResizeObserver(s);o.observe(document.body);if(c)o.observe(c)}})()<\/script>` : '';
    return '<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>' + BASE_CSS + '</style><style>' + css +
      '</style></head><body><div class="charsheet">' + body.html + '</div>' +
      '<script>(' + runtime + ')(' + scriptSafe(JSON.stringify(tr)) + ',' + scriptSafe(JSON.stringify(body.templates)) + ')<\/script>' +
      body.workers.map(w => '<script>' + scriptSafe(w) + '\n<\/script>').join('') +
      '<script>__nhStart()<\/script>' + size + '</body></html>';
  }

  // auto=true: 내용 높이만큼 늘어나는 iframe. 시트 코드는 스크립트만 허용된 sandbox(같은 출처 접근 없음)에서 돌아요.
  function sheetFrame(auto) {
    const f = h('iframe', { class: 'r20-frame', sandbox: 'allow-scripts', title: '시트 미리보기' });
    let cur = '';
    const on = e => {
      if (auto && e.source === f.contentWindow && e.data && e.data.nhR20 === cur) f.style.height = Math.min(Math.max(+e.data.h || 0, 200), 20000) + 'px';
    };
    addEventListener('message', on);
    cleanups.push(() => removeEventListener('message', on));
    return { el: f, set(sheet) { cur = Math.random().toString(36).slice(2); f.srcdoc = buildDoc(sheet, cur, auto); } };
  }

  // ── 목록 ────────────────────────────────────────────────
  function thumb(entry) {
    const box = h('div', { class: 'r20-thumb' }, h('span', { class: 'r20-thumb-wait' }, '미리보기 준비 중…'));
    const io = new IntersectionObserver(async ([hit]) => {          // 화면 가까이 왔을 때만 불러와요
      if (!hit.isIntersecting) return;
      io.disconnect();
      try {
        const { data } = await get('roll20-sheet_entry', { id: entry.id });
        if (!box.isConnected) return;
        const fr = sheetFrame(false);
        fr.el.tabIndex = -1;
        fr.el.setAttribute('aria-hidden', 'true');
        box.replaceChildren(fr.el);
        fr.set(data);
        const fit = () => box.style.setProperty('--s', box.clientWidth / 900);
        fit();
        const ro = new ResizeObserver(fit); ro.observe(box);
        cleanups.push(() => ro.disconnect());
      } catch (e) { box.replaceChildren(h('span', { class: 'r20-thumb-wait' }, '미리보기를 불러오지 못했어요.')); }
    }, { rootMargin: '200px' });
    io.observe(box);
    cleanups.push(() => io.disconnect());
    return box;
  }

  function card(entry) {
    return h('a', { class: 'r20-card', href: '#/sheet/' + entry.id },
      thumb(entry),
      h('div', { class: 'r20-card-body' },
        entry.game_system ? h('div', { class: 'r20-tags' }, h('span', { class: 'r20-tag' }, entry.game_system)) : null,
        h('strong', { class: 'r20-card-title' }, entry.title),
        h('span', { class: 'r20-card-meta' }, [entry.author ? 'by ' + entry.author : '', entry.created_at.slice(0, 10), 'VIEW ' + entry.views].filter(Boolean).join(' · '))));
  }

  async function list(page) {
    view.replaceChildren(h('p', { class: 'dim' }, '불러오는 중…'));
    const { data } = await get('roll20-sheet_list', { page });
    const pager = (page > 1 || data.more) ? h('nav', { class: 'pager' },
      page > 1 ? h('a', { class: 'pg', href: '#/p/' + (page - 1) }, '← 이전') : null,
      h('a', { class: 'pg on' }, page),
      data.more ? h('a', { class: 'pg', href: '#/p/' + (page + 1) }, '다음 →') : null) : null;
    view.replaceChildren(...[data.entries.length
      ? h('div', { class: 'r20-grid' }, data.entries.map(card))
      : h('p', { class: 'dim empty' }, '아직 등록된 시트가 없어요.'), pager].filter(Boolean));
  }

  // ── 상세 ────────────────────────────────────────────────
  async function copyText(text, label) {
    try { await navigator.clipboard.writeText(text); }
    catch (e) {
      const ta = h('textarea', { style: 'position:fixed;opacity:0' }); ta.value = text; document.body.append(ta); ta.select();
      const done = document.execCommand('copy'); ta.remove();
      if (!done) { toast(label + ' 복사에 실패했어요.', true); return; }
    }
    toast(label + ' 내용을 복사했어요.');
  }

  async function detail(id) {
    view.replaceChildren(h('p', { class: 'dim' }, '불러오는 중…'));
    const { data: s } = await get('roll20-sheet_entry', { id, count: 1 });
    const fr = sheetFrame(true);
    const stage = h('div', { class: 'r20-stage' }, fr.el);
    const admin = S.admin ? h('span', { class: 'grp' },          // 관리자에게만: 비로그인 방문자에겐 버튼 자체가 없어요
      btn('HTML 복사', () => copyText(s.html, 'HTML')),
      btn('CSS 복사', () => copyText(s.css, 'CSS')),
      s.translation ? btn('translation 복사', () => copyText(s.translation, 'translation.json')) : null,
      h('a', { class: 'btn', href: '#/edit/' + s.id }, 'EDIT'),
      btn('DELETE', async () => {
        if (!confirm('이 시트를 삭제할까요? 되돌릴 수 없어요.')) return;
        try { await post('roll20-sheet_delete', { id: s.id }); toast('삭제했어요.'); location.hash = '#/'; } catch (e) { toast(e.message, true); }
      }, 'danger')) : null;
    const edited = s.updated_at !== s.created_at ? ' · 수정 ' + s.updated_at.slice(0, 10) : '';
    view.replaceChildren(h('div', { class: 'paper' }, h('article', { class: 'post r20-post' },
      h('header', null,
        s.game_system ? h('div', { class: 'r20-tags' }, h('span', { class: 'r20-tag' }, s.game_system)) : null,
        h('h2', null, s.title),
        h('p', { class: 'meta' }, [s.author ? 'by ' + s.author : '', 'NO.' + s.id, s.created_at.slice(0, 16) + edited, 'VIEW ' + s.views].filter(Boolean).join(' · '))),
      s.summary ? h('p', { class: 'r20-summary' }, s.summary) : null,
      stage,
      h('footer', { class: 'bar' }, h('span', { class: 'grp' }, h('a', { class: 'btn', href: '#/' }, '← LIST'),
        NHShare.button({ cls: 'btn icon', title: s.title, done: toast })), admin))));
    fr.set(s);
  }

  // ── 등록·수정 ──────────────────────────────────────────
  function codeArea(label, value, onChange) {
    const ta = h('textarea', { class: 'r20-code', spellcheck: 'false', placeholder: label + ' 내용을 붙여넣으세요' });
    ta.value = value;
    ta.addEventListener('input', () => onChange(ta.value));
    ta.addEventListener('keydown', e => {
      if (e.key !== 'Tab' || e.shiftKey) return;
      e.preventDefault();
      ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end');
      onChange(ta.value);
    });
    return ta;
  }

  async function editor(id) {
    if (!S.admin) { location.assign('../admin/'); return; }
    let s = { title: '', game_system: '', author: '', summary: '', html: '', css: '', translation: '' };
    if (id) s = (await get('roll20-sheet_entry', { id })).data;
    const field = (label, el) => h('label', { class: 'r20-field' }, h('span', null, label), el);
    const title = h('input', { class: 'in', maxlength: 200, required: true, value: s.title, placeholder: '예: 크툴루의 부름 7판 시트' });
    const system = h('input', { class: 'in', maxlength: 100, value: s.game_system, placeholder: '예: CoC 7th, D&D 5e' });
    const author = h('input', { class: 'in', maxlength: 100, value: s.author, placeholder: '제작자' });
    const summary = h('textarea', { class: 'in r20-sum', maxlength: 1000, placeholder: '시트 소개 (선택)' }); summary.value = s.summary;
    const fr = sheetFrame(false);
    let timer = 0;
    const refresh = () => { clearTimeout(timer); timer = setTimeout(draw, 350); };
    const trNote = h('p', { class: 'r20-tr-note', role: 'status' });
    const draw = () => {
      try { parseTranslation(s.translation); trNote.textContent = ''; } catch (e) { trNote.textContent = 'translation.json 오류: ' + e.message; }
      fr.set({ html: s.html, css: s.css, translation: s.translation });
    };
    const tabs = {}, panes = {
      html: codeArea('sheet.html', s.html, v => { s.html = v; refresh(); }),
      css: codeArea('sheet.css', s.css, v => { s.css = v; refresh(); }),
      translation: codeArea('translation.json', s.translation || '', v => { s.translation = v; refresh(); })
    };
    const pick = k => { for (const key in panes) { panes[key].hidden = key !== k; tabs[key].classList.toggle('on', key === k); } };
    for (const [k, label] of [['html', 'HTML'], ['css', 'CSS'], ['translation', 'TRANSLATION']]) tabs[k] = h('button', { type: 'button', class: 'ed-kind', onclick: () => pick(k) }, label);
    const submit = h('button', { class: 'btn solid', type: 'submit' }, 'SAVE');
    const form = h('form', { class: 'editor r20-editor', onsubmit: async e => {
      e.preventDefault();
      submit.disabled = true;
      try {
        const { data } = await post('roll20-sheet_save', { id: id || 0, title: title.value, game_system: system.value, author: author.value,
          summary: summary.value, html: s.html, css: s.css, translation: s.translation || '' });
        toast('저장했어요.'); location.hash = '#/sheet/' + data.id;
      } catch (err) { toast(err.message, true); submit.disabled = false; }
    } },
      field('시트 이름', title),
      h('div', { class: 'r20-row' }, field('게임 시스템', system), field('제작자', author)),
      field('소개', summary),
      h('div', { class: 'ed-kinds r20-kinds' }, Object.values(tabs)),
      trNote,
      h('div', { class: 'r20-split' },
        h('div', { class: 'r20-src' }, panes.html, panes.css, panes.translation),
        h('div', { class: 'r20-live' }, fr.el)),
      h('div', { class: 'ed-actions' }, h('a', { class: 'btn', href: id ? '#/sheet/' + id : '#/' }, 'CANCEL'), submit));
    view.replaceChildren(h('div', { class: 'paper' }, form));
    pick('html');
    draw();
  }

  window.NHRoll20 = {
    async route(action, value) {
      if (action === 'write') return editor(0);
      if (action === 'edit') return editor(parseInt(value, 10) || 0);
      if (action === 'sheet' || action === 'post') return detail(parseInt(value, 10) || 0);
      if (action === 'login') { location.assign('../admin/'); return; }
      return list(action === 'p' ? Math.max(1, Math.min(1000000, parseInt(value, 10) || 1)) : 1);
    }
  };
})();
