"use client";
import Image from "next/image";
import type { Shot } from "@/config/site";
import { useHasImage } from "./Assets";

type Props = {
  shot: Shot;
  sizes: string;
  priority?: boolean;
  className?: string;
  position?: string;
  tone?: "light" | "dark";
  labelTop?: boolean;
};

/**
 * Fotografia com fallback editorial: enquanto a foto real do Instagram
 * não estiver em /public/images, mostra um espaço reservado discreto
 * que descreve a imagem pretendida, sem usar fotos genéricas.
 */
export default function Photo({ shot, sizes, priority, className = "", position, tone = "light", labelTop = false }: Props) {
  const has = useHasImage(shot.src);
  if (has) {
    return (
      <Image src={shot.src} alt={shot.alt} fill sizes={sizes} priority={priority}
        className={`object-cover ${className}`} style={position ? { objectPosition: position } : undefined} />
    );
  }
  const dark = tone === "dark";
  return (
    <div role="img" aria-label={shot.alt}
      className={`absolute inset-0 flex ${labelTop ? "items-start justify-end pt-28 md:px-10 [&>span]:hidden md:[&>span]:block" : "items-end"} p-5 ${dark ? "bg-cocoa" : "bg-sand"} ${className}`}
      style={{ backgroundImage: dark
        ? "radial-gradient(120% 80% at 30% 20%, #5a4033 0%, #3b2a22 55%, #1c1714 100%)"
        : "radial-gradient(120% 80% at 30% 20%, #f3ebe1 0%, #e9dfd3 50%, #d9c9b6 100%)" }}>
      <span className={`eyebrow ${dark ? "text-ivory/45" : "text-cocoa/50"}`}>Foto do Instagram · {shot.brief}</span>
    </div>
  );
}
