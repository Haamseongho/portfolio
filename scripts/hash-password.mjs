import { hashPassword } from '../server/auth.mjs';
if(process.stdin.isTTY){console.error('비밀번호를 표준입력으로 전달하세요. 예: node scripts/hash-password.mjs < 비공개파일');process.exit(1);}
let input='';
for await(const chunk of process.stdin){input+=chunk;if(input.length>4096)throw new Error('입력이 너무 깁니다.');}
const password=input.replace(/\r?\n$/,'');
if(password.length<12)throw new Error('12자 이상의 비밀번호가 필요합니다.');
process.stdout.write(await hashPassword(password));
