# Página de vendas PROTEÍNA 40+

Página estática (um único `index.html`, sem build). Funciona em qualquer hospedagem: Vercel, Netlify, HostGator, ou dentro da própria plataforma de vendas que aceite HTML.

## 1. Preencher o bloco CONFIG

No final do `index.html` existe o bloco `var CONFIG = { ... }`. Tudo que depende das condições reais do produto está lá:

| Campo | O que colocar |
|---|---|
| `checkoutUrl` | Link de pagamento. Todos os botões da página passam a apontar para ele, repassando os parâmetros UTM do Instagram/anúncios. |
| `price` | Valores exatamente como no checkout. Vazio = a página não mostra preço. Use `from` (preço "de") só se esse preço anterior for real. |
| `guaranteeDays` | Prazo de garantia configurado na plataforma. Atualiza selo, textos e FAQ. `0` esconde a seção. |
| `crnLine` | Ex.: `Nutricionista · CRN-0 00000` |
| `faq.access`, `faq.mobile`, `faq.install`, `faq.duration`, `faq.bonus` | Respostas que dependem de como o produto é entregue. Revise todas. Quando vazias, a página usa um texto neutro que remete ao checkout. |
| `privacyUrl`, `termsUrl`, `supportEmail`, `instagramUrl` | Links do rodapé (opcionais). |
| `metaPixelId` | ID do Pixel da Meta, se usar anúncios. Dispara `PageView` e `InitiateCheckout`. |
| `revisado` | Mude para `true` depois de revisar tudo. |

Enquanto faltar o link de pagamento ou `revisado` for `false`, aparece uma faixa amarela no topo listando o que está pendente. Ela some sozinha.

## 2. Colocar as imagens na pasta `img/`

Enquanto a imagem não existir, a página mostra um espaço elegante com o nome do arquivo esperado.

| Arquivo | Conteúdo | Formato |
|---|---|---|
| `hero-mulher.jpg` | Foto real de mulher entre 40 e 60 anos, saudável e confiante | Vertical, ~900x1170 |
| `mulher-ativa.jpg` | Mulher 40 a 60 anos em atividade (caminhada, treino, cozinha) | Vertical 4:5 |
| `tatiane-viana.jpg` | Sua foto real, sem alteração de traços | Vertical 4:5 |
| `tela-calculadora.png` | Print real da calculadora | Celular (9:19) |
| `tela-distribuicao.png` | Print real da distribuição de proteínas | Celular |
| `tela-cardapio.png` | Print real de um cardápio | Celular |
| `tela-receitas.png` | Print real das receitas | Celular |
| `tela-suplementos.png` | Print real do guia de suplementação | Celular |
| `tela-desktop.png` | Print real do app no computador | 16:10 |
| `og.jpg` | Imagem de compartilhamento (WhatsApp/Instagram) | 1200x630 |

Comprima as fotos antes de subir (ex.: squoosh.app, qualidade ~75, até 250 KB cada) para manter o carregamento rápido no celular.

Se alguma tela não existir no app, apague a `<figure>` correspondente no carrossel da seção "Apresentamos o PROTEÍNA 40+".

## 3. Depoimentos

A página não tem depoimentos de propósito. Inclua apenas depoimentos reais e autorizados por escrito.
