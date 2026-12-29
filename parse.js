(function(root){
  'use strict';
  const max={bytes:8*1048576,rows:20000,columns:128,cells:400000,field:32767};
  const delimiters={tab:'\t',comma:',',semicolon:';',',':',',';':';'};
  const special=['guid column','notetype column','deck column','tags column'];
  const known=['separator','columns','html','notetype','deck','tags',...special];
  const check=(b,m)=>{if(!b)throw Error(m);};
  function decode(bytes){
    check(bytes.byteLength<=max.bytes,'每个文件最多 8 MiB');
    try{return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);}
    catch{throw Error('请提供 UTF-8 文本文件');}
  }
  function scan(text,delimiter,startLine,maxCount){
    let i=0,line=startLine,cells=0;
    const rows=[];
    const lineBreak=()=>text[i]==='\n'||text[i]==='\r';
    function advance(){
      i+=text[i]==='\r'&&text[i+1]==='\n'?2:1;line++;
    }
    function field(){
      const quote=text[i]==='"';
      if(quote)i++;
      let p=i;
      while(i<text.length){
        if(!quote&&(text[i]===delimiter||lineBreak()))break;
        if(text[i]==='"'){
          check(quote,'第 '+line+' 行未加引号的字段内有引号');
          if(text[i+1]!=='"')break;
          i+=2;
        }else if(lineBreak())advance();else i++;
        check(i-p<=2*max.field,'第 '+line+' 行字段过长');
      }
      const value=quote?text.slice(p,i).replaceAll('""','"'):text.slice(p,i);
      check(value.length<=max.field,'第 '+line+' 行字段超过 32,767 个字符单位');
      if(quote){
        check(text[i]==='"','第 '+line+' 行前的引号未闭合');
        i++;
        check(i===text.length||text[i]===delimiter||lineBreak(),'第 '+line+' 行闭合引号后有多余文字');
      }
      return value;
    }
    while(i<text.length){
      if(lineBreak()){advance();continue;}
      check(rows.length<maxCount,'记录数超过 '+maxCount+' 行');
      check(text[i]!=='#','第 '+line+' 行以 # 开头，请核实注释或将字段加引号');
      const first=line,values=[field()];
      while(text[i]===delimiter){
        check(values.length<max.columns,'第 '+line+' 行超过 128 列');
        i++;values.push(field());
      }
      cells+=values.length;check(cells<=max.cells,'每表最多 400,000 格');
      if(rows.length)check(values.length===rows[0].values.length,'第 '+first+' 行有 '+values.length+' 列，预期 '+rows[0].values.length+' 列');
      rows.push({values,line:first,end:line});
      if(lineBreak())advance();
    }
    return rows;
  }
  function parse(text,options={}){
    check(typeof text==='string'&&text.length<=max.bytes&&new TextEncoder().encode(text).length<=max.bytes,'每表最多 8 MiB');
    check(!/[\p{Cs}\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(text),'表内含无效或控制字符');
    if(text.startsWith('\uFEFF'))text=text.slice(1);
    check(!text.startsWith('\uFEFF'),'文件开头有重复 BOM');
    const metadata=new Map();
    let p=0,line=1;
    while(text[p]==='#'){
      const end=text.slice(p).search(/[\r\n]/),s=end<0?text.slice(p):text.slice(p,p+end);
      const m=/^#([A-Za-z ]+):(.*)$/u.exec(s);
      check(m&&known.includes(m[1].toLowerCase()),'第 '+line+' 行不是支持的 Anki 声明，文字以 # 开头时请加引号');
      const key=m[1].toLowerCase();
      check(!metadata.has(key),'第 '+line+' 行重复声明 '+key);
      metadata.set(key,{value:m[2],line});
      check(s.length<=8192,'声明行过长');
      p+=s.length;p+=text[p]==='\r'&&text[p+1]==='\n'?2:p<text.length?1:0;line++;
    }
    const meta=k=>metadata.get(k)?.value?.trim();
    const html=meta('html')?.toLowerCase();
    check(html===undefined||html==='true'||html==='false','HTML 声明须为 true 或 false');
    const manual=options.delimiter??'auto';
    check(['auto','tab','comma','semicolon'].includes(manual),'未知分隔符');
    const declared=meta('separator')?.toLowerCase();
    check(declared===undefined||Object.hasOwn(delimiters,declared),'仅识别制表符、逗号或分号的声明');
    check(!declared||manual==='auto'||delimiters[declared]===delimiters[manual],'所选分隔符与文件声明不同');
    let sep=delimiters[declared]||delimiters[manual];
    const main=text.slice(p);
    if(!sep){
      // Never shift a declared metadata column by silently choosing one of
      // several possible delimiters. Quoted punctuation is not a separator.
      const probe=metadata.get('columns')?.value??main;
      const seen=new Map([['\t',0],[',',0],[';',0]]);
      let quoted=false;
      for(let j=0;j<probe.length;j++){
        const ch=probe[j];
        if(ch==='"'){
          if(quoted&&probe[j+1]==='"')j++;
          else quoted=!quoted;
        }else if(!quoted){
          if(ch==='\r'||ch==='\n'){
            if([...seen.values()].some(Boolean)||j&&probe[j-1]!=='\n'&&probe[j-1]!=='\r')break;
          }else if(seen.has(ch))seen.set(ch,seen.get(ch)+1);
        }
      }
      const choices=[...seen.keys()].filter(k=>seen.get(k)>=2);
      check(choices.length<=1,'检测到多种可能的分隔符，请手动指定，避免选错列');
      sep=choices[0]??'\t';
    }
    const rows=scan(main,sep,line,max.rows+1);
    check(rows.length,'没有可读的记录');
    const n=rows[0].values.length;
    check(n>=3,'至少需要 3 列，请确认分隔符');
    let labels;
    if(metadata.has('columns')){
      const d=metadata.get('columns');
      check(!options.header,'已有 #columns 声明，无需把第一条记录当表头');
      labels=scan(d.value,sep,d.line,1)[0]?.values;
      check(labels?.length===n,'#columns 的列数与记录不符');
    }else if(options.header)labels=rows.shift().values;
    if(labels)check(labels.every(s=>s.length<=120&&!/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(s)),'列名过长或含控制字符');
    check(rows.length&&rows.length<=max.rows,'每表需要 1 到 20,000 条数据');
    const specialColumns=new Map();
    for(const key of special)if(metadata.has(key)){
      const value=meta(key),pos=Number(value)-1;
      check(/^[1-9]\d{0,2}$/.test(value)&&pos<n,key+' 不在表格范围内');
      check(!specialColumns.has(pos),'特殊列不能共用一个位置');
      specialColumns.set(pos,key.split(' ')[0]);
    }
    const columns=Array.from({length:n},(_,i)=>i).filter(i=>!specialColumns.has(i));
    check(columns.length>=3,'去除特殊列后，至少还要有三列');
    const types=new Set();
    const type=[...specialColumns.keys()].find(k=>specialColumns.get(k)==='notetype');
    if(type!==undefined)for(const row of rows)types.add(row.values[type]);
    else if(meta('notetype'))types.add(meta('notetype'));
    return {rows,labels:labels||Array(n).fill(''),columns,specialColumns,delimiter:sep,html:html==='true',
      hasGuid:metadata.has('guid column'),typeCount:types.size};
  }
  function extract(table,cols){
    check(Array.isArray(cols)&&cols.length===3&&new Set(cols).size===3&&cols.every(n=>table.columns.includes(n)),
      '表记、读音、例句必须是三个不同的普通列');
    return table.rows.map(({line,end,values})=>({word:values[cols[0]],reading:values[cols[1]],example:values[cols[2]],line,end}));
  }
  const api={parse,decode,extract,max};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.TwinText=api;
})(globalThis);
