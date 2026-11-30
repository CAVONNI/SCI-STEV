/* ================================================
   PERMISOS — módulo compartido por todas las páginas protegidas
   (antes estaba copiado dentro de cada HTML)
   El módulo de cada página se declara en el HTML:
       <body data-modulo="modulo3">
   ================================================ */


const Permisos = (function () {
  let sesion = null, perms = null;
  const DEFAULT = { modulos: { modulo1:false,modulo2:false,modulo3:false,modulo4:false,modulo5:false,admin:false }, acciones: { ver:true,crear:false,editar:false,eliminar:false,exportar:false } };
  function toast(msg) {
    let t = document.getElementById("_permToast");
    if (!t) {
      t = document.createElement("div");
      t.id = "_permToast";
      t.style.cssText = "position:fixed;bottom:28px;right:28px;padding:12px 20px;border-radius:8px;font-family:monospace;font-size:12px;background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.4);color:#ef4444;z-index:9999;opacity:0;transition:opacity .3s;";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.opacity = "1";
    setTimeout(() => (t.style.opacity = "0"), 3000);
  }
  function init(moduloId, opts) {
    opts = opts || {};
    const loginPage = opts.loginPage || "login.html";
    const homePage = opts.homePage || "index.html";
    const raw = sessionStorage.getItem("clh_user");
    if (!raw) { window.location.href = loginPage; return null; }
    try { sesion = JSON.parse(raw); } catch (e) { window.location.href = loginPage; return null; }
    perms = sesion.permisos || DEFAULT;
    if (moduloId && perms.modulos?.[moduloId] !== true) { window.location.href = homePage; return null; }
    const arrancar = () => { aplicarUI(); observar(); };
    if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", arrancar); } else { arrancar(); }
    return { sesion, perms };
  }
  function puede(accion) { return perms?.acciones?.[accion] === true; }
  function exigir(accion) { if (!puede(accion)) { toast("No tienes permiso para: " + accion); return false; } return true; }
  function aplicarUI(root) {
    root = root || document;
    root.querySelectorAll("[data-permiso]").forEach((el) => {
      const accion = el.getAttribute("data-permiso");
      if (!puede(accion)) { el.style.display = "none"; el.setAttribute("disabled", "true"); }
    });
  }
  function observar() {
    const obs = new MutationObserver(() => aplicarUI());
    obs.observe(document.body, { childList: true, subtree: true });
  }
  return { init, puede, exigir, aplicarUI };
})();

// Inicialización: lee el módulo desde <body data-modulo="..."> (mismo momento de ejecución que antes)
Permisos.init(document.body.dataset.modulo);
