const fileInput = document.getElementById('fileInput');
const folderInput = document.getElementById('folderInput');
const fileList = document.getElementById('fileList');
const processButton = document.getElementById('processButton');
const statusBox = document.getElementById('status');
const dropzone = document.getElementById('dropzone');
const modeSelect = document.getElementById('mode');
const modeHelp = document.getElementById('modeHelp');

let selectedFiles = [];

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

function addFiles(files) {
  const existing = new Set(selectedFiles.map(f => `${fileDisplayName(f)}-${f.size}-${f.lastModified}`));
  for (const file of files) {
    const key = `${fileDisplayName(file)}-${file.size}-${file.lastModified}`;
    if (!existing.has(key)) {
      selectedFiles.push(file);
      existing.add(key);
    }
  }
  renderFileList();
}

function fileDisplayName(file) {
  return file.webkitRelativePath || file.name;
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

function hasSkuForRename(file) {
  // ZIP content is unknown from the browser; the backend will validate it.
  if (isZipFile(file)) return true;

  const parts = pathParts(fileDisplayName(file));
  const parents = parts.slice(0, -1).reverse();

  // Same idea as desktop "Renombrar Subcarpetas": use digits from folder name.
  for (const folder of parents) {
    if (folder.replace(/\D/g, '').length > 0) return true;
  }

  // Same idea as desktop "Renombrar Archivos": file starts with digits.
  const last = parts.length ? parts[parts.length - 1] : file.name;
  const stem = stripExtension(last);
  return /^\d+/.test(stem);
}

function updateModeHelp() {
  const mode = modeSelect.value;
  if (mode === 'resize') {
    modeHelp.textContent = 'No cambia nombres por SKU. Convierte a JPG 1200x900 con fondo blanco.';
  } else if (mode === 'rename') {
    modeHelp.textContent = 'Solo copia y renombra. Usa SKU del nombre de archivo o de la carpeta. No redimensiona.';
  } else {
    modeHelp.textContent = 'Renombra como P######-n y además convierte a JPG 1200x900 con fondo blanco.';
  }
}

function renderFileList() {
  updateModeHelp();
  processButton.disabled = selectedFiles.length === 0;
  if (selectedFiles.length === 0) {
    fileList.className = 'file-list empty';
    fileList.textContent = 'Sin archivos seleccionados.';
    statusBox.className = 'status';
    statusBox.textContent = 'Esperando archivos.';
    return;
  }

  fileList.className = 'file-list';
  const total = selectedFiles.reduce((sum, f) => sum + f.size, 0);
  const rows = selectedFiles.slice(0, 120).map(file => {
    const name = fileDisplayName(file);
    const renameWarning = modeSelect.value !== 'resize' && !hasSkuForRename(file)
      ? '<em class="file-warning">sin SKU/carpeta</em>'
      : '';
    return `<div class="file-row"><strong>${escapeHtml(name)} ${renameWarning}</strong><span>${formatBytes(file.size)}</span></div>`;
  }).join('');
  const extra = selectedFiles.length > 120 ? `<div class="file-row"><strong>+ ${selectedFiles.length - 120} archivos más</strong><span></span></div>` : '';
  fileList.innerHTML = rows + extra;

  const invalidForRename = modeSelect.value === 'resize'
    ? 0
    : selectedFiles.filter(file => !hasSkuForRename(file)).length;

  if (invalidForRename > 0) {
    statusBox.className = 'status warning';
    statusBox.textContent = `${selectedFiles.length} archivo(s) listos · ${formatBytes(total)} · Aviso: ${invalidForRename} parecen no tener SKU/carpeta y podrían ignorarse.`;
  } else {
    statusBox.className = 'status ok';
    statusBox.textContent = `${selectedFiles.length} archivo(s) listos · ${formatBytes(total)}`;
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
modeSelect.addEventListener('change', renderFileList);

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
  data.append('mode', modeSelect.value);

  processButton.disabled = true;
  statusBox.className = 'status';
  statusBox.textContent = 'Procesando... Esto puede demorar si la tanda es grande.';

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

    if (issues.length > 0) {
      statusBox.className = errors > 0 ? 'status error' : 'status warning';
      statusBox.textContent = `ZIP generado: ${processed} procesada(s), ${issues.join(', ')}. Revisá Reportes/Resumen.txt dentro del ZIP.`;
    } else {
      statusBox.className = 'status ok';
      statusBox.textContent = `ZIP generado correctamente: ${processed} procesada(s), sin ignoradas ni errores.`;
    }
  } catch (error) {
    statusBox.className = 'status error';
    statusBox.textContent = error.message;
  } finally {
    processButton.disabled = selectedFiles.length === 0;
  }
});

updateModeHelp();
