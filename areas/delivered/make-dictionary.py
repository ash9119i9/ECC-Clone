#!/usr/bin/env python3
"""Reads what sapdatasheet.org says about the domains, data elements and foreign keys of our tables, and writes dictionary.json next to this file.
Usage: node areas/delivered/make-dictionary.js > QUEUE        the names to ask for, one "doma|dtel|tabl NAME" per line
       python3 -I areas/delivered/make-dictionary.py CACHE_DIR QUEUE [fetch]     fetches what is not in the cache yet (3 pages at a time), then writes the file
Only names, lengths, labels and short texts are taken. The documentation on the pages is SAP's text and stays there."""
import concurrent.futures, gzip, html, json, os, re, sys, time, urllib.request, urllib.error
cache, queue = sys.argv[1], [l.split(' ') for l in open(sys.argv[2]).read().split('\n') if l]
path = lambda k, n: os.path.join(cache, k, n.lower().replace('/', '%2f') + '.gz')
def get(x):
    k, n = x
    if os.path.exists(path(k, n)): return
    for a in range(3):
        try:
            r = urllib.request.Request('https://www.sapdatasheet.org/abap/%s/%s.html' % (k, n.lower().replace('/', '%2f')), headers={'User-Agent': 'curl/8'})
            with urllib.request.urlopen(r, timeout=30) as f: b = f.read()
            with gzip.open(path(k, n), 'wb') as o: o.write(b)
            time.sleep(.1); return
        except urllib.error.HTTPError as e:
            if e.code == 404: open(path(k, n), 'wb').close(); return
            time.sleep(5 * (a + 1))
        except Exception: time.sleep(5 * (a + 1))
if 'fetch' in sys.argv:
    for k in ('doma', 'dtel', 'tabl'): os.makedirs(os.path.join(cache, k), exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(3) as ex: list(ex.map(get, queue))
strip = lambda s: re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]*>', '', s)).replace('\xa0', ' ')).strip()
def page(k, n):
    p = path(k, n)
    if not os.path.exists(p) or not os.path.getsize(p): return ''
    try: h = gzip.open(p, 'rt', encoding='utf8', errors='replace').read()
    except Exception: return ''
    global package
    i = h.find('Basic Data'); m = re.findall(r'<a href="/abap/devc/[^"]*"[^>]*>([^<]*)</a>\s*\(Package\)\s*(?:&nbsp;)?([^<]*)', h[:i]); package = strip(m[-1][0]) if m else ''
    if package: packages[package] = strip(m[-1][1])
    for t, text in re.findall(r'href="/abap/tabl/([^".]*)\.html"\s+title="([^"]*)"', h[i:]): others[html.unescape(t).replace('%2f', '/').upper()] = strip(text)
    return h[i:h.find('Related Links', i)] if i > 0 else ''
def cells(h): # {label: [cell, cell]}
    out = {}
    for r in re.findall(r'<tr>(.*?)</tr>', h, re.S):
        c = re.findall(r'<td[^>]*>(.*?)</td>', r, re.S)
        if len(c) > 1: out.setdefault(strip(c[0]), c[1:])
    return out
num = lambda s: int(s) if s.isdigit() else 0
on = lambda c: 'checked="checked"' in (c[0] if c else '')
domains, elements, keys, places, packages, others = {}, {}, {}, {}, {}, {}
for k, n in queue:
    h = page(k, n)
    if not h: continue
    c, at = cells(h), lambda l, i=0: strip(c[l][i]) if l in c and len(c[l]) > i else ''
    when = at('Last changed by/on', 1); when = when if re.fullmatch(r'[12]\d{7}', when) else ''
    if k == 'doma':
        if not at('Domain Name'): continue
        v = []
        i = h.find('id="values"')
        for r in re.findall(r'<tr>(.*?)</tr>', h[i:], re.S) if i > 0 else []:
            x = [strip(y) for y in re.findall(r'<td class="sapds-alv[^>]*>(.*?)</td>', r, re.S)]
            if len(x) == 4 and x[0].isdigit(): v.append(x[1:])
        domains[n] = [at('Short Description'), num(at('Output Length')), at('Conversion Routine'), ('S' if on(c.get('Sign')) else '') + ('L' if on(c.get('Lower Case')) else ''), at('Value Table'), when, v, package]
    elif k == 'dtel':
        if not at('Data Element'): continue
        lab = [[num(at(l)), at(l, 1)] for l in ('Short', 'Medium', 'Long', 'Heading')]
        elements[n] = [at('Short Description'), *[y for x in lab for y in x], at('Parameter ID'), at('Search Help: Name'), at('Search Help: Parameters'), at('Default Component name'), ('C' if on(c.get('Change document')) else '') + ('N' if on(c.get('No Input History')) else ''), when, package]
    else:
        i, rows = h.find('Source Table'), []
        for r in re.findall(r'<tr>(.*?)</tr>', h[i:], re.S) if i > 0 else []:
            x = [strip(y) for y in re.findall(r'<td[^>]*>(.*?)</td>', r, re.S)]
            if len(x) == 8 and x[0].isdigit() and x[1] == n: rows.append(x[2:])
        if rows: keys[n] = rows
        places[n] = [when, package]
named = {x[1] for r in keys.values() for x in r} | {d[4] for d in domains.values()}; others = {t: x for t, x in others.items() if t in named}
out = dict(source='https://www.sapdatasheet.org/abap/{doma,dtel,tabl}/NAME.html, read in December 2026. domains: text, output length, conversion exit, flags (S sign, L lower case), value table, changed on, fixed values [low, high, text], package. elements: text, length and text of the short, medium, long and heading label, parameter ID, search help, its parameter, component name, flags (C change document, N no history), changed on, package. keys: field, check table, its field, kind of dependency, cardinality left and right. tables: changed on, package. packages and others: texts of the packages and of the check tables', domains=domains, elements=elements, keys=keys, tables=places, packages=packages, others=others)
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dictionary.json'), 'w', encoding='utf8') as f:
    f.write('{"source":' + json.dumps(out['source']))
    for part in ('domains', 'elements', 'keys', 'tables', 'packages', 'others'): f.write(',\n"%s":{\n' % part + ',\n'.join(json.dumps(n, ensure_ascii=False) + ':' + json.dumps(v, ensure_ascii=False, separators=(',', ':')) for n, v in sorted(out[part].items())) + '\n}')
    f.write('}\n')
print({p: len(out[p]) for p in ('domains', 'elements', 'keys', 'tables', 'packages', 'others')})
