window.Cargando = window.Cargando || { mostrar() {}, ocultar() {}, texto() {}, envolverGlobal() {} };
/* ================================================
   FUNCIONES — registro.html
   Código movido tal cual desde el <script> en línea del HTML.
   Se carga como módulo (type="module").
   ================================================ */

   import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
   import {
     getFirestore, collection, addDoc, getDocs, query, orderBy,
     onSnapshot, writeBatch, serverTimestamp,
   } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
   
   const firebaseConfig = {
     apiKey: "AIzaSyBKLgOakBA2_2QqWC-APWeTGH2YRsClOXM",
     authDomain: "reclamos-clh.firebaseapp.com",
     projectId: "reclamos-clh",
     storageBucket: "reclamos-clh.firebasestorage.app",
     messagingSenderId: "893651222188",
     appId: "1:893651222188:web:edb9d9963596255633e909",
   };
   
   const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
   const db = getFirestore(app);
   const col = collection(db, "historialLPN");
   const sesion = JSON.parse(sessionStorage.getItem("clh_user"));
   
   let registros = [];
   
   // ── Pintar tabla ──
   function pintarTabla() {
     const tbody = document.querySelector("#tablaHistorial tbody");
     tbody.innerHTML = "";
     registros.forEach((reg) => {
       const fila = tbody.insertRow();
       fila.insertCell(0).textContent = reg.LPN ?? "";
       fila.insertCell(1).textContent = reg.REFERENCIA ?? "";
       fila.insertCell(2).textContent = reg.CANTIDAD ?? "";
       fila.insertCell(3).textContent = reg.NOTA ?? "";
       fila.insertCell(4).textContent = reg.TIPO ?? "";
       // NUEVO: ubicación donde se colocó la referencia (vacío en registros anteriores)
       fila.insertCell(5).textContent = reg.UBICACION_DESTINO ?? "";
     });
     document.getElementById("contadorRegistros").textContent =
       "Cantidad de registros: " + registros.length;
   }
   
   // ── Leer en tiempo real desde Firestore ──
   let primeraCarga = true;
   Cargando.mostrar("Cargando registros...");
   onSnapshot(
     query(col, orderBy("timestamp", "desc")),
     (snap) => {
       registros = snap.docs.map((d) => ({
         id: d.id,
         ...d.data({ serverTimestamps: "estimate" }),
       }));
       pintarTabla();
       if (primeraCarga) { primeraCarga = false; Cargando.ocultar(); }
     },
     (err) => {
       console.error(err);
       if (primeraCarga) { primeraCarga = false; Cargando.ocultar(); }
       alert("Error leyendo Firestore: " + err.message);
     }
   );
   
   // ── Exportar ──
   document.getElementById("btnExportar").addEventListener("click", () => {
     if (!sesion?.permisos?.acciones?.exportar)
       return alert("No tienes permiso para: exportar");
     if (!registros.length) return alert("No hay registros para exportar");
     const datos = registros.map((r) => ({
       LPN: r.LPN, REFERENCIA: r.REFERENCIA, CANTIDAD: r.CANTIDAD,
       NOTA: r.NOTA, TIPO: r.TIPO,
       UBICACION_DESTINO: r.UBICACION_DESTINO || "",
       INGRESO: r.INGRESO || "",
       OPERACION: r.OPERACION || "",
       FECHA: r.fechaHora || "",
       USUARIO: r.registradoPor || "",
     }));
     const hoja = XLSX.utils.json_to_sheet(datos);
     const libro = XLSX.utils.book_new();
     XLSX.utils.book_append_sheet(libro, hoja, "Historial");
     XLSX.writeFile(libro, "historial_escaneos.xlsx");
   });
   
   // ── Limpiar (borra en Firestore) ──
   document.getElementById("btnEliminar").addEventListener("click", async () => {
     if (!sesion?.permisos?.acciones?.eliminar)
       return alert("No tienes permiso para: eliminar");
     if (!confirm("¿Seguro que deseas borrar TODO el historial?")) return;
     Cargando.mostrar("Borrando historial...");
     try {
       const snap = await getDocs(col);
       let batch = writeBatch(db);
       let n = 0;
       for (const d of snap.docs) {
         batch.delete(d.ref);
         if (++n % 450 === 0) { await batch.commit(); batch = writeBatch(db); }
       }
       await batch.commit();
     } catch (e) {
       console.error(e);
       alert("No se pudo borrar: " + e.message);
     } finally {
       Cargando.ocultar();
     }
   });
   
   // ── Permisos ──
   const permisos = sesion?.permisos;
   if (!permisos?.acciones?.eliminar) {
     document.getElementById("btnEliminar").style.display = "none";
   }
   if (!permisos?.modulos?.modulo5) {
     window.location.href = "index.html";
   }