"use client";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { gallery, links } from "@/config/site";
import Photo from "./Photo";
import Reveal from "./Reveal";
import Arrow from "./Arrow";

export default function Gallery() {
  const [idx, setIdx] = useState<number | null>(null);
  const close = useCallback(() => setIdx(null), []);
  const step = useCallback((d: number) => setIdx((i) => (i === null ? i : (i + d + gallery.length) % gallery.length)), []);
  useEffect(() => {
    if (idx === null) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [idx, close, step]);

  return (
    <section id="resultados" className="bg-ivory py-24 md:py-32">
      <div className="container-x">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="eyebrow text-clay">Resultados</p>
          <h2 className="title mt-4">Beleza que expressa <span className="text-clay">identidade.</span></h2>
        </Reveal>
        <div className="mx-auto mt-12 grid max-w-5xl grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {gallery.slice(0, 4).map((g, i) => (
            <motion.button key={g.src} onClick={() => setIdx(i)} aria-label={`Ampliar: ${g.alt}`}
              className="group relative aspect-square overflow-hidden rounded-2xl"
              initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.9, delay: (i % 4) * 0.08, ease: [0.22, 1, 0.36, 1] }}>
              <Photo shot={g} sizes="(min-width:768px) 40vw, 100vw" className="transition-transform duration-[1.4s] ease-out group-hover:scale-[1.05]" />
              <span className="absolute inset-0 bg-ink/0 transition-colors duration-500 group-hover:bg-ink/15" />
            </motion.button>
          ))}
        </div>
        <div className="mt-12 text-center">
          <a href={links.instagram} target="_blank" rel="noopener noreferrer" className="btn-line-dark group">Veja mais no Instagram <Arrow /></a>
        </div>
      </div>

      <AnimatePresence>
        {idx !== null && (
          <motion.div role="dialog" aria-modal="true" aria-label="Galeria ampliada" className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/95 p-4 md:p-12"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}>
            <motion.div key={idx} className="relative h-[80vh] w-full max-w-5xl" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.45 }} onClick={(e) => e.stopPropagation()}>
              <Photo shot={gallery[idx]} sizes="90vw" className="!object-contain" tone="dark" />
            </motion.div>
            <button onClick={close} aria-label="Fechar" className="absolute right-5 top-5 p-2 text-ivory/80 hover:text-ivory"><X strokeWidth={1.2} size={28} /></button>
            <button onClick={(e) => { e.stopPropagation(); step(-1); }} aria-label="Anterior" className="absolute left-3 p-2 text-ivory/70 hover:text-ivory md:left-8"><ChevronLeft strokeWidth={1.2} size={36} /></button>
            <button onClick={(e) => { e.stopPropagation(); step(1); }} aria-label="Próxima" className="absolute right-3 p-2 text-ivory/70 hover:text-ivory md:right-8"><ChevronRight strokeWidth={1.2} size={36} /></button>
            <span className="absolute bottom-6 text-[11px] tracking-[0.3em] text-ivory/60">{idx + 1} / {gallery.length}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
