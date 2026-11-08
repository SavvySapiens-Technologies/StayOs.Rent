"""The StayOs masthead, in one place: one slim row with the edition and date, the wordmark, and the
₹0 line. Styles are in assets/broadsheet.css (.sb-*). It sits between <!-- masthead --> markers on each
page, so edit BLOCK and rerun:  python3 tools/masthead.py

build_areas.py imports BLOCK for the rent pages. assets/views.js and dashboard.html carry their own
copies because they build it differently.
"""
import re

BLOCK = '''<!-- masthead -->
<div class="sb-top">
<div class="sb-side"><span>Vol. I · The Bengaluru Edition</span><span data-today id="today"></span></div>
<a href="/" class="bs-mast sb-word" aria-label="StayOs home">StayOs</a>
<div class="sb-side sb-side-r"><span>₹0 StayOs fees, always</span><span>Live in Bengaluru · more cities soon</span></div>
</div>
<!-- /masthead -->'''

FILES = ['404.html', 'about.html', 'blog/index.html', 'blog/post.html', 'consent.html', 'contact.html',
         'home.html', 'index.html', 'legal.html', 'login.html', 'resources.html', 'signup.html']

if __name__ == '__main__':
    for f in FILES:
        s = open(f, encoding='utf-8').read()
        n, c = re.subn(r'<!-- masthead -->.*?<!-- /masthead -->', lambda m: BLOCK, s, flags=re.S)
        if c != 1:
            raise SystemExit(f'{f}: expected one masthead block, found {c}')
        if n != s:
            open(f, 'w', encoding='utf-8').write(n)
    print('Masthead synced on', len(FILES), 'pages')
