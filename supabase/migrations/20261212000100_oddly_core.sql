-- ODDLY core schema. Wishwell objects are preserved during cutover.
create extension if not exists pgcrypto;
do $$ begin create type public.oddly_question_status as enum ('draft','review','approved','retired'); exception when duplicate_object then null; end $$;
do $$ begin create type public.oddly_match_mode as enum ('duel','room','bot'); exception when duplicate_object then null; end $$;
do $$ begin create type public.oddly_match_status as enum ('queued','lobby','in_progress','finished','abandoned'); exception when duplicate_object then null; end $$;
do $$ begin create type public.oddly_move_result as enum ('accepted','duplicate','invalid','timeout','tech_error','ambiguous','pending_review'); exception when duplicate_object then null; end $$;
do $$ begin create type public.oddly_correction_type as enum ('none','typo','layout','prefix','llm'); exception when duplicate_object then null; end $$;

create table if not exists public.oddly_players (
 id uuid primary key default gen_random_uuid(), user_id uuid unique references auth.users(id) on delete set null,
 guest_token_hash text unique, nickname text not null check(char_length(nickname) between 2 and 24),
 is_anonymous boolean not null default true, rating integer not null default 1000 check(rating between 0 and 10000),
 games integer not null default 0 check(games>=0), wins integer not null default 0 check(wins>=0),
 daily_streak integer not null default 0 check(daily_streak>=0), last_daily_date date,
 role text not null default 'player' check(role in ('player','admin','moderator')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.oddly_questions (
 id uuid primary key default gen_random_uuid(), text text not null, category text not null,
 difficulty smallint not null default 2 check(difficulty between 1 and 5),
 status public.oddly_question_status not null default 'draft', source text,
 normalization_config jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(),
 approved_at timestamptz, created_by uuid references public.oddly_players(id) on delete set null
);
create table if not exists public.oddly_answers (
 id uuid primary key default gen_random_uuid(), question_id uuid not null references public.oddly_questions(id) on delete cascade,
 display text not null, normalized text not null, stem_key text, aliases text[] not null default '{}',
 known smallint not null check(known between 1 and 100),
 origin text not null default 'moderator' check(origin in ('llm','wikidata','moderator','fallback')),
 flagged boolean not null default false, created_at timestamptz not null default now(), unique(question_id,normalized)
);
create index if not exists oddly_answers_question_idx on public.oddly_answers(question_id);
create index if not exists oddly_answers_stem_idx on public.oddly_answers(question_id,stem_key);
create table if not exists public.oddly_typo_cache (
 id uuid primary key default gen_random_uuid(), question_id uuid not null references public.oddly_questions(id) on delete cascade,
 normalized_input text not null, answer_id uuid references public.oddly_answers(id) on delete set null,
 decided_by text not null check(decided_by in ('rule','llm','moderator')), active boolean not null default true,
 created_at timestamptz not null default now(), unique(question_id,normalized_input)
);
create table if not exists public.oddly_daily_sets (
 id uuid primary key default gen_random_uuid(), local_date date not null unique,
 timezone text not null default 'Europe/Minsk', question_ids uuid[] not null check(cardinality(question_ids)=7),
 frozen_scores jsonb not null default '{}'::jsonb, published_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.oddly_matches (
 id uuid primary key default gen_random_uuid(), code text unique, mode public.oddly_match_mode not null,
 status public.oddly_match_status not null default 'queued', rated boolean not null default false,
 config jsonb not null default '{"rounds":3,"turn_seconds":15,"winner_bonus":50,"max_answers_per_player":10}'::jsonb,
 current_round smallint not null default 1, current_seat smallint, turn_deadline_at timestamptz,
 state_version bigint not null default 1, created_by uuid references public.oddly_players(id) on delete set null,
 created_at timestamptz not null default now(), started_at timestamptz, finished_at timestamptz
);
create table if not exists public.oddly_match_players (
 match_id uuid not null references public.oddly_matches(id) on delete cascade,
 player_id uuid not null references public.oddly_players(id) on delete cascade,
 seat smallint not null check(seat between 0 and 7), kind text not null default 'human' check(kind in ('human','bot')),
 total integer not null default 0, round_points integer not null default 0, is_eliminated boolean not null default false,
 result text, rating_before integer, rating_after integer, last_seen_at timestamptz,
 timeouts_first_turn_streak smallint not null default 0, joined_at timestamptz not null default now(),
 primary key(match_id,player_id), unique(match_id,seat)
);
create index if not exists oddly_match_players_player_idx on public.oddly_match_players(player_id);
alter table public.oddly_match_players add column if not exists is_active boolean not null default true;
create unique index if not exists oddly_one_active_match_per_player_idx on public.oddly_match_players(player_id) where is_active;
create table if not exists public.oddly_match_rounds (
 match_id uuid not null references public.oddly_matches(id) on delete cascade, round_no smallint not null,
 question_id uuid not null references public.oddly_questions(id), starter_seat smallint not null,
 status text not null default 'active' check(status in ('active','finished')), winner_seat smallint,
 started_at timestamptz not null default now(), finished_at timestamptz, primary key(match_id,round_no)
);
create table if not exists public.oddly_match_moves (
 id uuid primary key default gen_random_uuid(), match_id uuid not null, round_no smallint not null,
 seat smallint not null, move_no integer not null, idempotency_key uuid not null,
 raw_input text not null check(char_length(raw_input) between 1 and 80),
 matched_answer_id uuid references public.oddly_answers(id),
 correction_type public.oddly_correction_type not null default 'none', corrected_text text,
 base_score smallint check(base_score between 0 and 100), points smallint not null default 0 check(points between 0 and 150),
 result public.oddly_move_result not null, created_at timestamptz not null default now(),
 unique(match_id,idempotency_key), unique(match_id,round_no,move_no),
 foreign key(match_id,round_no) references public.oddly_match_rounds(match_id,round_no) on delete cascade
);
create index if not exists oddly_moves_round_idx on public.oddly_match_moves(match_id,round_no,move_no);
create table if not exists public.oddly_matchmaking_queue (
 player_id uuid primary key references public.oddly_players(id) on delete cascade, rating integer not null,
 enqueued_at timestamptz not null default now()
);
create index if not exists oddly_queue_rating_idx on public.oddly_matchmaking_queue(rating,enqueued_at);
create table if not exists public.oddly_plays (
 id uuid primary key default gen_random_uuid(), player_id uuid not null references public.oddly_players(id) on delete cascade,
 local_date date not null, mode text not null check(mode in ('daily','archive')),
 started_at timestamptz not null default now(), finished_at timestamptz, total integer not null default 0,
 percentile numeric(5,2), unique(player_id,local_date,mode)
);
create table if not exists public.oddly_attempts (
 id uuid primary key default gen_random_uuid(), play_id uuid not null references public.oddly_plays(id) on delete cascade,
 question_id uuid not null references public.oddly_questions(id), position smallint not null check(position between 1 and 7),
 issued_at timestamptz not null, deadline_at timestamptz not null, submitted_at timestamptz, raw_input text,
 matched_answer_id uuid references public.oddly_answers(id), correction_type public.oddly_correction_type not null default 'none',
 corrected_text text, base_score smallint, score smallint not null default 0,
 status public.oddly_move_result not null default 'pending_review', unique(play_id,position)
);
create table if not exists public.oddly_llm_verdicts (
 id uuid primary key default gen_random_uuid(), question_id uuid not null references public.oddly_questions(id) on delete cascade,
 normalized_input text not null, valid boolean not null, known smallint check(known between 1 and 100),
 kind text not null check(kind in ('validity','typo_judge')), candidate_answer_id uuid references public.oddly_answers(id),
 model text, created_at timestamptz not null default now(), unique(question_id,normalized_input,kind)
);
create table if not exists public.oddly_disputes (
 id uuid primary key default gen_random_uuid(), player_id uuid references public.oddly_players(id) on delete set null,
 question_id uuid references public.oddly_questions(id) on delete cascade, match_id uuid references public.oddly_matches(id) on delete cascade,
 move_id uuid references public.oddly_match_moves(id) on delete cascade, raw_input text not null, proposed_answer text,
 status text not null default 'open' check(status in ('open','accepted','rejected')),
 moderator_id uuid references public.oddly_players(id), resolution_note text, created_at timestamptz not null default now(), resolved_at timestamptz
);
create table if not exists public.oddly_reactions (
 id uuid primary key default gen_random_uuid(), match_id uuid not null references public.oddly_matches(id) on delete cascade,
 player_id uuid not null references public.oddly_players(id) on delete cascade,
 reaction text not null check(reaction in ('gg','thinking','wow','nice','oops','clap')), created_at timestamptz not null default now()
);
create index if not exists oddly_reactions_rate_idx on public.oddly_reactions(player_id,created_at desc);
create table if not exists public.oddly_reports (
 id uuid primary key default gen_random_uuid(), reporter_id uuid not null references public.oddly_players(id) on delete cascade,
 reported_id uuid not null references public.oddly_players(id) on delete cascade,
 match_id uuid references public.oddly_matches(id) on delete set null, reason text not null,
 status text not null default 'open' check(status in ('open','reviewed','actioned','dismissed')), created_at timestamptz not null default now()
);
create table if not exists public.oddly_blocks (
 blocker_id uuid not null references public.oddly_players(id) on delete cascade,
 blocked_id uuid not null references public.oddly_players(id) on delete cascade,
 created_at timestamptz not null default now(), primary key(blocker_id,blocked_id), check(blocker_id<>blocked_id)
);
create table if not exists public.oddly_groups (
 id uuid primary key default gen_random_uuid(), code text not null unique,
 name text not null check(char_length(name) between 2 and 32),
 owner_id uuid not null references public.oddly_players(id) on delete cascade, created_at timestamptz not null default now()
);
create table if not exists public.oddly_group_members (
 group_id uuid not null references public.oddly_groups(id) on delete cascade,
 player_id uuid not null references public.oddly_players(id) on delete cascade,
 joined_at timestamptz not null default now(), primary key(group_id,player_id)
);
create table if not exists public.oddly_rating_history (
 id uuid primary key default gen_random_uuid(), player_id uuid not null references public.oddly_players(id) on delete cascade,
 match_id uuid not null references public.oddly_matches(id) on delete cascade,
 rating_before integer not null, rating_after integer not null, delta integer not null, created_at timestamptz not null default now()
);
create index if not exists oddly_rating_history_player_idx on public.oddly_rating_history(player_id,created_at desc);
create table if not exists public.oddly_audit_log (
 id uuid primary key default gen_random_uuid(), actor_id uuid references public.oddly_players(id) on delete set null,
 action text not null, entity_type text not null, entity_id uuid, before_data jsonb, after_data jsonb, created_at timestamptz not null default now()
);

-- All direct client access denied. Server routes use the service-role key.
do $$ declare t text; begin
 foreach t in array array['oddly_players','oddly_questions','oddly_answers','oddly_typo_cache','oddly_daily_sets','oddly_matches','oddly_match_players','oddly_match_rounds','oddly_match_moves','oddly_matchmaking_queue','oddly_plays','oddly_attempts','oddly_llm_verdicts','oddly_disputes','oddly_reactions','oddly_reports','oddly_blocks','oddly_groups','oddly_group_members','oddly_rating_history','oddly_audit_log'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on table public.%I from anon, authenticated',t);
  execute format('grant all on table public.%I to service_role',t);
 end loop;
end $$;

create or replace function public.oddly_score_from_known(p_known smallint)
returns smallint language sql immutable strict set search_path=''
as $$ select greatest(10,least(100,101-p_known))::smallint $$;
revoke all on function public.oddly_score_from_known(smallint) from public,anon,authenticated;
grant execute on function public.oddly_score_from_known(smallint) to service_role;

-- Trusted server calls this only after answer-engine validation. DB re-checks turn, question,
-- deadline, answer uniqueness and idempotency under a row lock.
create or replace function public.oddly_submit_move(
 p_match_id uuid,p_player_id uuid,p_round_no smallint,p_idempotency_key uuid,p_raw_input text,
 p_answer_id uuid,p_result public.oddly_move_result,p_correction public.oddly_correction_type default 'none',p_corrected_text text default null
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.oddly_matches%rowtype; r public.oddly_match_rounds%rowtype; mp public.oddly_match_players%rowtype;
 a public.oddly_answers%rowtype; pts integer:=0; next_seat smallint; active_count integer; winner smallint; move_id uuid; move_no integer; limit_reached boolean:=false; top_points integer; top_count integer;
begin
 if p_raw_input is null or char_length(trim(p_raw_input)) not between 1 and 80 then raise exception 'invalid_input' using errcode='22023'; end if;
 select * into m from public.oddly_matches where id=p_match_id for update;
 if not found or m.status<>'in_progress' then raise exception 'match_not_active' using errcode='P0002'; end if;
 if exists(select 1 from public.oddly_match_moves where match_id=p_match_id and idempotency_key=p_idempotency_key) then
  select id into move_id from public.oddly_match_moves where match_id=p_match_id and idempotency_key=p_idempotency_key;
  return jsonb_build_object('status','duplicate_request','move_id',move_id,'state_version',m.state_version);
 end if;
 select * into r from public.oddly_match_rounds where match_id=p_match_id and round_no=p_round_no for update;
 if not found or r.status<>'active' or m.current_round<>p_round_no then raise exception 'round_not_active' using errcode='P0002'; end if;
 select * into mp from public.oddly_match_players where match_id=p_match_id and player_id=p_player_id for update;
 if not found or mp.seat<>m.current_seat or mp.is_eliminated then raise exception 'not_your_turn' using errcode='42501'; end if;
 if m.turn_deadline_at is not null and clock_timestamp()>m.turn_deadline_at then raise exception 'turn_expired' using errcode='57014'; end if;
 if p_result in ('tech_error','ambiguous','pending_review') then return jsonb_build_object('status',p_result,'state_version',m.state_version); end if;
 if p_result='accepted' then
  if p_answer_id is null then raise exception 'answer_required' using errcode='22023'; end if;
  select * into a from public.oddly_answers where id=p_answer_id and question_id=r.question_id;
  if not found then raise exception 'answer_not_for_question' using errcode='22023'; end if;
  if exists(select 1 from public.oddly_match_moves where match_id=p_match_id and round_no=p_round_no and result='accepted' and matched_answer_id=p_answer_id) then p_result:='duplicate';
  else pts:=public.oddly_score_from_known(a.known); end if;
 end if;
 select coalesce(max(move_no),0)+1 into move_no from public.oddly_match_moves where match_id=p_match_id and round_no=p_round_no;
 insert into public.oddly_match_moves(match_id,round_no,seat,move_no,idempotency_key,raw_input,matched_answer_id,correction_type,corrected_text,base_score,points,result)
 values(p_match_id,p_round_no,mp.seat,move_no,p_idempotency_key,trim(p_raw_input),case when p_result='accepted' then p_answer_id end,p_correction,p_corrected_text,case when p_result='accepted' then pts end,pts,p_result) returning id into move_id;
 if p_result='accepted' then
  update public.oddly_match_players set total=total+pts,round_points=round_points+pts where match_id=p_match_id and player_id=p_player_id;
  if (select count(*) from public.oddly_match_moves where match_id=p_match_id and round_no=p_round_no and seat=mp.seat and result='accepted')>=coalesce((m.config->>'max_answers_per_player')::int,10) then update public.oddly_match_players set is_eliminated=true where match_id=p_match_id and player_id=p_player_id; limit_reached:=true; end if;
 else update public.oddly_match_players set is_eliminated=true where match_id=p_match_id and player_id=p_player_id; end if;
 select count(*) into active_count from public.oddly_match_players where match_id=p_match_id and not is_eliminated;
 if active_count<=1 or limit_reached then
  if limit_reached then
   select max(round_points) into top_points from public.oddly_match_players where match_id=p_match_id;
   select count(*) into top_count from public.oddly_match_players where match_id=p_match_id and round_points=top_points;
   if top_count=1 then select seat into winner from public.oddly_match_players where match_id=p_match_id and round_points=top_points limit 1; else winner:=null; end if;
  else
   select seat into winner from public.oddly_match_players where match_id=p_match_id and not is_eliminated limit 1;
  end if;
  update public.oddly_match_rounds set status='finished',winner_seat=winner,finished_at=now() where match_id=p_match_id and round_no=p_round_no;
  if winner is not null then update public.oddly_match_players set total=total+coalesce((m.config->>'winner_bonus')::int,50) where match_id=p_match_id and seat=winner; end if;
  update public.oddly_matches set turn_deadline_at=null,state_version=state_version+1 where id=p_match_id;
  return jsonb_build_object('status','round_finished','winner_seat',winner,'move_id',move_id);
 end if;
 select seat into next_seat from public.oddly_match_players where match_id=p_match_id and not is_eliminated and seat>mp.seat order by seat limit 1;
 if next_seat is null then select seat into next_seat from public.oddly_match_players where match_id=p_match_id and not is_eliminated order by seat limit 1; end if;
 update public.oddly_matches set current_seat=next_seat,turn_deadline_at=clock_timestamp()+make_interval(secs=>coalesce((config->>'turn_seconds')::int,15)),state_version=state_version+1 where id=p_match_id;
 return jsonb_build_object('status','move_recorded','move_id',move_id,'next_seat',next_seat);
end $$;
revoke all on function public.oddly_submit_move(uuid,uuid,smallint,uuid,text,uuid,public.oddly_move_result,public.oddly_correction_type,text) from public,anon,authenticated;
grant execute on function public.oddly_submit_move(uuid,uuid,smallint,uuid,text,uuid,public.oddly_move_result,public.oddly_correction_type,text) to service_role;

-- Lazy, idempotent timeout transition. Repeated ticks serialize on the match row.
create or replace function public.oddly_tick_match(p_match_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.oddly_matches%rowtype; r public.oddly_match_rounds%rowtype;
 mp public.oddly_match_players%rowtype; next_seat smallint; active_count integer; winner smallint; move_no integer; move_id uuid;
begin
 select * into m from public.oddly_matches where id=p_match_id for update;
 if not found or m.status<>'in_progress' then return jsonb_build_object('status','not_active'); end if;
 if m.turn_deadline_at is null or clock_timestamp()<=m.turn_deadline_at then return jsonb_build_object('status','not_due','state_version',m.state_version); end if;
 select * into r from public.oddly_match_rounds where match_id=p_match_id and round_no=m.current_round for update;
 if not found or r.status<>'active' then return jsonb_build_object('status','round_not_active'); end if;
 select * into mp from public.oddly_match_players where match_id=p_match_id and seat=m.current_seat for update;
 if not found or mp.is_eliminated then return jsonb_build_object('status','stale_turn','state_version',m.state_version); end if;
 select coalesce(max(move_no),0)+1 into move_no from public.oddly_match_moves where match_id=p_match_id and round_no=m.current_round;
 insert into public.oddly_match_moves(match_id,round_no,seat,move_no,idempotency_key,raw_input,result)
 values(p_match_id,m.current_round,mp.seat,move_no,gen_random_uuid(),'Время вышло','timeout') returning id into move_id;
 update public.oddly_match_players set is_eliminated=true where match_id=p_match_id and player_id=mp.player_id;
 select count(*) into active_count from public.oddly_match_players where match_id=p_match_id and not is_eliminated;
 if active_count<=1 then
  select seat into winner from public.oddly_match_players where match_id=p_match_id and not is_eliminated limit 1;
  update public.oddly_match_rounds set status='finished',winner_seat=winner,finished_at=now() where match_id=p_match_id and round_no=m.current_round;
  if winner is not null then update public.oddly_match_players set total=total+coalesce((m.config->>'winner_bonus')::int,50) where match_id=p_match_id and seat=winner; end if;
  update public.oddly_matches set turn_deadline_at=null,state_version=state_version+1 where id=p_match_id;
  return jsonb_build_object('status','round_finished','winner_seat',winner,'move_id',move_id);
 end if;
 select seat into next_seat from public.oddly_match_players where match_id=p_match_id and not is_eliminated and seat>mp.seat order by seat limit 1;
 if next_seat is null then select seat into next_seat from public.oddly_match_players where match_id=p_match_id and not is_eliminated order by seat limit 1; end if;
 update public.oddly_matches set current_seat=next_seat,turn_deadline_at=clock_timestamp()+make_interval(secs=>coalesce((config->>'turn_seconds')::int,15)),state_version=state_version+1 where id=p_match_id;
 return jsonb_build_object('status','timeout_recorded','next_seat',next_seat,'move_id',move_id);
end $$;
revoke all on function public.oddly_tick_match(uuid) from public,anon,authenticated;
grant execute on function public.oddly_tick_match(uuid) to service_role;

-- Advances the match after a round recap, or finalizes the match and applies Elo exactly once.
create or replace function public.oddly_advance_match_round(
 p_match_id uuid,p_next_question_id uuid default null,p_next_starter_seat smallint default null
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 m public.oddly_matches%rowtype; r public.oddly_match_rounds%rowtype;
 total_rounds integer; turn_seconds integer; p1 uuid; p2 uuid; kind1 text; kind2 text;
 rating1 integer; rating2 integer; games1 integer; games2 integer; total1 integer; total2 integer;
 last1 integer; last2 integer; actual1 numeric; expected1 numeric; k1 integer; k2 integer;
 delta1 integer; delta2 integer; repeats integer; repeat_factor numeric;
 result1 text; result2 text; participants integer;
begin
 select * into m from public.oddly_matches where id=p_match_id for update;
 if not found or m.status<>'in_progress' then raise exception 'match_not_active' using errcode='P0002'; end if;
 select * into r from public.oddly_match_rounds where match_id=p_match_id and round_no=m.current_round for update;
 if not found or r.status<>'finished' then raise exception 'round_not_finished' using errcode='P0002'; end if;
 if r.finished_at is not null and clock_timestamp()<r.finished_at+interval '5 seconds' then raise exception 'recap_in_progress' using errcode='55000'; end if;
 total_rounds:=coalesce((m.config->>'rounds')::int,3);
 turn_seconds:=coalesce((m.config->>'turn_seconds')::int,15);

 if m.current_round<total_rounds then
  if p_next_question_id is null or p_next_starter_seat is null then raise exception 'next_round_data_required' using errcode='22023'; end if;
  if not exists(select 1 from public.oddly_questions where id=p_next_question_id and status='approved') then raise exception 'question_not_approved' using errcode='22023'; end if;
  if (select count(*) from public.oddly_answers where question_id=p_next_question_id and not flagged)<40 then raise exception 'question_insufficient_answers' using errcode='22023'; end if;
  if not exists(select 1 from public.oddly_match_players where match_id=p_match_id and seat=p_next_starter_seat) then raise exception 'invalid_starter_seat' using errcode='22023'; end if;
  if exists(
   select 1 from public.oddly_match_rounds old_round
   join public.oddly_matches old_match on old_match.id=old_round.match_id
   join public.oddly_match_players old_player on old_player.match_id=old_match.id
   join public.oddly_match_players current_player on current_player.match_id=p_match_id and current_player.player_id=old_player.player_id
   where old_round.question_id=p_next_question_id and old_match.created_at>=now()-interval '30 days'
  ) then raise exception 'question_seen_recently' using errcode='22023'; end if;
  insert into public.oddly_match_rounds(match_id,round_no,question_id,starter_seat,status)
  values(p_match_id,m.current_round+1,p_next_question_id,p_next_starter_seat,'active');
  update public.oddly_match_players set is_eliminated=false,round_points=0 where match_id=p_match_id;
  update public.oddly_matches set current_round=current_round+1,current_seat=p_next_starter_seat,
   turn_deadline_at=clock_timestamp()+make_interval(secs=>turn_seconds),state_version=state_version+1
   where id=p_match_id;
  return jsonb_build_object('status','next_round_started','round_no',m.current_round+1,'starter_seat',p_next_starter_seat);
 end if;

 -- Finalize Elo only for a rated human-vs-human duel. Bot and room games never alter rating.
 select count(*) into participants from public.oddly_match_players where match_id=p_match_id;
 if m.mode='duel' and m.rated and participants=2 then
  select player_id,kind,total,round_points into p1,kind1,total1,last1
   from public.oddly_match_players where match_id=p_match_id order by seat limit 1;
  select player_id,kind,total,round_points into p2,kind2,total2,last2
   from public.oddly_match_players where match_id=p_match_id order by seat offset 1 limit 1;
  if kind1='human' and kind2='human' then
   if total1>total2 or (total1=total2 and last1>last2) then actual1:=1; result1:='win'; result2:='loss';
   elsif total1<total2 or (total1=total2 and last1<last2) then actual1:=0; result1:='loss'; result2:='win';
   else actual1:=0.5; result1:='draw'; result2:='draw'; end if;
   select rating,games into rating1,games1 from public.oddly_players where id=p1 for update;
   select rating,games into rating2,games2 from public.oddly_players where id=p2 for update;
   expected1:=1.0/(1.0+power(10.0,(rating2-rating1)/400.0));
   k1:=case when games1<30 then 32 else 24 end;
   k2:=case when games2<30 then 32 else 24 end;
   select count(*) into repeats from (
    select match_id from public.oddly_rating_history where player_id=p1 order by created_at desc limit 3
   ) recent join public.oddly_match_players opponent on opponent.match_id=recent.match_id and opponent.player_id=p2;
   repeat_factor:=1.0/(1.0+0.25*least(repeats,3));
   delta1:=round(k1*(actual1-expected1)*repeat_factor)::int;
   delta2:=round(k2*((1.0-actual1)-(1.0-expected1))*repeat_factor)::int;
   update public.oddly_players set rating=greatest(0,rating+delta1),games=games+1,wins=wins+case when actual1=1 then 1 else 0 end,updated_at=now() where id=p1;
   update public.oddly_players set rating=greatest(0,rating+delta2),games=games+1,wins=wins+case when actual1=0 then 1 else 0 end,updated_at=now() where id=p2;
   insert into public.oddly_rating_history(player_id,match_id,rating_before,rating_after,delta) values(p1,p_match_id,rating1,rating1+delta1,delta1),(p2,p_match_id,rating2,rating2+delta2,delta2);
   update public.oddly_match_players set rating_before=rating1,rating_after=rating1+delta1,result=result1 where match_id=p_match_id and player_id=p1;
   update public.oddly_match_players set rating_before=rating2,rating_after=rating2+delta2,result=result2 where match_id=p_match_id and player_id=p2;
  end if;
 end if;
 update public.oddly_match_players set is_active=false where match_id=p_match_id;
 update public.oddly_matches set status='finished',turn_deadline_at=null,finished_at=now(),state_version=state_version+1 where id=p_match_id;
 return jsonb_build_object('status','match_finished');
end $$;
revoke all on function public.oddly_advance_match_round(uuid,uuid,smallint) from public,anon,authenticated;
grant execute on function public.oddly_advance_match_round(uuid,uuid,smallint) to service_role;
