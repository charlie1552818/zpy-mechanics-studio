import{c as l,b as x}from"./index-DxsnZKc_.js";/**
 * @license lucide-react v0.511.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const T=[["rect",{width:"16",height:"20",x:"4",y:"2",rx:"2",key:"1nb95v"}],["line",{x1:"8",x2:"16",y1:"6",y2:"6",key:"x4nwl0"}],["line",{x1:"16",x2:"16",y1:"14",y2:"18",key:"wjye3r"}],["path",{d:"M16 10h.01",key:"1m94wz"}],["path",{d:"M12 10h.01",key:"1nrarc"}],["path",{d:"M8 10h.01",key:"19clt8"}],["path",{d:"M12 14h.01",key:"1etili"}],["path",{d:"M8 14h.01",key:"6423bh"}],["path",{d:"M12 18h.01",key:"mhygvu"}],["path",{d:"M8 18h.01",key:"lrp35t"}]],D=l("calculator",T);/**
 * @license lucide-react v0.511.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const v=[["circle",{cx:"12",cy:"12",r:"10",key:"1mglay"}],["path",{d:"m15 9-6 6",key:"1uzhvr"}],["path",{d:"m9 9 6 6",key:"z0biqf"}]],F=l("circle-x",v);/**
 * @license lucide-react v0.511.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const A=[["path",{d:"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8",key:"1357e3"}],["path",{d:"M3 3v5h5",key:"1xhq8a"}],["path",{d:"M12 7v5l4 2",key:"1fdv2h"}]],H=l("history",A);/**
 * @license lucide-react v0.511.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const I=[["path",{d:"m18 14 4 4-4 4",key:"10pe0f"}],["path",{d:"m18 2 4 4-4 4",key:"pucp1d"}],["path",{d:"M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-8.6a4 4 0 0 1 3.3-1.7H22",key:"1ailkh"}],["path",{d:"M2 6h1.972a4 4 0 0 1 3.6 2.2",key:"km57vx"}],["path",{d:"M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45",key:"os18l9"}]],R=l("shuffle",I),O=/以上|上述|其余|均正确|均不正确|都不正确|全对|全错|([A-D]\s*[、和与及或]\s*[A-D])|选项\s*[A-D]/,E=/^(正确|错误|对|错|T|F|True|False)$/i,u=`${x.appId}-shuffle-salt-v1`;function z(){try{const t=window.sessionStorage.getItem(u);if(t&&/^\d+$/.test(t))return Number(t);const e=Math.floor(Math.random()*899999)+1e5;return window.sessionStorage.setItem(u,String(e)),e}catch{return 135791}}function $(t){let e=2166136261;for(let n=0;n<t.length;n+=1)e^=t.charCodeAt(n),e=Math.imul(e,16777619)>>>0;return e>>>0}function N(t){let e=t>>>0;return()=>{e=e+1831565813>>>0;let n=Math.imul(e^e>>>15,1|e);return n=n+Math.imul(n^n>>>7,61|n)^n,((n^n>>>14)>>>0)/4294967296}}function b(t,e){return!(t.length<2||e==="判断题"||t.length===2&&t.every(n=>E.test(n.trim()))||t.some(n=>O.test(n)))}const w=["A","B","C","D","E","F","G","H"];function P(t,e,n,y,p,k,S,m){const M=t.map(n),g=b(M,m);let r=[...t],i=!1;if(g){const o=$(`${y}|r=${p}|n=${k}|s=${S}`),c=N(o);for(let s=r.length-1;s>0;s-=1){const a=Math.floor(c()*(s+1)),_=r[s];r[s]=r[a],r[a]=_}if(r.every((s,a)=>e(s)===e(t[a]))&&r.length>=2){const s=1+o%(r.length-1);r=[...r.slice(s),...r.slice(0,s)]}i=!r.every((s,a)=>e(s)===e(t[a]))}const f={},d={};return{entries:r.map((o,c)=>{const h=e(o),s=w[c]??h;return f[h]=s,d[s]=h,{item:o,originalKey:h,displayKey:s}}),isShuffled:i,origToDisplay:f,displayToOrig:d}}export{D as C,H,R as S,F as a,P as b,z as g};
