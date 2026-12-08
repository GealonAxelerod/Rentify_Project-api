import json

d = json.load(open('swagger-current.json'))
comps = d['components']['schemas']

wanted = [
    'Listing', 'Category', 'CreateListingRequest', 'AdminItemCreateRequest',
    'ListingImage', 'UpdateListingRequest', 'Message',
    'Rental', 'CreateRentalRequest', 'CreateRentalItem', 'CancelRentalRequest',
    'RentalReviewSubmitRequest', 'CreateRentalReviewRequest',
    'CreateRefundRequestRequest', 'Refund', 'RentalStatusHistory',
    'Review', 'ReviewPhoto', 'RecommendationsRequest', 'SupportRequest',
    'ActivityStatusRequest', 'DataPermissionsRequest', 'NotificationPreferencesRequest',
    'PrivacySettingsRequest', 'ExportRequest', 'User', 'Admin', 'Customer',
]

MAX_DEPTH = 2

def walk(n, depth, prop='', skip_refs=False):
    if isinstance(n, dict) and '$ref' in n:
        nm = n['$ref'].split('/')[-1]
        n = comps.get(nm, {})
    if isinstance(n, dict) and 'properties' in n:
        label = f'{prop}: object' if prop else 'object'
        print('  ' * depth + label)
        if depth < MAX_DEPTH:
            for k, v in n['properties'].items():
                walk(v, depth + 1, k, True)
        else:
            keys = list(n['properties'].keys())
            print('  ' * (depth + 1) + f'(nested object, keys: {", ".join(keys[:12] + (["..."] if len(keys) > 12 else []))})')
    elif isinstance(n, dict) and 'items' in n:
        print('  ' * depth + f'{prop}: array')
        if depth < MAX_DEPTH:
            walk(n['items'], depth + 1, '', True)
        else:
            print('  ' * (depth + 1) + '(nested array)')
    else:
        t = n.get('type') or ('object' if isinstance(n, dict) and 'properties' in n else '?')
        f = n.get('format', '')
        print('  ' * depth + f'{prop}: {t}' + (f'({f})' if f else ''))

for name in wanted:
    if name not in comps:
        print(f'### {name}  (MISSING)')
        continue
    print(f'### {name}')
    walk(comps[name], 0)
    print()
