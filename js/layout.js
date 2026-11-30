/* ================================================
   LAYOUT — barra lateral compartida
   Muestra el usuario de la sesión (mismos datos que antes
   mostraba el menú principal) y el botón "Salir".
   ================================================ */
(function () {
  var raw = sessionStorage.getItem("clh_user");
  if (raw) {
    try {
      var s = JSON.parse(raw);
      var nombre = s.nombre || s.username || "?";
      var av = document.getElementById("topAvatar");
      var nm = document.getElementById("topName");
      var rl = document.getElementById("topRole");
      if (av) av.textContent = nombre[0].toUpperCase();
      if (nm) nm.textContent = nombre;
      if (rl) rl.textContent = s.rol || "operario";
    } catch (e) {}
  }
  if (!window.cerrarSesion) {
    window.cerrarSesion = function () {
      sessionStorage.removeItem("clh_user");
      window.location.href = "login.html";
    };
  }
})();
