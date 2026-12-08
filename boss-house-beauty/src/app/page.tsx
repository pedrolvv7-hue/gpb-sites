import { AssetsProvider } from "@/components/Assets";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import About from "@/components/About";
import Services from "@/components/Services";
import Gallery from "@/components/Gallery";
import Space from "@/components/Space";
import Booking from "@/components/Booking";
import Contact from "@/components/Contact";
import Faq from "@/components/Faq";
import Footer from "@/components/Footer";
import WhatsAppFloat from "@/components/WhatsAppFloat";
import { availableImages } from "@/lib/assets";

export default function Home() {
  return (
    <AssetsProvider list={availableImages()}>
      <Header />
      <main>
        <Hero /><About /><Services /><Gallery /><Space /><Faq /><Booking /><Contact />
      </main>
      <Footer />
      <WhatsAppFloat />
    </AssetsProvider>
  );
}
