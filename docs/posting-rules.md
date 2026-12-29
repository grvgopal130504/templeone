# Posting rules

Every posting goes through `backend/src/services/posting.service.js`. Entries are double-entry,
balanced, dated in an open financial year, and never edited or deleted. A correction is a
reversal entry linked to the original.

| Event | Debit | Credit |
|---|---|---|
| Sandha (monthly, yearly, family, voluntary), cash | Cash in Hand | Sandha Income |
| Festival contribution | Cash in Hand | Festival Contributions |
| Donation to a general or special fund | Cash in Hand | Donation Income |
| Annadanam donation | Cash in Hand | Annadanam Fund Income |
| Building or development donation | Cash in Hand | Building and Development Fund Income |
| Any of the above by UPI, bank transfer or online | the bank account received into | same income account |
| Hundi count posted | Cash in Hand | Hundi Income |
| Digital Hundi (UPI/QR, from the bank statement) | the bank account | Hundi Income |
| Hundi deposit to bank | the bank account (amount deposited) | Cash in Hand |
| Deposit with a shortage (after approval) | bank (deposited) and Hundi Deposit Shortage (difference) | Cash in Hand (counted) |
| Deposit with an excess (after approval) | bank account (deposited) | Cash in Hand (counted) and Hundi Deposit Excess |
| Expense approved (bill owed, not yet paid) | the category's expense account | Expenses Payable |
| Expense paid in cash (full or part) | Expenses Payable | Cash in Hand |
| Expense paid from the bank (UPI, transfer, cheque, online) | Expenses Payable | that bank account |
| Approved expense cancelled, or payment reversed | the original credits | the original debits |
| Receipt cancelled or Hundi posting reversed | the original credits | the original debits |

- Donation lines carry the fund, so restricted funds stay traceable.
- Each bank account has its own ledger account, created on first use.
- Expenses are recognised when approved, dated on the bill date; payments only settle what is owed.
- Each expense category has its own ledger account, so budget vs actual reads from the ledger.
- Budgets post nothing.
- Valuables (gold, silver, articles) are registered but never posted as income.
- Chit money is not part of this ledger (Phase 5 keeps it separate).

## Chit book (separate from temple funds)

| Event | Debit | Credit |
|---|---|---|
| Instalment received | Chit Cash or chit bank account | Chit Member Funds |
| Auction closed | Chit Member Funds | Chit Prize Payable (prize) and Chit Commission (commission) |
| Prize paid | Chit Prize Payable | Chit Cash or chit bank account |
| Settlement of dividends | Chit Member Funds | Chit Cash or chit bank account |
| Any reversal | the original credits | the original debits |

A dividend posts nothing: it only reduces what a ticket has to pay.
