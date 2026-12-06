import { mkdir, readFile, writeFile, cp, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { root, loadContent, publicProjects, escapeHtml as esc } from './content.mjs';

export async function build() {
  const {projects,profile} = await loadContent();
  const output = path.join(root,'dist');
  await rm(output,{recursive:true,force:true});
  await mkdir(output,{recursive:true});
  await cp(path.join(root,'public'),output,{recursive:true});
  await cp(path.join(root,'src'),path.join(output,'assets'),{recursive:true});
  let html = await readFile(path.join(root,'index.html'),'utf8');
  html = html.replaceAll('함성호',esc(profile.name)).replaceAll('HAM SEONGHO',esc(profile.englishName)).replaceAll('__NAME__',esc(profile.name)).replaceAll('__PROJECT_COUNT__','—');
  if (profile.apiBaseUrl) {
    const api = new URL(profile.apiBaseUrl);
    if (api.protocol !== 'https:' || api.username || api.password || api.pathname !== '/' || api.search || api.hash) throw new Error('apiBaseUrl은 경로나 인증정보 없는 HTTPS 원점이어야 합니다.');
    const headersFile = path.join(output,'_headers');
    const headers = await readFile(headersFile,'utf8');
    await writeFile(headersFile,headers.replace("connect-src 'self'",`connect-src 'self' ${api.origin}`));
  }
  if (profile.siteUrl) {
    const canonical = new URL(profile.siteUrl);
    if (canonical.protocol !== 'https:') throw new Error('siteUrl은 https URL이어야 합니다.');
    html = html.replace('<!-- CANONICAL -->',`<link rel="canonical" href="${esc(canonical.href)}"><meta property="og:url" content="${esc(canonical.href)}">`);
    await writeFile(path.join(output,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${esc(canonical.href)}</loc><lastmod>${profile.updatedAt}</lastmod></url></urlset>`);
    await writeFile(path.join(output,'robots.txt'),`User-agent: *\nAllow: /\nSitemap: ${new URL('sitemap.xml',canonical.href.endsWith('/')?canonical.href:canonical.href+'/')}\n`);
  } else await writeFile(path.join(output,'robots.txt'),'User-agent: *\nAllow: /\n');
  await writeFile(path.join(output,'index.html'),html);
  await writeFile(path.join(output,'projects.json'),JSON.stringify({profile,projects:publicProjects(projects)},null,2));
  await mkdir(path.join(root,'worker'),{recursive:true});
  await writeFile(path.join(root,'worker/seed.json'),JSON.stringify(publicProjects(projects)));
  await writeFile(path.join(output,'.nojekyll'),'');
  console.log(`포트폴리오 빌드 완료 · ${projects.length}개 프로젝트 · dist/`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await build();
