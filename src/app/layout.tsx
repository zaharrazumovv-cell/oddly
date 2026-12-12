import type {Metadata} from "next";
import {Manrope,JetBrains_Mono} from "next/font/google";
import "./globals.css";
const manrope=Manrope({subsets:["latin","cyrillic"],variable:"--font-manrope",display:"swap"});
const mono=JetBrains_Mono({subsets:["latin","cyrillic"],variable:"--font-mono",display:"swap"});
export const metadata:Metadata={metadataBase:process.env.NEXT_PUBLIC_APP_URL?new URL(process.env.NEXT_PUBLIC_APP_URL):undefined,title:"Уникум — игра на редкость ответов",description:"Назови ответ, который знают не все. Соревнуйся в дуэлях, комнатах и ежедневном выпуске.",applicationName:"Уникум",openGraph:{title:"Уникум",description:"Думай шире. Называй реже.",type:"website",locale:"ru_RU"},robots:{index:true,follow:true}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="ru" className={`${manrope.variable} ${mono.variable}`}><body>{children}</body></html>;}
