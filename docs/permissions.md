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
| Permission | Super | Org Admin | Temple Admin | Trustee | Treasurer | Accountant | Collection Agent | Committee Member | Auditor | Member |
|---|---|---|---|---|---|---|---|---|---|---|
| organisation:manage | Y | | | | | | | | | |
| temple:create | Y | Y | | | | | | | | |
| temple:read | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y |
| temple:update | Y | Y | Y | | | | | | | |
| bank:read | Y | Y | Y | Y | Y | Y | | | Y | |
| bank:manage | Y | Y | Y | | Y | | | | | |
| committee:read | Y | Y | Y | Y | Y | Y | | Y | Y | |
| committee:manage | Y | Y | Y | | | | | | | |
| member:read | Y | Y | Y | Y | Y | Y | Y | Y | Y | |
| member:manage | Y | Y | Y | | | | | | | |
| member:import | Y | Y | Y | | | | | | | |
| member:export | Y | Y | Y | Y | | | | | Y | |
| user:read | Y | Y | Y | | | | | | | |
| user:manage | Y | Y | Y | | | | | | | |
| audit:read | Y | Y | Y | Y | | | | | Y | |
| account:read | Y | Y | Y | Y | Y | Y | | | Y | |
| collection:read | Y | Y | Y | Y | Y | Y | Y | | Y | |
| collection:read_all | Y | Y | Y | Y | Y | Y | | | Y | |
| collection:create | Y | Y | Y | | Y | Y | Y | | | |
| collection:cancel | Y | Y | Y | | Y | | | | | |
| subscription:manage | Y | Y | Y | | Y | | | | | |
| fund:manage | Y | Y | Y | | Y | | | | | |
| hundi:read | Y | Y | Y | Y | Y | Y | | Y | Y | |
| hundi:manage | Y | Y | Y | | | | | | | |
| hundi:count | Y | Y | Y | Y | | | | Y | | |
| hundi:verify | Y | Y | Y | Y | Y | | | | | |
| hundi:post | Y | Y | Y | | Y | Y | | | | |
| hundi:deposit | Y | Y | Y | | Y | Y | | | | |
| hundi:approve | Y | Y | Y | | Y | | | | | |
| expense:read | Y | Y | Y | Y | Y | Y | | Y | Y | |
| expense:create | Y | Y | Y | | Y | Y | | Y | | |
| expense:approve | Y | Y | Y | Y | Y | | | | | |
| expense:pay | Y | Y | Y | | Y | Y | | | | |
| expense:configure | Y | Y | Y | | Y | Y | | | | |
| budget:read | Y | Y | Y | Y | Y | Y | | Y | Y | |
| budget:manage | Y | Y | Y | | Y | Y | | | | |
| budget:approve | Y | Y | Y | Y | Y | | | | | |

`audit:read` is reserved: there is no audit log screen yet.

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
