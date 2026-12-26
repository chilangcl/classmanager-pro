/* ClassManager Pro — Student List, CRUD & Parent Contact Menu */


function renderStudents(){
 sanitizeStudentsPrivacy(state);
 const q=(document.getElementById('studentSearch')?.value||'').toLowerCase(),g=document.getElementById('studentGroup')?.value||'';
 let a=visibleStudents().filter(s=>(!q||`${s.code} ${s.name}`.toLowerCase().includes(q))&&(!g||String(s.group)===g));
 document.getElementById('studentsBody').innerHTML=a.length?a.map((s,i)=>`<tr><td>${i+1}</td><td><b>${esc(s.code)}</b></td><td>${esc(s.name)}</td><td>Tổ ${esc(s.group||'1')}</td><td class="student-row-actions">${isAdmin()?`<button class="btn small" onclick="openStudent('${esc(s.id)}')">✏️ Sửa</button><button class="btn secondary small" onclick="viewStudent('${esc(s.id)}')">👤 Hồ sơ 360°</button><button class="btn danger small" onclick="deleteStudent('${esc(s.id)}')">🗑️ Xóa</button>`:`<button class="btn secondary small" onclick="viewStudent('${esc(s.id)}')">👤 Hồ sơ 360°</button>`}</td></tr>`).join(''):`<tr><td colspan="5" class="empty">Chưa có học sinh. Thầy có thể tải mẫu Excel rồi nhập danh sách.</td></tr>`;
}
function openStudent(id=''){
 if(!canManageStudents()){alert('🔒 Chỉ GVCN được thêm hoặc sửa hồ sơ học sinh.');return}
 editingStudent=id||null;
 const s=state.students.find(x=>x.id===id)||{};
 document.getElementById('studentModalTitle').textContent=id?'Sửa học sinh':'Thêm học sinh';
 const codeEl=document.getElementById('sCode'),nameEl=document.getElementById('sName'),groupEl=document.getElementById('sGroup');
 if(codeEl)codeEl.value=s.code||'';
 if(nameEl)nameEl.value=s.name||'';
 if(groupEl)groupEl.value=s.group||'1';
 openModal('studentModal');
}
async function saveStudent(){
 const code=(document.getElementById('sCode')?.value||'').trim(),name=(document.getElementById('sName')?.value||'').trim();
 if(!code||!name){alert('Mã HS và họ tên là bắt buộc.');return}
 const group=(document.getElementById('sGroup')?.value||'1').trim()||'1';
 const obj={id:editingStudent||crypto.randomUUID(),code,name,group};
 const idx=state.students.findIndex(x=>x.id===editingStudent);
 if(idx>=0)state.students[idx]=obj;
 else{
   if(state.students.some(x=>String(x.code||'').toUpperCase()===code.toUpperCase())){alert('Mã học sinh đã tồn tại.');return}
   state.students.push(obj);
 }
 saveData();await pushCloud();log(`${editingStudent?'Cập nhật':'Thêm'} học sinh ${name}`);closeModal('studentModal');renderAll();
}
function viewStudent(id){
  if(!currentUser){alert('Vui lòng đăng nhập để xem Hồ sơ học sinh 360°.');return}
  showPage('profile');
  renderProfileSelectors(id);
}
// Chuẩn hóa số điện thoại về dạng dùng được cho liên kết tel: (giữ dấu + đầu số quốc tế nếu có, bỏ khoảng trắng/dấu gạch).
function telHref(phone){return 'tel:'+String(phone||'').trim().replace(/[^0-9+]/g,'')}
// Chuẩn hóa số điện thoại về dạng nội địa (0xxxxxxxxx) để tạo liên kết Zalo — zalo.me chỉ nhận đúng định dạng này.
function zaloDigits(phone){
  let d=String(phone||'').trim().replace(/[^0-9+]/g,'');
  if(d.startsWith('+84'))d='0'+d.slice(3);
  else if(d.startsWith('84')&&d.length>9)d='0'+d.slice(2);
  return d;
}
function zaloHref(phone){return 'https://zalo.me/'+zaloDigits(phone)}
// Sao chép số điện thoại vào bộ nhớ tạm — dùng làm phương án chắc chắn hoạt động khi không có ứng dụng gọi nào phù hợp
// (ví dụ máy tính không cài Zalo, hoặc trình duyệt đưa ra hộp thoại "Mở bằng" với các ứng dụng không hỗ trợ gọi số điện thoại như Zoom).
async function copyPhoneNumber(phone,btn){
  const text=String(phone||'').trim();
  if(!text)return;
  try{
    if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(text)}
    else{
      const ta=document.createElement('textarea');
      ta.value=text;ta.style.position='fixed';ta.style.opacity='0';
      document.body.appendChild(ta);ta.focus();ta.select();
      document.execCommand('copy');document.body.removeChild(ta);
    }
    if(btn){const old=btn.textContent;btn.textContent='✅ Đã chép';setTimeout(()=>{btn.textContent=old},1500)}
  }catch(e){alert('Không sao chép được. Số điện thoại: '+text)}
}
window.copyPhoneNumber=copyPhoneNumber;
// Mở hộp thoại "Liên lạc": liệt kê SĐT học sinh và SĐT phụ huynh, cho phép Gọi (trình quay số máy/điện thoại),
// mở Zalo tới đúng số đó, hoặc sao chép số để dán vào ứng dụng khác.
function openContactMenu(id){
  if(!isAdmin()){alert('🔒 Chỉ GVCN được sử dụng tính năng liên lạc.');return}
  const s=(state.students||[]).find(x=>String(x.id)===String(id));
  const body=document.getElementById('contactModalBody');
  if(!s||!body){alert('Không tìm thấy dữ liệu học sinh.');return}
  const rows=[
    {label:'📱 Học sinh',name:s.name||'',phone:s.phone||''},
    {label:'👪 Phụ huynh'+(s.parent?' · '+esc(s.parent):''),name:s.parent||s.name||'',phone:s.parentPhone||''}
  ];
  body.innerHTML=`<div class="mini" style="margin-bottom:10px">${esc(s.name||'')} · ${esc(s.code||'')}</div><div class="contact-list">${rows.map(r=>{
    const phone=String(r.phone||'').trim();
    if(!phone)return `<div class="contact-row"><div><b>${esc(r.label)}</b><div class="mini">Chưa cập nhật số điện thoại</div></div></div>`;
    return `<div class="contact-row"><div><b>${esc(r.label)}</b><div class="mini">${esc(phone)}</div><div class="contact-row-actions"><a class="btn small" href="${esc(telHref(phone))}" onclick="closeModal('contactModal')">📞 Gọi</a><a class="btn secondary small" href="${esc(zaloHref(phone))}" target="_blank" rel="noopener">💬 Zalo</a><button class="btn secondary small" type="button" onclick="copyPhoneNumber('${esc(phone)}',this)">📋 Chép số</button></div></div></div>`;
  }).join('')}</div>${(!s.phone&&!s.parentPhone)?'<div class="footer-note">Thầy/cô có thể bổ sung số điện thoại ở màn hình Sửa học sinh.</div>':'<div class="footer-note">Nút "📞 Gọi" dùng trình quay số của máy/điện thoại. Nếu trình duyệt hiện hộp thoại "Mở bằng" và chọn một ứng dụng không hỗ trợ gọi điện (ví dụ Zoom) không có phản hồi, hãy dùng nút "💬 Zalo" hoặc "📋 Chép số" rồi dán vào ứng dụng gọi mà thầy/cô muốn dùng.</div>'}`;
  openModal('contactModal');
}
window.openContactMenu=openContactMenu;
async function deleteStudent(id){
  if(!isAdmin()){alert('Chỉ GVCN/Admin được phép xóa học sinh.');return}
  const s=state.students.find(x=>x.id===id);
  if(!s){alert('Không tìm thấy học sinh cần xóa.');return}
  const relatedAttendance=Object.values(state.attendance||{}).filter(x=>x.studentId===id).length;
  const relatedScores=Object.values(state.scores||{}).filter(x=>x&&typeof x==='object'&&x.studentId===id).length;
  const relatedConduct=(state.conduct||[]).filter(x=>x.studentId===id).length;
  const ok=confirm(`XÓA HỌC SINH\n\n${s.code} - ${s.name}\n\nHệ thống sẽ xóa hồ sơ học sinh và các dữ liệu liên quan đã lưu trong hồ sơ lớp (điểm danh, học tập, rèn luyện của em này).\n\nBạn có chắc chắn muốn xóa không?`);
  if(!ok)return;
  const oldState=JSON.stringify(state);
  state.students=state.students.filter(x=>x.id!==id);
  if(state.attendance && typeof state.attendance==='object'){
    Object.keys(state.attendance).forEach(k=>{
      if(state.attendance[k]?.id===id) delete state.attendance[k];
    });
  }
  if(state.scores && typeof state.scores==='object'){
    Object.keys(state.scores).forEach(k=>{
      // Điểm được lưu theo khóa HKI_<studentId>, HKII_<studentId>, CA_NAM_<studentId>.
      if(k.endsWith('_'+id)) delete state.scores[k];
    });
  }
  state.conduct=(state.conduct||[]).filter(x=>x.studentId!==id);
  // Giữ nhật ký hoạt động để không mất dấu vết thao tác; chỉ xóa dữ liệu gắn trực tiếp với học sinh.
  log(`Xóa học sinh ${s.code} - ${s.name}`);
  saveData();
  const cloudResult=await pushCloud();
  if(cloudResult===false){
    // Không để giao diện mất dữ liệu khi đồng bộ cloud thất bại.
    try{state=JSON.parse(oldState);saveData();renderAll();}catch(e){}
    alert('❌ Không xóa được trên Supabase vì lỗi đồng bộ. Dữ liệu đã được phục hồi trên trình duyệt.');
    return;
  }
  closeModal('studentModal');
  renderAll();
  alert(`✅ Đã xóa ${s.code} - ${s.name}.`);
}
