/* ================================================
   FUNCIONES — index.html
   Código movido tal cual desde el <script> en línea del HTML.
   Script clásico.
   ================================================ */

// ── Verificar sesión ──
const sesionRaw = sessionStorage.getItem("clh_user");
if (!sesionRaw) {
  window.location.href = "login.html";
} else {
  const sesion = JSON.parse(sesionRaw);
  const inicial = (sesion.nombre ||
    sesion.username ||
    "?")[0].toUpperCase();
  document.getElementById("topAvatar").textContent = inicial;
  document.getElementById("topName").textContent =
    sesion.nombre || sesion.username;
  document.getElementById("topRole").textContent =
    sesion.rol || "operario";
}

window.cerrarSesion = function () {
  sessionStorage.removeItem("clh_user");
  window.location.href = "login.html";
};
