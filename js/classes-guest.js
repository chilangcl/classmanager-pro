/* ClassManager Pro — Sidebar Init, Multi-Year Class Management & Public Guest View */

(function(){
  function applyHidden(hidden){
    if(typeof window.setSidebarHidden==='function') window.setSidebarHidden(!!hidden);
  }
  window.addEventListener('DOMContentLoaded',function(){
    // Không bao giờ tự mở menu khi tải trang.
    applyHidden(true);
    const btn=document.querySelector('.menu-toggle');
    if(btn){
      btn.type='button';
      btn.addEventListener('click',function(e){
        e.preventDefault();
        e.stopPropagation();
        if(typeof window.toggleSidebar==='function') window.toggleSidebar();
      },true);
    }
  });
  window.addEventListener('resize',function(){
    // Giữ nguyên trạng thái đóng/mở hiện tại, không tự bật menu khi đổi kích thước.
    const s=document.getElementById('sidebar');
    if(s && s.classList.contains('menu-hidden')) applyHidden(true);
  });
})();

(function(){
 const $=id=>document.getElementById(id);
 const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]));
 const BAD='background:#fef2f2;border:1px solid #fecaca;color:#991b1b;';
 let mcYears=[],mcEditYearId=null,mcEditClassId=null,mcTab='years',mcProfiles=null;
 function note(id,msg,bad){const e=$(id);if(!e)return;e.className='notice';e.style.cssText='display:block;margin-top:12px;'+(bad?BAD:'');e.textContent=msg}
 function needAdmin(){if(typeof isSystemAdmin==='function'&&isSystemAdmin())return true;alert('Chỉ Admin hệ thống mới được thực hiện thao tác này.');return false}
 const normYear=s=>{const m=String(s||'').trim().match(/^(\d{4})\s*[-–\/]\s*(\d{4})$/);return m&&Number(m[2])===Number(m[1])+1?m[1]+'-'+m[2]:null};
 function friendlyErr(e){
  const m=String(e?.message||e||'');
  if(/Could not find the function|does not exist|PGRST202/i.test(m))return 'Chưa cài hàm xóa trên Supabase. Hãy chạy file supabase_xoa_lop_nam_hoc.sql trong SQL Editor rồi thử lại.';
  if(/row-level security|permission denied/i.test(m))return 'Supabase từ chối quyền ghi (RLS). Hãy kiểm tra chính sách của Admin trên bảng liên quan.';
  return m;
 }
 const classesOf=yid=>availableClasses.filter(c=>c.academic_years?.id===yid);
 async function loadYears(){
  try{
   const {data,error}=await sb.from('academic_years').select('id,name,is_locked').order('name',{ascending:false});
   if(error)throw error;mcYears=data||[];
  }catch(e){
   console.warn('Không tải được academic_years, dùng dữ liệu từ danh sách lớp:',e);
   const m=new Map();availableClasses.forEach(c=>{const y=c.academic_years;if(y?.id&&!m.has(y.id))m.set(y.id,{id:y.id,name:y.name,is_locked:!!y.is_locked})});
   mcYears=[...m.values()].sort((a,b)=>String(b.name).localeCompare(String(a.name)));
  }
 }
 /* Đồng bộ thông tin lớp/năm học vào dữ liệu sổ (class_state.data.settings) để tên hiển thị luôn khớp */
 async function syncSettings(cls,patch){
  try{
   const {data,error}=await sb.from('class_state').select('data,version').eq('class_id',cls.state_key).maybeSingle();
   if(error||!data)return false;
   const d=data.data||{};d.settings={...(d.settings||{}),...patch};
   const {data:u,error:e2}=await sb.from('class_state').update({data:d,updated_by:currentUser.id,updated_at:new Date().toISOString(),version:(Number(data.version)||0)+1}).eq('class_id',cls.state_key).eq('version',data.version).select('version');
   return !e2&&!!u&&u.length>0;
  }catch(e){console.warn(e);return false}
 }
 /* Nếu đang mở đúng lớp bị sửa thì nạp lại để không lệch phiên bản dữ liệu */
 async function reloadIfCurrent(ids){
  if(!currentClass||!ids.includes(currentClass.id))return;
  const fresh=availableClasses.find(c=>c.id===currentClass.id);
  if(fresh){currentClass=fresh;currentStateKey=fresh.state_key}
  try{await refreshCloud(true)}catch(e){console.warn(e)}
  try{setUserUi()}catch(e){}
 }
 async function uniqueStateKey(base){
  let key=base,n=1;
  while(true){
   const a=await sb.from('classes').select('id').eq('state_key',key).maybeSingle();
   const b=await sb.from('class_state').select('class_id').eq('class_id',key).maybeSingle();
   if(!a.data&&!b.data)return key;
   n++;key=base+'-'+n;if(n>50)return base+'-'+Date.now().toString(36);
  }
 }

 /* ================= TAB ================= */
 window.mySetManageTab=function(tab){
  mcTab=(tab==='classes'||tab==='promote')?tab:'years';
  $('mcPaneYears')?.classList.toggle('hidden',mcTab!=='years');
  $('mcPaneClasses')?.classList.toggle('hidden',mcTab!=='classes');
  $('mcPanePromote')?.classList.toggle('hidden',mcTab!=='promote');
  $('mcTabYears')?.classList.toggle('active',mcTab==='years');
  $('mcTabClasses')?.classList.toggle('active',mcTab==='classes');
  $('mcTabPromote')?.classList.toggle('active',mcTab==='promote');
  if(mcTab==='promote') try{renderPromoteSelectors();myPromoteRefreshPreview()}catch(e){console.warn(e)}
  try{hubNavSync()}catch(e){}
 };
 window.adminHubGo=function(tab){showPage('classes');mySetManageTab(tab)};

 /* ================= RENDER ================= */
 function renderYears(){
  const body=$('myYearBody');if(!body)return;
  body.innerHTML=mcYears.length?mcYears.map(y=>{
   const n=classesOf(y.id).length;
   return `<tr><td><strong>Năm học ${esc(y.name)}</strong></td><td>${n} lớp</td><td>${y.is_locked?'🔒 Đã khóa':'🟢 Đang hoạt động'}</td><td><div class="actions" style="margin:0"><button type="button" class="btn small secondary" onclick="myYearEdit('${esc(y.id)}')">✏️ Sửa</button><button type="button" class="btn small warning" onclick="myYearToggleLock('${esc(y.id)}')">${y.is_locked?'🔓 Mở khóa':'🔒 Khóa'}</button><button type="button" class="btn small danger" onclick="myDeleteAcademicYear('${esc(y.id)}')">🗑️ Xóa</button></div></td></tr>`}).join(''):'<tr><td colspan="4"><div class="empty">Chưa có năm học nào. Hãy tạo năm học ở form phía trên.</div></td></tr>';
 }
 function renderClassForm(){
  const sel=$('myClassYear');
  if(sel){
   const prev=sel.value;
   const editing=mcEditClassId?availableClasses.find(c=>c.id===mcEditClassId):null;
   const opts=mcYears.filter(y=>!y.is_locked||(editing&&editing.academic_years?.id===y.id));
   sel.innerHTML=opts.length?opts.map(y=>`<option value="${esc(y.id)}">${esc(y.name)}${y.is_locked?' (đã khóa)':''}</option>`).join(''):'<option value="">— Chưa có năm học đang hoạt động —</option>';
   if(prev&&opts.some(y=>y.id===prev))sel.value=prev;
  }
  const f=$('myClassFilterYear');
  if(f){
   const prev=f.value;
   f.innerHTML='<option value="">Tất cả năm học</option>'+mcYears.map(y=>`<option value="${esc(y.id)}">${esc(y.name)}</option>`).join('');
   if(prev&&mcYears.some(y=>y.id===prev))f.value=prev;
  }
 }
 function renderClasses(){
  const body=$('myClassBody');if(!body)return;
  const fy=$('myClassFilterYear')?.value||'';
  const list=availableClasses.filter(c=>!fy||c.academic_years?.id===fy);
  body.innerHTML=list.length?list.map(x=>{
   const cur=currentClass&&currentClass.id===x.id;
   const status=x.is_archived?'🔒 Lớp đã khóa':x.is_locked?'🔒 Năm học đã khóa':'🟢 Đang hoạt động';
   return `<tr${cur?' style="background:#eff6ff"':''}><td><strong>${esc(x.class_name)}</strong>${cur?' <span class="mini">· đang mở</span>':''}</td><td>${esc(x.year)}</td><td>${esc(x.grade||'')}</td><td>${esc(x.group_count||4)}</td><td>${status}</td><td><div class="actions" style="margin:0"><button type="button" class="btn small" onclick="adminEnterClass('${esc(x.id)}')">🚪 Vào lớp</button><button type="button" class="btn small secondary" onclick="myClassEdit('${esc(x.id)}')">✏️ Sửa</button><button type="button" class="btn small warning" onclick="myClassToggleLock('${esc(x.id)}')">${x.is_archived?'🔓 Mở khóa':'🔒 Khóa'}</button><button type="button" class="btn small danger" onclick="myDeleteClass('${esc(x.id)}')">🗑️ Xóa</button></div></td></tr>`}).join(''):'<tr><td colspan="6"><div class="empty">Chưa có lớp nào'+(fy?' trong năm học này':'')+'.</div></td></tr>';
 }
 window.myRefreshClasses=async function(){
  if(!currentUser||!isSystemAdmin())return;
  try{await loadAvailableClasses(currentUser.id)}catch(e){note('myClassStatus','❌ Không tải được danh sách lớp: '+friendlyErr(e),true);return}
  await loadYears();
  renderYears();renderClassForm();renderClasses();
  if(mcTab==='promote'){renderPromoteSelectors();await myPromoteRefreshPreview()}
  mySetManageTab(mcTab);
 };

 /* ================= LÊN LỚP / CHUYỂN NĂM HỌC MỚI (1 CHẠM) ================= */
 function suggestPromotedClass(cls){
  const oldName=String(cls.class_name||'').trim();
  const oldGrade=Number(cls.grade)||Number((oldName.match(/^(10|11|12)/)||[])[1])||0;
  if(oldGrade===10){
   const nextName=/^10/.test(oldName)?oldName.replace(/^10/,'11'):oldName;
   return {checked:true,newName:nextName,newGrade:11,note:'Tự động lên khối 10 → 11'};
  }
  if(oldGrade===11){
   const nextName=/^11/.test(oldName)?oldName.replace(/^11/,'12'):oldName;
   return {checked:true,newName:nextName,newGrade:12,note:'Tự động lên khối 11 → 12'};
  }
  if(oldGrade===12){
   return {checked:false,newName:oldName,newGrade:12,note:'Khối 12 (đã tốt nghiệp — mặc định bỏ chọn)'};
  }
  return {checked:true,newName:oldName,newGrade:oldGrade||10,note:'Giữ nguyên tên lớp (có thể sửa)'};
 }
 function renderPromoteSelectors(){
  const fromSel=$('promoFromYear'),toSel=$('promoToYear');
  if(!fromSel||!toSel)return;
  const prevFrom=fromSel.value,prevTo=toSel.value;
  const opts=mcYears.map(y=>`<option value="${esc(y.id)}">${esc(y.name)}${y.is_locked?' (đã khóa)':''}</option>`).join('');
  fromSel.innerHTML=opts||'<option value="">— Chưa có năm học —</option>';
  const activeOpts=mcYears.filter(y=>!y.is_locked).map(y=>`<option value="${esc(y.id)}">${esc(y.name)}</option>`).join('');
  toSel.innerHTML=activeOpts||'<option value="">— Chưa có năm học mới đang mở —</option>';
  if(prevFrom&&mcYears.some(y=>y.id===prevFrom))fromSel.value=prevFrom;
  else if(mcYears.length>=2)fromSel.value=mcYears[1].id;
  else if(mcYears.length===1)fromSel.value=mcYears[0].id;
  if(prevTo&&mcYears.some(y=>y.id===prevTo&&!y.is_locked))toSel.value=prevTo;
  else{
   const diff=mcYears.find(y=>!y.is_locked&&y.id!==fromSel.value);
   if(diff)toSel.value=diff.id;
  }
 }
 window.myPromoteRefreshPreview=async function(){
  const body=$('promoPreviewBody');if(!body)return;
  const fromId=$('promoFromYear')?.value||'',toId=$('promoToYear')?.value||'';
  if(!fromId||!toId){
   body.innerHTML='<tr><td colspan="6"><div class="empty">Hãy tạo ít nhất 2 năm học (năm học cũ và năm học mới) ở tab "🗓️ Năm học" trước khi lên lớp.</div></td></tr>';
   return;
  }
  if(fromId===toId){
   body.innerHTML='<tr><td colspan="6"><div class="empty">⚠️ Năm học cũ và năm học mới đang trùng nhau. Hãy chọn 2 năm học khác nhau.</div></td></tr>';
   return;
  }
  const srcClasses=classesOf(fromId);
  if(!srcClasses.length){
   body.innerHTML='<tr><td colspan="6"><div class="empty">Năm học nguồn chưa có lớp nào để lên lớp.</div></td></tr>';
   return;
  }
  const dstNames=new Set(classesOf(toId).map(c=>String(c.class_name||'').trim().toLowerCase()));
  body.innerHTML='<tr><td colspan="6"><div class="empty">⏳ Đang tải danh sách lớp & sĩ số...</div></td></tr>';
  const countMap=new Map();
  try{
   const keys=srcClasses.map(c=>c.state_key).filter(Boolean);
   if(keys.length){
    const {data:states}=await sb.from('class_state').select('class_id,data').in('class_id',keys);
    (states||[]).forEach(r=>{
     const n=Array.isArray(r.data?.students)?r.data.students.length:0;
     countMap.set(r.class_id,n);
    });
   }
  }catch(e){console.warn(e)}
  body.innerHTML=srcClasses.map(c=>{
   const sug=suggestPromotedClass(c);
   const exists=dstNames.has(sug.newName.trim().toLowerCase());
   const checked=sug.checked&&!exists;
   const cnt=countMap.has(c.state_key)?countMap.get(c.state_key):'—';
   const noteTxt=exists?`⚠️ Lớp "${sug.newName}" đã có ở năm học đích`:sug.note;
   return `<tr data-promo-src="${esc(c.id)}">
    <td style="text-align:center"><input type="checkbox" class="promo-chk" ${checked?'checked':''}></td>
    <td><strong>${esc(c.class_name)}</strong><div class="mini">Khối ${esc(c.grade||'—')} · ${esc(c.group_count||4)} tổ</div></td>
    <td><input type="text" class="promo-new-name" value="${esc(sug.newName)}" style="min-width:110px"></td>
    <td><select class="promo-new-grade"><option value="10" ${sug.newGrade===10?'selected':''}>10</option><option value="11" ${sug.newGrade===11?'selected':''}>11</option><option value="12" ${sug.newGrade===12?'selected':''}>12</option></select></td>
    <td><b>${cnt}</b> HS</td>
    <td><span class="mini">${esc(noteTxt)}</span></td>
   </tr>`;
  }).join('');
 };
 window.myRunPromoteClasses=async function(){
  if(!needAdmin())return;
  const fromId=$('promoFromYear')?.value||'',toId=$('promoToYear')?.value||'';
  if(!fromId||!toId||fromId===toId){note('promoStatus','❌ Vui lòng chọn Năm học cũ và Năm học mới khác nhau.',true);return}
  const toYear=mcYears.find(y=>y.id===toId);
  if(!toYear||toYear.is_locked){note('promoStatus','❌ Năm học đích không tồn tại hoặc đang bị khóa.',true);return}
  const keepGvcn=!!$('promoKeepGvcn')?.checked;
  const lockOld=!!$('promoLockOld')?.checked;
  const rows=[...document.querySelectorAll('#promoPreviewBody tr[data-promo-src]')];
  const tasks=[];
  for(const tr of rows){
   const chk=tr.querySelector('.promo-chk');
   if(!chk||!chk.checked)continue;
   const srcId=tr.dataset.promoSrc;
   const src=availableClasses.find(c=>c.id===srcId);
   const newName=(tr.querySelector('.promo-new-name')?.value||'').trim();
   const newGrade=Number(tr.querySelector('.promo-new-grade')?.value)||11;
   if(!src||!newName)continue;
   tasks.push({src,newName,newGrade});
  }
  if(!tasks.length){note('promoStatus','⚠️ Vui lòng tích chọn ít nhất 1 lớp cần lên lớp.',true);return}
  if(!confirm(`LÊN LỚP HÀNG LOẠT SANG NĂM HỌC ${toYear.name}\n\nSố lớp được chọn: ${tasks.length}\n${tasks.map(t=>'• '+t.src.class_name+' → '+t.newName).join('\n')}\n\nDanh sách học sinh và Mã HS sẽ được giữ nguyên; điểm danh & rèn luyện sẽ làm mới cho năm học mới.\nTiếp tục?`))return;
  const btn=$('promoRunBtn');if(btn){btn.disabled=true;btn.textContent='⏳ Đang lên lớp...'}
  note('promoStatus','⏳ Đang nhân bản lớp và danh sách học sinh sang năm học '+toYear.name+'...');
  const dstNames=new Set(classesOf(toId).map(c=>String(c.class_name||'').trim().toLowerCase()));
  const done=[],skipped=[],failed=[];
  try{
   for(const t of tasks){
    if(dstNames.has(t.newName.toLowerCase())){skipped.push(`${t.newName} (đã tồn tại)`);continue}
    try{
     const {data:oldStateRow}=await sb.from('class_state').select('data').eq('class_id',t.src.state_key).maybeSingle();
     const oldData=oldStateRow?.data||{};
     const cleanStudents=(Array.isArray(oldData.students)?oldData.students:[]).map(s=>({
      id:s.id||crypto.randomUUID(),
      code:String(s.code||'').trim().toUpperCase(),
      name:String(s.name||'').trim(),
      group:String(s.group||'1').trim()||'1'
     }));
     let gvcnRoles=[];
     if(keepGvcn){
      const {data:rList}=await sb.from('class_user_roles').select('user_id,role,scope').eq('class_id',t.src.id).eq('role','gvcn');
      gvcnRoles=rList||[];
     }
     const stateKey=await uniqueStateKey(t.newName+'-'+toYear.name);
     const homeroomId=(keepGvcn&&gvcnRoles[0]?.user_id)||t.src.homeroom_teacher_id||currentUser.id;
     const cr=await sb.from('classes').insert({
      academic_year_id:toId,
      class_name:t.newName,
      grade:t.newGrade,
      group_count:t.src.group_count||4,
      state_key:stateKey,
      is_archived:false,
      homeroom_teacher_id:homeroomId
     }).select('id').single();
     if(cr.error)throw cr.error;
     const newClassId=cr.data.id;
     await sb.from('class_user_roles').upsert({user_id:currentUser.id,class_id:newClassId,role:'admin',scope:'Toàn lớp'},{onConflict:'user_id,class_id'});
     for(const gr of gvcnRoles){
      await sb.from('class_user_roles').upsert({user_id:gr.user_id,class_id:newClassId,role:'gvcn',scope:gr.scope||'Toàn lớp'},{onConflict:'user_id,class_id'});
     }
     const newSettings={
      ...(oldData.settings||{}),
      teacher:keepGvcn?(oldData.settings?.teacher||''):'',
      className:t.newName,
      year:toYear.name,
      groups:t.src.group_count||4,
      weekSchedule:{}
     };
     const cs=await sb.from('class_state').insert({
      class_id:stateKey,
      data:{
       settings:newSettings,
       students:cleanStudents,
       attendance:{},
       attendanceLocks:{},
       scores:{},
       conduct:[],
       activity:[],
       auditLog:[],
       notifications:[]
      },
      updated_by:currentUser.id,
      version:1
     });
     if(cs.error)throw cs.error;
     if(lockOld){
      await sb.from('classes').update({is_archived:true,archived_at:new Date().toISOString()}).eq('id',t.src.id);
     }
     dstNames.add(t.newName.toLowerCase());
     done.push(`${t.src.class_name} → ${t.newName} (${cleanStudents.length} HS)`);
    }catch(e){
     console.error('Lỗi lên lớp',t.src.class_name,e);
     failed.push(`${t.src.class_name}: ${friendlyErr(e)}`);
    }
   }
   await myRefreshClasses();
   const parts=[];
   if(done.length)parts.push(`✅ Đã lên lớp thành công ${done.length} lớp: ${done.join(', ')}.`);
   if(skipped.length)parts.push(`⏭️ Bỏ qua ${skipped.length} lớp: ${skipped.join(', ')}.`);
   if(failed.length)parts.push(`❌ Lỗi ${failed.length} lớp: ${failed.join(' | ')}.`);
   note('promoStatus',parts.join(' '),failed.length>0&&!done.length);
  }finally{
   if(btn){btn.disabled=false;btn.textContent='🚀 Lên lớp hàng loạt ngay'}
  }
 };
 window.myClassFilterChange=renderClasses;

 /* ================= NĂM HỌC: TẠO / SỬA / KHÓA / XÓA ================= */
 function resetYearForm(){
  mcEditYearId=null;
  const i=$('myYearName');if(i)i.value='';
  const t=$('myYearFormTitle');if(t)t.textContent='➕ Tạo năm học mới';
  const s=$('myYearSaveBtn');if(s)s.textContent='➕ Tạo năm học';
  $('myYearCancelBtn')?.classList.add('hidden');
 }
 window.myYearCancelEdit=function(){resetYearForm();const e=$('myYearStatus');if(e)e.style.display='none'};
 window.myYearEdit=function(id){
  const y=mcYears.find(v=>v.id===id);if(!y)return;
  mcEditYearId=id;
  $('myYearName').value=y.name;
  $('myYearFormTitle').textContent='✏️ Sửa năm học '+y.name;
  $('myYearSaveBtn').textContent='💾 Lưu thay đổi';
  $('myYearCancelBtn')?.classList.remove('hidden');
  $('myYearName').focus();
 };
 window.myYearSave=async function(){
  if(!needAdmin())return;
  const raw=$('myYearName')?.value||'';
  const name=normYear(raw);
  if(!name){note('myYearStatus','❌ Năm học phải có dạng 2027-2028 (hai năm liên tiếp).',true);return}
  const dup=mcYears.find(y=>y.name===name&&y.id!==mcEditYearId);
  if(dup){note('myYearStatus','❌ Năm học '+name+' đã tồn tại.',true);return}
  try{
   if(!mcEditYearId){
    const r=await sb.from('academic_years').insert({name,is_locked:false}).select('id,name,is_locked').single();
    if(r.error)throw r.error;
    resetYearForm();await myRefreshClasses();
    note('myYearStatus','✅ Đã tạo năm học '+name+'. Bây giờ thầy có thể sang tab "Lớp" để tạo lớp cho năm học này.');
   }else{
    const y=mcYears.find(v=>v.id===mcEditYearId);
    if(y.name===name){resetYearForm();return}
    const r=await sb.from('academic_years').update({name}).eq('id',mcEditYearId);
    if(r.error)throw r.error;
    const cls=classesOf(mcEditYearId);let failed=0;
    for(const c of cls){if(!(await syncSettings(c,{year:name})))failed++}
    const ids=cls.map(c=>c.id);
    resetYearForm();await myRefreshClasses();await reloadIfCurrent(ids);
    note('myYearStatus','✅ Đã đổi tên năm học thành '+name+'.'+(failed?' ('+failed+' lớp chưa đồng bộ được tên năm học trong sổ, sẽ cập nhật ở lần lưu sau.)':''));
   }
  }catch(e){console.error(e);note('myYearStatus','❌ Không lưu được năm học: '+friendlyErr(e),true)}
 };
 window.myYearToggleLock=async function(id){
  if(!needAdmin())return;
  const y=mcYears.find(v=>v.id===id);if(!y)return;
  const lock=!y.is_locked;
  if(!confirm(lock?`Khóa năm học ${y.name}? Tất cả lớp trong năm học này chỉ còn dùng để tra cứu (dữ liệu vẫn được giữ).`:`Mở khóa năm học ${y.name}?`))return;
  try{
   const r=await sb.from('academic_years').update({is_locked:lock,locked_at:lock?new Date().toISOString():null}).eq('id',id);
   if(r.error)throw r.error;
   await myRefreshClasses();
   note('myYearStatus',(lock?'🔒 Đã khóa':'🔓 Đã mở khóa')+' năm học '+y.name+'.');
  }catch(e){note('myYearStatus','❌ Không đổi được trạng thái: '+friendlyErr(e),true)}
 };

 /* ================= LỚP: TẠO / SỬA / KHÓA / XÓA ================= */
 function resetClassForm(){
  mcEditClassId=null;
  const n=$('myClassName');if(n)n.value='';
  const g=$('myGrade');if(g)g.value='12';
  const c=$('myGroupCount');if(c)c.value='4';
  const t=$('myClassFormTitle');if(t)t.textContent='➕ Tạo lớp mới';
  const s=$('myClassSaveBtn');if(s)s.textContent='➕ Tạo lớp';
  $('myClassCancelBtn')?.classList.add('hidden');
  renderClassForm();
 }
 window.myClassCancelEdit=function(){resetClassForm();const e=$('myClassStatus');if(e)e.style.display='none'};
 window.myClassEdit=function(id){
  const x=availableClasses.find(v=>v.id===id);if(!x)return;
  mcEditClassId=id;renderClassForm();
  $('myClassName').value=x.class_name;
  $('myClassYear').value=x.academic_years?.id||'';
  $('myGrade').value=String(x.grade||12);
  $('myGroupCount').value=String(x.group_count||4);
  $('myClassFormTitle').textContent='✏️ Sửa lớp '+x.class_name+' – '+x.year;
  $('myClassSaveBtn').textContent='💾 Lưu thay đổi';
  $('myClassCancelBtn')?.classList.remove('hidden');
  mySetManageTab('classes');
  $('myClassName').scrollIntoView({behavior:'smooth',block:'center'});
 };
 window.myClassSave=async function(){
  if(!needAdmin())return;
  const name=($('myClassName')?.value||'').trim();
  const yid=$('myClassYear')?.value||'';
  const grade=Number($('myGrade')?.value)||null;
  const groups=Number($('myGroupCount')?.value||4);
  const y=mcYears.find(v=>v.id===yid);
  if(!y){note('myClassStatus','❌ Hãy chọn năm học (nếu chưa có, tạo ở tab "Năm học").',true);return}
  if(!name){note('myClassStatus','❌ Vui lòng nhập tên lớp.',true);return}
  const dup=availableClasses.find(c=>c.academic_years?.id===yid&&String(c.class_name).trim().toLowerCase()===name.toLowerCase()&&c.id!==mcEditClassId);
  if(dup){note('myClassStatus','❌ Lớp '+name+' đã có trong năm học '+y.name+'.',true);return}
  try{
   if(!mcEditClassId){
    const stateKey=await uniqueStateKey(name+'-'+y.name);
    const cr=await sb.from('classes').insert({academic_year_id:yid,class_name:name,grade,group_count:groups,state_key:stateKey,is_archived:false,homeroom_teacher_id:currentUser.id}).select('id').single();
    if(cr.error)throw cr.error;
    const ru=await sb.from('class_user_roles').upsert({user_id:currentUser.id,class_id:cr.data.id,role:'admin',scope:'Toàn lớp'},{onConflict:'user_id,class_id'});
    if(ru.error)console.warn(ru.error);
    const cs=await sb.from('class_state').insert({class_id:stateKey,data:{settings:{teacher:isSystemAdmin()?'':(currentUser?.name||''),className:name,year:y.name,groups},students:[],attendance:{},scores:{},conduct:[],activity:[]},updated_by:currentUser.id,version:1});
    if(cs.error)console.warn(cs.error);
    resetClassForm();await myRefreshClasses();
    note('myClassStatus','✅ Đã tạo lớp '+name+' – '+y.name+'. Bấm "🚪 Vào lớp" để bắt đầu làm việc với lớp.');
   }else{
    const x=availableClasses.find(c=>c.id===mcEditClassId);if(!x)return;
    const r=await sb.from('classes').update({class_name:name,grade,group_count:groups,academic_year_id:yid}).eq('id',mcEditClassId);
    if(r.error)throw r.error;
    const ok=await syncSettings(x,{className:name,year:y.name,groups});
    const editedId=mcEditClassId;
    resetClassForm();await myRefreshClasses();await reloadIfCurrent([editedId]);
    note('myClassStatus','✅ Đã cập nhật lớp '+name+' – '+y.name+'.'+(ok?'':' (Chưa đồng bộ được thông tin vào sổ, sẽ cập nhật ở lần lưu sau.)'));
   }
  }catch(e){console.error(e);note('myClassStatus','❌ Không lưu được lớp: '+friendlyErr(e),true)}
 };
 window.myClassToggleLock=async function(id){
  if(!needAdmin())return;
  const x=availableClasses.find(v=>v.id===id);if(!x)return;
  const lock=!x.is_archived;
  if(!confirm(lock?`Khóa lớp ${x.class_name} – ${x.year}? Dữ liệu vẫn được giữ lại.`:`Mở khóa lớp ${x.class_name} – ${x.year}?`))return;
  try{
   const r=await sb.from('classes').update({is_archived:lock,archived_at:lock?new Date().toISOString():null}).eq('id',id);
   if(r.error)throw r.error;
   await myRefreshClasses();
   note('myClassStatus',(lock?'🔒 Đã khóa lớp ':'🔓 Đã mở khóa lớp ')+x.class_name+'.'+(!lock&&x.is_locked?' Lưu ý: năm học đang khóa, hãy mở khóa năm học ở tab "Năm học".':''));
  }catch(e){note('myClassStatus','❌ Không đổi được trạng thái: '+friendlyErr(e),true)}
 };
 window.adminEnterClass=async function(id){
  const x=availableClasses.find(v=>v.id===id);if(!x)return;
  if((x.is_archived||x.is_locked)&&!confirm('Lớp này đã khóa. Vào chế độ chỉ xem?'))return;
  await enterSelectedClass(id);
 };

 /* ================= XÓA (gọi hàm SQL admin_delete_*) ================= */
 async function afterDelete(deletedClassIds){
  if(currentClass&&deletedClassIds.includes(currentClass.id)){
   try{localStorage.removeItem('bibi_current_class_db_id');localStorage.removeItem('bibi_current_class_key')}catch(e){}
   goAdminHub();
  }
  await myRefreshClasses();
  if(adminHubMode&&$('page-adminhome')?.classList.contains('active'))adminHubRender();
 }
 async function offerDeleteOrphanUsers(userIds){
  try{
   if(!userIds.length)return 0;
   const {data:still}=await sb.from('class_user_roles').select('user_id').in('user_id',userIds);
   const keep=new Set((still||[]).map(r=>r.user_id));
   const orphanIds=userIds.filter(id=>!keep.has(id)&&id!==currentUser.id);
   if(!orphanIds.length)return 0;
   const {data:profs}=await sb.from('profiles').select('id,username,name,role').in('id',orphanIds);
   const list=(profs||[]).filter(u=>u.role!=='admin');
   if(!list.length)return 0;
   if(!confirm(`Có ${list.length} tài khoản không còn thuộc lớp nào sau khi xóa:\n\n${list.map(u=>'• '+(u.username||'')+' ('+(u.name||'')+')').join('\n')}\n\nXóa luôn các tài khoản này khỏi hệ thống? (Bấm Hủy để giữ lại)`))return 0;
   let ok=0;
   for(const u of list){try{await callManageUser({action:'delete',user_id:u.id,class_id:null});ok++}catch(e){console.warn('Không xóa được tài khoản',u.username,e)}}
   return ok;
  }catch(e){console.warn(e);return 0}
 }
 window.myDeleteClass=async function(classId){
  if(!needAdmin())return;
  const x=availableClasses.find(v=>v.id===classId);
  if(!x){note('myClassStatus','Không tìm thấy lớp cần xóa.',true);return}
  if(!confirm(`XÓA VĨNH VIỄN lớp ${x.class_name} – năm học ${x.year}?\n\nToàn bộ dữ liệu của lớp (học sinh, điểm danh, rèn luyện, thi đua, thông báo…) sẽ bị xóa khỏi Supabase và KHÔNG thể khôi phục.\nHãy sao lưu trước nếu cần.`))return;
  const typed=prompt(`Để xác nhận, gõ đúng tên lớp: ${x.class_name}`);
  if(typed===null)return;
  if(typed.trim().toLowerCase()!==String(x.class_name).trim().toLowerCase()){note('myClassStatus','❌ Tên lớp nhập không khớp. Đã hủy xóa.',true);return}
  note('myClassStatus','⏳ Đang xóa lớp...');
  try{
   const {data:roles}=await sb.from('class_user_roles').select('user_id').eq('class_id',x.id);
   const userIds=[...new Set((roles||[]).map(r=>r.user_id).filter(Boolean))];
   const {error}=await sb.rpc('admin_delete_class',{p_class_id:x.id});
   if(error)throw error;
   try{localStorage.removeItem(DATA_PREFIX+x.state_key)}catch(e){}
   const removed=await offerDeleteOrphanUsers(userIds);
   await afterDelete([x.id]);
   note('myClassStatus',`✅ Đã xóa lớp ${x.class_name} – ${x.year}.`+(removed?` Đã xóa thêm ${removed} tài khoản không còn lớp.`:''));
  }catch(e){console.error(e);note('myClassStatus','❌ Không xóa được lớp: '+friendlyErr(e),true)}
 };
 window.myDeleteAcademicYear=async function(yearId){
  if(!needAdmin())return;
  const y=mcYears.find(v=>v.id===yearId);
  if(!y){note('myYearStatus','Không tìm thấy năm học cần xóa.',true);return}
  const classes=classesOf(yearId);
  const desc=classes.length?`Sẽ xóa ${classes.length} lớp: ${classes.map(c=>c.class_name).join(', ')} cùng toàn bộ dữ liệu của các lớp này.`:'Năm học này chưa có lớp nào.';
  if(!confirm(`XÓA VĨNH VIỄN năm học ${y.name}?\n\n${desc}\nKhông thể khôi phục. Hãy sao lưu trước nếu cần.`))return;
  if(classes.length){
   const typed=prompt(`Để xác nhận, gõ đúng năm học: ${y.name}`);
   if(typed===null)return;
   if(typed.trim()!==String(y.name).trim()){note('myYearStatus','❌ Năm học nhập không khớp. Đã hủy xóa.',true);return}
  }
  note('myYearStatus','⏳ Đang xóa năm học...');
  try{
   const ids=classes.map(c=>c.id);
   let userIds=[];
   if(ids.length){const {data:roles}=await sb.from('class_user_roles').select('user_id').in('class_id',ids);userIds=[...new Set((roles||[]).map(r=>r.user_id).filter(Boolean))]}
   const {error}=await sb.rpc('admin_delete_academic_year',{p_year_id:yearId});
   if(error)throw error;
   classes.forEach(c=>{try{localStorage.removeItem(DATA_PREFIX+c.state_key)}catch(e){}});
   const removed=await offerDeleteOrphanUsers(userIds);
   await afterDelete(ids);
   note('myYearStatus',`✅ Đã xóa năm học ${y.name}`+(classes.length?` (${classes.length} lớp).`:'.')+(removed?` Đã xóa thêm ${removed} tài khoản không còn lớp.`:''));
  }catch(e){console.error(e);note('myYearStatus','❌ Không xóa được năm học: '+friendlyErr(e),true)}
 };

 /* ================= TRANG CHỦ ADMIN ================= */
 window.adminHubOpenClassChooser=async function(){
  try{await loadAvailableClasses(currentUser.id)}catch(e){alert('Không tải được danh sách lớp: '+e.message);return}
  if(!availableClasses.length){alert('Chưa có lớp nào. Hãy tạo năm học và lớp trước.');adminHubGo(mcYears.length?'classes':'years');return}
  showClassChooser();
 };
 window.adminHubRender=async function(){
  if(!currentUser)return;
  const set=(id,v)=>{const e=$(id);if(e)e.textContent=v};
  set('ahName',currentUser.name||currentUser.username||'Quản trị viên');
  const d=new Date();set('ahDate',d.toLocaleDateString('vi-VN',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric'}));
  try{await loadAvailableClasses(currentUser.id)}catch(e){console.warn(e)}
  await loadYears();
  set('ahYears',mcYears.length);
  set('ahClasses',availableClasses.length);
  set('ahActive',availableClasses.filter(c=>!c.is_archived&&!c.is_locked).length);
  try{
   const {data,error}=await sb.from('profiles').select('id,role');if(error)throw error;
   const gv=(data||[]).filter(p=>p.role==='gvcn').length,cs=(data||[]).filter(p=>p.role!=='admin'&&p.role!=='gvcn').length;
   set('ahUsers',(data||[]).length);set('ahUsersSub',`${gv} GVCN · ${cs} cán bộ lớp`);
  }catch(e){set('ahUsers','–');set('ahUsersSub','Không tải được')}
  const box=$('ahRecent');
  if(box){
   const list=availableClasses.slice(0,8);
   box.innerHTML=list.length?list.map(x=>`<div class="multi-year-item"><div><strong>${esc(x.class_name)}</strong> – ${esc(x.year)}<div style="color:#64748b;font-size:12px">Khối ${esc(x.grade||'')} · ${esc(x.group_count||4)} tổ · ${(x.is_archived||x.is_locked)?'🔒 Đã khóa':'🟢 Đang hoạt động'}</div></div><button type="button" class="btn small" onclick="adminEnterClass('${esc(x.id)}')">🚪 Vào lớp</button></div>`).join(''):'<div class="empty">Chưa có lớp nào. Hãy tạo năm học rồi tạo lớp.</div>';
  }
 };

 /* Hiện lời mời bật Face ID cả trên trang chủ Admin */
 window.addEventListener('load',()=>{
  const _bio=window.cmBioRefreshOffer;
  if(typeof _bio!=='function')return;
  window.cmBioRefreshOffer=async function(u){
   await _bio(u);
   const a=$('cmBioOffer'),b=$('ahBioOffer');
   if(a&&b){b.style.display=a.style.display;b.innerHTML=a.innerHTML}
  };
 });
})();

(function(){
  let guestClasses=[];

  function guestEsc(v){
    return String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]));
  }

  const GUEST_ACADEMIC_START='2026-09-07';
  const GUEST_ACADEMIC_END='2027-06-30';
  function guestParse(v){
    if(v==null)return {};
    if(typeof v==='string'){try{return JSON.parse(v)}catch(e){return {}}}
    return v;
  }
  function guestUnwrapData(data){
    let d=guestParse(data);
    if(Array.isArray(d))d=d[0]||{};
    if(d?.data && typeof d.data==='string')d={...d,data:guestParse(d.data)};
    if(d?.data && typeof d.data==='object' && (d.data.students||d.data.attendance||d.data.conduct||d.data.settings))d=d.data;
    if(d?.class_state?.data)d=guestParse(d.class_state.data);
    if(d?.result && typeof d.result==='object')d=guestUnwrapData(d.result);
    return d||{};
  }
  function guestStartOfWeek(dateStr){
    const d=new Date((dateStr||'')+'T00:00:00');
    const start=new Date(GUEST_ACADEMIC_START+'T00:00:00');
    const end=new Date(GUEST_ACADEMIC_END+'T23:59:59');
    if(Number.isNaN(d.getTime())||d<start||d>end)return '';
    const diff=Math.floor((d-start)/86400000);
    start.setDate(start.getDate()+Math.floor(diff/7)*7);
    return isoDate(start);
  }
  function guestWeekNumber(dateStr){
    const wk=guestStartOfWeek(dateStr);if(!wk)return null;
    return Math.floor((new Date(wk+'T00:00:00')-new Date(GUEST_ACADEMIC_START+'T00:00:00'))/86400000/7)+1;
  }

  function guestPeriodKey(dateStr, period){
    const d=new Date((dateStr||'')+'T00:00:00');
    if(Number.isNaN(d.getTime())) return '';
    if(period==='week') return guestStartOfWeek(dateStr);
    if(period==='month') return dateStr.slice(0,7);
    if(period==='hki'){
      const m=d.getMonth()+1;
      return m>=8 ? 'HKI' : (m<=1 ? 'HKI_PREV' : '');
    }
    if(period==='hkii'){
      const m=d.getMonth()+1;
      return (m>=2 && m<=7) ? 'HKII' : '';
    }
    if(period==='year') return 'YEAR';
    return '';
  }

  // Hạnh kiểm:
  // - Mỗi tuần bắt đầu từ 100 điểm.
  // - Cộng/trừ toàn bộ điểm rèn luyện đã duyệt trong tuần.
  // - Xếp loại: >=96 Tốt; >=90 Khá; >=85 Đạt; <85 Chưa đạt.
  // - Tháng/HK/Cả năm: lấy trung bình các tuần có dữ liệu trong giai đoạn.
  function guestConductResult(students, conduct, period, rulesSource, detail=''){
    const approved=(Array.isArray(conduct)?conduct:[]).filter(x=>x?.status==='approved' && x?.studentId && x?.date);
    const byStudent={};
    const todayKey=today();
    const currentWeek=guestStartOfWeek(todayKey), currentMonth=todayKey.slice(0,7);
    const weeks=[];
    for(let n=1;n<=43;n++){
      const s=new Date(GUEST_ACADEMIC_START+'T00:00:00');s.setDate(s.getDate()+(n-1)*7);
      if(s>new Date(GUEST_ACADEMIC_END+'T00:00:00'))break;
      weeks.push({number:n,start:isoDate(s)});
    }
    const guestRules=(()=>{const r=rulesSource?.conductRules||{};return{base:Number.isFinite(Number(r.base))?Number(r.base):100,good:Number.isFinite(Number(r.good))?Number(r.good):96,fair:Number.isFinite(Number(r.fair))?Number(r.fair):90,pass:Number.isFinite(Number(r.pass))?Number(r.pass):85}})();const weekScore=(sid,w)=>{const e=new Date(w+'T00:00:00');e.setDate(e.getDate()+6);const es=isoDate(e);return guestRules.base+approved.filter(x=>x.studentId===sid&&x.date>=w&&x.date<=es).reduce((a,x)=>a+Number(x.points||0),0)};
    const weekGrade=(sid,w)=>{const sc=weekScore(sid,w);return sc>=guestRules.good?'Tốt':sc>=guestRules.fair?'Khá':sc>=guestRules.pass?'Đạt':'Chưa đạt'};
    // Tháng/HK/Năm: xét theo XẾP LOẠI của từng kỳ con (không cộng dồn điểm), cùng công thức aggregateConductGrade dùng chung toàn hệ thống.
    const monthScore=(sid,ym)=>{const mw=weeks.filter(w=>w.start.slice(0,7)===ym);const ss=mw.map(w=>weekScore(sid,w.start));return ss.length?ss.reduce((a,b)=>a+b,0)/ss.length:guestRules.base};
    const monthGrade=(sid,ym)=>{const mw=weeks.filter(w=>w.start.slice(0,7)===ym);const gg=mw.map(w=>weekGrade(sid,w.start));return gg.length?aggregateConductGrade(gg):'Chưa đạt'};
    const semScore=(sid,sem)=>{const ms=sem==='hki'?['2026-09','2026-10','2026-11','2026-12','2027-01']:['2027-02','2027-03','2027-04','2027-05','2027-06'];const ss=ms.map(m=>monthScore(sid,m));return ss.reduce((a,b)=>a+b,0)/ss.length};
    const semGrade=(sid,sem)=>{const ms=sem==='hki'?['2026-09','2026-10','2026-11','2026-12','2027-01']:['2027-02','2027-03','2027-04','2027-05','2027-06'];const gg=ms.map(m=>monthGrade(sid,m));return aggregateConductGrade(gg)};
    students.forEach(st=>{
      let score=guestRules.base, grade='Chưa đạt';
      if(period==='week'){const target=detail?weeks.find(w=>String(w.number)===String(detail))?.start:currentWeek;score=target?weekScore(st.id,target):guestRules.base;grade=target?weekGrade(st.id,target):'Chưa đạt';}
      else if(period==='month'){score=monthScore(st.id,detail||currentMonth);grade=monthGrade(st.id,detail||currentMonth);}
      else if(period==='hki'){score=semScore(st.id,'hki');grade=semGrade(st.id,'hki');}
      else if(period==='hkii'){score=semScore(st.id,'hkii');grade=semGrade(st.id,'hkii');}
      else {score=(semScore(st.id,'hki')+semScore(st.id,'hkii'))/2;grade=aggregateConductGrade([semGrade(st.id,'hki'),semGrade(st.id,'hkii')]);}
      byStudent[st.id]={score,grade};
    });
    return byStudent;
  }

  function guestClassSummary(d){
    const students=Array.isArray(d.students)?d.students:[];
    const attendance=d.attendance&&typeof d.attendance==='object'?d.attendance:{};
    const conduct=Array.isArray(d.conduct)?d.conduct:[];
    const todayKey=today();
    const monthKey=todayKey.slice(0,7);
    const todayRows=Object.values(attendance).filter(x=>x?.date===todayKey);
    const monthRows=Object.values(attendance).filter(x=>String(x?.date||'').slice(0,7)===monthKey);
    const approved=conduct.filter(x=>x?.status==='approved');
    const totalPoints=approved.reduce((a,x)=>a+Number(x.points||0),0);

    const counts={
      today_present:todayRows.filter(x=>x.status==='present').length,
      today_late:todayRows.filter(x=>x.status==='late').length,
      today_excused:todayRows.filter(x=>x.status==='excused').length,
      today_absent:todayRows.filter(x=>x.status==='absent').length,
      month_present:monthRows.filter(x=>x.status==='present').length,
      month_late:monthRows.filter(x=>x.status==='late').length,
      month_excused:monthRows.filter(x=>x.status==='excused').length,
      month_absent:monthRows.filter(x=>x.status==='absent').length
    };

    return {students,attendance,conduct,counts,totalPoints};
  }


  async function openGuestMode(){
    document.getElementById('loginScreen')?.classList.add('hidden');
    document.getElementById('app')?.classList.add('hidden');
    document.getElementById('guestScreen')?.classList.remove('hidden');
    document.getElementById('guestScreen')?.classList.add('guest-await');
    document.getElementById('guestClassChooser')?.classList.remove('show');
    const box=document.getElementById('guestContent');
    box.innerHTML='<div class="guest-loading">⏳ Đang tải danh sách lớp công khai...</div>';

    try{
      const {data,error}=await sb.rpc('get_guest_class_catalog');
      if(error)throw error;
      guestClasses=Array.isArray(data)?data:(data?.classes||[]);

      if(!guestClasses.length){
        document.getElementById('guestScreen')?.classList.remove('guest-await');
        box.innerHTML='<div class="guest-card"><div class="empty">Chưa có lớp được công khai. GVCN cần bật chế độ Guest trong Supabase.</div></div>';
        return;
      }

      const ys=[...new Set(guestClasses.map(x=>x.year).filter(Boolean))].sort().reverse();
      const y=document.getElementById('guestYearSelect');
      const c=document.getElementById('guestClassSelect');

      y.innerHTML=ys.map(v=>`<option value="${guestEsc(v)}">${guestEsc(v)}</option>`).join('');

      function fill(){
        const list=guestClasses.filter(x=>x.year===y.value);
        c.innerHTML=list.map(x=>`<option value="${guestEsc(x.state_key)}">${guestEsc(x.class_name)} · Khối ${guestEsc(x.grade||'')}</option>`).join('');
      }

      y.onchange=fill;
      fill();

      // Yêu cầu chọn Năm học + Lớp trước khi hiển thị nội dung
      const gy=document.getElementById('guestGateYear');
      const gc=document.getElementById('guestGateClass');
      gy.innerHTML=y.innerHTML;
      function gateFill(){
        const list=guestClasses.filter(x=>x.year===gy.value);
        gc.innerHTML=list.map(x=>`<option value="${guestEsc(x.state_key)}">${guestEsc(x.class_name)} · Khối ${guestEsc(x.grade||'')}</option>`).join('');
      }
      gy.onchange=gateFill;
      gateFill();
      box.innerHTML='<div class="guest-loading">⏳ Vui lòng chọn năm học và lớp để xem...</div>';
      document.getElementById('guestClassChooser')?.classList.add('show');
    }catch(e){
      console.error(e);
      document.getElementById('guestScreen')?.classList.remove('guest-await');
      document.getElementById('guestClassChooser')?.classList.remove('show');
      box.innerHTML=`<div class="guest-card"><div class="notice danger">❌ Không tải được dữ liệu công khai: ${guestEsc(e.message||e)}</div></div>`;
    }
  }

  async function guestGateConfirm(){
    const gy=document.getElementById('guestGateYear');
    const gc=document.getElementById('guestGateClass');
    if(!gy?.value||!gc?.value){alert('Vui lòng chọn Năm học và Lớp cần xem.');return;}
    const y=document.getElementById('guestYearSelect');
    const c=document.getElementById('guestClassSelect');
    y.value=gy.value;
    if(typeof y.onchange==='function')y.onchange();
    c.value=gc.value;
    document.getElementById('guestClassChooser')?.classList.remove('show');
    document.getElementById('guestScreen')?.classList.remove('guest-await');
    await loadGuestDashboard();
  }

  function guestGateCancel(){
    document.getElementById('guestClassChooser')?.classList.remove('show');
    closeGuestMode();
  }

  function closeGuestMode(){
    document.getElementById('guestClassChooser')?.classList.remove('show');
    document.getElementById('guestScreen')?.classList.add('hidden');
    document.getElementById('loginScreen')?.classList.remove('hidden');
  }

function guestGradeFromScore(score,r){return score>=r.good?'Tốt':score>=r.fair?'Khá':score>=r.pass?'Đạt':'Chưa đạt'}
  


async function loadGuestDashboard(){
    const key=document.getElementById('guestClassSelect')?.value;
    const box=document.getElementById('guestContent');
    if(!key)return;

    box.innerHTML='<div class="guest-loading">⏳ Đang cập nhật dữ liệu...</div>';

    try{
      const {data,error}=await sb.rpc('get_guest_class_dashboard',{p_state_key:key});
      if(error)throw error;

      // RPC có thể trả jsonb trực tiếp, chuỗi JSON, mảng 1 dòng hoặc bọc trong data/class_state.data.
      // Chuẩn hóa tất cả các dạng để Guest không bị hiển thị 0 khi dữ liệu thực tế đã có.
      const d=guestUnwrapData(data);
      const settings=d.settings||{};
      const students=Array.isArray(d.students)?d.students:[];
      const attendance=d.attendance||{};
      const conduct=Array.isArray(d.conduct)?d.conduct:[];
      const activity=Array.isArray(d.activity)?d.activity:[];
      let notifications=(
        Array.isArray(d?.notifications)?d.notifications:
        Array.isArray(d?.data?.notifications)?d.data.notifications:
        Array.isArray(d?.class_state?.data?.notifications)?d.class_state.data.notifications:
        Array.isArray(d?.classState?.notifications)?d.classState.notifications:
        Array.isArray(d?.class_state?.notifications)?d.class_state.notifications:
        []
      );

      // Fallback: some older RPC versions do not expose notifications.
      // Try reading the public class_state row if its RLS policy allows Guest access.
      if(!notifications.length){
        try{
          // class_state của hệ thống hiện tại dùng class_id để lưu state key.
          let publicStateResult=await sb.from('class_state').select('data').eq('class_id',key).maybeSingle();

          // Nếu class_id là UUID ở môi trường khác, thử đổi state_key -> class id.
          if(publicStateResult.error || !publicStateResult.data){
            const clsMeta=guestClasses.find(x=>x.state_key===key);
            if(clsMeta?.id){
              publicStateResult=await sb.from('class_state').select('data').eq('class_id',clsMeta.id).maybeSingle();
            }
          }

          if(publicStateResult.error) throw publicStateResult.error;

          const rawPublic=publicStateResult.data?.data;
          const publicData=typeof rawPublic==='string'
            ? (JSON.parse(rawPublic||'{}')||{})
            : (rawPublic||{});

          if(Array.isArray(publicData.notifications)){
            notifications=publicData.notifications;
          }
        }catch(publicErr){
          console.warn('Guest không đọc được thông báo từ class_state:',publicErr);
        }
      }

      const guestNoticeBox=document.getElementById('guestNotifications');
      if(guestNoticeBox){
        const visibleNotices=notifications.slice().sort((a,b)=>{
          const ta=Date.parse(a.createdAt||a.created_at||a.time||a.date||'')||0;
          const tb=Date.parse(b.createdAt||b.created_at||b.time||b.date||'')||0;
          return tb-ta;
        }).slice(0,10);
        guestNoticeBox.style.display='block';
        guestNoticeBox.innerHTML=`<div class="guest-notification-head"><h3>🔔 Thông báo của lớp</h3><span class="badge b-blue">${visibleNotices.length} thông báo</span></div><div class="guest-notification-list">${visibleNotices.length?visibleNotices.map(n=>`<div class="guest-notification-item"><b>${guestEsc(n.text||n.title||n.content||n.message||n.body||'')}</b><div class="guest-notification-meta">${guestEsc(n.by||n.author||'GVCN')}${n.time||n.createdAt||n.created_at?' · '+guestEsc(n.time||n.createdAt||n.created_at):''}</div></div>`).join(''):'<div class="guest-notification-empty">Hiện chưa có thông báo mới.</div>'}</div>`;
      }
      if(!students.length && !Object.keys(attendance).length && !conduct.length && !Object.keys(d.settings||{}).length){
        throw new Error('RPC get_guest_class_dashboard đã trả về dữ liệu rỗng hoặc sai cấu trúc. Hãy kiểm tra hàm RPC/Quyền Guest trong Supabase.');
      }
      const sum=guestClassSummary(d);

      const meta=guestClasses.find(x=>x.state_key===key)||{};
      const cls={
        class_name:settings.className||meta.class_name||'Lớp',
        teacher:settings.teacher||meta.teacher||'',
        year:settings.year||meta.year||''
      };

      const att=sum.counts;
      // Đồng bộ quy tắc xếp hạnh kiểm từ Cài đặt của lớp cho toàn bộ giao diện Guest.
      const guestRules=(()=>{const r=settings?.conductRules||{};return {
        base:Number.isFinite(Number(r.base))?Number(r.base):100,
        good:Number.isFinite(Number(r.good))?Number(r.good):96,
        fair:Number.isFinite(Number(r.fair))?Number(r.fair):90,
        pass:Number.isFinite(Number(r.pass))?Number(r.pass):85
      };})();
      const hWeek=guestConductResult(students,conduct,'week',settings);
      const hMonth=guestConductResult(students,conduct,'month',settings);
      const hHki=guestConductResult(students,conduct,'hki',settings);
      const hHkii=guestConductResult(students,conduct,'hkii',settings);
      const hYear=guestConductResult(students,conduct,'year',settings);

      function distribution(map){
        const out={'Tốt':0,'Khá':0,'Đạt':0,'Chưa đạt':0};
        Object.values(map).forEach(x=>out[x.grade]=(out[x.grade]||0)+1);
        return out;
      }

      const wd=distribution(hWeek), md=distribution(hMonth), hd=distribution(hYear);

      const approvedConduct=conduct
        .filter(x=>x?.status==='approved' && x?.studentId);
      const studentById=Object.fromEntries(students.map(s=>[s.id,s]));
      const positiveTypes=new Set(['Điểm cộng','Thành tích','Hoạt động','Khen thưởng']);
      const negativeTypes=new Set(['Điểm trừ','Vi phạm','Nhắc nhở']);
      function uniqueHonorRecords(records){
        const seen=new Set();
        return records
          .slice()
          .sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')))
          .filter(x=>{
            const s=studentById[x.studentId];
            const key=`${x.studentId||''}|${x.date||''}|${x.type||''}|${x.content||''}|${Number(x.points||0)}`;
            if(!s?.name || seen.has(key)) return false;
            seen.add(key);
            return true;
          });
      }
      // Chỉ hiển thị 5 lượt khen thưởng và 5 lượt phê bình GẦN NHẤT (uniqueHonorRecords
      // đã sắp xếp mới nhất trước) để tránh danh sách quá dài, khó xem trên trang Vinh danh.
      const HONOR_DISPLAY_LIMIT=5;
      const praisedRecords=uniqueHonorRecords(approvedConduct.filter(x=>Number(x.points||0)>0 || positiveTypes.has(x.type))).slice(0,HONOR_DISPLAY_LIMIT);
      const criticizedRecords=uniqueHonorRecords(approvedConduct.filter(x=>Number(x.points||0)<0 || negativeTypes.has(x.type))).slice(0,HONOR_DISPLAY_LIMIT);
      function honorItem(x){
        const s=studentById[x.studentId]||{};
        const pts=Number(x.points||0);
        const reason=(x.content||x.type||'').trim() || 'Không có nội dung ghi nhận';
        return `<div class="guest-honor-item"><div><div class="guest-honor-student">${guestEsc(s.name||'')}</div><div class="guest-honor-date">${guestEsc(x.date||'')}</div></div><div class="guest-honor-detail">${guestEsc(reason)}<br><span class="guest-honor-points">${pts>0?'Cộng':'Trừ'} ${Math.abs(pts).toFixed(1)} điểm</span></div></div>`;
      }
      const recent=approvedConduct
        .slice()
        .sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')))
        .slice(0,10);

      box.innerHTML=`
      <div class="page-head">
        <div>
          <h2>${guestEsc(cls.class_name)}</h2>
          <div class="guest-muted">GVCN: ${guestEsc(cls.teacher||'Chưa phân công')} · Năm học ${guestEsc(cls.year)}</div>
        </div>
        <div class="badge b-green">🟢 Dữ liệu trực tuyến</div>
      </div>

      ${attendanceTodayPanelMarkup(attendanceTodaySummary(students,attendance,today(),settings),guestEsc)}

      <div class="grid two">
        <div class="guest-card"><h3>📅 Nền nếp & chuyên cần</h3><div class="kpi-list">
          <div class="kpi-row"><span>Hôm nay có mặt</span><b>${att.today_present}</b></div><div class="kpi-row"><span>Đi muộn hôm nay</span><b>${att.today_late}</b></div><div class="kpi-row"><span>Nghỉ có phép hôm nay</span><b>${att.today_excused}</b></div><div class="kpi-row"><span>Nghỉ không phép hôm nay</span><b>${att.today_absent}</b></div><div class="kpi-row"><span>Có mặt trong tháng</span><b>${att.month_present}</b></div><div class="kpi-row"><span>Đi muộn trong tháng</span><b>${att.month_late}</b></div>
        </div></div>
        <div class="guest-card"><h3>🏆 Hạnh kiểm</h3><div class="kpi-list">
          <div class="kpi-row"><span>Tuần này</span><b>Tốt ${wd['Tốt']} · Khá ${wd['Khá']} · Đạt ${wd['Đạt']} · Chưa đạt ${wd['Chưa đạt']}</b></div><div class="kpi-row"><span>Tháng này</span><b>Tốt ${md['Tốt']} · Khá ${md['Khá']} · Đạt ${md['Đạt']} · Chưa đạt ${md['Chưa đạt']}</b></div><div class="kpi-row"><span>Cả năm</span><b>Tốt ${hd['Tốt']} · Khá ${hd['Khá']} · Đạt ${hd['Đạt']} · Chưa đạt ${hd['Chưa đạt']}</b></div>
        </div></div>
      </div>

      <div class="guest-card"><h3>🏆 Hạnh kiểm theo giai đoạn</h3><div class="table-wrap"><table class="guest-table"><thead><tr><th>Giai đoạn</th><th>Tốt</th><th>Khá</th><th>Đạt</th><th>Chưa đạt</th></tr></thead><tbody>
      <tr><td>Tuần này</td><td>${wd['Tốt']}</td><td>${wd['Khá']}</td><td>${wd['Đạt']}</td><td>${wd['Chưa đạt']}</td></tr><tr><td>Tháng này</td><td>${md['Tốt']}</td><td>${md['Khá']}</td><td>${md['Đạt']}</td><td>${md['Chưa đạt']}</td></tr><tr><td>Học kỳ I</td><td>${distribution(hHki)['Tốt']}</td><td>${distribution(hHki)['Khá']}</td><td>${distribution(hHki)['Đạt']}</td><td>${distribution(hHki)['Chưa đạt']}</td></tr><tr><td>Học kỳ II</td><td>${distribution(hHkii)['Tốt']}</td><td>${distribution(hHkii)['Khá']}</td><td>${distribution(hHkii)['Đạt']}</td><td>${distribution(hHkii)['Chưa đạt']}</td></tr><tr><td>Cả năm</td><td>${hd['Tốt']}</td><td>${hd['Khá']}</td><td>${hd['Đạt']}</td><td>${hd['Chưa đạt']}</td></tr>
      </tbody></table></div></div>

      <div class="guest-card guest-student-conduct">
        <h3>🏆 Thi đua — Hạnh kiểm theo học sinh</h3>
        <div class="guest-period-tabs" id="guestPeriodTabs">
          <div class="guest-period-menu"><button class="btn active" type="button" data-period="week" onclick="guestTogglePeriodMenu('week')">Tuần</button><div class="guest-period-submenu hidden" id="guestSub-week"></div></div>
          <div class="guest-period-menu"><button class="btn secondary" type="button" data-period="month" onclick="guestTogglePeriodMenu('month')">Tháng</button><div class="guest-period-submenu hidden" id="guestSub-month"></div></div>
          <div class="guest-period-menu"><button class="btn secondary" type="button" data-period="term" onclick="guestTogglePeriodMenu('term')">Học kì</button><div class="guest-period-submenu hidden" id="guestSub-term"></div></div>
        </div>
        <button id="guestStudentPickerToggle" class="btn guest-student-picker-toggle" type="button" onclick="guestToggleStudentPicker()">👤 Chọn học sinh cần xem</button>
        <div id="guestStudentPicker" class="guest-student-picker hidden" aria-live="polite"></div>
        <div id="guestCompetitionRanking" class="kpi-list"></div>
        <h3 style="margin-top:16px">👥 Tổng hợp theo tổ</h3><div id="guestGroupRanking" class="kpi-list"></div>
        <div class="notice ok" style="margin-top:16px">Mỗi học sinh bắt đầu <b>${guestRules.base}</b> điểm/tuần. <b>Tốt ≥ ${guestRules.good}</b>; <b>Khá ${guestRules.fair}–&lt;${guestRules.good}</b>; <b>Đạt ${guestRules.pass}–&lt;${guestRules.fair}</b>; <b>Chưa đạt &lt;${guestRules.pass}</b>.</div>
        <div id="guestConductSummary" class="kpi-list" style="margin-top:12px"></div>
      </div>

      <div class="guest-honor-card"><div class="guest-honor-head"><div><h3>🏅 Vinh danh</h3></div></div><div class="guest-honor-grid"><div class="guest-honor-panel good"><div class="guest-honor-title">🌟 Học sinh được khen thưởng (5 gần nhất)</div><div class="guest-honor-names">${praisedRecords.length?praisedRecords.map(honorItem).join(''):'<div class="empty">Chưa có học sinh được ghi nhận khen thưởng.</div>'}</div></div><div class="guest-honor-panel warn"><div class="guest-honor-title">⚠️ Học sinh bị phê bình (5 gần nhất)</div><div class="guest-honor-names">${criticizedRecords.length?criticizedRecords.map(honorItem).join(''):'<div class="empty">Chưa có học sinh bị phê bình.</div>'}</div></div></div></div>

      <div class="guest-card"><h3>⭐ Rèn luyện gần đây</h3>${recent.length?`<table class="guest-table"><thead><tr><th>Ngày</th><th>Loại</th><th>Điểm</th></tr></thead><tbody>${recent.map(x=>`<tr><td>${guestEsc(x.date||'')}</td><td>${guestEsc(x.type||'')}</td><td><b>${Number(x.points||0).toFixed(1)}</b></td></tr>`).join('')}</tbody></table>`:'<div class="empty">Chưa có ghi nhận rèn luyện được duyệt.</div>'}</div>
      <div class="guest-card"><h3>📊 Tổng hợp nền nếp tháng này</h3><table class="guest-table"><thead><tr><th>Trạng thái</th><th>Số lượt</th></tr></thead><tbody><tr><td>Có mặt</td><td>${att.month_present}</td></tr><tr><td>Đi muộn</td><td>${att.month_late}</td></tr><tr><td>Nghỉ có phép</td><td>${att.month_excused}</td></tr><tr><td>Nghỉ không phép</td><td>${att.month_absent}</td></tr></tbody></table></div>
      <div class="footer-note">Cập nhật: ${guestEsc(new Date().toLocaleString('vi-VN'))} · Đã tải ${students.length} học sinh, ${Object.keys(attendance).length} lượt điểm danh, ${conduct.length} bản ghi rèn luyện.</div>`;

      const sortedStudents=students.slice().sort((a,b)=>String(a.code||a.studentCode||a.id||'').localeCompare(String(b.code||b.studentCode||b.id||''),'en',{numeric:true}));
      let guestPeriod='week',guestDetail='',guestSelectedStudentId='';
      const guestMenus={
        week:Array.from({length:35},(_,i)=>({v:String(i+1),t:`Tuần ${i+1}`})),
        month:['2026-09','2026-10','2026-11','2026-12','2027-01','2027-02','2027-03','2027-04','2027-05','2027-06'].map(v=>({v,t:'Tháng '+v.slice(5)+'/'+v.slice(0,4)})),
        term:[{v:'hki',t:'Học kì 1'},{v:'hkii',t:'Học kì 2'},{v:'year',t:'Cả năm'}]
      };
      function guestMap(period,detail){return guestConductResult(students,conduct,period,settings,detail)}
      function renderGuestCompetition(){const map=guestMap(guestPeriod,guestDetail);const arr=sortedStudents.map(st=>({s:st,r:map[st.id]||{score:guestRules.base,grade:'Chưa đạt'}})); const rank=document.getElementById('guestCompetitionRanking'),selected=arr.find(x=>String(x.s.id)===String(guestSelectedStudentId));if(rank)rank.innerHTML=selected?`<div class="guest-selected-student"><h4>Thông tin hạnh kiểm: ${guestEsc(selected.s.name||'')}</h4><table class="guest-table"><thead><tr><th>Học sinh</th><th>Tổ</th><th>Điểm</th><th>Hạnh kiểm</th></tr></thead><tbody><tr><td><b>${guestEsc(selected.s.name||'')}</b></td><td>${guestEsc(selected.s.group||'—')}</td><td><b>${Number(selected.r.score).toFixed(1)}</b></td><td><span class="badge ${selected.r.grade==='Tốt'?'b-green':selected.r.grade==='Khá'?'b-blue':selected.r.grade==='Đạt'?'b-yellow':'b-red'}">${guestEsc(selected.r.grade||'')}</span></td></tr></tbody></table></div>`:'<div class="guest-student-picker-hint">Hãy bấm <b>“Chọn học sinh cần xem”</b> để xem hạnh kiểm của một học sinh.</div>'; const g={};arr.forEach(x=>{const k=x.s.group||'Chưa phân tổ';g[k]=g[k]||{n:0,total:0};g[k].n++;g[k].total+=Number(x.r.score)||0});const gr=document.getElementById('guestGroupRanking');if(gr)gr.innerHTML=Object.entries(g).sort((a,b)=>b[1].total/b[1].n-a[1].total/a[1].n).map((x,i)=>`<div class="kpi-row"><span><b>${i+1}. Tổ ${guestEsc(x[0])}</b> · ${x[1].n} HS</span><b>${(x[1].total/x[1].n).toFixed(1)} · ${guestEsc(guestGradeFromScore(x[1].total/x[1].n,guestRules))}</b></div>`).join('')||'<div class="empty">Chưa có dữ liệu.</div>';const d=distribution(map),cs=document.getElementById('guestConductSummary');if(cs)cs.innerHTML=`<div class="kpi-row"><span>Tốt</span><b>${d['Tốt']}</b></div><div class="kpi-row"><span>Khá</span><b>${d['Khá']}</b></div><div class="kpi-row"><span>Đạt</span><b>${d['Đạt']}</b></div><div class="kpi-row"><span>Chưa đạt</span><b>${d['Chưa đạt']}</b></div>`;document.querySelectorAll('#guestPeriodTabs [data-period]').forEach(btn=>btn.className='btn '+((btn.dataset.period===guestPeriod||(btn.dataset.period==='term'&&['hki','hkii','year'].includes(guestPeriod)))?'active':'secondary'));}
      window.guestTogglePeriodMenu=function(period){document.querySelectorAll('.guest-period-submenu').forEach(x=>x.classList.add('hidden'));const sub=document.getElementById('guestSub-'+period);if(!sub)return;sub.innerHTML=guestMenus[period].map(o=>`<button type="button" class="btn secondary" onclick="guestChooseConductPeriod('${period}','${o.v}')">${o.t}</button>`).join('');sub.classList.remove('hidden');};
      window.guestToggleStudentPicker=function(){const picker=document.getElementById('guestStudentPicker'),toggle=document.getElementById('guestStudentPickerToggle');if(!picker)return;const opening=picker.classList.contains('hidden');if(opening){picker.innerHTML=sortedStudents.length?`<div class="guest-student-picker-title">Chọn tên học sinh</div><div class="guest-student-picker-list">${sortedStudents.map(s=>`<button type="button" class="guest-student-choice" onclick="guestSelectConductStudent('${guestEsc(s.id)}')">${guestEsc(s.name||s.code||'Học sinh')} <span>Tổ ${guestEsc(s.group||'—')}</span></button>`).join('')}</div>`:'<div class="empty">Chưa có học sinh.</div>';picker.classList.remove('hidden');if(toggle)toggle.textContent='✕ Đóng danh sách học sinh';}else{picker.classList.add('hidden');if(toggle)toggle.textContent='👤 Chọn học sinh cần xem';}};
      window.guestSelectConductStudent=function(id){guestSelectedStudentId=id;const picker=document.getElementById('guestStudentPicker'),toggle=document.getElementById('guestStudentPickerToggle'),student=sortedStudents.find(s=>String(s.id)===String(id));if(picker)picker.classList.add('hidden');if(toggle)toggle.textContent=`👤 Đang xem: ${student?.name||'Học sinh'} · Chọn lại`;renderGuestCompetition();document.getElementById('guestCompetitionRanking')?.scrollIntoView({behavior:'smooth',block:'nearest'});};
      window.guestChooseConductPeriod=function(period,detail){if(period==='term'){guestPeriod=detail;guestDetail='';}else{guestPeriod=period;guestDetail=detail;}document.querySelectorAll('.guest-period-submenu').forEach(x=>x.classList.add('hidden'));renderGuestCompetition();}; renderGuestCompetition();
    }catch(e){
      console.error(e);
      box.innerHTML=`<div class="guest-card"><div class="notice danger">❌ Không tải được dữ liệu: ${guestEsc(e.message||e)}</div></div>`;
    }
  }

  window.openGuestMode=openGuestMode;
  window.closeGuestMode=closeGuestMode;
  window.guestGateConfirm=guestGateConfirm;
  window.guestGateCancel=guestGateCancel;
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){const g=document.getElementById('guestScreen');if(g&&!g.classList.contains('hidden')&&g.classList.contains('guest-await'))guestGateCancel();}});
  window.loadGuestDashboard=loadGuestDashboard;
})();
