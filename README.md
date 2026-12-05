# Cashloop

Mobile-first Arabic RTL web app: stores, cart, orders (wallet + cash on delivery), double-entry wallet ledger, merchant settlement.
Node 20+, Express, SQLite (better-sqlite3). No build step.

    npm install
    npm start            # http://localhost:3000   (ADMIN_KEY env var; default admin123 for dev only)
    npm test             # invariants + the five settlement examples
    npm run examples     # prints the five examples against expected figures

Admin pages (tab "الإدارة"): settlement per merchant, double-entry ledger, order delivery, the five examples.

## Rules implemented (src/core.js)
1. Commission = gross invoice x sector commission rate.
2. New cashback = cash actually paid by the customer x cashback rate (never on the wallet part).
3. Wallet balances are cash held in trust: treasury cash must always cover wallet balances + held wallet + unpaid merchant dues + retained profit. Checked after every journal in tests and shown in admin.
Rates (commission/cashback): hyper 5/3, pharmacy 12/8, clothes 15/10, restaurants 10/6. A merchant cannot have cashback > commission.

Money is stored as integer piasters. Accounts: CASH, WALLET_LIAB, ORDER_HOLD, MERCHANT_PAYABLE, COMMISSION_REVENUE, CASHBACK_EXPENSE.
Order placed: wallet part moves WALLET_LIAB -> ORDER_HOLD. Delivered: cash collected, hold released, merchant payable and commission booked, cashback issued to wallet. Settle: merchant payable paid out of cash.

## Not done yet (needed before real customers)
SMS/OTP login (current login is phone + name only), real payment provider, courier assignment/app, merchant app, delivery fee/subscription, tax (VAT on commission), HTTPS + proper admin auth, backups.
