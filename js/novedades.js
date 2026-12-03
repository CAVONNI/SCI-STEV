window.Cargando = window.Cargando || { mostrar() {}, ocultar() {}, texto() {}, envolverGlobal() {} };
/* ================================================
   FUNCIONES — novedades.html
   Código movido tal cual desde el <script> en línea del HTML.
   Script clásico.
   ================================================ */

const firebaseConfig = {
  apiKey: "AIzaSyBKLgOakBA2_2QqWC-APWeTGH2YRsClOXM",
  authDomain: "reclamos-clh.firebaseapp.com",
  projectId: "reclamos-clh",
  storageBucket: "reclamos-clh.firebasestorage.app",
  messagingSenderId: "893651222188",
  appId: "1:893651222188:web:edb9d9963596255633e909",
};
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

const sesionRaw = sessionStorage.getItem("clh_user");
if (!sesionRaw) window.location.href = "login.html";
const sesion = sesionRaw ? JSON.parse(sesionRaw) : {};

const ahora = new Date();
const fechaStr = ahora.toLocaleDateString("es-CO", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const horaStr = ahora.toLocaleTimeString("es-CO", {
  hour: "2-digit",
  minute: "2-digit",
});

document.getElementById("regPor").value =
  sesion.nombre || sesion.username || "—";
document.getElementById("regFecha").value = `${fechaStr} ${horaStr}`;
document.getElementById("sessionLabel").textContent =
  sesion.nombre || sesion.username || "—";

// ══════════════════════════════════════════
// HELPERS LISTAS DINÁMICAS
// ══════════════════════════════════════════

window.addRow = function (listId, placeholder) {
  const list = document.getElementById(listId);
  const row = document.createElement("div");
  row.className = "lista-dinamica-row";
  row.innerHTML = `
          <input type="text" placeholder="${placeholder}" />
          <button type="button" class="btn-remove-row" onclick="removeRow(this)">✕</button>`;
  list.appendChild(row);
  row.querySelector("input").focus();
};

// Fila con dos campos: referencia + descripción (para refs extras)
window.addRowExtra = function (listId, ph1, ph2) {
  const list = document.getElementById(listId);
  const row = document.createElement("div");
  row.className = "lista-dinamica-row";
  row.style.flexDirection = "column";
  row.style.alignItems = "stretch";
  row.style.gap = "6px";
  row.innerHTML = `
          <div style="display:flex;gap:8px;align-items:center">
            <input type="text" placeholder="${ph1}" style="flex:1" />
            <button type="button" class="btn-remove-row" onclick="removeRow(this.closest('.lista-dinamica-row'))">✕</button>
          </div>
          <input type="text" placeholder="${ph2}" style="border-color:rgba(167,139,250,0.2);font-size:11px;padding:8px 12px" />`;
  list.appendChild(row);
  row.querySelector("input").focus();
};

window.removeRow = function (el) {
  const row = el.closest ? el.closest(".lista-dinamica-row") : el;
  const list = row.parentElement;
  if (
    list &&
    list.id === "listaReferencias" &&
    list.children.length === 1
  ) {
    alert("Debe haber al menos una referencia");
    return;
  }
  row.remove();
};

// ── Inicializar primera fila de referencias (después de definir funciones) ──
addRow("listaReferencias", "Referencia del producto");

// Obtener valores de lista simple
function getListValues(listId) {
  return Array.from(
    document.querySelectorAll(`#${listId} .lista-dinamica-row input`)
  )
    .map((i) => i.value.trim())
    .filter((v) => v !== "");
}

// Obtener refs extras (par: ref + descripción)
function getRefsExtras(listId) {
  const rows = document.querySelectorAll(
    `#${listId} .lista-dinamica-row`
  );
  const result = [];
  rows.forEach((row) => {
    const inputs = row.querySelectorAll("input");
    const ref = inputs[0]?.value.trim() || "";
    const desc = inputs[1]?.value.trim() || "";
    if (ref) result.push({ ref, desc });
  });
  return result;
}

// Poblar lista simple
function poblarLista(listId, valores = [], placeholder = "") {
  const list = document.getElementById(listId);
  list.innerHTML = "";
  if (valores.length === 0) valores = [""];
  valores.forEach((v) => {
    const row = document.createElement("div");
    row.className = "lista-dinamica-row";
    row.innerHTML = `
            <input type="text" placeholder="${placeholder}" value="${v}" />
            <button type="button" class="btn-remove-row" onclick="removeRow(this)">✕</button>`;
    list.appendChild(row);
  });
}

// Poblar refs extras
function poblarRefsExtras(listId, panelId, btnTxtId, items = []) {
  const list = document.getElementById(listId);
  list.innerHTML = "";
  if (items.length > 0) {
    document.getElementById(panelId).classList.add("visible");
    document.getElementById(btnTxtId).textContent =
      "— Ocultar referencias extras";
    items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "lista-dinamica-row";
      row.style.flexDirection = "column";
      row.style.alignItems = "stretch";
      row.style.gap = "6px";
      row.innerHTML = `
              <div style="display:flex;gap:8px;align-items:center">
                <input type="text" value="${
            item.ref || ""
          }" placeholder="Referencia sin identificación..." style="flex:1" />
                <button type="button" class="btn-remove-row" onclick="removeRow(this.closest('.lista-dinamica-row'))">✕</button>
              </div>
              <input type="text" value="${
          item.desc || ""
        }" placeholder="Descripción de la referencia..." style="border-color:rgba(167,139,250,0.2);font-size:11px;padding:8px 12px" />`;
      list.appendChild(row);
    });
  }
}

// Poblar subreclamos
function poblarSubreclamos(listId, panelId, btnTxtId, valores = []) {
  const list = document.getElementById(listId);
  list.innerHTML = "";
  if (valores.length > 0) {
    document.getElementById(panelId).classList.add("visible");
    document.getElementById(btnTxtId).textContent =
      "— Ocultar subreclamos";
    valores.forEach((v) => {
      const row = document.createElement("div");
      row.className = "lista-dinamica-row";
      row.innerHTML = `
              <input type="text" value="${v}" placeholder="Ej: SUB-001 o reclamo relacionado" />
              <button type="button" class="btn-remove-row" onclick="removeRow(this)">✕</button>`;
      list.appendChild(row);
    });
  }
}

// Toggle panel opcional
window.togglePanel = function (panelId, btnTxtId, tipo) {
  const panel = document.getElementById(panelId);
  const btnTxt = document.getElementById(btnTxtId);
  const isVisible = panel.classList.toggle("visible");
  if (tipo === "subreclamos") {
    if (isVisible) {
      btnTxt.textContent = "— Ocultar subreclamos";
      if (!panel.querySelector(".lista-dinamica-row")) {
        addRow(
          panel.querySelector(".lista-dinamica").id,
          "Ej: SUB-001 o reclamo relacionado"
        );
      }
    } else {
      btnTxt.textContent = "＋ Agregar subreclamo / reclamo relacionado";
    }
  } else {
    if (isVisible) {
      btnTxt.textContent = "— Ocultar referencias extras";
      if (!panel.querySelector(".lista-dinamica-row")) {
        addRowExtra(
          panel.querySelector(".lista-dinamica").id,
          "Referencia sin identificación...",
          "Descripción de la referencia..."
        );
      }
    } else {
      btnTxt.textContent =
        "＋ Agregar referencias extras (sin identificación)";
    }
  }
};

// ── Nota toggle ──
let notaSeleccionada = "Con nota";
window.seleccionarNota = function (val) {
  notaSeleccionada = val;
  document
    .getElementById("notaConBtn")
    .classList.toggle("selected", val === "Con nota");
  document
    .getElementById("notaSinBtn")
    .classList.toggle("selected", val === "Sin nota");
  const w = document.getElementById("notaDetalleWrap");
  if (val === "Con nota") {
    w.classList.add("visible");
  } else {
    w.classList.remove("visible");
    document.getElementById("notaDetalle").value = "";
  }
};
let notaEditSeleccionada = "Con nota";
window.seleccionarNotaEdit = function (val) {
  notaEditSeleccionada = val;
  document
    .getElementById("editNotaConBtn")
    .classList.toggle("selected", val === "Con nota");
  document
    .getElementById("editNotaSinBtn")
    .classList.toggle("selected", val === "Sin nota");
  const w = document.getElementById("editNotaDetalleWrap");
  if (val === "Con nota") {
    w.classList.add("visible");
  } else {
    w.classList.remove("visible");
    document.getElementById("editNotaDetalle").value = "";
  }
};

// ── Tabs ──
window.switchTab = function (tab) {
  document.getElementById("tabRegistrar").style.display = "none";
  document.getElementById("tabConsultar").style.display = "none";
  document.getElementById("tabReubicar").style.display = "none";
  document.getElementById("tab1").classList.remove("active");
  document.getElementById("tab2").classList.remove("active");
  document.getElementById("tab3").classList.remove("active");
  if (tab === "registrar") {
    document.getElementById("tabRegistrar").style.display = "block";
    document.getElementById("tab1").classList.add("active");
  } else if (tab === "consultar") {
    document.getElementById("tabConsultar").style.display = "block";
    document.getElementById("tab2").classList.add("active");
    cargarNovedades();
  } else {
    document.getElementById("tabReubicar").style.display = "block";
    document.getElementById("tab3").classList.add("active");
    // reset reubicar panel
    document.getElementById("reubPreview").style.display = "none";
    document.getElementById("reubEmpty").style.display = "none";
    document.getElementById("reubOrigen").value = "";
    document.getElementById("reubDestino").value = "";
  }
};

// ── Guardar novedad ──
window.guardarNovedad = async function () {
  if (!Permisos.exigir('crear')) return;
  const reclamo = document.getElementById("reclamo").value.trim();
  const referencias = getListValues("listaReferencias");
  const cantidad = document.getElementById("cantidad").value.trim();
  const observaciones = document
    .getElementById("observaciones")
    .value.trim();
  const ubicacion = document.getElementById("ubicacion").value.trim();
  const notaDetalle =
    notaSeleccionada === "Con nota"
      ? document.getElementById("notaDetalle").value.trim()
      : "";
  const subreclamos = getListValues("listaSubreclamos");
  const refsExtras = getRefsExtras("listaRefsExtras");

  if (!reclamo || referencias.length === 0 || !cantidad) {
    showToast("Completa los campos obligatorios", "error");
    return;
  }

  const btn = document.getElementById("btnGuardar");
  btn.disabled = true;
  btn.classList.add("loading");
  btn.querySelector(".btn-text").textContent = "Guardando...";

  const ts = Date.now();
  const fechaHoraCompleta = new Date(ts).toLocaleString("es-CO");

  try {
    await db.collection("novedades").add({
      reclamo,
      referencia: referencias[0], // primera para compatibilidad
      referencias, // lista completa
      subreclamos,
      cantidad,
      nota: notaSeleccionada,
      notaDetalle,
      observaciones,
      ubicacion,
      refsExtras,
      registradoPor: sesion.nombre || sesion.username || "—",
      registradoPorUsername: sesion.username || "—",
      rol: sesion.rol || "—",
      timestamp: ts,
      fechaRegistro: fechaStr,
      horaRegistro: horaStr,
      fechaHoraCompleta,
    });
    showToast("✓ Novedad registrada correctamente", "success");
    // Limpiar formulario
    document.getElementById("reclamo").value = "";
    document.getElementById("cantidad").value = "";
    document.getElementById("observaciones").value = "";
    document.getElementById("ubicacion").value = "";
    document.getElementById("notaDetalle").value = "";
    poblarLista("listaReferencias", [""], "Referencia del producto");
    document.getElementById("listaSubreclamos").innerHTML = "";
    document.getElementById("listaRefsExtras").innerHTML = "";
    document
      .getElementById("panelSubreclamo")
      .classList.remove("visible");
    document
      .getElementById("panelRefsExtras")
      .classList.remove("visible");
    document.getElementById("btnSubreclamoTxt").textContent =
      "＋ Agregar subreclamo / reclamo relacionado";
    document.getElementById("btnRefsExtrasTxt").textContent =
      "＋ Agregar referencias extras (sin identificación)";
    seleccionarNota("Con nota");
    const n = new Date();
    document.getElementById("regFecha").value = `${n.toLocaleDateString(
      "es-CO",
      { day: "2-digit", month: "2-digit", year: "numeric" }
    )} ${n.toLocaleTimeString("es-CO", {
      hour: "2-digit",
      minute: "2-digit",
    })}`;
  } catch (err) {
    showToast("Error: " + err.message, "error");
  } finally {
    btn.disabled = false;
    btn.classList.remove("loading");
    btn.querySelector(".btn-text").textContent = "Registrar Novedad";
  }
};

// ── Cargar novedades ──
let todasLasNovedades = [];

async function cargarNovedades() {
  Cargando.mostrar("Cargando novedades...");
  try { await cargarNovedadesInterno(); } finally { Cargando.ocultar(); }
}
async function cargarNovedadesInterno() {
  const el = document.getElementById("listaNovedades");
  el.innerHTML = `<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>`;
  document.getElementById("detalleNovedad").innerHTML = "";
  document.getElementById("contador").style.display = "none";
  try {
    const snap = await db
      .collection("novedades")
      .orderBy("timestamp", "desc")
      .get();
    todasLasNovedades = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

    const usuarios = [
      ...new Set(
        todasLasNovedades
          .map((n) => n.registradoPorUsername)
          .filter(Boolean)
      ),
    ];
    const sel = document.getElementById("filterUsuario");
    sel.innerHTML = `<option value="">Todos los usuarios</option>`;
    usuarios.forEach((u) => {
      const o = document.createElement("option");
      o.value = u;
      o.textContent = u;
      sel.appendChild(o);
    });
    renderLista();
  } catch (err) {
    el.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><p>${err.message}</p></div>`;
  }
}

function filtrar() {
  const q = (document.getElementById("searchInput").value || "")
    .trim()
    .toLowerCase();
  const nota = document.getElementById("filterNota").value;
  const usuario = document.getElementById("filterUsuario").value;
  return todasLasNovedades.filter((n) => {
    // Busca en reclamo, subreclamos, todas las referencias, y demás campos
    const subrText = (n.subreclamos || []).join(" ");
    const refsText = (n.referencias || [n.referencia || ""]).join(" ");
    const refsExtrasText = (n.refsExtras || [])
      .map((r) => `${r.ref} ${r.desc}`)
      .join(" ");
    const mq =
      !q ||
      [
        n.reclamo,
        n.referencia,
        refsText,
        subrText,
        n.cantidad,
        n.observaciones,
        n.registradoPor,
        n.nota,
        n.notaDetalle,
        n.ubicacion,
        refsExtrasText,
      ]
        .map((v) => (v || "").toLowerCase())
        .some((v) => v.includes(q));
    const mn = !nota || n.nota === nota;
    const mu = !usuario || n.registradoPorUsername === usuario;
    return mq && mn && mu;
  });
}

function renderLista(datos = filtrar()) {
  const el = document.getElementById("listaNovedades");
  const ctEl = document.getElementById("contador");
  ctEl.style.display = "block";
  ctEl.textContent = `Novedades: ${datos.length}`;
  document.getElementById("detalleNovedad").innerHTML = "";
  if (!datos.length) {
    el.innerHTML = `<div class="empty-state"><div class="empty-icon">📋</div><p>Sin resultados</p></div>`;
    return;
  }
  el.innerHTML = `<div class="records-list">${datos
    .map((n) => {
      const refs = n.referencias || [n.referencia || "—"];
      const refLabel =
        refs.length > 1 ? `${refs[0]} +${refs.length - 1}` : refs[0];
      const subrLabel =
        n.subreclamos?.length > 0
          ? `<div class="rr-user" style="color:rgba(0,212,255,0.4)">↳ ${n.subreclamos.join(
              " · "
            )}</div>`
          : "";
      return `
          <div class="record-row" onclick="mostrarDetalle('${n.id}')">
            <div class="record-top">
              <div class="rr-reclamo">${n.reclamo}</div>
              <div class="rr-ref">${refLabel}</div>
              <div class="rr-cant">${n.cantidad}</div>
              <span class="nota-badge ${
          n.nota === "Con nota" ? "nota-con" : "nota-sin"
        }">${n.nota}</span>
              <div class="rr-date">${n.fechaRegistro || "—"}</div>
            </div>
            ${subrLabel}
            <div class="rr-user">👤 ${n.registradoPor || "—"} · ${
        n.horaRegistro || ""
      }</div>
          </div>`;
    })
    .join("")}</div>`;
}

window.mostrarDetalle = function (id) {
  const n = todasLasNovedades.find((x) => x.id === id);
  if (!n) return;
  document.getElementById("listaNovedades").innerHTML = "";
  document.getElementById("contador").style.display = "none";

  const refs = n.referencias || [n.referencia || "—"];
  const refsHTML =
    refs.length > 1
      ? `<div class="chips-wrap">${refs
          .map((r) => `<span class="chip chip-accent">${r}</span>`)
          .join("")}</div>`
      : `<span class="df-value">${refs[0]}</span>`;

  const subrHTML =
    n.subreclamos?.length > 0
      ? `<div class="df full">
              <span class="df-label">Subreclamos / relacionados</span>
              <div class="chips-wrap">${n.subreclamos
          .map((s) => `<span class="chip chip-muted">${s}</span>`)
          .join("")}</div>
             </div>`
      : "";

  const refsExtrasHTML =
    n.refsExtras?.length > 0
      ? `<div class="df full">
              <span class="df-label" style="color:var(--accent-purple)">⬡ Referencias extras</span>
              <div style="display:flex;flex-direction:column;gap:6px;margin-top:4px">
                ${n.refsExtras
            .map(
              (
                r
              ) => `<span style="font-family:var(--font-mono);font-size:12px;color:var(--text-secondary)">
                  <span class="chip chip-purple" style="margin-right:6px">${
              r.ref
            }</span>${
                r.desc
                  ? `<span style="color:var(--text-muted);font-size:11px">${r.desc}</span>`
                  : ""
              }
                </span>`
            )
            .join("")}
              </div>
             </div>`
      : "";

  const notaDetalleHTML = n.notaDetalle
    ? `<span style="font-family:var(--font-mono);font-size:11px;color:var(--text-secondary);margin-left:8px">${n.notaDetalle}</span>`
    : "";

  document.getElementById("detalleNovedad").innerHTML = `
          <div class="detail-card">
            <div class="detail-body">
              <div class="df full">
                <span class="df-label">Reclamo</span>
                <span class="df-value main">${n.reclamo}</span>
              </div>
              ${subrHTML}
              <div class="df full">
                <span class="df-label">Referencia${
            refs.length > 1 ? "s" : ""
          }</span>
                ${refsHTML}
              </div>
              <div class="df">
                <span class="df-label">Cantidad</span>
                <span class="df-value">${n.cantidad}</span>
              </div>
              <div class="df">
                <span class="df-label">Nota</span>
                <span class="df-value">
                  <span class="nota-badge ${
              n.nota === "Con nota" ? "nota-con" : "nota-sin"
            }">${n.nota}</span>
                  ${notaDetalleHTML}
                </span>
              </div>
              <div class="df">
                <span class="df-label">Ubicación</span>
                <span class="df-value">${n.ubicacion || "—"}</span>
              </div>
              <div class="df">
                <span class="df-label">Fecha de registro</span>
                <span class="df-value">${
            n.fechaHoraCompleta || n.fechaRegistro || "—"
          }</span>
              </div>
              <div class="df full">
                <span class="df-label">Registrado por</span>
                <span class="df-value by">👤 ${n.registradoPor || "—"} · ${
    n.rol || "—"
  }</span>
              </div>
              <div class="df full">
                <span class="df-label">Observaciones</span>
                <span class="df-value obs">${n.observaciones || "—"}</span>
              </div>
              ${refsExtrasHTML}
            </div>
            <div class="detail-actions">
              <button class="btn-act btn-edit-a" data-permiso="editar" onclick="abrirEditar('${
          n.id
        }')">✏ Editar</button>
              <button class="btn-act btn-pdf-a" data-permiso="exportar" onclick="exportarPDFUno('${
          n.id
        }')">📄 Exportar PDF</button>
              <button class="btn-act btn-del-a" data-permiso="eliminar" onclick="eliminarNovedad('${
          n.id
        }')">✕ Eliminar</button>
            </div>
          </div>
          <button onclick="renderLista()" style="margin-top:14px;width:100%;padding:10px;background:transparent;border:1px solid var(--border);color:var(--text-muted);border-radius:var(--radius-sm);font-family:var(--font-mono);font-size:11px;letter-spacing:2px;text-transform:uppercase;cursor:pointer;transition:all 0.2s"
            onmouseover="this.style.borderColor='var(--border-strong)';this.style.color='var(--accent)'"
            onmouseout="this.style.borderColor='var(--border)';this.style.color='var(--text-muted)'">
            ← Volver a la lista
          </button>`;
};

// ── Editar ──
window.abrirEditar = function (id) {
  if (!Permisos.exigir('editar')) return;
  const n = todasLasNovedades.find((x) => x.id === id);
  if (!n) return;
  document.getElementById("editId").value = id;
  document.getElementById("editReclamo").value = n.reclamo || "";
  document.getElementById("editCantidad").value = n.cantidad || "";
  document.getElementById("editObservaciones").value =
    n.observaciones || "";
  document.getElementById("editUbicacion").value = n.ubicacion || "";
  document.getElementById("editNotaDetalle").value = n.notaDetalle || "";

  // Poblar referencias
  poblarLista(
    "editListaReferencias",
    n.referencias || [n.referencia || ""],
    "Referencia del producto"
  );
  // Poblar subreclamos
  poblarSubreclamos(
    "editListaSubreclamos",
    "editPanelSubreclamo",
    "editBtnSubreclamoTxt",
    n.subreclamos || []
  );
  // Poblar refs extras
  poblarRefsExtras(
    "editListaRefsExtras",
    "editPanelRefsExtras",
    "editBtnRefsExtrasTxt",
    n.refsExtras || []
  );

  notaEditSeleccionada = n.nota || "Con nota";
  seleccionarNotaEdit(notaEditSeleccionada);
  document.getElementById("editModal").classList.add("active");
};

window.cerrarModal = function () {
  document.getElementById("editModal").classList.remove("active");
};

window.guardarEdicion = async function () {
  if (!Permisos.exigir('editar')) return;
  const id = document.getElementById("editId").value;
  const reclamo = document.getElementById("editReclamo").value.trim();
  const referencias = getListValues("editListaReferencias");
  const cantidad = document.getElementById("editCantidad").value.trim();
  const observaciones = document
    .getElementById("editObservaciones")
    .value.trim();
  const ubicacion = document.getElementById("editUbicacion").value.trim();
  const notaDetalle =
    notaEditSeleccionada === "Con nota"
      ? document.getElementById("editNotaDetalle").value.trim()
      : "";
  const subreclamos = getListValues("editListaSubreclamos");
  const refsExtras = getRefsExtras("editListaRefsExtras");

  if (!reclamo || referencias.length === 0 || !cantidad) {
    showToast("Completa los campos", "error");
    return;
  }
  try {
    await db
      .collection("novedades")
      .doc(id)
      .update({
        reclamo,
        referencia: referencias[0],
        referencias,
        subreclamos,
        cantidad,
        observaciones,
        nota: notaEditSeleccionada,
        notaDetalle,
        ubicacion,
        refsExtras,
        ultimaEdicion: Date.now(),
        editadoPor: sesion.nombre || sesion.username || "—",
        editadoPorUsername: sesion.username || "—",
      });
    const idx = todasLasNovedades.findIndex((x) => x.id === id);
    if (idx >= 0)
      Object.assign(todasLasNovedades[idx], {
        reclamo,
        referencia: referencias[0],
        referencias,
        subreclamos,
        cantidad,
        observaciones,
        nota: notaEditSeleccionada,
        notaDetalle,
        ubicacion,
        refsExtras,
      });
    showToast("✓ Novedad actualizada", "success");
    cerrarModal();
    mostrarDetalle(id);
  } catch (err) {
    showToast("Error: " + err.message, "error");
  }
};

// ── Eliminar ──
window.eliminarNovedad = async function (id) {
  if (!Permisos.exigir('eliminar')) return;
  if (
    !confirm("¿Eliminar esta novedad? Esta acción no se puede deshacer.")
  )
    return;
  try {
    await db.collection("novedades").doc(id).delete();
    todasLasNovedades = todasLasNovedades.filter((x) => x.id !== id);
    showToast("✓ Novedad eliminada", "success");
    renderLista();
  } catch (err) {
    showToast("Error: " + err.message, "error");
  }
};

// ── PDF ──
window.exportarPDFUno = function (id) {
  if (!Permisos.exigir('exportar')) return;
  const n = todasLasNovedades.find((x) => x.id === id);
  if (!n) return;
  generarPDF([n], `Informe_Novedad_${n.reclamo}`);
};
window.exportarTodosPDF = function () {
  if (!Permisos.exigir('exportar')) return;
  const datos = filtrar();
  if (!datos.length) {
    showToast("No hay novedades para exportar", "error");
    return;
  }
  generarPDF(datos, "Informe_Novedades_CLH");
};

function generarPDF(novedades, nombreArchivo) {
  showToast("⏳ Generando informe PDF...", "info");
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });
  const W = 210,
    H = 297,
    marL = 25,
    marR = 25,
    marT = 25,
    marB = 25,
    contentW = W - marL - marR;
  let y = marT;
  const azul = [10, 61, 98],
    azulClaro = [30, 95, 142],
    gris = [100, 116, 139],
    grisClaro = [220, 228, 240],
    negro = [30, 30, 40],
    blanco = [255, 255, 255];

  function nuevaPagina() {
    doc.addPage();
    y = marT;
    piePagina(doc.internal.getNumberOfPages());
  }
  function piePagina(p) {
    doc.setFillColor(...grisClaro);
    doc.rect(0, H - 14, W, 14, "F");
    doc.setFontSize(8);
    doc.setTextColor(...gris);
    doc.setFont("helvetica", "italic");
    doc.text(
      "Reclamos CLH — Informe de Novedades Operativas",
      marL,
      H - 5
    );
    doc.text(`Pág. ${p}`, W - marR, H - 5, { align: "right" });
  }
  function checkY(n = 20) {
    if (y + n > H - marB - 14) nuevaPagina();
  }
  function parrafo(t, fs = 10, color = negro, indent = 0) {
    doc.setFontSize(fs);
    doc.setTextColor(...color);
    doc.setFont("helvetica", "normal");
    const lines = doc.splitTextToSize(t, contentW - indent);
    checkY(lines.length * (fs * 0.4) + 4);
    doc.text(lines, marL + indent, y);
    y += lines.length * (fs * 0.45) + 3;
  }

  // Portada
  doc.setFillColor(...azul);
  doc.rect(0, 0, W, 52, "F");
  doc.setFillColor(...azulClaro);
  doc.rect(0, 50, W, 4, "F");
  doc.setFontSize(10);
  doc.setTextColor(...blanco);
  doc.setFont("helvetica", "bold");
  doc.text("RECLAMOS CLH", marL, 18);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(180, 210, 240);
  doc.text("Sistema de Control y Gestión de Novedades", marL, 24);
  doc.setFontSize(18);
  doc.setTextColor(...blanco);
  doc.setFont("helvetica", "bold");
  doc.text("INFORME DE NOVEDADES", W / 2, 38, { align: "center" });
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(180, 210, 240);
  doc.text("OPERATIVAS Y DE GESTIÓN", W / 2, 45, { align: "center" });
  y = 64;
  doc.setFillColor(245, 248, 252);
  doc.roundedRect(marL, y, contentW, 44, 3, 3, "F");
  doc.setDrawColor(...grisClaro);
  doc.setLineWidth(0.5);
  doc.roundedRect(marL, y, contentW, 44, 3, 3, "S");
  const fechaInforme = new Date().toLocaleDateString("es-CO", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  const metaDatos = [
    ["Preparado por:", sesion.nombre || sesion.username || "—"],
    ["Rol:", sesion.rol || "Operario"],
    ["Fecha:", fechaInforme],
    ["Registros:", `${novedades.length} novedad(es)`],
    ["Clasificación:", "Informe Técnico Operativo"],
  ];
  let my = y + 7;
  metaDatos.forEach(([l, v]) => {
    doc.setFontSize(9);
    doc.setTextColor(...gris);
    doc.setFont("helvetica", "bold");
    doc.text(l, marL + 6, my);
    doc.setTextColor(...negro);
    doc.setFont("helvetica", "normal");
    doc.text(v, marL + 52, my);
    my += 7;
  });
  y += 52;
  y += 4;
  doc.setFillColor(...azulClaro);
  doc.rect(marL, y, contentW, 1.5, "F");
  y += 8;

  // Sección 1
  doc.setFontSize(12);
  doc.setTextColor(...azul);
  doc.setFont("helvetica", "bold");
  doc.text("1. Resumen Ejecutivo", marL, y);
  y += 7;
  doc.setDrawColor(...azulClaro);
  doc.setLineWidth(1.5);
  doc.line(marL, y, marL + 40, y);
  y += 6;
  const resumen =
    novedades.length === 1
      ? `Novedad bajo reclamo "${
          novedades[0].reclamo
        }", referencia(s): ${(
          novedades[0].referencias || [novedades[0].referencia]
        ).join(", ")}, cantidad: ${novedades[0].cantidad}${
          novedades[0].ubicacion
            ? `, ubicación: ${novedades[0].ubicacion}`
            : ""
        }. Registrado por ${novedades[0].registradoPor} el ${
          novedades[0].fechaHoraCompleta || novedades[0].fechaRegistro
        }.`
      : `Informe de ${
          novedades.length
        } novedades operativas. Preparado por ${
          sesion.nombre || sesion.username
        }, fecha ${fechaInforme}.`;
  parrafo(resumen, 10);
  y += 2;
  checkY(30);
  doc.setFontSize(12);
  doc.setTextColor(...azul);
  doc.setFont("helvetica", "bold");
  doc.text("2. Marco de Referencia", marL, y);
  y += 7;
  doc.setDrawColor(...azulClaro);
  doc.setLineWidth(1.5);
  doc.line(marL, y, marL + 45, y);
  y += 6;
  parrafo(
    "Documento elaborado siguiendo normativa APA 7.ª ed. (American Psychological Association, 2020). Información extraída del sistema Reclamos CLH.",
    10
  );
  y += 4;
  checkY(20);
  doc.setFontSize(12);
  doc.setTextColor(...azul);
  doc.setFont("helvetica", "bold");
  doc.text("3. Detalle de Novedades", marL, y);
  y += 7;
  doc.setDrawColor(...azulClaro);
  doc.setLineWidth(1.5);
  doc.line(marL, y, marL + 50, y);
  y += 8;

  novedades.forEach((n, idx) => {
    checkY(60);
    doc.setFillColor(...azul);
    doc.roundedRect(marL, y, contentW, 10, 2, 2, "F");
    doc.setFontSize(10);
    doc.setTextColor(...blanco);
    doc.setFont("helvetica", "bold");
    doc.text(
      `Novedad ${idx + 1} — Reclamo: ${n.reclamo}`,
      marL + 4,
      y + 6.5
    );
    y += 14;

    const refs = (n.referencias || [n.referencia || "—"]).join(", ");
    const subrs = (n.subreclamos || []).join(", ") || "—";
    const campos = [
      ["Reclamo", n.reclamo],
      ["Subreclamos", subrs],
      ["Referencia(s)", refs],
      ["Cantidad", n.cantidad],
      ["Nota", n.nota + (n.notaDetalle ? ` — ${n.notaDetalle}` : "")],
      ["Ubicación", n.ubicacion || "—"],
      ["Registrado por", n.registradoPor || "—"],
      ["Fecha", n.fechaHoraCompleta || n.fechaRegistro || "—"],
    ];
    campos.forEach(([label, val], ci) => {
      checkY(8);
      ci % 2 === 0
        ? doc.setFillColor(245, 248, 252)
        : doc.setFillColor(...blanco);
      doc.rect(marL, y - 4, contentW, 8, "F");
      doc.setFontSize(9);
      doc.setTextColor(...gris);
      doc.setFont("helvetica", "bold");
      doc.text(label + ":", marL + 3, y + 1);
      doc.setTextColor(...negro);
      doc.setFont("helvetica", "normal");
      doc.text(String(val || "—"), marL + 50, y + 1);
      doc.setDrawColor(...grisClaro);
      doc.setLineWidth(0.2);
      doc.line(marL, y + 4, W - marR, y + 4);
      y += 8;
    });
    if (n.observaciones) {
      y += 3;
      checkY(12);
      doc.setFontSize(9);
      doc.setTextColor(...azulClaro);
      doc.setFont("helvetica", "bold");
      doc.text("Observaciones:", marL + 3, y);
      y += 5;
      doc.setFillColor(248, 250, 253);
      const obsL = doc.splitTextToSize(n.observaciones, contentW - 10);
      const obsH = obsL.length * 5 + 8;
      checkY(obsH);
      doc.rect(marL, y - 2, contentW, obsH, "F");
      doc.setDrawColor(200, 215, 235);
      doc.setLineWidth(0.4);
      doc.rect(marL, y - 2, contentW, obsH, "S");
      doc.setFontSize(10);
      doc.setTextColor(...negro);
      doc.setFont("helvetica", "normal");
      doc.text(obsL, marL + 5, y + 4);
      y += obsH + 4;
    }
    if (n.refsExtras && n.refsExtras.length > 0) {
      y += 3;
      checkY(12);
      doc.setFontSize(9);
      doc.setTextColor(167, 139, 250);
      doc.setFont("helvetica", "bold");
      doc.text("Referencias Extras:", marL + 3, y);
      y += 5;
      doc.setFillColor(245, 243, 255);
      const refsT = n.refsExtras
        .map((r) => r.ref + (r.desc ? ` (${r.desc})` : ""))
        .join(" · ");
      const refsL = doc.splitTextToSize(refsT, contentW - 10);
      const refsH = refsL.length * 5 + 8;
      checkY(refsH);
      doc.rect(marL, y - 2, contentW, refsH, "F");
      doc.setDrawColor(200, 190, 250);
      doc.setLineWidth(0.4);
      doc.rect(marL, y - 2, contentW, refsH, "S");
      doc.setFontSize(10);
      doc.setTextColor(...negro);
      doc.setFont("helvetica", "normal");
      doc.text(refsL, marL + 5, y + 4);
      y += refsH + 4;
    }
    y += 8;
  });

  checkY(40);
  doc.setFontSize(12);
  doc.setTextColor(...azul);
  doc.setFont("helvetica", "bold");
  doc.text("4. Conclusiones", marL, y);
  y += 7;
  doc.setDrawColor(...azulClaro);
  doc.setLineWidth(1.5);
  doc.line(marL, y, marL + 30, y);
  y += 6;
  const conNota = novedades.filter((n) => n.nota === "Con nota").length;
  const sinNota = novedades.length - conNota;
  parrafo(
    `De ${novedades.length} novedades: ${conNota} con nota, ${sinNota} sin nota. Se recomienda seguimiento y actualización de registros sin documentación.`,
    10
  );

  checkY(35);
  y += 4;
  doc.setFontSize(12);
  doc.setTextColor(...azul);
  doc.setFont("helvetica", "bold");
  doc.text("5. Referencias Bibliográficas", marL, y);
  y += 7;
  doc.setDrawColor(...azulClaro);
  doc.setLineWidth(1.5);
  doc.line(marL, y, marL + 55, y);
  y += 6;
  parrafo(
    "American Psychological Association. (2020). Publication manual of the American Psychological Association (7th ed.). https://doi.org/10.1037/0000165-000",
    10,
    negro,
    10
  );
  y += 2;
  parrafo(
    `Reclamos CLH. (${new Date().getFullYear()}). Sistema de gestión de novedades [Software]. Desarrollado por Steven Realpe.`,
    10,
    negro,
    10
  );

  const totalPags = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPags; p++) {
    doc.setPage(p);
    piePagina(p);
  }
  doc.save(`${nombreArchivo}.pdf`);
  showToast("✓ PDF generado correctamente", "success");
}

// ── Excel ──
window.exportarExcel = function () {
  if (!Permisos.exigir('exportar')) return;
  const datos = filtrar();
  if (!datos.length) {
    showToast("No hay novedades para exportar", "error");
    return;
  }
  const fechaInforme = new Date().toLocaleDateString("es-CO", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  const preparadoPor = sesion.nombre || sesion.username || "—";
  const wsResumen = XLSX.utils.aoa_to_sheet([
    ["RECLAMOS CLH — INFORME DE NOVEDADES OPERATIVAS"],
    [],
    ["Preparado por:", preparadoPor],
    ["Rol:", sesion.rol || "—"],
    ["Fecha:", fechaInforme],
    ["Total:", datos.length],
    ["Con nota:", datos.filter((n) => n.nota === "Con nota").length],
    ["Sin nota:", datos.filter((n) => n.nota === "Sin nota").length],
    [],
    [
      "Usuarios:",
      [
        ...new Set(datos.map((n) => n.registradoPor).filter(Boolean)),
      ].join(", "),
    ],
  ]);
  wsResumen["!cols"] = [{ wch: 30 }, { wch: 55 }];

  const encabezados = [
    "N°",
    "Reclamo",
    "Subreclamos",
    "Referencia(s)",
    "Cantidad",
    "Nota",
    "Detalle nota",
    "Ubicación",
    "Observaciones",
    "Refs extras",
    "Registrado por",
    "Usuario",
    "Rol",
    "Fecha",
    "Hora",
  ];
  const filas = datos.map((n, i) => [
    i + 1,
    n.reclamo || "—",
    (n.subreclamos || []).join(", ") || "—",
    (n.referencias || [n.referencia || "—"]).join(", "),
    n.cantidad || "—",
    n.nota || "—",
    n.notaDetalle || "—",
    n.ubicacion || "—",
    n.observaciones || "—",
    (n.refsExtras || [])
      .map((r) => r.ref + (r.desc ? ` (${r.desc})` : ""))
      .join(", ") || "—",
    n.registradoPor || "—",
    n.registradoPorUsername || "—",
    n.rol || "—",
    n.fechaRegistro || "—",
    n.horaRegistro || "—",
  ]);
  const wsDatos = XLSX.utils.aoa_to_sheet([encabezados, ...filas]);
  wsDatos["!cols"] = [
    { wch: 4 },
    { wch: 18 },
    { wch: 22 },
    { wch: 28 },
    { wch: 12 },
    { wch: 10 },
    { wch: 20 },
    { wch: 18 },
    { wch: 45 },
    { wch: 35 },
    { wch: 20 },
    { wch: 16 },
    { wch: 12 },
    { wch: 14 },
    { wch: 10 },
  ];

  const conNota = datos.filter((n) => n.nota === "Con nota").length;
  const sinNota = datos.length - conNota;
  const usuariosU = [
    ...new Set(datos.map((n) => n.registradoPor).filter(Boolean)),
  ];
  const wsStats = XLSX.utils.aoa_to_sheet([
    ["ESTADÍSTICAS"],
    [],
    ["Indicador", "Valor"],
    ["Total novedades", datos.length],
    ["Con nota", conNota],
    ["Sin nota", sinNota],
    [
      "% Con nota",
      conNota > 0
        ? `${((conNota / datos.length) * 100).toFixed(1)}%`
        : "0.0%",
    ],
    [],
    ["USUARIOS"],
    ["Usuario", "Registros"],
    ...usuariosU.map((u) => [
      u,
      datos.filter((n) => n.registradoPor === u).length,
    ]),
  ]);
  wsStats["!cols"] = [{ wch: 35 }, { wch: 20 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsResumen, "Resumen Ejecutivo");
  XLSX.utils.book_append_sheet(wb, wsDatos, "Novedades");
  XLSX.utils.book_append_sheet(wb, wsStats, "Estadísticas");
  XLSX.writeFile(
    wb,
    `Informe_Novedades_CLH_${new Date().toISOString().slice(0, 10)}.xlsx`
  );
  showToast("✓ Excel generado correctamente", "success");
};

document
  .getElementById("searchInput")
  .addEventListener("input", () => renderLista());
document
  .getElementById("filterNota")
  .addEventListener("change", () => renderLista());
document
  .getElementById("filterUsuario")
  .addEventListener("change", () => renderLista());
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") cerrarModal();
});

// ══════════════════════════════════════════
// REUBICAR
// ══════════════════════════════════════════
let novedadesParaReubicar = [];

window.buscarParaReubicar = async function () {
  const origen = document.getElementById("reubOrigen").value.trim();
  const destino = document.getElementById("reubDestino").value.trim();
  if (!origen) {
    showToast("Ingresa la ubicación origen", "error");
    return;
  }
  if (!destino) {
    showToast("Ingresa la ubicación destino", "error");
    return;
  }
  if (origen.toLowerCase() === destino.toLowerCase()) {
    showToast("Origen y destino son iguales", "error");
    return;
  }

  document.getElementById("reubPreview").style.display = "none";
  document.getElementById("reubEmpty").style.display = "none";

  // Buscar en todas las novedades cargadas (o recargar)
  let todos = todasLasNovedades;
  if (todos.length === 0) {
    try {
      const snap = await db
        .collection("novedades")
        .orderBy("timestamp", "desc")
        .get();
      todos = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      todasLasNovedades = todos;
    } catch (e) {
      showToast("Error al cargar: " + e.message, "error");
      return;
    }
  }

  novedadesParaReubicar = todos.filter(
    (n) =>
      (n.ubicacion || "").trim().toLowerCase() ===
      origen.trim().toLowerCase()
  );

  if (novedadesParaReubicar.length === 0) {
    document.getElementById("reubEmpty").style.display = "block";
    return;
  }

  // Renderizar preview
  const lista = document.getElementById("reubLista");
  lista.innerHTML = novedadesParaReubicar
    .map((n) => {
      const refs = (n.referencias || [n.referencia || "—"]).join(", ");
      return `
          <div class="reub-row">
            <div class="reub-reclamo">${n.reclamo}</div>
            <div class="reub-meta">${refs} · ${n.cantidad}</div>
            <div class="reub-arrow">
              <span class="reub-from">${n.ubicacion}</span>
              <span class="reub-chevron">→</span>
              <span class="reub-to">${destino}</span>
            </div>
          </div>`;
    })
    .join("");

  document.getElementById("reubContador").textContent = `${
    novedadesParaReubicar.length
  } novedad${novedadesParaReubicar.length > 1 ? "es" : ""} encontrada${
    novedadesParaReubicar.length > 1 ? "s" : ""
  } · ubicación: ${origen}`;
  document.getElementById("reubPreview").style.display = "block";
};

window.confirmarReubicacion = async function () {
  if (!Permisos.exigir('editar')) return;
  const origen = document.getElementById("reubOrigen").value.trim();
  const destino = document.getElementById("reubDestino").value.trim();
  if (novedadesParaReubicar.length === 0) return;

  const btn = document.getElementById("btnConfirmarReub");
  const spinner = document.getElementById("reubSpinner");
  const txt = document.getElementById("reubBtnTxt");
  btn.disabled = true;
  spinner.style.display = "block";
  txt.textContent = "Actualizando...";

  const fechaHoraActual = new Date().toLocaleString("es-CO");
  let exitosos = 0;
  let fallidos = 0;

  try {
    for (const n of novedadesParaReubicar) {
      try {
        await db
          .collection("novedades")
          .doc(n.id)
          .update({
            ubicacion: destino,
            ultimaEdicion: Date.now(),
            editadoPor: sesion.nombre || sesion.username || "—",
            editadoPorUsername: sesion.username || "—",
          });
        // Auditoría por cada novedad reubicada
        await db.collection("auditoria").add({
          accion: "REUBICAR",
          modulo: "novedades",
          guiaId: n.reclamo,
          datosAntes: { ubicacion: origen },
          datosDespues: { ubicacion: destino },
          detalle: `Reclamo ${n.reclamo} reubicado de "${origen}" a "${destino}"`,
          usuario: sesion?.username || "—",
          nombreUsuario: sesion?.nombre || sesion?.username || "—",
          rol: sesion?.rol || "—",
          timestamp: Date.now(),
          fechaHora: fechaHoraActual,
        });
        // Actualizar cache local
        const idx = todasLasNovedades.findIndex((x) => x.id === n.id);
        if (idx >= 0) todasLasNovedades[idx].ubicacion = destino;
        exitosos++;
      } catch (e) {
        fallidos++;
      }
    }

    if (fallidos === 0) {
      showToast(
        `✓ ${exitosos} novedad${exitosos > 1 ? "es" : ""} reubicada${
          exitosos > 1 ? "s" : ""
        } correctamente`,
        "success"
      );
    } else {
      showToast(`${exitosos} reubicadas, ${fallidos} con error`, "error");
    }

    // Actualizar preview con nueva ubicación
    document
      .getElementById("reubLista")
      .querySelectorAll(".reub-from")
      .forEach((el) => {
        el.textContent = destino;
        el.className = "reub-to";
      });
    document
      .getElementById("reubLista")
      .querySelectorAll(".reub-chevron")
      .forEach((el) => el.remove());
    document.getElementById(
      "reubContador"
    ).textContent = `✓ ${exitosos} novedad${
      exitosos > 1 ? "es" : ""
    } movida${exitosos > 1 ? "s" : ""} a "${destino}"`;
    novedadesParaReubicar = [];
  } catch (e) {
    showToast("Error: " + e.message, "error");
  } finally {
    btn.disabled = false;
    spinner.style.display = "none";
    txt.textContent = "✓  Confirmar cambio de ubicación";
  }
};

function showToast(msg, type) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.className = `toast ${type} show`;
  setTimeout(() => t.classList.remove("show"), 3500);
}

/* ── Animación de carga (cargando.js) ── */
Cargando.envolverGlobal("guardarNovedad", "Guardando novedad...");
Cargando.envolverGlobal("guardarEdicion", "Guardando cambios...");
Cargando.envolverGlobal("eliminarNovedad", "Eliminando novedad...");
Cargando.envolverGlobal("buscarParaReubicar", "Buscando novedades...");
Cargando.envolverGlobal("confirmarReubicacion", "Reubicando novedades...");
Cargando.envolverGlobal("exportarPDFUno", "Generando PDF...", true);
Cargando.envolverGlobal("exportarTodosPDF", "Generando PDF...", true);
Cargando.envolverGlobal("exportarExcel", "Generando Excel...", true);