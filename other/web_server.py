import http.server
import socketserver
import os

PORT = 8000
TARGET_DIR = "server_public"  # 公開したいサブフォルダ

os.chdir(TARGET_DIR)

Handler = http.server.SimpleHTTPRequestHandler

with socketserver.TCPServer(("", PORT), Handler) as httpd:
    print(f"Serving {os.getcwd()} at port {PORT}")
    httpd.serve_forever()
