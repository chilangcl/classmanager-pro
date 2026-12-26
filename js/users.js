/* ClassManager Pro — User Accounts & Homeroom Teacher Scoped RBAC Management */

async function getManagedClassIdsForCurrentUser(){
  if(!currentUser) return [];
  if(isSystemAdmin()) return (availableClasses||[]).map(c=>c.id).filter(Boolean);
  const {data,error}=await sb.from('class_user_roles').select('class_id,role').eq('user_id',currentUser.id);
  if(error) throw error;
  return [...new Set((data||[]).filter(r=>r.class_id && (!r.role || r.role==='gvcn' || r.role==='admin')).map(r=>r.class_id))];
}
async function verifyGvcnCanManageTarget(userId,classId){
  if(isSystemAdmin()) return true;
  if(!isGVCN()) throw new Error('Chỉ GVCN hoặc Admin mới được quản lý tài khoản.');
  if(!classId) throw new Error('Không xác định được lớp của tài khoản cần thao tác.');
  const managedIds=await getManagedClassIdsForCurrentUser();
  window.cmManagedClassIds=managedIds;
  if(!managedIds.includes(classId)) throw new Error('Bạn không phải GVCN của lớp này nên không được phép thao tác.');
  if(currentClass?.id && classId!==currentClass.id) throw new Error(`Bạn chỉ được quản lý tài khoản học sinh thuộc lớp ${currentClass.class_name} đang chủ nhiệm.`);
  await assertClassAccess(classId);
  const {data:targetRole,error:trErr}=await sb.from('class_user_roles').select('user_id,class_id,role').eq('user_id',userId).eq('class_id',classId).maybeSingle();
  if(trErr) throw trErr;
  if(!targetRole) throw new Error('Tài khoản này không thuộc lớp bạn chủ nhiệm.');
  if(['admin','gvcn'].includes(String(targetRole.role||'').toLowerCase())) throw new Error('GVCN không được phép thao tác trên tài khoản Admin hoặc GVCN khác.');
  const {data:targetProf,error:tpErr}=await sb.from('profiles').select('id,role').eq('id',userId).maybeSingle();
  if(tpErr) throw tpErr;
  if(targetProf && ['admin','gvcn'].includes(String(targetProf.role||'').toLowerCase())) throw new Error('GVCN chỉ được quản lý tài khoản học sinh/ban cán sự lớp mình chủ nhiệm.');
  return true;
}
async function syncClassTeacherName(stateKey,teacherName,classDbId,teacherUserId){
  if(!stateKey||!teacherName)return;
  try{
    const {data:row,error}=await sb.from('class_state').select('data,version').eq('class_id',stateKey).maybeSingle();
    if(!error && row?.data){
      const nextData={...row.data,settings:{...(row.data.settings||{}),teacher:teacherName}};
      if((row.data.settings?.teacher||'')!==teacherName){
        await sb.from('class_state').update({data:nextData,updated_by:currentUser?.id||null,updated_at:new Date().toISOString(),version:(Number(row.version)||0)+1}).eq('class_id',stateKey);
        if(currentStateKey===stateKey && state?.settings){state.settings.teacher=teacherName;try{saveLocal()}catch(e){}}
      }
    }
    if(classDbId && teacherUserId){
      await sb.from('classes').update({homeroom_teacher_id:teacherUserId}).eq('id',classDbId);
    }
  }catch(e){console.warn('Không đồng bộ được tên GVCN cho lớp',stateKey,e);}
}
function cmRoleOrder(r){
  const k=String(r||'').toLowerCase();
  if(k==='admin')return 0;
  if(k==='gvcn')return 1;
  if(k==='loptruong')return 2;
  if(k==='loppho')return 3;
  if(/^to[1-4]$/.test(k))return 4+Number(k.slice(2));
  return 9;
}
function cmRoleBadgeHtml(o){
  const r=String(o.x?.role||o.u.role||'').toLowerCase();
  const label=cmRoleLabel(o);
  if(r==='admin') return `<span class="badge b-red">🛡️ ${esc(label)}</span>`;
  if(r==='gvcn') return `<span class="badge b-blue">👨‍🏫 ${esc(label)}</span>`;
  if(r==='loptruong') return `<span class="badge b-yellow">⭐ ${esc(label)}</span>`;
  if(r==='loppho') return `<span class="badge b-green">📘 ${esc(label)}</span>`;
  if(/^to[1-4]$/.test(r)) return `<span class="badge b-gray">🚩 ${esc(label)}</span>`;
  return `<span class="badge b-gray">${esc(label)}</span>`;
}
window.cmUsersAdminTab=window.cmUsersAdminTab||'gvcn';
window.cmUsersSelectedClassId=window.cmUsersSelectedClassId||'';

function switchUsersAdminTab(tab){
  window.cmUsersAdminTab=(tab==='students')?'students':'gvcn';
  if(window.cmUsersAdminTab==='gvcn'){
    window.cmUsersSelectedClassId='';
  }
  const tG=document.getElementById('usersTabGvcn');
  const tS=document.getElementById('usersTabStudents');
  if(tG) tG.classList.toggle('active',window.cmUsersAdminTab==='gvcn');
  if(tS) tS.classList.toggle('active',window.cmUsersAdminTab==='students');
  applyUsersFilter();
}
function selectUsersStudentClass(classId){
  const next=String(classId||'');
  window.cmUsersSelectedClassId=(window.cmUsersSelectedClassId===next)?'':next;
  applyUsersFilter();
  if(window.cmUsersSelectedClassId){
    setTimeout(()=>{
      document.getElementById('usersSelectedClassBanner')?.scrollIntoView({behavior:'smooth',block:'nearest'});
    },40);
  }
}
window.switchUsersAdminTab=switchUsersAdminTab;
window.selectUsersStudentClass=selectUsersStudentClass;

function renderUsersTableRows(rows,emptyMsg){
  const el=document.getElementById('usersBody');if(!el)return;
  el.innerHTML=rows.length
    ? rows.map(o=>`<tr><td data-label="Tài khoản"><b>${esc(o.u.username||'')}</b></td><td data-label="Họ tên">${esc(o.u.name||'')}</td><td data-label="Vai trò">${cmRoleBadgeHtml(o)}</td><td data-label="Lớp">${o.isAllSystem?`<span class="badge b-blue">🌐 ${esc(o.classDisplay)}</span>`:esc(o.classDisplay||'—')}</td><td data-label="Trạng thái"><span class="badge b-green">Hoạt động</span></td><td data-label="Thao tác" class="user-row-actions"><div class="user-actions-wrap">${userActionButtons(o)}</div></td></tr>`).join('')
    : `<tr><td colspan="6" class="empty">${emptyMsg||'Không có tài khoản nào.'}</td></tr>`;
}

function applyUsersFilter(){
  const q=String(document.getElementById('usersSearchInput')?.value||'').trim().toLowerCase();
  const badge=document.getElementById('usersCountBadge');
  const picker=document.getElementById('usersStudentClassPicker');
  const grid=document.getElementById('usersStudentClassGrid');
  const pickerCount=document.getElementById('usersClassPickerCount');
  const banner=document.getElementById('usersSelectedClassBanner');
  const bannerText=document.getElementById('usersSelectedClassText');
  const tableWrap=document.getElementById('usersTableWrap');

  // Chế độ GVCN: chỉ hiển thị thẳng danh sách học sinh/ban cán sự lớp mình chủ nhiệm
  if(!isSystemAdmin()){
    picker?.classList.add('hidden');
    banner?.classList.add('hidden');
    tableWrap?.classList.remove('hidden');
    const allRows=Array.isArray(window.cmUsersDisplayRows)?window.cmUsersDisplayRows:[];
    const filtered=allRows.filter(o=>{
      if(!q)return true;
      const hay=`${o.u.username||''} ${o.u.name||''} ${cmRoleLabel(o)} ${o.classDisplay||''}`.toLowerCase();
      return hay.includes(q);
    });
    if(badge) badge.textContent=`${filtered.length} tài khoản`;
    renderUsersTableRows(filtered,`Chưa có tài khoản học sinh/ban cán sự nào${currentClass?' trong lớp '+esc(currentClass.class_name):''}.`);
    return;
  }

  // Chế độ Admin hệ thống: tách riêng 2 tab (GVCN & Học sinh theo lớp)
  const gvcnRows=Array.isArray(window.cmUsersGvcnRows)?window.cmUsersGvcnRows:[];
  const studentRows=Array.isArray(window.cmUsersStudentRows)?window.cmUsersStudentRows:[];
  const tG=document.getElementById('usersTabGvcn');
  const tS=document.getElementById('usersTabStudents');
  if(tG) tG.classList.toggle('active',window.cmUsersAdminTab==='gvcn');
  if(tS) tS.classList.toggle('active',window.cmUsersAdminTab==='students');

  if(window.cmUsersAdminTab==='gvcn'){
    picker?.classList.add('hidden');
    banner?.classList.add('hidden');
    tableWrap?.classList.remove('hidden');
    const filtered=gvcnRows.filter(o=>{
      if(!q)return true;
      const hay=`${o.u.username||''} ${o.u.name||''} ${cmRoleLabel(o)} ${o.classDisplay||''}`.toLowerCase();
      return hay.includes(q);
    });
    if(badge) badge.textContent=`${filtered.length} tài khoản GVCN/Admin`;
    renderUsersTableRows(filtered,'Không có tài khoản GVCN nào phù hợp.');
    return;
  }

  // Tab Tài khoản học sinh (Ban cán sự) — hiển thị theo từng lớp, nhấn vào lớp nào mới hiện tài khoản lớp đó
  picker?.classList.remove('hidden');
  const classMap=new Map();
  // Đưa toàn bộ lớp hiện có vào danh sách chọn
  (availableClasses||[]).forEach(c=>{
    if(!c?.id)return;
    classMap.set(c.id,{
      id:c.id,
      class_name:c.class_name||'Lớp',
      year:c.year||c.academic_years?.name||'',
      students:[]
    });
  });
  studentRows.forEach(o=>{
    const cid=o.x?.class_id||'__unassigned__';
    if(!classMap.has(cid)){
      classMap.set(cid,{
        id:cid,
        class_name:o.x?.classes?.class_name||o.classDisplay||'Chưa gán lớp',
        year:o.x?.classes?.academic_years?.name||'',
        students:[]
      });
    }
    classMap.get(cid).students.push(o);
  });

  let classList=[...classMap.values()].sort((a,b)=>
    String(b.year||'').localeCompare(String(a.year||''))
    || String(a.class_name||'').localeCompare(String(b.class_name||''),'vi',{numeric:true})
  );

  // Nếu Admin gõ từ khóa tìm kiếm -> lọc các lớp khớp tên lớp HOẶC có học sinh khớp từ khóa
  if(q){
    classList=classList.filter(c=>{
      const clsMatch=`${c.class_name} ${c.year}`.toLowerCase().includes(q);
      const stuMatch=c.students.some(o=>`${o.u.username||''} ${o.u.name||''} ${cmRoleLabel(o)}`.toLowerCase().includes(q));
      return clsMatch||stuMatch;
    });
  }

  if(pickerCount) pickerCount.textContent=`${classList.length} lớp`;
  if(grid){
    grid.innerHTML=classList.length
      ? classList.map(c=>{
          const active=window.cmUsersSelectedClassId===c.id;
          const cnt=c.students.length;
          return `<button type="button" class="users-class-tile${active?' active':''}" onclick="selectUsersStudentClass('${esc(c.id)}')">
            <div class="uct-top"><span class="uct-name">🏫 ${esc(c.class_name)}</span><span class="badge ${cnt?'b-green':'b-gray'}">${cnt} TK</span></div>
            <div class="uct-sub">${esc(c.year||'—')}${active?' · Đang xem':''}</div>
          </button>`;
        }).join('')
      : '<div class="empty" style="grid-column:1/-1;padding:16px">Không tìm thấy lớp hoặc học sinh phù hợp.</div>';
  }

  const selectedCls=classList.find(c=>c.id===window.cmUsersSelectedClassId)||null;
  if(!selectedCls){
    banner?.classList.add('hidden');
    tableWrap?.classList.add('hidden');
    if(badge) badge.textContent=`${studentRows.length} TK học sinh · Chọn lớp để xem`;
    return;
  }

  let clsStudents=selectedCls.students.slice();
  if(q && !`${selectedCls.class_name} ${selectedCls.year}`.toLowerCase().includes(q)){
    clsStudents=clsStudents.filter(o=>`${o.u.username||''} ${o.u.name||''} ${cmRoleLabel(o)}`.toLowerCase().includes(q));
  }
  if(banner){
    banner.classList.remove('hidden');
    if(bannerText) bannerText.innerHTML=`📋 Đang xem tài khoản học sinh lớp <b>${esc(selectedCls.class_name)}</b>${selectedCls.year?' ('+esc(selectedCls.year)+')':''} — <b>${clsStudents.length} tài khoản</b>`;
  }
  tableWrap?.classList.remove('hidden');
  if(badge) badge.textContent=`${clsStudents.length} tài khoản (${selectedCls.class_name})`;
  renderUsersTableRows(clsStudents,`Lớp ${esc(selectedCls.class_name)} chưa có tài khoản học sinh/ban cán sự nào.`);
}
window.applyUsersFilter=applyUsersFilter;

async function renderUsers(){
 const el=document.getElementById('usersBody');if(!el)return;
 try{
  if(isSystemAdmin()){
   const {data,error}=await sb.from('profiles').select('id,username,name,role,role_label,scope').order('username');
   if(error)throw error;
   const {data:assign,error:aErr}=await sb.from('class_user_roles').select('user_id,class_id,role,scope,classes(class_name,state_key,academic_years(name))');
   if(aErr)throw aErr;
   const allAssign=assign||[];
   const totalClassesCount=Array.isArray(availableClasses)&&availableClasses.length?availableClasses.length:new Set(allAssign.map(x=>x.class_id).filter(Boolean)).size;
   const gvcnRows=[], studentRows=[], allFlat=[];
   for(const u of (data||[])){
    const uRole=String(u.role||'').toLowerCase();
    // Tài khoản Admin hệ thống CHỈ hiển thị DUY NHẤT 1 dòng (không lặp lại theo số lớp)
    if(uRole==='admin'){
     const item={u,x:null,isAllSystem:true,classDisplay:`Toàn hệ thống${totalClassesCount?' ('+totalClassesCount+' lớp)':''}`};
     gvcnRows.push(item);allFlat.push(item);
     continue;
    }
    const a=allAssign.filter(x=>x.user_id===u.id);
    if(a.length){
     for(const x of a){
      const r=String(x.role||u.role||'').toLowerCase();
      const item={u,x,isAllSystem:false,classDisplay:x.classes?.class_name||u.scope||''};
      allFlat.push(item);
      if(r==='gvcn'||uRole==='gvcn') gvcnRows.push(item);
      else studentRows.push(item);
     }
    }else{
     const item={u,x:null,isAllSystem:false,classDisplay:u.scope||'Chưa gán lớp'};
     allFlat.push(item);
     if(uRole==='gvcn') gvcnRows.push(item);
     else studentRows.push(item);
    }
   }
   const sorter=(a,b)=>cmRoleOrder(a.x?.role||a.u.role)-cmRoleOrder(b.x?.role||b.u.role)||String(a.classDisplay||'').localeCompare(String(b.classDisplay||''),'vi',{numeric:true})||String(a.u.username||'').localeCompare(String(b.u.username||''),'vi');
   gvcnRows.sort(sorter);
   studentRows.sort(sorter);
   window.cmUsersGvcnRows=gvcnRows;
   window.cmUsersStudentRows=studentRows;
   window.cmUsersDisplayRows=allFlat;
   window.cmUsersCache=allFlat.filter(o=>o.x).map(o=>({name:o.u.name,username:o.u.username,role:o.x.role||o.u.role,class_id:o.x.class_id}));
   const cG=document.getElementById('usersTabGvcnCount');if(cG)cG.textContent=String(gvcnRows.length);
   const cS=document.getElementById('usersTabStudentsCount');if(cS)cS.textContent=String(studentRows.length);
   applyUsersFilter();
   // Tự động đồng bộ tên GVCN thật vào class_state cho tất cả các lớp đã gán GVCN (sửa lỗi hiển thị nhầm tên Admin ở chế độ Khách)
   gvcnRows.filter(o=>o.x && (o.x.role==='gvcn'||o.u.role==='gvcn') && o.x.classes?.state_key && o.u.name).forEach(o=>{
     syncClassTeacherName(o.x.classes.state_key, o.u.name, o.x.class_id, o.u.id);
   });
  }else{
   // GVCN: CHỈ nhìn thấy và quản lý tài khoản học sinh / ban cán sự thuộc lớp mình chủ nhiệm
   const managedIds=await getManagedClassIdsForCurrentUser();
   window.cmManagedClassIds=managedIds;
   const scopeClassIds=(currentClass?.id && managedIds.includes(currentClass.id))?[currentClass.id]:managedIds;
   if(!scopeClassIds.length){
    window.cmUsersCache=[];
    window.cmUsersDisplayRows=[];
    applyUsersFilter();
    populateNewClassSelect();
    return;
   }
   const {data:assign,error:aErr}=await sb.from('class_user_roles').select('user_id,class_id,role,scope,classes(class_name,state_key,academic_years(name))').in('class_id',scopeClassIds);
   if(aErr)throw aErr;
   const studentAssign=(assign||[]).filter(x=>x.class_id && scopeClassIds.includes(x.class_id) && !['admin','gvcn'].includes(String(x.role||'').toLowerCase()));
   const userIds=[...new Set(studentAssign.map(x=>x.user_id).filter(Boolean))];
   if(!userIds.length){
    window.cmUsersCache=[];
    window.cmUsersDisplayRows=[];
    applyUsersFilter();
    populateNewClassSelect();
    return;
   }
   const {data:profiles,error:pErr}=await sb.from('profiles').select('id,username,name,role,role_label,scope').in('id',userIds).order('username');
   if(pErr)throw pErr;
   const profMap=new Map((profiles||[]).filter(u=>!['admin','gvcn'].includes(String(u.role||'').toLowerCase())).map(u=>[u.id,u]));
   const flatRows=[];
   for(const x of studentAssign){
    const u=profMap.get(x.user_id);
    if(!u)continue;
    flatRows.push({u,x,isAllSystem:false,classDisplay:x.classes?.class_name||currentClass?.class_name||''});
   }
   flatRows.sort((a,b)=>cmRoleOrder(a.x?.role||a.u.role)-cmRoleOrder(b.x?.role||b.u.role)||String(a.u.username||'').localeCompare(String(b.u.username||''),'vi'));
   window.cmUsersDisplayRows=flatRows;
   window.cmUsersCache=flatRows.map(o=>({name:o.u.name,username:o.u.username,role:o.x.role||o.u.role,class_id:o.x.class_id}));
   applyUsersFilter();
  }
  populateNewClassSelect();
 }catch(e){el.innerHTML=`<tr><td colspan="6">Không tải được danh sách tài khoản: ${esc(e.message||e)}</td></tr>`}
}
/* ===== Tạo tài khoản cán sự: chọn học sinh từ danh sách lớp; Tổ trưởng theo tổ của học sinh ===== */
const CM_STUDENT_ROLES=['loptruong','loppho','totruong'];
function cmRoleLabel(o){
  const r=o.x?.role||o.u.role;
  const m={admin:'Admin hệ thống',gvcn:'GVCN',loptruong:'Lớp trưởng',loppho:'Lớp phó',to1:'Tổ trưởng tổ 1',to2:'Tổ trưởng tổ 2',to3:'Tổ trưởng tổ 3',to4:'Tổ trưởng tổ 4'};
  return m[r]||o.x?.role_label||o.u.role_label||r||'';
}
function cmSlug(t){return String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'d').toLowerCase().replace(/[^a-z0-9]/g,'')}
function cmGroupNum(st){const g=parseInt(String(st?.group??'').replace(/\D/g,''),10);return [1,2,3,4].includes(g)?g:0}
function populateNewStudentSelect(){
  const sel=document.getElementById('newStudentSelect');if(!sel)return;
  const list=(state.students||[]).slice().sort((a,b)=>(cmGroupNum(a)||9)-(cmGroupNum(b)||9)||String(a.name||'').localeCompare(String(b.name||''),'vi'));
  const cache=window.cmUsersCache||[],cid=currentClass?.id;
  sel.innerHTML='<option value="">— Chọn học sinh —</option>'+list.map(s=>{
    const has=cache.some(r=>r.class_id===cid&&String(r.name||'').trim().toLowerCase()===String(s.name||'').trim().toLowerCase());
    return `<option value="${esc(s.id)}">${esc(s.name)}${s.code?' ('+esc(s.code)+')':''} · ${cmGroupNum(s)?'Tổ '+cmGroupNum(s):'chưa phân tổ'}${has?' · ✔ đã có tài khoản':''}</option>`;
  }).join('');
}
function onNewRoleChange(){
  const role=document.getElementById('newRole')?.value,studentRole=CM_STUDENT_ROLES.includes(role);
  const f=document.getElementById('newStudentField');if(f)f.style.display=studentRole?'':'none';
  const nm=document.getElementById('newName');if(nm){nm.readOnly=studentRole;nm.value=''}
  const un=document.getElementById('newUsername');if(un){un.value='';un.dataset.auto='1'}
  const cs=document.getElementById('newClassSelect');
  if(cs){if(studentRole&&currentClass&&[...cs.options].some(o=>o.value===currentClass.id)){cs.value=currentClass.id;cs.disabled=true}else cs.disabled=false}
  const hint=document.getElementById('newRoleHint');
  if(hint)hint.textContent=role==='totruong'?'Học sinh thuộc tổ nào sẽ là Tổ trưởng của tổ đó.':studentRole?'Chọn học sinh trong danh sách lớp đang quản lý.':'';
  populateNewStudentSelect();
}
function onNewStudentPick(){
  const sid=document.getElementById('newStudentSelect')?.value,st=(state.students||[]).find(s=>String(s.id)===String(sid));
  const nm=document.getElementById('newName'),un=document.getElementById('newUsername'),hint=document.getElementById('newRoleHint'),role=document.getElementById('newRole')?.value;
  if(!st){if(nm)nm.value='';return}
  if(nm)nm.value=st.name||'';
  if(un&&(!un.value||un.dataset.auto==='1')){un.value=(cmSlug(st.name)+(currentClass?'.'+cmSlug(currentClass.class_name):'')).slice(0,40);un.dataset.auto='1'}
  if(hint&&role==='totruong'){const g=cmGroupNum(st);hint.textContent=g?`➜ Sẽ tạo tài khoản Tổ trưởng tổ ${g}.`:'⚠️ Học sinh này chưa được phân tổ (1–4) trong danh sách lớp. Hãy phân tổ trước.'}
}
async function populateNewClassSelect(){
 const el=document.getElementById('newClassSelect');if(!el)return;
 try{await loadAvailableClasses(currentUser.id);el.innerHTML=availableClasses.map(x=>`<option value="${esc(x.id)}">${esc(x.class_name)} · ${esc(x.year)}</option>`).join('');if(currentClass&&availableClasses.some(x=>x.id===currentClass.id))el.value=currentClass.id}catch(e){el.innerHTML='<option value="">Không tải được lớp</option>'}
 try{onNewRoleChange()}catch(e){console.warn(e)}
}
function userCreateNotice(msg,bad=false){const e=document.getElementById('userCreateStatus');if(!e)return;e.style.display='block';e.className='notice '+(bad?'danger':'ok');e.textContent=msg}
async function createClassUser(){
  if(!isAdmin()){alert('🔒 Chỉ GVCN/Admin mới được tạo tài khoản.');return}
  const g=id=>document.getElementById(id)?.value||'';
  const roleChoice=g('newRole'),studentRole=CM_STUDENT_ROLES.includes(roleChoice);
  let username=g('newUsername').trim().toLowerCase().replace(/\s+/g,''),name=g('newName').trim(),password=g('newPassword'),classId=g('newClassSelect'),role=roleChoice;
  if(studentRole){
    const st=(state.students||[]).find(s=>String(s.id)===String(g('newStudentSelect')));
    if(!st){userCreateNotice('❌ Vui lòng chọn học sinh trong danh sách lớp.',true);return}
    if(!currentClass||classId!==currentClass.id){userCreateNotice(`❌ Danh sách học sinh thuộc lớp đang quản lý${currentClass?' ('+currentClass.class_name+')':''}. Hãy chọn đúng lớp này.`,true);return}
    name=st.name||name;
    if(roleChoice==='totruong'){const gn=cmGroupNum(st);if(!gn){userCreateNotice('❌ Học sinh này chưa được phân tổ (1–4) trong danh sách lớp. Hãy phân tổ trước khi tạo tài khoản Tổ trưởng.',true);return}role='to'+gn}
  }
  if(!username||!name||!password||!classId){userCreateNotice('❌ Vui lòng nhập đủ thông tin.',true);return}
  const allowedRoles=isSystemAdmin()?['gvcn','loptruong','loppho','to1','to2','to3','to4']:['loptruong','loppho','to1','to2','to3','to4'];
  if(!allowedRoles.includes(role)){userCreateNotice('❌ Vai trò không hợp lệ.',true);return}
  if(!/^[a-z0-9._-]{3,40}$/.test(username)){userCreateNotice('❌ Tài khoản chỉ gồm chữ thường, số, dấu chấm, gạch ngang hoặc gạch dưới.',true);return}
  if(password.length<8){userCreateNotice('❌ Mật khẩu phải có ít nhất 8 ký tự.',true);return}
  const targetClass=availableClasses.find(x=>x.id===classId);if(!targetClass){userCreateNotice('❌ Lớp không nằm trong danh sách được phép.',true);return}
  if(studentRole){
    const cache=window.cmUsersCache||[],sameName=cache.find(r=>r.class_id===classId&&String(r.name||'').trim().toLowerCase()===name.trim().toLowerCase());
    const sameRole=role!=='loppho'?cache.find(r=>r.class_id===classId&&r.role===role):null;
    const warn=[];
    if(sameName)warn.push(`Học sinh "${name}" đã có tài khoản "${sameName.username}".`);
    if(sameRole&&(!sameName||sameName.username!==sameRole.username))warn.push(`Lớp đã có ${role==='loptruong'?'lớp trưởng':'tổ trưởng '+role.replace('to','tổ ')} là "${sameRole.name}" (${sameRole.username}).`);
    if(warn.length&&!confirm(warn.join('\n')+'\nVẫn tạo thêm tài khoản?'))return;
  }
  userCreateNotice('⏳ Đang tạo tài khoản ở phía máy chủ và gắn quyền lớp...');
  try{
    if(!isSystemAdmin()) await assertClassAccess(classId);
    const {data,error}=await sb.functions.invoke('create-class-user',{body:{username,name,password,role,class_id:classId,scope:'Toàn lớp',created_by:currentUser.id}});
    if(error)throw error;if(!data?.ok)throw new Error(data?.error||'Không tạo được tài khoản');
    if(role==='gvcn' && targetClass?.state_key){
      await syncClassTeacherName(targetClass.state_key, name, targetClass.id, data?.user_id||data?.user?.id||null);
    }
    const roleText=role==='gvcn'?'tài khoản GVCN':role.startsWith('to')?`tài khoản Tổ trưởng tổ ${role.replace('to','')}`:role==='loptruong'?'tài khoản Lớp trưởng':role==='loppho'?'tài khoản Lớp phó':'tài khoản cán bộ lớp';
    userCreateNotice(`✅ Đã tạo ${roleText} ${username} (${name}) cho ${targetClass.class_name}.`);
    document.getElementById('newUsername').value='';document.getElementById('newUsername').dataset.auto='1';document.getElementById('newName').value='';document.getElementById('newPassword').value='';
    const ss=document.getElementById('newStudentSelect');if(ss)ss.value='';
    await renderUsers();
  }catch(e){console.error(e);userCreateNotice('❌ '+(e.message||String(e)),true)}
}
/* ===== Đổi mật khẩu / Xóa tài khoản (qua Edge Function manage-class-user) ===== */
function canManageUserRow(u,x){
  if(!u||!currentUser||u.id===currentUser.id||u.role==='admin')return false;
  if(isSystemAdmin())return true;
  if(!isGVCN())return false;
  const rowRole=String(x?.role||u.role||'').toLowerCase();
  if(['admin','gvcn'].includes(String(u.role||'').toLowerCase())||['admin','gvcn'].includes(rowRole))return false;
  const cid=x?.class_id;
  if(!cid)return false;
  const managedIds=Array.isArray(window.cmManagedClassIds)?window.cmManagedClassIds:(availableClasses||[]).map(c=>c.id);
  if(!managedIds.includes(cid))return false;
  if(currentClass?.id && cid!==currentClass.id)return false;
  return true;
}
function userActionButtons(o){
  if(!canManageUserRow(o.u,o.x))return '<span class="muted">—</span>';
  const id=esc(o.u.id),un=esc(o.u.username||''),cid=esc(o.x?.class_id||'');
  return `<button class="btn small secondary" onclick="resetClassUserPassword('${id}','${un}','${cid}')">🔑 Đổi mật khẩu</button> <button class="btn small danger" onclick="deleteClassUser('${id}','${un}','${cid}')">🗑️ Xóa</button>`;
}
async function callManageUser(payload){
  const {data,error}=await sb.functions.invoke('manage-class-user',{body:payload});
  if(error)throw error;
  if(!data?.ok)throw new Error(data?.error||'Thao tác thất bại');
  return data;
}
async function resetClassUserPassword(userId,username,classId){
  if(!isAdmin()){alert('🔒 Chỉ GVCN/Admin mới được đổi mật khẩu.');return}
  try{await verifyGvcnCanManageTarget(userId,classId)}catch(e){userCreateNotice('❌ '+(e.message||String(e)),true);return}
  const pw=prompt(`Nhập mật khẩu mới cho tài khoản "${username}" (tối thiểu 8 ký tự):`);
  if(pw===null)return;
  if(pw.length<8){userCreateNotice('❌ Mật khẩu phải có ít nhất 8 ký tự.',true);return}
  userCreateNotice('⏳ Đang đổi mật khẩu...');
  try{const r=await callManageUser({action:'reset_password',user_id:userId,class_id:classId||null,password:pw});userCreateNotice('✅ '+(r.message||'Đã đổi mật khẩu.'))}
  catch(e){console.error(e);userCreateNotice('❌ '+(e.message||String(e)),true)}
}
async function deleteClassUser(userId,username,classId){
  if(!isAdmin()){alert('🔒 Chỉ GVCN/Admin mới được xóa tài khoản.');return}
  try{await verifyGvcnCanManageTarget(userId,classId)}catch(e){userCreateNotice('❌ '+(e.message||String(e)),true);return}
  const msg=isSystemAdmin()
    ?`Xóa HẲN tài khoản "${username}" khỏi hệ thống?\nTài khoản này sẽ không đăng nhập được nữa. Không thể hoàn tác.`
    :`Xóa tài khoản "${username}" khỏi lớp bạn chủ nhiệm?\nTài khoản sẽ không đăng nhập được nữa (nếu không còn thuộc lớp nào khác). Không thể hoàn tác.`;
  if(!confirm(msg))return;
  userCreateNotice('⏳ Đang xóa tài khoản...');
  try{const r=await callManageUser({action:'delete',user_id:userId,class_id:classId||null});userCreateNotice('✅ '+(r.message||'Đã xóa tài khoản.'));await renderUsers()}
  catch(e){console.error(e);userCreateNotice('❌ '+(e.message||String(e)),true)}
}
