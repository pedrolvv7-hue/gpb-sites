import { mapsRoute, space } from "@/config/site";
import Photo from "./Photo";
import Reveal from "./Reveal";

export default function Space() {
  const [a, b, c] = space;
  return (
    <section id="espaco" className="bg-ink py-28 text-ivory md:py-40">
      <div className="container-x">
        <div className="grid gap-12 md:grid-cols-12">
          <Reveal className="md:col-span-5 md:sticky md:top-32 md:self-start">
            <p className="eyebrow text-gold">Nosso espaço</p>
            <h2 className="mt-6 font-serif text-[clamp(2.3rem,4.5vw,4rem)] font-normal leading-[1.05]">
              Uma casa pensada para <em className="italic text-sand">você.</em>
            </h2>
            <p className="mt-8 max-w-md text-[16px] leading-[1.8] text-ivory/70">
              Um ambiente acolhedor, no Jardim Vergueiro, em Sorocaba, onde o tempo dedicado a você é parte do cuidado. Conforto, atenção e confiança em cada detalhe.
            </p>
            <a href={mapsRoute} target="_blank" rel="noopener noreferrer" className="btn-line mt-12">Venha nos conhecer</a>
          </Reveal>
          <div className="grid grid-cols-2 gap-4 md:col-span-7">
            <Reveal className="col-span-2"><div className="relative aspect-[3/2] overflow-hidden"><Photo shot={a} tone="dark" sizes="(min-width:768px) 55vw, 100vw" /></div></Reveal>
            <Reveal delay={0.1}><div className="relative aspect-[3/4] overflow-hidden"><Photo shot={b} tone="dark" sizes="(min-width:768px) 28vw, 50vw" /></div></Reveal>
            <Reveal delay={0.2} className="mt-16"><div className="relative aspect-[3/4] overflow-hidden"><Photo shot={c} tone="dark" sizes="(min-width:768px) 28vw, 50vw" /></div></Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
