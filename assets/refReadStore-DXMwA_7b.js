import{c as s,d as i}from"./index-BDGLhRUv.js";/**
 * @license lucide-react v0.511.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const f=[["path",{d:"m12 19-7-7 7-7",key:"1l729n"}],["path",{d:"M19 12H5",key:"x3x0zl"}]],m=s("arrow-left",f),a=`${i.appId}-read-refs-v1`,c="study-ref-read-change";function d(e,t,n){const o=n&&n>=t?n:t;return`${e}#${t}-${o}`}function u(){try{const e=window.localStorage.getItem(a);if(!e)return{};const t=JSON.parse(e);return t&&typeof t=="object"?t:{}}catch{return{}}}function p(e,t,n){try{const o=d(e,t,n),r=u();r[o]||(r[o]=Date.now(),window.localStorage.setItem(a,JSON.stringify(r)),window.dispatchEvent(new CustomEvent(c)))}catch{}}function y(e){return window.addEventListener(c,e),()=>window.removeEventListener(c,e)}function E(e,t){return t&&t>e?`P.${e}–${t}`:`P.${e}`}export{m as A,p as a,E as f,u as l,d as m,y as s};
