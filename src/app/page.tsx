import Link from "next/link";
import {PlayerBadge} from "@/components/player-badge";
const modes=[
 {href:"/daily",label:"Выпуск дня",title:"Семь вопросов. Один результат.",description:"Одинаковый набор для всех. Найди ответы, которые не лежат на поверхности.",tags:["7 вопросов","25 секунд","Ежедневный рейтинг"],primary:true},
 {href:"/duel",label:"Дуэль",title:"Один на один",description:"Ходы по очереди. Рискни редким ответом, но не оставляй сопернику лёгкий ход.",tags:["Рейтинг Elo","3 раунда","15 секунд"]},
 {href:"/rooms",label:"Комната друзей",title:"Своя компания",description:"Создай закрытую комнату и пригласи от двух до восьми игроков.",tags:["2–8 игроков","Без рейтинга","Код комнаты"]}
];
export default function HomePage(){return <main className="shell">
<header className="topbar"><Link href="/" className="brand"><span className="brand-mark">У</span><span>УНИКУМ</span></Link><div style={{display:"flex",alignItems:"center",gap:8}}><PlayerBadge/><Link href="/profile" className="pill">ПРОФИЛЬ ↗</Link></div></header>
<section className="hero"><div className="eyebrow">ИГРА НА РЕДКОСТЬ ОТВЕТОВ</div><h1>Знай больше.<br/><span>Называй реже.</span></h1><p>Один вопрос — множество верных ответов. Очки приносит не очевидность, а редкость. Сможешь найти то, о чём не вспомнят остальные?</p></section>
<section aria-label="Игровые режимы" className="mode-list">{modes.map(m=><Link key={m.href} href={m.href} className={`mode-card ${m.primary?"primary":""}`}><div className="mode-head"><span className="eyebrow">{m.label}</span><span className="arrow" aria-hidden="true">↗</span></div><div className="mode-title">{m.title}</div><div className="mode-desc">{m.description}</div><div className="mode-meta">{m.tags.map(t=><span className={`pill ${m.primary?"blue":""}`} key={t}>{t}</span>)}</div></Link>)}</section>
<section><div className="section-head"><h2>ТВОЯ ИГРА</h2><span className="eyebrow">СЕГОДНЯ</span></div><div className="info-row"><span>Стартовый рейтинг</span><strong>1000 · Обыденный</strong></div><div className="info-row"><span>Стрик выпуска</span><strong>0 дней</strong></div><div className="info-row"><span>Лидерборд</span><Link href="/leaderboard">Смотреть ↗</Link></div></section>
<footer className="footer"><Link href="/rules">Правила</Link><Link href="/privacy">Приватность</Link><Link href="/leaderboard">Лидерборд</Link><span>© {new Date().getFullYear()} Уникум</span></footer>
</main>}
