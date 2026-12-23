-- DRAFT for review. Not applied to any database.
create table public.community_reports (
  id uuid primary key default gen_random_uuid(),
  resort_id text not null check (length(resort_id) <= 80),
  author uuid not null default auth.uid() references auth.users(id) on delete cascade,
  observed_at timestamptz not null, created_at timestamptz not null default now(),
  area text check (area in ('base','mid','summit','parking')),
  surface text check (surface in ('powder','packed','hardpack','icy','wet','slush')),
  fresh_cm numeric check (fresh_cm between 0 and 300),
  visibility smallint check (visibility between 1 and 5), wind smallint check (wind between 1 and 5),
  lift_line_min smallint check (lift_line_min between 0 and 240), crowding smallint check (crowding between 1 and 5), parking smallint check (parking between 1 and 5),
  note text check (length(note) <= 280 and note !~* 'https?://'),
  status text not null default 'visible' check (status in ('visible','hidden','removed')),
  constraint recent check (observed_at <= created_at + interval '5 minutes' and observed_at > created_at - interval '24 hours')
);
create index on public.community_reports (resort_id, observed_at desc) where status = 'visible';
create table public.community_flags (report_id uuid references public.community_reports(id) on delete cascade, flagger uuid not null default auth.uid() references auth.users(id) on delete cascade, reason text check (length(reason) <= 200), primary key (report_id, flagger));
alter table public.community_reports enable row level security; alter table public.community_flags enable row level security;
-- Authors see and delete their own rows. Everyone else reads the view below, which leaves the author out.
create policy own_read on public.community_reports for select to authenticated using (author = auth.uid());
create policy own_insert on public.community_reports for insert to authenticated with check (author = auth.uid() and status = 'visible');
create policy own_delete on public.community_reports for delete to authenticated using (author = auth.uid());
create policy flag_insert on public.community_flags for insert to authenticated with check (flagger = auth.uid());
create view public.community_reports_public as select id, resort_id, observed_at, area, surface, fresh_cm, visibility, wind, lift_line_min, crowding, parking, note from public.community_reports where status = 'visible' and observed_at > now() - interval '48 hours';
revoke all on public.community_reports_public from anon, authenticated; grant select on public.community_reports_public to anon, authenticated;
create function public.community_rate_limit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.community_reports where author = new.author and resort_id = new.resort_id and created_at > now() - interval '1 hour') >= 1
  or (select count(*) from public.community_reports where author = new.author and created_at > now() - interval '1 day') >= 5 then raise exception 'Too many reports. Try again later.'; end if;
  new.created_at := now(); return new;
end $$;
create trigger community_rate before insert on public.community_reports for each row execute function public.community_rate_limit();
create function public.community_auto_hide() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.community_reports set status = 'hidden' where id = new.report_id and status = 'visible' and (select count(*) from public.community_flags where report_id = new.report_id) >= 3; return new;
end $$;
create trigger community_hide after insert on public.community_flags for each row execute function public.community_auto_hide();
