# Purchase Ledger

Record purchases, suppliers, quotations and invoices for the team, with recurring reorder dates
and calendar reminders.

## Stack

| Layer     | Technology                                                                 |
| --------- | -------------------------------------------------------------------------- |
| Framework | TanStack Start: React 19 pages and server functions in one Node.js process |
| UI        | TypeScript, Tailwind CSS v4, shadcn/ui, lucide icons, sonner (toasts)      |
| Database  | Microsoft SQL Server via the `mssql` driver                                |
| Auth      | Own login: scrypt-hashed passwords and an HTTP-only session cookie         |
| Build     | Vite 8; Nitro packages the production build as a standalone Node server    |

## Run locally

Requires Node.js 22 or newer.

```sh
npm install
npm run dev        # http://localhost:3000
```

Copy `.env.example` to `.env` and fill in `DATABASE_URL` first. The tables are created on the
first request, and the sign-in page then asks you to create the first administrator. That
administrator adds everyone else on the **Users** page.

## Database

All tables live in the **`purchase_ledger` schema** (`purchase_ledger.users`,
`purchase_ledger.purchases`, ...), because the database is shared with another application that
has its own `dbo.users` and `dbo.sessions`. Nothing in `dbo` is read or changed.

`database/schema.sql` is applied at every start and only creates what is missing. To change an
existing table, add an idempotent `ALTER` to it.

Photos and documents are stored in `purchase_ledger.purchase_files` (max 20 MB each), so a
database backup includes them. SQL Server Express limits a database to a fixed maximum size.

## Access rules

Enforced on the server in `src/lib/auth-middleware.ts`:

- Active users can see and edit all purchases and files.
- Administrators also manage master lists and user accounts. They cannot demote or suspend
  themselves, so one administrator always remains.
- Suspended users can sign in but see nothing.

## Configuration (`.env`)

| Variable                                   | Purpose                                                                                                          |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                             | `sqlserver://HOST[\INSTANCE][:PORT];database=...;user=...;password=...;encrypt=true;trustServerCertificate=true` |
| `SESSION_COOKIE_SECURE`                    | `true` when the site is served over HTTPS                                                                        |
| `PORT`                                     | Port to listen on (default 3000)                                                                                 |
| `APP_URL`                                  | Public address of the site, used in password-reset emails                                                        |
| `OPENAI_API_KEY`, `OPENAI_MODEL`           | Optional: turns on the AI assistant, smart fill and purchase review                                              |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, ... | Optional: emails "Forgot password?" links                                                                        |

## Files

| Path                     | Purpose                                                        |
| ------------------------ | -------------------------------------------------------------- |
| `database/schema.sql`    | SQL Server tables                                              |
| `src/server/*.server.ts` | Server-only code: database, sessions, passwords, email, OpenAI |
| `src/lib/*.functions.ts` | Server functions the pages call                                |
| `src/routes/`            | Pages, and `/api/files/:id` for uploaded files                 |

## Build and host

```sh
npm run build      # creates .output/ (the complete server)
npm start          # runs it with .env
```

To deploy, copy `.output/`, `.env` and `package.json` to the server and run `npm start` there. It
needs Node.js but not `node_modules`. Put IIS or nginx in front for HTTPS, then set
`SESSION_COOKIE_SECURE=true`.

Other scripts: `npm test`, `npm run lint`, `npm run format`.
