"""Serve only the mobile HTML prototype, without a database or third-party services."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
FILES = {
    '/salary-engine.js': ('app/frontend/js/salary-engine.js', 'text/javascript'),
    '/ui.js': ('app/frontend/js/ui.js', 'text/javascript'),
}
for name, mime in [('index.html', 'text/html'), ('frame.html', 'text/html'), ('frame.css', 'text/css'), ('motion.css', 'text/css'), ('motion.js', 'text/javascript'), ('review.css', 'text/css'), ('review.js', 'text/javascript'), ('mobile.css', 'text/css'), ('mobile.js', 'text/javascript'), ('model.js', 'text/javascript'), ('policy-snapshot.js', 'text/javascript')]:
    FILES['/mobile-demo/' + name] = ('app/frontend/mobile/' + name, mime)
FILES['/mobile-demo/interaction-qa'] = ('docs/qa/MOBILE_INTERACTION_QA.md', 'text/plain')
for route in ('/', '/mobile-demo', '/mobile-demo/'):
    FILES[route] = FILES['/mobile-demo/index.html']


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        route = urlparse(self.path).path
        if route == '/brand/wordmark.svg':
            content = b'<svg xmlns="http://www.w3.org/2000/svg" width="300" height="44" viewBox="0 0 300 44"><text x="0" y="31" fill="#245bcc" font-family="Arial,sans-serif" font-size="29" font-weight="700">Offer Workbench</text></svg>'
            mime = 'image/svg+xml'
        elif route in FILES:
            file, mime = FILES[route]
            content = (ROOT / file).read_bytes()
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header('Content-Type', mime + '; charset=utf-8')
        self.send_header('Content-Length', str(len(content)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(content)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8770)
    args = parser.parse_args()
    server = ThreadingHTTPServer(('127.0.0.1', args.port), Handler)
    print(f'Mobile HTML Demo: http://127.0.0.1:{args.port}/mobile-demo/', flush=True)
    server.serve_forever()
