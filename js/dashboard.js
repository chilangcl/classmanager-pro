/* ClassManager Pro — Dashboard, Attention Alerts, Today Attendance Summary & Notifications */

function getAttentionRules(){
  const d={absent:2,late:3,lowConduct:85,violations:3,decline:2};
  const r=(state.settings&&state.settings.attentionRules)||{};
  return {...d,...r};
}
function saveAttentionRules(){
  if(!isAdmin()){alert('Chỉ GVCN/Admin được thay đổi ngưỡng cảnh báo.');return}
  const rules={
    absent:Number(document.getElementById('alertAbsentThreshold')?.value),
    late:Number(document.getElementById('alertLateThreshold')?.value),
    lowConduct:Number(document.getElementById('alertLowConductThreshold')?.value),
    violations:Number(document.getElementById('alertViolationThreshold')?.value),
    decline:Number(document.getElementById('alertDeclineThreshold')?.value)
  };
  if(Object.values(rules).some(v=>!Number.isFinite(v)||v<0)){alert('Vui lòng nhập các ngưỡng hợp lệ.');return}
  state.settings=state.settings||{};state.settings.attentionRules=rules;saveData();pushCloud();renderAll();
}
function competitionRangeDates(mode, detail){
  const now=new Date(), todayStr=today();
  if(mode==='week'){
    const n=Number(detail)||academicWeekNumber(todayStr)||1, r=academicWeekRange(n);
    if(r)return {start:r.start,end:r.end};
  }
  if(mode==='month'){
    const ym=detail||todayStr.slice(0,7), [yy,mm]=ym.split('-').map(Number);
    const start=new Date(yy,mm-1,1), end=new Date(yy,mm,0); end.setHours(23,59,59,999);
    return {start,end};
  }
  if(mode==='semester'){
    const which=detail||'hki', startWeek=which==='hkii'?19:1, endWeek=which==='hkii'?37:18;
    const a=academicWeekRange(startWeek), b=academicWeekRange(endWeek); if(a&&b)return {start:a.start,end:b.end};
  }
  if(mode==='year'){
    const a=academicWeekRange(1), b=academicWeekRange(37); if(a&&b)return {start:a.start,end:b.end};
  }
  return {start:new Date(now.getFullYear(),0,1),end:now};
}
function conductEventsForPeriod(studentId,mode,detail){
  const r=competitionRangeDates(mode,detail);
  return (state.conduct||[]).filter(x=>x.studentId===studentId&&x.status==='approved'&&x.date&&new Date(x.date)>=r.start&&new Date(x.date)<=r.end);
}
function competitionStudentScore(studentId,mode,detail){
  const rules=getConductRules(),events=conductEventsForPeriod(studentId,mode,detail);
  if(mode==='month'){
    const ym=String(detail||today().slice(0,7)),info=monthConductInfo(studentId,ym);
    return {score:info.score,grade:info.grade,events,breakdown:info.weekly.map(w=>({label:`Tuần ${String(w.number).padStart(2,'0')}`,grade:w.grade,score:w.score}))};
  }
  if(mode==='semester'){
    const which=detail||'hki',startWeek=which==='hkii'?19:1,endWeek=which==='hkii'?37:18,info=semesterConductInfo(studentId,startWeek,endWeek);
    return {score:info.score,grade:info.grade,events,breakdown:info.monthly.map(m=>({label:`Tháng ${m.ym.split('-')[1]}/${m.ym.split('-')[0]}`,grade:m.grade,score:m.score}))};
  }
  if(mode==='year'){
    const h1=semesterConductInfo(studentId,1,18),h2=semesterConductInfo(studentId,19,37),score=(h1.score+h2.score)/2,grade=aggregateConductGrade([h1.grade,h2.grade]);
    return {score,grade,events,breakdown:[{label:'Học kì 1',grade:h1.grade,score:h1.score},{label:'Học kì 2',grade:h2.grade,score:h2.score}]};
  }
  const score=rules.base+events.reduce((sum,x)=>sum+Number(x.points||0),0);
  return {score,grade:gradeFromScore(score),events,breakdown:null};
}
function competitionGroupRanking(mode,detail){
  const students=visibleStudents(),groups={}; students.forEach(s=>{const g=String(s.group||'Chưa phân tổ');if(!groups[g])groups[g]=[];groups[g].push(competitionStudentScore(s.id,mode,detail).score)});
  return Object.entries(groups).map(([group,scores])=>({group,score:scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:0,count:scores.length})).sort((a,b)=>b.score-a.score||String(a.group).localeCompare(String(b.group),undefined,{numeric:true}));
}
function competitionPeriodLabel(mode,detail){
  if(mode==='week'){const r=academicWeekRange(Number(detail)||academicWeekNumber(today())||1);return r?`Tuần số ${String(r.number).padStart(2,'0')} · ${fmtDate(isoDate(r.start))}–${fmtDate(isoDate(r.end))}`:'Tuần';}
  if(mode==='month')return `Tháng ${String((detail||'').split('-')[1]||'').padStart(2,'0')}`;
  if(mode==='semester')return detail==='hkii'?'Học kì 2 · Tuần 19–37':'Học kì 1 · Tuần 01–18';
  return 'Cả năm · Tuần 01–37';
}
function openCompetitionHistory(studentId,mode,detail){
  const s=state.students.find(x=>x.id===studentId); if(!s)return; const result=competitionStudentScore(studentId,mode,detail);
  document.getElementById('competitionHistoryTitle').textContent=`${s.code||''} – ${s.name||''}`;
  const rows=result.events.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  const badgeCls=g=>g==='Tốt'?'b-green':g==='Khá'?'b-blue':g==='Đạt'?'b-yellow':'b-red';
  const breakdownHtml=(result.breakdown&&result.breakdown.length)?`<div class="history-breakdown" style="margin:8px 0"><div class="muted">Cấu thành xếp loại (theo nguyên tắc tổng hợp từ các kỳ con, không cộng dồn điểm)</div><div class="kpi-list">${result.breakdown.map(b=>`<div class="kpi-row"><span>${esc(b.label)}</span><span class="badge ${badgeCls(b.grade)}">${b.grade} (${b.score.toFixed(1)})</span></div>`).join('')}</div></div>`:'';
  document.getElementById('competitionHistoryContent').innerHTML=`<div class="muted">Biến động điểm · ${competitionPeriodLabel(mode,detail)}</div><div class="history-score">Điểm hiện tại: ${result.score.toFixed(1)} · ${result.grade}</div>${breakdownHtml}${rows.length?`<div class="table-wrap"><table class="table"><thead><tr><th>Ngày</th><th>Nội dung</th><th>Điểm</th></tr></thead><tbody>${rows.map(x=>`<tr class="${Number(x.points)>=0?'positive-row':'negative-row'}"><td>${fmtDate(x.date)}</td><td>${esc(x.content||x.type||'')}</td><td><b>${Number(x.points)>=0?'+':''}${Number(x.points).toFixed(1)}</b></td></tr>`).join('')}</tbody></table></div>`:`<div class="empty">Chưa có biến động điểm trong giai đoạn này.</div>`}`;
  openModal('competitionHistoryModal');
}
function recentScoreTrend(studentId){
  const events=(state.conduct||[]).filter(x=>x.studentId===studentId&&x.status==='approved'&&x.date).slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  const recent=events.slice(-3);
  if(recent.length<2)return {decline:false,delta:0};
  const delta=recent.reduce((s,x)=>s+Number(x.points||0),0);
  return {decline:delta<0,delta};
}
function classifyStudentAttention(s){
  const r=getAttentionRules(), z=attendanceCounts(s.id), allScore=competitionStudentScore(s.id,'year').score;
  const events=(state.conduct||[]).filter(x=>x.studentId===s.id&&x.status==='approved');
  const violations=events.filter(x=>Number(x.points||0)<0).length;
  const trend=recentScoreTrend(s.id);
  const reasons=[], positives=[];
  if(z.absent>=r.absent)reasons.push(`Nghỉ không phép ${z.absent} lần`);
  if(z.late>=r.late)reasons.push(`Đi muộn ${z.late} lần`);
  if(allScore<r.lowConduct)reasons.push(`Hạnh kiểm ${allScore.toFixed(1)} dưới ${r.lowConduct}`);
  if(trend.decline)reasons.push(`Điểm gần đây giảm ${Math.abs(trend.delta).toFixed(1)}`);
  if(violations>=r.violations)reasons.push(`${violations} ghi nhận điểm trừ`);
  if(!reasons.length && z.absent===0 && z.late===0 && allScore>=getConductRules().good && events.some(x=>Number(x.points)>0))positives.push('Duy trì chuyên cần và hạnh kiểm tốt');
  if(reasons.length>=3)return {level:'high',reasons,positives,z,score:allScore};
  if(reasons.length>=1)return {level:'watch',reasons,positives,z,score:allScore};
  if(positives.length)return {level:'positive',reasons,positives,z,score:allScore};
  return {level:'normal',reasons,positives,z,score:allScore};
}
function getAttentionBoard(){
  const out={high:[],watch:[],positive:[]};
  visibleStudents().forEach(s=>{const x=classifyStudentAttention(s);if(out[x.level])out[x.level].push({s,...x})});
  out.high.sort((a,b)=>b.reasons.length-a.reasons.length||a.score-b.score);
  out.watch.sort((a,b)=>b.reasons.length-a.reasons.length||a.score-b.score);
  out.positive.sort((a,b)=>b.score-a.score);
  return out;
}

function getStudentAlerts(){
  const board=getAttentionBoard();
  return [...board.high,...board.watch].map(x=>({s:x.s,reasons:x.reasons,severity:x.level==='high'?'high':'medium'}));
}
function studentPeriodConduct(id,mode){const rules=getConductRules();const rows=(state.conduct||[]).filter(x=>x.studentId===id&&x.status==='approved');let filtered=rows;if(mode==='week'){const d=new Date(), from=new Date(d);from.setDate(d.getDate()-6);filtered=rows.filter(x=>new Date(x.date)>=from)}const score=rules.base+filtered.reduce((t,x)=>t+Number(x.points||0),0);return {score,label:conductLabel(score)}}
function attendanceTodaySessionSummary(list,recs,sessionKey,date,settingsSource){
 const scheduled=isClassSessionScheduled(date,sessionKey,settingsSource);
 const out={total:list.length,present:[],late:[],excused:[],absent:[],pending:[],scheduled};
 if(!scheduled)return out; // buổi này lớp không có lịch học -> không cần phân loại điểm danh
 const byStudent=new Map();
 recs.forEach(r=>{if((r.session||'sang')!==sessionKey)return;byStudent.set(String(r.studentId||r.id||''),r)});
 list.forEach(s=>{const r=byStudent.get(String(s.id));const status=r?.status||'present';if(status==='present')out.present.push(s);else if(status==='late')out.late.push(s);else if(status==='excused')out.excused.push(s);else if(status==='absent')out.absent.push(s);else out.pending.push(s)});
 return out;
}
function attendanceTodaySummary(students,attendance,date=today(),settingsSource){
 const list=Array.isArray(students)?students:[], ids=new Set(list.map(s=>String(s.id)));
 const recs=Object.values(attendance&&typeof attendance==='object'?attendance:{}).filter(r=>r&&r.date===date&&ids.has(String(r.studentId||r.id||'')));
 return {date,total:list.length,sang:attendanceTodaySessionSummary(list,recs,'sang',date,settingsSource),chieu:attendanceTodaySessionSummary(list,recs,'chieu',date,settingsSource)};
}
function attendanceNames(list,escapeFn){return list.length?list.map(s=>`${escapeFn(s.name||s.code||'Học sinh')} <span class="mini">(Tổ ${escapeFn(s.group||'—')})</span>`).join('<br>'):'<span class="today-attendance-empty">Không có</span>'}
function attendanceTodaySessionBlockMarkup(session,summary,escapeFn){
 const title=session==='chieu'?'🌙 Điểm danh buổi chiều':'🌤️ Điểm danh buổi sáng';
 if(!summary.scheduled)return `<div class="today-attendance-session-block"><div class="today-session-title">${title}</div><div class="today-attendance-item pending" style="grid-column:1/-1"><div class="today-label">📭 Lớp không có lịch học</div><div class="today-detail">Theo lịch học tuần này (cấu hình ở Cài đặt), lớp không có tiết học buổi ${session==='chieu'?'chiều':'sáng'} hôm nay nên hệ thống không điểm danh.</div></div></div>`;
 const absent=[...summary.excused,...summary.absent];
 const absentDetailHtml=absent.length
   ? [
       summary.excused.length?`<span class="mini">Có phép:</span><br>${attendanceNames(summary.excused,escapeFn)}`:'',
       summary.absent.length?`<span class="mini">Không phép:</span><br>${attendanceNames(summary.absent,escapeFn)}`:''
     ].filter(Boolean).join('<br>')
   : '<span class="today-attendance-empty">Không có</span>';
 return `<div class="today-attendance-session-block"><div class="today-session-title">${title}</div><div class="today-attendance-grid"><div class="today-attendance-item total"><div class="today-label">👥 Sĩ số lớp</div><div class="today-number">${summary.total}</div><div class="today-detail">Tổng số học sinh</div></div><div class="today-attendance-item present"><div class="today-label">✅ Đúng giờ</div><div class="today-number">${summary.present.length}</div><div class="today-detail">Đã xác nhận đi học</div></div><div class="today-attendance-item late"><div class="today-label">⏰ Đi muộn</div><div class="today-number">${summary.late.length}</div><div class="today-detail">${attendanceNames(summary.late,escapeFn)}</div></div><div class="today-attendance-item absent"><div class="today-label">🏠 Vắng mặt</div><div class="today-number">${absent.length}</div><div class="today-detail"><b>Có phép ${summary.excused.length} · Không phép ${summary.absent.length}</b><br>${absentDetailHtml}</div></div><div class="today-attendance-item pending"><div class="today-label">📝 Chưa điểm danh</div><div class="today-number">${summary.pending.length}</div><div class="today-detail">${attendanceNames(summary.pending,escapeFn)}</div></div></div></div>`;
}
function attendanceTodayPanelMarkup(summary,escapeFn=esc){
 const dateLabel=fmtDate(summary.date), isSunday=new Date(`${summary.date}T00:00:00`).getDay()===0;
 if(isSunday)return `<section class="today-attendance-panel sunday" aria-label="Điểm danh hôm nay"><div class="today-attendance-head"><h3>🗓️ Điểm danh (${escapeFn(dateLabel)})</h3><span class="today-attendance-live">NGÀY NGHỈ</span></div><div class="today-attendance-item pending"><div class="today-label">🌤️ Chủ nhật, không điểm danh</div><div class="today-detail">Học sinh không đi học vào Chủ nhật. Hệ thống sẽ tiếp tục điểm danh từ Thứ 2 đến Thứ 7.</div></div></section>`;
 return `<section class="today-attendance-panel" aria-label="Điểm danh hôm nay"><div class="today-attendance-head"><h3>📋 Điểm danh hôm nay (${escapeFn(dateLabel)})</h3><span class="today-attendance-live">CẬP NHẬT THEO DỮ LIỆU ĐÃ LƯU</span></div>${attendanceTodaySessionBlockMarkup('sang',summary.sang,escapeFn)}${attendanceTodaySessionBlockMarkup('chieu',summary.chieu,escapeFn)}</section>`;
}
function renderUserNotifications(){
  const el=document.getElementById('dashboardNotifications'); if(!el)return;
  const rows=Array.isArray(state.notifications)?state.notifications.slice():[];
  rows.sort((a,b)=>(Date.parse(b.createdAt||b.time||b.created_at||'')||0)-(Date.parse(a.createdAt||a.time||a.created_at||'')||0));
  el.innerHTML=rows.length?`<div class="dashboard-notification-list">${rows.slice(0,20).map(n=>`<div class="dashboard-notification-item"><strong>🔔 ${esc(n.text||n.title||n.content||n.message||n.body||'')}</strong><div class="dashboard-notification-meta">${esc(n.by||n.author||'GVCN')}${n.time||n.createdAt||n.created_at?' · '+esc(n.time||n.createdAt||n.created_at):''}</div></div>`).join('')}</div>`:'<div class="dashboard-notification-empty">Hiện chưa có thông báo mới.</div>';
}
function renderDashboard(){
  const heroName=document.getElementById('cmHomeName'),heroAccount=document.getElementById('cmHomeAccount'),heroInitial=document.getElementById('cmHomeInitial'),heroScopeLabel=document.getElementById('cmHomeScopeLabel'),heroClass=document.getElementById('cmHomeClass'),heroYear=document.getElementById('cmHomeYear');
  const displayName=currentUser?.name||currentUser?.username||'Giáo viên chủ nhiệm',className=state?.settings?.className||'Lớp đang quản lý',schoolYear=state?.settings?.year||'Năm học hiện tại',roleCode=String(currentUser?.role||'').toLowerCase();
  let roleTitle='Thành viên lớp',scopeLabel='Lớp đang quản lý',scopeValue=className;
  if(roleCode==='gvcn'){roleTitle='Giáo viên chủ nhiệm'}else if(roleCode==='admin'){roleTitle='Quản trị viên hệ thống'}else if(roleCode==='loptruong'){roleTitle='Lớp trưởng'}else if(roleCode==='loppho'){roleTitle='Lớp phó'}else if(/^to[1-4]$/.test(roleCode)){roleTitle='Tổ trưởng';scopeLabel='Tổ đang quản lý';scopeValue=currentUser?.scope||('Tổ '+roleCode.slice(2))}
  if(heroName)heroName.textContent=displayName;if(heroAccount)heroAccount.textContent=roleTitle;if(heroInitial){if(typeof window.syncCmUserAvatars==='function'){window.syncCmUserAvatars();}else{heroInitial.textContent=displayName.split(/\s+/).filter(Boolean).slice(-2).map(x=>x[0]).join('').toUpperCase()||'GV';}}if(heroScopeLabel)heroScopeLabel.textContent=scopeLabel;if(heroClass)heroClass.textContent=scopeValue;if(heroYear)heroYear.textContent=roleCode==='admin'||roleCode==='gvcn'||roleCode==='loptruong'||roleCode==='loppho'?schoolYear:'';
  const recentCard=document.getElementById('recentActivityCard');
  if(recentCard)recentCard.style.display=currentUser&&!isAdmin()?'none':'';
  renderRecentUtilities();
 const a=visibleStudents(),monthStart=today().slice(0,7)+'-01',monthTotals=a.reduce((sum,s)=>{const x=attendanceCountsInRange(s.id,{start:monthStart,end:today()});Object.keys(sum).forEach(k=>sum[k]+=Number(x[k]||0));return sum;},{present:0,late:0,excused:0,absent:0});
 // Bảng đầu trang luôn phản ánh toàn bộ lớp, kể cả khi tài khoản hiện tại chỉ được phân quyền theo tổ.
 const todayPanel=document.getElementById('attendanceTodayDashboard');if(todayPanel)todayPanel.innerHTML=attendanceTodayPanelMarkup(attendanceTodaySummary(state.students,state.attendance,today()));
 const present=monthTotals.present, absent=monthTotals.absent;
 const approved=(state.conduct||[]).filter(x=>x?.status==='approved'); const pts=approved.reduce((s,x)=>s+Number(x?.points||0),0);
 const alerts=getStudentAlerts(); const rules=getConductRules();
 document.getElementById('dashboardStats').innerHTML=[['📅','Có mặt tháng này',present,'lượt'],['⚠️','Nghỉ không phép tháng này',absent,'lượt'],['🔔','Cần quan tâm',alerts.length,'học sinh'],['⭐','Điểm rèn luyện',pts.toFixed(1),'tổng điểm']].map(x=>`<div class="card stat"><div class="label">${x[0]} ${x[1]}</div><div class="value">${x[2]}</div><div class="hint">${x[3]}</div></div>`).join('');
 document.getElementById('conductSummary').innerHTML=`<div class="kpi-list"><div class="kpi-row"><strong>Đã duyệt</strong><span class="badge b-green">${approved.length}</span></div><div class="kpi-row"><strong>Chờ duyệt</strong><span class="badge b-yellow">${(state.conduct||[]).filter(x=>x.status==='pending').length}</span></div><div class="kpi-row"><strong>Ngưỡng Tốt</strong><b>≥ ${rules.good}</b></div></div>`;
 const ae=document.getElementById('studentAlerts'); if(ae)ae.innerHTML=alerts.length?alerts.slice(0,8).map((x,i)=>`<div class="kpi-row"><span><b>${esc(x.s.name)}</b><div class="mini">${esc(x.reasons.join(' · '))}</div></span><button class="btn small ${x.severity==='high'?'danger':'secondary'}" onclick="viewStudent('${esc(x.s.id)}')">Xem</button></div>`).join(''):'<div class="empty">Không có cảnh báo theo các ngưỡng hiện tại.</div>';
 const te=document.getElementById('classTrend'); if(te){const scores=a.map(x=>studentPeriodConduct(x.id,'week').score);const avg=scores.length?scores.reduce((x,y)=>x+y,0)/scores.length:0;const good=scores.filter(x=>x>=rules.good).length;te.innerHTML=`<div class="kpi-list"><div class="kpi-row"><strong>Điểm TB hiện tại</strong><b>${avg.toFixed(1)}</b></div><div class="progress"><span style="width:${Math.max(0,Math.min(100,avg))}%"></span></div><div class="kpi-row"><strong>Mức Tốt</strong><span>${good}/${a.length} học sinh</span></div><div class="kpi-row"><strong>Xu hướng</strong><span>${alerts.length?'Cần theo dõi '+alerts.length+' học sinh':'Ổn định'}</span></div></div>`}
 const acts=(state.activity||[]).slice(-5).reverse();document.getElementById('recentActivity').innerHTML=acts.length?acts.map(x=>`<div style="padding:8px 0;border-bottom:1px solid var(--border)"><b>${esc(x.text)}</b><div class="mini">🕒 ${esc(x.time||'')} · 👤 Người thực hiện: <b>${esc(x.actor||x.by||'Chưa ghi nhận')}</b></div></div>`).join(''):'<div class="empty">Chưa có hoạt động.</div>';
  renderUserNotifications();
}
function log(text){
 state.activity=Array.isArray(state.activity)?state.activity:[]; state.auditLog=Array.isArray(state.auditLog)?state.auditLog:[];
 const now=new Date(); const stamp=now.toLocaleString('vi-VN'); const actor=currentUser?.name||currentUser?.username||'Hệ thống';
 state.activity.push({text,time:stamp,actor,date:today()}); if(state.activity.length>200)state.activity.shift();
 state.auditLog.push({id:crypto.randomUUID(),action:String(text||''),time:stamp,date:today(),actor,role:currentUser?.role||'',classId:currentClass?.id||'',className:currentClass?.class_name||state.settings?.className||''}); if(state.auditLog.length>500)state.auditLog.shift(); saveData(); if(currentUser&&currentStateKey&&typeof pushCloud==='function'){Promise.resolve(pushCloud()).catch(()=>{});}
}
