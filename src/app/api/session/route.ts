import {NextResponse} from "next/server";
import {createGuestPlayer,readPlayerSession,SESSION_COOKIE} from "@/lib/server/session";
export const runtime="nodejs";
export async function GET(){
 try{const player=await readPlayerSession();if(!player)return NextResponse.json({player:null},{status:200});return NextResponse.json({player});}
 catch{return NextResponse.json({error:"session_unavailable"},{status:503});}
}
export async function POST(){
 try{
  const existing=await readPlayerSession();if(existing)return NextResponse.json({player:existing});
  const {player,cookieValue}=await createGuestPlayer();
  const response=NextResponse.json({player},{status:201});
  response.cookies.set(SESSION_COOKIE,cookieValue,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:60*60*24*30});
  return response;
 }catch(error){return NextResponse.json({error:"session_unavailable",message:error instanceof Error?error.message:"Unknown error"},{status:503});}
}
