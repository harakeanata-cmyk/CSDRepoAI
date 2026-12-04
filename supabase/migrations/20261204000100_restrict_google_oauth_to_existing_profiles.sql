create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  metadata_role text := new.raw_user_meta_data->>'role';
begin
  if new.raw_app_meta_data->>'provider' = 'google' then
    return new;
  end if;

  insert into public.profiles (
    id,
    email,
    full_name,
    first_name,
    middle_name,
    last_name,
    suffix,
    role,
    student_number,
    faculty_number,
    program
  )
  values (
    new.id,
    new.email,
    coalesce(
      nullif(new.raw_user_meta_data->>'full_name', ''),
      nullif(trim(concat_ws(' ',
        new.raw_user_meta_data->>'first_name',
        new.raw_user_meta_data->>'middle_name',
        new.raw_user_meta_data->>'last_name',
        new.raw_user_meta_data->>'suffix'
      )), ''),
      new.email,
      'Unnamed user'
    ),
    new.raw_user_meta_data->>'first_name',
    new.raw_user_meta_data->>'middle_name',
    new.raw_user_meta_data->>'last_name',
    new.raw_user_meta_data->>'suffix',
    case when metadata_role in ('student', 'faculty', 'admin') then metadata_role else 'student' end,
    new.raw_user_meta_data->>'student_number',
    new.raw_user_meta_data->>'faculty_number',
    new.raw_user_meta_data->>'program'
  )
  on conflict (id) do update
    set email = excluded.email;

  return new;
end;
$$;
