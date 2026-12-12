import {NextResponse} from "next/server";
import {getAdminClient} from "@/lib/supabase/admin";
import {readPlayerSession} from "@/lib/server/session";
export const runtime="nodejs";
const codePattern=/^[A-HJ-NP-Z2-9]{5}$/;
export async function POST(request:Request){
 try{
  const player=await readPlayerSession();if(!player)return NextResponse.json({error:"unauthorized"},{status:401});
  const body=await request.json().catch(()=>null) as {code?:string}|null;
  const code=(body?.code??"").trim().toUpperCase();
  if(!codePattern.test(code))return NextResponse.json({error:"invalid_room_code"},{status:400});
  const {data,error}=await getAdminClient().rpc("oddly_join_room",{p_code:code,p_player_id:player.id});
  if(error){
   const message=String(error.message??"");
   if(message.includes("room_full"))return NextResponse.json({error:"room_full"},{status:409});
   if(message.includes("player_already_in_active_match"))return NextResponse.json({error:"already_in_active_match"},{status:409});
   return NextResponse.json({error:"room_not_joinable"},{status:404});
  }
  return NextResponse.json(data);
 }catch{return NextResponse.json({error:"room_join_unavailable"},{status:503});}
}
