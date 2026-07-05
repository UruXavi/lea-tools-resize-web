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

let selectedFiles = [];
let currentMode = 'resize';
let thumbUrls = [];
const LEA_CONFIG = window.LEA_CONFIG || { maxFiles: 500, maxBytes: 512 * 1024 * 1024, maxMb: 512, outputWidth: 1200, outputHeight: 900, minLongSide: 800, minShortSide: 500, jpegQuality: 90, backgroundColor: '#ffffff' };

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

function updateAdvancedSummary() {
  const config = getAdvancedConfig();
  const label = `${config.outputWidth}x${config.outputHeight} · calidad ${config.jpegQuality} · revisión ${config.minLongSide}/${config.minShortSide}`;
  advancedSummary.textContent = advancedIsOfficial(config) ? `Oficial: ${label}` : `Personalizado: ${label}`;
}

function resizeLabel() {
  const config = getAdvancedConfig();
  return `${config.outputWidth}x${config.outputHeight}`;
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

function addFiles(files) {
  resetResultState();
  const existing = new Set(selectedFiles.map(f => `${fileDisplayName(f)}-${f.size}-${f.lastModified}`));
  for (const file of files) {
    const key = `${fileDisplayName(file)}-${file.size}-${file.lastModified}`;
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
  downloadBarText.textContent = 'Descargá el ZIP, el Excel o los reportes TXT.';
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

function expectedOutputs() {
  if (selectedFiles.length === 0) return { rows: [], ignored: [], zipCount: 0 };

  const rows = [];
  const ignored = [];
  const zips = selectedFiles.filter(isZipFile);
  const normalFiles = selectedFiles.filter(file => !isZipFile(file));

  if (currentMode === 'resize') {
    const used = new Set();
    for (const file of normalFiles) {
      const input = fileDisplayName(file);
      const base = sanitizeOutputBase(filenameStemFromDisplay(input));
      let output = `${base}.jpg`;
      let counter = 2;
      while (used.has(output.toLowerCase())) {
        output = `${base}-${counter}.jpg`;
        counter++;
      }
      used.add(output.toLowerCase());
      rows.push({ input, output, note: resizeLabel() });
    }
    for (const zip of zips) {
      rows.push({ input: fileDisplayName(zip), output: 'Se valida dentro del servidor', note: 'zip' });
    }
    return { rows, ignored, zipCount: zips.length };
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
    const files = grouped.get(sku).sort((a, b) => sortKeyForName(a).localeCompare(sortKeyForName(b)));
    files.forEach((file, index) => {
      const input = fileDisplayName(file);
      const desiredExt = currentMode === 'rename_resize' ? '.jpg' : extension(input);
      let output = `P${sku}-${index + 1}${desiredExt}`;
      let counter = 2;
      const stem = stripExtension(output);
      while (used.has(output.toLowerCase())) {
        output = `${stem}-${counter}${desiredExt}`;
        counter++;
      }
      used.add(output.toLowerCase());
      rows.push({ input, output, note: digitsFromFolderOrName(file).source });
    });
  }

  for (const zip of zips) {
    rows.push({ input: fileDisplayName(zip), output: 'Se valida dentro del servidor', note: 'zip' });
  }

  return { rows, ignored, zipCount: zips.length };
}

function updateModeHelp() {
  const label = resizeLabel();
  if (currentMode === 'resize') {
    modeHelp.innerHTML = `<strong>Resize:</strong> mantiene el nombre base del archivo, convierte a JPG ${label}, centra en fondo elegido y marca baja resolución cuando corresponde.`;
  } else if (currentMode === 'rename') {
    modeHelp.innerHTML = '<strong>Solo renombrar:</strong> no cambia tamaño, formato ni calidad. Usa SKU del nombre de archivo o de la carpeta y genera P######-n.';
  } else {
    modeHelp.innerHTML = `<strong>Renombrar + Resize:</strong> usa SKU de carpeta/archivo, genera P######-n y además convierte a JPG ${label} con fondo elegido.`;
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
  return issues;
}

function renderPreflight(preview, limitIssues) {
  if (selectedFiles.length === 0) {
    preflightBox.className = 'preflight-box';
    preflightBox.innerHTML = '<strong>Validación previa</strong><span>Elegí archivos para ver avisos antes de procesar.</span>';
    return;
  }

  const messages = [];
  if (limitIssues.length > 0) {
    messages.push(...limitIssues.map(issue => `Bloqueado: ${issue}`));
  }
  if (preview.ignored.length > 0) {
    messages.push(`${preview.ignored.length} archivo(s) se ignorarían porque no tienen SKU/carpeta válida.`);
  }
  if (preview.zipCount > 0) {
    messages.push(`${preview.zipCount} ZIP(s) se validan completo en servidor al procesar.`);
  }

  if (messages.length === 0) {
    preflightBox.className = 'preflight-box ok';
    preflightBox.innerHTML = '<strong>Validación previa OK</strong><span>No se detectan avisos en la selección actual.</span>';
    return;
  }

  const severity = limitIssues.length > 0 ? 'error' : 'warning';
  preflightBox.className = `preflight-box ${severity}`;
  preflightBox.innerHTML = `<strong>Validación previa con avisos</strong>${messages.map(m => `<span>${escapeHtml(m)}</span>`).join('')}`;
}

function renderAll() {
  updateAdvancedSummary();
  updateModeHelp();
  const total = selectedFiles.reduce((sum, f) => sum + f.size, 0);
  const preview = expectedOutputs();
  const limitIssues = selectionLimitIssues(total);
  const warningCount = preview.ignored.length + limitIssues.length;

  processButton.disabled = selectedFiles.length === 0 || limitIssues.length > 0;
  clearButton.disabled = selectedFiles.length === 0;

  kpiSelected.textContent = selectedFiles.length;
  kpiExpected.textContent = preview.rows.length;
  kpiWarnings.textContent = warningCount;
  kpiSize.textContent = formatBytes(total);
  fileSummary.textContent = selectedFiles.length ? `${selectedFiles.length} archivo(s)` : 'Sin archivos';
  previewSummary.textContent = `${preview.rows.length} resultado(s)`;

  if (selectedFiles.length === 0) {
    fileList.className = 'file-list empty';
    fileList.textContent = 'Sin archivos seleccionados.';
    previewList.className = 'preview-list empty';
    previewList.textContent = 'Todavía no hay preview.';
    renderThumbPreview(preview);
    statusBox.className = 'status';
    statusBox.textContent = 'Esperando archivos.';
    setState('', 'Esperando', 'Cargá imágenes para comenzar.');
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
    statusBox.textContent = `${selectedFiles.length} archivo(s) listos · ${preview.ignored.length} podrían ignorarse por no tener SKU/carpeta.`;
    setState('warning', 'Con avisos', `${preview.ignored.length} archivo(s) podrían ignorarse.`);
  } else {
    statusBox.className = 'status ok';
    statusBox.textContent = `${selectedFiles.length} archivo(s) listos · ${formatBytes(total)}`;
    setState('ok', 'Listo', 'La tanda está pronta para procesar.');
  }
  setStep('upload');
}

function renderFileList(preview) {
  fileList.className = 'file-list';
  const invalidNames = new Set(preview.ignored.map(x => x.input));
  const rows = selectedFiles.slice(0, 140).map(file => {
    const name = fileDisplayName(file);
    const renameWarning = currentMode !== 'resize' && invalidNames.has(name)
      ? '<em class="file-warning">sin SKU/carpeta</em>'
      : '';
    const zipTag = isZipFile(file) ? '<em class="file-warning">ZIP</em>' : '';
    return `<div class="file-row"><strong>${escapeHtml(name)} ${renameWarning} ${zipTag}</strong><span>${formatBytes(file.size)}</span></div>`;
  }).join('');
  const extra = selectedFiles.length > 140 ? `<div class="file-row"><strong>+ ${selectedFiles.length - 140} archivos más</strong><span></span></div>` : '';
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
  const rows = preview.rows.slice(0, 120).map(row => {
    return `<div class="preview-row"><strong>${escapeHtml(row.input)} → ${escapeHtml(row.output)}</strong><span>${escapeHtml(row.note)}</span></div>`;
  }).join('');
  const ignored = preview.ignored.slice(0, 30).map(row => {
    return `<div class="preview-row"><strong>${escapeHtml(row.input)}</strong><span>${escapeHtml(row.reason)}</span></div>`;
  }).join('');
  const sections = [];
  if (rows) sections.push(rows);
  if (ignored) sections.push(`<div class="issue-group"><h5>Se ignorarían</h5>${ignored}</div>`);
  if (preview.rows.length > 120 || preview.ignored.length > 30) {
    sections.push(`<div class="preview-row"><strong>Hay más resultados en la tanda completa.</strong><span>preview parcial</span></div>`);
  }
  if (preview.zipCount > 0) {
    sections.push(`<div class="preview-row"><strong>Nota: el contenido de ZIP se valida completo al procesar.</strong><span>servidor</span></div>`);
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
    .slice(0, 12);

  if (imageFiles.length === 0) {
    thumbPreview.className = 'thumb-grid empty';
    thumbPreview.textContent = selectedFiles.some(isZipFile) ? 'Los ZIP se previsualizan al procesar en servidor.' : 'Todavía no hay miniaturas.';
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
    thumbPreview.innerHTML += `<div class="thumb-card more"><strong>+ ${selectedFiles.length - imageFiles.length}</strong><span>archivo(s) más en la tanda</span></div>`;
  }
}

function renderResult(result) {
  const processed = Number(result.processed || 0);
  const review = Number(result.review || 0);
  const ignored = Number(result.ignored || 0);
  const errors = Number(result.errors || 0);
  const downloads = result.downloads || {};

  const hasIssues = review > 0 || ignored > 0 || errors > 0;
  const downloadHtml = `
    <a class="download-link primary-link" href="${downloads.zip || '#'}" download>Descargar ZIP</a>
    <a class="download-link" href="${downloads.reporte || '#'}" download>Reporte.xlsx</a>
    <a class="download-link" href="${downloads.resumen || '#'}" download>Resumen.txt</a>
    <a class="download-link" href="${downloads.baja || '#'}" download>BajaResolucion.txt</a>
  `;

  downloadBarActions.innerHTML = downloadHtml;
  downloadBarTitle.textContent = hasIssues ? 'ZIP listo con avisos' : 'ZIP listo sin avisos';
  downloadBarText.textContent = `${processed} procesada(s) · ${review} a revisar · ${ignored} ignorada(s) · ${errors} error(es)`;
  downloadBar.classList.remove('hidden');

  let html = `
    <div class="result-summary-grid">
      <div class="result-metric ok"><span>✅</span><strong>${processed}</strong><small>Procesadas</small></div>
      <div class="result-metric warning"><span>⚠️</span><strong>${review}</strong><small>A revisar</small></div>
      <div class="result-metric muted"><span>⛔</span><strong>${ignored}</strong><small>Ignoradas</small></div>
      <div class="result-metric error"><span>❌</span><strong>${errors}</strong><small>Errores</small></div>
    </div>
    <div class="result-title">${hasIssues ? 'Resultado listo con avisos' : 'Resultado listo sin avisos'} · ${escapeHtml(result.mode_label || '')}</div><div class="result-config">${escapeHtml(result.config_label || '')} · ${escapeHtml(result.review_label || '')}</div>
  `;

  if (result.processed_preview && result.processed_preview.length) html += issueGroup('Procesadas / preview', result.processed_preview);
  if (result.review_preview && result.review_preview.length) html += issueGroup('A revisar', result.review_preview);
  if (result.ignored_preview && result.ignored_preview.length) html += issueGroup('Ignoradas', result.ignored_preview);
  if (result.errors_preview && result.errors_preview.length) html += issueGroup('Errores', result.errors_preview);

  html += `<div class="issue-group"><h5>Disponibilidad</h5><div class="issue-row"><strong>Los archivos quedan disponibles temporalmente.</strong><span>${Number(result.expires_minutes || 90)} min</span></div></div>`;

  resultBox.className = 'result-box';
  resultBox.innerHTML = html;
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
helpButton.addEventListener('click', openHelp);
closeHelpButton.addEventListener('click', closeHelp);
helpModal.addEventListener('click', event => {
  if (event.target === helpModal) closeHelp();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !helpModal.classList.contains('hidden')) closeHelp();
});

[outputWidthInput, outputHeightInput, jpegQualityInput, backgroundColorInput, minLongInput, minShortInput].forEach(input => {
  input.addEventListener('input', () => {
    resetResultState();
    renderAll();
  });
});
resetAdvancedButton.addEventListener('click', resetAdvancedConfig);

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

  hideDownloadBar();
  processButton.disabled = true;
  clearButton.disabled = true;
  resultBox.className = 'result-box muted';
  resultBox.textContent = 'Procesando tanda...';
  statusBox.className = 'status';
  statusBox.textContent = 'Procesando... Esto puede demorar si la tanda es grande.';
  setState('processing', 'Procesando', 'El servidor está preparando resultados y reportes.');
  setStep('process');

  try {
    const response = await fetch('/process', { method: 'POST', body: data });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result || result.ok === false) {
      throw new Error((result && result.error) || 'No se pudo procesar la tanda.');
    }

    renderResult(result);

    const issues = [];
    if (result.review > 0) issues.push(`${result.review} a revisar`);
    if (result.ignored > 0) issues.push(`${result.ignored} ignorada(s)`);
    if (result.errors > 0) issues.push(`${result.errors} error(es)`);

    if (issues.length > 0) {
      statusBox.className = result.errors > 0 ? 'status error' : 'status warning';
      statusBox.textContent = `Resultados listos: ${result.processed} procesada(s), ${issues.join(', ')}.`;
      setState(result.errors > 0 ? 'error' : 'warning', 'Listo con avisos', issues.join(', '));
    } else {
      statusBox.className = 'status ok';
      statusBox.textContent = `Resultados listos correctamente: ${result.processed} procesada(s), sin ignoradas ni errores.`;
      setState('ok', 'ZIP listo', 'Descargá el ZIP, el Excel o los reportes TXT.');
    }
    setStep('download');
  } catch (error) {
    statusBox.className = 'status error';
    statusBox.textContent = error.message;
    resultBox.className = 'result-box muted';
    resultBox.textContent = 'No se pudo procesar la tanda.';
    setState('error', 'Error', error.message);
    setStep('process');
  } finally {
    const totalNow = selectedFiles.reduce((sum, f) => sum + f.size, 0);
    processButton.disabled = selectedFiles.length === 0 || selectionLimitIssues(totalNow).length > 0;
    clearButton.disabled = selectedFiles.length === 0;
  }
});

window.addEventListener('beforeunload', clearThumbUrls);
renderAll();
