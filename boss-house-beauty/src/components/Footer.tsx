import { address, links, nav, socials } from "@/config/site";
import Logo from "./Logo";

export default function Footer() {
  return (
    <footer className="bg-ink pt-24 text-ivory">
      <div className="container-x grid gap-14 pb-20 md:grid-cols-12">
        <div className="md:col-span-5">
          <Logo className="[&>span:first-child]:text-3xl" />
          <p className="mt-8 max-w-sm text-[15px] leading-[1.8] text-ivory/60">Salão especializado em curvaturas em Sorocaba. Cuidado com cabelos crespos, cacheados e ondulados, valorizando a beleza natural de cada cliente.</p>
        </div>
        <nav aria-label="Rodapé" className="md:col-span-2">
          <p className="eyebrow text-gold">Navegação</p>
          <ul className="mt-6 space-y-3 text-[14px] text-ivory/70">{nav.map((n) => <li key={n.href}><a className="hover:text-ivory" href={n.href}>{n.label}</a></li>)}</ul>
        </nav>
        <div className="md:col-span-2">
          <p className="eyebrow text-gold">Redes</p>
          <ul className="mt-6 space-y-3 text-[14px] text-ivory/70">{socials.map((s) => <li key={s.label}><a className="hover:text-ivory" href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a></li>)}</ul>
        </div>
        <div className="md:col-span-3">
          <p className="eyebrow text-gold">Visite</p>
          <p className="mt-6 text-[14px] leading-[1.8] text-ivory/70">{address.linha1}<br />{address.linha2}</p>
          <a href={links.whatsapp} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block text-[14px] underline decoration-gold underline-offset-4 hover:text-ivory">WhatsApp</a>
        </div>
      </div>
      <div className="border-t border-ivory/10">
        <div className="container-x flex flex-col justify-between gap-2 py-7 text-[12px] text-ivory/45 md:flex-row">
          <span>© {new Date().getFullYear()} Boss House Beauty. Todos os direitos reservados.</span>
          <span>Sorocaba · São Paulo</span>
        </div>
      </div>
    </footer>
  );
}
