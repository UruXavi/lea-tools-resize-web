from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import shutil
import subprocess
import tempfile
import uuid
import zipfile
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Iterable, List, Optional
from urllib.parse import quote

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from fastapi import BackgroundTasks, FastAPI, File, Form, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

APP_NAME = "Lea Tools - Resize & Rename Web"
VERSION = "1.8.9"

OUTPUT_WIDTH = int(os.getenv("OUTPUT_WIDTH", "1200"))
OUTPUT_HEIGHT = int(os.getenv("OUTPUT_HEIGHT", "900"))
MIN_LONG_SIDE = int(os.getenv("MIN_LONG_SIDE", "800"))
MIN_SHORT_SIDE = int(os.getenv("MIN_SHORT_SIDE", "500"))
JPEG_QUALITY = os.getenv("JPEG_QUALITY", "90")
MAX_FILES = int(os.getenv("MAX_FILES", "500"))
MAX_TOTAL_UPLOAD_MB = int(os.getenv("MAX_TOTAL_UPLOAD_MB", "512"))
MAX_TOTAL_UPLOAD_BYTES = MAX_TOTAL_UPLOAD_MB * 1024 * 1024
MAX_SINGLE_FILE_MB = int(os.getenv("MAX_SINGLE_FILE_MB", "75"))
MAX_SINGLE_FILE_BYTES = MAX_SINGLE_FILE_MB * 1024 * 1024
MAX_ZIP_FILE_MB = int(os.getenv("MAX_ZIP_FILE_MB", "512"))
MAX_ZIP_FILE_BYTES = MAX_ZIP_FILE_MB * 1024 * 1024
# Render Free tiene 512 MB de RAM. Estos límites fuerzan a ImageMagick
# a usar menos memoria y pixel cache en disco cuando procesa imágenes grandes.
MAGICK_MEMORY_LIMIT_MB = int(os.getenv("MAGICK_MEMORY_LIMIT_MB", "96"))
MAGICK_MAP_LIMIT_MB = int(os.getenv("MAGICK_MAP_LIMIT_MB", "192"))
MAGICK_DISK_LIMIT_MB = int(os.getenv("MAGICK_DISK_LIMIT_MB", "1536"))
MAGICK_THREAD_LIMIT = int(os.getenv("MAGICK_THREAD_LIMIT", "1"))
ZIP_COMPRESSION_LEVEL = int(os.getenv("ZIP_COMPRESSION_LEVEL", "0"))
# Límite práctico recomendado para Render Free. No bloquea por sí solo; avisa mejor.
PRACTICAL_TOTAL_WARNING_MB = int(os.getenv("PRACTICAL_TOTAL_WARNING_MB", "300"))
PRACTICAL_ZIP_WARNING_MB = int(os.getenv("PRACTICAL_ZIP_WARNING_MB", "300"))
JOB_TTL_MINUTES = int(os.getenv("JOB_TTL_MINUTES", "90"))
DEFAULT_ACCESS_PASSWORD = "Contenidos2026"
ACCESS_PASSWORD_ENV_KEYS = ("ACCESS_PASSWORD", "LEA_TOOLS_PASSWORD", "APP_PASSWORD")


def read_access_password() -> tuple[str, str]:
    """Read the access password from Render/local environment.

    It accepts a few env var names and trims accidental spaces or quotes.
    The password value is never exposed by /health or the UI.
    """
    for key in ACCESS_PASSWORD_ENV_KEYS:
        raw = os.getenv(key)
        if raw is None:
            continue
        clean = raw.strip().strip('"').strip("'")
        if clean:
            return clean, key
    return DEFAULT_ACCESS_PASSWORD, "default"


ACCESS_PASSWORD, ACCESS_PASSWORD_SOURCE = read_access_password()
AUTH_SECRET = os.getenv("AUTH_SECRET", ACCESS_PASSWORD + ":lea-tools-resize-web")
AUTH_COOKIE_NAME = "lea_tools_access"
AUTH_MAX_AGE_SECONDS = int(os.getenv("AUTH_MAX_AGE_SECONDS", str(8 * 60 * 60)))
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").strip().lower() in {"1", "true", "yes", "si", "sí"}
COOKIE_SAMESITE = os.getenv("COOKIE_SAMESITE", "lax").strip().lower() or "lax"

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff"}
ALLOWED_UPLOAD_EXTENSIONS = ALLOWED_IMAGE_EXTENSIONS | {".zip"}

BASE_DIR = Path(__file__).resolve().parent
TMP_ROOT = Path(os.getenv("LEA_TOOLS_TMP", tempfile.gettempdir())) / "lea_tools_resize_web"
TMP_ROOT.mkdir(parents=True, exist_ok=True)


def job_status_path(job_dir: Path) -> Path:
    return job_dir / "status.json"


def write_job_status(job_dir: Path, status: dict) -> None:
    """Write lightweight job status for frontend polling."""
    job_dir.mkdir(parents=True, exist_ok=True)
    payload = dict(status)
    payload.setdefault("updated_at", datetime.now().strftime("%d/%m/%Y %H:%M:%S"))
    if "recent_events" not in payload:
        events = read_job_events(job_dir, limit=8)
        if events:
            payload["recent_events"] = events
    tmp = job_dir / "status.tmp"
    tmp.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    tmp.replace(job_status_path(job_dir))


def read_job_status(job_dir: Path) -> Optional[dict]:
    path = job_status_path(job_dir)
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def job_log_path(job_dir: Path) -> Path:
    return job_dir / "job.log"


def append_job_event(job_dir: Path, stage: str, message: str, **extra) -> None:
    """Append a small per-job diagnostic event.

    This is intentionally local and lightweight. It helps diagnose cases where
    Render does not show enough detail in its logs.
    """
    try:
        job_dir.mkdir(parents=True, exist_ok=True)
        payload = {
            "at": datetime.now().strftime("%d/%m/%Y %H:%M:%S"),
            "stage": stage,
            "message": message,
        }
        payload.update(extra)
        with job_log_path(job_dir).open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(payload, ensure_ascii=False) + "\n")
    except Exception:
        pass


def read_job_events(job_dir: Path, limit: int = 40) -> list[dict]:
    path = job_log_path(job_dir)
    if not path.exists():
        return []
    try:
        lines = path.read_text(encoding="utf-8", errors="ignore").splitlines()[-limit:]
        events = []
        for line in lines:
            try:
                events.append(json.loads(line))
            except Exception:
                events.append({"at": "", "stage": "log", "message": line})
        return events
    except Exception:
        return []

app = FastAPI(title=APP_NAME, version=VERSION)
app.mount("/static", StaticFiles(directory=str(BASE_DIR / "static")), name="static")
templates = Jinja2Templates(directory=str(BASE_DIR / "templates"))


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    """Small production hardening for internal deployment.

    It does not replace network/VPN controls, but it avoids a few common browser risks.
    """
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "same-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    return response


@dataclass(frozen=True)
class ResizeConfig:
    output_width: int = OUTPUT_WIDTH
    output_height: int = OUTPUT_HEIGHT
    min_long_side: int = MIN_LONG_SIDE
    min_short_side: int = MIN_SHORT_SIDE
    jpeg_quality: str = JPEG_QUALITY
    background_color: str = "white"


def clamp_int(value: int, minimum: int, maximum: int, fallback: int) -> int:
    try:
        parsed = int(value)
    except Exception:
        return fallback
    return max(minimum, min(maximum, parsed))


def normalize_background_color(value: str) -> str:
    clean = (value or "white").strip()
    if not clean:
        return "white"
    # ImageMagick accepts #RRGGBB; for safety keep only hex color or known words.
    if re.fullmatch(r"#[0-9A-Fa-f]{6}", clean):
        return clean
    if clean.lower() in {"white", "black", "gray", "grey"}:
        return clean.lower()
    return "white"


def build_resize_config(
    output_width: int = OUTPUT_WIDTH,
    output_height: int = OUTPUT_HEIGHT,
    min_long_side: int = MIN_LONG_SIDE,
    min_short_side: int = MIN_SHORT_SIDE,
    jpeg_quality: int = int(JPEG_QUALITY),
    background_color: str = "white",
) -> ResizeConfig:
    return ResizeConfig(
        output_width=clamp_int(output_width, 100, 5000, OUTPUT_WIDTH),
        output_height=clamp_int(output_height, 100, 5000, OUTPUT_HEIGHT),
        min_long_side=clamp_int(min_long_side, 1, 5000, MIN_LONG_SIDE),
        min_short_side=clamp_int(min_short_side, 1, 5000, MIN_SHORT_SIDE),
        jpeg_quality=str(clamp_int(jpeg_quality, 1, 100, int(JPEG_QUALITY))),
        background_color=normalize_background_color(background_color),
    )


def config_output_label(config: ResizeConfig) -> str:
    return f"{config.output_width}x{config.output_height} JPG fondo {config.background_color}"


def config_review_label(config: ResizeConfig) -> str:
    return f"lado largo < {config.min_long_side} o lado corto < {config.min_short_side}"


class ProcessingError(Exception):
    pass


def humanize_error_message(message: str) -> str:
    """Turn ImageMagick/Python internals into a short user-facing reason."""
    raw = (message or "").strip()
    lower = raw.lower()
    if not raw:
        return "No se pudo procesar el archivo por un error desconocido."
    if "no decode delegate" in lower or "improper image header" in lower or "not a jpeg" in lower:
        return "No se pudo leer la imagen. Puede estar dañada o tener un formato no compatible."
    if "registrykeylookupfailed" in lower or "codermodulespath" in lower or "magick_coder_module_path" in lower:
        return "ImageMagick no pudo cargar sus módulos de imagen. Revisá la instalación/configuración del servidor."
    if "no such file" in lower or "cannot find" in lower or "the system cannot find" in lower:
        return "No se encontró el archivo durante el procesamiento. Probá subir la tanda nuevamente."
    if "timeout" in lower or "timed out" in lower:
        return "El procesamiento demoró demasiado. Probá con menos imágenes o archivos más livianos."
    if "maximum" in lower or "máximo" in lower or "supera" in lower:
        return raw[:240]
    if "no se encontró imagemagick" in lower or "imagemagick" in lower and "no se encontró" in lower:
        return "No se encontró ImageMagick. Revisá la configuración del servidor o magick_path.txt en local."
    if "zip inválido" in lower or "badzip" in lower:
        return "El ZIP no se pudo abrir. Revisá que el archivo no esté dañado."
    # Keep custom Spanish messages, but trim noisy technical output.
    clean = re.sub(r"\s+", " ", raw).strip()
    return clean[:260] + ("..." if len(clean) > 260 else "")


def humanize_exception(exc: Exception) -> str:
    return humanize_error_message(str(exc))


class ImageItem:
    def __init__(self, path: Path, original_name: str):
        self.path = path
        # original_name can be a browser relative path or a ZIP internal path.
        # We keep it for reports and for the "rename by folder name" logic.
        self.original_name = original_name.replace("\\", "/")
        self.width: int = 0
        self.height: int = 0
        self.dimension_source: str = ""
        self.needs_review: bool = False
        self.output_name: str = ""
        self.error: str = ""


def auth_token() -> str:
    return hmac.new(AUTH_SECRET.encode("utf-8"), ACCESS_PASSWORD.encode("utf-8"), hashlib.sha256).hexdigest()


def is_authorized(request: Request) -> bool:
    cookie = request.cookies.get(AUTH_COOKIE_NAME, "")
    return hmac.compare_digest(cookie, auth_token())


def auth_redirect() -> RedirectResponse:
    return RedirectResponse(url="/login", status_code=303)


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


def magick_resource_args() -> list[str]:
    """Limit ImageMagick RAM usage for Render/internal low-memory servers.

    Without this, one very large product image can make the Render Free instance
    exceed 512 MB and restart. The disk limit lets ImageMagick spill pixel cache
    to temp storage instead of keeping everything in RAM.
    """
    return [
        "-limit", "memory", f"{MAGICK_MEMORY_LIMIT_MB}MiB",
        "-limit", "map", f"{MAGICK_MAP_LIMIT_MB}MiB",
        "-limit", "disk", f"{MAGICK_DISK_LIMIT_MB}MiB",
        "-limit", "thread", str(MAGICK_THREAD_LIMIT),
    ]


def jpeg_decode_hint_args(input_path: Path, config: ResizeConfig) -> list[str]:
    """Ask JPEG decoder to avoid loading huge originals at full size when possible."""
    if input_path.suffix.lower() not in {".jpg", ".jpeg"}:
        return []
    hint_w = min(max(config.output_width * 2, config.output_width), 6000)
    hint_h = min(max(config.output_height * 2, config.output_height), 6000)
    return ["-define", f"jpeg:size={hint_w}x{hint_h}"]


def is_allowed_upload(filename: str) -> bool:
    return Path(filename).suffix.lower() in ALLOWED_UPLOAD_EXTENSIONS


def is_image_file(path: Path) -> bool:
    return path.suffix.lower() in ALLOWED_IMAGE_EXTENSIONS


def safe_filename(name: str, fallback: str = "archivo") -> str:
    # Browser directory uploads and zips can include nested paths; for storage we flatten to basename.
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
    command = command_base + magick_resource_args() + ["-quiet", "-ping", "-format", "%[width] %[height]\n", str(path)]
    result = subprocess.run(command, capture_output=True, text=True, timeout=45, env=im_env)
    text = (result.stdout or "").strip()
    dims = parse_dimensions_from_text(text)
    if dims:
        return dims[0], dims[1], source

    # Fallback: normal identify output with geometry 1200x900.
    command = command_base + magick_resource_args() + ["-quiet", "-ping", str(path)]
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


def should_review(width: int, height: int, config: ResizeConfig) -> bool:
    if width <= 0 or height <= 0:
        return False
    long_side = max(width, height)
    short_side = min(width, height)
    return long_side < config.min_long_side or short_side < config.min_short_side


def review_reason(width: int, height: int, config: ResizeConfig) -> str:
    """Human-readable reason for low-resolution review."""
    if width <= 0 or height <= 0:
        return "No se pudieron leer dimensiones"
    long_side = max(width, height)
    short_side = min(width, height)
    reasons = []
    if long_side < config.min_long_side:
        reasons.append(f"lado largo {long_side}px menor a {config.min_long_side}px")
    if short_side < config.min_short_side:
        reasons.append(f"lado corto {short_side}px menor a {config.min_short_side}px")
    return " y ".join(reasons) if reasons else "OK"


def estimate_batch_risk(total_bytes: int, file_count: int, zip_count: int = 0) -> tuple[str, str]:
    """Small risk label for Render Free / constrained instances."""
    total_mb = total_bytes / (1024 * 1024) if total_bytes else 0
    avg_mb = total_mb / max(file_count, 1)
    if total_mb >= max(PRACTICAL_TOTAL_WARNING_MB, 1) * 1.35 or file_count >= 400:
        return "alto", f"{total_mb:.0f} MB · {file_count} archivo(s) · promedio {avg_mb:.1f} MB"
    if total_mb >= max(PRACTICAL_TOTAL_WARNING_MB, 1) or zip_count > 0 and total_mb >= max(PRACTICAL_ZIP_WARNING_MB, 1):
        return "medio", f"{total_mb:.0f} MB · {file_count} archivo(s) · promedio {avg_mb:.1f} MB"
    return "bajo", f"{total_mb:.0f} MB · {file_count} archivo(s) · promedio {avg_mb:.1f} MB"


def resize_with_imagemagick(input_path: Path, output_path: Path, config: ResizeConfig) -> None:
    mode, command, im_env = get_imagemagick_command()
    args = [
        command,
        *magick_resource_args(),
        *jpeg_decode_hint_args(input_path, config),
        str(input_path),
        "-auto-orient",
        "-strip",
        "-resize",
        f"{config.output_width}x{config.output_height}",
        "-background",
        config.background_color,
        "-gravity",
        "center",
        "-extent",
        f"{config.output_width}x{config.output_height}",
        "-colorspace",
        "sRGB",
        "-quality",
        config.jpeg_quality,
        str(output_path),
    ]
    if mode == "magick":
        # IM7: magick input ... output. args are already correct.
        pass
    else:
        # IM6: convert input ... output. command already points to convert.
        pass

    result = subprocess.run(args, capture_output=True, text=True, timeout=180, env=im_env)
    if result.returncode != 0 or not output_path.exists() or output_path.stat().st_size == 0:
        stderr = (result.stderr or result.stdout or "Error desconocido de ImageMagick").strip()
        raise ProcessingError(stderr[:500])


def zip_is_safe_member(member_name: str) -> bool:
    normalized = member_name.replace("\\", "/")
    if normalized.startswith("/") or ".." in Path(normalized).parts:
        return False
    return True


def is_zip_noise_or_folder_placeholder(member_name: str, file_size: int) -> bool:
    """Return True for ZIP entries that should not count as ignored files.

    Some ZIP tools include directory placeholders without a trailing slash,
    and macOS/Windows often add helper files. In v1.8.2 those placeholders
    could appear as "ignored" and confuse the user, especially when the
    ZIP had one top-level folder.
    """
    normalized = member_name.replace("\\", "/").strip()
    if not normalized:
        return True

    parts = [part for part in normalized.split("/") if part]
    last = parts[-1] if parts else normalized
    lower_parts = [part.lower() for part in parts]
    lower_last = last.lower()

    if normalized.endswith("/"):
        return True
    if file_size == 0 and not Path(last).suffix:
        return True
    if "__macosx" in lower_parts:
        return True
    if lower_last in {".ds_store", "thumbs.db", "desktop.ini"}:
        return True
    if lower_last.startswith("._"):
        return True
    return False


def extract_zip(zip_path: Path, dest_dir: Path, ignored: list[str], job_dir: Optional[Path] = None) -> list[ImageItem]:
    items: list[ImageItem] = []
    try:
        if job_dir:
            append_job_event(job_dir, "zip", f"Abriendo ZIP {zip_path.name}", size_bytes=zip_path.stat().st_size if zip_path.exists() else 0)
        with zipfile.ZipFile(zip_path) as zf:
            members = zf.infolist()
            if job_dir:
                append_job_event(job_dir, "zip", f"ZIP abierto con {len(members)} entrada(s)")
            for info in members:
                normalized_name = info.filename.replace("\\", "/").strip()

                # ZIP folder placeholders and system helper files are skipped silently.
                # They are not user images and should not appear as "ignored".
                if info.is_dir() or is_zip_noise_or_folder_placeholder(normalized_name, info.file_size):
                    continue

                if not zip_is_safe_member(normalized_name):
                    ignored.append(f"{normalized_name} | ruta insegura dentro del ZIP")
                    continue

                suffix = Path(normalized_name).suffix.lower()
                if suffix not in ALLOWED_IMAGE_EXTENSIONS:
                    ignored.append(f"{normalized_name} | extensión no soportada")
                    continue

                if info.file_size == 0:
                    ignored.append(f"{normalized_name} | archivo vacío")
                    continue

                safe = safe_filename(normalized_name, fallback=f"imagen-{len(items)+1}{suffix}")
                out = unique_path(dest_dir, safe)
                with zf.open(info) as source, out.open("wb") as target:
                    shutil.copyfileobj(source, target)

                # Keep the ZIP internal path so rename can use the folder name as SKU.
                # Example: 123456/foto.jpg -> SKU 123456 -> P123456-1.jpg
                items.append(ImageItem(out, normalized_name))
        if job_dir:
            append_job_event(job_dir, "zip", f"ZIP extraído: {len(items)} imagen(es) válidas", ignored=len(ignored))
    except zipfile.BadZipFile as exc:
        raise ProcessingError(f"ZIP inválido: {zip_path.name}") from exc
    return items


async def save_uploads(files: List[UploadFile], input_dir: Path, ignored: list[str], job_dir: Optional[Path] = None) -> list[ImageItem]:
    items: list[ImageItem] = []
    total_bytes = 0

    if job_dir:
        append_job_event(job_dir, "upload", f"Recibiendo {len(files)} archivo(s)")

    for upload in files:
        if not upload.filename:
            continue
        if not is_allowed_upload(upload.filename):
            ignored.append(f"{upload.filename} | extensión no soportada")
            continue

        safe = safe_filename(upload.filename, fallback=f"upload-{len(items)+1}")
        temp_path = unique_path(input_dir, safe)
        file_bytes = 0
        with temp_path.open("wb") as out:
            while True:
                chunk = await upload.read(1024 * 1024)
                if not chunk:
                    break
                total_bytes += len(chunk)
                file_bytes += len(chunk)
                upload_suffix = Path(upload.filename).suffix.lower()
                individual_limit_bytes = MAX_ZIP_FILE_BYTES if upload_suffix == ".zip" else MAX_SINGLE_FILE_BYTES
                individual_limit_mb = MAX_ZIP_FILE_MB if upload_suffix == ".zip" else MAX_SINGLE_FILE_MB
                if file_bytes > individual_limit_bytes:
                    if upload_suffix == ".zip":
                        raise ProcessingError(f"El ZIP {upload.filename} pesa más de {individual_limit_mb} MB. Bajá el peso del ZIP o dividí la tanda en partes.")
                    raise ProcessingError(f"La imagen {upload.filename} pesa más de {individual_limit_mb} MB. Bajá el peso de esa imagen o retirala de la tanda.")
                if total_bytes > MAX_TOTAL_UPLOAD_BYTES:
                    raise ProcessingError(f"La tanda pesa más de {MAX_TOTAL_UPLOAD_MB} MB. Dividila en tandas más chicas.")
                out.write(chunk)

        if file_bytes == 0:
            ignored.append(f"{upload.filename} | archivo vacío")
            temp_path.unlink(missing_ok=True)
            continue

        if temp_path.suffix.lower() == ".zip":
            if job_dir:
                append_job_event(job_dir, "upload", f"ZIP recibido: {upload.filename}", size_bytes=file_bytes)
            items.extend(extract_zip(temp_path, input_dir, ignored, job_dir=job_dir))
            temp_path.unlink(missing_ok=True)
        elif is_image_file(temp_path):
            # upload.filename can include a browser relative folder path.
            items.append(ImageItem(temp_path, upload.filename))
            if job_dir and len(items) % 25 == 0:
                append_job_event(job_dir, "upload", f"Imágenes recibidas: {len(items)}")
        else:
            ignored.append(f"{upload.filename} | extensión no soportada")
            temp_path.unlink(missing_ok=True)

        if len(items) > MAX_FILES:
            raise ProcessingError(f"La tanda supera el máximo permitido: {MAX_FILES} imágenes")

    return items


def path_parts(name: str) -> list[str]:
    return [part for part in name.replace("\\", "/").split("/") if part]


def filename_stem_from_original(original_name: str) -> str:
    parts = path_parts(original_name)
    if not parts:
        return Path(original_name).stem
    return Path(parts[-1]).stem


def original_suffix(item: ImageItem) -> str:
    suffix = Path(filename_stem_from_original(item.original_name)).suffix
    # Previous line intentionally cannot work on stem, so use the last path part.
    parts = path_parts(item.original_name)
    last = parts[-1] if parts else item.path.name
    suffix = Path(last).suffix.lower()
    return ".jpg" if suffix == ".jpeg" else (suffix or item.path.suffix.lower() or ".jpg")


def sort_key_for_name(name: str) -> tuple[int, str]:
    stem = filename_stem_from_original(name)
    match = re.search(r"[-_](\d+)$", stem)
    if match:
        return int(match.group(1)), name.lower()
    return 0, name.lower()


def sort_items(items: list[ImageItem], sort_order: str = "name") -> list[ImageItem]:
    """Sort items consistently with the UI preview.

    name   = natural-ish by filename, honoring -1/-2 suffixes.
    folder = folder path first, then filename.
    size   = smaller files first, then filename.
    """
    sort_order = (sort_order or "name").lower().strip()
    if sort_order == "folder":
        return sorted(items, key=lambda item: ("/".join(path_parts(item.original_name)[:-1]).lower(), sort_key_for_name(item.original_name)))
    if sort_order == "size":
        return sorted(items, key=lambda item: (item.path.stat().st_size if item.path.exists() else 0, sort_key_for_name(item.original_name)))
    return sorted(items, key=lambda item: sort_key_for_name(item.original_name))


def sku_from_folder_or_filename(original_name: str) -> Optional[str]:
    parts = path_parts(original_name)
    if len(parts) > 1:
        # Desktop "Renombrar Subcarpetas": SKU = all digits from folder name.
        # Use the nearest folder first, then go outward.
        for folder in reversed(parts[:-1]):
            digits = re.sub(r"\D", "", folder)
            if digits:
                return digits.zfill(6)

    # Desktop "Renombrar Archivos": SKU = leading digits from file name.
    stem = filename_stem_from_original(original_name)
    match = re.match(r"^(\d+)", stem)
    if match:
        return match.group(1).zfill(6)

    return None


def assign_output_names(items: list[ImageItem], mode: str, ignored: list[str], sort_order: str = "name") -> list[ImageItem]:
    if mode in {"rename", "rename_resize"}:
        grouped: dict[str, list[ImageItem]] = {}
        valid: list[ImageItem] = []
        for item in items:
            sku = sku_from_folder_or_filename(item.original_name)
            if not sku:
                ignored.append(f"{item.original_name} | sin número/SKU en carpeta o nombre de archivo para renombrar")
                continue
            grouped.setdefault(sku, []).append(item)
            valid.append(item)

        for sku in sorted(grouped.keys()):
            ordered = sort_items(grouped[sku], sort_order)
            for index, item in enumerate(ordered, start=1):
                ext = ".jpg" if mode == "rename_resize" else original_suffix(item)
                item.output_name = f"P{sku}-{index}{ext}"
        return valid

    ordered_items = sort_items(items, sort_order)
    for item in ordered_items:
        item.output_name = f"{sanitize_output_base(filename_stem_from_original(item.original_name))}.jpg"
    return ordered_items


def write_text(path: Path, lines: Iterable[str]) -> None:
    path.write_text("\n".join(lines).rstrip() + "\n", encoding="utf-8")


def copy_renamed_only(input_path: Path, output_path: Path) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(input_path, output_path)
    if not output_path.exists() or output_path.stat().st_size == 0:
        raise ProcessingError("No se pudo copiar el archivo renombrado.")


def process_items(
    items: list[ImageItem],
    output_dir: Path,
    mode: str,
    config: ResizeConfig,
    progress_callback=None,
) -> tuple[list[ImageItem], list[ImageItem], list[str]]:
    processed: list[ImageItem] = []
    review: list[ImageItem] = []
    errors: list[str] = []

    used_output_names: set[str] = set()

    total_items = len(items)

    for index, item in enumerate(items, start=1):
        if progress_callback:
            progress_callback(index, total_items, item.original_name)
        try:
            desired_name = item.output_name or f"{sanitize_output_base(filename_stem_from_original(item.original_name))}.jpg"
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

            if mode == "rename":
                # Rename-only copies the original file without resize/conversion.
                copy_renamed_only(item.path, out_path)
            else:
                width, height, source = get_dimensions(item.path)
                item.width = width
                item.height = height
                item.dimension_source = source
                item.needs_review = should_review(width, height, config)
                if item.needs_review:
                    review.append(item)
                resize_with_imagemagick(item.path, out_path, config)

            processed.append(item)
        except Exception as exc:  # noqa: BLE001 - logged in user-facing report.
            item.error = humanize_exception(exc)
            errors.append(f"{item.original_name} | {item.error}")
        finally:
            # Free temp disk as the job advances. This matters for large ZIPs.
            # The report keeps names/dimensions in memory, not the original bytes.
            try:
                item.path.unlink(missing_ok=True)
            except Exception:
                pass

    return processed, review, errors


def mode_label(mode: str) -> str:
    labels = {
        "resize": "Resize JPG",
        "rename": "Solo renombrar P######-n",
        "rename_resize": "Renombrar P######-n + Resize",
    }
    return labels.get(mode, mode)


def output_zip_folder(mode: str) -> str:
    return "Imagenes renombradas" if mode == "rename" else "Imagenes resizeadas"


def header_preview(lines: list[str], max_items: int = 8) -> str:
    """Small URL-encoded report preview for visible UI warnings after ZIP download."""
    if not lines:
        return ""
    selected = lines[:max_items]
    if len(lines) > max_items:
        selected.append(f"... y {len(lines) - max_items} más en Reportes/Resumen.txt")
    return quote("\n".join(selected), safe="")



def split_report_line(line: str) -> tuple[str, str]:
    """Split a user-facing report line into file and reason without being too strict."""
    if " | " in line:
        left, right = line.split(" | ", 1)
        return left.strip(), right.strip()
    return line.strip(), ""


def create_excel_report(
    path: Path,
    processed: list[ImageItem],
    review: list[ImageItem],
    ignored: list[str],
    errors: list[str],
    mode: str,
    timestamp: str,
    config: ResizeConfig,
) -> None:
    """Create Reporte.xlsx for filtering processed/review/ignored/error rows."""
    review_names = {item.original_name for item in review}

    wb = Workbook()
    ws = wb.active
    ws.title = "Detalle"

    title_fill = PatternFill("solid", fgColor="070B14")
    header_fill = PatternFill("solid", fgColor="D7B87B")
    soft_fill = PatternFill("solid", fgColor="F7F3EE")
    border_color = "D9DDE8"
    thin = Side(style="thin", color=border_color)
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    ws.merge_cells("A1:H1")
    ws["A1"] = f"{APP_NAME} v{VERSION}"
    ws["A1"].font = Font(bold=True, size=14, color="FFFFFF")
    ws["A1"].fill = title_fill
    ws["A1"].alignment = Alignment(horizontal="center")

    ws["A2"] = "Fecha"
    ws["B2"] = timestamp
    ws["D2"] = "Modo"
    ws["E2"] = mode_label(mode)
    ws["A3"] = "Salida"
    ws["B3"] = "Renombrado sin resize" if mode == "rename" else config_output_label(config)
    ws["D3"] = "Criterio revisión"
    ws["E3"] = "No aplica" if mode == "rename" else config_review_label(config)
    for cell in ("A2", "D2", "A3", "D3"):
        ws[cell].font = Font(bold=True, color="2F3542")
    for row in ws.iter_rows(min_row=2, max_row=3, min_col=1, max_col=8):
        for cell in row:
            cell.fill = soft_fill
            cell.border = border
            cell.alignment = Alignment(vertical="center", wrap_text=True)

    headers = [
        "Estado",
        "Archivo original",
        "Archivo final",
        "Modo",
        "Dimensiones originales",
        "Revisar",
        "Motivo",
        "Lectura dimensiones",
    ]
    header_row = 5
    for col, header in enumerate(headers, start=1):
        cell = ws.cell(row=header_row, column=col, value=header)
        cell.font = Font(bold=True, color="141414")
        cell.fill = header_fill
        cell.border = border
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)

    rows: list[list[str]] = []
    for item in processed:
        is_review = item.original_name in review_names or item.needs_review
        estado = "A revisar" if is_review else "Procesada"
        dims = f"{item.width}x{item.height}" if item.width and item.height else ""
        rows.append([
            estado,
            item.original_name,
            item.output_name,
            mode_label(mode),
            dims,
            "SI" if is_review else "NO",
            review_reason(item.width, item.height, config) if is_review else "",
            item.dimension_source,
        ])

    for line in ignored:
        archivo, motivo = split_report_line(line)
        rows.append(["Ignorada", archivo, "", mode_label(mode), "", "NO", motivo or "Ignorada", ""])

    for line in errors:
        archivo, motivo = split_report_line(line)
        rows.append(["Error", archivo, "", mode_label(mode), "", "NO", motivo or "Error", ""])

    if not rows:
        rows.append(["Sin datos", "No hubo registros para reportar", "", mode_label(mode), "", "NO", "", ""])

    start_row = header_row + 1
    for r_index, row_values in enumerate(rows, start=start_row):
        for c_index, value in enumerate(row_values, start=1):
            cell = ws.cell(row=r_index, column=c_index, value=value)
            cell.border = border
            cell.alignment = Alignment(vertical="top", wrap_text=True)
            if c_index == 1:
                cell.font = Font(bold=True)
                if value == "Procesada":
                    cell.fill = PatternFill("solid", fgColor="E7F6ED")
                elif value == "A revisar":
                    cell.fill = PatternFill("solid", fgColor="FFF0CE")
                elif value == "Ignorada":
                    cell.fill = PatternFill("solid", fgColor="EEF1F6")
                elif value == "Error":
                    cell.fill = PatternFill("solid", fgColor="FFE0E0")

    ws.freeze_panes = "A6"
    ws.auto_filter.ref = f"A5:H{start_row + len(rows) - 1}"

    widths = {
        "A": 15,
        "B": 42,
        "C": 28,
        "D": 28,
        "E": 20,
        "F": 12,
        "G": 44,
        "H": 24,
    }
    for col, width in widths.items():
        ws.column_dimensions[col].width = width

    for row_idx in range(1, start_row + len(rows)):
        ws.row_dimensions[row_idx].height = 22
    ws.row_dimensions[1].height = 28
    ws.row_dimensions[5].height = 30

    # Simple summary sheet for quick totals.
    summary = wb.create_sheet("Resumen")
    summary["A1"] = "Resumen de procesamiento"
    summary["A1"].font = Font(bold=True, size=14, color="FFFFFF")
    summary["A1"].fill = title_fill
    summary.merge_cells("A1:B1")
    summary_rows = [
        ("Procesadas", len(processed)),
        ("A revisar", len(review)),
        ("Ignoradas", len(ignored)),
        ("Errores", len(errors)),
        ("Modo", mode_label(mode)),
        ("Fecha", timestamp),
    ]
    for idx, (label, value) in enumerate(summary_rows, start=3):
        summary.cell(row=idx, column=1, value=label).font = Font(bold=True)
        summary.cell(row=idx, column=2, value=value)
        for col in range(1, 3):
            cell = summary.cell(row=idx, column=col)
            cell.border = border
            cell.fill = soft_fill
            cell.alignment = Alignment(vertical="center", wrap_text=True)
    summary.column_dimensions["A"].width = 24
    summary.column_dimensions["B"].width = 42
    summary.freeze_panes = "A3"
    wb._sheets = [summary, ws]

    path.parent.mkdir(parents=True, exist_ok=True)
    wb.save(path)


def create_result_zip(
    job_dir: Path,
    output_dir: Path,
    processed: list[ImageItem],
    review: list[ImageItem],
    ignored: list[str],
    errors: list[str],
    mode: str,
    config: ResizeConfig,
) -> Path:
    report_dir = job_dir / "reportes"
    report_dir.mkdir(exist_ok=True)

    timestamp = datetime.now().strftime("%d/%m/%Y %H:%M:%S")
    baja_lines = []
    for item in review:
        baja_lines.append(
            f"[{timestamp}] {item.original_name} | {item.width}x{item.height} | "
            f"motivo: {review_reason(item.width, item.height, config)} | "
            f"salida esperada {config.output_width}x{config.output_height} | "
            f"criterio aviso: {config_review_label(config)} | "
            f"lectura: {item.dimension_source}"
        )

    if mode == "rename":
        output_line = "Renombrado sin resize. Se conserva formato y tamaño original."
        review_line = "No aplica en modo solo renombrar."
    else:
        output_line = f"Salida: {config_output_label(config)} · calidad {config.jpeg_quality}"
        review_line = f"Criterio revisión: {config_review_label(config)}"

    resumen_lines = [
        f"{APP_NAME} v{VERSION}",
        f"Fecha: {timestamp}",
        f"Modo: {mode_label(mode)}",
        "",
        output_line,
        review_line,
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
            reason = f" | {review_reason(item.width, item.height, config)}" if item.needs_review else ""
            flag = " | REVISAR" if item.needs_review else ""
            dims = f" | {item.width}x{item.height}" if item.width and item.height else ""
            resumen_lines.append(
                f"- {item.original_name} -> {item.output_name}{dims}{flag}{reason}"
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
    create_excel_report(report_dir / "Reporte.xlsx", processed, review, ignored, errors, mode, timestamp, config)

    zip_path = job_dir / "Lea Tools Resultado.zip"
    compression = zipfile.ZIP_STORED if ZIP_COMPRESSION_LEVEL <= 0 else zipfile.ZIP_DEFLATED
    zip_kwargs = {"compression": compression}
    if compression == zipfile.ZIP_DEFLATED:
        zip_kwargs["compresslevel"] = max(1, min(9, ZIP_COMPRESSION_LEVEL))
    with zipfile.ZipFile(zip_path, "w", **zip_kwargs) as zf:
        folder_name = output_zip_folder(mode)
        for file_path in sorted(output_dir.iterdir()):
            if file_path.is_file():
                zf.write(file_path, arcname=f"{folder_name}/{file_path.name}")
        zf.write(report_dir / "Resumen.txt", arcname="Reportes/Resumen.txt")
        zf.write(report_dir / "BajaResolucion.txt", arcname="Reportes/BajaResolucion.txt")
        zf.write(report_dir / "Reporte.xlsx", arcname="Reportes/Reporte.xlsx")

    return zip_path


def cleanup_job(path: Path) -> None:
    try:
        shutil.rmtree(path, ignore_errors=True)
    except Exception:
        pass


def cleanup_stale_jobs() -> None:
    """Clean old temporary jobs so Render/local disk does not fill up."""
    cutoff = datetime.now().timestamp() - (JOB_TTL_MINUTES * 60)
    try:
        for child in TMP_ROOT.iterdir():
            if not child.is_dir():
                continue
            try:
                if child.stat().st_mtime < cutoff:
                    cleanup_job(child)
            except Exception:
                continue
    except Exception:
        pass


def temp_storage_stats() -> dict[str, int | str]:
    """Return lightweight temporary storage stats for /health and /about."""
    active_jobs = 0
    total_bytes = 0
    try:
        if TMP_ROOT.exists():
            for child in TMP_ROOT.iterdir():
                if child.is_dir():
                    active_jobs += 1
                    for file_path in child.rglob("*"):
                        if file_path.is_file():
                            try:
                                total_bytes += file_path.stat().st_size
                            except OSError:
                                continue
    except Exception:
        pass
    return {
        "tmp_root": str(TMP_ROOT),
        "active_jobs": active_jobs,
        "approx_bytes": total_bytes,
        "approx_mb": round(total_bytes / (1024 * 1024), 2),
    }


def cleanup_all_jobs() -> int:
    """Remove every temporary job. Authenticated admin helper for internal support."""
    removed = 0
    try:
        if TMP_ROOT.exists():
            for child in TMP_ROOT.iterdir():
                if child.is_dir():
                    cleanup_job(child)
                    removed += 1
    except Exception:
        pass
    return removed


def preview_lines(lines: list[str], max_items: int = 12) -> list[str]:
    if len(lines) <= max_items:
        return lines
    return lines[:max_items] + [f"... y {len(lines) - max_items} más en Reportes/Resumen.txt"]


def processed_preview_lines(items: list[ImageItem], max_items: int = 12) -> list[str]:
    lines: list[str] = []
    for item in items[:max_items]:
        dims = f" | {item.width}x{item.height}" if item.width and item.height else ""
        flag = " | REVISAR" if item.needs_review else ""
        lines.append(f"{item.original_name} -> {item.output_name}{dims}{flag}")
    if len(items) > max_items:
        lines.append(f"... y {len(items) - max_items} más en Reportes/Resumen.txt")
    return lines


@app.get("/", response_class=HTMLResponse)
async def index(request: Request):
    if not is_authorized(request):
        return auth_redirect()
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
            "max_single_mb": MAX_SINGLE_FILE_MB,
            "max_zip_mb": MAX_ZIP_FILE_MB,
            "jpeg_quality": JPEG_QUALITY,
            "background_color": "#ffffff",
        },
    )


@app.get("/login", response_class=HTMLResponse)
async def login_page(request: Request):
    if is_authorized(request):
        return RedirectResponse(url="/", status_code=303)
    return templates.TemplateResponse(
        "login.html",
        {"request": request, "version": VERSION, "error": "", "auth_source": ACCESS_PASSWORD_SOURCE},
    )


@app.post("/login", response_class=HTMLResponse)
async def login_submit(request: Request, password: str = Form("")):
    if hmac.compare_digest(password, ACCESS_PASSWORD):
        response = RedirectResponse(url="/", status_code=303)
        response.set_cookie(
            key=AUTH_COOKIE_NAME,
            value=auth_token(),
            max_age=AUTH_MAX_AGE_SECONDS,
            httponly=True,
            secure=COOKIE_SECURE,
            samesite=COOKIE_SAMESITE,
        )
        return response

    return templates.TemplateResponse(
        "login.html",
        {"request": request, "version": VERSION, "error": "Clave incorrecta. Revisá la contraseña e intentá de nuevo.", "auth_source": ACCESS_PASSWORD_SOURCE},
        status_code=401,
    )


@app.post("/logout")
async def logout():
    response = RedirectResponse(url="/login", status_code=303)
    response.delete_cookie(AUTH_COOKIE_NAME)
    return response


@app.get("/health")
async def health():
    try:
        mode, cmd, _env = get_imagemagick_command()
        return {
            "ok": True,
            "app": APP_NAME,
            "version": VERSION,
            "release": "stable",
            "imagemagick": mode,
            "command": cmd,
            "password_source": ACCESS_PASSWORD_SOURCE,
            "password_from_environment": ACCESS_PASSWORD_SOURCE != "default",
            "limits": {
                "max_files": MAX_FILES,
                "max_total_upload_mb": MAX_TOTAL_UPLOAD_MB,
                "max_single_file_mb": MAX_SINGLE_FILE_MB,
                "max_zip_file_mb": MAX_ZIP_FILE_MB,
                "practical_total_warning_mb": PRACTICAL_TOTAL_WARNING_MB,
                "practical_zip_warning_mb": PRACTICAL_ZIP_WARNING_MB,
                "job_ttl_minutes": JOB_TTL_MINUTES,
                "magick_memory_limit_mb": MAGICK_MEMORY_LIMIT_MB,
                "magick_map_limit_mb": MAGICK_MAP_LIMIT_MB,
                "magick_disk_limit_mb": MAGICK_DISK_LIMIT_MB,
                "magick_thread_limit": MAGICK_THREAD_LIMIT,
                "zip_compression_level": ZIP_COMPRESSION_LEVEL,
                "allowed_extensions": sorted(ALLOWED_UPLOAD_EXTENSIONS),
            },
            "temp_storage": temp_storage_stats(),
            "cookie_secure": COOKIE_SECURE,
        }
    except Exception as exc:  # noqa: BLE001
        return JSONResponse(status_code=500, content={"ok": False, "error": str(exc)})


@app.get("/about", response_class=HTMLResponse)
async def about_page(request: Request):
    if not is_authorized(request):
        return auth_redirect()
    try:
        mode, cmd, _env = get_imagemagick_command()
        im_status = "OK"
        im_command = cmd
        im_mode = mode
    except Exception as exc:  # noqa: BLE001
        im_status = humanize_exception(exc)
        im_command = "No disponible"
        im_mode = "No disponible"

    return templates.TemplateResponse(
        "about.html",
        {
            "request": request,
            "version": VERSION,
            "app_name": APP_NAME,
            "imagemagick_status": im_status,
            "imagemagick_mode": im_mode,
            "imagemagick_command": im_command,
            "max_files": MAX_FILES,
            "max_mb": MAX_TOTAL_UPLOAD_MB,
            "max_single_mb": MAX_SINGLE_FILE_MB,
            "max_zip_mb": MAX_ZIP_FILE_MB,
            "practical_total_warning_mb": PRACTICAL_TOTAL_WARNING_MB,
            "practical_zip_warning_mb": PRACTICAL_ZIP_WARNING_MB,
            "job_ttl_minutes": JOB_TTL_MINUTES,
            "magick_memory_limit_mb": MAGICK_MEMORY_LIMIT_MB,
            "magick_map_limit_mb": MAGICK_MAP_LIMIT_MB,
            "magick_disk_limit_mb": MAGICK_DISK_LIMIT_MB,
            "magick_thread_limit": MAGICK_THREAD_LIMIT,
            "zip_compression_level": ZIP_COMPRESSION_LEVEL,
            "temp_storage": temp_storage_stats(),
            "password_source": ACCESS_PASSWORD_SOURCE,
            "password_from_environment": ACCESS_PASSWORD_SOURCE != "default",
            "cookie_secure": COOKIE_SECURE,
            "output_width": OUTPUT_WIDTH,
            "output_height": OUTPUT_HEIGHT,
            "min_long": MIN_LONG_SIDE,
            "min_short": MIN_SHORT_SIDE,
            "jpeg_quality": JPEG_QUALITY,
        },
    )


@app.get("/manual", response_class=HTMLResponse)
async def manual_page(request: Request):
    if not is_authorized(request):
        return auth_redirect()
    return templates.TemplateResponse(
        "manual.html",
        {
            "request": request,
            "version": VERSION,
            "output_width": OUTPUT_WIDTH,
            "output_height": OUTPUT_HEIGHT,
            "min_long": MIN_LONG_SIDE,
            "min_short": MIN_SHORT_SIDE,
            "max_files": MAX_FILES,
            "max_mb": MAX_TOTAL_UPLOAD_MB,
            "max_single_mb": MAX_SINGLE_FILE_MB,
            "max_zip_mb": MAX_ZIP_FILE_MB,
            "practical_total_warning_mb": PRACTICAL_TOTAL_WARNING_MB,
            "practical_zip_warning_mb": PRACTICAL_ZIP_WARNING_MB,
        },
    )


@app.post("/admin/cleanup")
async def admin_cleanup(request: Request):
    if not is_authorized(request):
        return JSONResponse(status_code=401, content={"ok": False, "error": "Acceso no autorizado."})
    removed = cleanup_all_jobs()
    return {"ok": True, "removed_jobs": removed, "temp_storage": temp_storage_stats()}


@app.get("/sample-package")
async def sample_package(request: Request):
    if not is_authorized(request):
        return auth_redirect()

    sample_path = BASE_DIR / "samples" / "paquete_prueba_lea_tools.zip"
    if not sample_path.exists():
        return JSONResponse(status_code=404, content={"ok": False, "error": "Paquete de prueba no disponible en esta versión."})
    return FileResponse(path=sample_path, media_type="application/zip", filename="paquete_prueba_lea_tools.zip")



def process_job_background(
    job_dir: Path,
    output_dir: Path,
    items: list[ImageItem],
    ignored: list[str],
    mode: str,
    config: ResizeConfig,
) -> None:
    """Run heavy ImageMagick work outside the upload request.

    This avoids browser/proxy timeouts on big batches, especially in Render.
    """
    try:
        append_job_event(job_dir, "job", "Iniciando procesamiento en segundo plano", total=len(items), mode=mode)
        def progress(index: int, total: int, filename: str) -> None:
            write_job_status(job_dir, {
                "ok": True,
                "state": "running",
                "stage": "imagenes",
                "message": f"Procesando {index}/{total}",
                "current_file": filename,
                "current": index,
                "total": total,
            })

        append_job_event(job_dir, "queue", "Trabajo encolado para procesamiento", items=len(items), ignored=len(ignored))
        write_job_status(job_dir, {
            "ok": True,
            "state": "running",
            "stage": "imagenes",
            "message": "Procesando imágenes en servidor...",
            "current": 0,
            "total": len(items),
        })

        append_job_event(job_dir, "process", "Procesando imágenes con ImageMagick/copia", total=len(items))
        processed, review, errors = process_items(items, output_dir, mode, config, progress_callback=progress)
        append_job_event(job_dir, "process", "Procesamiento de imágenes terminado", processed=len(processed), review=len(review), errors=len(errors))
        write_job_status(job_dir, {
            "ok": True,
            "state": "running",
            "stage": "reportes",
            "message": "Generando reportes y ZIP final...",
            "current": len(items),
            "total": len(items),
        })
        append_job_event(job_dir, "zip", "Generando ZIP final y reportes")
        create_result_zip(job_dir, output_dir, processed, review, ignored, errors, mode, config)
        append_job_event(job_dir, "zip", "ZIP final generado")

        review_preview = [
            f"{item.original_name} -> {item.output_name} | {item.width}x{item.height} | {review_reason(item.width, item.height, config)}"
            for item in review
        ]

        write_job_status(job_dir, {
            "ok": True,
            "state": "done",
            "message": "ZIP listo",
            "job_id": job_dir.name,
            "version": VERSION,
            "mode": mode,
            "mode_label": mode_label(mode),
            "config_label": "Renombrado sin resize" if mode == "rename" else config_output_label(config),
            "review_label": "No aplica" if mode == "rename" else config_review_label(config),
            "processed": len(processed),
            "review": len(review),
            "ignored": len(ignored),
            "errors": len(errors),
            "processed_preview": processed_preview_lines(processed),
            "review_preview": preview_lines(review_preview),
            "ignored_preview": preview_lines(ignored),
            "errors_preview": preview_lines(errors),
            "downloads": {
                "zip": f"/download/{job_dir.name}/zip",
                "resumen": f"/download/{job_dir.name}/resumen",
                "baja": f"/download/{job_dir.name}/baja",
                "reporte": f"/download/{job_dir.name}/reporte",
            },
            "expires_minutes": JOB_TTL_MINUTES,
            "availability_note": "El resultado es temporal. Descargalo al finalizar; si Render duerme o reinicia, puede dejar de estar disponible.",
            "server_limits": {
                "max_files": MAX_FILES,
                "max_total_upload_mb": MAX_TOTAL_UPLOAD_MB,
                "max_single_file_mb": MAX_SINGLE_FILE_MB,
                "max_zip_file_mb": MAX_ZIP_FILE_MB,
                "magick_memory_limit_mb": MAGICK_MEMORY_LIMIT_MB,
                "magick_map_limit_mb": MAGICK_MAP_LIMIT_MB,
                "magick_disk_limit_mb": MAGICK_DISK_LIMIT_MB,
                "magick_thread_limit": MAGICK_THREAD_LIMIT,
            },
        })
    except Exception as exc:  # noqa: BLE001
        append_job_event(job_dir, "error", humanize_exception(exc))
        write_job_status(job_dir, {
            "ok": False,
            "state": "error",
            "message": humanize_exception(exc),
            "error": humanize_exception(exc),
        })


@app.post("/process")
async def process(
    request: Request,
    background_tasks: BackgroundTasks,
    files: List[UploadFile] = File(...),
    mode: str = Form("resize"),
    output_width: int = Form(OUTPUT_WIDTH),
    output_height: int = Form(OUTPUT_HEIGHT),
    min_long_side: int = Form(MIN_LONG_SIDE),
    min_short_side: int = Form(MIN_SHORT_SIDE),
    jpeg_quality: int = Form(int(JPEG_QUALITY)),
    background_color: str = Form("white"),
    sort_order: str = Form("name"),
):
    if not is_authorized(request):
        return JSONResponse(status_code=401, content={"ok": False, "error": "Acceso no autorizado. Volvé a ingresar la clave."})

    if mode not in {"resize", "rename", "rename_resize"}:
        return JSONResponse(status_code=400, content={"ok": False, "error": "Modo inválido."})

    if sort_order not in {"name", "folder", "size"}:
        sort_order = "name"

    config = build_resize_config(output_width, output_height, min_long_side, min_short_side, jpeg_quality, background_color)

    cleanup_stale_jobs()

    job_id = uuid.uuid4().hex
    job_dir = TMP_ROOT / job_id
    input_dir = job_dir / "input"
    output_dir = job_dir / "output"
    input_dir.mkdir(parents=True, exist_ok=True)
    output_dir.mkdir(parents=True, exist_ok=True)

    ignored: list[str] = []

    try:
        append_job_event(job_dir, "request", "Solicitud recibida", files=len(files), mode=mode)
        # Resize modes need ImageMagick. Rename-only can work by copying files.
        if mode != "rename":
            get_imagemagick_command()

        items = await save_uploads(files, input_dir, ignored, job_dir=job_dir)
        if not items:
            raise ProcessingError("No se recibieron imágenes válidas para procesar.")

        append_job_event(job_dir, "prepare", f"Asignando nombres de salida", items=len(items), sort_order=sort_order)
        items = assign_output_names(items, mode, ignored, sort_order)
        if not items:
            raise ProcessingError("No quedaron imágenes válidas para el modo seleccionado.")

        write_job_status(job_dir, {
            "ok": True,
            "state": "queued",
            "stage": "preparacion",
            "message": "Tanda recibida. Preparando procesamiento...",
            "job_id": job_id,
            "version": VERSION,
            "current": 0,
            "total": len(items),
        })
        background_tasks.add_task(process_job_background, job_dir, output_dir, items, ignored, mode, config)

        return {
            "ok": True,
            "queued": True,
            "job_id": job_id,
            "version": VERSION,
            "message": "Tanda recibida. Procesando en segundo plano...",
            "status_url": f"/job/{job_id}/status",
            "total": len(items),
            "ignored": len(ignored),
            "expires_minutes": JOB_TTL_MINUTES,
        }
    except ProcessingError as exc:
        cleanup_job(job_dir)
        return JSONResponse(status_code=400, content={"ok": False, "error": humanize_exception(exc)})
    except Exception as exc:  # noqa: BLE001
        cleanup_job(job_dir)
        return JSONResponse(status_code=500, content={"ok": False, "error": f"Error procesando imágenes: {humanize_exception(exc)}"})



@app.get("/job/{job_id}/status")
async def job_status(request: Request, job_id: str):
    if not is_authorized(request):
        return JSONResponse(status_code=401, content={"ok": False, "error": "Acceso no autorizado."})
    if not re.fullmatch(r"[a-f0-9]{32}", job_id):
        return JSONResponse(status_code=404, content={"ok": False, "error": "Trabajo no encontrado."})
    job_dir = TMP_ROOT / job_id
    status = read_job_status(job_dir)
    if not status:
        return JSONResponse(status_code=404, content={"ok": False, "error": "Trabajo no encontrado o expirado."})
    return status



@app.get("/job/{job_id}/debug")
async def job_debug(request: Request, job_id: str):
    """Per-job debug helper for cases where platform logs are too quiet."""
    if not is_authorized(request):
        return JSONResponse(status_code=401, content={"ok": False, "error": "Acceso no autorizado."})
    if not re.fullmatch(r"[a-f0-9]{32}", job_id):
        return JSONResponse(status_code=404, content={"ok": False, "error": "Trabajo no encontrado."})
    job_dir = TMP_ROOT / job_id
    status = read_job_status(job_dir)
    return {
        "ok": status is not None,
        "job_id": job_id,
        "exists": job_dir.exists(),
        "status": status,
        "events": read_job_events(job_dir, limit=80),
        "temp_storage": temp_storage_stats(),
        "limits": {
            "max_total_upload_mb": MAX_TOTAL_UPLOAD_MB,
            "max_zip_file_mb": MAX_ZIP_FILE_MB,
            "practical_total_warning_mb": PRACTICAL_TOTAL_WARNING_MB,
            "practical_zip_warning_mb": PRACTICAL_ZIP_WARNING_MB,
            "magick_memory_limit_mb": MAGICK_MEMORY_LIMIT_MB,
            "magick_map_limit_mb": MAGICK_MAP_LIMIT_MB,
            "magick_disk_limit_mb": MAGICK_DISK_LIMIT_MB,
            "magick_thread_limit": MAGICK_THREAD_LIMIT,
        },
    }


@app.get("/job/{job_id}/availability")
async def job_availability(request: Request, job_id: str, kind: str = "zip"):
    """Lightweight check before download.

    This gives the frontend a friendly message if a coworker comes back later
    and Render already restarted/cleaned the temporary result.
    """
    if not is_authorized(request):
        return JSONResponse(status_code=401, content={"ok": False, "error": "Acceso no autorizado. Volvé a ingresar la clave."})
    if not re.fullmatch(r"[a-f0-9]{32}", job_id):
        return JSONResponse(status_code=404, content={"ok": False, "error": "Resultado no encontrado."})
    job_dir = TMP_ROOT / job_id
    status = read_job_status(job_dir)
    if not status:
        return JSONResponse(
            status_code=404,
            content={
                "ok": False,
                "available": False,
                "reason": "expired_or_restarted",
                "error": "El resultado ya no está disponible. Es posible que haya expirado, se haya limpiado o que el servidor haya reiniciado. Volvé a procesar la tanda.",
            },
        )
    if status.get("state") != "done":
        return JSONResponse(
            status_code=409,
            content={
                "ok": False,
                "available": False,
                "reason": "not_ready",
                "error": "El resultado todavía no está listo para descargar.",
                "state": status.get("state"),
            },
        )
    paths = {
        "zip": job_dir / "Lea Tools Resultado.zip",
        "resumen": job_dir / "reportes" / "Resumen.txt",
        "baja": job_dir / "reportes" / "BajaResolucion.txt",
        "reporte": job_dir / "reportes" / "Reporte.xlsx",
    }
    if kind not in paths:
        return JSONResponse(status_code=404, content={"ok": False, "available": False, "error": "Descarga inválida."})
    path = paths[kind]
    if not path.exists():
        return JSONResponse(
            status_code=404,
            content={
                "ok": False,
                "available": False,
                "reason": "missing_file",
                "error": "El archivo de descarga ya no está disponible. Volvé a procesar la tanda.",
            },
        )
    return {
        "ok": True,
        "available": True,
        "kind": kind,
        "job_id": job_id,
        "size_bytes": path.stat().st_size,
        "expires_minutes": JOB_TTL_MINUTES,
        "message": "Resultado disponible.",
    }


@app.get("/download/{job_id}/{kind}")
async def download_result(request: Request, job_id: str, kind: str):
    if not is_authorized(request):
        return auth_redirect()

    if not re.fullmatch(r"[a-f0-9]{32}", job_id):
        return JSONResponse(status_code=404, content={"ok": False, "error": "Resultado no encontrado."})

    job_dir = TMP_ROOT / job_id
    paths = {
        "zip": (job_dir / "Lea Tools Resultado.zip", "application/zip", "Lea Tools Resultado.zip"),
        "resumen": (job_dir / "reportes" / "Resumen.txt", "text/plain; charset=utf-8", "Resumen.txt"),
        "baja": (job_dir / "reportes" / "BajaResolucion.txt", "text/plain; charset=utf-8", "BajaResolucion.txt"),
        "reporte": (job_dir / "reportes" / "Reporte.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Reporte.xlsx"),
    }
    if kind not in paths:
        return JSONResponse(status_code=404, content={"ok": False, "error": "Descarga inválida."})

    path, media_type, filename = paths[kind]
    if not path.exists():
        return JSONResponse(
            status_code=404,
            content={
                "ok": False,
                "error": "El resultado ya no está disponible. Puede haber expirado o el servidor pudo haber reiniciado. Procesá la tanda otra vez.",
            },
        )

    return FileResponse(path=path, media_type=media_type, filename=filename)
