"use client";
import {useEffect,useState} from "react";
type Player={nickname:string;rating:number};
export function PlayerBadge(){
 const [player,setPlayer]=useState<Player|null>(null);
 const [status,setStatus]=useState<"loading"|"ready"|"offline">("loading");
 useEffect(()=>{
  let alive=true;
  const connect=async()=>{
   try{
    let response=await fetch("/api/session",{method:"GET",cache:"no-store"});
    let payload=await response.json();
    if(!payload.player){response=await fetch("/api/session",{method:"POST",cache:"no-store"});payload=await response.json();}
    if(!response.ok||!payload.player)throw new Error("session unavailable");
    if(alive){setPlayer(payload.player);setStatus("ready");}
   }catch{if(alive)setStatus("offline");}
  };
  void connect();return()=>{alive=false;};
 },[]);
 return <span className="pill" aria-live="polite">{status==="ready"&&player?player.nickname:status==="loading"?"ПОДКЛЮЧАЕМ ПИЛОТА":"СЕРВЕР НЕДОСТУПЕН"}</span>;
}
