-- Pulse by HVT · server functions

-- Atomic submission: mark participation responded (day only) and insert the anonymous response.
-- Called by the server with the service role. The response gets no link to the participation row.
create or replace function pulse_submit(
  p_participation_id text,
  p_responded_on date,
  p_response jsonb,
  p_answers jsonb
) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_updated int;
begin
  update participation set responded = true, responded_on = p_responded_on
   where id = p_participation_id and responded = false;
  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    return false;
  end if;

  insert into responses (id, survey_id, submitted_on, department, location, tenure_band, manager_key)
  values (
    p_response->>'id', p_response->>'survey_id', (p_response->>'submitted_on')::date,
    p_response->>'department', p_response->>'location', p_response->>'tenure_band', p_response->>'manager_key'
  );

  insert into answers (id, response_id, question_id, value_num, value_choice, value_text)
  select a->>'id', a->>'response_id', a->>'question_id', (a->>'value_num')::numeric,
         case when a->'value_choice' is null or jsonb_typeof(a->'value_choice') = 'null' then null
              else array(select jsonb_array_elements_text(a->'value_choice')) end,
         a->>'value_text'
    from jsonb_array_elements(p_answers) a;
  return true;
end $$;
revoke all on function pulse_submit(text, date, jsonb, jsonb) from public, anon, authenticated;

-- Thresholded theme scores for one survey and one optional filter combination.
-- Returns nothing at all when the group has fewer than the org's threshold (never below 3),
-- or when removing any one filter leaves 1..threshold-1 other responses (subtraction).
create or replace function pulse_rollup(
  p_survey_id text,
  p_department text default null,
  p_location text default null,
  p_tenure_band text default null
) returns table (theme text, score numeric, n int)
language plpgsql stable security definer set search_path = public as $$
declare
  v_org text;
  v_threshold int;
  v_n int;
  v_parent int;
begin
  select s.org_id, greatest(o.threshold, 3) into v_org, v_threshold
    from surveys s join organisations o on o.id = s.org_id where s.id = p_survey_id;
  if v_org is null or pulse_member_role(v_org) not in ('owner','admin','leadership') then
    return;
  end if;

  select count(*) into v_n from responses r
   where r.survey_id = p_survey_id
     and (p_department is null or r.department = p_department)
     and (p_location is null or r.location = p_location)
     and (p_tenure_band is null or r.tenure_band = p_tenure_band);
  if v_n < v_threshold then
    return;
  end if;

  -- Subtraction check against each parent (one filter dropped).
  if p_department is not null then
    select count(*) into v_parent from responses r where r.survey_id = p_survey_id
      and (p_location is null or r.location = p_location) and (p_tenure_band is null or r.tenure_band = p_tenure_band);
    if v_parent - v_n between 1 and v_threshold - 1 then return; end if;
  end if;
  if p_location is not null then
    select count(*) into v_parent from responses r where r.survey_id = p_survey_id
      and (p_department is null or r.department = p_department) and (p_tenure_band is null or r.tenure_band = p_tenure_band);
    if v_parent - v_n between 1 and v_threshold - 1 then return; end if;
  end if;
  if p_tenure_band is not null then
    select count(*) into v_parent from responses r where r.survey_id = p_survey_id
      and (p_department is null or r.department = p_department) and (p_location is null or r.location = p_location);
    if v_parent - v_n between 1 and v_threshold - 1 then return; end if;
  end if;

  -- Rule 3 (protect_by_subtraction) for single-dimension partitions (department, location, tenure_band).
  if exists (select 1 from organisations o where o.id = v_org and coalesce(o.protect_by_subtraction, true)) then
    if p_department is not null then
      declare
        v_hidden_sum int;
        v_next_n int;
      begin
        select coalesce(sum(cnt), 0) into v_hidden_sum from (
          select count(*)::int as cnt from responses r
           where r.survey_id = p_survey_id
             and (p_location is null or r.location = p_location)
             and (p_tenure_band is null or r.tenure_band = p_tenure_band)
           group by r.department
          having count(*) < v_threshold
        ) h;
        if v_hidden_sum > 0 and v_hidden_sum < v_threshold then
          select min(cnt) into v_next_n from (
            select count(*)::int as cnt from responses r
             where r.survey_id = p_survey_id
               and (p_location is null or r.location = p_location)
               and (p_tenure_band is null or r.tenure_band = p_tenure_band)
             group by r.department
            having count(*) >= v_threshold
          ) vis;
          if v_n = v_next_n then return; end if;
        end if;
      end;
    end if;
    if p_location is not null then
      declare
        v_hidden_sum int;
        v_next_n int;
      begin
        select coalesce(sum(cnt), 0) into v_hidden_sum from (
          select count(*)::int as cnt from responses r
           where r.survey_id = p_survey_id
             and (p_department is null or r.department = p_department)
             and (p_tenure_band is null or r.tenure_band = p_tenure_band)
           group by r.location
          having count(*) < v_threshold
        ) h;
        if v_hidden_sum > 0 and v_hidden_sum < v_threshold then
          select min(cnt) into v_next_n from (
            select count(*)::int as cnt from responses r
             where r.survey_id = p_survey_id
               and (p_department is null or r.department = p_department)
               and (p_tenure_band is null or r.tenure_band = p_tenure_band)
             group by r.location
            having count(*) >= v_threshold
          ) vis;
          if v_n = v_next_n then return; end if;
        end if;
      end;
    end if;
    if p_tenure_band is not null then
      declare
        v_hidden_sum int;
        v_next_n int;
      begin
        select coalesce(sum(cnt), 0) into v_hidden_sum from (
          select count(*)::int as cnt from responses r
           where r.survey_id = p_survey_id
             and (p_department is null or r.department = p_department)
             and (p_location is null or r.location = p_location)
           group by r.tenure_band
          having count(*) < v_threshold
        ) h;
        if v_hidden_sum > 0 and v_hidden_sum < v_threshold then
          select min(cnt) into v_next_n from (
            select count(*)::int as cnt from responses r
             where r.survey_id = p_survey_id
               and (p_department is null or r.department = p_department)
               and (p_location is null or r.location = p_location)
             group by r.tenure_band
            having count(*) >= v_threshold
          ) vis;
          if v_n = v_next_n then return; end if;
        end if;
      end;
    end if;
  end if;

  return query
    select q.theme, round(((avg(a.value_num) - 1) / 4) * 100), count(distinct r.id)::int
      from responses r
      join answers a on a.response_id = r.id
      join questions q on q.id = a.question_id and q.kind = 'scale5'
     where r.survey_id = p_survey_id
       and (p_department is null or r.department = p_department)
       and (p_location is null or r.location = p_location)
       and (p_tenure_band is null or r.tenure_band = p_tenure_band)
     group by q.theme
    having count(distinct r.id) >= v_threshold;
end $$;
revoke all on function pulse_rollup(text, text, text, text) from public, anon;
grant execute on function pulse_rollup(text, text, text, text) to authenticated;

-- Retention: delete responses (and their answers) older than the org's retention period.
create or replace function pulse_purge_old() returns int
language sql security definer set search_path = public as $$
  with gone as (
    delete from responses r using surveys s, organisations o
     where s.id = r.survey_id and o.id = s.org_id
       and r.submitted_on < current_date - (o.retention_years * 365.25)::int
    returning 1
  ) select count(*)::int from gone
$$;
revoke all on function pulse_purge_old() from public, anon, authenticated;
