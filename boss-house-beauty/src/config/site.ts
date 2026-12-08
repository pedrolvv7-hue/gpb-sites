/**
 * Configuração central da Boss House Beauty.
 * Todos os links, textos institucionais e fotografias ficam aqui.
 * Itens marcados com `verificar: true` vieram de fontes públicas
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
  // Fonte: bio do Linktree oficial ("agora localizado no centro de Sorocaba").
  linha1: "Rua Amador Bueno, 57",
  linha2: "Centro · Sorocaba, SP",
  query: "Rua Amador Bueno, 57, Sorocaba, SP",
  verificar: true,
};

export const mapsRoute = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address.query)}`;
export const mapsEmbed = `https://www.google.com/maps?q=${encodeURIComponent(address.query)}&output=embed`;

// Fonte: perfil público no Trinks. Confirmar antes da publicação definitiva.
export const hours = {
  linhas: [
    { dias: "Terça a sábado", horario: "9h às 18h" },
    { dias: "Domingo e segunda", horario: "Fechado" },
  ],
  verificar: true,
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
  hero: { src: "/images/hero.jpg", alt: "Cliente da Boss House Beauty com cachos definidos", brief: "Hero: cliente com cachos, resultado final, luz natural", ratio: "landscape" },
  sobre: { src: "/images/sobre.jpg", alt: "Equipe da Boss House Beauty no salão", brief: "Equipe ou proprietárias no salão", ratio: "portrait" },
} satisfies Record<string, Shot>;

/**
 * Serviços. A especialidade confirmada publicamente é o cuidado com
 * curvaturas (crespos, cacheados e ondulados). Nomes e preços exatos
 * do cardápio devem ser copiados da plataforma oficial de agendamento.
 */
export const services: { titulo: string; texto: string; foto: Shot }[] = [
  {
    titulo: "Cabelos crespos",
    texto: "Cuidado dedicado às curvaturas mais fechadas, respeitando volume, textura e a forma natural de cada fio.",
    foto: { src: "/images/servico-crespos.jpg", alt: "Resultado em cabelo crespo", brief: "Resultado em cabelo crespo", ratio: "portrait" },
  },
  {
    titulo: "Cabelos cacheados",
    texto: "Atendimento pensado para valorizar a definição e o movimento dos cachos, do primeiro contato ao resultado final.",
    foto: { src: "/images/servico-cacheados.jpg", alt: "Resultado em cabelo cacheado", brief: "Resultado em cabelo cacheado", ratio: "portrait" },
  },
  {
    titulo: "Cabelos ondulados",
    texto: "Olhar atento às ondas, que pedem leveza e técnica para revelar a curvatura sem perder naturalidade.",
    foto: { src: "/images/servico-ondulados.jpg", alt: "Resultado em cabelo ondulado", brief: "Resultado em cabelo ondulado", ratio: "portrait" },
  },
];

export const gallery: Shot[] = [
  { src: "/images/resultado-01.jpg", alt: "Resultado 1", brief: "Resultado vertical", ratio: "portrait" },
  { src: "/images/resultado-02.jpg", alt: "Resultado 2", brief: "Resultado horizontal", ratio: "landscape" },
  { src: "/images/resultado-03.jpg", alt: "Resultado 3", brief: "Detalhe de cachos", ratio: "square" },
  { src: "/images/resultado-04.jpg", alt: "Resultado 4", brief: "Resultado vertical", ratio: "portrait" },
  { src: "/images/resultado-05.jpg", alt: "Resultado 5", brief: "Antes e depois", ratio: "landscape" },
  { src: "/images/resultado-06.jpg", alt: "Resultado 6", brief: "Resultado vertical", ratio: "portrait" },
  { src: "/images/resultado-07.jpg", alt: "Resultado 7", brief: "Detalhe de textura", ratio: "square" },
  { src: "/images/resultado-08.jpg", alt: "Resultado 8", brief: "Resultado vertical", ratio: "portrait" },
];

export const space: Shot[] = [
  { src: "/images/espaco-01.jpg", alt: "Ambiente do salão", brief: "Ambiente principal do salão", ratio: "landscape" },
  { src: "/images/espaco-02.jpg", alt: "Detalhe da decoração", brief: "Detalhe da decoração", ratio: "portrait" },
  { src: "/images/espaco-03.jpg", alt: "Equipe em atendimento", brief: "Equipe em atendimento", ratio: "portrait" },
];
