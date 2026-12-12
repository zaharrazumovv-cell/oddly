import {NextResponse} from "next/server";
import {randomInt} from "node:crypto";
import {getAdminClient} from "@/lib/supabase/admin";
import {readPlayerSession} from "@/lib/server/session";
export const runtime="nodejs";
const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function roomCode(){return Array.from({length:5},()=>alphabet[randomInt(alphabet.length)]).join("");}
export async function POST(request:Request){
 try{
  const player=await readPlayerSession();if(!player)return NextResponse.json({error:"unauthorized"},{status:401});
  const body=await request.json().catch(()=>null) as {rounds?:number;turnSeconds?:number}|null;
  const rounds=body?.rounds??3;const turnSeconds=body?.turnSeconds??15;
  if(![3,5].includes(rounds)||![10,15,20].includes(turnSeconds))return NextResponse.json({error:"invalid_room_config"},{status:400});
  const db=getAdminClient();
  const {data:active,error:activeError}=await db.from("oddly_match_players").select("match_id").eq("player_id",player.id).eq("is_active",true).limit(1);
  if(activeError)throw activeError;
  if(active?.length)return NextResponse.json({error:"already_in_active_match"},{status:409});
  for(let attempt=0;attempt<5;attempt++){
   const code=roomCode();
   const {data,error}=await db.rpc("oddly_create_room",{p_host_id:player.id,p_code:code,p_rounds:rounds,p_turn_seconds:turnSeconds});
   if(!error){
    const result=data as {match_id:string;code:string;seat:number;status:string};
    const inviteUrl=new URL("/rooms?code="+encodeURIComponent(result.code),request.url).toString();
    return NextResponse.json({...result,invite_url:inviteUrl},{status:201});
   }
   if(!String(error.message).includes("room_code_or_active_match_conflict"))throw error;
  }
  return NextResponse.json({error:"could_not_allocate_room_code"},{status:503});
 }catch{return NextResponse.json({error:"room_create_unavailable"},{status:503});}
}
