"""Files, only inside the folders the user allowed."""

from pathlib import Path

from .config import Refused

LIMIT = 40_000


class Files:
    def __init__(self, folders: list[str]):
        self.roots = [Path(f).expanduser().resolve() for f in folders]

    def inside(self, raw: str, *, must_exist: bool = True) -> Path:
        """Resolve a path (following links) and refuse anything outside the allowed folders."""
        path = Path(raw).expanduser()
        if not path.is_absolute():
            path = next((r / raw for r in self.roots if (r / raw).exists()), (self.roots[0] / raw) if self.roots else path)
        path = path.resolve()
        if not any(path.is_relative_to(r) for r in self.roots):
            raise Refused("That path is outside the folders you allowed.")
        if must_exist and not path.exists():
            raise Refused("That file does not exist.")
        return path

    @staticmethod
    def describe(path: Path) -> dict:
        folder = path.is_dir()
        return {"path": str(path), "folder": folder, "size": None if folder else path.stat().st_size}

    def list(self, path: str = "") -> dict:
        if not path:
            return {"items": [{"path": str(r), "folder": True, "size": None} for r in self.roots]}
        folder = self.inside(path)
        if not folder.is_dir():
            raise Refused("That is a file, not a folder.")
        items = sorted((p for p in folder.iterdir() if not p.name.startswith(".") and p.exists()), key=lambda p: (p.is_file(), p.name.lower()))
        return {"items": [self.describe(p) for p in items[:200]], "more": len(items) > 200}

    def find(self, name: str) -> dict:
        found, looked = [], 0
        for root in self.roots:
            for path in root.rglob("*"):
                looked += 1
                if name.lower() in path.name.lower() and not path.is_symlink():
                    found.append(self.describe(path))
                if len(found) >= 50 or looked >= 100_000:
                    return {"items": found, "more": True}
        return {"items": found, "more": False}

    def read(self, path: str) -> dict:
        file = self.inside(path)
        if not file.is_file():
            raise Refused("That is a folder, not a file.")
        if file.stat().st_size > 30_000_000:
            raise Refused("That file is larger than 30 MB.")
        try:
            if file.suffix.lower() == ".pdf":
                from pypdf import PdfReader

                text = "\n\n".join(p.extract_text() or "" for p in PdfReader(file).pages[:200])
            elif file.suffix.lower() == ".docx":
                from docx import Document

                text = "\n".join(p.text for p in Document(file).paragraphs)
            else:
                data = file.read_bytes()
                if b"\x00" in data[:4096]:
                    raise Refused("That is not a text, PDF or Word file.")
                text = data.decode("utf-8", "replace")
        except Refused:
            raise
        except Exception as exc:  # noqa: BLE001 - damaged files raise many different errors
            raise Refused("That file could not be read. It may be damaged or password-protected.") from exc
        return {"path": str(file), "text": text[:LIMIT], "cut": len(text) > LIMIT}

    def write(self, path: str, content: str) -> dict:
        file = self.inside(path, must_exist=False)
        if file.is_dir() or not file.parent.is_dir():
            raise Refused("The folder for that file does not exist.")
        file.write_text(content, "utf-8")
        return self.describe(file)

    def move(self, source: str, destination: str) -> dict:
        old, new = self.inside(source), self.inside(destination, must_exist=False)
        if old in self.roots:
            raise Refused("An allowed folder itself can't be moved.")
        if new.is_dir():
            new = new / old.name
        if new.exists() or not new.parent.is_dir():
            raise Refused("The destination already exists, or its folder does not.")
        old.rename(new)
        return self.describe(new)

    def delete(self, path: str) -> dict:
        from send2trash import send2trash

        file = self.inside(path)
        if file in self.roots or file.is_dir():
            raise Refused("Mark deletes single files only, not folders.")
        try:
            send2trash(str(file))
        except OSError as exc:
            raise Refused("The file could not be moved to the recycle bin.") from exc
        if file.exists():
            raise Refused("The file is still there.")
        return {"path": str(file)}
