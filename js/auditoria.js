window.Cargando = window.Cargando || { mostrar() {}, ocultar() {}, texto() {}, envolverGlobal() {} };
/* ================================================
   FUNCIONES — auditoria.html
   Código movido tal cual desde el <script> en línea del HTML.
   Se carga como módulo (type="module").
   ================================================ */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  collection,
  getDocs,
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

if (!sessionStorage.getItem("clh_user")) {
  window.location.href = "login.html";
}

let todosLosEventos = [];

async function cargar() {
  Cargando.mostrar("Cargando auditoría...");
  try { await cargarInterno(); } finally { Cargando.ocultar(); }
}
async function cargarInterno() {
  const el = document.getElementById("listaAuditoria");
  el.innerHTML = `<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>`;
  try {
    const snap = await getDocs(collection(db, "auditoria"));
    todosLosEventos = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    todosLosEventos.sort((a, b) => b.timestamp - a.timestamp);

    // Llenar select de usuarios
    const usuarios = [
      ...new Set(todosLosEventos.map((e) => e.usuario).filter(Boolean)),
    ];
    const sel = document.getElementById("filterUsuario");
    usuarios.forEach((u) => {
      const opt = document.createElement("option");
      opt.value = u;
      opt.textContent = u;
      sel.appendChild(opt);
    });

    renderEventos();
  } catch (err) {
    el.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><p>${err.message}</p></div>`;
  }
}

function filtrar() {
  const q = document
    .getElementById("searchInput")
    .value.trim()
    .toLowerCase();
  const accion = document.getElementById("filterAccion").value;
  const usuario = document.getElementById("filterUsuario").value;
  return todosLosEventos.filter((e) => {
    const matchQ =
      !q ||
      [e.guiaId, e.usuario, e.nombreUsuario, e.accion, e.detalle]
        .map((v) => (v || "").toLowerCase())
        .some((v) => v.includes(q));
    const matchA = !accion || e.accion === accion;
    const matchU = !usuario || e.usuario === usuario;
    return matchQ && matchA && matchU;
  });
}

function renderEventos(eventos = filtrar()) {
  const el = document.getElementById("listaAuditoria");
  document.getElementById(
    "contador"
  ).textContent = `Eventos: ${eventos.length}`;
  if (!eventos.length) {
    el.innerHTML = `<div class="empty-state"><div class="empty-icon">🔍</div><p>Sin resultados</p></div>`;
    return;
  }
  el.innerHTML = `<div class="audit-list">${eventos
    .map((e, i) => {
      const hasDiff = e.datosAntes || e.datosDespues;
      return `
          <div class="audit-row" onclick="toggleDiff('diff-${i}')">
            <div class="audit-row-top">
              <span class="badge badge-${e.accion}">${e.accion}</span>
              <span class="audit-guia">${e.guiaId || "—"}</span>
              <span class="audit-user">👤 ${
          e.nombreUsuario || e.usuario || "—"
        }</span>
              <span class="audit-rol">${e.rol || "—"}</span>
              <span class="audit-time">${e.fechaHora || "—"}</span>
            </div>
            <div class="audit-detail">${e.detalle || ""}</div>
            ${
        hasDiff
          ? `
            <div class="audit-diff" id="diff-${i}">
              <div class="diff-title">Detalle del cambio · click para colapsar</div>
              <div class="diff-cols">
                <div>
                  <div class="diff-col-title antes">Antes</div>
                  ${renderDiffFields(e.datosAntes)}
                </div>
                <div>
                  <div class="diff-col-title despues">Después</div>
                  ${renderDiffFields(e.datosDespues, e.datosAntes)}
                </div>
              </div>
            </div>`
          : ""
      }
          </div>`;
    })
    .join("")}</div>`;
}

function renderDiffFields(datos, comparar = null) {
  if (!datos)
    return `<div class="diff-field"><div class="diff-value" style="color:var(--text-muted)">—</div></div>`;
  return Object.entries(datos)
    .map(([k, v]) => {
      const cambio = comparar && comparar[k] !== v;
      return `<div class="diff-field">
            <div class="diff-label">${k}</div>
            <div class="diff-value ${cambio ? "diff-changed" : ""}">${
        v === null
          ? "sin imagen"
          : v === true
          ? "sí"
          : v === false
          ? "no"
          : v || "—"
      }</div>
          </div>`;
    })
    .join("");
}

window.toggleDiff = function (id) {
  const el = document.getElementById(id);
  if (el) el.classList.toggle("open");
};

window.exportarExcel = function () {
  if (!Permisos.exigir('exportar')) return;
  const eventos = filtrar();
  if (!eventos.length) {
    alert("No hay eventos para exportar");
    return;
  }
  const datos = eventos.map((e) => ({
    "Fecha/Hora": e.fechaHora || "",
    Acción: e.accion || "",
    Guía: e.guiaId || "",
    Usuario: e.usuario || "",
    Nombre: e.nombreUsuario || "",
    Rol: e.rol || "",
    Detalle: e.detalle || "",
    Antes: e.datosAntes ? JSON.stringify(e.datosAntes) : "",
    Después: e.datosDespues ? JSON.stringify(e.datosDespues) : "",
  }));
  const hoja = XLSX.utils.json_to_sheet(datos);
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, "Auditoría");
  XLSX.writeFile(libro, "Auditoria_Guias.xlsx");
};

document
  .getElementById("searchInput")
  .addEventListener("input", () => renderEventos());
document
  .getElementById("filterAccion")
  .addEventListener("change", () => renderEventos());
document
  .getElementById("filterUsuario")
  .addEventListener("change", () => renderEventos());

cargar();