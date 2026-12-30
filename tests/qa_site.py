"""Static QA over the built site: links, anchors, metadata, indexing, and leftover references to retired services."""
import os, re, sys, html, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP = ('_src', 'assets', 'tests', '.git', 'node_modules')
pages = []
for d, dirs, files in os.walk(ROOT):
    dirs[:] = [x for x in dirs if x not in SKIP and not x.startswith('.')]
    for f in files:
        if f.endswith('.html'):
            pages.append(os.path.join(d, f))

problems = collections.Counter()
def bad(kind, msg):
    problems[kind] += 1
    print(f'  [{kind}] {msg}')

def url_of(p):
    rel = os.path.relpath(p, ROOT)
    return '/' + ('' if rel == 'index.html' else rel[:-len('index.html')] if rel.endswith('/index.html') else rel)

ids = {}
for p in pages:
    s = open(p).read()
    ids[url_of(p)] = set(re.findall(r'\bid="([^"]+)"', s)) | set(re.findall(r"\bname=\"([^\"]+)\"", s))

print('== internal links')
for p in sorted(pages):
    s = open(p).read()
    here = url_of(p)
    for href in set(re.findall(r'href="([^"]+)"', s)):
        h = html.unescape(href)
        if h.startswith(('http', 'mailto:', 'tel:', 'data:', '//')):
            continue
        path, _, frag = h.partition('#')
        path = path.split('?')[0]
        if not path:
            if frag and frag not in ids[here]:
                bad('anchor', f'{here} -> #{frag} (not on this page)')
            continue
        target = path if path.startswith('/') else os.path.normpath(os.path.join(os.path.dirname(here), path))
        if not target.startswith('/'):
            target = '/' + target
        fs = os.path.join(ROOT, target.strip('/'))
        if os.path.isdir(fs) or target.endswith('/'):
            fs = os.path.join(ROOT, target.strip('/'), 'index.html')
        if not os.path.exists(fs):
            bad('link', f'{here} -> {h} (no {os.path.relpath(fs, ROOT)})')
            continue
        if frag:
            tgt_ids = ids.get(target if target.endswith('/') else target + '/')
            if tgt_ids is None:
                tgt_ids = set(re.findall(r'\bid="([^"]+)"', open(fs).read()))
            if frag not in tgt_ids:
                bad('anchor', f'{here} -> {h} (no #{frag} there)')

print('== metadata')
PUBLIC = {'/', '/how-it-works/', '/expert/', '/academy/', '/ai/', '/pricing/', '/coaches/', '/about/', '/resources/', '/book/',
          '/privacy/', '/terms/', '/refunds/', '/cookies/'}
# every guide has its own page, listed once in _src/guides_data.py
sys.path.insert(0, os.path.join(ROOT, '_src'))
from guides_data import PAGES as GUIDE_PAGES
PUBLIC |= {f'/resources/{v[0]}/' for v in GUIDE_PAGES.values()}
sitemap = set(re.findall(r'<loc>https?://[^/]+(/[^<]*)</loc>', open(os.path.join(ROOT, 'sitemap.xml')).read()))
for p in sorted(pages):
    u, s = url_of(p), open(p).read()
    noindex = 'name="robots" content="noindex"' in s
    if u in PUBLIC:
        if noindex: bad('index', f'{u} is public but noindex')
        if u not in sitemap: bad('sitemap', f'{u} is public but not in the sitemap')
        for tag, pat in (('title', r'<title>(.+?)</title>'), ('desc', r'<meta name="description" content="(.+?)">'),
                         ('canonical', r'<link rel="canonical" href="(.+?)">'), ('og', r'<meta property="og:title"')):
            if not re.search(pat, s, re.S): bad('meta', f'{u} has no {tag}')
        d = re.search(r'<meta name="description" content="(.+?)">', s, re.S)
        if d and len(html.unescape(d.group(1))) > 160: bad('meta', f'{u} description {len(html.unescape(d.group(1)))} chars')
        t = re.search(r'<title>(.+?)</title>', s, re.S)
        if t and len(html.unescape(t.group(1))) > 62: bad('meta', f'{u} title {len(html.unescape(t.group(1)))} chars')
    elif u != '/404.html' and not noindex and u not in ('/services/', '/cv-review/'):
        bad('index', f'{u} is not public and not noindex')
    if u in sitemap and u not in PUBLIC: bad('sitemap', f'{u} in sitemap but not public')
for u in sitemap - {url_of(p) for p in pages}:
    bad('sitemap', f'{u} in sitemap but no page built')

print('== duplicate titles and descriptions')
for what, pat in (('title', r'<title>(.+?)</title>'), ('description', r'<meta name="description" content="(.+?)">')):
    seen = collections.defaultdict(list)
    for p in pages:
        u = url_of(p)
        if u not in PUBLIC: continue
        m = re.search(pat, open(p).read(), re.S)
        if m: seen[m.group(1)].append(u)
    for v, us in seen.items():
        if len(us) > 1: bad('duplicate', f'same {what} on {", ".join(us)}: {v[:60]}')

print('== guides')
for gid, (slug, _, related) in GUIDE_PAGES.items():
    f = os.path.join(ROOT, 'resources', slug, 'index.html')
    if not os.path.exists(f): bad('guide', f'no page for {gid}'); continue
    if open(f).read().count('<h1>') != 1: bad('guide', f'{slug} should have one h1')
    if f'id="{gid}"' not in open(os.path.join(ROOT, 'resources', 'index.html')).read(): bad('guide', f'old link #{gid} no longer lands on the index')
    if gid in related: bad('guide', f'{slug} recommends itself')

print('== retired services still named')
RETIRED = ['CV &amp; LinkedIn', 'CV & LinkedIn', 'Offer Evaluation', 'Mock Interview + Feedback',
           'Progress Session', 'cv-linkedin', 'offer-negotiation']
for p in sorted(pages):
    s, u = open(p).read(), url_of(p)
    for r in RETIRED:
        if r in s: bad('retired', f'{u} still says "{r}"')

print('== prices')
for p in sorted(pages):
    s, u = open(p).read(), url_of(p)
    if '$750' in s: bad('price', f'{u} still shows $750 for the Full Journey')
    # plans replaced by the Prep Pass are no longer offered (the legal pages may still name subscriptions bought earlier)
    for old in ('Practice Pass', '$100/mo', '$150 a month', '$20/month', '$400/month', 'All Access'):
        if u in PUBLIC and u not in ('/privacy/', '/terms/', '/refunds/') and old in s: bad('price', f'{u} still says "{old}"')

print('== pricing structure')
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '_src'))
import pricing as PR
for p in sorted(pages):
    s, u = open(p).read(), url_of(p)
    if u == '/pricing/' or u == '/ai/':
        for needle in ('Choose your preparation plan', 'One payment. Full access to Mada Academy and Mada AI. No automatic renewal.', 'Not ready to commit? Start free.',
                       'Included with every Prep Pass', 'Get 30-Day Access', 'Get 90-Day Access', 'Get Expert Support'):
            if needle not in s: bad('pricing', f'{u} is missing "{needle}"')
        for pl in PR.PASSES.values():
            if f'${pl["price"]}</p>' not in s: bad('pricing', f'{u} does not show ${pl["price"]} for {pl["name"]}')
        if s.count('class="card plan') != 3 and s.count('card plan ') != 3: bad('pricing', f'{u} should draw exactly three paid cards')
        if 'Unlimited' in s or 'Prep Pass Plus' in s: bad('pricing', f'{u} still names a retired plan')
    if u == '/ai/':
        order = [s.find(x) for x in ('id="tools"', 'id="compare"', 'id="pricing"', 'id="trust"', 'id="faq"')]
        if -1 in order or order != sorted(order): bad('structure', f'/ai/ sections out of order: {order}')
        if s.count('id="pricing"') != 1: bad('structure', '/ai/ must have a single pricing section')
print()
print('PROBLEMS:', dict(problems) or 'none')
sys.exit(1 if problems else 0)
