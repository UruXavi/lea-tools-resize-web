const fileInput = document.getElementById('fileInput');
const folderInput = document.getElementById('folderInput');
const fileList = document.getElementById('fileList');
const processButton = document.getElementById('processButton');
const statusBox = document.getElementById('status');
const dropzone = document.getElementById('dropzone');
const modeSelect = document.getElementById('mode');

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
  const existing = new Set(selectedFiles.map(f => `${f.name}-${f.size}-${f.lastModified}`));
  for (const file of files) {
    const key = `${file.name}-${file.size}-${file.lastModified}`;
    if (!existing.has(key)) {
      selectedFiles.push(file);
      existing.add(key);
    }
  }
  renderFileList();
}

function renderFileList() {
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
    const name = file.webkitRelativePath || file.name;
    return `<div class="file-row"><strong>${escapeHtml(name)}</strong><span>${formatBytes(file.size)}</span></div>`;
  }).join('');
  const extra = selectedFiles.length > 120 ? `<div class="file-row"><strong>+ ${selectedFiles.length - 120} archivos más</strong><span></span></div>` : '';
  fileList.innerHTML = rows + extra;
  statusBox.className = 'status ok';
  statusBox.textContent = `${selectedFiles.length} archivo(s) listos · ${formatBytes(total)}`;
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
    data.append('files', file, file.webkitRelativePath || file.name);
  }
  data.append('mode', modeSelect.value);

  processButton.disabled = true;
  statusBox.className = 'status';
  statusBox.textContent = 'Procesando con ImageMagick... Esto puede demorar si la tanda es grande.';

  try {
    const response = await fetch('/process', { method: 'POST', body: data });
    if (!response.ok) {
      const err = await response.json().catch(() => ({ error: 'Error desconocido.' }));
      throw new Error(err.error || 'No se pudo procesar la tanda.');
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Lea Tools Resize Resultado.zip';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    statusBox.className = 'status ok';
    statusBox.textContent = 'ZIP generado correctamente. Revisá Reportes/BajaResolucion.txt si corresponde.';
  } catch (error) {
    statusBox.className = 'status error';
    statusBox.textContent = error.message;
  } finally {
    processButton.disabled = selectedFiles.length === 0;
  }
});
