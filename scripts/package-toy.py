"""Build and verify the standalone Bilibili Toy upload, using only Python 3."""
import argparse
import io
from pathlib import Path
import re
import zipfile


ROOT = Path(__file__).resolve().parents[1]
ENTRY = ROOT / 'release/toy/index.html'
PACKAGE = ROOT / 'release/infinity-toy.zip'


def validate(html: bytes) -> None:
    if not 0 < len(html) <= 1_000_000:
        raise SystemExit(f'Invalid uncompressed entry size: {len(html)} bytes')
    source = html.decode('utf-8')
    if 'infinity-increment.toy.' not in source or '<div id="root"' not in source:
        raise SystemExit('Not the Toy build. Use npm run build:toy.')
    for pattern in (
        r'<(?:script|link|img)\b[^>]*\b(?:src|href)=["\'](?!data:)',
        r'url\(\s*["\']?(?!data:)[./a-zA-Z0-9_-]',
        r'\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon)\s*\(',
        r'serviceWorker|/api/leaderboard|__TAURI|render_game_to_text|advanceTime',
        r'<textarea|<input [^>]*type=["\']?(?:text|search)|存档码|昵称',
    ):
        match = re.search(pattern, source, re.IGNORECASE)
        if match:
            raise SystemExit(f'Unexpected reference in Toy entry: {match.group()[:120]}')


def verify(archive: bytes, html: bytes) -> None:
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        if z.namelist() != ['index.html'] or z.getinfo('index.html').file_size != len(html):
            raise SystemExit('Expected a single, up-to-date index.html at the ZIP root')
        if z.read('index.html') != html:
            raise SystemExit('Archive differs from release/toy/index.html')


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Inspect the existing ZIP without writing')
    args = parser.parse_args()
    html = ENTRY.read_bytes()
    validate(html)
    if not args.check:
        data = io.BytesIO()
        with zipfile.ZipFile(data, 'w') as z:
            entry = zipfile.ZipInfo('index.html')  # Fixed timestamp for reproducible builds
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            z.writestr(entry, html, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
        verify(data.getvalue(), html)
        PACKAGE.write_bytes(data.getvalue())
    verify(PACKAGE.read_bytes(), html)
    print(f'{PACKAGE.relative_to(ROOT)}  {PACKAGE.stat().st_size:,} bytes  index.html {len(html):,} bytes')


if __name__ == '__main__':
    main()
