import type { Metadata, Viewport } from "next";
import { Anton, Cormorant, DM_Sans } from "next/font/google";
import "./globals.css";

const serif = Cormorant({ subsets: ["latin", "latin-ext"], weight: ["400", "500"], style: ["normal", "italic"], variable: "--font-serif", display: "swap" });
const display = Anton({ subsets: ["latin", "latin-ext"], weight: "400", variable: "--font-display", display: "swap" });
const sans = DM_Sans({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "600"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: "Boss House Beauty · Salão especializado em curvaturas em Sorocaba",
  description: "Salão especializado em cabelos crespos, cacheados e ondulados em Sorocaba, SP. Agende seu horário online.",
  openGraph: { title: "Boss House Beauty", description: "Sua beleza, sua essência, suas curvas.", locale: "pt_BR", type: "website" },
  robots: { index: false, follow: false }, // prévia comercial: não indexar
};
export const viewport: Viewport = { themeColor: "#1c1714" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${serif.variable} ${sans.variable} ${display.variable}`}>
      <body>
        <a href="#sobre" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:bg-ivory focus:p-3">Pular para o conteúdo</a>
        {children}
      </body>
    </html>
  );
}
