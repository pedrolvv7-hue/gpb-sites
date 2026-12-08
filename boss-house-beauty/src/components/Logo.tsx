/** Assinatura tipográfica provisória. Substituir pelo logotipo oficial em /public/logo.svg. */
export default function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`flex flex-col leading-none ${className}`}>
      <span className="font-serif text-[22px] tracking-[0.08em]">Boss House</span>
      <span className="mt-1 text-[9px] uppercase tracking-[0.5em] opacity-80">Beauty</span>
    </span>
  );
}
