/**
 * Configuração central da Boss House Beauty.
 * Todos os links, textos institucionais e fotografias ficam aqui.
 * Itens marcados com `verificar: false` vieram de fontes públicas
 * indiretas e devem ser confirmados com as proprietárias.
 */

export const links = {
  agendamento: "https://tr.ee/guCj0F8N2W",
  whatsapp: "https://wa.me/message/RBVPYIZROOVYC1",
  instagram: "https://www.instagram.com/bosshousebeauty/",
  tiktok: "https://www.tiktok.com/@bosshousebeauty",
  facebook: "https://www.facebook.com/share/1694GVamXY/",
  spotify: "https://open.spotify.com/user/315kvyszc34sqpnq3kmfnq4fxa3y",
} as const;

export const socials = [
  { label: "Instagram", handle: "@bosshousebeauty", href: links.instagram },
  { label: "TikTok", handle: "@bosshousebeauty", href: links.tiktok },
  { label: "Facebook", handle: "Boss House Beauty", href: links.facebook },
  { label: "Spotify", handle: "Playlists da casa", href: links.spotify },
] as const;

export const address = {
  // Fonte: perfil comercial oficial no WhatsApp (confirmado).
  linha1: "Rua Amador Bueno, 57",
  linha2: "Sorocaba, SP · CEP 18030-105",
  query: "Rua Amador Bueno, 57, Sorocaba, SP",
  verificar: false,
};

export const mapsRoute = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address.query)}`;
export const mapsEmbed = `https://www.google.com/maps?q=${encodeURIComponent(address.query)}&output=embed`;

// Fonte: perfil comercial oficial no WhatsApp (confirmado).
export const hours = {
  linhas: [
    { dias: "Terça a sábado", horario: "9h às 18h" },
    { dias: "Domingo e segunda", horario: "Fechado" },
  ],
  verificar: false,
};

export const nav = [
  { label: "Início", href: "#inicio" },
  { label: "Sobre nós", href: "#sobre" },
  { label: "Serviços", href: "#servicos" },
  { label: "Resultados", href: "#resultados" },
  { label: "Nosso espaço", href: "#espaco" },
  { label: "Contato", href: "#contato" },
] as const;

/**
 * Fotografias. Cada `src` aponta para /public/images.
 * Os arquivos devem ser exportados das publicações do Instagram
 * da própria Boss House Beauty, com autorização das clientes retratadas.
 * Enquanto o arquivo não existir, o componente Photo mostra um
 * espaço reservado com a descrição da foto pretendida.
 */
export type Shot = { src: string; alt: string; brief: string; ratio: "portrait" | "landscape" | "square" };

export const photos = {
  // Imagem de referência enviada para a prévia; substituir por foto própria da marca antes de publicar.
  hero: { src: "/images/hero-fundo.jpg", alt: "Mulher com cabelo ondulado sobre fundo rosado", brief: "Hero", ratio: "portrait" },
  sobre: { src: "/images/ig-atendimento.jpg", alt: "Profissionais da Boss House Beauty em atendimento no salão", brief: "Equipe em atendimento", ratio: "portrait" },
} satisfies Record<string, Shot>;

/** Serviços conforme os destaques oficiais do Instagram. */
export const services = [
  { titulo: "Soltura", texto: "Técnica para dar movimento, leveza e definição aos cachos e crespos, respeitando o volume e a forma natural de cada fio." },
  { titulo: "Big Chop", texto: "O grande corte da transição capilar: um recomeço conduzido com técnica, cuidado e acolhimento." },
  { titulo: "Kids", texto: "Atendimento para crianças, para que cresçam amando a própria curvatura desde cedo." },
  { titulo: "Coloração", texto: "Cor pensada para cabelos com curvatura, valorizando a textura e a saúde dos fios." },
];

export const faq = [
  { q: "Como faço para agendar?", a: "Pela agenda online: você escolhe o serviço, a profissional e o horário disponível. Se preferir, fale com a equipe pelo WhatsApp." },
  { q: "Quais tipos de cabelo vocês atendem?", a: "Somos especializados em cachos, crespos e ondulados." },
  { q: "Vocês atendem crianças?", a: "Sim. Temos atendimento Kids para os pequenos." },
  { q: "Qual é o horário de funcionamento?", a: "De terça a sábado, das 9h às 18h. Domingo e segunda o salão fica fechado." },
  { q: "Onde fica o salão?", a: "Na Rua Amador Bueno, 57, em Sorocaba (SP), CEP 18030-105." },
];

export const gallery: Shot[] = [
  { src: "/images/ig-cachos.jpg", alt: "Cliente com cachos volumosos", brief: "", ratio: "portrait" },
  { src: "/images/ig-familia.jpg", alt: "Família celebrando o resultado no salão", brief: "", ratio: "portrait" },
  { src: "/images/ig-corte.jpg", alt: "Corte em cabelo cacheado", brief: "", ratio: "portrait" },
  { src: "/images/ig-banner-perfil.jpg", alt: "Cabelo crespo volumoso de perfil", brief: "", ratio: "portrait" },
  { src: "/images/ig-atendimento.jpg", alt: "Atendimento a cliente de cabelo grisalho cacheado", brief: "", ratio: "portrait" },
  { src: "/images/ig-familia-2.jpg", alt: "Pai fotografa a filha depois do atendimento", brief: "", ratio: "portrait" },
];

export const space: Shot[] = [
  { src: "/images/ig-atendimento.jpg", alt: "Bancada de atendimento do salão", brief: "", ratio: "landscape" },
  { src: "/images/ig-familia.jpg", alt: "Área de espera com vista para o jardim", brief: "", ratio: "portrait" },
  { src: "/images/ig-familia-2.jpg", alt: "Clientes no salão", brief: "", ratio: "portrait" },
];
