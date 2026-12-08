"""The mobile preview must serve an allowlist and must not expose desktop APIs."""
import http.client
import threading
import unittest
from http.server import ThreadingHTTPServer
from scripts.mobile_demo import Handler, FILES


class MobileDemoTests(unittest.TestCase):
    def test_static_routes_only(self):
        server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            conn = http.client.HTTPConnection(*server.server_address)
            for route in FILES:
                conn.request('GET', route)
                response = conn.getresponse()
                self.assertEqual(response.status, 200, route)
                self.assertTrue(response.read())
            for route in ['/api/state', '/api/career/state', '/data/resumes.json', '/brand.local.json', '/../PROJECT.md']:
                conn.request('GET', route)
                response = conn.getresponse()
                self.assertEqual(response.status, 404, route)
                response.read()
            conn.request('POST', '/api/save', '{}')
            response = conn.getresponse()
            self.assertEqual(response.status, 501)
            response.read()
            conn.close()
        finally:
            server.shutdown()
            server.server_close()
            thread.join()
