import json

d = json.load(open('swagger-current.json'))
comps = d['components']['schemas']

wanted = [
    # auth
    'LoginRequest', 'StaffLoginRequest', 'AuthResponse', 'RegisterRequest', 'RegisterResponse',
    'ForgotPasswordRequest', 'VerifyResetCodeRequest', 'ResetPasswordRequest',
    'ChangePasswordRequest', 'DeleteAccountRequest',
    # listings / categories
    'Listing', 'Category', 'CreateListingRequest', 'AdminItemCreateRequest',
    'ListingImage', 'UpdateListingRequest',
    # messages
    'Message',
    # rentals
    'Rental', 'CreateRentalRequest', 'CreateRentalItem', 'CancelRentalRequest',
    'RentalReviewSubmitRequest', 'CreateRentalReviewRequest',
    'CreateRefundRequestRequest', 'Refund', 'RentalStatusHistory',
    # reviews
    'Review', 'ReviewPhoto',
    # admin / assistant / support / user-settings
    'RecommendationsRequest', 'SupportRequest',
    'ActivityStatusRequest', 'DataPermissionsRequest', 'NotificationPreferencesRequest',
    'PrivacySettingsRequest', 'ExportRequest',
    # core entities
    'User', 'Admin', 'Customer',
]

def walk(n, depth, prop='', seen=None):
    if seen is None:
        seen = set()
    if isinstance(n, dict) and '$ref' in n:
        nm = n['$ref'].split('/')[-1]
        n = comps.get(nm, {})
        if nm in seen:
            print('  ' * depth + f'{prop}: {nm} (recursive)')
            return
        seen = seen | {nm}
    if isinstance(n, dict) and 'properties' in n:
        print('  ' * depth + (f'{prop}: object' if prop else 'object'))
        for k, v in n['properties'].items():
            walk(v, depth + 1, k, seen)
    elif isinstance(n, dict) and 'items' in n:
        print('  ' * depth + f'{prop}: array of')
        walk(n['items'], depth + 1, '', seen)
    elif isinstance(n, dict):
        t = n.get('type') or ('object' if 'properties' in n else '?')
        f = n.get('format', '')
        print('  ' * depth + f'{prop}: {t}' + (f'({f})' if f else ''))
    else:
        print('  ' * depth + f'{prop}: {n}')

for name in wanted:
    if name not in comps:
        print(f'### {name}  (MISSING)')
        continue
    print(f'### {name}')
    walk(comps[name], 0)
    print()
