'use strict';

// Deliberately quadratic. Keep this reference independent of the indexed matcher.
function compare(row, source, end) {
  const lines = { exact: [], otherReading: [], otherExample: [], noReading: [], noExample: [] };
  if (!row.word.trim()) return lines;
  for (let j = 0; j < end; j++) {
    const ref = source[j];
    if (ref.word !== row.word) continue;
    if (!ref.reading.trim() || !row.reading.trim()) lines.noReading.push(ref.line);
    else if (ref.reading !== row.reading) lines.otherReading.push(ref.line);
    else if (!ref.example.trim() || !row.example.trim()) lines.noExample.push(ref.line);
    else if (ref.example !== row.example) lines.otherExample.push(ref.line);
    else lines.exact.push(ref.line);
  }
  return lines;
}

function inspect(existing, incoming) {
  return incoming.map((row, i) => ({
    old: compare(row, existing, existing.length),
    prior: compare(row, incoming, i),
  }));
}

// Synthetic rows. Quoted newlines advance the next record's physical line.
function table(tuples, start = 1) {
  let line = start;
  return tuples.map(([word, reading, example]) => {
    const record = { word, reading, example, line };
    line += 1 + ([word, reading, example].join('\t').match(/\r\n?|\n/g) || []).length;
    return record;
  });
}

function* cases() {
  const popular = ['人気', 'にんき', '人気がある'];
  const presence = ['人気', 'ひとけ', '人気がない'];
  const rain = ['雨', 'あめ', '雨が降る'];
  yield {
    existing: table([popular, ['橋', '', '橋を渡る']]),
    incoming: table([presence, ['人気', 'にんき', '人気が高い'], popular,
      ['橋', 'はし', '橋を渡る'], rain, rain]),
  };

  // The last row hits all five categories in each source, with two exact hits.
  const mixed = [popular, ['人気', 'にんき', '人気が\n高い'], ['人気', '　', ''],
    ['人気', 'ひとけ', ''], ['人気', 'にんき', '\t'], popular];
  yield { existing: table(mixed, 4), incoming: table([...mixed, popular], 2) };

  // No folding, trimming nonblank fields, HTML interpretation or key joining.
  const literal = [
    ['　', 'あ', 'あ'], ['', 'あ', 'あ'], [' 人気', 'にんき', '人気がある'],
    ['が', 'が', 'が'], ['か\u3099', 'が', 'が'], ['ガ', 'が', 'が'], ['ｶﾞ', 'が', 'が'],
    ['橋\tはし', '橋', '橋'], ['橋', 'はし\t橋', '橋'],
    ['__proto__', 'あ', '"一",二;\r\n三'], ['constructor', 'あ', '<b>雨</b>'],
    ['雨', ' あめ', '雨が降る'], ['雨', 'あめ', '雨が降る '], rain,
  ];
  yield { existing: table(literal), incoming: table(literal.slice().reverse()) };
  yield { existing: [], incoming: table([popular, ['人気', '', ''], ['人気', 'にんき', ''], popular]) };

  let seed = 20261229;
  function random(n) {
    seed = seed * 48271 % 2147483647;
    return seed % n;
  }
  const fields = [
    ['人気', '橋', '雨', '生', '生 ', '人気', '魚', '髙', '高', 'ｱ', 'ア', '', '　', 'a|b', 'a', '"語"'],
    ['にんき', 'ひとけ', 'なま', 'せい', 'はし', 'はし ', 'ハシ', 'あめ', 'b|c', 'c', '', '\t', '　'],
    ['人気がある', '雨', '雨 ', '橋を渡る', '「橋」', '"橋"', '上\n下', '上\r\n下', 'a,b;c\td', '<b>雨</b>', '', '  ', '\u00a0'],
  ];
  const pick = values => values[random(values.length)];
  for (let i = 0; i < 360; i++) {
    // Reuse a tuple or vary one field often enough to exercise dense groups.
    const pool = [fields.map(pick)];
    function next() {
      const row = pick(pool).slice();
      const change = random(6);
      if (change < 3) row[change] = pick(fields[change]);
      if (change === 3) row.splice(0, 3, ...fields.map(pick));
      pool.push(row);
      return row;
    }
    const existing = table(Array.from({ length: random(13) }, next), 1 + random(5));
    const incoming = table(Array.from({ length: 1 + random(14) }, next), 1 + random(5));
    yield { existing, incoming };
  }
}

module.exports = { inspect, cases };

if (require.main === module) {
  const assert = require('node:assert/strict');
  const samples = cases();
  const six = samples.next().value;
  const empty = { exact: [], otherReading: [], otherExample: [], noReading: [], noExample: [] };
  assert.deepEqual(inspect(six.existing, six.incoming), [
    { old: { ...empty, otherReading: [1] }, prior: empty },
    { old: { ...empty, otherExample: [1] }, prior: { ...empty, otherReading: [1] } },
    { old: { ...empty, exact: [1] }, prior: { ...empty, otherReading: [1], otherExample: [2] } },
    { old: { ...empty, noReading: [2] }, prior: empty },
    { old: empty, prior: empty },
    { old: empty, prior: { ...empty, exact: [5] } },
  ]);
  const mixed = samples.next().value;
  assert.deepEqual(inspect(mixed.existing, mixed.incoming).at(-1), {
    old: { exact: [4, 10], otherReading: [8], otherExample: [5], noReading: [7], noExample: [9] },
    prior: { exact: [2, 8], otherReading: [6], otherExample: [3], noReading: [5], noExample: [7] },
  });
  console.log('Oracle self-test passed');
}
