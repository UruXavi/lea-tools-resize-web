from __future__ import annotations

import os
import re
import shutil
import subprocess
import tempfile
import uuid
import zipfile
from datetime import datetime
from pathlib import Path
from typing import Iterable, List, Optional, Tuple

from fastapi import BackgroundTasks, FastAPI, File, Form, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

APP_NAME = "Lea Tools - Resize & Rename Web"
VERSION = "0.2.0"

OUTPUT_WIDTH = int(os.getenv("OUTPUT_WIDTH", "1200"))
OUTPUT_HEIGHT = int(os.getenv("OUTPUT_HEIGHT", "900"))
MIN_LONG_SIDE = int(os.getenv("MIN_LONG_SIDE", "800"))
MIN_SHORT_SIDE = int(os.getenv("MIN_SHORT_SIDE", "500"))
JPEG_QUALITY = os.getenv("JPEG_QUALITY", "90")
MAX_FILES = int(os.getenv("MAX_FILES", "500"))
MAX_TOTAL_UPLOAD_MB = int(os.getenv("MAX_TOTAL_UPLOAD_MB", "512"))
MAX_TOTAL_UPLOAD_BYTES = MAX_TOTAL_UPLOAD_MB * 1024 * 1024

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff"}
ALLOWED_UPLOAD_EXTENSIONS = ALLOWED_IMAGE_EXTENSIONS | {".zip"}

BASE_DIR = Path(__file__).resolve().parent
TMP_ROOT = Path(os.getenv("LEA_TOOLS_TMP", tempfile.gettempdir())) / "lea_tools_resize_web"
TMP_ROOT.mkdir(parents=True, exist_ok=True)

app = FastAPI(title=APP_NAME, version=VERSION)
app.mount("/static", StaticFiles(directory=str(BASE_DIR / "static")), name="static")
templates = Jinja2Templates(directory=str(BASE_DIR / "templates"))


class ProcessingError(Exception):
    pass


class ImageItem:
    def __init__(self, path: Path, original_name: str):
        self.path = path
        self.original_name = original_name
        self.width: int = 0
        self.height: int = 0
        self.dimension_source: str = ""
        self.needs_review: bool = False
        self.output_name: str = ""
        self.error: str = ""


def read_magick_path_file() -> Optional[Path]:
    """Read a local-only ImageMagick hint from magick_path.txt if present."""
    path_file = BASE_DIR / "magick_path.txt"
    if not path_file.exists():
        return None
    for line in path_file.read_text(encoding="utf-8", errors="ignore").splitlines():
        clean = line.strip().strip('"')
        if clean and not clean.startswith("#"):
            return Path(clean)
    return None


def find_magick_exe_in_folder(folder: Path) -> Optional[Path]:
    if not folder.exists():
        return None
    direct_names = ["magick.exe", "magick"]
    for name in direct_names:
        candidate = folder / name
        if candidate.exists():
            return candidate
    # Portable builds can be nested inside a folder named "magick".
    for candidate in folder.rglob("magick.exe"):
        return candidate
    for candidate in folder.rglob("magick"):
        if candidate.is_file():
            return candidate
    return None


def local_magick_candidates() -> list[Path]:
    candidates: list[Path] = []
    for env_name in ("MAGICK_EXE", "LEA_MAGICK_EXE"):
        value = os.getenv(env_name)
        if value:
            candidates.append(Path(value.strip().strip('"')))
    for env_name in ("IMAGEMAGICK_DIR", "LEA_IMAGEMAGICK_DIR", "MAGICK_HOME"):
        value = os.getenv(env_name)
        if value:
            candidates.append(Path(value.strip().strip('"')))
    file_hint = read_magick_path_file()
    if file_hint:
        candidates.append(file_hint)
    candidates.extend([
        BASE_DIR / "magick",
        BASE_DIR / "ImageMagick",
        BASE_DIR.parent / "magick",
        BASE_DIR.parent / "ImageMagick",
    ])
    return candidates


def build_imagemagick_env(exe_path: Optional[Path] = None) -> dict[str, str]:
    """Return environment variables that make portable ImageMagick find its modules."""
    env = os.environ.copy()
    if exe_path:
        magick_dir = exe_path.parent
        env["PATH"] = str(magick_dir) + os.pathsep + env.get("PATH", "")

        # Windows portable ImageMagick often needs MAGICK_HOME / modules paths.
        if exe_path.name.lower().endswith(".exe"):
            env.setdefault("MAGICK_HOME", str(magick_dir))
            env.setdefault("MAGICK_CONFIGURE_PATH", str(magick_dir))
            modules_coders = magick_dir / "modules" / "coders"
            if modules_coders.exists():
                env.setdefault("MAGICK_CODER_MODULE_PATH", str(modules_coders))
    return env


def get_imagemagick_command() -> tuple[str, str, dict[str, str]]:
    """Return (mode, command, env). mode is 'magick' for IM7 or 'legacy' for IM6."""
    for candidate in local_magick_candidates():
        if candidate.is_file():
            exe = candidate
        else:
            exe = find_magick_exe_in_folder(candidate)
        if exe and exe.exists():
            return "magick", str(exe), build_imagemagick_env(exe)

    magick = shutil.which("magick")
    if magick:
        exe = Path(magick)
        return "magick", magick, build_imagemagick_env(exe)

    convert = shutil.which("convert")
    identify = shutil.which("identify")
    if convert and identify:
        return "legacy", convert, os.environ.copy()

    raise ProcessingError(
        "No se encontró ImageMagick. En local indicá la carpeta en magick_path.txt o con IMAGEMAGICK_DIR. En Docker/Render instalá imagemagick."
    )


def get_identify_command() -> tuple[str, list[str], dict[str, str]]:
    mode, command, env = get_imagemagick_command()
    if mode == "magick":
        return "ImageMagick principal", [command, "identify"], env

    identify = shutil.which("identify")
    if identify:
        return "ImageMagick identify", [identify], env

    raise ProcessingError("No se encontró identify/ImageMagick para leer dimensiones.")


def run_command(args: list[str], timeout: int) -> subprocess.CompletedProcess[str]:
    _mode, _command, env = get_imagemagick_command()
    return subprocess.run(args, capture_output=True, text=True, timeout=timeout, env=env)

def is_allowed_upload(filename: str) -> bool:
    return Path(filename).suffix.lower() in ALLOWED_UPLOAD_EXTENSIONS


def is_image_file(path: Path) -> bool:
    return path.suffix.lower() in ALLOWED_IMAGE_EXTENSIONS


def safe_filename(name: str, fallback: str = "archivo") -> str:
    # Browser directory uploads and zips can include nested paths; for this v0.2 flatten to basename.
    base = Path(name.replace("\\", "/")).name.strip()
    if not base:
        base = fallback
    base = re.sub(r"[^A-Za-z0-9ÁÉÍÓÚáéíóúÑñÜü ._()\-]", "_", base)
    base = re.sub(r"\s+", " ", base).strip()
    return base or fallback


def sanitize_output_base(base: str) -> str:
    # Same spirit as the PS1 resize: trim, remove whitespace and dots.
    clean = base.strip()
    clean = re.sub(r"\s+", "", clean)
    clean = clean.replace(".", "")
    clean = re.sub(r"[^A-Za-z0-9ÁÉÍÓÚáéíóúÑñÜü_()\-]", "_", clean)
    clean = clean.strip("_- ")
    return clean or "imagen"


def unique_path(folder: Path, filename: str) -> Path:
    folder.mkdir(parents=True, exist_ok=True)
    candidate = folder / filename
    if not candidate.exists():
        return candidate

    stem = candidate.stem
    suffix = candidate.suffix
    index = 2
    while True:
        candidate = folder / f"{stem}-{index}{suffix}"
        if not candidate.exists():
            return candidate
        index += 1


def parse_dimensions_from_text(text: str) -> Optional[tuple[int, int]]:
    best: Optional[tuple[int, int]] = None
    best_area = 0
    for match in re.finditer(r"(?m)^\s*(\d{1,6})\s+(\d{1,6})\s*$", text or ""):
        width = int(match.group(1))
        height = int(match.group(2))
        area = width * height
        if width > 0 and height > 0 and area > best_area:
            best = (width, height)
            best_area = area
    return best


def get_dimensions(path: Path) -> tuple[int, int, str]:
    source, command_base, im_env = get_identify_command()
    # %[width] / %[height] can return more than one line for multi-frame images.
    # We pick the largest area, matching the v2.9.5 fix that avoids thumbnails/previews.
    command = command_base + ["-quiet", "-ping", "-format", "%[width] %[height]\n", str(path)]
    result = subprocess.run(command, capture_output=True, text=True, timeout=45, env=im_env)
    text = (result.stdout or "").strip()
    dims = parse_dimensions_from_text(text)
    if dims:
        return dims[0], dims[1], source

    # Fallback: normal identify output with geometry 1200x900.
    command = command_base + ["-quiet", "-ping", str(path)]
    result = subprocess.run(command, capture_output=True, text=True, timeout=45, env=im_env)
    text = (result.stdout or "").strip()
    best: Optional[tuple[int, int]] = None
    best_area = 0
    for match in re.finditer(r"(\d{1,6})x(\d{1,6})(?:[+\s]|$)", text):
        width = int(match.group(1))
        height = int(match.group(2))
        area = width * height
        if width > 0 and height > 0 and area > best_area:
            best = (width, height)
            best_area = area
    if best:
        return best[0], best[1], f"{source} geometry"

    stderr = (result.stderr or "").strip()
    raise ProcessingError(f"No se pudieron leer dimensiones de {path.name}. {stderr[:200]}")


def should_review(width: int, height: int) -> bool:
    if width <= 0 or height <= 0:
        return False
    long_side = max(width, height)
    short_side = min(width, height)
    return long_side < MIN_LONG_SIDE or short_side < MIN_SHORT_SIDE


def resize_with_imagemagick(input_path: Path, output_path: Path) -> None:
    mode, command, im_env = get_imagemagick_command()
    if mode == "magick":
        args = [
            command,
            str(input_path),
            "-auto-orient",
            "-strip",
            "-resize",
            f"{OUTPUT_WIDTH}x{OUTPUT_HEIGHT}",
            "-background",
            "white",
            "-gravity",
            "center",
            "-extent",
            f"{OUTPUT_WIDTH}x{OUTPUT_HEIGHT}",
            "-colorspace",
            "sRGB",
            "-quality",
            JPEG_QUALITY,
            str(output_path),
        ]
    else:
        # IM6 style: convert input ... output
        args = [
            command,
            str(input_path),
            "-auto-orient",
            "-strip",
            "-resize",
            f"{OUTPUT_WIDTH}x{OUTPUT_HEIGHT}",
            "-background",
            "white",
            "-gravity",
            "center",
            "-extent",
            f"{OUTPUT_WIDTH}x{OUTPUT_HEIGHT}",
            "-colorspace",
            "sRGB",
            "-quality",
            JPEG_QUALITY,
            str(output_path),
        ]

    result = subprocess.run(args, capture_output=True, text=True, timeout=180, env=im_env)
    if result.returncode != 0 or not output_path.exists() or output_path.stat().st_size == 0:
        stderr = (result.stderr or result.stdout or "Error desconocido de ImageMagick").strip()
        raise ProcessingError(stderr[:500])


def zip_is_safe_member(member_name: str) -> bool:
    normalized = member_name.replace("\\", "/")
    if normalized.startswith("/") or ".." in Path(normalized).parts:
        return False
    return True


def extract_zip(zip_path: Path, dest_dir: Path, ignored: list[str]) -> list[ImageItem]:
    items: list[ImageItem] = []
    try:
        with zipfile.ZipFile(zip_path) as zf:
            for info in zf.infolist():
                if info.is_dir():
                    continue
                if not zip_is_safe_member(info.filename):
                    ignored.append(f"{info.filename} | ruta insegura dentro del ZIP")
                    continue
                if not is_image_file(Path(info.filename)):
                    ignored.append(f"{info.filename} | extensión no soportada")
                    continue
                safe = safe_filename(info.filename, fallback=f"imagen-{len(items)+1}{Path(info.filename).suffix}")
                out = unique_path(dest_dir, safe)
                with zf.open(info) as source, out.open("wb") as target:
                    shutil.copyfileobj(source, target)
                items.append(ImageItem(out, Path(info.filename).name))
    except zipfile.BadZipFile as exc:
        raise ProcessingError(f"ZIP inválido: {zip_path.name}") from exc
    return items


async def save_uploads(files: List[UploadFile], input_dir: Path, ignored: list[str]) -> list[ImageItem]:
    items: list[ImageItem] = []
    total_bytes = 0

    for upload in files:
        if not upload.filename:
            continue
        if not is_allowed_upload(upload.filename):
            ignored.append(f"{upload.filename} | extensión no soportada")
            continue

        safe = safe_filename(upload.filename, fallback=f"upload-{len(items)+1}")
        temp_path = unique_path(input_dir, safe)
        with temp_path.open("wb") as out:
            while True:
                chunk = await upload.read(1024 * 1024)
                if not chunk:
                    break
                total_bytes += len(chunk)
                if total_bytes > MAX_TOTAL_UPLOAD_BYTES:
                    raise ProcessingError(f"La tanda supera el máximo permitido: {MAX_TOTAL_UPLOAD_MB} MB")
                out.write(chunk)

        if temp_path.suffix.lower() == ".zip":
            items.extend(extract_zip(temp_path, input_dir, ignored))
            temp_path.unlink(missing_ok=True)
        elif is_image_file(temp_path):
            items.append(ImageItem(temp_path, upload.filename))
        else:
            ignored.append(f"{upload.filename} | extensión no soportada")
            temp_path.unlink(missing_ok=True)

        if len(items) > MAX_FILES:
            raise ProcessingError(f"La tanda supera el máximo permitido: {MAX_FILES} imágenes")

    return items


def sort_key_for_index(path: Path) -> int:
    match = re.search(r"[-_](\d+)$", path.stem)
    if match:
        return int(match.group(1))
    return 0


def assign_output_names(items: list[ImageItem], mode: str, ignored: list[str]) -> list[ImageItem]:
    if mode == "rename_resize":
        grouped: dict[str, list[ImageItem]] = {}
        valid: list[ImageItem] = []
        for item in items:
            match = re.match(r"^(\d+)", item.path.stem)
            if not match:
                ignored.append(f"{item.original_name} | sin número/SKU inicial para renombrar")
                continue
            sku = match.group(1).zfill(6)
            grouped.setdefault(sku, []).append(item)
            valid.append(item)

        for sku in sorted(grouped.keys()):
            for index, item in enumerate(sorted(grouped[sku], key=lambda x: sort_key_for_index(x.path)), start=1):
                item.output_name = f"P{sku}-{index}.jpg"
        return valid

    for item in items:
        item.output_name = f"{sanitize_output_base(item.path.stem)}.jpg"
    return items


def write_text(path: Path, lines: Iterable[str]) -> None:
    path.write_text("\n".join(lines).rstrip() + "\n", encoding="utf-8")


def process_items(items: list[ImageItem], output_dir: Path) -> tuple[list[ImageItem], list[ImageItem], list[str]]:
    processed: list[ImageItem] = []
    review: list[ImageItem] = []
    errors: list[str] = []

    used_output_names: set[str] = set()

    for item in items:
        try:
            width, height, source = get_dimensions(item.path)
            item.width = width
            item.height = height
            item.dimension_source = source
            item.needs_review = should_review(width, height)
            if item.needs_review:
                review.append(item)

            desired_name = item.output_name or f"{sanitize_output_base(item.path.stem)}.jpg"
            # Avoid output collisions while preserving the desktop-like base name.
            candidate = desired_name
            stem = Path(desired_name).stem
            suffix = Path(desired_name).suffix or ".jpg"
            counter = 2
            while candidate.lower() in used_output_names:
                candidate = f"{stem}-{counter}{suffix}"
                counter += 1
            used_output_names.add(candidate.lower())
            item.output_name = candidate

            out_path = output_dir / candidate
            resize_with_imagemagick(item.path, out_path)
            processed.append(item)
        except Exception as exc:  # noqa: BLE001 - logged in user-facing report.
            item.error = str(exc)
            errors.append(f"{item.original_name} | {item.error}")

    return processed, review, errors


def create_result_zip(
    job_dir: Path,
    output_dir: Path,
    processed: list[ImageItem],
    review: list[ImageItem],
    ignored: list[str],
    errors: list[str],
    mode: str,
) -> Path:
    report_dir = job_dir / "reportes"
    report_dir.mkdir(exist_ok=True)

    timestamp = datetime.now().strftime("%d/%m/%Y %H:%M:%S")
    baja_lines = []
    for item in review:
        baja_lines.append(
            f"[{timestamp}] {item.original_name} | {item.width}x{item.height} | "
            f"salida esperada {OUTPUT_WIDTH}x{OUTPUT_HEIGHT} | "
            f"criterio aviso: lado largo < {MIN_LONG_SIDE} o lado corto < {MIN_SHORT_SIDE} | "
            f"lectura: {item.dimension_source}"
        )

    resumen_lines = [
        f"{APP_NAME} v{VERSION}",
        f"Fecha: {timestamp}",
        f"Modo: {'Renombrar + Resize' if mode == 'rename_resize' else 'Resize 1200x900 JPG'}",
        "",
        f"Salida: {OUTPUT_WIDTH}x{OUTPUT_HEIGHT} JPG fondo blanco",
        f"Criterio revisión: lado largo < {MIN_LONG_SIDE} o lado corto < {MIN_SHORT_SIDE}",
        "",
        f"Procesadas: {len(processed)}",
        f"A revisar: {len(review)}",
        f"Ignoradas: {len(ignored)}",
        f"Errores: {len(errors)}",
        "",
        "Archivos procesados:",
    ]
    if processed:
        for item in processed:
            flag = " | REVISAR" if item.needs_review else ""
            resumen_lines.append(
                f"- {item.original_name} -> {item.output_name} | {item.width}x{item.height}{flag}"
            )
    else:
        resumen_lines.append("- No hubo imágenes procesadas.")

    if ignored:
        resumen_lines.extend(["", "Ignoradas:"])
        resumen_lines.extend(f"- {line}" for line in ignored)

    if errors:
        resumen_lines.extend(["", "Errores:"])
        resumen_lines.extend(f"- {line}" for line in errors)

    write_text(report_dir / "Resumen.txt", resumen_lines)
    if baja_lines:
        write_text(report_dir / "BajaResolucion.txt", baja_lines)
    else:
        write_text(report_dir / "BajaResolucion.txt", ["Sin imágenes para revisar."])

    zip_path = job_dir / "Lea Tools Resize Resultado.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in sorted(output_dir.glob("*.jpg")):
            zf.write(file_path, arcname=f"Imagenes resizeadas/{file_path.name}")
        zf.write(report_dir / "Resumen.txt", arcname="Reportes/Resumen.txt")
        zf.write(report_dir / "BajaResolucion.txt", arcname="Reportes/BajaResolucion.txt")

    return zip_path


def cleanup_job(path: Path) -> None:
    try:
        shutil.rmtree(path, ignore_errors=True)
    except Exception:
        pass


@app.get("/", response_class=HTMLResponse)
async def index(request: Request):
    return templates.TemplateResponse(
        "index.html",
        {
            "request": request,
            "version": VERSION,
            "output_width": OUTPUT_WIDTH,
            "output_height": OUTPUT_HEIGHT,
            "min_long": MIN_LONG_SIDE,
            "min_short": MIN_SHORT_SIDE,
            "max_files": MAX_FILES,
            "max_mb": MAX_TOTAL_UPLOAD_MB,
        },
    )


@app.get("/health")
async def health():
    try:
        mode, cmd, _env = get_imagemagick_command()
        return {"ok": True, "app": APP_NAME, "version": VERSION, "imagemagick": mode, "command": cmd}
    except Exception as exc:  # noqa: BLE001
        return JSONResponse(status_code=500, content={"ok": False, "error": str(exc)})


@app.post("/process")
async def process(
    background_tasks: BackgroundTasks,
    files: List[UploadFile] = File(...),
    mode: str = Form("resize"),
):
    if mode not in {"resize", "rename_resize"}:
        return JSONResponse(status_code=400, content={"ok": False, "error": "Modo inválido."})

    job_id = uuid.uuid4().hex
    job_dir = TMP_ROOT / job_id
    input_dir = job_dir / "input"
    output_dir = job_dir / "output"
    input_dir.mkdir(parents=True, exist_ok=True)
    output_dir.mkdir(parents=True, exist_ok=True)

    ignored: list[str] = []

    try:
        get_imagemagick_command()
        items = await save_uploads(files, input_dir, ignored)
        if not items:
            raise ProcessingError("No se recibieron imágenes válidas para procesar.")

        items = assign_output_names(items, mode, ignored)
        if not items:
            raise ProcessingError("No quedaron imágenes válidas para el modo seleccionado.")

        processed, review, errors = process_items(items, output_dir)
        zip_path = create_result_zip(job_dir, output_dir, processed, review, ignored, errors, mode)

        # Clean the whole job folder after the response is sent.
        background_tasks.add_task(cleanup_job, job_dir)
        return FileResponse(
            path=zip_path,
            media_type="application/zip",
            filename="Lea Tools Resize Resultado.zip",
            background=background_tasks,
        )
    except ProcessingError as exc:
        cleanup_job(job_dir)
        return JSONResponse(status_code=400, content={"ok": False, "error": str(exc)})
    except Exception as exc:  # noqa: BLE001
        cleanup_job(job_dir)
        return JSONResponse(status_code=500, content={"ok": False, "error": f"Error procesando imágenes: {exc}"})
