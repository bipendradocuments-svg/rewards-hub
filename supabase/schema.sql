-- ============================================================================
-- Rewards Hub — Supabase / PostgreSQL Relational Schema & Row-Level Security
-- Covers Sections 14, 15, and 16 of the Rewards Hub Architecture Specification
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Users Profile (extends Supabase auth.users)
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  display_name text not null,
  preferred_currency text not null default 'INR',
  reminder_offsets_days integer[] not null default array[90, 60, 30, 7, 0],
  email_notifications_enabled boolean not null default true,
  push_notifications_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Family Members (supports individual vs pooled family rewards)
create table if not exists public.family_members (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.users(id) on delete cascade,
  linked_user_id uuid references public.users(id) on delete set null,
  full_name text not null,
  relationship text not null check (relationship in ('self', 'spouse', 'child', 'parent', 'sibling', 'other')),
  email text,
  avatar_color text not null default '#0F1E36',
  can_view_shared boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_family_members_owner on public.family_members(owner_user_id);

-- 3. Membership Programmes Catalogue (built-in + user-created custom programmes)
create table if not exists public.membership_programmes (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references public.users(id) on delete cascade, -- null for global system catalogue
  name text not null,
  category text not null, -- 'airlines', 'hotels', 'cards', 'lounge', 'insurance', 'shopping', 'dining', 'subscription', or custom
  currency_unit text not null default 'Points',
  official_website text,
  default_earning_rules text,
  default_expiry_type text not null default 'inactivity_months'
    check (default_expiry_type in ('fixed_date', 'inactivity_months', 'no_expiry')),
  default_inactivity_months integer,
  supports_family_pooling boolean not null default false,
  sync_capability text not null default 'manual_and_import'
    check (sync_capability in ('gmail_oauth_supported', 'partner_api_planned', 'account_aggregator_planned', 'manual_and_import')),
  default_inr_per_point numeric(10, 4) not null default 0.5000,
  created_at timestamptz not null default now()
);

-- 4. Membership Accounts
create table if not exists public.membership_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  family_member_id uuid references public.family_members(id) on delete set null,
  programme_id uuid references public.membership_programmes(id) on delete set null,
  programme_name text not null,
  category text not null,
  custom_category_label text,
  membership_number_encrypted text not null, -- stored encrypted via pgcrypto / app-layer KMS
  account_holder_name text not null,
  tier_status text not null default 'Member',
  currency_unit text not null default 'Points',
  opening_balance bigint not null default 0,
  earning_rules text,
  joining_date date,
  renewal_date date,
  expiry_rule_type text not null default 'inactivity_months'
    check (expiry_rule_type in ('fixed_date', 'inactivity_months', 'no_expiry')),
  inactivity_months integer,
  status_expiry_date date,
  official_website text,
  is_family_pooled boolean not null default false,
  pool_group_name text,
  estimated_unit_value numeric(10, 4) not null default 0.5000,
  is_archived boolean not null default false,
  source text not null default 'manual',
  notes text,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_membership_accounts_user on public.membership_accounts(user_id, is_archived);

-- 5. Reward Balances (materialized/cached snapshot calculated from opening_balance + transactions)
create table if not exists public.reward_balances (
  membership_account_id uuid primary key references public.membership_accounts(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  calculated_balance bigint not null default 0,
  expiring_90d_balance bigint not null default 0,
  next_expiry_date date,
  estimated_monetary_value numeric(14, 2) not null default 0,
  last_activity_date date,
  updated_at timestamptz not null default now()
);

-- 6. Points Transactions
create table if not exists public.points_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  membership_account_id uuid not null references public.membership_accounts(id) on delete cascade,
  contributed_by_family_member_id uuid references public.family_members(id) on delete set null,
  transaction_date date not null,
  transaction_type text not null check (transaction_type in ('earned', 'redeemed', 'transferred_in', 'transferred_out', 'adjustment', 'expired')),
  points_delta bigint not null,
  related_activity text,
  earning_source text,
  source_channel text not null default 'manual' check (source_channel in ('manual', 'gmail_import', 'document_ocr', 'api_sync')),
  transfer_partner_account_id uuid references public.membership_accounts(id) on delete set null,
  conversion_ratio text,
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists idx_points_transactions_account_date on public.points_transactions(membership_account_id, transaction_date desc);

-- 7. Points Expiry Batches (granular per-batch expiry tracking, never assumes single expiry date)
create table if not exists public.points_expiry_batches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  membership_account_id uuid not null references public.membership_accounts(id) on delete cascade,
  source_transaction_id uuid references public.points_transactions(id) on delete set null,
  batch_label text not null,
  initial_points bigint not null check (initial_points >= 0),
  remaining_points bigint not null check (remaining_points >= 0),
  earned_date date not null,
  expiry_date date not null,
  status text not null default 'active' check (status in ('active', 'depleted', 'expired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_points_batches_expiry on public.points_expiry_batches(user_id, expiry_date) where status = 'active';

-- 8. Vouchers
create table if not exists public.vouchers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  membership_account_id uuid references public.membership_accounts(id) on delete set null,
  family_member_id uuid references public.family_members(id) on delete set null,
  is_shared_family boolean not null default false,
  voucher_name text not null,
  voucher_type text not null check (voucher_type in ('free_night', 'flight_voucher', 'hotel_voucher', 'lounge_pass', 'upgrade_certificate', 'dining_voucher', 'gift_voucher', 'other')),
  issuing_programme text not null,
  voucher_code text,
  monetary_value numeric(12, 2),
  is_guaranteed_cash_value boolean not null default false,
  issue_date date,
  expiry_date date not null,
  redemption_conditions text,
  redemption_status text not null default 'available' check (redemption_status in ('available', 'partially_used', 'redeemed', 'expired')),
  total_uses integer not null default 1 check (total_uses >= 1),
  remaining_uses integer not null default 1 check (remaining_uses >= 0),
  source text not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_vouchers_user_expiry on public.vouchers(user_id, expiry_date);

-- 9. Membership Benefits
create table if not exists public.membership_benefits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  membership_account_id uuid not null references public.membership_accounts(id) on delete cascade,
  benefit_name text not null,
  benefit_category text not null check (benefit_category in ('complimentary_night', 'room_upgrade', 'lounge_visit', 'priority_boarding', 'complimentary_baggage', 'dining_discount', 'flight_upgrade', 'other')),
  annual_quota integer,
  used_count integer not null default 0,
  reset_or_expiry_date date,
  conditions text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 10. Benefit Usage Log
create table if not exists public.benefit_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  benefit_id uuid not null references public.membership_benefits(id) on delete cascade,
  used_on date not null default current_date,
  quantity integer not null default 1,
  location_or_trip text,
  notes text,
  created_at timestamptz not null default now()
);

-- 11. Travel Bookings (Flights)
create table if not exists public.travel_bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  membership_account_id uuid references public.membership_accounts(id) on delete set null,
  family_member_id uuid references public.family_members(id) on delete set null,
  airline text not null,
  flight_number text not null,
  booking_reference text,
  departure_airport text not null,
  arrival_airport text not null,
  travel_date date not null,
  passenger_name text not null,
  loyalty_programme_used text,
  points_earned bigint not null default 0,
  points_redeemed bigint not null default 0,
  source text not null default 'manual',
  imported_at timestamptz,
  created_at timestamptz not null default now()
);

-- 12. Hotel Stays
create table if not exists public.hotel_stays (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  membership_account_id uuid references public.membership_accounts(id) on delete set null,
  family_member_id uuid references public.family_members(id) on delete set null,
  hotel_name text not null,
  programme_name text,
  booking_reference text,
  check_in_date date not null,
  check_out_date date not null,
  nights_stayed integer not null check (nights_stayed >= 1),
  guest_name text not null,
  points_earned bigint not null default 0,
  points_redeemed bigint not null default 0,
  source text not null default 'manual',
  imported_at timestamptz,
  created_at timestamptz not null default now()
);

-- 13. Reminders
create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  target_type text not null check (target_type in ('loyalty_points', 'airline_miles', 'hotel_points', 'membership_status', 'credit_card_rewards', 'free_night_certificate', 'flight_voucher', 'hotel_voucher', 'lounge_pass', 'other_benefit')),
  target_id uuid,
  title text not null,
  programme_name text not null,
  expiry_date date not null,
  lead_days integer[] not null default array[90, 60, 30, 7, 0],
  status text not null default 'active' check (status in ('active', 'snoozed', 'completed', 'dismissed')),
  snoozed_until date,
  completed_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_reminders_user_status_expiry on public.reminders(user_id, status, expiry_date);

-- 14. Notifications History
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  reminder_id uuid references public.reminders(id) on delete set null,
  channel text not null check (channel in ('in_app', 'push', 'email')),
  severity text not null default 'info' check (severity in ('info', 'warning', 'urgent')),
  title text not null,
  body text not null,
  is_read boolean not null default false,
  sent_at timestamptz not null default now()
);

-- 15. Connected Integrations (OAuth tokens stored encrypted in Vault, never exposed to client)
create table if not exists public.connected_integrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  provider text not null, -- 'gmail_oauth', 'account_aggregator', etc.
  account_identifier text not null,
  scopes text[] not null default '{}',
  vault_secret_id uuid, -- references supabase vault.secrets, never plaintext token in public schema
  status text not null default 'connected' check (status in ('connected', 'revoked', 'expired', 'error')),
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 16. Sync History
create table if not exists public.sync_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  integration_id uuid references public.connected_integrations(id) on delete set null,
  sync_source text not null,
  records_detected integer not null default 0,
  records_confirmed integer not null default 0,
  status text not null check (status in ('pending_review', 'confirmed', 'failed')),
  summary text,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

-- 17. Uploaded Documents (OCR & confirmation workflow)
create table if not exists public.uploaded_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  membership_account_id uuid references public.membership_accounts(id) on delete set null,
  file_name text not null,
  mime_type text not null,
  storage_object_path text,
  document_category text not null check (document_category in ('statement_pdf', 'membership_card', 'screenshot', 'booking_confirmation', 'reward_certificate', 'email_eml')),
  extracted_payload jsonb,
  review_status text not null default 'pending_review' check (review_status in ('pending_review', 'confirmed', 'rejected')),
  uploaded_at timestamptz not null default now(),
  reviewed_at timestamptz
);

-- 18. Security Audit Logs (Section 16)
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  action text not null,
  entity_type text not null,
  entity_id text,
  summary text not null,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- Row-Level Security (RLS) — Users can only access private & authorised family records
-- ============================================================================
alter table public.users enable row level security;
alter table public.family_members enable row level security;
alter table public.membership_programmes enable row level security;
alter table public.membership_accounts enable row level security;
alter table public.reward_balances enable row level security;
alter table public.points_transactions enable row level security;
alter table public.points_expiry_batches enable row level security;
alter table public.vouchers enable row level security;
alter table public.membership_benefits enable row level security;
alter table public.benefit_usage enable row level security;
alter table public.travel_bookings enable row level security;
alter table public.hotel_stays enable row level security;
alter table public.reminders enable row level security;
alter table public.notifications enable row level security;
alter table public.connected_integrations enable row level security;
alter table public.sync_history enable row level security;
alter table public.uploaded_documents enable row level security;
alter table public.audit_logs enable row level security;

-- Helper function checking whether auth.uid() is an authorised family member of owner_id
create or replace function public.is_authorised_family_viewer(owner_id uuid)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1
    from public.family_members fm
    where fm.owner_user_id = owner_id
      and fm.linked_user_id = auth.uid()
      and fm.can_view_shared = true
  );
$$;

create policy "Users manage own profile" on public.users
  for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "Users manage own family profiles" on public.family_members
  for all using (auth.uid() = owner_user_id or auth.uid() = linked_user_id)
  with check (auth.uid() = owner_user_id);

create policy "Read global or own programmes" on public.membership_programmes
  for select using (owner_user_id is null or auth.uid() = owner_user_id);

create policy "Manage own custom programmes" on public.membership_programmes
  for all using (auth.uid() = owner_user_id) with check (auth.uid() = owner_user_id);

create policy "Owner full access to membership accounts" on public.membership_accounts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Family read pooled membership accounts" on public.membership_accounts
  for select using (is_family_pooled = true and public.is_authorised_family_viewer(user_id));

create policy "Owner access reward balances" on public.reward_balances
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Owner access points transactions" on public.points_transactions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Owner access points expiry batches" on public.points_expiry_batches
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Owner full access vouchers" on public.vouchers
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Family read shared vouchers" on public.vouchers
  for select using (is_shared_family = true and public.is_authorised_family_viewer(user_id));

create policy "Owner access membership benefits" on public.membership_benefits
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Owner access benefit usage" on public.benefit_usage
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Owner access travel bookings" on public.travel_bookings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Owner access hotel stays" on public.hotel_stays
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Owner access reminders" on public.reminders
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Owner access notifications" on public.notifications
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Owner access connected integrations" on public.connected_integrations
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Owner access sync history" on public.sync_history
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Owner access uploaded documents" on public.uploaded_documents
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Owner access audit logs" on public.audit_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
