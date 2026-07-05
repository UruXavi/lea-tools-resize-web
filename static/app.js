const fileInput = document.getElementById('fileInput');
const folderInput = document.getElementById('folderInput');
const fileList = document.getElementById('fileList');
const processButton = document.getElementById('processButton');
const clearButton = document.getElementById('clearButton');
const statusBox = document.getElementById('status');
const dropzone = document.getElementById('dropzone');
const modeGrid = document.getElementById('modeGrid');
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

let selectedFiles = [];
let currentMode = 'resize';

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

function clearSelection() {
  selectedFiles = [];
  fileInput.value = '';
  folderInput.value = '';
  resultBox.className = 'result-box muted';
  resultBox.textContent = 'Sin procesamiento todavía.';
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
      rows.push({ input, output, note: 'resize' });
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
  if (currentMode === 'resize') {
    modeHelp.textContent = 'No cambia nombres por SKU. Convierte a JPG 1200x900 con fondo blanco.';
  } else if (currentMode === 'rename') {
    modeHelp.textContent = 'Solo copia y renombra. Usa SKU del nombre de archivo o de la carpeta. No redimensiona ni convierte.';
  } else {
    modeHelp.textContent = 'Renombra como P######-n y además convierte a JPG 1200x900 con fondo blanco.';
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

function renderAll() {
  updateModeHelp();
  processButton.disabled = selectedFiles.length === 0;
  clearButton.disabled = selectedFiles.length === 0;

  const total = selectedFiles.reduce((sum, f) => sum + f.size, 0);
  const preview = expectedOutputs();
  const warningCount = preview.ignored.length;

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
    statusBox.className = 'status';
    statusBox.textContent = 'Esperando archivos.';
    setState('', 'Esperando', 'Cargá imágenes para comenzar.');
    setStep('upload');
    return;
  }

  renderFileList(preview);
  renderPreview(preview);

  if (warningCount > 0) {
    statusBox.className = 'status warning';
    statusBox.textContent = `${selectedFiles.length} archivo(s) listos · ${warningCount} podrían ignorarse por no tener SKU/carpeta.`;
    setState('warning', 'Con avisos', `${warningCount} archivo(s) podrían ignorarse.`);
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

function renderResult({ processed, review, ignored, errors, ignoredPreview, errorsPreview, reviewPreview }) {
  const issues = [];
  if (review > 0) issues.push(`${review} a revisar`);
  if (ignored > 0) issues.push(`${ignored} ignorada(s)`);
  if (errors > 0) issues.push(`${errors} error(es)`);

  let html = `<div class="result-title">ZIP generado: ${processed} procesada(s)${issues.length ? ` · ${issues.join(', ')}` : ' · sin avisos'}</div>`;

  if (reviewPreview) html += issueGroup('A revisar', reviewPreview);
  if (ignoredPreview) html += issueGroup('Ignoradas', ignoredPreview);
  if (errorsPreview) html += issueGroup('Errores', errorsPreview);

  html += `<div class="issue-group"><h5>Reportes</h5><div class="issue-row"><strong>Detalle completo dentro del ZIP</strong><span>Reportes/Resumen.txt</span></div></div>`;

  resultBox.className = issues.length ? 'result-box' : 'result-box';
  resultBox.innerHTML = html;
}

function issueGroup(title, text) {
  const lines = String(text).split('\n').filter(Boolean);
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

modeGrid.addEventListener('click', event => {
  const button = event.target.closest('.mode-card');
  if (!button) return;
  currentMode = button.dataset.mode;
  document.querySelectorAll('.mode-card').forEach(card => card.classList.toggle('active', card === button));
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

  const data = new FormData();
  for (const file of selectedFiles) {
    data.append('files', file, fileDisplayName(file));
  }
  data.append('mode', currentMode);

  processButton.disabled = true;
  clearButton.disabled = true;
  statusBox.className = 'status';
  statusBox.textContent = 'Procesando... Esto puede demorar si la tanda es grande.';
  setState('processing', 'Procesando', 'El servidor está preparando el ZIP.');
  setStep('process');

  try {
    const response = await fetch('/process', { method: 'POST', body: data });
    if (!response.ok) {
      const err = await response.json().catch(() => ({ error: 'Error desconocido.' }));
      throw new Error(err.error || 'No se pudo procesar la tanda.');
    }

    const processed = Number(response.headers.get('X-Lea-Processed') || 0);
    const review = Number(response.headers.get('X-Lea-Review') || 0);
    const ignored = Number(response.headers.get('X-Lea-Ignored') || 0);
    const errors = Number(response.headers.get('X-Lea-Errors') || 0);
    const ignoredPreview = decodeHeaderPreview(response.headers.get('X-Lea-Ignored-Preview'));
    const errorsPreview = decodeHeaderPreview(response.headers.get('X-Lea-Errors-Preview'));
    const reviewPreview = decodeHeaderPreview(response.headers.get('X-Lea-Review-Preview'));

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Lea Tools Resultado.zip';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    const issues = [];
    if (review > 0) issues.push(`${review} a revisar`);
    if (ignored > 0) issues.push(`${ignored} ignorada(s)`);
    if (errors > 0) issues.push(`${errors} error(es)`);

    renderResult({ processed, review, ignored, errors, ignoredPreview, errorsPreview, reviewPreview });

    if (issues.length > 0) {
      statusBox.className = errors > 0 ? 'status error' : 'status warning';
      statusBox.textContent = `ZIP generado: ${processed} procesada(s), ${issues.join(', ')}. El detalle visible queda abajo y completo en Reportes/Resumen.txt.`;
      setState(errors > 0 ? 'error' : 'warning', 'ZIP generado con avisos', issues.join(', '));
    } else {
      statusBox.className = 'status ok';
      statusBox.textContent = `ZIP generado correctamente: ${processed} procesada(s), sin ignoradas ni errores.`;
      setState('ok', 'ZIP listo', 'Procesamiento finalizado correctamente.');
    }
    setStep('download');
  } catch (error) {
    statusBox.className = 'status error';
    statusBox.textContent = error.message;
    setState('error', 'Error', error.message);
    setStep('process');
  } finally {
    processButton.disabled = selectedFiles.length === 0;
    clearButton.disabled = selectedFiles.length === 0;
  }
});

renderAll();
