from __future__ import annotations

import json
import os
import uuid
from pathlib import Path

from flask import Flask, jsonify, request, send_from_directory
from werkzeug.utils import secure_filename

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
UPLOAD_DIR = BASE_DIR / "uploads"
PATIENTS_FILE = DATA_DIR / "patients.json"

ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"}

DATA_DIR.mkdir(parents=True, exist_ok=True)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

if not PATIENTS_FILE.exists():
    PATIENTS_FILE.write_text("[]", encoding="utf-8")

app = Flask(__name__, static_folder=str(BASE_DIR), static_url_path="")


def _read_patients() -> list:
    try:
        content = PATIENTS_FILE.read_text(encoding="utf-8")
        data = json.loads(content)
        if isinstance(data, list):
            return data
        return []
    except Exception:
        return []


def _write_patients(data: list) -> None:
    PATIENTS_FILE.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


@app.get("/api/patients")
def get_patients():
    return jsonify(_read_patients())


@app.put("/api/patients")
def put_patients():
    payload = request.get_json(silent=True)
    if not isinstance(payload, list):
        return jsonify({"error": "Payload invalide"}), 400

    _write_patients(payload)
    return jsonify({"ok": True})


@app.post("/api/upload")
def upload_image():
    if "file" not in request.files:
        return jsonify({"error": "Fichier manquant"}), 400

    file = request.files["file"]
    if not file or not file.filename:
        return jsonify({"error": "Nom de fichier invalide"}), 400

    original = secure_filename(file.filename)
    ext = Path(original).suffix.lower()

    if ext not in ALLOWED_EXTENSIONS:
        return jsonify({"error": "Extension non supportee"}), 400

    unique_name = f"{uuid.uuid4().hex}{ext}"
    target = UPLOAD_DIR / unique_name
    file.save(target)

    return jsonify({"url": f"/uploads/{unique_name}", "filename": unique_name})


@app.get("/uploads/<path:filename>")
def serve_upload(filename: str):
    return send_from_directory(UPLOAD_DIR, filename)


@app.get("/")
def root():
    return send_from_directory(BASE_DIR, "index.html")


@app.get("/<path:filename>")
def static_files(filename: str):
    target = BASE_DIR / filename
    if target.is_file():
        return send_from_directory(BASE_DIR, filename)
    return send_from_directory(BASE_DIR, "index.html")


if __name__ == "__main__":
    port = int(os.getenv("PORT", "5500"))
    app.run(host="127.0.0.1", port=port, debug=True)
