import{c as u,d as c}from"./index-BDGLhRUv.js";/**
 * @license lucide-react v0.511.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const k=[["path",{d:"M3 6h18",key:"d0wm0j"}],["path",{d:"M7 12h10",key:"b7w52i"}],["path",{d:"M10 18h4",key:"1ulq68"}]],N=u("list-filter",k);function M(h,f){var d,i;const t=[],n=new Set,o=Object.keys(c.pptPdfMap);for(const e of o){const p=e.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),$=new RegExp(`${p}(?:\\s*[SpP](\\d+)(?:[–-](?:[SpP])?(\\d+))?)?`,"g");let s;for(;(s=$.exec(h))!==null;){const a=s[1]?parseInt(s[1],10):1,m=s[2]?`~${parseInt(s[2],10)}`:"",l=`${e}:${a}`;if(n.has(l))continue;n.add(l);const r=((d=c.pptPdfMap[e])==null?void 0:d.displayName)??e;t.push({docFile:e,slideNum:a,label:s[1]?`${r} 第${a}${m}页`:`${r} 第1页`})}}if(t.length===0){const e=c.chapterToDeck[f]??o[0];if(e){const p=((i=c.pptPdfMap[e])==null?void 0:i.displayName)??e;t.push({docFile:e,slideNum:1,label:`${p} 第1页`})}}return t.slice(0,3)}export{N as L,M as p};
