
// =============================================
// PARTE 1 DE 3
// FIREBASE Y AUTENTICACIÓN
// =============================================

// IMPORTAR FIREBASE 11.6.0

import { initializeApp } from
"https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";

import {
    getAuth,
    signInAnonymously,
    onAuthStateChanged
} from
"https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";

import {
    getFirestore,
    collection,
    doc,
    onSnapshot,
    deleteDoc
} from
"https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

import {
    getFunctions,
    httpsCallable
} from
"https://www.gstatic.com/firebasejs/11.6.0/firebase-functions.js";


// =============================================
// CONFIGURACIÓN FIREBASE
// =============================================

// PEGA AQUÍ LOS DATOS REALES DE TU PROYECTO

const firebaseConfig = {

    apiKey: "AIzaSyBC7T80RdRMs1vSSIduGoljQVkPlbeRtaM",

    authDomain: "intercambio-registros.firebaseapp.com",

    projectId: "intercambio-registros",

    storageBucket: "intercambio-registros.firebasestorage.app",

    messagingSenderId: "955348228957",

    appId: "1:955348228957:web:9d844f02ef021f2e16e6b4"

};

// =============================================
// CONFIGURACIÓN CLOUDINARY
// =============================================

const CLOUDINARY_CLOUD_NAME = "dkhq5smiw";
const CLOUDINARY_UPLOAD_PRESET = "intercambio_regalos";


// =============================================
// INICIALIZAR FIREBASE
// =============================================

if (
    Object.values(firebaseConfig).some(valor =>
        !valor || valor.startsWith("PEGA_AQUI")
    )
) {

    throw new Error(
        "Debes configurar los datos reales de Firebase."
    );

}

const app = initializeApp(firebaseConfig);

const auth = getAuth(app);

const db = getFirestore(app);

const functions = getFunctions(app, "us-central1");


// =============================================
// REFERENCIAS
// =============================================

const participantesRef = collection(db, "participantes");

const registrarParticipante = httpsCallable(
    functions,
    "registrarParticipante"
);


// =============================================
// ELEMENTOS HTML
// =============================================

const formulario = document.getElementById("formulario");

const botonGuardar = formulario.querySelector(".guardar");

const mensaje = document.getElementById("mensaje");

const estadoConexion = document.getElementById("estadoConexion");

const lista = document.getElementById("listaParticipantes");

const total = document.getElementById("total");


// =============================================
// VARIABLES GLOBALES
// =============================================

let usuarioActual = null;

let participantesActuales = [];

let detenerEscucha = null;

let enviando = false;

let conexionLista = false;


// =============================================
// MENSAJES
// =============================================

function mostrarMensaje(texto, tipo = "error") {

    mensaje.textContent = texto;

    mensaje.className = tipo;

}


function mostrarError(error) {

    console.error(error);

    const errores = {

        "auth/operation-not-allowed":
            "Activa la autenticación anónima en Firebase.",

        "auth/network-request-failed":
            "No hay conexión a internet.",

        "permission-denied":
            "No tienes permisos para realizar esta operación.",

        "functions/not-found":
            "No se encontró la función registrarParticipante.",

        "functions/already-exists":
            "Este nombre ya está registrado.",

        "functions/resource-exhausted":
            "Ya se alcanzó el límite de cinco participantes.",

        "storage/unauthorized":
            "No tienes permiso para subir esta imagen."

    };

    return errores[error.code] ||
        error.message ||
        "Ocurrió un error inesperado.";

}


// =============================================
// CAMBIAR SECCIONES
// =============================================

window.mostrarSeccion = function(id) {

    document.querySelectorAll(".seccion").forEach(seccion => {

        seccion.classList.remove("activa");

    });

    document.getElementById(id).classList.add("activa");

};

// =============================================
// PARTE 2 DE 3
// VALIDACIONES, IMÁGENES Y GUARDADO
// =============================================


// =============================================
// VISTA PREVIA DE IMÁGENES
// =============================================

document.querySelectorAll(".imagen").forEach(input => {

    input.addEventListener("change", function() {

        const archivo = this.files[0];

        const preview = this.parentElement.querySelector(".preview");

        if (!archivo) {

            preview.src = "";

            preview.style.display = "none";

            return;

        }

        const tiposPermitidos = [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif"
        ];

        if (!tiposPermitidos.includes(archivo.type)) {

            alert("Selecciona una imagen JPG, PNG, WEBP o GIF.");

            this.value = "";

            preview.src = "";

            preview.style.display = "none";

            return;

        }

        if (archivo.size > 2 * 1024 * 1024) {

            alert("La imagen debe pesar máximo 2 MB.");

            this.value = "";

            preview.src = "";

            preview.style.display = "none";

            return;

        }

        const lector = new FileReader();

        lector.onload = function(evento) {

            preview.src = evento.target.result;

            preview.style.display = "block";

        };

        lector.readAsDataURL(archivo);

    });

});


// =============================================
// VALIDAR ENLACES
// =============================================

function validarLiga(valor) {

    // El enlace es opcional y se guarda como texto.
    if (!valor) return "";

    // No comprobar si es una URL real.
    // Solamente respetar el límite de Firestore.
    if (valor.length > 2000) {

        throw new Error(
            "El texto del enlace no puede superar 2000 caracteres."
        );

    }

    return valor;

}

// =============================================
// OBTENER DATOS DEL FORMULARIO
// =============================================

function obtenerDatosFormulario() {

    const nombre = document.getElementById("nombre")
        .value.trim();

    if (!nombre) {

        throw new Error("Por favor escribe tu nombre.");

    }

    if (nombre.length > 60) {

        throw new Error("El nombre no puede superar 60 caracteres.");

    }

    const bloques = document.querySelectorAll(".regalo");

    if (bloques.length !== 3) {

        throw new Error("Debes registrar exactamente tres regalos.");

    }

    const regalos = [];

    bloques.forEach((bloque, indice) => {

        const producto = bloque.querySelector(".producto")
            .value.trim();

        const liga = validarLiga(
            bloque.querySelector(".liga").value.trim()
        );

        const archivo =
            bloque.querySelector(".imagen").files[0] || null;

        if (!producto) {

            throw new Error(
                `Debes escribir el nombre del regalo ${indice + 1}.`
            );

        }

        if (producto.length > 100) {

            throw new Error(
                "El nombre del producto no puede superar 100 caracteres."
            );

        }

        if (archivo) {

            const tiposPermitidos = [
                "image/jpeg",
                "image/png",
                "image/webp",
                "image/gif"
            ];

            if (!tiposPermitidos.includes(archivo.type)) {

                throw new Error("Formato de imagen no permitido.");

            }

            if (archivo.size > 2 * 1024 * 1024) {

                throw new Error("La imagen debe pesar máximo 2 MB.");

            }

        }

        regalos.push({

            producto: producto,

            liga: liga,

            archivo: archivo

        });

    });

    return {

        nombre: nombre,

        regalos: regalos

    };

}


// =============================================
// SUBIR IMÁGENES A FIREBASE STORAGE
// =============================================


// =============================================
// SUBIR IMÁGENES A CLOUDINARY
// =============================================

async function subirImagenCloudinary(archivo) {

    if (!archivo) return "";

    const tiposPermitidos = [
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif"
    ];

    if (!tiposPermitidos.includes(archivo.type)) {
        throw new Error("Formato de imagen no permitido.");
    }

    if (archivo.size > 2 * 1024 * 1024) {
        throw new Error("La imagen debe pesar máximo 2 MB.");
    }

    const datos = new FormData();

    datos.append("file", archivo);

    datos.append(
        "upload_preset",
        CLOUDINARY_UPLOAD_PRESET
    );

    const respuesta = await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
        {
            method: "POST",
            body: datos
        }
    );

    const resultado = await respuesta.json();

    if (!respuesta.ok) {

        console.error("Error Cloudinary:", resultado);

        throw new Error(
            resultado.error?.message ||
            "No se pudo subir la imagen a Cloudinary."
        );

    }

    if (!resultado.secure_url) {
        throw new Error("Cloudinary no devolvió la URL de la imagen.");
    }

    return resultado.secure_url;

}


// =============================================
// PREPARAR LOS TRES REGALOS
// =============================================

async function subirImagenes(regalos) {

    const regalosFinales = [];

    for (const regalo of regalos) {

        let imagen = "";

        if (regalo.archivo) {

            mostrarMensaje(
                "Subiendo imágenes a Cloudinary...",
                "exito"
            );

            imagen = await subirImagenCloudinary(
                regalo.archivo
            );

        }

        regalosFinales.push({

            producto: regalo.producto,

            liga: regalo.liga,

            imagen: imagen

        });

    }

    return regalosFinales;

}


    const regalosFinales = [];

    const uid = usuarioActual.uid;

    const extensiones = {

        "image/jpeg": "jpg",

        "image/png": "png",

        "image/webp": "webp",

        "image/gif": "gif"

    };

    for (let i = 0; i < regalos.length; i++) {

        const regalo = regalos[i];

        let imagen = "";

        if (regalo.archivo) {

            const extension = extensiones[regalo.archivo.type];

            const nombreArchivo =
                `regalo-${i + 1}-${crypto.randomUUID()}.${extension}`;

            const ruta =
                `participantes/${uid}/${nombreArchivo}`;

            const referencia = ref(storage, ruta);

            await uploadBytes(

                referencia,

                regalo.archivo,

                {

                    contentType: regalo.archivo.type

                }

            );

            imagen = await getDownloadURL(referencia);

        }

        regalosFinales.push({

            producto: regalo.producto,

            liga: regalo.liga,

            imagen: imagen

        });

    }

    return regalosFinales;

}


// =============================================
// GUARDAR PARTICIPANTE
// =============================================

formulario.addEventListener("submit", async function(evento) {

    evento.preventDefault();

    if (enviando) return;

    if (!usuarioActual || !conexionLista) {

        mostrarMensaje("Espera a que Firebase se conecte.");

        return;

    }

    enviando = true;

    botonGuardar.disabled = true;

    botonGuardar.textContent = "Guardando...";

    try {

        // VALIDAR FORMULARIO

        const datos = obtenerDatosFormulario();

        // COMPROBAR SI YA TIENE REGISTRO

        if (
            participantesActuales.some(persona =>
                persona.id === usuarioActual.uid
            )
        ) {

            throw new Error("Ya tienes un registro.");

        }

        // COMPROBAR NOMBRE REPETIDO
        // La comprobación definitiva la realiza el backend.

        const normalizar = texto =>
            texto.normalize("NFKC")
                .trim()
                .toLocaleLowerCase("es");

        if (
            participantesActuales.some(persona =>
                normalizar(persona.nombre) === normalizar(datos.nombre)
            )
        ) {

            throw new Error("Este nombre ya está registrado.");

        }

        // SUBIR IMÁGENES

        mostrarMensaje("Subiendo imágenes...", "exito");

        const regalos = await subirImagenes(datos.regalos);

        // GUARDAR EN FIRESTORE MEDIANTE CLOUD FUNCTION

        mostrarMensaje("Guardando tus regalos en Firebase...", "exito");

        await registrarParticipante({

            nombre: datos.nombre,

            regalos: regalos

        });

        // MENSAJE DE ÉXITO

        mostrarMensaje(
            "¡Tus regalos se guardaron correctamente! 🎉",
            "exito"
        );

        // LIMPIAR FORMULARIO

        formulario.reset();

        document.querySelectorAll(".preview").forEach(img => {

            img.src = "";

            img.style.display = "none";

        });

        // MOSTRAR PARTICIPANTES

        window.mostrarSeccion("participantes");

    } catch (error) {

        mostrarMensaje(mostrarError(error));

    } finally {

        enviando = false;

        botonGuardar.disabled = !conexionLista;

        botonGuardar.textContent = "Guardar mis regalos 🎁";

    }

});


// =============================================
// PARTE 3 DE 3
// MOSTRAR, ELIMINAR Y SINCRONIZAR
// =============================================


// =============================================
// ELIMINAR REGISTRO PROPIO
// =============================================

window.eliminarParticipante = async function(uid, nombre) {

    if (!usuarioActual) {

        alert("No hay una sesión activa.");

        return;

    }

    // SOLAMENTE SE PUEDE ELIMINAR EL REGISTRO PROPIO

    if (uid !== usuarioActual.uid) {

        alert("Solamente puedes eliminar tu propio registro.");

        return;

    }

    const confirmar = confirm(
        `¿Deseas eliminar el registro de ${nombre} y sus tres regalos?`
    );

    if (!confirmar) return;

    try {

        await deleteDoc(
            doc(db, "participantes", usuarioActual.uid)
        );

        alert("¡Tu registro se eliminó correctamente! 🗑️");

    } catch (error) {

        alert(mostrarError(error));

    }

};


// =============================================
// MOSTRAR PARTICIPANTES
// =============================================

function mostrarParticipantes() {

    total.textContent = participantesActuales.length;

    lista.innerHTML = "";

    if (participantesActuales.length === 0) {

        const vacio = document.createElement("p");

        vacio.className = "vacio";

        vacio.textContent =
            "Todavía no hay participantes registrados.";

        lista.appendChild(vacio);

        return;

    }

    participantesActuales.forEach(persona => {

        // TARJETA DEL PARTICIPANTE

        const tarjeta = document.createElement("article");

        tarjeta.className = "participante";


        // BOTÓN ELIMINAR (SOLO PROPIETARIO)

        if (persona.id === usuarioActual?.uid) {

            const botonEliminar = document.createElement("button");

            botonEliminar.type = "button";

            botonEliminar.className = "eliminar";

            botonEliminar.textContent = "🗑️";

            botonEliminar.title = "Eliminar mi registro";

            botonEliminar.setAttribute(
                "aria-label",
                "Eliminar mi registro"
            );

            botonEliminar.addEventListener("click", () => {

                window.eliminarParticipante(
                    persona.id,
                    persona.nombre
                );

            });

            tarjeta.appendChild(botonEliminar);

        }


        // NOMBRE

        const titulo = document.createElement("h3");

        titulo.textContent = "👤 " + persona.nombre;

        tarjeta.appendChild(titulo);


        // PRODUCTOS

        const productos = document.createElement("div");

        productos.className = "productos";

        (persona.regalos || []).forEach((regalo, indice) => {

            const item = document.createElement("div");

            item.className = "producto-card";


            // NOMBRE DEL REGALO

            const nombre = document.createElement("h4");

            nombre.textContent =
                `Opción ${indice + 1}: ${regalo.producto}`;

            item.appendChild(nombre);


            // IMAGEN

            if (regalo.imagen) {

                const imagen = document.createElement("img");

                imagen.src = regalo.imagen;

                imagen.alt = regalo.producto;

                imagen.loading = "lazy";

                imagen.onerror = function() {

                    this.remove();

                };

                item.appendChild(imagen);

            }


            
// =============================================
// ENLACE COMO TEXTO OPCIONAL
// =============================================

const textoLiga = document.createElement("p");

if (regalo.liga && regalo.liga.trim()) {

    textoLiga.textContent = regalo.liga;

} else {

    textoLiga.textContent = "Sin enlace de compra.";

}

item.appendChild(textoLiga);


// =============================================
// ESCUCHAR FIRESTORE EN TIEMPO REAL
// =============================================

function escucharParticipantes() {

    if (detenerEscucha) {

        detenerEscucha();

    }

    detenerEscucha = onSnapshot(

        participantesRef,

        snapshot => {

            participantesActuales = snapshot.docs.map(documento => ({

                id: documento.id,

                ...documento.data()

            }));

            // ORDENAR POR NOMBRE

            participantesActuales.sort((a, b) =>

                a.nombre.localeCompare(b.nombre, "es")

            );

            // ACTUALIZAR PANTALLA

            mostrarParticipantes();

            conexionLista = true;

            estadoConexion.textContent =
                "Conectado con Firebase. Actualización en tiempo real activa.";

            botonGuardar.disabled = enviando;

        },

        error => {

            console.error("Error Firestore:", error);

            conexionLista = false;

            botonGuardar.disabled = true;

            estadoConexion.textContent =
                "No se pudieron consultar los participantes.";

            mostrarMensaje(mostrarError(error));

        }

    );

}


// =============================================
// AUTENTICACIÓN ANÓNIMA
// =============================================

onAuthStateChanged(auth, async usuario => {

    try {

        if (!usuario) {

            estadoConexion.textContent =
                "Iniciando sesión anónima...";

            await signInAnonymously(auth);

            return;

        }

        usuarioActual = usuario;

        estadoConexion.textContent =
            "Autenticación correcta. Conectando con Firestore...";

        escucharParticipantes();

    } catch (error) {

        console.error("Error de autenticación:", error);

        usuarioActual = null;

        conexionLista = false;

        botonGuardar.disabled = true;

        estadoConexion.textContent =
            "No se pudo iniciar sesión.";

        mostrarMensaje(mostrarError(error));

    }

});


// =============================================
// INICIAR APLICACIÓN
// =============================================

mostrarParticipantes();



