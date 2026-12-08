/* 작업치료학과 임상실습 성찰일지 - 화면 (Epic 1: 로그인 / 역할별 화면 / 주차 일정) */
const CFG = window.APP_CONFIG || {};
const $app = document.getElementById('app');
let S = { token: sessionStorage.getItem('tok'), role: sessionStorage.getItem('role'), name: sessionStorage.getItem('nm') };
let loginMode = 'student';

/* ---------- utils ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DOW = ['일','월','화','수','목','금','토'];
const WD = {Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6};
function kst(iso){
  const p = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false,weekday:'short'}).formatToParts(new Date(iso));
  const o = {}; p.forEach(x=>o[x.type]=x.value);
  o.month = String(+o.month); o.day = String(+o.day);      // "01" -> "1"
  return o;
}
function fmtDT(iso){ const o = kst(iso); return `${o.month}월 ${o.day}일(${DOW[WD[o.weekday]]}) ${o.hour==='24'?'00':o.hour}:${o.minute}`; }
const fmtOpen = fmtDT;
function fmtDue(iso){ const o = kst(new Date(new Date(iso).getTime()-60000).toISOString()); return `${o.month}월 ${o.day}일(${DOW[WD[o.weekday]]}) 24:00`; }
function fmtFull(iso){ const o = kst(iso); return `${o.year}.${String(o.month).padStart(2,'0')}.${String(o.day).padStart(2,'0')} ${o.hour==='24'?'00':o.hour}:${o.minute}`; }

const ERR = {
  invalid_credentials:'이름 또는 비밀번호를 확인해 주세요.',
  unauthorized:'로그인이 필요합니다. 다시 로그인해 주세요.',
  forbidden:'접근 권한이 없습니다.',
  empty:'내용을 입력해 주세요.',
  too_long:'글자 수 제한(800자)을 초과했습니다.',
  locked:'아직 열리지 않은 주차입니다.',
  closed:'마감되어 수정할 수 없습니다.',
  bad_week:'주차 정보가 올바르지 않습니다.',
  not_sunday:'일요일 날짜를 선택해 주세요.',
  bad_date:'날짜 형식이 올바르지 않습니다.',
  busy:'요청이 많아 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.',
  not_configured:'서비스 연결 설정이 아직 완료되지 않았습니다. 담당 교수에게 문의해 주세요.',
  network:'서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 잠시 후 다시 시도해 주세요.'
};
const ERR_DEFAULT = '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';

/* 진행 표시(요청 중 상단 막대) */
let pending = 0;
function loading(on){
  pending += on ? 1 : -1;
  let bar = document.getElementById('loadbar');
  if(pending>0 && !bar){ bar = document.createElement('div'); bar.id='loadbar'; bar.className='loadbar'; document.body.appendChild(bar); }
  if(pending<=0){ pending=0; if(bar) bar.remove(); }
}

/* Apps Script 웹앱 호출: text/plain POST로 보내 CORS 사전요청(preflight)을 피한다. */
async function api(action, payload){
  if(!CFG.API_URL) throw new Error(ERR.not_configured);
  loading(true);
  try{
    let j;
    try{
      const r = await fetch(CFG.API_URL, { method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body: JSON.stringify(Object.assign({action, token:S.token||undefined}, payload||{})) });
      j = await r.json();
    }catch(e){ throw new Error(ERR.network); }
    if(!j || j.ok !== true){
      const code = j && j.error;
      if(code==='unauthorized' && S.token && action!=='login'){ doLogout(true); }
      throw new Error(ERR[code] || ERR_DEFAULT);
    }
    return j;
  } finally { loading(false); }
}

function toast(msg){ const t=document.createElement('div'); t.className='toast'; t.textContent=msg; document.body.appendChild(t); setTimeout(()=>t.remove(),2400); }

function confirmBox(title,msg,okText='확인'){
  return new Promise(res=>{
    const bg=document.createElement('div'); bg.className='modal-bg';
    bg.innerHTML=`<div class="modal" role="dialog" aria-modal="true"><h4>${esc(title)}</h4><p>${esc(msg)}</p><div class="btns"><button class="btn line" data-v="0" type="button">취소</button><button class="btn red" data-v="1" type="button">${esc(okText)}</button></div></div>`;
    bg.addEventListener('click',e=>{ const v=e.target.dataset&&e.target.dataset.v; if(v!==undefined||e.target===bg){ bg.remove(); res(v==='1'); } });
    document.body.appendChild(bg); bg.querySelector('[data-v="1"]').focus();
  });
}

/* ---------- header / logo ---------- */
function header(right){
  return `<header class="topbar"><div class="topbar-in">
    <div class="brand"></div>
    <div class="top-actions">${right||''}</div></div></header>`;
}
/* 로고 로딩: 로컬 사본 -> 원본 주소 -> 글자 대체 */
function bindLogo(){
  const img = document.getElementById('logo'), fb = document.getElementById('logoFb');
  if(!img) return;
  const srcs = [CFG.LOGO_LOCAL, CFG.LOGO_REMOTE].filter(Boolean);
  let i = 0;
  const next = ()=>{ if(i>=srcs.length){ img.hidden=true; fb.hidden=false; return; } img.src = srcs[i++]; };
  img.onload = ()=>{ img.hidden=false; fb.hidden=true; };
  img.onerror = next;
  fb.hidden = false;      // 이미지가 확인될 때까지 글자를 먼저 보여 준다
  next();
}
function mount(html){ $app.innerHTML = html; bindLogo(); }

/* ---------- landing / login ---------- */
let loginBusy = false;
function renderLanding(){
  document.body.classList.add('landing-page');
  const admin = loginMode==='admin';
  mount(header(`<button class="admin-tab ${admin?'on':''}" id="adminTab" type="button">교수(관리자)</button>`) + `
  <main class="landing">
    <div class="eyebrow">Kyungin Women's University</div>
    <h1>작업치료학과<br>임상실습 성찰일지</h1>
    <p class="slogan">인간존중을 실천하며<br>전문적 실무역량과 바른 인성을 갖춘<br>국민 건강에 이바지하는 보건의료인 양성</p>
    <section class="login-card ${admin?'admin':''}">
      <h2>${admin?'교수(관리자) 로그인':'학생 로그인'}</h2>
      <p class="sub">${admin?'관리자 계정으로 로그인해 주세요.':'8주 임상실습 동안 매주 성찰을 기록합니다.'}</p>
      <form id="lf" autocomplete="off">
        <div class="field"><label for="nm">이름</label><input id="nm" name="nm" required autofocus></div>
        <div class="field"><label for="pw">비밀번호</label><input id="pw" name="pw" type="password" required></div>
        <div class="err" id="lerr" role="alert"></div>
        <button class="btn block ${admin?'red':''}" type="submit">로그인</button>
      </form>
      ${admin?'<div class="switch-link"><button id="toStu" type="button">학생 로그인으로 돌아가기</button></div>':''}
    </section>
  </main>`);
  document.getElementById('adminTab').onclick=()=>{ loginMode = admin?'student':'admin'; renderLanding(); };
  const back=document.getElementById('toStu'); if(back) back.onclick=()=>{ loginMode='student'; renderLanding(); };
  document.getElementById('lf').onsubmit=async e=>{
    e.preventDefault();
    if(loginBusy) return;                       // 중복 클릭/Enter 연타는 요청 1회만
    loginBusy = true;
    const btn=e.target.querySelector('button'), label=btn.textContent;
    btn.disabled=true; btn.classList.add('busy'); btn.textContent='확인 중...';
    document.getElementById('lerr').textContent='';
    try{
      const j = await api('login',{ name:document.getElementById('nm').value, password:document.getElementById('pw').value, admin });
      S={token:j.token, role:j.role, name:j.name};
      sessionStorage.setItem('tok',S.token); sessionStorage.setItem('role',S.role); sessionStorage.setItem('nm',S.name);
      loginBusy = false;
      boot();
    }catch(err){
      loginBusy = false;
      document.getElementById('lerr').textContent=err.message;
      btn.disabled=false; btn.classList.remove('busy'); btn.textContent=label;
    }
  };
}
async function doLogout(silent){
  const tok = S.token;
  /* silent(세션 만료)이면 작성 중이던 임시 내용을 남겨 두고, 직접 로그아웃이면 지운다 */
  ['tok','role','nm'].forEach(k=>sessionStorage.removeItem(k)); if(!silent) sessionStorage.removeItem('dr');
  S={token:null,role:null,name:null}; stu={weeks:[],active:1,mode:{},drafts:{},busy:false}; adm={data:null,tab:'status',student:null,q:'',q2:'',onlyIssue:false,week:0}; loginMode='student';
  if(!silent && tok && CFG.API_URL){ try{ await fetch(CFG.API_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:'logout',token:tok})}); }catch(e){} }
  renderLanding();
}


/* ---------- student (Epic 2) ---------- */
const TEXT_MAX = 800;
let stu = { weeks: [], active: 1, mode: {}, drafts: {}, busy: false };
function loadDrafts(){ try{ const j=JSON.parse(sessionStorage.getItem('dr')||'null'); stu.drafts = (j && j.name===S.name && j.d) ? j.d : {}; }catch(e){ stu.drafts={}; } }
function persistDrafts(){ try{ sessionStorage.setItem('dr', JSON.stringify({name:S.name, d:stu.drafts})); }catch(e){} }
const SLABEL = w=>{
  const s=w.submission;
  if(w.state==='locked') return ['예정',''];
  if(s) return s.late?['지각 제출','late']:['제출 완료','ok'];
  return w.state==='open'?['작성 가능','todo']:['미제출','miss'];
};
const sig = ws => JSON.stringify(ws.map(w=>[w.week,w.state,w.submission&&w.submission.updatedAt,w.feedback&&w.feedback.updatedAt]));
async function loadStudent(keepActive){
  const j = await api('myWeeks');
  stu.weeks = j.weeks;
  if(!keepActive){
    const open = j.weeks.find(w=>w.state==='open');
    const closed = j.weeks.filter(w=>w.state==='closed');
    stu.active = open ? open.week : (closed.length ? closed[closed.length-1].week : 1);
  }
}
function saveDraft(){
  const ta=document.getElementById('ta'); if(!ta || ta.readOnly) return;
  const w=stu.weeks.find(x=>x.week===stu.active); if(!w) return;
  stu.drafts[w.submission ? 'e'+w.week : w.week]=ta.value; persistDrafts();
}
/* 저장하지 않은 작성 내용이 있는가 (이탈 경고용) */
function isDirty(){
  saveDraft();
  return stu.weeks.some(w=>{
    if(w.state==='locked') return false;
    if(!w.submission){ const d=stu.drafts[w.week]; return !!(d && d.trim()); }
    const e=stu.drafts['e'+w.week]; return stu.mode[w.week]==='edit' && e!==undefined && e!==w.submission.content;
  });
}
window.addEventListener('beforeunload', e=>{ if(S.role==='student' && S.token && isDirty()){ e.preventDefault(); e.returnValue=''; } });

function renderStudent(){
  const wk = stu.weeks.find(w=>w.week===stu.active);
  const tabs = stu.weeks.map(w=>{ const [t,c]=SLABEL(w); return `<button class="wt ${w.state==='locked'?'locked':''} ${w.week===stu.active?'active':''}" data-w="${w.week}"><span class="n">${w.week}주차</span><span class="s ${c}">${t}</span></button>`; }).join('');
  mount(header(`<span class="who"><b>${esc(S.name)}</b> 학생</span><button class="btn-ghost" id="lo" type="button">로그아웃</button>`) + `
  <main class="wrap">
    <div class="page-title"><h1>임상실습 성찰일지</h1></div>
    <div class="weektabs">${tabs}</div>
    <div class="panel" id="panel">${panelHTML(wk)}</div>
  </main>`);
  document.getElementById('lo').onclick=async()=>{
    if(isDirty() && !(await confirmBox('로그아웃할까요?','작성 중인 내용이 아직 제출되지 않았습니다. 로그아웃하면 임시로 남아 있던 내용도 지워집니다.','로그아웃'))) return;
    doLogout();
  };
  document.querySelectorAll('.wt').forEach(b=>b.onclick=()=>{ saveDraft(); stu.active=+b.dataset.w; renderStudent(); });
  bindPanel(wk);
}
function panelHTML(w){
  if(w.state==='locked'){
    return `<div class="locked-box"><b>${w.week}주차 · ${esc(w.topic)}</b>${fmtOpen(w.opensAt)}에 열립니다.</div>`;
  }
  const s=w.submission, closed=w.state==='closed';
  const editing = !!s && !closed && stu.mode[w.week]==='edit';
  const tagTxt = s ? (s.late?'지각 제출':'제출 완료') : (closed?'마감됨 · 미제출':'작성 중');
  const tagCls = (s ? s.late : closed) ? 'red' : '';
  let text, readonly, canSubmit, canEdit, notice='';
  if(!s){ text=stu.drafts[w.week]||''; readonly=false; canSubmit=true; canEdit=false;
    if(closed) notice=`<div class="notice warn">마감 기한이 지났습니다. 지금 제출하면 <b>지각</b>으로 기록되며 이후 수정할 수 없습니다.</div>`; }
  else if(editing){ text=stu.drafts['e'+w.week] ?? s.content; readonly=false; canSubmit=true; canEdit=false;
    notice=`<div class="notice">수정 중입니다. 마감(${fmtDue(w.deadline)}) 전까지 저장할 수 있습니다.</div>`; }
  else { text=s.content; readonly=true; canSubmit=false; canEdit=!closed;
    notice = closed ? `<div class="notice warn">마감되어 더 이상 수정할 수 없습니다.</div>` : `<div class="notice">제출되었습니다. 마감 전까지 <b>수정</b> 버튼으로 고칠 수 있습니다.</div>`; }
  const fb = w.feedback;
  const meta = s ? `제출 ${fmtFull(s.submittedAt)}${s.updatedAt!==s.submittedAt?' · 수정 '+fmtFull(s.updatedAt):''}` : '';
  return `<div class="panel-head">
    <div class="kicker"><span class="tag">${w.week}주차 · ${esc(w.topic)}</span><span class="tag ${tagCls}">${tagTxt}</span><span class="due">${fmtOpen(w.opensAt)} 열림 · ${fmtDue(w.deadline)} 마감</span></div>
    <p class="question">${esc(w.question)}</p></div>
    <div class="panel-body">${notice}
      <textarea id="ta" aria-label="${w.week}주차 성찰 내용" ${readonly?'readonly':''} maxlength="${TEXT_MAX}" placeholder="이번 주 실습 경험을 바탕으로 자신의 생각을 작성해 보세요. (${TEXT_MAX}자 이내)">${esc(text)}</textarea>
      <div class="row"><span class="count" id="cnt"><b>${text.length}</b> / ${TEXT_MAX}자</span>
        <div class="btns">${editing?'<button class="btn line" id="cancel" type="button">취소</button>':''}<button class="btn red" id="go" type="button" ${canSubmit?'':'disabled'}>제출</button><button class="btn line" id="edit" type="button" ${canEdit?'':'disabled'}>수정</button></div></div>
      ${meta?`<div class="meta" style="text-align:right;margin-top:6px">${meta}</div>`:''}
      <div class="fb"><h3>교수 피드백 한마디</h3>${fb?`<div class="fb-box">${esc(fb.text)}</div><div class="meta">${fmtFull(fb.updatedAt)}</div>`:`<div class="fb-box empty">아직 등록된 피드백이 없습니다.</div>`}</div>
    </div>`;
}
function bindPanel(w){
  const ta=document.getElementById('ta'); if(!ta) return;
  const cnt=document.getElementById('cnt');
  const upd=()=>{ cnt.className='count'+(ta.value.length>=TEXT_MAX?' max':''); cnt.innerHTML=`<b>${ta.value.length}</b> / ${TEXT_MAX}자`; };
  ta.addEventListener('input',()=>{ if(ta.value.length>TEXT_MAX) ta.value=ta.value.slice(0,TEXT_MAX); upd(); saveDraft(); }); upd();
  const rerender=()=>{ document.getElementById('panel').innerHTML=panelHTML(w); bindPanel(w); };
  const edit=document.getElementById('edit');
  edit.onclick=()=>{ if(edit.disabled) return; stu.mode[w.week]='edit'; rerender(); const t=document.getElementById('ta'); t.focus(); t.setSelectionRange(t.value.length,t.value.length); };
  const cancel=document.getElementById('cancel');
  if(cancel) cancel.onclick=()=>{ delete stu.drafts['e'+w.week]; stu.mode[w.week]='view'; persistDrafts(); rerender(); };
  const go=document.getElementById('go');
  go.onclick=async()=>{
    if(stu.busy || go.disabled) return;
    const v=ta.value.trim(); if(!v){ toast('내용을 입력해 주세요.'); return; }
    const editing = !!w.submission;
    const late = !editing && w.state==='closed';
    const ok = await confirmBox(editing?'수정 내용을 저장할까요?':'일지를 제출할까요?', editing?'저장하면 수정된 내용으로 바뀝니다.':(late?'마감 후 제출은 지각으로 기록됩니다. 제출 후에는 수정할 수 없습니다.':'제출하면 입력란이 잠기며, 마감 전까지 수정 버튼으로만 고칠 수 있습니다.'), editing?'저장':'제출');
    if(!ok) return;
    stu.busy = true; go.disabled = true; go.classList.add('busy');
    try{
      await api('submit',{week:w.week, content:ta.value});
      delete stu.drafts[w.week]; delete stu.drafts['e'+w.week]; persistDrafts(); stu.mode[w.week]='view';
      await loadStudent(true); renderStudent(); toast(editing?'수정되었습니다.':'제출되었습니다.');
    }catch(e){
      toast(e.message);                                   // 입력 내용은 그대로 둔다
      if(!S.token) return;                                 // 세션 만료: 임시 보존된 내용은 다시 로그인하면 복원
      const code = /마감/.test(e.message);
      if(code){ try{ await loadStudent(true); renderStudent(); }catch(x){} }
      else { go.disabled=false; go.classList.remove('busy'); }
    } finally { stu.busy = false; }
  };
}

/* ---------- admin (Epic 3) ---------- */
const FB_LIMIT = 100;
let adm = { data:null, tab:'status', student:null, q:'', q2:'', onlyIssue:false, week:0 };
const SYM = { ok:'O', late:'△', miss:'X', open:'X', pend:'-' };
async function loadAdmin(){ adm.data = await api('overview'); if(!adm.student && adm.data.students.length) adm.student = adm.data.students[0].name; }
function cellInfo(s,wi){
  const m=adm.data.weeks[wi], sub=s.weeks[wi].submission;
  if(sub) return sub.late?{k:'late',t:'지각'}:{k:'ok',t:'기한 내'};
  if(m.state==='locked') return {k:'pend',t:'예정'};
  return {k:m.state==='closed'?'miss':'open',t:'미제출'};
}
function counts(s){ let n=0,l=0; for(let i=0;i<8;i++){ const k=cellInfo(s,i).k; if(k==='ok'||k==='late') n++; if(k==='late') l++; } return [n,l]; }
const weekCols = ()=> adm.week ? [adm.week-1] : [0,1,2,3,4,5,6,7];
function statusRows(){
  const q = adm.q.trim();
  return adm.data.students.filter(s=>{
    if(q && !s.name.includes(q)) return false;
    if(adm.onlyIssue) return weekCols().some(i=>{ const k=cellInfo(s,i).k; return k==='late'||k==='miss'; });
    return true;
  });
}
function statusTableHTML(){
  const d=adm.data, rows=statusRows(), cols=weekCols();
  const head=cols.map(i=>`<th title="${esc(d.weeks[i].topic)}">${d.weeks[i].week}<small>주차</small></th>`).join('');
  const body=rows.map(s=>{
    const [n,l]=counts(s);
    const tds=cols.map(i=>{ const f=cellInfo(s,i); return `<td class="cell"><button class="sym s-${f.k}" type="button" data-n="${esc(s.name)}" data-w="${i}" title="${d.weeks[i].week}주차 ${f.t}" aria-label="${esc(s.name)} ${d.weeks[i].week}주차 ${f.t}" ${f.k==='pend'?'disabled':''}>${SYM[f.k]}</button></td>`; }).join('');
    return `<tr><td class="name">${esc(s.name)}</td>${tds}<td class="sum">${n}/8</td><td class="sum">${l}</td></tr>`;
  }).join('');
  return `<table><thead><tr><th class="name">학생</th>${head}<th>제출</th><th>지각</th></tr></thead><tbody>${body||`<tr><td colspan="${cols.length+3}" style="padding:30px;color:#8893a0">조건에 맞는 학생이 없습니다.</td></tr>`}</tbody></table>`;
}
function statusHTML(){
  const d=adm.data;
  const opts=['<option value="0">전체 주차</option>'].concat(d.weeks.map(w=>`<option value="${w.week}" ${adm.week===w.week?'selected':''}>${w.week}주차</option>`)).join('');
  return `<div class="toolbar">
      <input type="search" id="q" placeholder="학생 이름 검색" aria-label="학생 이름 검색" value="${esc(adm.q)}">
      <select id="wsel" aria-label="주차 필터">${opts}</select>
      <label class="chk"><input type="checkbox" id="iss" ${adm.onlyIssue?'checked':''}>미제출·지각만 보기</label>
      <span class="sp"></span>
      <div class="cfg">1주차 시작일(일요일) <input type="date" id="w1" value="${esc(d.settings.week1Start)}"><button class="btn line" id="w1s" type="button" style="padding:8px 14px">적용</button></div>
      <button class="btn line" id="csv" type="button" style="padding:8px 14px">CSV 내보내기</button>
    </div>
    <div class="tbl-wrap" id="tbl">${statusTableHTML()}</div>
    <div class="legend"><span><b class="s-ok">O</b> 기한 내 제출</span><span><b class="s-late">△</b> 지각 제출</span><span><b class="s-miss">X</b> 미제출</span><span><b class="s-pend">-</b> 아직 열리지 않음</span><span class="hint">칸을 누르면 해당 학생의 작성 내용으로 이동합니다. CSV는 현재 검색·필터에 맞는 학생을 내보냅니다.</span></div>`;
}
function openDetail(name,w){ adm.student=name; adm.tab='detail'; renderAdmin({focusWeek:w}); }
function bindStatus(){
  const tbl=document.getElementById('tbl');
  tbl.onclick=e=>{ const b=e.target.closest('button.sym'); if(b && !b.disabled) openDetail(b.dataset.n,+b.dataset.w); };
  const redraw=()=>{ tbl.innerHTML=statusTableHTML(); };     // 표만 다시 그려 입력 중인 글자(한글 조합)가 끊기지 않게 한다
  document.getElementById('q').oninput=e=>{ adm.q=e.target.value; redraw(); };
  document.getElementById('wsel').onchange=e=>{ adm.week=+e.target.value; redraw(); };
  document.getElementById('iss').onchange=e=>{ adm.onlyIssue=e.target.checked; redraw(); };
  document.getElementById('w1s').onclick=async()=>{
    const v=document.getElementById('w1').value;
    if(!(await confirmBox('1주차 시작일을 바꿀까요?','모든 주차의 열림/마감 일시가 새 기준으로 바뀌고 학생 화면에 바로 반영됩니다. 이미 제출된 글의 지각 여부는 제출 당시 기록 그대로 유지됩니다.','적용'))) return;
    try{ await api('saveSettings',{week1Start:v}); await loadAdmin(); renderAdmin(); toast('시작일이 적용되었습니다.'); }catch(e){ toast(e.message); }
  };
  document.getElementById('csv').onclick=exportCSV;
}
function listHTML(){
  const q=adm.q2.trim();
  const list=adm.data.students.filter(s=>!q||s.name.includes(q)).map(s=>`<button class="st ${s.name===adm.student?'on':''}" type="button" data-n="${esc(s.name)}"><span>${esc(s.name)}</span><em>${counts(s)[0]}/8</em></button>`).join('');
  return list||'<div class="hint" style="padding:12px">검색 결과가 없습니다.</div>';
}
function detailTabHTML(){
  const d=adm.data, s=d.students.find(x=>x.name===adm.student);
  return `<div class="dgrid">
    <aside class="slist"><input type="search" id="q2" placeholder="학생 이름 검색" aria-label="학생 이름 검색" value="${esc(adm.q2)}"><div class="slist-in" id="slist">${listHTML()}</div></aside>
    <section id="cards">${s?cardsHTML(s):''}</section>
  </div>`;
}
const cardsHTML = s => `<h2 class="stname">${esc(s.name)}</h2>` + adm.data.weeks.map((m,i)=>weekCard(s,m,i)).join('');
function weekCard(s,m,i){
  const c=s.weeks[i], f=cellInfo(s,i), sub=c.submission;
  const tag = f.k==='ok'?['기한 내 제출','']:f.k==='late'?['지각 제출','red']:f.k==='pend'?['예정','gray']:['미제출',f.k==='miss'?'red':'gray'];
  let inner;
  if(f.k==='pend') inner=`<div class="meta">${fmtOpen(m.opensAt)}에 열립니다.</div>`;
  else inner=`<div class="q">${esc(m.question)}</div>
    ${sub?`<div class="readonly">${esc(sub.content)}</div><div class="row"><span class="count">${sub.content.length}자</span><span class="meta">제출 ${fmtFull(sub.submittedAt)}${sub.updatedAt!==sub.submittedAt?' · 수정 '+fmtFull(sub.updatedAt):''}</span></div>`
      :`<div class="readonly empty">아직 제출하지 않았습니다.</div>`}
    <div class="fbrow"><label for="fb${i}">교수 피드백 한마디</label>
      <div class="fb-edit"><input class="fb-input" id="fb${i}" data-w="${i}" maxlength="${FB_LIMIT}" value="${esc(c.feedback?c.feedback.text:'')}" placeholder="${sub?`한 줄 피드백 (${FB_LIMIT}자 이내)`:'제출 후 작성할 수 있습니다'}" ${sub?'':'disabled'}><button class="btn red fbsave" type="button" data-w="${i}" ${sub?'':'disabled'}>저장</button></div>
      ${c.feedback?`<div class="meta" style="margin-top:4px">마지막 저장 ${fmtFull(c.feedback.updatedAt)}</div>`:''}</div>`;
  return `<article class="wcard" id="wk${i}"><div class="kicker"><span class="tag">${m.week}주차 · ${esc(m.topic)}</span><span class="tag ${tag[1]}">${tag[0]}</span></div>${inner}</article>`;
}
function bindDetailTab(){
  document.getElementById('q2').oninput=e=>{ adm.q2=e.target.value; document.getElementById('slist').innerHTML=listHTML(); };
  document.getElementById('slist').onclick=e=>{ const b=e.target.closest('button.st'); if(b){ adm.student=b.dataset.n; renderAdmin(); window.scrollTo(0,0); } };
  const cards=document.getElementById('cards');
  const save=async i=>{
    const inp=document.getElementById('fb'+i), btn=cards.querySelector(`.fbsave[data-w="${i}"]`);
    if(!inp || btn.disabled) return;
    const name=adm.student, text=inp.value.trim();
    btn.disabled=true;
    try{
      const r=await api('saveFeedback',{name,week:i+1,text});
      const s=adm.data.students.find(x=>x.name===name); s.weeks[i].feedback=r.feedback;
      if(adm.student===name){ document.getElementById('wk'+i).outerHTML=weekCard(s,adm.data.weeks[i],i); }   // 해당 카드만 갱신
      toast(r.feedback?'피드백이 저장되었습니다.':'피드백이 삭제되었습니다.');
    }catch(e){ toast(e.message); btn.disabled=false; }
  };
  cards.onclick=e=>{ const b=e.target.closest('.fbsave'); if(b) save(+b.dataset.w); };
  cards.onkeydown=e=>{ if(e.key==='Enter' && e.target.classList.contains('fb-input') && !e.isComposing){ e.preventDefault(); save(+e.target.dataset.w); } };
}
function csvCell(x){
  let v=String(x); if(/^[=+@]/.test(v) || (/^-./.test(v))) v="'"+v;        // 엑셀 수식 방지
  return '"'+v.replace(/"/g,'""')+'"';
}
function exportCSV(){
  const d=adm.data, rows=[['이름',...d.weeks.map(w=>w.week+'주차'),'제출 수','지각 수']];
  statusRows().forEach(s=>{
    const [n,l]=counts(s);
    const cells=s.weeks.map((c,i)=>{ const f=cellInfo(s,i); return f.k==='pend'?'-':(f.t+(c.submission?' ('+fmtFull(c.submission.submittedAt)+')':'')); });
    rows.push([s.name,...cells,n,l]);
  });
  const csv='\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n');
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})); a.download='제출현황.csv'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(a.href);
}
function renderAdmin(opts){
  opts=opts||{};
  const y=window.scrollY, d=adm.data;
  const tabs=`<div class="atabs"><button type="button" data-t="status" class="${adm.tab==='status'?'on':''}">제출현황</button><button type="button" data-t="detail" class="${adm.tab==='detail'?'on':''}">작성 내용 · 피드백</button></div>`;
  mount(header(`<span class="who"><b>${esc(S.name)}</b> (관리자)</span><button class="btn-ghost" id="lo" type="button">로그아웃</button>`) + `
  <main class="wrap">
    <div class="page-title"><h1>제출현황 관리</h1><span class="note">서버 현재 시각 ${fmtFull(d.now)}</span></div>
    ${tabs}
    ${adm.tab==='status'?statusHTML():detailTabHTML()}
  </main>`);
  document.getElementById('lo').onclick=()=>doLogout();
  document.querySelectorAll('.atabs button').forEach(b=>b.onclick=()=>{ adm.tab=b.dataset.t; renderAdmin(); window.scrollTo(0,0); });
  if(adm.tab==='status') bindStatus(); else bindDetailTab();
  if(opts.focusWeek!=null){ const el=document.getElementById('wk'+opts.focusWeek); if(el) el.scrollIntoView({block:'start'}); }
  else window.scrollTo(0,y);
}
function adminEditing(){
  const a=document.activeElement; if(a && (a.tagName==='INPUT'||a.tagName==='SELECT'||a.tagName==='TEXTAREA')) return true;
  return [...document.querySelectorAll('.fb-input')].some(i=>{ const s=adm.data.students.find(x=>x.name===adm.student); const c=s&&s.weeks[+i.dataset.w].feedback; return i.value!==(c?c.text:''); });
}
function render(){ if(S.role==='admin') renderAdmin(); else renderStudent(); }

/* ---------- boot ---------- */
async function boot(){
  if(!S.token){ renderLanding(); return; }
  document.body.classList.remove('landing-page');
  try{
    if(S.role==='admin'){ await loadAdmin(); renderAdmin(); }
    else { loadDrafts(); await loadStudent(false); renderStudent(); }
  }
  catch(e){ const m = e.message; if(S.token){ await doLogout(true); } toast(m); }
}
/* 열림/마감 경계, 새 피드백을 반영하도록 60초마다 조용히 갱신(작성 중인 글은 보존) */
setInterval(async()=>{
  if(!S.token || document.hidden || document.querySelector('.modal-bg') || stu.busy) return;
  try{
    if(S.role==='student'){
      if(!stu.weeks.length) return;
      saveDraft();
      const before = sig(stu.weeks);
      await loadStudent(true);
      if(sig(stu.weeks)!==before) renderStudent();
    } else if(adm.data && !adminEditing()){ await loadAdmin(); if(!adminEditing()) renderAdmin(); }
  }catch(e){}
}, 60000);
boot();



