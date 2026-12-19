"""Remoção de fundo local (rembg + ONNX, roda 100% no PC, sem API).

Todas as expressões do mascote compartilham o mesmo enquadramento, então
calculamos UMA máscara (união das máscaras de cada imagem) e aplicamos a
mesma máscara em todas. Assim o contorno do leão fica idêntico em todas as
expressões e não "pisca" na troca. Os pixels do leão não são alterados:
só o canal alfa (transparência) é adicionado.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter


def remover_fundo(caminhos: dict[str, str], pasta_saida: str, progresso=None) -> dict[str, str]:
    from rembg import new_session, remove  # import tardio: dependência opcional

    sessao = new_session("isnet-general-use")
    imagens = {k: Image.open(p).convert("RGB") for k, p in caminhos.items() if p}
    if not imagens:
        return {}
    tamanho = next(iter(imagens.values())).size
    mascara = np.zeros((tamanho[1], tamanho[0]), dtype=np.uint8)
    for i, (nome, img) in enumerate(imagens.items()):
        if progresso:
            progresso(f"Analisando '{nome}' ({i + 1}/{len(imagens)})...")
        if img.size != tamanho:
            raise ValueError("Todas as imagens precisam ter o mesmo tamanho para usar a máscara única.")
        m = np.asarray(remove(img, session=sessao, only_mask=True))
        mascara = np.maximum(mascara, m)

    # Mantém só a região principal (o leão) e descarta respingos soltos no cenário.
    from scipy import ndimage

    rotulos, n = ndimage.label(mascara > 128)
    if n > 1:
        areas = ndimage.sum(np.ones_like(rotulos), rotulos, range(1, n + 1))
        manter = [i + 1 for i, a in enumerate(areas) if a >= areas.max() * 0.05]
        regiao = ndimage.binary_dilation(np.isin(rotulos, manter), iterations=6)
        mascara = np.where(regiao, mascara, 0).astype(np.uint8)

    alfa = Image.fromarray(mascara).filter(ImageFilter.GaussianBlur(0.6))
    caixa = alfa.point(lambda v: 255 if v > 8 else 0).getbbox()

    saida = Path(pasta_saida)
    saida.mkdir(parents=True, exist_ok=True)
    resultado = {}
    for nome, img in imagens.items():
        rgba = img.copy()
        rgba.putalpha(alfa)
        if caixa:
            rgba = rgba.crop(caixa)
        destino = saida / f"{nome}.png"
        rgba.save(destino)
        resultado[nome] = str(destino)
    return resultado


if __name__ == "__main__":
    import sys

    pasta = Path(sys.argv[1])
    arquivos = {p.stem: str(p) for p in pasta.glob("*.jp*g")}
    print(remover_fundo(arquivos, sys.argv[2], print))
