# StandVault Developer Onboarding & Data Migration Guide

Use this guide during your onboarding session to set up a new property developer workspace, import historical Excel records accurately, and manage buyer portal access.

---

## 1. Before the Onboarding Session (Checklist)

Ask the developer to prepare the following:

- [ ] **Organization / Project Name** (e.g., *Sunset Estate*)
- [ ] **Primary Admin Work Email** (used to sign up and own the workspace)
- [ ] **Project Financial Settings:**
  - Currency (3-letter ISO code, e.g., `USD`, `ZAR`)
  - Default deposit (`%` or fixed amount)
  - Maximum instalment months (e.g., `12`, `24`, `36`)
  - Interest rate (`%`) and late penalty rate (`%`)
- [ ] **Historical Buyer Spreadsheet** formatted into the 3-sheet Excel template below (`.xlsx`)
- [ ] **List of Buyers Who Have Paid the \$7 App Fee** (so you know whose portal access to keep active vs. restrict)

---

## 2. Create the Developer Workspace

1. Go to **`https://standvault.co.zw/admin/signup`**.
2. Enter the developer's **Organization Name**, **Work Email**, and **Password**.
3. Open the confirmation email and click the link to verify the account.
4. Sign in at **`https://standvault.co.zw/admin/login`** — the workspace is created automatically with the user as **Project Owner**.
5. *(Optional)* Add team members with scoped roles (`FINANCE`, `SALES`, `VIEWER`) under **Settings → Team / Admin Users**.

---

## 3. Excel Migration Format (`.xlsx` Workbook)

Download the latest template directly from **`/admin/migration`** (**Download Template**).
Your workbook must be saved as **`.xlsx`** with **exactly three sheets** named: `stands`, `purchasers`, and `ledger`.

### Sheet 1: `stands`
| Column | Required | Example | Notes |
| :--- | :---: | :--- | :--- |
| `project_name` | Yes | `Sunset Estate` | Must match the workspace project name |
| `stand_number` | Yes | `A-101` | Unique per project |
| `size_sqm` | Yes | `300` | Positive number |
| `price_per_sqm` | Yes | `45` | Positive number (total price = `size_sqm × price_per_sqm`) |
| `status` | Yes | `AVAILABLE` | `AVAILABLE`, `ALLOCATED`, `SOLD`, `RESERVED`, `HELD` |

### Sheet 2: `purchasers`
| Column | Required | Example | Notes |
| :--- | :---: | :--- | :--- |
| `project_name` | Yes | `Sunset Estate` | Must match project name |
| `stand_number` | Yes | `A-101` | Must exist in `stands` sheet |
| `first_name` | Yes | `John` | Purchaser's first name |
| `last_name` | Yes | `Doe` | Purchaser's last name |
| `email` | Yes | `john@example.com` | Unique login email for Buyer Portal |
| `phone_number` | No | `+263771234567` | Format `+2637...` or `07...` |
| `id_number` | No | `12-345678A12` | Format `12-345678A12` |
| `allocation_date` | No | `2025-11-01` | `YYYY-MM-DD` |
| `legacy_customer_code` | No | `CUST-001` | Existing Excel/system reference |
| `total_contract_price` | No | `13500` | Contract total |
| `payment_plan_months` | No | `12` | Number of monthly instalments |
| `monthly_instalment` | No | `1000` | Monthly instalment amount |
| `deposit_amount` | No | `1500` | Initial deposit amount |

### Sheet 3: `ledger`
| Column | Required | Example | Notes |
| :--- | :---: | :--- | :--- |
| `project_name` | Yes | `Sunset Estate` | Must match project name |
| `stand_number` | Yes | `A-101` | Must exist in `stands` sheet |
| `purchaser_email` | Yes | `john@example.com` | Must match purchaser's email |
| `entry_type` | Yes | `PAYMENT` | `PAYMENT`, `FEE`, `REVERSAL`, `PENALTY` |
| `amount` | Yes | `1000` | Positive amount |
| `effective_date` | Yes | `2025-12-05` | `YYYY-MM-DD` |
| `description` | Yes | `December instalment` | Clear description shown on statements |
| `is_verified` | Yes | `TRUE` | `TRUE` / `FALSE` (also accepts `yes` / `1`) |
| `reference_number` | No | `RCPT-1001` | Receipt or bank transfer reference |

> [!CAUTION]
> **Do NOT add the stand's purchase price as a `FEE` row in the `ledger` sheet.**
> StandVault automatically records the `Stand Purchase Agreement` debit from the stand value during import. Only include **actual historical `PAYMENT` rows** (and any genuine *extra* charges such as legal fees or penalties).

---

## 4. Import the Data Safely

1. Open **`https://standvault.co.zw/admin/migration`**.
2. Upload the `.xlsx` workbook.
3. Leave **"Send portal invitation emails immediately after import"** **UNCHECKED** so unpaid buyers are not emailed before you review access.
4. Click **Validate** (dry run) and confirm:
   - `Errors: 0`
   - Stand, purchaser, and payment counts match the Excel sheet
5. Click **Commit / Import** to create all records.

---

## 5. Manage the \$7 Flat Buyer Fee & Portal Access

When the developer pays the \$7 flat fee upfront and recovers it from buyers individually:

1. Go to **`https://standvault.co.zw/admin/buyer-accounts`**.
2. Select all buyers who have **not** yet paid the app fee using the row checkboxes (or **Select All** then uncheck paid buyers).
3. Click **Restrict Access** in the bulk action bar.
   - Restricted buyers immediately see `Portal Access: Restricted` and are **blocked from signing in** (HTTP `403`: *"Your account has been deactivated. Contact your administrator."*).
   - **Send Access** is automatically disabled on restricted accounts so they cannot be invited by mistake.
4. As each buyer pays the \$7 fee:
   - Filter by **Restricted (Unpaid)**.
   - Click **Restore Access** on that buyer.
   - Click **Send Access** to email them their portal password setup link.

---

## 6. Post-Onboarding Spot Checks

Before ending the session, verify these 4 items together with the developer:

- [ ] **Stands** (`/admin/stands`): Total stand count and `AVAILABLE` / `ALLOCATED` statuses match Excel.
- [ ] **Buyers** (`/admin/buyers`): Spot-check 3 buyer profiles — confirm **Total Contract Value**, **Total Paid**, and **Remaining Balance** are accurate.
- [ ] **Buyer Accounts** (`/admin/buyer-accounts`): Paid buyers are `Allowed`; unpaid buyers are `Restricted`.
- [ ] **Reports** (`/admin/reports`): Download `Collection Summary` (`CSV`, `XLSX`, or `PDF`) and confirm totals match the developer's Excel sheet.
