import{e as k}from"./c-EVDEL7GT.js";import{f as P,g as S}from"./c-NWSIKJAL.js";import"./c-44U2DMG3.js";import"./c-YCXGMXXQ.js";import"./c-VUA4EZU7.js";import{b as v,g as $}from"./c-6XURG675.js";import"./c-ECTNJBJR.js";import{b as x,c as g}from"./c-QD5B4VOS.js";import"./c-E6MVXD5Z.js";import{d as b}from"./c-3GQVXZCA.js";import"./c-U5KH5FX3.js";import"./c-OJYAL5QE.js";import{E as f,ba as h}from"./c-NYATA2P3.js";import{g as w}from"./c-FAI3DIVF.js";import"./c-2EPOYKF4.js";import"./c-QGV3KWZC.js";import{f as m,g as u}from"./c-TWLJCHKO.js";import"./c-N55DVXJL.js";import{b as d}from"./c-CF3W3H64.js";import"./c-VX6UUNQJ.js";import"./c-VYJREQA7.js";import"./c-427Z5ASM.js";var l=6,M=3;function z(){let t=k(),n=t.filter(e=>!e.ref.startsWith("srs:")).slice(0,1),i=t.filter(e=>e.ref.startsWith("srs:")).slice(0,3),c=S(2),s=[...i,...n,...c];if(s.length<l)try{s.push(...w(l-s.length))}catch{}return u(s).slice(0,l)}function C(t){if(P().length<4)return t.innerHTML=`<a class="back-link" href="#parcours">\u2190 Parcours</a>
    <section class="card blanc-intro"><h1>\u26A1 S\xE9ance express</h1><p class="lead">Terminez une ou deux le\xE7ons d'abord : la s\xE9ance express r\xE9vise les mots que vous avez appris.</p>
    <a class="btn primary" href="#parcours">Aller au parcours</a></section>`,!0;let n=z(),i=new Map(Object.values(d.vocab||{}).map(s=>[s.zh,s])),c=Date.now();return document.body.classList.add("focus-mode"),$(t,{title:"\u26A1 S\xE9ance express \xB7 3 minutes",questions:n,xpPerAnswer:5,deadline:Date.now()+M*6e4,onAnswer:({index:s,correct:e})=>{let a=n[s]?.ref||"";if(a.startsWith("srs:gen:")){let r=i.get(a.slice(8));r&&b(r,e?"good":"again")}},onQuit:()=>{document.body.classList.remove("focus-mode"),location.hash="parcours"},onFinish:s=>{document.body.classList.remove("focus-mode");let e=s.filter(y=>y.correct).length,a=s.length,r=f({label:"S\xE9ance express",score:e,total:a,xpPer:5,key:"express"}),p=Math.round((Date.now()-c)/1e3),o=Math.round(e/Math.max(1,a)*100);t.innerHTML=`
      <section class="results ${o>=50?"ok":"ko"}">
        <div class="res-hero happy"><span class="res-mascot">${x(o>=50?"cheer":"idle",{size:110})}</span><span class="m-bubble res-bubble">${m(g(o>=50?"win":"good"))}</span></div>
        <h1>${o===100?"Sans faute, et en express ! \u26A1":"S\xE9ance express termin\xE9e"}</h1>
        <p class="lead">${e} / ${a} bonnes r\xE9ponses en ${Math.floor(p/60)} min ${String(p%60).padStart(2,"0")}</p>
        <div class="res-tiles">
          <div class="rt t-streak"><small>S\xE9rie</small><b>${h()} j</b><span>\u{1F525}</span></div>
          <div class="rt t-xp"${r.capped||!r.xpGained?"":` data-xp="${r.xpGained}"`}><small>${r.capped?"XP":"Gagn\xE9s"}</small><b>${r.capped?"d\xE9j\xE0 pris":`+${r.xpGained}`}</b><span>\u26A1</span></div>
        </div>
        ${v(s,{open:!1})}
        <div class="result-actions">
          <a class="btn primary big" href="#express" data-reload>Encore 3 minutes</a>
          <a class="btn ghost" href="#seance">S\xE9ance compl\xE8te (\u2248 10 min)</a>
        </div>
      </section>`}}),!0}export{C as renderExpress};
