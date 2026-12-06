export const categories = {all:'전체',web:'웹 서비스',automation:'자동화',ai:'AI · 데이터',game:'게임',content:'콘텐츠'};
export const categoryEnglish = {web:'WEB SERVICE',automation:'AUTOMATION',ai:'AI & DATA',game:'GAME DEVELOPMENT',content:'CREATIVE CONTENT'};
export function filterProjects(projects, category='all', query='') {
  const words=query.normalize('NFKC').toLocaleLowerCase('ko').trim().split(/\s+/).filter(Boolean);
  return projects.filter(p=> (category==='all'||p.category===category) && words.every(word=>
    [p.title,p.subtitle,p.summary,p.role,...p.stack,...p.contributions.map(c=>c.title)].join(' ').normalize('NFKC').toLocaleLowerCase('ko').includes(word)));
}
export function parseProjectHash(hash) {
  if (!hash.startsWith('#project/')) return null;
  try {return decodeURIComponent(hash.slice(9));}catch{return '';}
}
export const projectHash=id=>'#project/'+encodeURIComponent(id);
export const escapeHtml=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
