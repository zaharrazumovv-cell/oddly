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
  const {data:questions,error:questionError}=await db.from("oddly_questions").select("id").eq("status","approved").limit(500);
  if(questionError)throw questionError;
  if(!questions?.length)return NextResponse.json({error:"no_approved_questions"},{status:409});
  const candidates=[...questions];for(let i=candidates.length-1;i>0;i--){const j=randomInt(i+1);[candidates[i],candidates[j]]=[candidates[j],candidates[i]];}
  let lastMessage="";
  for(const candidate of candidates.slice(0,30)){
   const {data,error}=await db.rpc("oddly_start_room",{p_match_id:id,p_host_id:player.id,p_question_id:candidate.id,p_starter_seat:0});
   if(!error)return NextResponse.json({result:data},{headers:{"Cache-Control":"no-store"}});
   lastMessage=String(error.message??"");
   if(lastMessage.includes("host_only"))return NextResponse.json({error:"host_only"},{status:403});
   if(lastMessage.includes("room_not_startable"))return NextResponse.json({error:"room_not_startable"},{status:409});
   if(!lastMessage.includes("question_seen_recently")&&!lastMessage.includes("question_insufficient_answers"))break;
  }
  if(lastMessage.includes("question_seen_recently")||lastMessage.includes("question_insufficient_answers"))return NextResponse.json({error:"no_fresh_question_available"},{status:409});
  return NextResponse.json({error:"room_start_unavailable"},{status:503});
 }catch{return NextResponse.json({error:"room_start_unavailable"},{status:503});}
}
