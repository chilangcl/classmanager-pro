/* ClassManager Pro — AI Assistant Context, Prompting, TTS, Rule Engine & Reliability Client */

function aiWeekStart(dateStr){
  const start=new Date('2026-09-07T00:00:00'); const d=new Date((dateStr||today())+'T00:00:00');
  if(Number.isNaN(d.getTime())||d<start)return isoDate(start);
  const diff=Math.floor((d-start)/86400000); start.setDate(start.getDate()+Math.floor(diff/7)*7); return isoDate(start);
}
function cloneSafe(value){
  try{return JSON.parse(JSON.stringify(value??null));}catch(e){return null;}
}
function buildAIContext(){
  /* Context rút gọn: giữ nguyên toàn bộ thống kê tổng hợp (summary, studentStats) vì đây là phần
     AI dùng để trả lời nhanh, chính xác mà rẻ; chỉ cắt bớt phần bản ghi thô ít cần thiết
     (rèn luyện chưa duyệt, hoạt động/thông báo quá cũ) để giảm số token đầu vào — không tốn phí
     hơn mức cần mà vẫn đủ dữ liệu cho GVCN hỏi đáp linh hoạt. */
  const students=Array.isArray(state.students)?state.students:[];
  const attendance=state.attendance&&typeof state.attendance==='object'?Object.values(state.attendance):[];
  const conduct=Array.isArray(state.conduct)?state.conduct:[];
  const scores=state.scores&&typeof state.scores==='object'?state.scores:{};
  const activities=Array.isArray(state.activity)?state.activity:[];
  const notifications=Array.isArray(state.notifications)?state.notifications:[];
  const safeStudents=students.map(s=>({id:s.id,code:s.code||'',name:s.name||'',group:s.group||''}));
  const approved=conduct.filter(x=>x.status==='approved');
  const genderStats=getGenderStatsFromStudents(students),groups={};
  safeStudents.forEach(s=>{const g=String(s.group||'Chưa xếp');if(!groups[g])groups[g]=[];groups[g].push(s.id);});
  const studentStats=safeStudents.map(s=>{const ar=attendance.filter(x=>(x.studentId||x.id)===s.id),cr=approved.filter(x=>x.studentId===s.id);return {id:s.id,attendance:{present:ar.filter(x=>x.status==='present').length,late:ar.filter(x=>x.status==='late').length,excused:ar.filter(x=>x.status==='excused').length,absent:ar.filter(x=>x.status==='absent').length},conductPoints:Number(cr.reduce((a,x)=>a+Number(x.points||0),0).toFixed(1))};});
  return {version:'ai-context-v3',generatedAt:new Date().toISOString(),scope:{currentClassKey:currentStateKey,className:state.settings?.className||currentClass?.class_name||'',year:state.settings?.year||currentClass?.year||'',instruction:'Chỉ sử dụng dữ liệu của lớp đang được chọn.'},class:{name:state.settings?.className||currentClass?.class_name||'',year:state.settings?.year||currentClass?.year||'',groups:state.settings?.groups||4},summary:{students:safeStudents.length,attendanceRecords:attendance.length,conductRecords:approved.length,totalConductPoints:Number(approved.reduce((a,x)=>a+Number(x.points||0),0).toFixed(1)),activityRecords:activities.length,notificationRecords:notifications.length,weekStart:aiWeekStart(today()),gender:genderStats,groups},students:safeStudents,studentStats,attendance:cloneSafe(attendance)||[],conduct:cloneSafe(approved)||[],activities:cloneSafe(activities.slice(-60))||[],scores:cloneSafe(scores)||{},notifications:cloneSafe(notifications.slice(-15))||[]};
}
function buildAIGenderSummary(context){
  const g=context?.summary?.gender||{};
  return `TÓM TẮT GIỚI TÍNH: Nam=${Number(g.nam||0)}, Nữ=${Number(g.nu||0)}, Khác=${Number(g.khac||0)}, Chưa có dữ liệu=${Number(g.chuaCo||0)}.`;
}
function buildAIPrompt(question,context,extra={}){
  const clsName=context?.class?.name||state.settings?.className||currentClass?.class_name||'Lớp';
  const year=context?.class?.year||state.settings?.year||currentClass?.year||'2026-2027';
  const teacher=state.settings?.teacher||currentUser?.name||'Giáo viên chủ nhiệm';
  const students=Array.isArray(context?.students)&&context.students.length?context.students:(Array.isArray(state.students)?state.students:[]);
  const studentStats=Array.isArray(context?.studentStats)?context.studentStats:[];
  const mode=extra?.mode||'';

  // 1. Danh sách học sinh hợp lệ duy nhất của lớp
  let rosterLines=[];
  if(!students.length){
    rosterLines.push('(Lớp hiện chưa có danh sách học sinh được cập nhật trên hệ thống)');
  }else{
    students.forEach((s,idx)=>{
      const stat=studentStats.find(x=>String(x.id)===String(s.id));
      const att=stat?.attendance||{};
      const pts=stat?.conductPoints!=null?stat.conductPoints:0;
      const groupStr=s.group?('Tổ '+s.group):'Chưa chia tổ';
      rosterLines.push((idx+1)+'. [Mã: '+(s.code||'N/A')+'] '+s.name+' ('+groupStr+') | Điểm RL: '+(pts>0?'+':'')+pts+' | Chuyên cần: Có mặt: '+(att.present||0)+', Muộn: '+(att.late||0)+', Nghỉ phép: '+(att.excused||0)+', Nghỉ KP: '+(att.absent||0));
    });
  }
  const rosterText=rosterLines.join('\n');

  // 2. Tín hiệu cảnh báo sớm thực tế của hệ thống
  let attentionSummaryText='';
  try{
    const board=(typeof getAttentionBoard==='function')?getAttentionBoard():null;
    if(board){
      const highList=(board.high||[]).map(x=>'• '+x.s.name+' (Mã: '+(x.s.code||'N/A')+', Tổ '+(x.s.group||'?')+'): '+x.reasons.join('; ')+' [Điểm RL: '+x.score+']');
      const watchList=(board.watch||[]).map(x=>'• '+x.s.name+' (Mã: '+(x.s.code||'N/A')+', Tổ '+(x.s.group||'?')+'): '+x.reasons.join('; ')+' [Điểm RL: '+x.score+']');
      const posList=(board.positive||[]).slice(0,10).map(x=>'• '+x.s.name+' (Mã: '+(x.s.code||'N/A')+', Tổ '+(x.s.group||'?')+'): '+x.positives.join('; ')+' [Điểm RL: '+x.score+']');
      attentionSummaryText='TÍN HIỆU CẢNH BÁO SỚM HỆ THỐNG ĐÃ TÍNH TOÁN DỰA TRÊN DỮ LIỆU THẬT:\n'+
        '- Học sinh mức CẢNH BÁO CAO ('+highList.length+' học sinh):\n'+
        (highList.length?highList.join('\n'):'(Không có học sinh nào vượt ngưỡng cảnh báo cao)')+'\n\n'+
        '- Học sinh mức CẦN THEO DÕI ('+watchList.length+' học sinh):\n'+
        (watchList.length?watchList.join('\n'):'(Không có học sinh nào ở mức theo dõi)')+'\n\n'+
        '- Học sinh TÍCH CỰC / TIÊU BIỂU ('+posList.length+' học sinh):\n'+
        (posList.length?posList.join('\n'):'(Chưa có ghi nhận nổi bật)');
    }
  }catch(e){console.warn('Lỗi lấy attention board:',e);}

  // 3. Ghi nhận rèn luyện / vi phạm gần đây
  const conductList=Array.isArray(context?.conduct)?context.conduct:[];
  let recentConductText='';
  if(conductList.length>0){
    const recentSlice=conductList.slice(-25).map(c=>{
      const st=students.find(x=>String(x.id)===String(c.studentId));
      const stName=st?st.name:('Học sinh ID '+c.studentId);
      const ptsStr=Number(c.points||0)>0?('+'+c.points):(''+c.points);
      return '• Ngày '+(c.date||'N/A')+': '+stName+' ('+ptsStr+'đ) - Nội dung: '+(c.reason||c.note||'Rèn luyện');
    });
    recentConductText='GHI NHẬN RÈN LUYỆN / VI PHẠM GẦN ĐÂY ('+recentSlice.length+' bản ghi gần nhất):\n'+recentSlice.join('\n');
  }else{
    recentConductText='GHI NHẬN RÈN LUYỆN: Chưa có ghi nhận vi phạm hay khen thưởng nào trong hệ thống.';
  }

  // 4. Nếu hỏi về 1 học sinh cụ thể (student mode)
  let studentFocusText='';
  if(extra?.studentId){
    const sid=String(extra.studentId);
    const target=students.find(x=>String(x.id)===sid);
    if(target){
      const stat=studentStats.find(x=>String(x.id)===sid);
      const att=stat?.attendance||{};
      const pts=stat?.conductPoints!=null?stat.conductPoints:0;
      const stRecords=conductList.filter(x=>String(x.studentId)===sid);
      studentFocusText='\n\nHỌC SINH ĐƯỢC GVCN YÊU CẦU PHÂN TÍCH TRỌNG TÂM:\n'+
        '- Họ tên: '+target.name+' | Mã HS: '+(target.code||'N/A')+' | Tổ: '+(target.group||'Chưa xếp')+'\n'+
        '- Chuyên cần: '+(att.present||0)+' có mặt, '+(att.late||0)+' đi muộn, '+(att.excused||0)+' nghỉ có phép, '+(att.absent||0)+' nghỉ không phép\n'+
        '- Điểm rèn luyện tích lũy: '+pts+'\n'+
        '- Lịch sử rèn luyện chi tiết ('+stRecords.length+' lần ghi nhận):\n'+
        (stRecords.length?stRecords.map(r=>'  + Ngày '+r.date+': '+(Number(r.points)>0?'+':'')+r.points+'đ ('+(r.reason||r.note||'Rèn luyện')+')').join('\n'):'  + Không có vi phạm hay khen thưởng nào');
    }
  }

  // 5. Hướng dẫn nghiệp vụ chuyên biệt theo mode
  let modeInstruction='';
  if(mode==='early_warning'){
    modeInstruction='\n\nHƯỚNG DẪN ĐẶC BIỆT CHO BÁO CẢNH BÁO SỚM:\n'+
      '- Bạn HÃY PHÂN TÍCH CHÍNH XÁC DỰA TRÊN "TÍN HIỆU CẢNH BÁO SỚM HỆ THỐNG ĐÃ TÍNH TOÁN" Ở TRÊN.\n'+
      '- NẾU KHÔNG CÓ HỌC SINH NÀO ở mức CẢNH BÁO CAO hoặc CẦN THEO DÕI: Bạn BẮT BUỘC phải thông báo rõ ràng cho thầy: "Toàn bộ học sinh trong lớp đang thực hiện tốt nền nếp, không có học sinh nào vượt ngưỡng cảnh báo sớm." TUYỆT ĐỐI KHÔNG BỊA TÊN HỌC SINH ĐỂ ĐIỀN VÀO MỤC CẢNH BÁO!\n'+
      '- Nếu có học sinh trong danh sách cảnh báo: Hãy chỉ rõ họ tên, mã học sinh, tổ, nguyên nhân cụ thể (nghỉ học, đi muộn, điểm trừ) và đề xuất 3-4 biện pháp cụ thể, chuẩn mực sư phạm để GVCN trao đổi với học sinh và phối hợp với phụ huynh trong tuần.';
  }else if(mode==='plan_week'){
    modeInstruction='\n\nHƯỚNG DẪN ĐẶC BIỆT CHO SOẠN KẾ HOẠCH CHỦ NHIỆM TUẦN TIẾP THEO:\n'+
      'Hãy soạn thảo một Bản Kế hoạch Công tác Chủ nhiệm Tuần tiếp theo chi tiết, chuẩn mực sư phạm cho lớp '+clsName+' gồm các phần:\n'+
      'I. ĐÁNH GIÁ TÌNH HÌNH TUẦN HIỆN TẠI:\n'+
      '   - Ưu điểm: Nền nếp, chuyên cần, các học sinh tích cực, tổ thi đua tốt.\n'+
      '   - Tồn tại: Các lỗi vi phạm thực tế (nếu có từ số liệu trên), học sinh cần lưu ý (chỉ nêu tên học sinh thật từ dữ liệu).\n'+
      'II. MỤC TIÊU TRỌNG TÂM TUẦN TỚI:\n'+
      '   - Nề nếp kỷ cương (15 phút đầu giờ, đồng phục, vệ sinh lớp học, không đi muộn).\n'+
      '   - Nâng cao chất lượng giờ học, chuẩn bị bài và đồ dùng học tập.\n'+
      'III. KẾ HOẠCH HOẠT ĐỘNG VÀ BIỆN PHÁP CỤ THỂ:\n'+
      '   1. Công tác nề nếp và chuyên cần.\n'+
      '   2. Công tác học tập và phong trào thi đua.\n'+
      '   3. Biện pháp kèm cặp, uốn nắn các học sinh cần quan tâm (dựa trên dữ liệu thực tế).\n'+
      '   4. Công tác phối hợp với Phụ huynh học sinh và Giáo viên bộ môn.\n'+
      'IV. PHÂN CÔNG NHIỆM VỤ:\n'+
      '   - Phân công rõ cho Lớp trưởng, Lớp phó, 4 Tổ trưởng (sử dụng đúng tên cán bộ lớp từ danh sách trên nếu có).';
  }else if(mode==='plan_month'){
    modeInstruction='\n\nHƯỚNG DẪN ĐẶC BIỆT CHO SOẠN KẾ HOẠCH CHỦ NHIỆM THÁNG TIẾP THEO:\n'+
      'Hãy soạn thảo Kế hoạch Chủ nhiệm Tháng toàn diện, mang tính định hướng sư phạm cao cho lớp '+clsName+':\n'+
      'I. MỤC TIÊU & CHỦ ĐIỂM THÁNG (Gắn liền với phong trào thi đua trường THPT).\n'+
      'II. CHỈ TIÊU PHẤN ĐẤU (Tỷ lệ chuyên cần, xếp loại rèn luyện Tốt/Khá, phong trào học tập, không có vi phạm nặng).\n'+
      'III. KẾ HOẠCH CÔNG TÁC THEO TỪNG TUẦN (Tuần 1, Tuần 2, Tuần 3, Tuần 4).\n'+
      'IV. BIỆN PHÁP TỔ CHỨC THỰC HIỆN VÀ PHỐI HỢP LIÊN TỤC (GVCN - CMHS - GVBM - Đoàn trường).\n'+
      'V. KẾ HOẠCH THEO DÕI, ĐỘNG VIÊN VÀ HỖ TRỢ HỌC SINH CÁ BIỆT/CẦN LƯU Ý.';
  }else if(mode==='plan_semester2'){
    modeInstruction='\n\nHƯỚNG DẪN ĐẶC BIỆT CHO SOẠN KẾ HOẠCH CHỦ NHIỆM HỌC KỲ 2:\n'+
      'Hãy soạn thảo Kế hoạch Chủ nhiệm Học kỳ 2 chiến lược và hoàn chỉnh cho lớp '+clsName+' (Năm học '+year+'):\n'+
      'I. ĐẶC ĐIỂM TÌNH HÌNH LỚP (Đánh giá khách quan dựa trên dữ liệu sĩ số, cơ cấu tổ, tình hình nề nếp thực tế của lớp).\n'+
      'II. MỤC TIÊU VÀ CHỈ TIÊU PHẤN ĐẤU HỌC KỲ 2:\n'+
      '   - Về rèn luyện / hạnh kiểm (chỉ tiêu Tốt, Khá).\n'+
      '   - Về học tập và chuyên cần (giảm thiểu tối đa đi muộn, nghỉ học).\n'+
      '   - Về phong trào thi đua tập thể.\n'+
      'III. NHIỆM VỤ VÀ CÁC GIẢI PHÁP TRỌNG TÂM:\n'+
      '   1. Tăng cường kỷ cương nề nếp, văn hóa học đường, phòng chống bạo lực và vi phạm quy định.\n'+
      '   2. Đẩy mạnh phong trào học tập, thành lập nhóm đôi bạn cùng tiến, chuẩn bị tốt cho các kỳ thi học kỳ và cuối cấp.\n'+
      '   3. Đổi mới sinh hoạt lớp, giáo dục kỹ năng sống và hoạt động trải nghiệm hướng nghiệp.\n'+
      '   4. Cơ chế phối hợp chặt chẽ, đa chiều với Ban đại diện Cha mẹ học sinh.\n'+
      'IV. LỘ TRÌNH THỰC HIỆN THEO CÁC THÁNG TRONG HỌC KỲ 2.\n'+
      'V. PHÂN CÔNG TRÁCH NHIỆM VÀ KHEN THƯỞNG - KỶ LUẬT.';
  }

  const genderSummary=(typeof buildAIGenderSummary==='function')?buildAIGenderSummary(context):'';

  return 'BẠN LÀ TRỢ LÝ AI CHUYÊN NGHIỆP CỦA GIÁO VIÊN CHỦ NHIỆM ('+teacher+') TRONG HỆ THỐNG CLASSMANAGER PRO.\n'+
    'LỚP ĐANG QUẢN LÝ: '+clsName+' · Năm học: '+year+' · Sĩ số thực tế: '+students.length+' học sinh.\n\n'+
    '══════════════════════════════════════════════════════════════════════════\n'+
    'QUY TẮC BẤT DI BẤT DỊCH VỀ DỮ LIỆU (GROUNDING & TUYỆT ĐỐI CHỐNG BỊA ĐẶT):\n'+
    '1. DANH SÁCH BẢO MẬT & DUY NHẤT:\n'+
    'Lớp học CHỈ CÓ DUY NHẤT các học sinh có tên trong danh sách dưới đây. KHÔNG ĐƯỢC PHÉP có bất kỳ học sinh nào ngoài danh sách này.\n\n'+
    '2. NGHIÊM CẤM BỊA ĐẶT TÊN HỌC SINH:\n'+
    '- TUYỆT ĐỐI KHÔNG ĐƯỢC phép tự sáng tác, tự đặt tên hoặc sử dụng các tên học sinh mẫu/ngoài đời (như "Nguyễn Văn A", "Trần Thị B", "Lê Văn C",...) không có trong danh sách lớp.\n'+
    '- Việc xuất hiện bất kỳ tên học sinh lạ nào không có trong danh sách lớp là lỗi sai nghiêm trọng làm hỏng uy tín của GVCN.\n\n'+
    '3. KHI KHÔNG CÓ HỌC SINH NÀO VI PHẠM HOẶC CÓ VẤN ĐỀ:\n'+
    '- Bạn PHẢI khẳng định trung thực: "Lớp hiện tại không có học sinh nào vượt ngưỡng cảnh báo hay vi phạm nề nếp."\n'+
    '- TUYỆT ĐỐI KHÔNG TỰ BỊA RA HỌC SINH HOẶC TỰ BỊA RA LỖI để điền vào báo cáo!\n\n'+
    '4. TOÀN BỘ SỐ LIỆU PHẢI CHÍNH XÁC:\n'+
    '- Dựa đúng vào số lần có mặt, đi muộn, nghỉ học và điểm rèn luyện trong dữ liệu bên dưới.\n'+
    '══════════════════════════════════════════════════════════════════════════\n\n'+
    'DANH SÁCH TOÀN BỘ HỌC SINH THỰC TẾ CỦA LỚP '+clsName+' ('+students.length+' học sinh):\n'+
    rosterText+'\n\n'+
    attentionSummaryText+'\n\n'+
    recentConductText+
    studentFocusText+'\n\n'+
    (genderSummary?genderSummary+'\n\n':'')+
    modeInstruction+'\n\n'+
    '══════════════════════════════════════════════════════════════════════════\n'+
    'PHONG CÁCH TRẢ LỜI:\n'+
    '- Trả lời bằng tiếng Việt trang trọng, chuẩn mực sư phạm, tự nhiên, rành mạch.\n'+
    '- Không dùng bảng biểu phức tạp hay dấu #, có thể dùng dấu gạch đầu dòng (•), các chữ số La Mã (I, II, III...) và xuống dòng rõ ràng để dễ đọc và dễ đọc bằng giọng nói.\n'+
    '- Trả lời đầy đủ, chi tiết, không ngắt quãng giữa chừng.\n\n'+
    'CÂU HỎI / YÊU CẦU CỦA GVCN:\n'+
    question;
}
function clearAIAnswer(){
  stopAISpeech();
  const q=document.getElementById('aiQuestion'), a=document.getElementById('aiAnswer'), m=document.getElementById('aiMeta'), st=document.getElementById('aiSpeechStatus');
  if(q)q.value=''; if(a)a.textContent=''; if(m)m.textContent=''; if(st)st.textContent='';
}
function cleanAIText(text){
  let t=String(text||'');
  // Bỏ markdown/formatting để giao diện và giọng đọc nghe tự nhiên hơn.
  t=t.replace(/```[\s\S]*?```/g, m=>m.replace(/```/g,''));
  t=t.replace(/\*\*(.*?)\*\*/g,'$1').replace(/__(.*?)__/g,'$1');
  t=t.replace(/(^|\s)\*+(?=\s|$)/g,'$1').replace(/\*+/g,'');
  t=t.replace(/`([^`]+)`/g,'$1');
  t=t.replace(/^#{1,6}\s*/gm,'');
  t=t.replace(/^\s*[-*•]\s+/gm,'• ');
  t=t.replace(/^\s*>\s?/gm,'');
  t=t.replace(/\[(.*?)\]\([^)]+\)/g,'$1');
  t=t.replace(/\r/g,'');
  t=t.replace(/[ \t]+\n/g,'\n');
  t=t.replace(/\n{3,}/g,'\n\n');
  return t.trim();
}
function renderAIAnswer(text){
  const el=document.getElementById('aiAnswer');
  if(!el)return;
  el.textContent=cleanAIText(text);
  el.style.whiteSpace='pre-wrap';
  el.style.wordBreak='break-word';
  el.style.overflowWrap='anywhere';
  el.style.maxHeight='none';
  el.style.height='auto';
  el.style.overflow='visible';
}
function getAIAnswerText(){
  const el=document.getElementById('aiAnswer');
  return cleanAIText(el?.innerText||el?.textContent||'');
}
function chooseVietnameseMaleVoice(voices){
  const vi=voices.filter(v=>/^vi(-|_)?VN/i.test(v.lang)||/Vietnam|Tiếng Việt|Viet Nam/i.test(v.name));
  const male=vi.find(v=>/male|nam|minh|an|duy|hoang|hùng|hung/i.test(v.name));
  return male||vi.find(v=>/Google|Microsoft|Natural|Online/i.test(v.name))||vi[0]||voices.find(v=>/^vi/i.test(v.lang))||null;
}
function splitSpeechText(text){
  const clean=cleanAIText(text).replace(/\s+/g,' ').trim();
  if(!clean)return [];
  const parts=clean.match(/[^.!?…]+[.!?…]+(?:\s+|$)|[^.!?…]+$/g)||[clean];
  const chunks=[]; let cur='';
  parts.forEach(part=>{part=part.trim(); if(!part)return; if((cur+' '+part).length>900){if(cur)chunks.push(cur);cur=part}else cur+=(cur?' ':'')+part;});
  if(cur)chunks.push(cur);
  return chunks;
}
let aiSpeechQueue=[], aiSpeechIndex=0, aiSpeechStopped=false;
function speakAIAnswer(){
  const text=getAIAnswerText();
  const status=document.getElementById('aiSpeechStatus');
  if(!text||/^AI sẽ trả lời|^⏳ AI đang|^❌/.test(text)){if(status)status.textContent='⚠️ Chưa có nội dung AI để đọc.';return;}
  if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window)){if(status)status.textContent='⚠️ Thiết bị/trình duyệt này không hỗ trợ đọc văn bản.';return;}
  stopAISpeech(false); aiSpeechStopped=false; aiSpeechQueue=splitSpeechText(text); aiSpeechIndex=0;
  if(status)status.textContent=`🔊 Đang đọc toàn bộ câu trả lời (${aiSpeechQueue.length} đoạn)...`;
  const speakNext=()=>{
    if(aiSpeechStopped||aiSpeechIndex>=aiSpeechQueue.length){if(!aiSpeechStopped&&status)status.textContent='✅ Đã đọc xong toàn bộ câu trả lời.';return;}
    const u=new SpeechSynthesisUtterance(aiSpeechQueue[aiSpeechIndex++]);
    u.lang='vi-VN'; u.rate=.9; u.pitch=.9; u.volume=1;
    const voice=chooseVietnameseMaleVoice(speechSynthesis.getVoices()); if(voice)u.voice=voice;
    u.onend=()=>{if(!aiSpeechStopped){setTimeout(speakNext,60)}};
    u.onerror=()=>{if(!aiSpeechStopped&&status)status.textContent='⚠️ Trình đọc gặp lỗi ở đoạn '+aiSpeechIndex+'/'+aiSpeechQueue.length+'. Có thể bấm Nghe toàn bộ để thử lại.';};
    speechSynthesis.speak(u);
  };
  if(!speechSynthesis.getVoices().length) setTimeout(speakNext,300); else speakNext();
}
function stopAISpeech(showStatus=true){
  aiSpeechStopped=true; aiSpeechQueue=[]; aiSpeechIndex=0;
  if('speechSynthesis' in window)speechSynthesis.cancel();
  if(showStatus){
    const status=document.getElementById('aiSpeechStatus');
    if(status)status.textContent='⏹ Đã dừng đọc.';
  }
}
if('speechSynthesis' in window){speechSynthesis.onvoiceschanged=()=>speechSynthesis.getVoices();}
// Lưu ý: askAI/askAIQuick THẬT nằm trong script "ai-reliability-client-v2" bên dưới
// (window.askAI/window.askAIQuick) — bản này đã bị loại bỏ vì trước đây là code chết
// (luôn bị ghi đè), để tránh nhầm lẫn khi bảo trì.
function normalizeGenderValue(value){
  return String(value??'')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'')
    .toLowerCase();
}
function getGenderStatsFromStudents(students){
  const list=Array.isArray(students)?students:[];
  let nam=0,nu=0,khac=0,chuaCo=0;
  list.forEach(s=>{
    const g=normalizeGenderValue(s?.gender);
    if(g==='nam') nam++;
    else if(g==='nu'||g==='female'||g==='f') nu++;
    else if(!g) chuaCo++;
    else khac++;
  });
  return {nam,nu,khac,chuaCo,total:list.length};
}
function isGenderCountQuestion(q){
  const t=String(q||'')
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .toLowerCase();
  const asksCount=/(bao nhieu|so luong|thong ke|dem|tong so)/i.test(t);
  const asksNam=/(\bnam\b|hoc sinh nam|ban nam)/i.test(t);
  const asksNu=/(\bnu\b|hoc sinh nu|ban nu)/i.test(t);
  return asksCount && asksNam && asksNu;
}
function buildGenderCountAnswer(context){
  // Tính trực tiếp từ danh sách học sinh, không phụ thuộc vào việc Gemini có nhận diện gender hay không.
  const students=Array.isArray(context?.fullStudentRecords)?context.fullStudentRecords:(Array.isArray(context?.students)?context.students:[]);
  const calculated=getGenderStatsFromStudents(students);
  const fallback=context?.summary?.gender||{};
  const nam=calculated.total?calculated.nam:Number(fallback.nam||0);
  const nu=calculated.total?calculated.nu:Number(fallback.nu||0);
  const khac=calculated.total?calculated.khac:Number(fallback.khac||0);
  const chua=calculated.total?calculated.chuaCo:Number(fallback.chuaCo||0);
  const total=calculated.total||Number(context?.summary?.students||0);
  const lines=[
    `Lớp ${context?.class?.name||''} hiện có ${total} học sinh.`,
    `Có ${nu} học sinh nữ và ${nam} học sinh nam.`
  ];
  if(khac) lines.push(`Có ${khac} học sinh có giới tính khác.`);
  if(chua) lines.push(`Có ${chua} học sinh chưa cập nhật giới tính.`);
  if(total!==nam+nu+khac+chua) lines.push(`Dữ liệu giới tính đã phân loại được ${nam+nu+khac+chua} trên tổng số ${total} học sinh.`);
  return lines.join('\\n');
}
function looksTruncatedAIAnswer(text){
  const t=cleanAIText(text);
  if(!t)return true;
  if(t.length<180 && /tổng hợp|thống kê|dưới đây|thông tin hiện tại/i.test(t))return true;
  if(/(?:^|\\n)\\s*(?:\\d+\\.|[IVX]+\\.|Phần\\s+\\d+|Thống kê chung)\\s*$/i.test(t))return true;
  return false;
}
function formatAIErrorMessage(error,httpStatus='',code=''){
  const raw=String(error||'').trim(),lower=raw.toLowerCase();
  const card=(title,body,extra='')=>`<div class="ai-error-card"><strong>${title}</strong><div>${esc(body)}</div>${extra}</div>`;
  // Lỗi do rate limit NỘI BỘ của hệ thống (không phải quota Gemini).
  if(/^RATE_LIMIT|^BUSY$/.test(code))return card('⏳ Chưa gửi được lúc này',raw);
  if(code==='GEMINI_QUOTA'||(!code&&(httpStatus==='429'||/quota exceeded|quota_exceeded|rate.?limit|too many requests|current quota|retry in/i.test(raw)))){const m=raw.match(/retry in\s+([0-9]+(?:\.[0-9]+)?)s/i);const wait=m?Math.ceil(Number(m[1])):null;return `<div class="ai-error-card"><strong>⚠️ Gemini đang tạm hết lượt sử dụng</strong><div>${esc(code==='GEMINI_QUOTA'&&raw?raw:'Đây là giới hạn quota của API Gemini, không phải lỗi hiển thị trên điện thoại.')}</div>${wait?`<div class="ai-retry-note">Thầy có thể thử lại sau khoảng ${wait} giây.</div>`:'<div class="ai-retry-note">Thầy hãy thử lại sau một lúc hoặc kiểm tra quota/billing của Gemini.</div>'}</div>`;}
  if(code==='GEMINI_RATE')return card('⏳ Gemini đang giới hạn tốc độ',raw);
  if(code==='GEMINI_OVERLOADED')return card('⚠️ Gemini đang quá tải',raw);
  if(code==='GEMINI_AUTH'||code==='GEMINI_MODEL'||code==='NO_API_KEY')return card('🔧 Cấu hình AI cần kiểm tra',raw);
  if(code==='GEMINI_BLOCKED')return card('🛡️ Nội dung bị bộ lọc chặn',raw);
  if(code==='GEMINI_TIMEOUT'||code==='CLIENT_TIMEOUT')return card('⌛ AI phản hồi quá chậm',raw||'Thầy thử lại hoặc hỏi ngắn gọn, cụ thể hơn.');
  if(/failed to fetch|networkerror|load failed/i.test(lower))return card('🌐 Không kết nối được Trợ lý AI','Thầy kiểm tra Internet rồi bấm Hỏi AI lại.');
  return card('❌ Trợ lý AI chưa thể trả lời',raw||'Đã xảy ra lỗi không xác định.');
}
// (đã xoá bản askAI cũ trùng lặp — xem ghi chú phía trên)

document.getElementById('loginPass')?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();login()}});
if(window.__supabaseInitError){setLoginStatus('❌ Không tải được Supabase: '+window.__supabaseInitError.message)}
window.addEventListener('keydown',e=>{if(e.key==='Escape'){document.querySelectorAll('.modal.show').forEach(x=>x.classList.remove('show'))}})

/* ============================================================================
   TRỢ LÝ AI RULE-BASED (KHÔNG SUPABASE, KHÔNG API KEY, KHÔNG TỐN PHÍ)
   ----------------------------------------------------------------------------
   Mục tiêu:
   - Trả lời NGAY LẬP TỨC, tại trình duyệt, cho các câu hỏi thống kê/tra cứu
     rõ ràng (sĩ số, chuyên cần, rèn luyện, danh sách tổ, học sinh cần quan
     tâm, so sánh tổ, thông báo...) mà KHÔNG gọi Gemini => tiết kiệm quota AI.
   - Hoạt động được ngay cả khi CHƯA đăng nhập / mất phiên với backend AI
     (Edge Function ai-class-assistant), vì toàn bộ dữ liệu lấy từ `state`
     đang có sẵn trên máy, không cần mạng.
   - Dùng làm PHƯƠNG ÁN DỰ PHÒNG khi Gemini lỗi hoặc hết quota: hệ thống sẽ
     tự tổng hợp một bản tóm tắt cơ bản để GVCN vẫn có thông tin dùng ngay.
   - Chỉ những câu hỏi PHỨC TẠP (cần suy luận, phân tích nguyên nhân, viết
     báo cáo/nhận xét, đề xuất...) mới được chuyển tiếp cho AI thật (Gemini).
   ========================================================================== */
;(()=>{
  function normVN(s){
    return String(s||'')
      .toLowerCase()
      .replace(/đ/g,'d')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g,'')
      .trim();
  }
  function hasAny(t,words){return words.some(w=>t.includes(w));}
  function hasAll(t,words){return words.every(w=>t.includes(w));}

  // Các dấu hiệu câu hỏi "phức tạp": cần suy luận/nguyên nhân/dự đoán/soạn thảo
  // -> luôn nhường cho AI thật (Gemini), rule-based không tự suy diễn.
  const COMPLEX_SIGNALS=['vi sao','tai sao','nguyen nhan','du doan','du bao',
    'de xuat','kien nghi','viet bao cao','soan','viet nhan xet','nhan xet cho',
    'nen uu tien','viec nen lam','khuyen','danh gia tong the','y kien cua ban'];

  function isForcedComplex(t){return hasAny(t,COMPLEX_SIGNALS);}

  // Câu hỏi về cảnh báo sớm / phân tích học sinh: LUÔN dùng AI thật (Gemini) — rule-based chỉ làm dự phòng.
  const AI_FIRST_SIGNALS=['canh bao','nguy co','dau hieu','can quan tam','can luu y','can theo doi','bien dong','xu huong','ket hop','xuong cap','sa sut','theo doi som','tinh hinh hoc sinh','phan tich hoc sinh','danh gia hoc sinh'];
  const STUDENT_AI_SIGNALS=['phan tich','danh gia','nhan xet','tinh hinh','ho tro','xu huong','bien dong','canh bao','nguy co','goi y','the nao','lam sao'];
  function isAIFirst(t){return hasAny(t,AI_FIRST_SIGNALS);}
  // Tìm MỘT học sinh được nêu đầy đủ họ tên trong câu hỏi (trùng tên/không thấy -> null).
  function findStudentInQuestion(question){
    const t=' '+normVN(question).replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ')+' ';
    const list=(typeof visibleStudents==='function')?visibleStudents():(state.students||[]);
    const hits=list.filter(s=>{const n=normVN(s.name||'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();return n.split(' ').filter(Boolean).length>=2&&t.includes(' '+n+' ');});
    return hits.length===1?{id:hits[0].id,name:hits[0].name,code:hits[0].code||''}:null;
  }

  // Tóm tắt tổng quan lớp — dùng cho cả câu hỏi "tóm tắt lớp" lẫn khi cần
  // fallback tự động lúc Gemini lỗi/hết quota.
  function overviewText(context){
    const c=context;
    const rules=(typeof getConductRules==='function')?getConductRules():{base:100,good:96,fair:90,pass:85};
    const students=(typeof visibleStudents==='function')?visibleStudents():(state.students||[]);
    let present=0,late=0,excused=0,absent=0;
    const dist={'Tốt':0,'Khá':0,'Đạt':0,'Chưa đạt':0};
    students.forEach(s=>{
      if(typeof attendanceCounts==='function'){
        const a=attendanceCounts(s.id);present+=a.present||0;late+=a.late||0;excused+=a.excused||0;absent+=a.absent||0;
      }
      if(typeof conductPoints==='function'&&typeof gradeFromScore==='function'){
        const score=rules.base+conductPoints(s.id);
        const g=gradeFromScore(score); if(dist[g]!==undefined)dist[g]++;
      }
    });
    const lines=[
      `Lớp ${c.class.name} (năm học ${c.class.year||''}) hiện có ${c.summary.students} học sinh, chia thành ${c.class.groups||0} tổ.`,
      `Chuyên cần (từ đầu năm học): có mặt ${present} lượt, đi muộn ${late} lượt, nghỉ có phép ${excused} lượt, nghỉ không phép ${absent} lượt.`,
      `Rèn luyện/hạnh kiểm: Tốt ${dist['Tốt']}, Khá ${dist['Khá']}, Đạt ${dist['Đạt']}, Chưa đạt ${dist['Chưa đạt']}.`
    ];
    return lines.join('\n');
  }

  function ruleBasedFallbackOverview(context){
    try{
      return overviewText(context)+'\n\nLưu ý: đây là dữ liệu tổng hợp tự động (rule-based), chưa có phân tích chuyên sâu như AI thật. Thầy có thể thử hỏi lại AI sau ít phút.';
    }catch(e){
      return 'Hiện chưa thể tổng hợp dữ liệu dự phòng. Thầy vui lòng thử lại sau.';
    }
  }

  // opts.force=true: dùng khi AI thật lỗi -> bỏ qua "nhường cho AI" để vẫn trả được số liệu tương ứng.
  function ruleBasedAnswer(question,context,opts){
    opts=opts||{};
    const t=normVN(question);
    if(!t)return null;
    if(!opts.force){
      if(isForcedComplex(t)||isAIFirst(t))return null; // cần suy luận / cảnh báo sớm -> để AI thật xử lý
      if(hasAny(t,STUDENT_AI_SIGNALS)&&findStudentInQuestion(question))return null; // phân tích 1 học sinh -> AI thật
    }

    try{
      const c=context;
      const rules=(typeof getConductRules==='function')?getConductRules():{base:100,good:96,fair:90,pass:85};
      const attRules=(typeof getAttentionRules==='function')?getAttentionRules():{absent:2,late:3,lowConduct:85,violations:3,decline:2};
      const students=(typeof visibleStudents==='function')?visibleStudents():(state.students||[]);

      // 1) Tra cứu 1 học sinh cụ thể theo tên (ưu tiên cao nhất, tránh nhầm lẫn)
      if(hasAny(t,['chuyen can','ren luyen','hanh kiem','diem','thong tin','vang','di tre','di muon','phan tich','tinh hinh','danh gia'])){
        const matches=students.filter(s=>{
          const n=normVN(s.name||'');
          if(!n||n.split(' ').filter(Boolean).length<2)return false;
          return t.includes(n);
        });
        if(matches.length===1){
          const s=matches[0];
          const a=(typeof attendanceCounts==='function')?attendanceCounts(s.id):{present:0,late:0,excused:0,absent:0};
          const score=rules.base+((typeof conductPoints==='function')?conductPoints(s.id):0);
          const grade=(typeof gradeFromScore==='function')?gradeFromScore(score):'';
          const text=`Thông tin học sinh ${s.name} (${s.code||''}), tổ ${s.group||'chưa xếp'}:\n`+
            `- Chuyên cần: có mặt ${a.present||0}, đi muộn ${a.late||0}, nghỉ có phép ${a.excused||0}, nghỉ không phép ${a.absent||0}.\n`+
            `- Điểm rèn luyện hiện tại: ${score.toFixed(1)} (${grade}).`;
          return {label:`Thông tin học sinh ${s.name}`,text};
        }
      }

      // 2) Danh sách một tổ cụ thể
      const groupMatch=t.match(/to\s*(\d+)/);
      if(groupMatch&&hasAny(t,['danh sach','gom nhung ai','co nhung ai','la ai','thanh vien','gom ai'])){
        const gnum=groupMatch[1];
        const list=students.filter(s=>String(s.group)===gnum);
        if(!list.length)return {label:`Tổ ${gnum}`,text:`Chưa có học sinh nào được xếp vào tổ ${gnum}.`};
        const names=list.map((s,i)=>`${i+1}. ${s.name||s.code||'Học sinh'}${s.role?` (${s.role})`:''}`).join('\n');
        return {label:`Danh sách tổ ${gnum}`,text:`Tổ ${gnum} có ${list.length} học sinh:\n${names}`};
      }

      // 3) So sánh / phân tích các tổ
      if(hasAny(t,['so sanh cac to','so sanh giua cac to','phan tich to','phan tich cac to','so sanh to'])||(t.includes('cac to')&&hasAny(t,['so sanh','phan tich','khac biet','noi bat']))){
        if(typeof competitionGroupRanking==='function'&&typeof attendanceCounts==='function'&&typeof normalizeGenderValue==='function'){
          const rankings=competitionGroupRanking('year');
          const groups={};
          students.forEach(s=>{
            const gk=String(s.group||'Chưa phân tổ');
            groups[gk]=groups[gk]||{count:0,nam:0,nu:0,absent:0,late:0};
            groups[gk].count++;
            const gg=normalizeGenderValue(s.gender);
            if(gg==='nam')groups[gk].nam++; else if(gg==='nu'||gg==='female'||gg==='f')groups[gk].nu++;
            const a=attendanceCounts(s.id); groups[gk].absent+=a.absent||0; groups[gk].late+=a.late||0;
          });
          const lines=rankings.map((r,i)=>{
            const g=groups[r.group]||{count:r.count,nam:0,nu:0,absent:0,late:0};
            return `${i+1}. Tổ ${r.group}: ${g.count} học sinh, điểm rèn luyện TB ${r.score.toFixed(1)} (${gradeFromScore(r.score)}), nghỉ không phép ${g.absent} lượt, đi muộn ${g.late} lượt.`;
          });
          return {label:'So sánh các tổ',text:`So sánh các tổ trong lớp ${c.class.name}, xếp theo điểm rèn luyện trung bình cả năm:\n${lines.join('\n')}`};
        }
      }

      // 4) Học sinh cần quan tâm / cần lưu ý
      if(hasAny(t,['can quan tam','can luu y','can theo doi','canh bao','nguy co','dau hieu'])||/can (gvcn )?(quan tam|luu y|theo doi)/.test(t)){
        if(typeof getAttentionBoard==='function'){
          const board=getAttentionBoard();
          const fmtList=arr=>arr.slice(0,10).map((x,i)=>`${i+1}. ${x.s.name} - ${x.reasons.join('; ')||('Điểm rèn luyện '+x.score.toFixed(1))}`).join('\n');
          let text='';
          if(board.high.length)text+=`Cần quan tâm nhiều (${board.high.length}):\n${fmtList(board.high)}\n\n`;
          if(board.watch.length)text+=`Cần theo dõi thêm (${board.watch.length}):\n${fmtList(board.watch)}\n\n`;
          if(!board.high.length&&!board.watch.length)text+='Hiện chưa có học sinh nào vượt ngưỡng cảnh báo theo cấu hình hiện tại.\n\n';
          if(board.positive.length)text+=`Học sinh có biểu hiện tích cực nổi bật (${board.positive.length}):\n${fmtList(board.positive)}`;
          return {label:'Học sinh cần quan tâm',text:text.trim()};
        }
      }

      // 5) Gợi ý vinh danh / khen thưởng
      if(hasAny(t,['vinh danh','khen thuong','tuyen duong'])){
        const topScorers=students.map(s=>({s,score:rules.base+((typeof conductPoints==='function')?conductPoints(s.id):0)})).sort((a,b)=>b.score-a.score).slice(0,5);
        let text=`Gợi ý học sinh xem xét tuyên dương (điểm rèn luyện cao nhất):\n`+
          topScorers.map((x,i)=>`${i+1}. ${x.s.name}: ${x.score.toFixed(1)} điểm (${(typeof gradeFromScore==='function')?gradeFromScore(x.score):''})`).join('\n');
        if(typeof getAttentionBoard==='function'){
          const positive=getAttentionBoard().positive;
          if(positive.length)text+=`\n\nHọc sinh có biểu hiện tích cực khác:\n`+positive.slice(0,5).map((x,i)=>`${i+1}. ${x.s.name}`).join('\n');
        }
        return {label:'Gợi ý vinh danh',text};
      }

      // 6) Biến động rèn luyện (xu hướng giảm điểm gần đây)
      if(hasAny(t,['bien dong ren luyen','bien dong diem','bien dong hanh kiem'])){
        if(typeof recentScoreTrend==='function'){
          const declines=students.map(s=>({s,trend:recentScoreTrend(s.id)})).filter(x=>x.trend.decline).sort((a,b)=>a.trend.delta-b.trend.delta);
          if(!declines.length)return {label:'Biến động rèn luyện',text:'Không phát hiện học sinh nào có điểm rèn luyện giảm trong các lần ghi nhận gần đây nhất.'};
          const text='Học sinh có điểm rèn luyện giảm trong những lần ghi nhận gần đây:\n'+declines.map((x,i)=>`${i+1}. ${x.s.name}: giảm ${Math.abs(x.trend.delta).toFixed(1)} điểm`).join('\n');
          return {label:'Biến động rèn luyện',text};
        }
      }

      // 7) Rèn luyện / hạnh kiểm tổng quan
      if(hasAny(t,['ren luyen','hanh kiem'])&&hasAny(t,['tong quan','thong ke','phan tich','xep loai','phan loai'])){
        const scored=students.map(s=>({s,score:rules.base+((typeof conductPoints==='function')?conductPoints(s.id):0)}));
        const dist={'Tốt':0,'Khá':0,'Đạt':0,'Chưa đạt':0};
        scored.forEach(x=>{const g=(typeof gradeFromScore==='function')?gradeFromScore(x.score):''; if(dist[g]!==undefined)dist[g]++;});
        const sortedDesc=scored.slice().sort((a,b)=>b.score-a.score);
        const top=sortedDesc.slice(0,3),bottom=sortedDesc.slice(-3).reverse();
        let text=`Xếp loại rèn luyện/hạnh kiểm lớp ${c.class.name}: Tốt ${dist['Tốt']}, Khá ${dist['Khá']}, Đạt ${dist['Đạt']}, Chưa đạt ${dist['Chưa đạt']} (trên tổng ${scored.length} học sinh).`;
        if(top.length)text+=`\nĐiểm cao nhất: `+top.map(x=>`${x.s.name} (${x.score.toFixed(1)})`).join(', ')+'.';
        if(bottom.length)text+=`\nĐiểm thấp nhất: `+bottom.map(x=>`${x.s.name} (${x.score.toFixed(1)})`).join(', ')+'.';
        return {label:'Phân tích rèn luyện',text};
      }

      // 8) Chuyên cần tổng quan
      if(hasAny(t,['chuyen can'])){
        if(typeof attendanceCounts==='function'){
          let present=0,late=0,excused=0,absent=0;
          const rows=students.map(s=>{const a=attendanceCounts(s.id);present+=a.present||0;late+=a.late||0;excused+=a.excused||0;absent+=a.absent||0;return {s,a};});
          const flagged=rows.filter(r=>(r.a.absent||0)>=attRules.absent||(r.a.late||0)>=attRules.late).sort((a,b)=>(b.a.absent-a.a.absent)||(b.a.late-a.a.late));
          let text=`Chuyên cần lớp ${c.class.name} tính từ đầu năm học: có mặt ${present} lượt, đi muộn ${late} lượt, nghỉ có phép ${excused} lượt, nghỉ không phép ${absent} lượt.`;
          if(flagged.length)text+=`\nHọc sinh cần lưu ý về chuyên cần (${flagged.length}):\n`+flagged.slice(0,10).map((r,i)=>`${i+1}. ${r.s.name} - nghỉ không phép ${r.a.absent||0} lần, đi muộn ${r.a.late||0} lần`).join('\n');
          else text+=`\nHiện chưa có học sinh nào vượt ngưỡng cảnh báo chuyên cần (nghỉ ≥${attRules.absent} buổi hoặc muộn ≥${attRules.late} lần).`;
          return {label:'Phân tích chuyên cần',text};
        }
      }

      // 9) Thông báo gần đây
      if(hasAny(t,['thong bao'])&&hasAny(t,['gan day','moi nhat','gan nhat'])){
        const list=(state.notifications||[]).slice(0,5);
        if(!list.length)return {label:'Thông báo',text:'Hiện lớp chưa có thông báo nào.'};
        return {label:'Thông báo gần đây',text:'Các thông báo gần đây nhất:\n'+list.map((n,i)=>`${i+1}. [${n.time||''}] ${n.text}`).join('\n')};
      }

      // 10) Tóm tắt lớp nhanh
      if(hasAny(t,['tom tat lop','tong quan lop','thong tin chung ve lop'])){
        return {label:'Tóm tắt lớp',text:overviewText(c)};
      }

      // 11) Sĩ số lớp
      if(hasAny(t,['si so','tong so hoc sinh'])||/lop co bao nhieu hoc sinh/.test(t)){
        return {label:'Sĩ số lớp',text:`Lớp ${c.class.name} (năm học ${c.class.year||''}) hiện có ${c.summary.students} học sinh, chia thành ${c.class.groups||0} tổ.`};
      }

      return null; // không khớp mẫu nào -> để AI thật xử lý
    }catch(e){
      console.warn('ruleBasedAnswer error',e);
      return null;
    }
  }

  window.ruleBasedAnswer=ruleBasedAnswer;
  window.findStudentInQuestion=findStudentInQuestion;
  window.ruleBasedFallbackOverview=ruleBasedFallbackOverview;
})();

/* Client Trợ lý AI (v4 - Hỗ trợ API Key cá nhân của GVCN + Tự động kết nối lại khi gián đoạn + Tự nhận diện mô hình tối ưu).
   - Nếu GVCN đã lưu Gemini API Key riêng trong Cài đặt: Trình duyệt kết nối trực tiếp đến Google Gemini API (độc lập, không lo hết quota do dùng chung).
   - Tự động nhận diện mô hình: thử từ mô hình nhanh nhất và ổn định nhất của Gemini (gemini-2.5-flash, gemini-2.0-flash, gemini-1.5-flash).
   - Tự động kết nối lại (Auto-Retry Resilience): khi gặp sự cố mạng hoặc nghẽn tạm thời, tự động retry nhiều lần kèm Exponential Backoff cho đến khi hoàn thành nhiệm vụ.
   - Nếu chưa nhập Key riêng: Tự động fallback về Supabase Edge Function chung của trường. */
(()=>{
  let activeRequest=0,cooldownUntil=0;
  const COOLDOWN_MS=4000,TIMEOUT_MS=60000;
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const readBody=async res=>{const raw=await res.text();try{return raw?JSON.parse(raw):{}}catch(e){return {error:raw?String(raw).slice(0,300):`Phản hồi AI không đúng định dạng (HTTP ${res.status}).`}}};
  const textOf=body=>typeof body?.answer==='string'?body.answer:(body?.answer?.text||body?.answer?.content||body?.text||'');
  const MODE_LABEL={early_warning:'Cảnh báo sớm',student:'Phân tích học sinh',period:'Phân tích giai đoạn',ask:'Hỏi đáp',plan_week:'Kế hoạch tuần',plan_month:'Kế hoạch tháng',plan_semester2:'Kế hoạch HK2'};
  async function getToken(){let s=null;try{const r=await sb.auth.getSession();s=r?.data?.session||null;}catch(e){s=null;}return s?.access_token||'';}

  // --- QUẢN LÝ API KEY GVCN THEO TÀI KHOẢN ---
  function getAiKeyStorageKey(){
    const uid = currentUser?.id || currentUser?.username || 'default_gvcn';
    return `cm_gemini_api_key_${uid}`;
  }
  function getGvcnApiKey(){
    try {
      const k = localStorage.getItem(getAiKeyStorageKey()) || localStorage.getItem('cm_gemini_api_key_global') || '';
      return k.trim();
    } catch(e){ return ''; }
  }
  function setGvcnApiKey(key){
    try {
      const trimmed = (key||'').trim();
      if(trimmed) {
        localStorage.setItem(getAiKeyStorageKey(), trimmed);
        localStorage.setItem('cm_gemini_api_key_global', trimmed);
      } else {
        localStorage.removeItem(getAiKeyStorageKey());
        localStorage.removeItem('cm_gemini_api_key_global');
      }
      syncAiApiKeyUi();
      return true;
    } catch(e){ return false; }
  }

  function syncAiApiKeyUi(){
    const key = getGvcnApiKey();
    const hasKey = !!key;
    const badge = document.getElementById('aiKeyBadge');
    if(badge){
      badge.textContent = hasKey ? '🔑 Key riêng GVCN' : 'Mặc định trường';
      badge.className = hasKey ? 'badge b-green' : 'badge b-gray';
    }
    ['gvcnGeminiApiKey', 'setGvcnApiKey'].forEach(id=>{
      const el = document.getElementById(id);
      if(el && el.value !== key && document.activeElement !== el){
        el.value = key ? key : '';
      }
    });
    const st1 = document.getElementById('gvcnApiKeyStatus');
    if(st1 && !st1.dataset.locked){
      st1.textContent = hasKey ? '✅ Đang dùng API Key riêng của GVCN (gọi trực tiếp Google Gemini, không sợ hết lượt).' : 'ℹ️ Chưa nhập Key riêng — đang dùng Key chung của trường qua Supabase.';
      st1.style.color = hasKey ? '#16a34a' : '#64748b';
    }
    const st2 = document.getElementById('setGvcnApiKeyStatus');
    if(st2 && !st2.dataset.locked){
      st2.textContent = hasKey ? '✅ Đã lưu API Key riêng của GVCN.' : 'ℹ️ Chưa lưu Key riêng.';
      st2.style.color = hasKey ? '#16a34a' : '#64748b';
    }
  }

  // UI Handlers
  window.toggleAiKeyConfigHelp = function(){
    const b = document.getElementById('aiKeyHelpBox');
    if(b) b.style.display = (b.style.display==='none'||!b.style.display)?'block':'none';
  };
  window.toggleGvcnApiKeyVis = function(){
    const inp = document.getElementById('gvcnGeminiApiKey');
    if(inp) inp.type = inp.type==='password'?'text':'password';
  };
  window.toggleSetGvcnApiKeyVis = function(){
    const inp = document.getElementById('setGvcnApiKey');
    if(inp) inp.type = inp.type==='password'?'text':'password';
  };
  window.saveGvcnApiKey = function(){
    const inp = document.getElementById('gvcnGeminiApiKey');
    const val = (inp?.value||'').trim();
    if(!val){ alert('Thầy/cô vui lòng dán Gemini API Key vào ô trước khi lưu.'); return; }
    setGvcnApiKey(val);
    const st = document.getElementById('gvcnApiKeyStatus');
    if(st){ st.textContent = '✅ Đã lưu API Key thành công!'; st.style.color='#16a34a'; }
    alert('✅ Đã lưu API Key thành công! Từ bây giờ Trợ lý AI sẽ dùng Key riêng của thầy/cô và tự động nhận diện mô hình mới nhất.');
  };
  window.saveSetGvcnApiKey = function(){
    const inp = document.getElementById('setGvcnApiKey');
    const val = (inp?.value||'').trim();
    if(!val){ alert('Thầy/cô vui lòng dán Gemini API Key vào ô trước khi lưu.'); return; }
    setGvcnApiKey(val);
    const st = document.getElementById('setGvcnApiKeyStatus');
    if(st){ st.textContent = '✅ Đã lưu API Key thành công!'; st.style.color='#16a34a'; }
    alert('✅ Đã lưu API Key thành công!');
  };
  window.clearGvcnApiKey = function(){
    if(!confirm('Thầy/cô có chắc muốn xóa Key riêng và quay lại dùng Key mặc định của trường?')) return;
    setGvcnApiKey('');
    alert('Đã xóa Key riêng. Hệ thống quay về dùng Key chung mặc định.');
  };
  window.clearSetGvcnApiKey = function(){
    if(!confirm('Thầy/cô có chắc muốn xóa Key riêng và quay lại dùng Key mặc định của trường?')) return;
    setGvcnApiKey('');
    alert('Đã xóa Key riêng. Hệ thống quay về dùng Key chung mặc định.');
  };

  // --- TỰ ĐỘNG DÒ TÌM & KẾT NỐI MÔ HÌNH GEMINI TỐI ƯU ---
  // Thử trực tiếp qua API v1beta và v1 với các mô hình chuẩn quốc tế hiện nay
  const GEMINI_CANDIDATE_MODELS = [
    'gemini-1.5-flash-latest',
    'gemini-1.5-flash',
    'gemini-1.5-flash-8b',
    'gemini-2.0-flash',
    'gemini-2.0-flash-exp',
    'gemini-1.5-pro-latest',
    'gemini-1.5-pro'
  ];
  let cachedWorkingModel = null;
  let cachedApiVersion = 'v1beta';

  // Lấy danh sách mô hình mà chính API Key này được cấp quyền từ Google
  async function fetchAvailableModelsFromKey(apiKey){
    const versions = ['v1beta', 'v1'];
    for(const ver of versions){
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/${ver}/models?key=${apiKey}`, { method: 'GET' });
        if(res.ok){
          const data = await res.json();
          const models = (data?.models || [])
            .filter(m => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent'))
            .map(m => m.name.replace(/^models\//, ''));
          if(models.length > 0){
            return { ver, models };
          }
        }
      } catch(e){}
    }
    return null;
  }

  // Thử gửi 1 câu chào ngắn để xác nhận mô hình và API version hoạt động thật
  async function tryGeneratePing(apiKey, modelName, ver = 'v1beta'){
    const url = `https://generativelanguage.googleapis.com/${ver}/models/${modelName}:generateContent?key=${apiKey}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: 'Hi' }] }],
        generationConfig: { maxOutputTokens: 5 }
      })
    });
    const data = await res.json();
    if(!res.ok){
      const msg = data?.error?.message || `HTTP ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return true;
  }

  // Tự động tìm mô hình đang chạy được 100%
  async function resolveBestGeminiModel(apiKey){
    if(cachedWorkingModel) return { model: cachedWorkingModel, ver: cachedApiVersion };

    // 1. Thử lấy danh sách models được cấp quyền thực tế của Key
    const remote = await fetchAvailableModelsFromKey(apiKey);
    const toTest = [];
    if(remote && remote.models.length > 0){
      // Ưu tiên các dòng flash trước
      const flashModels = remote.models.filter(m => m.includes('flash') && !m.includes('thinking'));
      const otherModels = remote.models.filter(m => !m.includes('flash'));
      toTest.push(...flashModels.map(m => ({ model: m, ver: remote.ver })));
      toTest.push(...otherModels.map(m => ({ model: m, ver: remote.ver })));
    }

    // Bổ sung danh sách fallback ứng cử viên
    for(const m of GEMINI_CANDIDATE_MODELS){
      if(!toTest.some(t => t.model === m)){
        toTest.push({ model: m, ver: 'v1beta' });
        toTest.push({ model: m, ver: 'v1' });
      }
    }

    let lastError = null;
    for(const item of toTest){
      try {
        await tryGeneratePing(apiKey, item.model, item.ver);
        cachedWorkingModel = item.model;
        cachedApiVersion = item.ver;
        return { model: item.model, ver: item.ver };
      } catch(err){
        lastError = err;
        // Nếu lỗi 400 hoặc 403 API_KEY_INVALID do Key sai thì ngắt luôn
        if(/API_KEY_INVALID|key not valid|forbidden/i.test(err.message) || (err.status === 400 && /key/i.test(err.message))){
          throw err;
        }
      }
    }

    throw lastError || new Error('Không tìm thấy mô hình Gemini nào khả dụng cho API Key này.');
  }

  // Kiểm tra test key (Kiểm tra thực tế và tự chọn mô hình sống)
  window.testGvcnApiKey = async function(){
    const key = (document.getElementById('gvcnGeminiApiKey')?.value || getGvcnApiKey()).trim();
    if(!key){ alert('Vui lòng nhập API Key trước khi kiểm tra.'); return; }
    const st = document.getElementById('gvcnApiKeyStatus');
    if(st){ st.textContent = '⏳ Đang kết nối và tự động dò mô hình Gemini khả dụng...'; st.style.color='#2563eb'; st.dataset.locked='1'; }
    try {
      cachedWorkingModel = null;
      const res = await resolveBestGeminiModel(key);
      if(st){
        st.textContent = `✅ Kết nối thành công! Đã tự động kích hoạt mô hình: ${res.model} (${res.ver}).`;
        st.style.color = '#16a34a';
      }
      alert(`✅ Kết nối thành công! API Key hoạt động hoàn hảo.\nHệ thống đã tự động kết nối thành công với mô hình: ${res.model}.`);
    } catch(err){
      if(st){
        st.textContent = `❌ Lỗi kết nối: ${err.message}`;
        st.style.color = '#dc2626';
      }
      alert(`❌ Lỗi kết nối API Key:\n${err.message}\nThầy/cô vui lòng kiểm tra lại Key đã copy đủ ký tự chưa nhé.`);
    } finally {
      if(st) delete st.dataset.locked;
    }
  };
  window.testSetGvcnApiKey = window.testGvcnApiKey;

  // --- GỌI TRỰC TIẾP GEMINI API VỚI CƠ CHẾ AUTO-RETRY (TỰ KẾT NỐI LẠI LIÊN TỤC) ---
  async function callDirectGeminiWithAutoRetry(apiKey, promptText, onProgress, extra = {}){
    const MAX_RETRIES = 6;
    let attempt = 0;
    const resolved = await resolveBestGeminiModel(apiKey);
    let model = resolved.model;
    let ver = resolved.ver || 'v1beta';

    while(attempt < MAX_RETRIES){
      attempt++;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

      try {
        if(attempt > 1 && typeof onProgress === 'function'){
          onProgress(`🔄 Đang tự động kết nối lại lần ${attempt}/${MAX_RETRIES} với mô hình ${model}...`);
        }

        const url = `https://generativelanguage.googleapis.com/${ver}/models/${model}:generateContent?key=${apiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: promptText }] }],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 4000
            }
          }),
          signal: controller.signal
        });
        clearTimeout(timer);

        const data = await readBody(res);
        if(res.ok){
          const candidate = data?.candidates?.[0];
          const text = candidate?.content?.parts?.[0]?.text || '';
          if(text){
            return {
              answer: text,
              model: model,
              mode: extra?.mode || 'ask',
              complete: candidate?.finishReason !== 'MAX_TOKENS',
              directKey: true
            };
          }
        }

        // Xử lý các mã lỗi cần retry
        const errMsg = data?.error?.message || `HTTP ${res.status}`;
        const isQuotaOrRate = res.status === 429 || /quota|rate limit/i.test(errMsg);
        const isOverloadedOrServer = res.status === 503 || res.status === 500 || /overloaded/i.test(errMsg);
        const isModelNotFound = res.status === 404 || /not found|not supported|is no longer available|deprecated/i.test(errMsg);

        // Nếu mô hình hiện tại báo 404 hoặc không tìm thấy, tự đổi sang mô hình flash khác
        if(isModelNotFound){
          cachedWorkingModel = null;
          const nextModel = GEMINI_CANDIDATE_MODELS.find(m => m !== model) || 'gemini-1.5-flash-latest';
          model = nextModel;
          if(typeof onProgress === 'function'){
            onProgress(`🔄 Đang tự động chuyển sang mô hình tương thích: ${model}...`);
          }
          await wait(1000);
          continue;
        }

        if(isQuotaOrRate || isOverloadedOrServer){
          const backoffMs = Math.min(2000 * Math.pow(1.5, attempt), 10000);
          if(typeof onProgress === 'function'){
            onProgress(`⏳ ${isQuotaOrRate ? 'Hạn mức đang phục hồi' : 'Đường truyền đang bận'}, tự động thử lại sau ${Math.round(backoffMs/1000)}s (lần ${attempt}/${MAX_RETRIES})...`);
          }
          await wait(backoffMs);
          continue;
        }

        throw new Error(errMsg);
      } catch(err){
        clearTimeout(timer);
        if(err.name === 'AbortError' || /failed to fetch|network|timeout/i.test(err.message)){
          const backoffMs = 1500 * attempt;
          if(typeof onProgress === 'function'){
            onProgress(`📶 Mạng gián đoạn, đang tự động kết nối lại lần ${attempt}/${MAX_RETRIES}...`);
          }
          await wait(backoffMs);
          continue;
        }
        if(attempt >= MAX_RETRIES) throw err;
        await wait(2000);
      }
    }
    throw new Error('Đã thử kết nối lại nhiều lần nhưng chưa nhận được phản hồi. Thầy hãy kiểm tra kết nối mạng hoặc thử lại sau ít giây.');
  }

  // Gọi Edge Function khi không có Key riêng (giữ nguyên cơ chế bảo mật cũ)
  async function requestAiViaEdgeFunction(extra, onProgress){
    const token=await getToken();
    if(!token){const e=new Error('Phiên đăng nhập với backend AI đã hết hoặc chưa đăng nhập.');e.code='NO_SESSION';throw e;}
    const payload={stateKey:currentStateKey,clientRequestId:`ai_${Date.now()}_${Math.random().toString(36).slice(2)}`,...extra};
    const url=SUPABASE_URL+'/functions/v1/ai-class-assistant';
    let netRetried=0;
    while(netRetried < 4){
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),TIMEOUT_MS);
      try{
        if(netRetried > 0 && typeof onProgress === 'function'){
          onProgress(`🔄 Đang kết nối lại với máy chủ lần ${netRetried}/3...`);
        }
        const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify(payload),signal:controller.signal});
        clearTimeout(timer);
        const body=await readBody(res);
        if(res.ok)return body;
        const err=new Error(body?.error||body?.message||`AI trả về lỗi HTTP ${res.status}`);
        err.status=res.status;err.code=body?.code||'';err.retryAfter=Number(body?.retryAfterSeconds)||0;
        if(err.code==='RATE_LIMIT_INTERVAL'&&err.retryAfter>0&&err.retryAfter<=8){
          if(typeof onProgress === 'function') onProgress(`⏳ Đang đợi hạn mức sẵn sàng trong ${err.retryAfter} giây...`);
          await wait(err.retryAfter*1000+500);
          netRetried++;
          continue;
        }
        throw err;
      }catch(e){
        clearTimeout(timer);
        netRetried++;
        if(netRetried < 4){
          await wait(1500 * netRetried);
          continue;
        }
        throw e;
      }
    }
  }

  // Gọi AI: Ưu tiên dùng Key riêng của GVCN (gọi thẳng Gemini), nếu không có mới qua Edge Function
  async function requestAI(extra, context, onProgress){
    const userKey = getGvcnApiKey();
    if(userKey){
      // Chế độ Key riêng của GVCN: tự dựng prompt đầy đủ và gọi trực tiếp Google Gemini với Auto-Retry
      const question = extra.question || '';
      const prompt = buildAIPrompt(question, context || buildAIContext(), extra);
      return await callDirectGeminiWithAutoRetry(userKey, prompt, onProgress, extra);
    } else {
      // Chế độ mặc định trường: gọi qua Supabase Edge Function
      return await requestAiViaEdgeFunction(extra, onProgress);
    }
  }

  window.requestAssistantAI=requestAI;
  window.assistantAnswerText=textOf;

  // Số liệu dự phòng (rule-based) đúng theo câu hỏi, để GVCN vẫn có thông tin khi AI thật lỗi.
  function fallbackText(question,context){
    try{if(typeof window.ruleBasedAnswer==='function'){const r=window.ruleBasedAnswer(question,context,{force:true});if(r&&r.text)return `${r.label}\n${r.text}`;}}catch(e){}
    try{return (typeof window.ruleBasedFallbackOverview==='function')?window.ruleBasedFallbackOverview(context):'';}catch(e){return '';}
  }
  function renderErrorWithFallback(ans,meta,err,question,context,note){
    const errCard=formatAIErrorMessage(err?.message||err,String(err?.status||''),err?.code||'');
    const fb=context?fallbackText(question,context):'';
    if(ans)ans.innerHTML=errCard+(fb?`<div class="ai-fallback-note" style="margin-top:10px;padding-top:10px;border-top:1px dashed #e2e8f0"><strong>📋 Số liệu dự phòng (rule-based, không dùng quota AI):</strong><div style="white-space:pre-wrap;margin-top:6px">${esc(fb)}</div></div>`:'');
    if(meta)meta.textContent=note;
  }

  // opts (tuỳ chọn): {mode:'early_warning'|'student'|'ask', studentId}. Có mode => bỏ qua rule-based, gọi thẳng AI.
  window.askAI=async function(opts){
    const o=(opts&&typeof opts==='object'&&typeof opts.mode==='string')?opts:{};
    const q=document.getElementById('aiQuestion'),ans=document.getElementById('aiAnswer'),meta=document.getElementById('aiMeta'),btn=document.getElementById('aiAskBtn');
    const question=(q?.value||'').trim();
    if(!question){renderAIAnswer('Thầy hãy nhập câu hỏi cho AI.');return;}
    if(!isAdmin()){renderAIAnswer('🔒 Chỉ GVCN/Admin mới được sử dụng Trợ lý AI.');return;}
    const requestNo=++activeRequest;
    stopAISpeech(false);btn.disabled=true;btn.classList.add('ai-busy');
    renderAIAnswer('⏳ Đang xử lý câu hỏi...');
    let context=null;
    try{
      context=buildAIContext(); // dữ liệu lớp để phân tích
      // Bước 1 — câu thống kê đơn giản: rule-based (miễn phí, tức thì)
      if(!o.mode){
        if(isGenderCountQuestion(question)){renderAIAnswer(buildGenderCountAnswer(context));if(meta)meta.textContent=`⚡ Thống kê trực tiếp (rule-based) · ${new Date().toLocaleString('vi-VN')} · Lớp ${context.class.name}`;return;}
        const rb=(typeof window.ruleBasedAnswer==='function')?window.ruleBasedAnswer(question,context):null;
        if(rb){renderAIAnswer(rb.text);if(meta)meta.textContent=`⚡ ${rb.label} · Rule-based, không dùng quota AI · ${new Date().toLocaleString('vi-VN')} · Lớp ${context.class.name}`;return;}
      }
      // Bước 2 — AI thật (Gemini)
      const now=Date.now();
      if(now<cooldownUntil){
        const remain=Math.ceil((cooldownUntil-now)/1000);
        renderAIAnswer(`⏳ Vui lòng đợi khoảng ${remain} giây trước khi gửi câu hỏi tiếp theo cho AI thật.`);
        if(meta)meta.textContent='Đang trong thời gian chờ giữa hai lượt gọi AI.';
        return;
      }

      const hasPersonalKey = !!getGvcnApiKey();
      if(meta)meta.textContent=hasPersonalKey 
        ? 'Đang gửi câu hỏi đến Google Gemini (sử dụng Key riêng của GVCN, tự động kết nối lại nếu gián đoạn)...'
        : (o.mode==='early_warning'?'Đang tổng hợp tín hiệu cảnh báo sớm và gửi cho AI (Gemini)...':'Đang chuyển sang AI thật (Gemini) để phân tích dữ liệu lớp...');
      renderAIAnswer('⏳ AI đang phân tích dữ liệu lớp...');

      const named=(!o.mode&&typeof window.findStudentInQuestion==='function')?window.findStudentInQuestion(question):null;
      const extra={question};
      if(o.mode)extra.mode=o.mode;
      const sid=o.studentId||(named&&named.id)||'';
      if(sid)extra.studentId=String(sid);

      // Gọi với callback cập nhật trạng thái tự kết nối lại
      const body=await requestAI(extra, context, (statusMsg)=>{
        if(requestNo===activeRequest){
          renderAIAnswer(statusMsg);
          if(meta) meta.textContent = statusMsg;
        }
      });

      if(requestNo!==activeRequest)return;
      cooldownUntil=Date.now()+COOLDOWN_MS;
      let answer=textOf(body);
      if(body.complete===false&&answer)answer=answer.trim()+'\n\n⚠️ Câu trả lời có thể chưa đầy đủ do đạt giới hạn độ dài. Thầy hỏi cụ thể hơn (ví dụ theo từng tổ) hoặc bấm Hỏi AI lại.';
      renderAIAnswer(answer||'AI chưa trả về nội dung.');
      const stamp=new Date().toLocaleString('vi-VN');
      const keyLabel = body.directKey ? '🔑 Key riêng GVCN' : 'Mặc định trường';
      const parts=[`🤖 ${body.model||'Gemini'}`,keyLabel,MODE_LABEL[body.mode]||'',body.focusStudent||'',stamp,`Lớp ${body.className||context.class.name}`,body.dataAsOf?`dữ liệu đến ${body.dataAsOf}`:''].filter(Boolean);
      if(meta)meta.textContent=parts.join(' · ');
    }catch(e){
      if(requestNo!==activeRequest)return;
      console.warn('Trợ lý AI lỗi:',e);
      if(!context){try{context=buildAIContext();}catch(e2){context=null;}}
      renderErrorWithFallback(ans,meta,e,question,context,'⚠️ Trợ lý AI thật tạm thời chưa trả lời được — đã hiển thị số liệu dự phòng bằng rule-based.');
    }finally{if(requestNo===activeRequest){btn.classList.remove('ai-busy');btn.disabled=false;}}
  };
  window.askAIQuick=async q=>{const input=document.getElementById('aiQuestion');if(input)input.value=q;return window.askAI();};

  // Nút "Cảnh báo sớm cho cả lớp"
  window.askAIEarlyWarning=function(){
    const input=document.getElementById('aiQuestion');
    if(input)input.value='Lập báo cáo cảnh báo sớm cho lớp: những học sinh đã vượt ngưỡng hoặc có dấu hiệu sớm về chuyên cần, rèn luyện, học tập; nêu căn cứ số liệu và việc GVCN nên làm trong tuần này.';
    return window.askAI({mode:'early_warning'});
  };

  // Nút "Soạn kế hoạch chủ nhiệm tuần tiếp theo"
  window.askAIPlanNextWeek=function(){
    const input=document.getElementById('aiQuestion');
    const cls=state.settings?.className||currentClass?.class_name||'lớp';
    if(input)input.value=`Soạn bản Kế hoạch Chủ nhiệm chi tiết cho ${cls} trong TUẦN HỌC TIẾP THEO dựa trên phân tích tình hình thực tế của tuần học hiện tại (nền nếp chuyên cần, rèn luyện thi đua, học tập, các vấn đề cần khắc phục và phân công cán sự).`;
    return window.askAI({mode:'plan_week'});
  };

  // Nút "Soạn kế hoạch chủ nhiệm tháng"
  window.askAIPlanMonth=function(){
    const input=document.getElementById('aiQuestion');
    const cls=state.settings?.className||currentClass?.class_name||'lớp';
    if(input)input.value=`Soạn Kế hoạch Công tác Chủ nhiệm THÁNG TIẾP THEO cho ${cls} với chủ điểm thi đua, mục tiêu chỉ tiêu cụ thể, kế hoạch chi tiết từng tuần và biện pháp kèm cặp học sinh.`;
    return window.askAI({mode:'plan_month'});
  };

  // Nút "Soạn kế hoạch chủ nhiệm Học kỳ 2"
  window.askAIPlanSemester2=function(){
    const input=document.getElementById('aiQuestion');
    const cls=state.settings?.className||currentClass?.class_name||'lớp';
    const yr=state.settings?.year||currentClass?.year||'2026-2027';
    if(input)input.value=`Soạn Kế hoạch Công tác Chủ nhiệm HỌC KỲ 2 toàn diện cho ${cls} (Năm học ${yr}): đánh giá bối cảnh, xác định chỉ tiêu rèn luyện & học tập, các giải pháp trọng tâm, lộ trình từng tháng và phối hợp cha mẹ học sinh.`;
    return window.askAI({mode:'plan_semester2'});
  };
  // Nút "Phân tích học sinh"
  window.askAIStudent=function(){
    const sel=document.getElementById('aiStudentSelect'),sid=sel?.value||'';
    if(!sid){alert('Thầy hãy chọn một học sinh cần phân tích.');return;}
    const st=(state.students||[]).find(x=>String(x.id)===String(sid));
    const input=document.getElementById('aiQuestion');
    if(input)input.value=`Phân tích học sinh ${st?.name||''}${st?.code?` (${st.code})`:''}: chuyên cần, rèn luyện, học tập, xu hướng gần đây và các dấu hiệu cần GVCN quan tâm sớm.`;
    return window.askAI({mode:'student',studentId:sid});
  };
  window.populateAIStudentSelect=function(){
    const sel=document.getElementById('aiStudentSelect');if(!sel)return;
    const prev=sel.value,list=(typeof visibleStudents==='function')?visibleStudents():(state.students||[]);
    sel.innerHTML='<option value="">— Chọn học sinh —</option>'+list.map(s=>`<option value="${esc(s.id)}">${esc(s.code||'')} · ${esc(s.name||'')}</option>`).join('');
    if(prev&&list.some(s=>String(s.id)===prev))sel.value=prev;
  };

  // Nạp danh sách học sinh và đồng bộ UI API Key mỗi khi mở trang
  const originalShowPage=window.showPage;
  if(typeof originalShowPage==='function'&&!originalShowPage.__aiWrapped){
    const wrapped=function(name){
      const r=originalShowPage.apply(this,arguments);
      if(name==='ai'){
        try{window.populateAIStudentSelect();}catch(e){}
        try{syncAiApiKeyUi();}catch(e){}
      }
      if(name==='settings'){
        try{syncAiApiKeyUi();}catch(e){}
      }
      return r;
    };
    wrapped.__aiWrapped=true;window.showPage=wrapped;
  }

  // Khởi tạo trạng thái khi trang vừa nạp xong
  window.addEventListener('DOMContentLoaded', ()=>{ setTimeout(syncAiApiKeyUi, 300); });
  window.addEventListener('load', ()=>{ setTimeout(syncAiApiKeyUi, 500); });
})();
