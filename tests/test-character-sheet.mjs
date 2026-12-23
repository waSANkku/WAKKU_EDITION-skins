// 캐릭터 스킨 시트 파서(XLSX/CSV/TSV) & 프리셋 데이터 머지 단위 테스트
// 실행: node WAKKU_EDITION-skins/tests/test-character-sheet.mjs
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ch = require('../skins/character/character.js');

// 테스트용 최소 ZIP(deflate-raw) 빌더
function crc32(buf) {
  let crc = 0 ^ (-1);
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ (-1)) >>> 0;
}

function buildZip(entries) {
  const locals = [];
  const cds = [];
  let offset = 0;
  for (const [name, content] of Object.entries(entries)) {
    const nameBuf = Buffer.from(name, 'utf8');
    const rawBuf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
    const compBuf = zlib.deflateRawSync(rawBuf);
    const crc = crc32(rawBuf);

    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0, 6);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt16LE(0, 10);
    lh.writeUInt16LE(0, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(compBuf.length, 18);
    lh.writeUInt32LE(rawBuf.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    locals.push(lh, nameBuf, compBuf);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0, 8);
    cd.writeUInt16LE(8, 10);
    cd.writeUInt16LE(0, 12);
    cd.writeUInt16LE(0, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(compBuf.length, 20);
    cd.writeUInt32LE(rawBuf.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(offset, 42);
    cds.push(cd, nameBuf);

    offset += lh.length + nameBuf.length + compBuf.length;
  }
  const cdBuf = Buffer.concat(cds);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(Object.keys(entries).length, 8);
  eocd.writeUInt16LE(Object.keys(entries).length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...locals, cdBuf, eocd]);
}

function makeCharacterXlsx({ name, job, str, note, tab2Memo }) {
  const strings = [
    '캐릭터 시트', '이름', name, '직업', job, '근력', str, '고정문구', '메모', note, tab2Memo,
  ];
  const sst = `<?xml version="1.0" encoding="UTF-8"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">
${strings.map(s => `<si><t>${s}</t></si>`).join('')}
</sst>`;

  const workbook = `<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="프로필" sheetId="1" r:id="rId1"/>
    <sheet name="배경" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`;

  const rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
</Relationships>`;

  const theme = `<?xml version="1.0" encoding="UTF-8"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <a:themeElements>
    <a:clrScheme name="Custom">
      <a:dk1><a:srgbClr val="111827"/></a:dk1>
      <a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="1F2937"/></a:dk2>
      <a:lt2><a:srgbClr val="F3F4F6"/></a:lt2>
      <a:accent1><a:srgbClr val="3B82F6"/></a:accent1>
    </a:clrScheme>
  </a:themeElements>
</a:theme>`;

  const styles = `<?xml version="1.0" encoding="UTF-8"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="10"/><color rgb="FF1F2937"/></font>
    <font><b/><sz val="14"/><color rgb="FFFFFFFF"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor theme="4" tint="-0.25"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/></border>
    <border>
      <left style="thin"><color rgb="FF334155"/></left>
      <right style="thin"><color rgb="FF334155"/></right>
      <top style="medium"><color rgb="FF0F172A"/></top>
      <bottom style="thin"><color rgb="FF334155"/></bottom>
    </border>
  </borders>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1"><alignment horizontal="left" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;

  const sheet1 = `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>
    <col min="1" max="1" width="14" customWidth="1"/>
    <col min="2" max="2" width="22" customWidth="1"/>
  </cols>
  <sheetData>
    <row r="1" ht="30"><c r="A1" t="s" s="1"><v>0</v></c></row>
    <row r="2" ht="24"><c r="A2" t="s" s="2"><v>1</v></c><c r="B2" t="s" s="2"><v>2</v></c></row>
    <row r="3" ht="24"><c r="A3" t="s" s="2"><v>3</v></c><c r="B3" t="s" s="2"><v>4</v></c></row>
    <row r="4" ht="24"><c r="A4" t="s" s="2"><v>5</v></c><c r="B4" t="s" s="2"><v>6</v></c></row>
    <row r="5" ht="24"><c r="A5" t="s" s="2"><v>7</v></c><c r="B5" t="s" s="2"><v>8</v></c></row>
    <row r="6" ht="24"><c r="A6" t="s" s="2"><v>9</v></c></row>
  </sheetData>
  <mergeCells count="1"><mergeCell ref="A1:B1"/></mergeCells>
</worksheet>`;

  const sheet2 = `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="s"><v>10</v></c></row>
  </sheetData>
</worksheet>`;

  return buildZip({
    'xl/workbook.xml': workbook,
    'xl/_rels/workbook.xml.rels': rels,
    'xl/sharedStrings.xml': sst,
    'xl/theme/theme1.xml': theme,
    'xl/styles.xml': styles,
    'xl/worksheets/sheet1.xml': sheet1,
    'xl/worksheets/sheet2.xml': sheet2,
  });
}

// 1. 구글 시트 URL 정규화 테스트
assert.equal(
  ch.normalizeGoogleSheetEmbed('https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=123'),
  'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/htmlembed?widget=true&chrome=false&gid=123',
);
assert.equal(
  ch.normalizeGoogleSheetEmbed('https://docs.google.com/spreadsheets/d/e/2PACX-1vTestSheet/pubhtml?gid=0&single=true'),
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vTestSheet/pubhtml?widget=true&headers=false',
);
assert.equal(ch.normalizeGoogleSheetEmbed('https://evil.example/sheet'), '');
console.log('ok  구글 시트 URL 정규화');

// 2. XLSX 파싱 (다중 탭, 병합, 테마+tint, 테두리, 정렬, 열 너비, 행 높이)
const bufA = makeCharacterXlsx({
  name: '유하린',
  job: '사서',
  str: '50',
  note: '조용한 성격',
  tab2Memo: '유하린의 배경 설정',
});
const docA = await ch.parsers.parseSheetBuffer(bufA, 'harin.xlsx');
assert.equal(docA.source, 'xlsx');
assert.equal(docA.tabs.length, 2);
assert.equal(docA.tabs[0].name, '프로필');
assert.equal(docA.tabs[1].name, '배경');
assert.deepEqual(docA.tabs[0].merges, [{ r: 0, c: 0, rs: 1, cs: 2 }]);
assert.equal(docA.tabs[0].cells['0,0'].v, '캐릭터 시트');
assert.equal(docA.tabs[0].cells['0,0'].s.b, true);
assert.equal(docA.tabs[0].cells['0,0'].s.ha, 'center');
assert.equal(docA.tabs[0].cells['0,0'].s.fg, '#FFFFFF');
assert.ok(docA.tabs[0].cells['0,0'].s.bg.startsWith('#') && docA.tabs[0].cells['0,0'].s.bg !== '#3B82F6');
assert.ok(docA.tabs[0].cells['0,0'].s.bt.includes('2px solid'));
assert.equal(docA.tabs[0].cells['1,1'].v, '유하린');
assert.ok(docA.tabs[0].colWidths[1] > docA.tabs[0].colWidths[0]);
console.log('ok  XLSX 다중 탭·병합·테마 색·테두리·크기 파싱');

// 3. CSV / TSV 파싱 (따옴표, 쉼표, BOM, 줄바꿈)
const csvDoc = ch.parsers.parseDelimited('\uFEFF이름,소개\r\n"서도윤","안녕, ""세계"""\r\n', ',', '명단');
assert.equal(csvDoc.tabs[0].cells['1,0'].v, '서도윤');
assert.equal(csvDoc.tabs[0].cells['1,1'].v, '안녕, "세계"');
const tsvDoc = ch.parsers.parseDelimited('키\t값\n직업\t탐정\n', '\t', 'TSV');
assert.equal(tsvDoc.source, 'tsv');
assert.equal(tsvDoc.tabs[0].cells['1,1'].v, '탐정');
console.log('ok  CSV / TSV 파싱');

// 4. 핵심 시나리오: 프리셋 저장(스타일 커스텀 + 라벨 수정 + 행 삽입 + fixed/data 역할) → 다른 캐릭터 시트 업로드 시 데이터만 반영
const customized = JSON.parse(JSON.stringify(docA));
const tab0 = customized.tabs[0];
// (a) 스타일 커스텀
tab0.cells['0,0'].s.bg = '#0F172A';
tab0.cells['1,1'].s.bg = '#EEF2FF';
tab0.cells['1,1'].s.fg = '#1D4ED8';
tab0.cells['1,1'].s.b = true;
// (b) 라벨을 "이름" -> "NAME" 으로 자유 수정
tab0.cells['1,0'].v = 'NAME';
// (c) 고정 보호(fixed) 및 명시적 데이터 칸(data) 지정
tab0.cells['4,0'].v = '보호된 라벨';
tab0.cells['4,0'].role = 'fixed';
tab0.cells['3,1'].role = 'data';
// (d) 1번 행(이름 행) 위에 새 빈 행을 삽입해서 좌표 이동 시뮬레이션!
const shiftedCells = {};
for (const [k, cell] of Object.entries(tab0.cells)) {
  const [r, c] = k.split(',').map(Number);
  shiftedCells[(r >= 1 ? r + 1 : r) + ',' + c] = cell;
}
tab0.cells = shiftedCells;
tab0.rows += 1;

const presetTpl = ch.preset.createPresetTemplate(customized);

// 동일 양식이지만 데이터만 다른 캐릭터 B 시트 업로드
const bufB = makeCharacterXlsx({
  name: '서도윤',
  job: '탐정',
  str: '50', // 원본과 같은 값이어도 role='data' 이면 갱신 검증 가능
  note: '',  // 빈 값으로 바뀐 경우도 확인
  tab2Memo: '서도윤의 배경 설정',
});
const docB = await ch.parsers.parseSheetBuffer(bufB, 'doyoon.xlsx');
// fixed 셀 위치에 다른 값이 들어와도 프리셋에서 보호되어야 함
docB.tabs[0].cells['4,0'].v = '바뀌면 안 되는 값';

const merged = ch.preset.applyDataToPreset(presetTpl, docB);
const mTab0 = merged.doc.tabs[0];
const mTab1 = merged.doc.tabs[1];

// 검증 1: 커스텀 스타일 100% 보존
assert.equal(mTab0.cells['0,0'].s.bg, '#0F172A');
assert.equal(mTab0.cells['2,1'].s.bg, '#EEF2FF');
assert.equal(mTab0.cells['2,1'].s.fg, '#1D4ED8');
assert.equal(mTab0.cells['2,1'].s.b, true);
// 검증 2: 사용자가 예쁘게 바꾼 라벨 "NAME" 보존
assert.equal(mTab0.cells['2,0'].v, 'NAME');
// 검증 3: 행 삽입으로 이동된 위치(2,1)에 캐릭터 B의 새 이름 "서도윤" 정확히 반영!
assert.equal(mTab0.cells['2,1'].v, '서도윤');
assert.equal(mTab0.cells['3,1'].v, '탐정');
// 검증 4: fixed 역할 셀은 새 시트 값이 달라져도 보호됨
assert.equal(mTab0.cells['5,0'].v, '보호된 라벨');
// 검증 5: 데이터 칸이 빈 값('')으로 바뀌었을 때도 반영됨
assert.equal(mTab0.cells['6,0'].v, '');
// 검증 6: 2번째 탭(배경)도 정확히 데이터 반영됨
assert.equal(mTab1.cells['0,0'].v, '서도윤의 배경 설정');
// 검증 7: 반영 통계 확인
assert.ok(merged.stats.updatedCells >= 3);
console.log('ok  프리셋 저장 → 행 이동·스타일 커스텀·라벨 수정 보존 + 데이터만 반영');

// 5. 양식 공유: 캐릭터에는 다른 값만 저장
const P = ch.preset;
const cellsOf = d => d.tabs.flatMap(t => Object.values(t.cells));
const shared = P.createPresetTemplate(docA);
const packed = P.packDoc(shared);
assert.ok(P.sameLook(packed, shared), '압축해도 모양이 같음');
assert.deepEqual(cellsOf(ch.normalizeDoc(packed)).map(c => [c.k, c.v, c.ov, c.role, c.o]), cellsOf(shared).map(c => [c.k, c.v, c.ov, c.role, c.o]));
assert.ok(JSON.stringify(packed).length < JSON.stringify(shared).length / 2);
const cleanB = await ch.parsers.parseSheetBuffer(bufB, 'doyoon.xlsx');
assert.ok(P.compareWithTemplate(shared, cleanB).score >= 0.25, '같은 양식 인식');
assert.ok(P.compareWithTemplate(shared, csvDoc).score < 0.25, '다른 양식 구분');
const sheetB = P.applyDataToPreset(shared, cleanB).doc;
const valuesB = P.extractValues(shared, sheetB);
assert.equal(valuesB['0:1:1'], '서도윤');
assert.ok(!Object.values(valuesB).includes('이름'));
assert.ok(P.sameLook(P.composeSheet(packed, valuesB), sheetB), '양식 + 값 = 원래 시트');
// 비운 값도 저장되고, 배운 값 칸은 다음 업로드에서 데이터 칸으로 취급
const learned = P.learnDataCells(shared, valuesB);
assert.equal(cellsOf(learned.doc).filter(c => c.role === 'data').length, Object.keys(valuesB).length);
// 양식 맨 위에 행을 넣고 라벨을 바꿔도 값은 제자리를 따라가요
const edited = JSON.parse(JSON.stringify(ch.normalizeDoc(P.packDoc(learned.doc))));
edited.tabs[0].cells = Object.fromEntries(Object.entries(edited.tabs[0].cells).map(([k, cell]) => {
  const [r, c] = k.split(',').map(Number);
  return [(r + 1) + ',' + c, cell];
}));
edited.tabs[0].merges = edited.tabs[0].merges.map(m => ({ ...m, r: m.r + 1 }));
edited.tabs[0].rows += 1;
edited.tabs[0].cells['0,0'] = { v: '새 제목' };
edited.tabs[0].cells['2,0'].v = 'NAME';
const editedTpl = P.packDoc(edited);
const ids = cellsOf(ch.normalizeDoc(editedTpl)).map(c => c.k);
assert.equal(new Set(ids).size, ids.length, '칸ID 중복 없음');
const movedB = P.composeSheet(editedTpl, valuesB).tabs[0].cells;
assert.equal(movedB['0,0'].v, '새 제목');
assert.equal(movedB['2,0'].v, 'NAME');
assert.equal(movedB['2,1'].v, '서도윤');
// 바뀐 양식에 다시 업로드해도 같은 자리에 들어가요
const again = P.extractValues(editedTpl, P.applyDataToPreset(editedTpl, cleanB).doc);
assert.equal(again['0:1:1'], '서도윤');
console.log('ok  양식 공유 · 값만 저장 · 행 이동에도 값 유지');

assert.deepEqual(ch.splitSubtitle(ch.joinSubtitle(' 야간 경비원 ', '《NIGHT》 WATCH')), { text: '야간 경비원', ruby: 'NIGHT WATCH' });
assert.deepEqual(ch.splitSubtitle('원명 | 직업'), { text: '원명 | 직업', ruby: '' });
assert.equal(ch.joinSubtitle('', 'RUBY'), '');
console.log('ok  부제 루비 저장 형식');

// 행·열 여러 줄 삭제
const lineTab = () => ({ rows: 6, cols: 4, rowHeights: [1, 2, 3, 4, 5, 6], colWidths: [1, 2, 3, 4], hiddenRows: [1, 5], hiddenCols: [],
  merges: [{ r: 1, c: 0, rs: 4, cs: 1 }, { r: 2, c: 1, rs: 1, cs: 2 }],
  cells: Object.fromEntries([0, 1, 2, 3, 4, 5].map(r => [`${r},3`, { v: 'r' + r }]).concat([['1,0', { v: '병합' }]])) });
const cutRows = lineTab();
P.removeLines(cutRows, 'r', 1, 3);
assert.equal(cutRows.rows, 3);
assert.deepEqual([0, 1, 2].map(r => cutRows.cells[`${r},3`].v), ['r0', 'r4', 'r5']);
assert.equal(cutRows.cells['1,0'].v, '병합', '병합 첫 줄을 지워도 내용은 남은 줄로');
assert.deepEqual(cutRows.merges, []);
assert.deepEqual(cutRows.rowHeights, [1, 5, 6]);
assert.deepEqual(cutRows.hiddenRows, [2]);
const cutCols = lineTab();
P.removeLines(cutCols, 'c', 1, 2);
assert.equal(cutCols.cols, 2);
assert.equal(cutCols.cells['5,1'].v, 'r5');
assert.deepEqual(cutCols.merges, [{ r: 1, c: 0, rs: 4, cs: 1 }]);
console.log('ok  행·열 여러 줄 삭제');

// 가져온 시트를 새 탭으로 추가
const one = (name, v) => ({ theme: { bg: '#fff' }, tabs: [{ name, rows: 1, cols: 2, cells: { '0,0': { v }, '0,1': { v: '값' } }, merges: [] }] });
const twoTabs = P.appendTabs(P.appendTabs(one('시트', 'A'), one('시트', 'B')), { ...one('다른', 'C'), theme: { bg: '#000' } });
assert.deepEqual(twoTabs.tabs.map(t => t.name), ['시트', '시트 (2)', '다른']);
assert.deepEqual(twoTabs.tabs.map(t => t.cells['0,0'].v), ['A', 'B', 'C']);
assert.equal(twoTabs.tabs[1].theme, undefined);
assert.equal(twoTabs.tabs[2].theme.bg, '#000');
const allKeys = cellsOf(twoTabs).map(c => c.k);
assert.equal(new Set(allKeys).size, allKeys.length, '탭끼리 칸ID 중복 없음');
const reopened = ch.normalizeDoc(P.packDoc(twoTabs));
assert.deepEqual(reopened.tabs.map(t => t.cells['0,0'].v), ['A', 'B', 'C']);
assert.equal(reopened.tabs[2].theme.bg, '#000');
assert.throws(() => P.appendTabs(twoTabs, { tabs: Array.from({ length: 18 }, (_, i) => one('t' + i, 'x').tabs[0]) }), /최대/);
const withBlank = P.createPresetTemplate(twoTabs);
withBlank.tabs.splice(0, 1);
withBlank.tabs.push(P.blankTab(withBlank));
const blankBack = ch.normalizeDoc(P.packDoc(withBlank)).tabs.at(-1);
assert.deepEqual([blankBack.name, blankBack.rows, blankBack.cols], ['시트3', 10, 6]);
const blankKeys = cellsOf(withBlank).map(c => c.k);
assert.equal(new Set(blankKeys).size, blankKeys.length, '빈 탭도 칸ID 중복 없음');
console.log('ok  가져온 시트·빈 탭 추가');

console.log('all sheet tests ok');
