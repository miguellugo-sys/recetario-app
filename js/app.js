import { initializeApp } from "https://www.gstatic.com/firebasejs/10.4.0/firebase-app.js";
import { getFirestore, collection, getDocs, doc, setDoc, deleteDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.4.0/firebase-firestore.js";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.4.0/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.4.0/firebase-functions.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.4.0/firebase-storage.js";

const firebaseConfig = {
  apiKey: "AIzaSyBJs05is5zZ25rteHveq0ubaXtX1Xw1K_8",
  authDomain: "recetario-le-chique.firebaseapp.com",
  projectId: "recetario-le-chique",
  storageBucket: "recetario-le-chique.firebasestorage.app",
  messagingSenderId: "78526035298",
  appId: "1:78526035298:web:5d52c7422190a47f1fe83b"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);
const functions = getFunctions(app);
const storage = getStorage(app);

window.recetasDB = [];
window.recetaActual = null;
window.rendimientosDeseados = {};
window.usuarioActual = null;
window.perfilUsuario = null;
window.sucursalesConfig = [];
window.alergenosConfig = [];
let blockCounter = 0;

const MESES_LISTA = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
const UNIDADES_VALIDAS = ["Gr", "Kg", "Ml", "L", "Pax", "Porción", "Pz", "Cda", "Cdta", "Pizca", "Manojo"];

window.sanitizarUnidad = (u) => {
  if (!u) return 'Gr';
  const lower = String(u).toLowerCase().trim();
  if (['px', 'pax', 'pcx', 'pox', 'persona', 'personas'].includes(lower)) return 'Pax';
  if (['porcion', 'porción', 'porciones', 'trago', 'tragos', 'plato', 'platos'].includes(lower)) return 'Porción';
  if (['g', 'gr', 'gramo', 'gramos'].includes(lower)) return 'Gr';
  if (['kg', 'kilo', 'kilos', 'kilogramo', 'kilogramos'].includes(lower)) return 'Kg';
  if (['ml', 'mililitro', 'mililitros'].includes(lower)) return 'Ml';
  if (['l', 'lt', 'litro', 'litros'].includes(lower)) return 'L';
  if (['pz', 'pieza', 'piezas', 'unidad', 'unidades', 'unid'].includes(lower)) return 'Pz';
  if (['cda', 'cucharada', 'cucharadas'].includes(lower)) return 'Cda';
  if (['cdta', 'cucharadita', 'cucharaditas'].includes(lower)) return 'Cdta';
  if (['pizca', 'pizcas'].includes(lower)) return 'Pizca';
  if (['manojo', 'manojos'].includes(lower)) return 'Manojo';
  return 'Gr';
};

window.generarSlugId = (nombre) => {
  return String(nombre)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') + '-' + Date.now().toString().slice(-4);
};

window.obtenerFechaActual = () => {
  const f = new Date();
  return `${f.getDate().toString().padStart(2, '0')}/${(f.getMonth() + 1).toString().padStart(2, '0')}/${f.getFullYear()} ${f.getHours().toString().padStart(2, '0')}:${f.getMinutes().toString().padStart(2, '0')}`;
};

window.subirFotoReceta = async (archivoFoto, idReceta) => {
  if (!archivoFoto) return null;
  const referenciaFoto = ref(storage, `recetas/${idReceta}_${archivoFoto.name}`);
  const snapshot = await uploadBytes(referenciaFoto, archivoFoto);
  return await getDownloadURL(snapshot.ref);
};

window.onload = async () => {
  generarCheckboxes('contenedor-temporada', MESES_LISTA, 'mes');
};

onAuthStateChanged(auth, async (user) => {
  if (user) {
    let perfil = { rol: 'No Autorizado', sucursal: 'Ninguna', estado: 'Pendiente' };
    if (user.email.toLowerCase() === 'miguellugo@mlcocina.com') {
      perfil = { rol: 'SuperAdmin', sucursal: 'TODAS', estado: 'Activo' };
    } else {
      try {
        const docRef = doc(db, 'usuarios', user.email.toLowerCase());
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          perfil = snap.data();
          if (perfil.estado === 'Pendiente') { await signOut(auth); return; }
        } else {
          await signOut(auth); return;
        }
      } catch (e) { console.error(e); await signOut(auth); return; }
    }

    window.usuarioActual = user;
    window.perfilUsuario = perfil;

    document.getElementById('vista-login').classList.add('hidden');
    document.getElementById('app-principal').classList.remove('hidden');
    document.getElementById('user-email-display').innerText = user.email;
    document.getElementById('user-ceco-display').innerText = perfil.sucursal;
    document.getElementById('user-role-display').innerText = perfil.rol;

    const boxImportarLista = document.getElementById('box-importar-lista');
    const btnBackup = document.getElementById('btn-backup');

    if (perfil.rol === 'SuperAdmin') {
      document.getElementById('tab-editor').classList.remove('hidden');
      document.getElementById('tab-admin').classList.remove('hidden');
      document.getElementById('selector-editor').classList.remove('hidden');
      if (boxImportarLista) boxImportarLista.classList.remove('hidden');
      if (btnBackup) btnBackup.classList.remove('hidden');
    } else if (perfil.rol === 'Editor') {
      document.getElementById('tab-editor').classList.remove('hidden');
      document.getElementById('tab-admin').classList.add('hidden');
      document.getElementById('selector-editor').classList.add('hidden');
      if (boxImportarLista) boxImportarLista.classList.remove('hidden');
      if (btnBackup) btnBackup.classList.add('hidden');
    } else {
      document.getElementById('tab-editor').classList.add('hidden');
      document.getElementById('tab-admin').classList.add('hidden');
      if (boxImportarLista) boxImportarLista.classList.add('hidden');
      if (btnBackup) btnBackup.classList.add('hidden');
    }

    try { await window.cargarConfiguracionBD(); } catch (e) { console.error(e); }
    if (perfil.rol === 'SuperAdmin') {
      try { await window.cargarUsuariosBD(); } catch (e) { console.error(e); }
    }
    try {
      await window.obtenerRecetasDeFirebase();
      if (document.getElementById('contenedor-bloques-editor').children.length === 0) {
        window.agregarBloqueSubreceta();
      }
    } catch (e) { console.error(e); }

    window.cambiarPestaña('visor');
  } else {
    window.usuarioActual = null;
    window.perfilUsuario = null;
    document.getElementById('vista-login').classList.remove('hidden');
    document.getElementById('app-principal').classList.add('hidden');
  }
});

window.toggleRegistro = (isRegistro) => {
  document.getElementById('login-error').classList.add('hidden');
  if (isRegistro) {
    document.getElementById('login-title').innerText = "Solicitar Acceso";
    document.getElementById('login-subtitle').innerText = "Llena tus datos para revisión corporativa";
    document.getElementById('box-btn-iniciar').classList.add('hidden');
    document.getElementById('box-btn-registrar').classList.remove('hidden');
    document.getElementById('box-campos-registro').classList.remove('hidden');
  } else {
    document.getElementById('login-title').innerText = "Acceso Restringido";
    document.getElementById('login-subtitle').innerText = "Inicia sesión con tu cuenta corporativa";
    document.getElementById('box-btn-iniciar').classList.remove('hidden');
    document.getElementById('box-btn-registrar').classList.add('hidden');
    document.getElementById('box-campos-registro').classList.add('hidden');
  }
};

window.iniciarSesion = async () => {
  const e = document.getElementById('login-email').value.trim();
  const p = document.getElementById('login-password').value;
  const err = document.getElementById('login-error');
  err.className = "text-rose-600 text-xs text-center mt-4 hidden font-bold";
  try {
    await signInWithEmailAndPassword(auth, e, p);
  } catch (error) {
    err.innerText = "Credenciales incorrectas o cuenta pendiente de aprobación.";
    err.classList.remove('hidden');
  }
};

window.registrarCuenta = async () => {
  const e = document.getElementById('login-email').value.trim().toLowerCase();
  const p = document.getElementById('login-password').value;
  const nombreUsuario = document.getElementById('reg-nombre').value.trim();
  const puestoUsuario = document.getElementById('reg-puesto').value.trim();
  const sucursalUsuario = document.getElementById('reg-sucursal').value.trim();
  const err = document.getElementById('login-error');

  if (!nombreUsuario || !puestoUsuario || !sucursalUsuario) {
    err.innerText = "Llena todos los campos.";
    err.className = "text-rose-600 text-xs text-center mt-4 font-bold";
    return;
  }
  if (p.length < 6) {
    err.innerText = "Contraseña mín. 6 caracteres.";
    err.className = "text-rose-600 text-xs text-center mt-4 font-bold";
    return;
  }

  err.innerText = "Procesando solicitud...";
  err.className = "text-zinc-500 text-xs text-center mt-4 font-bold";

  try {
    await createUserWithEmailAndPassword(auth, e, p);

    try {
      const notificar = httpsCallable(functions, 'notificarTelegram');
      await notificar({ nombre: nombreUsuario, puesto: puestoUsuario, sucursal: sucursalUsuario, email: e });
    } catch (fnErr) { console.warn("Aviso Telegram omitido:", fnErr); }

    await setDoc(doc(db, 'usuarios', e), {
      email: e,
      nombre: nombreUsuario,
      puesto: puestoUsuario,
      rol: 'Lector',
      sucursal: sucursalUsuario,
      estado: 'Pendiente'
    });

    await signOut(auth);
    err.innerText = "¡Solicitud enviada! Espera aprobación del administrador.";
    err.className = "text-green-600 text-xs text-center mt-4 font-bold";
    ['login-email', 'login-password', 'reg-nombre', 'reg-puesto', 'reg-sucursal'].forEach(id => {
      document.getElementById(id).value = '';
    });
  } catch (error) {
    err.innerText = "Error o correo ya registrado.";
    err.className = "text-rose-600 text-xs text-center mt-4 font-bold";
  }
};

window.cerrarSesion = () => signOut(auth);

window.cargarConfiguracionBD = async () => {
  const docRefSucursales = doc(db, 'configuracion', 'sucursales');
  const snapSuc = await getDoc(docRefSucursales);
  if (snapSuc.exists()) {
    window.sucursalesConfig = snapSuc.data().lista || [];
  } else {
    window.sucursalesConfig = ['Le Chique', 'Eventos', 'Xuna', 'Texas', 'NY'];
    await setDoc(docRefSucursales, { lista: window.sucursalesConfig });
  }

  let optionsHtml = '<option value="Global">Global (Compartida)</option>';
  window.sucursalesConfig.forEach(s => { optionsHtml += `<option value="${s}">${s}</option>`; });
  document.getElementById('edit-sucursal').innerHTML = optionsHtml;
  window.renderizarListaSucursalesAdmin();

  const docRefAlergenos = doc(db, 'configuracion', 'alergenos');
  const snapAler = await getDoc(docRefAlergenos);
  if (snapAler.exists()) {
    window.alergenosConfig = snapAler.data().lista || [];
  } else {
    window.alergenosConfig = ["Gluten", "Crustáceos", "Huevos", "Pescado", "Cacahuetes", "Soja", "Lácteos", "Frutos de cáscara", "Apio", "Mostaza", "Sésamo", "Sulfitos", "Altramuces", "Moluscos"];
    await setDoc(docRefAlergenos, { lista: window.alergenosConfig });
  }
  generarCheckboxes('contenedor-alergenos', window.alergenosConfig, 'alergeno');
  window.renderizarListaAlergenosAdmin();

  if (window.perfilUsuario && window.perfilUsuario.rol === 'SuperAdmin') {
    const docRefApi = doc(db, 'configuracion', 'api');
    const snapApi = await getDoc(docRefApi);
    if (snapApi.exists() && snapApi.data().gemini) {
      document.getElementById('admin-api-key').value = snapApi.data().gemini;
    }
  }
};

window.adminGuardarApiKey = async () => {
  const key = document.getElementById('admin-api-key').value.trim();
  if (!key) return;
  await setDoc(doc(db, 'configuracion', 'api'), { gemini: key }, { merge: true });
  alert("Llave de IA guardada correctamente en el servidor.");
};

window.renderizarListaSucursalesAdmin = () => {
  const ul = document.getElementById('lista-sucursales-admin');
  if (!ul) return;
  ul.innerHTML = window.sucursalesConfig.map(s =>
    `<li class="flex justify-between items-center bg-zinc-50 p-2 border border-zinc-100 rounded-sm text-xs font-bold text-zinc-700 uppercase">${s} <button onclick="adminBorrarSucursal('${s}')" class="text-rose-600 hover:bg-rose-100 px-2 py-1 rounded">X</button></li>`
  ).join('');
};

window.adminGuardarSucursal = async () => {
  const n = document.getElementById('admin-new-sucursal').value.trim();
  if (!n || window.sucursalesConfig.includes(n)) return;
  window.sucursalesConfig.push(n);
  await setDoc(doc(db, 'configuracion', 'sucursales'), { lista: window.sucursalesConfig });
  document.getElementById('admin-new-sucursal').value = '';
  await window.cargarConfiguracionBD();
  await window.cargarUsuariosBD();
};

window.adminBorrarSucursal = async (nombre) => {
  if (!confirm(`¿Borrar sucursal ${nombre}?`)) return;
  window.sucursalesConfig = window.sucursalesConfig.filter(s => s !== nombre);
  await setDoc(doc(db, 'configuracion', 'sucursales'), { lista: window.sucursalesConfig });
  await window.cargarConfiguracionBD();
  await window.cargarUsuariosBD();
};

window.renderizarListaAlergenosAdmin = () => {
  const ul = document.getElementById('lista-alergenos-admin');
  if (!ul) return;
  ul.innerHTML = window.alergenosConfig.map(a =>
    `<li class="flex justify-between items-center bg-zinc-50 p-2 border border-zinc-100 rounded-sm text-[10px] font-bold text-zinc-700 uppercase">${a} <button onclick="adminBorrarAlergeno('${a}')" class="text-rose-600 hover:bg-rose-100 px-2 py-1 rounded">X</button></li>`
  ).join('');
};

window.adminGuardarAlergeno = async () => {
  const n = document.getElementById('admin-new-alergeno').value.trim();
  if (!n) return;
  const nombreAlergeno = n.charAt(0).toUpperCase() + n.slice(1).toLowerCase();
  if (window.alergenosConfig.includes(nombreAlergeno)) return;
  window.alergenosConfig.push(nombreAlergeno);
  window.alergenosConfig.sort();
  await setDoc(doc(db, 'configuracion', 'alergenos'), { lista: window.alergenosConfig });
  document.getElementById('admin-new-alergeno').value = '';
  await window.cargarConfiguracionBD();
};

window.adminBorrarAlergeno = async (nombre) => {
  if (!confirm(`¿Borrar alérgeno: ${nombre}?`)) return;
  window.alergenosConfig = window.alergenosConfig.filter(a => a !== nombre);
  await setDoc(doc(db, 'configuracion', 'alergenos'), { lista: window.alergenosConfig });
  await window.cargarConfiguracionBD();
};

window.cargarUsuariosBD = async () => {
  try {
    const snap = await getDocs(collection(db, 'usuarios'));
    const ulPendientes = document.getElementById('lista-pendientes-admin');
    const ulAutorizados = document.getElementById('lista-usuarios-admin');
    document.getElementById('mensaje-error-admin').classList.add('hidden');

    let htmlPendientes = '';
    let htmlAutorizados = '';
    let opcionesSucursalAdmin = '<option value="TODAS">TODAS (Global)</option>';
    window.sucursalesConfig.forEach(s => opcionesSucursalAdmin += `<option value="${s}">${s}</option>`);

    snap.forEach(documento => {
      const d = documento.data();
      if (!d || !d.email) return;
      const idSeguro = String(d.email).replace(/[^a-zA-Z0-9]/g, '');

      if (d.estado === 'Pendiente') {
        const infoExtra = d.nombre ? `<div class="text-[10px] font-normal text-zinc-500 mt-1">👤 ${d.nombre} - ${d.puesto} (De: ${d.sucursal})</div>` : '';
        htmlPendientes += `<li class="bg-zinc-50 p-3 border border-zinc-200 rounded-sm shadow-sm"><div class="font-bold text-zinc-800 text-xs mb-3">${d.email}${infoExtra}</div><div class="flex gap-2 mb-3"><select id="rol-${idSeguro}" class="flex-1 p-1 border border-zinc-300 rounded-sm text-[10px] uppercase font-bold text-zinc-700 outline-none bg-white"><option value="Lector">Lector (Solo PDF)</option><option value="Editor">Admin Editor (Crea)</option></select><select id="ceco-${idSeguro}" class="flex-1 p-1 border border-zinc-300 rounded-sm text-[10px] uppercase font-bold text-zinc-700 outline-none bg-white">${opcionesSucursalAdmin}</select></div><div class="flex gap-2"><button onclick="adminAprobarUsuario('${d.email}', '${idSeguro}')" class="flex-1 bg-green-600 hover:bg-green-700 text-white text-[10px] tracking-widest font-bold uppercase py-2 rounded-sm transition">Aprobar</button><button onclick="adminRechazarUsuario('${d.email}')" class="flex-1 bg-rose-600 hover:bg-rose-700 text-white text-[10px] tracking-widest font-bold uppercase py-2 rounded-sm transition">Rechazar</button></div></li>`;
      } else {
        const infoExtraAuth = d.nombre ? `<span class="block text-[9px] font-normal text-zinc-400 mt-0.5">${d.nombre} - ${d.puesto}</span>` : '';
        let opcionesCecoAuth = `<option value="TODAS" ${d.sucursal === 'TODAS' ? 'selected' : ''}>TODAS (Global)</option>`;
        window.sucursalesConfig.forEach(s => {
          opcionesCecoAuth += `<option value="${s}" ${d.sucursal === s ? 'selected' : ''}>${s}</option>`;
        });
        htmlAutorizados += `<li class="bg-zinc-50 p-3 border border-zinc-200 rounded-sm shadow-sm mb-2"><div class="flex justify-between items-start mb-3"><div><strong class="text-zinc-800 text-xs">${d.email}</strong>${infoExtraAuth}</div><button onclick="adminBorrarUsuario('${d.email}')" class="text-rose-600 text-[10px] font-bold hover:underline">Revocar Acceso</button></div><div class="flex gap-2 mb-3"><select id="rol-auth-${idSeguro}" class="flex-1 p-1 border border-zinc-300 rounded-sm text-[10px] uppercase font-bold text-zinc-700 outline-none bg-white"><option value="Lector" ${d.rol === 'Lector' ? 'selected' : ''}>Lector (Solo PDF)</option><option value="Editor" ${d.rol === 'Editor' ? 'selected' : ''}>Admin Editor (Crea)</option></select><select id="ceco-auth-${idSeguro}" class="flex-1 p-1 border border-zinc-300 rounded-sm text-[10px] uppercase font-bold text-zinc-700 outline-none bg-white">${opcionesCecoAuth}</select></div><button onclick="adminActualizarUsuario('${d.email}', '${idSeguro}')" class="w-full bg-zinc-200 hover:bg-zinc-300 text-zinc-800 text-[10px] tracking-widest font-bold uppercase py-1.5 rounded-sm transition">Guardar Cambios</button></li>`;
      }
    });

    ulPendientes.innerHTML = htmlPendientes || '<li class="text-[10px] text-zinc-400 uppercase tracking-widest p-2 border border-dashed border-zinc-200 text-center rounded-sm">No hay solicitudes pendientes</li>';
    ulAutorizados.innerHTML = htmlAutorizados || '<li class="text-[10px] text-zinc-400 uppercase tracking-widest p-2 border border-dashed border-zinc-200 text-center rounded-sm">Ningún usuario autorizado</li>';
  } catch (errorLog) {
    console.error("Fallo Firebase:", errorLog);
    const msjError = document.getElementById('mensaje-error-admin');
    msjError.innerText = "Error leyendo usuarios.";
    msjError.classList.remove('hidden');
  }
};

window.adminAprobarUsuario = async (email, idSeguro) => {
  await setDoc(doc(db, 'usuarios', email), {
    email,
    rol: document.getElementById(`rol-${idSeguro}`).value,
    sucursal: document.getElementById(`ceco-${idSeguro}`).value,
    estado: 'Activo'
  }, { merge: true });
  await window.cargarUsuariosBD();
};

window.adminActualizarUsuario = async (email, idSeguro) => {
  try {
    await setDoc(doc(db, 'usuarios', email), {
      email,
      rol: document.getElementById(`rol-auth-${idSeguro}`).value,
      sucursal: document.getElementById(`ceco-auth-${idSeguro}`).value,
      estado: 'Activo'
    }, { merge: true });
    alert(`Permisos actualizados para ${email}`);
    await window.cargarUsuariosBD();
  } catch (e) { alert("Error al actualizar"); }
};

window.adminRechazarUsuario = async (email) => {
  if (!confirm(`¿Rechazar solicitud de ${email}?`)) return;
  await deleteDoc(doc(db, 'usuarios', email));
  await window.cargarUsuariosBD();
};

window.adminBorrarUsuario = async (email) => {
  if (!confirm(`¿Revocar acceso definitivo a ${email}?`)) return;
  await deleteDoc(doc(db, 'usuarios', email));
  await window.cargarUsuariosBD();
};

// FUNCIÓN AUXILIAR PARA CONVERTIR ARCHIVO A BASE64
const archivoABase64 = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.split(',')[1]);
  reader.onerror = reject;
  reader.readAsDataURL(file);
});

// EXTRAER RECETA DESDE IMAGEN O PDF MEDIANTE CLOUD FUNCTION (GEMINI)
const extraerRecetaConGemini = async (file) => {
  const base64String = await archivoABase64(file);
  const mimeType = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
  const promptIA = `Eres un chef ejecutivo de alta cocina. Extrae TODOS los bloques, ingredientes con sus notas técnicas, cantidades exactas, rendimientos, alérgenos y procedimientos de esta ficha técnica y devuélvelos ESTRICTAMENTE en este formato JSON:
  {
    "nombre": "Nombre oficial de la receta",
    "rendimiento_base": 1000,
    "unidad_base": "Gr",
    "sucursal": "Le Chique",
    "partida": "POSTRES",
    "tipo": "Tipo y temperaturas de servicio si aparecen",
    "alergenos": ["Lácteos"],
    "bloques": [
      {
        "nombre": "NOMBRE DEL BLOQUE O SUB-RECETA",
        "rendimiento": 300,
        "unidad": "Gr",
        "procedimiento": "Procedimiento técnico completo e íntegro, incluyendo parámetros PAC/POD o dosificación si aparecen.",
        "ingredientes": [
          { "nombre": "INGREDIENTE (con nota técnica si aparece)", "cantidad": 350, "unidad": "Gr" }
        ]
      }
    ]
  }`;

  const consultarGemini = httpsCallable(functions, 'consultarGemini');
  const respuesta = await consultarGemini({
    payload: {
      contents: [{
        parts: [
          { text: promptIA },
          { inline_data: { mime_type: mimeType, data: base64String } }
        ]
      }],
      generationConfig: { response_mime_type: "application/json" }
    }
  });

  const textoJSON = respuesta.data.candidates[0].content.parts[0].text;
  return JSON.parse(textoJSON);
};

// ESCANEAR EN EL EDITOR AVANZADO
window.procesarFotoIA = async (event) => {
  const file = event.target.files[0];
  if (!file) return;

  const msgEstado = document.getElementById('mensaje-estado');
  const loader = document.getElementById('loader-guardar');
  msgEstado.innerText = "🤖 Analizando documento con IA...";
  msgEstado.className = "text-indigo-600 font-bold text-sm";
  loader.style.display = 'block';

  try {
    const recetaExtraida = await extraerRecetaConGemini(file);
    document.getElementById('edit-nombre').value = recetaExtraida.nombre || '';
    document.getElementById('edit-pax-base').value = recetaExtraida.rendimiento_base || 1;
    document.getElementById('edit-unidad-base').value = window.sanitizarUnidad(recetaExtraida.unidad_base);
    document.getElementById('edit-partida').value = recetaExtraida.partida || '';
    document.getElementById('edit-tipo').value = recetaExtraida.tipo || '';

    const alergenosIA = (recetaExtraida.alergenos || []).map(a => a.toLowerCase());
    document.querySelectorAll('.chk-alergeno').forEach(cb => {
      cb.checked = alergenosIA.includes(cb.value.toLowerCase());
    });

    document.getElementById('contenedor-bloques-editor').innerHTML = '';
    if (recetaExtraida.bloques && recetaExtraida.bloques.length > 0) {
      recetaExtraida.bloques.forEach(b =>
        window.agregarBloqueSubreceta(b.nombre, b.rendimiento, window.sanitizarUnidad(b.unidad), b.procedimiento, b.ingredientes)
      );
    } else {
      window.agregarBloqueSubreceta();
    }

    msgEstado.innerText = "✨ ¡Receta transcrita con éxito! Revisa y guarda.";
    msgEstado.className = "text-green-600 font-bold text-sm";
    setTimeout(() => msgEstado.innerText = "", 6000);
  } catch (e) {
    console.error(e);
    msgEstado.innerText = "❌ Falló la transcripción IA. Verifica la llave API en Panel Admin.";
    msgEstado.className = "text-rose-900 font-bold text-xs";
  } finally {
    loader.style.display = 'none';
    event.target.value = '';
  }
};

// NOTIFICACIÓN EN PESTAÑA MIS RECETAS
window.notificarEnLista = (mensaje, tipo = 'info') => {
  const banner = document.getElementById('estado-carga-lista');
  if (!banner) return;
  const estilos = {
    info: 'bg-zinc-50 text-zinc-700 border-zinc-200',
    exito: 'bg-green-50 text-green-800 border-green-200',
    error: 'bg-rose-50 text-rose-900 border-rose-200'
  };
  banner.className = `mb-4 p-3 rounded-sm text-xs font-bold uppercase tracking-wider border ${estilos[tipo]}`;
  banner.innerText = mensaje;
  banner.classList.remove('hidden');
  if (tipo !== 'info') {
    setTimeout(() => banner.classList.add('hidden'), 6000);
  }
};

// GUARDAR OBJETO DE RECETA NORMALIZADO EN FIRESTORE
const registrarObjetoRecetaEnBD = async (r, fechaStr, autor) => {
  if (!r || !r.nombre) return false;

  const id = r.id || window.generarSlugId(r.nombre);
  const sucursalDefault = (window.perfilUsuario && window.perfilUsuario.sucursal !== 'TODAS')
    ? window.perfilUsuario.sucursal
    : 'Le Chique';

  const bloquesLimpios = (r.bloques || []).map(b => ({
    nombre: b.nombre || 'Preparación Base',
    rendimiento: parseFloat(b.rendimiento) || parseFloat(r.rendimiento_base) || 1,
    unidad: window.sanitizarUnidad(b.unidad || r.unidad_base),
    procedimiento: b.procedimiento || '',
    ingredientes: (b.ingredientes || []).map(ing => ({
      nombre: ing.nombre,
      cantidad: parseFloat(ing.cantidad) || 0,
      unidad: window.sanitizarUnidad(ing.unidad)
    }))
  }));

  const datosReceta = {
    id,
    nombre: r.nombre,
    fotoUrl: r.fotoUrl || null,
    rendimiento_base: parseFloat(r.rendimiento_base) || 1,
    unidad_base: window.sanitizarUnidad(r.unidad_base),
    sucursal: r.sucursal || sucursalDefault,
    partida: r.partida || 'POSTRES',
    tipo: r.tipo || '',
    alergenos: Array.isArray(r.alergenos) ? r.alergenos : [],
    temporada: Array.isArray(r.temporada) ? r.temporada : [],
    bloques: bloquesLimpios,
    auditoria: {
      modificado_por: autor,
      fecha: fechaStr
    }
  };

  await setDoc(doc(db, 'recetas', id), datosReceta);
  return true;
};

// CARGAR RECETAS DIRECTAMENTE DESDE LA SECCIÓN "MIS RECETAS" (.JSON, .PDF O IMAGEN)
window.procesarArchivoReceta = async (event) => {
  const archivos = Array.from(event.target.files || []);
  if (archivos.length === 0) return;

  window.notificarEnLista(`⏳ Procesando ${archivos.length} archivo(s)...`, 'info');

  const fechaStr = window.obtenerFechaActual();
  const autor = (window.usuarioActual && window.usuarioActual.email) ? window.usuarioActual.email : 'Admin';
  let totalGuardadas = 0;

  try {
    for (const file of archivos) {
      const esJSON = file.name.toLowerCase().endsWith('.json') || file.type === 'application/json';

      if (esJSON) {
        const texto = await file.text();
        const contenido = JSON.parse(texto);
        const listaRecetas = Array.isArray(contenido) ? contenido : [contenido];

        for (const r of listaRecetas) {
          const ok = await registrarObjetoRecetaEnBD(r, fechaStr, autor);
          if (ok) totalGuardadas++;
        }
      } else {
        window.notificarEnLista(`🤖 Extrayendo "${file.name}" con IA y registrando...`, 'info');
        const recetaIA = await extraerRecetaConGemini(file);
        const ok = await registrarObjetoRecetaEnBD(recetaIA, fechaStr, autor);
        if (ok) totalGuardadas++;
      }
    }

    await window.obtenerRecetasDeFirebase();
    window.notificarEnLista(`✅ ${totalGuardadas} receta(s) registrada(s) correctamente en el sistema`, 'exito');
  } catch (error) {
    console.error('Error al cargar receta:', error);
    window.notificarEnLista('❌ Error al procesar el archivo. Verifica que sea un JSON válido o que la IA esté activa para PDFs.', 'error');
  } finally {
    event.target.value = '';
  }
};

window.obtenerRecetasDeFirebase = async () => {
  if (!window.perfilUsuario) return;
  const selectVisor = document.getElementById('selector-receta');
  const selectEditor = document.getElementById('selector-editor');
  const selectImportar = document.getElementById('selector-importar-base');
  selectVisor.innerHTML = '<option value="">Descargando...</option>';

  try {
    const querySnapshot = await getDocs(collection(db, "recetas"));
    window.recetasDB = [];
    querySnapshot.forEach((documento) => {
      const data = documento.data();
      if (!data.nombre) data.nombre = 'Receta sin nombre';
      if (!data.id) data.id = documento.id;
      const recSucursal = data.sucursal || 'Le Chique';

      if (
        window.perfilUsuario.rol === "SuperAdmin" ||
        window.perfilUsuario.sucursal === "TODAS" ||
        recSucursal === "Global" ||
        recSucursal === window.perfilUsuario.sucursal
      ) {
        window.recetasDB.push(data);
      }
    });

    selectVisor.innerHTML = '<option value="">-- Selecciona una receta --</option>';
    if (selectEditor) selectEditor.innerHTML = '<option value="">+ CREAR NUEVA RECETA</option>';
    if (selectImportar) selectImportar.innerHTML = '<option value="">-- Selecciona receta base --</option>';

    window.recetasDB.sort((a, b) => (a.nombre ? String(a.nombre) : '').localeCompare(b.nombre ? String(b.nombre) : ''));

    window.recetasDB.forEach(receta => {
      selectVisor.innerHTML += `<option value="${receta.id}">${receta.nombre}</option>`;
      if (selectEditor) selectEditor.innerHTML += `<option value="${receta.id}">Editar: ${receta.nombre}</option>`;
      if (selectImportar) selectImportar.innerHTML += `<option value="${receta.id}">${receta.nombre} (${receta.rendimiento_base} ${window.sanitizarUnidad(receta.unidad_base)})</option>`;
    });

    window.renderizarListaRecetas(document.getElementById('input-buscador')?.value || '');
  } catch (error) {
    console.error("Error BD:", error);
    selectVisor.innerHTML = `<option value="">❌ Error al cargar recetas</option>`;
  }
};

function generarCheckboxes(containerId, items, namePrefix) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = items.map(item =>
    `<label class="flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-sm border border-zinc-200 cursor-pointer hover:bg-zinc-50 transition"><input type="checkbox" value="${item}" class="chk-${namePrefix} w-3.5 h-3.5 accent-rose-900"><span class="text-[11px] uppercase tracking-wide font-semibold text-zinc-600">${item}</span></label>`
  ).join('');
}

window.formatearCantidadInteligente = (cantidad, unidad) => {
  let cant = parseFloat(cantidad) || 0;
  let uni = (unidad || '').trim().toLowerCase();
  if ((uni === 'gr' || uni === 'g') && cant >= 1000) {
    cant = cant / 1000; uni = 'kg';
  } else if (uni === 'ml' && cant >= 1000) {
    cant = cant / 1000; uni = 'l';
  }
  return {
    cantidad: cant.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 3 }),
    unidad: uni.toUpperCase()
  };
};

window.filtrarRecetas = () => {
  window.renderizarListaRecetas(document.getElementById('input-buscador').value);
};

window.renderizarListaRecetas = (textoFiltro = '') => {
  const t = document.getElementById('tabla-todas-recetas');
  const filtro = textoFiltro.toLowerCase();
  const filtradas = window.recetasDB.filter(r =>
    (r.nombre ? String(r.nombre).toLowerCase() : '').includes(filtro) ||
    (r.partida ? String(r.partida).toLowerCase() : '').includes(filtro) ||
    (r.sucursal ? String(r.sucursal).toLowerCase() : '').includes(filtro)
  );

  const esSuperAdmin = window.perfilUsuario && window.perfilUsuario.rol === 'SuperAdmin';
  if (esSuperAdmin) {
    document.getElementById('col-acciones').classList.remove('hidden');
  } else {
    document.getElementById('col-acciones').classList.add('hidden');
  }

  t.innerHTML = filtradas.map(r => {
    const accionesHtml = esSuperAdmin
      ? `<td class="p-4 text-center space-x-2 whitespace-nowrap"><button onclick="event.stopPropagation(); editarReceta('${r.id}')" class="border border-zinc-300 text-zinc-600 hover:bg-zinc-100 font-bold px-3 py-1.5 rounded-sm text-[10px] uppercase tracking-widest transition">Editar</button><button onclick="event.stopPropagation(); eliminarReceta(event, '${r.id}')" class="border border-rose-200 text-rose-900 hover:bg-rose-50 font-bold px-3 py-1.5 rounded-sm text-[10px] uppercase tracking-widest transition">Borrar</button></td>`
      : '';

    const fechaStr = (r.auditoria && r.auditoria.fecha) ? String(r.auditoria.fecha).split(' ')[0] : '---';

    return `<tr class="border-b border-zinc-100 hover:bg-zinc-50 transition cursor-pointer" onclick="document.getElementById('selector-receta').value = '${r.id}'; cargarRecetaSeleccionada(); cambiarPestaña('visor');"><td class="p-4 font-bold text-zinc-800">${r.nombre}</td><td class="p-4"><span class="pill pill-ceco">${r.sucursal || 'Le Chique'}</span></td><td class="p-4 text-zinc-500 uppercase tracking-wider text-[10px] font-bold">${r.partida || '---'}</td><td class="p-4 text-zinc-600 uppercase tracking-wider text-[10px] font-semibold">${fechaStr}</td>${accionesHtml}</tr>`;
  }).join('') || `<tr><td colspan="${esSuperAdmin ? 5 : 4}" class="p-8 text-center text-zinc-400 text-sm tracking-wide uppercase">No hay recetas registradas</td></tr>`;
};

window.editarReceta = (id) => {
  document.getElementById('selector-editor').value = id;
  window.cargarEnEditor();
  window.cambiarPestaña('editor');
};

window.cargarEnEditor = () => {
  const id = document.getElementById('selector-editor').value;
  window.limpiarFormularioBase();
  if (id) {
    const r = window.recetasDB.find(x => x.id === id);
    if (!r) return;
    document.getElementById('edit-nombre').value = r.nombre;
    document.getElementById('edit-pax-base').value = r.rendimiento_base;
    document.getElementById('edit-unidad-base').value = window.sanitizarUnidad(r.unidad_base);
    document.getElementById('edit-partida').value = r.partida || '';
    document.getElementById('edit-tipo').value = r.tipo || '';
    document.getElementById('edit-sucursal').value = r.sucursal || 'Le Chique';

    document.querySelectorAll('.chk-alergeno').forEach(cb => cb.checked = (r.alergenos || []).includes(cb.value));
    document.querySelectorAll('.chk-mes').forEach(cb => cb.checked = (r.temporada || []).includes(cb.value));

    if (r.bloques && r.bloques.length > 0) {
      r.bloques.forEach(b => window.agregarBloqueSubreceta(b.nombre, b.rendimiento, b.unidad, b.procedimiento, b.ingredientes));
    } else {
      window.agregarBloqueSubreceta('Base', r.rendimiento_base, r.unidad_base, r.procedimiento, r.ingredientes);
    }
  } else {
    window.agregarBloqueSubreceta();
  }
};

window.limpiarFormularioBase = () => {
  document.getElementById('edit-nombre').value = '';
  document.getElementById('edit-pax-base').value = '1';
  document.getElementById('edit-unidad-base').value = 'Kg';
  document.getElementById('edit-partida').value = '';
  document.getElementById('edit-tipo').value = '';
  if (document.getElementById('edit-foto-input')) document.getElementById('edit-foto-input').value = '';
  document.getElementById('edit-sucursal').value = (window.perfilUsuario && window.perfilUsuario.sucursal === 'TODAS')
    ? 'Global'
    : ((window.perfilUsuario && window.perfilUsuario.sucursal) || 'Le Chique');
  document.querySelectorAll('.chk-alergeno, .chk-mes').forEach(cb => cb.checked = false);
  document.getElementById('contenedor-bloques-editor').innerHTML = '';
};

window.limpiarEditor = () => {
  if (document.getElementById('selector-editor')) document.getElementById('selector-editor').value = '';
  window.limpiarFormularioBase();
  window.agregarBloqueSubreceta();
};

window.eliminarReceta = async (event, id) => {
  if (event) event.stopPropagation();
  if (!confirm("¿Eliminar receta permanentemente?")) return;
  try {
    await deleteDoc(doc(db, "recetas", id));
    await window.obtenerRecetasDeFirebase();
    window.limpiarEditor();
  } catch (e) {
    alert("Error al borrar la receta.");
  }
};

window.mostrarMensaje = (texto, claseColor) => {
  const span = document.getElementById('mensaje-estado');
  if (!span) return;
  span.innerText = texto;
  span.className = `text-sm font-bold ${claseColor}`;
  setTimeout(() => span.innerText = "", 5000);
};

window.descargarBackup = () => {
  if (!window.recetasDB || window.recetasDB.length === 0) return alert("Nada que respaldar.");
  const a = document.createElement('a');
  const jsonStr = JSON.stringify(window.recetasDB, null, 2);
  const urlObject = URL.createObjectURL(new Blob([jsonStr], { type: "application/json" }));
  a.href = urlObject;
  a.download = `Backup_LeChique_${new Date().toISOString().split('T')[0]}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(urlObject);
};

window.guardarReceta = async () => {
  const nombre = document.getElementById('edit-nombre').value.trim();
  const rendimiento_base = parseFloat(document.getElementById('edit-pax-base').value);
  const unidad_base = window.sanitizarUnidad(document.getElementById('edit-unidad-base').value);

  if (!nombre || !rendimiento_base || isNaN(rendimiento_base)) {
    return window.mostrarMensaje("Falta Nombre o Rendimiento.", "text-rose-900");
  }

  const bloques = [];
  document.querySelectorAll('.bloque-receta').forEach(b => {
    const ingredientes = [];
    b.querySelectorAll('.fila-ingrediente').forEach(fila => {
      const ingNombre = fila.querySelector('.ing-nombre').value.trim();
      const ingCant = parseFloat(fila.querySelector('.ing-cant').value);
      if (ingNombre && !isNaN(ingCant)) {
        ingredientes.push({
          nombre: ingNombre,
          cantidad: ingCant,
          unidad: window.sanitizarUnidad(fila.querySelector('.ing-unidad').value)
        });
      }
    });
    bloques.push({
      nombre: b.querySelector('.b-nombre').value.trim() || "Preparación Base",
      rendimiento: parseFloat(b.querySelector('.b-rend').value) || rendimiento_base,
      unidad: window.sanitizarUnidad(b.querySelector('.b-uni').value || unidad_base),
      ingredientes,
      procedimiento: b.querySelector('.b-proc').value.trim()
    });
  });

  let id = document.getElementById('selector-editor').value;
  const recetaExistente = id ? window.recetasDB.find(x => x.id === id) : null;
  if (!id || (window.perfilUsuario && window.perfilUsuario.rol === 'Editor')) {
    id = window.generarSlugId(nombre);
  }

  document.getElementById('loader-guardar').style.display = 'block';

  try {
    const archivoFoto = document.getElementById('edit-foto-input')?.files[0];
    let fotoUrl = recetaExistente?.fotoUrl || null;
    if (archivoFoto) {
      fotoUrl = await window.subirFotoReceta(archivoFoto, id);
    }

    const datos = {
      id,
      nombre,
      fotoUrl,
      rendimiento_base,
      unidad_base,
      sucursal: document.getElementById('edit-sucursal').value,
      partida: document.getElementById('edit-partida').value.trim(),
      tipo: document.getElementById('edit-tipo').value.trim(),
      alergenos: Array.from(document.querySelectorAll('.chk-alergeno:checked')).map(cb => cb.value),
      temporada: Array.from(document.querySelectorAll('.chk-mes:checked')).map(cb => cb.value),
      bloques,
      auditoria: {
        modificado_por: (window.usuarioActual && window.usuarioActual.email) ? window.usuarioActual.email : "Admin",
        fecha: window.obtenerFechaActual()
      }
    };

    await setDoc(doc(db, "recetas", id), datos);
    window.mostrarMensaje("✅ Receta guardada", "text-green-600");
    await window.obtenerRecetasDeFirebase();
    window.limpiarEditor();
  } catch (error) {
    console.error(error);
    window.mostrarMensaje("❌ Error al guardar.", "text-rose-900");
  } finally {
    document.getElementById('loader-guardar').style.display = 'none';
  }
};

window.cargarRecetaSeleccionada = () => {
  window.recetaActual = window.recetasDB.find(r => r.id === document.getElementById('selector-receta').value);
  window.rendimientosDeseados = {};

  if (window.recetaActual) {
    document.getElementById('contenido-receta').classList.remove('hidden');
    document.getElementById('titulo-receta').innerText = window.recetaActual.nombre;
    document.title = window.recetaActual.nombre;

    const pillCeco = document.getElementById('visor-ceco');
    pillCeco.classList.remove('hidden');
    pillCeco.innerText = window.recetaActual.sucursal || 'Le Chique';

    const unidadSanitizada = window.sanitizarUnidad(window.recetaActual.unidad_base);
    document.getElementById('input-pax').value = window.recetaActual.rendimiento_base;
    document.getElementById('display-pax').innerText = window.recetaActual.rendimiento_base.toLocaleString('en-US');
    document.getElementById('display-unidad-input').value = unidadSanitizada;
    document.getElementById('display-unidad').innerText = unidadSanitizada;

    document.getElementById('visor-partida').innerText = window.recetaActual.partida || "---";
    document.getElementById('visor-tipo').innerText = window.recetaActual.tipo || "---";
    document.getElementById('visor-alergenos').innerHTML = (window.recetaActual.alergenos || []).map(a => `<span class="pill pill-alergeno">${a}</span>`).join('') || "-";
    document.getElementById('visor-temporada').innerHTML = (window.recetaActual.temporada || []).map(t => `<span class="pill">${t}</span>`).join('') || "TODO EL AÑO";
    document.getElementById('visor-auditoria').innerText = (window.recetaActual.auditoria && window.recetaActual.auditoria.modificado_por)
      ? `${window.recetaActual.auditoria.modificado_por} (${window.recetaActual.auditoria.fecha})`
      : "Sistema Antiguo";

    const contenedorFoto = document.getElementById('visor-foto-contenedor');
    if (contenedorFoto) {
      if (window.recetaActual.fotoUrl) {
        contenedorFoto.innerHTML = `<img src="${window.recetaActual.fotoUrl}" alt="${window.recetaActual.nombre}" crossorigin="anonymous" class="w-full max-h-72 object-cover rounded-sm border border-zinc-200 shadow-sm">`;
        contenedorFoto.classList.remove('hidden');
      } else {
        contenedorFoto.innerHTML = '';
        contenedorFoto.classList.add('hidden');
      }
    }

    window.renderizarBloquesVisor(window.recetaActual.rendimiento_base);
  } else {
    document.getElementById('contenido-receta').classList.add('hidden');
    document.getElementById('visor-ceco').classList.add('hidden');
    document.title = "Recetario Corporate - Le Chique";
  }
};

window.recalcularPax = () => {
  if (!window.recetaActual) return;
  const pax = parseFloat(document.getElementById('input-pax').value) || 0.1;
  document.getElementById('display-pax').innerText = pax.toLocaleString('en-US');
  window.rendimientosDeseados = {};
  window.renderizarBloquesVisor(pax);
};

window.modificarRendimientoBloque = (index, valor) => {
  let val = parseFloat(valor);
  if (isNaN(val) || val <= 0) val = 1;
  window.rendimientosDeseados[index] = val;
  const paxGlobal = parseFloat(document.getElementById('input-pax').value) || window.recetaActual.rendimiento_base;
  window.renderizarBloquesVisor(paxGlobal);
};

window.renderizarBloquesVisor = (paxDeseado) => {
  const contenedor = document.getElementById('contenedor-bloques-visor');
  contenedor.innerHTML = '';

  const rendGlobal = parseFloat(window.recetaActual.rendimiento_base) || 1;
  const factorGlobal = paxDeseado / rendGlobal;

  (window.recetaActual.bloques || []).forEach((bloque, index) => {
    const rendBloqueOriginal = parseFloat(bloque.rendimiento) || 1;
    let rendCalculado = rendBloqueOriginal * factorGlobal;
    if (window.rendimientosDeseados[index] !== undefined) {
      rendCalculado = window.rendimientosDeseados[index];
    }

    const factorBloque = rendCalculado / rendBloqueOriginal;
    const rendFormat = window.formatearCantidadInteligente(rendCalculado, bloque.unidad);

    let sumaTotal = 0;
    let liq = 0;
    let sol = 0;

    let tablaIng = (bloque.ingredientes || []).map(ing => {
      const u = (ing.unidad || '').trim().toLowerCase();
      const c = (parseFloat(ing.cantidad) || 0) * factorBloque;
      if (u === 'kg' || u === 'l') sumaTotal += c * 1000;
      else sumaTotal += c;

      if (u === 'ml' || u === 'l') liq++;
      else if (u === 'gr' || u === 'g' || u === 'kg') sol++;

      const fmt = window.formatearCantidadInteligente(c, ing.unidad);
      return `<tr class="border-b border-zinc-100 break-inside-avoid"><td class="py-1 text-zinc-900 tabular-nums font-semibold text-xs w-[35%] align-top">${fmt.cantidad} <span class="text-[9px] text-zinc-400 font-normal uppercase">${fmt.unidad}</span></td><td class="py-1 text-zinc-700 uppercase tracking-wide text-[10px] font-semibold w-[65%] align-top">${ing.nombre}</td></tr>`;
    }).join('');

    const totFmt = window.formatearCantidadInteligente(sumaTotal, (liq > sol) ? 'ml' : 'gr');
    tablaIng += `<tr class="border-t-2 border-zinc-300 bg-zinc-50/50 break-inside-avoid"><td class="py-1.5 text-rose-900 tabular-nums font-bold text-xs w-[35%] align-top">${totFmt.cantidad} <span class="text-[9px] text-rose-900/60 uppercase">${totFmt.unidad}</span></td><td class="py-1.5 text-zinc-900 uppercase tracking-widest text-[9px] font-black w-[65%] align-top">PESO ESTIMADO</td></tr>`;

    contenedor.innerHTML += `
      <div class="mb-5 break-inside-avoid border-b border-zinc-100 pb-4">
        <h3 class="border-b border-zinc-300 text-zinc-800 text-[10px] font-bold py-1 uppercase tracking-widest flex justify-between items-center mb-2">
          <span>${bloque.nombre}</span>
          <span class="text-rose-900 font-black">Rendimiento: ${rendFormat.cantidad} ${rendFormat.unidad}</span>
        </h3>
        <div class="flex flex-col md:flex-row gap-4 mt-2">
          <div class="md:w-[48%]">
            <table class="w-full text-left table-fixed"><tbody>${tablaIng}</tbody></table>
          </div>
          <div class="md:w-[52%] bg-zinc-50/80 p-3 rounded-sm border border-zinc-200 text-[11px] text-zinc-700 whitespace-pre-wrap leading-relaxed">${bloque.procedimiento || ''}</div>
        </div>
      </div>`;
  });
};

window.descargarPDF = () => {
  if (!window.recetaActual) return alert("Selecciona una receta.");
  const el = document.getElementById('zona-impresion');
  const w = el.style.width;
  el.style.width = '750px';
  html2pdf().set({
    margin: [0.3, 0.4, 0.3, 0.4],
    filename: `${window.recetaActual.nombre.replace(/\s+/g, '_')}.pdf`,
    image: { type: 'jpeg', quality: 0.98 },
    html2canvas: { scale: 2, useCORS: true, windowWidth: 750 },
    jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' },
    pagebreak: { mode: 'css', avoid: ['.break-inside-avoid', 'tr'] }
  }).from(el).save().then(() => { el.style.width = w; });
};

window.abrirModalImportarBase = () => { document.getElementById('modal-importar').classList.remove('hidden'); };
window.cerrarModalImportar = () => {
  document.getElementById('modal-importar').classList.add('hidden');
  document.getElementById('selector-importar-base').value = '';
};

window.confirmarImportacionBase = () => {
  const id = document.getElementById('selector-importar-base').value;
  if (!id) return alert("Selecciona una receta.");
  const rb = window.recetasDB.find(r => r.id === id);
  if (rb && rb.bloques) {
    rb.bloques.forEach(b => window.agregarBloqueSubreceta(
      b.nombre === 'Preparación Base' ? rb.nombre : b.nombre,
      b.rendimiento,
      b.unidad,
      b.procedimiento,
      b.ingredientes
    ));
    window.mostrarMensaje("✅ Base importada", "text-green-600");
  }
  window.cerrarModalImportar();
};

window.agregarBloqueSubreceta = (nombre = '', rend = '', uni = 'Gr', proc = '', ingredientes = []) => {
  const bId = `bloque-${blockCounter++}`;
  const unidadLimpia = window.sanitizarUnidad(uni);
  const opcionesUnidades = UNIDADES_VALIDAS.map(u => `<option value="${u}" ${u === unidadLimpia ? 'selected' : ''}>${u}</option>`).join('');

  const div = document.createElement('div');
  div.className = 'bloque-receta bg-white border border-zinc-200 rounded-sm p-5 relative shadow-sm';
  div.id = bId;
  div.innerHTML = `
    <button onclick="this.parentElement.remove()" class="absolute top-3 right-3 text-zinc-400 hover:text-rose-900 text-xs font-bold tracking-widest uppercase transition">✕ Quitar</button>
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4 pr-16">
      <div>
        <label class="text-[9px] uppercase tracking-widest font-bold text-zinc-400 block mb-1">Nombre Sub-receta</label>
        <input type="text" value="${nombre}" class="b-nombre w-full border-b border-zinc-300 p-1.5 outline-none text-sm font-semibold text-zinc-800">
      </div>
      <div>
        <label class="text-[9px] uppercase tracking-widest font-bold text-zinc-400 block mb-1">Rendimiento Base</label>
        <input type="number" step="any" value="${rend}" class="b-rend w-full border-b border-zinc-300 p-1.5 outline-none text-sm tabular-nums">
      </div>
      <div>
        <label class="text-[9px] uppercase tracking-widest font-bold text-zinc-400 block mb-1">Unidad</label>
        <select class="b-uni w-full border-b border-zinc-300 p-1.5 outline-none text-sm font-semibold bg-white">${opcionesUnidades}</select>
      </div>
    </div>
    <div class="flex flex-col md:flex-row gap-6">
      <div class="md:w-1/2 md:border-r border-zinc-200 md:pr-6">
        <div class="flex justify-between items-center mb-3">
          <label class="text-[10px] font-bold text-zinc-500 tracking-wider uppercase">Ingredientes</label>
          <button onclick="agregarIngrediente('${bId}')" class="text-[9px] bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 px-2 py-1 uppercase tracking-widest font-bold rounded-sm text-zinc-600 transition">+ Fila</button>
        </div>
        <div class="c-ingredientes space-y-2"></div>
      </div>
      <div class="md:w-1/2">
        <label class="text-[10px] font-bold text-zinc-500 tracking-wider uppercase block mb-3">Procedimiento Técnico</label>
        <textarea class="b-proc w-full border border-zinc-200 rounded-sm p-3 text-xs outline-none bg-zinc-50 focus:bg-white transition h-28 leading-relaxed">${proc}</textarea>
      </div>
    </div>`;

  document.getElementById('contenedor-bloques-editor').appendChild(div);
  if (ingredientes.length === 0) {
    window.agregarIngrediente(bId);
  } else {
    ingredientes.forEach(ing => window.agregarIngrediente(bId, ing.nombre, ing.cantidad, ing.unidad));
  }
};

window.agregarIngrediente = (bloqueId, nombre = '', cant = '', unidad = 'Gr') => {
  const b = document.getElementById(bloqueId).querySelector('.c-ingredientes');
  const unidadLimpia = window.sanitizarUnidad(unidad);
  const opcionesUnidades = UNIDADES_VALIDAS.map(u => `<option value="${u}" ${u === unidadLimpia ? 'selected' : ''}>${u}</option>`).join('');

  const div = document.createElement('div');
  div.className = 'fila-ingrediente flex gap-2 items-center';
  div.innerHTML = `
    <input type="text" placeholder="Ingrediente" value="${nombre}" class="ing-nombre flex-1 border border-zinc-200 p-2 text-xs outline-none rounded-sm">
    <input type="number" placeholder="0.00" value="${cant}" step="any" class="ing-cant w-20 border border-zinc-200 p-2 text-xs outline-none rounded-sm tabular-nums text-center">
    <select class="ing-unidad w-20 border border-zinc-200 p-2 text-xs outline-none rounded-sm bg-white font-semibold">${opcionesUnidades}</select>
    <button onclick="this.parentElement.remove()" class="text-zinc-300 hover:text-rose-900 font-bold px-1 transition text-sm">✕</button>`;
  b.appendChild(div);
};

window.cambiarPestaña = (p) => {
  ['visor', 'lista', 'editor', 'admin'].forEach(id => {
    document.getElementById(`vista-${id}`).classList.add('hidden');
    document.getElementById(`tab-${id}`).className = "flex-1 py-4 text-center tab-inactive transition uppercase tracking-wide text-xs hidden";
  });

  document.getElementById(`vista-${p}`).classList.remove('hidden');
  document.getElementById('tab-visor').classList.remove('hidden');
  document.getElementById('tab-lista').classList.remove('hidden');

  if (window.perfilUsuario && window.perfilUsuario.rol === 'SuperAdmin') {
    document.getElementById('tab-editor').classList.remove('hidden');
    document.getElementById('tab-admin').classList.remove('hidden');
  } else if (window.perfilUsuario && window.perfilUsuario.rol === 'Editor') {
    document.getElementById('tab-editor').classList.remove('hidden');
  }

  document.getElementById(`tab-${p}`).className = "flex-1 py-4 text-center tab-active transition uppercase tracking-wide text-xs";
  if (p === 'admin') {
    document.getElementById('tab-admin').classList.add('bg-zinc-100', 'text-rose-900', 'font-black');
  }
};
