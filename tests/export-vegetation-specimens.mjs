import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';
import{root,THREE as T}from './character-runtime.mjs';
vm.runInThisContext(fs.readFileSync(path.join(root,'src/vegetation.js'),'utf8'));
const group=new T.Group(),v=window.createCountrysideVegetation(T,{group,wind:{time:{value:0},strength:{value:0}}});
for(const method of ['addGrass','addLeaves','addFerns','addForest'])v[method]([{x:0,y:0,z:0}]);v.seal();
const data=[];group.traverse(m=>{if(m.name.endsWith('LOD 0'))data.push({name:m.name,positions:Array.from(m.geometry.attributes.position.array),normals:Array.from(m.geometry.attributes.normal.array),colors:Array.from(m.geometry.attributes.color.array)});});
const out=path.join(root,'validation-v6/vegetation-specimens.json');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(data));console.log(out);
