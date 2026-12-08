"use client";
import { motion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { links, photos } from "@/config/site";
import Photo from "./Photo";

export default function Hero() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["0%", "18%"]);
  const fade = useTransform(scrollYProgress, [0, 0.7], [1, 0]);
  const ease = [0.22, 1, 0.36, 1] as const;

  return (
    <section id="inicio" ref={ref} className="relative h-[100svh] min-h-[620px] w-full overflow-hidden bg-ink text-ivory">
      <motion.div className="absolute inset-0" style={{ y }}>
        <motion.div className="absolute inset-0" initial={{ scale: 1.12 }} animate={{ scale: 1 }} transition={{ duration: 2.8, ease }}>
          {/* Enquadramento: desktop centralizado, celular desloca para o rosto (ajustar após inserir a foto). */}
          <Photo shot={photos.hero} sizes="100vw" priority tone="dark" labelTop className="[object-position:62%_center] md:[object-position:center_30%]" />
        </motion.div>
      </motion.div>
      <div className="absolute inset-0 bg-ink/40" aria-hidden />
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-ink/50 to-transparent" aria-hidden />

      <motion.div style={{ opacity: fade }} className="relative z-10 flex h-full flex-col items-center justify-center px-6 text-center">
        <motion.p className="eyebrow text-ivory/80" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 1, ease }}>
          Boss House Beauty
        </motion.p>
        <motion.span className="my-7 block h-px w-12 bg-gold" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.8, duration: 1, ease }} />
        <motion.h1 className="max-w-4xl font-serif text-[clamp(2.6rem,7vw,6rem)] font-normal leading-[1.02] tracking-[-0.01em]"
          initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 1.2, ease }}>
          Sua beleza, sua essência, <em className="italic text-sand">suas curvas.</em>
        </motion.h1>
        <motion.p className="mt-7 max-w-xl text-[15px] leading-relaxed text-ivory/80 md:text-[17px]"
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.15, duration: 1, ease }}>
          Um espaço de acolhimento e cuidado, onde cada curvatura encontra sua verdadeira identidade.
        </motion.p>
        <motion.div className="mt-11 flex w-full max-w-md flex-col gap-3 sm:w-auto sm:max-w-none sm:flex-row sm:gap-4"
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.35, duration: 1, ease }}>
          <a href={links.agendamento} target="_blank" rel="noopener noreferrer" className="btn-solid">Agendar meu horário</a>
          <a href="#espaco" className="btn-line">Conheça nosso espaço</a>
        </motion.div>
      </motion.div>

      <a href="#sobre" aria-label="Rolar para a próxima seção" className="absolute bottom-8 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-3 text-ivory/70">
        <span className="text-[10px] uppercase tracking-[0.4em]">Role</span>
        <span className="relative h-12 w-px overflow-hidden bg-ivory/25">
          <motion.span className="absolute left-0 top-0 h-1/2 w-px bg-ivory" animate={{ y: ["-100%", "200%"] }} transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }} />
        </span>
      </a>
    </section>
  );
}
