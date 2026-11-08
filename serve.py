# Local dev server for StayOs: plain static files, never cached by the browser, with the same
# clean addresses as the live site: /dashboard serves dashboard.html, /rent/koramangala serves
# rent/koramangala.html, /blog/<slug> serves the blog post page, and old .html links redirect.
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

ROOT = os.path.dirname(os.path.abspath(__file__))
INTERNAL = {'/blog/post.html', '/404.html'}  # served by rewrites, not linked to


class CleanUrls(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def _route(self):
        parts = urlsplit(self.path)
        path = parts.path
        query = ('?' + parts.query) if parts.query else ''
        # Old .html address: send the browser to the clean one, like the live site does
        if path.endswith('.html') and path not in INTERNAL:
            clean = path[:-5]
            clean = clean[:-5] if clean.endswith('index') else clean
            self.send_response(301)
            self.send_header('Location', (clean or '/') + query)
            self.end_headers()
            return None
        if path.startswith('/blog/') and path not in ('/blog/', '/blog/rss.xml') and not os.path.exists(os.path.join(ROOT, path.lstrip('/'))):
            self.path = '/blog/post.html' + query
        elif not os.path.splitext(path)[1] and not path.endswith('/') and os.path.exists(os.path.join(ROOT, path.lstrip('/') + '.html')):
            self.path = path + '.html' + query
        return True

    def do_GET(self):
        if self._route():
            super().do_GET()

    def do_HEAD(self):
        if self._route():
            super().do_HEAD()


ThreadingHTTPServer(('', 5173), CleanUrls).serve_forever()
