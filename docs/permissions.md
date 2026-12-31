# Permissions

The matrix is defined in `backend/src/constants/permissions.js`, seeded into `roles`,
`permissions` and `role_permissions`, and enforced by the API. Run `npm run db:setup` after
changing it. The screens only hide what the API would refuse.

## Where a role applies
- **Super Admin** (`user_roles`): every organisation and temple.
- **Organisation Admin** (`user_roles`): every temple of the user's organisation.
- **All other roles** (`user_temple_access`): only the temple they are granted for.

A temple the user cannot access answers 404, the same as one that does not exist.

## Matrix
Generated from `backend/src/constants/permissions.js` on 29-12-2026.

| Permission | SUPER_ADMIN | ORG_ADMIN | TEMPLE_ADMIN | TRUSTEE | TREASURER | ACCOUNTANT | COLLECTION_AGENT | COMMITTEE_MEMBER | AUDITOR | MEMBER |
|---|---|---|---|---|---|---|---|---|---|---|
| `organisation:manage` | yes |  |  |  |  |  |  |  |  |  |
| `temple:create` | yes | yes |  |  |  |  |  |  |  |  |
| `temple:read` | yes | yes | yes | yes | yes | yes | yes | yes | yes | yes |
| `temple:update` | yes | yes | yes |  |  |  |  |  |  |  |
| `bank:read` | yes | yes | yes | yes | yes | yes |  |  | yes |  |
| `bank:manage` | yes | yes | yes |  | yes |  |  |  |  |  |
| `committee:read` | yes | yes | yes | yes | yes | yes |  | yes | yes |  |
| `committee:manage` | yes | yes | yes |  |  |  |  |  |  |  |
| `member:read` | yes | yes | yes | yes | yes | yes | yes | yes | yes |  |
| `member:manage` | yes | yes | yes |  |  |  |  |  |  |  |
| `member:import` | yes | yes | yes |  |  |  |  |  |  |  |
| `member:export` | yes | yes | yes | yes |  |  |  |  | yes |  |
| `user:read` | yes | yes | yes |  |  |  |  |  |  |  |
| `user:manage` | yes | yes | yes |  |  |  |  |  |  |  |
| `audit:read` | yes | yes | yes | yes |  |  |  |  | yes |  |
| `account:read` | yes | yes | yes | yes | yes | yes |  |  | yes |  |
| `collection:read` | yes | yes | yes | yes | yes | yes | yes |  | yes |  |
| `collection:read_all` | yes | yes | yes | yes | yes | yes |  |  | yes |  |
| `collection:create` | yes | yes | yes |  | yes | yes | yes |  |  |  |
| `collection:cancel` | yes | yes | yes |  | yes |  |  |  |  |  |
| `subscription:manage` | yes | yes | yes |  | yes |  |  |  |  |  |
| `fund:manage` | yes | yes | yes |  | yes |  |  |  |  |  |
| `hundi:read` | yes | yes | yes | yes | yes | yes |  | yes | yes |  |
| `hundi:manage` | yes | yes | yes |  |  |  |  |  |  |  |
| `hundi:count` | yes | yes | yes | yes |  |  |  | yes |  |  |
| `hundi:verify` | yes | yes | yes | yes | yes |  |  |  |  |  |
| `hundi:post` | yes | yes | yes |  | yes | yes |  |  |  |  |
| `hundi:deposit` | yes | yes | yes |  | yes | yes |  |  |  |  |
| `hundi:approve` | yes | yes | yes |  | yes |  |  |  |  |  |
| `expense:read` | yes | yes | yes | yes | yes | yes |  | yes | yes |  |
| `expense:create` | yes | yes | yes |  | yes | yes |  | yes |  |  |
| `expense:approve` | yes | yes | yes | yes | yes |  |  |  |  |  |
| `expense:pay` | yes | yes | yes |  | yes | yes |  |  |  |  |
| `expense:configure` | yes | yes | yes |  | yes | yes |  |  |  |  |
| `budget:read` | yes | yes | yes | yes | yes | yes |  | yes | yes |  |
| `budget:manage` | yes | yes | yes |  | yes | yes |  |  |  |  |
| `budget:approve` | yes | yes | yes | yes | yes |  |  |  |  |  |
| `festival:read` | yes | yes | yes | yes | yes | yes | yes | yes | yes |  |
| `festival:manage` | yes | yes | yes |  | yes |  |  | yes |  |  |
| `festival:settle` | yes | yes | yes | yes | yes |  |  |  |  |  |
| `account:manage` | yes | yes | yes |  | yes | yes |  |  |  |  |
| `voucher:create` | yes | yes | yes |  | yes | yes |  |  |  |  |
| `voucher:approve` | yes | yes | yes | yes | yes |  |  |  |  |  |
| `bank:reconcile` | yes | yes | yes |  | yes | yes |  |  |  |  |
| `year:close` | yes | yes | yes | yes | yes |  |  |  |  |  |
| `chit:read` | yes | yes | yes | yes | yes | yes |  |  | yes |  |
| `chit:manage` | yes | yes | yes |  | yes |  |  |  |  |  |
| `chit:auction` | yes | yes | yes |  | yes |  |  |  |  |  |
| `chit:collect` | yes | yes | yes |  | yes | yes |  |  |  |  |
| `chit:payout` | yes | yes | yes |  | yes | yes |  |  |  |  |
| `chit:reverse` | yes | yes | yes | yes | yes |  |  |  |  |  |

## Second-person rules
- Expenses and vouchers: the person who entered one cannot approve it; an expense approver cannot pay it
- Hundi: the person who entered the count cannot verify it
- Chit: whoever closed an auction cannot pay its prize

## Extra rules
- Whoever entered, edited or submitted an expense cannot approve it, and whoever prepared a budget
  cannot approve it. The database enforces both.
- Whoever approved an expense cannot record its payment. The database enforces this too.
- Cancelling an approved expense or reversing a payment needs `expense:approve`.
- A collection agent sees only the receipts they issued, and no account books or fund totals.
- The person who entered a Hundi count cannot verify it.
- A deposit that differs from the count needs approval from a second person.
- Only a Super Admin creates organisations and appoints Organisation Admins.
- Only a Super Admin or that organisation's admin grants or removes **Temple Admin**.
- Nobody can change their own access or account status.
- An account belongs to one organisation and cannot be attached to another one's temple.
- Bank account numbers are masked for roles without `bank:manage`.
- A deactivated temple is read-only, except for reactivating it and managing access.
- **Member** has no access to member records. Own-record screens are not built yet.


## Temple access with an end date

Access to a temple may carry a last day (India time). After it the role grants nothing; giving the same role again renews it.
