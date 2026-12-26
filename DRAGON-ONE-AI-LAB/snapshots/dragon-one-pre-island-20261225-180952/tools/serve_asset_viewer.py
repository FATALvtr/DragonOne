import http.server
import socketserver
import os

ROOT = r"D:\DRAGON-ONE"
PORT = 8765

os.chdir(ROOT)

class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        print("[Asset Viewer]", *args)

with socketserver.TCPServer(("127.0.0.1", PORT), Handler) as server:
    print("=" * 45)
    print("DRAGON ONE ASSET VIEWER")
    print("Servidor iniciado!")
    print(f"http://127.0.0.1:{PORT}/tools/asset_viewer.html")
    print("Pressione CTRL+C para encerrar.")
    print("=" * 45)
    server.serve_forever()
