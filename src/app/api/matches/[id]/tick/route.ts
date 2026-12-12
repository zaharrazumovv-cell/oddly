import {NextResponse} from "next/server";
import {getAdminClient} from "@/lib/supabase/admin";
import {readPlayerSession} from "@/lib/server/session";
export const runtime="nodejs";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function POST(_request:Request,{params}:{params:Promise<{id:string}>}){
 try{
  const {id}=await params;if(!uuid.test(id))return NextResponse.json({error:"invalid_match_id"},{status:400});
  const player=await readPlayerSession();if(!player)return NextResponse.json({error:"unauthorized"},{status:401});
  const db=getAdminClient();
  const {data:member,error:memberError}=await db.from("oddly_match_players").select("player_id").eq("match_id",id).eq("player_id",player.id).maybeSingle();
  if(memberError||!member)return NextResponse.json({error:"match_not_found"},{status:404});
  const {data,error}=await db.rpc("oddly_tick_match",{p_match_id:id});
  if(error)throw error;
  return NextResponse.json({result:data,server_now:new Date().toISOString()},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"match_tick_unavailable"},{status:503});}
}
