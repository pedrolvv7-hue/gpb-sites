"use client";
import { motion } from "framer-motion";
import { MessageCircle } from "lucide-react";
import { links } from "@/config/site";
export default function WhatsAppFloat() {
  return (
    <motion.a href={links.whatsapp} target="_blank" rel="noopener noreferrer" aria-label="Conversar pelo WhatsApp"
      className="fixed bottom-5 right-5 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-ink/90 text-ivory shadow-lg ring-1 ring-ivory/15 backdrop-blur transition-colors hover:bg-clay md:bottom-8 md:right-8"
      initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.2, duration: 0.8 }}>
      <MessageCircle size={20} strokeWidth={1.5} />
    </motion.a>
  );
}
