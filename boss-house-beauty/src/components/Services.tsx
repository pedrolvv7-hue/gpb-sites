import { links, services } from "@/config/site";
import Reveal from "./Reveal";
import Arrow from "./Arrow";

export default function Services() {
  return (
    <section id="servicos" className="bg-sand py-24 md:py-32">
      <div className="container-x">
        <div className="grid gap-8 md:grid-cols-12 md:items-end">
          <Reveal className="md:col-span-7">
            <p className="eyebrow text-clay">Serviços</p>
            <h2 className="title mt-4">Especialistas em <span className="text-clay">curvaturas.</span></h2>
          </Reveal>
          <Reveal delay={0.1} className="md:col-span-5">
            <p className="text-[17px] leading-[1.75] text-ink/70">Cada tipo de fio pede um olhar próprio. Conheça nossos principais atendimentos e veja o cardápio completo na agenda online.</p>
          </Reveal>
        </div>
        <div className="mt-14 grid gap-px overflow-hidden rounded-[28px] bg-ink/10 sm:grid-cols-2">
          {services.map((s, i) => (
            <Reveal key={s.titulo} delay={i * 0.05} className="bg-ivory">
              <article className="group flex h-full flex-col p-8 md:p-10">
                <span className="text-[13px] font-semibold text-clay">0{i + 1}</span>
                <h3 className="mt-3 font-display text-3xl uppercase">{s.titulo}</h3>
                <p className="mt-4 flex-1 text-[16px] leading-[1.7] text-ink/70">{s.texto}</p>
                <a href={links.agendamento} target="_blank" rel="noopener noreferrer"
                  className="group mt-7 inline-flex items-center gap-2 text-[15px] font-semibold text-cocoa underline-offset-4 hover:underline">
                  Agendar este serviço <Arrow />
                </a>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
