import re, glob, json, os

spec = json.load(open(r'C:\Users\Xander\Rentify_Project-api\swagger-current.json', encoding='utf-8'))
specset = set((p, m.upper()) for p, ops in spec['paths'].items() for m in ops if m in ('get','post','put','delete','patch'))

def join(root, action):
    # root like 'api/[controller]', action like 'staff-applications/pending' or '/x' or ''
    r = root.rstrip('/')
    if action.startswith('/'):
        return r + action
    if action:
        return r + '/' + action
    return r

missing = []
for f in glob.glob(r'C:\Users\Xander\Rentify_Project-api\BackendApi\Controllers\*.cs'):
    cname = os.path.basename(f).replace('Controller.cs', '')
    src = open(f, encoding='utf-8').read()
    route = re.search(r'\[Route\("([^"]+)"\)\]', src)
    root = (route.group(1) if route else '').replace('[controller]', cname)
    for m, routeattr in re.findall(r'\[(HttpGet|HttpPost|HttpPut|HttpDelete|HttpPatch)(?:\("([^"]*)"\))?\]', src):
        full = '/' + join(root, (routeattr or '').replace('[controller]', cname))
        verb = m.replace('Http', '').upper()  # HttpGet -> GET
        missing.append((verb, full, os.path.basename(f)))

print('total controller actions:', len(missing))
matched = 0
for m, full, fname in missing:
    if (full, m.upper()) in specset:
        matched += 1
    else:
        print('MISSING from spec:', m.upper(), full, fname)
print('matched:', matched, 'missing:', len(missing) - matched)
