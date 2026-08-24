# Upgrade V2.0.3 -> V2.1.0

This upgrade adds full CRUD and the new light theme. It does **not** require re-importing the legacy database.

## Recommended steps
1. Stop `npm run dev`.
2. Back up `server/.env` and `client/.env`.
3. Copy the V2.1 patch files into the matching paths of your existing Business Deck folder and replace the old files.
4. Keep your existing `.env` files; they are not included in the patch.
5. Run:

```bash
npm install
npm run install:all
npm run dev
```

6. Sign out and sign in again once so the UI loads the current profile/role.

## No database migration is required
V2.1 uses the existing V2 Supabase tables. `schema.sql` does not need to be rerun just for this CRUD/theme upgrade.

## First Super Admin
If your existing profile is still `viewer` and there is no active `super_admin`, the first authenticated user will be promoted automatically when `/api/users/me` loads. After that use **Users & Roles** for access administration.

## Main changes
- Light theme
- Client CRUD
- Vendor CRUD
- Project CRUD
- Project-vendor assignment CRUD
- Client invoice/receipt CRUD
- Vendor bill/payment CRUD
- Expense CRUD
- Document metadata edit/delete
- User/role administration
- Role-aware write restrictions
- Zoho record write protection
