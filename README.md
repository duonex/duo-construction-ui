# CPR Construction ERP — Web UI

React + Vite front end for the **cpr-api** backend (NestJS + Prisma). All data comes from the API; the browser only keeps the sign-in tokens.

## Run it

1. Start the API (see `cpr-api/README.md`) on http://localhost:3000.
2. Here: `npm install`, then `npm run dev` → http://localhost:8080

The dev server proxies `/api` to the API. To point elsewhere, copy `.env.example` to `.env.local` and set `VITE_API_PROXY` (dev/preview) or `VITE_API_URL` (a separately hosted API — allow this site's origin there with `CORS_ORIGIN`).

With `SEED_DEMO=true` on the API you can sign in as `admin`, `engineer`, `store` or `client` (passwords are on the login page).

## Screens by module

| Module | Pages |
|--------|-------|
| 1 · User masters | Clients, Employees (multiple roles), Sub Contractors, Suppliers, Roles |
| 2 · Project management | Projects (detail: site team, progress, per-site tabs), Quotations (item editor, PDF, approve, convert to project), Extra Works |
| 3 · Task management | Site Tasks — admin assigns with an ETA; engineer starts, updates, submits; admin approves or reopens; full timeline |
| 4 · Materials & tools | Materials (stock-in, adjust, ledger, low stock), Material Requests, Tools, Tool Requests (approve → release → return), Rental Tools |
| 5 · HR & payroll | Attendance (daily register with one-click P/½/A/L/H, monthly sheet with CSV export), Payroll (generate from attendance, adjust, approve, pay, payslip PDF), Salary Advances |
| 6 · Accounts | Purchase Entry (line items linked to materials add stock, part payments, overdue), Sales Invoices (import from quotation / extra works, issue, receipts, GST invoice PDF) |

The menu and buttons follow the signed-in user's roles; the API enforces the same rules.

Everywhere: press **Ctrl K** (⌘K on Mac) to search pages, quick actions and projects; tables sort by clicking a column header and page through long lists; confirmations use in-app dialogs; the sidebar groups collapse and the whole menu can shrink to icons.

## Code layout

- `src/lib/api.ts` — fetch client with token refresh; `src/hooks/use-api.ts` — React Query wrappers
- `src/lib/nav.ts` — menu and route permissions; `src/lib/access.ts` — role helpers
- `src/components/erp/ui.tsx` — shared building blocks (tables with sort/paging, modals, fields, badges)
- `src/components/erp/dialogs.tsx` — `confirmThen` / `promptThen` in-app dialogs
- `src/components/erp/billing.tsx` — line-item editor, totals, payment dialog, month picker
- `src/components/CommandPalette.tsx` — Ctrl K palette; quick actions live in `src/lib/nav.ts`
- `src/lib/pdf.ts` — quotation, invoice and payslip PDFs
- `src/pages/{masters,projects,tasks,inventory,hr,accounts}` — one folder per module (pages are lazy-loaded)

---

# Welcome to your Lovable project

## Project info

**URL**: https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID

## How can I edit this code?

There are several ways of editing your application.

**Use Lovable**

Simply visit the [Lovable Project](https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID) and start prompting.

Changes made via Lovable will be committed automatically to this repo.

**Use your preferred IDE**

If you want to work locally using your own IDE, you can clone this repo and push changes. Pushed changes will also be reflected in Lovable.

The only requirement is having Node.js & npm installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

Follow these steps:

```sh
# Step 1: Clone the repository using the project's Git URL.
git clone <YOUR_GIT_URL>

# Step 2: Navigate to the project directory.
cd <YOUR_PROJECT_NAME>

# Step 3: Install the necessary dependencies.
npm i

# Step 4: Start the development server with auto-reloading and an instant preview.
npm run dev
```

**Edit a file directly in GitHub**

- Navigate to the desired file(s).
- Click the "Edit" button (pencil icon) at the top right of the file view.
- Make your changes and commit the changes.

**Use GitHub Codespaces**

- Navigate to the main page of your repository.
- Click on the "Code" button (green button) near the top right.
- Select the "Codespaces" tab.
- Click on "New codespace" to launch a new Codespace environment.
- Edit files directly within the Codespace and commit and push your changes once you're done.

## What technologies are used for this project?

This project is built with:

- Vite
- TypeScript
- React
- shadcn-ui
- Tailwind CSS

## How can I deploy this project?

Simply open [Lovable](https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID) and click on Share -> Publish.

## Can I connect a custom domain to my Lovable project?

Yes, you can!

To connect a domain, navigate to Project > Settings > Domains and click Connect Domain.

Read more here: [Setting up a custom domain](https://docs.lovable.dev/features/custom-domain#custom-domain)
