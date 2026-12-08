"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X } from "lucide-react";
import { links, nav } from "@/config/site";
import Logo from "./Logo";

export default function Header() {
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 60);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => { document.body.style.overflow = open ? "hidden" : ""; }, [open]);

  return (
    <header className={`fixed inset-x-0 top-0 z-50 transition-all duration-700 ${solid ? "bg-ink/95 backdrop-blur-md py-3 shadow-[0_1px_0_rgba(247,242,236,0.08)]" : "py-6"}`}>
      <div className={`container-x flex items-center justify-between transition-colors duration-700 ${solid ? "text-ivory" : "text-ink"}`}>
        <a href="#inicio" aria-label="Boss House Beauty, início"><Logo /></a>
        <nav aria-label="Principal" className="hidden lg:block">
          <ul className={`flex gap-8 rounded-full px-7 py-3 transition-colors duration-700 ${solid ? "" : "bg-[#efd7cf]/85 backdrop-blur-md"}`}>
            {nav.map((n) => (
              <li key={n.href}>
                <a href={n.href} className="group relative text-[12px] uppercase tracking-[0.2em] opacity-80 hover:opacity-100">
                  {n.label}
                  <span className="absolute -bottom-1.5 left-0 h-px w-0 bg-gold transition-all duration-500 group-hover:w-full" />
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <a href={links.agendamento} target="_blank" rel="noopener noreferrer" className={`hidden lg:inline-flex btn !py-3 !px-6 rounded-full ${solid ? "bg-sand text-ink hover:bg-gold" : "bg-clay text-ivory hover:bg-cocoa"}`}>Agendar</a>
        <button className="lg:hidden p-2 -mr-2" onClick={() => setOpen(true)} aria-label="Abrir menu" aria-expanded={open}><Menu size={22} strokeWidth={1.3} /></button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50 flex flex-col bg-ink text-ivory lg:hidden"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
            <div className="container-x flex items-center justify-between py-6">
              <Logo />
              <button className="p-2 -mr-2" onClick={() => setOpen(false)} aria-label="Fechar menu"><X size={24} strokeWidth={1.3} /></button>
            </div>
            <ul className="container-x mt-10 flex flex-col gap-6">
              {nav.map((n, i) => (
                <motion.li key={n.href} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 + i * 0.05 }}>
                  <a href={n.href} onClick={() => setOpen(false)} className="font-serif text-4xl">{n.label}</a>
                </motion.li>
              ))}
            </ul>
            <div className="container-x mt-auto pb-10">
              <a href={links.agendamento} target="_blank" rel="noopener noreferrer" className="btn-solid w-full">Agendar meu horário</a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
