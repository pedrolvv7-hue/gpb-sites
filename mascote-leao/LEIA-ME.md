# Mascote Leão

O mascote reage à sua voz pelo microfone, com detecção 100% local. Não usa webcam nem nenhuma API.

## Instalação (Windows 11, uma vez só)

1. Instale o Python 3.11 ou mais novo em https://www.python.org/downloads/ e marque **"Add python.exe to PATH"**.
2. Baixe esta pasta `mascote-leao` e dê dois cliques em **`instalar.bat`**.
3. Para abrir o programa, use **`Iniciar Mascote.bat`**.

## Antes da live

1. Escolha o microfone e clique em **Testar microfone**. Fale normalmente: a barra deve passar da linha branca.
   Se não passar, aumente a **Sensibilidade**. Se o leão abrir a boca com barulho de teclado, diminua.
2. **Tempo para considerar que parou de falar**: entre 200 e 300 ms fica natural. Valores menores deixam a boca "picotada".
3. Clique em **Iniciar mascote**. A janela do leão aparece. Arraste com o mouse para posicionar;
   a posição fica salva para as próximas lives.

## Formato e posição

No painel **Mascote na tela**:

* **Formato: Cena completa** (padrão): mostra a imagem inteira, com o fundo da cabana, no formato
  retangular original (16:9). Com voz, só a expressão do leão muda, com transições suaves e piscadas.
  O fundo fica parado, por isso nesse modo não há balanço do corpo.
* **Formato: Só o leão**: usa os recortes sem fundo, com respiração e balanço.
* **Posição**: encaixa a janela exatamente no canto escolhido da tela, sem folga. Se você arrastar
  com o mouse, a posição passa para "Livre" e fica salva.
* **Tamanho**: 25% equivale a mais ou menos um quarto da largura da imagem original.

## Animação suave

O leão não fica só trocando fotos travadas. A cada quadro (60 por segundo) o programa mistura as fotos
com transições suaves e aplica movimentos discretos:

* **Boca**: abre conforme o volume da voz. Fala baixa abre menos e fala alta abre mais, com fade entre as fotos.
* **Piscadas**: automáticas a cada 3 a 6 segundos, com fechar e abrir suaves e piscada dupla de vez em quando.
  Também pisca enquanto você fala, usando a foto de olhos fechados com boca aberta.
* **Respiração**: sobe e desce bem de leve em repouso.
* **Fala**: pequeno pulo e balanço da cabeça acompanhando a voz.
* **Grito ou riso**: fecha os olhos com a boca aberta quando a voz passa do limite.

No painel **Animação** você ajusta a intensidade do movimento. Em 0% ele só faz as transições, e
desligando "Animação suave" volta à troca direta de imagens. Os movimentos usam no máximo 1 a 2% de
escala, então a aparência do leão não é deformada.

## Expressões

| Expressão | Quando aparece |
|---|---|
| Boca fechada | silêncio (padrão) |
| Boca aberta | enquanto você fala |
| Piscando (opcional) | piscadas automáticas |
| Gritando / rindo (opcional) | quando a voz passa do "Volume para grito" |

As imagens em `imagens/transparentes/` já estão recortadas a partir das suas originais
(`imagens/originais/`). Só o cenário foi removido. O leão não foi alterado e o recorte é o mesmo
nas 4 expressões, então nada "pula" na troca. Para usar imagens novas com cenário, clique em
**Remover fundo das imagens**. Isso exige a instalação opcional, e o recorte roda no seu PC.

## OBS

* **Fonte de navegador (recomendado)**: marque "Ativar fonte de navegador" no programa. No OBS, adicione uma
  *Fonte de navegador* com a URL `http://127.0.0.1:8765/`, largura 930 e altura 1017, e redimensione na cena.
  A transparência é perfeita e o leão nem precisa estar visível na sua tela.
* **Captura de janela**: escolha a janela `Mascote Leão (captura)` com o método **Windows 10 (1903 e superior)**.

## TikTok LIVE Studio

Adicione uma fonte de **Captura de janela** e escolha `Mascote Leão (captura)`.
Se aparecer fundo preto, marque **Fundo verde (chroma key)** no programa e aplique o filtro de chroma key
(remover fundo verde) na fonte dentro do TikTok LIVE Studio.

## Consumo

O programa usa um único fluxo de áudio de baixa latência e só redesenha a janela quando a expressão muda.
As imagens são redimensionadas uma vez, não a cada quadro. O uso de CPU fica em torno de 1%.

As configurações ficam salvas em `%APPDATA%\MascoteLeao\config.json`.
