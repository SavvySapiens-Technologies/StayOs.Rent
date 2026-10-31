# Local dev server for StayOs: plain static files, but never cached by the browser,
# so edits show up on a normal reload.
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class NoCache(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


ThreadingHTTPServer(('', 5173), NoCache).serve_forever()
