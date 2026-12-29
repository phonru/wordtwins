'use strict';
const test=require('node:test'),a=require('node:assert/strict'),T=require('../parse.js');
const exported=['#separator:tab','#html:true','#guid column:1','#notetype column:2','#deck column:3','#tags column:7',
 'dummy001\t单词\t课堂\t人気\tにんき\t<b>人気</b>がある\t注',
 'dummy002\t单词\t课堂\t雨\tあめ\t"雨が\n降る"\t样例'].join('\r\n');
test('Anki-shaped note export keeps source lines and leaves metadata fields out of projections',()=>{
  const table=T.parse('\uFEFF'+exported);
  a.deepEqual(table.columns,[3,4,5]);a.ok(table.html&&table.hasGuid);a.equal(table.typeCount,1);
  const slim=T.extract(table,table.columns);
  a.deepEqual(slim[0],{word:'人気',reading:'にんき',example:'<b>人気</b>がある',line:7,end:7});
  a.equal(slim[1].line,8);a.equal(slim[1].end,9);a.equal(slim[1].example,'雨が\n降る');
  a.doesNotMatch(JSON.stringify(slim),/dummy001|课堂/);
  for(const map of [[0,4,5],[4,4,5],[-1,2,3],[4,5],[3,4,6]])a.throws(()=>T.extract(table,map));
});
test('ordinary header rows, duplicates, empty cells and quoted line breaks',()=>{
  const table=T.parse('同名,同名,例句,释义\r雨,あめ,"雨""、雨\r\n降る",\r\r橋,,橋を渡る,bridge\r',{header:true});
  a.deepEqual(table.labels,['同名','同名','例句','释义']);a.equal(table.rows.length,2);
  a.equal(table.rows[0].values[2],'雨"、雨\r\n降る');a.equal(table.rows[1].line,5);
  a.equal(T.extract(table,[1,0,3])[0].word,'あめ');
  const special=T.parse('#columns:表记;读音;例句\n#separator:semicolon\n雨;あめ;雨が降る');
  a.equal(special.rows[0].line,3);a.equal(special.labels[1],'读音');
  a.equal(T.parse('"#1"\tか\tX').rows[0].values[0],'#1');
});
test('explicit mapping wins ambiguous delimiter, but not contradictory declarations',()=>{
  const table=T.parse('A;B;"C,D";E',{delimiter:'semicolon'});
  a.deepEqual(table.rows[0].values,['A','B','C,D','E']);
  a.throws(()=>T.parse(exported,{delimiter:'comma'}));
  a.throws(()=>T.parse('#columns:X,Y,Z\n1,2,3',{header:true}));
  const amb='#guid column:2\n雨;PRIVATE;あめ;例,1,2,3';
  a.throws(()=>T.parse(amb),/手动指定/);
  const selected=T.parse(amb,{delimiter:'semicolon'});
  a.doesNotMatch(JSON.stringify(T.extract(selected,selected.columns)),/PRIVATE/);
  a.deepEqual(T.parse('a,b,"c;\n;d"').rows[0].values,['a','b','c;\n;d']);
});
test('unrecognized, duplicated, out-of-range and overlapping metadata are rejected',()=>{
  for(const value of ['#foo:1','#separator:pipe','#separator:tab\n#separator:tab','#html:yes','#deck column:0',
    '#notetype column:2.3','#tags column:10','#tags column:1\n#deck column:1','#columns:a,b,c']){
    a.throws(()=>T.parse(value+'\n1\t2\t3\t4'));
  }
});
test('bad encoding, ragged records and malformed quoting fail before producing any data',()=>{
  a.throws(()=>T.decode(Uint8Array.of(0xc1,0x80)));
  for(const value of ['','1,2','a,b,c\ra,b','a,b,c\n#not a header','a,b,c"','a,b,"c','"ab"d,b,c',
    '\uFEFF\uFEFF1,2,3','a,\0,c','a,\ud800,c','x,y,'+'z'.repeat(32768),Array(129).fill('x').join(',')]){
    a.throws(()=>T.parse(value));
  }
  a.throws(()=>T.parse('a,b,c',{header:true}));
});
test('exact record limit, empty TSV row, and literal Unicode',()=>{
  const t=T.parse('\t\t\n雨\tあめ\t雨\n'+'朝\tあさ\t朝日\n'.repeat(19998));
  a.equal(t.rows.length,20000);a.equal(t.rows.at(-1).line,20000);
  a.deepEqual(t.rows[0].values,['','','']);
  a.throws(()=>T.parse('朝\tあさ\t朝日\n'.repeat(20001)));
});
