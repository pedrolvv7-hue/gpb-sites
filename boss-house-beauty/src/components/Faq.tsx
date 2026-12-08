import { faq } from "@/config/site";
import Reveal from "./Reveal";

export default function Faq() {
  return (
    <section className="bg-sand py-24 md:py-32">
      <div className="container-x grid gap-12 md:grid-cols-12">
        <Reveal className="md:col-span-4">
          <p className="eyebrow text-clay">Dúvidas</p>
          <h2 className="title mt-4">Perguntas <span className="text-clay">frequentes.</span></h2>
        </Reveal>
        <div className="md:col-span-8">
          {faq.map((f, i) => (
            <Reveal key={f.q} delay={i * 0.04}>
              <details className="group border-b border-ink/15 py-6 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-[19px] font-semibold">
                  {f.q}
                  <span className="text-2xl font-normal text-clay transition-transform duration-300 group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 max-w-2xl text-[16px] leading-[1.7] text-ink/70">{f.a}</p>
              </details>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
