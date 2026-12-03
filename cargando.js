/* ================================================
   CARGANDO — animación de carga + avisos (compartido)
   Script clásico: cárgalo ANTES de los demás scripts de la página:
       <script src="cargando.js"></script>

   Cargando.mostrar(msg, inmediato)  → muestra la animación (contador anidado)
   Cargando.ocultar()                → la oculta cuando ya no hay nada pendiente
   Cargando.texto(msg)               → cambia el mensaje mientras se muestra
   Cargando.envolver(msg, fnOPromesa)→ muestra, ejecuta y oculta
   Cargando.envolverGlobal(nombre, msg, inmediato)
                                     → envuelve window[nombre] para que muestre
                                       la animación mientras se ejecuta
   Aviso.ok(msg) / Aviso.error(msg) / Aviso.info(msg) → mensaje flotante

   - Espera 150 ms antes de aparecer (no parpadea en operaciones rápidas).
   - Una vez visible, dura mínimo 350 ms.
   - Seguro anti-bloqueo: se oculta sola a los 45 s.
   ================================================ */
   (function () {
    if (window.Cargando && window.Cargando.__real) return;
  
    const DEMORA_MS = 150;
    const MINIMO_MS = 350;
    const MAXIMO_MS = 45000;
  
    let contador = 0;
    let temporizador = null;
    let ocultarTimer = null;
    let vigilante = null;
    let visibleDesde = 0;
    let mensaje = "Cargando...";
    let overlay = null;
    let textoEl = null;
  
    const CSS = `
      #_cargandoOverlay{position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;
        align-items:center;justify-content:center;gap:18px;background:rgba(8,12,20,.62);
        -webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);opacity:0;visibility:hidden;
        pointer-events:none;transition:opacity .2s ease,visibility .2s ease}
      #_cargandoOverlay.visible{opacity:1;visibility:visible;pointer-events:all;cursor:progress}
      #_cargandoOverlay .c-spin{width:54px;height:54px;border-radius:50%;
        border:4px solid rgba(255,255,255,.15);border-top-color:var(--accent,#38bdf8);
        border-right-color:var(--accent,#38bdf8);animation:_cSpin .8s linear infinite}
      #_cargandoOverlay .c-txt{font-family:var(--font-mono,monospace);font-size:12px;letter-spacing:2px;
        text-transform:uppercase;color:#e5edf7;text-align:center;padding:0 24px}
      #_cargandoOverlay .c-dots::after{content:"";animation:_cDots 1.2s steps(4,end) infinite}
      @keyframes _cSpin{to{transform:rotate(360deg)}}
      @keyframes _cDots{0%{content:""}25%{content:"."}50%{content:".."}75%{content:"..."}}
      @media (prefers-reduced-motion:reduce){#_cargandoOverlay .c-spin{animation-duration:2s}}
  
      #_avisoBox{position:fixed;top:20px;left:50%;transform:translate(-50%,-30px);z-index:100000;
        max-width:min(90vw,460px);padding:13px 22px;border-radius:10px;font-family:var(--font-mono,monospace);
        font-size:13px;letter-spacing:.4px;opacity:0;pointer-events:none;
        transition:opacity .25s ease,transform .25s ease;box-shadow:0 8px 30px rgba(0,0,0,.35)}
      #_avisoBox.visible{opacity:1;transform:translate(-50%,0)}
      #_avisoBox.ok{background:#064e3b;border:1px solid rgba(16,185,129,.6);color:#6ee7b7}
      #_avisoBox.error{background:#450a0a;border:1px solid rgba(239,68,68,.6);color:#fca5a5}
      #_avisoBox.info{background:#0c1a2e;border:1px solid rgba(56,189,248,.5);color:#7dd3fc}
    `;
  
    function inyectarEstilos() {
      if (document.getElementById("_cargandoCSS")) return;
      const st = document.createElement("style");
      st.id = "_cargandoCSS";
      st.textContent = CSS;
      (document.head || document.documentElement).appendChild(st);
    }
  
    function asegurarOverlay() {
      inyectarEstilos();
      if (overlay) return true;
      if (!document.body) return false;
      overlay = document.createElement("div");
      overlay.id = "_cargandoOverlay";
      overlay.setAttribute("role", "status");
      overlay.setAttribute("aria-live", "polite");
      overlay.innerHTML =
        '<div class="c-spin"></div><div class="c-txt"><span class="c-msg"></span><span class="c-dots"></span></div>';
      textoEl = overlay.querySelector(".c-msg");
      document.body.appendChild(overlay);
      return true;
    }
  
    function pintar() {
      if (!asegurarOverlay()) {
        document.addEventListener("DOMContentLoaded", pintar, { once: true });
        return;
      }
      textoEl.textContent = mensaje;
      overlay.classList.add("visible");
      visibleDesde = Date.now();
      clearTimeout(vigilante);
      vigilante = setTimeout(() => {
        contador = 0;
        overlay.classList.remove("visible");
      }, MAXIMO_MS);
    }
  
    function mostrar(msg, inmediato) {
      contador++;
      if (msg) mensaje = msg;
      if (ocultarTimer) { clearTimeout(ocultarTimer); ocultarTimer = null; }
      if (overlay && overlay.classList.contains("visible")) {
        textoEl.textContent = mensaje;
        return;
      }
      if (inmediato) {
        if (temporizador) { clearTimeout(temporizador); temporizador = null; }
        pintar();
        return;
      }
      if (!temporizador) {
        temporizador = setTimeout(() => {
          temporizador = null;
          if (contador > 0) pintar();
        }, DEMORA_MS);
      }
    }
  
    function ocultar() {
      if (contador > 0) contador--;
      if (contador > 0) return;
      if (temporizador) { clearTimeout(temporizador); temporizador = null; return; }
      if (!overlay || !overlay.classList.contains("visible")) return;
      const restante = Math.max(0, MINIMO_MS - (Date.now() - visibleDesde));
      ocultarTimer = setTimeout(() => {
        overlay.classList.remove("visible");
        ocultarTimer = null;
        clearTimeout(vigilante);
      }, restante);
    }
  
    function texto(msg) {
      mensaje = msg;
      if (textoEl) textoEl.textContent = msg;
    }
  
    async function envolver(msg, fnOPromesa) {
      mostrar(msg);
      try {
        return await (typeof fnOPromesa === "function" ? fnOPromesa() : fnOPromesa);
      } finally {
        ocultar();
      }
    }
  
    const esperarPintado = () =>
      new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
  
    // Envuelve una función global (window[nombre]) para mostrar la animación mientras corre.
    // inmediato=true: para tareas pesadas síncronas (PDF, Excel) → pinta antes de empezar.
    function envolverGlobal(nombre, msg, inmediato) {
      const original = window[nombre];
      if (typeof original !== "function" || original.__conCarga) return;
      const envuelta = async function (...args) {
        mostrar(msg, !!inmediato);
        try {
          if (inmediato) await esperarPintado();
          return await original.apply(this, args);
        } finally {
          ocultar();
        }
      };
      envuelta.__conCarga = true;
      window[nombre] = envuelta;
    }
  
    window.Cargando = { __real: true, mostrar, ocultar, texto, envolver, envolverGlobal };
  
    /* ── Avisos flotantes ── */
    let avisoBox = null;
    let avisoTimer = null;
    function aviso(msg, tipo, ms) {
      inyectarEstilos();
      if (!document.body) {
        document.addEventListener("DOMContentLoaded", () => aviso(msg, tipo, ms), { once: true });
        return;
      }
      if (!avisoBox) {
        avisoBox = document.createElement("div");
        avisoBox.id = "_avisoBox";
        avisoBox.setAttribute("role", "alert");
        document.body.appendChild(avisoBox);
      }
      avisoBox.textContent = msg;
      avisoBox.className = tipo + " visible";
      clearTimeout(avisoTimer);
      avisoTimer = setTimeout(() => avisoBox.classList.remove("visible"), ms || 3500);
    }
    window.Aviso = {
      ok: (m, ms) => aviso(m, "ok", ms),
      error: (m, ms) => aviso(m, "error", ms),
      info: (m, ms) => aviso(m, "info", ms),
    };
  })();