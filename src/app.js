import {categories,categoryEnglish,filterProjects,parseProjectHash,projectHash,escapeHtml as esc} from './catalog.js';
import {renderCareer,normalizeProject} from './career.js';

let projects=[],profile={},selectedCategory='all',query='',homeScroll=0,currentId=null;
let fallbackProjects=[],experiences=[],certifications=[],refreshInFlight=false;
const $=selector=>document.querySelector(selector);
const featuredIds=['win-apparel','clipminer','momentfilm','voicedoc'];
const glyphs={web:'⌘',automation:'{ }',ai:'✳',game:'⊞',content:'◈'};
const accents=new Set(['violet','blue','green','orange']);
const tone=p=>accents.has(p.accent)?p.accent:'violet';
const tags=p=>p.stack.slice(0,4).map(t=>`<span>${esc(t)}</span>`).join('');
const projectLink=id=>projectHash(id);
const safeHref=url=>{try{const u=new URL(url);return u.protocol==='https:'?u.href:'#';}catch{return '#';}};

function visual(p) {
  const shortTitle=p.title;
  const labels=p.workflow.slice(0,3);
  return `<div class="project-visual ${tone(p)}" aria-hidden="true"><div class="preview-window"><div class="preview-bar"><span>${esc(categoryEnglish[p.category])}</span><span class="preview-mark"></span></div><div class="preview-content"><div class="preview-intro"><div class="preview-eyebrow">BUILT AROUND A REAL NEED</div><div class="preview-name">${esc(shortTitle)}</div><div class="preview-lines"><i></i><i></i></div><span class="preview-tag">${esc(categories[p.category])}</span></div><div class="preview-art">${labels.map(w=>`<span>${esc(w)}</span>`).join('')}</div></div></div><span class="preview-caption">서비스 흐름을 재구성한 그래픽</span></div>`;
}
function featuredCard(p) {
  return `<a href="${projectLink(p.id)}" class="feature-card" aria-label="${esc(p.title)} 프로젝트 상세">${visual(p)}<div class="feature-meta"><span>${categoryEnglish[p.category]}</span><span class="status">${esc(p.status)}</span></div><h3>${esc(p.title)}</h3><p>${esc(p.subtitle)}</p><div class="stack-list">${tags(p)}</div></a>`;
}
function card(p) {
  const impact=p.impact||p.outcomes.join('\n');
  return `<a href="${projectLink(p.id)}" class="project-card" aria-label="${esc(p.title)} 프로젝트 상세"><div class="project-card-top"><span class="project-glyph ${tone(p)}" aria-hidden="true">${glyphs[p.category]}</span><span class="status">${esc(p.status)}</span></div><h3>${esc(p.title)}</h3>${p.period?`<p class="project-period"><span>개발 기간</span>${esc(p.period)}</p>`:''}<div class="grid-field"><span class="grid-label">주요 역할</span><p class="grid-role">${esc(p.role||p.summary)}</p></div><div class="grid-field"><span class="grid-label">주요 개발 스킬</span><div class="stack-list">${p.stack.map(t=>`<span>${esc(t)}</span>`).join('')||'<span>기획 · 설계</span>'}</div></div>${impact?`<div class="grid-field grid-impact"><span class="grid-label">성과 및 기대효과</span><p>${esc(impact)}</p></div>`:''}<div class="card-bottom"><span>${esc(categories[p.category])}</span><span>상세 내용 보기</span></div></a>`;
}
function renderArchive() {
  const results=filterProjects(projects,selectedCategory,query);
  $('#project-grid').innerHTML=results.map(card).join('');
  $('#result-count').textContent=`${results.length}개 프로젝트${query?` · “${query}” 검색 결과`:''}`;
  $('#empty-state').hidden=results.length!==0;
  document.querySelectorAll('[data-category]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.category===selectedCategory)));
}
function renderSkills() {
  const skills=[
    {icon:'< / >',title:'프런트엔드와 사용자 경험',description:'반응형 화면과 사용자 흐름을 설계하고, React·TypeScript와 JavaScript로 입력·미리보기·상태 전환을 구현합니다.',ids:['win-apparel','chug','infobly']},
    {icon:'{ API }',title:'백엔드와 서비스 연결',description:'FastAPI·Fastify·Node.js로 API를 구성하고, 인증·데이터 저장·비동기 처리까지 연결합니다.',ids:['clipminer','haams-investment','voicedoc']},
    {icon:'[ DATA ]',title:'데이터와 운영 기능',description:'PostgreSQL·Supabase·Firestore를 활용해 관리 기능을 만들고, 접근 권한과 데이터 처리 조건을 살핍니다.',ids:['win-apparel','mobile-invitation','chug']},
    {icon:'✳ AI',title:'AI 파이프라인과 실험',description:'음성 인식·LLM·분류기를 서비스 흐름에 연결하고, 모델 비교와 데이터 검증으로 결과를 평가합니다.',ids:['voicedoc','moldguard','jev']},
    {icon:'∞ FLOW',title:'콘텐츠 제작 자동화',description:'사진·텍스트·상품 자료를 입력받아 FFmpeg 영상, 블로그 초안, 발행용 콘텐츠로 이어지는 흐름을 만듭니다.',ids:['momentfilm','wordpress','naver-shopping-content']},
    {icon:'✓ SHIP',title:'검증과 배포',description:'테스트·빌드·배포를 확인하고 재현 절차를 기록합니다. Playwright·Vitest·pytest와 정적 호스팅을 프로젝트에 적용했습니다.',ids:['chug','silent-pass','mobile-invitation']}
  ];
  $('#skills-grid').innerHTML=skills.map(s=>`<article class="skill-card"><span class="skill-icon" aria-hidden="true">${esc(s.icon)}</span><h3>${esc(s.title)}</h3><p>${esc(s.description)}</p><div class="skill-projects">${s.ids.map(id=>projects.find(p=>p.id===id)).filter(Boolean).map(p=>`<a href="${projectLink(p.id)}">${esc(p.title)}</a>`).join('')}</div></article>`).join('');
}
function richDetail(p) {
  const links=p.links.filter(l=>safeHref(l.url)!=='#');
  return `<div class="wrap detail-top"><div class="detail-breadcrumb"><a href="#work">프로젝트 목록으로</a><div class="detail-tools"><button class="text-link" id="copy-project-link" type="button">링크 복사</button><button class="text-link print-button" type="button">인쇄 · PDF</button></div></div><div class="detail-hero"><div><p class="eyebrow">${categoryEnglish[p.category]} / CASE STUDY</p><h1 id="detail-title" tabindex="-1">${esc(p.title)}</h1><p class="detail-subtitle">${esc(p.subtitle)}</p><p class="detail-summary">${esc(p.summary)}</p><span class="status">${esc(p.status)}</span></div>${visual(p)}</div><div class="copy-fallback" id="copy-fallback" hidden><label class="sr-only" for="share-url">공유할 프로젝트 주소</label><input id="share-url" readonly></div><div class="detail-layout"><aside class="detail-aside"><strong>TECH & TOOLS</strong><div class="stack-list">${p.stack.length?p.stack.map(s=>`<span>${esc(s)}</span>`).join(''):'<span>서비스 기획 · 실험 설계</span>'}</div><nav aria-label="프로젝트 상세 목차"><a href="#problem" data-detail-scroll="problem">시작한 이유</a><a href="#role" data-detail-scroll="role">담당 역할</a><a href="#implementation" data-detail-scroll="implementation">구현한 내용</a><a href="#decisions" data-detail-scroll="decisions">기술 선택과 판단</a><a href="#outcomes" data-detail-scroll="outcomes">결과와 다음 과제</a></nav></aside><div class="detail-body"><section class="detail-section" id="problem"><h2>시작한 이유</h2><p>${esc(p.problem)}</p></section><section class="detail-section" id="role"><h2>담당 역할</h2><p class="role-callout">${esc(p.role)}</p></section><section class="detail-section" id="implementation"><h2>${p.status==='기획 완료'?'설계한 내용':'구현한 내용'}</h2>${p.contributions.map((c,i)=>`<article class="contribution"><span class="step" aria-hidden="true">${i+1}</span><div><h3>${esc(c.title)}</h3><p>${esc(c.description)}</p></div></article>`).join('')}${p.workflow.length?`<div class="workflow" aria-label="서비스 처리 순서">${p.workflow.map((w,i)=>`<span><b>${String(i+1).padStart(2,'0')}</b>${esc(w)}</span>`).join('')}</div>`:''}</section><section class="detail-section" id="decisions"><h2>기술 선택과 판단</h2>${p.decisions.map(d=>`<article class="decision"><h3>${esc(d.title)}</h3><p>${esc(d.description)}</p></article>`).join('')}</section><section class="detail-section" id="outcomes"><h2>결과와 다음 과제</h2><ul class="result-list">${p.outcomes.map(o=>`<li>${esc(o)}</li>`).join('')}</ul>${p.limitations.length?`<div class="limit-box"><h3>현재 범위와 다음 단계</h3><ul class="limit-list">${p.limitations.map(l=>`<li>${esc(l)}</li>`).join('')}</ul></div>`:''}${links.length?`<div class="detail-links">${links.map(l=>`<a class="button light" href="${esc(safeHref(l.url))}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a>`).join('')}</div>`:''}</section><div class="detail-end"><p>다른 문제를 해결한 프로젝트도 살펴보세요.</p><a href="#work" class="button dark">전체 프로젝트 보기</a></div></div></div></div>`;
}
function detail(p){
  if(p.entryType!=='admin'){
    const period=p.period?`<p class="detail-period"><strong>개발 기간</strong> ${esc(p.period)}</p>`:'';
    const outcomes=p.impact?p.impact.split('\n').filter(Boolean):p.outcomes;
    return richDetail({...p,outcomes}).replace('<div class="detail-layout">',`${period}<div class="detail-layout">`);
  }
  return `<div class="wrap detail-top"><div class="detail-breadcrumb"><a href="#work">프로젝트 목록으로</a><div class="detail-tools"><button class="text-link" id="copy-project-link" type="button">링크 복사</button><button class="text-link print-button" type="button">인쇄 · PDF</button></div></div><div class="authored-project"><p class="eyebrow">PROJECT / PORTFOLIO</p><h1 id="detail-title" tabindex="-1">${esc(p.title)}</h1><p class="detail-period"><strong>개발 기간</strong> ${esc(p.period)}</p><div class="copy-fallback" id="copy-fallback" hidden><label class="sr-only" for="share-url">공유할 프로젝트 주소</label><input id="share-url" readonly></div><section class="detail-section"><h2>주요 역할</h2><p class="multiline">${esc(p.role)}</p></section><section class="detail-section"><h2>주요 개발 스킬</h2><div class="stack-list">${p.stack.map(s=>`<span>${esc(s)}</span>`).join('')}</div></section><section class="detail-section"><h2>성과 및 기대효과</h2><p class="multiline">${esc(p.impact)}</p></section><a href="#work" class="button dark">프로젝트 목록 보기</a></div></div>`;
}
function route() {
  const id=parseProjectHash(location.hash);
  const wasDetail=currentId!==null;
  if (id!==null) {
    if (!wasDetail) homeScroll=window.scrollY;
    currentId=id;
    const p=projects.find(p=>p.id===id);
    $('#home-view').hidden=true;
    $('#detail-view').hidden=false;
    $('#detail-view').innerHTML=p?detail(p):'<div class="wrap missing-project"><h1>프로젝트를 찾을 수 없습니다.</h1><p>주소를 확인하거나 프로젝트 목록에서 다시 선택해 주세요.</p><a href="#work" class="button dark">프로젝트 목록 보기</a></div>';
    document.title=p?`${p.title} — ${profile.name} 포트폴리오`:`프로젝트를 찾을 수 없습니다 — ${profile.name}`;
    window.scrollTo({top:0,behavior:'instant'});
    $('#detail-title')?.focus({preventScroll:true});
  } else {
    currentId=null;
    $('#home-view').hidden=false;
    $('#detail-view').hidden=true;
    document.title=`${profile.name} — 서비스를 만드는 개발자`;
    const sectionId=location.hash.slice(1).split('?')[0];
    if (sectionId==='work' && wasDetail && homeScroll>0) window.scrollTo({top:homeScroll,behavior:'instant'});
    else if (sectionId && /^[a-z-]+$/.test(sectionId)) requestAnimationFrame(()=>document.getElementById(sectionId)?.scrollIntoView({behavior:'instant'}));
    else if (wasDetail) window.scrollTo({top:0,behavior:'instant'});
    if(wasDetail){const section=document.getElementById(/^[a-z-]+$/.test(sectionId)?sectionId:'home');const heading=section?.querySelector('h2,h1')||$('#hero-title');if(heading){heading.setAttribute('tabindex','-1');heading.focus({preventScroll:true});}}
  }
}
let toastTimer;
function toast(message) {
  clearTimeout(toastTimer);$('#toast').textContent=message;$('#toast').hidden=false;toastTimer=setTimeout(()=>$('#toast').hidden=true,3500);
}
async function copyProjectLink() {
  try {await navigator.clipboard.writeText(location.href);toast('프로젝트 링크를 복사했습니다.');}
  catch {$('#copy-fallback').hidden=false;$('#share-url').value=location.href;$('#share-url').select();toast('선택된 주소를 복사해 주세요.');}
}
function bindEvents() {
  $('#project-search').addEventListener('input',event=>{query=event.target.value;renderArchive();});
  $('#category-filters').addEventListener('click',event=>{const button=event.target.closest('[data-category]');if(!button)return;selectedCategory=button.dataset.category;renderArchive();});
  $('#reset-search').addEventListener('click',()=>{selectedCategory='all';query='';$('#project-search').value='';renderArchive();$('#project-search').focus();});
  document.addEventListener('click',event=>{
    if(event.target.closest('.skip-link')){event.preventDefault();$('#main').focus();$('#main').scrollIntoView({behavior:'instant'});return;}
    if(currentId!==null && event.target.closest('a[href="#work"]')) homeScroll=0;
    const scroll=event.target.closest('[data-detail-scroll]');
    if(scroll){event.preventDefault();document.getElementById(scroll.dataset.detailScroll)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
    if(event.target.closest('.print-button')) window.print();
    if(event.target.closest('#copy-project-link')) copyProjectLink();
    if(event.target.closest('a[href^="#project/"]')&&currentId===null)homeScroll=window.scrollY;
  });
  window.addEventListener('hashchange',route);
}
function apiURL(){
  if(profile.apiBaseUrl){
    const base=new URL(profile.apiBaseUrl);
    if(base.protocol!=='https:')throw new Error('API 주소는 HTTPS를 사용해야 합니다.');
    return new URL('api/content',base.href.endsWith('/')?base.href:base.href+'/');
  }
  return new URL('../api/content',import.meta.url);
}
function renderContent(){
  const order=new Map([...featuredIds,'chug','wordpress','jev','mobile-invitation'].map((id,i)=>[id,i]));
  projects=projects.map(normalizeProject).sort((a,b)=>{
    if(a.entryType==='admin'&&b.entryType!=='admin')return -1;
    if(b.entryType==='admin'&&a.entryType!=='admin')return 1;
    return (order.get(a.id)??99)-(order.get(b.id)??99);
  });
  $('#project-count').textContent=projects.length;
  const featured=projects.filter(p=>p.featured).slice(0,4);
  $('#featured-grid').innerHTML=featured.map(featuredCard).join('');
  $('#featured-grid').closest('section').hidden=featured.length===0;
  renderSkills();renderArchive();renderCareer(experiences,certifications);
}
async function refreshContent({initial=false}={}){
  if(refreshInFlight)return;
  refreshInFlight=true;
  try{
    const response=await fetch(apiURL(),{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(12000)});
    if(!profile.apiBaseUrl&&[404,405].includes(response.status)){
      projects=fallbackProjects;experiences=[];certifications=[];
    }else{
      if(!response.ok)throw new Error('콘텐츠 요청 실패');
      const content=await response.json();
      if(!Array.isArray(content.projects)||!Array.isArray(content.certifications)||!Array.isArray(content.experiences))throw new Error('콘텐츠 형식 오류');
      projects=content.projects;experiences=content.experiences;certifications=content.certifications;
    }
    $('#content-notice').hidden=true;
  }catch(error){
    // An unavailable API must not resurrect projects hidden or deleted by the owner.
    projects=[];experiences=[];certifications=[];
    $('#content-notice').hidden=false;
  }finally{
    refreshInFlight=false;renderContent();
    if(!initial&&currentId!==null){const top=scrollY;route();window.scrollTo({top,behavior:'instant'});}
  }
}
async function init() {
  try {
    const response=await fetch(new URL('../projects.json',import.meta.url));
    if(!response.ok)throw new Error('콘텐츠 요청 실패');
    const data=await response.json();fallbackProjects=data.projects;profile=data.profile;
    $('#profile-intro').textContent=profile.intro;
    $('#profile-about').textContent=profile.about;
    $('#collaboration-note').textContent=profile.collaboration;
    if(profile.github && safeHref(profile.github)!=='#') $('#github-link').href=safeHref(profile.github);
    else $('#github-link').hidden=true;
    if(profile.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)){$('#email-link').href=`mailto:${encodeURIComponent(profile.email)}`;$('#email-link').hidden=false;}
    if(profile.apiBaseUrl)$('#admin-link').href=new URL('admin/',new URL(profile.apiBaseUrl).origin+'/').href;
    $('#category-filters').innerHTML=Object.entries(categories).map(([key,label])=>`<button type="button" data-category="${key}" aria-pressed="${key==='all'}">${label}</button>`).join('');
    await refreshContent({initial:true});bindEvents();route();
    $('#retry-content').addEventListener('click',()=>refreshContent());
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshContent();});
    window.addEventListener('focus',()=>refreshContent());
    if('BroadcastChannel' in window){const updates=new BroadcastChannel('portfolio-updates');updates.onmessage=()=>refreshContent();}
  } catch(error) {
    $('#home-view').hidden=true;$('#detail-view').hidden=true;$('#error-state').hidden=false;
    console.error('Portfolio content could not be loaded.',error);
  }
}
$('#retry-load').addEventListener('click',()=>location.reload());
init();
