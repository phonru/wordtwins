(function(root){
  'use strict';
  const relations={exact:'三列相同',otherReading:'读音不同',otherExample:'同读异例',noReading:'缺读音',noExample:'同读缺例句'};
  const keys=Object.keys(relations);
  const hidden=/[\p{Default_Ignorable_Code_Point}\p{Cf}\u2800]/u;
  const empty=s=>!s.trim()||/^[\s\p{Default_Ignorable_Code_Point}\p{Cf}\u2800]*$/u.test(s);
  function warnings(r){
    const out=[];
    if(empty(r.word))out.push('缺表记');
    if(empty(r.reading))out.push('缺读音');
    if(empty(r.example))out.push('缺例句');
    const fields=[r.word,r.reading,r.example];
    if(fields.some(s=>s.trim()!==s))out.push('首尾空白');
    if(fields.some(s=>hidden.test(s)))out.push('含隐藏字符');
    if(fields.some(s=>/[<>&]/.test(s)))out.push('按字面比较');
    return out;
  }
  function classify(target,source){
    if(empty(target.word)||target.word!==source.word)return null;
    if(empty(target.reading)||empty(source.reading))return 'noReading';
    if(target.reading!==source.reading)return 'otherReading';
    if(empty(target.example)||empty(source.example))return 'noExample';
    return target.example===source.example?'exact':'otherExample';
  }
  function difference(a,b){
    if(a===b)return null;
    const x=[...a],y=[...b];
    let i=0;while(x[i]===y[i])i++;
    function show(c){
      if(c===undefined)return '结束';
      const named={' ':'空格','　':'全角空格','\t':'制表符','\r':'回车','\n':'换行','\u00A0':'不换行空格'};
      const name=named[c]??(hidden.test(c)?'隐藏字符':'「'+c+'」');
      return name+' U+'+c.codePointAt(0).toString(16).padStart(4,'0').toUpperCase();
    }
    const why=a.trim()===b.trim()?'仅首尾空白不同':
      a.normalize('NFC')===b.normalize('NFC')?'NFC 规范化后相同':
      a.normalize('NFKC')===b.normalize('NFKC')?'NFKC 兼容规范化后相同':'';
    return {number:i+1,left:show(x[i]),right:show(y[i]),why};
  }
  function append(index,r){
    if(empty(r.word))return;
    let group=index.get(r.word);
    if(!group){group={rows:[],readings:new Map(),missing:0};index.set(r.word,group);}
    group.rows.push(r);
    if(empty(r.reading)){group.missing++;return;}
    let family=group.readings.get(r.reading);
    if(!family){family={count:0,examples:new Map(),missing:0};group.readings.set(r.reading,family);}
    family.count++;
    if(empty(r.example))family.missing++;
    else family.examples.set(r.example,(family.examples.get(r.example)||0)+1);
  }
  // A snapshot keeps scalar totals, never a copy of the matching group.
  function counts(index,r){
    const g=index.get(r.word);
    const all=g?.rows.length||0;
    const answer={all,exact:0,otherReading:0,otherExample:0,noReading:0,noExample:0};
    if(!g)return answer;
    if(empty(r.reading)){answer.noReading=all;return answer;}
    const f=g.readings.get(r.reading);
    answer.noReading=g.missing;
    answer.otherReading=all-g.missing-(f?.count||0);
    if(!f)return answer;
    answer.noExample=empty(r.example)?f.count:f.missing;
    answer.exact=f.examples.get(r.example)||0;
    answer.otherExample=f.count-answer.noExample-answer.exact;
    return answer;
  }
  function compare(existing,incoming){
    const old=new Map(),prior=new Map(),entries=[];
    for(const row of existing)append(old,row);
    for(const [i,row] of incoming.entries()){
      const entry={row,i,old:counts(old,row),prior:counts(prior,row),warnings:warnings(row)};
      entry.types=keys.filter(k=>entry.old[k]||entry.prior[k]);
      entries.push(entry);
      append(prior,row);
    }
    return {entries,old,prior,existing,incoming};
  }
  function evidence(model,i,side,filter='all'){
    if(!['old','prior'].includes(side)||(filter!=='all'&&!keys.includes(filter)))throw Error('未知来源或关系');
    const item=model.entries[i];
    if(!item)throw Error('找不到新表记录');
    const limit=item[side].all,answers=[];
    if(!limit)return answers;
    const list=model[side].get(item.row.word).rows;
    for(let n=0;n<limit;n++){
      const row=list[n],type=classify(item.row,row);
      if(filter==='all'||filter===type)answers.push({row,type,side});
    }
    return answers;
  }
  function stats(m){
    const list=m.entries;
    return {all:list.length,seen:list.filter(x=>x.old.all).length,again:list.filter(x=>x.prior.all).length,
      unique:list.filter(x=>!empty(x.row.word)&&!x.old.all&&!x.prior.all).length,
      incomplete:list.filter(x=>x.types.includes('noReading')||x.types.includes('noExample')||
        [x.row.word,x.row.reading,x.row.example].some(empty)).length,
      ...Object.fromEntries(keys.map(k=>[k,list.filter(x=>x.types.includes(k)).length]))};
  }
  const api={relations,keys,empty,warnings,classify,difference,compare,evidence,stats};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.WordMatch=api;
})(globalThis);
