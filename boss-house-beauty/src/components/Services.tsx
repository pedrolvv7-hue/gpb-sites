import { links, moreServices, services } from "@/config/site";
import Photo from "./Photo";
import Reveal from "./Reveal";

export default function Services() {
  return (
    <section id="servicos" className="bg-sand py-28 md:py-40">
      <div className="container-x">
        <div className="grid gap-10 md:grid-cols-12 md:items-end">
          <Reveal className="md:col-span-7">
            <p className="eyebrow text-clay">Serviços</p>
            <h2 className="mt-6 font-serif text-[clamp(2.3rem,4.5vw,4rem)] font-normal leading-[1.05]">
              Especialistas em <em className="italic text-clay">curvaturas.</em>
            </h2>
          </Reveal>
          <Reveal delay={0.1} className="md:col-span-5">
            <p className="text-[16px] leading-[1.8] text-ink/70">Cada tipo de fio pede um olhar próprio. O cardápio completo de procedimentos está disponível na nossa plataforma de agendamento.</p>
          </Reveal>
        </div>

        <div className="mt-20 space-y-24 md:space-y-36">
          {services.map((s, i) => (
            <article key={s.titulo} className={`grid items-center gap-10 md:grid-cols-12 md:gap-16`}>
              <Reveal className={`md:col-span-7 ${i % 2 ? "md:order-2" : ""}`}>
                <div className="group relative aspect-[4/5] overflow-hidden md:aspect-[5/4]">
                  <Photo shot={s.foto} sizes="(min-width:768px) 58vw, 100vw" className="transition-transform duration-[1.6s] ease-out group-hover:scale-[1.04]" />
                </div>
              </Reveal>
              <Reveal delay={0.15} className={`md:col-span-5 ${i % 2 ? "md:order-1" : ""}`}>
                <span className="font-serif text-6xl font-normal text-clay/40">0{i + 1}</span>
                <h3 className="mt-4 font-serif text-4xl font-normal md:text-5xl">{s.titulo}</h3>
                <p className="mt-6 max-w-md text-[16px] leading-[1.8] text-ink/70">{s.texto}</p>
                <a href={links.agendamento} target="_blank" rel="noopener noreferrer" className="btn-line-dark mt-10">Agendar este cuidado</a>
              </Reveal>
            </article>
          ))}
        </div>
        <Reveal className="mt-24 border-t border-ink/15 pt-10 md:mt-32">
          <p className="text-[15px] text-ink/70">Também realizamos: <span className="font-serif text-2xl text-ink">{moreServices.join(" · ")}</span>. Consulte o cardápio completo na agenda online.</p>
        </Reveal>
      </div>
    </section>
  );
}
