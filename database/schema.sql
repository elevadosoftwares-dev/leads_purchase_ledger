-- Purchase Ledger - SQL Server schema.
-- Applied automatically when the app first connects (src/server/db.server.ts). Safe to re-run:
-- every object is created only if it does not exist.
--
-- Everything lives in the "purchase_ledger" schema, never in dbo: the database is shared with
-- another application that has its own dbo.users, dbo.sessions, ...
--
-- Separate batches with a line containing only GO. To apply by hand:
--   sqlcmd -S <server> -U <user> -P <password> -d leads_qrs -i database/schema.sql

IF SCHEMA_ID(N'purchase_ledger') IS NULL
  EXEC (N'CREATE SCHEMA purchase_ledger');
GO

SET NOCOUNT ON;

-- Accounts: login, role, and whether access is suspended.
IF OBJECT_ID(N'purchase_ledger.users', N'U') IS NULL
CREATE TABLE purchase_ledger.users (
  id            UNIQUEIDENTIFIER NOT NULL CONSTRAINT pk_users PRIMARY KEY DEFAULT NEWID(),
  email         NVARCHAR(320)    NOT NULL CONSTRAINT uq_users_email UNIQUE,
  password_hash NVARCHAR(256)    NOT NULL,
  role          NVARCHAR(10)     NOT NULL CONSTRAINT df_users_role DEFAULT N'user'
    CONSTRAINT ck_users_role CHECK (role IN (N'admin', N'user')),
  suspended     BIT              NOT NULL CONSTRAINT df_users_suspended DEFAULT 0,
  created_at    DATETIME2(3)     NOT NULL CONSTRAINT df_users_created_at DEFAULT SYSUTCDATETIME()
);

-- Login sessions. token_hash is the SHA-256 of the random token kept in the browser cookie.
IF OBJECT_ID(N'purchase_ledger.sessions', N'U') IS NULL
CREATE TABLE purchase_ledger.sessions (
  token_hash CHAR(64)         NOT NULL CONSTRAINT pk_sessions PRIMARY KEY,
  user_id    UNIQUEIDENTIFIER NOT NULL INDEX ix_sessions_user_id
    CONSTRAINT fk_sessions_user REFERENCES purchase_ledger.users(id) ON DELETE CASCADE,
  expires_at DATETIME2(3)     NOT NULL,
  created_at DATETIME2(3)     NOT NULL CONSTRAINT df_sessions_created_at DEFAULT SYSUTCDATETIME()
);

-- One-time password reset links (only the hash of the token is stored).
IF OBJECT_ID(N'purchase_ledger.password_resets', N'U') IS NULL
CREATE TABLE purchase_ledger.password_resets (
  token_hash CHAR(64)         NOT NULL CONSTRAINT pk_password_resets PRIMARY KEY,
  user_id    UNIQUEIDENTIFIER NOT NULL INDEX ix_password_resets_user_id
    CONSTRAINT fk_password_resets_user REFERENCES purchase_ledger.users(id) ON DELETE CASCADE,
  expires_at DATETIME2(3)     NOT NULL,
  used_at    DATETIME2(3)     NULL,
  created_at DATETIME2(3)     NOT NULL CONSTRAINT df_password_resets_created_at DEFAULT SYSUTCDATETIME()
);
GO

-- Master lists. Starter rows are added only when the table is first created.
IF OBJECT_ID(N'purchase_ledger.categories', N'U') IS NULL
BEGIN
  CREATE TABLE purchase_ledger.categories (
    id         UNIQUEIDENTIFIER NOT NULL CONSTRAINT pk_categories PRIMARY KEY DEFAULT NEWID(),
    name       NVARCHAR(200)    NOT NULL CONSTRAINT uq_categories_name UNIQUE,
    created_at DATETIME2(3)     NOT NULL CONSTRAINT df_categories_created_at DEFAULT SYSUTCDATETIME()
  );
  INSERT INTO purchase_ledger.categories (name)
  VALUES (N'IT Equipment'), (N'Office Supplies'), (N'Furniture'), (N'Machinery'), (N'Consumables');
END;

IF OBJECT_ID(N'purchase_ledger.sub_categories', N'U') IS NULL
CREATE TABLE purchase_ledger.sub_categories (
  id          UNIQUEIDENTIFIER NOT NULL CONSTRAINT pk_sub_categories PRIMARY KEY DEFAULT NEWID(),
  category_id UNIQUEIDENTIFIER NOT NULL
    CONSTRAINT fk_sub_categories_category REFERENCES purchase_ledger.categories(id) ON DELETE CASCADE,
  name        NVARCHAR(200)    NOT NULL,
  created_at  DATETIME2(3)     NOT NULL CONSTRAINT df_sub_categories_created_at DEFAULT SYSUTCDATETIME(),
  CONSTRAINT uq_sub_categories_name UNIQUE (category_id, name)
);

IF OBJECT_ID(N'purchase_ledger.departments', N'U') IS NULL
BEGIN
  CREATE TABLE purchase_ledger.departments (
    id         UNIQUEIDENTIFIER NOT NULL CONSTRAINT pk_departments PRIMARY KEY DEFAULT NEWID(),
    name       NVARCHAR(200)    NOT NULL CONSTRAINT uq_departments_name UNIQUE,
    created_at DATETIME2(3)     NOT NULL CONSTRAINT df_departments_created_at DEFAULT SYSUTCDATETIME()
  );
  INSERT INTO purchase_ledger.departments (name)
  VALUES (N'Operations'), (N'Finance'), (N'IT'), (N'Admin'), (N'Engineering');
END;

IF OBJECT_ID(N'purchase_ledger.requestors', N'U') IS NULL
CREATE TABLE purchase_ledger.requestors (
  id         UNIQUEIDENTIFIER NOT NULL CONSTRAINT pk_requestors PRIMARY KEY DEFAULT NEWID(),
  name       NVARCHAR(200)    NOT NULL CONSTRAINT uq_requestors_name UNIQUE,
  created_at DATETIME2(3)     NOT NULL CONSTRAINT df_requestors_created_at DEFAULT SYSUTCDATETIME()
);
GO

IF OBJECT_ID(N'purchase_ledger.purchases', N'U') IS NULL
CREATE TABLE purchase_ledger.purchases (
  id                        UNIQUEIDENTIFIER NOT NULL CONSTRAINT pk_purchases PRIMARY KEY DEFAULT NEWID(),
  item                      NVARCHAR(500)    NOT NULL,
  category_id               UNIQUEIDENTIFIER NULL
    CONSTRAINT fk_purchases_category REFERENCES purchase_ledger.categories(id) ON DELETE SET NULL,
  -- No cascade: a sub category that is in use cannot be removed.
  sub_category_id           UNIQUEIDENTIFIER NULL
    CONSTRAINT fk_purchases_sub_category REFERENCES purchase_ledger.sub_categories(id),
  brand                     NVARCHAR(200)    NULL,
  model                     NVARCHAR(200)    NULL,
  supplier_price            DECIMAL(14,2)    NULL,
  currency                  NVARCHAR(10)     NULL CONSTRAINT df_purchases_currency DEFAULT N'SGD',
  invoice_no                NVARCHAR(100)    NULL,
  -- Recurring reorder cadence; reorder_date is the next due date computed from it.
  reorder_interval          NVARCHAR(20)     NULL
    CONSTRAINT ck_purchases_reorder_interval
    CHECK (reorder_interval IN (N'30_days', N'3_months', N'6_months', N'yearly')),
  reorder_date              DATE             NULL,
  reminder_email            NVARCHAR(320)    NULL,
  reminder_sent_at          DATETIME2(3)     NULL,
  supplier_name             NVARCHAR(300)    NULL,
  supplier_address          NVARCHAR(1000)   NULL,
  contact_person            NVARCHAR(200)    NULL,
  supplier_email            NVARCHAR(320)    NULL,
  contact_no                NVARCHAR(100)    NULL,
  order_mode                NVARCHAR(20)     NULL
    CONSTRAINT ck_purchases_order_mode
    CHECK (order_mode IN (N'Email', N'Phone', N'WhatsApp', N'Web portal')),
  order_portal              NVARCHAR(1000)   NULL,
  department_id             UNIQUEIDENTIFIER NULL
    CONSTRAINT fk_purchases_department REFERENCES purchase_ledger.departments(id) ON DELETE SET NULL,
  requestor_id              UNIQUEIDENTIFIER NULL
    CONSTRAINT fk_purchases_requestor REFERENCES purchase_ledger.requestors(id) ON DELETE SET NULL,
  payment_terms             NVARCHAR(300)    NULL,
  payment_mode              NVARCHAR(300)    NULL,
  supplier_reason           NVARCHAR(2000)   NULL,
  secondary_supplier_name   NVARCHAR(300)    NULL,
  secondary_contact_details NVARCHAR(1000)   NULL,
  created_by                UNIQUEIDENTIFIER NULL
    CONSTRAINT fk_purchases_created_by REFERENCES purchase_ledger.users(id) ON DELETE SET NULL,
  created_at                DATETIME2(3)     NOT NULL CONSTRAINT df_purchases_created_at DEFAULT SYSUTCDATETIME(),
  updated_at                DATETIME2(3)     NOT NULL CONSTRAINT df_purchases_updated_at DEFAULT SYSUTCDATETIME()
);

-- Photos, quotations and invoices. purchase_id is NULL between upload and saving the form;
-- uploads that are never saved are cleaned up after a week.
IF OBJECT_ID(N'purchase_ledger.purchase_files', N'U') IS NULL
CREATE TABLE purchase_ledger.purchase_files (
  id           UNIQUEIDENTIFIER NOT NULL CONSTRAINT pk_purchase_files PRIMARY KEY DEFAULT NEWID(),
  purchase_id  UNIQUEIDENTIFIER NULL INDEX ix_purchase_files_purchase_id
    CONSTRAINT fk_purchase_files_purchase REFERENCES purchase_ledger.purchases(id) ON DELETE CASCADE,
  kind         NVARCHAR(20)     NULL
    CONSTRAINT ck_purchase_files_kind CHECK (kind IN (N'photo', N'quotation', N'invoice')),
  sort_order   INT              NOT NULL CONSTRAINT df_purchase_files_sort_order DEFAULT 0,
  file_name    NVARCHAR(260)    NOT NULL,
  content_type NVARCHAR(200)    NOT NULL,
  data         VARBINARY(MAX)   NOT NULL,
  uploaded_by  UNIQUEIDENTIFIER NULL,
  created_at   DATETIME2(3)     NOT NULL CONSTRAINT df_purchase_files_created_at DEFAULT SYSUTCDATETIME()
);
