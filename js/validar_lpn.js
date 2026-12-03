window.Cargando = window.Cargando || { mostrar() {}, ocultar() {}, texto() {}, envolverGlobal() {} };
window.Aviso = window.Aviso || { ok() {}, error() {}, info() {} };
/* ================================================
   FUNCIONES — validar_lpn.html
   Módulo de validación de LPN (baja y reintegro).

   NOVEDADES DE ESTA VERSIÓN
   1) Buscar SOLO muestra la información del dato (no exige ni guarda).
   2) "Ubicación Destino": se exige únicamente al pulsar "Guardar"
      (baja y reintegro, búsqueda y referencia manual).
   3) "Agregar referencia manual": permite digitar a mano los campos
      de la tabla y guardarlos junto con los demás registros.
   4) Al guardar: se borran los campos (LPN y Ubicación Destino) y aparece
      un mensaje de confirmación.
   5) Animación de "Cargando" al leer Excel y al guardar en la base de datos.
   Script clásico (no es módulo).
   ================================================ */

/* ── BLOQUE: FIREBASE / FIRESTORE ──
   Inicializa Firebase (versión "compat") y deja la base de datos
   disponible en window.__clhDb para el resto del archivo. */
   (function () {
    const firebaseConfig = {
      apiKey: "AIzaSyBKLgOakBA2_2QqWC-APWeTGH2YRsClOXM",
      authDomain: "reclamos-clh.firebaseapp.com",
      projectId: "reclamos-clh",
      storageBucket: "reclamos-clh.firebasestorage.app",
      messagingSenderId: "893651222188",
      appId: "1:893651222188:web:edb9d9963596255633e909",
    };
    try {
      if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
      window.__clhDb = firebase.firestore();
    } catch (error) {
      console.error("Firebase no pudo inicializarse:", error);
    }
  })();
  
  /* ============================================================
     BLOQUE: CONSTANTES Y ESTADO
     - DAR DE BAJA: todo sale del primer Excel (incluida la columna TIPO)
     - REINTEGRO: el TIPO sale de cruzar NOTA con el Excel "ASN POR NOTA"
     ============================================================ */
  const COLECCION_HISTORIAL_LPN = "historialLPN";
  const NOMBRE_OPERACION = { baja: "DAR DE BAJA", reintegro: "REINTEGRO" };
  
  
  
  let datosExcel = []; // Excel principal
  let listaTipos = []; // Excel ASN POR NOTA: [{clave, digitos, tipo}]
  let listoParaLimpiar = false; // true justo después de guardar: el siguiente Enter limpia el campo
  let itemPendiente = null; // dato mostrado en pantalla, a la espera de que el usuario decida guardarlo
  
  /* ── BLOQUE: UTILIDADES ──
     Funciones pequeñas de apoyo: atajo $ para buscar elementos, lectura
     de la operación elegida, normalización de textos y escape de HTML. */
  const $ = (id) => document.getElementById(id);
  const operacionActual = () => $("operacion").value;
  const normalizar = (v) => (v === undefined || v === null ? "" : String(v).trim());
  const claveNota = (v) => normalizar(v).toUpperCase().replace(/[^A-Z0-9]/g, "");
  const soloDigitos = (v) => normalizar(v).replace(/\D/g, "");
  
  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;").replaceAll("'", "&#039;");
  }
  
  /* ── BLOQUE: PANEL DE RESULTADO ──
     mostrar(): escribe un mensaje en el recuadro de resultado con el color
     de su clase (encontrado / no-encontrado / advertencia).
     limpiarResultado(): lo vacía. */
  function mostrar(texto, clase = "resultado", html = false) {
    const el = $("resultado");
    el.className = clase;
    if (html) el.innerHTML = texto;
    else el.textContent = texto;
  }
  
  function limpiarResultado() {
    $("resultado").textContent = "";
    $("resultado").className = "resultado";
    listoParaLimpiar = false;
    itemPendiente = null;
  }
  
  /* ── BLOQUE: BASE DE DATOS Y SESIÓN ──
     obtenerDB(): devuelve Firestore o lanza error si no hay conexión.
     obtenerSesionCLH(): usuario que inició sesión (para saber quién registra). */
  function obtenerDB() {
    if (window.__clhDb) return window.__clhDb;
    throw new Error("No se pudo conectar con Firebase Firestore.");
  }
  
  function obtenerSesionCLH() {
    try { return JSON.parse(sessionStorage.getItem("clh_user")) || {}; }
    catch (_) { return {}; }
  }
  
  /* ── BLOQUE: LECTURA DE EXCEL ──
     Convierte el archivo en filas con encabezados en MAYÚSCULAS y sin
     espacios sobrantes, para poder buscar por LPN, NOTA, REFERENCIA o TIPO. */
  async function leerWorkbook(file) {
    return XLSX.read(await file.arrayBuffer(), { type: "array" });
  }
  
  function filasNormalizadas(hoja) {
    return XLSX.utils.sheet_to_json(hoja, { defval: "" }).map((fila) => {
      const o = {};
      for (const k in fila) o[k.toString().trim().toUpperCase()] = fila[k];
      return o;
    });
  }
  
  // Busca una hoja con columna NOTA y ASN (o TIPO)
  function extraerListaTipos(workbook) {
    for (const nombre of workbook.SheetNames) {
      const filas = filasNormalizadas(workbook.Sheets[nombre]);
      if (!filas.length || !("NOTA" in filas[0])) continue;
      const col = "ASN" in filas[0] ? "ASN" : "TIPO" in filas[0] ? "TIPO" : null;
      if (!col) continue;
      const lista = filas
        .map((f) => ({ clave: claveNota(f.NOTA), digitos: soloDigitos(f.NOTA), tipo: normalizar(f[col]) }))
        .filter((f) => f.clave && f.tipo);
      if (lista.length) return lista;
    }
    return [];
  }
  
  /* ── BLOQUE: CARGA DE LOS ARCHIVOS EXCEL ──
     Al elegir el Excel principal se guardan sus filas en memoria (datosExcel).
     Al elegir el Excel "ASN POR NOTA" (solo reintegro) se arma la lista
     de tipos por nota (listaTipos). */
  $("excelFile").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    Cargando.mostrar("Leyendo Excel principal...", true);
    try {
      const wb = await leerWorkbook(file);
      datosExcel = filasNormalizadas(wb.Sheets[wb.SheetNames[0]]);
      console.log("Excel principal cargado:", datosExcel.length, "filas");
    } catch (error) {
      console.error(error);
      mostrar("No se pudo leer el archivo Excel.", "resultado no-encontrado");
    } finally {
      Cargando.ocultar();
    }
  });
  
  $("excelTipoFile").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    Cargando.mostrar("Leyendo Excel ASN POR NOTA...", true);
    try {
      listaTipos = extraerListaTipos(await leerWorkbook(file));
      console.log("ASN POR NOTA cargado:", listaTipos.length, "notas");
      if (!listaTipos.length) {
        mostrar("⚠ No se encontraron las columnas NOTA y ASN en el Excel de ASN POR NOTA.", "resultado advertencia");
      }
    } catch (error) {
      console.error(error);
      mostrar("No se pudo leer el archivo de ASN POR NOTA.", "resultado no-encontrado");
    } finally {
      Cargando.ocultar();
    }
  });
  
  /* ── BLOQUE: OPERACIÓN (BAJA / REINTEGRO) ──
     Al cambiar la operación se muestra u oculta el bloque del Excel
     "ASN POR NOTA" (solo reintegro), se limpia el resultado y se actualiza
     el título del panel de referencia manual. */
  function aplicarOperacion() {
    $("bloqueTipos").style.display = operacionActual() === "reintegro" ? "flex" : "none";
    actualizarTituloManual();
    limpiarResultado();
  }
  $("operacion").addEventListener("change", aplicarOperacion);
  
  /* ── BLOQUE: CRUCE NOTA → ASN (solo reintegro) ──
     Busca el tipo de una nota en el Excel "ASN POR NOTA": primero por
     coincidencia exacta y, si no, por los mismos dígitos cuando es único. */
  function obtenerTipoPorNota(nota) {
    const clave = claveNota(nota);
    if (!clave || !listaTipos.length) return "";
  
    const exacto = listaTipos.find((f) => f.clave === clave);
    if (exacto) return exacto.tipo;
  
    // Respaldo: mismos dígitos, solo si es único y alguna de las dos notas no trae prefijo de letras
    const d = soloDigitos(nota);
    if (!d) return "";
    const candidatos = listaTipos.filter(
      (f) => f.digitos === d && (!/[A-Z]/.test(f.clave) || !/[A-Z]/.test(clave))
    );
    return candidatos.length === 1 ? candidatos[0].tipo : "";
  }
  
  // TIPO final según la operación elegida
  function resolverTipo(item) {
    const tipo =
      operacionActual() === "baja" ? normalizar(item.TIPO) : obtenerTipoPorNota(item.NOTA);
    return tipo || "No encontrado";
  }
  
  /* ============================================================
     BLOQUE: UBICACIÓN DESTINO (OBLIGATORIA AL GUARDAR)
     Es el lugar físico donde se coloca la referencia escaneada.
     - ubicacionDestino(): valor escrito, sin espacios y en MAYÚSCULAS.
     - validarUbicacion(): si está vacía, marca el campo en rojo, avisa
       y devuelve false para que el registro NO se guarde. Con
       conservarLista=true el aviso se pone encima de la información
       visible en vez de reemplazarla.
     Buscar NO la exige; solo se exige al guardar.
     ============================================================ */
  const ubicacionDestino = () => normalizar($("ubicacionDestino").value).toUpperCase();
  
  function validarUbicacion(conservarLista = false) {
    const campo = $("ubicacionDestino");
    if (ubicacionDestino()) {
      campo.classList.remove("invalido");
      return true;
    }
    campo.classList.add("invalido");
    const aviso = "⚠ Debes diligenciar la Ubicación Destino antes de guardar.";
    if (conservarLista) {
      // La información queda visible y el aviso aparece encima
      if (!document.querySelector("#resultado .aviso-ubicacion")) {
        $("resultado").insertAdjacentHTML("afterbegin", `<div class="aviso-ubicacion">${aviso}</div>`);
      }
    } else {
      mostrar(aviso, "resultado advertencia");
      listoParaLimpiar = false; // para que Enter vuelva a buscar y no solo limpie
    }
    campo.focus();
    return false;
  }
  
  // Al escribir en el campo se quita la marca roja y el aviso
  $("ubicacionDestino").addEventListener("input", () => {
    $("ubicacionDestino").classList.remove("invalido");
    const aviso = document.querySelector("#resultado .aviso-ubicacion");
    if (aviso) aviso.remove();
  });
  
  // Enter en la ubicación: si hay un dato en pantalla lo guarda (útil con lector
  // de código de barras); si no, pasa el cursor al campo LPN.
  $("ubicacionDestino").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (itemPendiente) seleccionar(itemPendiente);
    else $("lpnInput").focus();
  });
  
  /* ── BLOQUE: GUARDAR EN FIRESTORE ──
     Arma el registro con los campos de la tabla + la Ubicación Destino +
     cómo se ingresó (ESCANEO = viene de la búsqueda en Excel, MANUAL =
     digitado a mano) y lo agrega a la colección "historialLPN".
     Como seguridad adicional, si no hay Ubicación Destino NO guarda.
     Devuelve el registro guardado. */
  async function guardarEnHistorial(item, ingreso = "ESCANEO") {
    const ubicacion = ubicacionDestino();
    if (!ubicacion) throw new Error("Falta la Ubicación Destino.");
  
    const firestore = obtenerDB();
    const sesion = obtenerSesionCLH();
    const registro = {
      LPN: normalizar(item.LPN),
      REFERENCIA: normalizar(item.REFERENCIA),
      CANTIDAD: item.CANTIDAD ?? "",
      NOTA: normalizar(item.NOTA),
      TIPO: item.TIPO || "No encontrado",
      UBICACION_DESTINO: ubicacion,
      INGRESO: ingreso,
      OPERACION: NOMBRE_OPERACION[operacionActual()],
      timestamp: Date.now(),
      fechaHora: new Date().toLocaleString("es-CO"),
      registradoPor: sesion.nombre || sesion.username || "—",
      registradoPorUsername: sesion.username || "—",
    };
    await firestore.collection(COLECCION_HISTORIAL_LPN).add(registro);
    return registro;
  }
  
  /* ── BLOQUE: RESUMEN DEL REGISTRO GUARDADO ──
     Texto que se muestra en el recuadro verde cuando un registro se guardó
     (incluye la Ubicación Destino y, si fue manual, la marca de ingreso). */
  function htmlItem(reg) {
    return `
            <strong>OPERACIÓN:</strong> ${escapeHtml(reg.OPERACION)}<br>
            <strong>REFERENCIA:</strong> ${escapeHtml(reg.REFERENCIA)}<br>
            <strong>LPN:</strong> ${escapeHtml(reg.LPN)}<br>
            <strong>CANTIDAD:</strong> ${escapeHtml(reg.CANTIDAD)}<br>
            <strong>NOTA:</strong> ${escapeHtml(reg.NOTA)}<br>
            <strong>TIPO:</strong> ${escapeHtml(reg.TIPO)}<br>
            <strong>UBICACIÓN DESTINO:</strong> ${escapeHtml(reg.UBICACION_DESTINO)}` +
      (reg.INGRESO === "MANUAL" ? `<br><strong>INGRESO:</strong> MANUAL` : "");
  }
  
  /* ── BLOQUE: VISTA PREVIA (sin guardar) ──
     Muestra la información del dato encontrado con el botón "Guardar".
     La Ubicación Destino se exige recién al pulsar ese botón. */
  function htmlVistaPrevia(item) {
    const encoded = encodeURIComponent(JSON.stringify(item));
    return `
            <strong>OPERACIÓN:</strong> ${escapeHtml(NOMBRE_OPERACION[operacionActual()])}<br>
            <strong>REFERENCIA:</strong> ${escapeHtml(item.REFERENCIA)}<br>
            <strong>LPN:</strong> ${escapeHtml(item.LPN)}<br>
            <strong>CANTIDAD:</strong> ${escapeHtml(item.CANTIDAD)}<br>
            <strong>NOTA:</strong> ${escapeHtml(item.NOTA)}<br>
            <strong>TIPO:</strong> ${escapeHtml(resolverTipo(item))}<br><br>
            <button type="button" onclick="seleccionar('${encoded}')">Guardar</button>
            <small style="margin-left:8px;">Requiere Ubicación Destino</small>`;
  }
  
  /* ── BLOQUE: DESPUÉS DE GUARDAR ──
     Se ejecuta cuando un registro se guardó bien: borra los campos
     (LPN y Ubicación Destino) y muestra el mensaje de confirmación. */
  function despuesDeGuardar() {
    // Se borran los campos para el siguiente registro
    $("lpnInput").value = "";
    $("ubicacionDestino").value = "";
    $("ubicacionDestino").classList.remove("invalido");
    itemPendiente = null;
    listoParaLimpiar = false; // el campo ya está vacío: el próximo Enter busca
    Aviso.ok("✓ Registro guardado correctamente");
    $("lpnInput").focus();
  }
  
  /* ── BLOQUE: GUARDAR UN DATO MOSTRADO ──
     Se ejecuta al pulsar "Guardar" (vista previa o lista de coincidencias).
     Aquí SÍ se exige la Ubicación Destino; si falta, la información queda
     visible con el aviso encima. */
  async function seleccionar(encoded) {
    if (!validarUbicacion(true)) return;
    try {
      const item = JSON.parse(decodeURIComponent(encoded));
      item.TIPO = resolverTipo(item);
      const reg = await guardarEnHistorial(item, "ESCANEO");
      mostrar(htmlItem(reg), "resultado encontrado", true);
      listoParaLimpiar = true;
      itemPendiente = null;
      despuesDeGuardar();
    } catch (error) {
      console.error(error);
      mostrar("No fue posible guardar el registro en la base de datos.", "resultado no-encontrado");
    }
  }
  window.seleccionar = seleccionar;
  
  /* ── BLOQUE: BUSCAR ──
     Solo consulta y muestra. No exige Ubicación Destino ni guarda.
     - sin resultados: avisa.
     - una coincidencia: la muestra con botón "Guardar".
     - varias: lista para elegir cuál guardar. */
  async function buscarLPN() {
    const valorBusqueda = $("lpnInput").value.trim().toUpperCase();
    const campo = $("filtroCampo").value;
    itemPendiente = null;
  
    if (!datosExcel.length) {
      return mostrar("No hay datos cargados.", "resultado advertencia");
    }
    if (operacionActual() === "reintegro" && !listaTipos.length) {
      return mostrar("Para Reintegro debes cargar el Excel ASN POR NOTA.", "resultado advertencia");
    }
    if (!valorBusqueda) {
      return mostrar("Ingresa un valor para buscar.", "resultado advertencia");
    }
  
    const coincidencias = datosExcel.filter((item) => {
      const v = item[campo];
      if (v === undefined || v === null || v === "") return false;
      return v.toString().toUpperCase().includes(valorBusqueda);
    });
  
    if (!coincidencias.length) {
      return mostrar("No se encontraron resultados.", "resultado no-encontrado");
    }
  
    // Una sola coincidencia: se muestra y queda pendiente de guardar
    if (coincidencias.length === 1) {
      const item = { ...coincidencias[0] };
      itemPendiente = encodeURIComponent(JSON.stringify(item));
      mostrar(htmlVistaPrevia(item), "resultado encontrado", true);
      return;
    }
  
    // Varias coincidencias: elegir cuál guardar
    let html = "<strong>Selecciona cuál guardar:</strong><br><br>";
    coincidencias.forEach((item) => {
      const encoded = encodeURIComponent(JSON.stringify(item));
      html += `
            <div style="margin-bottom:10px; border-bottom:1px solid #e3e8f0; padding-bottom:8px;">
              <strong>LPN:</strong> ${escapeHtml(item.LPN)}<br>
              <strong>REF:</strong> ${escapeHtml(item.REFERENCIA)}<br>
              <strong>NOTA:</strong> ${escapeHtml(item.NOTA)}<br>
              <strong>TIPO:</strong> ${escapeHtml(resolverTipo(item))}<br>
              <button type="button" onclick="seleccionar('${encoded}')">Guardar este</button>
            </div>`;
    });
    mostrar(html, "resultado encontrado", true);
  }
  window.buscarLPN = buscarLPN;
  
  /* ── BLOQUE: TECLA ENTER EN EL CAMPO LPN ──
     Enter busca. Si justo se acaba de guardar un registro, el primer Enter
     solo limpia el campo para dejarlo listo para el siguiente escaneo. */
  $("lpnInput").addEventListener("keydown", function (e) {
    if (e.key !== "Enter") return;
    if (listoParaLimpiar) {
      this.value = "";
      limpiarResultado();
      this.focus();
    } else {
      buscarLPN();
    }
  });
  
  /* ============================================================
     BLOQUE: AGREGAR REFERENCIA MANUAL
     Para referencias que NO están en el Excel. Muestra un panel con los
     mismos campos de la tabla (LPN, Referencia, Cantidad, Nota, Tipo);
     se llenan a mano y se guardan en el mismo historial que las
     búsquedas. Funciona en baja y en reintegro, y también exige la
     Ubicación Destino al guardar.
     Obligatorios: LPN, Referencia, Cantidad (mayor que 0) y Ubicación.
     Opcionales: Nota y Tipo. Si el Tipo queda vacío en reintegro y hay
     Nota, se intenta resolver con el Excel ASN POR NOTA.
     ============================================================ */
  const CAMPOS_MANUAL = ["manualLpn", "manualReferencia", "manualCantidad", "manualNota", "manualTipo"];
  
  // Título del panel según la operación elegida
  function actualizarTituloManual() {
    $("manualTitulo").textContent = "Referencia manual — " + NOMBRE_OPERACION[operacionActual()];
  }
  
  // Quita las marcas rojas de los campos manuales
  function quitarMarcasManual() {
    CAMPOS_MANUAL.forEach((id) => $(id).classList.remove("invalido"));
  }
  
  // Vacía los campos del panel manual
  function limpiarCamposManual() {
    CAMPOS_MANUAL.forEach((id) => { $(id).value = ""; });
    quitarMarcasManual();
  }
  
  // Cierra el panel manual sin guardar
  function cancelarManual() {
    limpiarCamposManual();
    $("bloqueManual").classList.add("oculto");
    $("btnManual").textContent = "Agregar referencia manual";
  }
  window.cancelarManual = cancelarManual;
  
  // Botón "Agregar referencia manual": abre o cierra el panel
  function toggleManual() {
    if (!$("bloqueManual").classList.contains("oculto")) return cancelarManual();
    $("bloqueManual").classList.remove("oculto");
    $("btnManual").textContent = "Cerrar referencia manual";
    actualizarTituloManual();
    $("manualLpn").focus();
  }
  window.toggleManual = toggleManual;
  
  // Valida los campos, arma la referencia y la guarda en el historial
  async function guardarManual() {
    const lpn = normalizar($("manualLpn").value);
    const referencia = normalizar($("manualReferencia").value);
    const cantidadTxt = normalizar($("manualCantidad").value).replace(",", ".");
    const nota = normalizar($("manualNota").value);
    const tipoEscrito = normalizar($("manualTipo").value);
  
    // 1) Obligatorios: se marcan en rojo los que falten
    quitarMarcasManual();
    const faltan = [];
    const exigir = (ok, id, nombre) => {
      if (ok) return;
      faltan.push(nombre);
      $(id).classList.add("invalido");
    };
    exigir(lpn, "manualLpn", "LPN");
    exigir(referencia, "manualReferencia", "Referencia");
    exigir(cantidadTxt && Number(cantidadTxt) > 0, "manualCantidad", "Cantidad (mayor que 0)");
    if (!ubicacionDestino()) {
      faltan.push("Ubicación Destino");
      $("ubicacionDestino").classList.add("invalido");
    }
    if (faltan.length) {
      mostrar("⚠ Completa los campos obligatorios: " + faltan.join(", ") + ".", "resultado advertencia");
      listoParaLimpiar = false;
      const primero = document.querySelector(".invalido");
      if (primero) primero.focus();
      return;
    }
  
    // 2) Tipo: el escrito; si no hay, en reintegro se intenta por NOTA; si no, "No especificado"
    let tipo = tipoEscrito;
    if (!tipo && operacionActual() === "reintegro") tipo = obtenerTipoPorNota(nota);
    tipo = tipo || "No especificado";
  
    // 3) Guardar
    try {
      const reg = await guardarEnHistorial(
        { LPN: lpn, REFERENCIA: referencia, CANTIDAD: Number(cantidadTxt), NOTA: nota, TIPO: tipo },
        "MANUAL"
      );
      mostrar(htmlItem(reg), "resultado encontrado", true);
      listoParaLimpiar = false;
      itemPendiente = null;
      limpiarCamposManual();
      despuesDeGuardar();
      $("resultado").scrollIntoView({ behavior: "smooth", block: "nearest" });
      $("manualLpn").focus();
    } catch (error) {
      console.error(error);
      mostrar("No fue posible guardar la referencia manual en la base de datos.", "resultado no-encontrado");
    }
  }
  window.guardarManual = guardarManual;
  
  // Al escribir en un campo manual se quita su marca roja; Enter pasa al siguiente (el último guarda)
  CAMPOS_MANUAL.forEach((id, i) => {
    $(id).addEventListener("input", () => $(id).classList.remove("invalido"));
    $(id).addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const siguiente = CAMPOS_MANUAL[i + 1];
      if (siguiente) $(siguiente).focus();
      else guardarManual();
    });
  });
  
  /* ── BLOQUE: ARRANQUE ──
     Aplica la operación elegida al cargar la página. */
  aplicarOperacion();
  
  /* ── BLOQUE: BOTÓN SUBIR ──
     Muestra el botón "↑" al bajar la página y lo lleva de vuelta arriba. */
  const btnTop = $("btnTop");
  window.addEventListener("scroll", () => {
    btnTop.style.display = window.scrollY > 200 ? "block" : "none";
  });
  function irArriba() {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  window.irArriba = irArriba;
/* ── Animación de carga (cargando.js) ── */
Cargando.envolverGlobal("seleccionar", "Guardando registro...");
Cargando.envolverGlobal("guardarManual", "Guardando referencia...");