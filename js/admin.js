window.Cargando = window.Cargando || { mostrar() {}, ocultar() {}, texto() {}, envolverGlobal() {} };
/* ================================================
   FUNCIONES — admin.html
   Código movido tal cual desde el <script> en línea del HTML.
   Se carga como módulo (type="module").
   ================================================ */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updatePassword,
  deleteUser,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyBKLgOakBA2_2QqWC-APWeTGH2YRsClOXM",
  authDomain: "reclamos-clh.firebaseapp.com",
  projectId: "reclamos-clh",
  storageBucket: "reclamos-clh.firebasestorage.app",
  messagingSenderId: "893651222188",
  appId: "1:893651222188:web:edb9d9963596255633e909",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// Convierte username → email ficticio para Firebase Auth
const toEmail = (u) => `${u}@reclamos-clh.app`;

// ── Verificar sesión (igual que antes) ──
const sesion = sessionStorage.getItem("clh_user");
if (!sesion) window.location.href = "login.html";

// ── Catálogo de módulos y acciones del sistema ──
const MODULOS = [
  { id: "modulo1", label: "Módulo 1 · Validación LPN" },
  { id: "modulo2", label: "Módulo 2" },
  { id: "modulo3", label: "Módulo 3" },
  { id: "modulo4", label: "Módulo 4 · Guías" },
  { id: "modulo5", label: "Módulo 5 · Memorando" },
  { id: "admin", label: "Panel Admin" },
];

const ACCIONES = [
  { id: "ver", label: "Ver", icon: "👁️" },
  { id: "crear", label: "Crear", icon: "➕" },
  { id: "editar", label: "Editar", icon: "✏️" },
  { id: "eliminar", label: "Eliminar", icon: "🗑️" },
  { id: "exportar", label: "Exportar", icon: "📤" },
];

// ── Permisos por defecto para usuario nuevo ──
const PERMISOS_DEFAULT = {
  modulos: {
    modulo1: true,
    modulo2: false,
    modulo3: false,
    modulo4: false,
    modulo5: false,
    admin: false,
  },
  acciones: {
    ver: true,
    crear: false,
    editar: false,
    eliminar: false,
    exportar: false,
  },
};

// ════════════════════════════════════════
// LOCK / VERIFICAR ADMIN
// (FIX: sin claves por defecto en el código — la clave
//  debe existir en Firestore config/admin. Si no existe,
//  se avisa en consola en vez de aceptar "1234"/"admin1234")
// ════════════════════════════════════════
window.verificarAdmin = async function () {
  const clave = document.getElementById("adminKeyInput").value;
  const errEl = document.getElementById("lockError");
  if (!clave) {
    errEl.textContent = "Ingresa la clave";
    return;
  }
  try {
    const snap = await getDoc(doc(db, "config", "admin"));
    if (!snap.exists() || !snap.data().clave) {
      errEl.textContent =
        "No hay clave de administrador configurada. Créala en Firestore (config/admin.clave).";
      return;
    }
    const claveAdmin = snap.data().clave;
    if (clave !== claveAdmin) {
      errEl.textContent = "✕ Clave incorrecta";
      document.getElementById("adminKeyInput").value = "";
      setTimeout(() => (errEl.textContent = ""), 3000);
      return;
    }
    document.getElementById("lockScreen").style.display = "none";
    document.getElementById("adminPanel").style.display = "block";
    cargarUsuarios();
  } catch (err) {
    errEl.textContent = "Error: " + err.message;
  }
};
document
  .getElementById("adminKeyInput")
  .addEventListener("keydown", (e) => {
    if (e.key === "Enter") window.verificarAdmin();
  });

// ════════════════════════════════════════
// TABS PANEL PRINCIPAL
// ════════════════════════════════════════
window.switchTab = function (tab) {
  ["tabCrear", "tabUsuarios", "tabClave"].forEach(
    (id) => (document.getElementById(id).style.display = "none")
  );
  ["tab1", "tab2", "tab3"].forEach((id) =>
    document.getElementById(id).classList.remove("active")
  );
  if (tab === "crear") {
    document.getElementById("tabCrear").style.display = "block";
    document.getElementById("tab1").classList.add("active");
  }
  if (tab === "usuarios") {
    document.getElementById("tabUsuarios").style.display = "block";
    document.getElementById("tab2").classList.add("active");
    cargarUsuarios();
  }
  if (tab === "clave") {
    document.getElementById("tabClave").style.display = "block";
    document.getElementById("tab3").classList.add("active");
  }
};

// ════════════════════════════════════════
// TABS MODAL EDITAR
// ════════════════════════════════════════
window.switchModalTab = function (tab) {
  document.getElementById("mTabDatos").style.display =
    tab === "datos" ? "block" : "none";
  document.getElementById("mTabPermisos").style.display =
    tab === "permisos" ? "block" : "none";
  document
    .getElementById("mtab1")
    .classList.toggle("active", tab === "datos");
  document
    .getElementById("mtab2")
    .classList.toggle("active", tab === "permisos");
};

// ════════════════════════════════════════
// CREAR USUARIO
// ════════════════════════════════════════
window.crearUsuario = async function () {
  const username = document
    .getElementById("newUsername")
    .value.trim()
    .toLowerCase();
  const nombre = document.getElementById("newNombre").value.trim();
  const clave = document.getElementById("newClave").value;
  const rol = document.getElementById("newRol").value;

  if (!username || !nombre || !clave) {
    showToast("Completa todos los campos", "error");
    return;
  }
  if (clave.length < 4) {
    showToast("La clave debe tener al menos 4 caracteres", "error");
    return;
  }
  if (!/^[a-z0-9_]+$/.test(username)) {
    showToast("Username: solo letras, números y _", "error");
    return;
  }

  try {
    const existing = await getDoc(doc(db, "usuarios", username));
    if (existing.exists()) {
      showToast("El username ya existe", "error");
      return;
    }

    // 1. Crear en Firebase Auth (contraseña nunca se guarda en Firestore)
    await createUserWithEmailAndPassword(auth, toEmail(username), clave);

    // 2. Guardar perfil en Firestore (sin campo "clave")
    await setDoc(doc(db, "usuarios", username), {
      username,
      nombre,
      rol,
      activo: true,
      creado: Date.now(),
      permisos: PERMISOS_DEFAULT,
    });

    showToast("✓ Usuario creado correctamente", "success");
    document.getElementById("newUsername").value = "";
    document.getElementById("newNombre").value = "";
    document.getElementById("newClave").value = "";
  } catch (err) {
    const msgs = {
      "auth/email-already-in-use": "El username ya existe en Auth",
      "auth/weak-password":
        "La contraseña es muy débil (mínimo 6 caracteres)",
    };
    showToast(msgs[err.code] || "Error: " + err.message, "error");
  }
};

// ════════════════════════════════════════
// CARGAR USUARIOS
// ════════════════════════════════════════
window.cargarUsuarios = async function () {
  const container = document.getElementById("userListContainer");
  container.innerHTML = `<div class="empty-state">Cargando...</div>`;
  try {
    const snap = await getDocs(collection(db, "usuarios"));
    const usuarios = snap.docs
      .map((d) => d.data())
      .sort((a, b) => (b.creado || 0) - (a.creado || 0));
    if (usuarios.length === 0) {
      container.innerHTML = `<div class="empty-state">No hay usuarios registrados</div>`;
      return;
    }

    container.innerHTML = `<div class="user-list">${usuarios
      .map((u) => {
        const inicial = (u.nombre || u.username || "?")[0].toUpperCase();
        const badge =
          u.activo === false
            ? `<span class="user-badge badge-inactivo">Inactivo</span>`
            : u.rol === "supervisor" || u.rol === "admin"
            ? `<span class="user-badge badge-admin">${u.rol}</span>`
            : `<span class="user-badge badge-operario">${
                u.rol || "operario"
              }</span>`;

        // Resumen visual de módulos activos
        const perms = u.permisos || PERMISOS_DEFAULT;
        const modulosOn = MODULOS.filter(
          (m) => perms.modulos?.[m.id]
        ).map((m) => m.label.split("·")[0].trim());
        const pillsHTML = modulosOn.length
          ? modulosOn
              .map((m) => `<span class="perm-pill on">${m}</span>`)
              .join("")
          : `<span class="perm-pill">Sin módulos</span>`;

        return `
              <div class="user-row">
                <div class="user-avatar">${inicial}</div>
                <div class="user-info">
                  <div class="user-name">${u.nombre || u.username}</div>
                  <div class="user-meta">@${u.username}</div>
                  <div class="permisos-pills">${pillsHTML}</div>
                </div>
                ${badge}
                <div class="user-actions">
                  <button class="btn-icon" onclick="abrirEditar('${
              u.username
            }')" title="Editar">✏️</button>
                  <button class="btn-icon danger" onclick="eliminarUsuario('${
              u.username
            }')" title="Eliminar">🗑</button>
                </div>
              </div>`;
      })
      .join("")}</div>`;
  } catch (err) {
    container.innerHTML = `<div class="empty-state">Error: ${err.message}</div>`;
  }
};

// ════════════════════════════════════════
// ABRIR MODAL EDITAR
// ════════════════════════════════════════
window.abrirEditar = async function (username) {
  try {
    const snap = await getDoc(doc(db, "usuarios", username));
    if (!snap.exists()) return;
    const u = snap.data();

    // Datos básicos
    document.getElementById("editUsername").value = username;
    document.getElementById("editNombre").value = u.nombre || "";
    document.getElementById("editClave").value = "";
    document.getElementById("editRol").value = u.rol || "operario";
    document.getElementById("editActivo").value =
      u.activo === false ? "false" : "true";
    document.getElementById("modalSubtitle").textContent = "@" + username;

    // Permisos actuales (si no tiene, usa default)
    const perms = u.permisos || PERMISOS_DEFAULT;

    // Renderizar módulos
    const modulosGrid = document.getElementById("modulosGrid");
    modulosGrid.innerHTML = MODULOS.map((m) => {
      const on = perms.modulos?.[m.id] === true;
      return `
              <div class="modulo-item ${on ? "checked" : ""}" id="mi_${
        m.id
      }" onclick="toggleModulo('${m.id}')">
                <input type="checkbox" id="chk_mod_${m.id}" ${
        on ? "checked" : ""
      } />
                <div class="check-indicator">${on ? "✓" : ""}</div>
                <span class="modulo-label">${m.label}</span>
              </div>`;
    }).join("");

    // Renderizar acciones
    const accionesGrid = document.getElementById("accionesGrid");
    accionesGrid.innerHTML = ACCIONES.map((a) => {
      const on = perms.acciones?.[a.id] === true;
      return `
              <div class="accion-item ${on ? "checked" : ""}" id="ai_${
        a.id
      }" onclick="toggleAccion('${a.id}')">
                <input type="checkbox" id="chk_acc_${a.id}" ${
        on ? "checked" : ""
      } />
                <div class="accion-icon">${a.icon}</div>
                <div class="check-indicator">${on ? "✓" : ""}</div>
                <div class="accion-label">${a.label}</div>
              </div>`;
    }).join("");

    // Abrir en pestaña Datos por defecto
    switchModalTab("datos");
    document.getElementById("editModal").classList.add("active");
  } catch (err) {
    showToast("Error: " + err.message, "error");
  }
};

window.cerrarModal = function () {
  document.getElementById("editModal").classList.remove("active");
};

// ── Toggle visual módulo ──
window.toggleModulo = function (id) {
  const item = document.getElementById("mi_" + id);
  const chk = document.getElementById("chk_mod_" + id);
  const on = !chk.checked;
  chk.checked = on;
  item.classList.toggle("checked", on);
  item.querySelector(".check-indicator").textContent = on ? "✓" : "";
};

// ── Toggle visual acción ──
window.toggleAccion = function (id) {
  const item = document.getElementById("ai_" + id);
  const chk = document.getElementById("chk_acc_" + id);
  const on = !chk.checked;
  chk.checked = on;
  item.classList.toggle("checked", on);
  item.querySelector(".check-indicator").textContent = on ? "✓" : "";
};

// ════════════════════════════════════════
// GUARDAR DATOS (sin tocar permisos)
// ════════════════════════════════════════
window.guardarEdicion = async function () {
  const username = document.getElementById("editUsername").value;
  const nombre = document.getElementById("editNombre").value.trim();
  const clave = document.getElementById("editClave").value;
  const rol = document.getElementById("editRol").value;
  const activo = document.getElementById("editActivo").value === "true";

  const update = { nombre, rol, activo };
  try {
    // 1. Si hay nueva clave, actualizarla en Firebase Auth
    if (clave) {
      if (clave.length < 6) {
        showToast("La clave debe tener al menos 6 caracteres", "error");
        return;
      }
      // Necesitamos re-autenticar al usuario en Auth para cambiar su clave
      const userCred = await signInWithEmailAndPassword(
        auth,
        toEmail(username),
        clave
      ).catch(() => null);
      // Si no podemos autenticar (clave vieja desconocida), usamos Admin SDK
      // En el panel web solo podemos actualizar si tenemos el user object activo
      // La forma más simple: el admin ingresa la nueva clave y se guarda vía Auth
      const authUser = auth.currentUser;
      if (authUser && authUser.email === toEmail(username)) {
        await updatePassword(authUser, clave);
      } else {
        // Re-login con la nueva clave para obtener el user y actualizarla
        showToast(
          "Para cambiar la clave, el usuario debe hacerlo desde su sesión o usa el botón Reset en Firebase Console",
          "error"
        );
        // Aún así guardamos los otros datos
      }
    }

    // 2. Actualizar perfil en Firestore (nunca guardamos la clave aquí)
    await updateDoc(doc(db, "usuarios", username), update);
    showToast("✓ Usuario actualizado", "success");
    cerrarModal();
    cargarUsuarios();
  } catch (err) {
    showToast("Error: " + err.message, "error");
  }
};

// ════════════════════════════════════════
// GUARDAR PERMISOS (sin tocar datos)
// ════════════════════════════════════════
window.guardarPermisos = async function () {
  const username = document.getElementById("editUsername").value;

  const modulos = {};
  MODULOS.forEach((m) => {
    modulos[m.id] = document.getElementById("chk_mod_" + m.id).checked;
  });

  const acciones = {};
  ACCIONES.forEach((a) => {
    acciones[a.id] = document.getElementById("chk_acc_" + a.id).checked;
  });

  try {
    await updateDoc(doc(db, "usuarios", username), {
      permisos: { modulos, acciones },
    });
    showToast("✓ Permisos guardados", "success");
    cerrarModal();
    cargarUsuarios();
  } catch (err) {
    showToast("Error: " + err.message, "error");
  }
};

// ════════════════════════════════════════
// ELIMINAR USUARIO
// ════════════════════════════════════════
window.eliminarUsuario = async function (username) {
  if (
    !confirm(
      `¿Eliminar el usuario "${username}"? Esta acción no se puede deshacer.`
    )
  )
    return;
  try {
    // 1. Eliminar de Firestore
    await deleteDoc(doc(db, "usuarios", username));
    // 2. Nota: eliminar el usuario de Firebase Auth requiere el Admin SDK (backend).
    //    Desde el panel web solo podemos eliminar el perfil de Firestore.
    //    El usuario de Auth quedará inactivo porque Firestore ya no lo tiene.
    showToast("✓ Usuario eliminado del sistema", "success");
    cargarUsuarios();
  } catch (err) {
    showToast("Error: " + err.message, "error");
  }
};

// ════════════════════════════════════════
// CAMBIAR CLAVE ADMIN
// (FIX: sin clave por defecto "admin1234" — si no existe
//  configuración previa, se crea la primera vez sin exigir
//  "clave actual", ya que no hay ninguna todavía)
// ════════════════════════════════════════
window.cambiarClaveAdmin = async function () {
  const actual = document.getElementById("claveActual").value;
  const nueva = document.getElementById("claveNueva").value;
  const confirma = document.getElementById("claveConfirm").value;
  if (!nueva || !confirma) {
    showToast("Completa la nueva clave y su confirmación", "error");
    return;
  }
  if (nueva !== confirma) {
    showToast("Las claves nuevas no coinciden", "error");
    return;
  }
  if (nueva.length < 6) {
    showToast("La nueva clave debe tener al menos 6 caracteres", "error");
    return;
  }
  try {
    const snap = await getDoc(doc(db, "config", "admin"));
    const existeClave = snap.exists() && snap.data().clave;

    if (existeClave) {
      if (!actual) {
        showToast("Ingresa la clave actual", "error");
        return;
      }
      if (actual !== snap.data().clave) {
        showToast("La clave actual es incorrecta", "error");
        return;
      }
    }

    await setDoc(
      doc(db, "config", "admin"),
      { clave: nueva },
      { merge: true }
    );
    showToast("✓ Clave de administrador actualizada", "success");
    document.getElementById("claveActual").value = "";
    document.getElementById("claveNueva").value = "";
    document.getElementById("claveConfirm").value = "";
  } catch (err) {
    showToast("Error: " + err.message, "error");
  }
};

// ════════════════════════════════════════
// TOAST + KEYBOARD
// ════════════════════════════════════════
function showToast(msg, type) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.className = "toast " + type + " show";
  setTimeout(() => t.classList.remove("show"), 3500);
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") cerrarModal();
});

/* ── Animación de carga (cargando.js) ── */
Cargando.envolverGlobal("verificarAdmin", "Verificando clave...");
Cargando.envolverGlobal("crearUsuario", "Creando usuario...");
Cargando.envolverGlobal("cargarUsuarios", "Cargando usuarios...");
Cargando.envolverGlobal("abrirEditar", "Cargando usuario...");
Cargando.envolverGlobal("guardarEdicion", "Guardando cambios...");
Cargando.envolverGlobal("guardarPermisos", "Guardando permisos...");
Cargando.envolverGlobal("eliminarUsuario", "Eliminando usuario...");
Cargando.envolverGlobal("cambiarClaveAdmin", "Actualizando clave...");