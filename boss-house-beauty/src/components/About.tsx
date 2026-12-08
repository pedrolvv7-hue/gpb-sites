import { links, photos } from "@/config/site";
import Photo from "./Photo";
import Reveal from "./Reveal";

export default function About() {
  return (
    <section id="sobre" className="grid min-h-[90vh] grid-cols-1 bg-ivory md:grid-cols-2">
      <div className="relative min-h-[70vh] overflow-hidden md:min-h-full">
        <Photo shot={photos.sobre} sizes="(min-width:768px) 50vw, 100vw" className="transition-transform duration-[2s] hover:scale-[1.03]" />
      </div>
      <div className="flex items-center px-6 py-24 md:px-16 lg:px-24">
        <div className="max-w-lg">
          <Reveal><p className="eyebrow text-clay">Sobre nós</p></Reveal>
          <Reveal delay={0.1}>
            <h2 className="mt-6 font-serif text-[clamp(2.3rem,4.5vw,4rem)] font-normal leading-[1.05]">
              Você finalmente encontrou <em className="italic text-clay">seu lugar.</em>
            </h2>
          </Reveal>
          <Reveal delay={0.2}>
            <div className="mt-10 space-y-5 text-[16px] leading-[1.8] text-ink/75">
              <p>A Boss House Beauty é um salão especializado em curvaturas, em Sorocaba. Aqui, cabelos crespos, cacheados e ondulados são o centro do nosso trabalho, e não uma exceção na agenda.</p>
              <p>Acreditamos que cada curvatura carrega personalidade. Por isso, o cuidado começa pela escuta: entender a sua história com o seu cabelo para valorizar a sua identidade e a sua beleza natural.</p>
            </div>
          </Reveal>
          <Reveal delay={0.3}>
            <div className="mt-12 flex items-center gap-8">
              <a href={links.agendamento} target="_blank" rel="noopener noreferrer" className="btn-dark">Agendar meu horário</a>
              <a href={links.instagram} target="_blank" rel="noopener noreferrer" className="text-[12px] uppercase tracking-[0.2em] underline decoration-gold underline-offset-8 hover:text-clay">@bosshousebeauty</a>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
