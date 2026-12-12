import Link from "next/link";
export default function NotFound(){return <main className="shell"><div className="eyebrow">404 / НЕ НАЙДЕНО</div><h1 style={{fontSize:42,letterSpacing:"-.06em"}}>Такого раздела нет.</h1><p style={{color:"var(--muted)"}}>Вернись на главную страницу.</p><Link className="button" href="/">На главную</Link></main>;}
