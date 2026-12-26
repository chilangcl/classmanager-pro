/* ClassManager Pro — Supabase Init, RBAC, Auth, Class Chooser, Admin Hub & Cloud Sync */

const DATA_PREFIX='QL12A8_DATA_';
let adminHubMode=false; // true = Admin đang ở trang quản trị, chưa vào lớp nào
const SUPABASE_URL = 'https://ewbrnzgmivkmddkkolwq.supabase.co';
const SUPABASE_KEY = 'sb_publishable_BKIdnIoQQl4sovkFiWWMEQ_82Yp3Im-';
const createClient = window.supabase?.createClient;
let sb=null;
try {
  if (!window.supabase || typeof window.supabase.createClient !== 'function') throw new Error('Không tải được thư viện Supabase. Hãy kiểm tra kết nối Internet hoặc CDN.');
  // Mặc định token chỉ lưu trong phiên trình duyệt (sessionStorage) để an toàn trên máy dùng chung.
  // Nếu người dùng chủ động tick "Ghi nhớ đăng nhập trên thiết bị này" thì lưu bền (localStorage).
  window.CM_REMEMBER_KEY='cm_remember_device';
  const cmAuthStorage={
    getItem(k){try{const v=sessionStorage.getItem(k);return v!==null?v:localStorage.getItem(k)}catch(e){return null}},
    setItem(k,v){try{if(localStorage.getItem('cm_remember_device')==='1'){localStorage.setItem(k,v);sessionStorage.removeItem(k)}else{sessionStorage.setItem(k,v);localStorage.removeItem(k)}}catch(e){}},
    removeItem(k){try{sessionStorage.removeItem(k);localStorage.removeItem(k)}catch(e){}}
  };
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {auth:{persistSession:true,storage:cmAuthStorage,autoRefreshToken:true,detectSessionInUrl:false,flowType:'pkce'}});
} catch (e) { console.error(e); window.__supabaseInitError=e; }
let currentClass=null, currentStateKey='12A8-2026-2027', cloudWriteQueue=Promise.resolve();
// Version của bản ghi class_state đang có trên máy (dùng để chống 2 thiết bị ghi đè dữ liệu của nhau).
// Yêu cầu cột `version` trên bảng class_state — xem file migration supabase_migration_stability.sql.
let currentStateVersion=0;
// Bảng gợi ý điểm cộng/trừ rèn luyện mặc định (khai báo trước seed() để không phụ thuộc thứ tự tải script)
function defaultConductGuide(){
  return {
    deduct:[
      {group:'Nền nếp & chuyên cần',label:'Nghỉ học có phép',points:-2},
      {group:'Nền nếp & chuyên cần',label:'Nghỉ học không phép',points:-10},
      {group:'Nền nếp & chuyên cần',label:'Đi học muộn',points:-5},
      {group:'Nền nếp & chuyên cần',label:'Bỏ tiết / Trốn tiết',points:-15},
      {group:'Trang phục & tác phong',label:'Không đeo thẻ học sinh',points:-5},
      {group:'Trang phục & tác phong',label:'Đi dép lê (không quai hậu)',points:-5},
      {group:'Trang phục & tác phong',label:'Không mặc đúng đồng phục',points:-5},
      {group:'Trang phục & tác phong',label:'Mặc quần rách, áo không cổ',points:-5},
      {group:'Học tập & ý thức lớp',label:'Không học bài / Không làm bài',points:-5},
      {group:'Học tập & ý thức lớp',label:'Mất trật tự trong giờ học',points:-5},
      {group:'Học tập & ý thức lớp',label:'Sử dụng điện thoại không phép',points:-10},
      {group:'An toàn & pháp luật',label:'Vi phạm an toàn giao thông',points:-50}
    ],
    bonus:[
      {label:'Thành tích đột xuất (giải HSG, năng khiếu, thể thao cấp Trường/Tỉnh)',points:20,unit:''},
      {label:'Làm việc tốt (nhặt được của rơi trả lại, giúp đỡ bạn bè, bảo vệ tài sản chung)',points:10,unit:''},
      {label:'Tích cực hoạt động tập thể (văn nghệ, thể thao, phong trào Đoàn)',points:5,unit:'/ sự kiện'},
      {label:'Đạt điểm 9, 10 trong giờ học',points:5,unit:'/ điểm tốt'},
      {label:'Tuần học tốt (cá nhân không vi phạm bất kỳ lỗi nào trong tuần)',points:5,unit:'',weeklyAuto:true}
    ]
  };
}
let state=seed(), currentUser=null, editingStudent=null, availableClasses=[];
function seed(){return {settings:{teacher:'',className:'12A8',year:'2026-2027',groups:4,conductRules:{base:100,good:96,fair:90,pass:85},conductGuide:defaultConductGuide(),weekSchedule:{}},students:[],attendance:{},attendanceLocks:{},scores:{},conduct:[],activity:[],auditLog:[],notifications:[]}}
function sanitizeStudentsPrivacy(targetState){
  const stObj=targetState||(typeof state!=='undefined'?state:null);
  if(!stObj||!Array.isArray(stObj.students))return false;
  let changed=false;
  const allowedKeys=['id','code','name','group'];
  stObj.students=stObj.students.map(s=>{
    if(!s||typeof s!=='object')return s;
    const keys=Object.keys(s);
    if(keys.some(k=>!allowedKeys.includes(k)))changed=true;
    const cleanGroup=String(s.group||'1').trim()||'1';
    if(s.group!==cleanGroup)changed=true;
    return {
      id:s.id||crypto.randomUUID(),
      code:String(s.code||'').trim(),
      name:String(s.name||'').trim(),
      group:cleanGroup
    };
  });
  return changed;
}
function dataKey(){return DATA_PREFIX+(currentStateKey||'12A8-2026-2027')}
function loadLocalFallback(){try{const d=JSON.parse(localStorage.getItem(dataKey()))||seed();sanitizeStudentsPrivacy(d);return d;}catch(e){return seed()}}
function saveLocal(){if(adminHubMode)return;sanitizeStudentsPrivacy(state);localStorage.setItem(dataKey(),JSON.stringify(state))}
function saveData(){saveLocal()}
function roleCanEdit(){return ['admin','gvcn','loptruong','loppho','to1','to2','to3','to4'].includes(currentUser?.role)}
/* ===== PHÂN QUYỀN 2 CẤP =====
   role 'admin' = Admin hệ thống: toàn quyền, thấy mọi lớp, tạo lớp/tài khoản.
   role 'gvcn'  = Giáo viên chủ nhiệm: toàn quyền NGHIỆP VỤ trong các lớp được cấp (class_user_roles),
                  KHÔNG thấy các mục quản trị hệ thống (Quản lý lớp & năm học, Tài khoản & phân quyền...).
   isAdmin()       = quyền cấp GVCN (gồm cả Admin) -> dùng cho các thao tác nghiệp vụ lớp (điểm danh, rèn luyện, AI, tin nhắn...).
   isSystemAdmin() = chỉ Admin hệ thống -> dùng cho quản trị hệ thống (lớp, năm học, tài khoản). */
function isSystemAdmin(){return currentUser?.role==='admin'}
function isGVCN(){return currentUser?.role==='gvcn'}
function isAdmin(){return currentUser?.role==='admin'||currentUser?.role==='gvcn'}
async function assertClassAccess(classId){
  if(!currentUser||!classId) throw new Error('Không xác định được tài khoản hoặc lớp.');
  if(isSystemAdmin()) return true;
  const {data,error}=await sb.from('class_user_roles').select('class_id').eq('user_id',currentUser.id).eq('class_id',classId).maybeSingle();
  if(error) throw error;
  if(!data) throw new Error('Tài khoản không được cấp quyền vào lớp này.');
  return true;
}
async function runRBACAudit(){
  const el=document.getElementById('rbacAuditStatus'); if(!el||!currentUser)return;
  try{
    const {data,error}=await sb.from('class_user_roles').select('class_id,role,scope').eq('user_id',currentUser.id);
    if(error)throw error;
    el.textContent=isSystemAdmin()?`✅ Vai trò Admin hệ thống: quản trị ${availableClasses.length} lớp đang khả dụng.`:isGVCN()?`✅ Vai trò GVCN: được cấp ${data?.length||0} lớp; hệ thống chỉ cho phép truy cập lớp được cấp.`:`✅ ${currentUser.name||currentUser.username}: được cấp ${data?.length||0} lớp; hệ thống chỉ cho phép truy cập lớp được cấp.`;
  }catch(e){el.textContent='⚠️ Không kiểm tra được quyền: '+(e.message||e);}
}
function isClassOfficer(){return roleCanEdit()&&!isAdmin()}
function canManageStudents(){return isAdmin()}
function canEditLearning(){return isAdmin()}
function canManageClasses(){return isAdmin()}
function canViewStudentProfile(){return isAdmin()}
function isGroupOfficer(){return /^to[1-4]$/.test(currentUser?.role||'')}
function normalizeRole(r){return r||'loppho'}
function setLoginStatus(message,type='info'){const el=document.getElementById('cloudNotice');if(!el)return;el.textContent=message;el.className='notice '+(type==='ok'?'ok':'')}
function getCurrentUserRoleDisplay(){
  const role=String(currentUser?.role||'').toLowerCase();
  const name=currentUser?.name||currentUser?.username||'';
  if(role==='admin') return `Quản trị viên: ${name}`;
  if(role==='gvcn') return `GVCN: ${name}`;
  if(role==='loptruong') return `Lớp trưởng: ${name}`;
  if(role==='loppho') return `Lớp phó: ${name}`;
  const m=role.match(/^to([1-4])$/);
  if(m) return `Tổ trưởng tổ ${m[1]}: ${name}`;
  if(currentUser?.roleLabel) return `${currentUser.roleLabel}: ${name}`;
  return name;
}
function openAIFloating(){
  if(!isAdmin()){alert('🔒 Chỉ GVCN mới được sử dụng Trợ lý AI.');return;}
  showPage('ai');
  setTimeout(()=>document.getElementById('aiQuestion')?.focus(),80);
}
function setUserUi(){
  document.getElementById('userName').textContent=currentUser?.name||currentUser?.username||'';
  const roleText=isSystemAdmin()?'Admin hệ thống':isGVCN()?'GVCN':(currentUser?.roleLabel||currentUser?.role||'');
  const scopeText=currentUser?.scope||currentClass?.class_name||'';
  document.getElementById('userRole').textContent=roleText+' · '+scopeText;
  document.getElementById('avatar').textContent=(currentUser?.name||currentUser?.username||'N').charAt(0).toUpperCase();
  if(typeof window.syncCmUserAvatars==='function'){try{window.syncCmUserAvatars();}catch(e){}}
  document.querySelectorAll('.admin-only').forEach(x=>x.classList.toggle('hidden',!isAdmin()));
  // Mục quản trị hệ thống: chỉ Admin nhìn thấy; tài khoản GVCN không thấy.
  document.querySelectorAll('.sysadmin-only').forEach(x=>x.classList.toggle('hidden',!isSystemAdmin()));
  const gOpt=document.querySelector('#newRole option[value="gvcn"]');
  if(gOpt){gOpt.hidden=!isSystemAdmin();gOpt.disabled=!isSystemAdmin();const nr=document.getElementById('newRole');if(!isSystemAdmin()&&nr&&nr.value==='gvcn')nr.value='loptruong';}
  const usersH=document.querySelector('#page-users .page-head h2');if(usersH)usersH.textContent=isSystemAdmin()?'Tài khoản & phân quyền':'Tài khoản cán bộ lớp';
  const usersSub=document.querySelector('#page-users .page-head .muted');if(usersSub)usersSub.textContent=isSystemAdmin()?'Admin và GVCN tạo tài khoản cán bộ lớp, cấp quyền đúng theo lớp.':(currentClass?`Chỉ hiển thị và quản lý tài khoản học sinh/ban cán sự lớp ${currentClass.class_name} do bạn chủ nhiệm.`:'Chỉ hiển thị và quản lý tài khoản học sinh/ban cán sự của lớp bạn chủ nhiệm.');
  const adminSecTitle=document.getElementById('cmAdminSectionTitle');if(adminSecTitle)adminSecTitle.textContent=isSystemAdmin()?'⚙️ Quản trị hệ thống':'🧰 Công cụ GVCN';
  document.querySelectorAll('.smart-nav,.digital-nav').forEach(x=>x.classList.toggle('hidden',!isAdmin()));
  // AI là chức năng tuyệt đối chỉ dành cho GVCN/Admin.
  document.querySelectorAll('.ai-nav-btn').forEach(x=>x.classList.toggle('hidden',!isAdmin()));
  const aiFloating=document.getElementById('aiFloatingBtn');
  if(aiFloating) aiFloating.classList.toggle('hidden',!isAdmin());
  document.getElementById('studentRoleNote')?.classList.toggle('hidden',isAdmin());
  document.getElementById('learningRoleNote')?.classList.toggle('hidden',isAdmin());
  const aiPage=document.getElementById('page-ai');
  if(aiPage) aiPage.classList.toggle('rbac-ai-hidden',!isAdmin());
  const ctx=document.getElementById('appClassContext');
  if(ctx){
    if(currentClass){
      // GVCN hiển thị GVCN; cán bộ lớp bắt buộc hiển thị đúng vai trò + họ tên học sinh.
      ctx.textContent=isAdmin()
        ? `${isSystemAdmin()?'Quản trị viên':'GVCN'}: ${currentUser?.name||state.settings?.teacher||''} · ${currentClass.class_name} · Năm học ${currentClass.year}`
        : `${getCurrentUserRoleDisplay()} · ${currentClass.class_name} · Năm học ${currentClass.year}`;
      ctx.classList.add('show');
    }else{
      if(adminHubMode){ctx.textContent='Quản trị viên: '+(currentUser?.name||'')+' · Trang quản trị hệ thống';ctx.classList.add('show');}else{ctx.textContent='';ctx.classList.remove('show');}
    }
  }
  // Sau khi đổi vai trò/lớp, bảo đảm không còn trang quản trị/AI bị mở.
  if(!isAdmin() && ['ai','classes','profile','excel','users','settings','smart','digital','parentmsg'].some(n=>document.getElementById('page-'+n)?.classList.contains('active'))){showPage('dashboard');}
  if(isAdmin() && !isSystemAdmin() && ['classes'].some(n=>document.getElementById('page-'+n)?.classList.contains('active'))){showPage('dashboard');}
}
const CM_LOGIN_GUARD_KEY='cm_login_guard_v1';
function loginGuard(){try{const now=Date.now(),raw=JSON.parse(sessionStorage.getItem(CM_LOGIN_GUARD_KEY)||'{"count":0,"until":0}');if(raw.until>now)return {blocked:true,seconds:Math.ceil((raw.until-now)/1000)};if(now-(raw.first||now)>15*60*1000)return {count:0,first:now,until:0};return raw;}catch(e){return {count:0,first:Date.now(),until:0};}}
function recordLoginFailure(){try{const g=loginGuard(),count=(g.count||0)+1,until=count>=5?Date.now()+15*60*1000:0;sessionStorage.setItem(CM_LOGIN_GUARD_KEY,JSON.stringify({count,first:g.first||Date.now(),until}));return until;}catch(e){return 0;}}
function clearLoginGuard(){try{sessionStorage.removeItem(CM_LOGIN_GUARD_KEY)}catch(e){}}
async function login(){
  const guard=loginGuard();if(guard.blocked){setLoginStatus(`⛔ Quá nhiều lần đăng nhập không thành công. Vui lòng thử lại sau ${guard.seconds} giây.`);return}
  if(window.__supabaseInitError){setLoginStatus('❌ Không khởi tạo được Supabase: '+window.__supabaseInitError.message);return}
  const u=document.getElementById('loginUser').value.trim(), p=document.getElementById('loginPass').value;
  if(!u||!p){setLoginStatus('⚠️ Vui lòng nhập tài khoản và mật khẩu.');return}
  const email=u.includes('@')?u:`${u}@12a8.local`;
  setLoginStatus('⏳ Đang kiểm tra tài khoản...');
  try{localStorage.setItem('cm_remember_device',document.getElementById('loginRemember')?.checked?'1':'0')}catch(e){}
  try{
    const {data,error}=await sb.auth.signInWithPassword({email,password:p});
    if(error){const until=recordLoginFailure();setLoginStatus(until?'⛔ Đăng nhập bị tạm khóa trong 15 phút do quá nhiều lần thử.':'❌ Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.');return}
    clearLoginGuard();
    await loadCloudUser(data.user);
    await loadAvailableClasses(data.user.id);
    if(isSystemAdmin()){enterAdminHub();try{window.cmBioRefreshOffer?.(data.user)}catch(e){console.warn(e)}return}
    if(!availableClasses.length){await sb.auth.signOut({scope:'local'});throw new Error('Tài khoản chưa được cấp quyền vào lớp nào. Hãy liên hệ GVCN.')}
    showClassChooser();
    try{window.cmBioRefreshOffer?.(data.user)}catch(e){console.warn(e)}
  }catch(e){console.error(e);setLoginStatus('❌ '+(e?.message||String(e)));}
}
async function loadCloudUser(user){
  const {data:p,error}=await sb.from('profiles').select('*').eq('id',user.id).single();
  if(error||!p){await sb.auth.signOut({scope:'local'});throw new Error('Tài khoản chưa có hồ sơ trong bảng profiles. Hãy chạy SQL nâng cấp v4.')}
  currentUser={...p};
}
async function loadAvailableClasses(userId){
  let q=sb.from('classes').select('id,class_name,grade,group_count,is_archived,state_key,homeroom_teacher_id,academic_years!inner(id,name,is_locked)').order('created_at',{ascending:false});
  if(!isSystemAdmin()){
    const {data:assign,error}=await sb.from('class_user_roles').select('class_id,role,scope').eq('user_id',userId);
    if(error)throw error;
    const ids=[...new Set((assign||[]).map(x=>x.class_id).filter(Boolean))];
    if(!ids.length){availableClasses=[];return}
    q=q.in('id',ids);
  }
  const {data,error}=await q;if(error)throw error;
  availableClasses=(data||[]).map(x=>({...x,year:x.academic_years?.name||'',is_locked:x.academic_years?.is_locked||false}));
  if(isAdmin()) await runRBACAudit();
}
function showClassChooser(){
  const yearSel=document.getElementById('loginYearSelect');
  const classSel=document.getElementById('loginClassSelect');
  const years=[...new Set(availableClasses.map(x=>x.year).filter(Boolean))].sort().reverse();
  yearSel.innerHTML=years.map(y=>`<option value="${esc(y)}">${esc(y)}</option>`).join('');
  function renderClassesForYear(){
    const y=yearSel.value;
    const list=availableClasses.filter(x=>x.year===y);
    classSel.innerHTML=list.map(x=>`<option value="${esc(x.id)}">${esc(x.class_name)}${x.is_archived||x.is_locked?' · 🔒':''}</option>`).join('');
    updateClassChooserInfo();
  }
  yearSel.onchange=renderClassesForYear;
  classSel.onchange=updateClassChooserInfo;
  renderClassesForYear();
  openModal('classChooser');
}
function updateClassChooserInfo(){
  const id=document.getElementById('loginClassSelect')?.value;
  const x=availableClasses.find(v=>v.id===id);
  const e=document.getElementById('loginClassInfo');
  if(!x||!e)return;
  e.textContent=`${x.class_name} · ${x.year} · Khối ${x.grade||''} · ${x.group_count||4} tổ${x.is_archived||x.is_locked?' · Chế độ chỉ xem':''}`;
}
/* ===== Trang quản trị Admin (không cần vào lớp) ===== */
function hubApplyUsersUi(on){
  ['loptruong','loppho','totruong'].forEach(v=>{const o=document.querySelector('#newRole option[value="'+v+'"]');if(o){o.hidden=on;o.disabled=on}});
  const nr=document.getElementById('newRole');
  if(nr){if(on)nr.value='gvcn';else if(nr.value==='gvcn'&&!isSystemAdmin())nr.value='loptruong'}
  try{onNewRoleChange()}catch(e){}
}
function enterAdminHub(){
  adminHubMode=true;currentClass=null;
  try{unsubscribeClassRealtime()}catch(e){}
  try{state=seed()}catch(e){}
  try{hideCloudUpdateBanner()}catch(e){}
  try{localStorage.setItem('cm_admin_mode','hub')}catch(e){}
  document.body.classList.add('cm-admin-hub');
  document.querySelectorAll('.hub-only').forEach(x=>x.classList.remove('hidden'));
  hubApplyUsersUi(true);
  document.getElementById('classChooser')?.classList.remove('show');
  document.getElementById('loginScreen')?.classList.add('hidden');
  document.getElementById('app')?.classList.remove('hidden');
  setUserUi();setSidebarHidden(true);
  showPage('adminhome');
}
function goAdminHub(){if(isSystemAdmin())enterAdminHub()}
function hubNavSync(){
  const bar=document.getElementById('hubNavBar');if(!bar)return;
  const pg=(document.querySelector('.page.active')?.id||'').replace('page-','');
  const tab=document.getElementById('mcTabPromote')?.classList.contains('active')?'promote':document.getElementById('mcTabClasses')?.classList.contains('active')?'classes':'years';
  bar.querySelectorAll('button[data-hub]').forEach(b=>{const k=b.dataset.hub;b.classList.toggle('active',(k==='adminhome'&&pg==='adminhome')||(k==='users'&&pg==='users')||(pg==='classes'&&k===tab))});
}
function leaveHubMode(){
  adminHubMode=false;
  document.body.classList.remove('cm-admin-hub');
  document.querySelectorAll('.hub-only').forEach(x=>x.classList.add('hidden'));
  try{hubApplyUsersUi(false)}catch(e){}
}
async function enterSelectedClass(forcedId){
  const id=forcedId||document.getElementById('loginClassSelect')?.value;const x=availableClasses.find(v=>v.id===id);if(!x)return;
  leaveHubMode();try{localStorage.setItem('cm_admin_mode','class')}catch(e){}
  currentClass=x; currentStateKey=x.state_key;
  localStorage.setItem('bibi_current_class_db_id',x.id);localStorage.setItem('bibi_current_class_key',x.id);
  await loadCloudState();
  await runRBACAudit();
  document.getElementById('classChooser').classList.remove('show');
  document.getElementById('loginScreen').classList.add('hidden');document.getElementById('app').classList.remove('hidden');
  setUserUi();
  // Sau khi đăng nhập/chọn lớp, menu luôn đóng mặc định. Người dùng chỉ mở bằng nút ☰.
  setSidebarHidden(true);
  document.getElementById('attDate').value=today();document.getElementById('cDate').value=today();
  renderAll();showPage('dashboard');
  try{processWeeklyAutoBonus()}catch(e){console.warn(e)}
  setSidebarHidden(true);
}
function cancelClassEntry(){
  if(adminHubMode&&isSystemAdmin()){document.getElementById('classChooser')?.classList.remove('show');return}
  document.getElementById('classChooser')?.classList.remove('show');
  sb?.auth.signOut({scope:'local'});currentUser=null;currentClass=null;availableClasses=[];
  setLoginStatus('Bạn đã hủy chọn lớp.');
}
async function loadCloudState(){
  try{
    if(currentClass?.id)await assertClassAccess(currentClass.id);
    const {data,error}=await sb.from('class_state').select('data,updated_at,version').eq('class_id',currentStateKey).maybeSingle();
    if(error)throw error;
    state=data?.data||seed();
    currentStateVersion=Number(data?.version)||0;
    // LƯU Ý: KHÔNG khôi phục thông báo từ localStorage của trình duyệt vào đây nữa.
    // Máy chủ (cloud) luôn là nguồn dữ liệu đúng sau khi đăng nhập; nếu GVCN đã xóa thông báo
    // và cloud đang là mảng rỗng, việc "phục hồi" từ bộ nhớ đệm cũ trên máy/điện thoại sẽ khiến
    // thông báo đã xóa hiện lại mỗi lần đăng nhập — đây chính là lỗi đã xảy ra và đã được sửa.
    state.settings={...seed().settings,...(state.settings||{}),conductRules:{...seed().settings.conductRules,...(state.settings?.conductRules||{})},conductGuide:(state.settings?.conductGuide&&(state.settings.conductGuide.deduct||state.settings.conductGuide.bonus))?state.settings.conductGuide:seed().settings.conductGuide,className:currentClass?.class_name||state.settings?.className||'12A8',year:currentClass?.year||state.settings?.year||'2026-2027',groups:currentClass?.group_count||state.settings?.groups||4};
    const hadLegacyPersonalFields=sanitizeStudentsPrivacy(state);
    // Tự động đồng bộ tên GVCN thật của lớp khi GVCN đăng nhập (tránh bị giữ tên Admin tạo lớp trước đó)
    let teacherSynced=false;
    if(isGVCN() && currentUser?.name && state.settings.teacher!==currentUser.name){
      state.settings.teacher=currentUser.name;
      teacherSynced=true;
    }
    saveLocal();
    if((hadLegacyPersonalFields||teacherSynced)&&isAdmin()&&!(currentClass?.is_archived||currentClass?.is_locked)){
      Promise.resolve(pushCloud()).catch(()=>{});
    }
    subscribeClassRealtime();
  }catch(e){console.error(e);state=loadLocalFallback();alert('🔒 Không thể tải dữ liệu lớp này: '+(e.message||e));throw e;}
}
// Khi máy chủ đã có bản mới hơn bản trên máy này (2 thiết bị cùng sửa gần như đồng thời),
// KHÔNG được âm thầm ghi đè — hỏi người dùng muốn tải bản mới hay chắc chắn ghi đè.
async function resolveCloudConflict(serverVersion){
  const wantsLatest=confirm(
    '⚠️ XUNG ĐỘT DỮ LIỆU\n\n'+
    'Một thiết bị/tài khoản khác vừa lưu một bản cập nhật mới hơn lên máy chủ (có thể là tổ trưởng vừa điểm danh, hoặc bạn đang mở app ở 2 nơi).\n\n'+
    'Bấm OK để TẢI BẢN MỚI NHẤT từ máy chủ (khuyến nghị — các thay đổi vừa nhập trên máy này có thể bị mất, nên kiểm tra/nhập lại nếu cần).\n'+
    'Bấm Huỷ nếu bạn chắc chắn muốn GHI ĐÈ máy chủ bằng dữ liệu hiện tại trên máy này (có thể làm mất thay đổi của người khác).'
  );
  if(wantsLatest){
    await refreshCloud(true);
    alert('Đã tải bản mới nhất từ máy chủ.');
  }else{
    currentStateVersion=serverVersion; // chấp nhận version hiện tại của server để lần lưu tới ghi đè có chủ đích
  }
}
async function pushCloud(){
  if(adminHubMode||!currentStateKey||!currentUser)return false;
  // Xếp hàng các lượt ghi trong cùng trình duyệt để một bản ghi nhật ký không ghi đè lượt điểm danh vừa lưu.
  const stateSnapshot=JSON.parse(JSON.stringify(state)), stateKey=currentStateKey, classId=currentClass?.id, userId=currentUser.id;
  const write=async()=>{try{
    if(classId)await assertClassAccess(classId);
    const expectedVersion=currentStateVersion;
    // Ghi có điều kiện: chỉ cập nhật nếu version trên server vẫn đúng bằng version đã tải về.
    // Đây là "optimistic locking" — chống 2 thiết bị ghi đè dữ liệu của nhau một cách âm thầm.
    const {data:updated,error}=await sb.from('class_state')
      .update({data:stateSnapshot,updated_by:userId,updated_at:new Date().toISOString(),version:expectedVersion+1})
      .eq('class_id',stateKey).eq('version',expectedVersion)
      .select('version');
    if(error)throw error;
    if(updated&&updated.length){currentStateVersion=updated[0].version;lastOwnPushAt=Date.now();saveLocal();return true;}
    // Không có dòng nào khớp điều kiện: hoặc chưa từng có bản ghi (lần lưu đầu), hoặc version đã lệch (xung đột thật).
    const {data:existing,error:selErr}=await sb.from('class_state').select('version').eq('class_id',stateKey).maybeSingle();
    if(selErr)throw selErr;
    if(!existing){
      const {data:inserted,error:insErr}=await sb.from('class_state').insert({class_id:stateKey,data:stateSnapshot,updated_by:userId,updated_at:new Date().toISOString(),version:1}).select('version').single();
      if(insErr)throw insErr;
      currentStateVersion=inserted.version;lastOwnPushAt=Date.now();saveLocal();return true;
    }
    await resolveCloudConflict(Number(existing.version)||0);
    return false;
  }catch(e){console.error(e);return false;}};
  cloudWriteQueue=cloudWriteQueue.catch(()=>false).then(write);
  return cloudWriteQueue;
}
async function logout(){
  unsubscribeClassRealtime();
  const finish=()=>{try{leaveHubMode()}catch(e){}try{localStorage.removeItem('cm_admin_mode')}catch(e){}currentUser=null;currentClass=null;availableClasses=[];currentStateKey='12A8-2026-2027';try{localStorage.removeItem('bibi_current_class_db_id');localStorage.removeItem('bibi_current_class_key')}catch(e){};document.getElementById('app')?.classList.add('hidden');document.getElementById('classChooser')?.classList.remove('show');document.getElementById('loginScreen')?.classList.remove('hidden');document.getElementById('appClassContext')?.classList.remove('show');const p=document.getElementById('loginPass');if(p)p.value='';try{setSidebarHidden(false)}catch(e){};setLoginStatus('✅ Đã đăng xuất. Vui lòng đăng nhập lại.','ok')};
  try{if(sb?.auth)await Promise.race([sb.auth.signOut({scope:'local'}),new Promise(r=>setTimeout(r,2500))])}catch(e){console.warn(e)}finally{finish()}
}
if(sb)sb.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'){try{leaveHubMode()}catch(e){}currentUser=null;currentClass=null;availableClasses=[];document.getElementById('aiFloatingBtn')?.classList.add('hidden');document.getElementById('app')?.classList.add('hidden');document.getElementById('loginScreen')?.classList.remove('hidden');document.getElementById('appClassContext')?.classList.remove('show')}});

function today(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function esc(s){return String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]))}
function fmtDate(s){if(!s)return ''; const [y,m,d]=s.split('-');return d&&m&&y?`${d}/${m}/${y}`:s}
function visibleStudents(){
 let a=state.students||[];
 if(currentUser?.role?.startsWith('to')){const g=currentUser.role.replace('to','');a=a.filter(s=>String(s.group)==g)}
 return a;
}
function setSidebarHidden(hidden){
 const sidebar=document.getElementById('sidebar');
 const main=document.querySelector('.main');
 if(!sidebar||!main)return;
 // Một trạng thái duy nhất cho cả máy tính và điện thoại: menu-hidden = đang đóng.
 sidebar.classList.toggle('menu-hidden',!!hidden);
 sidebar.classList.toggle('open',!hidden);
 main.classList.toggle('sidebar-hidden',!!hidden);
}
function toggleSidebar(){
 const sidebar=document.getElementById('sidebar');
 if(!sidebar)return;
 const hidden=sidebar.classList.contains('menu-hidden');
 setSidebarHidden(!hidden);
}
const titles={adminhome:'Trang chủ Admin',dashboard:'Trang chủ',ai:'Trợ lý AI',classes:'Quản lý lớp & năm học',students:'Học sinh',attendance:'Chuyên cần',conduct:'Rèn luyện',competition:'Thi đua & Theo dõi',reports:'Báo cáo tổng hợp',parentmsg:'Soạn tin nhắn phụ huynh',smart:'Phân tích thông minh',digital:'Số hóa & Nhật ký',profile:'Hồ sơ học sinh',excel:'Excel / Sao lưu',users:'Tài khoản & phân quyền',settings:'Cài đặt'};
function showPage(name){updateProfile360Access();
 if(adminHubMode&&!['adminhome','classes','users'].includes(name))name='adminhome';
 if(name==='adminhome'&&!adminHubMode)name='dashboard';
 if(name==='classes'&&!isSystemAdmin()){alert('🔒 Chức năng này chỉ dành cho Admin hệ thống.');return}
 if(['excel','ai','settings','smart','digital','parentmsg','users'].includes(name)&&!isAdmin()){alert('Chỉ GVCN/Admin được truy cập chức năng này.');return}
  if(name==='profile'&&!currentUser){alert('Vui lòng đăng nhập để xem Hồ sơ học sinh 360°.');return}
 document.querySelectorAll('.page').forEach(x=>x.classList.remove('active'));document.getElementById('page-'+name).classList.add('active');
 document.querySelectorAll('.nav button').forEach(x=>x.classList.toggle('active',x.dataset.page===name));
 document.getElementById('pageTitle').textContent=titles[name]||name;
 document.body.classList.toggle('cm-page-dashboard',name==='dashboard');
 document.querySelectorAll('.cm-bottom-nav button').forEach(x=>x.classList.toggle('active',x.getAttribute('onclick')===`showPage('${name}')`));
 /* Sau khi chọn một mục, tự ẩn trình đơn trên cả máy tính và điện thoại */
 setSidebarHidden(true);
 if(name==='dashboard')renderDashboard();if(name==='students')renderStudents();if(name==='attendance')renderAttendance();if(name==='conduct')renderConduct();if(name==='competition'){
   try{renderCompetition()}catch(err){
     console.error('Lỗi hiển thị Thi đua:',err);
     const host=document.getElementById('competitionContent');
     if(host)host.innerHTML='<div class="card"><h3>Thi đua</h3><div class="empty">Không thể hiển thị dữ liệu Thi đua. Hệ thống đang bảo toàn dữ liệu hiện có.</div></div>';
   }
 }if(name==='reports')renderReports();if(name==='profile'){
   try{renderProfileSelectors();setTimeout(()=>{try{renderProfile()}catch(err){console.error('Lỗi Hồ sơ 360°:',err)}},0)}
   catch(err){console.error('Lỗi khởi tạo Hồ sơ 360°:',err);const box=document.getElementById('profileContent');if(box)box.innerHTML='<div class="empty">Không thể khởi tạo Hồ sơ 360°. Vui lòng chọn lại học sinh.</div>';}
}if(name==='users')renderUsers(); if(name==='smart')renderSmartModule(); if(name==='digital')renderDigitalModule(); if(name==='parentmsg'){try{renderParentMsg()}catch(err){console.error('Lỗi Tin nhắn phụ huynh:',err)}} if(name==='settings'){try{renderConductRulesSettings();renderConductGuideSettings();populateScheduleWeekSelect()}catch(e){console.warn(e)}}
 try{hubNavSync()}catch(e){} if(name==='adminhome'){try{adminHubRender()}catch(e){console.error(e)}} if(name==='classes'){try{myRefreshClasses()}catch(e){console.error(e)}}
}
function openTodayAttendance(){const dateInput=document.getElementById('attDate');if(dateInput)dateInput.value=today();showPage('attendance')}
const CM_UTILITY_CATALOG={
 'students':{label:'Hồ sơ học sinh',icon:'👩‍🎓',color:'mint'},
 'attendance':{label:'Điểm danh',icon:'🗓️',color:'orange'},
 'conduct':{label:'Quản lý nền nếp',icon:'📋',color:'pink'},
 'today-attendance':{label:'Xem điểm danh hôm nay',icon:'🗓️',color:'pink'},
 'digital':{label:'Thông báo lớp',icon:'💬',color:'blue'},
 'reports':{label:'Báo cáo',icon:'📊',color:'purple'},
 'parentmsg':{label:'Tin nhắn phụ huynh',icon:'📨',color:'lavender'},
 'competition':{label:'Thi đua',icon:'🏆',color:'cyan'},
 'smart':{label:'Phân tích thông minh',icon:'🧠',color:'orange'},
 'profile':{label:'Hồ sơ 360°',icon:'📝',color:'lavender'},
 'auditlog':{label:'Nhật ký hoạt động hệ thống',icon:'🛡️',color:'cyan'},
 'ai':{label:'Trợ lý AI',icon:'🤖',color:'pink'},
 'classes':{label:'Quản lý năm học & lớp',icon:'🏫',color:'blue'},
 'users':{label:'Quản lý tài khoản',icon:'🔐',color:'purple'},
 'settings':{label:'Cài đặt hệ thống',icon:'⚙️',color:'cyan'}
};
function cmRecentUtilKey(){return 'CM_RECENT_UTIL_'+(currentUser?.username||currentUser?.id||'guest')}
function recordUtilityUse(id){
 if(!CM_UTILITY_CATALOG[id])return;
 try{
   const key=cmRecentUtilKey();
   let list=JSON.parse(localStorage.getItem(key)||'[]');
   if(!Array.isArray(list))list=[];
   list=list.filter(x=>x!==id);
   list.unshift(id);
   list=list.slice(0,3);
   localStorage.setItem(key,JSON.stringify(list));
 }catch(e){}
 renderRecentUtilities();
}
function useUtility(id){
 recordUtilityUse(id);
 if(id==='attendance')showPage('attendance');
 else if(id==='today-attendance')openTodayAttendanceSummary();
 else if(id==='auditlog'){showPage('digital');setTimeout(()=>document.getElementById('auditLogList')?.scrollIntoView({behavior:'smooth',block:'center'}),150);}
 else showPage(id);
}
function renderRecentUtilities(){
 const host=document.getElementById('recentUtilitiesGrid');if(!host)return;
 let list=[];
 try{list=JSON.parse(localStorage.getItem(cmRecentUtilKey())||'[]');}catch(e){list=[]}
 if(!Array.isArray(list))list=[];
 list=list.filter(id=>CM_UTILITY_CATALOG[id]&&((id!=='auditlog'&&id!=='smart'&&id!=='parentmsg')||isAdmin()));
 const defaults=['conduct','students','attendance'];
 defaults.forEach(id=>{if(list.length<3&&!list.includes(id))list.push(id)});
 list=list.slice(0,3);
 host.innerHTML=list.map(id=>{const u=CM_UTILITY_CATALOG[id];return `<button class="cm-utility-card ${u.color}" type="button" onclick="useUtility('${id}')"><span class="cm-utility-icon">${u.icon}</span><span>${esc(u.label)}</span></button>`}).join('');
}
function updateProfile360Access(){
  const canSee=!!currentUser;
  document.querySelectorAll('.member-only').forEach(el=>el.style.display=canSee?'':'none');
}
function decorateResponsiveStudentTables(root=document){
 const selectors='#page-students .table,#page-attendance .table,#page-conduct .table:not(.guide-table),#page-competition .table,#page-reports .table,#page-profile .table,.guest-student-conduct .table';
 root.querySelectorAll(selectors).forEach(table=>{const heads=[...table.querySelectorAll('thead th')].map(th=>th.textContent.trim());if(!heads.length)return;table.querySelectorAll('tbody tr').forEach(tr=>[...tr.children].forEach((td,i)=>{if(td.tagName==='TD')td.setAttribute('data-label',heads[i]||'')}));});
}

function renderAll(){
  updateProfile360Access();
  try{renderDashboard()}catch(e){console.error(e)}
  try{renderStudents()}catch(e){console.error(e)}
  try{renderAttendance()}catch(e){console.error(e)}
  try{renderConduct()}catch(e){console.error(e)}
  try{populateReportSelectors();updateReportPeriodUI()}catch(e){console.error(e)}
  try{renderCompetition()}catch(e){console.error('Thi đua:',e)}
  try{renderReports()}catch(e){console.error(e)}
  if(currentUser)try{renderProfileSelectors()}catch(e){console.error('Hồ sơ 360°:',e)}
  if(isAdmin())try{renderUsers()}catch(e){console.error(e)}
  if(isAdmin())try{renderSmartModule()}catch(e){console.error('Smart:',e)}
  if(isAdmin())try{renderDigitalModule()}catch(e){console.error('Digital:',e)}
  decorateResponsiveStudentTables(); setTimeout(()=>decorateResponsiveStudentTables(),80);
}

async function refreshCloud(silent=false){
  if(adminHubMode||!currentUser||!currentStateKey)return;
  const {data,error}=await sb.from('class_state').select('data,updated_at,version').eq('class_id',currentStateKey).maybeSingle();
  if(error){if(!silent)alert('Không đồng bộ được: '+error.message);return}
  if(data?.data){
    state=data.data;
    currentStateVersion=Number(data.version)||0;
    state.settings={...(state.settings||{}),className:currentClass?.class_name||state.settings?.className,year:currentClass?.year||state.settings?.year,groups:currentClass?.group_count||state.settings?.groups};
    const hadLegacyPersonalFields=sanitizeStudentsPrivacy(state);
    // Tự động đồng bộ tên GVCN thật của lớp khi GVCN đăng nhập (tránh bị giữ tên Admin tạo lớp trước đó)
    let teacherSynced=false;
    if(isGVCN() && currentUser?.name && state.settings.teacher!==currentUser.name){
      state.settings.teacher=currentUser.name;
      teacherSynced=true;
    }
    saveLocal();
    if((hadLegacyPersonalFields||teacherSynced)&&isAdmin()&&!(currentClass?.is_archived||currentClass?.is_locked)){
      Promise.resolve(pushCloud()).catch(()=>{});
    }
    renderAll();
    hideCloudUpdateBanner();
    if(!silent)alert('Đã tải dữ liệu mới nhất từ Supabase.');
  }
}
/* ---- Realtime: báo cho GVCN biết khi có thiết bị/tài khoản khác vừa lưu dữ liệu lớp ----
   Chỉ HIỂN THỊ BANNER nhắc tải lại, KHÔNG tự động thay dữ liệu đang sửa dở trên màn hình,
   để tránh mất thao tác đang gõ dở của người dùng. Yêu cầu bật Realtime cho bảng class_state
   trong Supabase (xem supabase_migration_stability.sql). */
let classRealtimeChannel=null, lastOwnPushAt=0;
function subscribeClassRealtime(){
  try{
    if(typeof sb==='undefined'||!sb?.channel||adminHubMode||!currentStateKey)return;
    unsubscribeClassRealtime();
    classRealtimeChannel=sb.channel('class_state_'+currentStateKey)
      .on('postgres_changes',{event:'UPDATE',schema:'public',table:'class_state',filter:'class_id=eq.'+currentStateKey},payload=>{
        const newVersion=Number(payload?.new?.version)||0;
        // Bỏ qua nếu đây chính là lượt ghi của thiết bị này (vừa pushCloud xong trong vài giây gần đây).
        if(Date.now()-lastOwnPushAt<4000 && newVersion<=currentStateVersion+1)return;
        if(newVersion>currentStateVersion)showCloudUpdateBanner();
      })
      .subscribe();
  }catch(e){console.warn('Không bật được realtime cho class_state:',e);}
}
function unsubscribeClassRealtime(){
  try{if(classRealtimeChannel){sb.removeChannel(classRealtimeChannel);classRealtimeChannel=null;}}catch(e){}
}
function showCloudUpdateBanner(){
  let el=document.getElementById('cloudUpdateBanner');
  if(!el){
    el=document.createElement('div');
    el.id='cloudUpdateBanner';
    el.style.cssText='position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:9999;background:#1d4ed8;color:#fff;padding:10px 16px;border-radius:12px;box-shadow:0 10px 30px #0f172a33;display:flex;gap:10px;align-items:center;font-size:14px;max-width:92vw;';
    el.innerHTML='<span>🔄 Có cập nhật mới từ thiết bị khác cho lớp này.</span>';
    const btn=document.createElement('button');
    btn.textContent='Tải lại ngay';
    btn.className='btn small';
    btn.style.cssText='background:#fff;color:#1d4ed8;border:0;border-radius:8px;padding:6px 10px;font-weight:700;cursor:pointer;';
    btn.onclick=()=>refreshCloud(true);
    el.appendChild(btn);
    document.body.appendChild(el);
  }
  el.style.display='flex';
}
function hideCloudUpdateBanner(){const el=document.getElementById('cloudUpdateBanner');if(el)el.style.display='none';}

