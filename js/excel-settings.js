/* ClassManager Pro — Excel Import/Export, Backup, Student Profile 360° & Settings */

function csvCell(v){v=String(v??'');return `"${v.replace(/"/g,'""')}"`}
function downloadTemplate(){
  if(!isAdmin()){alert('🔒 Chỉ GVCN/Admin được tải mẫu Excel.');return}
  if(!window.XLSX){alert('Thư viện Excel chưa tải được. Hãy kiểm tra Internet và tải lại trang.');return}
  const headers=[['STT','Mã HS','Họ và tên','Tổ']];
  const ws=XLSX.utils.aoa_to_sheet(headers);
  ws['!cols']=[{wch:7},{wch:16},{wch:30},{wch:10}];
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'DanhSachHocSinh');
  XLSX.writeFile(wb,'Mau_Danh_Sach_Hoc_Sinh_'+(state.settings?.className||'12A8')+'.xlsx');
}
async function importExcel(e){
  if(!isAdmin()){alert('🔒 Chỉ GVCN/Admin được nhập Excel.');if(e?.target)e.target.value='';return}
  const file=e.target.files[0];
  if(!file)return;
  const resultEl=document.getElementById('importResult');
  resultEl.textContent='Đang đọc file...';
  try{
    if(!window.XLSX) throw new Error('Thư viện Excel chưa tải được. Hãy kiểm tra Internet và tải lại trang.');
    const ext=(file.name.split('.').pop()||'').toLowerCase();
    let rows=[];
    if(ext==='xlsx'||ext==='xls'){
      const buf=await file.arrayBuffer();
      const wb=XLSX.read(buf,{type:'array',cellDates:true});
      const sheetName=wb.SheetNames.find(n=>/danh|hoc sinh|học sinh|mẫu|data|sheet/i.test(n))||wb.SheetNames[0];
      if(!sheetName) throw new Error('File Excel không có trang tính.');
      const ws=wb.Sheets[sheetName];
      rows=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:false,blankrows:false});
    }else if(ext==='csv'){
      const text=await file.text();
      rows=parseCSV(text.replace(/^\uFEFF/,''));
    }else{
      throw new Error('Định dạng không hỗ trợ. Hãy chọn file .xlsx, .xls hoặc .csv.');
    }
    if(!rows.length||rows.length<2) throw new Error('Không tìm thấy dữ liệu học sinh trong file.');

    const clean=v=>String(v??'').replace(/\u00a0/g,' ').trim();
    const norm=s=>clean(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[^a-z0-9]+/g,' ' ).trim();
    const headers=rows[0].map(clean);
    const mapHeader={};
    headers.forEach((h,i)=>{if(h)mapHeader[norm(h)]=i});
    const findCol=(...names)=>{for(const n of names){const i=mapHeader[norm(n)];if(i!==undefined)return i}return -1};
    const cSTT=findCol('STT','Số thứ tự','So thu tu');
    const cCode=findCol('Mã HS','Mã học sinh','Ma HS','Ma hoc sinh','Mã số học sinh','Mã định danh');
    const cName=findCol('Họ và tên','Họ tên','Họ tên học sinh','Ho va ten','Ho ten','Ho ten hoc sinh');
    const cGroup=findCol('Tổ','To','Tổ học sinh','To hoc sinh');

    if(cName<0) throw new Error('Không tìm thấy cột "Họ và tên". Hãy dùng file mẫu của phần mềm hoặc đặt đúng tên cột.');

    const cell=(r,c)=>c>=0?clean(r[c]):'';
    sanitizeStudentsPrivacy(state);
    let errors=[], seenCodes=new Set(), parsedRows=[];
    rows.slice(1).forEach((r,idx)=>{
      const rowNo=idx+2;
      const name=cell(r,cName);
      if(!name)return;
      let code=cell(r,cCode);
      const stt=cell(r,cSTT);
      if(!code) code=stt?`HS${String(stt).replace(/\D/g,'').padStart(3,'0')}`:`HS${String(state.students.length+parsedRows.length+1).padStart(3,'0')}`;
      code=code.toUpperCase().replace(/\s+/g,'');
      if(seenCodes.has(code)){errors.push(`Dòng ${rowNo}: trùng Mã HS ${code} trong file Excel.`);return}
      seenCodes.add(code);
      const rawGroup=String(cell(r,cGroup)||'1').replace(/\D/g,'')||'1';
      if(!['1','2','3','4'].includes(rawGroup)) errors.push(`Dòng ${rowNo}: Tổ "${cell(r,cGroup)}" không hợp lệ (chỉ 1-4).`);
      parsedRows.push({rowNo,code,name,group:['1','2','3','4'].includes(rawGroup)?rawGroup:'1'});
    });
    if(!parsedRows.length) throw new Error('Không có dòng học sinh hợp lệ nào để nhập.');

    // Kiểm tra trùng Mã HS trên TOÀN HỆ THỐNG (tất cả các lớp khác)
    if(typeof checkStudentCodesUniqueGlobal==='function'){
      resultEl.textContent='⏳ Đang kiểm tra trùng Mã HS trên toàn hệ thống...';
      const globalCheck=await checkStudentCodesUniqueGlobal(parsedRows.map(x=>x.code),{
        excludeStateKey:currentStateKey,
        skipLocal:true
      });
      if(!globalCheck.ok){
        // Loại bỏ các xung đột trùng với chính student_id đã có trong lớp hiện tại (trường hợp lên lớp cùng id)
        const myIds=new Set((state.students||[]).map(s=>String(s.id)));
        const realConflicts=globalCheck.conflicts.filter(c=>!myIds.has(String(c.student_id)));
        if(realConflicts.length){
          const msg=formatStudentCodeConflicts(realConflicts,8);
          resultEl.textContent='❌ Đã hủy nhập file do có Mã HS trùng với lớp khác trên hệ thống. Vui lòng đổi sang mã khác trong file Excel rồi nhập lại.';
          alert(msg);
          return;
        }
      }
    }

    let count=0;
    parsedRows.forEach(item=>{
      const s={id:crypto.randomUUID(),code:item.code,name:item.name,group:item.group};
      const idxExisting=state.students.findIndex(x=>String(x.code||'').toUpperCase()===item.code);
      if(idxExisting>=0){s.id=state.students[idxExisting].id;state.students[idxExisting]=s}else state.students.push(s);
      count++;
    });
    saveData();
    const cloudResult=await pushCloud();
    log(`Nhập/cập nhật ${count} học sinh từ ${file.name}`);
    let msg=`✅ Đã nhập/cập nhật ${count} học sinh từ ${file.name} (chỉ lưu Mã HS, Họ và tên, Tổ).`;
    if(errors.length)msg+=` ⚠️ ${errors.length} cảnh báo: ${errors.slice(0,5).join(' | ')}${errors.length>5?' ...':''}`;
    if(cloudResult===false)msg+=' Dữ liệu đã lưu trên trình duyệt nhưng chưa đồng bộ được Supabase.';
    resultEl.textContent=msg;
    renderAll();
  }catch(err){
    console.error(err);
    resultEl.textContent=`❌ Không nhận được file: ${err.message||err}`;
  }finally{e.target.value=''}
}
function parseCSV(text){const rows=[];let row=[],cell='',q=false;for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];if(c==='"'&&q&&n==='"'){cell+='"';i++;continue}if(c==='"'){q=!q;continue}if(c===','&&!q){row.push(cell);cell='';continue}if((c==='\n'||c==='\r')&&!q){if(c==='\r'&&n==='\n')i++;row.push(cell);cell='';if(row.some(x=>x!==''))rows.push(row);row=[];continue}cell+=c}if(cell!==''||row.length){row.push(cell);rows.push(row)}return rows}
function exportStudentsCSV(){if(!isAdmin()){alert('🔒 Chỉ GVCN được xuất danh sách học sinh.');return}const rows=[['Mã HS','Họ và tên','Tổ'],...visibleStudents().map(s=>[s.code,s.name,s.group])];downloadBlob('\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\n'),'Danh_sach_'+(state.settings?.className||'12A8')+'.csv','text/csv;charset=utf-8')}
function exportBackup(){if(!isAdmin()){alert('🔒 Chỉ GVCN được sao lưu dữ liệu.');return}sanitizeStudentsPrivacy(state);downloadBlob(JSON.stringify(state,null,2),'Backup_'+(state.settings?.className||'12A8')+'_'+today()+'.json','application/json')}
async function importBackup(e){if(!isAdmin()){alert('🔒 Chỉ GVCN được khôi phục dữ liệu.');if(e?.target)e.target.value='';return}const file=e.target.files[0];if(!file)return;const r=new FileReader();r.onload=async ev=>{try{const x=JSON.parse(ev.target.result);if(!x.students||!x.settings)throw Error();if(!confirm('Khôi phục sẽ thay thế dữ liệu hiện tại. Tiếp tục?'))return;sanitizeStudentsPrivacy(x);state=x;saveData();await pushCloud();renderAll();alert('Đã khôi phục dữ liệu.')}catch(err){alert('File sao lưu không hợp lệ.')}};r.readAsText(file);e.target.value=''}
function downloadBlob(content,name,type){const blob=new Blob([content],{type}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500)}

function renderProfileSelectors(selectedId=''){
  const el=document.getElementById('profileStudent');
  if(!el)return;

  const old=selectedId || el.value || '';
  const students=visibleStudents()
    .slice()
    .sort((a,b)=>String(a.code||'').localeCompare(String(b.code||''),undefined,{numeric:true,sensitivity:'base'}));

  el.innerHTML='<option value="">-- Chọn học sinh --</option>'+
    students.map(s=>`<option value="${s.id}">${esc(s.code)} - ${esc(s.name)}</option>`).join('');

  let target='';
  if(old && students.some(s=>String(s.id)===String(old))) target=old;
  else if(students.length) target=students[0].id;

  el.value=target;
  renderProfile();
}
function renderProfile(){
  const el=document.getElementById('profileStudent');
  const box=document.getElementById('profileContent');
  if(!el||!box)return;

  const id=el.value;
  if(!id){
    box.innerHTML='<div class="empty">Chưa có học sinh để hiển thị hồ sơ 360°.</div>';
    return;
  }

  try{
    const s=(state.students||[]).find(x=>String(x.id)===String(id));
    if(!s){
      box.innerHTML='<div class="empty">Không tìm thấy dữ liệu học sinh đã chọn.</div>';
      return;
    }

    const z=attendanceCounts(id)||{present:0,late:0,excused:0,absent:0};
    const p=Number(conductPoints(id)||0);
    const a1=avgScore(id,'HKI');
    const a2=avgScore(id,'HKII');
    const ay=avgScore(id,'CA_NAM');
    const rules=getConductRules()||{good:96,fair:90,pass:85};
    const cur=studentPeriodConduct(id,'week')||{score:0,label:'Chưa xếp loại'};
    const events=(state.conduct||[]).filter(x=>String(x.studentId)===String(id)).slice().reverse();
    const alerts=(typeof getStudentAlerts==='function'?getStudentAlerts():[])||[];
    const studentAlert=alerts.find(x=>x&&x.s&&String(x.s.id)===String(id));

    box.innerHTML=`
      <div class="grid two">
        <div>
          <h2>${esc(s.name||'Chưa có tên')}</h2>
          <p class="muted">Mã HS: <b>${esc(s.code||'Chưa có mã')}</b> · Tổ <b>${esc(s.group||'Chưa phân tổ')}</b></p>
          <div class="mini" style="margin-top:8px">🔒 Hồ sơ tuân thủ quy định bảo mật thông tin cá nhân trên không gian mạng (chỉ lưu Mã HS, Họ và tên, Tổ).</div>
        </div>
        <div>
          <h3>📌 Trạng thái 360°</h3>
          <div class="kpi-list">
            <div class="kpi-row"><span>Hạnh kiểm hiện tại</span><b>${Number(cur.score||0).toFixed(1)} · ${esc(cur.label||'Chưa xếp loại')}</b></div>
            <div class="kpi-row"><span>Rèn luyện tích lũy</span><b>${p.toFixed(1)}</b></div>
            <div class="kpi-row"><span>Cần quan tâm</span><b>${studentAlert&&studentAlert.reasons&&studentAlert.reasons.length?esc(studentAlert.reasons.join('; ')):'Không có cảnh báo'}</b></div>
          </div>
        </div>
      </div>

      <hr style="border:0;border-top:1px solid var(--border);margin:20px 0">

      <div class="grid two">
        <div>
          <h3>📅 Chuyên cần</h3>
          <div class="kpi-list">
            <div class="kpi-row"><span>Có mặt</span><b>${Number(z.present||0)}</b></div>
            <div class="kpi-row"><span>Đi muộn</span><b>${Number(z.late||0)}</b></div>
            <div class="kpi-row"><span>Nghỉ có phép</span><b>${Number(z.excused||0)}</b></div>
            <div class="kpi-row"><span>Nghỉ không phép</span><b>${Number(z.absent||0)}</b></div>
          </div>
        </div>
        <div>
          <h3>📈 Kết quả theo giai đoạn</h3>
          <div class="kpi-list">
            <div class="kpi-row"><span>Học kì 1</span><b>${a1===null||a1===undefined?'Chưa có':Number(a1).toFixed(2)}</b></div>
            <div class="kpi-row"><span>Học kì 2</span><b>${a2===null||a2===undefined?'Chưa có':Number(a2).toFixed(2)}</b></div>
            <div class="kpi-row"><span>Cả năm</span><b>${ay===null||ay===undefined?'Chưa có':Number(ay).toFixed(2)}</b></div>
            <div class="mini">Ngưỡng hạnh kiểm: Tốt ≥ ${Number(rules.good)}, Khá ≥ ${Number(rules.fair)}, Đạt ≥ ${Number(rules.pass)}</div>
          </div>
        </div>
      </div>

      <hr style="border:0;border-top:1px solid var(--border);margin:20px 0">

      <h3>📝 Lịch sử rèn luyện</h3>
      ${events.length?`
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Ngày</th><th>Loại</th><th>Nội dung</th><th>Điểm</th><th>Trạng thái</th></tr></thead>
            <tbody>${events.map(x=>`<tr>
              <td>${fmtDate(x.date||'')}</td>
              <td>${esc(x.type||'')}</td>
              <td>${esc(x.content||'')}</td>
              <td>${Number(x.points||0)>=0?'+':''}${Number(x.points||0)}</td>
              <td>${esc(x.status||'')}</td>
            </tr>`).join('')}</tbody>
          </table>
        </div>`
        :'<div class="empty">Chưa có dữ liệu rèn luyện.</div>'}
    `;
  }catch(err){
    console.error('Lỗi hiển thị Hồ sơ 360°:',err);
    box.innerHTML='<div class="empty">Không thể hiển thị hồ sơ 360°. Vui lòng tải lại dữ liệu hoặc chọn lại học sinh.</div>';
  }
}
function renderConductRulesSettings(){
  const rules=getConductRules();
  const goodEl=document.getElementById('setGoodScore'),fairEl=document.getElementById('setFairScore'),passEl=document.getElementById('setPassScore'),baseEl=document.getElementById('setConductBase');
  if(goodEl)goodEl.value=rules.good;
  if(fairEl)fairEl.value=rules.fair;
  if(passEl)passEl.value=rules.pass;
  if(baseEl)baseEl.value=rules.base;
  const s=state?.settings||{};
  const teacherEl=document.getElementById('setTeacher'),classEl=document.getElementById('setClass'),yearEl=document.getElementById('setYear'),groupsEl=document.getElementById('setGroups');
  if(teacherEl)teacherEl.value=s.teacher??teacherEl.value;
  if(classEl)classEl.value=s.className??classEl.value;
  if(yearEl)yearEl.value=s.year??yearEl.value;
  if(groupsEl)groupsEl.value=s.groups??groupsEl.value;
}
async function saveConductRules(){if(!isAdmin()){alert('🔒 Chỉ GVCN được thay đổi nguyên tắc.');return}const good=Number(document.getElementById('setGoodScore')?.value),fair=Number(document.getElementById('setFairScore')?.value),pass=Number(document.getElementById('setPassScore')?.value),base=Number(document.getElementById('setConductBase')?.value);if(![good,fair,pass,base].every(Number.isFinite)){alert('⚠️ Vui lòng nhập đủ các chỉ số hợp lệ.');return}if(!(good>=fair&&fair>=pass)){alert('⚠️ Ngưỡng phải theo thứ tự Tốt ≥ Khá ≥ Đạt.');return}if(base<0){alert('⚠️ Điểm khởi đầu không được âm.');return}state.settings=state.settings||{};state.settings.conductRules={base,good,fair,pass};saveData();const ok=await pushCloud();const st=document.getElementById('conductRulesStatus');if(st){st.style.display='block';st.className='notice '+(ok===false?'':'ok');st.textContent=ok===false?'⚠️ Đã lưu trên thiết bị nhưng chưa đồng bộ Supabase.':'✅ Đã lưu nguyên tắc xếp hạnh kiểm.'}renderAll()}
async function resetConductRules(){if(!isAdmin())return;if(!confirm('Khôi phục mặc định: Tốt ≥96; Khá ≥90; Đạt ≥85; điểm khởi đầu 100?'))return;state.settings=state.settings||{};state.settings.conductRules={base:100,good:96,fair:90,pass:85};saveData();renderConductRulesSettings();const ok=await pushCloud();const st=document.getElementById('conductRulesStatus');if(st){st.style.display='block';st.className='notice ok';st.textContent=ok===false?'⚠️ Đã khôi phục trên thiết bị nhưng chưa đồng bộ Supabase.':'✅ Đã khôi phục mặc định.'}renderAll()}
async function saveSettings(){if(!isSystemAdmin()){alert('🔒 Chỉ Admin hệ thống được thay đổi thông tin lớp.');return}state.settings.teacher=document.getElementById('setTeacher').value;state.settings.className=document.getElementById('setClass').value;state.settings.year=document.getElementById('setYear').value;state.settings.groups=Number(document.getElementById('setGroups').value);state.settings.conductRules=getConductRules();saveData();await pushCloud();renderConductRulesSettings();alert('Đã lưu cài đặt.')}
async function resetAttendanceOnly(){
  if(!isAdmin()){alert('🔒 Chỉ GVCN được reset điểm danh.');return}
  const className=currentClass?.class_name||state.settings?.className||'lớp đang chọn';
  const ok1=confirm(`🔄 RESET ĐIỂM DANH\n\nLớp: ${className}\n\nThao tác này sẽ xóa toàn bộ dữ liệu: Có mặt, Đi muộn, Nghỉ có phép, Nghỉ không phép.\n\nKHÔNG xóa: danh sách học sinh, tài khoản học sinh, sơ đồ chỗ ngồi, rèn luyện, hạnh kiểm và cài đặt lớp.\n\nThầy có muốn tiếp tục không?`);
  if(!ok1)return;
  const ok2=confirm(`⚠️ XÁC NHẬN LẦN CUỐI\n\nThầy chắc chắn muốn đưa điểm danh của ${className} về trạng thái ban đầu (chưa có dữ liệu) chứ?`);
  if(!ok2)return;
  const oldAttendance=state.attendance;
  const oldAttendanceLocks=state.attendanceLocks;
  state.attendance={};
  state.attendanceLocks={};
  const saved=await pushCloud();
  if(!saved){
    state.attendance=oldAttendance;
    state.attendanceLocks=oldAttendanceLocks;
    saveData();
    return;
  }
  renderAll();
  alert(`✅ Đã reset điểm danh của ${className}.\n\nDanh sách học sinh và các dữ liệu khác vẫn được giữ nguyên.`);
}
async function resetAll(){if(!isSystemAdmin())return;if(confirm('XÓA TOÀN BỘ dữ liệu của lớp đang chọn? Hãy sao lưu trước.')){localStorage.removeItem(dataKey());state=seed();state.settings.className=currentClass?.class_name||state.settings.className;state.settings.year=currentClass?.year||state.settings.year;saveData();await pushCloud();renderAll();alert('Đã xóa dữ liệu của lớp đang chọn.')}}
