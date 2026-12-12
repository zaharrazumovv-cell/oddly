import {NextResponse} from "next/server";
import {z} from "zod";
import {matchAnswer,type AnswerCandidate} from "@/lib/game/matching";
import {getAdminClient} from "@/lib/supabase/admin";
import {readPlayerSession} from "@/lib/server/session";
export const runtime="nodejs";
const uuid=z.string().uuid();
const inputSchema=z.object({text:z.string().trim().min(1).max(80),idempotencyKey:uuid});
const noStore={"Cache-Control":"no-store"};
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 try{
  const {id}=await params;if(!uuid.safeParse(id).success)return NextResponse.json({error:"invalid_match_id"},{status:400});
  const player=await readPlayerSession();if(!player)return NextResponse.json({error:"unauthorized"},{status:401});
  const body=inputSchema.safeParse(await request.json().catch(()=>null));if(!body.success)return NextResponse.json({error:"invalid_input"},{status:400});
  const db=getAdminClient();
  const {data:membership,error:membershipError}=await db.from("oddly_match_players").select("seat,is_eliminated,is_active").eq("match_id",id).eq("player_id",player.id).maybeSingle();
  if(membershipError||!membership||!membership.is_active)return NextResponse.json({error:"match_not_found"},{status:404});
  const {data:match,error:matchError}=await db.from("oddly_matches").select("status,current_round,current_seat,turn_deadline_at").eq("id",id).single();
  if(matchError||!match)return NextResponse.json({error:"match_not_found"},{status:404});
  if(match.status!=="in_progress")return NextResponse.json({error:"match_not_active"},{status:409});
  if(match.current_seat!==membership.seat||membership.is_eliminated)return NextResponse.json({error:"not_your_turn"},{status:409});
  const {data:round,error:roundError}=await db.from("oddly_match_rounds").select("question_id").eq("match_id",id).eq("round_no",match.current_round).single();
  if(roundError||!round)return NextResponse.json({error:"round_not_found"},{status:409});
  const {data:rows,error:answersError}=await db.from("oddly_answers").select("id,display,normalized,stem_key,aliases,known").eq("question_id",round.question_id).eq("flagged",false).limit(500);
  if(answersError)throw answersError;
  const {data:usedRows,error:usedError}=await db.from("oddly_match_moves").select("matched_answer_id").eq("match_id",id).eq("round_no",match.current_round).eq("result","accepted");
  if(usedError)throw usedError;
  const used=new Set((usedRows??[]).map(x=>x.matched_answer_id).filter((x):x is string=>Boolean(x)));
  const candidates:AnswerCandidate[]=(rows??[]).map(x=>({id:x.id,display:x.display,normalized:x.normalized,aliases:x.aliases,stemKey:x.stem_key,known:x.known}));
  const matched=matchAnswer(body.data.text,candidates,{usedAnswerIds:used});
  let result:"accepted"|"duplicate"|"ambiguous"|"pending_review";
  let answerId:string|null=null;
  let correction:"none"|"typo"|"layout"|"prefix"|"llm"="none";
  let correctedText:string|null=null;
  if(matched.kind==="ambiguous"){
   const {data,error}=await db.rpc("oddly_submit_move",{p_match_id:id,p_player_id:player.id,p_round_no:match.current_round,p_idempotency_key:body.data.idempotencyKey,p_raw_input:body.data.text,p_answer_id:null,p_result:"ambiguous",p_correction:"none",p_corrected_text:null});
   if(error)throw error;
   return NextResponse.json({result:data,choices:matched.candidates.map(x=>x.display)},{headers:noStore});
  }
  if(matched.kind==="unknown"){
   const {data,error}=await db.rpc("oddly_submit_move",{p_match_id:id,p_player_id:player.id,p_round_no:match.current_round,p_idempotency_key:body.data.idempotencyKey,p_raw_input:body.data.text,p_answer_id:null,p_result:"pending_review",p_correction:"none",p_corrected_text:null});
   if(error)throw error;
   return NextResponse.json({result:data,notice:"Не удалось подтвердить ответ по локальному списку. Он не засчитан и не приводит к выбыванию."},{headers:noStore});
  }
  answerId=matched.candidate.id;
  if(matched.kind==="duplicate")result="duplicate";
  else{result="accepted";correction=matched.kind==="exact"||matched.kind==="stem"?"none":matched.kind;correctedText=matched.candidate.display;}
  const {data,error}=await db.rpc("oddly_submit_move",{p_match_id:id,p_player_id:player.id,p_round_no:match.current_round,p_idempotency_key:body.data.idempotencyKey,p_raw_input:body.data.text,p_answer_id:answerId,p_result:result,p_correction:correction,p_corrected_text:correctedText});
  if(error){
   if(String(error.message??"").includes("turn_expired"))return NextResponse.json({error:"turn_expired"},{status:409});
   if(String(error.message??"").includes("not_your_turn"))return NextResponse.json({error:"not_your_turn"},{status:409});
   throw error;
  }
  return NextResponse.json({result:data,matched:result==="accepted"?{display:matched.candidate.display,correction,correctedText,points:Math.max(10,Math.min(100,101-matched.candidate.known))}:null},{headers:noStore});
 }catch{return NextResponse.json({error:"move_unavailable"},{status:503});}
}
