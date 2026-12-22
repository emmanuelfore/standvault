# StandVault Admin & Staff Training Manual

**Platform URL:** `https://standvault.co.zw/admin/login`

---

## 1. Team Roles & Permissions

| Role | What They Can Do |
| :--- | :--- |
| **Project Owner** | Full access: stands, buyers, payments, POP review, fees, reminders, imports, reports, team management, and buyer portal access control |
| **Finance** | View dashboards/buyers, record payments, review POPs, manage additional fees, reconciliation, and export reports |
| **Sales** | View dashboards/payments, manage stand status, add/manage buyers, and send announcements/reminders |
| **Viewer** | Read-only access to dashboards, stands, buyers, payments, and report exports |

---

## 2. Managing Stands (`/admin/stands`)

1. Click **Add Stand** and enter the **Stand Number**, **Size (m²)**, and **Price per m²**.
2. After saving, click **Add Another** to register multiple stands back-to-back or **Done** to close.
3. Available stands appear in the **Register Purchaser** dropdown automatically. Allocated stands are removed from that list so two buyers can never be assigned the same stand.

---

## 3. Registering Buyers & Payment Schedules (`/admin/buyers`)

1. Click **Add Buyer** (Register Purchaser).
2. Enter the buyer's name, email, phone (`+2637...` or `07...`), ID number (`12-345678A12`), and select an `AVAILABLE` stand.
3. Optionally check **Create plan now** to initialize their deposit and monthly instalment schedule immediately — or generate it later from the buyer's profile.
4. Click a buyer's name at any time to open their **Buyer Profile**, view their running balance, inspect instalments (`PAID`, `PARTIAL`, `UNPAID`), and download statements.

---

## 4. Recording Payments & Reviewing Proof of Payment

### Manual Payment Recording
1. Open a buyer's profile (`/admin/buyers/:id`).
2. Click **Record Payment**.
3. Enter **Amount**, **Date**, **Payment Method** (e.g., *Bank Transfer*, *Cash*, *EcoCash*), **Reference Number**, and optional description.
4. The buyer's balance and instalment statuses update immediately, and the reference code appears on both the Admin ledger and the Buyer Portal statement.

### Proof of Payment (POP) Review Queue (`/admin/pop-queue`)
1. When buyers upload receipts via the Buyer Portal, they appear in **POP Queue** as `PENDING`.
2. Inspect the uploaded file and payment details.
3. Click **Approve** (verifies the payment and credits the buyer's ledger automatically) or **Reject** (enter a reason shown to the buyer).

---

## 5. Controlling Buyer Portal Access (`/admin/buyer-accounts`)

Use **Buyer Accounts** to manage who can sign in to the Client Portal (e.g., restricting buyers who have not paid the app fee yet):

- **Individual control:** Click **Restrict Access** (locks the buyer out immediately) or **Restore Access** (re-enables sign-in).
- **Bulk control (for 100+ buyers):** Check multiple rows (or the header checkbox to select all filtered rows) and click **Restrict Access** or **Restore Access** in the top action bar.
- **Filter:** Select **Restricted (Unpaid)** from the dropdown to see everyone currently blocked.
- **Send Access:** Sends a password-setup email link. This button is disabled for restricted buyers so unpaid accounts aren't invited by mistake.
- **Set Password:** Manually assign a temporary password for a buyer who needs immediate help signing in.

---

## 6. Sending Monthly Payment Reminders (`/admin/announcements`)

1. Open **Announcements** (`/admin/announcements`).
2. At the top, use the **Monthly Payment Reminders** panel:
   - Choose a **Due window**: `Next 7 days`, `Next 14 days`, or `Next 30 days`.
   - Toggle **Include overdue instalments** on or off.
   - Review the live preview table showing each buyer's stand, earliest due date, overdue amount, upcoming amount, and total due.
   - *(Optional)* Add a custom note (e.g., bank account details or payment deadline).
3. Click **Send Reminders** and confirm.
4. Each buyer immediately receives a personalized notification in their **Buyer Portal → Notifications** inbox.

---

## 7. Announcements

Use **Broadcast Notice** on `/admin/announcements` to send general project updates (e.g., servicing milestones, roadworks, or office hours) to all buyers in the project.

---

## 8. Reports & Exports (`/admin/reports`)

Choose from 10 standard reports plus the **Custom Report Wizard**:

1. **Aged Debt Report** — 30 / 60 / 90+ day arrears breakdown per buyer
2. **Collection Summary** — Expected, paid, and outstanding totals per buyer
3. **Defaulters List** — Buyers with overdue balances
4. **Project Status Summary** — Total, allocated, sold, and available stands plus total cash inflow
5. **Stand Registry** — All stands with size, price/m², asset value, and status filter
6. **Projected Cashflow** — Upcoming monthly instalment forecast
7. **Month-End Reconciliation** — Period collections and new charges
8. **Verification Status** — Verified vs. pending ledger entries
9. **Allocation Breakdown** — Payments mapped to stand numbers
10. **System Audit Trail** — Full log of admin actions (access changes, reminders sent, approvals)
11. **Custom Wizard** — 3-step custom Excel report builder

**Export formats:** Click **`CSV`**, **`XLSX`**, or **`PDF`** at the top right of any report. All exports respect the selected date range and filters.
