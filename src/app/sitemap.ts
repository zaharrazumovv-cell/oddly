import type {MetadataRoute} from "next";
export default function sitemap():MetadataRoute.Sitemap{
 const base=process.env.NEXT_PUBLIC_APP_URL;
 if(!base)return [];
 const paths=["","/daily","/duel","/rooms","/leaderboard","/rules","/privacy"];
 return paths.map(path=>({url:base+path,lastModified:new Date(),changeFrequency:path==="/daily"?"daily":"weekly",priority:path===""?1:.6}));
}
