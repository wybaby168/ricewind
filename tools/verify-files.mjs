// Verify the published project snapshot. Editing an included file intentionally changes its hash.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const lines=fs.readFileSync(path.join(root,'MANIFEST.sha256'),'utf8').trim().split('\n');
let passed=0;const failures=[];
for(const line of lines){
  const match=/^([a-f0-9]{64})  (.+)$/.exec(line);
  if(!match)throw new Error('Malformed manifest line');
  const [_,expected,relative]=match,file=path.resolve(root,relative);
  if(!file.startsWith(root+path.sep))throw new Error('Manifest path leaves the project');
  try{
    const hash=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    if(hash===expected)passed++;else failures.push({file:relative,reason:'changed'});
  }catch(error){failures.push({file:relative,reason:error.code||error.message});}
}
console.log(JSON.stringify({checked:lines.length,passed,failures},null,2));
if(failures.length)process.exitCode=1;
