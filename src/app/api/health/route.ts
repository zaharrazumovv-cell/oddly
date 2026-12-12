import {NextResponse} from "next/server";
export const runtime="nodejs";
export async function GET(){
 const checks={supabaseConfigured:Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.SUPABASE_SERVICE_ROLE_KEY),sessionSecretConfigured:Boolean(process.env.SESSION_SECRET&&process.env.SESSION_SECRET.length>=32),geminiConfigured:Boolean(process.env.GEMINI_API_KEY&&process.env.GEMINI_MODEL)};
 return NextResponse.json({service:"unikum",status:checks.supabaseConfigured&&checks.sessionSecretConfigured?"configured":"needs_configuration",checks},{status:200});
}
