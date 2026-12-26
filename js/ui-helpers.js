/* ClassManager Pro — Modal Helpers & Quick Navigation Overlay */

/* Global modal controls: kept in a normal script block so inline onclick handlers can access them. */
function closeModal(id){
  const modal=document.getElementById(id);
  if(!modal)return false;
  modal.classList.remove('show');
  // KHÔNG đặt style.display='none' ở đây. Style inline có độ ưu tiên cao hơn CSS class,
  // nên nếu để lại 'none' thì lần mở sau (chỉ thêm class 'show') sẽ KHÔNG hiện được hộp thoại
  // — đây là nguyên nhân phải F5 lại trang mới ghi nhận tiếp được.
  // Xóa hẳn thuộc tính inline để CSS mặc định (.modal{display:none} / .modal.show{display:flex}) điều khiển.
  modal.style.removeProperty('display');
  modal.setAttribute('aria-hidden','true');
  document.body.style.overflow='';
  return false;
}
/* Mở hộp thoại một cách an toàn: luôn dọn sạch style inline còn sót lại từ lần đóng trước. */
function openModal(id){
  const modal=document.getElementById(id);
  if(!modal)return false;
  modal.style.removeProperty('display');
  modal.removeAttribute('aria-hidden');
  modal.classList.add('show');
  return true;
}
window.closeModal=closeModal;window.openModal=openModal;
function closeAllModals(){
  document.querySelectorAll('.modal.show').forEach(m=>closeModal(m.id));
  document.body.style.overflow='';
}
document.addEventListener('keydown',function(e){
  if(e.key==='Escape') closeAllModals();
});
document.addEventListener('click',function(e){
  if(e.target && e.target.classList && e.target.classList.contains('modal') && e.target.id!=='classChooser'){
    closeModal(e.target.id);
  }
});

(()=>{'use strict';
  const modules=[
    {id:'dashboard',icon:'⌂',label:'Trang chủ',scope:'all'},
    {id:'attendance',icon:'🗓️',label:'Điểm danh',scope:'all'},
    {id:'conduct',icon:'⭐',label:'Rèn luyện',scope:'all'},
    {id:'competition',icon:'🏆',label:'Thi đua',scope:'all'},
    {id:'students',icon:'👩‍🎓',label:'Học sinh',scope:'all'},
    {id:'reports',icon:'📊',label:'Báo cáo',scope:'all'},
    {id:'parentmsg',icon:'📨',label:'Tin nhắn phụ huynh',scope:'admin'},
    {id:'ai',icon:'🤖',label:'Trợ lý AI',scope:'admin'},
    {id:'classes',icon:'🏫',label:'Quản lý lớp',scope:'system'},
    {id:'smart',icon:'🧠',label:'Phân tích thông minh',scope:'admin'},
    {id:'digital',icon:'🗂️',label:'Số hóa & Nhật ký',scope:'admin'},
    {id:'excel',icon:'📥',label:'Excel / Sao lưu',scope:'admin'},
    {id:'users',icon:'🔐',label:'Tài khoản & quyền',scope:'admin'},
    {id:'settings',icon:'⚙️',label:'Cài đặt',scope:'admin'}
  ];
  let tab='all'; let overlay;
  function admin(){return typeof isAdmin==='function'&&isAdmin();}
  function sysAdmin(){return typeof isSystemAdmin==='function'&&isSystemAdmin();}
  function allowed(m){return m.scope==='all'||(m.scope==='system'?sysAdmin():admin());}
  function make(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
  function render(){if(!overlay)return;const grid=overlay.querySelector('.lai-module-grid');grid.replaceChildren();let list=modules.filter(allowed);if(tab==='favorites')list=list.filter(m=>['dashboard','attendance','conduct','students'].includes(m.id));if(tab==='admin')list=list.filter(m=>m.scope!=='all');if(!list.length){grid.append(make('div','lai-module-empty','Không có chức năng phù hợp với quyền hiện tại.'));return;}list.forEach(m=>{const b=make('button','lai-module-card');b.type='button';b.setAttribute('aria-label','Mở '+m.label);b.append(make('span','lai-module-icon',m.icon),make('span','',m.label));b.addEventListener('click',()=>{close();if(typeof showPage==='function')showPage(m.id);});grid.append(b);});overlay.querySelectorAll('.lai-tab').forEach(x=>x.classList.toggle('active',x.dataset.tab===tab));}
  function close(){overlay?.classList.remove('show');document.body.style.overflow='';}
  function open(){if(!overlay)return;tab='all';render();overlay.classList.add('show');document.body.style.overflow='hidden';overlay.querySelector('.lai-close')?.focus();}
  function init(){
    const nav=document.querySelector('.cm-bottom-nav');if(!nav)return;
    const add=nav.querySelector('button:last-child');if(add){add.replaceChildren(make('span','', '⊞'),document.createTextNode('Thêm'));add.setAttribute('aria-label','Mở thêm chức năng');add.onclick=open;}
    const avatar=document.getElementById('avatar');if(avatar){avatar.tabIndex=0;avatar.setAttribute('role','button');avatar.setAttribute('aria-label','Mở hồ sơ và đăng xuất');avatar.onclick=()=>window.openAccountPanel?.();avatar.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();window.openAccountPanel?.();}};}
    overlay=make('section','lai-module-overlay');overlay.id='laiModuleOverlay';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','Thêm chức năng');
    const bar=make('div','lai-module-appbar'),heading=make('div');heading.append(make('h2','', 'Thêm chức năng'),make('p','', 'Chọn công cụ bạn cần dùng'));const x=make('button','lai-close','×');x.type='button';x.setAttribute('aria-label','Đóng bảng điều khiển');x.onclick=close;bar.append(heading,x);
    const tabs=make('div','lai-tabs');[['all','Tất cả'],['favorites','Yêu thích'],['admin','Quản trị']].forEach(([id,label])=>{const b=make('button','lai-tab',label);b.type='button';b.dataset.tab=id;b.onclick=()=>{tab=id;render();};if(id==='admin'&&!admin())b.hidden=true;tabs.append(b);});
    const body=make('div','lai-module-body'),grid=make('div','lai-module-grid');body.append(grid);overlay.append(bar,tabs,body);document.body.append(overlay);
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&overlay.classList.contains('show'))close();});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
