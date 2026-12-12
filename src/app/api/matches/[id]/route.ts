import {NextResponse} from "next/server";
import {getAdminClient} from "@/lib/supabase/admin";
import {readPlayerSession} from "@/lib/server/session";
export const runtime="nodejs";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 try{
  const {id}=await params;if(!uuid.test(id))return NextResponse.json({error:"invalid_match_id"},{status:400});
  const player=await readPlayerSession();if(!player)return NextResponse.json({error:"unauthorized"},{status:401});
  const db=getAdminClient();
  const {data:membership,error:membershipError}=await db.from("oddly_match_players").select("player_id").eq("match_id",id).eq("player_id",player.id).maybeSingle();
  if(membershipError||!membership)return NextResponse.json({error:"match_not_found"},{status:404});
  const {data:match,error:matchError}=await db.from("oddly_matches").select("id,mode,status,rated,config,current_round,current_seat,turn_deadline_at,state_version,created_at,finished_at").eq("id",id).single();
  if(matchError||!match)return NextResponse.json({error:"match_not_found"},{status:404});
  const {data:seats,error:seatsError}=await db.from("oddly_match_players").select("player_id,seat,total,round_points,is_eliminated,kind,result,rating_before,rating_after").eq("match_id",id).order("seat");
  if(seatsError)throw seatsError;
  const playerIds=(seats??[]).map((x:any)=>x.player_id);
  const {data:profiles,error:profilesError}=await db.from("oddly_players").select("id,nickname,rating").in("id",playerIds);
  if(profilesError)throw profilesError;
  const profileMap=new Map((profiles??[]).map((x:any)=>[x.id,{nickname:x.nickname,rating:x.rating}]));
  const {data:round,error:roundError}=await db.from("oddly_match_rounds").select("round_no,question_id,status,winner_seat").eq("match_id",id).eq("round_no",match.current_round).maybeSingle();
  if(roundError)throw roundError;
  let question=null;
  if(round?.question_id){
   const {data:q,error:qError}=await db.from("oddly_questions").select("text,category").eq("id",round.question_id).single();
   if(qError)throw qError;question=q;
  }
  const {data:moves,error:movesError}=await db.from("oddly_match_moves").select("seat,move_no,raw_input,corrected_text,correction_type,points,result,created_at").eq("match_id",id).eq("round_no",match.current_round).order("move_no");
  if(movesError)throw movesError;
  return NextResponse.json({match,players:(seats??[]).map((seat:any)=>({seat:seat.seat,total:seat.total,roundPoints:seat.round_points,isEliminated:seat.is_eliminated,kind:seat.kind,result:seat.result,ratingBefore:seat.rating_before,ratingAfter:seat.rating_after,profile:profileMap.get(seat.player_id)??null})),round:round?{roundNo:round.round_no,status:round.status,winnerSeat:round.winner_seat,question}:null,moves:moves??[],server_now:new Date().toISOString()},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"match_state_unavailable"},{status:503});}
}
