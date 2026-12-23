#!/usr/bin/env node
// The test maker. One text file of questions in, PDFs out, always in the same layout.
//   node test-maker/make.mjs check <test.md>    question-check.pdf, for a parent to approve
//   node test-maker/make.mjs final <test.md>    practice-test.pdf and answer-key.pdf, once approved
// PDFs are written beside test.md. See README.md in this folder for the file format.
import fs from 'fs'; import os from 'os'; import path from 'path'; import {createHash} from 'crypto'; import {createRequire} from 'module'; import {fileURLToPath, pathToFileURL} from 'url';
const require = createRequire(import.meta.url), here = path.dirname(fileURLToPath(import.meta.url));
const katex = require('katex'), {chromium} = require('playwright');
const [cmd, src] = process.argv.slice(2), t0 = Date.now();
if (!['check','final'].includes(cmd) || !src) { console.error('Use: make.mjs check|final <test.md>'); process.exit(1) }
const out = path.dirname(path.resolve(src)), skills = JSON.parse(fs.readFileSync(path.join(here,'skills.json'),'utf8'));
const problems = [];
const esc = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

// --- test file: front matter, then "## Title | skill | points" sections with a "### Key" part
const raw = fs.readFileSync(src,'utf8').replace(/\r\n/g,'\n');
const [, head, rest] = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
const meta = Object.fromEntries(head.split('\n').map(l => [l.slice(0,l.indexOf(':')).trim(), l.slice(l.indexOf(':')+1).trim()]));
let part='';
const chunks = rest.split(/^(?=##? )/m).filter(s=>s.trim());
const partOf=[];for(const c of chunks){if(/^# /.test(c))part=c.slice(2).trim();else{partOf.push(part);part=''}}
const questions = chunks.filter(c=>{if(/^# /.test(c)){return false}return true}).map(c=>c.slice(3)).map((s,i) => {
  const nl = s.indexOf('\n'), [title,skill,points] = s.slice(0,nl).split('|').map(x=>x.trim());
  const [body,key=''] = s.slice(nl+1).split(/^### Key\s*$/m);
  if (!(+points>0)) problems.push(`Q${i+1}: missing points`); if (!Object.hasOwn(skills,skill)) problems.push(`Q${i+1}: skill "${skill}" is not in skills.json`);
  if (!key.trim()) problems.push(`Q${i+1}: missing key`);
  return {part:partOf[i],n:i+1,title,skill,points:+points,body,key};
});
const total = questions.reduce((a,q)=>a+q.points,0);
for (const k of ['title','short','course','term','topic','label','minutes','calculator','notes','instructions','points']) if (!meta[k]) problems.push(`Missing "${k}" at the top of the file`);
// The code changes with any edit, so an approval only covers the exact questions that were checked.
const code = createHash('sha256').update(JSON.stringify([rest.trim(), meta.title, meta.minutes, meta.calculator, meta.notes, meta.instructions])).digest('hex').slice(0,6);
if (cmd==='final' && !new RegExp(`^\\d{4}-\\d{2}-\\d{2} ${code}$`).test(meta.approved||'')) problems.push(meta.approved ? 'The questions changed after they were approved. Send a new question check' : `Not approved yet. Once you have read this exact question check and approve it, add this line at the top of the file: approved: YYYY-MM-DD ${code}`);
if (+meta.points !== total) problems.push(`Points add to ${total}, file says ${meta.points}`);

// --- small expression parser for graph lines
function fn(expr){ let i=0; const s=expr.replace(/\s/g,'');
  const eat=c=>s[i]===c&&(i++,true);
  const add=()=>{let a=mul();for(;;){if(eat('+')){const l=a,r=mul();a=x=>l(x)+r(x)}else if(eat('-')){const l=a,r=mul();a=x=>l(x)-r(x)}else return a}};
  const mul=()=>{let a=neg();for(;;){if(eat('*')){const l=a,r=neg();a=x=>l(x)*r(x)}else if(eat('/')){const l=a,r=neg();a=x=>l(x)/r(x)}else return a}};
  const neg=()=>{if(eat('-')){const a=neg();return x=>-a(x)}return pow()};
  const pow=()=>{const a=atom();if(eat('^')){const b=neg();return x=>a(x)**b(x)}return a};
  const atom=()=>{if(eat('(')){const a=add();if(!eat(')'))throw Error('missing )');return a}
    const m=s.slice(i).match(/^(\d*\.?\d+|sqrt|abs|x)/);if(!m)throw Error(`bad expression "${expr}"`);i+=m[0].length;
    if(m[0]==='x')return x=>x; if(m[0]==='sqrt'||m[0]==='abs'){const a=atom();return x=>Math[m[0]](a(x))} return ()=>+m[0]};
  const f=add(); if(i<s.length)throw Error(`bad expression "${expr}"`); return f }


let clip=0;
function graph(spec,solved,mode){
  let X=[-6,6,1],Y=[-6,6,1],w=230,labels=true,title='',over=''; const items=[];
  for(const l of spec.trim().split('\n')){ const [k,...r]=l.trim().split(/\s+/);
    if(k==='x:')X=r.map(Number); else if(k==='y:')Y=r.map(Number); else if(k==='width:')w=+r[0]; else if(k==='labels:')labels=r[0]!=='off'; else if(k==='title:')title=r.join(' ');
    else if(k==='given'||k==='key'){ if(k==='given'||solved) items.push(r) } else throw Error('unknown graph line: '+l) }
  if(mode==='review'&&!items.length) return '<p class="note">[blank grid]</p>';
  if(mode==='review') w=Math.min(w,125); if(mode==='key') w=Math.min(w,190);
  const [x0,x1,xs]=X,[y0,y1,ys]=Y, pad=.5, W=x1-x0+2*pad*xs, H=y1-y0+2*pad*ys, h=w*Math.min(1.5,(H/ys)/(W/xs));
  const px=x=>(x-x0+pad*xs)/W*w, py=y=>(y1+pad*ys-y)/H*h, f=v=>v.toFixed(2), id='c'+clip++; let g='',marks='';
  const L=(a,b,c,d,cl)=>`<line x1="${f(a)}" y1="${f(b)}" x2="${f(c)}" y2="${f(d)}" class="${cl}"/>`;
  for(let x=x0;x<=x1+1e-9;x+=xs)g+=L(px(x),0,px(x),h,'g'); for(let y=y0;y<=y1+1e-9;y+=ys)g+=L(0,py(y),w,py(y),'g');
  g+=L(0,py(0),w,py(0),'ax')+L(px(0),0,px(0),h,'ax');
  for(let x=x0;x<=x1+1e-9;x+=xs)g+=L(px(x),py(0)-2,px(x),py(0)+2,'ax'); for(let y=y0;y<=y1+1e-9;y+=ys)g+=L(px(0)-2,py(y),px(0)+2,py(y),'ax');
  g+=`<path class="arrow" d="M${f(w+5)} ${f(py(0))}l-6 -2.6v5.2zM${f(px(0))} -5l-2.6 6h5.2z"/>`;
  const T=(x,y,t,a='middle',i='')=>`<text x="${f(x)}" y="${f(y)}" text-anchor="${a}" ${i?'font-style="italic" font-size="11"':'font-size="8.5"'}>${String(t).replaceAll('-','\u2212')}</text>`;
  let txt=''; if(labels){ const sx=(x1-x0)/xs>9?2:1, sy=(y1-y0)/ys>11?2:1;
    for(let i=Math.ceil(x0/xs);i<=x1/xs;i++)if(i&&i%sx===0)txt+=T(px(i*xs),py(0)+11,+(i*xs).toFixed(4));
    for(let i=Math.ceil(y0/ys);i<=y1/ys;i++)if(i&&i%sy===0)txt+=T(px(0)-4,py(i*ys)+3,+(i*ys).toFixed(4),'end');
    txt+=T(w+11,py(0)+3,'x','start',1)+T(px(0),-9,'y','middle',1) }
  for(const r of items){ const k=r[0];
    if(k==='dot'||k==='open'){marks+=`<circle cx="${f(px(+r[1]))}" cy="${f(py(+r[2]))}" r="2.8" class="${k}"/>`;if(r[3]==='label')txt+=T(px(+r[1])+5,py(+r[2])+4,`(${r[1]}, ${r[2]})`,'start')}
    else if(k==='vline')g+=L(px(+r[1]),0,px(+r[1]),h,'as');
    else if(k==='curve'||k==='line'){ const a=r.indexOf('from'),b=r.indexOf('to'),F=fn(r.slice(1,a<0?undefined:a).join(''));
      const lo=a<0?x0-pad*xs:+r[a+1], hi=b<0?x1+pad*xs:+r[b+1]; let d='',on=false;
      for(let i=0;i<=600;i++){const x=lo+(hi-lo)*i/600,y=F(x),ok=isFinite(y)&&Math.abs(y)<20*H;if(ok)d+=(on?'L':'M')+f(px(x))+' '+f(py(y));on=ok}
      over+=`<path d="${d}" class="${k==='line'?'as':'cv'}" clip-path="url(#${id})"/>` }
    else throw Error('unknown graph item: '+k) }
  const m=labels?20:6, note=xs!==1||ys!==1?`<p class="note">Each square: ${xs} across, ${ys} up.</p>`:'';
  return (title?`<b class="gt">${esc(title)}</b>`:'')+`<svg class="graph" width="${w+2*m}" height="${f(h+(labels?26:12))}" viewBox="${-m} ${labels?-20:-6} ${w+2*m} ${f(h+(labels?26:12))}"><clipPath id="${id}"><rect width="${w}" height="${f(h)}"/></clipPath>${g}${txt}${over}${marks}</svg>${note}` }

// --- question text: $math$, (a) parts, tables, bullets, ____ blanks, graph blocks, [work N], [cols N], [side]
function md(text,mode,solved,label){
  const keep=[], hold=h=>`\u0001${keep.push(h)-1}\u0002`, bad=m=>{problems.push(`${label}: ${m}`);return ''};
  const tex=(s,d)=>{try{return hold(katex.renderToString(s.trim(),{displayMode:d,throwOnError:true,strict:'ignore'}))}catch(e){return bad(e.message)}};
  const G=s=>{try{return hold(graph(s,solved,mode))}catch(e){return bad(e.message)}};
  text=text.replace(/^\[graph-analysis(?: (-?[\d. -]+))?\]$/gm,(_,win)=>{const w=(win||'-6 6 -6 6').split(' ');return mode==='review'?'Standard graph analysis: parent function, transformations, 3-point table, graph, horizontal asymptote, $y$-intercept, domain, range.':
     `[side]\n- Parent function: ____\n- Transformations: ______\n  __________\n- Make a table with at least 3 points:\n[work 5]\n- Horizontal asymptote: ____\n- $y$-intercept: ____\n- Domain: _____\n- Range: _____\n[|]\n\`\`\`graph\nx: ${w[0]} ${w[1]} 1\ny: ${w[2]} ${w[3]} 1\n\`\`\`\nDraw the asymptote as a dashed line.\n[/side]`})
    .replace(/^```graph\n([\s\S]*?)^```$/gm,(_,s)=>`\n${G(s)}\n`)
    .replace(/\\\$/g,()=>hold('$')).replace(/\$\$([\s\S]+?)\$\$/g,(_,s)=>`\n${tex(s,true)}\n`).replace(/\$([^$\n]+(?:\n[^$\n]+)?)\$/g,(_,s)=>tex(s,false));
  const loose=text.replace(/\u0001\d+\u0002/g,'').match(/\S*(\^|\\[a-z]+|sqrt\(|\b[a-zA-Z]\([a-z0-9+-]+\)|>=|<=|\b[a-z] ?= ?-?\d|\$)\S*/); if(loose)bad(`math typed as plain text: "${loose[0]}"`);
  const inl=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/\*(.+?)\*/g,'<i>$1</i>').replace(/_{3,}/g,u=>`<span class="blank" style="width:${u.length*14}pt"></span>`);
  const lines=text.split('\n'); let i=0;
  function blocks(stop){ let o='',part=false; const close=()=>{if(part){o+='</div></div>';part=false}};
    for(;i<lines.length;){ const l=lines[i].trim(); let m;
      if(stop&&stop.test(l))break; i++;
      if(!l)continue;
      if(m=l.match(/^\[work (\d+)\]$/)){ if(mode==='student')o+=`<div class="work" style="height:${m[1]*16}pt"></div>`; continue }
      if(l==='[page]'){ close(); if(mode==='student')o+='<div class="pb"></div>'; continue }
      if(m=l.match(/^\[cols (\d)\]$/)){ close(); o+=`<div class="cols" style="grid-template-columns:repeat(${m[1]},1fr)">${blocks(/^\[\/cols\]$/)}</div>`; i++; continue }
      if(l==='[side]'){ close(); o+=`<div class="side"><div>${blocks(/^\[\|\]$/)}</div>`; i++; o+=`<div>${blocks(/^\[\/side\]$/)}</div></div>`; i++; continue }
      if(m=l.match(/^\(([a-z])\) (.*)$/)){ close(); o+=`<div class="part"><span>(${m[1]})</span><div>`; part=true; let t=m[2]; while(i<lines.length&&/^[^\s[(|\u0001-]/.test(lines[i]))t+=' '+lines[i++].trim(); o+=`<p>${inl(t)}</p>`; continue }
      if(l[0]==='|'){ const rows=[l]; while(lines[i]?.trim()[0]==='|')rows.push(lines[i++].trim());
        const cells=rows.filter(r=>!/^\|[\s|:-]*---[\s|:-]*$/.test(r)).map(r=>r.replace(/^\||\|$/g,'').split('|').map(c=>c.trim())); const fill=cells.some(r=>!r[1]);
        o+=`<table class="${fill?'fill':''}">${cells.map(r=>`<tr>${r.map(c=>`<td>${inl(c)}</td>`).join('')}</tr>`).join('')}</table>`; continue }
      if(/^- /.test(l)){ let t=inl(l.slice(2)); while(/^ {2}\S/.test(lines[i]||''))t+='<br>'+inl(lines[i++].trim()); o+=`<p class="li">${t}</p>`; continue }
      if(/^\u0001\d+\u0002$/.test(l)){ o+=`<div>${l}</div>`; continue }
      let t=l; while(i<lines.length&&/^[^\s[(|\u0001-]/.test(lines[i]))t+=' '+lines[i++].trim(); o+=`<p>${inl(t)}</p>` }
    close(); return o }
  return blocks().replace(/\u0001(\d+)\u0002/g,(_,k)=>keep[k]) }

const q=s=>JSON.stringify(s||'');
const css=mode=>`@page{size:Letter;margin:.82in .75in .7in;@top-left{content:${q(meta.course+' \u2022 '+meta.topic)};font:9.5pt KaTeX_Main;border-bottom:.6pt solid #000;vertical-align:bottom;padding-bottom:4pt;margin-bottom:16pt}@top-right{content:${q(meta.label)};font:9.5pt KaTeX_Main;border-bottom:.6pt solid #000;vertical-align:bottom;padding-bottom:4pt;margin-bottom:16pt}@top-center{content:"";border-bottom:.6pt solid #000;margin-bottom:16pt}@bottom-center{content:"Page " counter(page);font:9.5pt KaTeX_Main}}
*{box-sizing:border-box}body{font:10.5pt/1.3 KaTeX_Main,serif;margin:0;color:#000}.katex{font-size:1.04em}.katex-display{margin:7pt 0}
h1{font-size:15pt;margin:0 0 9pt}.who{display:flex;gap:26pt;font-weight:700;margin:0 0 9pt}.who span{display:flex;gap:5pt;align-items:end}.who span:first-child{flex:1.6}.who span:nth-child(2){flex:1}.who i{border-bottom:.6pt solid #000;flex:1;min-width:30pt}
.box{border:.7pt solid #000;padding:3pt 4pt;margin-bottom:8pt;font-size:9.8pt}.box b{margin-left:14pt}.box b:first-child,.box b.t{margin-left:0}h2{font-size:12pt;margin:4pt 0 12pt;break-after:avoid}
.gt{display:block;text-align:center}.q{display:grid;grid-template-columns:20pt 1fr;align-items:baseline;margin-bottom:14pt}.q>b{text-align:right;padding-right:3.5pt;white-space:nowrap}.pts{float:right;font-style:italic;margin-left:12pt}
p{margin:0 0 5pt}.li{padding-left:11pt;position:relative;margin-bottom:9pt;line-height:1.75}.li:before{content:"\u2022";position:absolute;left:0}.part{display:grid;grid-template-columns:18pt 1fr;align-items:baseline;margin:0 0 6pt 4pt;break-inside:avoid}.part>div{min-width:0}
.cols{display:grid;column-gap:16pt}.side{display:grid;grid-template-columns:1fr 285pt;column-gap:14pt;align-items:start;break-inside:avoid}.side>div:last-child{text-align:center}
.blank{display:inline-block;border-bottom:.7pt solid #000;height:.9em;max-width:100%}
table{border-collapse:collapse;margin:4pt auto 6pt;break-inside:avoid}td{padding:1.5pt 5pt;text-align:center}tr:first-child td{border-top:.7pt solid;border-bottom:.7pt solid}td:first-child{border-right:.7pt solid}table.fill{width:100%}table.fill td{border:.7pt solid;text-align:left;height:24pt}
.pb{break-after:page}.work,svg{break-inside:avoid}.graph{display:inline-block;vertical-align:top}.note{font-size:9pt;text-align:center;margin:2pt}
.g{stroke:#cfcfcf;stroke-width:.6}.ax{stroke:#000;stroke-width:.8}.arrow{fill:#000}.cv{fill:none;stroke:#0a0aa5;stroke-width:1.4}.as{fill:none;stroke:#b00;stroke-width:1.1;stroke-dasharray:4 3}.dot{fill:#000}.open{fill:#fff;stroke:#000;stroke-width:1.2}
svg text{font-family:KaTeX_Main;paint-order:stroke;stroke:#fff;stroke-width:2.5px}
.q{break-inside:avoid}.review .q,.key .q{margin-bottom:9pt}.review .li,.key .li{margin-bottom:3pt;line-height:1.35}.review .part,.key .part{margin-bottom:2pt}`;
function doc(mode){
  const box=`<div class="box"><b>Time:</b> ${meta.minutes} minutes <b>Calculator:</b> ${esc(meta.calculator)} <b>Notes:</b> ${esc(meta.notes)}<br>${esc(meta.instructions).replace(/\*\*(.+?)\*\*/g,'<b class="t">$1</b>')}</div>`;
  const top={student:`<p class="who"><span>Name: <i></i></span><span>Date: <i></i></span><span>Score: <i></i> <em style="font-weight:400;font-style:normal">/ ${total}</em></span></p>${box}`,
    key:`<div class="box"><b>Answer key.</b> ${total} points.</div>`,
    review:`<div class="box"><b>Question check, draft ${meta.draft||1} (${code}).</b> ${questions.length} questions, ${total} points, ${meta.minutes} minutes. Reply with changes by number, or "approved".</div>`}[mode];
  const qs=questions.map(Q=>`${Q.part?`<h2>${esc(Q.part)}</h2>`:''}<section class="q"><b>${Q.n}.</b><div><span class="pts">(${mode==='review'?esc(skills[Q.skill]||'')+', ':''}${Q.points} pts)</span>${md(mode==='key'?Q.key:Q.body,mode,mode==='key',`Q${Q.n}`)}</div></section>`).join('\n');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(meta.title)}</title><link rel="stylesheet" href="${pathToFileURL(require.resolve('katex/dist/katex.min.css'))}"><style>${css(mode)}</style><body class="${mode}"><h1>${esc(meta.title)}</h1>${top}${qs}</body></html>` }

const docs=['review','student','key'].map(m=>[m,doc(m)]);   // all three are always checked, even when only one is written
const stop=()=>{if(problems.length){console.error('Not built. Fix these first:\n- '+[...new Set(problems)].join('\n- '));process.exit(1)}}; stop();
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'test-')); const br=await chromium.launch();
const pdfs=await Promise.all(docs.map(async([m,h])=>{const f=`${tmp}/${m}.html`;fs.writeFileSync(f,h);const p=await br.newPage({viewport:{width:672,height:900}});await p.goto(pathToFileURL(f).href);await p.evaluate(()=>document.fonts.ready);
  // Anything wider than the printed page would be cut off, so refuse to build it.
  for(const w of await p.evaluate(()=>[...document.querySelectorAll('.q')].flatMap((q,i)=>[...q.querySelectorAll('.katex-html,svg,table')].some(e=>e.getBoundingClientRect().right>673)?[i+1]:[])))problems.push(`Q${w} (${m}): too wide for the page`);
  return [m,await p.pdf({preferCSSPageSize:true})]}));
await br.close(); fs.rmSync(tmp,{recursive:true}); stop(); const files={check:{review:'question-check.pdf'},final:{student:'practice-test.pdf',key:'answer-key.pdf'}}[cmd];
for(const [m,b] of pdfs)if(files[m])fs.writeFileSync(path.join(out,files[m]),b);
console.log(`Made ${Object.values(files).join(' and ')} in ${((Date.now()-t0)/1000).toFixed(1)} s`);
