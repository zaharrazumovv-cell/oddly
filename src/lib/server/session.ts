import {createHash,createHmac,timingSafeEqual} from "node:crypto";
import {cookies} from "next/headers";
import {getAdminClient} from "@/lib/supabase/admin";
const COOKIE="oddly_session";
function secret(){const value=process.env.SESSION_SECRET;if(!value||value.length<32)throw new Error("SESSION_SECRET must contain at least 32 characters");return value;}
function sign(playerId:string){return createHmac("sha256",secret()).update(playerId).digest("base64url");}
export async function readPlayerSession(){
 const store=await cookies();const value=store.get(COOKIE)?.value;if(!value)return null;
 const [playerId,signature]=value.split(".");if(!playerId||!signature||! /^[0-9a-f-]{36}$/i.test(playerId))return null;
 const expected=Buffer.from(sign(playerId));const supplied=Buffer.from(signature);
 if(expected.length!==supplied.length||!timingSafeEqual(expected,supplied))return null;
 const db=getAdminClient();const {data,error}=await db.from("oddly_players").select("id,nickname,rating,games,wins,daily_streak").eq("id",playerId).maybeSingle();
 if(error||!data)return null;return data;
}
export async function createGuestPlayer(){
 const db=getAdminClient();const id=crypto.randomUUID();
 const nickname=makeNickname();const guestTokenHash=createHash("sha256").update(id).digest("hex");
 const {data,error}=await db.from("oddly_players").insert({id,nickname,guest_token_hash:guestTokenHash,is_anonymous:true}).select("id,nickname,rating,games,wins,daily_streak").single();
 if(error||!data)throw new Error(error?.message??"Could not create player");
 return {player:data,cookieValue:id+"."+sign(id)};
}
function makeNickname(){
 const animals=["Енот","Барсук","Сыч","Лис","Крот","Бобр","Ворон","Хорёк"];
 const adjectives=["Тихий","Ловкий","Сонный","Северный","Шустрый","Мудрый","Скрытный","Упрямый"];
 const n=Math.floor(Math.random()*9000)+1000;
 return adjectives[Math.floor(Math.random()*adjectives.length)]+" "+animals[Math.floor(Math.random()*animals.length)]+" "+n;
}
export const SESSION_COOKIE=COOKIE;
