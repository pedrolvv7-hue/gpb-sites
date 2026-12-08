/** Monograma recortado do perfil oficial. Substituir pelo arquivo vetorial da marca quando disponível. */
export default function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`flex items-center gap-3 ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/logo-perfil.png" alt="" width={40} height={40} className="h-10 w-10 rounded-full" />
      <span className="flex flex-col leading-none">
        <span className="font-serif text-[22px] tracking-[0.08em]">Boss House</span>
        <span className="mt-1 text-[9px] uppercase tracking-[0.5em] opacity-80">Beauty</span>
      </span>
    </span>
  );
}
