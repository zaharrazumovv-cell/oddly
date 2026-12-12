import {NextResponse} from "next/server";
import {randomInt} from "node:crypto";
import {getAdminClient} from "@/lib/supabase/admin";
import {readPlayerSession} from "@/lib/server/session";
export const runtime="nodejs";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function POST(_request:Request,{params}:{params:Promise<{id:string}>}){
 try{
  const {id}=await params;if(!uuid.test(id))return NextResponse.json({error:"invalid_match_id"},{status:400});
  const player=await readPlayerSession();if(!player)return NextResponse.json({error:"unauthorized"},{status:401});
  const db=getAdminClient();
  const {data:member}=await db.from("oddly_match_players").select("player_id").eq("match_id",id).eq("player_id",player.id).maybeSingle();
  if(!member)return NextResponse.json({error:"match_not_found"},{status:404});
  const {data:match,error:matchError}=await db.from("oddly_matches").select("mode,status,current_round,config").eq("id",id).single();
  if(matchError||!match)return NextResponse.json({error:"match_not_found"},{status:404});
  const config=match.config&&typeof match.config==="object"&&!Array.isArray(match.config)?match.config:{};
  const rounds=Number(config.rounds??3);
  if(match.current_round>=rounds){
   const {data,error}=await db.rpc("oddly_advance_match_round",{p_match_id:id,p_next_question_id:null,p_next_starter_seat:null});
   if(error)throw error;
   return NextResponse.json({result:data},{headers:{"Cache-Control":"no-store"}});
  }
  const {data:seats,error:seatsError}=await db.from("oddly_match_players").select("seat,player_id").eq("match_id",id).order("seat");
  if(seatsError||!seats?.length)throw seatsError??new Error("No seats");
  const {data:currentRound,error:roundError}=await db.from("oddly_match_rounds").select("starter_seat").eq("match_id",id).eq("round_no",match.current_round).single();
  if(roundError||!currentRound)throw roundError??new Error("No current round");
  const {data:questions,error:questionError}=await db.from("oddly_questions").select("id").eq("status","approved").limit(500);
  if(questionError||!questions?.length)return NextResponse.json({error:"no_approved_questions"},{status:409});
  const nextStarter=match.mode==="duel"?(currentRound.starter_seat===0?1:0):(currentRound.starter_seat+1)%seats.length;
  const candidates=[...questions];
  for(let i=candidates.length-1;i>0;i--){const j=randomInt(i+1);[candidates[i],candidates[j]]=[candidates[j],candidates[i]];}
  let lastError:unknown=null;
  for(const candidate of candidates.slice(0,20)){
   const {data,error}=await db.rpc("oddly_advance_match_round",{p_match_id:id,p_next_question_id:candidate.id,p_next_starter_seat:nextStarter});
   if(!error)return NextResponse.json({result:data},{headers:{"Cache-Control":"no-store"}});
   lastError=error;
   if(!String(error.message??"").includes("question_seen_recently"))break;
  }
  if(lastError&&String((lastError as {message?:string}).message??"").includes("question_seen_recently"))return NextResponse.json({error:"no_fresh_question_available"},{status:409});
  throw lastError??new Error("Could not advance match");
 }catch(error){
  const message=error instanceof Error?error.message:"";
  if(message.includes("recap_in_progress"))return NextResponse.json({error:"recap_in_progress"},{status:409});
  return NextResponse.json({error:"match_advance_unavailable"},{status:503});
 }
}
