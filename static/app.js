const fileInput = document.getElementById('fileInput');
const folderInput = document.getElementById('folderInput');
const fileList = document.getElementById('fileList');
const processButton = document.getElementById('processButton');
const clearButton = document.getElementById('clearButton');
const helpButton = document.getElementById('helpButton');
const helpModal = document.getElementById('helpModal');
const closeHelpButton = document.getElementById('closeHelpButton');
const statusBox = document.getElementById('status');
const dropzone = document.getElementById('dropzone');
const modeSelect = document.getElementById('modeSelect');
const modeHelp = document.getElementById('modeHelp');
const previewList = document.getElementById('previewList');
const previewSummary = document.getElementById('previewSummary');
const fileSummary = document.getElementById('fileSummary');
const resultBox = document.getElementById('resultBox');
const kpiSelected = document.getElementById('kpiSelected');
const kpiExpected = document.getElementById('kpiExpected');
const kpiWarnings = document.getElementById('kpiWarnings');
const kpiSize = document.getElementById('kpiSize');
const stateCard = document.getElementById('stateCard');
const stateTitle = document.getElementById('stateTitle');
const stateText = document.getElementById('stateText');
const stepUpload = document.getElementById('stepUpload');
const stepProcess = document.getElementById('stepProcess');
const stepDownload = document.getElementById('stepDownload');
const downloadBar = document.getElementById('downloadBar');
const downloadBarTitle = document.getElementById('downloadBarTitle');
const downloadBarText = document.getElementById('downloadBarText');
const downloadBarActions = document.getElementById('downloadBarActions');
const preflightBox = document.getElementById('preflightBox');
const thumbPreview = document.getElementById('thumbPreview');
const advancedSummary = document.getElementById('advancedSummary');
const outputWidthInput = document.getElementById('outputWidthInput');
const outputHeightInput = document.getElementById('outputHeightInput');
const jpegQualityInput = document.getElementById('jpegQualityInput');
const backgroundColorInput = document.getElementById('backgroundColorInput');
const minLongInput = document.getElementById('minLongInput');
const minShortInput = document.getElementById('minShortInput');
const resetAdvancedButton = document.getElementById('resetAdvancedButton');
const historyList = document.getElementById('historyList');
const clearHistoryButton = document.getElementById('clearHistoryButton');
const removeWarningsButton = document.getElementById('removeWarningsButton');
const selectionHint = document.getElementById('selectionHint');
const saveConfigButton = document.getElementById('saveConfigButton');
const forgetConfigButton = document.getElementById('forgetConfigButton');
const advancedSavedStatus = document.getElementById('advancedSavedStatus');
const presetSelect = document.getElementById('presetSelect');
const sortOrderSelect = document.getElementById('sortOrderSelect');
const validateButton = document.getElementById('validateButton');
const readyCard = document.getElementById('readyCard');
const advancedDetails = document.getElementById('advancedDetails');
const openAdvancedButton = document.getElementById('openAdvancedButton');

let selectedFiles = [];
let currentMode = 'resize';
let currentSortOrder = 'name';
let customPresetForced = false;
let thumbUrls = [];
let lastSummaryText = '';
let processHistory = loadHistory();
const LEA_CONFIG = window.LEA_CONFIG || { maxFiles: 500, maxBytes: 512 * 1024 * 1024, maxMb: 512, maxSingleMb: 75, maxZipMb: 512, practicalTotalWarningMb: 300, practicalZipWarningMb: 300, outputWidth: 1200, outputHeight: 900, minLongSide: 800, minShortSide: 500, jpegQuality: 90, backgroundColor: '#ffffff' };
const ADVANCED_CONFIG_KEY = 'leaToolsResizeAdvancedConfig';
const LAST_RESULT_KEY = 'leaToolsLastResult';

function loadHistory() {
  try {
    return JSON.parse(sessionStorage.getItem('leaToolsResizeHistory') || '[]');
  } catch {
    return [];
  }
}

function saveHistory() {
  try {
    sessionStorage.setItem('leaToolsResizeHistory', JSON.stringify(processHistory.slice(0, 6)));
  } catch {
    // Session history is optional.
  }
}

function renderHistory() {
  if (!historyList) return;
  if (!processHistory.length) {
    historyList.className = 'history-list empty';
    historyList.textContent = 'Sin tandas procesadas en esta sesión.';
    return;
  }
  historyList.className = 'history-list';
  historyList.innerHTML = processHistory.map(item => `
    <div class="history-row">
      <strong>${escapeHtml(item.time)} · ${escapeHtml(item.mode)}</strong>
      <span>${item.processed} procesadas · ${item.review} revisar · ${item.ignored} ignoradas · ${item.errors} errores</span>
    </div>
  `).join('');
}

function addHistoryItem(result) {
  const now = new Date();
  const time = now.toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit' });
  processHistory.unshift({
    time,
    mode: result.mode_label || 'Proceso',
    processed: Number(result.processed || 0),
    review: Number(result.review || 0),
    ignored: Number(result.ignored || 0),
    errors: Number(result.errors || 0)
  });
  processHistory = processHistory.slice(0, 6);
  saveHistory();
  renderHistory();
}

function saveLastResult(result) {
  if (!result || !result.job_id) return;
  const ttlMs = Number(result.expires_minutes || 90) * 60 * 1000;
  const payload = {
    savedAt: Date.now(),
    expiresAt: Date.now() + ttlMs,
    result
  };
  try {
    localStorage.setItem(LAST_RESULT_KEY, JSON.stringify(payload));
  } catch {
    // Last result recovery is optional.
  }
}

function loadLastResult() {
  try {
    const raw = localStorage.getItem(LAST_RESULT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.result) return null;
    return parsed;
  } catch {
    return null;
  }
}

function clearLastResult() {
  try { localStorage.removeItem(LAST_RESULT_KEY); } catch { /* optional */ }
}

function showExpiredResult(message) {
  hideDownloadBar();
  clearLastResult();
  const safeMessage = message || 'El resultado ya no está disponible. Volvé a procesar la tanda.';
  resultBox.className = 'result-box muted expired-result';
  resultBox.innerHTML = `
    <div class="expired-card">
      <strong>Resultado no disponible</strong>
      <span>${escapeHtml(safeMessage)}</span>
      <em>Tip: descargá el ZIP apenas termina el proceso, especialmente en Render Free.</em>
    </div>
  `;
  statusBox.className = 'status warning';
  statusBox.textContent = 'Resultado vencido o reiniciado.';
  setState('warning', 'Resultado vencido', 'Procesá la tanda nuevamente.');
}

async function startVerifiedDownload(url, jobId, kind, label) {
  if (!url || url === '#') return;
  if (!jobId || !kind) {
    window.location.href = url;
    return;
  }
  statusBox.className = 'status';
  statusBox.textContent = `Comprobando ${label || 'descarga'}...`;
  try {
    const response = await fetch(`/job/${jobId}/availability?kind=${encodeURIComponent(kind)}`, { cache: 'no-store' });
    const rawText = await response.text();
    let data = null;
    try { data = rawText ? JSON.parse(rawText) : null; } catch { data = null; }
    if (!response.ok || !data || data.ok === false || data.available === false) {
      const message = (data && data.error) || rawText || 'El resultado ya no está disponible.';
      showExpiredResult(message);
      return;
    }
    statusBox.className = 'status ok';
    statusBox.textContent = 'Descarga iniciada.';
    window.location.href = url;
  } catch {
    showExpiredResult('No se pudo comprobar la descarga. El servidor pudo estar reiniciando. Volvé a intentar o procesá nuevamente.');
  }
}

function restoreLastResultIfAvailable() {
  const saved = loadLastResult();
  if (!saved || !saved.result) return;
  if (Number(saved.expiresAt || 0) <= Date.now()) {
    clearLastResult();
    return;
  }
  renderResult(saved.result, { addToHistory: false, scroll: false, record: false, recovered: true });
  statusBox.className = 'status warning';
  statusBox.textContent = 'Último resultado recuperado. Descargalo si todavía está disponible.';
  setState('warning', 'Último resultado', 'Puede vencer si el servidor reinicia.');
}

function buildSummaryText(result) {
  const lines = [
    `Lea Tools - ${result.mode_label || 'Proceso'}`,
    `Procesadas: ${Number(result.processed || 0)}`,
    `A revisar: ${Number(result.review || 0)}`,
    `Ignoradas: ${Number(result.ignored || 0)}`,
    `Errores: ${Number(result.errors || 0)}`
  ];
  if (result.config_label) lines.push(`Salida: ${result.config_label}`);
  return lines.join('\n');
}

async function copyTextToClipboard(text) {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    document.body.removeChild(area);
    return ok;
  }
}

async function copySummary() {
  const ok = await copyTextToClipboard(lastSummaryText);
  statusBox.className = ok ? 'status ok' : 'status warning';
  statusBox.textContent = ok ? 'Resumen copiado.' : 'No se pudo copiar automáticamente.';
  setState(ok ? 'ok' : 'warning', ok ? 'Copiado' : 'Copiar manual', ok ? 'Resumen listo para pegar.' : 'Usá Resumen.txt si no copia.');
}

function clampNumber(value, min, max, fallback) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function getAdvancedConfig() {
  return {
    outputWidth: clampNumber(outputWidthInput.value, 100, 5000, LEA_CONFIG.outputWidth || 1200),
    outputHeight: clampNumber(outputHeightInput.value, 100, 5000, LEA_CONFIG.outputHeight || 900),
    jpegQuality: clampNumber(jpegQualityInput.value, 1, 100, LEA_CONFIG.jpegQuality || 90),
    backgroundColor: backgroundColorInput.value || LEA_CONFIG.backgroundColor || '#ffffff',
    minLongSide: clampNumber(minLongInput.value, 1, 5000, LEA_CONFIG.minLongSide || 800),
    minShortSide: clampNumber(minShortInput.value, 1, 5000, LEA_CONFIG.minShortSide || 500)
  };
}

function resetAdvancedConfig() {
  customPresetForced = false;
  outputWidthInput.value = LEA_CONFIG.outputWidth || 1200;
  outputHeightInput.value = LEA_CONFIG.outputHeight || 900;
  jpegQualityInput.value = LEA_CONFIG.jpegQuality || 90;
  backgroundColorInput.value = LEA_CONFIG.backgroundColor || '#ffffff';
  minLongInput.value = LEA_CONFIG.minLongSide || 800;
  minShortInput.value = LEA_CONFIG.minShortSide || 500;
  resetResultState();
  renderAll();
}

function advancedIsOfficial(config) {
  return config.outputWidth === (LEA_CONFIG.outputWidth || 1200)
    && config.outputHeight === (LEA_CONFIG.outputHeight || 900)
    && config.jpegQuality === (LEA_CONFIG.jpegQuality || 90)
    && config.backgroundColor.toLowerCase() === String(LEA_CONFIG.backgroundColor || '#ffffff').toLowerCase()
    && config.minLongSide === (LEA_CONFIG.minLongSide || 800)
    && config.minShortSide === (LEA_CONFIG.minShortSide || 500);
}


function configsAreEqual(a, b) {
  if (!a || !b) return false;
  return Number(a.outputWidth) === Number(b.outputWidth)
    && Number(a.outputHeight) === Number(b.outputHeight)
    && Number(a.jpegQuality) === Number(b.jpegQuality)
    && String(a.backgroundColor || '').toLowerCase() === String(b.backgroundColor || '').toLowerCase()
    && Number(a.minLongSide) === Number(b.minLongSide)
    && Number(a.minShortSide) === Number(b.minShortSide);
}

function loadSavedAdvancedConfig() {
  try {
    const raw = localStorage.getItem(ADVANCED_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function applyAdvancedConfig(config) {
  if (!config) return;
  outputWidthInput.value = clampNumber(config.outputWidth, 100, 5000, LEA_CONFIG.outputWidth || 1200);
  outputHeightInput.value = clampNumber(config.outputHeight, 100, 5000, LEA_CONFIG.outputHeight || 900);
  jpegQualityInput.value = clampNumber(config.jpegQuality, 1, 100, LEA_CONFIG.jpegQuality || 90);
  backgroundColorInput.value = config.backgroundColor || LEA_CONFIG.backgroundColor || '#ffffff';
  minLongInput.value = clampNumber(config.minLongSide, 1, 5000, LEA_CONFIG.minLongSide || 800);
  minShortInput.value = clampNumber(config.minShortSide, 1, 5000, LEA_CONFIG.minShortSide || 500);
}

function applySavedAdvancedConfig() {
  const saved = loadSavedAdvancedConfig();
  if (saved) applyAdvancedConfig(saved);
}

function saveAdvancedConfig() {
  try {
    localStorage.setItem(ADVANCED_CONFIG_KEY, JSON.stringify(getAdvancedConfig()));
    statusBox.className = 'status ok';
    statusBox.textContent = 'Configuración recordada en este navegador.';
    setState('ok', 'Config guardada', 'Se aplicará en próximas tandas.');
  } catch {
    statusBox.className = 'status warning';
    statusBox.textContent = 'No se pudo guardar la configuración en este navegador.';
  }
  renderAll();
}

function forgetAdvancedConfig() {
  try {
    localStorage.removeItem(ADVANCED_CONFIG_KEY);
    statusBox.className = 'status ok';
    statusBox.textContent = 'Configuración recordada borrada.';
    setState('ok', 'Config borrada', 'Queda la configuración actual en pantalla.');
  } catch {
    statusBox.className = 'status warning';
    statusBox.textContent = 'No se pudo borrar la configuración recordada.';
  }
  renderAll();
}

function updateAdvancedSummary() {
  const config = getAdvancedConfig();
  const label = `${config.outputWidth}x${config.outputHeight} · calidad ${config.jpegQuality} · revisión ${config.minLongSide}/${config.minShortSide}`;
  advancedSummary.textContent = advancedIsOfficial(config) ? `Oficial: ${label}` : `Personalizado: ${label}`;

  if (advancedSavedStatus) {
    const saved = loadSavedAdvancedConfig();
    if (!saved) {
      advancedSavedStatus.textContent = advancedIsOfficial(config) ? 'Config oficial.' : 'Config personalizada no guardada.';
    } else if (configsAreEqual(saved, config)) {
      advancedSavedStatus.textContent = 'Config recordada en este navegador.';
    } else {
      advancedSavedStatus.textContent = 'Hay una config recordada distinta.';
    }
  }
}

function revealAdvancedOptions(message) {
  if (!advancedDetails) return;
  advancedDetails.open = true;
  advancedDetails.classList.add('custom-active');
  if (message && statusBox) {
    statusBox.className = 'status ok';
    statusBox.textContent = message;
  }
  window.setTimeout(() => {
    advancedDetails.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 80);
  window.setTimeout(() => advancedDetails.classList.remove('custom-active'), 1600);
}

function updateCustomEditVisibility() {
  if (!openAdvancedButton) return;
  const show = presetSelect && presetSelect.value === 'custom';
  openAdvancedButton.classList.toggle('hidden', !show);
}

function resizeLabel() {
  const config = getAdvancedConfig();
  return `${config.outputWidth}x${config.outputHeight}`;
}

function applyPreset(value) {
  if (!value) return;
  if (value === 'custom') {
    customPresetForced = true;
    revealAdvancedOptions('Personalizado activo: editá ancho, alto, calidad y revisión en Opciones personalizadas.');
    resetResultState();
    renderAll();
    return;
  }
  customPresetForced = false;
  if (value === 'official') {
    currentMode = 'resize';
    modeSelect.value = currentMode;
    outputWidthInput.value = LEA_CONFIG.outputWidth || 1200;
    outputHeightInput.value = LEA_CONFIG.outputHeight || 900;
    jpegQualityInput.value = LEA_CONFIG.jpegQuality || 90;
    backgroundColorInput.value = LEA_CONFIG.backgroundColor || '#ffffff';
    minLongInput.value = LEA_CONFIG.minLongSide || 800;
    minShortInput.value = LEA_CONFIG.minShortSide || 500;
  } else if (value === 'square1000') {
    currentMode = 'resize';
    modeSelect.value = currentMode;
    outputWidthInput.value = 1000;
    outputHeightInput.value = 1000;
    jpegQualityInput.value = 90;
    backgroundColorInput.value = '#ffffff';
    minLongInput.value = 800;
    minShortInput.value = 500;
  } else if (value === 'resize1600') {
    currentMode = 'resize';
    modeSelect.value = currentMode;
    outputWidthInput.value = 1600;
    outputHeightInput.value = 1200;
    jpegQualityInput.value = 92;
    backgroundColorInput.value = '#ffffff';
    minLongInput.value = 1000;
    minShortInput.value = 700;
  } else if (value === 'renameOnly') {
    currentMode = 'rename';
    modeSelect.value = currentMode;
  }
  resetResultState();
  renderAll();
}

function syncPresetToConfig() {
  if (!presetSelect) return;
  if (customPresetForced) {
    presetSelect.value = 'custom';
    updateCustomEditVisibility();
    return;
  }
  const config = getAdvancedConfig();
  const official = advancedIsOfficial(config);
  if (currentMode === 'rename') {
    presetSelect.value = 'renameOnly';
  } else if (official && currentMode === 'resize') {
    presetSelect.value = 'official';
  } else if (currentMode === 'resize' && config.outputWidth === 1000 && config.outputHeight === 1000 && config.jpegQuality === 90 && config.backgroundColor.toLowerCase() === '#ffffff') {
    presetSelect.value = 'square1000';
  } else if (currentMode === 'resize' && config.outputWidth === 1600 && config.outputHeight === 1200) {
    presetSelect.value = 'resize1600';
  } else {
    presetSelect.value = 'custom';
  }
  updateCustomEditVisibility();
}

function sortOrderLabel() {
  if (currentSortOrder === 'folder') return 'por carpeta';
  if (currentSortOrder === 'size') return 'por peso';
  return 'por nombre';
}


function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit++;
  }
  return `${size.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function fileDisplayName(file) {
  return file.webkitRelativePath || file.name;
}

function fileKey(file) {
  return `${fileDisplayName(file)}-${file.size}-${file.lastModified}`;
}

function addFiles(files) {
  resetResultState();
  const existing = new Set(selectedFiles.map(fileKey));
  for (const file of files) {
    const key = fileKey(file);
    if (!existing.has(key)) {
      selectedFiles.push(file);
      existing.add(key);
    }
  }
  renderAll();
}

function hideDownloadBar() {
  downloadBar.classList.add('hidden');
  downloadBarTitle.textContent = 'ZIP listo';
  downloadBarText.textContent = 'Descargá al finalizar. El resultado es temporal.';
  downloadBarActions.innerHTML = '';
}

function resetResultState() {
  hideDownloadBar();
  resultBox.className = 'result-box muted';
  resultBox.textContent = 'Sin procesamiento todavía.';
}

function clearSelection() {
  selectedFiles = [];
  fileInput.value = '';
  folderInput.value = '';
  resetResultState();
  renderAll();
}

function removeFileAt(index) {
  if (index < 0 || index >= selectedFiles.length) return;
  selectedFiles.splice(index, 1);
  fileInput.value = '';
  folderInput.value = '';
  resetResultState();
  renderAll();
}

function removeWarningFiles() {
  const preview = expectedOutputs();
  const ignoredNames = new Set(preview.ignored.map(row => row.input));
  if (!ignoredNames.size) return;
  selectedFiles = selectedFiles.filter(file => !ignoredNames.has(fileDisplayName(file)));
  fileInput.value = '';
  folderInput.value = '';
  resetResultState();
  renderAll();
}

function isZipFile(file) {
  return file.name.toLowerCase().endsWith('.zip');
}

function pathParts(name) {
  return String(name || '').replaceAll('\\', '/').split('/').filter(Boolean);
}

function stripExtension(filename) {
  const index = filename.lastIndexOf('.');
  return index > 0 ? filename.slice(0, index) : filename;
}

function extension(filename) {
  const index = filename.lastIndexOf('.');
  if (index <= 0) return '.jpg';
  const ext = filename.slice(index).toLowerCase();
  return ext === '.jpeg' ? '.jpg' : ext;
}

function digitsFromFolderOrName(file) {
  if (isZipFile(file)) return { sku: null, source: 'zip' };

  const parts = pathParts(fileDisplayName(file));
  const parents = parts.slice(0, -1).reverse();

  for (const folder of parents) {
    const digits = folder.replace(/\D/g, '');
    if (digits.length > 0) return { sku: digits.padStart(6, '0'), source: 'carpeta' };
  }

  const last = parts.length ? parts[parts.length - 1] : file.name;
  const stem = stripExtension(last);
  const match = stem.match(/^(\d+)/);
  if (match) return { sku: match[1].padStart(6, '0'), source: 'archivo' };

  return { sku: null, source: 'sin-sku' };
}

function hasSkuForRename(file) {
  if (isZipFile(file)) return true;
  return Boolean(digitsFromFolderOrName(file).sku);
}

function sanitizeOutputBase(base) {
  let clean = String(base || '').trim();
  clean = clean.replace(/\s+/g, '');
  clean = clean.replaceAll('.', '');
  clean = clean.replace(/[^A-Za-z0-9ÁÉÍÓÚáéíóúÑñÜü_()\-]/g, '_');
  clean = clean.replace(/^[_\-\s]+|[_\-\s]+$/g, '');
  return clean || 'imagen';
}

function filenameStemFromDisplay(name) {
  const parts = pathParts(name);
  const last = parts.length ? parts[parts.length - 1] : name;
  return stripExtension(last);
}

function sortKeyForName(file) {
  const stem = filenameStemFromDisplay(fileDisplayName(file));
  const match = stem.match(/[-_](\d+)$/);
  const order = match ? Number(match[1]) : 0;
  return `${String(order).padStart(8, '0')}|${fileDisplayName(file).toLowerCase()}`;
}

function folderKey(file) {
  const parts = pathParts(fileDisplayName(file));
  return parts.slice(0, -1).join('/').toLowerCase();
}

function compareFiles(a, b) {
  if (currentSortOrder === 'folder') {
    return `${folderKey(a)}|${sortKeyForName(a)}`.localeCompare(`${folderKey(b)}|${sortKeyForName(b)}`);
  }
  if (currentSortOrder === 'size') {
    const sizeDiff = (a.size || 0) - (b.size || 0);
    return sizeDiff !== 0 ? sizeDiff : sortKeyForName(a).localeCompare(sortKeyForName(b));
  }
  return sortKeyForName(a).localeCompare(sortKeyForName(b));
}

function outputNameWithCollisionTracking(desired, used, duplicateAdjustments, input) {
  let output = desired;
  let counter = 2;
  const stem = stripExtension(desired);
  const desiredExt = extension(desired);
  while (used.has(output.toLowerCase())) {
    output = `${stem}-${counter}${desiredExt}`;
    counter++;
  }
  if (output !== desired) {
    duplicateAdjustments.push({ input, desired, output, reason: 'nombre final repetido ajustado' });
  }
  used.add(output.toLowerCase());
  return output;
}

function duplicateUploadWarnings(files) {
  const seen = new Map();
  const warnings = [];
  for (const file of files) {
    const name = fileDisplayName(file);
    const key = name.toLowerCase();
    if (seen.has(key)) {
      warnings.push({ input: name, reason: 'archivo repetido en la selección' });
    } else {
      seen.set(key, true);
    }
  }
  return warnings;
}

function expectedOutputs() {
  if (selectedFiles.length === 0) return { rows: [], ignored: [], zipCount: 0, duplicates: [], uploadDuplicates: [] };

  const rows = [];
  const ignored = [];
  const duplicates = [];
  const uploadDuplicates = duplicateUploadWarnings(selectedFiles);
  const zips = selectedFiles.filter(isZipFile);
  const normalFiles = selectedFiles.filter(file => !isZipFile(file)).slice().sort(compareFiles);

  if (currentMode === 'resize') {
    const used = new Set();
    for (const file of normalFiles) {
      const input = fileDisplayName(file);
      const base = sanitizeOutputBase(filenameStemFromDisplay(input));
      const desired = `${base}.jpg`;
      const output = outputNameWithCollisionTracking(desired, used, duplicates, input);
      rows.push({ input, output, note: resizeLabel() });
    }
    for (const zip of zips) {
      rows.push({ input: fileDisplayName(zip), output: 'Se valida dentro del servidor', note: 'zip' });
    }
    return { rows, ignored, zipCount: zips.length, duplicates, uploadDuplicates };
  }

  const grouped = new Map();
  for (const file of normalFiles) {
    const found = digitsFromFolderOrName(file);
    if (!found.sku) {
      ignored.push({ input: fileDisplayName(file), reason: 'sin SKU/carpeta' });
      continue;
    }
    if (!grouped.has(found.sku)) grouped.set(found.sku, []);
    grouped.get(found.sku).push(file);
  }

  const used = new Set();
  for (const sku of Array.from(grouped.keys()).sort()) {
    const files = grouped.get(sku).slice().sort(compareFiles);
    files.forEach((file, index) => {
      const input = fileDisplayName(file);
      const desiredExt = currentMode === 'rename_resize' ? '.jpg' : extension(input);
      const desired = `P${sku}-${index + 1}${desiredExt}`;
      const output = outputNameWithCollisionTracking(desired, used, duplicates, input);
      rows.push({ input, output, note: `${digitsFromFolderOrName(file).source} · ${sortOrderLabel()}` });
    });
  }

  for (const zip of zips) {
    rows.push({ input: fileDisplayName(zip), output: 'Se valida dentro del servidor', note: 'zip' });
  }

  return { rows, ignored, zipCount: zips.length, duplicates, uploadDuplicates };
}

function updateModeHelp() {
  const label = resizeLabel();
  if (currentMode === 'resize') {
    modeHelp.innerHTML = `<strong>Resize:</strong> JPG ${label}, centrado y fondo elegido. Oficial: Tienda Volar - Tienda Inglesa.`;
  } else if (currentMode === 'rename') {
    modeHelp.innerHTML = '<strong>Solo renombrar:</strong> genera P######-n sin tocar tamaño ni calidad.';
  } else {
    modeHelp.innerHTML = `<strong>Renombrar + Resize:</strong> genera P######-n y JPG ${label}.`;
  }
}

function setState(type, title, text) {
  stateCard.className = `state-card ${type || ''}`.trim();
  stateTitle.textContent = title;
  stateText.textContent = text;
}

function setStep(active) {
  stepUpload.classList.toggle('active', active === 'upload');
  stepProcess.classList.toggle('active', active === 'process');
  stepDownload.classList.toggle('active', active === 'download');
}

function selectionLimitIssues(totalBytes) {
  const issues = [];
  if (selectedFiles.length > LEA_CONFIG.maxFiles) {
    issues.push(`supera el máximo de ${LEA_CONFIG.maxFiles} archivos seleccionados`);
  }
  if (totalBytes > LEA_CONFIG.maxBytes) {
    issues.push(`supera el máximo de ${LEA_CONFIG.maxMb} MB por tanda`);
  }
  const maxSingleBytes = Number(LEA_CONFIG.maxSingleMb || 75) * 1024 * 1024;
  const maxZipBytes = Number(LEA_CONFIG.maxZipMb || LEA_CONFIG.maxMb || 512) * 1024 * 1024;
  const oversizeImages = selectedFiles.filter(file => !file.name.toLowerCase().endsWith('.zip') && file.size > maxSingleBytes).length;
  const oversizeZips = selectedFiles.filter(file => file.name.toLowerCase().endsWith('.zip') && file.size > maxZipBytes).length;
  if (oversizeImages > 0) {
    issues.push(`${oversizeImages} imagen(es) superan ${LEA_CONFIG.maxSingleMb || 75} MB individual`);
  }
  if (oversizeZips > 0) {
    issues.push(`${oversizeZips} ZIP(s) superan ${LEA_CONFIG.maxZipMb || LEA_CONFIG.maxMb || 512} MB individual`);
  }
  return issues;
}

function batchRiskInfo(totalBytes) {
  const practicalTotalMb = Number(LEA_CONFIG.practicalTotalWarningMb || 300);
  const practicalZipMb = Number(LEA_CONFIG.practicalZipWarningMb || practicalTotalMb || 300);
  const totalMb = totalBytes / (1024 * 1024);
  const averageMb = selectedFiles.length ? totalMb / selectedFiles.length : 0;
  const zipFiles = selectedFiles.filter(isZipFile);
  const heavyZips = zipFiles.filter(file => file.size > practicalZipMb * 1024 * 1024);

  let level = 'bajo';
  if (totalMb >= practicalTotalMb * 1.35 || selectedFiles.length >= 400) level = 'alto';
  else if (totalMb >= practicalTotalMb || heavyZips.length > 0 || selectedFiles.length >= 250) level = 'medio';

  return {
    level,
    totalMb,
    averageMb,
    fileCount: selectedFiles.length,
    zipCount: zipFiles.length,
    heavyZipCount: heavyZips.length,
    practicalTotalMb,
    practicalZipMb
  };
}

function riskLabel(info) {
  if (!info || info.fileCount === 0) return 'riesgo bajo';
  return `riesgo ${info.level} · ${info.totalMb.toFixed(0)} MB · ${info.fileCount} archivo(s) · promedio ${info.averageMb.toFixed(1)} MB`;
}

function selectionRiskWarnings(totalBytes) {
  const warnings = [];
  const info = batchRiskInfo(totalBytes);

  if (info.level === 'alto') {
    warnings.push(`Riesgo alto en Render Free: ${info.totalMb.toFixed(0)} MB / ${info.fileCount} archivo(s). Recomendado dividir en 2 o 3 partes.`);
  } else if (info.level === 'medio') {
    warnings.push(`Tanda pesada: ${info.totalMb.toFixed(0)} MB / ${info.fileCount} archivo(s). Puede demorar; si falla, dividila.`);
  }
  if (info.heavyZipCount > 0) {
    warnings.push(`${info.heavyZipCount} ZIP(s) superan ${info.practicalZipMb} MB recomendados para Render Free.`);
  }
  return warnings;
}

function renderPreflight(preview, limitIssues) {
  if (selectedFiles.length === 0) {
    preflightBox.className = 'preflight-box';
    preflightBox.innerHTML = '<strong>Validación</strong><span>Sin archivos todavía.</span>';
    return;
  }

  const expected = preview.rows.length;
  const total = selectedFiles.reduce((sum, file) => sum + file.size, 0);
  const messages = [];
  const riskWarnings = selectionRiskWarnings(total);
  if (limitIssues.length > 0) messages.push(...limitIssues.map(issue => `Bloqueado: ${issue}`));
  if (riskWarnings.length > 0) messages.push(...riskWarnings.map(issue => `Aviso: ${issue}`));
  if (preview.ignored.length > 0) messages.push(`${preview.ignored.length} sin SKU/carpeta.`);
  if ((preview.duplicates || []).length > 0) messages.push(`${preview.duplicates.length} nombre(s) final(es) ajustados por repetidos.`);
  if ((preview.uploadDuplicates || []).length > 0) messages.push(`${preview.uploadDuplicates.length} archivo(s) con nombre repetido.`);
  if (preview.zipCount > 0) messages.push(`${preview.zipCount} ZIP(s) se validan en servidor.`);

  const riskInfo = batchRiskInfo(total);
  const base = `<strong>${expected} listas para procesar</strong><span>${formatBytes(total)} · ${currentMode === 'rename' ? 'sin resize' : resizeLabel() + ' JPG'} · orden ${sortOrderLabel()} · ${riskLabel(riskInfo)}</span>`;

  if (messages.length === 0) {
    preflightBox.className = 'preflight-box ok';
    preflightBox.innerHTML = `${base}<span>Todo OK para procesar.</span>`;
    return;
  }

  const severity = limitIssues.length > 0 ? 'error' : 'warning';
  preflightBox.className = `preflight-box ${severity}`;
  preflightBox.innerHTML = `${base}${messages.map(m => `<span>${escapeHtml(m)}</span>`).join('')}`;
}

function renderAll() {
  updateAdvancedSummary();
  updateModeHelp();
  syncPresetToConfig();
  const total = selectedFiles.reduce((sum, f) => sum + f.size, 0);
  const preview = expectedOutputs();
  const limitIssues = selectionLimitIssues(total);
  const riskWarnings = selectionRiskWarnings(total);
  const warningCount = preview.ignored.length + limitIssues.length + riskWarnings.length + (preview.duplicates || []).length + (preview.uploadDuplicates || []).length;

  processButton.disabled = selectedFiles.length === 0 || limitIssues.length > 0;
  if (validateButton) validateButton.disabled = selectedFiles.length === 0;
  processButton.textContent = preview.rows.length > 0 ? `Procesar ${preview.rows.length} imagen(es)` : 'Procesar';
  clearButton.disabled = selectedFiles.length === 0;
  if (removeWarningsButton) removeWarningsButton.disabled = preview.ignored.length === 0;
  if (selectionHint) selectionHint.textContent = preview.ignored.length > 0 ? `${preview.ignored.length} archivo(s) con aviso.` : 'Podés sacar archivos puntuales con ×.';

  kpiSelected.textContent = selectedFiles.length;
  kpiExpected.textContent = preview.rows.length;
  kpiWarnings.textContent = warningCount;
  kpiSize.textContent = formatBytes(total);
  fileSummary.textContent = selectedFiles.length ? `${selectedFiles.length} archivo(s)` : 'Sin archivos';
  previewSummary.textContent = `${preview.rows.length} resultado(s)`;
  if (readyCard) {
    readyCard.innerHTML = selectedFiles.length === 0
      ? `Cargá archivos para ver el resumen. Límite: ${LEA_CONFIG.maxFiles} imágenes / ${LEA_CONFIG.maxMb} MB.`
      : `<strong>${preview.rows.length} listas</strong><span>${preview.ignored.length + riskWarnings.length} aviso(s) · ${(preview.duplicates || []).length} ajuste(s) · ${formatBytes(total)}</span><em>${currentMode === 'rename' ? 'Sin resize' : resizeLabel() + ' JPG'} · orden ${sortOrderLabel()} · ${riskLabel(batchRiskInfo(total))}</em>`;
  }

  if (selectedFiles.length === 0) {
    fileList.className = 'file-list empty';
    fileList.textContent = 'Sin archivos seleccionados.';
    previewList.className = 'preview-list empty';
    previewList.textContent = 'Todavía no hay preview.';
    renderThumbPreview(preview);
    statusBox.className = 'status';
    statusBox.textContent = 'Esperando archivos.';
    if (removeWarningsButton) removeWarningsButton.disabled = true;
    if (selectionHint) selectionHint.textContent = 'Podés sacar archivos puntuales con ×.';
    setState('', 'Esperando', 'Cargá imágenes.');
    renderPreflight(preview, limitIssues);
    setStep('upload');
    return;
  }

  renderFileList(preview);
  renderPreview(preview);
  renderThumbPreview(preview);
  renderPreflight(preview, limitIssues);

  if (limitIssues.length > 0) {
    statusBox.className = 'status error';
    statusBox.textContent = `No se puede procesar todavía: ${limitIssues.join(' y ')}.`;
    setState('error', 'Límite superado', limitIssues.join(' · '));
  } else if (preview.ignored.length > 0) {
    statusBox.className = 'status warning';
    statusBox.textContent = `${selectedFiles.length} archivo(s) · ${preview.ignored.length} aviso(s).`;
    setState('warning', 'Con avisos', `${preview.ignored.length} sin SKU/carpeta.`);
  } else {
    statusBox.className = 'status ok';
    statusBox.textContent = `${selectedFiles.length} archivo(s) listos · ${formatBytes(total)}`;
    setState('ok', 'Listo', 'Tanda pronta.');
  }
  setStep('upload');
}

function renderFileList(preview) {
  fileList.className = 'file-list';
  const invalidNames = new Set(preview.ignored.map(x => x.input));
  const rows = selectedFiles.slice(0, 80).map((file, index) => {
    const name = fileDisplayName(file);
    const renameWarning = currentMode !== 'resize' && invalidNames.has(name)
      ? '<em class="file-warning">sin SKU/carpeta</em>'
      : '';
    const zipTag = isZipFile(file) ? '<em class="file-warning">ZIP</em>' : '';
    return `<div class="file-row"><strong>${escapeHtml(name)} ${renameWarning} ${zipTag}</strong><span>${formatBytes(file.size)} <button class="file-remove" type="button" data-index="${index}" title="Quitar archivo">×</button></span></div>`;
  }).join('');
  const extra = selectedFiles.length > 80 ? `<div class="file-row"><strong>+ ${selectedFiles.length - 80} archivos más</strong><span></span></div>` : '';
  fileList.innerHTML = rows + extra;
}

function renderPreview(preview) {
  if (preview.rows.length === 0 && preview.ignored.length === 0) {
    previewList.className = 'preview-list empty';
    previewList.textContent = 'Todavía no hay preview.';
    renderThumbPreview(preview);
    return;
  }

  previewList.className = 'preview-list';
  const rows = preview.rows.slice(0, 40).map(row => {
    return `<div class="preview-row"><strong>${escapeHtml(row.input)} → ${escapeHtml(row.output)}</strong><span>${escapeHtml(row.note)}</span></div>`;
  }).join('');
  const ignored = preview.ignored.slice(0, 12).map(row => {
    return `<div class="preview-row"><strong>${escapeHtml(row.input)}</strong><span>${escapeHtml(row.reason)}</span></div>`;
  }).join('');
  const sections = [];
  if (rows) sections.push(rows);
  if (ignored) sections.push(`<div class="issue-group"><h5>Se ignorarían</h5>${ignored}</div>`);
  if (preview.duplicates && preview.duplicates.length) {
    const duplicateRows = preview.duplicates.slice(0, 12).map(row => `<div class="preview-row"><strong>${escapeHtml(row.desired)} → ${escapeHtml(row.output)}</strong><span>${escapeHtml(row.reason)}</span></div>`).join('');
    sections.push(`<div class="issue-group"><h5>Nombres ajustados</h5>${duplicateRows}</div>`);
  }
  if (preview.uploadDuplicates && preview.uploadDuplicates.length) {
    const uploadRows = preview.uploadDuplicates.slice(0, 8).map(row => `<div class="preview-row"><strong>${escapeHtml(row.input)}</strong><span>${escapeHtml(row.reason)}</span></div>`).join('');
    sections.push(`<div class="issue-group"><h5>Posibles duplicados</h5>${uploadRows}</div>`);
  }
  if (preview.rows.length > 40 || preview.ignored.length > 12) {
    sections.push(`<div class="preview-row"><strong>Hay más resultados en Reporte.xlsx.</strong><span>preview parcial</span></div>`);
  }
  if (preview.zipCount > 0) {
    sections.push(`<div class="preview-row"><strong>ZIP: se valida al procesar.</strong><span>servidor</span></div>`);
  }
  previewList.innerHTML = sections.join('');
}


function clearThumbUrls() {
  for (const url of thumbUrls) URL.revokeObjectURL(url);
  thumbUrls = [];
}

function renderThumbPreview(preview) {
  clearThumbUrls();
  if (!thumbPreview) return;
  const outputByInput = new Map((preview.rows || []).map(row => [row.input, row.output]));
  const ignoredByInput = new Map((preview.ignored || []).map(row => [row.input, row.reason]));
  const imageFiles = selectedFiles
    .filter(file => !isZipFile(file) && file.type && file.type.startsWith('image/'))
    .slice(0, 8);

  if (imageFiles.length === 0) {
    thumbPreview.className = 'thumb-grid empty';
    thumbPreview.textContent = selectedFiles.some(isZipFile) ? 'ZIP: preview al procesar.' : 'Sin miniaturas.';
    return;
  }

  thumbPreview.className = 'thumb-grid';
  thumbPreview.innerHTML = imageFiles.map(file => {
    const input = fileDisplayName(file);
    const url = URL.createObjectURL(file);
    thumbUrls.push(url);
    const ignoredReason = ignoredByInput.get(input);
    const output = outputByInput.get(input) || (ignoredReason ? 'Se ignoraría' : 'Salida estimada');
    const tag = ignoredReason ? ignoredReason : (currentMode === 'resize' ? resizeLabel() : 'OK');
    return `
      <div class="thumb-card">
        <div class="thumb-image"><img src="${url}" alt=""></div>
        <div class="thumb-info">
          <strong>${escapeHtml(input)}</strong>
          <span>${escapeHtml(output)}</span>
          <em class="${ignoredReason ? 'bad' : ''}">${escapeHtml(tag)}</em>
        </div>
      </div>
    `;
  }).join('');

  if (selectedFiles.length > imageFiles.length) {
    thumbPreview.innerHTML += `<div class="thumb-card more"><strong>+ ${selectedFiles.length - imageFiles.length}</strong><span>más</span></div>`;
  }
}

function renderResult(result, options = {}) {
  const processed = Number(result.processed || 0);
  const review = Number(result.review || 0);
  const ignored = Number(result.ignored || 0);
  const errors = Number(result.errors || 0);
  const downloads = result.downloads || {};
  const jobId = result.job_id || '';

  const hasIssues = review > 0 || ignored > 0 || errors > 0;
  lastSummaryText = buildSummaryText(result);
  const availabilityNote = result.availability_note || 'El resultado es temporal: descargalo al finalizar. Si Render reinicia, puede dejar de estar disponible.';
  const downloadButton = (kind, label, extraClass = '') => `
    <button class="download-link ${extraClass}" type="button" data-download-url="${escapeHtml(downloads[kind] || '#')}" data-download-kind="${escapeHtml(kind)}" data-job-id="${escapeHtml(jobId)}">${escapeHtml(label)}</button>
  `;
  const downloadHtml = `
    ${downloadButton('zip', 'Descargar ZIP', 'primary-link')}
    <button class="download-link copy-summary-button" type="button">Copiar resumen</button>
    ${downloadButton('reporte', 'Reporte.xlsx')}
    ${downloadButton('resumen', 'Resumen.txt')}
    ${downloadButton('baja', 'BajaResolucion.txt')}
  `;

  downloadBarActions.innerHTML = downloadHtml;
  const copyButton = downloadBarActions.querySelector('.copy-summary-button');
  if (copyButton) copyButton.addEventListener('click', copySummary);
  downloadBarActions.querySelectorAll('[data-download-url]').forEach(button => {
    button.addEventListener('click', () => startVerifiedDownload(
      button.dataset.downloadUrl,
      button.dataset.jobId,
      button.dataset.downloadKind,
      button.textContent
    ));
  });
  downloadBarTitle.textContent = options.recovered ? 'Último resultado disponible' : (hasIssues ? 'ZIP listo con avisos' : 'ZIP listo sin avisos');
  downloadBarText.textContent = `${processed} procesadas · ${review} revisar · ${ignored} ignoradas · ${errors} errores · descargá al finalizar`;
  downloadBar.classList.remove('hidden');

  let html = `
    <div class="result-summary-grid">
      <div class="result-metric ok"><span>✅</span><strong>${processed}</strong><small>Procesadas</small></div>
      <div class="result-metric warning"><span>⚠️</span><strong>${review}</strong><small>A revisar</small></div>
      <div class="result-metric muted"><span>⛔</span><strong>${ignored}</strong><small>Ignoradas</small></div>
      <div class="result-metric error"><span>❌</span><strong>${errors}</strong><small>Errores</small></div>
    </div>
    <div class="result-title">${hasIssues ? 'Resultado listo con avisos' : 'Resultado listo sin avisos'} · ${escapeHtml(result.mode_label || '')}</div><div class="result-config">${escapeHtml(result.config_label || '')} · ${escapeHtml(result.review_label || '')}</div>
    <pre class="copy-preview">${escapeHtml(lastSummaryText)}</pre>
  `;

  if (result.processed_preview && result.processed_preview.length) html += issueGroup('Procesadas / preview', result.processed_preview);
  if (result.review_preview && result.review_preview.length) html += issueGroup('A revisar', result.review_preview);
  if (result.ignored_preview && result.ignored_preview.length) html += issueGroup('Ignoradas', result.ignored_preview);
  if (result.errors_preview && result.errors_preview.length) html += issueGroup('Errores', result.errors_preview);

  html += `<div class="issue-group availability-group"><h5>Disponibilidad</h5><div class="issue-row"><strong>Disponible aprox. por ${Number(result.expires_minutes || 90)} min.</strong><span>temporal</span></div><div class="availability-note">${escapeHtml(availabilityNote)}</div></div>`;

  resultBox.className = 'result-box';
  resultBox.innerHTML = html;
  if (options.record !== false) saveLastResult(result);
  if (options.addToHistory !== false) addHistoryItem(result);
  if (options.scroll !== false && downloadBar && !downloadBar.classList.contains('hidden')) {
    downloadBar.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function issueGroup(title, content) {
  const lines = Array.isArray(content) ? content : String(content).split('\n').filter(Boolean);
  const rows = lines.map(line => `<div class="issue-row"><strong>${escapeHtml(line)}</strong><span></span></div>`).join('');
  return `<div class="issue-group"><h5>${escapeHtml(title)}</h5>${rows}</div>`;
}

function decodeHeaderPreview(value) {
  if (!value) return '';
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function validateOnly() {
  const preview = expectedOutputs();
  const total = selectedFiles.reduce((sum, file) => sum + file.size, 0);
  const limitIssues = selectionLimitIssues(total);
  const hasIssues = limitIssues.length || preview.ignored.length || (preview.duplicates || []).length || (preview.uploadDuplicates || []).length || preview.zipCount;
  hideDownloadBar();
  statusBox.className = hasIssues ? 'status warning' : 'status ok';
  statusBox.textContent = hasIssues ? 'Validación lista con avisos.' : 'Validación lista sin avisos.';
  setState(hasIssues ? 'warning' : 'ok', 'Validación lista', hasIssues ? 'Revisá avisos antes de procesar.' : 'Todo OK para procesar.');
  setStep('process');

  const rows = [
    `<div class="result-summary-grid preflight-result-grid">`,
    `<div class="result-metric ok"><span>✅</span><strong>${preview.rows.length}</strong><small>Listas</small></div>`,
    `<div class="result-metric warning"><span>⚠️</span><strong>${preview.ignored.length}</strong><small>Con aviso</small></div>`,
    `<div class="result-metric muted"><span>↔</span><strong>${(preview.duplicates || []).length}</strong><small>Ajustes</small></div>`,
    `<div class="result-metric error"><span>⛔</span><strong>${limitIssues.length}</strong><small>Bloqueos</small></div>`,
    `</div>`,
    `<div class="result-title">Validación previa · ${currentMode === 'rename' ? 'Sin resize' : resizeLabel() + ' JPG'}</div>`,
    `<div class="result-config">${formatBytes(total)} · ${riskLabel(batchRiskInfo(total))} · orden ${sortOrderLabel()} · preset ${presetSelect ? presetSelect.options[presetSelect.selectedIndex].text : 'personalizado'}</div>`
  ];
  const riskWarnings = selectionRiskWarnings(total);
  if (limitIssues.length) rows.push(issueGroup('Bloqueos', limitIssues));
  if (riskWarnings.length) rows.push(issueGroup('Riesgo de tanda pesada', riskWarnings));
  if (preview.ignored.length) rows.push(issueGroup('Se ignorarían', preview.ignored.map(x => `${x.input} | ${x.reason}`)));
  if ((preview.duplicates || []).length) rows.push(issueGroup('Nombres ajustados', preview.duplicates.map(x => `${x.desired} -> ${x.output}`)));
  if ((preview.uploadDuplicates || []).length) rows.push(issueGroup('Archivos repetidos', preview.uploadDuplicates.map(x => `${x.input} | ${x.reason}`)));
  if (preview.zipCount) rows.push(issueGroup('ZIP', [`${preview.zipCount} ZIP(s) se validan definitivamente al procesar.`]));
  resultBox.className = 'result-box';
  resultBox.innerHTML = rows.join('');
}

function openHelp() {
  helpModal.classList.remove('hidden');
}

function closeHelp() {
  helpModal.classList.add('hidden');
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

fileInput.addEventListener('change', event => addFiles(event.target.files));
folderInput.addEventListener('change', event => addFiles(event.target.files));
clearButton.addEventListener('click', clearSelection);
if (removeWarningsButton) removeWarningsButton.addEventListener('click', removeWarningFiles);
helpButton.addEventListener('click', openHelp);
fileList.addEventListener('click', event => {
  const button = event.target.closest('.file-remove');
  if (!button) return;
  removeFileAt(Number(button.dataset.index));
});
closeHelpButton.addEventListener('click', closeHelp);
helpModal.addEventListener('click', event => {
  if (event.target === helpModal) closeHelp();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !helpModal.classList.contains('hidden')) closeHelp();
});

[outputWidthInput, outputHeightInput, jpegQualityInput, backgroundColorInput, minLongInput, minShortInput].forEach(input => {
  input.addEventListener('input', () => {
    customPresetForced = !advancedIsOfficial(getAdvancedConfig());
    resetResultState();
    renderAll();
  });
});
resetAdvancedButton.addEventListener('click', resetAdvancedConfig);
if (saveConfigButton) saveConfigButton.addEventListener('click', saveAdvancedConfig);
if (forgetConfigButton) forgetConfigButton.addEventListener('click', forgetAdvancedConfig);
if (presetSelect) presetSelect.addEventListener('change', event => applyPreset(event.target.value));
if (openAdvancedButton) openAdvancedButton.addEventListener('click', () => revealAdvancedOptions('Editá los parámetros personalizados en esta sección.'));
if (sortOrderSelect) sortOrderSelect.addEventListener('change', event => {
  currentSortOrder = event.target.value || 'name';
  resetResultState();
  renderAll();
});
if (validateButton) validateButton.addEventListener('click', validateOnly);
if (clearHistoryButton) {
  clearHistoryButton.addEventListener('click', () => {
    processHistory = [];
    saveHistory();
    renderHistory();
  });
}

modeSelect.addEventListener('change', event => {
  currentMode = event.target.value;
  resetResultState();
  renderAll();
});

['dragenter', 'dragover'].forEach(eventName => {
  dropzone.addEventListener(eventName, event => {
    event.preventDefault();
    dropzone.classList.add('dragover');
  });
});

['dragleave', 'drop'].forEach(eventName => {
  dropzone.addEventListener(eventName, event => {
    event.preventDefault();
    dropzone.classList.remove('dragover');
  });
});

dropzone.addEventListener('drop', event => {
  addFiles(event.dataTransfer.files);
});


async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function pollJobStatus(statusUrl) {
  const started = Date.now();
  const maxWaitMs = 30 * 60 * 1000;
  while (Date.now() - started < maxWaitMs) {
    await sleep(1800);
    const response = await fetch(statusUrl, { cache: 'no-store' });
    const rawText = await response.text();
    let status = null;
    try {
      status = rawText ? JSON.parse(rawText) : null;
    } catch {
      status = null;
    }
    if (!response.ok || !status) {
      const baseMessage = (status && status.error) || rawText || 'No se pudo consultar el estado del proceso.';
      throw new Error(`${baseMessage} Si la tanda era grande, el servidor pudo reiniciarse por memoria. Probá dividir el ZIP en tandas más chicas o usar el servidor interno.`);
    }

    if (status.state === 'done') {
      return status;
    }
    if (status.state === 'error' || status.ok === false) {
      throw new Error(status.error || status.message || 'El procesamiento falló en el servidor.');
    }

    const current = Number(status.current || 0);
    const total = Number(status.total || 0);
    const stage = status.stage ? `${status.stage} · ` : '';
    const msg = stage + (status.message || 'Procesando en servidor...');
    const events = Array.isArray(status.recent_events) ? status.recent_events.slice(-3) : [];
    const eventText = events.length ? '\n' + events.map(e => `${e.at || ''} ${e.stage || ''}: ${e.message || ''}`.trim()).join('\n') : '';
    statusBox.className = 'status';
    statusBox.textContent = total ? `${msg} · ${current}/${total}` : msg;
    resultBox.className = 'result-box muted';
    resultBox.textContent = (total ? `Procesando en servidor... ${current}/${total}` : 'Procesando en servidor...') + eventText;
    setState('processing', 'Procesando', total ? `${current}/${total}` : msg);
  }
  throw new Error('El procesamiento demoró demasiado. Probá dividir la tanda en partes más chicas.');
}

processButton.addEventListener('click', async () => {
  if (selectedFiles.length === 0) return;

  const total = selectedFiles.reduce((sum, f) => sum + f.size, 0);
  const limitIssues = selectionLimitIssues(total);
  if (limitIssues.length > 0) {
    statusBox.className = 'status error';
    statusBox.textContent = `No se puede procesar: ${limitIssues.join(' y ')}.`;
    setState('error', 'Límite superado', limitIssues.join(' · '));
    return;
  }

  const riskWarningsBeforeProcess = selectionRiskWarnings(total);
  if (riskWarningsBeforeProcess.length > 0) {
    const proceedHeavy = window.confirm(`${riskWarningsBeforeProcess.join('\n')}\n\nEn Render Free puede fallar por memoria o conexión. Recomendado: dividir en partes más chicas. ¿Querés procesar igual?`);
    if (!proceedHeavy) {
      statusBox.className = 'status warning';
      statusBox.textContent = 'Proceso cancelado para dividir la tanda.';
      setState('warning', 'Cancelado', 'Dividí el ZIP en partes más chicas.');
      return;
    }
  }

  const previewBeforeProcess = expectedOutputs();
  if (previewBeforeProcess.ignored.length > 0) {
    const proceed = window.confirm(`Hay ${previewBeforeProcess.ignored.length} archivo(s) que podrían ignorarse por no tener SKU/carpeta válida. ¿Querés procesar igual?`);
    if (!proceed) {
      statusBox.className = 'status warning';
      statusBox.textContent = 'Proceso cancelado para revisar los avisos previos.';
      setState('warning', 'Cancelado', 'Revisá la validación previa antes de procesar.');
      return;
    }
  }

  const data = new FormData();
  for (const file of selectedFiles) {
    data.append('files', file, fileDisplayName(file));
  }
  data.append('mode', currentMode);
  const advanced = getAdvancedConfig();
  data.append('output_width', advanced.outputWidth);
  data.append('output_height', advanced.outputHeight);
  data.append('min_long_side', advanced.minLongSide);
  data.append('min_short_side', advanced.minShortSide);
  data.append('jpeg_quality', advanced.jpegQuality);
  data.append('background_color', advanced.backgroundColor);
  data.append('sort_order', currentSortOrder);

  hideDownloadBar();
  processButton.disabled = true;
  clearButton.disabled = true;
  resultBox.className = 'result-box muted';
  resultBox.textContent = 'Procesando tanda...';
  statusBox.className = 'status';
  statusBox.textContent = 'Procesando...';
  setState('processing', 'Procesando', 'Preparando ZIP y reportes.');
  setStep('process');

  try {
    const response = await fetch('/process', { method: 'POST', body: data });
    const rawText = await response.text();
    let result = null;
    try {
      result = rawText ? JSON.parse(rawText) : null;
    } catch {
      result = null;
    }
    if (!response.ok || !result || result.ok === false) {
      const serverMessage = result && result.error ? result.error : rawText;
      if (serverMessage && serverMessage.trim()) {
        throw new Error(serverMessage.trim().slice(0, 600));
      }
      throw new Error('No se pudo recibir la tanda. Si pesa mucho, probá subirla como ZIP o dividirla en partes más chicas.');
    }

    if (result.queued && result.status_url) {
      statusBox.className = 'status';
      statusBox.textContent = result.message || 'Tanda recibida. Procesando en segundo plano...';
      resultBox.className = 'result-box muted';
      resultBox.textContent = `Procesando en servidor... 0/${Number(result.total || 0)}`;
      setState('processing', 'Procesando', 'No cierres esta pestaña hasta ver la descarga.');
      result = await pollJobStatus(result.status_url);
    }

    renderResult(result);

    const issues = [];
    if (result.review > 0) issues.push(`${result.review} a revisar`);
    if (result.ignored > 0) issues.push(`${result.ignored} ignorada(s)`);
    if (result.errors > 0) issues.push(`${result.errors} error(es)`);

    if (issues.length > 0) {
      statusBox.className = result.errors > 0 ? 'status error' : 'status warning';
      statusBox.textContent = `Listo: ${result.processed} procesadas, ${issues.join(', ')}.`;
      setState(result.errors > 0 ? 'error' : 'warning', 'Listo con avisos', issues.join(', '));
    } else {
      statusBox.className = 'status ok';
      statusBox.textContent = `Resultados listos correctamente: ${result.processed} procesada(s), sin ignoradas ni errores.`;
      setState('ok', 'ZIP listo', 'Descarga disponible.');
    }
    setStep('download');
  } catch (error) {
    statusBox.className = 'status error';
    statusBox.textContent = error.message;
    resultBox.className = 'result-box muted';
    const totalMb = total / (1024 * 1024);
    const practicalMb = Number(LEA_CONFIG.practicalTotalWarningMb || 300);
    const extra = totalMb > practicalMb ? ` La tanda pesa ${totalMb.toFixed(0)} MB y supera el recomendado de ${practicalMb} MB para Render Free. Dividila en 2 o 3 partes o probá en servidor interno.` : (totalMb > 150 ? ' Para tandas grandes en Render Free, dividí el ZIP en 2 o 3 partes o probá en servidor interno.' : '');
    resultBox.innerHTML = `<div>No se pudo procesar la tanda.${escapeHtml(extra)}</div><button class="ghost retry-button" type="button">Reintentar última tanda</button>`;
    const retryButton = resultBox.querySelector('.retry-button');
    if (retryButton) retryButton.addEventListener('click', () => processButton.click());
    setState('error', 'Error', error.message);
    setStep('process');
  } finally {
    const totalNow = selectedFiles.reduce((sum, f) => sum + f.size, 0);
    processButton.disabled = selectedFiles.length === 0 || selectionLimitIssues(totalNow).length > 0;
    clearButton.disabled = selectedFiles.length === 0;
  }
});

window.addEventListener('beforeunload', clearThumbUrls);
applySavedAdvancedConfig();
renderHistory();
renderAll();
restoreLastResultIfAvailable();

// v1.8.7 - visual preferences: light/dark theme and comfortable/compact density.
const THEME_KEY = 'leaToolsThemePreference';
const DENSITY_KEY = 'leaToolsDensityPreference';
const themeSelect = document.getElementById('themeSelect');
const densitySelect = document.getElementById('densitySelect');

function applyThemePreference(theme) {
  const safeTheme = theme === 'light' ? 'light' : 'dark';
  document.body.classList.toggle('light-theme', safeTheme === 'light');
  document.body.classList.toggle('dark-theme', safeTheme !== 'light');
  if (themeSelect) themeSelect.value = safeTheme;
  try { localStorage.setItem(THEME_KEY, safeTheme); } catch { /* optional */ }
}

function applyDensityPreference(density) {
  const safeDensity = density === 'compact' ? 'compact' : 'comfort';
  document.body.classList.toggle('compact-view', safeDensity === 'compact');
  document.body.classList.toggle('comfort-view', safeDensity !== 'compact');
  if (densitySelect) densitySelect.value = safeDensity;
  try { localStorage.setItem(DENSITY_KEY, safeDensity); } catch { /* optional */ }
}

function initVisualPreferences() {
  let savedTheme = 'dark';
  let savedDensity = 'comfort';
  try {
    savedTheme = localStorage.getItem(THEME_KEY) || 'dark';
    savedDensity = localStorage.getItem(DENSITY_KEY) || 'comfort';
  } catch {
    savedTheme = 'dark';
    savedDensity = 'comfort';
  }
  applyThemePreference(savedTheme);
  applyDensityPreference(savedDensity);
  if (themeSelect) themeSelect.addEventListener('change', () => applyThemePreference(themeSelect.value));
  if (densitySelect) densitySelect.addEventListener('change', () => applyDensityPreference(densitySelect.value));
}

initVisualPreferences();
