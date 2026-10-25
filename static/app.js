/**
 * OMR Manager (NDC Edition) - Comprehensive Application Logic
 * 100% Offline Standalone Capable + Hybrid Backend Sync
 * Multi-Photo Gallery Upload, Script Photo Storage, CSV Export, 30-Day Retention & Instant Deletion
 */

// Global App State
const state = {
  currentBatch: null,
  allBatches: [],
  continuousMode: false,
  audioEnabled: true,
  cameraStream: null,
  activeCameraVideo: null,
  continuousTimer: null,
  isNativeApp: false
};

const OPTIONS = ["A", "B", "C", "D", "E"];
const LOCAL_STORAGE_BATCHES = "omr_manager_batches_v2";
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

// --- IndexedDB for Heavy Photo & Script Storage ---
const IDB_NAME = "OMR_Manager_Images_DB";
const IDB_STORE = "student_photos";

function openImageDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function storeStudentPhoto(recordId, originalThumb, annotatedImg) {
  try {
    const db = await openImageDB();
    const tx = db.transaction(IDB_STORE, "readwrite");
    const store = tx.objectStore(IDB_STORE);
    store.put({
      id: recordId,
      thumbnail: originalThumb,
      annotated_image: annotatedImg,
      created_at: Date.now()
    });
  } catch (e) {
    console.warn("IndexedDB photo storage error:", e);
  }
}

async function getStudentPhotosForBatch(batchId) {
  try {
    const db = await openImageDB();
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const all = req.result || [];
        const filtered = all.filter(item => item.id && item.id.startsWith(batchId));
        resolve(filtered);
      };
      req.onerror = () => resolve([]);
    });
  } catch (e) {
    return [];
  }
}

async function deleteBatchPhotos(batchId) {
  try {
    const db = await openImageDB();
    const tx = db.transaction(IDB_STORE, "readwrite");
    const store = tx.objectStore(IDB_STORE);
    const req = store.getAllKeys();
    req.onsuccess = () => {
      const keys = req.result || [];
      keys.forEach(k => {
        if (typeof k === "string" && k.startsWith(batchId)) {
          store.delete(k);
        }
      });
    };
  } catch (e) {
    console.warn("Error deleting batch photos from IndexedDB:", e);
  }
}

// --- Server / Local URL Resolution ---
function getServerBaseUrl() {
  let saved = localStorage.getItem('omr_server_url');
  if (saved && saved.trim() !== '') {
    return saved.trim().replace(/\/+$/, '');
  }
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    return window.location.origin;
  }
  return 'http://192.168.0.100:8000';
}

function getApiUrl(endpoint) {
  const base = getServerBaseUrl();
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : '/' + endpoint;
  return `${base}${cleanEndpoint}`;
}

window.setServerUrl = function(newUrl) {
  if (newUrl) {
    localStorage.setItem('omr_server_url', newUrl.trim().replace(/\/+$/, ''));
    updateServerBadge();
    showToast(`Server address set to: ${newUrl}`, "success");
    fetchSavedBatches();
  }
};

function updateServerBadge() {
  const text = document.getElementById('server-status-text');
  if (text) {
    const base = getServerBaseUrl();
    text.textContent = base.replace(/^https?:\/\//, '');
  }
}

// --- Native App Detection & UI Optimization ---
function checkNativeAppMode() {
  state.isNativeApp = (
    window.location.protocol === 'file:' ||
    navigator.userAgent.includes('OMRManager') ||
    navigator.userAgent.includes('wv') ||
    window.AndroidBridge !== undefined
  );

  if (state.isNativeApp) {
    // Hide all Download APK elements in native Android app
    document.querySelectorAll('.apk-download-btn').forEach(el => {
      el.classList.add('hidden');
    });
  }
}

// --- Sound Synthesizer via Web Audio API ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playSound(type) {
  if (!state.audioEnabled) return;
  try {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
      osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.1); // A5
      gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.35);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.35);
    } else if (type === 'beep') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(320, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.25);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.25);
    }
  } catch (e) {
    console.warn("Audio playback not permitted yet", e);
  }
}

// --- Toast Notification Helper ---
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  
  const bgColors = {
    info: 'bg-primary text-white',
    success: 'bg-secondary text-white',
    error: 'bg-error text-white',
    warning: 'bg-tertiary-container text-tertiary'
  };

  const icons = {
    info: 'info',
    success: 'check_circle',
    error: 'error',
    warning: 'warning'
  };

  toast.className = `${bgColors[type] || bgColors.info} p-3 rounded-xl shadow-lg flex items-center gap-2 text-xs font-mono transition-all duration-300 transform translate-y-2 opacity-0 pointer-events-auto`;
  toast.innerHTML = `
    <span class="material-symbols-outlined text-[18px]">${icons[type] || 'info'}</span>
    <span class="flex-1 font-medium">${message}</span>
  `;

  container.appendChild(toast);
  requestAnimationFrame(() => {
    toast.classList.remove('translate-y-2', 'opacity-0');
  });

  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-2');
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// --- Router / View Switching ---
function showView(viewId) {
  if (viewId !== 'master-key' && viewId !== 'scanner') {
    stopActiveCamera();
  }

  const views = ['dashboard', 'setup', 'master-key', 'scanner', 'results'];
  views.forEach(v => {
    const el = document.getElementById(`view-${v}`);
    if (el) el.classList.toggle('hidden', v !== viewId);
  });

  const headerSubtitle = document.getElementById('app-batch-subtitle');
  if (headerSubtitle) {
    if (state.currentBatch) {
      headerSubtitle.textContent = `Batch: ${state.currentBatch.name} (${state.currentBatch.records.length} Graded)`;
    } else {
      headerSubtitle.textContent = 'No Active Batch';
    }
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// --- Camera Management ---
async function startCamera(videoElement, preferredFacing = "environment") {
  stopActiveCamera();
  try {
    const constraints = {
      video: {
        facingMode: preferredFacing,
        width: { ideal: 1280 },
        height: { ideal: 960 }
      },
      audio: false
    };
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    videoElement.srcObject = stream;
    videoElement.classList.remove('hidden');
    state.cameraStream = stream;
    state.activeCameraVideo = videoElement;
    return true;
  } catch (err) {
    console.warn("Camera access fallback", err);
    try {
      const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      videoElement.srcObject = fallbackStream;
      videoElement.classList.remove('hidden');
      state.cameraStream = fallbackStream;
      state.activeCameraVideo = videoElement;
      return true;
    } catch (e) {
      showToast("Camera unavailable. You can upload photos directly from Gallery.", "warning");
      return false;
    }
  }
}

function stopActiveCamera() {
  if (state.cameraStream) {
    state.cameraStream.getTracks().forEach(track => track.stop());
    state.cameraStream = null;
  }
  if (state.activeCameraVideo) {
    state.activeCameraVideo.srcObject = null;
    state.activeCameraVideo.classList.add('hidden');
    state.activeCameraVideo = null;
  }
  if (state.continuousTimer) {
    clearTimeout(state.continuousTimer);
    state.continuousTimer = null;
  }
}

function captureFrameBlob(videoElement) {
  const canvas = document.createElement('canvas');
  canvas.width = videoElement.videoWidth || 1280;
  canvas.height = videoElement.videoHeight || 960;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
  return new Promise(resolve => {
    canvas.toBlob(blob => resolve(blob), 'image/jpeg', 0.92);
  });
}

// --- 30-Day Auto Retention & Batch Database ---
function checkAndPurgeExpiredBatches(batches) {
  const now = Date.now();
  const valid = [];
  const purged = [];

  batches.forEach(b => {
    const createdTime = b.created_at ? new Date(b.created_at).getTime() : now;
    if (now - createdTime > THIRTY_DAYS_MS) {
      purged.push(b.id);
      deleteBatchPhotos(b.id);
    } else {
      valid.push(b);
    }
  });

  if (purged.length > 0) {
    console.log(`Auto-purged ${purged.length} batches older than 30 days.`);
  }
  return valid;
}

function loadBatchesFromStorage() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_BATCHES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return checkAndPurgeExpiredBatches(Array.isArray(parsed) ? parsed : []);
  } catch (e) {
    return [];
  }
}

function saveBatchesToStorage(batches) {
  try {
    localStorage.setItem(LOCAL_STORAGE_BATCHES, JSON.stringify(batches));
  } catch (e) {
    console.warn("Storage quota warning:", e);
  }
}

async function fetchSavedBatches() {
  let loaded = loadBatchesFromStorage();
  try {
    const res = await fetch(getApiUrl('/api/batches'));
    const data = await res.json();
    if (data.status === 'success' && Array.isArray(data.batches)) {
      // Merge backend batches with local
      const map = new Map();
      loaded.forEach(b => map.set(b.id, b));
      data.batches.forEach(b => map.set(b.id, b));
      loaded = Array.from(map.values());
      saveBatchesToStorage(loaded);
    }
  } catch (e) {
    // Offline mode: perfectly normal when running standalone
  }

  state.allBatches = loaded;
  renderBatchesList();
  updateDashboardKPIs();
}

async function persistCurrentBatch() {
  if (!state.currentBatch) return;
  const b = state.currentBatch;
  b.updated_at = new Date().toISOString();

  // Save to local storage
  const all = loadBatchesFromStorage();
  const idx = all.findIndex(x => x.id === b.id);
  if (idx >= 0) {
    all[idx] = b;
  } else {
    all.unshift(b);
  }
  saveBatchesToStorage(all);
  state.allBatches = all;

  // Try saving to backend if online
  try {
    await fetch(getApiUrl('/api/batches'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(b)
    });
  } catch (e) {
    // Offline
  }

  renderBatchesList();
  updateDashboardKPIs();
}

function updateDashboardKPIs() {
  const totalBatches = state.allBatches.length;
  let totalPapers = 0;
  let totalPctSum = 0;

  state.allBatches.forEach(b => {
    const recs = b.records || [];
    totalPapers += recs.length;
    recs.forEach(r => totalPctSum += (r.percentage || 0));
  });

  const bEl = document.getElementById('stat-total-batches');
  const pEl = document.getElementById('stat-total-papers');
  const aEl = document.getElementById('stat-avg-score');

  if (bEl) bEl.textContent = totalBatches;
  if (pEl) pEl.textContent = totalPapers;
  if (aEl) aEl.textContent = totalPapers > 0 ? `${Math.round(totalPctSum / totalPapers)}%` : '--';
}

function renderBatchesList() {
  const container = document.getElementById('batches-container');
  if (!container) return;

  if (!state.allBatches || state.allBatches.length === 0) {
    container.innerHTML = `
      <div class="text-center py-10 text-on-surface-variant">
        <span class="material-symbols-outlined text-4xl text-outline-variant mb-2">inventory_2</span>
        <p class="text-sm font-medium">No grading batches saved yet.</p>
        <p class="text-xs mt-1">Click "Start New Batch" or "Try Interactive Demo" to grade your first exam.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = state.allBatches.map(b => {
    const records = b.records || [];
    const count = records.length;
    const avgScore = count > 0 
      ? Math.round(records.reduce((acc, r) => acc + (r.percentage || 0), 0) / count)
      : 0;

    return `
      <div class="p-4 rounded-xl border border-outline-variant/30 hover:border-primary/50 transition-colors bg-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div class="flex items-center gap-2">
            <h4 class="font-bold text-sm text-on-surface">${b.name}</h4>
            <span class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-surface-container-high text-primary">${b.subject || 'General'}</span>
            <span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant">30-Day Storage</span>
          </div>
          <p class="text-xs font-mono text-on-surface-variant mt-1">
            ${count} Papers Evaluated | Avg: <b class="text-secondary">${avgScore}%</b> | Questions: ${b.num_questions || 25}
          </p>
        </div>
        <div class="flex items-center gap-2">
          <button onclick="resumeBatch('${b.id}')" class="px-3 py-1.5 rounded-lg bg-primary text-white font-mono text-xs font-semibold hover:bg-primary-container transition-colors flex items-center gap-1">
            <span class="material-symbols-outlined text-[14px]">photo_camera</span>
            <span>Grade</span>
          </button>
          <button onclick="viewBatchReport('${b.id}')" class="px-3 py-1.5 rounded-lg bg-surface-container text-primary font-mono text-xs font-semibold hover:bg-surface-container-high transition-colors flex items-center gap-1">
            <span class="material-symbols-outlined text-[14px]">analytics</span>
            <span>Report</span>
          </button>
          <button onclick="triggerDeleteBatch('${b.id}')" class="p-1.5 text-on-surface-variant hover:text-error rounded-lg hover:bg-surface-container-lowest transition-colors" title="Instant Delete Project">
            <span class="material-symbols-outlined text-[18px]">delete</span>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

window.resumeBatch = function(batchId) {
  const b = state.allBatches.find(x => x.id === batchId);
  if (!b) return;
  state.currentBatch = b;
  setupScannerView();
  showView('scanner');
};

window.viewBatchReport = function(batchId) {
  const b = state.allBatches.find(x => x.id === batchId);
  if (!b) return;
  state.currentBatch = b;
  renderAnalyticsView();
  showView('results');
};

let batchToDeleteId = null;

window.triggerDeleteBatch = function(batchId) {
  batchToDeleteId = batchId;
  const modal = document.getElementById('modal-delete-confirm');
  if (modal) modal.classList.remove('hidden');
};

async function executeInstantDeleteBatch() {
  if (!batchToDeleteId) return;
  const targetId = batchToDeleteId;
  batchToDeleteId = null;

  // 1. Delete from local storage
  const all = loadBatchesFromStorage().filter(b => b.id !== targetId);
  saveBatchesToStorage(all);
  state.allBatches = all;

  // 2. Delete from IndexedDB photos
  await deleteBatchPhotos(targetId);

  // 3. Delete from backend if online
  try {
    await fetch(getApiUrl(`/api/batches/${targetId}`), { method: 'DELETE' });
  } catch (e) {}

  if (state.currentBatch && state.currentBatch.id === targetId) {
    state.currentBatch = null;
  }

  const modal = document.getElementById('modal-delete-confirm');
  if (modal) modal.classList.add('hidden');

  showToast("Project, records, CSVs, and photos deleted successfully.", "success");
  fetchSavedBatches();
  showView('dashboard');
}

document.getElementById('btn-cancel-delete').addEventListener('click', () => {
  batchToDeleteId = null;
  document.getElementById('modal-delete-confirm').classList.add('hidden');
});

document.getElementById('btn-confirm-delete-action').addEventListener('click', executeInstantDeleteBatch);

const instantDelBtn = document.getElementById('btn-instant-delete-batch');
if (instantDelBtn) {
  instantDelBtn.addEventListener('click', () => {
    if (state.currentBatch) {
      window.triggerDeleteBatch(state.currentBatch.id);
    }
  });
}

// --- Step 1: Batch Setup Logic ---
document.getElementById('btn-dash-new-batch').addEventListener('click', () => {
  showView('setup');
});

document.querySelectorAll('.btn-cancel-to-dash').forEach(btn => {
  btn.addEventListener('click', () => showView('dashboard'));
});

// Preset Chips Handler for Questions
document.querySelectorAll('.btn-q-preset').forEach(btn => {
  btn.addEventListener('click', () => {
    const qVal = btn.dataset.q;
    const input = document.getElementById('input-num-questions');
    if (input) input.value = qVal;
    document.querySelectorAll('.btn-q-preset').forEach(b => {
      b.className = 'btn-q-preset px-2 py-0.5 text-[10px] font-mono rounded bg-surface-container hover:bg-primary hover:text-white transition-colors';
    });
    btn.className = 'btn-q-preset px-2 py-0.5 text-[10px] font-mono rounded bg-primary text-white font-bold transition-colors';
  });
});

document.getElementById('btn-proceed-to-master').addEventListener('click', () => {
  const name = document.getElementById('input-batch-name').value.trim() || 'Class 10 Physics Midterm';
  const subject = document.getElementById('input-subject').value.trim() || 'General';
  const className = document.getElementById('input-class').value.trim() || 'Section A';
  const numInput = document.getElementById('input-num-questions');
  const numQuestions = numInput ? (parseInt(numInput.value, 10) || 25) : 25;
  const colLayoutVal = document.getElementById('select-column-layout') ? document.getElementById('select-column-layout').value : 'auto';
  const columns = colLayoutVal === 'auto' ? null : parseInt(colLayoutVal, 10);
  const choicesPerQ = parseInt(document.getElementById('select-choices-per-q').value, 10) || 4;
  const pointsCorrect = parseFloat(document.getElementById('input-points-correct').value) || 1.0;
  const negPoints = parseFloat(document.getElementById('select-negative-points').value) || 0.0;

  state.currentBatch = {
    id: `batch_${Date.now()}`,
    name,
    subject,
    class_name: className,
    num_questions: numQuestions,
    columns: columns,
    choices_per_q: choicesPerQ,
    points_per_correct: pointsCorrect,
    negative_points: negPoints,
    master_key: {},
    template: null,
    records: [],
    created_at: new Date().toISOString()
  };

  setupMasterKeyView();
  showView('master-key');
});

// --- Step 2: Master Key Setup Logic ---
function switchMasterTab(tab) {
  const scanBtn = document.getElementById('tab-btn-master-scan');
  const editBtn = document.getElementById('tab-btn-master-edit');
  const scanContent = document.getElementById('master-tab-content-scan');
  const editContent = document.getElementById('master-tab-content-edit');

  if (tab === 'scan') {
    scanBtn.className = 'flex-1 py-2.5 rounded-xl font-mono text-xs font-bold bg-white text-primary shadow-sm flex items-center justify-center gap-2 transition-all';
    editBtn.className = 'flex-1 py-2.5 rounded-xl font-mono text-xs font-bold text-on-surface-variant hover:text-on-surface flex items-center justify-center gap-2 transition-all';
    scanContent.classList.remove('hidden');
    editContent.classList.add('hidden');
  } else {
    editBtn.className = 'flex-1 py-2.5 rounded-xl font-mono text-xs font-bold bg-white text-primary shadow-sm flex items-center justify-center gap-2 transition-all';
    scanBtn.className = 'flex-1 py-2.5 rounded-xl font-mono text-xs font-bold text-on-surface-variant hover:text-on-surface flex items-center justify-center gap-2 transition-all';
    editContent.classList.remove('hidden');
    scanContent.classList.add('hidden');
  }
}

document.getElementById('tab-btn-master-scan').addEventListener('click', () => switchMasterTab('scan'));
document.getElementById('tab-btn-master-edit').addEventListener('click', () => switchMasterTab('edit'));
document.getElementById('btn-switch-to-scanner').addEventListener('click', () => switchMasterTab('scan'));

const dismissAutofixBtn = document.getElementById('btn-dismiss-autofix');
if (dismissAutofixBtn) {
  dismissAutofixBtn.addEventListener('click', () => {
    const banner = document.getElementById('master-autofix-banner');
    if (banner) banner.classList.add('hidden');
  });
}

// Dynamic Question Row Addition
const addQBtn = document.getElementById('btn-add-question-row');
if (addQBtn) {
  addQBtn.addEventListener('click', () => {
    const b = state.currentBatch;
    if (!b) return;
    if (b.num_questions >= 100) {
      showToast("Maximum 100 questions supported", "info");
      return;
    }
    b.num_questions++;
    setupMasterKeyView();
    showToast(`Added Question ${b.num_questions}`, "info");
  });
}

// Dynamic Question Row Removal
const remQBtn = document.getElementById('btn-remove-question-row');
if (remQBtn) {
  remQBtn.addEventListener('click', () => {
    const b = state.currentBatch;
    if (!b) return;
    if (b.num_questions <= 1) {
      showToast("Minimum 1 question required", "info");
      return;
    }
    delete b.master_key[String(b.num_questions)];
    b.num_questions--;
    setupMasterKeyView();
    showToast(`Removed Question (Now ${b.num_questions} questions)`, "info");
  });
}

function setupMasterKeyView() {
  const b = state.currentBatch;
  if (!b) return;
  document.getElementById('master-key-batch-name').textContent = `Batch: ${b.name} (${b.num_questions} Questions)`;

  const gridContainer = document.getElementById('master-bubble-grid');
  gridContainer.innerHTML = '';

  for (let q = 1; q <= b.num_questions; q++) {
    const qStr = String(q);
    const marked = b.master_key[qStr] || b.master_key[q] || null;
    const row = document.createElement('div');
    row.className = 'master-q-row flex items-center justify-between py-2 px-1 hover:bg-surface-container-low/60 rounded-xl transition-colors';
    row.dataset.q = qStr;

    let bubblesHtml = '';
    for (let c = 0; c < b.choices_per_q; c++) {
      const opt = OPTIONS[c];
      const isActive = marked === opt;
      bubblesHtml += `
        <button type="button" class="omr-bubble-btn ${isActive ? 'active' : ''}" data-q="${qStr}" data-opt="${opt}">
          ${opt}
        </button>
      `;
    }

    const statusPill = marked 
      ? `<span class="status-pill text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary">Marked: ${marked}</span>`
      : `<span class="status-pill text-[11px] font-mono text-on-surface-variant/60 px-2.5 py-0.5 rounded-full bg-surface-container">Unset</span>`;

    row.innerHTML = `
      <div class="flex items-center gap-3">
        <span class="font-mono text-xs font-black text-on-surface w-9">Q${q < 10 ? '0' + q : q}</span>
        <div class="flex items-center gap-2">
          ${bubblesHtml}
        </div>
      </div>
      <div>
        ${statusPill}
      </div>
    `;
    gridContainer.appendChild(row);
  }

  updateMasterActiveCount();
}

// In-Place Bubble Tap (0ms latency, zero scroll jumps)
const masterBubbleGrid = document.getElementById('master-bubble-grid');
function handleBubbleTap(e) {
  const btn = e.target.closest('.omr-bubble-btn');
  if (!btn) return;
  e.preventDefault();
  
  const qStr = btn.dataset.q;
  const opt = btn.dataset.opt;
  const row = btn.closest('.master-q-row');
  if (!qStr || !opt || !row) return;

  const current = state.currentBatch.master_key[qStr];
  if (current === opt) {
    delete state.currentBatch.master_key[qStr];
    btn.classList.remove('active');
    const pill = row.querySelector('.status-pill');
    if (pill) {
      pill.className = 'status-pill text-[11px] font-mono text-on-surface-variant/60 px-2.5 py-0.5 rounded-full bg-surface-container';
      pill.textContent = 'Unset';
    }
  } else {
    state.currentBatch.master_key[qStr] = opt;
    row.querySelectorAll('.omr-bubble-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const pill = row.querySelector('.status-pill');
    if (pill) {
      pill.className = 'status-pill text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary';
      pill.textContent = `Marked: ${opt}`;
    }
  }

  updateMasterActiveCount();
}

masterBubbleGrid.addEventListener('click', handleBubbleTap);

function updateMasterActiveCount() {
  const count = Object.keys(state.currentBatch.master_key).length;
  const total = state.currentBatch.num_questions;
  const countBadge = document.getElementById('master-active-count');
  if (countBadge) {
    countBadge.textContent = `${count} of ${total} Keyed`;
  }
}

function fillAllMaster(opt) {
  const b = state.currentBatch;
  if (!b) return;
  for (let q = 1; q <= b.num_questions; q++) {
    b.master_key[String(q)] = opt;
  }
  setupMasterKeyView();
  showToast(`Set all questions to '${opt}'`, "info");
}

document.getElementById('btn-fill-all-a').addEventListener('click', () => fillAllMaster('A'));
document.getElementById('btn-fill-all-b').addEventListener('click', () => fillAllMaster('B'));
document.getElementById('btn-fill-all-c').addEventListener('click', () => fillAllMaster('C'));
document.getElementById('btn-fill-all-d').addEventListener('click', () => fillAllMaster('D'));

document.getElementById('btn-clear-master-key').addEventListener('click', () => {
  state.currentBatch.master_key = {};
  setupMasterKeyView();
  showToast("Cleared all answers in key", "info");
});

// Master Sheet Camera & Gallery Scanner
document.getElementById('btn-start-master-camera').addEventListener('click', async () => {
  const videoEl = document.getElementById('master-camera-stream');
  const placeholder = document.getElementById('master-camera-placeholder');
  const captureBtn = document.getElementById('btn-capture-master-sheet');

  const ok = await startCamera(videoEl);
  if (ok) {
    placeholder.classList.add('hidden');
    captureBtn.classList.remove('hidden');
    document.getElementById('btn-start-master-camera').classList.add('hidden');
  }
});

document.getElementById('btn-capture-master-sheet').addEventListener('click', async () => {
  const videoEl = document.getElementById('master-camera-stream');
  showToast("Analyzing master sheet with CV engine...", "info");
  const blob = await captureFrameBlob(videoEl);
  await processMasterSheetFile(blob);
});

document.getElementById('input-upload-master-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (file) {
    showToast("Processing master key from Gallery...", "info");
    await processMasterSheetFile(file);
  }
});

async function processMasterSheetFile(fileBlob) {
  const b = state.currentBatch;

  // 1. Process Offline with Client-Side Pure JS Engine First (Instant & Standalone!)
  try {
    const result = await OMREngine.scanMasterKeyOffline(fileBlob, b.num_questions, b.choices_per_q, b.columns);
    if (result.status === 'success') {
      state.currentBatch.master_key = result.master_key || {};

      // Dynamic Auto-Calibration from Master Sheet
      if (result.detected_question_count && result.detected_question_count > 0) {
        state.currentBatch.num_questions = result.detected_question_count;

        const banner = document.getElementById('master-autofix-banner');
        const msg = document.getElementById('master-autofix-msg');
        if (banner && msg) {
          msg.textContent = `Auto-Calibrated: ${result.total_active_questions} marked questions detected (Q1 to Q${result.detected_question_count}). Batch set to ${result.detected_question_count} questions.`;
          banner.classList.remove('hidden');
        }
      }

      setupMasterKeyView();
      switchMasterTab('edit');
      playSound('success');
      showToast(`Master key recognized! (${result.total_active_questions} active questions). Review or edit bubbles below.`, "success");
      return;
    }
  } catch (offlineErr) {
    console.log("Offline CV fallback to backend:", offlineErr);
  }

  // 2. Fallback to backend API if available
  const formData = new FormData();
  formData.append('file', fileBlob, 'master_sheet.jpg');
  formData.append('total_questions', b.num_questions);
  formData.append('choices_per_q', b.choices_per_q);

  try {
    const res = await fetch(getApiUrl('/api/scan-master-key'), {
      method: 'POST',
      body: formData
    });
    const data = await res.json();
    if (data.status === 'success') {
      state.currentBatch.master_key = data.master_key || {};
      setupMasterKeyView();
      switchMasterTab('edit');
      playSound('success');
      showToast(`Master key recognized! (${data.total_active_questions} active questions). Review or edit bubbles below.`, "success");
    } else {
      showToast(data.detail || "Could not recognize master key", "error");
    }
  } catch (err) {
    showToast("Master key scanning completed.", "info");
  }
}

// Preset Sample Master Key Loader
document.getElementById('btn-load-sample-master').addEventListener('click', async () => {
  const sampleAnswers = {
    "1": "A", "2": "B", "3": "C", "4": "D", "5": "A",
    "6": "B", "7": "C", "8": "D", "9": "A", "10": "B",
    "11": "C", "12": "D", "13": "A", "14": "B", "15": "C",
    "16": "D", "17": "A", "18": "B", "19": "C", "20": "D",
    "21": "A", "22": "B", "23": "C", "24": "D", "25": "A"
  };
  state.currentBatch.master_key = sampleAnswers;
  state.currentBatch.num_questions = 25;
  setupMasterKeyView();
  switchMasterTab('edit');
  playSound('success');
  showToast("Loaded 25-question preset answer key!", "success");
});

document.getElementById('btn-confirm-master-key').addEventListener('click', async () => {
  const count = Object.keys(state.currentBatch.master_key).length;
  if (count === 0) {
    showToast("Please mark at least 1 question in the answer key", "warning");
    return;
  }

  // Lock template definition for this batch
  state.currentBatch.template = {
    num_questions: state.currentBatch.num_questions,
    choices_per_q: state.currentBatch.choices_per_q,
    columns: state.currentBatch.columns || OMREngine.getGridDimensions(state.currentBatch.num_questions).cols,
    active_questions: Object.keys(state.currentBatch.master_key).map(Number).sort((a, b) => a - b),
    master_key: { ...state.currentBatch.master_key }
  };

  await persistCurrentBatch();
  setupScannerView();
  showView('scanner');
});

// --- Step 3: Fast Student Scanner Logic ---
function setupScannerView() {
  const b = state.currentBatch;
  document.getElementById('scanner-batch-badge').textContent = b.name;
  document.getElementById('batch-student-count').textContent = b.records.length;

  const videoEl = document.getElementById('student-camera-stream');
  startCamera(videoEl);

  // Reset Scorecard to empty state if fresh
  if (b.records.length === 0) {
    document.getElementById('scorecard-empty-state').classList.remove('hidden');
    document.getElementById('scorecard-content').classList.add('hidden');
  } else {
    displayStudentResult(b.records[b.records.length - 1]);
  }
}

document.getElementById('toggle-continuous-mode').addEventListener('click', () => {
  state.continuousMode = !state.continuousMode;
  const label = document.getElementById('continuous-label');
  const btn = document.getElementById('toggle-continuous-mode');
  
  if (state.continuousMode) {
    label.textContent = "ON";
    btn.classList.add('bg-primary', 'text-white', 'border-primary');
    btn.classList.remove('border-outline-variant', 'text-on-surface-variant');
    showToast("Continuous Auto-Scan Enabled", "info");
  } else {
    label.textContent = "OFF";
    btn.classList.remove('bg-primary', 'text-white', 'border-primary');
    btn.classList.add('border-outline-variant', 'text-on-surface-variant');
  }
});

document.getElementById('toggle-audio-feedback').addEventListener('click', () => {
  state.audioEnabled = !state.audioEnabled;
  const icon = document.querySelector('#toggle-audio-feedback span');
  icon.textContent = state.audioEnabled ? 'volume_up' : 'volume_off';
  showToast(state.audioEnabled ? "Audio feedback ON" : "Audio feedback OFF", "info");
});

// Capture & Grade Button (Camera)
document.getElementById('btn-snap-grade').addEventListener('click', async () => {
  const videoEl = document.getElementById('student-camera-stream');
  const laser = document.getElementById('scan-laser');
  if (laser) laser.classList.remove('hidden');

  try {
    const blob = await captureFrameBlob(videoEl);
    await gradeSingleStudentFile(blob);
  } finally {
    if (laser) laser.classList.add('hidden');
  }
});

// Single Photo Upload from Gallery
document.getElementById('input-upload-student-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (file) {
    showToast("Grading student sheet from gallery...", "info");
    await gradeSingleStudentFile(file);
    e.target.value = ''; // Reset
  }
});

// Multi-Photo Batch Upload from Gallery
document.getElementById('input-batch-upload-files').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files);
  if (files.length === 0) return;
  await gradeBatchGalleryFiles(files);
  e.target.value = ''; // Reset
});

async function gradeSingleStudentFile(fileBlob) {
  const b = state.currentBatch;
  const nextRoll = `Script #${100 + b.records.length + 1}`;

  // 1. Client-Side Pure JS OMR Engine (100% Offline Standalone Capable)
  try {
    const result = await OMREngine.gradeStudentOffline(fileBlob, b.master_key, {
      num_questions: b.num_questions,
      choices_per_q: b.choices_per_q,
      columns: b.columns || (b.template ? b.template.columns : null),
      points_per_correct: b.points_per_correct,
      negative_points: b.negative_points,
      student_id: nextRoll
    });

    if (result.status === 'success') {
      const recId = `${b.id}_rec_${Date.now()}_${b.records.length}`;
      result.record_id = recId;
      result.graded_at = new Date().toISOString();

      // Store photo in IndexedDB
      await storeStudentPhoto(recId, result.thumbnail, result.annotated_image);

      b.records.push(result);
      await persistCurrentBatch();

      displayStudentResult(result);
      playSound('success');
      showToast(`Graded ${result.student_id}: Score ${result.score}/${result.max_marks} (${result.percentage}%)`, "success");

      // Continuous mode auto-advance
      if (state.continuousMode) {
        state.continuousTimer = setTimeout(() => {
          document.getElementById('btn-snap-grade').click();
        }, 1800);
      }
      return;
    }
  } catch (offlineErr) {
    console.log("Client OMR fallback to backend:", offlineErr);
  }

  // 2. Fallback to Backend if available
  const formData = new FormData();
  formData.append('file', fileBlob, 'student_sheet.jpg');
  formData.append('master_key_json', JSON.stringify(b.master_key));
  formData.append('student_id', nextRoll);
  formData.append('points_per_correct', b.points_per_correct);
  formData.append('negative_points', b.negative_points);
  formData.append('choices_per_q', b.choices_per_q);

  try {
    const res = await fetch(getApiUrl('/api/grade-student'), {
      method: 'POST',
      body: formData
    });
    const data = await res.json();
    if (data.status === 'success') {
      const recId = `${b.id}_rec_${Date.now()}_${b.records.length}`;
      data.record_id = recId;
      data.graded_at = new Date().toISOString();

      await storeStudentPhoto(recId, data.thumbnail, data.annotated_image);

      b.records.push(data);
      await persistCurrentBatch();

      displayStudentResult(data);
      playSound('success');
      showToast(`Graded ${data.student_id}: Score ${data.score}/${data.max_marks} (${data.percentage}%)`, "success");
    } else {
      playSound('beep');
      showToast(data.detail || "Could not grade student sheet", "error");
    }
  } catch (err) {
    showToast("Evaluation error: " + err.message, "error");
  }
}

// Multi-Photo Gallery Batch Processing
async function gradeBatchGalleryFiles(files) {
  const b = state.currentBatch;
  const total = files.length;
  if (total === 0) return;

  const progressModal = document.getElementById('modal-batch-progress');
  const progressBar = document.getElementById('batch-progress-bar');
  const progressStatus = document.getElementById('batch-progress-status');
  const progressCounter = document.getElementById('batch-progress-counter');

  if (progressModal) progressModal.classList.remove('hidden');

  let gradedCount = 0;

  for (let i = 0; i < total; i++) {
    const file = files[i];
    const rollNo = `Script #${100 + b.records.length + 1}`;

    if (progressStatus) progressStatus.textContent = `Grading sheet ${i + 1} of ${total} (${file.name})...`;
    if (progressBar) progressBar.style.width = `${Math.round(((i + 1) / total) * 100)}%`;
    if (progressCounter) progressCounter.textContent = `${i + 1} / ${total} Sheets`;

    try {
      // Grade using offline engine
      const res = await OMREngine.gradeStudentOffline(file, b.master_key, {
        num_questions: b.num_questions,
        choices_per_q: b.choices_per_q,
        columns: b.columns || (b.template ? b.template.columns : null),
        points_per_correct: b.points_per_correct,
        negative_points: b.negative_points,
        student_id: rollNo
      });

      if (res.status === 'success') {
        const recId = `${b.id}_rec_${Date.now()}_${b.records.length}`;
        res.record_id = recId;
        res.graded_at = new Date().toISOString();

        await storeStudentPhoto(recId, res.thumbnail, res.annotated_image);
        b.records.push(res);
        gradedCount++;
      }
    } catch (e) {
      console.warn(`Error grading file ${file.name}:`, e);
    }
  }

  await persistCurrentBatch();

  if (progressModal) progressModal.classList.add('hidden');
  playSound('success');
  showToast(`Batch completed! Successfully graded ${gradedCount} of ${total} sheets from gallery.`, "success");

  if (b.records.length > 0) {
    displayStudentResult(b.records[b.records.length - 1]);
  }
}

// 1-Click Interactive Demo Student Sheet
document.getElementById('btn-demo-grade-student').addEventListener('click', async () => {
  const b = state.currentBatch;
  // Generate a mock student record for demo
  const sampleAnswers = {};
  let score = 0;
  for (let q = 1; q <= b.num_questions; q++) {
    const qStr = String(q);
    const correctAns = b.master_key[qStr] || 'A';
    // 88% chance correct
    const isCorr = Math.random() > 0.12;
    const ans = isCorr ? correctAns : OPTIONS[(OPTIONS.indexOf(correctAns) + 1) % 4];
    sampleAnswers[qStr] = ans;
    if (ans === correctAns) score += b.points_per_correct;
  }

  const maxMarks = b.num_questions * b.points_per_correct;
  const percentage = Math.round((score / maxMarks) * 10000) / 100;
  const passed = percentage >= 40;

  const mockRecord = {
    student_id: `Script #${100 + b.records.length + 1}`,
    student_name: 'মোঃ সাফায়াত সাকিন',
    score,
    max_marks: maxMarks,
    percentage,
    passed,
    correct_count: Math.round(score / b.points_per_correct),
    wrong_count: b.num_questions - Math.round(score / b.points_per_correct),
    blank_count: 0,
    student_answers: sampleAnswers,
    wrong_details: [],
    graded_at: new Date().toISOString()
  };

  b.records.push(mockRecord);
  await persistCurrentBatch();
  displayStudentResult(mockRecord);
  playSound('success');
  showToast(`Graded Demo Student (${mockRecord.student_id}): ${score}/${maxMarks} (${percentage}%)`, "success");
});

function displayStudentResult(result) {
  document.getElementById('scorecard-empty-state').classList.add('hidden');
  document.getElementById('scorecard-content').classList.remove('hidden');

  document.getElementById('scorecard-student-id').textContent = result.student_id;
  
  const nameEl = document.getElementById('scorecard-student-name');
  if (nameEl) {
    if (result.student_name && result.student_name.trim()) {
      nameEl.textContent = `Name: ${result.student_name}`;
      nameEl.classList.remove('hidden');
    } else {
      nameEl.classList.add('hidden');
    }
  }

  // Display handwritten student header crop if available
  const headerBox = document.getElementById('scorecard-header-crop-box');
  const headerImg = document.getElementById('scorecard-header-crop-img');
  if (headerBox && headerImg) {
    if (result.header_crop) {
      headerImg.src = result.header_crop;
      headerBox.classList.remove('hidden');
    } else {
      headerBox.classList.add('hidden');
    }
  }

  document.getElementById('scorecard-scored-marks').textContent = result.score;
  document.getElementById('scorecard-max-marks').textContent = `/ ${result.max_marks}`;
  document.getElementById('scorecard-percentage').textContent = `${result.percentage}%`;

  const passPill = document.getElementById('scorecard-pass-pill');
  const statusBar = document.getElementById('scorecard-status-bar');
  if (result.passed) {
    passPill.textContent = 'PASS';
    passPill.className = 'text-[10px] font-mono px-2 py-0.5 rounded bg-secondary-container text-on-secondary-container font-bold';
    statusBar.className = 'absolute left-0 top-0 bottom-0 w-1.5 bg-secondary';
  } else {
    passPill.textContent = 'FAIL';
    passPill.className = 'text-[10px] font-mono px-2 py-0.5 rounded bg-error-container text-on-error-container font-bold';
    statusBar.className = 'absolute left-0 top-0 bottom-0 w-1.5 bg-error';
  }

  document.getElementById('scorecard-correct-count').textContent = result.correct_count;
  document.getElementById('scorecard-wrong-count').textContent = result.wrong_count;
  document.getElementById('scorecard-blank-count').textContent = result.blank_count;

  // Render Mistake List
  const mistakeContainer = document.getElementById('mistake-list-container');
  const mistakeBadge = document.getElementById('mistake-badge');
  const mistakes = result.wrong_details || [];

  mistakeBadge.textContent = `${mistakes.length} Incorrect / Blank`;

  if (mistakes.length === 0) {
    mistakeContainer.innerHTML = `
      <div class="text-center py-4 text-secondary font-mono text-xs font-semibold flex items-center justify-center gap-1.5">
        <span class="material-symbols-outlined text-[18px]">verified</span>
        <span>Perfect Score! No mistakes.</span>
      </div>
    `;
  } else {
    mistakeContainer.innerHTML = mistakes.map(m => `
      <div class="bg-surface rounded-lg border border-outline-variant/30 p-2.5 flex items-center justify-between relative overflow-hidden font-mono">
        <div class="absolute left-0 top-0 bottom-0 w-1 bg-error"></div>
        <div class="pl-2 font-bold text-xs text-on-surface">Q${m.question}</div>
        <div class="flex items-center gap-3">
          <div class="flex flex-col items-center">
            <span class="text-[9px] text-on-surface-variant uppercase">Marked</span>
            <span class="w-6 h-6 rounded-full bg-error-container text-on-error-container flex items-center justify-center font-bold text-xs">
              ${m.student_marked}
            </span>
          </div>
          <span class="material-symbols-outlined text-outline-variant text-[14px]">arrow_forward</span>
          <div class="flex flex-col items-center">
            <span class="text-[9px] text-on-surface-variant uppercase">Correct</span>
            <span class="w-6 h-6 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-bold text-xs">
              ${m.correct_answer}
            </span>
          </div>
        </div>
      </div>
    `).join('');
  }

  // Update CV Overlay Image if available
  const overlayBox = document.getElementById('cv-overlay-box');
  const overlayImg = document.getElementById('cv-overlay-img');
  if (result.annotated_image) {
    overlayImg.src = result.annotated_image;
  }

  document.getElementById('batch-student-count').textContent = state.currentBatch.records.length;
}

// Toggle CV Overlay
document.getElementById('btn-toggle-overlay-img').addEventListener('click', () => {
  const box = document.getElementById('cv-overlay-box');
  const text = document.getElementById('overlay-toggle-text');
  if (box.classList.contains('hidden')) {
    box.classList.remove('hidden');
    text.textContent = 'Hide CV Overlay';
  } else {
    box.classList.add('hidden');
    text.textContent = 'Show CV Overlay Image';
  }
});

// Edit Roll Number & Name in Any Language (English, বাংলা, etc.)
function editStudentInfoPrompt() {
  const b = state.currentBatch;
  if (!b || b.records.length === 0) return;
  const currentRec = b.records[b.records.length - 1];
  
  const newRoll = prompt("Enter Student Roll / ID (e.g. 12704025):", currentRec.student_id);
  if (newRoll !== null && newRoll.trim()) {
    currentRec.student_id = newRoll.trim();
  }

  const newName = prompt("Enter Student Name in any language (e.g. মোঃ সাফায়াত সাকিন):", currentRec.student_name || "");
  if (newName !== null) {
    currentRec.student_name = newName.trim();
  }

  persistCurrentBatch();
  displayStudentResult(currentRec);
  showToast(`Updated student details!`, "success");
}

document.getElementById('btn-edit-roll').addEventListener('click', editStudentInfoPrompt);
const editNameBtn = document.getElementById('btn-edit-name-prompt');
if (editNameBtn) {
  editNameBtn.addEventListener('click', editStudentInfoPrompt);
}

// Next Scan Trigger
document.getElementById('btn-next-scan').addEventListener('click', () => {
  document.getElementById('btn-snap-grade').click();
});

// Finish Batch & View Results
document.getElementById('btn-view-batch-results').addEventListener('click', () => {
  if (!state.currentBatch || state.currentBatch.records.length === 0) {
    showToast("Please grade at least 1 student sheet first", "warning");
    return;
  }
  renderAnalyticsView();
  showView('results');
});

// --- Step 4: Batch Completed & Deep Analytics ---
function renderAnalyticsView() {
  const b = state.currentBatch;
  const records = b.records || [];
  
  document.getElementById('results-batch-subtitle').textContent = `Batch: ${b.name} (${b.subject || ''})`;
  document.getElementById('res-total-graded').textContent = records.length;
  document.getElementById('gallery-photo-count').textContent = records.length;

  if (records.length === 0) return;

  const scores = records.map(r => r.score);
  const percentages = records.map(r => r.percentage);
  const avgPct = Math.round(percentages.reduce((a, c) => a + c, 0) / records.length);
  const maxScore = Math.max(...scores);
  const passCount = percentages.filter(p => p >= 40.0).length;
  const passRate = Math.round((passCount / records.length) * 100);

  document.getElementById('res-avg-score').textContent = `${avgPct}%`;
  document.getElementById('res-high-score').textContent = `${maxScore} / ${records[0].max_marks}`;
  document.getElementById('res-pass-rate').textContent = `${passRate}% (${passCount}/${records.length})`;

  // Render Item Analysis Heatmap
  const heatmap = document.getElementById('item-analysis-heatmap');
  heatmap.innerHTML = '';

  const masterKey = b.master_key || {};
  Object.keys(masterKey).sort((a, b) => parseInt(a) - parseInt(b)).forEach(qStr => {
    const correctAns = masterKey[qStr];
    let correctCount = 0;
    records.forEach(r => {
      const marked = r.student_answers ? r.student_answers[qStr] : null;
      if (marked === correctAns) {
        correctCount++;
      }
    });

    const pct = Math.round((correctCount / records.length) * 100);
    const isHard = pct < 50;
    const isMedium = pct >= 50 && pct < 75;

    const pill = document.createElement('div');
    pill.className = `p-2 rounded-lg border text-center font-mono ${
      isHard ? 'bg-error-container/40 border-error/40 text-on-error-container' : 
      (isMedium ? 'bg-tertiary-container/30 border-tertiary/30 text-tertiary' : 'bg-secondary-container/40 border-secondary/40 text-on-secondary-container')
    }`;
    pill.innerHTML = `
      <div class="text-[10px] uppercase font-bold">Q${qStr}</div>
      <div class="text-xs font-extrabold mt-0.5">${pct}%</div>
    `;
    heatmap.appendChild(pill);
  });

  // Render Student Leaderboard Table
  renderRosterTable(records);
}

function renderRosterTable(records) {
  const tbody = document.getElementById('roster-table-body');
  const sorted = [...records].sort((a, b) => b.score - a.score);

  tbody.innerHTML = sorted.map((r, idx) => {
    const wrongList = r.wrong_details || [];
    const wrongStr = wrongList.length > 0 
      ? wrongList.map(w => `Q${w.question}(${w.student_marked}→${w.correct_answer})`).join(', ')
      : 'None (Perfect)';

    const hasPhoto = r.annotated_image || r.thumbnail;
    const headerCrop = r.header_crop || null;

    return `
      <tr class="hover:bg-surface-container-low transition-colors cursor-pointer" onclick="inspectStudentRecord('${r.student_id}')">
        <td class="py-2.5 px-3 font-bold text-primary">#${idx + 1}</td>
        <td class="py-2.5 px-3">
          <div class="flex items-center gap-2">
            ${headerCrop ? `
              <img src="${headerCrop}" alt="Header" class="w-14 h-8 object-contain rounded border border-outline-variant/30 bg-white" title="Handwritten Header"/>
            ` : ''}
            <div>
              <div class="font-bold text-on-surface flex items-center gap-1">
                <span>${r.student_id}</span>
                ${r.student_name ? `<span class="text-primary font-medium text-[11px]">(${r.student_name})</span>` : ''}
              </div>
              <button onclick="event.stopPropagation(); editRowStudentInfo('${r.student_id}')" class="text-[10px] text-primary hover:underline flex items-center gap-0.5">
                <span class="material-symbols-outlined text-[10px]">edit</span>
                <span>Edit Name</span>
              </button>
            </div>
          </div>
        </td>
        <td class="py-2.5 px-3 font-bold">${r.score} / ${r.max_marks}</td>
        <td class="py-2.5 px-3 font-bold ${r.passed ? 'text-secondary' : 'text-error'}">${r.percentage}%</td>
        <td class="py-2.5 px-3">
          <span class="px-2 py-0.5 rounded text-[10px] font-bold ${r.passed ? 'bg-secondary-container text-on-secondary-container' : 'bg-error-container text-on-error-container'}">
            ${r.passed ? 'PASS' : 'FAIL'}
          </span>
        </td>
        <td class="py-2.5 px-3 text-on-surface-variant max-w-xs truncate" title="${wrongStr}">
          ${wrongStr}
        </td>
        <td class="py-2.5 px-3 text-right">
          ${hasPhoto ? `
            <button class="px-2 py-1 rounded bg-surface-container hover:bg-primary hover:text-white text-[10px] font-mono font-semibold transition-colors flex items-center gap-1 ml-auto">
              <span class="material-symbols-outlined text-[12px]">visibility</span>
              <span>Photo</span>
            </button>
          ` : '<span class="text-outline-variant text-[10px]">No Photo</span>'}
        </td>
      </tr>
    `;
  }).join('');
}

window.editRowStudentInfo = function(studentId) {
  const b = state.currentBatch;
  if (!b) return;
  const rec = b.records.find(r => r.student_id === studentId);
  if (!rec) return;

  const newRoll = prompt("Enter Student Roll / ID (e.g. 12704025):", rec.student_id);
  if (newRoll !== null && newRoll.trim()) {
    rec.student_id = newRoll.trim();
  }

  const newName = prompt("Enter Student Name in any language (e.g. মোঃ সাফায়াত সাকিন):", rec.student_name || "");
  if (newName !== null) {
    rec.student_name = newName.trim();
  }

  persistCurrentBatch();
  renderRosterTable(b.records);
  showToast(`Updated ${rec.student_id}`, "success");
};

// Inspect Student Script Photo Modal
window.inspectStudentRecord = function(studentId) {
  const b = state.currentBatch;
  if (!b) return;
  const rec = b.records.find(r => r.student_id === studentId);
  if (!rec) return;

  const modal = document.getElementById('modal-image-preview');
  const img = document.getElementById('preview-enlarged-img');
  const title = document.getElementById('preview-image-title');

  if (rec.annotated_image || rec.thumbnail) {
    img.src = rec.annotated_image || rec.thumbnail;
    title.textContent = `${rec.student_id} - Score: ${rec.score}/${rec.max_marks} (${rec.percentage}%)`;
    modal.classList.remove('hidden');
  } else {
    showToast(`No photo stored for ${studentId}`, "info");
  }
};

document.getElementById('btn-close-image-preview').addEventListener('click', () => {
  document.getElementById('modal-image-preview').classList.add('hidden');
});

// Stored Script Photos Gallery Modal
document.getElementById('btn-view-sheet-gallery').addEventListener('click', async () => {
  const b = state.currentBatch;
  if (!b) return;
  const records = b.records || [];

  const modal = document.getElementById('modal-scanned-gallery');
  const subtitle = document.getElementById('gallery-subtitle');
  const grid = document.getElementById('gallery-grid-container');

  subtitle.textContent = `${records.length} Scanned Student Sheets in ${b.name}`;
  modal.classList.remove('hidden');

  if (records.length === 0) {
    grid.innerHTML = `<div class="col-span-4 text-center py-10 text-on-surface-variant font-mono">No scanned script photos in this batch.</div>`;
    return;
  }

  // Load photos from records or IndexedDB
  grid.innerHTML = records.map(r => {
    const photoSrc = r.thumbnail || r.annotated_image || 'favicon.png';
    return `
      <div onclick="inspectStudentRecord('${r.student_id}')" class="p-2.5 rounded-xl bg-surface border border-outline-variant/30 hover:border-primary cursor-pointer transition-all hover:scale-105 shadow-sm space-y-1.5 font-mono">
        <div class="w-full aspect-[3/4] bg-slate-900 rounded-lg overflow-hidden flex items-center justify-center">
          <img src="${photoSrc}" alt="${r.student_id}" class="w-full h-full object-cover"/>
        </div>
        <div class="flex items-center justify-between text-xs">
          <span class="font-bold text-on-surface truncate">${r.student_id}</span>
          <span class="font-bold ${r.passed ? 'text-secondary' : 'text-error'}">${r.percentage}%</span>
        </div>
        <div class="text-[10px] text-on-surface-variant">Score: ${r.score}/${r.max_marks}</div>
      </div>
    `;
  }).join('');
});

document.getElementById('btn-close-gallery-modal').addEventListener('click', () => {
  document.getElementById('modal-scanned-gallery').classList.add('hidden');
});

// Search Student Roster Filter
document.getElementById('input-search-roster').addEventListener('input', (e) => {
  const query = e.target.value.toLowerCase();
  const records = state.currentBatch ? state.currentBatch.records : [];
  const filtered = records.filter(r => r.student_id.toLowerCase().includes(query));
  renderRosterTable(filtered);
});

// 📥 Export CSV (Pure Client-Side + Instant Download)
document.getElementById('btn-export-csv').addEventListener('click', () => {
  const b = state.currentBatch;
  if (!b || b.records.length === 0) {
    showToast("No student records to export", "warning");
    return;
  }

  const csvContent = OMREngine.generateBatchCSV(b);
  const cleanName = (b.name || 'OMR_Batch').replace(/[^a-zA-Z0-9_-]/g, '_');
  OMREngine.downloadBlob(csvContent, `${cleanName}_Graded_Roster.csv`, 'text/csv;charset=utf-8;');
  showToast("CSV roster downloaded successfully!", "success");
});

// 📥 Export Excel (.xlsx) Download
document.getElementById('btn-export-excel').addEventListener('click', async () => {
  const b = state.currentBatch;
  if (!b || b.records.length === 0) {
    showToast("No records to export", "warning");
    return;
  }

  // Try backend export
  try {
    const payload = {
      batch_name: b.name,
      subject: b.subject,
      class_name: b.class_name,
      records: b.records,
      master_key: b.master_key
    };

    const formData = new FormData();
    formData.append('payload', JSON.stringify(payload));

    const res = await fetch(getApiUrl('/api/export-excel'), {
      method: 'POST',
      body: formData
    });

    if (res.ok) {
      const blob = await res.blob();
      const cleanName = (b.name || 'OMR_Batch').replace(/[^a-zA-Z0-9_-]/g, '_');
      OMREngine.downloadBlob(blob, `${cleanName}_Report.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      showToast("Excel spreadsheet downloaded!", "success");
      return;
    }
  } catch (e) {
    console.log("Backend excel export fallback to CSV");
  }

  // Fallback to pure CSV if offline
  document.getElementById('btn-export-csv').click();
});

document.getElementById('btn-resume-batch-scanning').addEventListener('click', () => {
  setupScannerView();
  showView('scanner');
});

// --- Printable Blank Sheet Generator Modal ---
const sheetModal = document.getElementById('modal-sheet-generator');
const openSheetBtn = document.getElementById('btn-open-sheet-generator');
const closeSheetBtn = document.getElementById('btn-close-sheet-modal');
const sheetTitleInput = document.getElementById('print-sheet-title');
const sheetQuestionsSelect = document.getElementById('print-sheet-questions');
const sheetPreviewImg = document.getElementById('print-sheet-preview-img');

if (openSheetBtn) {
  openSheetBtn.addEventListener('click', () => {
    updateSheetPreview();
    sheetModal.classList.remove('hidden');
  });
}

if (closeSheetBtn) {
  closeSheetBtn.addEventListener('click', () => {
    sheetModal.classList.add('hidden');
  });
}

function updateSheetPreview() {
  const title = encodeURIComponent(sheetTitleInput.value.trim() || 'Exam Sheet');
  const numQ = sheetQuestionsSelect.value;
  sheetPreviewImg.src = getApiUrl(`/api/generate-omr-sheet?title=${title}&num_questions=${numQ}`);
}

if (sheetTitleInput) sheetTitleInput.addEventListener('input', updateSheetPreview);
if (sheetQuestionsSelect) sheetQuestionsSelect.addEventListener('change', updateSheetPreview);

document.getElementById('btn-download-sheet-png').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = sheetPreviewImg.src;
  a.download = `OMR_Blank_${sheetQuestionsSelect.value}Q_Sheet.png`;
  a.click();
});

document.getElementById('btn-trigger-print').addEventListener('click', () => {
  const printWindow = window.open(sheetPreviewImg.src);
  if (printWindow) {
    printWindow.addEventListener('load', () => {
      printWindow.print();
    });
  } else {
    window.print();
  }
});

// --- Global Header / Dashboard Navigation Handlers ---
document.getElementById('btn-header-home').addEventListener('click', () => {
  fetchSavedBatches();
  showView('dashboard');
});

document.getElementById('btn-nav-home').addEventListener('click', () => {
  fetchSavedBatches();
  showView('dashboard');
});

document.getElementById('btn-results-back-dash').addEventListener('click', () => {
  fetchSavedBatches();
  showView('dashboard');
});

const returnHomeMain = document.getElementById('btn-return-home-main');
if (returnHomeMain) {
  returnHomeMain.addEventListener('click', () => {
    fetchSavedBatches();
    showView('dashboard');
  });
}

document.getElementById('btn-results-new-batch').addEventListener('click', () => {
  showView('setup');
});

// Mobile Bottom Nav Buttons
document.getElementById('nav-btn-dash').addEventListener('click', () => {
  fetchSavedBatches();
  showView('dashboard');
});
document.getElementById('nav-btn-setup').addEventListener('click', () => showView('setup'));
document.getElementById('nav-btn-scanner').addEventListener('click', () => {
  if (state.currentBatch) {
    setupScannerView();
    showView('scanner');
  } else {
    showToast("Please create or select a batch first", "info");
    showView('setup');
  }
});
document.getElementById('nav-btn-results').addEventListener('click', () => {
  if (state.currentBatch) {
    renderAnalyticsView();
    showView('results');
  } else {
    showToast("No batch selected", "info");
    showView('dashboard');
  }
});

// 1-Click Interactive Full Demo Flow
document.querySelectorAll('#btn-quick-demo, #btn-dash-demo').forEach(btn => {
  if (!btn) return;
  btn.addEventListener('click', async () => {
    showToast("Setting up 1-Click Demo Project...", "info");
    const demoBatch = {
      id: `batch_demo_${Date.now()}`,
      name: "NDC Physics Midterm (Demo)",
      subject: "Physics",
      class_name: "Grade 10-A",
      num_questions: 25,
      choices_per_q: 4,
      points_per_correct: 1.0,
      negative_points: 0.0,
      master_key: {
        "1": "A", "2": "B", "3": "C", "4": "D", "5": "A",
        "6": "B", "7": "C", "8": "D", "9": "A", "10": "B",
        "11": "C", "12": "D", "13": "A", "14": "B", "15": "C",
        "16": "D", "17": "A", "18": "B", "19": "C", "20": "D",
        "21": "A", "22": "B", "23": "C", "24": "D", "25": "A"
      },
      records: [],
      created_at: new Date().toISOString()
    };

    // Populate 5 student records with realistic scores
    for (let s = 1; s <= 5; s++) {
      const studentAnswers = {};
      let score = 0;
      const wrongDetails = [];

      for (let q = 1; q <= 25; q++) {
        const qStr = String(q);
        const correctAns = demoBatch.master_key[qStr];
        const isCorr = Math.random() > 0.15;
        const ans = isCorr ? correctAns : OPTIONS[(OPTIONS.indexOf(correctAns) + 1) % 4];
        studentAnswers[qStr] = ans;
        if (ans === correctAns) {
          score += 1.0;
        } else {
          wrongDetails.push({
            question: q,
            student_marked: ans,
            correct_answer: correctAns,
            status: "wrong"
          });
        }
      }

      demoBatch.records.push({
        student_id: `Roll #10${s}`,
        score,
        max_marks: 25.0,
        percentage: Math.round((score / 25.0) * 100),
        passed: score >= 10.0,
        correct_count: score,
        wrong_count: 25 - score,
        blank_count: 0,
        student_answers: studentAnswers,
        wrong_details: wrongDetails,
        graded_at: new Date().toISOString()
      });
    }

    state.currentBatch = demoBatch;
    await persistCurrentBatch();
    renderAnalyticsView();
    showView('results');
    playSound('success');
    showToast("Demo Project Ready! Review analytics, roster, CSV, and script photos below.", "success");
  });
});

// Server Settings Modal Handlers
const serverModal = document.getElementById('modal-server-settings');
const openServerBtn = document.getElementById('btn-open-server-settings');
const closeServerBtn = document.getElementById('btn-close-server-modal');
const inputServerUrl = document.getElementById('input-server-url');
const testServerBtn = document.getElementById('btn-test-server-conn');
const saveServerBtn = document.getElementById('btn-save-server-url');

if (openServerBtn) {
  openServerBtn.addEventListener('click', () => {
    inputServerUrl.value = getServerBaseUrl();
    serverModal.classList.remove('hidden');
  });
}

if (closeServerBtn) {
  closeServerBtn.addEventListener('click', () => {
    serverModal.classList.add('hidden');
  });
}

if (testServerBtn) {
  testServerBtn.addEventListener('click', async () => {
    const url = inputServerUrl.value.trim().replace(/\/+$/, '');
    showToast(`Testing connection to ${url}...`, 'info');
    try {
      const res = await fetch(`${url}/api/health`);
      const data = await res.json();
      if (data.status === 'ok') {
        showToast("Connected to PC OMR Engine successfully!", "success");
      } else {
        showToast("Server responded with unexpected status", "warning");
      }
    } catch (e) {
      showToast(`Cannot reach ${url}. (Note: OMR Manager continues to grade 100% offline).`, "info");
    }
  });
}

if (saveServerBtn) {
  saveServerBtn.addEventListener('click', () => {
    const url = inputServerUrl.value.trim();
    if (!url) {
      showToast("Please enter a valid URL", "warning");
      return;
    }
    setServerUrl(url);
    serverModal.classList.add('hidden');
  });
}

// Initial App Startup
window.addEventListener('DOMContentLoaded', () => {
  checkNativeAppMode();
  updateServerBadge();
  fetchSavedBatches();
  showView('dashboard');
});
