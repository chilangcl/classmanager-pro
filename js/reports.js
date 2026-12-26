/* ClassManager Pro — Competition Rankings, Periodic Reports, Semester Synthesis & Print */

function periodRange(period,detail){
 if(period==='week'){const r=academicWeekRange(Number(detail)||academicWeekNumber(today())||1);return r?{start:isoDate(r.start),end:isoDate(r.end),label:`Tuần ${r.number} (${fmtDate(isoDate(r.start))}–${fmtDate(isoDate(r.end))})`}:null}
 if(period==='month'){const m=String(detail||today().slice(0,7));const [y,mo]=m.split('-').map(Number);if(!y||!mo)return null;const start=new Date(y,mo-1,1),end=new Date(y,mo,0);return{start:isoDate(start),end:isoDate(end),label:`Tháng ${String(mo).padStart(2,'0')}/${y}`}}
 if(period==='hki'){const r1=academicWeekRange(1),r2=academicWeekRange(19);return{start:isoDate(r1.start),end:isoDate(r2.end),label:'Học kỳ 1 · Tuần 1–19'}}
 if(period==='hkii'){const r1=academicWeekRange(20),r2=academicWeekRange(35);return{start:isoDate(r1.start),end:isoDate(r2.end),label:'Học kỳ 2 · Tuần 20–35'}}
 const r1=academicWeekRange(1),r2=academicWeekRange(35);return{start:isoDate(r1.start),end:isoDate(r2.end),label:'Cả năm · Tuần 1–35'};
}
function monthConductResult(sid,ym){
 return monthConductInfo(sid,ym).score;
}
function semesterConductResult(sid,semester){
 const start=semester==='hki'?1:20, end=semester==='hki'?19:35;
 return semesterConductInfo(sid,start,end).score;
}
function conductResultForPeriod(sid,period,detail){
 if(period==='week'){
   const info=weeklyConductInfo(sid,Number(detail)||academicWeekNumber(today())||1);return{score:info.score,grade:info.grade,weeks:1,weekly:[info.score]};
 }
 if(period==='month'){
   const ym=String(detail||today().slice(0,7));const info=monthConductInfo(sid,ym);return{score:info.score,grade:info.grade,weeks:info.weekly.length,weekly:info.weekly.map(w=>w.score)};
 }
 if(period==='hki'){
   const info=semesterConductInfo(sid,1,19);return{score:info.score,grade:info.grade,weeks:19,weekly:[]};
 }
 if(period==='hkii'){
   const info=semesterConductInfo(sid,20,35);return{score:info.score,grade:info.grade,weeks:16,weekly:[]};
 }
 const h1=semesterConductInfo(sid,1,19),h2=semesterConductInfo(sid,20,35);const score=(h1.score+h2.score)/2,grade=aggregateConductGrade([h1.grade,h2.grade]);return{score,grade,weeks:35,weekly:[]};
}
function populateReportSelectors(){
 const pEl=document.getElementById('reportPeriod'),m=document.getElementById('reportMonth');if(!pEl||!m)return;
 const weeks=allAcademicWeeks();let html='<optgroup label="Học kỳ 1 · Tuần 1–19">';
 for(let n=1;n<=19;n++){const r=academicWeekRange(n);html+=`<option value="week:${n}">Tuần ${n} · ${fmtDate(isoDate(r.start))}–${fmtDate(isoDate(r.end))}</option>`;}
 html+='</optgroup><optgroup label="Học kỳ 2 · Tuần 20–35">';
 for(let n=20;n<=35;n++){const r=academicWeekRange(n);html+=`<option value="week:${n}">Tuần ${n} · ${fmtDate(isoDate(r.start))}–${fmtDate(isoDate(r.end))}</option>`;}
 html+='</optgroup><optgroup label="Tổng hợp"><option value="hki">Học kỳ 1 · Tuần 1–19</option><option value="hkii">Học kỳ 2 · Tuần 20–35</option><option value="year">Cả năm · Tuần 1–35</option></optgroup><optgroup label="Khác"><option value="month">Theo tháng</option></optgroup>';
 const old=pEl.value;pEl.innerHTML=html;const cur=academicWeekNumber(today());const preferred=cur?`week:${cur}`:'hki';if(old&&pEl.querySelector(`option[value="${CSS.escape(old)}"]`))pEl.value=old;else pEl.value=preferred;
 const months=[...new Set(weeks.map(x=>isoDate(x.start).slice(0,7)))];m.innerHTML=months.map(x=>{const[y,mo]=x.split('-');return`<option value="${x}">Tháng ${mo}/${y}</option>`}).join('');const tm=today().slice(0,7);if(months.includes(tm))m.value=tm;else if(months.length)m.value=months[months.length-1];document.getElementById('reportMonthBox')?.classList.toggle('show',pEl.value==='month');
}
function updateReportPeriodUI(){const p=document.getElementById('reportPeriod')?.value||`week:${academicWeekNumber(today())||1}`;populateReportSelectors();const el=document.getElementById('reportPeriod');if(el&&p)el.value=p;document.getElementById('reportMonthBox')?.classList.toggle('show',p==='month');}
function getReportSelection(){const raw=document.getElementById('reportPeriod')?.value||`week:${academicWeekNumber(today())||1}`;let period=raw,detail='';if(raw.startsWith('week:')){period='week';detail=raw.split(':')[1]}else if(raw==='month'){period='month';detail=document.getElementById('reportMonth')?.value||today().slice(0,7)}return{period,detail,range:periodRange(period,detail)}}
function populateCompetitionPeriods(){
 const el=document.getElementById('compPeriod');
 if(!el)return;
 const current=el.value;
 let html='<optgroup label="Học kỳ 1 · Tuần 1–19">';
 for(let n=1;n<=19;n++){const r=academicWeekRange(n);html+=`<option value="week:${n}">Tuần ${n} · ${fmtDate(isoDate(r.start))}–${fmtDate(isoDate(r.end))}</option>`;}
 html+='</optgroup><optgroup label="Học kỳ 2 · Tuần 20–35">';
 for(let n=20;n<=35;n++){const r=academicWeekRange(n);html+=`<option value="week:${n}">Tuần ${n} · ${fmtDate(isoDate(r.start))}–${fmtDate(isoDate(r.end))}</option>`;}
 html+='</optgroup><optgroup label="Tổng hợp">';
 html+='<option value="hki">Học kỳ 1 · Tuần 1–19</option><option value="hkii">Học kỳ 2 · Tuần 20–35</option><option value="year">Cả năm · Tuần 1–35</option></optgroup>';
 el.innerHTML=html;
 if(current && el.querySelector(`option[value="${CSS.escape(current)}"]`)) el.value=current;
 else {const w=academicWeekNumber(today());el.value=w?`week:${w}`:'hki';}
}
let competitionViewMode='week', competitionViewDetail=null;
function setCompetitionView(mode,detail){competitionViewMode=mode;competitionViewDetail=detail||null;renderCompetition();}
function competitionCurrentSelection(){
  const w=academicWeekNumber(today())||1; return {mode:competitionViewMode||'week',detail:competitionViewMode==='week'?(competitionViewDetail||w):competitionViewDetail};
}
function competitionSelectionLabel(mode,detail){return competitionPeriodLabel(mode,detail)}
function renderCompetition(){
  const students=visibleStudents().slice().sort((a,b)=>String(a.code||'').localeCompare(String(b.code||''),undefined,{numeric:true,sensitivity:'base'}));
  const sel=competitionCurrentSelection(), mode=sel.mode, detail=sel.detail, rules=getConductRules();
  const results=students.map(s=>{const x=competitionStudentScore(s.id,mode,detail);return {s,score:x.score,label:x.grade,events:x.events};});
  const summary={good:0,fair:0,pass:0,other:0}; results.forEach(x=>{if(x.label==='Tốt')summary.good++;else if(x.label==='Khá')summary.fair++;else if(x.label==='Đạt')summary.pass++;else summary.other++;});
  const ranking=competitionGroupRanking(mode,detail),medals=['🥇','🥈','🥉'],board=getAttentionBoard(),ar=getAttentionRules();
  const host=document.getElementById('competitionContent')||document.getElementById('competitionBody')?.parentElement?.parentElement; if(!host)return;
  const weeks=Array.from({length:40},(_,i)=>i+1);
  const months=[...new Set(weeks.map(n=>{const r=academicWeekRange(n);return r?isoDate(r.start).slice(0,7):''}).filter(Boolean))];
  const menu=`<div class="competition-period-picker"><button class="btn" type="button" onclick="toggleCompetitionPicker()">🗓️ Chọn tuần muốn xem ▾</button><div id="competitionPickerMenu" class="competition-picker-menu hidden">${weeks.map(n=>{const r=academicWeekRange(n);return `<button type="button" onclick="setCompetitionView('week',${n})">Tuần số ${String(n).padStart(2,'0')} · ${fmtDate(isoDate(r.start))}–${fmtDate(isoDate(r.end))}</button>`}).join('')}<div class="picker-sep"></div>${months.map(x=>{const [y,m]=x.split('-');return `<button type="button" onclick="setCompetitionView('month','${x}')">Tháng ${m}/${y}</button>`}).join('')}<div class="picker-sep"></div><button type="button" onclick="setCompetitionView('semester','hki')">Học kì 1 · Tuần 01–18</button><button type="button" onclick="setCompetitionView('semester','hkii')">Học kì 2 · Tuần 19–37</button><button type="button" onclick="setCompetitionView('year','year')">Cả năm · Tuần 01–37</button></div></div>`;
  host.innerHTML=`<div class="page-head"><div><h2>Thi đua</h2><div class="muted">Theo dõi điểm, hạnh kiểm, biến động điểm và xếp hạng tổ</div></div></div><div class="competition-period-bar"><div class="competition-current-period"><span>Đang xem</span><strong>${esc(competitionSelectionLabel(mode,detail))}</strong></div>${menu}</div><div class="grid cards"><div class="card stat"><div class="label">Tốt</div><div class="value">${summary.good}</div><div class="hint">Học sinh</div></div><div class="card stat"><div class="label">Khá</div><div class="value">${summary.fair}</div><div class="hint">Học sinh</div></div><div class="card stat"><div class="label">Đạt</div><div class="value">${summary.pass}</div><div class="hint">Học sinh</div></div><div class="card stat"><div class="label">Chưa đạt</div><div class="value">${summary.other}</div><div class="hint">Học sinh</div></div></div><div class="competition-grid"><div class="card"><h3>🏆 Hạnh kiểm theo học sinh</h3><div class="table-wrap"><table class="table"><thead><tr><th>STT</th><th>Mã HS</th><th>Họ và tên</th><th>Điểm</th><th>Hạnh kiểm</th><th>Biến động</th></tr></thead><tbody>${results.map((x,i)=>`<tr><td>${i+1}</td><td><b>${esc(x.s.code)}</b></td><td>${esc(x.s.name)}</td><td><button class="btn secondary small score-link" onclick="openCompetitionHistory('${esc(x.s.id)}','${mode}','${esc(detail??'')}')">${x.score.toFixed(1)}</button></td><td><span class="badge ${x.label==='Tốt'?'b-green':x.label==='Khá'?'b-blue':x.label==='Đạt'?'b-yellow':'b-red'}">${x.label}</span></td><td>${x.events.length} lần <button class="btn secondary small" onclick="openCompetitionHistory('${esc(x.s.id)}','${mode}','${esc(detail??'')}')">Xem</button></td></tr>`).join('')}</tbody></table></div></div><div class="card"><h3>📊 Bảng xếp hạng tổ</h3><div class="muted">Theo ${esc(competitionPeriodLabel(mode,detail))}</div><div class="group-ranking-list">${ranking.length?ranking.map((x,i)=>`<div class="group-rank-item"><div class="group-rank-no">${medals[i]||`${i+1}️⃣`}</div><div class="group-rank-main"><b>Tổ ${esc(x.group)}</b><div class="mini">${x.count} học sinh</div></div><div class="group-rank-score">${x.score.toFixed(1)}</div></div>`).join(''):'<div class="empty">Chưa có dữ liệu tổ.</div>'}</div></div></div><div class="card" style="margin-top:16px"><h3>🔔 Theo dõi học sinh cần quan tâm</h3><div class="muted">Tự động phân loại từ chuyên cần, hạnh kiểm, xu hướng điểm và số lần vi phạm.</div>${isAdmin()?`<div class="alert-settings"><label>Nghỉ KP từ<input id="alertAbsentThreshold" type="number" min="0" value="${ar.absent}"></label><label>Đi muộn từ<input id="alertLateThreshold" type="number" min="0" value="${ar.late}"></label><label>Điểm HK dưới<input id="alertLowConductThreshold" type="number" min="0" value="${ar.lowConduct}"></label><label>Vi phạm từ<input id="alertViolationThreshold" type="number" min="0" value="${ar.violations}"></label><label>Giảm điểm gần đây<input id="alertDeclineThreshold" type="number" min="0" value="${ar.decline}"></label><button class="btn" onclick="saveAttentionRules()">Lưu ngưỡng</button></div>`:''}<div class="alert-board"><div class="alert-column"><h3>🔴 Cần quan tâm (${board.high.length})</h3>${board.high.length?board.high.map(x=>`<div class="alert-student"><div><b>${esc(x.s.code)} · ${esc(x.s.name)}</b><div class="mini">${esc(x.reasons.join(' · '))}</div></div><div class="alert-student-actions"><button class="btn secondary small" onclick="viewStudent('${esc(x.s.id)}')">Hồ sơ 360°</button></div></div>`).join(''):'<div class="empty">Chưa có học sinh.</div>'}</div><div class="alert-column"><h3>🟠 Cần theo dõi (${board.watch.length})</h3>${board.watch.length?board.watch.map(x=>`<div class="alert-student"><div><b>${esc(x.s.code)} · ${esc(x.s.name)}</b><div class="mini">${esc(x.reasons.join(' · '))}</div></div><div class="alert-student-actions"><button class="btn secondary small" onclick="viewStudent('${esc(x.s.id)}')">Hồ sơ 360°</button></div></div>`).join(''):'<div class="empty">Chưa có học sinh.</div>'}</div><div class="alert-column"><h3>🟢 Tiến bộ tích cực (${board.positive.length})</h3>${board.positive.length?board.positive.map(x=>`<div class="alert-student"><div><b>${esc(x.s.code)} · ${esc(x.s.name)}</b><div class="mini">${esc(x.positives.join(' · '))}</div></div><div class="alert-student-actions"><button class="btn secondary small" onclick="viewStudent('${esc(x.s.id)}')">Hồ sơ 360°</button></div></div>`).join(''):'<div class="empty">Chưa có học sinh nổi bật theo tiêu chí hiện tại.</div>'}</div></div></div><div class="card" style="margin-top:16px"><h3>Nguyên tắc xếp hạnh kiểm</h3><div class="muted">Tốt ≥ ${rules.good} · Khá ≥ ${rules.fair} · Đạt ≥ ${rules.pass} · Dưới ${rules.pass}: Chưa đạt · Điểm khởi đầu: ${rules.base}</div></div>`;
}
function toggleCompetitionPicker(){document.getElementById('competitionPickerMenu')?.classList.toggle('hidden')}
document.addEventListener('click',function(e){const picker=e.target.closest('.competition-period-picker');if(!picker)document.getElementById('competitionPickerMenu')?.classList.add('hidden')});
function gradeBadgeClass(g){
 return g==='Tốt'?'b-green':g==='Khá'?'b-blue':g==='Đạt'?'b-yellow':'b-red';
}
function gradeShortCode(g){
 return g==='Tốt'?'T':g==='Khá'?'K':g==='Đạt'?'Đ':'CĐ';
}
function summarizeMonthGradesText(gradesList){
 const c={'Tốt':0,'Khá':0,'Đạt':0,'Chưa đạt':0};
 (gradesList||[]).forEach(g=>{if(c[g]!==undefined)c[g]++;});
 const parts=[];
 if(c['Tốt'])parts.push(`${c['Tốt']} Tốt`);
 if(c['Khá'])parts.push(`${c['Khá']} Khá`);
 if(c['Đạt'])parts.push(`${c['Đạt']} Đạt`);
 if(c['Chưa đạt'])parts.push(`${c['Chưa đạt']} CĐ`);
 return {text:parts.join(' · ')||'—',counts:c};
}
function buildSemesterMonthlyData(periodType){
 const p=(periodType==='hki'||periodType==='hkii'||periodType==='year')?periodType:(defaultConductWeekNumber()>=20?'hkii':'hki');
 const students=visibleStudents().slice();
 const clsName=state.settings?.className||currentClass?.class_name||'12A8';
 const yr=state.settings?.year||currentClass?.year||'2026-2027';
 const teacher=state.settings?.teacher||currentUser?.name||'';

 let monthDefs=[];
 if(p==='hki'){
   const yms=[...new Set(allAcademicWeeks().filter(w=>w.number>=1&&w.number<=19).map(w=>isoDate(w.start).slice(0,7)))];
   monthDefs=yms.map(ym=>{const [y,m]=ym.split('-');return {key:ym,ym,fromWeek:1,toWeek:19,shortLabel:`Tháng ${m}`,fullLabel:`Tháng ${m}/${y}`};});
 }else if(p==='hkii'){
   const yms=[...new Set(allAcademicWeeks().filter(w=>w.number>=20&&w.number<=35).map(w=>isoDate(w.start).slice(0,7)))];
   monthDefs=yms.map(ym=>{const [y,m]=ym.split('-');return {key:ym,ym,fromWeek:20,toWeek:35,shortLabel:`Tháng ${m}`,fullLabel:`Tháng ${m}/${y}`};});
 }else{
   // Cả năm: hiển thị toàn bộ các tháng từ đầu năm đến cuối năm (Tuần 1–35)
   const yms=[...new Set(allAcademicWeeks().filter(w=>w.number>=1&&w.number<=35).map(w=>isoDate(w.start).slice(0,7)))];
   monthDefs=yms.map(ym=>{const [y,m]=ym.split('-');return {key:ym,ym,fromWeek:1,toWeek:35,shortLabel:`T${m}/${y.slice(2)}`,fullLabel:`Tháng ${m}/${y}`};});
 }

 const periodTitle=p==='hki'?'HỌC KỲ I (Tuần 01–19)':p==='hkii'?'HỌC KỲ II (Tuần 20–35)':'CẢ NĂM HỌC (Tuần 01–35)';
 const shortSummaryLabel=p==='hki'?'HK I':p==='hkii'?'HK II':'Cả năm';

 const rows=students.map((s,idx)=>{
   const monthsData=monthDefs.map(md=>{
     const info=monthConductInfo(s.id,md.ym,md.fromWeek,md.toWeek);
     return {key:md.key,ym:md.ym,shortLabel:md.shortLabel,fullLabel:md.fullLabel,score:info.score,grade:info.grade,weeksCount:info.weekly.length};
   });
   let finalScore=100, finalGrade='Tốt', hkiInfo=null, hkiiInfo=null;
   if(p==='hki'){
     const sem=semesterConductInfo(s.id,1,19);
     finalScore=sem.score; finalGrade=sem.grade;
   }else if(p==='hkii'){
     const sem=semesterConductInfo(s.id,20,35);
     finalScore=sem.score; finalGrade=sem.grade;
   }else{
     hkiInfo=semesterConductInfo(s.id,1,19);
     hkiiInfo=semesterConductInfo(s.id,20,35);
     finalScore=(hkiInfo.score+hkiiInfo.score)/2;
     finalGrade=aggregateConductGrade([hkiInfo.grade,hkiiInfo.grade]);
   }
   const monthSummary=summarizeMonthGradesText(monthsData.map(m=>m.grade));
   return {
     stt:idx+1,
     student:s,
     months:monthsData,
     monthSummary,
     hkiInfo,
     hkiiInfo,
     finalScore,
     finalGrade
   };
 });

 const monthTotals=monthDefs.map((md,mIdx)=>{
   const dist={'Tốt':0,'Khá':0,'Đạt':0,'Chưa đạt':0};
   let sum=0;
   rows.forEach(r=>{
     const cell=r.months[mIdx];
     if(cell){sum+=cell.score;if(dist[cell.grade]!==undefined)dist[cell.grade]++;}
   });
   return {shortLabel:md.shortLabel,fullLabel:md.fullLabel,dist,avg:rows.length?sum/rows.length:100};
 });

 const finalDist={'Tốt':0,'Khá':0,'Đạt':0,'Chưa đạt':0};
 let finalSum=0;
 rows.forEach(r=>{finalSum+=r.finalScore;if(finalDist[r.finalGrade]!==undefined)finalDist[r.finalGrade]++;});

 return {
   period:p,
   periodTitle,
   shortSummaryLabel,
   className:clsName,
   year:yr,
   teacher,
   monthDefs,
   rows,
   monthTotals,
   finalDist,
   finalAvg:rows.length?finalSum/rows.length:100
 };
}

function quickSelectSemesterReport(sem,scrollToCard=true){
 populateReportSelectors();
 const pEl=document.getElementById('reportPeriod');
 if(pEl){
   pEl.value=sem;
   updateReportPeriodUI();
   renderReports();
   if(scrollToCard){
     setTimeout(()=>{document.getElementById('semesterMonthlyReportCard')?.scrollIntoView({behavior:'smooth',block:'start'});},80);
   }
 }
}

function renderSemesterMonthlyCard(sel){
 const card=document.getElementById('semesterMonthlyReportCard');
 const b1=document.getElementById('btnQuickSemHKI'),b2=document.getElementById('btnQuickSemHKII'),b3=document.getElementById('btnQuickSemYear');
 if(b1)b1.classList.toggle('active-sem-pill',sel.period==='hki');
 if(b2)b2.classList.toggle('active-sem-pill',sel.period==='hkii');
 if(b3)b3.classList.toggle('active-sem-pill',sel.period==='year');
 if(!card)return;

 if(!['hki','hkii','year'].includes(sel.period)){
   card.classList.add('hidden');
   return;
 }
 card.classList.remove('hidden');
 const data=buildSemesterMonthlyData(sel.period);
 const titleEl=document.getElementById('semesterMonthlyTitle');
 const subEl=document.getElementById('semesterMonthlySub');
 const headEl=document.getElementById('semesterMonthlyHead');
 const bodyEl=document.getElementById('semesterMonthlyBody');
 const footEl=document.getElementById('semesterMonthlyFoot');
 if(titleEl)titleEl.textContent=`📋 Bảng tổng hợp rèn luyện các tháng — ${data.periodTitle}`;
 if(subEl)subEl.textContent=`Lớp ${data.className} · Năm học ${data.year} · Rà soát điểm TB và xếp loại từng tháng của mỗi học sinh trong cùng một bảng.`;

 const dNow=new Date();
 const signDateEl=document.getElementById('semesterSignDate');
 const signTeacherEl=document.getElementById('semesterSignTeacher');
 if(signDateEl)signDateEl.textContent=`Ngày ${String(dNow.getDate()).padStart(2,'0')} tháng ${String(dNow.getMonth()+1).padStart(2,'0')} năm ${dNow.getFullYear()}`;
 if(signTeacherEl)signTeacherEl.textContent=data.teacher||'';

 const isYear=data.period==='year';
 const headCols=[
   '<th>STT</th>',
   '<th>Mã HS</th>',
   '<th style="text-align:left">Họ và tên</th>',
   '<th>Tổ</th>',
   ...data.monthDefs.map(m=>`<th title="${esc(m.fullLabel)}">${esc(m.shortLabel)}</th>`),
   ...(isYear?['<th>HK I</th>','<th>HK II</th>']:['<th>Tổng hợp tháng</th>']),
   `<th>Điểm TB ${esc(data.shortSummaryLabel)}</th>`,
   `<th>Xếp loại ${esc(data.shortSummaryLabel)}</th>`
 ];
 if(headEl)headEl.innerHTML=`<tr>${headCols.join('')}</tr>`;

 const totalColCount=headCols.length;
 if(!data.rows.length){
   if(bodyEl)bodyEl.innerHTML=`<tr><td colspan="${totalColCount}" class="empty">Chưa có học sinh trong lớp.</td></tr>`;
   if(footEl)footEl.innerHTML='';
   return;
 }

 const histMode=isYear?'year':'semester';
 const histDetail=isYear?'year':data.period;

 if(bodyEl){
   bodyEl.innerHTML=data.rows.map(r=>{
     const mCells=r.months.map(m=>`<td class="sm-month-cell" onclick="openCompetitionHistory('${esc(r.student.id)}','month','${esc(m.ym)}')" title="Xem biến động ${esc(m.fullLabel)} của ${esc(r.student.name)}"><div class="sm-score">${m.score.toFixed(1)}</div><span class="badge ${gradeBadgeClass(m.grade)}">${m.grade}</span></td>`).join('');
     const midCells=isYear
       ?`<td class="sm-month-cell"><div class="sm-score">${r.hkiInfo.score.toFixed(1)}</div><span class="badge ${gradeBadgeClass(r.hkiInfo.grade)}">${r.hkiInfo.grade}</span></td><td class="sm-month-cell"><div class="sm-score">${r.hkiiInfo.score.toFixed(1)}</div><span class="badge ${gradeBadgeClass(r.hkiiInfo.grade)}">${r.hkiiInfo.grade}</span></td>`
       :`<td class="sm-summary-text">${esc(r.monthSummary.text)}</td>`;
     return `<tr>
       <td>${r.stt}</td>
       <td><b>${esc(r.student.code||'')}</b></td>
       <td style="text-align:left"><b>${esc(r.student.name||'')}</b></td>
       <td>${esc(r.student.group||'')}</td>
       ${mCells}
       ${midCells}
       <td><button type="button" class="btn secondary small score-link" onclick="openCompetitionHistory('${esc(r.student.id)}','${histMode}','${histDetail}')" title="Xem chi tiết biến động điểm cả kỳ">${r.finalScore.toFixed(1)}</button></td>
       <td><span class="badge ${gradeBadgeClass(r.finalGrade)}">${r.finalGrade}</span></td>
     </tr>`;
   }).join('');
 }

 if(footEl){
   const mFoot=data.monthTotals.map(mt=>`<td><div style="font-weight:800">${mt.avg.toFixed(1)}</div><div class="mini">${mt.dist['Tốt']}T · ${mt.dist['Khá']}K · ${mt.dist['Đạt']}Đ · ${mt.dist['Chưa đạt']}CĐ</div></td>`).join('');
   const midFoot=isYear?'<td colspan="2" class="mini">Tổng hợp 2 kỳ</td>':`<td class="mini">Sĩ số: ${data.rows.length} HS</td>`;
   footEl.innerHTML=`<tr class="sm-foot-row">
     <td colspan="4" style="text-align:left;font-weight:800">📊 Tổng hợp toàn lớp</td>
     ${mFoot}
     ${midFoot}
     <td style="font-weight:800">${data.finalAvg.toFixed(1)}</td>
     <td><div class="mini" style="font-weight:700">Tốt: ${data.finalDist['Tốt']} · Khá: ${data.finalDist['Khá']}<br>Đạt: ${data.finalDist['Đạt']} · CĐ: ${data.finalDist['Chưa đạt']}</div></td>
   </tr>`;
 }
}

function renderReports(){
 const sel=getReportSelection(),a=visibleStudents(),range=sel.range||periodRange('week',academicWeekNumber(today()));if(!range)return;
 const results=a.map(s=>({s,att:attendanceCountsInRange(s.id,range),conduct:conductResultForPeriod(s.id,sel.period,sel.detail)}));
 const c={present:0,late:0,excused:0,absent:0};results.forEach(x=>Object.keys(c).forEach(k=>c[k]+=Number(x.att[k]||0)));
 const grades={Tốt:0,Khá:0,Đạt:0,'Chưa đạt':0};results.forEach(x=>grades[x.conduct.grade]++);
 const totalConduct=results.reduce((sum,x)=>sum+x.conduct.score,0);const avgConduct=results.length?totalConduct/results.length:100;
 document.getElementById('reportPrintTitle').textContent=`BÁO CÁO TỔNG HỢP — ${sel.range.label} — Lớp ${state.settings?.className||'12A8'} — Năm học ${state.settings?.year||'2026-2027'}`;
 document.getElementById('reportCards').innerHTML=[['Sĩ số',a.length],['Có mặt',c.present],['Đi muộn',c.late],['Nghỉ phép',c.excused],['Nghỉ KP',c.absent],['TB Hạnh kiểm',avgConduct.toFixed(1)],['Tốt',grades['Tốt']],['Khá',grades['Khá']],['Đạt',grades['Đạt']],['Chưa đạt',grades['Chưa đạt']]].map(x=>`<div class="card stat"><div class="label">${x[0]}</div><div class="value">${x[1]}</div></div>`).join('');
 renderSemesterMonthlyCard(sel);
 document.getElementById('reportBody').innerHTML=a.map((s,i)=>{const z=results.find(x=>x.s.id===s.id);return `<tr><td>${i+1}</td><td><b>${esc(s.name)}</b></td><td>${z.att.present}</td><td>${z.att.excused}</td><td>${z.att.absent}</td><td>${z.att.late}</td><td>${z.conduct.score.toFixed(1)}</td><td><span class="badge ${z.conduct.grade==='Tốt'?'b-green':z.conduct.grade==='Khá'?'b-blue':z.conduct.grade==='Đạt'?'b-yellow':'b-red'}">${z.conduct.grade}</span></td></tr>`}).join('');
 try{decorateResponsiveStudentTables(document.getElementById('reportGeneralCard'))}catch(e){}
}
function attendanceCountsInRange(sid,range){
 const o={present:0,late:0,excused:0,absent:0},start=dateObj(range?.start),end=dateObj(range?.end),latest=dateObj(today());
 if(!start||!end)return o;const last=end>latest?latest:end;
 for(let d=new Date(start);d<=last;d.setDate(d.getDate()+1)){const date=isoDate(d);['sang','chieu'].forEach(session=>{if(!isClassSessionScheduled(date,session))return;const status=attendanceStatusFor(sid,date,session);if(Object.prototype.hasOwnProperty.call(o,status))o[status]++;});}
 return o;
}
function printSelectedReport(){
 document.body.classList.remove('print-monthly-conduct-only');
 renderReports();
 setTimeout(()=>window.print(),60);
}
function printSemesterMonthlyConductOnly(){
 const sel=getReportSelection();
 if(!['hki','hkii','year'].includes(sel.period)){
   quickSelectSemesterReport(defaultConductWeekNumber()>=20?'hkii':'hki',false);
 }else{
   renderReports();
 }
 const curSel=getReportSelection();
 const data=buildSemesterMonthlyData(curSel.period);
 document.getElementById('reportPrintTitle').textContent=`BẢNG TỔNG HỢP RÈN LUYỆN CÁC THÁNG — ${data.periodTitle} — Lớp ${data.className} — Năm học ${data.year}`;
 document.body.classList.add('print-monthly-conduct-only');
 const cleanup=()=>{document.body.classList.remove('print-monthly-conduct-only');renderReports();window.removeEventListener('afterprint',cleanup);};
 window.addEventListener('afterprint',cleanup);
 setTimeout(()=>{window.print();setTimeout(cleanup,1500);},80);
}
