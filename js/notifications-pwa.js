/* ClassManager Pro — Smart/Digital Modules, RBAC v7, Notifications, Biometric & Remember Login */

(function(){
  const oldSmartAccess=window.showPage;
  // Helpers
  function periodLabel(period){const n=academicWeekNumber(today())||1; if(period==='week')return `Tuần ${n}`; if(period==='month')return `Tháng ${today().slice(5,7)}/${today().slice(0,4)}`; if(period==='hki')return 'Học kỳ I'; if(period==='hkii')return 'Học kỳ II'; return 'Cả năm';}
  function rangeFor(period){ if(period==='week')return periodRange('week',academicWeekNumber(today())||1); if(period==='month')return periodRange('month',today().slice(0,7)); return periodRange(period,''); }
  function recordsInRange(range){if(!range)return [];return (state.conduct||[]).filter(x=>x.status==='approved'&&x.date>=range.start&&x.date<=range.end)}
  function attendanceInRange(range){if(!range)return [];return Object.values(state.attendance||{}).filter(x=>x.date>=range.start&&x.date<=range.end)}
  function scoreForStudent(sid,range){const r=getConductRules();return r.base+recordsInRange(range).filter(x=>x.studentId===sid).reduce((a,x)=>a+Number(x.points||0),0)}
  function smartStudentOptions(){const arr=visibleStudents();return arr.map(s=>`<option value="${esc(s.id)}">${esc(s.code)} · ${esc(s.name)}</option>`).join('')}
  window.renderSmartModule=function(){
    if(!isAdmin())return; const students=visibleStudents(),rules=getConductRules();
    const range=rangeFor('week'), cond=recordsInRange(range), att=attendanceInRange(range), alerts=getStudentAlerts();
    const avg=students.length?students.reduce((a,s)=>a+scoreForStudent(s.id,range),0)/students.length:0;
    const k=document.getElementById('smartKpis'); if(k)k.innerHTML=[['👨‍🎓','Sĩ số',students.length],['👥','Số tổ',state.settings?.groups||4],['⭐','Điểm RL TB tuần',avg.toFixed(1)],['⚠️','Cần quan tâm',alerts.length],['📝','Ghi nhận RL tuần',cond.length]].map(x=>`<div class="card stat"><div class="label">${x[0]} ${x[1]}</div><div class="value">${x[2]}</div></div>`).join('');
    const al=document.getElementById('smartAttentionList'); if(al)al.innerHTML=alerts.length?alerts.slice(0,12).map(x=>`<div class="attention-item"><span><b>${esc(x.s.name)}</b><div class="mini">${esc(x.reasons.join(' · '))}</div></span><button class="btn small secondary" onclick="viewStudent('${esc(x.s.id)}')">Hồ sơ</button></div>`).join(''):'<div class="empty">Hiện chưa có học sinh vượt ngưỡng cảnh báo.</div>';
    const tr=document.getElementById('smartTrend'); if(tr){const groups={};students.forEach(s=>{const g=s.group||'Chưa xếp';groups[g]=groups[g]||[];groups[g].push(scoreForStudent(s.id,range))});tr.innerHTML=Object.entries(groups).map(([g,vals])=>{const a=vals.reduce((x,y)=>x+y,0)/vals.length;return `<div style="margin:10px 0"><div class="kpi-row"><b>Tổ ${esc(g)}</b><span>${a.toFixed(1)}</span></div><div class="progress"><span style="width:${Math.max(0,Math.min(100,a))}%"></span></div></div>`}).join('')||'<div class="empty">Chưa có dữ liệu.</div>';}
    const ts=document.getElementById('timelineStudent'),cs=document.getElementById('commentStudent'); if(ts&&cs){const html=smartStudentOptions();ts.innerHTML=html;cs.innerHTML=html;if(!ts.value&&students[0])ts.value=students[0].id;if(!cs.value&&students[0])cs.value=students[0].id;}
    renderStudentTimeline(); renderDigitalModule();
  };
  window.refreshSmartModule=function(){renderSmartModule();alert('✅ Đã làm mới phân tích thông minh.');};
  window.renderStudentTimeline=function(){const host=document.getElementById('studentTimeline');const sid=document.getElementById('timelineStudent')?.value;const days=Number(document.getElementById('timelineRange')?.value||30);if(!host||!sid)return;const cutoff=new Date();cutoff.setDate(cutoff.getDate()-days);const isoCut=isoDate(cutoff);const s=state.students.find(x=>x.id===sid)||{};const items=[];Object.values(state.attendance||{}).filter(x=>(x.studentId||x.id)===sid&&x.date>=isoCut).forEach(x=>items.push({date:x.date,title:'Chuyên cần',detail:x.status==='present'?'Có mặt':x.status==='late'?'Đi muộn':x.status==='excused'?'Nghỉ có phép':'Nghỉ không phép'}));(state.conduct||[]).filter(x=>x.studentId===sid&&x.status==='approved'&&x.date>=isoCut).forEach(x=>items.push({date:x.date,title:x.points>0?'Khen thưởng':'Vi phạm / nhắc nhở',detail:`${Number(x.points).toFixed(1)} điểm · ${x.content||x.type||''}`}));items.sort((a,b)=>String(b.date).localeCompare(String(a.date)));host.innerHTML=items.length?items.map(x=>`<div class="timeline-item"><div class="timeline-date">${fmtDate(x.date)}</div><div><div class="timeline-dot">${esc(x.title)}</div><div>${esc(x.detail)}</div></div></div>`).join(''):`<div class="empty">Chưa có hoạt động trong khoảng thời gian đã chọn cho ${esc(s.name||'học sinh')}.</div>`;};
  // Rate limit phía client dùng chung cho cả 3 nút AI của "Phân tích thông minh" — bổ sung
  // cho rate limit phía server trong Edge Function, tránh bấm dồn dập tốn quota Gemini.
  let smartAiCooldownUntil=0;
  const SMART_AI_COOLDOWN_MS=6000;
  async function callAIForPhase(question,opts){
    if(!isAdmin())throw new Error('Chỉ GVCN/Admin được sử dụng AI.');
    const now=Date.now();
    if(now<smartAiCooldownUntil)throw new Error(`Vui lòng đợi khoảng ${Math.ceil((smartAiCooldownUntil-now)/1000)} giây trước khi gọi AI thật tiếp.`);
    const o=typeof opts==='string'?{studentId:opts}:(opts||{});
    // Chỉ gửi câu hỏi thô + gợi ý; server tự dựng dữ liệu & prompt (trước đây prompt dài bị cắt ở 1200 ký tự).
    const extra={question:question+' Trả lời bằng văn bản thuần, không Markdown, nêu kết quả chính trước rồi mới phân tích.',mode:o.mode||'ask'};
    if(o.studentId)extra.studentId=String(o.studentId);
    if(o.period)extra.period=o.period;
    try{
      const body=await window.requestAssistantAI(extra);
      smartAiCooldownUntil=Date.now()+SMART_AI_COOLDOWN_MS;
      return cleanAIText(window.assistantAnswerText(body));
    }catch(e){
      const err=new Error(e?.message||String(e));err.code=e?.code;throw err;
    }
  }

  /* ---- Rule-based dự phòng cho "Phân tích thông minh" (không Supabase, không API key, không tốn phí) ----
     Dùng khi Gemini lỗi/hết quota/mất phiên đăng nhập, để GVCN vẫn có số liệu dùng ngay. */
  function ruleBasedPeriodFallback(period){
    const label=periodLabel(period),range=rangeFor(period),students=visibleStudents();
    const att=attendanceInRange(range),cond=recordsInRange(range);
    let present=0,late=0,excused=0,absent=0;
    att.forEach(x=>{if(x.status==='present')present++;else if(x.status==='late')late++;else if(x.status==='excused')excused++;else if(x.status==='absent')absent++;});
    const scored=students.map(s=>({s,score:scoreForStudent(s.id,range)}));
    const dist={'Tốt':0,'Khá':0,'Đạt':0,'Chưa đạt':0};
    scored.forEach(x=>{const g=gradeFromScore(x.score);if(dist[g]!==undefined)dist[g]++;});
    const sortedDesc=scored.slice().sort((a,b)=>b.score-a.score);
    const top=sortedDesc.slice(0,3),bottom=sortedDesc.slice(-3).reverse();
    const alerts=(typeof getStudentAlerts==='function')?getStudentAlerts().slice(0,8):[];
    const lines=[
      `${label} · Lớp ${state.settings?.className||''}: sĩ số ${students.length} học sinh.`,
      `Chuyên cần trong giai đoạn: có mặt ${present}, đi muộn ${late}, nghỉ có phép ${excused}, nghỉ không phép ${absent} (${cond.length} bản ghi rèn luyện đã duyệt).`,
      `Xếp loại rèn luyện trong giai đoạn: Tốt ${dist['Tốt']}, Khá ${dist['Khá']}, Đạt ${dist['Đạt']}, Chưa đạt ${dist['Chưa đạt']}.`
    ];
    if(top.length)lines.push('Điểm cao nhất: '+top.map(x=>`${x.s.name} (${x.score.toFixed(1)})`).join(', ')+'.');
    if(bottom.length)lines.push('Điểm thấp nhất: '+bottom.map(x=>`${x.s.name} (${x.score.toFixed(1)})`).join(', ')+'.');
    lines.push(alerts.length?`Học sinh cần quan tâm (theo ngưỡng cảnh báo chung): ${alerts.map(x=>x.s.name).join(', ')}.`:'Hiện chưa có học sinh vượt ngưỡng cảnh báo.');
    lines.push('⚠️ Đây là dữ liệu tổng hợp tự động (rule-based), chưa có nhận định/đề xuất chuyên sâu như AI thật.');
    return lines.join('\n');
  }
  function ruleBasedCommentFallback(sid){
    const s=state.students.find(x=>x.id===sid);if(!s)return 'Không tìm thấy học sinh để tổng hợp.';
    const a=attendanceCounts(sid),score=getConductRules().base+conductPoints(sid),grade=gradeFromScore(score);
    let text=`${s.name} (${s.code||''}) — chuyên cần: có mặt ${a.present||0}, đi muộn ${a.late||0}, nghỉ có phép ${a.excused||0}, nghỉ không phép ${a.absent||0}. Điểm rèn luyện hiện tại ${score.toFixed(1)}, xếp loại ${grade}.`;
    text+=(grade==='Tốt'||grade==='Khá')?' Học sinh duy trì nền nếp tốt, cần tiếp tục phát huy.':' Học sinh cần được nhắc nhở, hỗ trợ thêm để cải thiện chuyên cần và rèn luyện.';
    text+='\n⚠️ Đây là nhận xét mẫu tổng hợp tự động (rule-based) — AI thật hiện chưa khả dụng, thầy nên chỉnh sửa thêm trước khi dùng.';
    return text;
  }
  function ruleBasedReportFallback(type){
    const label=periodLabel(type),range=rangeFor(type),students=visibleStudents();
    const rows=students.map(s=>{const att=attendanceCountsInRange(s.id,range||{start:'0000-01-01',end:'9999-12-31'});const score=range?scoreForStudent(s.id,range):getConductRules().base;return {s,att,score,grade:gradeFromScore(score)};});
    const boys=students.filter(s=>normalizeGenderValue(s.gender)==='nam').length,girls=students.filter(s=>normalizeGenderValue(s.gender)==='nu').length;
    let present=0,late=0,excused=0,absent=0;
    rows.forEach(r=>{present+=r.att.present||0;late+=r.att.late||0;excused+=r.att.excused||0;absent+=r.att.absent||0;});
    const dist={'Tốt':0,'Khá':0,'Đạt':0,'Chưa đạt':0};
    rows.forEach(r=>{if(dist[r.grade]!==undefined)dist[r.grade]++;});
    const sortedDesc=rows.slice().sort((a,b)=>b.score-a.score);
    const top=sortedDesc.slice(0,5),bottom=sortedDesc.slice(-5).reverse();
    const alerts=(typeof getStudentAlerts==='function')?getStudentAlerts().slice(0,8):[];
    const lines=[
      `BÁO CÁO ${label.toUpperCase()} (tổng hợp tự động - rule-based)`,
      `Sĩ số: ${students.length} học sinh.`,
      `Chuyên cần: có mặt ${present}, đi muộn ${late}, nghỉ có phép ${excused}, nghỉ không phép ${absent}.`,
      `Rèn luyện: Tốt ${dist['Tốt']}, Khá ${dist['Khá']}, Đạt ${dist['Đạt']}, Chưa đạt ${dist['Chưa đạt']}.`,
      top.length?`Học sinh nổi bật: ${top.map(x=>`${x.s.name} (${x.score.toFixed(1)})`).join(', ')}.`:'',
      bottom.length?`Học sinh cần cải thiện rèn luyện: ${bottom.map(x=>`${x.s.name} (${x.score.toFixed(1)})`).join(', ')}.`:'',
      alerts.length?`Học sinh cần quan tâm: ${alerts.map(x=>x.s.name).join(', ')}.`:'Hiện chưa có học sinh vượt ngưỡng cảnh báo.',
      'Kiến nghị: GVCN tiếp tục theo dõi sát nhóm học sinh cần quan tâm ở trên và duy trì nền nếp chung của lớp.',
      '⚠️ Báo cáo tổng hợp tự động (rule-based), chưa có phân tích chuyên sâu như AI thật.'
    ].filter(Boolean);
    return lines.join('\n');
  }

  window.runPeriodAI=async function(period){const host=document.getElementById('periodAIResult');if(!host)return;host.textContent='⏳ Đang kiểm tra AI thật (Gemini)...';try{const label=periodLabel(period),range=rangeFor(period);const data=range?{range,students:visibleStudents().length,conduct:recordsInRange(range).length,attendance:attendanceInRange(range).length}:{};const q=`Hãy phân tích ${label} của lớp đang chọn dựa trên dữ liệu thực tế. Nêu 1) kết quả nổi bật, 2) học sinh cần quan tâm, 3) điểm mạnh, 4) điểm cần cải thiện, 5) ba việc GVCN nên ưu tiên. Không bịa nguyên nhân. Thời gian phân tích: ${JSON.stringify(data)}.`;host.textContent=await callAIForPhase(q,{mode:'period',period});log(`AI phân tích ${label}`);}catch(e){console.warn(e);host.textContent=`⚠️ AI thật hiện lỗi/hết quota/mất phiên đăng nhập (${e.message||e}). Đã hiển thị dữ liệu tổng hợp dự phòng:\n\n`+ruleBasedPeriodFallback(period);log(`AI phân tích ${periodLabel(period)} (dùng rule-based dự phòng)`)}};
  window.generateAIComment=async function(){const host=document.getElementById('aiCommentResult'),sid=document.getElementById('commentStudent')?.value,type=document.getElementById('commentType')?.value||'general',s=state.students.find(x=>x.id===sid);if(!host||!s)return;host.textContent='⏳ Đang kiểm tra AI thật (Gemini)...';try{const q=`Viết nhận xét giáo dục cho học sinh ${s.name} (${s.code}). Loại nhận xét: ${type}. Dựa trên dữ liệu chuyên cần, rèn luyện và học tập của học sinh. Viết 1 đoạn ngắn, tích cực nhưng trung thực, phù hợp hồ sơ GVCN. Không bịa nguyên nhân.`;host.textContent=await callAIForPhase(q,{mode:'student',studentId:sid});log(`AI viết nhận xét cho ${s.name}`);}catch(e){console.warn(e);host.textContent=`⚠️ AI thật hiện lỗi/hết quota/mất phiên đăng nhập (${e.message||e}). Đã hiển thị nhận xét mẫu dự phòng:\n\n`+ruleBasedCommentFallback(sid);log(`AI viết nhận xét cho ${s.name} (dùng rule-based dự phòng)`)}};
  window.generateAIReport=async function(){const host=document.getElementById('aiReportResult'),type=document.getElementById('aiReportType')?.value||'week';if(!host)return;host.textContent='⏳ Đang kiểm tra AI thật (Gemini)...';try{const label=periodLabel(type);const q=`Hãy viết báo cáo ${label} cho GVCN lớp đang chọn. Cấu trúc: khái quát, sĩ số và giới tính, chuyên cần, rèn luyện, học sinh nổi bật, học sinh cần quan tâm, hoạt động gần đây, kiến nghị. Dùng số liệu thực tế từ context. Không Markdown, không dấu * và không bịa dữ liệu.`;host.textContent=await callAIForPhase(q,{mode:'ask'});log(`AI tạo báo cáo ${label}`);}catch(e){console.warn(e);host.textContent=`⚠️ AI thật hiện lỗi/hết quota/mất phiên đăng nhập (${e.message||e}). Đã hiển thị báo cáo tổng hợp dự phòng:\n\n`+ruleBasedReportFallback(type);log(`AI tạo báo cáo ${periodLabel(type)} (dùng rule-based dự phòng)`)}};

  window.renderDigitalModule=function(){if(!isAdmin())return;renderAuditLog();renderNotifications();renderActivityCalendar();const p=document.getElementById('activityDate');if(p&&!p.value)p.value=today();initPWA();};
  window.renderAuditLog=function(){const el=document.getElementById('auditLogList');if(!el)return;const rows=Array.isArray(state.auditLog)?state.auditLog.slice().reverse():[];el.innerHTML=rows.length?rows.slice(0,100).map(x=>`<div class="audit-item"><b>${esc(x.action||'Thao tác')}</b><span>${esc(x.actor||'')} · ${esc(x.role||'')} · ${esc(x.time||'')}</span><div class="mini">Lớp: ${esc(x.className||'')}</div></div>`).join(''):'<div class="empty">Chưa có audit log.</div>';};
  window.exportAuditLog=function(){const rows=[['Thời gian','Người thực hiện','Vai trò','Lớp','Hành động'],...(state.auditLog||[]).map(x=>[x.time,x.actor,x.role,x.className,x.action])];downloadBlob('\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\n'),'AuditLog_'+today()+'.csv','text/csv;charset=utf-8');};
  window.addClassNotification=async function(){if(!isAdmin())return;const input=document.getElementById('notificationText'),text=(input?.value||'').trim();if(!text){alert('Vui lòng nhập nội dung thông báo.');return}state.notifications=Array.isArray(state.notifications)?state.notifications:[];state.notifications.unshift({id:crypto.randomUUID(),text,time:new Date().toLocaleString('vi-VN'),by:currentUser?.name||'GVCN'});if(state.notifications.length>100)state.notifications.pop();saveData();const ok=await pushCloud();if(!ok)alert('⚠️ Thông báo chưa đồng bộ lên hệ thống.');log('Tạo thông báo lớp');if(input)input.value='';renderNotifications();renderUserNotifications();if('Notification' in window&&Notification.permission==='granted')new Notification('ClassManager Pro',{body:text});};
  window.editClassNotification=async function(id){if(!isAdmin())return;const item=(state.notifications||[]).find(x=>x.id===id);if(!item)return;const next=prompt('Chỉnh sửa nội dung thông báo:',item.text||'');if(next===null)return;const text=next.trim();if(!text){alert('Nội dung thông báo không được để trống.');return}item.text=text;item.updatedAt=new Date().toLocaleString('vi-VN');item.updatedBy=currentUser?.name||'GVCN';saveData();await pushCloud();log('Chỉnh sửa thông báo lớp');renderUserNotifications();renderNotifications();};
   window.deleteClassNotification=async function(id){if(!isAdmin())return;const item=(state.notifications||[]).find(x=>x.id===id);if(!item)return;if(!confirm('Xóa thông báo này?'))return;state.notifications=(state.notifications||[]).filter(x=>x.id!==id);saveData();await pushCloud();log('Xóa thông báo lớp');renderUserNotifications();renderNotifications();};
   window.renderNotifications=function(){const el=document.getElementById('notificationList');if(!el)return;const rows=state.notifications||[];el.innerHTML=rows.length?'<div class="notification-admin-list">'+rows.slice(0,20).map(x=>`<div class="notification-admin-item"><b>🔔 ${esc(x.text)}</b><div class="mini">${esc(x.by||'')} · ${esc(x.time||'')}</div><div class="notification-admin-actions"><button class="btn secondary small" type="button" onclick="editClassNotification('${esc(x.id)}')">✏️ Chỉnh sửa</button><button class="btn danger small" type="button" onclick="deleteClassNotification('${esc(x.id)}')">🗑️ Xóa</button></div></div>`).join('')+'</div>':'<div class="empty">Chưa có thông báo.</div>';};
  window.requestBrowserNotification=async function(){if(!('Notification' in window)){alert('Trình duyệt không hỗ trợ thông báo.');return}const p=await Notification.requestPermission();document.getElementById('pwaStatus')?.replaceChildren();alert(p==='granted'?'✅ Đã cho phép thông báo.':'⚠️ Chưa cấp quyền thông báo.');};
  window.renderActivityCalendar=function(){const el=document.getElementById('activityCalendar'),date=document.getElementById('activityDate')?.value||today();if(!el)return;const rows=(state.activity||[]).filter(x=>x.date===date);el.innerHTML=rows.length?rows.slice().reverse().map(x=>`<div class="calendar-item"><b>${esc(x.text)}</b><span>${esc(x.time||'')} · ${esc(x.actor||'')}</span></div>`).join(''):'<div class="empty">Không có hoạt động trong ngày này.</div>';};
  window.importDigitalBackup=function(ev){const f=ev.target.files?.[0];if(!f)return;const reader=new FileReader();reader.onload=()=>{try{const obj=JSON.parse(reader.result);if(!obj||typeof obj!=='object'||!Array.isArray(obj.students))throw new Error('File sao lưu không hợp lệ.');if(!confirm('Khôi phục sẽ thay thế dữ liệu lớp hiện tại. Tiếp tục?'))return;sanitizeStudentsPrivacy(obj);state=obj;state.auditLog=Array.isArray(state.auditLog)?state.auditLog:[];state.activity=Array.isArray(state.activity)?state.activity:[];saveData();pushCloud();log('Khôi phục dữ liệu từ bản sao lưu');renderAll();renderDigitalModule();document.getElementById('backupStatus').textContent='✅ Đã khôi phục dữ liệu.';}catch(e){document.getElementById('backupStatus').textContent='❌ '+e.message}};reader.readAsText(f);ev.target.value='';};
  function reportRows(){
    const sel=getReportSelection();const range=sel.range;const a=visibleStudents();
    return a.map((s,i)=>{
      const att=attendanceCountsInRange(s.id,range||{start:'0000-01-01',end:'9999-12-31'});
      const cond=conductResultForPeriod(s.id,sel.period,sel.detail);
      return [i+1,s.code||'',s.name||'',s.group||'',att.present||0,att.excused||0,att.absent||0,att.late||0,Number(cond.score||0).toFixed(1),cond.grade||''];
    });
  }

  function buildSemesterMonthlyExcelSheet(periodType){
    const data=buildSemesterMonthlyData(periodType);
    const isYear=data.period==='year';
    const aoa=[];
    aoa.push([`BẢNG TỔNG HỢP KẾT QUẢ RÈN LUYỆN CÁC THÁNG — ${data.periodTitle}`]);
    aoa.push([`Lớp: ${data.className} · Năm học: ${data.year} · GVCN: ${data.teacher||''} · Sĩ số: ${data.rows.length} học sinh`]);
    aoa.push([]);

    // Dòng tiêu đề gộp 2 tầng chuẩn biểu mẫu nhà trường: mỗi tháng có 2 cột [Điểm TB, Xếp loại]
    const h1=['STT','Mã HS','Họ và tên','Tổ'];
    const h2=['','','',''];
    const merges=[];
    let colIdx=4;
    data.monthDefs.forEach(m=>{
      h1.push(m.fullLabel,'');
      h2.push('Điểm TB','Xếp loại');
      merges.push({s:{r:3,c:colIdx},e:{r:3,c:colIdx+1}});
      colIdx+=2;
    });
    if(isYear){
      h1.push('Học kỳ I','','Học kỳ II','','Tổng kết Cả năm','');
      h2.push('Điểm TB','Xếp loại','Điểm TB','Xếp loại','Điểm TB','Xếp loại');
      merges.push({s:{r:3,c:colIdx},e:{r:3,c:colIdx+1}});
      merges.push({s:{r:3,c:colIdx+2},e:{r:3,c:colIdx+3}});
      merges.push({s:{r:3,c:colIdx+4},e:{r:3,c:colIdx+5}});
      colIdx+=6;
    }else{
      h1.push(`Tổng hợp ${data.shortSummaryLabel}`,'','');
      h2.push('Thống kê các tháng',`Điểm TB ${data.shortSummaryLabel}`,`Xếp loại ${data.shortSummaryLabel}`);
      merges.push({s:{r:3,c:colIdx},e:{r:3,c:colIdx+2}});
      colIdx+=3;
    }
    const totalCols=colIdx;
    merges.push({s:{r:0,c:0},e:{r:0,c:totalCols-1}});
    merges.push({s:{r:1,c:0},e:{r:1,c:totalCols-1}});
    // Gộp dọc 4 cột đầu của header
    [0,1,2,3].forEach(c=>merges.push({s:{r:3,c},e:{r:4,c}}));

    aoa.push(h1);
    aoa.push(h2);

    data.rows.forEach(r=>{
      const line=[r.stt,r.student.code||'',r.student.name||'',r.student.group||''];
      r.months.forEach(m=>{
        line.push(Number(m.score.toFixed(1)),m.grade);
      });
      if(isYear){
        line.push(Number(r.hkiInfo.score.toFixed(1)),r.hkiInfo.grade,Number(r.hkiiInfo.score.toFixed(1)),r.hkiiInfo.grade,Number(r.finalScore.toFixed(1)),r.finalGrade);
      }else{
        line.push(r.monthSummary.text,Number(r.finalScore.toFixed(1)),r.finalGrade);
      }
      aoa.push(line);
    });

    // Dòng tổng kết toàn lớp ở cuối bảng
    const sumRow=['','TỔNG HỢP LỚP','',''];
    data.monthTotals.forEach(mt=>{
      sumRow.push(Number(mt.avg.toFixed(1)),`${mt.dist['Tốt']}T-${mt.dist['Khá']}K-${mt.dist['Đạt']}Đ-${mt.dist['Chưa đạt']}CĐ`);
    });
    if(isYear){
      sumRow.push('','','','',Number(data.finalAvg.toFixed(1)),`Tốt:${data.finalDist['Tốt']} Khá:${data.finalDist['Khá']} Đạt:${data.finalDist['Đạt']} CĐ:${data.finalDist['Chưa đạt']}`);
    }else{
      sumRow.push(`Sĩ số: ${data.rows.length}`,Number(data.finalAvg.toFixed(1)),`Tốt:${data.finalDist['Tốt']} Khá:${data.finalDist['Khá']} Đạt:${data.finalDist['Đạt']} CĐ:${data.finalDist['Chưa đạt']}`);
    }
    aoa.push([]);
    aoa.push(sumRow);

    const ws=XLSX.utils.aoa_to_sheet(aoa);
    ws['!merges']=merges;
    const cols=[{wch:6},{wch:13},{wch:26},{wch:7}];
    data.monthDefs.forEach(()=>cols.push({wch:9},{wch:11}));
    if(isYear){cols.push({wch:9},{wch:11},{wch:9},{wch:11},{wch:10},{wch:14});}
    else{cols.push({wch:20},{wch:12},{wch:14});}
    ws['!cols']=cols;
    return {ws,data};
  }

  function buildSemesterMonthlyWordTableHtml(periodType){
    const data=buildSemesterMonthlyData(periodType);
    const isYear=data.period==='year';
    let h=`<h2 style="text-align:center;margin:8px 0 4px">BẢNG TỔNG HỢP KẾT QUẢ RÈN LUYỆN CÁC THÁNG — ${esc(data.periodTitle)}</h2>`;
    h+=`<p style="text-align:center;margin:0 0 12px"><b>Lớp: ${esc(data.className)}</b> · Năm học: ${esc(data.year)} · GVCN: ${esc(data.teacher||'')} · Sĩ số: ${data.rows.length} học sinh</p>`;
    h+=`<table border="1" cellspacing="0" cellpadding="5" style="width:100%;border-collapse:collapse;font-family:'Times New Roman',serif;font-size:11pt">`;
    h+=`<tr style="background:#eef2ff;font-weight:bold;text-align:center"><th rowspan="2">STT</th><th rowspan="2">Mã HS</th><th rowspan="2">Họ và tên</th><th rowspan="2">Tổ</th>`;
    data.monthDefs.forEach(m=>{h+=`<th colspan="2">${esc(m.fullLabel)}</th>`;});
    if(isYear){
      h+=`<th colspan="2">Học kỳ I</th><th colspan="2">Học kỳ II</th><th colspan="2">Cả năm</th></tr>`;
    }else{
      h+=`<th rowspan="2">Thống kê tháng</th><th rowspan="2">Điểm TB ${esc(data.shortSummaryLabel)}</th><th rowspan="2">Xếp loại ${esc(data.shortSummaryLabel)}</th></tr>`;
    }
    h+=`<tr style="background:#f8fafc;font-weight:bold;text-align:center">`;
    data.monthDefs.forEach(()=>{h+=`<th>Điểm</th><th>XL</th>`;});
    if(isYear){h+=`<th>Điểm</th><th>XL</th><th>Điểm</th><th>XL</th><th>Điểm</th><th>XL</th>`;}
    h+=`</tr>`;
    data.rows.forEach(r=>{
      h+=`<tr><td style="text-align:center">${r.stt}</td><td style="text-align:center">${esc(r.student.code||'')}</td><td>${esc(r.student.name||'')}</td><td style="text-align:center">${esc(r.student.group||'')}</td>`;
      r.months.forEach(m=>{h+=`<td style="text-align:center">${m.score.toFixed(1)}</td><td style="text-align:center">${esc(m.grade)}</td>`;});
      if(isYear){
        h+=`<td style="text-align:center">${r.hkiInfo.score.toFixed(1)}</td><td style="text-align:center">${esc(r.hkiInfo.grade)}</td><td style="text-align:center">${r.hkiiInfo.score.toFixed(1)}</td><td style="text-align:center">${esc(r.hkiiInfo.grade)}</td><td style="text-align:center;font-weight:bold">${r.finalScore.toFixed(1)}</td><td style="text-align:center;font-weight:bold">${esc(r.finalGrade)}</td>`;
      }else{
        h+=`<td style="text-align:center">${esc(r.monthSummary.text)}</td><td style="text-align:center;font-weight:bold">${r.finalScore.toFixed(1)}</td><td style="text-align:center;font-weight:bold">${esc(r.finalGrade)}</td>`;
      }
      h+=`</tr>`;
    });
    h+=`<tr style="background:#f1f5f9;font-weight:bold"><td colspan="4" style="text-align:center">Tổng hợp toàn lớp</td>`;
    data.monthTotals.forEach(mt=>{
      h+=`<td style="text-align:center">${mt.avg.toFixed(1)}</td><td style="text-align:center;font-size:9.5pt">${mt.dist['Tốt']}T-${mt.dist['Khá']}K-${mt.dist['Đạt']}Đ-${mt.dist['Chưa đạt']}CĐ</td>`;
    });
    if(isYear){
      h+=`<td colspan="4"></td><td style="text-align:center">${data.finalAvg.toFixed(1)}</td><td style="text-align:center;font-size:9.5pt">T:${data.finalDist['Tốt']} K:${data.finalDist['Khá']} Đ:${data.finalDist['Đạt']} CĐ:${data.finalDist['Chưa đạt']}</td>`;
    }else{
      h+=`<td style="text-align:center">Sĩ số: ${data.rows.length}</td><td style="text-align:center">${data.finalAvg.toFixed(1)}</td><td style="text-align:center;font-size:9.5pt">T:${data.finalDist['Tốt']} K:${data.finalDist['Khá']} Đ:${data.finalDist['Đạt']} CĐ:${data.finalDist['Chưa đạt']}</td>`;
    }
    h+=`</tr></table>`;
    return {html:h,data};
  }

  window.exportSemesterMonthlyConductExcel=function(periodOverride){
    if(!window.XLSX){alert('Thư viện Excel chưa tải được. Hãy kiểm tra Internet và tải lại trang.');return;}
    const sel=getReportSelection();
    const p=periodOverride||(['hki','hkii','year'].includes(sel.period)?sel.period:(defaultConductWeekNumber()>=20?'hkii':'hki'));
    const {ws,data}=buildSemesterMonthlyExcelSheet(p);
    const wb=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb,ws,'RenLuyen_CacThang');
    const tag=p==='hki'?'HK1':p==='hkii'?'HK2':'CaNam';
    XLSX.writeFile(wb,`TongHop_RenLuyen_CacThang_${tag}_${data.className}_${today()}.xlsx`);
    log(`Xuất Excel bảng tổng hợp rèn luyện các tháng (${tag})`);
  };

  window.exportSemesterMonthlyConductWord=function(periodOverride){
    const sel=getReportSelection();
    const p=periodOverride||(['hki','hkii','year'].includes(sel.period)?sel.period:(defaultConductWeekNumber()>=20?'hkii':'hki'));
    const {html:tableHtml,data}=buildSemesterMonthlyWordTableHtml(p);
    const dNow=new Date();
    const docHtml=`<!doctype html><html><head><meta charset="utf-8"><title>Tổng hợp rèn luyện các tháng</title><style>@page Section1{size:841.9pt 595.3pt;mso-page-orientation:landscape;margin:1.5cm 1.2cm}div.Section1{page:Section1}</style></head><body><div class="Section1">${tableHtml}<table style="width:100%;margin-top:20px;border:0;font-family:'Times New Roman',serif;font-size:12pt"><tr><td style="width:60%"></td><td style="text-align:center"><i>Ngày ${String(dNow.getDate()).padStart(2,'0')} tháng ${String(dNow.getMonth()+1).padStart(2,'0')} năm ${dNow.getFullYear()}</i><br><b>GIÁO VIÊN CHỦ NHIỆM</b><br><br><br><br><b>${esc(data.teacher||'')}</b></td></tr></table></div></body></html>`;
    const tag=p==='hki'?'HK1':p==='hkii'?'HK2':'CaNam';
    downloadBlob(docHtml,`TongHop_RenLuyen_CacThang_${tag}_${data.className}_${today()}.doc`,'application/msword');
    log(`Xuất Word bảng tổng hợp rèn luyện các tháng (${tag})`);
  };

  window.exportCurrentReportExcel=function(){
    if(!window.XLSX){alert('Thư viện Excel chưa tải được. Hãy kiểm tra Internet và tải lại trang.');return;}
    const sel=getReportSelection();
    const wb=XLSX.utils.book_new();
    const cls=state.settings?.className||'12A8';
    // Nếu đang xem Học kỳ 1, Học kỳ 2 hoặc Cả năm: đưa Bảng tổng hợp các tháng vào ngay Sheet đầu tiên!
    if(['hki','hkii','year'].includes(sel.period)){
      const {ws:wsMonthly}=buildSemesterMonthlyExcelSheet(sel.period);
      XLSX.utils.book_append_sheet(wb,wsMonthly,'RenLuyen_TheoThang');
    }
    const rows=[['STT','Mã HS','Họ và tên','Tổ','Có mặt','Nghỉ phép','Nghỉ KP','Đi muộn','Điểm RL','Hạnh kiểm'],...reportRows()];
    const wsGen=XLSX.utils.aoa_to_sheet(rows);
    wsGen['!cols']=[{wch:6},{wch:13},{wch:26},{wch:7},{wch:10},{wch:11},{wch:10},{wch:10},{wch:10},{wch:13}];
    XLSX.utils.book_append_sheet(wb,wsGen,'TongHop_ChuyenCan_RL');
    const tag=sel.period==='hki'?'HK1':sel.period==='hkii'?'HK2':sel.period==='year'?'CaNam':sel.period;
    XLSX.writeFile(wb,`BaoCao_${tag}_${cls}_${today()}.xlsx`);
    log('Xuất báo cáo Excel');
  };

  window.exportCurrentReportWord=function(){
    const sel=getReportSelection();
    const title=document.getElementById('reportPrintTitle')?.textContent||'Báo cáo ClassManager Pro';
    const rows=reportRows();
    const isSem=['hki','hkii','year'].includes(sel.period);
    const monthlyBlock=isSem?buildSemesterMonthlyWordTableHtml(sel.period).html+'<br><hr><br>':'';
    const html=`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${isSem?'@page Section1{size:841.9pt 595.3pt;mso-page-orientation:landscape;margin:1.5cm 1.2cm}div.Section1{page:Section1}':''}</style></head><body><div class="${isSem?'Section1':''}">${monthlyBlock}<h2 style="text-align:center">${esc(title)}</h2><table border="1" cellspacing="0" cellpadding="6" style="width:100%;border-collapse:collapse;font-family:'Times New Roman',serif;font-size:11pt"><tr style="background:#f1f5f9"><th>STT</th><th>Mã HS</th><th>Họ và tên</th><th>Tổ</th><th>Có mặt</th><th>Nghỉ phép</th><th>Nghỉ KP</th><th>Đi muộn</th><th>Điểm RL</th><th>Hạnh kiểm</th></tr>${rows.map(r=>'<tr>'+r.map((v,i)=>`<td style="text-align:${i===2?'left':'center'}">${esc(String(v))}</td>`).join('')+'</tr>').join('')}</table></div></body></html>`;
    downloadBlob(html,'BaoCao_'+(state.settings?.className||'Lop')+'_'+today()+'.doc','application/msword');
    log('Xuất báo cáo Word');
  };
  window.exportCurrentReportPDF=function(){renderReports();setTimeout(()=>{window.print();log('In/xuất báo cáo PDF');},100)};
  let deferredPrompt=null;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredPrompt=e;window.__cmDeferredPwaPrompt=e;const st=document.getElementById('pwaStatus');if(st)st.textContent='Ứng dụng độc lập (PWA) đã sẵn sàng cài đặt lên màn hình chính.'});
  function initPWA(){const st=document.getElementById('pwaStatus');if(location.protocol==='file:'){if(st)st.textContent='PWA cần chạy trên HTTPS hoặc localhost.';return}if('serviceWorker' in navigator){navigator.serviceWorker.register('./sw.js').then(()=>{if(st)st.textContent='Ứng dụng độc lập (PWA) đã sẵn sàng cài đặt.'}).catch(()=>{if(st)st.textContent='Đã có manifest chuẩn; đang khởi tạo chế độ ứng dụng độc lập.'});}}
  window.installClassManagerPWA=async function(){const p=deferredPrompt||window.__cmDeferredPwaPrompt;if(p){try{p.prompt();await p.userChoice;}catch(_){}deferredPrompt=null;window.__cmDeferredPwaPrompt=null;return}if(typeof window.openCmPwaSmartInstallModal==='function'){window.openCmPwaSmartInstallModal();return}alert('Hãy nhấn nút Cài đặt ứng dụng hoặc chọn Thêm vào màn hình chính trên trình duyệt.');};
})();

// Defense-in-depth: giao diện chỉ là lớp thứ nhất; RLS Supabase mới là lớp bảo vệ bắt buộc.
// Không lưu service_role key trong index.html.

window.addEventListener('load',function(){setTimeout(function(){try{renderConductRulesSettings();renderConductGuideSettings();renderConductGuideTable();populateScheduleWeekSelect();populateReportSelectors()}catch(e){console.warn(e)}},200)});
// Kiểm tra định kỳ mỗi 30 phút trong lúc ứng dụng đang mở, để bắt kịp mốc "hết ngày Thứ Bảy"
// ngay cả khi không ai đăng nhập lại (áp dụng khi tab vẫn đang mở sẵn qua đêm Thứ Bảy).
setInterval(function(){try{if(typeof processWeeklyAutoBonus==='function')processWeeklyAutoBonus();}catch(e){console.warn(e);}},30*60*1000);

(function(){
  // --- PWA install suggestion: visible on Guest and student/cadre accounts; hidden after install ---
  // Icon 3D động (robot) chỉ hiện tối đa 60 giây mỗi lần rồi tự ẩn.
  let cmDeferredPrompt=null;
  let cmInstallHideTimer=null;
  const CM_INSTALL_VISIBLE_MS=60000;
  const getPwaBtn=()=>document.getElementById('cmPwaInstallButton');
  function standalone(){return !!((window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||window.navigator.standalone===true);}
  function showPwaButton(){
    const b=getPwaBtn();if(!b)return;
    const wasShown=b.classList.contains('show');
    b.classList.add('show');
    if(!wasShown){
      clearTimeout(cmInstallHideTimer);
      cmInstallHideTimer=setTimeout(()=>{b.classList.remove('show');},CM_INSTALL_VISIBLE_MS);
    }
  }
  function hidePwaButton(){
    const b=getPwaBtn();if(!b)return;
    b.classList.remove('show');
    clearTimeout(cmInstallHideTimer);
    cmInstallHideTimer=null;
  }
  function syncPwaButton(){if(standalone()){hidePwaButton();}else{showPwaButton();}}
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();cmDeferredPrompt=e;window.__cmDeferredPwaPrompt=e;syncPwaButton();});
  window.addEventListener('appinstalled',()=>{cmDeferredPrompt=null;window.__cmDeferredPwaPrompt=null;hidePwaButton();});
  document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('#cmPwaInstallButton');if(!b)return;const promptEvent=cmDeferredPrompt||window.__cmDeferredPwaPrompt;if(promptEvent){try{promptEvent.prompt();const choice=await promptEvent.userChoice;if(choice&&choice.outcome==='accepted'){hidePwaButton();}}catch(_){}cmDeferredPrompt=null;window.__cmDeferredPwaPrompt=null;}else if(typeof window.openCmPwaSmartInstallModal==='function'){window.openCmPwaSmartInstallModal();}else{hidePwaButton();alert('Để cài ứng dụng, hãy mở ClassManager Pro bằng Chrome/Edge trên HTTPS rồi chọn “Cài đặt ứng dụng” hoặc “Thêm vào màn hình chính”.');}});
  window.addEventListener('load',()=>{setTimeout(syncPwaButton,300);setTimeout(syncPwaButton,1200);});
  window.addEventListener('pageshow',syncPwaButton);
  window.addEventListener('resize',()=>{if(getPwaBtn()?.classList.contains('show'))return;syncPwaButton();});

  // --- Guest notifications: render safely from the dashboard payload when available ---
  window.renderGuestNotifications=function(list){
    const box=document.getElementById('guestNotifications'), body=document.getElementById('guestNotificationsBody');
    if(!box||!body)return;
    const arr=Array.isArray(list)?list.filter(Boolean):[];
    if(!arr.length){box.style.display='none';body.innerHTML='';return;}
    body.innerHTML=arr.slice(0,10).map(n=>{
      const title=String(n.title||n.name||'Thông báo').replace(/[<>]/g,'');
      const content=String(n.content||n.message||n.body||n.text||'').replace(/[<>]/g,'');
      const created=String(n.created_at||n.createdAt||n.date||n.time||'');
      return '<div class="guest-notification-item"><strong>'+title+'</strong><div>'+content+'</div>'+(created?'<small>'+created+'</small>':'')+'</div>';
    }).join('');
    box.style.display='block';
  };
})();

/* Mở khóa bằng Face ID / vân tay / khuôn mặt (WebAuthn, xác thực sinh trắc học của chính thiết bị).
   Đây là "khóa ứng dụng" trên thiết bị: phiên đăng nhập đã ghi nhớ chỉ được mở sau khi xác thực sinh trắc học.
   Dữ liệu sinh trắc học không bao giờ rời khỏi điện thoại. Cần HTTPS. */
(function(){
  const enc=new TextEncoder();
  const b64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
  const keyOf=uid=>'cm_bio_'+uid;
  const cmBio={
    async supported(){
      try{return !!(window.isSecureContext&&window.PublicKeyCredential&&PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable&&await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())}catch(e){return false}
    },
    isEnabled(uid){try{return !!localStorage.getItem(keyOf(uid))}catch(e){return false}},
    disable(uid){try{localStorage.removeItem(keyOf(uid))}catch(e){}},
    async enable(user){
      const challenge=crypto.getRandomValues(new Uint8Array(32));
      const uname=String(user.email||'').split('@')[0]||'hocsinh';
      const cred=await navigator.credentials.create({publicKey:{
        challenge,rp:{name:'Sổ Chủ Nhiệm Số'},
        user:{id:enc.encode(user.id),name:uname,displayName:uname},
        pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],
        authenticatorSelection:{authenticatorAttachment:'platform',userVerification:'required',residentKey:'discouraged'},
        timeout:60000,attestation:'none'}});
      if(!cred)throw new Error('Thiết bị không tạo được khóa sinh trắc học.');
      localStorage.setItem(keyOf(user.id),b64(cred.rawId));
    },
    async verify(uid){
      const raw=localStorage.getItem(keyOf(uid));if(!raw)throw new Error('Chưa bật mở khóa sinh trắc học.');
      const a=await navigator.credentials.get({publicKey:{
        challenge:crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials:[{type:'public-key',id:unb64(raw),transports:['internal']}],
        userVerification:'required',timeout:60000}});
      return !!a;
    },
    lock(user){
      return new Promise(resolve=>{
        const ov=document.createElement('div');ov.id='cmBioLock';
        ov.style.cssText='position:fixed;inset:0;z-index:5000;background:linear-gradient(160deg,#0f3d6e,#0b57a4);display:flex;align-items:center;justify-content:center;padding:24px;font-family:inherit';
        ov.innerHTML='<div style="background:#fff;border-radius:18px;max-width:380px;width:100%;padding:26px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.35)"><div style="font-size:46px">🔐</div><h3 style="margin:8px 0 4px">Sổ Chủ Nhiệm Số</h3><p style="color:#475569;margin:0 0 16px;font-size:14px">Xác thực bằng Face ID / vân tay / khuôn mặt để tiếp tục.</p><button id="cmBioUnlockBtn" class="btn" type="button" style="width:100%">🔓 Mở khóa</button><div id="cmBioMsg" style="color:#b91c1c;font-size:13px;min-height:18px;margin:10px 0 4px"></div><button id="cmBioPwBtn" class="btn secondary" type="button" style="width:100%">Đăng nhập bằng mật khẩu</button></div>';
        document.body.appendChild(ov);
        const msg=ov.querySelector('#cmBioMsg');
        ov.querySelector('#cmBioUnlockBtn').onclick=async()=>{
          msg.textContent='';
          try{const ok=await cmBio.verify(user.id);if(ok){ov.remove();resolve(true)}}
          catch(e){msg.textContent='Không xác thực được. Hãy thử lại hoặc đăng nhập bằng mật khẩu.'}
        };
        ov.querySelector('#cmBioPwBtn').onclick=async()=>{
          try{await sb.auth.signOut({scope:'local'})}catch(e){}
          ov.remove();resolve(false);
        };
      });
    }
  };
  window.cmBio=cmBio;
  window.cmBioRefreshOffer=async function(user){
    window.__cmBioUser=user;
    const box=document.getElementById('cmBioOffer');if(!box)return;
    const remember=localStorage.getItem('cm_remember_device')==='1';
    if(!remember||!(await cmBio.supported())){box.style.display='none';return}
    box.style.display='block';
    box.innerHTML=cmBio.isEnabled(user.id)
      ?'✅ Đã bật mở khóa bằng Face ID / vân tay trên thiết bị này. <button type="button" class="btn secondary" style="margin-left:6px" onclick="cmBioDisable()">Tắt</button>'
      :'🔐 Lần sau mở app không cần nhập mật khẩu: <button type="button" class="btn" style="margin-left:6px" onclick="cmBioEnable()">Bật Face ID / vân tay</button>';
  };
  window.cmBioEnable=async function(){
    const u=window.__cmBioUser;if(!u)return;
    try{await cmBio.enable(u)}catch(e){console.warn(e);alert('Không bật được mở khóa sinh trắc học: '+(e?.message||e))}
    cmBioRefreshOffer(u);
  };
  window.cmBioDisable=function(){const u=window.__cmBioUser;if(!u)return;cmBio.disable(u.id);cmBioRefreshOffer(u)};
  document.addEventListener('DOMContentLoaded',()=>{try{const c=document.getElementById('loginRemember');if(c)c.checked=localStorage.getItem('cm_remember_device')==='1'}catch(e){}});
})();

(function(){
 async function restoreRememberedLogin(){
  if(typeof sb==='undefined'||!sb||window.__supabaseInitError)return;
  try{
   const {data}=await sb.auth.getSession(); const user=data?.session?.user; if(!user)return;
    if(window.cmBio&&cmBio.isEnabled(user.id)){const unlocked=await cmBio.lock(user);if(!unlocked)return;}
   await loadCloudUser(user); await loadAvailableClasses(user.id);
    if(isSystemAdmin()&&(localStorage.getItem('cm_admin_mode')!=='class'||!availableClasses.length)){enterAdminHub();try{window.cmBioRefreshOffer?.(user)}catch(e){}return}
    if(!availableClasses.length)return;
   const savedId=localStorage.getItem('bibi_current_class_db_id'), savedKey=localStorage.getItem('bibi_current_class_key');
   const remembered=availableClasses.find(x=>x.id===savedId||x.state_key===savedKey)||availableClasses[0];
   currentClass=remembered; currentStateKey=remembered.state_key;
   localStorage.setItem('bibi_current_class_db_id',remembered.id); localStorage.setItem('bibi_current_class_key',remembered.id);
   await loadCloudState();
   document.getElementById('classChooser')?.classList.remove('show');
   document.getElementById('loginScreen')?.classList.add('hidden');
   document.getElementById('app')?.classList.remove('hidden');
   setUserUi(); setSidebarHidden(true);
   const ad=document.getElementById('attDate');if(ad)ad.value=today();
   const cd=document.getElementById('cDate');if(cd)cd.value=today();
   renderAll(); showPage('dashboard'); setSidebarHidden(true);
  }catch(e){console.warn('Không thể khôi phục phiên đăng nhập đã lưu:',e)}
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',restoreRememberedLogin,{once:true});else restoreRememberedLogin();
})();
