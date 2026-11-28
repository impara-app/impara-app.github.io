import{b as D,g as N}from"./c-6XURG675.js";import"./c-ECTNJBJR.js";import"./c-QD5B4VOS.js";import"./c-E6MVXD5Z.js";import"./c-U5KH5FX3.js";import"./c-OJYAL5QE.js";import{E as H,M as w}from"./c-NYATA2P3.js";import{b as O}from"./c-2EPOYKF4.js";import"./c-QGV3KWZC.js";import{f as y,g as h,t as C,u as E,w as z,x as T}from"./c-TWLJCHKO.js";import{a as k,d as P,h as $}from"./c-N55DVXJL.js";import{b as v,d as j}from"./c-CF3W3H64.js";import{g as L}from"./c-VX6UUNQJ.js";import"./c-427Z5ASM.js";var M=()=>L.label==="Mandarin",S=()=>M()?"HSK":"CELI",q=60,m=[{key:"oral",name:"Compr\xE9hension orale",emoji:"\u{1F3A7}",min:8},{key:"lecture",name:"Compr\xE9hension \xE9crite",emoji:"\u{1F4D6}",min:8},{key:"ecrit",name:"Production \xE9crite",emoji:"\u270D\uFE0F",min:10}],f=10,F=s=>s.normalize("NFD").replace(/[̀-ͯ]/g,"");function G(s){let r=[],o=[];s.lessons.forEach(n=>{(n.sections||[]).flatMap(i=>i.examples||[]).flatMap(T).forEach(([i,a,l])=>{i&&l&&i.length<=(M()?26:90)&&r.push({t:i,py:a,fr:String(l).split(" \u2014 ")[0],ref:`${n.id}:ep`})}),(n.vocab||[]).map(z).forEach(([i,a,l])=>{i&&l&&o.push({t:i,py:a,fr:l,ref:`${n.id}:ep`})})});let e=n=>[...new Map(n.map(i=>[i.t,i])).values()];return{ex:h(e(r)),words:h(e(o))}}var R=(s,r)=>O(r,s,3),Q=(s,r)=>{let o=h([s,...r]);return{options:o,answer:o.indexOf(s)}};function g(s,r){let o=[...s.exam.map((e,n)=>({ref:`exam-${s.id}:${n}`,q:e})),...s.lessons.flatMap(e=>e.quiz.map((n,i)=>({ref:`${e.id}:${i}`,q:n})))];return h(o.filter(e=>r.includes(e.q.type)))}function U(s){let{ex:r,words:o}=G(s),e=new Set,n=(t,c)=>{let u=[];for(let b of t){if(u.length>=c)break;e.has(b.t)||(e.add(b.t),u.push(b))}return u},i=[...n(r,7).map(t=>({ref:t.ref,q:{type:"listen",say:t.t,q:"Que signifie la phrase entendue ?",...Q(t.fr,R(r,t)),reveal:t.py?`${t.t} (${t.py})`:t.t}})),...n(o,3).map(t=>({ref:t.ref,q:{type:"listen",write:!0,say:t.t,q:M()?"\xC9crivez le mot entendu (caract\xE8res ou pinyin)":"\xC9crivez le mot entendu",answer:M()?[t.t,t.py,F(t.py)].filter(Boolean):[t.t],reveal:`${t.t}${t.py?` ${t.py}`:""} \u2014 ${t.fr}`}}))],a=[...n(r,5).map(t=>({ref:t.ref,q:{type:"mcq",q:t.t,...Q(t.fr,R(r,t)),explain:t.py?`${t.py} \u2014 ${t.fr}`:""}})),...g(s,["mcq"]).slice(0,f-5)],l=g(s,["translate"]),p=g(s,["fill"]),d=[...l.slice(0,5),...p.slice(0,f-Math.min(5,l.length))];if(d.length<f){let t=new Set(a.map(c=>c.ref));d.push(...g(s,["mcq"]).filter(c=>!t.has(c.ref)).slice(0,f-d.length))}return[i,a,d].map(t=>h(t).slice(0,f))}function _(s){let r=k.map((o,e)=>({l:o,i:e})).filter(({i:o})=>w(o));return s.innerHTML=`
  <a class="back-link" href="#entrainement">\u2190 Entra\xEEnement</a>
  <section class="card blanc-intro">
    <p class="eyebrow">Conditions r\xE9elles</p>
    <h1>\u23F1\uFE0F \xC9preuve type ${S()}</h1>
    <p class="lead">Trois sections chronom\xE9tr\xE9es, comme le jour d'une certification. Choisissez le niveau :</p>
    <div class="ep-levels">${r.map(({l:o})=>{let e=v.epreuve?.[o.id];return`<a class="ep-level" href="#epreuve-${o.id}"><b>${y($(o))}</b><small>${e?`Meilleure note ${e.best}/100`:"Pas encore tent\xE9e"}</small></a>`}).join("")}</div>
  </section>`,!0}function ee(s,r){let o=P(r),e=k.indexOf(o);if(!o||!w(e))return!1;let n=v.epreuve?.[r],i=m.reduce((a,l)=>a+l.min,0);return s.innerHTML=`
  <a class="back-link" href="#epreuve">\u2190 \xC9preuves</a>
  <section class="card blanc-intro">
    <p class="eyebrow">Conditions r\xE9elles \xB7 inspir\xE9e du ${S()}</p>
    <h1>\u23F1\uFE0F \xC9preuve ${y($(o))}</h1>
    <p class="lead">${m.length*f} questions en ${i} minutes, sans correction pendant l'\xE9preuve.</p>
    <ol class="ep-plan">${m.map(a=>`<li><span>${a.emoji}</span><b>${a.name}</b><small>${f} questions \xB7 ${a.min} min</small></li>`).join("")}</ol>
    <ul class="defi-rules">
      <li>\u{1F507} Aucune correction avant la fin : comme \xE0 l'examen</li>
      <li>\u23F1\uFE0F Chaque section a son chrono ; \xE0 z\xE9ro, les questions restantes comptent comme fausses</li>
      <li>\u{1F3AF} Note sur 100 ; ${q}/100 pour r\xE9ussir</li>
      <li>\u{1F3A7} Mettez des \xE9couteurs : la premi\xE8re section est \xE0 l'oral</li>
      <li>\u{1F9EA} Rien n'est valid\xE9 ni ajout\xE9 au cahier d'erreurs</li>
    </ul>
    ${n?`<p class="muted small">Meilleure note : <b>${n.best}/100</b> \xB7 derni\xE8re : ${n.last}/100</p>`:""}
    <button class="btn primary big" data-go>Commencer l'\xE9preuve</button>
  </section>`,s.querySelector("[data-go]").onclick=()=>{let a=U(o);x(s,o,a,0,[])},!0}function x(s,r,o,e,n){let i=m[e];document.body.classList.add("focus-mode"),N(s,{title:`${i.emoji} ${i.name} \xB7 ${$(r)}`,questions:o[e],silent:!0,deadline:Date.now()+i.min*6e4,countText:(a,l)=>`${e+1}/${m.length} \xB7 ${a+1}/${l}`,onQuit:()=>{document.body.classList.remove("focus-mode"),location.hash=`epreuve-${r.id}`},onFinish:a=>{let l=[...n,a];if(e+1<m.length)return X(s,r,o,e+1,l);document.body.classList.remove("focus-mode"),B(s,r,l)}})}function X(s,r,o,e,n){let i=m[e],l=n[n.length-1].some(p=>p.timeout);s.innerHTML=`
  <section class="card blanc-intro ep-pause">
    <p class="eyebrow">Section ${e}/${m.length} termin\xE9e${l?" \xB7 temps \xE9coul\xE9":""}</p>
    <h1>${i.emoji} Section suivante : ${i.name}</h1>
    <p class="lead">${f} questions \xB7 ${i.min} minutes</p>
    <p class="muted small">Les r\xE9sultats seront affich\xE9s \xE0 la fin de l'\xE9preuve. Respirez un coup !</p>
    <button class="btn primary big" data-go>Commencer la section</button>
  </section>`,s.querySelector("[data-go]").onclick=()=>x(s,r,o,e,n)}function B(s,r,o){let e=o.map(c=>Math.round(c.filter(u=>u.correct).length/Math.max(1,c.length)*100)),n=Math.round(e.reduce((c,u)=>c+u,0)/e.length),i=n>=q,a=o.flat(),l=a.filter(c=>c.correct).length,p=v.epreuve?.[r.id];j(c=>{let u=p?.bestSec||[0,0,0];c.epreuve={...c.epreuve||{},[r.id]:{best:Math.max(p?.best||0,n),last:n,date:Date.now(),sec:e,bestSec:u.map((b,A)=>Math.max(b,e[A]||0))}}});let d=H({label:`\xC9preuve ${S()} ${$(r)}`,score:l,total:a.length,xpPer:3,key:`epreuve-${r.id}`}),t=m[e.indexOf(Math.min(...e))];s.innerHTML=`
  <section class="results ${i?"ok":"ko"}">
    <p class="eyebrow">\xC9preuve type ${S()} \xB7 ${y($(r))}</p>
    ${E(n,150,12)}
    <h1>${n===100?"Note parfaite ! \u{1F3C6}":i?"\xC9preuve r\xE9ussie \u{1F389}":"Pas encore, mais vous y \xEAtes presque"}</h1>
    <p class="lead ${p&&n>p.best?"fx-record":""}"><b>${n}/100</b>${p&&n>p.best?" \xB7 nouveau record !":""}</p>
    <div class="ep-scores">${m.map((c,u)=>`<div class="ep-score ${e[u]>=q?"ok":"ko"}"><span>${c.emoji}</span><b>${e[u]}</b><small>${c.name}</small></div>`).join("")}</div>
    ${!i||e.some(c=>c<q)?`<p class="muted">Point \xE0 travailler : <b>${t.name.toLowerCase()}</b>.</p>`:""}
    <div class="result-chips">${d.capped?`<span class="chip muted-chip">\u23F3 XP d\xE9j\xE0 gagn\xE9s aujourd'hui</span>`:`<span class="chip" data-xp="${d.xpGained}">\u26A1 +${d.xpGained} XP</span>`}</div>
    ${D(a,{open:!1})}
    <div class="result-actions">
      <a class="btn primary big" href="#epreuve-${r.id}" data-reload>Refaire une \xE9preuve</a>
      <a class="btn ghost" href="#entrainement">Retour \xE0 l'entra\xEEnement</a>
    </div>
  </section>`,i&&C()}export{q as PASS,U as buildSections,ee as renderEpreuve,_ as renderEpreuveHub};
