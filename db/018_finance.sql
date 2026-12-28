-- Narrow, additive migration: no existing request, identity or WindyHub data is changed.
CREATE TABLE IF NOT EXISTS finance_module_migrations(key text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS finance_approval_accounts(
 slot text PRIMARY KEY CHECK(slot IN('LEVENT','EYUP','ENIS','FINAL')),
 user_id uuid UNIQUE NOT NULL REFERENCES users(id)
);
-- Verify against the existing uniquely named user accounts. Never select accounts by fuzzy name.
INSERT INTO finance_approval_accounts(slot,user_id)
SELECT v.slot,u.id FROM (VALUES
 ('LEVENT','lozgovenc','Levent','Özgövenç'),
 ('EYUP','ekayabas','Eyüp','Kayabaş'),
 ('ENIS','ebuyukkircali','Enis','Büyükkırcalı'),
 ('FINAL','sbayram','Şahin','Bayram')
) v(slot,username,first_name,last_name)
JOIN users u ON u.username=v.username AND u.first_name=v.first_name AND u.last_name=v.last_name
WHERE u.status IN('ACTIVE','ON_LEAVE') AND u.archived_at IS NULL
ON CONFLICT(slot) DO NOTHING;
-- The production migration must verify all four real accounts before enabling finance.
-- Fresh developer/test databases can seed the configured accounts in fixtures later.
CREATE TABLE IF NOT EXISTS finance_parties(
 id uuid PRIMARY KEY, name text NOT NULL CHECK(length(name) BETWEEN 2 AND 180),
 search_key text NOT NULL UNIQUE, created_by uuid NOT NULL REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS finance_payment_requests(
 id uuid PRIMARY KEY, number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 owner_id uuid NOT NULL REFERENCES users(id),
 party_id uuid REFERENCES finance_parties(id), party_name text,
 department_branch text NOT NULL DEFAULT '',
 form_data jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(form_data)='object'),
 first_approver_id uuid REFERENCES users(id), final_approver_id uuid REFERENCES users(id),
 status text NOT NULL DEFAULT 'DRAFT' CHECK(status IN('DRAFT','PENDING_FIRST','PENDING_FINAL','APPROVED','REJECTED')),
 first_decision text CHECK(first_decision IN('APPROVED','REJECTED')),
 first_decided_at timestamptz, first_reason text NOT NULL DEFAULT '',
 final_decision text CHECK(final_decision IN('APPROVED','REJECTED')),
 final_decided_at timestamptz, final_reason text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), submitted_at timestamptz,
 CHECK(status='DRAFT' OR (party_id IS NOT NULL AND first_approver_id IS NOT NULL AND final_approver_id IS NOT NULL AND submitted_at IS NOT NULL)),
 CHECK(first_approver_id IS NULL OR first_approver_id<>owner_id),
 CHECK(final_approver_id IS NULL OR final_approver_id<>owner_id),
 CHECK(first_approver_id IS NULL OR final_approver_id IS NULL OR first_approver_id<>final_approver_id),
 CHECK((first_decision IS NULL)=(first_decided_at IS NULL)),
 CHECK((final_decision IS NULL)=(final_decided_at IS NULL)),
 CHECK(status<>'PENDING_FINAL' OR first_decision='APPROVED'),
 CHECK(status<>'APPROVED' OR (first_decision='APPROVED' AND final_decision='APPROVED')),
 CHECK(final_decision IS NULL OR first_decision='APPROVED')
);
CREATE INDEX IF NOT EXISTS finance_request_owner ON finance_payment_requests(owner_id,created_at DESC);
CREATE INDEX IF NOT EXISTS finance_request_first ON finance_payment_requests(first_approver_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS finance_request_final ON finance_payment_requests(final_approver_id,status,created_at DESC);
CREATE TABLE IF NOT EXISTS finance_request_files(
 id uuid PRIMARY KEY, request_id uuid NOT NULL REFERENCES finance_payment_requests(id),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 180),
 mime text NOT NULL CHECK(mime IN('application/pdf','image/png','image/jpeg','image/webp')),
 data bytea NOT NULL CHECK(octet_length(data) BETWEEN 1 AND 2000000),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS finance_request_files_request ON finance_request_files(request_id,created_at);
INSERT INTO permissions(id,name,group_name) VALUES('finance.payment_request.view','Finans · Ödeme Talebi','Finans') ON CONFLICT(id) DO NOTHING;
-- One-time rollout to existing roles. Individual denies remain effective; excluded job titles
-- are always blocked by the live identity resolver, including when a role grants finance.
WITH applied AS (INSERT INTO finance_module_migrations(key) VALUES('finance-access-v1') ON CONFLICT DO NOTHING RETURNING key)
INSERT INTO role_permissions(role_id,permission_id)
SELECT r.id,'finance.payment_request.view' FROM roles r CROSS JOIN applied
WHERE r.active ON CONFLICT DO NOTHING;
