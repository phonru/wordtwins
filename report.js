(function(root){
  'use strict';
  const C=typeof module==='object'&&module.exports?require('./compare.js'):root.WordMatch;
  const outcomes={look:'待查资料',different:'保留其他读法',example:'保留其他例句',seen:'已核对'};
  function literal(value){
    if(!value)return '';
    return /^[\s\p{Default_Ignorable_Code_Point}\p{Cf}\u2800]*['=@+\-＋－＠＝0-9]/u.test(value)?"'"+value:value;
  }
  function checkFields(rows){
    for(const r of rows)for(const key of ['word','reading','example']){
      if(literal(r[key]).length>32767)throw Error('第 '+r.line+' 行选定字段加安全前缀后超过 32,767 个字符单位，请缩短该字段');
    }
  }
  function csv(rows){
    const result=['\uFEFF'],encoder=new TextEncoder();
    let bytes=3;
    for(const row of rows){
      const line=row.map(v=>{
        const text=String(v);
        if(text.length>32767)throw Error('清单单元格超过 32,767 个字符单位，请分表复核');
        return '"'+text.replaceAll('"','""')+'"';
      }).join(',')+'\r\n';
      bytes+=encoder.encode(line).length;
      if(bytes>24*1048576)throw Error('清单超过 24 MiB，请分表复核');
      result.push(line);
    }
    return result.join('');
  }
  function base(row){
    return [row.line,row.end??row.line,literal(row.word),literal(row.reading),literal(row.example)];
  }
  const cols=['起始行','结束行','表记','读音','例句'];
  function* summaries(model,marks,demo){
    const labels=['同形总数',...Object.values(C.relations)];
    yield ['用途',...cols,'本行提醒',...['旧表','本批前文'].flatMap(side=>labels.map(t=>side+'·'+t)),'人工标记','依据'];
    for(const item of model.entries){
      const mark=marks.get(item.i);
      if(mark&&(!Object.hasOwn(outcomes,mark.type)||typeof mark.note!=='string'||mark.note.length>160))throw Error('人工标记格式异常');
      yield [demo?'模拟词表':'三列文字复核',...base(item.row),item.warnings.join('、'),
        ...[item.old,item.prior].flatMap(g=>[g.all,...C.keys.map(k=>g[k])]),
        mark?outcomes[mark.type]:'',mark?literal(mark.note):''];
    }
  }
  function* references(model,demo){
    yield ['用途','来源',...cols,'提醒'];
    for(const [name,group] of [['旧表',model.existing],['新表',model.incoming]]){
      for(const row of group)yield [demo?'模拟词表':'三列原文',name,...base(row),C.warnings(row).join('、')];
    }
  }
  const api={outcomes,checkFields,summary:(m,marks=new Map(),demo=false)=>csv(summaries(m,marks,demo)),
    records:(m,demo=false)=>csv(references(m,demo))};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.WordReport=api;
})(globalThis);
