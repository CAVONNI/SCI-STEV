window.Cargando = window.Cargando || { mostrar() {}, ocultar() {}, texto() {}, envolverGlobal() {} };
/* ================================================
   FUNCIONES — guias.html
   Código movido tal cual desde el <script> en línea del HTML.
   Se carga como módulo (type="module").
   ================================================ */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  doc,
  setDoc,
  addDoc,
  collection,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getStorage,
  ref,
  uploadString,
  getDownloadURL,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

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
const storage = getStorage(app);

const sesionRaw = sessionStorage.getItem("clh_user");
if (!sesionRaw) {
  window.location.href = "login.html";
}
let sesion = null;
if (sesionRaw) {
  sesion = JSON.parse(sesionRaw);
  document.getElementById("ingresadoPor").value =
    sesion.nombre || sesion.username;
  document.getElementById("sessionLabel").textContent =
    sesion.nombre || sesion.username;
}

document.getElementById("fecha").valueAsDate = new Date();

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

let imagenBase64 = null,
  camStream = null;

function comprimirImagen(base64, callback) {
  const img = new Image();
  img.onload = function () {
    const canvas = document.createElement("canvas");
    const MAX = 800;
    let w = img.width,
      h = img.height;
    if (w > MAX || h > MAX) {
      if (w > h) {
        h = Math.round((h * MAX) / w);
        w = MAX;
      } else {
        w = Math.round((w * MAX) / h);
        h = MAX;
      }
    }
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d").drawImage(img, 0, 0, w, h);
    callback(canvas.toDataURL("image/jpeg", 0.6));
  };
  img.onerror = function () { Cargando.ocultar(); };
  img.src = base64;
}

function mostrarPreview(base64) {
  Cargando.mostrar("Procesando imagen...");
  comprimirImagen(base64, function (c) {
    Cargando.ocultar();
    imagenBase64 = c;
    document.getElementById("previewImg").src = c;
    document.getElementById("imagePreview").style.display = "block";
    document.getElementById("imageChoiceRow").style.display = "none";
  });
}

document
  .getElementById("imagenInput")
  .addEventListener("change", function (e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => mostrarPreview(ev.target.result);
    reader.readAsDataURL(file);
    this.value = "";
  });
document
  .getElementById("imagenInputCapture")
  .addEventListener("change", function (e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => mostrarPreview(ev.target.result);
    reader.readAsDataURL(file);
    this.value = "";
  });

window.removeImage = function () {
  imagenBase64 = null;
  document.getElementById("imagenInput").value = "";
  document.getElementById("imagePreview").style.display = "none";
  document.getElementById("imageChoiceRow").style.display = "grid";
};

window.abrirCamara = async function () {
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    try {
      camStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      document.getElementById("camVideo").srcObject = camStream;
      document.getElementById("camModal").classList.add("active");
      return;
    } catch (err) {}
  }
  document.getElementById("imagenInputCapture").click();
};
window.cerrarCamara = function () {
  if (camStream) {
    camStream.getTracks().forEach((t) => t.stop());
    camStream = null;
  }
  document.getElementById("camVideo").srcObject = null;
  document.getElementById("camModal").classList.remove("active");
};
window.capturarFoto = function () {
  const video = document.getElementById("camVideo"),
    canvas = document.getElementById("camCanvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext("2d").drawImage(video, 0, 0);
  mostrarPreview(canvas.toDataURL("image/jpeg", 0.88));
  window.cerrarCamara();
};
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") window.cerrarCamara();
});

window.guardarGuia = async function () {
  if (!Permisos.exigir('crear')) return;
  const guia = document.getElementById("guia").value.trim();
  const fecha = document.getElementById("fecha").value;
  const recibidoPor = document.getElementById("recibidoPor").value.trim();
  const nota = document.getElementById("nota").value.trim();
  if (!guia || !fecha || !recibidoPor) {
    showToast("Completa los campos obligatorios", "error");
    return;
  }

  const btn = document.getElementById("btnGuardar");
  btn.disabled = true;
  btn.classList.add("loading");
  btn.querySelector(".btn-text").textContent = "Guardando...";

  try {
    let imagenURL = null;
    if (imagenBase64) {
      Cargando.texto("Subiendo imagen...");
      const storageRef = ref(storage, `guias/${guia}_${Date.now()}.jpg`);
      await uploadString(storageRef, imagenBase64, "data_url");
      imagenURL = await getDownloadURL(storageRef);
    }
    const datos = {
      guia,
      fecha,
      recibidoPor,
      nota,
      imagenURL,
      timestamp: Date.now(),
      ingresadoPor: sesion?.nombre || sesion?.username || "Desconocido",
      ingresadoPorUsername: sesion?.username || "",
    };
    await setDoc(doc(db, "guias", guia), datos);

    // ✅ AUDITORÍA: CREAR
    await auditar({
      accion: "CREAR",
      guiaId: guia,
      datosDespues: {
        guia,
        fecha,
        recibidoPor,
        nota,
        tieneImagen: !!imagenURL,
      },
      detalle: `Guía ${guia} registrada`,
    });

    showToast("✓ Registro guardado en la nube", "success");
    setTimeout(() => {
      document.getElementById("guia").value = "";
      document.getElementById("recibidoPor").value = "";
      document.getElementById("nota").value = "";
      document.getElementById("fecha").valueAsDate = new Date();
      window.removeImage();
    }, 800);
  } catch (err) {
    console.error(err);
    showToast("✕ Error: " + err.message, "error");
  } finally {
    btn.disabled = false;
    btn.classList.remove("loading");
    btn.querySelector(".btn-text").textContent = "Guardar Registro";
  }
};

function showToast(msg, type) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.className = "toast " + type + " show";
  setTimeout(() => t.classList.remove("show"), 3500);
}

/* ── Animación de carga (cargando.js) ── */
Cargando.envolverGlobal("abrirCamara", "Abriendo cámara...");
Cargando.envolverGlobal("guardarGuia", "Guardando guía...");