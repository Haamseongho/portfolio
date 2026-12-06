import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const escapeHtml = (value) => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const allowedCategories = ['web','automation','ai','game','content'];
export function validateProjects(projects) {
  if (!Array.isArray(projects) || !projects.length) throw new Error('프로젝트 콘텐츠가 비어 있습니다.');
  const ids = new Set();
  for (const p of projects) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.id) || ids.has(p.id)) throw new Error(`잘못되거나 중복된 ID: ${p.id}`);
    ids.add(p.id);
    for (const key of ['title','subtitle','summary','problem','role','status']) {
      if (typeof p[key] !== 'string' || !p[key].trim()) throw new Error(`${p.id}: ${key} 필수`);
    }
    if (!allowedCategories.includes(p.category)) throw new Error(`${p.id}: 알 수 없는 분류`);
    for (const key of ['stack','contributions','decisions','outcomes','limitations','workflow','evidence','links']) {
      if (!Array.isArray(p[key])) throw new Error(`${p.id}: ${key} 배열 필요`);
    }
    if (!p.contributions.length || !p.evidence.length) throw new Error(`${p.id}: 기여와 근거 필요`);
    for (const item of [...p.contributions, ...p.decisions]) {
      if (typeof item.title !== 'string' || typeof item.description !== 'string') throw new Error(`${p.id}: 상세 항목 형식 오류`);
    }
    for (const link of p.links) {
      if (!/^https:\/\//.test(link.url)) throw new Error(`${p.id}: HTTPS 공개 링크만 사용`);
    }
  }
  return projects;
}
export function publicProjects(projects) {
  return projects.map(({ evidence, ...p }) => p);
}
export async function loadContent() {
  const files = (await readdir(path.join(root,'content'))).filter(f => f.endsWith('-projects.json')).sort();
  const groups = await Promise.all(files.map(f => readFile(path.join(root,'content',f),'utf8').then(JSON.parse)));
  const projects = validateProjects(groups.flat());
  const profile = JSON.parse(await readFile(path.join(root,'content/profile.json'),'utf8'));
  return {projects, profile};
}
