import {createClient,type SupabaseClient} from "@supabase/supabase-js";
import type {Database} from "./database.types";
let client:SupabaseClient<Database>|null=null;
export function getAdminClient():SupabaseClient<Database>{
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw new Error("Supabase server credentials are not configured");
 if(!client)client=createClient<Database>(url,key,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
 return client;
}
