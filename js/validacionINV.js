window.Cargando = window.Cargando || { mostrar() {}, ocultar() {}, texto() {}, envolverGlobal() {} };
/* ================================================
   FUNCIONES — validacionINV.html
   Código movido tal cual desde el <script> en línea del HTML.
   Script clásico.
   ================================================ */

// ════════════════════════════════════════
// ESTADO GLOBAL
// ════════════════════════════════════════
let datosExcel = [];
let indiceLPN = new Map(); // LPN normalizado -> registro
let itemsPendientes = []; // items confirmados listos para el PDF/Word
let itemActual = null; // item en proceso (escaneado, esperando foto)
let scannerStream = null;
let fotoStream = null;
let scanInterval = null;

// ════════════════════════════════════════
// TEXTOS DEL MEMORANDO (compartidos por PDF y Word)
// ════════════════════════════════════════
const MEMO = {
  codigo: "GLH-AR 2026-173",
  para: "Sra. Dora Balbina Muñoz Gómez - Jefa de Auditoría Interna",
  de: "Mayerly Andrea Satizabal – Analista de Inventarios",
  asunto:
    "DADA DE BAJA CORRESPONDIENTE A MATERIAL DE RECLAMACIONES RECHAZADOS POR PARTE DEL TALLER DE SERVICIOS.",
  cuerpoIni:
    'Con el objetivo de depurar la Bodega HRC-MATERIAL MAL ESTADO RESPUESTOS MOTOS en el Almacén de Repuestos, y dando cumplimiento al procedimiento administrativo PA-PM-0004 "CONTROL DE INVENTARIOS-PRODUCTOS POSVENTA", Se solicita la dada de baja de ',
  cuerpoFin:
    " que corresponden al material de RECLAMOS RECHAZADOS reportados por el Taller de Servicio.",
  firmas: [
    { nombre: "Nicolás Rendón Escobar", cargo: "Vicepresidente de Operaciones" },
    { nombre: "Yamileth Caicedo Ospina", cargo: "Director de Posventa Motocicletas" },
    { nombre: "Luis Fernando Vera", cargo: "Jefe de Operaciones Repuestos Motos" },
    { nombre: "Mayerly Andrea Satizabal", cargo: "Analista de Inventarios" },
  ],
};

function fechaHoy() {
  const hoy = new Date();
  const dd = String(hoy.getDate()).padStart(2, "0");
  const mm = String(hoy.getMonth() + 1).padStart(2, "0");
  return {
    texto: `${dd}/${mm}/${hoy.getFullYear()}`,
    archivo: `${hoy.getFullYear()}${mm}${dd}`,
  };
}
function totales() {
  return {
    refs: itemsPendientes.length,
    units: itemsPendientes.reduce((s, i) => s + (parseInt(i.cantidad) || 0), 0),
  };
}

// ════════════════════════════════════════
// NORMALIZACIÓN (para comparar LPN y encabezados sin que fallen por espacios, mayúsculas, etc.)
// ════════════════════════════════════════
const norm = (s) =>
  String(s ?? "").normalize("NFKC").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
const normHeader = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase();

// ════════════════════════════════════════
// TOAST
// ════════════════════════════════════════
function toast(msg, tipo = "") {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.className = "toast show " + tipo;
  setTimeout(() => {
    el.className = "toast";
  }, 3000);
}

// ════════════════════════════════════════
// CARGAR EXCEL
// ════════════════════════════════════════
document
  .getElementById("excelFile")
  .addEventListener("change", function (e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (ev) {
      try {
        const wb = XLSX.read(new Uint8Array(ev.target.result), { type: "array" });
        const hoja = wb.Sheets[wb.SheetNames[0]];
        let matriz = XLSX.utils.sheet_to_json(hoja, {
          header: 1,
          raw: false,
          defval: "",
        });

        // Soporta archivos con todo en una sola columna separado por ";"
        matriz = matriz.map((r) =>
          r.length === 1 && String(r[0]).includes(";")
            ? String(r[0]).split(";")
            : r
        );

        // Buscar la fila de encabezados (la que contiene "LPN")
        const hIdx = matriz.findIndex((r) =>
          r.some((c) => normHeader(c) === "LPN")
        );
        if (hIdx < 0) throw new Error("No se encontró la columna LPN");

        const headers = matriz[hIdx].map(normHeader);
        const col = (...names) => headers.findIndex((h) => names.includes(h));
        const cLPN = col("LPN");
        const cREF = col("REFERENCIAS", "REFERENCIA", "REF");
        const cQTY = col("CANTIDAD", "QTY", "CANT");
        const cTIPO = col("TIPO", "DESCRIPCION");

        indiceLPN = new Map();
        datosExcel = [];
        matriz.slice(hIdx + 1).forEach((r) => {
          const lpn = String(r[cLPN] ?? "").trim();
          if (!lpn) return;
          const reg = {
            lpn,
            referencia: String(r[cREF] ?? "").trim() || "—",
            cantidad: String(r[cQTY] ?? "").trim() || "—",
            tipo: String(r[cTIPO] ?? "").trim() || "—",
          };
          datosExcel.push(reg);
          indiceLPN.set(norm(lpn), reg);
        });

        showStatus("ok", `${datosExcel.length} LPN cargados · ${file.name}`);
        toast("Excel cargado correctamente", "green");
      } catch (err) {
        console.error(err);
        showStatus("err", "Error al leer el archivo: " + err.message);
        toast("Error al leer el Excel", "red");
      } finally {
        Cargando.ocultar();
      }
    };
    reader.onerror = function () {
      Cargando.ocultar();
      toast("No se pudo leer el archivo", "red");
    };
    Cargando.mostrar("Leyendo Excel...", true);
    reader.readAsArrayBuffer(file);
  });

function showStatus(tipo, msg) {
  const el = document.getElementById("excelStatus");
  const iconos = { ok: "●", warn: "◐", err: "✕" };
  el.innerHTML = `<div class="status-pill ${tipo}"><span class="dot"></span>${iconos[tipo]} ${msg}</div>`;
}

// ════════════════════════════════════════
// ESCÁNER DE CÓDIGO DE BARRAS
// ════════════════════════════════════════
async function toggleScanner() {
  const wrap = document.getElementById("scannerWrap");
  if (scannerStream) {
    detenerScanner();
    wrap.style.display = "none";
    document.getElementById("btnScan").textContent = "⊙ Cámara";
    return;
  }
  try {
    wrap.style.display = "block";
    document.getElementById("btnScan").textContent = "✕ Cerrar";
    const video = document.getElementById("scannerVideo");
    scannerStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 1280 },
      },
    });
    video.srcObject = scannerStream;
    await video.play();
    iniciarScanner(video);
  } catch (err) {
    toast("No se pudo acceder a la cámara", "red");
    wrap.style.display = "none";
    document.getElementById("btnScan").textContent = "⊙ Cámara";
  }
}

function iniciarScanner(video) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  // BarcodeDetector nativo (Chrome/Android)
  if ("BarcodeDetector" in window) {
    const detector = new BarcodeDetector({
      formats: ["code_128", "code_39", "ean_13", "qr_code", "data_matrix"],
    });
    scanInterval = setInterval(async () => {
      if (video.readyState !== video.HAVE_ENOUGH_DATA) return;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0);
      try {
        const codes = await detector.detect(canvas);
        if (codes.length > 0) {
          const val = codes[0].rawValue.trim().toUpperCase();
          document.getElementById("lpnInput").value = val;
          detenerScanner();
          document.getElementById("scannerWrap").style.display = "none";
          document.getElementById("btnScan").textContent = "⊙ Cámara";
          toast("LPN escaneado: " + val, "green");
          buscarYAgregar();
        }
      } catch (e) {}
    }, 300);
  } else {
    toast("Este navegador no soporta escaneo. Ingresa el LPN manualmente.", "");
    detenerScanner();
    document.getElementById("scannerWrap").style.display = "none";
    document.getElementById("btnScan").textContent = "⊙ Cámara";
  }
}

function detenerScanner() {
  if (scanInterval) {
    clearInterval(scanInterval);
    scanInterval = null;
  }
  if (scannerStream) {
    scannerStream.getTracks().forEach((t) => t.stop());
    scannerStream = null;
  }
}

// ════════════════════════════════════════
// BUSCAR LPN EN EXCEL
// ════════════════════════════════════════
function buscarYAgregar() {
  if (!Permisos.exigir("crear")) return;
  const val = norm(document.getElementById("lpnInput").value);
  const resultEl = document.getElementById("lpnResult");
  const fotoArea = document.getElementById("fotoArea");

  if (!val) {
    toast("Ingresa un LPN", "red");
    return;
  }
  if (datosExcel.length === 0) {
    toast("Carga primero el Excel", "red");
    return;
  }

  // 1) coincidencia exacta; 2) si el lector agregó prefijo/sufijo, coincidencia parcial
  let found = indiceLPN.get(val);
  if (!found) {
    for (const [k, reg] of indiceLPN) {
      if (val.includes(k) || k.includes(val)) {
        found = reg;
        break;
      }
    }
  }

  if (!found) {
    resultEl.className = "lpn-result not-found";
    resultEl.innerHTML = `LPN <strong>${val}</strong> no encontrado en el Excel (${datosExcel.length} registros cargados).`;
    fotoArea.classList.remove("active");
    return;
  }

  // Verificar duplicado
  if (itemsPendientes.some((i) => i.lpn === found.lpn)) {
    toast("Este LPN ya fue registrado", "red");
    return;
  }

  resultEl.className = "lpn-result found";
  resultEl.innerHTML = `
          <strong>LPN:</strong> ${found.lpn}<br>
          <strong>REFERENCIA:</strong> ${found.referencia}<br>
          <strong>CANTIDAD:</strong> ${found.cantidad}<br>
          <strong>TIPO:</strong> ${found.tipo}
        `;

  // Guardar item actual, esperar foto
  itemActual = {
    lpn: found.lpn,
    referencia: found.referencia,
    cantidad: found.cantidad,
    tipo: found.tipo,
    foto: null,
  };

  fotoArea.classList.add("active");
  iniciarCamaraFoto();
}

// ════════════════════════════════════════
// CÁMARA PARA FOTO DE REFERENCIA
// ════════════════════════════════════════
async function iniciarCamaraFoto() {
  const video = document.getElementById("fotoVideo");
  const img = document.getElementById("fotoPreviewImg");
  const btnRetomar = document.getElementById("btnRetomar");
  const btnConfirmar = document.getElementById("btnConfirmar");
  const btnTomar = document.getElementById("btnTomarFoto");

  img.style.display = "none";
  document.getElementById("fotoCameraWrap").style.display = "block";
  btnRetomar.style.display = "none";
  btnConfirmar.style.display = "none";
  btnTomar.style.display = "inline-block";

  if (fotoStream) {
    fotoStream.getTracks().forEach((t) => t.stop());
  }
  try {
    fotoStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 1280 },
      },
    });
    video.srcObject = fotoStream;
    await video.play();
  } catch (err) {
    toast("No se pudo abrir la cámara para la foto", "red");
  }
}

function tomarFoto() {
  const video = document.getElementById("fotoVideo");
  const canvas = document.getElementById("fotoCanvas");
  const img = document.getElementById("fotoPreviewImg");

  // Se captura el fotograma completo del video (el mismo que ahora se ve completo en pantalla)
  canvas.width = video.videoWidth || 640;
  canvas.height = video.videoHeight || 480;
  canvas.getContext("2d").drawImage(video, 0, 0);

  const dataURL = canvas.toDataURL("image/jpeg", 0.85);
  img.src = dataURL;
  img.style.display = "block";
  document.getElementById("fotoCameraWrap").style.display = "none";

  if (fotoStream) {
    fotoStream.getTracks().forEach((t) => t.stop());
    fotoStream = null;
  }

  document.getElementById("btnTomarFoto").style.display = "none";
  document.getElementById("btnRetomar").style.display = "inline-block";
  document.getElementById("btnConfirmar").style.display = "inline-block";

  if (itemActual) itemActual.foto = dataURL;
}

function retomar() {
  document.getElementById("fotoPreviewImg").style.display = "none";
  document.getElementById("btnRetomar").style.display = "none";
  document.getElementById("btnConfirmar").style.display = "none";
  if (itemActual) itemActual.foto = null;
  iniciarCamaraFoto();
}

function confirmarItem() {
  if (!Permisos.exigir("crear")) return;
  if (!itemActual) return;
  itemsPendientes.push({ ...itemActual });
  itemActual = null;

  // Limpiar UI
  document.getElementById("lpnInput").value = "";
  document.getElementById("lpnResult").className = "lpn-result";
  document.getElementById("lpnResult").innerHTML = "";
  document.getElementById("fotoArea").classList.remove("active");
  document.getElementById("fotoPreviewImg").style.display = "none";
  document.getElementById("btnRetomar").style.display = "none";
  document.getElementById("btnConfirmar").style.display = "none";
  document.getElementById("btnTomarFoto").style.display = "inline-block";
  document.getElementById("fotoCameraWrap").style.display = "block";

  renderLista();
  toast("Referencia agregada correctamente", "green");
}

// ════════════════════════════════════════
// EXPORTAR EXCEL
// ════════════════════════════════════════
function exportarExcel() {
  if (!Permisos.exigir("exportar")) return;
  if (itemsPendientes.length === 0) {
    toast("No hay referencias para exportar", "red");
    return;
  }

  const datos = itemsPendientes.map((item, idx) => ({
    "No.": idx + 1,
    LPN: item.lpn,
    REFERENCIAS: item.referencia,
    CANTIDAD: item.cantidad,
    TIPO: item.tipo,
  }));

  const hoja = XLSX.utils.json_to_sheet(datos, {
    header: ["No.", "LPN", "REFERENCIAS", "CANTIDAD", "TIPO"],
  });
  hoja["!cols"] = [{ wch: 5 }, { wch: 20 }, { wch: 28 }, { wch: 10 }, { wch: 16 }];

  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, "Bajas Inventario");
  XLSX.writeFile(libro, `Bajas_Inventario_${fechaHoy().archivo}.xlsx`);
  toast("Excel exportado correctamente", "green");
}

// ════════════════════════════════════════
// RENDERIZAR LISTA DE ITEMS
// ════════════════════════════════════════
function renderLista() {
  const card = document.getElementById("cardLista");
  const list = document.getElementById("itemsList");
  const btns = ["btnPDF", "btnXLS", "btnDOC"].map((id) => document.getElementById(id));

  if (itemsPendientes.length === 0) {
    card.style.display = "none";
    btns.forEach((b) => (b.disabled = true));
    return;
  }

  card.style.display = "block";
  btns.forEach((b) => (b.disabled = false));

  const t = totales();
  document.getElementById("cntRefs").textContent = t.refs;
  document.getElementById("cntUnits").textContent = t.units;

  list.innerHTML = itemsPendientes
    .map(
      (item, idx) => `
          <div class="item-card">
            ${
        item.foto
          ? `<img class="item-thumb" src="${item.foto}" alt="foto" />`
          : `<div class="item-thumb-placeholder">📦</div>`
      }
            <div class="item-info">
              <div class="item-lpn">${item.lpn}</div>
              <div class="item-ref">${item.referencia}</div>
              <div class="item-meta">Cant: ${item.cantidad} &nbsp;·&nbsp; Tipo: ${item.tipo}</div>
              <div class="item-actions">
                ${
            !item.foto
              ? `<button class="btn-secondary" onclick="agregarFotoItem(${idx})" style="padding:5px 12px;font-size:10px;">📷 Agregar foto</button>`
              : ""
          }
                <button class="btn-danger" data-permiso="eliminar" onclick="eliminarItem(${idx})">✕ Quitar</button>
              </div>
            </div>
          </div>
        `
    )
    .join("");
}

function eliminarItem(idx) {
  if (!Permisos.exigir("eliminar")) return;
  itemsPendientes.splice(idx, 1);
  renderLista();
  toast("Referencia eliminada", "");
}

function agregarFotoItem(idx) {
  if (!Permisos.exigir("editar")) return;
  itemActual = itemsPendientes[idx];
  document.getElementById("fotoArea").classList.add("active");
  iniciarCamaraFoto();
  // Al confirmar, sobreescribe el item
  document.getElementById("btnConfirmar").onclick = function () {
    itemsPendientes[idx] = { ...itemActual };
    itemActual = null;
    document.getElementById("fotoArea").classList.remove("active");
    document.getElementById("fotoPreviewImg").style.display = "none";
    document.getElementById("btnRetomar").style.display = "none";
    document.getElementById("btnConfirmar").style.display = "none";
    document.getElementById("btnConfirmar").onclick = confirmarItem;
    renderLista();
    toast("Foto actualizada", "green");
  };
}

// ════════════════════════════════════════
// EXPORTAR WORD (.docx editable, misma estructura del PDF)
// ════════════════════════════════════════
function dataURLtoBytes(dataURL) {
  const bin = atob(dataURL.split(",")[1]);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
function medirImagen(src) {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight });
    im.onerror = () => res({ w: 4, h: 3 });
    im.src = src;
  });
}

async function exportarWord() {
  if (!Permisos.exigir("exportar")) return;
  if (itemsPendientes.length === 0) {
    toast("No hay referencias registradas", "red");
    return;
  }
  const D = window.docx;
  if (!D) {
    toast("No cargó la librería de Word. Revisa tu conexión.", "red");
    return;
  }

  const btn = document.getElementById("btnDOC");
  const textoBtn = btn.innerHTML;
  btn.disabled = true;
  btn.textContent = "⏳ Generando...";

  try {
    const { Document, Packer, Paragraph, TextRun, ImageRun, AlignmentType,
            Table, TableRow, TableCell, WidthType, BorderStyle } = D;

    const fecha = fechaHoy();
    const t = totales();

    const run = (text, o = {}) => new TextRun({ text, ...o });
    const campo = (label, valor) =>
      new Paragraph({
        spacing: { after: 80 },
        children: [run(label + " ", { bold: true }), run(valor)],
      });

    const children = [
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { after: 80 },
        children: [run(MEMO.codigo, { size: 20 })],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
        children: [run("MEMORANDO " + MEMO.codigo, { bold: true, size: 24 })],
      }),
      campo("PARA:", MEMO.para),
      campo("DE:", MEMO.de),
      campo("FECHA:", fecha.texto),
      campo("ASUNTO:", MEMO.asunto),
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { before: 280, after: 280 },
        children: [
          run(MEMO.cuerpoIni),
          run(`${t.refs} referencias`, { bold: true }),
          run(" con "),
          run(`${t.units} unidades`, { bold: true }),
          run(MEMO.cuerpoFin),
        ],
      }),
    ];

    // Un bloque por referencia: nombre, foto, LPN | Cant | Tipo
    for (const item of itemsPendientes) {
      children.push(
        new Paragraph({
          keepNext: true,
          spacing: { before: 240, after: 100 },
          children: [run(item.referencia, { bold: true })],
        })
      );
      if (item.foto) {
        const { w, h } = await medirImagen(item.foto);
        const esc = Math.min(320 / w, 240 / h, 1);
        children.push(
          new Paragraph({
            keepNext: true,
            spacing: { after: 60 },
            children: [
              new ImageRun({
                type: "jpg",
                data: dataURLtoBytes(item.foto),
                transformation: {
                  width: Math.round(w * esc),
                  height: Math.round(h * esc),
                },
              }),
            ],
          })
        );
      } else {
        children.push(
          new Paragraph({
            spacing: { after: 60 },
            children: [run("(Sin imagen adjunta)", { size: 20, color: "999999" })],
          })
        );
      }
      children.push(
        new Paragraph({
          spacing: { after: 160 },
          children: [
            run(`LPN: ${item.lpn}  |  Cant: ${item.cantidad}  |  Tipo: ${item.tipo}`, {
              size: 18,
              color: "444444",
            }),
          ],
        })
      );
    }

    children.push(
      new Paragraph({ spacing: { before: 400, after: 200 }, children: [run("Atentamente,")] })
    );

    // Firmas: tabla 2 x 2 sin bordes
    const sinBorde = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
    const bordes = { top: sinBorde, bottom: sinBorde, left: sinBorde, right: sinBorde };
    const centro = AlignmentType.CENTER;
    const celdaFirma = (f) =>
      new TableCell({
        width: { size: 4513, type: WidthType.DXA },
        borders: bordes,
        margins: { top: 500, bottom: 200, left: 100, right: 100 },
        children: [
          new Paragraph({ alignment: centro, children: [run("______________________________")] }),
          new Paragraph({ alignment: centro, children: [run(f.nombre, { bold: true, size: 20 })] }),
          new Paragraph({ alignment: centro, children: [run(f.cargo, { size: 20 })] }),
        ],
      });
    const filas = [];
    for (let i = 0; i < MEMO.firmas.length; i += 2) {
      const par = MEMO.firmas.slice(i, i + 2);
      const celdas = par.map(celdaFirma);
      if (celdas.length < 2)
        celdas.push(
          new TableCell({
            width: { size: 4513, type: WidthType.DXA },
            borders: bordes,
            children: [new Paragraph("")],
          })
        );
      filas.push(new TableRow({ cantSplit: true, children: celdas }));
    }
    children.push(
      new Table({
        width: { size: 9026, type: WidthType.DXA },
        columnWidths: [4513, 4513],
        borders: {
          ...bordes,
          insideHorizontal: sinBorde,
          insideVertical: sinBorde,
        },
        rows: filas,
      })
    );

    const doc = new Document({
      creator: "Módulo 5 — Bajas de Inventario",
      title: "Memorando " + MEMO.codigo,
      styles: { default: { document: { run: { font: "Arial", size: 22 } } } },
      sections: [
        {
          properties: {
            page: {
              size: { width: 11906, height: 16838 }, // A4
              margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 },
            },
          },
          children,
        },
      ],
    });

    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Memorando_Bajas_${fecha.archivo}.docx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast("Word generado correctamente", "green");
  } catch (err) {
    console.error(err);
    toast("Error al generar el Word: " + err.message, "red");
  }

  btn.innerHTML = textoBtn;
  btn.disabled = false;
}

// ════════════════════════════════════════
// GENERAR PDF
// ════════════════════════════════════════
async function generarPDF() {
  if (!Permisos.exigir("exportar")) return;
  if (itemsPendientes.length === 0) {
    toast("No hay referencias registradas", "red");
    return;
  }

  toast("Generando PDF...", "");
  const btnPDF = document.getElementById("btnPDF");
  const textoBtn = btnPDF.innerHTML;
  btnPDF.disabled = true;
  btnPDF.textContent = "⏳ Generando...";

  const fecha = fechaHoy();
  const t = totales();

  let itemsHTML = "";
  for (const item of itemsPendientes) {
    itemsHTML += `
            <div class="item-block">
              <div class="ref-name">${item.referencia}</div>
              ${
          item.foto
            ? `<img src="${item.foto}" style="max-width:260px;max-height:200px;border:1px solid #ccc;" />`
            : '<p style="font-size:11px;color:#999;">(Sin imagen adjunta)</p>'
        }
              <p style="font-size:11px;color:#444;margin-top:4px;">LPN: ${item.lpn} &nbsp;|&nbsp; Cant: ${item.cantidad} &nbsp;|&nbsp; Tipo: ${item.tipo}</p>
            </div>
          `;
  }

  const firmasHTML = MEMO.firmas
    .map(
      (f) => `
            <div class="firma">
              <div class="linea"></div>
              <p><strong>${f.nombre}</strong></p>
              <p>${f.cargo}</p>
            </div>`
    )
    .join("");

  const preview = document.getElementById("pdfPreview");
  preview.innerHTML = `
          <div style="text-align:right;font-size:11px;margin-bottom:4px;">${MEMO.codigo}</div>
          <h3>MEMORANDO ${MEMO.codigo}</h3>

          <div class="memo-field"><strong>PARA:</strong> ${MEMO.para}</div>
          <div class="memo-field"><strong>DE:</strong> ${MEMO.de}</div>
          <div class="memo-field"><strong>FECHA:</strong> ${fecha.texto}</div>
          <div class="memo-field"><strong>ASUNTO:</strong> ${MEMO.asunto}</div>

          <div class="memo-body">
            ${MEMO.cuerpoIni}<strong>${t.refs} referencias</strong> con <strong>${t.units} unidades</strong>${MEMO.cuerpoFin}
          </div>

          ${itemsHTML}

          <p style="font-size:12px;margin-top:30px;">Atentamente,</p>

          <div class="firmas">${firmasHTML}</div>
        `;

  try {
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: "p", unit: "mm", format: "a4" });

    const canvas = await html2canvas(preview, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: "#ffffff",
      width: 794,
    });

    const pdfW = pdf.internal.pageSize.getWidth();
    const pdfH = pdf.internal.pageSize.getHeight();
    const ratio = canvas.width / canvas.height;
    const pageH = pdfW / ratio;

    let posY = 0;
    let remaining = canvas.height;
    let page = 0;

    while (remaining > 0) {
      const sliceH = Math.min(remaining, canvas.height * (pdfH / pageH));
      const sliceCanvas = document.createElement("canvas");
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = sliceH;
      sliceCanvas
        .getContext("2d")
        .drawImage(canvas, 0, posY, canvas.width, sliceH, 0, 0, canvas.width, sliceH);

      if (page > 0) pdf.addPage();
      pdf.addImage(
        sliceCanvas.toDataURL("image/jpeg", 0.92),
        "JPEG",
        0,
        0,
        pdfW,
        pdfW * (sliceH / canvas.width)
      );

      posY += sliceH;
      remaining -= sliceH;
      page++;
    }

    pdf.save(`Memorando_Bajas_${fecha.archivo}.pdf`);
    toast("PDF generado correctamente", "green");
  } catch (err) {
    toast("Error al generar el PDF: " + err.message, "red");
    console.error(err);
  }

  btnPDF.innerHTML = textoBtn;
  btnPDF.disabled = false;
}

// ════════════════════════════════════════
// ENTER en input LPN
// ════════════════════════════════════════
document
  .getElementById("lpnInput")
  .addEventListener("keydown", function (e) {
    if (e.key === "Enter") buscarYAgregar();
  });

/* ── Animación de carga (cargando.js) ── */
Cargando.envolverGlobal("toggleScanner", "Abriendo cámara...");
Cargando.envolverGlobal("iniciarCamaraFoto", "Abriendo cámara...");
Cargando.envolverGlobal("generarPDF", "Generando PDF...", true);
Cargando.envolverGlobal("exportarWord", "Generando Word...", true);