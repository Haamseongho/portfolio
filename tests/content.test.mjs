import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {loadContent,publicProjects,validateProjects,root} from '../scripts/content.mjs';
import {filterProjects,parseProjectHash,projectHash,escapeHtml} from '../src/catalog.js';

const {projects,profile}=await loadContent();
test('모든 사례가 역할·구현·결과와 출처를 가진다',()=>{
  assert.ok(projects.length>0);
  validateProjects(projects);
  for(const p of projects){assert.ok(p.contributions.length>=3);assert.ok(p.decisions.length>=2);assert.ok(p.outcomes.length>=2);}
});
test('대표 프로젝트는 네 개이고 중복이 없다',()=>{
  const featured=projects.filter(p=>p.featured);assert.equal(featured.length,4);assert.equal(new Set(projects.map(p=>p.id)).size,projects.length);
});
test('복합 기술 검색과 분야 필터를 함께 적용한다',()=>{
  assert.ok(filterProjects(projects,'web','React TypeScript').some(p=>p.id==='chug'));
  assert.equal(filterProjects(projects,'game','React').length,0);
  assert.ok(filterProjects(projects,'all','ＦＦｍｐｅｇ').some(p=>p.id==='momentfilm'));
  assert.equal(filterProjects(projects,'all','존재하지않는프로젝트').length,0);
});
test('상세 주소와 잘못된 인코딩을 안전하게 처리한다',()=>{
  assert.equal(parseProjectHash(projectHash('win-apparel')),'win-apparel');
  assert.equal(parseProjectHash('#work'),null);
  assert.equal(parseProjectHash('#project/%E0%A4%A'),'');
});
test('출처 파일 경로는 공개 JSON에서 제거한다',()=>{
  const fixture=[{...projects[0],evidence:[{label:'private',path:'/Users/test/private.md'}]}];
  assert.equal('evidence' in publicProjects(fixture)[0],false);
  const serialized=JSON.stringify(publicProjects(projects));
  assert.ok(!serialized.includes('/Users/'));assert.ok(!serialized.includes('evidence'));
});
test('소스 콘텐츠에도 비공개 로컬 경로를 남기지 않는다',()=>{
  assert.ok(!JSON.stringify(projects).includes('/Users/'));
  assert.ok(profile.email===null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email));
});
test('HTML에 삽입할 콘텐츠는 태그·따옴표를 이스케이프한다',()=>{
  assert.equal(escapeHtml('<script>"x" & \'y\'</script>'),'&lt;script&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/script&gt;');
});
test('공개 링크는 HTTPS이며 ID 중복을 허용하지 않는다',()=>{
  assert.throws(()=>validateProjects([projects[0],projects[0]]),/중복/);
  assert.throws(()=>validateProjects([{...projects[0],links:[{url:'javascript:alert(1)'}]}]),/HTTPS/);
});
test('본문은 외부 추적과 인증키 없이 로컬 자산을 사용한다',async()=>{
  const html=await readFile(path.join(root,'index.html'),'utf8');
  assert.match(html,/src="\.\/assets\/app.js"/);
  assert.match(html,/href="\.\/assets\/styles.css"/);
  assert.ok(!/src="https?:/.test(html));
});
