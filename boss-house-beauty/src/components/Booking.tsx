import { links } from "@/config/site";
import Reveal from "./Reveal";
import Arrow from "./Arrow";

export default function Booking() {
  return (
    <section className="relative overflow-hidden bg-clay py-28 text-ivory md:py-36">
      <span aria-hidden className="pointer-events-none absolute -right-10 top-1/2 -translate-y-1/2 select-none font-display text-[26vw] uppercase leading-none text-ivory/[0.06]">Boss</span>
      <div className="container-x relative text-center">
        <Reveal>
          <p className="eyebrow text-ivory/75">Agendamento</p>
          <h2 className="title mx-auto mt-4 max-w-3xl">
            Seu próximo momento de cuidado <span className="text-sand">começa aqui.</span>
          </h2>
          <p className="mx-auto mt-7 max-w-lg text-[16px] leading-[1.8] text-ivory/85">Escolha seu atendimento e agende seu horário de maneira simples e prática.</p>
          <a href={links.agendamento} target="_blank" rel="noopener noreferrer" className="btn-solid group mt-10">Agendar atendimento <Arrow /></a>
        </Reveal>
      </div>
    </section>
  );
}
