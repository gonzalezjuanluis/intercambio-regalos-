import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import {
  getFirestore,
  collection,
  addDoc,
  serverTimestamp,
  onSnapshot,
  query,
  orderBy
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-storage.js';

// ⚠️ REEMPLAZA CON TU CONFIGURACIÓN DE FIREBASE
const firebaseConfig = {
  apiKey: "TU_API_KEY",
  authDomain: "TU_PROYECTO.firebaseapp.com",
  projectId: "TU_PROYECTO",
  storageBucket: "TU_PROYECTO.appspot.com",
  messagingSenderId: "TU_SENDER_ID",
  appId: "TU_APP_ID"
};

// Inicializar Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const storage = getStorage(app);

// Referencias DOM
const form = document.getElementById('giftForm');
const participantNameInput = document.getElementById('participantName');
const submitBtn = document.getElementById('submitBtn');
const statusDiv = document.getElementById('statusMessage');
const participantsContainer = document.getElementById('participantsContainer');

// Almacenar archivos de imagen seleccionados (índice 0,1,2)
const selectedFiles = [null, null, null];
// Almacenar URLs de vista previa para liberar memoria
const previewUrls = [null, null, null];

// --- Funciones auxiliares ---
function showStatus(message, type) {
  statusDiv.textContent = message;
  statusDiv.className = `status ${type}`;
  if (type === 'success' || type === 'info') {
    setTimeout(() => {
      if (statusDiv.textContent === message) {
        statusDiv.className = 'status';
        statusDiv.textContent = '';
      }
    }, 6000);
  }
}

function clearPreview(index) {
  const container = document.getElementById(`preview${index}`);
  if (container) container.innerHTML = '';
  if (previewUrls[index]) {
    URL.revokeObjectURL(previewUrls[index]);
    previewUrls[index] = null;
  }
  selectedFiles[index] = null;
}

function renderPreview(index, file) {
  const container = document.getElementById(`preview${index}`);
  if (!container) return;
  container.innerHTML = '';

  if (previewUrls[index]) {
    URL.revokeObjectURL(previewUrls[index]);
  }

  if (file) {
    const url = URL.createObjectURL(file);
    previewUrls[index] = url;
    selectedFiles[index] = file;

    const img = document.createElement('img');
    img.src = url;
    img.className = 'preview-img';
    img.alt = 'Vista previa';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'preview-name';
    nameSpan.textContent = file.name.length > 30
      ? file.name.slice(0, 27) + '...'
      : file.name;

    container.appendChild(img);
    container.appendChild(nameSpan);
  } else {
    selectedFiles[index] = null;
  }
}

// --- Configurar listeners de imagen para los 3 regalos ---
for (let i = 0; i < 3; i++) {
  const input = document.getElementById(`giftImg${i}`);
  input.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        showStatus('Solo se permiten archivos de imagen.', 'error');
        input.value = '';
        clearPreview(i);
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        showStatus('La imagen no puede superar los 5 MB.', 'error');
        input.value = '';
        clearPreview(i);
        return;
      }
      renderPreview(i, file);
    } else {
      clearPreview(i);
    }
  });
}

// --- Subir imagen a Storage y devolver URL ---
async function uploadGiftImage(file, participantName, giftIndex) {
  if (!file) return null;

  const extension = file.name.split('.').pop() || 'jpg';
  const sanitizedName = participantName
    .replace(/[^a-zA-Z0-9]/g, '_')
    .slice(0, 30);
  const uniqueName = `regalos/${Date.now()}_${sanitizedName}_regalo${giftIndex + 1}.${extension}`;

  const storageRef = ref(storage, uniqueName);
  try {
    const snapshot = await uploadBytes(storageRef, file);
    const downloadURL = await getDownloadURL(snapshot.ref);
    return downloadURL;
  } catch (error) {
    console.error('Error subiendo imagen:', error);
    throw new Error(
      `No se pudo subir la imagen del regalo ${giftIndex + 1}: ${error.message}`
    );
  }
}

// --- Envío del formulario ---
form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const participantName = participantNameInput.value.trim();
  if (!participantName) {
    showStatus('Por favor, ingresa tu nombre.', 'error');
    return;
  }

  const giftCards = document.querySelectorAll('.gift-card');
  const gifts = [];

  for (let i = 0; i < giftCards.length; i++) {
    const card = giftCards[i];
    const nameInput = card.querySelector('.gift-name');
    const linkInput = card.querySelector('.gift-link');
    const giftName = nameInput.value.trim();

    if (!giftName) {
      showStatus(`El regalo ${i + 1} debe tener un nombre.`, 'error');
      return;
    }

    let link = linkInput.value.trim();
    if (link && !link.startsWith('http://') && !link.startsWith('https://')) {
      link = 'https://' + link;
    }

    gifts.push({
      nombre: giftName,
      enlace: link || null,
      imagenFile: selectedFiles[i] || null,
    });
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Subiendo imágenes...';
  showStatus('Procesando tu registro...', 'info');

  try {
    const giftDataForFirestore = [];

    for (let i = 0; i < gifts.length; i++) {
      const gift = gifts[i];
      let imageUrl = null;

      if (gift.imagenFile) {
        submitBtn.textContent = `Subiendo imagen ${i + 1} de 3...`;
        imageUrl = await uploadGiftImage(gift.imagenFile, participantName, i);
      }

      giftDataForFirestore.push({
        nombre: gift.nombre,
        enlace: gift.enlace,
        imagenUrl: imageUrl,
      });
    }

    submitBtn.textContent = 'Guardando en la base de datos...';

    await addDoc(collection(db, 'participantes'), {
      nombre: participantName,
      regalos: giftDataForFirestore,
      fechaRegistro: serverTimestamp(),
    });

    showStatus(`✅ ¡${participantName} registrado correctamente!`, 'success');

    form.reset();
    for (let i = 0; i < 3; i++) {
      clearPreview(i);
      const fileInput = document.getElementById(`giftImg${i}`);
      if (fileInput) fileInput.value = '';
    }
  } catch (error) {
    console.error('Error en el registro:', error);
    showStatus(
      `❌ Error: ${error.message || 'No se pudo completar el registro. Intenta de nuevo.'}`,
      'error'
    );
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = '✨ Registrar participación';
  }
});

// --- Escuchar participantes en tiempo real ---
function listenParticipants() {
  const q = query(collection(db, 'participantes'), orderBy('fechaRegistro', 'desc'));

  onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        participantsContainer.innerHTML =
          '<p class="loading-participants">Aún no hay participantes registrados.</p>';
        return;
      }

      let html = '';
      snapshot.forEach((doc) => {
        const data = doc.data();
        const nombre = data.nombre || 'Sin nombre';
        const regalos = data.regalos || [];
        const giftNames = regalos.map((g) => g.nombre).join(' · ');
        html += `
          <div class="participant-item">
            <span class="participant-name">${escapeHtml(nombre)}</span>
            <span class="participant-gifts">${escapeHtml(giftNames)}</span>
          </div>
        `;
      });
      participantsContainer.innerHTML = html;
    },
    (error) => {
      console.error('Error escuchando participantes:', error);
      participantsContainer.innerHTML =
        '<p class="loading-participants">Error al cargar participantes.</p>';
    }
  );
}

function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

listenParticipants();

window.addEventListener('beforeunload', () => {
  previewUrls.forEach((url) => {
    if (url) URL.revokeObjectURL(url);
  });
});
