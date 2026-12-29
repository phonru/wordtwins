(function(){
  'use strict';
  const C=WordMatch,R=WordReport;
  const $=id=>document.getElementById(id),put=(id,t)=>{$(id).textContent=t;};
  const on=(id,f)=>$(id).addEventListener('click',f);
  function el(tag,text='',cls=''){
    const x=document.createElement(tag);x.textContent=text;x.className=cls;return x;
  }
  const ordinary=s=>C.empty(s)?'（空）':s;
  const loc=r=>r.end&&r.line!==r.end?r.line+'–'+r.end:String(r.line);
  const sideName={old:'旧表',prior:'本批前文'};
  const pageSize=20,detailSize=6;
  let data=null,dirty=false,marks=new Map(),selected=-1,page=0,rows=[],detailPage=0,details=[],scope='',stats=null;
  const current=()=>data?.model.entries[selected];
  function message(t){$('message').hidden=!t;put('message',t);}
  function coverage(){
    $('demo').hidden=!data?.demo;
    put('coverage',data?'旧表 '+data.model.existing.length+' 条 · 新表 '+stats.all+' 条':'尚无词表');
    $('numbers').replaceChildren();
    for(const [key,title] of [['seen','旧表有同形'],['again','本批已有同形'],['exact','有三列相同'],['otherReading','读音不同'],['otherExample','同读异例'],['incomplete','涉及缺值']]){
      const i=el('div');i.append(el('span',title),el('strong',data?stats[key]:'—'));$('numbers').append(i);
    }
    for(const id of ['output','info','filter','reset','query','erase'])$(id).disabled=!data;
    message(drafts.size?'还有 '+drafts.size+' 条未记录的输入，请记录或取消。':dirty?'有未保存的标记。关闭或更换词表前请导出复核单。':'');
  }
  function selectedRows(){
    const term=$('query').value,mode=$('filter').value;
    return (data?.model.entries||[]).filter(item=>{
      if(term&&![item.row.word,item.row.reading,item.row.example].some(s=>s.includes(term)))return false;
      switch(mode){
        case 'all':return true;
        case 'old':return item.old.all>0;
        case 'prior':return item.prior.all>0;
        case 'unique':return !C.empty(item.row.word)&&!item.types.length;
        case 'warnings':return item.warnings.length>0;
        case 'marked':return marks.has(item.i);
        case 'unmarked':return !marks.has(item.i);
        default:return item.types.includes(mode);
      }
    });
  }
  function statusLabel(item){
    if(C.empty(item.row.word))return '缺表记';
    if(!item.types.length)return '未见同形';
    const tags=item.types.slice(0,2).map(k=>C.relations[k]);
    return tags.join(' / ')+(item.types.length>2?' 等 '+item.types.length+' 类':'');
  }
  function select(i){
    if(selected!==i){selected=i;updateSelection();renderRecord();}
    if(matchMedia('(max-width:860px)').matches)$('workspace').focus();
  }
  function updateSelection(){
    for(const b of $('rows').querySelectorAll('button'))b.setAttribute('aria-current',String(Number(b.dataset.index)===selected));
  }
  const drafts=new Map();
  function renderList(follow=false){
    rows=selectedRows();
    const where=rows.findIndex(r=>r.i===selected);
    if(follow&&where>=0)page=Math.floor(where/pageSize);
    page=Math.max(0,Math.min(page,Math.ceil(rows.length/pageSize)-1));
    const currentPage=rows.slice(page*pageSize,(page+1)*pageSize);
    if(!currentPage.some(x=>x.i===selected))selected=currentPage[0]?.i??-1;
    $('rows').replaceChildren();
    for(const item of currentPage){
      const b=el('button','','wordRow');b.dataset.index=item.i;
      const left=el('div','','unit'),right=el('div','','aux');
      const label=el('b',ordinary(item.row.word)),read=el('small',ordinary(item.row.reading));
      left.lang='ja';left.append(label,read);
      const status=drafts.has(item.i)?'待记录':marks.has(item.i)?'已标记':'';
      right.append(el('small','行 '+loc(item.row)+(status?' · '+status:'')),el('span',statusLabel(item)));
      b.append(left,right);b.addEventListener('click',()=>select(item.i));$('rows').append(b);
    }
    updateSelection();
    if(!currentPage.length)$('rows').append(el('div',data?'未找到符合条件的记录':'请载入新词表','empty'));
    put('hits',rows.length+' 条');put('page',rows.length?(page+1)+' / '+Math.ceil(rows.length/pageSize)+' 页':'0 条');
    $('prev').disabled=!page;$('next').disabled=(page+1)*pageSize>=rows.length;
    $('rows').scrollTop=0;
    $('rows').querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'});
    renderRecord();
  }
  function resetList(){
    $('filter').value='all';$('query').value='';page=0;selected=-1;renderList();
  }
  function relationRows(){
    const item=current();
    const box=$('relations');box.replaceChildren();
    for(const [key,label] of Object.entries({all:'证据来源',...C.relations})){
      const line=el('div','','rel '+key);
      line.append(el('span',label));
      for(const side of ['old','prior']){
        const n=item[side][key],token=side+'-'+key;
        const title=sideName[side]+(key==='all'?'全部':label)+' '+n+' 行';
        const b=el('button',key==='all'?sideName[side]+' '+n:n);
        b.dataset.scope=token;b.disabled=!n;
        b.setAttribute('aria-pressed',String(scope===token));b.setAttribute('aria-label',title);
        b.addEventListener('click',()=>{
          scope=token;loadEvidence(side,key);
          $('detailTitle').focus();
        });
        line.append(b);
      }
      box.append(line);
    }
  }
  function loadEvidence(side=null,key='all'){
    detailPage=0;
    const found=s=>C.evidence(data.model,selected,s,key);
    details=side?found(side):[...found('old'),...found('prior')];
    put('detailTitle',!side?'全部原行':sideName[side]+' · '+(key==='all'?'全部同形':C.relations[key]));
    for(const btn of $('relations').querySelectorAll('button'))btn.setAttribute('aria-pressed',String(btn.dataset.scope===scope));
    showEvidence();
  }
  function showEvidence(){
    $('evidence').replaceChildren();
    put('detailCount',details.length+' 行');
    const total=Math.ceil(details.length/detailSize);
    $('ePager').hidden=total<2;put('ePage',total?(detailPage+1)+' / '+total:'');
    $('ePrev').disabled=!detailPage;$('eNext').disabled=detailPage+1>=total;
    if(!details.length)$('evidence').append(el('p',C.empty(current().row.word)?
      '表记缺失，不进行配对。':'在旧表与本批前文中未见完全相同的表记。','note'));
    for(const {row,type,side} of details.slice(detailPage*detailSize,(detailPage+1)*detailSize)){
      const card=el('article','','match '+type);
      const meta=el('div','','meta');meta.append(el('b',C.relations[type]),el('span',sideName[side]+' 行 '+loc(row)));
      const text=el('div','','jp');text.lang='ja';
      text.append(el('b',ordinary(row.reading)),el('p',ordinary(row.example)));
      if(type==='otherReading'||type==='otherExample'){
        const field=type==='otherReading'?'reading':'example';
        const diff=C.difference(current().row[field],row[field]);
        const explain=el('details','','diff');
        const name=field==='reading'?'读音':'例句';
        explain.append(el('summary',name+'第 '+diff.number+' 个字符起不同'+(diff.why?' · '+diff.why:'')),
          el('p','新表当前行 '+diff.left+'　/　'+sideName[side]+' '+diff.right));
        explain.lang='zh-CN';text.append(explain);
      }
      const flags=C.warnings(row);if(flags.length)text.append(el('small',flags.join('、')));
      card.append(meta,text);$('evidence').append(card);
    }
  }
  function refreshMark(){
    const mark=marks.get(selected),pending=drafts.get(selected);
    $('outcome').value=(pending||mark)?.type||'';$('note').value=(pending||mark)?.note||'';
    put('tagged','本批已标记 '+marks.size+' 条');
    $('cancelNote').hidden=!pending;
    put('actionNote',pending?'此行有未记录的输入，点击「记录」保留。':mark?'当前标记 · '+R.outcomes[mark.type]:'标记只写入复核单，不会更改两张原表。');
  }
  function renderRecord(){
    const item=current();scope='';details=[];
    $('blank').hidden=!!item;$('record').hidden=!item;put('blank',data?'没有符合当前筛选的记录。':'从「载入词表」开始。');
    for(const id of ['word','reading','example','reference','alert','relations','evidence','detailCount','detailTitle'])put(id,'');
    refreshMark();
    if(!item)return;
    const r=item.row;
    put('reference','新表 · 行 '+loc(r));put('word',ordinary(r.word));put('reading',ordinary(r.reading));put('example',ordinary(r.example));
    const flags=item.warnings.slice();
    if(item.types.includes('exact')&&item.types.includes('otherExample'))flags.push('已有三列相同的记录，也有其他例句');
    put('alert',flags.join('　·　'));$('alert').hidden=!flags.length;
    relationRows();loadEvidence();
  }
  function edit(){
    const note=$('note').value,type=$('outcome').value,mark=marks.get(selected);
    if(note===(mark?.note||'')&&type===(mark?.type||''))drafts.delete(selected);
    else drafts.set(selected,{type,note});
    $('cancelNote').hidden=!drafts.has(selected);
    put('actionNote',drafts.has(selected)?'此行有未记录的输入，点击「记录」保留。':'标记与已记录内容一致。');
    coverage();
  }
  function mark(){
    const type=$('outcome').value,note=$('note').value;
    if(!type&&note)return put('actionNote','填写依据后请选标记。要清除标记，请同时清空依据。');
    if(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(note))return put('actionNote','核对依据含控制或不可见格式字符，请修改。');
    const old=marks.get(selected);
    if((old?.type||'')!==type||(old?.note||'')!==note)dirty=true;
    if(type)marks.set(selected,{type,note});else marks.delete(selected);
    drafts.delete(selected);
    const saved=selected;coverage();renderList(true);
    if(saved!==selected)message('上一条已处理，移出当前筛选。请在关闭前导出复核单。');
  }
  function install(next){
    data=next;dirty=false;drafts.clear();marks.clear();stats=data?C.stats(data.model):null;
    for(const id of ['mappings','saveStats','saveNote'])put(id,'');
    $('ack').hidden=true;
    coverage();resetList();
    window.scrollTo(0,0);
  }
  function needsConfirm(){return !!data&&(!data.demo||dirty||drafts.size>0);}
  for(const [k,v] of Object.entries(R.outcomes))$('outcome').add(new Option(v,k));
  $('filter').addEventListener('change',()=>{page=0;selected=-1;renderList();});
  $('query').addEventListener('input',()=>{page=0;selected=-1;renderList();});
  on('reset',resetList);on('prev',()=>{page--;renderList();});on('next',()=>{page++;renderList();});
  on('allSources',()=>{scope='';loadEvidence();});
  on('eNext',()=>{detailPage++;showEvidence();$('detailTitle').focus();});
  on('ePrev',()=>{detailPage--;showEvidence();$('detailTitle').focus();});
  on('back',()=>($('rows').querySelector('[aria-current=true]')||$('filter')).focus());
  on('mark',mark);on('cancelNote',()=>{drafts.delete(selected);coverage();renderList(true);});
  $('note').addEventListener('input',edit);$('outcome').addEventListener('change',edit);
  for(const btn of document.querySelectorAll('dialog:not(#inputs) [data-close]'))btn.addEventListener('click',()=>btn.closest('dialog').close());
  on('help',()=>$('guide').showModal());
  on('info',()=>{
    $('mappings').replaceChildren();
    for(const [side,title] of [['old','旧表'],['incoming','新表']])$('mappings').append(el('h3',title),el('p',data.info[side]));
    $('columns').showModal();
  });
  on('erase',()=>$('confirm').showModal());
  on('clear',()=>{install(null);$('confirm').close();$('open').focus();});
  on('output',()=>{
    if(drafts.size){
      $('filter').value='all';$('query').value='';selected=drafts.keys().next().value;
      renderList(true);$('note').focus();
      return put('actionNote','还有 '+drafts.size+' 条输入未记录。请记录或取消，再导出。');
    }
    put('saveStats',stats.all+' 条新记录，已标记 '+marks.size+' 条。');
    put('saveNote','');$('ack').hidden=true;$('downloads').showModal();
  });
  for(const [id,name] of [['records','三列原文'],['summary','新表复核单']])on(id,()=>{
    try{
      const body=id==='records'?R.records(data.model,data.demo):R.summary(data.model,marks,data.demo);
      const url=URL.createObjectURL(new Blob([body],{type:'text/csv;charset=utf-8'})),link=el('a');
      link.href=url;link.download='同形笺-'+(data.demo?'模拟-':'')+name+'.csv';
      try{document.body.append(link);link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
      put('saveNote','已发起下载，请核实文件已保存。');
      if(id==='summary')$('ack').hidden=!dirty;
    }catch(err){put('saveNote',err.message);}
  });
  on('ack',()=>{dirty=false;coverage();$('ack').hidden=true;put('saveNote','已确认保存。修改标记后会重新提醒。');});
  window.addEventListener('beforeunload',e=>{if(dirty||drafts.size){e.preventDefault();e.returnValue=true;}});
  WordIntake.connect({$,on,el,put,install,needsConfirm});
})();
