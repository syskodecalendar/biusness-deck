# Syskode Business Deck V2.1

Internal project finance, client, subcontractor, transaction, document, reporting and Zoho Books management system for Syskode Technologies W.L.L.

## Stack
- React 18 + Vite + JSX/JavaScript
- Node.js + Express
- Supabase PostgreSQL, Auth and private Storage
- ExcelJS report exports
- Zoho Books OAuth/API sync scaffold
- React talks to Node APIs so the database layer can later be moved from Supabase PostgreSQL to MySQL/MariaDB managed through phpMyAdmin.

## V2.1 highlights
- Light Syskode-style UI across login, navigation, dashboard, tables, forms and modals
- Full CRUD for Clients
- Full CRUD for Subcontractors/Vendors
- Full CRUD for Projects with protected deletion when finance history exists
- Full CRUD for Project-Vendor assignments
- Client Invoices + Client Receipts CRUD
- Vendor Bills + Vendor Payments CRUD
- Other Expense CRUD
- Transaction deactivate/restore workflow so historical totals are not silently destroyed
- Project document upload, metadata edit and delete
- Users & Roles administration for Super Admin
- First authenticated account is automatically bootstrapped as Super Admin only when no active Super Admin exists
- Role-aware writes: Super Admin / Management / Finance / Project Manager / Viewer
- Zoho-synced finance records are read-only in Business Deck and must be changed in Zoho Books
- Audit log records create, update, deactivate, restore, upload and delete operations

## Modules
- Secure Supabase login
- Executive dashboard: total projects, receivable, received, vendor cost, other expenses, vendor paid, vendor payable, projected and realized margin
- Projects and project financial summary
- Clients
- Subcontractors/Vendors
- Project vendor assignments and committed cost
- Multiple project/vendor document uploads
- Client invoices and receipts
- Vendor bills and payments
- Other expenses
- Project/payment statuses
- Profitability, receivable and payable reports
- Excel export
- Zoho Books OAuth/sync/reconciliation
- Users & Roles
- Audit trail
- Legacy SQL migration package

## Legacy data included
A sanitized `legacy/legacy-export.json` generated from the supplied SQL is included. The original SQL dump is intentionally excluded because its legacy `users` table contained an old password value.

Parsed legacy counts:
- 258 clients
- 964 projects
- 50 subcontractors/vendors
- 384 project-vendor/subwork records
- 1,322 project transactions
- 11 legacy account heads

## 1. Create Supabase project
Create a Supabase project and run in SQL Editor:

1. `supabase/schema.sql`
2. `supabase/storage.sql`

## 2. Environment files

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Use the same Supabase project URL in both files.

Server example:

```env
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SECRET_KEY=sb_secret_YOUR_SERVER_SECRET
SUPABASE_SERVICE_ROLE_KEY=
```

Client example:

```env
VITE_API_URL=http://localhost:4000/api
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
```

Never put the Supabase secret/service-role key in `client/.env`.

## 3. Install

```bash
npm install
npm run install:all
```

## 4. Create your first user
Create the first internal user under Supabase Authentication, then sign in to Business Deck. If there is no active Super Admin yet, V2.1 promotes that first authenticated Business Deck user to `super_admin`. After that, use **Users & Roles** inside Business Deck to create and manage accounts.

For production, keep public/self signup disabled and create only approved internal users.

## 5. Migrate legacy content

```bash
npm run legacy:import
npm run legacy:validate
```

The importer is idempotent and upserts by `legacy_id`.

### Mapping
- `company_details` -> `clients`
- `project_details` -> `projects`
- `subcontract_details` -> `vendors`
- `subwork_transaction_details` -> `project_vendors`
- `transaction_details` income -> `client_receipts`
- `transaction_details` vendor expenses -> `vendor_payments`
- remaining expense transactions -> `expenses`

## 6. Run

```bash
npm run dev
```

- Frontend: http://localhost:5173
- API: http://localhost:4000/api
- Health: http://localhost:4000/api/health

## CRUD behavior and safeguards
- Clients/Vendors: create, view, edit, delete. Linked records can block deletion.
- Projects: create, view, edit, delete. Projects with financial history cannot be deleted.
- Receipts/Payments/Expenses: create, edit, deactivate and restore. Deactivated records remain in history but are excluded from active financial totals.
- Client invoices/Vendor bills: manual records can be created, edited and deleted.
- Zoho-synced records: read-only inside Business Deck.
- Documents: upload multiple files, rename/category edit, download and delete.
- Users: Super Admin can create users, change roles/statuses and deactivate accounts. Accounts are retained for audit history.

## Role model
- `super_admin`: all modules including Users & Roles
- `management`: all operational and finance CRUD except user administration
- `finance`: finance CRUD plus client/vendor master maintenance and Zoho
- `project_manager`: project/client/vendor/vendor-assignment/document CRUD; finance is read-only
- `viewer`: read-only

## Zoho Books setup
Set these in `server/.env`:

```env
ZOHO_CLIENT_ID=
ZOHO_CLIENT_SECRET=
ZOHO_REDIRECT_URI=http://localhost:4000/api/zoho/callback
ZOHO_ORGANIZATION_ID=
ZOHO_ACCOUNTS_URL=https://accounts.zoho.com
ZOHO_API_BASE=https://www.zohoapis.com/books/v3
ZOHO_WEBHOOK_SECRET=use-a-long-random-value
```

Use a Zoho Books custom field named **Project Code** and store the Business Deck code such as `SK-2026-001`.

## Margin logic
- Gross Project Value = contract value + variations + project tax
- Receivable = gross project value - active client receipts
- Vendor Cost = active committed vendor assignment totals
- Vendor Payable = committed vendor cost - active vendor payments
- Projected Margin = gross project value - vendor cost - other active expenses
- Realized Margin = active client receipts - active vendor payments - other active expenses

## Future MySQL / phpMyAdmin migration
phpMyAdmin is a management interface; the target database is MySQL/MariaDB. Keep the React/API contract unchanged, replace the Node data repository layer, migrate the data, and move auth/storage if required.

## Production checklist
- HTTPS for frontend and API
- Exact `CLIENT_URL`
- Rotate development secrets
- Keep self-signup disabled
- Enable MFA for privileged accounts if required
- Configure database/storage backups
- Keep the document bucket private
- Review Zoho API field mapping against the live Books organization
- Add malware scanning if untrusted external files will be uploaded
- Validate financial totals before retiring the old Business Deck
