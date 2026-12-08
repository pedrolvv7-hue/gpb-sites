import { ArrowUpRight } from "lucide-react";
import { address, hours, links, mapsEmbed, mapsRoute, socials } from "@/config/site";
import Reveal from "./Reveal";
import Arrow from "./Arrow";

export default function Contact() {
  const channels = [
    { label: "Agendamento online", handle: "Escolha serviço e horário", href: links.agendamento },
    { label: "WhatsApp", handle: "Fale com a nossa equipe", href: links.whatsapp },
    ...socials,
  ];
  return (
    <section id="contato" className="bg-ivory py-28 md:py-40">
      <div className="container-x grid gap-20 md:grid-cols-2">
        <div>
          <Reveal>
            <p className="eyebrow text-clay">Contato</p>
            <h2 className="title mt-4">Vamos <span className="text-clay">conversar.</span></h2>
          </Reveal>
          <ul className="mt-14 border-t border-ink/15">
            {channels.map((c, i) => (
              <Reveal key={c.label} delay={i * 0.04}>
                <li className="border-b border-ink/15">
                  <a href={c.href} target="_blank" rel="noopener noreferrer" className="group flex items-center justify-between py-6">
                    <span>
                      <span className="block text-[20px] font-semibold transition-colors group-hover:text-clay">{c.label}</span>
                      <span className="mt-1 block text-[13px] text-ink/55">{c.handle}</span>
                    </span>
                    <ArrowUpRight strokeWidth={1.2} className="text-ink/40 transition-all duration-500 group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:text-clay" />
                  </a>
                </li>
              </Reveal>
            ))}
          </ul>
        </div>

        <div>
          <Reveal>
            <p className="eyebrow text-clay">Localização</p>
            <address className="mt-6 not-italic">
              <span className="block font-display text-3xl uppercase">{address.linha1}</span>
              <span className="mt-2 block text-ink/65">{address.linha2}</span>
            </address>
            <dl className="mt-10 grid grid-cols-2 gap-y-3 text-[15px]">
              {hours.linhas.map((h) => (<div key={h.dias} className="contents"><dt className="text-ink/55">{h.dias}</dt><dd>{h.horario}</dd></div>))}
            </dl>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="relative mt-10 aspect-[16/10] overflow-hidden rounded-[28px] bg-sand">
              <iframe title="Mapa da Boss House Beauty" src={mapsEmbed} loading="lazy" referrerPolicy="no-referrer-when-downgrade"
                className="absolute inset-0 h-full w-full grayscale-[0.85] sepia-[0.15] contrast-[0.95]" />
            </div>
            <a href={mapsRoute} target="_blank" rel="noopener noreferrer" className="btn-dark group mt-8">Traçar rota no Google Maps <Arrow /></a>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
