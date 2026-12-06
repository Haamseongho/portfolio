import {escapeHtml as esc} from './catalog.js';
const month=value=>/^\d{4}-\d{2}$/.test(value||'')?value.replace('-','.'):'';
export function renderCareer(experiences=[],certifications=[]){
  const timeline=document.querySelector('#experience-timeline');
  const certificates=document.querySelector('#certification-grid');
  timeline.innerHTML=experiences.length?[...experiences].sort((a,b)=>(b.startDate||'').localeCompare(a.startDate||'')).map(item=>`<article class="timeline-item"><div class="timeline-period"><span>${esc(month(item.startDate))}</span><span>${item.current?'현재':esc(month(item.endDate))}</span></div><div class="timeline-content"><h3>${esc(item.company)}</h3><p class="timeline-position">${esc(item.position)}</p><p class="timeline-description">${esc(item.description)}</p></div></article>`).join(''):'<p class="profile-empty">등록된 회사 이력이 없습니다.</p>';
  certificates.innerHTML=certifications.length?[...certifications].sort((a,b)=>(b.obtainedAt||'').localeCompare(a.obtainedAt||'')).map(item=>{
    let link='';try{const url=new URL(item.credentialUrl);if(url.protocol==='https:')link=`<a class="text-link" href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">자격 확인</a>`;}catch{}
    return `<article class="certificate-card"><span class="certificate-icon" aria-hidden="true">✧</span><p class="certificate-date">${esc(month(item.obtainedAt))}</p><h3>${esc(item.name)}</h3><p>${esc(item.issuer)}</p>${link}</article>`;
  }).join(''):'<p class="profile-empty">등록된 자격증이 없습니다.</p>';
}
export function normalizeProject(p){
  return {category:'web',status:'등록',accent:'blue',featured:false,problem:'',subtitle:p.role||'',summary:p.role||'',role:'',period:'',impact:'',stack:[],contributions:[],decisions:[],outcomes:[],limitations:[],workflow:[],links:[],...p};
}
