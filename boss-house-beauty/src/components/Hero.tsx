"use client";
import { motion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { ArrowRight } from "lucide-react";
import { links, photos } from "@/config/site";
import Photo from "./Photo";

export default function Hero() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["0%", "14%"]);
  const ease = [0.22, 1, 0.36, 1] as const;
  const up = (d: number) => ({ initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 }, transition: { delay: d, duration: 1.1, ease } });

  return (
    <section id="inicio" ref={ref} className="relative h-[100svh] min-h-[640px] w-full overflow-hidden bg-sand text-ink">
      {/* Fotografia: lado direito no desktop, fundo inteiro no celular */}
      <motion.div className="absolute inset-x-0 top-0 bottom-[47%] md:bottom-0 md:left-[38%]" style={{ y }}>
        <motion.div className="absolute inset-0" initial={{ scale: 1.1 }} animate={{ scale: 1 }} transition={{ duration: 2.6, ease }}>
          <Photo shot={photos.hero} sizes="(min-width:768px) 62vw, 100vw" priority className="[object-position:50%_62%] md:[object-position:50%_35%]" />
        </motion.div>
      </motion.div>
      {/* Fusão da foto com o fundo creme */}
      <div aria-hidden className="absolute inset-0 hidden md:block bg-gradient-to-r from-sand from-[38%] via-sand/70 via-[50%] to-transparent to-[68%]" />
      <div aria-hidden className="absolute inset-0 md:hidden bg-gradient-to-t from-sand from-[47%] via-sand/30 via-[55%] to-transparent to-[62%]" />
      <div aria-hidden className="absolute inset-0 bg-ink/[0.06]" />
      <div aria-hidden className="absolute inset-x-0 top-0 h-36 md:hidden bg-gradient-to-b from-sand/85 to-transparent" />

      <div className="container-x relative z-10 flex h-full flex-col justify-end pb-12 md:justify-center md:pb-0">
        <motion.p {...up(0.4)} className="eyebrow hidden md:flex items-center gap-3 text-ink/75">
          Bem-vinda à Boss House <span className="text-clay">✦</span>
        </motion.p>
        <motion.h1 {...up(0.55)} className="mt-4 md:mt-6 font-display uppercase leading-[1.14] tracking-[0.005em] text-[clamp(2.3rem,6.6vw,6rem)]">
          <span className="block">Sua beleza,</span>
          <span className="block">sua essência,</span>
          <span className="block text-clay">suas curvas.</span>
        </motion.h1>
        <motion.p {...up(0.75)} className="mt-4 md:mt-6 max-w-md text-[15px] leading-relaxed text-ink/75 md:text-[16px]">
          Um espaço de acolhimento e cuidado, onde cada curvatura encontra sua verdadeira identidade.
        </motion.p>
        <motion.div {...up(0.9)} className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
          <a href={links.agendamento} target="_blank" rel="noopener noreferrer"
            className="btn group rounded-full bg-cocoa text-ivory hover:bg-clay">
            Agendar meu horário <ArrowRight size={16} strokeWidth={1.5} className="transition-transform duration-500 group-hover:translate-x-1" />
          </a>
          <a href="#espaco" className="btn rounded-full border border-ink/30 text-ink hover:border-ink hover:bg-ink hover:text-ivory">Conheça nosso espaço</a>
        </motion.div>
      </div>

      <a href="#sobre" aria-label="Rolar para a próxima seção" className="absolute bottom-7 left-[19%] z-10 hidden -translate-x-1/2 flex-col items-center gap-3 text-ink/60 md:flex">
        <span className="text-[10px] uppercase tracking-[0.4em]">Role</span>
        <span className="relative h-10 w-px overflow-hidden bg-ink/20">
          <motion.span className="absolute left-0 top-0 h-1/2 w-px bg-ink" animate={{ y: ["-100%", "200%"] }} transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }} />
        </span>
      </a>
    </section>
  );
}
