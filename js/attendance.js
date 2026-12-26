/* ClassManager Pro — Attendance Sessions, Weekly Schedule Check & Attendance Locks */

function attSessionLabel(session){return session==='chieu'?'Học chiều':'Học sáng'}
function currentAttSession(){return document.getElementById('attSession')?.value||'sang'}
function attLockKey(date,session){return date+'_'+session}
function isAttendanceLocked(date,session){state.attendanceLocks=state.attendanceLocks&&typeof state.attendanceLocks==='object'?state.attendanceLocks:{};return !!state.attendanceLocks[attLockKey(date,session)]}
/* Mặc định học từ Thứ 2 đến Thứ 7: không lưu "Có mặt" để giảm dữ liệu, nhưng mọi báo cáo vẫn hiểu đó là có mặt. */
function isSchoolDay(date){const d=new Date(`${date}T00:00:00`);return !Number.isNaN(d.getTime())&&d.getDay()!==0}
// ============================================================
// LỊCH HỌC THEO TUẦN (buổi Sáng/Chiều) — do GVCN/Admin cấu hình trong Cài đặt, có thể khác nhau
// từng tuần theo thời khóa biểu thực tế của nhà trường (VD: nghỉ chiều Thứ 5 do có kế hoạch
// trường, nghỉ cả ngày Thứ 7...). Mặc định (chưa cấu hình) là học đủ Sáng+Chiều, Thứ 2 - Thứ 7.
// Dữ liệu lưu ở state.settings.weekSchedule = { "<số tuần>": { mon:{sang,chieu}, tue:{...}, ... sat:{...} } }
// ============================================================
const WEEK_SCHEDULE_DAY_KEYS=['sun','mon','tue','wed','thu','fri','sat'];
function classWeekDayKey(date){const d=new Date(`${date}T00:00:00`);return Number.isNaN(d.getTime())?null:WEEK_SCHEDULE_DAY_KEYS[d.getDay()]}
// settingsSource (tuỳ chọn): dùng khi cần tra lịch học của MỘT lớp cụ thể không phải lớp đang đăng
// nhập (VD: trang Guest xem công khai) — truyền object settings của lớp đó vào; bỏ trống thì lấy
// theo lớp đang đăng nhập (state.settings) như bình thường.
function getWeekScheduleOverride(weekNumber,settingsSource){const src=settingsSource||state?.settings;const raw=src?.weekSchedule?.[String(weekNumber)];return raw&&typeof raw==='object'?raw:null}
function isClassSessionScheduled(date,session,settingsSource){
  if(!isSchoolDay(date))return false; // Chủ nhật luôn không có lịch học
  const wk=academicWeekNumber(date);
  if(!wk)return true; // ngoài phạm vi năm học đã thiết lập -> coi như học bình thường, không phá vỡ dữ liệu cũ
  const dayKey=classWeekDayKey(date),ov=getWeekScheduleOverride(wk,settingsSource);
  if(!dayKey||!ov||!ov[dayKey]||typeof ov[dayKey][session]!=='boolean')return true; // mặc định có học nếu chưa cấu hình
  return ov[dayKey][session];
}
function attendanceRecordKey(date,session,studentId){return `${date}_${session}_${studentId}`}
function attendanceStatusFor(studentId,date,session){if(!isClassSessionScheduled(date,session))return 'no_school';const r=state.attendance?.[attendanceRecordKey(date,session,studentId)];return r?.status||'present'}
// FIX: trước đây bảng này là số điểm CỐ ĐỊNH, không đồng bộ với "Quản lý bảng gợi ý chấm điểm rèn luyện"
// ở trang Cài đặt (VD: GVCN đặt "Đi học muộn" = -5 nhưng hệ thống điểm danh vẫn tự trừ -3).
// Nay điểm trừ tự động luôn được LẤY TRỰC TIẾP từ getConductGuide() (tức state.settings.conductGuide) —
// khớp theo nội dung dòng "Nghỉ học có phép / Nghỉ học không phép / Đi học muộn" (không phân biệt hoa
// thường/dấu), để khi GVCN sửa điểm ở bảng gợi ý thì điểm danh tự động cập nhật theo ngay, không lệch nữa.
// Chỉ khi bảng gợi ý không có dòng nào khớp mới dùng về giá trị mặc định dưới đây làm phương án dự phòng.
const ATTENDANCE_CONDUCT_FALLBACK={excused:{points:-2,label:'Nghỉ học có phép'},absent:{points:-10,label:'Nghỉ học không phép'},late:{points:-3,label:'Đi học muộn'}};
function normalizeConductLabel(s){return String(s||'').toLowerCase().replace(/đ/g,'d').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();}
function getAttendanceConductRule(status){
 const fallback=ATTENDANCE_CONDUCT_FALLBACK[status];
 if(!fallback)return null;
 const guide=(typeof getConductGuide==='function')?getConductGuide():null;
 const rows=(guide&&Array.isArray(guide.deduct))?guide.deduct:[];
 const match=rows.find(r=>{
   const l=normalizeConductLabel(r.label);
   if(status==='late')return l.includes('muon');
   if(status==='absent')return l.includes('khong phep');
   if(status==='excused')return l.includes('phep')&&!l.includes('khong phep');
   return false;
 });
 if(match&&Number.isFinite(Number(match.points)))return {points:Number(match.points),label:match.label||fallback.label};
 return fallback;
}
function syncAttendanceConduct(date,session,studentId,status){
 if(!isClassSessionScheduled(date,session))return; // buổi không có lịch học -> không tạo điểm trừ tự động
 const key=attendanceRecordKey(date,session,studentId),rule=getAttendanceConductRule(status);
 state.conduct=Array.isArray(state.conduct)?state.conduct:[];
 const index=state.conduct.findIndex(x=>x?.source==='attendance_auto'&&x.attendanceKey===key);
 if(!rule){if(index>=0)state.conduct.splice(index,1);return;}
 const record={date,studentId,type:'Điểm trừ',content:`${rule.label} · ${attSessionLabel(session)} ngày ${fmtDate(date)} (tự động từ điểm danh)`,points:rule.points,by:'Hệ thống điểm danh',status:'approved',source:'attendance_auto',attendanceKey:key,updatedAt:new Date().toISOString()};
 if(index>=0)state.conduct[index]={...state.conduct[index],...record};else state.conduct.push({id:crypto.randomUUID(),...record});
}
function renderAttendance(){
 const date=document.getElementById('attDate').value||today(),session=currentAttSession(),filter=document.getElementById('attStatusFilter').value||'',a=visibleStudents();
 const saveBtn=document.getElementById('attSaveBtn'),lockBtn=document.getElementById('attLockBtn'),tableWrap=document.getElementById('attendanceTableWrap'),noScheduleNotice=document.getElementById('attNoScheduleNotice'),lockNotice=document.getElementById('attLockNotice');
 if(!isClassSessionScheduled(date,session)){
   if(noScheduleNotice){noScheduleNotice.classList.remove('hidden');noScheduleNotice.textContent=`📭 Lớp không có lịch học buổi ${attSessionLabel(session).toLowerCase()} ngày ${fmtDate(date)} (theo lịch học tuần đã cấu hình ở Cài đặt). Không thể điểm danh cho buổi này.`;}
   if(tableWrap)tableWrap.classList.add('hidden');
   if(saveBtn){saveBtn.disabled=true;saveBtn.style.opacity='0.55';}
   if(lockBtn){lockBtn.disabled=true;lockBtn.style.opacity='0.55';}
   if(lockNotice){lockNotice.classList.add('hidden');lockNotice.textContent='';}
   return;
 }
 if(noScheduleNotice)noScheduleNotice.classList.add('hidden');
 if(tableWrap)tableWrap.classList.remove('hidden');
 if(lockBtn){lockBtn.disabled=false;lockBtn.style.opacity='1';}
 const locked=isAttendanceLocked(date,session);
 const rows=a.map((s,i)=>{const key=attendanceRecordKey(date,session,s.id),r=state.attendance[key]||{status:attendanceStatusFor(s.id,date,session),note:''};return {s,i,r}}).filter(x=>!filter||x.r.status===filter);
 document.getElementById('attendanceBody').innerHTML=rows.length?rows.map(x=>`<tr><td>${x.i+1}</td><td>${esc(x.s.code)}</td><td><b>${esc(x.s.name)}</b></td><td>${x.s.group}</td><td><select data-att="${x.s.id}" class="attSel" onchange="saveAttendance(true)" ${locked?'disabled':''}><option value="present" ${x.r.status==='present'?'selected':''}>Đúng giờ</option><option value="late" ${x.r.status==='late'?'selected':''}>Đi muộn</option><option value="excused" ${x.r.status==='excused'?'selected':''}>Nghỉ có phép</option><option value="absent" ${x.r.status==='absent'?'selected':''}>Nghỉ không phép</option></select></td><td><input data-note="${x.s.id}" value="${esc(x.r.note||'')}" placeholder="Ghi chú" ${locked?'disabled':''} style="padding:7px;border:1px solid var(--border);border-radius:8px"></td></tr>`).join(''):'<tr><td colspan="6" class="empty">Không có dữ liệu phù hợp.</td></tr>';
 if(saveBtn){saveBtn.disabled=locked;saveBtn.style.opacity=locked?'0.55':'1'}
 if(lockBtn)lockBtn.textContent=locked?'🔓 Mở khóa điểm danh':'🔒 Khóa điểm danh';
 if(lockNotice){
   if(locked){const info=state.attendanceLocks[attLockKey(date,session)]||{};lockNotice.classList.remove('hidden');lockNotice.textContent=`🔒 Điểm danh ${attSessionLabel(session).toLowerCase()} ngày ${fmtDate(date)} đã được GVCN khóa${info.by?' bởi '+info.by:''}${info.at?' lúc '+new Date(info.at).toLocaleString('vi-VN'):''}. Không thể chỉnh sửa.`;}
   else{lockNotice.classList.add('hidden');lockNotice.textContent='';}
 }
}
async function saveAttendance(silent=false){
 if(!roleCanEdit()){alert('🔒 Tài khoản học sinh chỉ được xem chuyên cần; chỉ GVCN hoặc cán bộ lớp được điểm danh.');return}
 const date=document.getElementById('attDate').value||today(), session=currentAttSession();
 if(!isClassSessionScheduled(date,session)){alert('📭 Lớp không có lịch học buổi này theo lịch tuần đã cấu hình, không thể lưu điểm danh.');return}
 if(isAttendanceLocked(date,session)){alert('🔒 Điểm danh buổi này đã được GVCN khóa, không thể chỉnh sửa.');return}
 const rows=[...document.querySelectorAll('.attSel')];
 if(!rows.length){alert('⚠️ Không có học sinh nào đang hiển thị để lưu. Hãy bỏ bộ lọc hoặc kiểm tra danh sách lớp.');return}
 state.attendance=state.attendance&&typeof state.attendance==='object'?state.attendance:{};
 rows.forEach(sel=>{const id=sel.dataset.att,note=(document.querySelector(`[data-note="${id}"]`)?.value||'').trim(),status=sel.value,key=attendanceRecordKey(date,session,id);
   /* Có mặt là trạng thái mặc định: chỉ lưu ngoại lệ hoặc ghi chú, và xoá ngoại lệ khi trả về Có mặt. */
   if(status==='present'&&!note)delete state.attendance[key];
   else state.attendance[key]={date,session,id,studentId:id,status,note,by:currentUser?.username||currentUser?.name||'Hệ thống',savedAt:new Date().toISOString()};
   syncAttendanceConduct(date,session,id,status);
 });
 log(`Lưu điểm danh ${attSessionLabel(session).toLowerCase()} ngày ${fmtDate(date)} (${rows.length} học sinh)`);saveData();
 const saved=await pushCloud();renderAll();
 if(saved&&!silent)alert(`✅ Đã lưu và đồng bộ điểm danh ${attSessionLabel(session).toLowerCase()} ngày ${fmtDate(date)} (${rows.length} học sinh).`);
 else alert('⚠️ Điểm danh đã được lưu tạm trên thiết bị nhưng CHƯA đồng bộ lên Supabase. Hãy kiểm tra mạng/quyền ghi rồi bấm Lưu điểm danh lại; không đóng trang trước khi đồng bộ thành công.');
}
async function toggleAttendanceLock(){
 if(!isAdmin()){alert('🔒 Chỉ GVCN được khóa/mở khóa điểm danh.');return}
 const date=document.getElementById('attDate').value||today(), session=currentAttSession();
 state.attendanceLocks=state.attendanceLocks&&typeof state.attendanceLocks==='object'?state.attendanceLocks:{};
 const key=attLockKey(date,session);
 if(state.attendanceLocks[key]){
   if(!confirm(`Mở khóa điểm danh ${attSessionLabel(session).toLowerCase()} ngày ${fmtDate(date)} để cho phép chỉnh sửa lại?`))return;
   delete state.attendanceLocks[key];
   log(`Mở khóa điểm danh ${attSessionLabel(session).toLowerCase()} ngày ${fmtDate(date)}`);
 }else{
   if(!confirm(`Khóa điểm danh ${attSessionLabel(session).toLowerCase()} ngày ${fmtDate(date)}? Sau khi khóa sẽ không thể chỉnh sửa cho tới khi GVCN mở khóa lại.`))return;
   state.attendanceLocks[key]={locked:true,by:currentUser?.name||currentUser?.username||'GVCN',at:new Date().toISOString()};
   log(`Khóa điểm danh ${attSessionLabel(session).toLowerCase()} ngày ${fmtDate(date)}`);
 }
 saveData();await pushCloud();renderAttendance();
}
function scoreObj(id,term){return state.scores[term+'_'+id]||{}}
function avgScore(id,term=document.getElementById('scoreTerm')?.value||'HKI'){const s=scoreObj(id,term), vals=['tx1','tx2','tx3','mid','final'].map(k=>s[k]).filter(v=>v!==''&&v!==null&&v!==undefined).map(Number).filter(x=>Number.isFinite(x)&&x>=0&&x<=10);return vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:null}
function renderLearning(){
 const term=document.getElementById('scoreTerm').value,q=(document.getElementById('scoreSearch').value||'').toLowerCase();const a=visibleStudents().filter(s=>`${s.code} ${s.name}`.toLowerCase().includes(q));
 document.getElementById('learningBody').innerHTML=a.length?a.map((s,i)=>{const v=scoreObj(s.id,term);return `<tr><td>${i+1}</td><td>${esc(s.code)}</td><td><b>${esc(s.name)}</b></td>${['tx1','tx2','tx3','mid','final'].map(k=>`<td><input class="scoreInp" data-sid="${s.id}" data-key="${k}" type="number" min="0" max="10" step=".1" value="${v[k]??''}" ${canEditLearning()?'':'disabled'} style="width:65px;padding:7px;border:1px solid var(--border);border-radius:7px"></td>`).join('')}<td><b>${avgScore(s.id,term)?.toFixed(2)??'—'}</b></td></tr>`}).join(''):'<tr><td colspan="9" class="empty">Chưa có học sinh.</td></tr>';
}
async function saveLearning(){
 const term=document.getElementById('scoreTerm').value;document.querySelectorAll('.scoreInp').forEach(inp=>{const key=term+'_'+inp.dataset.sid;state.scores[key]=state.scores[key]||{};state.scores[key][inp.dataset.key]=inp.value===''?'':Number(inp.value)});saveData();await pushCloud();log(`Cập nhật điểm học tập ${term}`);alert('Đã lưu điểm.');renderDashboard();
}
