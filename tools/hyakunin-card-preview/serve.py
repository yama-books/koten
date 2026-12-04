"""Loopback-only HTTP backend for the Tailscale Hyakunin device preview."""

import argparse
import gzip
import io
import re
from functools import lru_cache, partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


PREFIX = "/100-finish"
COMPRESSIBLE = {".json", ".js", ".css", ".svg", ".html"}
HASHED_ASSET = re.compile(r"/assets/[^/]+-[\w-]{8}\.[^.]+$")


@lru_cache(maxsize=24)
def compressed_file(path: Path, modified_ns: int) -> bytes:
    # The modification time is part of the cache key.
    return gzip.compress(path.read_bytes(), compresslevel=5, mtime=0)


def accepts_gzip(value: str) -> bool:
    for token in value.split(","):
        name, _, options = token.strip().partition(";")
        if name.strip().lower() == "gzip":
            match = re.search(r"(?:^|;)\s*q\s*=\s*([0-9.]+)", options, re.IGNORECASE)
            try:
                return not match or 0 < float(match.group(1)) <= 1
            except ValueError:
                return False
    return False


class PreviewHandler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".woff2": "font/woff2",
        ".webmanifest": "application/manifest+json",
        ".js": "text/javascript",
    }

    def asset_path(self, path: str) -> str:
        path = urlsplit(path).path
        if path == PREFIX or path.startswith(PREFIX + "/"):
            return path[len(PREFIX):] or "/"
        return path

    def translate_path(self, path: str) -> str:
        return super().translate_path(self.asset_path(path))

    def list_directory(self, path: str):
        self.send_error(404)
        return None

    def end_headers(self):
        path = self.asset_path(self.path)
        if Path(path).suffix in COMPRESSIBLE or path.endswith("/"):
            self.send_header("Vary", "Accept-Encoding")
        if getattr(self, "status", None) in (200, 304) and HASHED_ASSET.search(path):
            self.send_header("Cache-Control", "private, max-age=31536000, immutable")
        else:
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def send_response(self, code, message=None):
        self.status = code
        super().send_response(code, message)

    def send_head(self):
        path = Path(self.translate_path(self.path))
        if path.suffix not in COMPRESSIBLE or not accepts_gzip(self.headers.get("Accept-Encoding", "")):
            return super().send_head()
        try:
            metadata = path.stat()
            if metadata.st_size < 1024 or not path.is_file():
                return super().send_head()
            payload = compressed_file(path, metadata.st_mtime_ns)
        except OSError:
            return super().send_head()
        self.send_response(200)
        self.send_header("Content-Type", self.guess_type(str(path)))
        self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        return io.BytesIO(payload)



class PreviewServer(ThreadingHTTPServer):
    # Browsers can request many font subsets at once through the proxy.
    request_queue_size = 128


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", type=Path, required=True)
    parser.add_argument("--port", type=int, default=8796)
    args = parser.parse_args()
    directory = args.directory.resolve(strict=True)
    if not (directory / "index.html").is_file():
        parser.error("the preview index.html is missing")
    handler = partial(PreviewHandler, directory=str(directory))
    with PreviewServer(("127.0.0.1", args.port), handler) as server:
        server.serve_forever()
