'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const C=require('../compare.js'),R=require('../report.js'),T=require('../parse.js'),ref=require('./oracle.cjs');
const get=m=>T.parse(m,{delimiter:'comma'});
const records=(old,rows)=>C.compare(old,rows);
const row=(line,word='人気',reading='にんき',example='人気がある')=>({line,end:line,word,reading,example});
test('six entries distinguish the baseline, previous batch rows and missing readings',()=>{
  const {existing,incoming}=ref.cases().next().value,m=C.compare(existing,incoming),s=C.stats(m);
  a.equal(s.seen,4);a.equal(s.exact,2);a.equal(s.unique,1);a.equal(s.again,3);
  a.deepEqual(m.entries.map(x=>x.types),[
    ['otherReading'],['otherReading','otherExample'],['exact','otherReading','otherExample'],['noReading'],[],['exact']]);
  a.deepEqual(C.evidence(m,2,'prior').map(e=>[e.type,e.row.line]),[['otherReading',1],['otherExample',2]]);
  a.equal(C.evidence(m,4,'prior').length,0);
});
test('all five reasons can be true for a single incoming note',()=>{
  const r=row(10);
  const m=records([row(1),row(2,'人気','にんき','人気が高い'),row(3,'人気','ひとけ','人気がない'),row(4,'人気',''),row(5,'人気','にんき',''),row(6)], [r,row(12,'人気','にんき','人気が高い')]);
  a.deepEqual(m.entries[0].old,{all:6,exact:2,otherReading:1,otherExample:1,noReading:1,noExample:1});
  a.deepEqual(C.evidence(m,0,'old','exact').map(x=>x.row.line),[1,6]);
  a.equal(m.entries[1].old.exact,1);a.equal(m.entries[1].prior.otherExample,1);
  a.throws(()=>C.evidence(m,0,'unknown'));a.throws(()=>C.evidence(m,0,'prior','__proto__'));
});
test('indexed count and every physical evidence row match independent pair enumeration',()=>{
  let batches=0,tests=0;
  for(const {existing,incoming} of ref.cases()){
    const m=C.compare(existing,incoming),expected=ref.inspect(existing,incoming);
    a.equal(m.entries.length,incoming.length);
    for(const item of m.entries){
      for(const source of ['old','prior']){
        const answers=C.evidence(m,item.i,source);
        a.equal(item[source].all,answers.length);
        for(const key of C.keys){
          const lines=expected[item.i][source][key];
          a.equal(item[source][key],lines.length);
          a.deepEqual(answers.filter(x=>x.type===key).map(x=>x.row.line),lines);
        }
      }
      tests++;
    }
    batches++;
  }
  a.equal(batches,364);a.equal(tests,2735);
});
test('literal script, Unicode form and whitespace are kept apart',()=>{
  const m=records([row(1,'人気'),row(2,'橋','ハシ','橋'),row(3,'は\u3099'),row(4,'　')],
    [row(1,'人気 '),row(2,'橋','はし','橋'),row(3,'ば'),row(4,'　'),row(5,'人気','\u200B','人気がある')]);
  a.deepEqual(m.entries.map(x=>x.old.all),[0,1,0,0,1]);a.equal(m.entries[1].old.otherReading,1);
  a.ok(m.entries[0].warnings.includes('首尾空白'));a.ok(m.entries[4].warnings.includes('含隐藏字符'));
  a.equal(m.entries[4].old.noReading,1);a.equal(C.stats(m).unique,2);
});
test('twenty thousand by twenty thousand identical rows do not create a pair table',()=>{
  const group=Array.from({length:20000},(_,i)=>row(i+1));
  const m=C.compare(group,group.map(r=>({...r})));
  let total=0;
  for(const [i,r] of m.entries.entries()){
    a.equal(r.prior.exact,i);a.equal(r.old.exact,20000);
    total+=r.old.all+r.prior.all;
  }
  a.equal(total,599990000);a.equal(C.evidence(m,19999,'prior','exact').length,19999);
  a.equal(m.prior.get('人気').rows.length,20000);
  const text=R.summary(m);
  a.equal(text.split('\r\n').length,20002);
});
test('review CSV and source columns round-trip without other columns or executable markup',()=>{
  const old=T.parse('#separator:tab\n#guid column:1\nINTERNAL0\t人気\tにんき\t人気がある');
  const incoming=T.parse('#separator:tab\n#deck column:4\n"=1"\t＠test\t"a ""quoted""\nstring"\tINTERNAL1\n人気\tにんき\t人気がある\tINTERNAL2');
  const m=C.compare(T.extract(old,old.columns),T.extract(incoming,incoming.columns));
  const marks=new Map([[0,{type:'look',note:' +9,"quote"'}]]);
  const s=R.summary(m,marks,true),r=R.records(m,true);
  a.doesNotMatch(s+r,/INTERNAL/);a.equal(s.charCodeAt(0),0xfeff);
  const tab=get(s).rows;
  a.equal(tab.length,3);a.equal(tab[1].values.length,21);
  a.deepEqual(tab[1].values.slice(0,6),['模拟词表','3','4',"'=1","'＠test",'a "quoted"\nstring']);
  a.equal(tab[1].values.at(-1),"' +9,\"quote\"");a.equal(tab[2].values[8],'1');
  a.equal(get(r).rows.length,4);
  a.throws(()=>R.summary(m,new Map([[0,{type:'unknown',note:''}]])));
  a.throws(()=>R.records(C.compare([],[row(1,'='.repeat(32767))])),/单元格/);
  a.throws(()=>R.checkFields([row(2,'1'.repeat(32767))]),/第 2 行/);
  a.doesNotThrow(()=>R.checkFields([row(2,'1'.repeat(32766))]));
});
test('absent baseline and an empty example never form matches with future records',()=>{
  const m=records([],[row(6,'雨','あめ',''),row(7,'雨','あめ',''),row(8,'雨','あめ','雨が降る')]);
  a.deepEqual(m.entries.map(r=>r.prior.noExample),[0,1,2]);
  a.deepEqual(m.entries.map(r=>r.prior.exact),[0,0,0]);a.equal(C.stats(m).seen,0);
});
test('inspect the first differing code point without changing literal comparison',()=>{
  a.equal(C.difference('人気','人気'),null);
  a.deepEqual(C.difference('𠮷野','𠮷野 '),{number:3,left:'结束',right:'空格 U+0020',why:'仅首尾空白不同'});
  a.match(C.difference('カ','ｶ').why,/NFKC/);
  a.match(C.difference('ば','は\u3099').why,/NFC/);
  a.match(C.difference('あ\u200b','あ').left,/隐藏字符 U\+200B/);
  a.equal(C.classify(row(1,'名','ば'),row(2,'名','は\u3099')),'otherReading');
});
