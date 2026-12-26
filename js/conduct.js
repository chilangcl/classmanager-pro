/* ClassManager Pro — Conduct Tracking, Preset Guide, Weekly Auto-Bonus & Grading */

function openConduct(){document.getElementById('cEditId').value='';document.getElementById('conductModalTitle').textContent='Ghi nhận rèn luyện';document.getElementById('cDate').value=today();document.getElementById('cContent').value='';document.getElementById('cPoints').value=1;document.getElementById('cType').value='Điểm cộng';document.getElementById('cStudent').innerHTML=visibleStudents().map(s=>`<option value="${s.id}">${esc(s.code)} - ${esc(s.name)}</option>`).join('');renderConductContentPresetOptions();const cp=document.getElementById('cContentPreset');if(cp)cp.value='custom';resetConductSaveButton();openModal('conductModal')}
function resetConductSaveButton(){conductSaving=false;const btn=document.getElementById('cSaveBtn');if(btn){btn.disabled=false;btn.textContent='Lưu';}}
function canEditConductRecord(x){if(!x||x.source==='attendance_auto'||x.source==='weekly_auto_bonus')return false;if(isAdmin())return true;return isClassOfficer()&&x.status==='pending'}
function editConduct(id){
 const x=(state.conduct||[]).find(x=>x.id===id);
 if(!x){alert('Không tìm thấy bản ghi.');return}
 if(!canEditConductRecord(x)){alert(x.status==='approved'?'🔒 Bản ghi đã được GVCN duyệt, không thể chỉnh sửa.':'🔒 Thầy/cô không có quyền chỉnh sửa bản ghi này.');return}
 document.getElementById('cEditId').value=x.id;
 document.getElementById('conductModalTitle').textContent='Chỉnh sửa rèn luyện';
 document.getElementById('cStudent').innerHTML=visibleStudents().map(s=>`<option value="${s.id}">${esc(s.code)} - ${esc(s.name)}</option>`).join('');
 document.getElementById('cDate').value=x.date;
 document.getElementById('cStudent').value=x.studentId;
 document.getElementById('cType').value=x.type;
 document.getElementById('cPoints').value=Math.abs(Number(x.points||0));
 document.getElementById('cContent').value=x.content||'';
 renderConductContentPresetOptions();const cp=document.getElementById('cContentPreset');if(cp)cp.value='custom';
 resetConductSaveButton();
 openModal('conductModal');
}
// Chống lưu trùng lặp: nếu người dùng bấm "Lưu" nhiều lần liên tiếp (double-click, tap kép
// trên điện thoại, hoặc chờ mạng chậm rồi bấm lại), mỗi lần bấm trước đây tạo ra MỘT bản ghi
// rèn luyện riêng (cùng nội dung) vì hàm saveConduct() không có cơ chế khoá — đây chính là
// nguyên nhân "6 lần thao tác giống hệt nhau". Khoá `conductSaving` + disable nút xử lý việc này.
let conductSaving=false;
async function saveConduct(){
 if(conductSaving)return; // đang xử lý một lượt lưu khác -> bỏ qua lượt bấm thừa
 const sid=document.getElementById('cStudent').value;if(!sid){alert('Chưa có học sinh.');return}
 let type=document.getElementById('cType').value,pts=Number(document.getElementById('cPoints').value||0);if(type==='Điểm trừ'||type==='Vi phạm')pts=-Math.abs(pts);
 const editId=document.getElementById('cEditId').value;
 const btn=document.getElementById('cSaveBtn'),btnOriginalText=btn?.textContent;
 conductSaving=true;
 if(btn){btn.disabled=true;btn.textContent='⏳ Đang lưu...';}
 try{
   if(editId){
     const x=(state.conduct||[]).find(x=>x.id===editId);
     if(!x){alert('Không tìm thấy bản ghi để cập nhật.');return}
     if(!canEditConductRecord(x)){alert(x.status==='approved'?'🔒 Bản ghi đã được GVCN duyệt, không thể chỉnh sửa.':'🔒 Thầy/cô không có quyền chỉnh sửa bản ghi này.');return}
     x.date=document.getElementById('cDate').value;x.studentId=sid;x.type=type;x.content=document.getElementById('cContent').value;x.points=pts;x.updatedBy=currentUser?.username||currentUser?.name||'';x.updatedAt=new Date().toISOString();
     saveData();await pushCloud();log(`Chỉnh sửa rèn luyện cho ${state.students.find(s=>s.id===sid)?.name||''}`);closeModal('conductModal');renderAll();return;
   }
   const content=document.getElementById('cContent').value;
   // Lớp bảo vệ thứ hai: nếu vì lý do gì đó (ví dụ 2 sự kiện click/touch bắn liên tiếp) hàm
   // vẫn bị gọi 2 lần với NỘI DUNG GIỐNG HỆT trong vài giây, không tạo thêm bản ghi trùng.
   const recentDuplicate=(state.conduct||[]).some(r=>r.studentId===sid&&r.type===type&&r.content===content&&Number(r.points)===pts&&r.by===currentUser.username&&r.createdAt&&(Date.now()-new Date(r.createdAt).getTime())<8000);
   if(recentDuplicate){closeModal('conductModal');return;}
   const recDate=document.getElementById('cDate').value;
   const x={id:crypto.randomUUID(),date:recDate,studentId:sid,type,content,points:pts,by:currentUser.username,status:isAdmin()?'approved':'pending',createdAt:new Date().toISOString()};
   state.conduct.push(x);
   syncConductFilterToDate(recDate);
   saveData();await pushCloud();log(`Ghi nhận rèn luyện cho ${state.students.find(s=>s.id===sid)?.name||''}`);closeModal('conductModal');renderAll();
 }finally{
   conductSaving=false;
   if(btn){btn.disabled=false;btn.textContent=btnOriginalText||'Lưu';}
 }
}
function defaultConductWeekNumber(){
 const t=today(), wk=academicWeekNumber(t);
 if(wk)return Math.min(35,Math.max(1,wk));
 if(t<BIBI_ACADEMIC_START)return 1;
 return 35;
}
function getConductAvailableMonths(){
 const set=new Set();
 allAcademicWeeks().filter(w=>w.number>=1&&w.number<=35).forEach(w=>{const ym=isoDate(w.start).slice(0,7);if(ym)set.add(ym);});
 (state?.conduct||[]).forEach(x=>{const ym=String(x?.date||'').slice(0,7);if(/^\d{4}-\d{2}$/.test(ym))set.add(ym);});
 set.add(today().slice(0,7));
 return [...set].sort();
}
function ensureConductPeriodSelectors(){
 const modeEl=document.getElementById('conductPeriodMode');
 const wkEl=document.getElementById('conductWeekSelect');
 const moEl=document.getElementById('conductMonthSelect');
 if(!modeEl||!wkEl||!moEl)return;
 const prevWk=wkEl.value;
 let wkHtml='<optgroup label="Học kỳ 1 · Tuần 01–19">';
 for(let n=1;n<=19;n++){
   const r=academicWeekRange(n);
   if(r)wkHtml+=`<option value="${n}">Tuần ${String(n).padStart(2,'0')} · ${fmtDate(isoDate(r.start))}–${fmtDate(isoDate(r.end))}</option>`;
 }
 wkHtml+='</optgroup><optgroup label="Học kỳ 2 · Tuần 20–35">';
 for(let n=20;n<=35;n++){
   const r=academicWeekRange(n);
   if(r)wkHtml+=`<option value="${n}">Tuần ${String(n).padStart(2,'0')} · ${fmtDate(isoDate(r.start))}–${fmtDate(isoDate(r.end))}</option>`;
 }
 wkHtml+='</optgroup>';
 wkEl.innerHTML=wkHtml;
 const defWk=String(defaultConductWeekNumber());
 wkEl.value=(prevWk&&wkEl.querySelector(`option[value="${CSS.escape(prevWk)}"]`))?prevWk:defWk;

 const months=getConductAvailableMonths();
 const prevMo=moEl.value;
 moEl.innerHTML=months.map(ym=>{const [y,m]=ym.split('-');return `<option value="${ym}">Tháng ${m}/${y}</option>`;}).join('');
 const curMo=today().slice(0,7);
 moEl.value=(prevMo&&months.includes(prevMo))?prevMo:(months.includes(curMo)?curMo:(months[months.length-1]||''));

 const mode=modeEl.value||'week';
 document.getElementById('conductWeekWrap')?.classList.toggle('hidden',mode!=='week');
 document.getElementById('conductMonthWrap')?.classList.toggle('hidden',mode!=='month');
}
function syncConductFilterToDate(dateStr){
 if(!dateStr)return;
 ensureConductPeriodSelectors();
 const mode=document.getElementById('conductPeriodMode')?.value||'week';
 if(mode==='week'){
   const wk=academicWeekNumber(dateStr);
   const wkEl=document.getElementById('conductWeekSelect');
   if(wk&&wk>=1&&wk<=35&&wkEl)wkEl.value=String(wk);
 }else if(mode==='month'){
   const ym=String(dateStr).slice(0,7);
   const moEl=document.getElementById('conductMonthSelect');
   if(moEl&&ym){ensureConductPeriodSelectors();if([...moEl.options].some(o=>o.value===ym))moEl.value=ym;}
 }
}
function onConductPeriodModeChange(){
 ensureConductPeriodSelectors();
 renderConduct();
}
function stepConductPeriod(delta){
 ensureConductPeriodSelectors();
 const mode=document.getElementById('conductPeriodMode')?.value||'week';
 if(mode==='week'){
   const wkEl=document.getElementById('conductWeekSelect');if(!wkEl)return;
   const next=Math.min(35,Math.max(1,(Number(wkEl.value)||1)+delta));
   wkEl.value=String(next);
 }else if(mode==='month'){
   const moEl=document.getElementById('conductMonthSelect');if(!moEl)return;
   const opts=[...moEl.options].map(o=>o.value);
   const idx=opts.indexOf(moEl.value);
   const nextIdx=Math.min(opts.length-1,Math.max(0,(idx>=0?idx:0)+delta));
   if(opts[nextIdx])moEl.value=opts[nextIdx];
 }
 renderConduct();
}
function jumpConductCurrentPeriod(){
 const modeEl=document.getElementById('conductPeriodMode');
 const mode=modeEl?.value||'week';
 ensureConductPeriodSelectors();
 if(mode==='week'){
   const wkEl=document.getElementById('conductWeekSelect');
   if(wkEl)wkEl.value=String(defaultConductWeekNumber());
 }else if(mode==='month'){
   const moEl=document.getElementById('conductMonthSelect');
   const curMo=today().slice(0,7);
   if(moEl&&[...moEl.options].some(o=>o.value===curMo))moEl.value=curMo;
 }
 renderConduct();
}
function showAllPendingConduct(){
 const modeEl=document.getElementById('conductPeriodMode');
 const stEl=document.getElementById('conductStatus');
 const tpEl=document.getElementById('conductTypeFilter');
 const grEl=document.getElementById('conductGroupFilter');
 const qEl=document.getElementById('conductSearch');
 if(modeEl)modeEl.value='all';
 if(stEl)stEl.value='pending';
 if(tpEl)tpEl.value='';
 if(grEl)grEl.value='';
 if(qEl)qEl.value='';
 ensureConductPeriodSelectors();
 renderConduct();
}
async function approveAllFilteredConduct(){
 if(!isAdmin()){alert('🔒 Chỉ GVCN được duyệt rèn luyện.');return}
 const ids=window.__currentFilteredPendingConductIds||[];
 if(!ids.length){alert('Không có bản ghi chờ duyệt nào trong danh sách đang xem.');return}
 if(!confirm(`Duyệt toàn bộ ${ids.length} bản ghi rèn luyện đang chờ duyệt trong danh sách này?`))return;
 let count=0;
 (state.conduct||[]).forEach(x=>{if(x&&x.status==='pending'&&ids.includes(x.id)){x.status='approved';count++;}});
 if(count){
   saveData();await pushCloud();
   log(`GVCN duyệt hàng loạt ${count} bản ghi rèn luyện`);
   renderAll();
 }
}
function openSemesterMonthlyReportFromConduct(){
 const wk=defaultConductWeekNumber();
 const sem=wk>=20?'hkii':'hki';
 showPage('reports');
 if(typeof quickSelectSemesterReport==='function')quickSelectSemesterReport(sem,true);
}
function renderConduct(){
 try{renderConductGuideTable()}catch(e){console.warn(e)}
 ensureConductPeriodSelectors();
 const mode=document.getElementById('conductPeriodMode')?.value||'week';
 const wkVal=Number(document.getElementById('conductWeekSelect')?.value)||defaultConductWeekNumber();
 const moVal=document.getElementById('conductMonthSelect')?.value||today().slice(0,7);
 const q=(document.getElementById('conductSearch')?.value||'').toLowerCase().trim();
 const grp=document.getElementById('conductGroupFilter')?.value||'';
 const tp=document.getElementById('conductTypeFilter')?.value||'';
 const st=document.getElementById('conductStatus')?.value||'';

 const studentMap=new Map((state.students||[]).map(s=>[s.id,s]));
 let baseList=(state.conduct||[]).slice();
 if(currentUser?.role?.startsWith('to')){
   const roleGrp=currentUser.role.replace('to','');
   baseList=baseList.filter(x=>String(studentMap.get(x.studentId)?.group||'')===String(roleGrp));
 }
 const totalPendingAll=baseList.filter(x=>x.status==='pending').length;

 // Lọc theo giai đoạn Tuần / Tháng / Tất cả
 let periodLabelText='Cả năm học';
 let periodList=baseList;
 if(mode==='week'){
   const r=academicWeekRange(wkVal);
   if(r){
     const sIso=isoDate(r.start), eIso=isoDate(r.end);
     periodLabelText=`Tuần ${String(wkVal).padStart(2,'0')} (${fmtDate(sIso)}–${fmtDate(eIso)})`;
     periodList=baseList.filter(x=>x.date&&x.date>=sIso&&x.date<=eIso);
   }
 }else if(mode==='month'){
   const [yy,mm]=(moVal||'').split('-');
   periodLabelText=yy&&mm?`Tháng ${mm}/${yy}`:'Theo tháng';
   periodList=baseList.filter(x=>String(x.date||'').slice(0,7)===moVal);
 }

 // Cảnh báo nếu có bản ghi chờ duyệt nằm ngoài tuần/tháng đang xem
 const pendingInPeriod=periodList.filter(x=>x.status==='pending').length;
 const pendingOutside=Math.max(0,totalPendingAll-pendingInPeriod);
 const alertEl=document.getElementById('conductPendingAlert');
 if(alertEl){
   if(pendingOutside>0&&mode!=='all'){
     alertEl.classList.remove('hidden');
     alertEl.innerHTML=`<span>🔔 Có <b>${pendingOutside}</b> bản ghi chờ duyệt ở tuần/tháng khác.</span><button class="btn small warning" type="button" onclick="showAllPendingConduct()">Xem tất cả chờ duyệt (${totalPendingAll})</button>`;
   }else{
     alertEl.classList.add('hidden');
     alertEl.innerHTML='';
   }
 }

 // Thống kê nhanh trong giai đoạn đang chọn
 const plusItems=periodList.filter(x=>Number(x.points||0)>0);
 const minusItems=periodList.filter(x=>Number(x.points||0)<0);
 const plusSum=plusItems.reduce((s,x)=>s+Number(x.points||0),0);
 const minusSum=minusItems.reduce((s,x)=>s+Number(x.points||0),0);

 // Áp dụng bộ lọc chi tiết (Tìm kiếm, Tổ, Phân loại, Trạng thái)
 let a=periodList.filter(x=>{
   const s=studentMap.get(x.studentId)||{};
   if(grp&&String(s.group||'')!==grp)return false;
   if(tp==='minus'&&!(Number(x.points||0)<0))return false;
   if(tp==='plus'&&!(Number(x.points||0)>0))return false;
   if(tp==='manual'&&x.source==='weekly_auto_bonus')return false;
   if(st&&x.status!==st)return false;
   if(q&&!`${x.content||''} ${x.type||''} ${s.name||''} ${s.code||''}`.toLowerCase().includes(q))return false;
   return true;
 });

 const filteredPendingIds=a.filter(x=>x.status==='pending').map(x=>x.id);
 window.__currentFilteredPendingConductIds=filteredPendingIds;

 const statsEl=document.getElementById('conductPeriodStats');
 if(statsEl){
   statsEl.innerHTML=`
     <div class="cps-item"><span class="cps-label">📌 Đang xem: ${esc(periodLabelText)}</span><b class="cps-val">${a.length}${a.length!==periodList.length?` / ${periodList.length}`:''} bản ghi</b></div>
     <div class="cps-item good"><span class="cps-label">🔺 Điểm cộng / Khen thưởng</span><b class="cps-val">${plusItems.length} lượt (+${plusSum.toFixed(1)}đ)</b></div>
     <div class="cps-item bad"><span class="cps-label">🔻 Điểm trừ / Vi phạm</span><b class="cps-val">${minusItems.length} lượt (${minusSum.toFixed(1)}đ)</b></div>
     <div class="cps-item warn"><span class="cps-label">⏳ Chờ GVCN duyệt</span><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b class="cps-val">${pendingInPeriod} bản ghi</b>${isAdmin()&&filteredPendingIds.length?`<button class="btn small success" type="button" onclick="approveAllFilteredConduct()">✅ Duyệt tất cả (${filteredPendingIds.length})</button>`:''}</div></div>
   `;
 }

 // Sắp xếp mới nhất lên trên theo ngày rồi thời điểm tạo
 a.sort((x,y)=>String(y.date||'').localeCompare(String(x.date||''))||String(y.createdAt||'').localeCompare(String(x.createdAt||'')));

 document.getElementById('conductBody').innerHTML=a.length?a.map(x=>{
   const s=studentMap.get(x.studentId)||{};
   const pts=Number(x.points||0);
   const ptsText=(pts>0?'+':'')+pts.toFixed(1);
   const ptsStyle=pts>0?'color:#15803d':(pts<0?'color:#b91c1c':'');
   return `<tr><td>${fmtDate(x.date)}</td><td><b>${esc(s.name||'')}</b>${s.group?`<div class="mini">Mã: ${esc(s.code||'')} · Tổ ${esc(s.group)}</div>`:''}</td><td>${esc(x.type)}</td><td>${esc(x.content)}</td><td><b style="${ptsStyle}">${ptsText}</b></td><td>${esc(x.by)}</td><td><span class="badge ${x.status==='approved'?'b-green':'b-yellow'}">${x.status==='approved'?'Đã duyệt':'Chờ duyệt'}</span></td><td>${canEditConductRecord(x)?`<button class="btn small secondary" onclick="editConduct('${x.id}')">✏️ Sửa</button>`:''} ${isAdmin()&&x.status==='pending'?`<button class="btn small success" onclick="approveConduct('${x.id}')">Duyệt</button>`:''} ${isAdmin()?`<button class="btn small danger" onclick="deleteConduct('${x.id}')">Xóa</button>`:''}</td></tr>`;
 }).join(''):`<tr><td colspan="8" class="empty">Không có bản ghi rèn luyện nào trong <b>${esc(periodLabelText)}</b> khớp bộ lọc hiện tại.</td></tr>`;
 try{decorateResponsiveStudentTables(document.getElementById('page-conduct'))}catch(e){}
}
async function approveConduct(id){if(!isAdmin()){alert('🔒 Chỉ GVCN được duyệt rèn luyện.');return}const x=state.conduct.find(x=>x.id===id);if(x){x.status='approved';saveData();await pushCloud();log('GVCN duyệt một bản ghi rèn luyện');renderAll()}}
async function deleteConduct(id){if(!isAdmin()){alert('🔒 Chỉ GVCN được xóa bản ghi rèn luyện.');return}const record=(state.conduct||[]).find(x=>x.id===id);if(record?.source==='attendance_auto'){alert('🔒 Bản ghi này được đồng bộ từ điểm danh. Hãy sửa trạng thái điểm danh để hệ thống tự cập nhật điểm rèn luyện.');return}if(!confirm('Xóa bản ghi này?'))return;state.conduct=state.conduct.filter(x=>x.id!==id);saveData();await pushCloud();renderAll()}
function conductPoints(sid){return (state.conduct||[]).filter(x=>x.studentId===sid&&x.status==='approved').reduce((a,x)=>a+Number(x.points||0),0)}
function attendanceCounts(sid){return attendanceCountsInRange(sid,{start:BIBI_ACADEMIC_START,end:today()})}
const BIBI_ACADEMIC_START='2026-09-07';
const BIBI_ACADEMIC_END='2027-06-30';
function dateObj(s){const d=new Date((s||'')+'T00:00:00');return Number.isNaN(d.getTime())?null:d}
function isoDate(d){if(!d)return '';return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function academicWeekStart(dateStr){
 const d=dateObj(dateStr), start=dateObj(BIBI_ACADEMIC_START);
 if(!d||!start||d<start||d>dateObj(BIBI_ACADEMIC_END))return null;
 const diff=Math.floor((d-start)/86400000); return new Date(start.getTime()+Math.floor(diff/7)*7*86400000);
}
function academicWeekNumber(dateStr){const ws=academicWeekStart(dateStr);if(!ws)return null;return Math.min(40,Math.floor((ws-dateObj(BIBI_ACADEMIC_START))/86400000/7)+1)}
function academicWeekRange(n){const start=dateObj(BIBI_ACADEMIC_START);if(!start||!n)return null;const s=new Date(start.getTime()+(Number(n)-1)*7*86400000);const e=new Date(s.getTime()+6*86400000);return {start:s,end:e,number:Number(n)}}
function allAcademicWeeks(){const out=[];for(let n=1;n<=40;n++){const r=academicWeekRange(n);if(!r)break;out.push(r)}return out}
// ============================================================
// TỰ ĐỘNG CỘNG ĐIỂM "TUẦN KHÔNG VI PHẠM" — cuối mỗi tuần (sau khi hết ngày Thứ Bảy),
// nếu học sinh không bị ghi nhận bất kỳ điểm trừ nào trong tuần (kể cả điểm trừ tự động
// từ điểm danh), hệ thống tự cộng điểm theo ĐÚNG tiêu chí điểm cộng đã được ĐÁNH DẤU ★ là
// "tiêu chí tự động cộng điểm cuối tuần" trong bảng gợi ý (mục "🎯 Quản lý bảng gợi ý" ở
// Cài đặt) — mặc định là dòng "Tuần học tốt...". Việc này KHÔNG phụ thuộc vào thứ tự hay
// số lượng dòng gợi ý khác trong bảng: dù sau này bổ sung thêm tiêu chí thi đua mới ở cuối
// bảng, hệ thống vẫn chỉ tự cộng điểm theo đúng dòng đã đánh dấu ★ (GVCN có thể đổi dấu ★
// sang dòng khác trong Cài đặt nếu muốn).
// Lưu ý: đây là ứng dụng web thuần phía trình duyệt, không có máy chủ/cron chạy nền lúc không
// ai mở app, nên không thể tự chạy đúng khoảnh khắc 24h00 Thứ Bảy khi không có ai online. Hàm
// này được gọi (1) ngay khi vào lớp và (2) định kỳ mỗi 30 phút trong lúc app đang mở, để việc
// cộng điểm được thực hiện ngay trong lần đầu tiên có người mở lại ứng dụng sau khi Thứ Bảy đã
// kết thúc — tức thực chất vẫn tính đúng theo tuần Thứ Bảy, chỉ là thời điểm ghi có thể trễ vài
// giờ nếu không ai mở ứng dụng đúng lúc.
function processWeeklyAutoBonus(){
  if(!state||!Array.isArray(state.students)||!state.students.length)return;
  const targetBonus=getWeeklyAutoBonusCriterion();
  if(!targetBonus||!(Number(targetBonus.points)>0))return;
  const now=new Date();
  state.conduct=Array.isArray(state.conduct)?state.conduct:[];
  let changed=false;
  allAcademicWeeks().forEach(w=>{
    const satEnd=new Date(w.start.getTime()+5*86400000);satEnd.setHours(23,59,59,999);
    if(now<=satEnd)return; // tuần chưa kết thúc hết ngày Thứ Bảy -> chưa xét
    const weekStartIso=isoDate(w.start),satIso=isoDate(new Date(w.start.getTime()+5*86400000));
    state.students.forEach(s=>{
      const alreadyAuto=state.conduct.some(x=>x&&x.source==='weekly_auto_bonus'&&x.studentId===s.id&&x.weekNumber===w.number);
      if(alreadyAuto)return; // tuần này của học sinh này đã được xét rồi
      const hasViolation=state.conduct.some(x=>x&&x.studentId===s.id&&Number(x.points)<0&&x.date>=weekStartIso&&x.date<=satIso);
      if(hasViolation)return; // có ít nhất 1 điểm trừ trong tuần -> không cộng
      const alreadyManualSame=state.conduct.some(x=>x&&x.studentId===s.id&&x.date>=weekStartIso&&x.date<=satIso&&Number(x.points)>0&&typeof x.content==='string'&&x.content.includes(targetBonus.label));
      if(alreadyManualSame)return; // cán bộ lớp đã lỡ ghi tay nội dung tương tự -> tránh cộng trùng
      state.conduct.push({id:crypto.randomUUID(),date:satIso,studentId:s.id,type:'Điểm cộng',content:`🤖 Tự động: ${targetBonus.label} (Tuần ${w.number})`,points:Math.abs(Number(targetBonus.points)||0),by:'Hệ thống (tự động)',status:'approved',source:'weekly_auto_bonus',weekNumber:w.number,createdAt:new Date().toISOString()});
      changed=true;
    });
  });
  if(changed){
    saveData();
    if(typeof pushCloud==='function')Promise.resolve(pushCloud()).catch(()=>{});
    if(typeof log==='function')log('Hệ thống tự động cộng điểm rèn luyện cho học sinh không vi phạm trong tuần.');
    if(typeof renderAll==='function')renderAll();
  }
}
function conductWeeklyScore(sid,weekStart){
 const ws=isoDate(weekStart), end=new Date(weekStart.getTime()+6*86400000), es=isoDate(end);
 return getConductRules().base+(state.conduct||[]).filter(x=>x.studentId===sid&&x.status==='approved'&&x.date>=ws&&x.date<=es).reduce((a,x)=>a+Number(x.points||0),0);
}
function getConductRules(){const r=state?.settings?.conductRules||{};let base=Number.isFinite(Number(r.base))?Number(r.base):100;let good=Number.isFinite(Number(r.good))?Number(r.good):96;let fair=Number.isFinite(Number(r.fair))?Number(r.fair):90;let pass=Number.isFinite(Number(r.pass))?Number(r.pass):85;if(good<fair)good=fair;if(fair<pass)fair=pass;return{base,good,fair,pass}}
// Bảng gợi ý điểm cộng/trừ rèn luyện mặc định (defaultConductGuide) được định nghĩa trong js/auth.js.
function getConductGuide(){
  const g=state?.settings?.conductGuide,d=defaultConductGuide();
  const deduct=(g&&Array.isArray(g.deduct)&&g.deduct.length)?g.deduct:d.deduct;
  let bonus=(g&&Array.isArray(g.bonus)&&g.bonus.length)?g.bonus:d.bonus;
  let seen=false;
  bonus=bonus.map(x=>{const on=!!x.weeklyAuto&&!seen;if(on)seen=true;return {...x,weeklyAuto:on}});
  return {deduct,bonus};
}
// Tiêu chí dùng để tự động cộng điểm cuối tuần: là dòng gợi ý điểm cộng ĐƯỢC ĐÁNH DẤU ★ (weeklyAuto:true)
// trong bảng gợi ý — KHÔNG phải dòng cuối cùng của danh sách — để sau này thêm tiêu chí thi đua mới
// vào cuối bảng cũng không làm đổi tiêu chí đang dùng để tự động cộng điểm.
function getWeeklyAutoBonusCriterion(){const g=getConductGuide();return (g.bonus||[]).find(x=>x&&x.weeklyAuto)||null}
// ---- Render bảng hướng dẫn (trang Rèn luyện) từ dữ liệu getConductGuide() ----
function renderConductGuideTable(){
  const g=getConductGuide();
  const db=document.getElementById('guideDeductBody');
  if(db)db.innerHTML=g.deduct.length?g.deduct.map(x=>`<tr><td>${esc(x.group||'')}</td><td>${esc(x.label||'')}</td><td><b>${Number(x.points)}</b></td></tr>`).join(''):'<tr><td colspan="3" class="empty">Chưa có nội dung gợi ý.</td></tr>';
  const bb=document.getElementById('guideBonusBody');
  if(bb)bb.innerHTML=g.bonus.length?g.bonus.map(x=>`<tr><td>${esc(x.label||'')}</td><td><b>+${Number(x.points)}${x.unit?' '+esc(x.unit):''}</b></td></tr>`).join(''):'<tr><td colspan="2" class="empty">Chưa có nội dung gợi ý.</td></tr>';
}
// ---- Danh sách chọn nhanh trong modal Ghi nhận rèn luyện ----
function renderConductContentPresetOptions(){
  const sel=document.getElementById('cContentPreset');if(!sel)return;
  const g=getConductGuide();
  const dg=document.getElementById('cContentPresetDeductGroup'),bg=document.getElementById('cContentPresetBonusGroup');
  if(dg)dg.innerHTML=g.deduct.map((x,i)=>`<option value="deduct|${i}">${esc(x.label)} (${Number(x.points)})</option>`).join('');
  if(bg)bg.innerHTML=g.bonus.map((x,i)=>`<option value="bonus|${i}">${esc(x.label)} (+${Number(x.points)}${x.unit?' '+esc(x.unit):''})</option>`).join('');
}
function applyConductPreset(){
  const sel=document.getElementById('cContentPreset');const val=sel?.value||'custom';
  if(val==='custom')return;
  const [type,idxStr]=val.split('|'),idx=Number(idxStr);
  const g=getConductGuide();const item=(type==='deduct'?g.deduct:g.bonus)[idx];
  if(!item)return;
  const contentEl=document.getElementById('cContent'),pointsEl=document.getElementById('cPoints'),typeEl=document.getElementById('cType');
  if(contentEl)contentEl.value=item.label;
  if(pointsEl)pointsEl.value=Math.abs(Number(item.points)||0);
  if(typeEl)typeEl.value=Number(item.points)<0?'Điểm trừ':'Điểm cộng';
}
// ---- Khối chỉnh sửa/thêm/xóa bảng gợi ý ở trang Cài đặt ----
function conductGuideRowHTML(type,item){
  item=item||(type==='deduct'?{group:'',label:'',points:-5}:{label:'',points:5,unit:'',weeklyAuto:false});
  if(type==='deduct'){
    return `<div class="conduct-guide-row" data-type="deduct"><input class="cg-group" placeholder="Nhóm (VD: Nền nếp & chuyên cần)" value="${esc(item.group||'')}"><input class="cg-label" placeholder="Hành vi vi phạm" value="${esc(item.label||'')}"><input class="cg-points" type="number" step="0.5" placeholder="Điểm (số âm)" value="${Number(item.points)||0}"><button class="btn danger small" type="button" onclick="removeConductGuideRow(this)" title="Xóa dòng này">🗑</button></div>`;
  }
  return `<div class="conduct-guide-row" data-type="bonus"><input class="cg-label" placeholder="Nội dung khen thưởng" value="${esc(item.label||'')}"><input class="cg-points" type="number" step="0.5" placeholder="Điểm" value="${Number(item.points)||0}"><input class="cg-unit" placeholder="Đơn vị (VD: / sự kiện)" value="${esc(item.unit||'')}"><label class="cg-weekly-auto-wrap" title="Chọn dòng này làm tiêu chí tự động cộng điểm cuối tuần cho học sinh không vi phạm"><input type="radio" name="cgWeeklyAuto" class="cg-weekly-auto" ${item.weeklyAuto?'checked':''} onchange="updateWeeklyAutoHint()">★</label><button class="btn danger small" type="button" onclick="removeConductGuideRow(this)" title="Xóa dòng này">🗑</button></div>`;
}
function renderConductGuideSettings(){
  const g=getConductGuide();
  const dRoot=document.getElementById('guideDeductRows'),bRoot=document.getElementById('guideBonusRows');
  if(dRoot)dRoot.innerHTML=g.deduct.map(x=>conductGuideRowHTML('deduct',x)).join('');
  if(bRoot)bRoot.innerHTML=g.bonus.map(x=>conductGuideRowHTML('bonus',x)).join('');
  updateWeeklyAutoHint();
}
// Dòng chữ nhắc GVCN biết hiện tại tiêu chí ★ nào đang được dùng để tự động cộng điểm cuối tuần —
// đọc trực tiếp từ các radio ★ đang hiển thị trên form (kể cả khi CHƯA bấm Lưu) để không gây nhầm lẫn.
function updateWeeklyAutoHint(){
  const el=document.getElementById('weeklyAutoHint');if(!el)return;
  const rows=[...document.querySelectorAll('#guideBonusRows .conduct-guide-row')];
  const picked=rows.find(r=>r.querySelector('.cg-weekly-auto')?.checked);
  const label=picked?(picked.querySelector('.cg-label')?.value.trim()||'(chưa đặt tên)'):'';
  el.textContent=picked?`✅ Đang khóa vào tiêu chí: "${label}" — mỗi cuối tuần (sau ngày Thứ Bảy), học sinh không vi phạm sẽ được tự động cộng đúng nội dung/điểm của dòng này.`:'⚠️ Chưa chọn dòng nào làm tiêu chí ★ tự động cộng điểm cuối tuần — hãy tick chọn ở cột ★ rồi bấm Lưu, nếu không hệ thống sẽ KHÔNG tự cộng điểm cuối tuần.';
}
function addConductGuideRow(type){
  if(!isAdmin()){alert('🔒 Chỉ GVCN được chỉnh sửa bảng gợi ý.');return}
  const root=document.getElementById(type==='deduct'?'guideDeductRows':'guideBonusRows');
  if(root)root.insertAdjacentHTML('beforeend',conductGuideRowHTML(type));
}
function removeConductGuideRow(btn){
  if(!isAdmin()){alert('🔒 Chỉ GVCN được chỉnh sửa bảng gợi ý.');return}
  const row=btn.closest('.conduct-guide-row');
  if(row)row.remove();
  updateWeeklyAutoHint();
}
async function saveConductGuideSettings(){
  if(!isAdmin()){alert('🔒 Chỉ GVCN được chỉnh sửa bảng gợi ý.');return}
  const deduct=[...document.querySelectorAll('#guideDeductRows .conduct-guide-row')].map(r=>({group:r.querySelector('.cg-group')?.value.trim()||'',label:r.querySelector('.cg-label')?.value.trim()||'',points:Number(r.querySelector('.cg-points')?.value)})).filter(x=>x.label&&Number.isFinite(x.points));
  const bonus=[...document.querySelectorAll('#guideBonusRows .conduct-guide-row')].map(r=>({label:r.querySelector('.cg-label')?.value.trim()||'',points:Number(r.querySelector('.cg-points')?.value),unit:r.querySelector('.cg-unit')?.value.trim()||'',weeklyAuto:!!r.querySelector('.cg-weekly-auto')?.checked})).filter(x=>x.label&&Number.isFinite(x.points));
  if(!deduct.length&&!bonus.length){alert('⚠️ Cần ít nhất một nội dung gợi ý (điểm trừ hoặc điểm cộng).');return}
  if(bonus.length&&!bonus.some(x=>x.weeklyAuto)&&!confirm('Bạn chưa chọn tiêu chí ★ nào để tự động cộng điểm cuối tuần. Hệ thống sẽ KHÔNG tự cộng điểm cuối tuần cho tới khi bạn chọn. Vẫn lưu?'))return;
  state.settings=state.settings||{};state.settings.conductGuide={deduct,bonus};
  saveData();const ok=await pushCloud();
  renderConductGuideSettings();renderConductGuideTable();renderConductContentPresetOptions();
  const st=document.getElementById('conductGuideStatus');
  if(st){st.style.display='block';st.className='notice '+(ok===false?'':'ok');st.textContent=ok===false?'⚠️ Đã lưu trên thiết bị nhưng chưa đồng bộ Supabase.':'✅ Đã lưu bảng gợi ý chấm điểm rèn luyện.'}
}
async function resetConductGuideSettings(){
  if(!isAdmin()){alert('🔒 Chỉ GVCN được chỉnh sửa bảng gợi ý.');return}
  if(!confirm('Khôi phục bảng gợi ý mặc định của hệ thống? Các chỉnh sửa hiện tại sẽ mất.'))return;
  state.settings=state.settings||{};state.settings.conductGuide=defaultConductGuide();
  saveData();renderConductGuideSettings();renderConductGuideTable();renderConductContentPresetOptions();
  const ok=await pushCloud();
  const st=document.getElementById('conductGuideStatus');
  if(st){st.style.display='block';st.className='notice ok';st.textContent=ok===false?'⚠️ Đã khôi phục trên thiết bị nhưng chưa đồng bộ Supabase.':'✅ Đã khôi phục bảng gợi ý mặc định.'}
}
// ============================================================
// Cài đặt "Lịch học theo tuần" (buổi Sáng/Chiều) — GVCN/Admin tích chọn buổi có học cho từng tuần.
// ============================================================
const WEEK_SCHEDULE_EDIT_DAYS=[['mon','Thứ 2'],['tue','Thứ 3'],['wed','Thứ 4'],['thu','Thứ 5'],['fri','Thứ 6'],['sat','Thứ 7']];
function populateScheduleWeekSelect(){
  const sel=document.getElementById('scheduleWeekSelect');if(!sel)return;
  const weeks=allAcademicWeeks();if(!weeks.length)return;
  const old=sel.value;
  sel.innerHTML=weeks.map(w=>`<option value="${w.number}">Tuần ${String(w.number).padStart(2,'0')} · ${fmtDate(isoDate(w.start))}–${fmtDate(isoDate(w.end))}</option>`).join('');
  const cur=academicWeekNumber(today())||1;
  sel.value=old&&weeks.some(w=>String(w.number)===old)?old:String(cur);
  renderWeekScheduleEditor();
}
function renderWeekScheduleEditor(){
  const sel=document.getElementById('scheduleWeekSelect'),body=document.getElementById('weekScheduleBody');
  if(!sel||!body||!sel.value)return;
  const wk=Number(sel.value)||academicWeekNumber(today())||1;
  const ov=getWeekScheduleOverride(wk)||{};
  body.innerHTML=WEEK_SCHEDULE_EDIT_DAYS.map(([key,label])=>{
    const sang=typeof ov[key]?.sang==='boolean'?ov[key].sang:true;
    const chieu=typeof ov[key]?.chieu==='boolean'?ov[key].chieu:true;
    return `<tr data-day="${key}"><td><b>${label}</b></td><td style="text-align:center"><input type="checkbox" class="ws-sang" ${sang?'checked':''}></td><td style="text-align:center"><input type="checkbox" class="ws-chieu" ${chieu?'checked':''}></td></tr>`;
  }).join('');
}
async function saveWeekSchedule(){
  if(!isAdmin()){alert('🔒 Chỉ GVCN được chỉnh sửa lịch học.');return}
  const sel=document.getElementById('scheduleWeekSelect');const wk=Number(sel?.value);
  if(!wk){alert('⚠️ Vui lòng chọn tuần cần cấu hình.');return}
  const rows=[...document.querySelectorAll('#weekScheduleBody tr')];
  const schedule={};
  rows.forEach(r=>{const day=r.getAttribute('data-day');if(!day)return;schedule[day]={sang:!!r.querySelector('.ws-sang')?.checked,chieu:!!r.querySelector('.ws-chieu')?.checked}});
  state.settings=state.settings||{};
  state.settings.weekSchedule=state.settings.weekSchedule&&typeof state.settings.weekSchedule==='object'?state.settings.weekSchedule:{};
  state.settings.weekSchedule[String(wk)]=schedule;
  saveData();const ok=await pushCloud();
  renderAll();
  const st=document.getElementById('weekScheduleStatus');
  if(st){st.style.display='block';st.className='notice '+(ok===false?'':'ok');st.textContent=ok===false?'⚠️ Đã lưu trên thiết bị nhưng chưa đồng bộ Supabase.':`✅ Đã lưu lịch học Tuần ${wk}.`}
}
async function resetWeekSchedule(){
  if(!isAdmin()){alert('🔒 Chỉ GVCN được chỉnh sửa lịch học.');return}
  const sel=document.getElementById('scheduleWeekSelect');const wk=Number(sel?.value);
  if(!wk)return;
  if(!confirm(`Đặt lại Tuần ${wk} về học đủ Sáng + Chiều, Thứ 2 đến Thứ 7?`))return;
  if(state.settings?.weekSchedule)delete state.settings.weekSchedule[String(wk)];
  saveData();renderWeekScheduleEditor();renderAll();
  const ok=await pushCloud();
  const st=document.getElementById('weekScheduleStatus');
  if(st){st.style.display='block';st.className='notice ok';st.textContent=ok===false?'⚠️ Đã đặt lại trên thiết bị nhưng chưa đồng bộ Supabase.':`✅ Đã đặt lại Tuần ${wk} về mặc định.`}
}
function conductLabel(score){return gradeFromScore(score)}
function gradeFromScore(score){score=Number(score||0);const r=getConductRules();if(score>=r.good)return'Tốt';if(score>=r.fair)return'Khá';if(score>=r.pass)return'Đạt';return'Chưa đạt'}
// ===== Xếp loại thi đua Tháng / Học kỳ / Năm =====
// Nguyên tắc: KHÔNG cộng dồn điểm trừ của toàn bộ giai đoạn (tuần/tháng con) lại với nhau nữa
// (vì như vậy mới sang tuần 2-3 trong tháng đã bị âm điểm rất nhiều, dẫn tới "Chưa đạt" oan).
// Thay vào đó: Tuần vẫn tính điểm như cũ; Tháng được xét dựa trên XẾP LOẠI của từng tuần trong
// tháng (không phải cộng điểm); Học kỳ/Năm được xét dựa trên XẾP LOẠI của từng tháng/học kỳ con,
// theo cùng một bảng tiêu chuẩn, quy đổi theo tỉ lệ 75%/50% (tương đương "≥3/4 tuần" trong bảng gốc):
//   - Tốt : ≥75% số kỳ con đạt Tốt, các kỳ còn lại không dưới mức Khá (không có Đạt/Chưa đạt).
//   - Khá : ≥75% số kỳ con đạt Khá trở lên (Tốt hoặc Khá), các kỳ còn lại không dưới mức Đạt
//           (không có Chưa đạt) — ví dụ 2 Tốt+2 Khá, 1 Tốt+3 Khá, 4 Khá, 3 Khá+1 Đạt, 3 Tốt+1 Đạt.
//           (Trường hợp đủ ≥75% Tốt nhưng còn lại toàn Khá đã được xếp Tốt ở bước trên rồi,
//           nên bước này không cần giới hạn số tuần Tốt.)
//   - Đạt : ≥75% số kỳ con đạt Đạt trở lên (tối đa 1/4 kỳ Chưa đạt) — ví dụ 3 Tốt+1 Chưa đạt.
//   - Chưa đạt: các trường hợp còn lại.
function aggregateConductGrade(subGrades){
  const list=(subGrades||[]).filter(Boolean);
  const n=list.length;
  if(!n)return'Chưa đạt';
  const cTot=list.filter(g=>g==='Tốt').length;
  const cKha=list.filter(g=>g==='Khá').length;
  const cDat=list.filter(g=>g==='Đạt').length;
  const cChua=n-cTot-cKha-cDat;
  const khaUp=cTot+cKha, datUp=cTot+cKha+cDat;
  const need=Math.ceil(n*0.75);
  if(cTot>=need&&cDat===0&&cChua===0)return'Tốt';
  if(khaUp>=need&&cChua===0)return'Khá';
  if(datUp>=need)return'Đạt';
  return'Chưa đạt';
}
function weeklyConductInfo(sid,weekNumber){
  const r=academicWeekRange(weekNumber);
  const score=r?conductWeeklyScore(sid,r.start):getConductRules().base;
  return {score,grade:gradeFromScore(score)};
}
function monthConductInfo(sid,ym,fromWeek=1,toWeek=40){
  const weeks=allAcademicWeeks().filter(w=>w.number>=fromWeek&&w.number<=toWeek&&isoDate(w.start).slice(0,7)===ym);
  const weekly=weeks.map(w=>({number:w.number,...weeklyConductInfo(sid,w.number)}));
  const score=weekly.length?weekly.reduce((a,x)=>a+x.score,0)/weekly.length:getConductRules().base;
  const grade=weekly.length?aggregateConductGrade(weekly.map(x=>x.grade)):'Chưa đạt';
  return {score,grade,weekly};
}
function semesterConductInfo(sid,startWeek,endWeek){
  const months=[...new Set(allAcademicWeeks().filter(w=>w.number>=startWeek&&w.number<=endWeek).map(w=>isoDate(w.start).slice(0,7)))];
  const monthly=months.map(ym=>({ym,...monthConductInfo(sid,ym,startWeek,endWeek)}));
  const score=monthly.length?monthly.reduce((a,x)=>a+x.score,0)/monthly.length:getConductRules().base;
  const grade=monthly.length?aggregateConductGrade(monthly.map(x=>x.grade)):'Chưa đạt';
  return {score,grade,monthly};
}
