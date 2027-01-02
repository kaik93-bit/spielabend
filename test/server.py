# Lokaler Testserver: python test/server.py, dann http://localhost:8123
# Der einfache "python -m http.server" lässt den Browser alte Spieldateien behalten. Dieser hier liefert immer den neuesten Stand.
import functools
import http.server
import io
import pathlib
import re
import socket
import sys
import threading
import time


# Der Browser hebt nachgeladene Dateien trotz Strg+F5 auf. Darum bekommt jede Adresse eine Nummer, die bei jedem Start neu ist.
NUMMER = str(int(time.time())).encode()
JS = re.compile(rb"""((?:\bfrom\s*|\bimport\s*\(?\s*)(['"])\.{1,2}/[^'"?]+\.js)(?=\2)""")
HTML = re.compile(rb"""((?:src|href)=(['"])(?!https?:|//)[^'"?]+\.(?:js|css))(?=\2)""")


class Immer_neu(http.server.SimpleHTTPRequestHandler):
    def send_head(self):
        pfad = pathlib.Path(self.translate_path(self.path))
        if pfad.is_dir() and self.path.split('?')[0].endswith('/'):
            pfad /= 'index.html'
        regel = {'.js': JS, '.html': HTML}.get(pfad.suffix)
        if not regel or not pfad.is_file():
            del self.headers['If-Modified-Since']  # nie "unverändert" antworten
            return super().send_head()
        inhalt = regel.sub(rb'\1?v=' + NUMMER, pfad.read_bytes())
        self.send_response(200)
        self.send_header('Content-Type', self.guess_type(str(pfad)))
        self.send_header('Content-Length', str(len(inhalt)))
        self.end_headers()
        return io.BytesIO(inhalt)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


class Server(http.server.ThreadingHTTPServer):
    allow_reuse_address = False  # läuft schon einer, soll es auffallen
    request_queue_size = 128  # sonst gehen bei vielen Dateien auf einmal welche verloren


class Server6(Server):
    address_family = socket.AF_INET6


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
    ordner = str(pathlib.Path(__file__).resolve().parent.parent)
    seite = functools.partial(Immer_neu, directory=ordner)
    haupt = Server(('127.0.0.1', port), seite)
    try:  # Browser fragen bei "localhost" oft zuerst hier
        threading.Thread(target=Server6(('::1', port), seite).serve_forever, daemon=True).start()
    except OSError:
        pass
    print(f'Kellerkinder: http://localhost:{port}', flush=True)
    haupt.serve_forever()
