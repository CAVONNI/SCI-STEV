window.Cargando = window.Cargando || { mostrar() {}, ocultar() {}, texto() {}, envolverGlobal() {} };
/* ================================================
   FUNCIONES — buscar_guia.html
   Código movido tal cual desde el <script> en línea del HTML.
   Se carga como módulo (type="module").
   ================================================ */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  collection,
  getDocs,
  doc,
  deleteDoc,
  updateDoc,
  addDoc,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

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

const sesionRaw = sessionStorage.getItem("clh_user");
if (!sesionRaw) {
  window.location.href = "login.html";
}
const sesion = sesionRaw ? JSON.parse(sesionRaw) : null;

const searchInput = document.getElementById("searchInput");
const resultadoEl = document.getElementById("resultado");
const contadorEl = document.getElementById("contador");
let todosLosDatos = [];

// ── Auditoría centralizada ──
async function auditar({
  accion,
  guiaId,
  datosAntes = null,
  datosDespues = null,
  detalle = "",
}) {
  try {
    await addDoc(collection(db, "auditoria"), {
      accion,
      modulo: "guias",
      guiaId,
      datosAntes,
      datosDespues,
      detalle,
      usuario: sesion?.username || "—",
      nombreUsuario: sesion?.nombre || sesion?.username || "—",
      rol: sesion?.rol || "—",
      timestamp: Date.now(),
      fechaHora: new Date().toLocaleString("es-CO"),
    });
  } catch (e) {
    console.warn("Auditoría fallida:", e.message);
  }
}

window.exportarExcel = function () {
  if (!Permisos.exigir('exportar')) return;
  if (!todosLosDatos.length) {
    alert("No hay registros para exportar.");
    return;
  }
  const datos = todosLosDatos.map((r) => ({
    Guía: r.guia,
    Fecha: r.fecha || "",
    "Recibido por": r.recibidoPor || "",
    "Ingresado por": r.ingresadoPor || "",
    Nota: r.nota || "",
  }));
  const hoja = XLSX.utils.json_to_sheet(datos);
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, "Historial Guías");
  XLSX.writeFile(libro, "Historial_Guias.xlsx");
};

async function cargarDatos() {
  Cargando.mostrar("Cargando guías...");
  try { await cargarDatosInterno(); } finally { Cargando.ocultar(); }
}
async function cargarDatosInterno() {
  resultadoEl.innerHTML = `<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>`;
  try {
    const snap = await getDocs(collection(db, "guias"));
    todosLosDatos = snap.docs.map((d) => d.data());
    todosLosDatos.sort((a, b) => b.timestamp - a.timestamp);
    renderAll();
  } catch (err) {
    contadorEl.textContent = "Error al cargar";
    resultadoEl.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><p>${err.message}</p></div>`;
  }
}

function formatFecha(f) {
  if (!f) return "—";
  const [y, m, d] = f.split("-");
  return `${d}/${m}/${y}`;
}

function renderAll(datos = todosLosDatos) {
  contadorEl.textContent = `Registros: ${datos.length}`;
  if (!datos.length) {
    resultadoEl.innerHTML = `<div class="empty-state"><div class="empty-icon">📦</div><p>No hay registros aún</p></div>`;
    return;
  }
  resultadoEl.innerHTML = `<div class="records-list">${datos
    .map(
      (r) => `
          <div class="record-row" onclick="mostrarDetalle('${r.guia}')">
            <div style="flex:1;min-width:0;">
              <div class="rr-guia">${r.guia}</div>
              <div class="rr-name">${r.recibidoPor}</div>
              ${
          r.ingresadoPor
            ? `<div class="rr-by">↑ ${r.ingresadoPor}</div>`
            : ""
        }
            </div>
            <div class="rr-date">${formatFecha(r.fecha)}</div>
            <div class="rr-arrow">›</div>
          </div>`
    )
    .join("")}</div>`;
}

window.mostrarDetalle = async function (guia) {
  const r = todosLosDatos.find((d) => d.guia === guia);
  if (!r) return;

  // ✅ AUDITORÍA: CONSULTAR
  await auditar({
    accion: "CONSULTAR",
    guiaId: guia,
    detalle: `Guía ${guia} consultada`,
  });

  const imgHTML = r.imagenURL
    ? `<img class="result-image" src="${r.imagenURL}" alt="Imagen"/>`
    : `<div class="no-image">Sin imagen adjunta</div>`;

  resultadoEl.innerHTML = `
          <div class="result-card">
            ${imgHTML}
            <div class="result-body">
              <div class="result-field full">
                <span class="rf-label">Número de Guía</span>
                <span class="rf-value guia-val">${r.guia}</span>
              </div>
              <div class="result-field">
                <span class="rf-label">Fecha</span>
                <span class="rf-value">${formatFecha(r.fecha)}</span>
              </div>
              <div class="result-field">
                <span class="rf-label">Recibido por</span>
                <span class="rf-value">${r.recibidoPor}</span>
              </div>
              <div class="result-field full">
                <span class="rf-label">Ingresado por</span>
                <span class="rf-value ingresado-val">👤 ${
            r.ingresadoPor || "—"
          }</span>
              </div>
              <div class="result-field full">
                <span class="rf-label">Nota</span>
                <span class="rf-value nota-val">${r.nota || "—"}</span>
              </div>
            </div>
            <div class="result-actions">
              <button class="btn-edit" data-permiso="editar" onclick="abrirEditar('${
          r.guia
        }')">✏ &nbsp;Editar</button>
              <button class="btn-delete" data-permiso="eliminar" onclick="eliminarGuia('${
          r.guia
        }')">✕ &nbsp;Eliminar</button>
            </div>
          </div>
          <button onclick="renderAll();searchInput.value=''"
            style="margin-top:14px;width:100%;padding:10px;background:transparent;border:1px solid var(--border);color:var(--text-muted);border-radius:var(--radius-sm);font-family:var(--font-mono);font-size:11px;letter-spacing:2px;text-transform:uppercase;cursor:pointer;transition:all 0.2s"
            onmouseover="this.style.borderColor='var(--border-strong)';this.style.color='var(--accent)'"
            onmouseout="this.style.borderColor='var(--border)';this.style.color='var(--text-muted)'">
            ← Volver a todos
          </button>`;
  Permisos.aplicarUI(resultadoEl);
};

// ── Editar ──
window.abrirEditar = function (guia) {
  if (!Permisos.exigir('editar')) return;
  const r = todosLosDatos.find((d) => d.guia === guia);
  if (!r) return;
  document.getElementById("editGuiaId").value = guia;
  document.getElementById("editGuia").value = guia;
  document.getElementById("editFecha").value = r.fecha || "";
  document.getElementById("editRecibidoPor").value = r.recibidoPor || "";
  document.getElementById("editNota").value = r.nota || "";
  document.getElementById("editModal").classList.add("active");
};

window.cerrarModal = function () {
  document.getElementById("editModal").classList.remove("active");
};

window.guardarEdicion = async function () {
  if (!Permisos.exigir('editar')) return;
  const guia = document.getElementById("editGuiaId").value;
  const fecha = document.getElementById("editFecha").value;
  const recibidoPor = document
    .getElementById("editRecibidoPor")
    .value.trim();
  const nota = document.getElementById("editNota").value.trim();
  if (!fecha || !recibidoPor) {
    showToast("Completa los campos obligatorios", "error");
    return;
  }

  const antes = todosLosDatos.find((d) => d.guia === guia);
  const datosAntes = antes
    ? {
        fecha: antes.fecha,
        recibidoPor: antes.recibidoPor,
        nota: antes.nota,
      }
    : null;
  const datosDespues = { fecha, recibidoPor, nota };

  try {
    await updateDoc(doc(db, "guias", guia), {
      fecha,
      recibidoPor,
      nota,
      ultimaEdicion: Date.now(),
      editadoPor: sesion?.nombre || sesion?.username || "—",
      editadoPorUsername: sesion?.username || "—",
    });

    // ✅ AUDITORÍA: EDITAR
    await auditar({
      accion: "EDITAR",
      guiaId: guia,
      datosAntes,
      datosDespues,
      detalle: `Guía ${guia} editada`,
    });

    // Actualizar cache local
    const idx = todosLosDatos.findIndex((d) => d.guia === guia);
    if (idx >= 0)
      Object.assign(todosLosDatos[idx], { fecha, recibidoPor, nota });

    showToast("✓ Registro actualizado", "success");
    cerrarModal();
    mostrarDetalle(guia);
  } catch (err) {
    showToast("Error: " + err.message, "error");
  }
};

// ── Eliminar ──
window.eliminarGuia = async function (guia) {
  if (!Permisos.exigir('eliminar')) return;
  if (!confirm(`¿Eliminar el registro de la guía ${guia}?`)) return;
  const antes = todosLosDatos.find((d) => d.guia === guia);
  try {
    await deleteDoc(doc(db, "guias", guia));

    // ✅ AUDITORÍA: ELIMINAR
    await auditar({
      accion: "ELIMINAR",
      guiaId: guia,
      datosAntes: antes
        ? {
            guia: antes.guia,
            fecha: antes.fecha,
            recibidoPor: antes.recibidoPor,
            nota: antes.nota,
          }
        : null,
      detalle: `Guía ${guia} eliminada`,
    });

    todosLosDatos = todosLosDatos.filter((r) => r.guia !== guia);
    searchInput.value = "";
    renderAll();
    showToast("✓ Registro eliminado", "success");
  } catch (err) {
    showToast("Error: " + err.message, "error");
  }
};

searchInput.addEventListener("input", function () {
  const q = this.value.trim().toLowerCase();
  if (!q) {
    renderAll();
    return;
  }
  const matches = todosLosDatos.filter((r) =>
    [r.guia, r.recibidoPor, r.nota, r.fecha, r.ingresadoPor]
      .map((v) => (v || "").toLowerCase())
      .some((v) => v.includes(q))
  );
  contadorEl.textContent = `Resultados: ${matches.length}`;
  if (!matches.length) {
    resultadoEl.innerHTML = `<div class="empty-state"><div class="empty-icon">🔍</div><p>No se encontró ninguna guía</p></div>`;
    return;
  }
  if (matches.length === 1) {
    mostrarDetalle(matches[0].guia);
    return;
  }
  renderAll(matches);
});

searchInput.addEventListener("keydown", function (e) {
  if (e.key !== "Enter") return;
  const exacto = todosLosDatos.find((r) =>
    [r.guia, r.recibidoPor, r.nota, r.fecha, r.ingresadoPor]
      .map((v) => (v || "").toLowerCase())
      .some((v) => v.includes(this.value.trim().toLowerCase()))
  );
  if (exacto) mostrarDetalle(exacto.guia);
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") cerrarModal();
});

function showToast(msg, type) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.className = "toast " + type + " show";
  setTimeout(() => t.classList.remove("show"), 3500);
}

cargarDatos();

/* ── Animación de carga (cargando.js) ── */
Cargando.envolverGlobal("mostrarDetalle", "Cargando guía...");
Cargando.envolverGlobal("guardarEdicion", "Guardando cambios...");
Cargando.envolverGlobal("eliminarGuia", "Eliminando registro...");