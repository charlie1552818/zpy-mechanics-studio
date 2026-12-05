import{b as w}from"./index-eNroL_Lo.js";import{s as l}from"./markdownPlain-DoPawjk4.js";import"./react-vendor-BY2fAu7-.js";function I({chapters:h,cards:s,problems:f,userState:n,wrongQuestions:o}){const k=new Date().toISOString().slice(0,10);let p=0,m=0;const g=[`# 《${w.courseName}》个人备赛笔记与错题汇编`,"",`> 导出自「${w.brandTitle}」 · 日期：${k}`,""];for(const c of h){const y=c.num===8?`第 8–9 章 ${c.title}`:`第 ${c.num} 章 ${c.title}`,B=s.filter(t=>t.chapterId===c.id),E=f.filter(t=>t.chapterId===c.id),$=o.filter(t=>t.chapterId===c.id),r=[];for(const t of B){const i=[];t.anchors.forEach((a,d)=>{const e=`${t.id}-a-${d}`,x=!!n.checkedIds[e],b=(n.customNotes[e]??"").trim();x&&(m+=1),b&&(p+=1),(x||b)&&i.push(`- [${x?"x":" "}] **${l(a.marginNote)}**（教材 ${a.page}）${b?`
  - 个人笔记：${b}`:""}`)}),i.length>0&&r.push(`### 考点卡：${l(t.title)}`,...i,"")}const u=[];for(const t of E){const i=!!n.solvedProblems[t.id],a=(n.problemDrafts[t.id]??"").trim(),d=t.annotationBundle.map(e=>({label:e.note,checked:!!n.checkedIds[e.id],custom:(n.customNotes[e.id]??"").trim()})).filter(e=>e.checked||e.custom);i&&(m+=1),d.forEach(e=>{e.custom&&(p+=1)}),a&&(p+=1),(i||a||d.length>0)&&(u.push(`- [${i?"x":" "}] **${t.sourceBadge} · ${l(t.title)}**`),a&&u.push(`  - 作答草稿：${a}`),d.forEach(e=>{u.push(`  - ${e.checked?"✓ ":""}${l(e.label)}${e.custom?` — 笔记：${e.custom}`:""}`)}))}u.length>0&&r.push("### 真题精讲记录",...u,""),$.length>0&&(r.push(`### 错题本待消灭（${$.length} 题）`),$.forEach((t,i)=>{var e;const a=l(t.stemMarkdown).slice(0,140),d=((e=t.answerKeys)==null?void 0:e.join(""))||"见解析";r.push(`${i+1}. **[${t.sourceLabel??t.id} · ${t.type}]** ${a}`),r.push(`   - 参考答案：\`${d}\``),t.answerMarkdown&&r.push(`   - 解析要点：${l(t.answerMarkdown).slice(0,180)}`)}),r.push("")),r.length>0&&g.push(`## ${y}`,"",...r)}return p===0&&m===0&&o.length===0?g.push("暂无已填写的个人笔记、打卡掌握记录或错题。","","提示：在「考点精读」中勾选掌握或填写个人笔记，或在「在线刷题」中记录错题后，再次点击导出即可自动按章汇总。"):g.splice(3,0,`- 汇总统计：已打卡/掌握 **${m}** 项 · 个人笔记 **${p}** 条 · 当前错题 **${o.length}** 题`,""),{markdown:g.join(`
`),stats:{notes:p,mastered:m,wrongs:o.length}}}function F(h,s){const f=new Blob([s],{type:"text/markdown;charset=utf-8"}),n=URL.createObjectURL(f),o=document.createElement("a");o.href=n,o.download=h,o.click(),URL.revokeObjectURL(n)}function L(h){const s=o=>o.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"),f=h.split(`
`).map(o=>o.startsWith("# ")?`<h1>${s(o.slice(2))}</h1>`:o.startsWith("## ")?`<h2>${s(o.slice(3))}</h2>`:o.startsWith("### ")?`<h3>${s(o.slice(4))}</h3>`:o.startsWith("> ")?`<blockquote>${s(o.slice(2))}</blockquote>`:o.trim()?`<p>${s(o).replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>").replace(/`([^`]+)`/g,"<code>$1</code>")}</p>`:"").join(`
`),n=window.open("","_blank");n&&(n.document.write(`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>个人复习笔记与错题汇编 · 打印版</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body { font-family: "PingFang SC", "Microsoft YaHei", sans-serif; color: #1B1A17; line-height: 1.65; max-width: 780px; margin: 0 auto; padding: 16px; }
  h1 { font-size: 18pt; border-bottom: 2px solid #1B1A17; padding-bottom: 6px; margin-bottom: 10px; }
  h2 { font-size: 13pt; border-bottom: 1px solid #999; padding-bottom: 3px; margin-top: 18px; page-break-after: avoid; }
  h3 { font-size: 10.5pt; margin-top: 12px; margin-bottom: 4px; }
  p { margin: 4px 0; font-size: 9.5pt; }
  blockquote { margin: 6px 0 12px; padding: 6px 10px; border-left: 3px solid #1B1A17; background: #F5F2EB; font-size: 9pt; }
  code { font-family: Consolas, monospace; background: #EFECE4; padding: 1px 4px; font-size: 9pt; }
  .bar { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 14px; }
  .bar button { padding: 6px 14px; border: 1px solid #1B1A17; background: #1B1A17; color: #fff; cursor: pointer; font-size: 13px; }
  @media print { .bar { display: none; } body { padding: 0; } }
</style>
</head>
<body>
  <div class="bar"><button onclick="window.print()">打印 / 另存为 PDF</button></div>
  ${f}
</body>
</html>`),n.document.close())}export{I as buildPersonalNotesMarkdown,F as downloadMarkdownFile,L as openPrintableNotesWindow};
