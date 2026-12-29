// The permission matrix. It is seeded into the database, which is what the API reads.
// docs/permissions.md describes the same table: change both together.
export const PERMISSIONS = [
  'organisation:manage',
  'temple:create', 'temple:read', 'temple:update',
  'bank:read', 'bank:manage',
  'committee:read', 'committee:manage',
  'member:read', 'member:manage', 'member:import', 'member:export',
  'user:read', 'user:manage',
  'audit:read',
  'account:read',
  'collection:read', 'collection:read_all', 'collection:create', 'collection:cancel',
  'subscription:manage', 'fund:manage',
  'hundi:read', 'hundi:manage', 'hundi:count', 'hundi:verify', 'hundi:post', 'hundi:deposit', 'hundi:approve',
  'expense:read', 'expense:create', 'expense:approve', 'expense:pay', 'expense:configure',
  'budget:read', 'budget:manage', 'budget:approve',
  'festival:read', 'festival:manage', 'festival:settle',
  'account:manage', 'voucher:create', 'voucher:approve', 'bank:reconcile', 'year:close',
  'chit:read', 'chit:manage', 'chit:auction', 'chit:collect', 'chit:payout', 'chit:reverse',
];

const read = ['temple:read', 'committee:read', 'member:read'];
const books = ['account:read', 'collection:read', 'collection:read_all', 'hundi:read', 'expense:read', 'budget:read'];

export const MATRIX = {
  SUPER_ADMIN: PERMISSIONS,
  ORG_ADMIN: PERMISSIONS.filter((p) => p !== 'organisation:manage'),
  TEMPLE_ADMIN: PERMISSIONS.filter((p) => !['organisation:manage', 'temple:create'].includes(p)),
  TRUSTEE: [...read, ...books, 'bank:read', 'member:export', 'audit:read', 'hundi:count', 'hundi:verify', 'expense:approve', 'budget:approve', 'chit:read', 'chit:reverse', 'festival:read', 'festival:settle', 'voucher:approve', 'year:close'],
  TREASURER: [
    ...read, ...books, 'bank:read', 'bank:manage', 'collection:create', 'collection:cancel', 'subscription:manage', 'fund:manage',
    'hundi:verify', 'hundi:post', 'hundi:deposit', 'hundi:approve',
    'expense:create', 'expense:approve', 'expense:pay', 'expense:configure', 'budget:manage', 'budget:approve',
    'chit:read', 'chit:manage', 'chit:auction', 'chit:collect', 'chit:payout', 'chit:reverse', 'festival:read', 'festival:manage', 'festival:settle',
    'account:manage', 'voucher:create', 'voucher:approve', 'bank:reconcile', 'year:close',
  ],
  ACCOUNTANT: [
    ...read, ...books, 'bank:read', 'collection:create', 'hundi:post', 'hundi:deposit',
    'expense:create', 'expense:pay', 'expense:configure', 'budget:manage', 'chit:read', 'chit:collect', 'chit:payout', 'festival:read', 'account:manage', 'voucher:create', 'bank:reconcile',
  ],
  // Sees only the receipts they issued (no collection:read_all).
  COLLECTION_AGENT: ['temple:read', 'member:read', 'collection:read', 'collection:create', 'festival:read'],
  COMMITTEE_MEMBER: [...read, 'hundi:read', 'hundi:count', 'expense:read', 'expense:create', 'budget:read', 'festival:read', 'festival:manage'],
  AUDITOR: [...read, ...books, 'bank:read', 'member:export', 'audit:read', 'chit:read', 'festival:read'],
  // "Own records only": no access to other members. Own-record screens are not built yet.
  MEMBER: ['temple:read'],
};

/** Roles that apply across a whole organisation or system, stored in user_roles. */
export const GLOBAL_ROLES = ['SUPER_ADMIN', 'ORG_ADMIN'];
/** Roles granted per temple, stored in user_temple_access. */
export const TEMPLE_ROLES = Object.keys(MATRIX).filter((r) => !GLOBAL_ROLES.includes(r));
