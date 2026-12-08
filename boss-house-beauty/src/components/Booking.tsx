import { links } from "@/config/site";
import Reveal from "./Reveal";

export default function Booking() {
  return (
    <section className="relative overflow-hidden bg-clay py-28 text-ivory md:py-36">
      <span aria-hidden className="pointer-events-none absolute -right-10 top-1/2 -translate-y-1/2 select-none font-serif text-[28vw] italic leading-none text-ivory/[0.06]">Boss</span>
      <div className="container-x relative text-center">
        <Reveal>
          <p className="eyebrow text-ivory/75">Agendamento</p>
          <h2 className="mx-auto mt-6 max-w-3xl font-serif text-[clamp(2.3rem,5vw,4.5rem)] font-normal leading-[1.05]">
            Seu próximo momento de cuidado <em className="italic">começa aqui.</em>
          </h2>
          <p className="mx-auto mt-7 max-w-lg text-[16px] leading-[1.8] text-ivory/85">Escolha seu atendimento e agende seu horário de maneira simples e prática.</p>
          <a href={links.agendamento} target="_blank" rel="noopener noreferrer" className="btn-solid mt-12">Agendar atendimento</a>
        </Reveal>
      </div>
    </section>
  );
}
