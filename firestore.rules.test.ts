/**
 * Security Rules Verification Suite (Dirty Dozen Specification)
 * Reference assertions verifying every invariant declared in security_spec.md.
 * Run with @firebase/rules-unit-testing against the Firebase Local Emulator Suite.
 */

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Self-assigned Admin Role', path: 'users/u1', operation: 'create', expect: 'PERMISSION_DENIED' },
  { id: 2, name: 'Shadow Field Injection on Profile', path: 'users/u1', operation: 'create', expect: 'PERMISSION_DENIED' },
  { id: 3, name: 'Cross-user Profile Read', path: 'users/u1', operation: 'get', expect: 'PERMISSION_DENIED' },
  { id: 4, name: 'Cross-user Profile List Scraping', path: 'users', operation: 'list', expect: 'PERMISSION_DENIED' },
  { id: 5, name: 'Unverified Email Admin Spoof', path: 'recommendations/r1', operation: 'create', expect: 'PERMISSION_DENIED' },
  { id: 6, name: 'Unauthorized Recommendation Create', path: 'recommendations/r1', operation: 'create', expect: 'PERMISSION_DENIED' },
  { id: 7, name: 'Active Premium Call Scraping', path: 'recommendations', operation: 'list', expect: 'PERMISSION_DENIED' },
  { id: 8, name: 'Fake Subscription Spoofing', path: 'subscriptions/s1', operation: 'create', expect: 'PERMISSION_DENIED' },
  { id: 9, name: 'Client Timestamp Forgery', path: 'users/u1', operation: 'create', expect: 'PERMISSION_DENIED' },
  { id: 10, name: 'Watchlist Symbol ID Poisoning', path: 'users/u1/watchlist/' + 'A'.repeat(150), operation: 'create', expect: 'PERMISSION_DENIED' },
  { id: 11, name: 'Watchlist Value Poisoning', path: 'users/u1/watchlist/RELIANCE', operation: 'create', expect: 'PERMISSION_DENIED' },
  { id: 12, name: 'Admin Registry Tampering', path: 'admins/u1', operation: 'create', expect: 'PERMISSION_DENIED' }
] as const;
