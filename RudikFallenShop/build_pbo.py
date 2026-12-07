from __future__ import annotations

import hashlib
import shutil
import struct
from pathlib import Path


ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "PboSrc"
OUTPUT = ROOT / "dist" / "@RudikFallenShop" / "addons" / "RudikFallenShop.pbo"
DIST_ROOT = ROOT / "dist" / "@RudikFallenShop"
PREFIX = "RudikFallenShop"
VERS = b"sreV"  # PBO's little-endian 0x56657273 properties marker.


def cstring(value: str) -> bytes:
    return value.encode("utf-8") + b"\0"


def write_pbo() -> list[tuple[str, bytes]]:
    files = [path for path in SOURCE.rglob("*") if path.is_file()]
    if not files:
        raise SystemExit(f"No source files found in {SOURCE}")

    entries = []
    for path in sorted(files):
        relative = path.relative_to(SOURCE).as_posix().replace("/", "\\")
        if ".." in Path(relative).parts:
            raise SystemExit(f"Invalid PBO entry path: {relative}")
        entries.append((relative, path.read_bytes()))

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(ROOT / "mod.cpp", DIST_ROOT / "mod.cpp")
    with OUTPUT.open("wb") as archive:
        # Optional properties header. It declares the virtual PBO prefix.
        archive.write(b"\0" + VERS + struct.pack("<4I", 0, 0, 0, 0))
        archive.write(cstring("prefix"))
        archive.write(cstring(PREFIX))
        archive.write(b"\0")

        # Directory table. Files are stored uncompressed after the table.
        for name, data in entries:
            archive.write(cstring(name))
            archive.write(struct.pack("<5I", 0, len(data), 0, 0, len(data)))
        archive.write(b"\0" + bytes(20))
        for _, data in entries:
            archive.write(data)

    verify_pbo(OUTPUT, entries)
    return entries


def verify_pbo(path: Path, expected: list[tuple[str, bytes]]) -> None:
    blob = path.read_bytes()
    cursor = 0

    def read_cstring() -> str:
        nonlocal cursor
        end = blob.find(b"\0", cursor)
        if end < 0:
            raise ValueError("Unterminated PBO header string")
        value = blob[cursor:end].decode("utf-8")
        cursor = end + 1
        return value

    # Read the properties record and its strings.
    if read_cstring() != "":
        raise ValueError("Missing PBO properties record")
    marker = blob[cursor:cursor + 4]
    cursor += 4
    if marker != VERS:
        raise ValueError("Invalid PBO properties marker")
    cursor += 16  # Four remaining zero-valued fields.
    properties = []
    while True:
        value = read_cstring()
        if not value:
            break
        properties.append(value)
    if properties != ["prefix", PREFIX]:
        raise ValueError(f"Unexpected PBO properties: {properties}")

    headers = []
    while True:
        name = read_cstring()
        fields = struct.unpack_from("<5I", blob, cursor)
        cursor += 20
        if not name:
            if any(fields):
                raise ValueError("Invalid PBO directory terminator")
            break
        method, original_size, _reserved, _timestamp, data_size = fields
        if method != 0 or original_size != data_size:
            raise ValueError(f"Unexpected PBO compression fields for {name}")
        headers.append((name, data_size))

    actual = []
    for name, data_size in headers:
        actual.append((name, blob[cursor:cursor + data_size]))
        cursor += data_size
    if actual != expected:
        raise ValueError("Packed file contents did not match the source files")
    if cursor != len(blob):
        raise ValueError("Unexpected trailing bytes in PBO")


if __name__ == "__main__":
    packed = write_pbo()
    digest = hashlib.sha256(OUTPUT.read_bytes()).hexdigest()
    print(f"Packed and verified {len(packed)} files: {OUTPUT}")
    print(f"SHA-256: {digest}")
