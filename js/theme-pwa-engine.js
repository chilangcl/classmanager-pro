/* ClassManager Pro — Account Panel, Warm 2.5D Theme Switcher, Avatars & Standalone PWA Engine */

window.openAccountPanel=function(){const p=document.getElementById('cmAccountPanel');if(!p)return;const u=typeof currentUser!=='undefined'?currentUser:null,c=typeof currentClass!=='undefined'?currentClass:null;const name=u?.name||u?.username||'Giáo viên',role=u?.role==='gvcn'?'Giáo viên chủ nhiệm':u?.role==='admin'?'Quản trị viên hệ thống':(u?.roleLabel||u?.role||'Thành viên lớp');document.getElementById('cmAccountName').textContent=name;document.getElementById('cmAccountRole').textContent=role;document.getElementById('cmAccountUsername').textContent=u?.username||u?.email||'—';document.getElementById('cmAccountClass').textContent=c?.class_name?(c.class_name+(c.year?' · '+c.year:'')):'—';if(typeof window.syncCmUserAvatars==='function'){window.syncCmUserAvatars();}else{document.getElementById('cmAccountInitial').textContent=name.split(/\s+/).filter(Boolean).slice(-2).map(x=>x[0]).join('').toUpperCase()||'GV';}openModal('cmAccountPanel')};
window.closeAccountPanel=function(){document.getElementById('cmAccountPanel')?.classList.remove('show')};
window.openTodayAttendanceSummary=function(){const panel=document.getElementById('cmTodayAttendancePanel'),content=document.getElementById('cmTodayAttendanceContent'),title=document.getElementById('cmTodayAttendanceTitle');if(!panel||!content)return;const date=typeof today==='function'?today():new Date().toISOString().slice(0,10),students=Array.isArray(state?.students)?state.students:[],attendance=state?.attendance||{};if(title)title.textContent='🗓️ Điểm danh hôm nay ('+(typeof fmtDate==='function'?fmtDate(date):date.split('-').reverse().join('/'))+')';if(typeof attendanceTodaySummary==='function'&&typeof attendanceTodayPanelMarkup==='function'){content.innerHTML=attendanceTodayPanelMarkup(attendanceTodaySummary(students,attendance,date));}else{content.innerHTML='<div class="empty">Không thể tải dữ liệu điểm danh hôm nay.</div>';}openModal('cmTodayAttendancePanel');};
window.closeTodayAttendanceSummary=function(){document.getElementById('cmTodayAttendancePanel')?.classList.remove('show')};

(function(){
  const THEME_KEY = 'cm_ui_theme_2026';
  function getTheme(){
    try { return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'; } catch(e){ return 'light'; }
  }
  function applyTheme(theme){
    document.documentElement.setAttribute('data-cm-theme', theme);
    try { localStorage.setItem(THEME_KEY, theme); } catch(e){}
    const label = theme === 'dark' ? '☀️ Giao diện Sáng' : '🌙 Giao diện Tối';
    const shortLabel = theme === 'dark' ? '☀️ Sáng' : '🌙 Tối';
    document.querySelectorAll('.cm-theme-toggle-btn').forEach(b => { b.textContent = label; });
    document.querySelectorAll('.cm-brand-theme-switch').forEach(b => { b.textContent = shortLabel; });
  }
  window.toggleCmTheme = function(){
    applyTheme(getTheme() === 'dark' ? 'light' : 'dark');
  };
  function mountThemeSwitches(){
    applyTheme(getTheme());
    const userbox = document.querySelector('.topbar .userbox');
    if (userbox && !userbox.querySelector('.cm-theme-toggle-btn')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cm-theme-toggle-btn';
      btn.title = 'Chuyển đổi giao diện Sáng / Tối';
      btn.onclick = window.toggleCmTheme;
      userbox.insertBefore(btn, userbox.firstChild);
    }
    ['.app-brand-banner', '.login-brand-banner'].forEach(sel => {
      const banner = document.querySelector(sel);
      if (banner && !banner.querySelector('.cm-brand-theme-switch')) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'cm-brand-theme-switch';
        b.title = 'Chuyển đổi giao diện Sáng / Tối';
        b.onclick = window.toggleCmTheme;
        banner.appendChild(b);
      }
    });
    applyTheme(getTheme());
    syncCmUserAvatars();
  }

  /* Tự động nhận diện Giáo viên / Học sinh Nam / Học sinh Nữ để hiển thị hình mô phỏng trong khung Avatar tròn */
  function normText(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function slugText(s) {
    return normText(s).replace(/\s+/g, '');
  }
  function detectFemaleByName(name) {
    const words = (' ' + normText(name) + ' ');
    if (words.includes(' thi ') || words.includes(' nu ')) return true;
    const parts = normText(name).split(/\s+/).filter(Boolean);
    const given = parts[parts.length - 1] || '';
    const femaleGiven = ['ngoc','linh','huong','trang','lan','mai','vy','nhi','thao','ha','huyen','yen','quynh','tram','chau','diep','chi','my','nga','nhung','oanh','phuong','quyen','thu','thuy','tien','trinh','tuyet','van','xuan','anh','hoa','ly','lien','dung','hanh','loan','lua','미'];
    return femaleGiven.includes(given);
  }
  function resolveLoggedUserAvatarInfo() {
    const u = (typeof currentUser !== 'undefined' && currentUser) ? currentUser : null;
    const role = String(u?.role || '').toLowerCase();
    const isTeacherRole = !u || role === 'gvcn' || role === 'admin' || (typeof isAdmin === 'function' && isAdmin());

    if (isTeacherRole) {
      const tName = u?.name || (typeof state !== 'undefined' && state?.settings?.teacher) || '';
      const rawGender = normText(u?.gender || '');
      const isFemaleTeacher = rawGender === 'nu' || rawGender === 'female' || /^co\s/.test(normText(tName)) || normText(tName).includes(' thi ');
      return {
        roleKey: 'teacher',
        char: isFemaleTeacher ? '👩‍🏫' : '👨‍🏫',
        badge: '📚',
        label: isFemaleTeacher ? 'Cô giáo' : 'Thầy giáo'
      };
    }

    // Học sinh / Cán bộ lớp: đối chiếu danh sách học sinh trong lớp để lấy giới tính chính xác
    const students = (typeof state !== 'undefined' && Array.isArray(state?.students)) ? state.students : [];
    const uNameNorm = normText(u?.name || '');
    const uSlugPrefix = String(u?.username || '').toLowerCase().split('.')[0].replace(/[^a-z0-9]/g, '');
    let matchedStudent = null;

    if (u?.student_id || u?.studentId) {
      const sid = String(u.student_id || u.studentId);
      matchedStudent = students.find(s => String(s?.id) === sid);
    }
    if (!matchedStudent && uNameNorm) {
      matchedStudent = students.find(s => normText(s?.name) === uNameNorm);
    }
    if (!matchedStudent && uSlugPrefix) {
      matchedStudent = students.find(s => slugText(s?.name) === uSlugPrefix);
    }
    if (!matchedStudent && role === 'loptruong') {
      matchedStudent = students.find(s => normText(s?.role).includes('lop truong'));
    }
    if (!matchedStudent && /^to[1-4]$/.test(role)) {
      const grp = role.slice(2);
      matchedStudent = students.find(s => String(s?.group) === grp && normText(s?.role).includes('to truong'));
    }

    let isFemaleStudent = false;
    if (matchedStudent && matchedStudent.gender) {
      const g = normText(matchedStudent.gender);
      isFemaleStudent = (g === 'nu' || g === 'female' || g === 'f');
    } else if (u?.gender) {
      const g = normText(u.gender);
      isFemaleStudent = (g === 'nu' || g === 'female' || g === 'f');
    } else {
      isFemaleStudent = detectFemaleByName(u?.name || '');
    }

    return isFemaleStudent
      ? { roleKey: 'student-female', char: '👩‍🎓', badge: '🌸', label: 'Học sinh nữ' }
      : { roleKey: 'student-male', char: '👨‍🎓', badge: '⭐', label: 'Học sinh nam' };
  }

  window.syncCmUserAvatars = function() {
    const info = resolveLoggedUserAvatarInfo();
    const html = '<span class="cm-av-char" aria-hidden="true">' + info.char + '</span><span class="cm-av-badge" aria-hidden="true">' + info.badge + '</span>';

    ['cmHomeInitial', 'cmAccountInitial'].forEach(function(id) {
      const el = document.getElementById(id);
      if (!el) return;
      el.setAttribute('data-avatar-role', info.roleKey);
      if (el.innerHTML !== html) {
        el.innerHTML = html;
      }
    });

    const topAv = document.getElementById('avatar');
    if (topAv && topAv.textContent !== info.char) {
      topAv.textContent = info.char;
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountThemeSwitches, { once: true });
  } else {
    mountThemeSwitches();
  }
  window.addEventListener('load', function(){ setTimeout(window.syncCmUserAvatars, 150); });
})();

(function(){
  /* 1. High-DPI Canvas Icon Generator (Fallback & Instant Preview)
     Đảm bảo biểu tượng 3D Mũ Cử Nhân Vàng + Sổ Số Hóa + Huy Hiệu Tích Xanh
     luôn hiển thị sắc nét kể cả khi chỉ upload duy nhất file index.html */
  function renderCmProIconDataUrl(size, fullBleed) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const s = size / 512;

      function roundRect(x, y, w, h, r) {
        ctx.beginPath();
        if (r <= 0) { ctx.rect(x, y, w, h); ctx.closePath(); return; }
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
      }

      const pad = fullBleed ? 0 : 12 * s;
      const bgSize = size - pad * 2;
      const radius = fullBleed ? 0 : 116 * s;

      roundRect(pad, pad, bgSize, bgSize, radius);
      const bgGrad = ctx.createLinearGradient(0, 0, size, size);
      bgGrad.addColorStop(0, '#0f1e54');
      bgGrad.addColorStop(0.38, '#2563eb');
      bgGrad.addColorStop(0.72, '#4f46e5');
      bgGrad.addColorStop(1, '#0d9488');
      ctx.fillStyle = bgGrad;
      ctx.fill();
      ctx.save();
      ctx.clip();

      // Inner glass shield
      roundRect(74 * s, 70 * s, 364 * s, 372 * s, 80 * s);
      const glassGrad = ctx.createLinearGradient(74 * s, 70 * s, 438 * s, 442 * s);
      glassGrad.addColorStop(0, 'rgba(255,255,255,0.22)');
      glassGrad.addColorStop(1, 'rgba(255,255,255,0.06)');
      ctx.fillStyle = glassGrad;
      ctx.fill();
      ctx.lineWidth = 3 * s;
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.stroke();

      // Open Digital Book
      ctx.beginPath();
      ctx.moveTo(256 * s, 292 * s);
      ctx.bezierCurveTo(210 * s, 272 * s, 150 * s, 276 * s, 118 * s, 290 * s);
      ctx.lineTo(118 * s, 366 * s);
      ctx.bezierCurveTo(155 * s, 352 * s, 210 * s, 350 * s, 256 * s, 372 * s);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(256 * s, 292 * s);
      ctx.bezierCurveTo(302 * s, 272 * s, 362 * s, 276 * s, 394 * s, 290 * s);
      ctx.lineTo(394 * s, 366 * s);
      ctx.bezierCurveTo(357 * s, 352 * s, 302 * s, 350 * s, 256 * s, 372 * s);
      ctx.closePath();
      ctx.fillStyle = '#e0f2fe';
      ctx.fill();

      // Gold grad
      const goldGrad = ctx.createLinearGradient(96 * s, 104 * s, 416 * s, 420 * s);
      goldGrad.addColorStop(0, '#fef08a');
      goldGrad.addColorStop(0.5, '#facc15');
      goldGrad.addColorStop(1, '#d97706');

      // Cap skull
      ctx.beginPath();
      ctx.moveTo(166 * s, 198 * s);
      ctx.lineTo(346 * s, 198 * s);
      ctx.lineTo(332 * s, 248 * s);
      ctx.lineTo(256 * s, 272 * s);
      ctx.lineTo(180 * s, 248 * s);
      ctx.closePath();
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.lineWidth = 3.5 * s;
      ctx.strokeStyle = '#facc15';
      ctx.stroke();

      // Cap diamond
      ctx.beginPath();
      ctx.moveTo(256 * s, 104 * s);
      ctx.lineTo(416 * s, 172 * s);
      ctx.lineTo(256 * s, 236 * s);
      ctx.lineTo(96 * s, 172 * s);
      ctx.closePath();
      ctx.fillStyle = goldGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(256 * s, 116 * s);
      ctx.lineTo(392 * s, 172 * s);
      ctx.lineTo(256 * s, 224 * s);
      ctx.lineTo(120 * s, 172 * s);
      ctx.closePath();
      ctx.fillStyle = '#1e3a8a';
      ctx.fill();

      // Tassel
      ctx.beginPath();
      ctx.moveTo(256 * s, 170 * s);
      ctx.bezierCurveTo(315 * s, 178 * s, 368 * s, 196 * s, 374 * s, 250 * s);
      ctx.lineWidth = 7 * s;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#facc15';
      ctx.stroke();

      // Emerald checkmark badge
      ctx.beginPath();
      ctx.arc(382 * s, 126 * s, 44 * s, 0, Math.PI * 2);
      ctx.fillStyle = '#10b981';
      ctx.fill();
      ctx.lineWidth = 5 * s;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(362 * s, 127 * s);
      ctx.lineTo(377 * s, 142 * s);
      ctx.lineTo(404 * s, 112 * s);
      ctx.lineWidth = 9 * s;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // CM PRO pill
      roundRect(156 * s, 386 * s, 200 * s, 46 * s, 23 * s);
      ctx.fillStyle = goldGrad;
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 ' + Math.round(23 * s) + 'px "Be Vietnam Pro", "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CM PRO', 256 * s, 410 * s);

      ctx.restore();
      return canvas.toDataURL('image/png');
    } catch (e) {
      return '';
    }
  }

  const icon192DataUrl = renderCmProIconDataUrl(192, false);
  const icon180DataUrl = renderCmProIconDataUrl(180, true);

  /* 2. Tự động đăng ký Service Worker ngay khi tải trang (kể cả màn hình Khách / Đăng nhập)
     để điện thoại kích hoạt cài đặt Ứng dụng độc lập (WebAPK) thay vì lối tắt trình duyệt */
  function bootstrapStandalonePWA() {
    if (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function(){});
      }
      // Kiểm tra nếu file apple-touch-icon.png chưa được upload lên host thì tự động gắn DataURL nét cao
      fetch('./apple-touch-icon.png', { method: 'HEAD' }).then(function(r){
        if (!r.ok && icon180DataUrl) {
          const appleLink = document.querySelector('link[rel="apple-touch-icon"]');
          if (appleLink) appleLink.href = icon180DataUrl;
        }
      }).catch(function(){
        if (icon180DataUrl) {
          const appleLink = document.querySelector('link[rel="apple-touch-icon"]');
          if (appleLink) appleLink.href = icon180DataUrl;
        }
      });

      // Nếu manifest.webmanifest chưa được upload (404), tự động tạo manifest dự phòng có đầy đủ icon 192 & 512
      fetch('./manifest.webmanifest', { method: 'HEAD' }).then(function(r){
        if (!r.ok) injectFallbackManifest();
      }).catch(injectFallbackManifest);
    }
  }

  function injectFallbackManifest() {
    const icon512DataUrl = renderCmProIconDataUrl(512, false);
    if (!icon192DataUrl || !icon512DataUrl) return;
    const fallbackManifest = {
      name: 'Sổ Chủ Nhiệm Số — ClassManager Pro',
      short_name: 'ClassManager Pro',
      start_url: location.href.split('#')[0],
      scope: './',
      display: 'standalone',
      orientation: 'portrait-primary',
      background_color: '#0f172a',
      theme_color: '#1e3a8a',
      icons: [
        { src: icon192DataUrl, sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
        { src: icon512DataUrl, sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
      ]
    };
    const blob = new Blob([JSON.stringify(fallbackManifest)], { type: 'application/manifest+json' });
    const link = document.querySelector('link[rel="manifest"]');
    if (link) link.href = URL.createObjectURL(blob);
  }

  /* 3. Hộp thoại hướng dẫn cài đặt Ứng Dụng Độc Lập thông minh (Android & iOS) */
  function ensureSmartInstallModal() {
    let modal = document.getElementById('cmPwaSmartModal');
    if (modal) return modal;

    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
                  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    modal = document.createElement('div');
    modal.id = 'cmPwaSmartModal';
    modal.className = 'cm-pwa-modal-backdrop';
    modal.innerHTML = `
      <div class="cm-pwa-modal-card" role="dialog" aria-modal="true" aria-labelledby="cmPwaModalTitle">
        <div class="cm-pwa-modal-hero">
          <button type="button" class="cm-pwa-modal-close" id="cmPwaModalCloseBtn" aria-label="Đóng">✕</button>
          <img class="cm-pwa-modal-icon" id="cmPwaModalPreviewIcon" src="./icon-192.png" alt="ClassManager Pro Icon">
          <div class="cm-pwa-modal-title">
            <h3 id="cmPwaModalTitle">ClassManager Pro</h3>
            <p>Sổ Chủ Nhiệm Số — THPT Chi Lăng</p>
            <span class="cm-pwa-modal-badge">✨ Ứng dụng độc lập (Toàn màn hình)</span>
          </div>
        </div>
        <div class="cm-pwa-modal-body">
          <div id="cmPwaModalDynamicSteps" class="cm-pwa-step-list">
            ${isIOS ? `
              <div class="cm-pwa-step">
                <div class="cm-pwa-step-num">1</div>
                <div class="cm-pwa-step-text">Mở trang này bằng trình duyệt <strong>Safari</strong> trên iPhone/iPad, nhấn nút <strong>Chia sẻ (Share ⬆️)</strong> ở thanh công cụ phía dưới.</div>
              </div>
              <div class="cm-pwa-step">
                <div class="cm-pwa-step-num">2</div>
                <div class="cm-pwa-step-text">Cuộn xuống và chọn <strong>“Thêm vào MH chính” (Add to Home Screen ➕)</strong>.</div>
              </div>
              <div class="cm-pwa-step">
                <div class="cm-pwa-step-num">3</div>
                <div class="cm-pwa-step-text">Nhấn <strong>Thêm (Add)</strong> ở góc phải trên cùng. Ứng dụng <strong>ClassManager Pro</strong> sẽ xuất hiện trên màn hình chính với icon riêng và chạy độc lập toàn màn hình!</div>
              </div>
            ` : `
              <div class="cm-pwa-step">
                <div class="cm-pwa-step-num">1</div>
                <div class="cm-pwa-step-text">Nhấn vào biểu tượng menu <strong>⋮ (3 chấm)</strong> ở góc trên bên phải trình duyệt <strong>Chrome / Edge</strong>.</div>
              </div>
              <div class="cm-pwa-step">
                <div class="cm-pwa-step-num">2</div>
                <div class="cm-pwa-step-text">Chọn <strong>“Cài đặt ứng dụng” (Install app)</strong> hoặc <strong>“Thêm vào màn hình chính”</strong> → chọn <strong>Cài đặt</strong>.</div>
              </div>
              <div class="cm-pwa-step">
                <div class="cm-pwa-step-num">3</div>
                <div class="cm-pwa-step-text">Hệ thống sẽ cài đặt <strong>ClassManager Pro</strong> thành ứng dụng độc lập ngoài màn hình chính (không còn thanh địa chỉ trình duyệt).</div>
              </div>
            `}
          </div>
          <button type="button" class="cm-pwa-primary-btn" id="cmPwaModalActionBtn">
            <span>🚀 Đã hiểu — Đóng hướng dẫn</span>
          </button>
          <div class="cm-pwa-note">
            💡 Mẹo: Nếu trước đây thầy đã tạo “Lối tắt” cũ ngoài màn hình chính, hãy <strong>nhấn giữ và xóa lối tắt cũ</strong> đi trước khi cài đặt bản Ứng dụng mới này để nhận biểu tượng CM PRO 3D mới nhé!
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const previewImg = modal.querySelector('#cmPwaModalPreviewIcon');
    if (previewImg && icon192DataUrl) {
      previewImg.onerror = function() { previewImg.src = icon192DataUrl; };
    }

    const close = function() { modal.classList.remove('show'); };
    modal.querySelector('#cmPwaModalCloseBtn').onclick = close;
    modal.querySelector('#cmPwaModalActionBtn').onclick = async function() {
      const p = window.__cmDeferredPwaPrompt;
      if (p) {
        try {
          p.prompt();
          await p.userChoice;
        } catch (_) {}
        window.__cmDeferredPwaPrompt = null;
      }
      close();
    };
    modal.addEventListener('click', function(e) {
      if (e.target === modal) close();
    });

    return modal;
  }

  window.openCmPwaSmartInstallModal = function() {
    const modal = ensureSmartInstallModal();
    const actionBtn = modal.querySelector('#cmPwaModalActionBtn');
    if (actionBtn) {
      if (window.__cmDeferredPwaPrompt) {
        actionBtn.innerHTML = '<span>⬇️ Cài đặt Ứng dụng ngay (1 chạm)</span>';
      } else {
        actionBtn.innerHTML = '<span>🚀 Đã hiểu — Đóng hướng dẫn</span>';
      }
    }
    modal.classList.add('show');
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrapStandalonePWA, { once: true });
  } else {
    bootstrapStandalonePWA();
  }
})();
