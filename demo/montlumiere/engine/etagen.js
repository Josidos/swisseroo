const U=document.documentElement.lang.slice(0,2),s={de:["Etagen und Räume","Wohnung","Musterwohnung 11B","Rundgang durch 11B starten","Schliessen","Nur die Wohnung 11B ist begehbar.","Blickrichtung","Anfragen","Details"],fr:["Étages et pièces","Appartement","Appartement témoin 11B","Visiter le 11B","Fermer","Seul l’appartement 11B se visite.","Direction du regard","Nous contacter","Détails"],it:["Piani e stanze","Appartamento","Appartamento campione 11B","Visita l’11B","Chiudi","Solo l’appartamento 11B è visitabile.","Direzione dello sguardo","Contatti","Dettagli"],en:["Floors and rooms","Apartment","Show apartment 11B","Start the 11B tour","Close","Only apartment 11B is open for a walkthrough.","Viewing direction","Enquire","Details"]}[U]||[];export const musterText=()=>(s[8]||"11B").toUpperCase();export function etagen({S:a,st:o,M:X,ui:Y,scegli:G,giroAcceso:j,entra:_,reale:$}){var P,q,O,D;const w=a.rettangoli.lista.map(a._nodoRett),g=w.find(t=>t.etichetta==="11B");if(!g)throw Error("Montlumière: 11B fehlt");const B=document.createElement("style");B.textContent=`
  #mt-auf,#mt-plan button,#mt-plan select{min-height:44px;min-width:44px;font:600 16px/1.25 Familjen,system-ui,sans-serif;padding:8px 15px;border:1px solid #d8c8b7;border-radius:22px;color:#31241c;background:#fffaf2;cursor:pointer}
  #mt-auf{position:fixed;left:max(16px,env(safe-area-inset-left));top:clamp(90px,17svh,160px);z-index:2147480990;background:#171411e8;color:white;box-shadow:0 2px 12px #0004}
  #mt-plan{position:fixed;inset:0;box-sizing:border-box;margin:auto;width:min(660px,94vw);max-height:94dvh;padding:20px;background:#181513;color:#fff9f2;border:1px solid #7e6957;border-radius:20px;font:500 16px/1.38 Familjen,system-ui,sans-serif;text-align:left;overflow:auto;pointer-events:auto;touch-action:pan-y pinch-zoom;overscroll-behavior:contain}
  #mt-plan:not([open]){display:none}
  #mt-plan::backdrop{background:#080604bf}
  #mt-plan :focus-visible,#mt-auf:focus-visible{outline:3px solid #ffb26a;outline-offset:2px}
  #mt-plan .mt-reihe{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  #mt-plan #mt-titel{font:600 23px/1.1 Familjen,system-ui,sans-serif;margin:0 auto 0 0}
  #mt-plan h3{font:600 20px/1.18 Familjen,system-ui,sans-serif;margin:16px 0 6px}
  #mt-plan #mt-zu{font-size:23px;padding:5px;border-radius:50%}
  @media(max-width:599px),(max-width:960px) and (max-height:520px){#mt-plan #mt-zu{text-align:center}}
  #mt-plan select{max-width:100%;color-scheme:light;border-radius:10px}
  #mt-plan p{margin:8px 0 12px}
  #mt-plan #mt-daten{color:#ffdbac}
  #mt-plan .mt-blick{position:relative;overflow:hidden;width:100%;height:clamp(134px,32dvh,300px);border-radius:10px;margin-top:10px;background:#31241c}
  #mt-plan img{display:block;position:absolute;top:50%;max-width:none;height:auto;transform:translateY(-50%)}
  #mt-plan input{box-sizing:border-box;display:block;width:100%;margin:2px 0;height:44px;accent-color:#efc494;touch-action:pan-y}
  #mt-plan button[aria-pressed=false],#mt-plan #mt-kontakt{background:#27221f;color:#fff}
  #mt-plan button[aria-pressed=true]{background:#f2cea3;color:#261b12}
  #mt-plan button:disabled{opacity:.55;cursor:wait}
  #mt-plan [hidden]{display:none}
  .sw .sw-z{min-height:44px;display:inline-flex;align-items:center}
  body.burj .ofs-x,body.burj .sw-u nav a{min-height:44px;min-width:44px}
  body.burj .sw-u nav a{display:grid;place-items:center;padding:0}
  @media(max-width:760px){.sw .sw-z{display:none}}
  @media(orientation:landscape) and (max-height:520px){#mt-auf{left:max(76px,calc(env(safe-area-inset-left) + 72px));top:max(74px,calc(env(safe-area-inset-top) + 64px))}}
  @media(prefers-reduced-motion:reduce){.rotate i{animation:none}}
  @media(orientation:portrait){#mt-auf{left:50%;transform:translateX(-50%);top:max(13px,env(safe-area-inset-top));white-space:nowrap;z-index:2147482600}}
  @media(max-width:520px),(max-height:430px){#mt-plan{padding:14px}#mt-plan button,#mt-plan select{font-size:15px;padding:7px 10px}#mt-plan .mt-reihe{gap:6px}#mt-plan #mt-titel{font-size:20px}}
  `,B.textContent+=`
    body.burj button.ofs-x,body.burj .ofs-x{min-width:44px!important;min-height:44px!important}
    body.burj .sw-u nav,body.burj .sw-u .sw-z,body.burj .sw-u .sw-v{color:#fff;background:#181512e8;border-radius:24px;padding-inline:10px}
    body.burj .sw-u .sw-v{padding-block:4px}
    body.burj .sw-u nav a{opacity:1}
    body.burj .sw-m .sw-x{min-width:44px;min-height:44px}
    #mt-plan{font:400 16px/1.3 Familjen,system-ui,sans-serif;text-align:left}
    #mt-plan .mt-sprachen,.rotate nav{display:flex;align-items:center;gap:2px}
    #mt-plan .mt-sprachen a,.rotate nav a{display:grid;place-items:center;min-width:44px;min-height:44px;color:#fff9ef;text-decoration:none;font-size:15px}
    #mt-plan .mt-sprachen a[aria-current],.rotate nav a[aria-current]{color:#ffdda5;text-decoration:underline;text-underline-offset:5px}
    #mt-plan .mt-reihe:nth-child(2){margin-top:8px}
    #mt-plan select{flex:1;min-width:0}
    #mt-plan .mt-blick [role=status]{display:grid;position:absolute;inset:0;place-items:center}
    #mt-plan #mt-film:disabled{opacity:1;background:#433d38;color:white}
    #mt-plan #mt-kontakt{background:#fff4e3;color:#211d19}
    #mt-plan button{cursor:pointer}
    @media(max-width:520px){
      #mt-plan .mt-sprachen{order:3;width:100%;justify-content:center}
      #mt-plan #mt-titel{font-size:22px}
      #mt-plan .mt-reihe:first-child{gap:0}
      #mt-plan .mt-reihe:nth-child(2){margin-top:0}
      #mt-plan .mt-reihe:nth-child(2) label{font-size:14px}
      #mt-plan select{font-size:16px}
      #mt-plan .mt-blick{height:clamp(102px,31dvh,280px)}
      #mt-plan p{margin:6px 0}
      #mt-plan h3{margin:10px 0 6px}
      #mt-plan #mt-kontakt{flex:1}
    }
    @media(max-width:374px) and (orientation:portrait){
      #mt-plan{padding:10px 12px;font-size:14px;max-height:98dvh}
      #mt-plan .mt-blick{height:clamp(85px,21dvh,152px)}
      #mt-plan #mt-raeume button{padding-inline:7px;font-size:14px}
    }
    @media(min-width:640px) and (max-height:565px){
      #mt-plan[open]{width:min(1040px,96vw);max-height:96dvh;display:grid;align-content:center;align-items:center;gap:5px 18px;
        padding:12px 18px;grid-template-columns:minmax(290px,1fr) minmax(0,1.12fr);grid-template-areas:
        "kopf kopf" "wahl bild" "daten bild" "info bild" "titel bild" "raum bild" "knopf regler"}
      #mt-plan .mt-reihe:first-child{grid-area:kopf}
      #mt-plan .mt-reihe:nth-child(2){grid-area:wahl;margin:0}
      #mt-plan #mt-daten{grid-area:daten}
      #mt-plan #mt-info{grid-area:info}
      #mt-plan p{margin:0;font-size:15px;line-height:1.16}
      #mt-plan h3{grid-area:titel;margin:4px 0 0;font-size:17px}
      #mt-plan #mt-raeume{grid-area:raum}
      #mt-plan .mt-reihe:last-child{grid-area:knopf}
      #mt-plan .mt-reihe{gap:4px}
      #mt-plan button,#mt-plan select{padding:5px 8px;font-size:15px}
      #mt-plan .mt-blick{grid-area:bild;height:clamp(135px,calc(90dvh - 131px),275px);margin:0}
      #mt-plan input{grid-area:regler;margin:0}
      #mt-plan .mt-reihe:last-child button{flex:auto}
    }
    @media(orientation:portrait) and (pointer:coarse),(orientation:portrait) and (max-width:599px){
      body.burj .sw-u{display:none}
      body.burj .rotate{background:#161410 center/cover no-repeat;
        background-image:linear-gradient(#0b0a09a8,transparent 29%,transparent 44%,#070605b5 61%,#070605f5 95%),url(assets/reale/torre-golf-b/2k/1.jpg)}
      body.burj .rotate>div{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding:16px 12px max(18px,env(safe-area-inset-bottom))}
      body.burj .rotate i{display:none}
      body.burj .rotate nav{position:absolute;top:max(12px,env(safe-area-inset-top));margin:0;padding:0 6px;border-radius:26px;background:#171411eb}
      body.burj .rotate .mt-marke{position:absolute;top:14%;padding:5px 10px;background:#18120fbd;letter-spacing:2px;font:24px Didot,Georgia,serif}
      body.burj .rotate .mt-marke small{font:14px Familjen,system-ui,sans-serif;margin:3px 0 0;letter-spacing:0}
      body.burj .rotate small{color:#fff}
      body.burj .rotate a:not(nav a){box-sizing:border-box;min-height:44px;margin-top:14px!important}
      body.burj #mt-auf{top:auto;bottom:max(31dvh,162px);background:#fff4e3;color:#211d19;min-height:48px;font-size:17px;padding-inline:26px;max-width:96vw}
    }`,document.head.append(B);const x=document.createElement("button"),n=document.createElement("dialog");x.id="mt-auf",x.type="button",x.textContent=s[0],x.setAttribute("aria-haspopup","dialog"),n.id="mt-plan",n.className="sw",n.setAttribute("aria-labelledby","mt-titel"),n.innerHTML=`<div class="mt-reihe"><h2 id="mt-titel">Montlumière</h2><button id="mt-zu" type="button">×</button></div>
    <div class="mt-reihe"><label for="mt-liste"></label><select id="mt-liste"></select></div>
    <p id="mt-daten" aria-live="polite"></p><p id="mt-info"></p>
    <h3></h3><div class="mt-reihe" id="mt-raeume"></div>
    <div class="mt-blick"><span role="status"></span><img alt=""></div><input type="range" min="0" max="100" step="5">
    <div class="mt-reihe"><button type="button" id="mt-film"></button><button type="button" id="mt-kontakt"></button></div>`;const r=t=>n.querySelector(t),u=r("select"),f=r("#mt-film"),l=r("img"),p=r("input");r("label").textContent=s[1],r("h3").textContent=s[2],r("#mt-zu").setAttribute("aria-label",s[4]),r("#mt-zu").onclick=()=>n.close(),r("#mt-info").textContent=s[5],f.textContent=s[3],p.setAttribute("aria-label",s[6]),r("#mt-kontakt").textContent=s[7];let b=!1,N=0;r("#mt-kontakt").onclick=()=>{const t=document.querySelector(".sw-m");if(!t||!window.KONTAKTKARTE)return;N=n.scrollTop,b=!0,n.close(),window.KONTAKTKARTE.auf("cta");const e=new MutationObserver(()=>{t.classList.contains("auf")||(e.disconnect(),b&&setTimeout(()=>{b&&(b=!1,location.hash.startsWith("#mt-")&&!n.open&&(n.showModal(),n.scrollTop=N,r("#mt-kontakt").focus({preventScroll:!0})))},60))});e.observe(t,{attributes:!0,attributeFilter:["class"]})};for(const t of w)u.add(new Option(t.etichetta+((q=(P=a.nomiPiani)==null?void 0:P[t.etichetta])!=null&&q[0]?" · "+a.nomiPiani[t.etichetta][0]:""),t.etichetta));let W=0;const F=()=>{const t=w[u.selectedIndex];a.livelli[o.liv].id==="piani"&&(o.hover=o.ultimoHover=t,o.hBtn=null,X.accendi(o),Y.hover(o),W=performance.now()+360);const e=t===g?window.T("One of one"):window.T(t.esaurito?"Sold":"Available");r("#mt-daten").textContent=t.etichetta+" · "+a.aree[t.lato]*(t.n2?2:1)+" m² · "+e};let C=0,y;const T=(O=document.querySelector(".sw-u nav"))==null?void 0:O.cloneNode(!0);if(T){T.className="mt-sprachen",r("#mt-zu").before(T);const t=document.querySelector(".rotate>div");if(t){t.querySelector("nav")||t.prepend(T.cloneNode(!0));const e=document.createElement("div"),i=document.createElement("small");e.className="mt-marke",e.textContent="Montlumière",i.textContent=((D=document.querySelector(".sw-v"))==null?void 0:D.textContent)||"",e.append(i),t.prepend(e)}}const k=()=>{if(!n.open)return;y={n:w[u.selectedIndex],raum:C,blick:p.value};const t="#mt-"+encodeURIComponent(u.value)+"/"+C+(p.value==="50"?"":"/"+p.value);location.hash!==t&&history.replaceState(history.state,"",location.pathname+location.search+t);for(const e of document.querySelectorAll(".sw-u nav a,.rotate nav a,#mt-plan nav a"))e.hash=t};u.onchange=()=>{F(),k()};const d=r(".mt-blick"),v=()=>{if(!l.naturalWidth||!d.clientWidth)return;const t=a.stanze[C].id==="salotto",e=Math.max(d.clientWidth*(t?1.48:1.22),d.clientHeight*(t?1.3:1.01)*l.naturalWidth/l.naturalHeight);l.style.width=e+"px",l.style.left=-(e*(t?.84:1)-d.clientWidth)*p.value/100+"px"},A=r("[role=status]");p.oninput=()=>{v(),k()},n.addEventListener("touchmove",t=>t.stopPropagation(),{passive:!0});let m;d.addEventListener("pointerdown",t=>{var e;if(t.pointerType==="touch"){if(!t.isPrimary||p.disabled||((e=window.visualViewport)==null?void 0:e.scale)>1){m=null;return}m={id:t.pointerId,x:t.clientX,y:t.clientY,wert:+p.value},d.setPointerCapture(t.pointerId)}}),d.addEventListener("pointermove",t=>{if(t.pointerId!==(m==null?void 0:m.id))return;const e=t.clientX-m.x;Math.abs(e)<6||Math.abs(e)<Math.abs(t.clientY-m.y)||(p.value=m.wert-e*100/d.clientWidth,v())}),d.addEventListener("lostpointercapture",()=>{m&&k(),m=null}),l.onload=()=>{v(),l.style.visibility="visible",A.textContent="",p.disabled=!1},l.onerror=()=>{A.textContent=I[1]},new ResizeObserver(v).observe(d);const M=a.stanze.map((t,e)=>{const i=document.createElement("button");return i.type="button",i.textContent=window.T(t.breve),i.onclick=()=>{for(const h of M)h.setAttribute("aria-pressed",String(h===i));l.alt=s[2]+" · "+window.T(t.nome);const c=a.reale.cartella+a.reale.pano[t.id]+".jpg";(l.src!==c||!l.naturalWidth)&&(l.style.visibility="hidden",A.textContent=I[0],p.disabled=!0,l.src=c),C=e,p.value="50",v(),k()},r("#mt-raeume").append(i),i}),L=matchMedia("(orientation:portrait)"),I={de:["Raum wird geladen …","Raumbild nicht verfügbar"],fr:["Chargement de la pièce …","Vue de la pièce indisponible"],it:["Caricamento della stanza …","Immagine della stanza non disponibile"],en:["Loading room …","Room image unavailable"]}[U],R=()=>{var h,E,H,V;const t=a.stanze.findIndex(J=>J.id===a.livelli[o.liv].id);f.hidden=L.matches;const e=((H=(h=$())==null?void 0:h.panorama)==null?void 0:H.call(h,(E=a.stanze[t+1])==null?void 0:E.id))||"ok";f.disabled=e!=="ok"||j()||o.liv!==o.arrivato;const i=t<0?s[3]:window.T(((V=a.stanze[t+1])==null?void 0:V.nome)||"Step outside"),c=e==="ok"?i:I[e==="fehlt"?1:0];f.textContent!==c&&(f.textContent=c)};L.addEventListener("change",R);const z=(t,e,i=!1,c="50")=>{u.value=(t==null?void 0:t.etichetta)||g.etichetta,u.selectedIndex<0&&(u.value=g.etichetta),F();const h=a.stanze.findIndex(E=>E.id===a.livelli[o.liv].id);R(),n.open||(i||history.pushState({mtPlan:!0},"",location.href),n.showModal()),(M[e]||M[Math.max(0,h)]).click(),c!=="50"&&(p.value=c,v(),k()),n.scrollTop=0,u.focus({preventScroll:!0})},K=()=>{var i;b&&(b=!1,(i=window.KONTAKTKARTE)==null||i.zu());const t=location.hash.match(/^#mt-([^/]+)\/([0-2])(?:\/(\d{1,3}))?$/),e=t&&w.find(c=>encodeURIComponent(c.etichetta)===t[1]);e?z(e,+t[2],!0,t[3]||"50"):n.open&&n.close()};n.onclose=()=>{var t;b||n.open||!location.hash.startsWith("#mt-")||((t=history.state)!=null&&t.mtPlan?history.back():history.replaceState(history.state,"",location.pathname+location.search))},addEventListener("popstate",K),x.onclick=()=>{const t=a.stanze.some(e=>e.id===a.livelli[o.liv].id);y&&!t?z(y.n,y.raum,!1,y.blick):z(t?g:o.hover||o.ultimoHover)},f.onclick=()=>{if(j()||o.liv!==o.arrivato)return;const t=a.stanze.findIndex(e=>e.id===a.livelli[o.liv].id);n.close(),t<0?G(g,!0):_(a.livelli.findIndex(e=>{var i;return e.id===(((i=a.stanze[t+1])==null?void 0:i.id)||a.stanze[t].esci||"piani")}),null)};for(const t of[n,x])for(const e of["mousedown","mouseup","mousemove","keydown"])t.addEventListener(e,i=>i.stopPropagation());return document.body.append(x,n),K(),z.ruht=()=>!n.open||((f.disabled||j())&&R(),performance.now()<W)?!1:!j()&&o.liv===o.arrivato,z}
