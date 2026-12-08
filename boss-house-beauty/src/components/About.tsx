import { hours, links, photos } from "@/config/site";
import Photo from "./Photo";
import Reveal from "./Reveal";
import Arrow from "./Arrow";

const facts = [
  { n: "+4 mil", t: "transformações realizadas" },
  { n: "3", t: "curvaturas: cachos, crespos e ondulados" },
  { n: "Ter–Sáb", t: hours.linhas[0].horario },
];

export default function About() {
  return (
    <section id="sobre" className="bg-ivory py-24 md:py-32">
      <div className="container-x grid items-center gap-14 md:grid-cols-12">
        <Reveal className="md:col-span-4">
          <div className="relative mx-auto aspect-[4/5] w-full max-w-[340px] overflow-hidden rounded-[28px]">
            <Photo shot={photos.sobre} sizes="340px" />
          </div>
        </Reveal>
        <div className="md:col-span-8 md:pl-6">
          <Reveal><p className="eyebrow text-clay">Sobre nós</p></Reveal>
          <Reveal delay={0.1}>
            <h2 className="title mt-4">Você finalmente encontrou <span className="text-clay">seu lugar.</span></h2>
          </Reveal>
          <Reveal delay={0.2}>
            <div className="mt-7 max-w-2xl space-y-4 text-[17px] leading-[1.75] text-ink/75">
              <p>A Boss House Beauty é um salão especializado em cachos, crespos e ondulados, em Sorocaba, com um time preparado para cuidar da sua beleza com técnica e excelência.</p>
              <p>Cada curvatura é tratada como expressão de personalidade. O atendimento começa pela escuta, para valorizar a sua identidade e a sua beleza natural.</p>
            </div>
          </Reveal>
          <Reveal delay={0.25}>
            <dl className="mt-10 grid gap-6 border-t border-ink/10 pt-8 sm:grid-cols-3">
              {facts.map((f) => (
                <div key={f.t}>
                  <dt className="font-display text-3xl uppercase text-cocoa">{f.n}</dt>
                  <dd className="mt-1 text-[14px] leading-snug text-ink/60">{f.t}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
          <Reveal delay={0.3}>
            <a href={links.agendamento} target="_blank" rel="noopener noreferrer" className="btn-dark group mt-10">Agendar meu horário <Arrow /></a>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
