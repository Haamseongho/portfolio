export const TYPES = new Set(['project','certification','experience']);
export class ValidationError extends Error {}
function fail(message) { throw new ValidationError(message); }
function text(value, label, max, optional=false) {
  if (typeof value !== 'string') fail(`${label}: 문자열을 입력해 주세요.`);
  const result=value.trim();
  if ((!optional && !result) || result.length>max || /[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(result)) fail(`${label}: 일반 텍스트 ${optional?'0':'1'}~${max}자를 입력해 주세요.`);
  return result;
}
function month(value,label,optional=false) {
  const result=text(value,label,7,optional);
  if (optional && !result) return '';
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(result) || result.startsWith('0000')) fail(`${label}: YYYY-MM 형식이 필요합니다.`);
  return result;
}
export function validateData(type,input) {
  if (!TYPES.has(type) || !input || typeof input!=='object' || Array.isArray(input)) fail('올바른 항목 종류와 데이터를 입력해 주세요.');
  if (type==='project') {
    if (!Array.isArray(input.stack) || input.stack.length<1 || input.stack.length>24) fail('기술 스택은 1~24개를 입력해 주세요.');
    return {title:text(input.title,'프로젝트명',160),role:text(input.role,'역할',2000),period:text(input.period,'기간',100),stack:[...new Set(input.stack.map(v=>text(v,'기술',80)))],impact:text(input.impact,'기여·성과',6000)};
  }
  if (type==='certification') {
    const credentialUrl=text(input.credentialUrl??'','자격증 링크',2048,true);
    if (credentialUrl) {try {const u=new URL(credentialUrl);if(u.protocol!=='https:' || u.username || u.password)fail('자격증 링크는 HTTPS 주소여야 합니다.');}catch{fail('자격증 링크는 HTTPS 주소여야 합니다.');}}
    return {name:text(input.name,'자격증명',160),issuer:text(input.issuer,'발급기관',160),obtainedAt:month(input.obtainedAt,'취득일'),credentialUrl};
  }
  if (typeof input.current!=='boolean') fail('재직 여부가 필요합니다.');
  const startDate=month(input.startDate,'시작일'),endDate=month(input.endDate??'','종료일',true);
  if (input.current && endDate) fail('재직 중이면 종료일을 비워 주세요.');
  if (!input.current && !endDate) fail('종료일을 입력해 주세요.');
  if (endDate && endDate<startDate) fail('종료일은 시작일 이후여야 합니다.');
  return {company:text(input.company,'회사명',160),position:text(input.position,'직무',160),startDate,endDate,current:input.current,description:text(input.description,'업무 내용',6000)};
}
export function mergeData(type,data,existing) {
  if (existing) return {...existing,...data};
  if (type!=='project') return data;
  return {entryType:'admin',category:'web',status:'등록',featured:false,subtitle:data.role,summary:data.role,problem:'',contributions:[],decisions:[],outcomes:[data.impact],limitations:[],workflow:[],links:[],accent:'blue',...data};
}
export function seedRecords(projects,now=new Date().toISOString()) {
  return projects.map(project=>{
    const {evidence,id,...data}=project;
    return {id,type:'project',data:{...data,period:typeof data.period==='string'?data.period:'',impact:typeof data.impact==='string'?data.impact:(data.outcomes||[]).join('\n')},published:true,version:1,createdAt:now,updatedAt:now,deletedAt:null};
  });
}
