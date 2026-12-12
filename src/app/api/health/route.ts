import {NextResponse} from "next/server";
import {getAdminClient} from "@/lib/supabase/admin";
export const runtime="nodejs";
export async function GET(){
 const checks:{supabaseConfigured:boolean;databaseReachable:boolean;sessionSecretConfigured:boolean;geminiConfigured:boolean}={
  supabaseConfigured:Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.SUPABASE_SERVICE_ROLE_KEY),
  databaseReachable:false,
  sessionSecretConfigured:Boolean(process.env.SESSION_SECRET&&process.env.SESSION_SECRET.length>=32),
  geminiConfigured:Boolean(process.env.GEMINI_API_KEY&&process.env.GEMINI_MODEL)
 };
 if(checks.supabaseConfigured){
  try{const {error}=await getAdminClient().from("oddly_players").select("id").limit(1);checks.databaseReachable=!error;}
  catch{checks.databaseReachable=false;}
 }
 const ready=checks.supabaseConfigured&&checks.databaseReachable&&checks.sessionSecretConfigured;
 return NextResponse.json({service:"unikum",status:ready?"ready":"not_ready",checks},{status:ready?200:503});
}
