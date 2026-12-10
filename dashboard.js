/* ================================================
   DASHBOARD — dashboard.js (Panel Principal)
   Indicadores en vivo: hora y fecha actual, comparativos contra el mes
   anterior y contra el mismo mes del año anterior, promedios, desglose
   y actividad reciente.

   Fuentes (Firestore): historialLPN, guias, novedades, auditoria.
   Comparación justa: el mes actual se compara contra los mismos días
   del mes anterior / año anterior (corte en el día de hoy).

   Los estilos están en css/dashboard.css

   Uso en index.html (dentro de .app-content):
       <div id="dashboard"></div>
       <script type="module" src="dashboard.js"></script>
   ================================================ */

   import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
   import {
     getFirestore, collection, query, where, orderBy, limit, getDocs,
   } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
   
   const firebaseConfig = {
     apiKey: "AIzaSyBKLgOakBA2_2QqWC-APWeTGH2YRsClOXM",
     authDomain: "reclamos-clh.firebaseapp.com",
     projectId: "reclamos-clh",
     storageBucket: "reclamos-clh.firebasestorage.app",
     messagingSenderId: "893651222188",
     appId: "1:893651222188:web:edb9d9963596255633e909",
   };
   
   /* ── Configuración ── */
   const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
   const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
   
   const FUENTES = {
     lpn: {
       col: "historialLPN",
       map: (d) => ({ t: d.timestamp, v: num(d.CANTIDAD), tag: d.OPERACION || "—", tag2: d.INGRESO || "ESCANEO", user: d.registradoPor }),
     },
     guias: {
       col: "guias",
       map: (d) => ({ t: d.timestamp, v: 0, tag: "", user: d.ingresadoPor }),
     },
     nov: {
       col: "novedades",
       map: (d) => ({ t: d.timestamp, v: num(d.cantidad), tag: d.nota || "—", user: d.registradoPor }),
     },
   };
   
   // inverso: true → que suba es "malo" (se pinta en rojo)
   const METRICAS = [
     { id: "lpn", titulo: "LPN procesados", corto: "LPN", src: "lpn", campo: "n" },
     { id: "uds", titulo: "Unidades en LPN", corto: "Unidades", src: "lpn", campo: "u" },
     { id: "guias", titulo: "Guías registradas", corto: "Guías", src: "guias", campo: "n" },
     { id: "nov", titulo: "Novedades", corto: "Novedades", src: "nov", campo: "n", inverso: true },
   ];
   
   /* ── Utilidades ── */
   function num(v) {
     const n = Number(String(v ?? "").replace(",", "."));
     return Number.isFinite(n) ? n : 0;
   }
   const fmt = (n, dec = 0) =>
     new Intl.NumberFormat("es-CO", { maximumFractionDigits: dec }).format(n);
   const esc = (s) =>
     String(s ?? "").replace(/[&<>"']/g, (C) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[C]));
   const keyDe = (d) => d.getFullYear() * 12 + d.getMonth();
   const nombreMes = (k) => `${MESES[((k % 12) + 12) % 12]} ${Math.floor(k / 12)}`;
   const diasDelMes = (k) => new Date(Math.floor(k / 12), (k % 12) + 1, 0).getDate();
   const $ = (id) => document.getElementById(id);
   
   /* ── Estado ── */
   let db = null;
   let eventos = { lpn: null, guias: null, nov: null }; // null = sin acceso / error
   let agg = {};
   let recientes = null;
   let metricaGrafico = "lpn";
   let ultimaCarga = null;
   let totalAnalizados = 0;
   let relojIniciado = false;
   
   /* ── LPN (etiqueta de recepción): código de barras Code 128 ── */
   /* ETQ-INICIO */
   // Todo lo que está dentro de nucleoEtiqueta() y logicaFlotante() se copia
   // tal cual a la ventana flotante, para que siga funcionando por sí sola.
   function nucleoEtiqueta() {
     const ETQ_TITULO = "RECEPCION";
     const ETQ_PREFIJO = "R";
     const C128 = (
       "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 " +
       "221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 " +
       "221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 " +
       "212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 " +
       "231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 " +
       "231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 " +
       "314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 " +
       "112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 " +
       "111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 " +
       "214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 " +
       "114131 311141 411131 211412 211214 211232"
     ).split(" ");
     const C128_STOP = "2331112";
   
     // C + DDMMAAAA + HHMM  → 1 letra + 12 dígitos
      // Cada código dura CICLO_MS. Se guarda el momento exacto en que se generó
    // y se comparte entre el panel y la ventana flotante.
    const CICLO_MS = 10000;
    const CLAVE_ANCLA = "lpnAnclaCodigo";
    let anclaLocal = 0;

    function anclaVigente() {
      const ahora = Date.now();
      let a = anclaLocal;
      try { a = Number(localStorage.getItem(CLAVE_ANCLA)) || a; } catch (_) {}
      if (!a || a > ahora || ahora - a >= CICLO_MS) {
        a = ahora;
        try { localStorage.setItem(CLAVE_ANCLA, String(a)); } catch (_) {}
      }
      anclaLocal = a;
      return a;
    }

    // R + DDMMAA + HHMMSS (segundos exactos del momento de generación)
    function codigoMinuto(d = new Date()) {
      const p = (n) => String(n).padStart(2, "0");
      return ETQ_PREFIJO + p(d.getDate()) + p(d.getMonth() + 1) + p(d.getFullYear() % 100) +
        p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
    }
   
     // Anchos de barras/espacios (cadena de dígitos) de un código "letra + dígitos pares"
     function patron128(texto) {
       const vals = [104, texto.charCodeAt(0) - 32, 99]; // Start B, letra, cambio a Code C
       for (let i = 1; i < texto.length; i += 2) vals.push(Number(texto.substr(i, 2)));
       let suma = vals[0];
       for (let i = 1; i < vals.length; i++) suma += vals[i] * i;
       vals.push(suma % 103);
       return vals.map((v) => C128[v]).join("") + C128_STOP;
     }
   
     function svgEtiqueta(codigo) {
       const anchos = patron128(codigo);
       const total = [...anchos].reduce((a, n) => a + Number(n), 0);
       const x0 = 122, ancho = 756, mod = ancho / total;
       let x = x0, barras = "";
       [...anchos].forEach((n, i) => {
         const w = Number(n) * mod;
         if (i % 2 === 0) barras += `<rect x="${x.toFixed(2)}" y="245" width="${w.toFixed(2)}" height="203"/>`;
         x += w;
       });
       const fuente = `font-family="'Roboto Condensed','Arial Narrow',Arial,sans-serif" font-weight="700" stroke="#000" stroke-width="3" stroke-linejoin="round"`;
       return `<svg class="db-etq-svg" viewBox="0 0 1080 667" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Código de barras ${codigo}">
         <rect width="1080" height="667" fill="#fff"/>
         <text x="36" y="140" font-size="133" textLength="266" lengthAdjust="spacingAndGlyphs" fill="#000" ${fuente}>${ETQ_TITULO}</text>
         <g fill="#000" shape-rendering="crispEdges">${barras}</g>
         <text x="130" y="585" font-size="140" textLength="850" lengthAdjust="spacingAndGlyphs" fill="#000" ${fuente}>${codigo}</text>
       </svg>`;
     }
   
     return { codigoMinuto, svgEtiqueta, anclaVigente, CICLO_MS };
   }
   const ETQ = nucleoEtiqueta();
   
   // Esto corre DENTRO de la ventana flotante (es su propio programa)
   function logicaFlotante(nucleo) {
     const N = nucleo();
     const el = (id) => document.getElementById(id);
     let ult = "";
     const tick = () => {
      const a = N.anclaVigente();
      const c = N.codigoMinuto(new Date(a));
      if (c !== ult) {
        ult = c;
        el("svg").innerHTML = N.svgEtiqueta(c);
      }
      el("sig").textContent = "Se actualiza en " + Math.max(0, Math.ceil((N.CICLO_MS - (Date.now() - a)) / 1000)) + " s";
    };
     tick();
     setInterval(tick, 500);
   }
   
   const FLOT_CSS = `
     html,body{margin:0;height:100%;background:#fff;overflow:hidden;font-family:Inter,system-ui,Arial,sans-serif}
     body{display:flex;flex-direction:column}
     .lbl{flex:1;min-height:0;display:flex;align-items:center;justify-content:center}
     .lbl svg{width:100%;height:100%;display:block}
     .sig{flex:none;text-align:center;font-size:11px;color:#6b778c;padding:3px 0 4px;border-top:1px solid #e3e8f0}
   `;
   
   // Arma el contenido de la ventana flotante (sirve para PiP y para ventana normal)
   function armarFlotante(win) {
     const doc = win.document;
     if (doc.getElementById("svg")) return; // ya estaba armada
     doc.title = "LPN Caja Reclamo";
     const f = doc.createElement("link");
     f.rel = "stylesheet";
     f.href = "https://fonts.googleapis.com/css2?family=Roboto+Condensed:wght@700&display=swap";
     doc.head.appendChild(f);
     const st = doc.createElement("style");
     st.textContent = FLOT_CSS;
     doc.head.appendChild(st);
     doc.body.innerHTML = `<div class="lbl" id="svg"></div><div class="sig" id="sig"></div>`;
     const sc = doc.createElement("script");
     sc.textContent = `(${logicaFlotante.toString()})(${nucleoEtiqueta.toString()});`;
     doc.body.appendChild(sc);
   }
   
   let etqPop = null;
   
   // Ventana normal pequeña (sobrevive aunque cambies de sección, pero no queda siempre encima)
   function abrirVentana() {
     if (etqPop && !etqPop.closed) { etqPop.focus(); return; }
     const w = 360, h = 330;
     const x = (screen.availLeft || 0) + screen.availWidth - w - 16;
     const y = (screen.availTop || 0) + screen.availHeight - h - 16;
     etqPop = window.open("", "lpnFlotante", `popup=yes,width=${w},height=${h},left=${x},top=${y}`);
     if (!etqPop) {
       alert("El navegador bloqueó la ventana. Permite las ventanas emergentes para este sitio.");
       return;
     }
     armarFlotante(etqPop);
   }
   
   // Ventana flotante siempre encima (Chrome/Edge). Si no existe, usa la ventana normal.
   async function abrirFlotante() {
     if ("documentPictureInPicture" in window) {
       try {
         if (window.documentPictureInPicture.window) {
           window.documentPictureInPicture.window.focus();
           return;
         }
         const w = await window.documentPictureInPicture.requestWindow({ width: 340, height: 232 });
         armarFlotante(w);
         return;
       } catch (e) {
         console.warn("Ventana flotante no disponible, se usa ventana normal:", e);
       }
     }
     abrirVentana();
   }
   /* ETQ-FIN */
   
   // Vista previa dentro del panel
   let etqCodigo = "";
   let etqIniciada = false;
   
   function pintarEtiqueta() {
     if ($("dbEtqSvg")) $("dbEtqSvg").innerHTML = ETQ.svgEtiqueta(etqCodigo);
     if ($("dbEtqCode")) $("dbEtqCode").textContent = etqCodigo;
   }
   
   function tickEtiqueta() {
    const a = ETQ.anclaVigente();
    const c = ETQ.codigoMinuto(new Date(a));
    if (c !== etqCodigo) { etqCodigo = c; pintarEtiqueta(); }
    const n = $("dbEtqNext");
    if (n) n.textContent = `Se actualiza en ${Math.max(0, Math.ceil((ETQ.CICLO_MS - (Date.now() - a)) / 1000))} s`;
  }
   
   function iniciarEtiqueta() {
     if (etqIniciada) return;
     etqIniciada = true;
     $("dbEtqAbrir").addEventListener("click", abrirFlotante);
     $("dbEtqLabel").addEventListener("click", abrirFlotante);
     $("dbEtqVentana").addEventListener("click", abrirVentana);
     tickEtiqueta();
     setInterval(tickEtiqueta, 500);
     document.addEventListener("visibilitychange", tickEtiqueta);
   }
   
   /* ── Montaje ── */
   function montar() {
     const host = $("dashboard");
     if (!host) {
       console.warn("Dashboard: falta <div id=\"dashboard\"></div> en index.html");
       return false;
     }
     let sesion = {};
     try { sesion = JSON.parse(sessionStorage.getItem("clh_user") || "{}"); } catch (_) {}
     const primerNombre = String(sesion.nombre || sesion.username || "").split(" ")[0];
   
     host.innerHTML = `
     <section class="db">
       <div class="db-top">
         <div class="db-hello">
           <div class="db-greet" id="dbGreet"></div>
           <div class="db-sub">Indicadores de operación · comparativo mensual y anual</div>
         </div>
         <div class="db-clock">
           <div class="db-time" id="dbTime">--:--:--</div>
           <div class="db-date" id="dbDate"></div>
         </div>
       </div>
       <div class="db-bar">
         <span id="dbEstado">Cargando indicadores…</span>
         <div class="db-actions">
           <button class="db-btn primary" id="dbInforme" type="button" disabled>📄 Informe completo</button>
           <button class="db-btn" id="dbRefrescar" type="button">↻ Actualizar</button>
         </div>
       </div>
       <div class="db-card db-etq">
            <button type="button" class="db-etq-label" id="dbEtqLabel" title="Abrir LPN flotante" aria-label="Abrir LPN flotante">
              <div id="dbEtqSvg"></div>
            </button>
            <div class="db-etq-info">
              <h3>LPN CAJA RECLAMO</h3>
              <div class="db-etq-code" id="dbEtqCode">—</div>
              <p class="db-etq-help">LPN <b>Caja de Reclamos - WMS</b>. Cambia cada minuto y se puede escanear directo desde la pantalla.</p>
              <div class="db-etq-next" id="dbEtqNext"></div>
              <div class="db-etq-btns">
                <button type="button" class="db-btn primary" id="dbEtqAbrir">⧉ LPN flotante</button>
                <button type="button" class="db-btn" id="dbEtqVentana">Abrir como ventana</button>
              </div>
            </div>
          </div>
          <div class="db-kpis" id="dbKpis"></div>
       <div class="db-grid">
         <div class="db-card">
           <h3>Últimos 12 meses</h3>
           <div class="db-tabs" id="dbTabs"></div>
           <div id="dbGrafico"></div>
         </div>
         <div class="db-card">
           <h3>Promedios</h3>
           <div id="dbPromedios"></div>
         </div>
       </div>
       <div class="db-grid3">
         <div class="db-card"><h3>Este mes · LPN</h3><div id="dbLpn"></div></div>
         <div class="db-card"><h3>Este mes · Novedades</h3><div id="dbNov"></div></div>
         <div class="db-card"><h3>Usuarios más activos del mes</h3><div id="dbUsers"></div></div>
         <div class="db-card"><h3>Actividad reciente</h3><div id="dbRec"></div></div>
       </div>
     </section>`;
   
     $("dbRefrescar").addEventListener("click", cargar);
     $("dbInforme").addEventListener("click", generarInforme);
     pintarSkeleton();
     iniciarReloj(primerNombre);
     iniciarEtiqueta();
     return true;
   }
   
   function pintarSkeleton() {
     $("dbKpis").innerHTML = METRICAS.map(
       () => `<div class="db-card"><div class="db-sk" style="height:14px;width:60%"></div>
         <div class="db-sk" style="height:38px;width:45%;margin:10px 0"></div>
         <div class="db-sk" style="height:60px"></div></div>`
     ).join("");
   }
   
   /* ── Reloj ── */
   function iniciarReloj(nombre) {
     if (relojIniciado) return;
     relojIniciado = true;
     const fHora = new Intl.DateTimeFormat("es-CO", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true });
     const fFecha = new Intl.DateTimeFormat("es-CO", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
     const tick = () => {
       const d = new Date();
       $("dbTime").textContent = fHora.format(d);
       $("dbDate").textContent = fFecha.format(d);
       const h = d.getHours();
       const saludo = h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
       $("dbGreet").textContent = nombre ? `${saludo}, ${nombre}` : saludo;
     };
     tick();
     setInterval(tick, 1000);
   }
   
   /* ── Carga de datos ── */
   async function cargar() {
     const btn = $("dbRefrescar");
     btn.disabled = true;
     $("dbEstado").textContent = "Cargando indicadores…";
     if (window.Cargando) window.Cargando.mostrar("Cargando indicadores...");
     try {
       const ahora = new Date();
       // Desde el primer día del mismo mes del año anterior
       const inicio = new Date(ahora.getFullYear() - 1, ahora.getMonth(), 1).getTime();
   
       const claves = Object.keys(FUENTES);
       const resultados = await Promise.allSettled([
         ...claves.map((k) => getDocs(query(collection(db, FUENTES[k].col), where("timestamp", ">=", inicio)))),
         getDocs(query(collection(db, "auditoria"), orderBy("timestamp", "desc"), limit(6))),
       ]);
   
       totalAnalizados = 0;
       claves.forEach((k, i) => {
         const r = resultados[i];
         if (r.status !== "fulfilled") {
           console.warn("Dashboard:", k, r.reason?.message);
           eventos[k] = null;
           return;
         }
         eventos[k] = r.value.docs
           .map((d) => FUENTES[k].map(d.data()))
           .filter((e) => typeof e.t === "number" && e.t > 0)
           .map((e) => {
             const f = new Date(e.t);
             return { ...e, k: keyDe(f), dia: f.getDate(), dow: f.getDay(), user: String(e.user || "").trim() };
           });
         totalAnalizados += eventos[k].length;
       });
   
       const ra = resultados[claves.length];
       recientes = ra.status === "fulfilled" ? ra.value.docs.map((d) => d.data()) : null;
   
       construirAgregados();
       ultimaCarga = new Date();
       pintar();
     } catch (err) {
       console.error(err);
       $("dbEstado").textContent = "No se pudieron cargar los indicadores: " + err.message;
     } finally {
       btn.disabled = false;
       if (window.Cargando) window.Cargando.ocultar();
     }
   }
   
   /* ── Agregados: por mes y por día del mes ── */
   function construirAgregados() {
     agg = {};
     for (const src of Object.keys(FUENTES)) {
       agg[src] = new Map();
       for (const e of eventos[src] || []) {
         if (!agg[src].has(e.k)) agg[src].set(e.k, { n: Array(32).fill(0), u: Array(32).fill(0) });
         const m = agg[src].get(e.k);
         m.n[e.dia]++;
         m.u[e.dia] += e.v || 0;
       }
     }
   }
   
   // valor acumulado de una métrica en un mes, hasta el día "corte" (inclusive)
   function valor(met, key, corte = 31) {
     const m = agg[met.src]?.get(key);
     if (!m) return 0;
     const arr = m[met.campo];
     let s = 0;
     for (let d = 1; d <= Math.min(corte, 31); d++) s += arr[d];
     return s;
   }
   const disponible = (met) => eventos[met.src] !== null;
   
   function delta(actual, base) {
     if (!base) return null;
     return ((actual - base) / base) * 100;
   }
   
   function chip(pct, inverso) {
     if (pct === null) return `<span class="db-chip na">sin base</span>`;
     if (Math.abs(pct) < 0.05) return `<span class="db-chip flat">= 0%</span>`;
     const sube = pct > 0;
     const bueno = inverso ? !sube : sube;
     return `<span class="db-chip ${bueno ? "up" : "down"}">${sube ? "▲ +" : "▼ "}${fmt(pct, 1)}%</span>`;
   }
   
   /* ── Pintado ── */
   function pintar() {
     const ahora = new Date();
     const cur = keyDe(ahora);
     const prev = cur - 1;
     const ly = cur - 12;
     const dia = ahora.getDate();
   
     pintarKpis(cur, prev, ly, dia);
     pintarTabs();
     pintarGrafico(cur);
     pintarPromedios(cur, dia);
     pintarDesglose(cur);
     pintarUsuarios(cur);
     pintarRecientes();
     $("dbInforme").disabled = false;
   
     $("dbEstado").textContent =
       `Actualizado ${ultimaCarga.toLocaleTimeString("es-CO")} · ${fmt(totalAnalizados)} registros analizados · ` +
       `comparativo hasta el día ${dia} de cada mes`;
   }
   
   function pintarKpis(cur, prev, ly, dia) {
     $("dbKpis").innerHTML = METRICAS.map((met) => {
       if (!disponible(met)) {
         return `<div class="db-card"><div class="db-kt">${met.titulo}</div><div class="db-empty">Sin acceso a estos datos</div></div>`;
       }
       const a = valor(met, cur, dia);
       const p = valor(met, prev, dia);
       const y = valor(met, ly, dia);
       const hoy = agg[met.src]?.get(cur)?.[met.campo][dia] || 0;
       const prom = a / dia;
       return `
       <div class="db-card">
         <div class="db-kt">${met.titulo}</div>
         <div class="db-kv">${fmt(a)}</div>
         <div class="db-hoy">Hoy: <b>${fmt(hoy)}</b> · este mes (día ${dia})</div>
         <div class="db-row"><span>vs ${nombreMes(prev)}</span><span>${fmt(p)}${chip(delta(a, p), met.inverso)}</span></div>
         <div class="db-row"><span>vs ${nombreMes(ly)}</span><span>${fmt(y)}${chip(delta(a, y), met.inverso)}</span></div>
         <div class="db-row"><span>Promedio diario</span><span><b>${fmt(prom, 1)}</b></span></div>
       </div>`;
     }).join("");
   }
   
   function pintarTabs() {
     $("dbTabs").innerHTML = METRICAS.map(
       (m) => `<button type="button" class="db-tab ${m.id === metricaGrafico ? "on" : ""}" data-id="${m.id}">${m.corto}</button>`
     ).join("");
     $("dbTabs").querySelectorAll(".db-tab").forEach((b) =>
       b.addEventListener("click", () => {
         metricaGrafico = b.dataset.id;
         pintarTabs();
         pintarGrafico(keyDe(new Date()));
       })
     );
   }
   
   function pintarGrafico(cur) {
     const met = METRICAS.find((m) => m.id === metricaGrafico);
     if (!disponible(met)) {
       $("dbGrafico").innerHTML = `<div class="db-empty">Sin acceso a estos datos</div>`;
       return;
     }
     const keys = Array.from({ length: 12 }, (_, i) => cur - 11 + i);
     const vals = keys.map((k) => valor(met, k));
     // promedio de los 12 meses cerrados anteriores
     const cerrados = Array.from({ length: 12 }, (_, i) => valor(met, cur - 12 + i));
     const promMes = cerrados.reduce((a, b) => a + b, 0) / 12;
     const max = Math.max(...vals, promMes, 1);
     const escala = 88; // % de la altura que ocupa la barra más alta (deja espacio al número)
     const pct = (v) => (v / max) * escala;
   
     $("dbGrafico").innerHTML = `
       <div class="db-scroll">
         <div class="db-chart">
           <div class="db-plot">
             <div class="db-avg" style="bottom:${pct(promMes)}%"><span>Prom. ${fmt(promMes, 1)}</span></div>
             ${keys
               .map((k, i) => `<div class="db-col ${k === cur ? "cur" : ""}" title="${nombreMes(k)}: ${fmt(vals[i])}">
                 <div class="db-b" style="height:${Math.max(0.6, pct(vals[i]))}%"><span class="db-bv">${fmt(vals[i])}</span></div>
               </div>`)
               .join("")}
           </div>
           <div class="db-labels">${keys.map((k) => `<span>${MESES[k % 12]}</span>`).join("")}</div>
         </div>
       </div>
       <div class="db-leg">
         <span><i style="background:var(--accent,#1d4ed8)"></i>Mes actual (parcial)</span>
         <span><i style="background:#c3d0f2"></i>Meses anteriores</span>
         <span><i style="background:#f59e0b"></i>Promedio mensual (12 meses cerrados)</span>
       </div>`;
   }
   
   function pintarPromedios(cur, dia) {
     const filas = METRICAS.filter(disponible).map((met) => {
       const act = valor(met, cur, dia) / dia;
       const ant = valor(met, cur - 1) / diasDelMes(cur - 1);
       const cerrados = Array.from({ length: 12 }, (_, i) => valor(met, cur - 12 + i));
       const promMes = cerrados.reduce((a, b) => a + b, 0) / 12;
       // mejor mes (últimos 12 incluyendo el actual)
       let mejorK = cur, mejorV = -1;
       for (let k = cur - 11; k <= cur; k++) {
         const v = valor(met, k);
         if (v > mejorV) { mejorV = v; mejorK = k; }
       }
       // día de la semana más activo (últimos 12 meses)
       const porDow = Array(7).fill(0);
       for (const e of eventos[met.src]) {
         if (e.k >= cur - 11) porDow[e.dow] += met.campo === "u" ? e.v || 0 : 1;
       }
       const mx = Math.max(...porDow);
       const diaPico = mx > 0 ? DIAS[porDow.indexOf(mx)] : "—";
       return `<tr>
         <td><b>${met.corto}</b></td>
         <td>${fmt(act, 1)}</td>
         <td>${fmt(ant, 1)}</td>
         <td>${fmt(promMes, 1)}</td>
         <td>${mejorV > 0 ? `${MESES[mejorK % 12]} · ${fmt(mejorV)}` : "—"}</td>
         <td style="text-transform:capitalize">${diaPico}</td>
       </tr>`;
     });
     $("dbPromedios").innerHTML = filas.length
       ? `<div class="db-scroll"><table class="db-table">
           <thead><tr><th></th><th>Diario<br>actual</th><th>Diario<br>mes ant.</th><th>Mensual<br>12 m</th><th>Mejor<br>mes</th><th>Día<br>pico</th></tr></thead>
           <tbody>${filas.join("")}</tbody></table></div>`
       : `<div class="db-empty">Sin datos disponibles</div>`;
   }
   
   function barras(items) {
     const total = Math.max(...items.map((i) => i.n), 1);
     return items
       .map(
         (i) => `<div class="db-hb">
           <div class="db-hb-top"><span>${esc(i.label)}</span><span><b>${fmt(i.n)}</b></span></div>
           <div class="db-hb-track"><div class="db-hb-fill" style="width:${(i.n / total) * 100}%"></div></div>
         </div>`
       )
       .join("");
   }
   
   function contar(evs, campo, cur) {
     const m = new Map();
     for (const e of evs) {
       if (e.k !== cur) continue;
       const t = String(e[campo] || "—").toUpperCase();
       m.set(t, (m.get(t) || 0) + 1);
     }
     return [...m.entries()].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n);
   }
   
   function pintarDesglose(cur) {
     // LPN
     if (eventos.lpn === null) {
       $("dbLpn").innerHTML = `<div class="db-empty">Sin acceso a estos datos</div>`;
     } else {
       const ops = contar(eventos.lpn, "tag", cur);
       const ing = contar(eventos.lpn, "tag2", cur);
       $("dbLpn").innerHTML = ops.length
         ? barras(ops) + `<div class="db-sep">Forma de ingreso</div>` + barras(ing)
         : `<div class="db-empty">Sin registros este mes</div>`;
     }
     // Novedades
     if (eventos.nov === null) {
       $("dbNov").innerHTML = `<div class="db-empty">Sin acceso a estos datos</div>`;
     } else {
       const n = contar(eventos.nov, "tag", cur);
       $("dbNov").innerHTML = n.length ? barras(n) : `<div class="db-empty">Sin registros este mes</div>`;
     }
   }
   
   function pintarUsuarios(cur) {
     const m = new Map();
     for (const src of Object.keys(FUENTES)) {
       for (const e of eventos[src] || []) {
         if (e.k !== cur || !e.user || e.user === "—") continue;
         m.set(e.user, (m.get(e.user) || 0) + 1);
       }
     }
     const top = [...m.entries()]
       .map(([label, n]) => ({ label, n }))
       .sort((a, b) => b.n - a.n)
       .slice(0, 5);
     $("dbUsers").innerHTML = top.length
       ? barras(top) + `<div class="db-leg" style="margin-top:4px">LPN + guías + novedades registrados</div>`
       : `<div class="db-empty">Sin registros este mes</div>`;
   }
   
   function pintarRecientes() {
     if (recientes === null) {
       $("dbRec").innerHTML = `<div class="db-empty">Sin acceso a estos datos</div>`;
       return;
     }
     $("dbRec").innerHTML = recientes.length
       ? recientes
           .map(
             (r) => `<div class="db-act">
               <b>${esc(r.accion || "—")}</b>
               <span>${esc(r.guiaId || "—")} · ${esc(r.nombreUsuario || r.usuario || "—")}</span>
               <em>${esc(r.fechaHora || "")}</em>
             </div>`
           )
           .join("")
       : `<div class="db-empty">Sin actividad registrada</div>`;
   }
   
   /* ── Informe completo (ventana imprimible / PDF) ── */
   function generarInforme() {
     if (!ultimaCarga) { alert("Espera a que terminen de cargar los indicadores."); return; }
     const w = window.open("", "_blank");
     if (!w) { alert("El navegador bloqueó la ventana del informe. Permite las ventanas emergentes para este sitio."); return; }
     w.document.open();
     w.document.write(construirInforme());
     w.document.close();
   }
   
   function construirInforme() {
     const ahora = new Date();
     const cur = keyDe(ahora), prev = cur - 1, ly = cur - 12, dia = ahora.getDate();
     let sesion = {};
     try { sesion = JSON.parse(sessionStorage.getItem("clh_user") || "{}"); } catch (_) {}
     const usuario = sesion.nombre || sesion.username || "—";
     const mets = METRICAS.filter(disponible);
   
     const pctTxt = (p, inv) => {
       if (p === null) return `<span class="na">sin base</span>`;
       if (Math.abs(p) < 0.05) return `<span class="na">0%</span>`;
       const bueno = inv ? p < 0 : p > 0;
       return `<span class="${bueno ? "ok" : "mal"}">${p > 0 ? "▲ +" : "▼ "}${fmt(p, 1)}%</span>`;
     };
     const tabla = (head, rows) => rows.length
       ? `<table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
          <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`
       : `<p class="vacio">Sin registros.</p>`;
     const seccion = (titulo, cuerpo, nota) =>
       `<section><h2>${titulo}</h2>${nota ? `<p class="nota">${nota}</p>` : ""}${cuerpo}</section>`;
   
     /* 1. Resumen del mes */
     const resumen = tabla(
       ["Indicador", `Este mes<br>(día 1–${dia})`, "Hoy", `${nombreMes(prev)}<br>(mismo corte)`, "Variación", `${nombreMes(ly)}<br>(mismo corte)`, "Variación", "Promedio<br>diario"],
       mets.map((m) => {
         const a = valor(m, cur, dia), p = valor(m, prev, dia), y = valor(m, ly, dia);
         const hoy = agg[m.src]?.get(cur)?.[m.campo][dia] || 0;
         return [`<b>${esc(m.titulo)}</b>`, fmt(a), fmt(hoy), fmt(p), pctTxt(delta(a, p), m.inverso), fmt(y), pctTxt(delta(a, y), m.inverso), fmt(a / dia, 1)];
       })
     );
   
     /* 2. Observaciones automáticas */
     const obs = mets.map((m) => {
       const a = valor(m, cur, dia), p = valor(m, prev, dia), y = valor(m, ly, dia);
       const dP = delta(a, p), dY = delta(a, y);
       const frase = (d, ref) => d === null ? `sin datos de ${ref} para comparar`
         : Math.abs(d) < 0.05 ? `igual que ${ref}`
         : `${d > 0 ? "aumentó" : "disminuyó"} ${fmt(Math.abs(d), 1)}% frente a ${ref}`;
       let mejorK = cur, mejorV = -1;
       for (let k = cur - 11; k <= cur; k++) { const v = valor(m, k); if (v > mejorV) { mejorV = v; mejorK = k; } }
       const porDow = diaSemana(m, cur);
       const mx = Math.max(...porDow);
       const pico = mx > 0 ? DIAS[porDow.indexOf(mx)] : null;
       return `<li><b>${esc(m.titulo)}:</b> ${fmt(a)} en lo que va del mes; ${frase(dP, nombreMes(prev))} y ${frase(dY, nombreMes(ly))}.` +
         `${mejorV > 0 ? ` Mejor mes de los últimos 12: ${nombreMes(mejorK)} (${fmt(mejorV)}).` : ""}` +
         `${pico ? ` Día de la semana más activo: ${pico}.` : ""}</li>`;
     }).join("");
   
     /* 3. Evolución 12 meses */
     const keys = Array.from({ length: 12 }, (_, i) => cur - 11 + i);
     const filasMes = keys.map((k) => [
       k === cur ? `<b>${nombreMes(k)}</b> (parcial)` : nombreMes(k),
       ...mets.map((m) => fmt(valor(m, k))),
     ]);
     filasMes.push([
       "<b>Promedio mensual (12 cerrados)</b>",
       ...mets.map((m) => `<b>${fmt(Array.from({ length: 12 }, (_, i) => valor(m, cur - 12 + i)).reduce((a, b) => a + b, 0) / 12, 1)}</b>`),
     ]);
     const evolucion = tabla(["Mes", ...mets.map((m) => esc(m.corto))], filasMes);
   
     /* 4. Promedios */
     const promedios = tabla(
       ["Indicador", "Diario<br>actual", "Diario<br>mes ant.", "Mensual<br>12 m", "Mejor mes", "Día pico"],
       mets.map((m) => {
         const cerrados = Array.from({ length: 12 }, (_, i) => valor(m, cur - 12 + i));
         let mejorK = cur, mejorV = -1;
         for (let k = cur - 11; k <= cur; k++) { const v = valor(m, k); if (v > mejorV) { mejorV = v; mejorK = k; } }
         const porDow = diaSemana(m, cur), mx = Math.max(...porDow);
         return [`<b>${esc(m.corto)}</b>`, fmt(valor(m, cur, dia) / dia, 1), fmt(valor(m, prev) / diasDelMes(prev), 1),
           fmt(cerrados.reduce((a, b) => a + b, 0) / 12, 1), mejorV > 0 ? `${nombreMes(mejorK)} · ${fmt(mejorV)}` : "—",
           `<span style="text-transform:capitalize">${mx > 0 ? DIAS[porDow.indexOf(mx)] : "—"}</span>`];
       })
     );
   
     /* 5. Día de la semana */
     const orden = [1, 2, 3, 4, 5, 6, 0];
     const dows = Object.fromEntries(mets.map((m) => [m.id, diaSemana(m, cur)]));
     const porSemana = tabla(
       ["Día", ...mets.map((m) => esc(m.corto))],
       orden.map((d) => [`<span style="text-transform:capitalize">${DIAS[d]}</span>`, ...mets.map((m) => fmt(dows[m.id][d]))])
     );
   
     /* 6. Desglose LPN y novedades */
     const desglose = (evs, campo) => {
       const mp = new Map();
       for (const e of evs || []) {
         if (e.k !== cur) continue;
         const t = String(e[campo] || "—").toUpperCase();
         const o = mp.get(t) || { n: 0, u: 0 };
         o.n++; o.u += e.v || 0;
         mp.set(t, o);
       }
       const tot = [...mp.values()].reduce((a, b) => a + b.n, 0) || 1;
       return [...mp.entries()].sort((a, b) => b[1].n - a[1].n)
         .map(([l, o]) => [esc(l), fmt(o.n), `${fmt((o.n / tot) * 100, 1)}%`, fmt(o.u)]);
     };
     const cabDes = (primera) => [primera, "Registros", "% del total", "Unidades"];
     const lpnOp = eventos.lpn ? tabla(cabDes("Operación"), desglose(eventos.lpn, "tag")) : `<p class="vacio">Sin acceso a estos datos.</p>`;
     const lpnIng = eventos.lpn ? tabla(cabDes("Forma de ingreso"), desglose(eventos.lpn, "tag2")) : "";
     const novs = eventos.nov ? tabla(cabDes("Tipo de novedad"), desglose(eventos.nov, "tag")) : `<p class="vacio">Sin acceso a estos datos.</p>`;
   
     /* 7. Usuarios */
     const us = new Map();
     for (const src of Object.keys(FUENTES)) {
       for (const e of eventos[src] || []) {
         if (e.k !== cur || !e.user || e.user === "—") continue;
         const o = us.get(e.user) || { lpn: 0, guias: 0, nov: 0 };
         o[src]++;
         us.set(e.user, o);
       }
     }
     const usuarios = tabla(
       ["Usuario", "LPN", "Guías", "Novedades", "Total"],
       [...us.entries()].map(([u, o]) => ({ u, o, t: o.lpn + o.guias + o.nov })).sort((a, b) => b.t - a.t)
         .map(({ u, o, t }) => [esc(u), fmt(o.lpn), fmt(o.guias), fmt(o.nov), `<b>${fmt(t)}</b>`])
     );
   
     /* 8. Detalle diario del mes */
     const filasDia = [];
     const tot = mets.map(() => 0);
     for (let d = 1; d <= dia; d++) {
       const vs = mets.map((m) => agg[m.src]?.get(cur)?.[m.campo][d] || 0);
       vs.forEach((v, i) => (tot[i] += v));
       const f = new Date(ahora.getFullYear(), ahora.getMonth(), d);
       filasDia.push([`${d} · <span style="text-transform:capitalize">${DIAS[f.getDay()].slice(0, 3)}</span>`, ...vs.map(fmt)]);
     }
     filasDia.push(["<b>Total</b>", ...tot.map((v) => `<b>${fmt(v)}</b>`)]);
     const diario = tabla(["Día", ...mets.map((m) => esc(m.corto))], filasDia);
   
     /* 9. Actividad reciente */
     const rec = recientes === null ? `<p class="vacio">Sin acceso a estos datos.</p>` : tabla(
       ["Acción", "Guía", "Usuario", "Fecha y hora"],
       recientes.map((r) => [esc(r.accion || "—"), esc(r.guiaId || "—"), esc(r.nombreUsuario || r.usuario || "—"), esc(r.fechaHora || "")])
     );
   
     const fechaGen = ahora.toLocaleString("es-CO", { dateStyle: "full", timeStyle: "medium" });
     const css = `
       *{box-sizing:border-box}
       body{font-family:Inter,system-ui,-apple-system,"Segoe UI",Arial,sans-serif;color:#1a2233;margin:0;background:#eef1f6;line-height:1.45}
       .bar{position:sticky;top:0;background:#0f172a;color:#fff;padding:10px 20px;display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}
       .bar button{background:#1d4ed8;color:#fff;border:0;border-radius:8px;padding:8px 16px;font-size:13px;cursor:pointer;font-family:inherit}
       .page{max-width:900px;margin:20px auto;background:#fff;padding:36px 44px;box-shadow:0 2px 12px rgba(15,23,42,.12)}
       h1{font-size:24px;margin:0 0 4px}
       .meta{font-size:12.5px;color:#6b778c;margin:0 0 6px}
       h2{font-size:14px;letter-spacing:.8px;text-transform:uppercase;color:#1e3a8a;border-bottom:2px solid #1e3a8a;padding-bottom:4px;margin:26px 0 10px}
       section{break-inside:avoid-page}
       .nota{font-size:11.5px;color:#6b778c;margin:0 0 8px}
       table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:8px}
       th{background:#eef2fb;text-align:right;padding:6px 8px;font-size:10.5px;letter-spacing:.4px;text-transform:uppercase;color:#334155}
       td{padding:6px 8px;border-top:1px solid #e3e8f0;text-align:right;font-variant-numeric:tabular-nums}
       th:first-child,td:first-child{text-align:left}
       tr{break-inside:avoid}
       .ok{color:#0f9d58;font-weight:700}.mal{color:#d93025;font-weight:700}.na{color:#6b778c}
       .vacio{color:#6b778c;font-size:12.5px}
       ul{padding-left:18px;font-size:12.5px}li{margin-bottom:6px}
       .pie{margin-top:28px;font-size:11px;color:#6b778c;border-top:1px solid #e3e8f0;padding-top:8px}
       @media (max-width:700px){.page{padding:20px 14px;margin:0}.page table{display:block;overflow-x:auto}}
       @media print{body{background:#fff}.bar{display:none}.page{box-shadow:none;margin:0;max-width:none;padding:0}@page{size:A4;margin:14mm}}
     `;
   
     return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">
     <meta name="viewport" content="width=device-width, initial-scale=1">
     <title>Informe de operación · ${esc(nombreMes(cur))}</title>
     <style>${css}</style></head><body>
     <div class="bar"><span>Informe listo · usa «Imprimir / Guardar PDF» y elige «Guardar como PDF»</span>
       <button type="button" onclick="window.print()">🖨 Imprimir / Guardar PDF</button></div>
     <div class="page">
       <h1>Informe de operación · ${esc(nombreMes(cur))}</h1>
       <p class="meta">Reclamos CLH · STEV Control System</p>
       <p class="meta">Generado el ${esc(fechaGen)} por ${esc(usuario)}</p>
       <p class="meta">Los comparativos usan el mismo corte (días 1 a ${dia}) del mes anterior y del mismo mes del año anterior. Base: ${fmt(totalAnalizados)} registros analizados.</p>
       ${seccion("Resumen del mes", resumen)}
       ${seccion("Observaciones", `<ul>${obs || "<li>Sin datos disponibles.</li>"}</ul>`)}
       ${seccion("Evolución últimos 12 meses", evolucion, "El mes actual es parcial; el promedio se calcula con los 12 meses cerrados anteriores.")}
       ${seccion("Promedios", promedios)}
       ${seccion("Actividad por día de la semana", porSemana, "Acumulado de los últimos 12 meses.")}
       ${seccion("Detalle LPN del mes · por operación", lpnOp)}
       ${lpnIng ? seccion("Detalle LPN del mes · por forma de ingreso", lpnIng) : ""}
       ${seccion("Novedades del mes", novs)}
       ${seccion("Actividad por usuario", usuarios, "Registros de LPN, guías y novedades del mes actual.")}
       ${seccion("Detalle diario del mes", diario)}
       ${seccion("Actividad reciente (auditoría)", rec)}
       <p class="pie">Informe generado automáticamente desde Firestore (historialLPN, guias, novedades, auditoria).</p>
     </div></body></html>`;
   }
   
   // acumulado por día de la semana de los últimos 12 meses (incluye el actual)
   function diaSemana(met, cur) {
     const r = Array(7).fill(0);
     for (const e of eventos[met.src] || []) {
       if (e.k >= cur - 11) r[e.dow] += met.campo === "u" ? e.v || 0 : 1;
     }
     return r;
   }
   
   /* ── Arranque ── */
   if (sessionStorage.getItem("clh_user")) {
     const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
     db = getFirestore(app);
     if (montar()) cargar();
   }