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
async function renderUsers(){
 const el=document.getElementById('usersBody');if(!el)return;
 try{
  if(isSystemAdmin()){
   const {data,error}=await sb.from('profiles').select('id,username,name,role,role_label,scope').order('username');
   if(error)throw error;
   const {data:assign,error:aErr}=await sb.from('class_user_roles').select('user_id,class_id,role,scope,classes(class_name,state_key,academic_years(name))');
   if(aErr)throw aErr;
   const rows=(data||[]).map(u=>{const a=(assign||[]).filter(x=>x.user_id===u.id);return a.length?a.map(x=>({u,x})):[{u,x:null}]});
   window.cmUsersCache=rows.flat().filter(o=>o.x).map(o=>({name:o.u.name,username:o.u.username,role:o.x.role||o.u.role,class_id:o.x.class_id}));
   el.innerHTML=rows.flat().map(o=>`<tr><td><b>${esc(o.u.username||'')}</b></td><td>${esc(o.u.name||'')}</td><td>${esc(cmRoleLabel(o))}</td><td>${esc(o.x?.classes?.class_name||o.u.scope||'')}</td><td><span class="badge b-green">Hoạt động</span></td><td>${userActionButtons(o)}</td></tr>`).join('')||'<tr><td colspan="6">Chưa có tài khoản.</td></tr>';
   // Tự động đồng bộ tên GVCN thật vào class_state cho tất cả các lớp đã gán GVCN (sửa lỗi hiển thị nhầm tên Admin ở chế độ Khách)
   rows.flat().filter(o=>o.x && (o.x.role==='gvcn'||o.u.role==='gvcn') && o.x.classes?.state_key && o.u.name).forEach(o=>{
     syncClassTeacherName(o.x.classes.state_key, o.u.name, o.x.class_id, o.u.id);
   });
  }else{
   // GVCN: CHỈ nhìn thấy và quản lý tài khoản học sinh / ban cán sự thuộc lớp mình chủ nhiệm
   const managedIds=await getManagedClassIdsForCurrentUser();
   window.cmManagedClassIds=managedIds;
   const scopeClassIds=(currentClass?.id && managedIds.includes(currentClass.id))?[currentClass.id]:managedIds;
   if(!scopeClassIds.length){
    window.cmUsersCache=[];
    el.innerHTML='<tr><td colspan="6">Bạn chưa được phân công chủ nhiệm lớp nào.</td></tr>';
    populateNewClassSelect();
    return;
   }
   const {data:assign,error:aErr}=await sb.from('class_user_roles').select('user_id,class_id,role,scope,classes(class_name,state_key,academic_years(name))').in('class_id',scopeClassIds);
   if(aErr)throw aErr;
   const studentAssign=(assign||[]).filter(x=>x.class_id && scopeClassIds.includes(x.class_id) && !['admin','gvcn'].includes(String(x.role||'').toLowerCase()));
   const userIds=[...new Set(studentAssign.map(x=>x.user_id).filter(Boolean))];
   if(!userIds.length){
    window.cmUsersCache=[];
    el.innerHTML=`<tr><td colspan="6">Chưa có tài khoản học sinh/ban cán sự nào${currentClass?' trong lớp '+esc(currentClass.class_name):''}.</td></tr>`;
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
    flatRows.push({u,x});
   }
   flatRows.sort((a,b)=>String(a.u.username||'').localeCompare(String(b.u.username||''),'vi'));
   window.cmUsersCache=flatRows.map(o=>({name:o.u.name,username:o.u.username,role:o.x.role||o.u.role,class_id:o.x.class_id}));
   el.innerHTML=flatRows.map(o=>`<tr><td><b>${esc(o.u.username||'')}</b></td><td>${esc(o.u.name||'')}</td><td>${esc(cmRoleLabel(o))}</td><td>${esc(o.x?.classes?.class_name||currentClass?.class_name||'')}</td><td><span class="badge b-green">Hoạt động</span></td><td>${userActionButtons(o)}</td></tr>`).join('')||`<tr><td colspan="6">Chưa có tài khoản học sinh/ban cán sự nào${currentClass?' trong lớp '+esc(currentClass.class_name):''}.</td></tr>`;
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
