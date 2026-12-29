(function(root){
  'use strict';
  const T=TwinText,C=WordMatch,roles=['表记','读音','例句'];
  const sample={
    old:'表记\t读音\t例句\n人気\tにんき\t人気がある\n橋\t\t橋を渡る',
    incoming:'表记\t读音\t例句\n人気\tひとけ\t人気がない\n人気\tにんき\t人気が高い\n人気\tにんき\t人気がある\n橋\tはし\t橋を渡る\n雨\tあめ\t雨が降る\n雨\tあめ\t雨が降る'
  };
  const sides=['old','incoming'];
  const label=k=>k==='old'?'旧表':'新表';
  const check=(ok,msg)=>{if(!ok)throw Error(msg);};
  function description(t,cols){
    if(!t)return '未提供，仅检查本批前文。';
    const fmt=t.delimiter==='\t'?'制表符':t.delimiter===','?'逗号':'分号';
    const info=[t.rows.length+' 条，'+t.rows[0].values.length+' 列，'+fmt+'分隔。'];
    if(cols)info.push(cols.map((a,i)=>roles[i]+'用第 '+(a+1)+' 列').join('，')+'。'+
      (cols[0]===t.columns[0]?'表记在首个普通字段。':'表记不在首个普通字段。'));
    if(t.specialColumns.size)info.push('特殊列不参与选列。');
    if(t.hasGuid)info.push('有 GUID 列，不模拟匹配。');
    if(t.typeCount>1)info.push('含 '+t.typeCount+' 种笔记类型，按表记跨类型比较。');
    if(t.html)info.push('HTML 按原文比较。');
    return info.join(' ');
  }
  function connect({$,on,el,put,install,needsConfirm}){
    const slots={};
    let parsed=null;
    function revise(){
      parsed=null;
      for(const sub of Object.values(slots))sub.panel.replaceChildren();
      $('apply').disabled=true;$('mappingInfo').hidden=true;$('replace').checked=false;
      put('inputNote','');
      $('preview').disabled=Object.values(slots).some(s=>s.pending||s.failed);
    }
    function reset(slot){
      if(slot.example){slot.header.checked=false;slot.format.value='auto';slot.example=false;}
      slot.ticket++;slot.pending=slot.failed=false;slot.raw=null;
      slot.file.value='';slot.state.textContent='';slot.drop.hidden=true;
    }
    function setup(side){
      const section=el('section','','source'),name=label(side),area=el('textarea'),file=el('input'),
        format=el('select'),header=el('input'),panel=el('div','','mapping'),state=el('p','','note'),drop=el('button','略过旧表','plain');
      area.id=side;area.spellcheck=false;area.autocomplete='off';area.wrap='off';
      area.placeholder=side==='old'?'旧表可留空':'表记　读音　例句（请用制表符、逗号或分号分隔）';
      area.setAttribute('aria-label',name+'内容');file.type='file';file.id=side+'File';file.accept='.tsv,.csv,.txt';
      file.setAttribute('aria-label','选择'+name+'文件');
      format.id=side+'Format';format.setAttribute('aria-label',name+'分隔符');
      for(const [k,v] of [['auto','自动判断'],['tab','制表符'],['comma','逗号'],['semicolon','分号']])format.add(new Option(v,k));
      header.type='checkbox';header.id=side+'Header';
      const line=el('div','','line'),caption=el('label');caption.append(header,' 第一行为列名');line.append(format,caption);
      section.append(el('h3',name),file,area,line,state,drop,panel);$('sources').append(section);
      const slot=slots[side]={area,file,format,header,panel,state,drop,ticket:0};reset(slot);
      drop.addEventListener('click',()=>{reset(slot);area.value='';revise();});
      area.addEventListener('input',()=>{reset(slot);revise();});
      for(const item of [format,header])item.addEventListener('change',()=>{slot.example=false;revise();});
      file.addEventListener('change',async()=>{
        const entry=file.files[0];if(!entry)return;
        reset(slot);const id=slot.ticket;
        area.value='';state.textContent='读取中…';slot.pending=true;revise();
        try{
          check(entry.size<=T.max.bytes,'文件超过 8 MiB');
          const bytes=await entry.arrayBuffer();
          if(id!==slot.ticket||!$('inputs').open)return;
          slot.raw=T.decode(bytes);area.value=slot.raw;
          check(slot.raw.length>0,'文件为空');
          state.textContent=entry.name+' · 已读入';
        }catch(err){
          if(id===slot.ticket){state.textContent='未读入。'+err.message;slot.failed=true;drop.hidden=side!=='old';}
        }finally{if(id===slot.ticket){slot.pending=false;revise();}}
      });
    }
    function fill(demo=false){
      for(const k of sides){
        const slot=slots[k];reset(slot);slot.area.value=demo?sample[k]:'';
        slot.header.checked=demo;slot.format.value='auto';slot.example=demo;
      }
      revise();
    }
    function raw(k){return slots[k].raw??slots[k].area.value;}
    function map(side,t){
      const {panel}=slots[side];panel.append(el('p',description(t),'note'));
      if(!t)return;
      const first=t.rows[0],excerpt=idx=>first.values[idx].replace(/\s/g,' ').slice(0,38)||'（空）';
      for(const [i,role] of roles.entries()){
        const label=el('label',role),select=el('select');
        select.id=side+'Col'+i;select.setAttribute('aria-label',(side==='old'?'旧表':'新表')+role+'列');
        for(const idx of t.columns){
          const title=(idx+1)+' · '+(t.labels[idx]?t.labels[idx]+' / ':'')+excerpt(idx);
          select.add(new Option(title,String(idx)));
        }
        select.selectedIndex=i;label.append(select);panel.append(label);
        select.addEventListener('change',()=>{$('replace').checked=false;put('inputNote','');});
      }
    }
    function preview(){
      revise();if($('preview').disabled)return;
      const tables={};
      try{
        for(const k of sides){
          const text=raw(k);
          try{
            tables[k]=!text&&k==='old'?null:T.parse(text,{delimiter:slots[k].format.value,header:slots[k].header.checked});
          }catch(err){throw Error(label(k)+' · '+err.message);}
        }
        parsed=tables;
        for(const k of sides)map(k,tables[k]);
        $('mappingInfo').hidden=false;$('apply').disabled=false;
        $('mappingInfo').scrollIntoView({block:'nearest'});
      }catch(err){put('inputNote',err.message);}
    }
    function apply(){
      if(!parsed||$('apply').disabled)return;
      if(needsConfirm()&&!$('replace').checked)return put('inputNote','请确认是否替换已有词表和标记。');
      try{
        const extracted={},info={};
        for(const k of sides){
          const mapping=parsed[k]?roles.map((r,i)=>Number($(k+'Col'+i).value)):null;
          try{
            extracted[k]=mapping?T.extract(parsed[k],mapping):[];
            WordReport.checkFields(extracted[k]);
          }
          catch(err){throw Error(label(k)+' · '+err.message);}
          info[k]=description(parsed[k],mapping);
        }
        const demo=sides.every(k=>slots[k].example&&raw(k)===sample[k]);
        const model=C.compare(extracted.old,extracted.incoming);
        install({model,info,demo});
        close();
      }catch(err){put('inputNote',err.message);}
    }
    function close(){fill();$('inputs').close();}
    sides.forEach(setup);
    on('open',()=>{fill();$('replaceBox').hidden=!needsConfirm();$('inputs').showModal();});
    on('preview',preview);on('apply',apply);on('loadDemo',()=>{fill(true);preview();});
    $('inputs').querySelector('[data-close]').addEventListener('click',close);
    $('inputs').addEventListener('cancel',e=>{e.preventDefault();close();});
    fill(true);preview();apply();
  }
  root.WordIntake={connect};
})(globalThis);
