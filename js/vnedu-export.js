/* ClassManager Pro — BIFF8 Excel Encoder & Monthly VnEdu Attendance Export */

/* ============================================================================
   BỘ GHI FILE .xls (BIFF8) CÓ ĐỊNH DẠNG — font, kẻ khung, gộp ô, căn lề,
   độ rộng cột, chiều cao dòng. Viết riêng vì SheetJS bản miễn phí chỉ ghi được
   dữ liệu, không ghi được định dạng. Chỉ dùng XLSX.CFB (đóng gói file OLE2).
   ============================================================================ */
window.vneduBuildXls=(function(){
  'use strict';
  function Buf(){this.a=[]}
  Buf.prototype.u8=function(v){this.a.push(v&0xff);return this};
  Buf.prototype.u16=function(v){this.a.push(v&0xff,(v>>>8)&0xff);return this};
  Buf.prototype.u32=function(v){this.a.push(v&0xff,(v>>>8)&0xff,(v>>>16)&0xff,(v>>>24)&0xff);return this};
  Buf.prototype.f64=function(v){const b=new Uint8Array(8);new DataView(b.buffer).setFloat64(0,v,true);for(let i=0;i<8;i++)this.a.push(b[i]);return this};
  Buf.prototype.bytes=function(arr){for(let i=0;i<arr.length;i++)this.a.push(arr[i]&0xff);return this};
  Buf.prototype.ascii=function(s){for(let i=0;i<s.length;i++)this.a.push(s.charCodeAt(i)&0xff);return this};
  Buf.prototype.utf16=function(s){for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);this.a.push(c&0xff,(c>>>8)&0xff)}return this};

  function rec(id,payload){const b=new Buf();b.u16(id).u16(payload.length).bytes(payload);return b.a}
  function uniStr16(s){const b=new Buf();b.u16(s.length).u8(0x01).utf16(s);return b.a}
  function uniStr8(s){const b=new Buf();b.u8(s.length).u8(0x01).utf16(s);return b.a}

  const R={BOF:0x0809,EOF:0x000A,CODEPAGE:0x0042,WINDOW1:0x003D,FONT:0x0031,XF:0x00E0,STYLE:0x0293,
           BOUNDSHEET:0x0085,DIMENSIONS:0x0200,COLINFO:0x007D,ROW:0x0208,LABEL:0x0204,NUMBER:0x0203,
           BLANK:0x0201,MERGEDCELLS:0x00E5,WINDOW2:0x023E,DEFCOLWIDTH:0x0055,DEFROWHEIGHT:0x0225,SETUP:0x00A1};

  function bof(dt){const b=new Buf();b.u16(0x0600).u16(dt).u16(0x0DBB).u16(0x07CC).u32(0x000080C9).u32(0x00000606);return rec(R.BOF,b.a)}
  function font(bold){const b=new Buf();
    b.u16(200)                 // 10pt
     .u16(bold?0x0001:0x0000)  // grbit (bit0 = in đậm)
     .u16(0x7FFF)              // màu tự động
     .u16(bold?700:400)        // độ đậm
     .u16(0).u8(0).u8(0).u8(0).u8(0)
     .u8(5).u8(0).ascii('Arial');
    return rec(R.FONT,b.a)}
  /* o = {font, halign, valign, wrap, style, border:[trên, dưới, trái, phải]}
     kiểu đường kẻ: 0 = không kẻ, 1 = nét mảnh (thin), 7 = nét tóc (hair) — đúng như file mẫu */
  function xf(o){
    o=o||{};const b=new Buf(),bd=o.border||[0,0,0,0],icv=8; // 8 = màu đen
    b.u16(o.font||0).u16(0);
    b.u16(o.style?(0x0005|(0xFFF<<4)):0x0001);
    b.u8((o.halign||0)|((o.wrap?1:0)<<3)|((o.valign===undefined?1:o.valign)<<4));
    b.u8(0).u8(0).u8(0xFC);
    b.u32((bd[2]&15)|((bd[3]&15)<<4)|((bd[0]&15)<<8)|((bd[1]&15)<<12)|(icv<<16)|(icv<<23));
    b.u32(icv|(icv<<7));
    b.u16(64|(65<<7));
    return rec(R.XF,b.a);
  }

  /* model = {rows:[[{v,s}]], styles:{tên:{...}}, merges:[{s:{r,c},e:{r,c}}],
              cols:[bề rộng 1/256 ký tự], rowHeights:{dòng:twips}} */
  return function build(model){
    const G=[];
    G.push(...bof(0x0005));
    G.push(...rec(R.CODEPAGE,new Buf().u16(0x04B0).a));
    G.push(...rec(R.WINDOW1,new Buf().u16(0x01E0).u16(0x005A).u16(0x3FCF).u16(0x2A4E).u16(0x0038).u16(0).u16(0).u16(1).u16(0x0258).a));
    G.push(...font(false),...font(false),...font(false),...font(false),...font(true));
    const FONT_BOLD=5;                       // chỉ số 4 bị bỏ theo chuẩn BIFF8
    for(let i=0;i<15;i++)G.push(...xf({style:true}));
    const S={};let n=15;
    const add=o=>{G.push(...xf(o));return n++};
    S.NORMAL=add({});
    Object.keys(model.styles||{}).forEach(k=>{
      const o=Object.assign({},model.styles[k]);
      if(o.bold)o.font=FONT_BOLD;
      S[k]=add(o);
    });
    G.push(...rec(R.STYLE,new Buf().u16(0x8000).u8(0x00).u8(0xFF).a));
    const boundAt=G.length;
    G.push(...rec(R.BOUNDSHEET,new Buf().u32(0).u16(0x0000).bytes(uniStr8('Sheet1')).a));
    G.push(...rec(R.EOF,[]));

    const W=[],rows=model.rows,nR=rows.length,nC=model.cols.length;
    W.push(...bof(0x0010));
    W.push(...rec(R.DEFCOLWIDTH,new Buf().u16(8).a));
    W.push(...rec(R.DEFROWHEIGHT,new Buf().u16(0).u16(255).a));
    W.push(...rec(R.DIMENSIONS,new Buf().u32(0).u32(nR).u16(0).u16(nC).u16(0).a));
    model.cols.forEach((dx,i)=>W.push(...rec(R.COLINFO,new Buf().u16(i).u16(i).u16(dx).u16(S.NORMAL).u16(0x0000).u16(0).a)));
    for(let r=0;r<nR;r++){
      const h=(model.rowHeights&&model.rowHeights[r])||255;
      W.push(...rec(R.ROW,new Buf().u16(r).u16(0).u16(nC).u16(h).u16(0).u16(0).u32(0x00000140|(S.NORMAL<<16)).a));
    }
    for(let r=0;r<nR;r++){
      const row=rows[r]||[];
      for(let c=0;c<nC;c++){
        const cell=row[c],key=(cell&&cell.s)||'NORMAL',s=S[key]!==undefined?S[key]:S.NORMAL,v=cell?cell.v:'';
        if(typeof v==='number')W.push(...rec(R.NUMBER,new Buf().u16(r).u16(c).u16(s).f64(v).a));
        else if(v!==''&&v!==null&&v!==undefined)W.push(...rec(R.LABEL,new Buf().u16(r).u16(c).u16(s).bytes(uniStr16(String(v))).a));
        else W.push(...rec(R.BLANK,new Buf().u16(r).u16(c).u16(s).a));
      }
    }
    if(model.merges&&model.merges.length){
      const b=new Buf();b.u16(model.merges.length);
      model.merges.forEach(m=>b.u16(m.s.r).u16(m.e.r).u16(m.s.c).u16(m.e.c));
      W.push(...rec(R.MERGEDCELLS,b.a));
    }
    W.push(...rec(R.SETUP,new Buf().u16(9).u16(70).u16(1).u16(1).u16(1).u16(0x0002).u16(600).u16(600).f64(0.4).f64(0.4).u16(1).a)); // A4, in ngang, thu nhỏ 70%
    W.push(...rec(R.WINDOW2,new Buf().u16(0x06B6).u16(0).u16(0).u32(0x40).u16(0).u16(0).u32(0).a));
    W.push(...rec(R.EOF,[]));

    const stream=new Uint8Array(G.length+W.length);
    stream.set(G,0);stream.set(W,G.length);
    new DataView(stream.buffer).setUint32(boundAt+4,G.length,true); // vá vị trí bảng tính vào BOUNDSHEET
    const cfb=XLSX.CFB.utils.cfb_new({root:'Workbook'});
    XLSX.CFB.utils.cfb_add(cfb,'/Workbook',Array.from(stream));
    return XLSX.CFB.write(cfb,{type:'array'});
  };
})();

/* ============================================================================
   XUẤT SỔ ĐIỂM DANH THÁNG THEO MẪU VnEdu
   - Lấy dữ liệu từ state.students + state.attendance (key: date_session_studentId)
   - Quy đổi trạng thái sang ký hiệu VnEdu:
       1 buổi/ngày : P (nghỉ có phép) · K (nghỉ không phép)
       2 buổi/ngày : S/C + P|K  →  SP, CK, SPCP, SKCP, SPCK, SKCK
     (Đi học muộn KHÔNG quy đổi — vẫn tính là có mặt, để trống ô.)
   - GVCN sửa tay được từng ô (kể cả ghi bỏ tiết: 345, C124, S12C34, SKC34...)
   - Xuất .xls giữ nguyên khung mẫu: 39 cột (A..AM), gộp ô tiêu đề, kẻ khung,
     căn lề, độ rộng cột và chiều cao dòng đúng như file mẫu VnEdu.
   ============================================================================ */
(function(){
  'use strict';
  const DOW=['CN','T2','T3','T4','T5','T6','T7'];
  const SO_DEFAULT='SỞ GIÁO DỤC VÀ ĐÀO TẠO LẠNG SƠN', TRUONG_DEFAULT='TRƯỜNG THPT CHI LĂNG';
  const pad2=n=>String(n).padStart(2,'0');
  const isoOf=(y,m,d)=>`${y}-${pad2(m)}-${pad2(d)}`;

  function cfgStore(){
    if(typeof state==='undefined'||!state)return null;
    state.settings=state.settings||{};
    state.settings.vnedu=Object.assign({so:SO_DEFAULT,truong:TRUONG_DEFAULT,mode:'auto',sortName:true},state.settings.vnedu||{});
    return state.settings.vnedu;
  }
  function overrideStore(){
    state.settings=state.settings||{};
    if(!state.settings.vneduOverrides||typeof state.settings.vneduOverrides!=='object')state.settings.vneduOverrides={};
    return state.settings.vneduOverrides;
  }

  /* ---------- dữ liệu lớp ---------- */
  function classNameOf(){return (typeof currentClass!=='undefined'&&currentClass?.class_name)||state?.settings?.className||''}
  function gradeOf(){
    const g=(typeof currentClass!=='undefined'&&currentClass?.grade)||state?.settings?.grade;
    if(g)return String(g);
    const m=String(classNameOf()).match(/\d{1,2}/);return m?m[0]:'';
  }
  function splitName(full){
    const t=String(full||'').trim().replace(/\s+/g,' ').split(' ');
    if(t.length<=1)return {ho:'',ten:t[0]||''};
    return {ho:t.slice(0,-1).join(' '),ten:t[t.length-1]};
  }
  function studentList(sortName){
    const a=(state?.students||[]).slice();
    if(sortName){
      a.sort((x,y)=>{
        const nx=splitName(x.name),ny=splitName(y.name);
        return nx.ten.localeCompare(ny.ten,'vi')||nx.ho.localeCompare(ny.ho,'vi')||String(x.code||'').localeCompare(String(y.code||''),'vi');
      });
    }
    return a;
  }

  /* ---------- lịch học & trạng thái ---------- */
  function scheduled(dateStr,session){
    if(typeof isClassSessionScheduled==='function')return !!isClassSessionScheduled(dateStr,session);
    const d=new Date(dateStr+'T00:00:00');return !isNaN(d)&&d.getDay()!==0;
  }
  function notSunday(dateStr){const d=new Date(dateStr+'T00:00:00');return !isNaN(d)&&d.getDay()!==0}
  function sessionsFor(dateStr,mode){
    if(mode==='sang')return {sang:notSunday(dateStr),chieu:false};
    if(mode==='chieu')return {sang:false,chieu:notSunday(dateStr)};
    if(mode==='ca')return {sang:notSunday(dateStr),chieu:notSunday(dateStr)};
    return {sang:scheduled(dateStr,'sang'),chieu:scheduled(dateStr,'chieu')};
  }
  function statusOf(sid,dateStr,session){
    const key=(typeof attendanceRecordKey==='function')?attendanceRecordKey(dateStr,session,sid):`${dateStr}_${session}_${sid}`;
    return state?.attendance?.[key]?.status||'present';
  }
  /* Đi học muộn coi như có mặt -> không sinh ký hiệu */
  function token(prefix,status){
    if(status==='excused')return prefix+'P';
    if(status==='absent')return prefix+'K';
    return '';
  }
  function autoCell(sid,dateStr,cfg){
    const s=sessionsFor(dateStr,cfg.mode);
    if(!s.sang&&!s.chieu)return '';
    if(s.sang&&s.chieu)return token('S',statusOf(sid,dateStr,'sang'))+token('C',statusOf(sid,dateStr,'chieu'));
    const only=s.sang?'sang':'chieu';
    return token('',statusOf(sid,dateStr,only));
  }
  /* Đếm buổi nghỉ P/K và số tiết bỏ từ ký hiệu trong ô */
  function countsOf(cell){
    const c=String(cell||'').trim().toUpperCase();const r={p:0,k:0,t:0};
    if(!c)return r;
    if(/^[SC]/.test(c)){
      (c.match(/[SC][^SC]*/g)||[]).forEach(seg=>{
        const b=seg.slice(1);
        if(b==='P')r.p++;else if(b==='K')r.k++;else r.t+=(b.match(/[1-9]/g)||[]).length;
      });
    }else if(c==='P')r.p=1;
    else if(c==='K')r.k=1;
    else r.t=(c.match(/[1-9]/g)||[]).length;
    return r;
  }

  /* ---------- sửa tay ---------- */
  const monthKey=()=>document.getElementById('vneduMonth')?.value||'';
  function getOverride(sid,day){return overrideStore()?.[monthKey()]?.[sid]?.[String(day)]}
  function setOverride(sid,day,val){
    const st=overrideStore(),mk=monthKey();
    st[mk]=st[mk]||{};st[mk][sid]=st[mk][sid]||{};
    if(val==='')delete st[mk][sid][String(day)];else st[mk][sid][String(day)]=val;
    if(!Object.keys(st[mk][sid]).length)delete st[mk][sid];
    if(!Object.keys(st[mk]).length)delete st[mk];
    if(typeof saveData==='function')saveData();
  }
  window.vneduClearOverrides=function(){
    const st=overrideStore(),mk=monthKey();
    if(!st[mk]){alert('Tháng này chưa có ô nào được sửa tay.');return}
    if(!confirm('Xóa toàn bộ các ô đã sửa tay của tháng này và lấy lại số liệu tự động từ điểm danh?'))return;
    delete st[mk];if(typeof saveData==='function')saveData();vneduRenderPreview();
  };

  /* ---------- đọc cấu hình ---------- */
  function readCfg(){
    const c=cfgStore()||{},g=id=>document.getElementById(id);
    const cfg={
      so:(g('vneduSo')?.value||SO_DEFAULT).trim(),
      truong:(g('vneduTruong')?.value||TRUONG_DEFAULT).trim(),
      khoi:(g('vneduKhoi')?.value||'').trim(),
      lop:(g('vneduLop')?.value||'').trim(),
      mode:g('vneduMode')?.value||'auto',
      sortName:!!g('vneduSortName')?.checked,
      month:g('vneduMonth')?.value||''
    };
    Object.assign(c,{so:cfg.so,truong:cfg.truong,mode:cfg.mode,sortName:cfg.sortName});
    if(typeof saveData==='function')saveData();
    return cfg;
  }

  /* ---------- dựng mô hình bảng ---------- */
  function buildModel(cfg){
    const [ys,ms]=String(cfg.month||'').split('-');
    const y=Number(ys)||new Date().getFullYear(),m=Number(ms)||(new Date().getMonth()+1);
    const daysInMonth=new Date(y,m,0).getDate();
    const students=studentList(cfg.sortName),days=[];
    for(let d=1;d<=31;d++){
      const dt=new Date(y,m-1,d); // ngày 31 của tháng thiếu tự nhảy sang tháng sau (giống mẫu)
      days.push({day:d,inMonth:d<=daysInMonth,dow:DOW[dt.getDay()],iso:isoOf(dt.getFullYear(),dt.getMonth()+1,dt.getDate())});
    }
    const rows=students.map((s,i)=>{
      const nm=splitName(s.name),cells=[];let P=0,K=0,T=0;
      days.forEach(dd=>{
        let v='',auto='';
        if(dd.inMonth){
          auto=autoCell(s.id,dd.iso,cfg);
          const ov=getOverride(s.id,dd.day);
          v=(ov===undefined||ov===null)?auto:String(ov).toUpperCase();
        }
        const c=countsOf(v);P+=c.p;K+=c.k;T+=c.t;
        const ss=dd.inMonth?sessionsFor(dd.iso,cfg.mode):{sang:false,chieu:false};
        cells.push({v,auto,offday:!ss.sang&&!ss.chieu});
      });
      return {stt:i+1,id:s.id,code:s.code||'',ho:nm.ho,ten:nm.ten,name:s.name||'',cells,P,K,TS:P+K,T};
    });
    return {y,m,daysInMonth,days,rows,
      title:`Tháng ${m} năm ${y} - Khối ${cfg.khoi||gradeOf()} - Lớp ${cfg.lop||classNameOf()}`};
  }

  /* ---------- xem trước (sửa tay được) ---------- */
  window.vneduRenderPreview=function(){
    const host=document.getElementById('vneduPreview');if(!host)return;
    const cfg=readCfg(),M=buildModel(cfg);
    if(!M.rows.length){host.innerHTML='<div class="empty" style="padding:22px">Lớp chưa có học sinh để xuất sổ điểm danh.</div>';document.getElementById('vneduSummary').textContent='';return}
    let h='<table class="vnedu-sheet"><thead><tr><th class="vnedu-name">Họ và tên</th>';
    M.days.forEach(d=>h+=`<th${d.inMonth?'':' style="color:#b6c2ce"'}>${d.day}</th>`);
    h+='<th colspan="3">TS buổi nghỉ</th><th>TS bỏ tiết</th></tr><tr><th class="vnedu-name"></th>';
    M.days.forEach(d=>h+=`<th>${d.dow}</th>`);
    h+='<th>TS</th><th>P</th><th>K</th><th></th></tr></thead><tbody>';
    M.rows.forEach(r=>{
      h+=`<tr><td class="vnedu-name">${r.stt}. ${esc(r.name)}</td>`;
      r.cells.forEach((c,idx)=>{
        const d=M.days[idx];
        if(!d.inMonth){h+='<td class="vnedu-sun"></td>';return}
        h+=`<td class="vnedu-day${c.offday?' vnedu-sun':''}"><input value="${esc(c.v)}" data-sid="${esc(r.id)}" data-day="${d.day}" title="${c.offday?'Không có lịch học':'Tự động: '+(c.auto||'(trống)')}"></td>`;
      });
      h+=`<td class="vnedu-total">${r.TS}</td><td class="vnedu-total">${r.P}</td><td class="vnedu-total">${r.K}</td><td class="vnedu-total">${r.T}</td></tr>`;
    });
    h+='</tbody></table>';
    host.innerHTML=h;
    host.querySelectorAll('input[data-sid]').forEach(inp=>{
      inp.addEventListener('change',()=>{
        setOverride(inp.dataset.sid,inp.dataset.day,String(inp.value||'').trim().toUpperCase());
        vneduRenderPreview();
      });
    });
    const tP=M.rows.reduce((s,r)=>s+r.P,0),tK=M.rows.reduce((s,r)=>s+r.K,0),tT=M.rows.reduce((s,r)=>s+r.T,0);
    document.getElementById('vneduSummary').textContent=`📊 ${M.rows.length} học sinh · ${M.daysInMonth} ngày · Tổng buổi nghỉ có phép: ${tP} · không phép: ${tK} · tổng tiết bỏ: ${tT}. Ô nền xám là ngày lớp không có lịch học.`;
  };

  /* ---------- khung file đúng mẫu VnEdu ---------- */
  const MERGES=[
    {s:{r:0,c:0},e:{r:0,c:2}},{s:{r:0,c:3},e:{r:0,c:38}},
    {s:{r:1,c:0},e:{r:1,c:2}},{s:{r:1,c:3},e:{r:1,c:38}},
    {s:{r:2,c:0},e:{r:2,c:38}},{s:{r:3,c:0},e:{r:3,c:38}},{s:{r:4,c:0},e:{r:4,c:38}},
    {s:{r:5,c:35},e:{r:5,c:37}},
    {s:{r:5,c:0},e:{r:6,c:0}},{s:{r:5,c:1},e:{r:6,c:1}},{s:{r:5,c:2},e:{r:6,c:3}},{s:{r:5,c:38},e:{r:6,c:38}}
  ];
  const COLS=[1466,2932,4864,2048].concat(Array.from({length:35},()=>1210)); // đơn vị 1/256 ký tự, đúng mẫu
  const ROW_HEIGHTS={0:345,1:345,2:510,3:255,4:255,5:390,6:390};

  /* Dựng bảng đúng khung mẫu: kẻ khung (nét mảnh ở viền bảng, nét tóc ở lưới trong),
     căn lề (STT/Mã HS căn giữa, Họ và tên căn trái, cột ngày căn mặc định) như file mẫu. */
  function buildSheet(cfg,M){
    const W=39,styles={},key=o=>{
      const k='s_'+(o.bold?'b':'')+(o.wrap?'w':'')+(o.halign||0)+'_'+(o.border||[0,0,0,0]).join('');
      if(!styles[k])styles[k]=o;return k;
    };
    const PLAIN=key({halign:2}),TITLE=key({halign:2,bold:1});
    const HEAD=key({halign:2,bold:1,border:[1,1,1,1]});
    const HEADW=key({halign:2,bold:1,wrap:1,border:[1,1,1,1]});
    const SUB=key({halign:0,border:[1,1,1,1]}),SUBC=key({halign:2,border:[1,1,1,1]});
    const line=st=>Array.from({length:W},()=>({v:'',s:st}));
    const rows=[];
    let r=line(PLAIN);r[0]={v:cfg.so||SO_DEFAULT,s:PLAIN};r[3]={v:'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',s:PLAIN};rows.push(r);
    r=line(TITLE);r[0]={v:cfg.truong||TRUONG_DEFAULT,s:TITLE};r[3]={v:'Độc lập - Tự do - Hạnh phúc',s:TITLE};rows.push(r);
    r=line(TITLE);r[0]={v:'SỐ ĐIỂM DANH',s:TITLE};rows.push(r);
    r=line(TITLE);r[0]={v:M.title,s:TITLE};rows.push(r);
    rows.push(line(PLAIN));
    r=line(HEAD);r[0]={v:'STT',s:HEAD};r[1]={v:'Mã học sinh',s:HEAD};r[2]={v:'Họ và tên',s:HEAD};
    M.days.forEach((d,i)=>r[4+i]={v:d.day,s:HEAD});
    r[35]={v:'TS Buổi nghỉ',s:HEAD};r[38]={v:'TS\nbỏ\ntiết',s:HEADW};rows.push(r);
    r=line(HEAD);M.days.forEach((d,i)=>r[4+i]={v:d.dow,s:SUB});
    r[35]={v:'TS',s:SUBC};r[36]={v:'P',s:SUBC};r[37]={v:'K',s:SUBC};r[38]={v:'',s:HEAD};rows.push(r);
    const nData=M.rows.length;
    M.rows.forEach((x,ri)=>{
      const top=ri===0?1:7, bot=ri===nData-1?1:7;   // 1 = nét mảnh (viền bảng), 7 = nét tóc (lưới trong)
      /* viền phải dày hơn ở cuối mỗi tuần (cột Chủ nhật) — đúng như mẫu */
      const sunday=c=>c>=4&&c<=34&&M.days[c-4]&&M.days[c-4].dow==='CN';
      const st=(c,halign)=>key({halign:halign,border:[top,bot,(c===0||c>=35)?1:7,(c<=3||c===38||sunday(c))?1:7]});
      const row=Array.from({length:W},(_,c)=>({v:'',s:st(c,c<=1?2:(c<=3?1:0))}));
      row[0]={v:x.stt,s:st(0,2)};row[1]={v:x.code,s:st(1,2)};row[2]={v:x.ho,s:st(2,1)};row[3]={v:x.ten,s:st(3,1)};
      x.cells.forEach((c,i)=>row[4+i]={v:c.v||'',s:st(4+i,0)});
      row[35]={v:String(x.TS),s:st(35,0)};row[36]={v:String(x.P),s:st(36,0)};
      row[37]={v:String(x.K),s:st(37,0)};row[38]={v:String(x.T),s:st(38,0)};
      rows.push(row);
    });
    return {rows,styles,merges:MERGES,cols:COLS,rowHeights:ROW_HEIGHTS};
  }

  function fileName(M,cfg){
    const lop=String(cfg.lop||classNameOf()||'lop').toLowerCase().replace(/[^a-z0-9]+/g,'');
    return `so_diem_danh_${lop}_${M.m}_${M.y}.xls`;
  }

  window.vneduExport=function(){
    const cfg=readCfg();
    if(!cfg.month){alert('⚠️ Hãy chọn tháng cần xuất.');return}
    const M=buildModel(cfg);
    if(!M.rows.length){alert('⚠️ Lớp chưa có học sinh.');return}
    if(typeof XLSX==='undefined'||!XLSX.CFB){alert('⚠️ Chưa tải được thư viện Excel. Hãy kiểm tra kết nối mạng rồi thử lại.');return}
    try{
      const bytes=window.vneduBuildXls(buildSheet(cfg,M)),name=fileName(M,cfg);
      const blob=new Blob([new Uint8Array(bytes)],{type:'application/vnd.ms-excel'});
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),800);
      if(typeof log==='function')log(`Xuất sổ điểm danh tháng ${M.m}/${M.y} theo mẫu VnEdu (${M.rows.length} học sinh)`);
    }catch(e){console.error(e);alert('❌ Không xuất được file: '+(e?.message||e));}
  };

  /* ---------- mở hộp thoại ---------- */
  window.openVneduExport=function(){
    if(typeof state==='undefined'||!state?.students){alert('⚠️ Chưa có dữ liệu lớp. Hãy đăng nhập và chọn lớp trước.');return}
    const c=cfgStore()||{},g=id=>document.getElementById(id);
    const base=(document.getElementById('attDate')?.value||(typeof today==='function'?today():new Date().toISOString().slice(0,10))).slice(0,7);
    if(g('vneduMonth')&&!g('vneduMonth').value)g('vneduMonth').value=base;
    g('vneduSo').value=c.so||SO_DEFAULT;
    g('vneduTruong').value=c.truong||TRUONG_DEFAULT;
    g('vneduKhoi').value=gradeOf();
    g('vneduLop').value=classNameOf();
    g('vneduMode').value=c.mode||'auto';
    g('vneduSortName').checked=c.sortName!==false;
    vneduRenderPreview();
    if(typeof openModal==='function')openModal('vneduExportModal');else document.getElementById('vneduExportModal').classList.add('show');
  };

  /* ---------- gắn nút vào trang Chuyên cần & Báo cáo ---------- */
  function addButtons(){
    const mk=()=>{const b=document.createElement('button');b.type='button';b.className='btn secondary';b.textContent='📤 Xuất Excel VnEdu';b.onclick=()=>window.openVneduExport();return b};
    document.querySelectorAll('#page-attendance .page-head .actions, #page-reports .page-head .actions').forEach(host=>{
      if(host.querySelector('[data-vnedu-btn]'))return;
      const b=mk();b.dataset.vneduBtn='1';host.appendChild(b);
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',addButtons);else addButtons();
})();
