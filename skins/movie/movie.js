'use strict';

(() => {
  const labels = { watched: '완료', want: '위시리스트' };
  const PRESET_CATEGORIES = ['영화', '독서', '게임', '드라마', '애니', '공연'];
  const imageBase = 'https://image.tmdb.org/t/p/';
  const post = (name, json) => api(name, { method: 'POST', json });
  const get = (name, params) => {
    const clean = {};
    for (const [k, v] of Object.entries(params || {})) {
      if (v !== '' && v != null) clean[k] = v;
    }
    return api(name, { query: '&' + new URLSearchParams(clean) });
  };
  const link = (label, href, selected = false) =>
    h('a', { class: 'btn' + (selected ? ' solid' : ''), href, 'aria-current': selected ? 'page' : null }, label);

  function imageUrl(path, size = 'w500') {
    if (!path) return '';
    return path.startsWith('/') ? imageBase + size + path : path;
  }

  function categoryProfile(cat, isTmdb) {
    const c = (cat || '').trim() || (isTmdb ? '영화' : '');
    if (c === '영화') {
      return {
        release: 'Release', creator: 'Director', done: 'WATCHED', last: 'LAST WATCHED',
        wishEn: 'NOT YET', wishFlag: '보고 싶어요', wishStub: '관람 전',
        yearLabel: '개봉연도', creatorLabel: '감독', creatorPlaceholder: '예: 봉준호'
      };
    }
    if (['독서', '책', '도서', '만화'].includes(c)) {
      return {
        release: 'Published', creator: 'Author', done: 'READ', last: 'LAST READ',
        wishEn: 'TO READ', wishFlag: '읽고 싶어요', wishStub: '읽기 전',
        yearLabel: '출간연도', creatorLabel: '저자 · 출판사', creatorPlaceholder: '예: 한강'
      };
    }
    if (c === '게임') {
      return {
        release: 'Release', creator: 'Developer', done: 'PLAYED', last: 'LAST PLAYED',
        wishEn: 'TO PLAY', wishFlag: '하고 싶어요', wishStub: '플레이 전',
        yearLabel: '출시연도', creatorLabel: '개발사 · 플랫폼', creatorPlaceholder: '예: 닌텐도 / Switch'
      };
    }
    if (['드라마', '애니', '시리즈'].includes(c)) {
      return {
        release: 'Release', creator: 'Creator', done: 'WATCHED', last: 'LAST WATCHED',
        wishEn: 'NOT YET', wishFlag: '보고 싶어요', wishStub: '감상 전',
        yearLabel: '방영연도', creatorLabel: '감독 · 제작', creatorPlaceholder: '예: 제작사 또는 감독'
      };
    }
    if (['공연', '전시', '뮤지컬', '연극', '콘서트'].includes(c)) {
      return {
        release: 'Year', creator: 'Credit', done: 'SEEN', last: 'LAST SEEN',
        wishEn: 'WISH', wishFlag: '보고 싶어요', wishStub: '관람 전',
        yearLabel: '연도', creatorLabel: '연출 · 장소', creatorPlaceholder: '예: 예술의전당'
      };
    }
    return {
      release: 'Year', creator: 'Creator', done: 'DONE', last: 'LAST LOG',
      wishEn: 'WISH', wishFlag: '위시리스트', wishStub: '진행 전',
      yearLabel: '연도', creatorLabel: '감독 · 저자 · 제작사', creatorPlaceholder: '감독, 저자, 개발사 등'
    };
  }

  function listHref(status, page, cat) {
    const base = status === 'want' ? '#/want' : '#/watched';
    const p = page > 1 || cat ? '/' + page : '';
    const q = cat ? '?cat=' + encodeURIComponent(cat) : '';
    return p || q ? base + p + q : (status === 'want' ? '#/want' : '#/');
  }

  function poster(movie) {
    const frame = h('div', { class: 'movie-poster' }, h('span', null, '이미지 없음'));
    const src = imageUrl(movie.poster, 'w342');
    if (src) {
      const img = h('img', { src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
      img.addEventListener('error', () => img.remove(), { once: true });
      frame.append(img);
    }
    return frame;
  }

  function stars(interactive = false) {
    const wrap = h('span', { class: 'movie-stars', 'aria-hidden': interactive ? null : 'true' });
    const cells = Array.from({ length: 5 }, () => {
      const fill = h('span', { class: 'movie-star-fill', 'aria-hidden': 'true' }, '★');
      const cell = h('span', { class: 'movie-star' }, h('span', { 'aria-hidden': 'true' }, '★'), fill);
      wrap.append(cell);
      return { cell, fill };
    });
    return { wrap, cells, paint(score) {
      cells.forEach(({ fill }, i) => { fill.style.width = Math.max(0, Math.min(1, score - i)) * 100 + '%'; });
    } };
  }

  function ratingPicker(initial) {
    let value = Number(initial) || 0;
    const rating = stars(true);
    const readout = h('span', { class: 'movie-score' });
    const preview = score => {
      rating.paint(score);
      readout.textContent = score ? score.toFixed(1) + ' / 5' : '별점 없음';
    };
    const buttons = [];
    const select = score => {
      value = score;
      buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(score === (i + 1) / 2)));
      preview(score);
    };
    rating.cells.forEach(({ cell }, i) => {
      for (const half of [0, 1]) {
        const score = i + (half + 1) / 2;
        const button = h('button', { type: 'button', class: 'movie-star-hit ' + (half ? 'right' : 'left'),
          'aria-label': score + '점', title: score + '점', onclick: () => select(score),
          onpointerenter: event => { if (event.pointerType === 'mouse') preview(score); },
          onfocus: () => preview(score), onblur: () => preview(value) });
        buttons.push(button);
        cell.append(button);
      }
    });
    rating.wrap.addEventListener('pointerleave', () => preview(value));
    const clear = btn('지우기', () => select(0), 'sm');
    select(value);
    return { el: h('div', { class: 'movie-rating-picker', role: 'group', 'aria-label': '별점' }, rating.wrap, readout, clear),
      get value() { return value; } };
  }

  // ── 티켓 공통 ─────────────────────────────────────────────
  const VIEW_ICON = {
    grid: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"><rect x="3.5" y="5" width="7" height="14"/><rect x="13.5" y="5" width="7" height="14"/></svg>',
    wide: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"><rect x="3.5" y="5" width="17" height="14"/><path d="M3.5 14h17"/></svg>'
  };
  let viewMode = 'grid';
  try { viewMode = localStorage.getItem('nhMovieView') === 'wide' ? 'wide' : 'grid'; } catch (e) { /* 저장소를 못 써도 기본값 */ }

  function mediaImage(path, cls, size) {
    const src = imageUrl(path, size);
    if (!src) return null;
    const img = h('img', { class: cls, src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
    img.addEventListener('error', () => img.remove(), { once: true });
    return img;
  }
  const roundChip = movie => h('span', { class: 'mv-round' }, '#' + Math.max(1, Number(movie.views) || 1) + '회차');
  const dotted = date => (date || '').replaceAll('-', '.');
  const editLink = movie => S.admin
    ? h('a', { class: 'mv-edit', href: '#/edit/' + movie.id, onclick: e => e.stopPropagation() }, movie.status === 'want' ? '완료 기록' : '수정')
    : null;
  function scoreStars(rating) {
    if (!rating) return null;
    return h('span', { class: 'mv-score' },
      h('span', { class: 'mv-stars', style: '--v:' + rating * 20 + '%', 'aria-label': '5점 만점에 ' + rating + '점' }, '★★★★★'),
      ' ' + rating.toFixed(1));
  }
  function companions(movie) {
    return [...new Set((movie.companions || '').split(/[,，]+/).map(name => name.trim()).filter(Boolean))].join(', ');
  }

  // 바코드: 기록 번호와 기록일로 만든 장식용 무늬 (스캔용 아님)
  function barcode(seed, vertical) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    let pos = 0;
    (seed + seed).split('').forEach((ch, n) => {
      const d = Number(ch) || 3;
      const w = 1 + (d % 3);
      const rect = document.createElementNS(ns, 'rect');
      rect.setAttribute(vertical ? 'y' : 'x', pos);
      rect.setAttribute(vertical ? 'x' : 'y', 0);
      rect.setAttribute(vertical ? 'height' : 'width', w);
      rect.setAttribute(vertical ? 'width' : 'height', 10);
      rect.setAttribute('fill', 'currentColor');
      svg.append(rect);
      pos += w + 1 + ((d + n) % 2);
    });
    svg.setAttribute('viewBox', vertical ? `0 0 10 ${pos}` : `0 0 ${pos} 10`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    return svg;
  }

  function trackTilt(card, tilt) {
    let frame = 0, last = null;
    card.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse') return;
      last = event;
      if (frame) return;
      frame = requestAnimationFrame(() => {          // 프레임당 한 번만 갱신 (버벅임·클릭 씹힘 방지)
        frame = 0;
        const box = card.getBoundingClientRect();
        const x = (last.clientX - box.left) / box.width, y = (last.clientY - box.top) / box.height;
        card.style.setProperty('--x', x * 100 + '%');
        card.style.setProperty('--y', y * 100 + '%');
        if (tilt) {
          card.style.setProperty('--rx', (0.5 - y) * 8 + 'deg');
          card.style.setProperty('--ry', (x - 0.5) * 14 + 'deg');
        }
      });
    });
    card.addEventListener('pointerleave', () => {
      cancelAnimationFrame(frame); frame = 0;
      ['--x', '--y', '--rx', '--ry'].forEach(name => card.style.removeProperty(name));
    });
  }

  // ── 세로형: 앞면 표지, 누르면 뒤집혀서 기록 ────────────
  function portraitTicket(movie) {
    const want = movie.status === 'want';
    const rating = Number(movie.rating);
    const date = dotted(movie.watched_on);
    const profile = categoryProfile(movie.category, !!movie.tmdb_id);
    const art = movie.poster || movie.backdrop;
    const front = h('div', { class: 'mv-face mv-front' }, h('div', { class: 'mv-paper' },
      h('div', { class: 'mv-fallback' }, movie.title),
      mediaImage(art, 'mv-art', movie.poster ? 'w500' : 'w780'),
      want ? h('span', { class: 'mv-flag' }, profile.wishFlag)
        : h('div', { class: 'mv-stamp' }, h('time', { datetime: movie.watched_on }, date), roundChip(movie)),
      h('p', { class: 'mv-title' },
        movie.category ? h('em', { class: 'mv-cat' }, movie.category) : null,
        h('strong', null, movie.title),
        h('span', null, [movie.release_year, movie.director].filter(Boolean).join(' · '))),
      h('div', { class: 'mv-foil' })));
    const row = (label, value, cls) => value ? [h('dt', null, label), h('dd', { class: cls }, value)] : null;
    const sheet = h('div', { class: 'mv-sheet' },
      h('dl', { class: 'mv-spec' },
        row('Title', movie.title, 'mv-big'),
        row('Type', movie.category),
        row(profile.release, movie.release_year, 'mv-num'),
        row(profile.creator, movie.director),
        row('Rating', scoreStars(rating), 'mv-num'),
        row('With', companions(movie))),
      h('p', { class: 'mv-review' }, movie.review || ''),
      h('div', { class: 'mv-stub' },
        h('div', { class: 'mv-when mv-silver' },
          h('small', null, want ? profile.wishEn : '#' + Math.max(1, Number(movie.views) || 1) + '회차'),
          want ? profile.wishStub : h('time', { datetime: movie.watched_on }, date)),
        editLink(movie)));
    const back = h('div', { class: 'mv-face mv-back' }, h('div', { class: 'mv-paper' }, mediaImage(art, 'mv-tint', 'w185'), sheet));
    const turn = h('button', { type: 'button', class: 'mv-turn' });
    const card = h('article', { class: 'mv-ticket' + (want ? ' is-want' : '') + (art ? '' : ' no-art') },
      h('div', { class: 'mv-tilt' }, h('div', { class: 'mv-flip' }, front, back)), turn);
    const flip = flipped => {
      card.classList.toggle('is-flipped', flipped);
      front.inert = flipped;
      back.inert = !flipped;
      turn.setAttribute('aria-pressed', String(flipped));
      turn.setAttribute('aria-label', movie.title + (flipped ? ' 티켓 앞면 보기' : ' 티켓 뒷면 보기'));
    };
    turn.addEventListener('click', () => flip(!card.classList.contains('is-flipped')));
    sheet.addEventListener('click', () => { flip(false); turn.focus({ preventScroll: true }); });
    trackTilt(card, true);
    flip(false);
    return card;
  }

  // ── 가로형: 배경 본권 | 절취선 | 반권(날짜·바코드) ──────────
  function wideTicket(movie) {
    const want = movie.status === 'want';
    const rating = Number(movie.rating);
    const profile = categoryProfile(movie.category, !!movie.tmdb_id);
    const code = String(movie.id).padStart(4, '0') + ((movie.watched_on || '').replaceAll('-', '') || '00000000');
    const field = (label, value, cls) => value ? h('div', null, h('dt', null, label), h('dd', { class: cls }, value)) : null;
    const bar = dir => h('div', { class: 'mv-bar mv-bar-' + dir }, barcode(code, dir === 'v'), h('span', null, code));
    const fields = () => h('dl', { class: 'mv-fields' },
      field('Type', movie.category),
      field(profile.release, movie.release_year, 'mv-num'),
      field(profile.creator, movie.director),
      field('Rating', scoreStars(rating), 'mv-num'),
      field('With', companions(movie)));
    const tintArt = movie.poster || movie.backdrop;
    const front = h('div', { class: 'mv-wpaper mv-wfront' },
        mediaImage(tintArt, 'mv-tint', 'w185'),
        h('div', { class: 'mv-wmain' },
          mediaImage(movie.backdrop, 'mv-still', 'w1280'),
          h('div', { class: 'mv-wtitle' },
            movie.category ? h('em', { class: 'mv-cat' }, movie.category) : null,
            h('h2', null, movie.title),
            movie.review ? h('p', null, movie.review) : null),
          fields()),
        h('div', { class: 'mv-wstub' },
          h('div', { class: 'mv-when' },
            want ? h('span', { class: 'mv-flag' }, profile.wishFlag) : h('div', { class: 'mv-year' }, roundChip(movie)),
            want ? h('span', { class: 'mv-md mv-silver mv-md-want' }, profile.wishStub)
              : h('time', { class: 'mv-md mv-silver', datetime: movie.watched_on }, dotted(movie.watched_on)),
            h('span', { class: 'mv-what' }, want ? profile.wishEn : Number(movie.views) > 1 ? profile.last : profile.done)),
          bar('v'), bar('h'), editLink(movie)),
        h('div', { class: 'mv-foil' }));
    // 뒷면: 잘리지 않은 전체 후기 + 정보 (길면 스크롤)
    const back = h('div', { class: 'mv-wpaper mv-wback' },
      mediaImage(tintArt, 'mv-tint', 'w185'),
      h('div', { class: 'mv-wsheet' },
        h('div', { class: 'mv-whead' }, h('h3', null, movie.title), editLink(movie)),
        fields(),
        h('p', { class: 'mv-wreview' }, movie.review || '아직 남긴 후기가 없어요.')));
    const turn = h('button', { type: 'button', class: 'mv-wturn' });
    const card = h('article', { class: 'mv-wide' + (want ? ' is-want' : '') },
      h('div', { class: 'mv-wflip' }, front, back), turn);
    const flip = flipped => {
      card.classList.toggle('is-flipped', flipped);
      front.inert = flipped;
      back.inert = !flipped;
      turn.setAttribute('aria-pressed', String(flipped));
      turn.setAttribute('aria-label', movie.title + (flipped ? ' 티켓 앞면 보기' : ' 티켓 상세 보기'));
    };
    turn.addEventListener('click', () => flip(!card.classList.contains('is-flipped')));
    card.addEventListener('click', event => {                     // 티켓 아무 데나 눌러도 뒤집기 (링크 제외)
      if (event.target === turn || event.target.closest('a')) return;
      if (getSelection().toString()) return;                       // 후기 글자 드래그 중이면 무시
      flip(!card.classList.contains('is-flipped'));
    });
    trackTilt(card, false);
    flip(false);
    return card;
  }

  function viewToggle(redraw) {
    const mode = (value, label) => {
      const button = h('button', { type: 'button', class: 'btn mv-view', 'aria-pressed': String(viewMode === value), 'aria-label': label, title: label,
        onclick: () => {
          viewMode = value;
          try { localStorage.setItem('nhMovieView', value); } catch (e) { /* 무시 */ }
          redraw();
        } });
      button.innerHTML = VIEW_ICON[value];                                   // 정적 아이콘 마크업
      return button;
    };
    return h('div', { class: 'mv-views', role: 'group', 'aria-label': '보기 방식' }, mode('grid', '세로형 보기'), mode('wide', '가로형 보기'));
  }

  function credits() {
    return h('footer', { class: 'movie-credits', 'aria-label': '영화 데이터 출처' },
      h('a', { href: 'https://www.themoviedb.org/' },
        h('img', { alt: 'TMDB', width: 88, src: 'https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg',
          onerror: e => e.target.replaceWith(document.createTextNode('TMDB')) })),
      'This product uses the TMDB API but is not endorsed or certified by TMDB.');
  }

  async function list(status, page, category) {
    const tabs = h('nav', { class: 'movie-controls', 'aria-label': '상태' },
      link(labels.watched, listHref('watched', 1, category), status === 'watched'),
      link(labels.want, listHref('want', 1, category), status === 'want'));
    const bar = h('div', { class: 'mv-bar-top' }, tabs);
    const loading = h('p', { class: 'empty' }, '기록을 불러오는 중…');
    view.replaceChildren(bar, loading);
    const { data } = await get('movie_list', { status, page, category });
    if (!loading.isConnected) return;
    const cats = Array.isArray(data.categories) ? data.categories : [];
    const catList = category && !cats.includes(category) ? [category, ...cats] : cats;
    const catBar = (catList.length >= 2 || category)
      ? h('nav', { class: 'mv-cats', 'aria-label': '분류' },
          link('전체', listHref(status, 1, ''), !category),
          ...catList.map(c => link(c, listHref(status, 1, c), category === c)))
      : null;
    const tickets = h('div');
    const draw = () => {
      tickets.className = viewMode === 'wide' ? 'mv-rows' : 'mv-grid';
      tickets.replaceChildren(...data.entries.map(viewMode === 'wide' ? wideTicket : portraitTicket));
      bar.replaceChildren(tabs, viewToggle(draw));
    };
    draw();
    const emptyMsg = category
      ? '이 분류의 기록이 아직 없어요.'
      : (status === 'want' ? '위시리스트가 아직 없어요.' : '완료한 기록이 아직 없어요.');
    const hasTmdb = data.entries.some(item => item.tmdb_id);
    loading.replaceWith(
      catBar || h('div', { hidden: true }),
      data.entries.length ? tickets : h('p', { class: 'empty' }, emptyMsg),
      page > 1 || data.more ? h('nav', { class: 'movie-controls movie-pages', 'aria-label': '목록 페이지' },
        page > 1 ? link('이전', listHref(status, page - 1, category)) : null,
        h('span', null, page + '쪽'), data.more ? link('다음', listHref(status, page + 1, category)) : null) : h('div', { hidden: true }),
      hasTmdb ? credits() : h('div', { hidden: true }));
  }

  // Imgur / ImgBB 업로드 (api/trpg.php의 thumb_upload 재사용)
  function hostUpload(host) {
    return (file, onProgress) => new Promise((ok, no) => {
      const x = new XMLHttpRequest();
      x.open('POST', `${API}?r=thumb_upload&host=${host}`);
      x.setRequestHeader('X-CSRF-Token', S.csrf);
      x.upload.onprogress = e => { if (e.lengthComputable && onProgress) onProgress(Math.round(e.loaded / e.total * 100)); };
      x.onerror = () => no(new Error('서버에 연결할 수 없어요.'));
      x.onload = () => {
        let d; try { d = JSON.parse(x.responseText); } catch (e) { return no(new Error('서버 응답을 읽을 수 없어요.')); }
        d.success ? ok(d.data) : no(new Error(d.error || '업로드에 실패했어요.'));
      };
      const fd = new FormData(); fd.append('file', file); x.send(fd);
    });
  }

  function imagePicker({ label, hint, wide = false, value = '', onPick }) {
    let current = value || '';
    let busy = false;
    let source = /^https?:/.test(current) ? 'link' : 'upload';
    const ALLOWED = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    const MAX_BYTES = 5 * 1024 * 1024;

    const preview = h('div', { class: 'mv-img-prev' + (wide ? ' wide' : '') });
    const status = h('p', { class: 'movie-feedback mv-img-meta', role: 'status' });
    const linkInput = h('input', {
      class: 'in', type: 'url', maxlength: 2048,
      placeholder: 'https://… 이미지 주소',
      value: /^https?:/.test(current) ? current : ''
    });

    const drawPreview = () => {
      const src = imageUrl(current, wide ? 'w780' : 'w342');
      if (!src) {
        preview.replaceChildren(h('span', null, wide ? '배경 없음 (16:9)' : '표지 없음 (2:3)'));
        return;
      }
      const img = h('img', { src, alt: '', referrerpolicy: 'no-referrer' });
      img.addEventListener('error', () => preview.replaceChildren(h('span', { class: 'mv-img-err' }, '이미지를 불러올 수 없어요.')));
      const clearBtn = h('button', {
        type: 'button', class: 'mv-img-clear',
        onclick: () => setValue('')
      }, '제거');
      preview.replaceChildren(img, clearBtn);
    };

    const setValue = (next, silent = false) => {
      current = (next || '').trim();
      if (!/^https?:/.test(current)) linkInput.value = '';
      else if (linkInput.value.trim() !== current) linkInput.value = current;
      drawPreview();
      if (!silent && onPick) onPick(current);
    };

    let linkTimer = 0;
    linkInput.addEventListener('input', () => {
      clearTimeout(linkTimer);
      linkTimer = setTimeout(() => {
        status.textContent = '';
        current = linkInput.value.trim();
        drawPreview();
        if (onPick) onPick(current);
      }, 250);
    });

    const dropText = h('span', null, '클릭하거나 이미지를 끌어다 놓으세요 (최대 5MB)');
    const dropBtn = h('button', { type: 'button', class: 'mv-img-drop' }, dropText);

    async function handleFile(file) {
      if (!file || busy) return;
      if (!ALLOWED.includes(file.type)) { status.textContent = 'JPG, PNG, GIF, WEBP 이미지만 올릴 수 있어요.'; return; }
      if (file.size > MAX_BYTES) { status.textContent = '이미지가 너무 커요. (최대 5MB)'; return; }
      busy = true;
      dropBtn.disabled = true;
      status.textContent = '업로드 중… 0%';
      const uploader = source === 'imgur' ? hostUpload('imgur') : source === 'imgbb' ? hostUpload('imgbb') : uploadFile;
      try {
        const res = await uploader(file, p => { status.textContent = `업로드 중… ${p}%`; });
        status.textContent = '업로드 완료';
        setValue(res.url);
      } catch (err) {
        status.textContent = err.message || '업로드에 실패했어요.';
      } finally {
        busy = false;
        dropBtn.disabled = false;
      }
    }

    dropBtn.addEventListener('click', async () => {
      const [file] = await NHFilePicker.choose('image/*', false);
      handleFile(file);
    });
    for (const ev of ['dragenter', 'dragover']) dropBtn.addEventListener(ev, e => { e.preventDefault(); dropBtn.classList.add('over'); });
    for (const ev of ['dragleave', 'drop']) dropBtn.addEventListener(ev, e => { e.preventDefault(); dropBtn.classList.remove('over'); });
    dropBtn.addEventListener('drop', e => handleFile(e.dataTransfer?.files?.[0]));

    const tabButtons = {};
    const hintLine = h('small', { class: 'mv-img-hint' });
    const showTab = key => {
      source = key;
      for (const k in tabButtons) tabButtons[k].setAttribute('aria-pressed', String(k === key));
      const isLink = key === 'link';
      linkInput.hidden = !isLink;
      dropBtn.hidden = isLink;
      hintLine.textContent = (key === 'imgur' || key === 'imgbb')
        ? `${key.toUpperCase()} 키는 관리자 → 사이트 설정 → API 키에서 등록해요.`
        : '';
    };
    for (const [k, text] of [['upload', '업로드'], ['link', '외부 링크'], ['imgur', 'IMGUR'], ['imgbb', 'IMGBB']]) {
      tabButtons[k] = h('button', { type: 'button', class: 'btn sm', onclick: () => showTab(k) }, text);
    }

    showTab(source);
    drawPreview();

    return {
      el: h('div', { class: 'mv-img-picker' },
        h('div', { class: 'mv-img-head' }, h('span', null, label), hint ? h('small', null, hint) : null),
        h('div', { class: 'mv-img-tabs', role: 'group', 'aria-label': label + ' 방식' }, Object.values(tabButtons)),
        dropBtn, linkInput, hintLine, status, preview),
      get value() { return current; },
      get busy() { return busy; },
      set(v, silent = false) { status.textContent = ''; setValue(v, silent); }
    };
  }

  // 가로형 티켓 배경으로 쓸 스틸컷 고르기 (TMDB 영화만)
  function stillPicker(movie, onPick) {
    let value = movie.backdrop && movie.backdrop.startsWith('/') ? movie.backdrop : '';
    const grid = h('div', { class: 'mv-pick-grid', role: 'radiogroup', 'aria-label': 'TMDB 스틸컷' });
    const note = h('p', { class: 'movie-feedback', role: 'status' }, '스틸컷을 불러오는 중…');
    const mark = () => grid.querySelectorAll('button').forEach(button =>
      button.setAttribute('aria-checked', String(button.dataset.still === value)));
    const choice = (path, label) => {
      const button = h('button', { type: 'button', role: 'radio', class: path ? '' : 'mv-pick-none', 'aria-label': label,
        onclick: () => { value = path; mark(); if (onPick) onPick(path); } }, path ? mediaImage(path, '', 'w300') : '스틸컷 없이');
      button.dataset.still = path;
      return button;
    };
    (async () => {
      try {
        const { data } = await get('movie_stills', { tmdb_id: movie.tmdb_id });
        const paths = value && !data.includes(value) ? [value, ...data] : data;
        grid.replaceChildren(...paths.map((path, i) => choice(path, '스틸컷 ' + (i + 1))), choice('', '스틸컷 없이'));
        note.textContent = paths.length ? '' : 'TMDB에 등록된 스틸컷이 없어요.';
      } catch (err) {
        grid.replaceChildren(...(value ? [choice(value, '지금 스틸컷')] : []), choice('', '스틸컷 없이'));
        note.textContent = err.message;
      }
      mark();
    })();
    return {
      el: h('div', { class: 'mv-pick' }, h('span', null, 'TMDB 스틸컷 (가로형 티켓 배경)'), note, grid),
      get value() { return value; },
      clearSelection() { value = ''; mark(); }
    };
  }

  function entryForm(host, movie, initialStatus, manual = false, knownCategories = []) {
    const isTmdb = !manual && !!movie.tmdb_id;
    const showMetaFields = manual || !!movie.id;
    const showPosterPicker = manual || !!movie.id;
    const initialCat = movie.category != null ? movie.category : (isTmdb ? '영화' : '');

    const catInput = h('input', {
      class: 'in', maxlength: 40, value: initialCat,
      placeholder: '예: 영화, 독서, 게임 (비워도 돼요)'
    });
    const mergedCats = [...new Set([...PRESET_CATEGORIES, ...knownCategories, initialCat].filter(Boolean))];
    const presetBtns = [];
    const syncCatUI = () => {
      const cur = catInput.value.trim();
      presetBtns.forEach(({ name, el }) => el.setAttribute('aria-pressed', String(cur === name)));
      const profile = categoryProfile(cur, isTmdb);
      yearLabelEl.textContent = profile.yearLabel;
      creatorLabelEl.textContent = profile.creatorLabel;
      director.placeholder = profile.creatorPlaceholder;
    };
    const catChips = h('div', { class: 'mv-cat-presets', role: 'group', 'aria-label': '추천 분류' },
      ...mergedCats.map(name => {
        const chip = h('button', {
          type: 'button', class: 'btn sm mv-chip',
          onclick: () => {
            catInput.value = catInput.value.trim() === name ? '' : name;
            syncCatUI();
          }
        }, name);
        presetBtns.push({ name, el: chip });
        return chip;
      }));
    catInput.addEventListener('input', syncCatUI);

    const title = h('input', { class: 'in', required: true, maxlength: 250, value: movie.title || '', placeholder: '작품이나 기록 제목' });
    const year = h('input', { class: 'in', inputmode: 'numeric', pattern: '[1-9][0-9]{3}', maxlength: 4, value: movie.release_year || '', placeholder: '예: 2026' });
    const director = h('input', { class: 'in', maxlength: 250, value: movie.director || '' });
    const yearLabelEl = h('span', null, '연도');
    const creatorLabelEl = h('span', null, '감독 · 저자 · 제작사');

    let posterPicker = null;
    if (showPosterPicker) {
      posterPicker = imagePicker({ label: '표지 · 포스터 (세로형 티켓)', hint: '선택 사항', wide: false, value: movie.poster || '' });
    }

    let still = null;
    let backdropPicker = null;
    if (isTmdb) {
      const initialCustomBackdrop = movie.backdrop && !movie.backdrop.startsWith('/') ? movie.backdrop : '';
      still = stillPicker(movie, () => {
        if (backdropPicker) backdropPicker.set('', true);
      });
      backdropPicker = imagePicker({
        label: '배경 이미지 직접 지정 (가로형 티켓)',
        hint: 'TMDB 스틸컷 대신 쓸 수 있어요',
        wide: true,
        value: initialCustomBackdrop,
        onPick: val => { if (val && still) still.clearSelection(); }
      });
    } else {
      backdropPicker = imagePicker({ label: '배경 · 스틸컷 (가로형 티켓)', hint: '선택 사항', wide: true, value: movie.backdrop || '' });
    }

    const state = h('input', { type: 'checkbox', checked: (movie.status || initialStatus) === 'watched' });
    const status = () => state.checked ? 'watched' : 'want';
    const dateRows = h('div', { class: 'movie-date-rows' });
    const dates = () => [...dateRows.querySelectorAll('input')].map(input => input.value).filter(Boolean);
    const addDate = (value = '') => {
      const input = h('input', { class: 'in', type: 'date', value, 'aria-label': '기록 날짜' });
      const row = h('div', { class: 'movie-date-row' }, input, btn('삭제', () => {
        row.remove();
        add.disabled = false;
        add.focus();
      }, 'sm'));
      dateRows.append(row);
      add.disabled = dateRows.childElementCount >= 200;
      return input;
    };
    const add = btn('+ 날짜 추가', () => addDate().focus(), 'sm');
    for (const value of movie.watched_dates?.length ? movie.watched_dates : [movie.watched_on || '']) addDate(value);
    const companions = h('input', { class: 'in', maxlength: 160, value: movie.companions || '', placeholder: '쉼표로 구분 · 예: 지수, 민지' });
    const rate = ratingPicker(movie.rating);
    const review = h('textarea', { class: 'in', maxlength: 300, rows: 3, placeholder: '짧은 감상이나 메모를 남겨 보세요.' }, movie.review || '');
    const field = (label, control) => h('label', null, typeof label === 'string' ? h('span', null, label) : label, control);
    const watched = h('div', { class: 'movie-fields' },
      h('div', { class: 'movie-date-group' },
        h('span', null, '기록일'), dateRows, add),
      h('div', { class: 'movie-rating-group' }, h('span', null, '별점'), rate.el),
      field('함께한 사람', companions), field('짧은 리뷰 (300자까지)', review));
    const feedback = h('p', { role: 'status', class: 'movie-feedback' });
    const submit = h('button', { class: 'btn solid', type: 'submit' }, '저장');
    const del = movie.id ? btn('삭제', async () => {
      if (!confirm('이 기록을 삭제할까요?')) return;
      submit.disabled = del.disabled = true;
      try { await post('movie_delete', { id: Number(movie.id) }); location.hash = '#/' + movie.status; }
      catch (e) { feedback.textContent = e.message; submit.disabled = del.disabled = false; }
    }) : null;

    const mediaPickers = [posterPicker, backdropPicker].filter(Boolean);
    const mediaSection = mediaPickers.length
      ? h('div', { class: 'mv-media-grid' }, ...mediaPickers.map(p => p.el))
      : null;

    const form = h('form', { class: 'movie-form' },
      !showMetaFields
        ? h('div', { class: 'movie-picked' }, poster(movie), h('div', null,
            h('h2', null, movie.title), h('p', { class: 'movie-meta' }, [movie.release_year, movie.director].filter(Boolean).join(' · '))))
        : null,
      h('div', { class: 'mv-cat-field' },
        field('분류', catInput),
        catChips),
      showMetaFields
        ? h('div', { class: 'movie-fields' },
            field('제목', title),
            field(yearLabelEl, year),
            field(creatorLabelEl, director))
        : null,
      still ? still.el : null,
      mediaSection,
      h('label', { class: 'nh-check movie-check' }, state, '기록 완료'), watched, feedback,
      h('div', { class: 'movie-controls' }, submit, link('취소', '#/' + (movie.status || initialStatus)), del));

    syncCatUI();
    state.onchange = () => { watched.hidden = !state.checked; };
    state.onchange();

    form.onsubmit = async e => {
      e.preventDefault();
      if ((posterPicker && posterPicker.busy) || (backdropPicker && backdropPicker.busy)) {
        feedback.textContent = '이미지 업로드가 끝난 뒤 저장해 주세요.';
        return;
      }
      if (movie.status === 'watched' && !state.checked &&
          (dates().length || companions.value || rate.value || review.value) &&
          !confirm('위시리스트로 옮기면 기록일, 동행, 별점, 리뷰가 지워져요. 옮길까요?')) return;
      submit.disabled = true;
      if (del) del.disabled = true;
      feedback.textContent = '저장 중…';
      try {
        const payload = {
          id: Number(movie.id || 0),
          tmdb_id: Number(movie.tmdb_id || 0),
          category: catInput.value.trim(),
          status: status(),
          watched_dates: dates(),
          companions: companions.value,
          rating: rate.value,
          review: review.value
        };
        if (showMetaFields) {
          Object.assign(payload, { title: title.value, release_year: year.value, director: director.value });
        }
        if (posterPicker) payload.poster = posterPicker.value;
        if (still) payload.backdrop = backdropPicker && backdropPicker.value ? backdropPicker.value : still.value;
        else if (backdropPicker) payload.backdrop = backdropPicker.value;

        await post('movie_save', payload);
        location.hash = '#/' + status();
      } catch (err) {
        feedback.textContent = err.message;
        submit.disabled = false;
        if (del) del.disabled = false;
      }
    };
    host.replaceChildren(form);
    return showMetaFields ? title : state;
  }

  async function writePage() {
    let knownCategories = [];
    try { knownCategories = (await get('movie_categories')).data || []; } catch (e) { /* 분류 목록이 없어도 프리셋으로 동작 */ }
    if (!view.isConnected) return;

    const query = h('input', { class: 'in', type: 'search', maxlength: 100, required: true, placeholder: '영화 제목', 'aria-label': '영화 제목' });
    const results = h('div', { class: 'movie-list', 'aria-label': '검색 결과' });
    const message = h('p', { role: 'status', class: 'movie-feedback' });
    const tmdbEditor = h('div');
    const submit = h('button', { type: 'submit', class: 'btn solid' }, 'TMDB 검색');
    const form = h('form', { class: 'movie-search' }, query, submit);

    const directHost = h('div');
    const tmdbHost = h('div', { hidden: true }, form, message, results, tmdbEditor, credits());
    const directFocus = entryForm(directHost, { category: '' }, 'want', true, knownCategories);

    let mode = 'direct';
    const modeButtons = {};
    const switchMode = next => {
      mode = next;
      directHost.hidden = next !== 'direct';
      tmdbHost.hidden = next !== 'tmdb';
      for (const k in modeButtons) {
        modeButtons[k].classList.toggle('solid', k === next);
        modeButtons[k].setAttribute('aria-pressed', String(k === next));
      }
      if (next === 'direct') directFocus.focus({ preventScroll: true });
      else query.focus({ preventScroll: true });
    };
    modeButtons.direct = h('button', { type: 'button', class: 'btn solid', 'aria-pressed': 'true', onclick: () => switchMode('direct') }, '직접 입력');
    modeButtons.tmdb = h('button', { type: 'button', class: 'btn', 'aria-pressed': 'false', onclick: () => switchMode('tmdb') }, 'TMDB 검색');

    form.onsubmit = async e => {
      e.preventDefault();
      submit.disabled = true;
      results.replaceChildren();
      tmdbEditor.replaceChildren();
      message.textContent = '영화를 찾는 중…';
      try {
        const { data } = await get('movie_search', { q: query.value.trim() });
        message.textContent = data.length ? '등록할 영화를 선택해 주세요.' : '검색 결과가 없어요.';
        results.replaceChildren(...data.map(movie => h('button', { type: 'button', class: 'movie-result',
          onclick: () => {
            entryForm(tmdbEditor, movie, 'want', false, knownCategories).focus({ preventScroll: true });
            tmdbEditor.scrollIntoView({ block: 'nearest' });
          } },
          poster(movie), h('span', null, h('strong', null, movie.title), movie.release_year || '개봉연도 미상'))));
      } catch (err) { message.textContent = err.message; }
      finally { submit.disabled = false; }
    };

    view.replaceChildren(
      h('div', { class: 'movie-controls mv-modes' },
        link('목록', '#/'),
        modeButtons.direct,
        modeButtons.tmdb),
      directHost,
      tmdbHost);
  }

  window.NHMovie = {
    async route(action, value) {
      const rawHash = location.hash.slice(1);
      const qIdx = rawHash.indexOf('?');
      const query = qIdx >= 0 ? new URLSearchParams(rawHash.slice(qIdx + 1)) : null;
      const category = (query?.get('cat') || '').trim();
      const cleanAction = (action || '').split('?')[0];
      const cleanValue = (value || '').split('?')[0];

      if (cleanAction === 'write' || cleanAction === 'edit') {
        if (!S.admin) { location.assign('../admin/'); return; }
        if (cleanAction === 'write') { await writePage(); return; }
        const editor = h('div', null, '기록을 불러오는 중…');
        view.replaceChildren(editor);
        const [{ data }, catRes] = await Promise.all([
          get('movie_entry', { id: cleanValue }),
          get('movie_categories').catch(() => ({ data: [] }))
        ]);
        if (!editor.isConnected) return;
        entryForm(editor, data, data.status, !data.tmdb_id, catRes.data || []);
        return;
      }
      await list(cleanAction === 'want' ? 'want' : 'watched', Math.max(1, Math.min(1000000, parseInt(cleanValue, 10) || 1)), category);
    }
  };
})();
