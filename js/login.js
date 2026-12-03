window.Cargando = window.Cargando || { mostrar() {}, ocultar() {}, texto() {}, envolverGlobal() {} };
/* ================================================
   FUNCIONES — login.html
   Código movido tal cual desde el <script> en línea del HTML.
   Se carga como módulo (type="module").
   ================================================ */

import { initializeApp }        from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getAuth,
  signInWithEmailAndPassword,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyBKLgOakBA2_2QqWC-APWeTGH2YRsClOXM",
  authDomain: "reclamos-clh.firebaseapp.com",
  projectId: "reclamos-clh",
  storageBucket: "reclamos-clh.firebasestorage.app",
  messagingSenderId: "893651222188",
  appId: "1:893651222188:web:edb9d9963596255633e909",
};

const app  = initializeApp(firebaseConfig);
const db   = getFirestore(app);
const auth = getAuth(app);

// ── Redirigir si ya hay sesión activa ──
if (sessionStorage.getItem("clh_user")) window.location.href = "index.html";

// ── Dominio ficticio para convertir username → email de Firebase Auth ──
// juan123  →  juan123@reclamos-clh.app
const toEmail = (username) => `${username}@reclamos-clh.app`;

window.togglePass = function () {
  const inp = document.getElementById("passInput");
  const btn = document.getElementById("eyeBtn");
  inp.type = inp.type === "password" ? "text" : "password";
  btn.textContent = inp.type === "password" ? "👁" : "🙈";
};

function showError(msg) {
  const el = document.getElementById("errorMsg");
  el.textContent = "✕ " + msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 4000);
}

window.iniciarSesion = async function () {
  const username = document.getElementById("userInput").value.trim().toLowerCase();
  const clave    = document.getElementById("passInput").value;

  if (!username || !clave) { showError("Completa todos los campos"); return; }

  const btn = document.getElementById("btnLogin");
  btn.disabled = true;
  btn.classList.add("loading");
  btn.querySelector(".btn-text").textContent = "Verificando...";
  Cargando.mostrar("Verificando credenciales...", true);

  try {
    // ── 1. Firebase Auth verifica la contraseña (nunca llega a tu código) ──
    await signInWithEmailAndPassword(auth, toEmail(username), clave);

    // ── 2. Leer perfil + permisos desde Firestore ──
    const snap = await getDoc(doc(db, "usuarios", username));

    if (!snap.exists()) {
      showError("Usuario no encontrado en el sistema");
      await auth.signOut();
      Cargando.ocultar();
      return;
    }

    const data = snap.data();

    if (data.activo === false) {
      showError("Usuario desactivado. Contacta al administrador.");
      await auth.signOut();
      Cargando.ocultar();
      return;
    }

    // ── 3. Guardar sesión completa (con permisos) en sessionStorage ──
    sessionStorage.setItem("clh_user", JSON.stringify({
      username : data.username  || username,
      nombre   : data.nombre    || username,
      rol      : data.rol       || "operario",
      permisos : data.permisos  || null,
    }));

    // ── 4. Feedback visual y redirigir ──
    btn.querySelector(".btn-text").textContent = "✓ Acceso concedido";
    btn.style.background    = "linear-gradient(135deg, #064e3b, #065f46)";
    btn.style.borderColor   = "rgba(16,185,129,0.5)";
    btn.style.color         = "#10b981";

    setTimeout(() => window.location.href = "index.html", 600);

  } catch (err) {
    // Traducir códigos de error de Firebase Auth al español
    const errores = {
      "auth/invalid-credential"       : "Usuario o contraseña incorrectos",
      "auth/user-not-found"           : "Usuario no encontrado",
      "auth/wrong-password"           : "Contraseña incorrecta",
      "auth/too-many-requests"        : "Demasiados intentos. Espera unos minutos.",
      "auth/network-request-failed"   : "Error de conexión. Revisa tu internet.",
      "auth/user-disabled"            : "Usuario desactivado.",
    };
    showError(errores[err.code] || "Error: " + err.message);
    Cargando.ocultar();

    btn.disabled = false;
    btn.classList.remove("loading");
    btn.querySelector(".btn-text").textContent = "Ingresar al sistema";
  }
};

document.addEventListener("keydown", (e) => {
  if (e.key === "Enter") window.iniciarSesion();
});