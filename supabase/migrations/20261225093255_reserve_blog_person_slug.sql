-- /blog is a top-level public site route. Never silently rename an existing LiveCV owner.
-- Deploy this migration before releasing the blog; if a profile already owns the exact slug,
-- fail without changing data and resolve the route collision separately.
begin;

lock table public.profiles in share row exclusive mode;
do $$
begin
  if exists (select 1 from public.profiles where lower(person_slug) = 'blog') then
    raise exception 'Cannot reserve blog: an existing profile owns the route';
  end if;
end;
$$;

create or replace function public.assign_profile_person_slug()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  reserved_slugs constant text[] := array[
    'admin', 'adminsettings', 'animations', 'api', 'blog', 'components', 'cv-templates', 'dashboard', 'data',
    'docs', 'fonts', 'i18n', 'images', 'lib', 'login', 'master-resume', 'onboarding',
    'privacy', 'resume', 'settings', 'terms', 'user', 'vendor'
  ];
  base_slug text;
  candidate_slug text;
  suffix integer := 0;
begin
  if new.person_slug is not null and (
    tg_op = 'INSERT'
    or old.person_slug is null
    or new.person_slug is distinct from old.person_slug
  ) then
    base_slug := public.normalize_person_slug(new.person_slug);
  elsif tg_op = 'UPDATE' and old.person_slug is not null then
    base_slug := old.person_slug;
  else
    base_slug := public.profile_compact_person_slug(new.first_name, new.last_name, coalesce(new.display_name, new.id::text));
  end if;

  candidate_slug := left(base_slug, 80);

  while candidate_slug = any(reserved_slugs) or exists (
    select 1
    from public.profiles p
    where p.person_slug = candidate_slug
      and p.id <> new.id
  ) loop
    suffix := suffix + 1;
    candidate_slug := concat(left(base_slug, greatest(3, 79 - char_length(suffix::text))), '-', suffix::text);
  end loop;

  new.person_slug := candidate_slug;
  return new;
end;
$$;

commit;
