# Boss House Beauty · prévia institucional

Next.js 15 + TypeScript + Tailwind CSS + Framer Motion + Lucide.

```bash
npm install
npm run dev     # http://localhost:3000
npm run build
```

Na Vercel, configure **Root Directory = `boss-house-beauty`**.

## Onde editar
- `src/config/site.ts`: todos os links, endereço, horários, serviços e lista de fotos.
- `public/images/`: fotografias. Use exatamente os nomes listados em `site.ts`
  (ex.: `hero.jpg`, `sobre.jpg`, `servico-cacheados.jpg`, `resultado-01.jpg`...).
  Enquanto uma foto não existir, o site mostra um espaço reservado discreto
  descrevendo a imagem pretendida. Rode `npm run build` de novo após adicionar fotos.
- Logotipo: substituir `src/components/Logo.tsx` pelo arquivo oficial.

## Pendências a confirmar com as proprietárias
- Fotos reais do Instagram (não foi possível baixar do ambiente de desenvolvimento).
- Logotipo oficial e paleta exata da marca.
- Endereço (Rua Amador Bueno, 57, Centro, segundo o Linktree) e horários (terça a sábado, 9h às 18h, segundo o Trinks).
- Nomes exatos dos procedimentos, conforme a plataforma de agendamento.
- Autorização de uso de imagem das clientes na galeria.
- Remover `robots: noindex` em `src/app/layout.tsx` ao publicar a versão definitiva.
