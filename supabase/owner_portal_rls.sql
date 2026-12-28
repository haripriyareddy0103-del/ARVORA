-- =====================================================================
-- ARVORA OWNER PORTAL — Supabase Database & Row Level Security (RLS)
-- Run this migration in your existing ARVORA Supabase SQL Editor.
-- All tables enforce strict server-verified owner-only access.
-- =====================================================================

-- 1. User profiles table (maps Supabase auth.users to application role & status)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  role text not null default 'user' check (role in ('owner', 'admin', 'user')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Portal content table (Manage, Publish / Unpublish)
create table if not exists public.portal_content (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  category text not null default 'Announcement',
  summary text not null default '',
  body text not null default '',
  is_published boolean not null default false,
  published_at timestamptz,
  author_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Messages & Feedback submissions table
create table if not exists public.portal_messages (
  id uuid primary key default gen_random_uuid(),
  message_type text not null default 'contact' check (message_type in ('feedback', 'contact')),
  sender_name text not null,
  sender_email text not null,
  subject text not null default '',
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- 4. Basic website settings singleton table
create table if not exists public.site_settings (
  id integer primary key default 1 check (id = 1),
  site_name text not null default 'ARVORA',
  tagline text not null default '',
  support_email text not null default '',
  public_site_url text not null default '',
  footer_text text not null default '',
  contact_form_enabled boolean not null default true,
  maintenance_mode boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.site_settings (id, site_name)
values (1, 'ARVORA')
on conflict (id) do nothing;

-- =====================================================================
-- Security helper: verifies the current authenticated user is an owner.
-- Users cannot self-promote because profiles.role cannot be updated by them.
-- =====================================================================
create or replace function public.is_arvora_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'owner'
      and status = 'active'
  );
$$;

revoke all on function public.is_arvora_owner() from public;
grant execute on function public.is_arvora_owner() to authenticated;

-- Enable Row Level Security on all tables
alter table public.profiles enable row level security;
alter table public.portal_content enable row level security;
alter table public.portal_messages enable row level security;
alter table public.site_settings enable row level security;

-- PROFILES policies
drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id or public.is_arvora_owner());

drop policy if exists "Owners can update profiles" on public.profiles;
create policy "Owners can update profiles"
  on public.profiles for update
  to authenticated
  using (public.is_arvora_owner())
  with check (public.is_arvora_owner());

-- PORTAL CONTENT policies
drop policy if exists "Public can read published content" on public.portal_content;
create policy "Public can read published content"
  on public.portal_content for select
  to anon, authenticated
  using (is_published = true or public.is_arvora_owner());

drop policy if exists "Owners manage portal content" on public.portal_content;
create policy "Owners manage portal content"
  on public.portal_content for all
  to authenticated
  using (public.is_arvora_owner())
  with check (public.is_arvora_owner());

-- PORTAL MESSAGES policies (public may submit; only owners may read or update)
drop policy if exists "Anyone may submit contact or feedback" on public.portal_messages;
create policy "Anyone may submit contact or feedback"
  on public.portal_messages for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Owners read and manage messages" on public.portal_messages;
create policy "Owners read and manage messages"
  on public.portal_messages for select
  to authenticated
  using (public.is_arvora_owner());

drop policy if exists "Owners update messages" on public.portal_messages;
create policy "Owners update messages"
  on public.portal_messages for update
  to authenticated
  using (public.is_arvora_owner())
  with check (public.is_arvora_owner());

drop policy if exists "Owners delete messages" on public.portal_messages;
create policy "Owners delete messages"
  on public.portal_messages for delete
  to authenticated
  using (public.is_arvora_owner());

-- SITE SETTINGS policies
drop policy if exists "Public reads basic site settings" on public.site_settings;
create policy "Public reads basic site settings"
  on public.site_settings for select
  to anon, authenticated
  using (true);

drop policy if exists "Owners update site settings" on public.site_settings;
create policy "Owners update site settings"
  on public.site_settings for update
  to authenticated
  using (public.is_arvora_owner())
  with check (public.is_arvora_owner());

-- After creating your owner account in Supabase Auth, promote it once in SQL Editor:
-- insert into public.profiles (id, email, full_name, role, status)
-- select id, email, coalesce(raw_user_meta_data->>'full_name', 'ARVORA Owner'), 'owner', 'active'
-- from auth.users where email = 'your-owner-email@example.com'
-- on conflict (id) do update set role = 'owner', status = 'active';
