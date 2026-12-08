import { address, hours, links, mapsRoute } from "@/config/site";
import Reveal from "./Reveal";
import Arrow from "./Arrow";

const points = [
  { t: "Atendimento com hora marcada", d: "Seu horário é reservado para você, sem pressa." },
  { t: "Time especializado", d: "Um time preparado para cuidar de cachos, crespos e ondulados com técnica e excelência." },
  { t: "Ambiente acolhedor", d: "Um espaço pensado para você se sentir em casa do início ao fim." },
];

export default function Space() {
  return (
    <section id="espaco" className="bg-ink py-24 text-ivory md:py-32">
      <div className="container-x grid gap-14 md:grid-cols-12">
        <Reveal className="md:col-span-5">
          <p className="eyebrow text-gold">Nosso espaço</p>
          <h2 className="title mt-4">Uma casa pensada <span className="text-sand">para você.</span></h2>
          <p className="mt-6 max-w-md text-[17px] leading-[1.75] text-ivory/70">{address.linha1}, {address.linha2}.</p>
          <ul className="mt-6 space-y-1 text-[15px] text-ivory/70">
            {hours.linhas.map((h) => <li key={h.dias}><span className="text-ivory">{h.dias}:</span> {h.horario}</li>)}
          </ul>
          <div className="mt-9 flex flex-wrap gap-3">
            <a href={mapsRoute} target="_blank" rel="noopener noreferrer" className="btn-solid group">Venha nos conhecer <Arrow /></a>
            <a href={links.whatsapp} target="_blank" rel="noopener noreferrer" className="btn border border-ivory/30 text-ivory hover:bg-ivory hover:text-ink">WhatsApp</a>
          </div>
        </Reveal>
        <div className="space-y-px overflow-hidden rounded-[28px] md:col-span-7">
          {points.map((p, i) => (
            <Reveal key={p.t} delay={i * 0.08} className="bg-ivory/[0.06] p-8 md:p-10">
              <h3 className="font-display text-2xl uppercase">{p.t}</h3>
              <p className="mt-2 text-[16px] leading-[1.7] text-ivory/65">{p.d}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
