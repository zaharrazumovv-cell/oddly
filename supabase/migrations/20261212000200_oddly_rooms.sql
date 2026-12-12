-- Server-authoritative friend room lifecycle.
create or replace function public.oddly_create_room(
 p_host_id uuid,p_code text,p_rounds smallint default 3,p_turn_seconds smallint default 15
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare m_id uuid;
begin
 if p_code !~ '^[A-HJ-NP-Z2-9]{5}$' then raise exception 'invalid_room_code' using errcode='22023'; end if;
 if p_rounds not in (3,5) or p_turn_seconds not in (10,15,20) then raise exception 'invalid_room_config' using errcode='22023'; end if;
 if not exists(select 1 from public.oddly_players where id=p_host_id) then raise exception 'player_not_found' using errcode='P0002'; end if;
 insert into public.oddly_matches(code,mode,status,rated,config,created_by)
 values(p_code,'room','lobby',false,jsonb_build_object('rounds',p_rounds,'turn_seconds',p_turn_seconds,'winner_bonus',50,'max_answers_per_player',10),p_host_id)
 returning id into m_id;
 insert into public.oddly_match_players(match_id,player_id,seat,kind,is_active)
 values(m_id,p_host_id,0,'human',true);
 return jsonb_build_object('match_id',m_id,'code',p_code,'seat',0,'status','lobby');
exception when unique_violation then
 raise exception 'room_code_or_active_match_conflict' using errcode='23505';
end $$;
revoke all on function public.oddly_create_room(uuid,text,smallint,smallint) from public,anon,authenticated;
grant execute on function public.oddly_create_room(uuid,text,smallint,smallint) to service_role;

create or replace function public.oddly_join_room(p_code text,p_player_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.oddly_matches%rowtype; seat_no smallint; player_count integer;
begin
 select * into m from public.oddly_matches where code=upper(trim(p_code)) and mode='room' for update;
 if not found or m.status<>'lobby' then raise exception 'room_not_joinable' using errcode='P0002'; end if;
 if exists(select 1 from public.oddly_match_players where match_id=m.id and player_id=p_player_id) then
  select seat into seat_no from public.oddly_match_players where match_id=m.id and player_id=p_player_id;
  return jsonb_build_object('match_id',m.id,'seat',seat_no,'status','already_joined');
 end if;
 select count(*) into player_count from public.oddly_match_players where match_id=m.id;
 if player_count>=8 then raise exception 'room_full' using errcode='22023'; end if;
 select candidate::smallint into seat_no from generate_series(0,7) candidate
 where not exists(select 1 from public.oddly_match_players where match_id=m.id and seat=candidate)
 order by candidate limit 1;
 insert into public.oddly_match_players(match_id,player_id,seat,kind,is_active)
 values(m.id,p_player_id,seat_no,'human',true);
 return jsonb_build_object('match_id',m.id,'seat',seat_no,'status','joined');
exception when unique_violation then
 raise exception 'player_already_in_active_match' using errcode='23505';
end $$;
revoke all on function public.oddly_join_room(text,uuid) from public,anon,authenticated;
grant execute on function public.oddly_join_room(text,uuid) to service_role;

create or replace function public.oddly_start_room(
 p_match_id uuid,p_host_id uuid,p_question_id uuid,p_starter_seat smallint default 0
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.oddly_matches%rowtype; player_count integer;
begin
 select * into m from public.oddly_matches where id=p_match_id for update;
 if not found or m.mode<>'room' or m.status<>'lobby' then raise exception 'room_not_startable' using errcode='P0002'; end if;
 if m.created_by<>p_host_id then raise exception 'host_only' using errcode='42501'; end if;
 select count(*) into player_count from public.oddly_match_players where match_id=p_match_id;
 if player_count<2 or player_count>8 then raise exception 'invalid_player_count' using errcode='22023'; end if;
 if not exists(select 1 from public.oddly_match_players where match_id=p_match_id and seat=p_starter_seat) then raise exception 'invalid_starter_seat' using errcode='22023'; end if;
 if not exists(select 1 from public.oddly_questions where id=p_question_id and status='approved') then raise exception 'question_not_approved' using errcode='22023'; end if;
 if (select count(*) from public.oddly_answers where question_id=p_question_id and not flagged)<40 then raise exception 'question_insufficient_answers' using errcode='22023'; end if;
 if exists(
  select 1 from public.oddly_match_rounds old_round
  join public.oddly_matches old_match on old_match.id=old_round.match_id
  join public.oddly_match_players old_player on old_player.match_id=old_match.id
  join public.oddly_match_players current_player on current_player.match_id=p_match_id and current_player.player_id=old_player.player_id
  where old_round.question_id=p_question_id and old_match.created_at>=now()-interval '30 days'
 ) then raise exception 'question_seen_recently' using errcode='22023'; end if;
 insert into public.oddly_match_rounds(match_id,round_no,question_id,starter_seat,status)
 values(p_match_id,1,p_question_id,p_starter_seat,'active');
 update public.oddly_matches set status='in_progress',current_round=1,current_seat=p_starter_seat,
  turn_deadline_at=clock_timestamp()+make_interval(secs=>coalesce((config->>'turn_seconds')::int,15)),
  started_at=now(),state_version=state_version+1 where id=p_match_id;
 return jsonb_build_object('status','started','match_id',p_match_id,'round_no',1,'current_seat',p_starter_seat);
end $$;
revoke all on function public.oddly_start_room(uuid,uuid,uuid,smallint) from public,anon,authenticated;
grant execute on function public.oddly_start_room(uuid,uuid,uuid,smallint) to service_role;
