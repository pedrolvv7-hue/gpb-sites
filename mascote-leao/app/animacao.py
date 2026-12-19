"""Motor de animação suave (estilo Bongo Cat, mas guiado pela voz).

Em vez de trocar imagens "travadas", o mascote é desenhado a cada quadro
misturando as fotos com transparência e aplicando movimentos sutis:

* boca: abre proporcional ao volume, com transição suave (fade entre fotos)
* piscar: fecha e abre os olhos com curva de aceleração, às vezes duas vezes
* respiração: leve sobe/desce em repouso
* fala: pequeno "pulo" e balanço da cabeça acompanhando a voz
* grito/riso: olhos fechados + boca aberta quando a voz fica alta

As fotos nunca são deformadas além de ~1-2% de escala, então a aparência
do leão é preservada.

Combinação das camadas (F=fechada, A=aberta, P=piscando, G=gritando):
    olhos abertos  = mistura(F, A, boca)
    olhos fechados = mistura(P, G, boca)
    final          = mistura(olhos abertos, olhos fechados, olhos)
"""
from __future__ import annotations

import math
import random


def _suavizar(atual: float, alvo: float, dt_ms: float, tau_ms: float) -> float:
    if tau_ms <= 0:
        return alvo
    return alvo + (atual - alvo) * math.exp(-dt_ms / tau_ms)


def _ease(x: float) -> float:
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


class Animador:
    def __init__(self):
        self.t = 0.0           # tempo em ms
        self.boca = 0.0        # 0 fechada .. 1 aberta
        self.olhos = 0.0       # 0 abertos .. 1 fechados
        self.grito = 0.0
        self.energia = 0.0     # envelope da fala, para o "pulo"
        self.intensidade = 1.0  # 0..2 (controle na interface)
        self.piscar = True
        self._piscada_ini = -1e9
        self._proxima = 1500.0
        self._dupla = False

    # duração da piscada: fecha 70 ms, segura 40 ms, abre 120 ms
    _FECHA, _SEGURA, _ABRE = 70.0, 40.0, 120.0

    def _curva_piscada(self) -> float:
        d = self.t - self._piscada_ini
        if d < 0:
            return 0.0
        if d < self._FECHA:
            return _ease(d / self._FECHA)
        d -= self._FECHA
        if d < self._SEGURA:
            return 1.0
        d -= self._SEGURA
        if d < self._ABRE:
            return 1.0 - _ease(d / self._ABRE)
        return 0.0

    def atualizar(self, dt_ms: float, nivel_db: float, limiar_db: float, estado: str) -> dict:
        dt_ms = max(0.0, min(dt_ms, 100.0))
        self.t += dt_ms
        falando = estado != "silencio"

        # Boca: proporcional ao volume acima do limiar (abre rápido, fecha um pouco mais devagar)
        if falando:
            alvo = 0.45 + 0.55 * max(0.0, min(1.0, (nivel_db - limiar_db) / 20.0))
        else:
            alvo = 0.0
        self.boca = _suavizar(self.boca, alvo, dt_ms, 22 if alvo > self.boca else 55)
        self.energia = _suavizar(self.energia, alvo, dt_ms, 90)
        self.grito = _suavizar(self.grito, 1.0 if estado == "gritando" else 0.0, dt_ms, 70)

        # Piscadas automáticas em intervalos naturais (às vezes piscada dupla)
        if self.piscar and self.t >= self._proxima:
            self._piscada_ini = self.t
            if not self._dupla and random.random() < 0.2:
                self._dupla = True
                self._proxima = self.t + 320
            else:
                self._dupla = False
                self._proxima = self.t + random.uniform(2600, 6500)
        self.olhos = max(self._curva_piscada(), self.grito)

        # Movimentos do corpo
        i = self.intensidade
        s = self.t / 1000.0
        resp = math.sin(2 * math.pi * s / 3.8)
        fala_osc = math.sin(2 * math.pi * s * 2.1)
        escala_y = 1 + i * (0.010 * resp + 0.012 * self.energia)
        escala_x = 1 + i * (-0.004 * resp + 0.006 * self.energia)
        desloc_y = -i * (0.004 * (resp + 1) + 0.022 * self.energia * (0.75 + 0.25 * fala_osc))
        rotacao = i * (0.5 * math.sin(2 * math.pi * s / 7.0) + 1.6 * self.energia * math.sin(2 * math.pi * s * 0.9))

        return {
            "boca": self.boca, "olhos": self.olhos,
            "sx": escala_x, "sy": escala_y, "dy": desloc_y, "rot": rotacao,
        }


def pesos_camadas(p: dict, tem: set[str]) -> list[tuple[str, float]]:
    """Ordem e opacidade de cada foto a desenhar, por cima uma da outra."""
    boca = p["boca"]
    olhos = _ease(_ease(p["olhos"]))  # curva mais "seca" para encurtar o meio-termo fantasma
    camadas = [("fechada", 1.0)]
    if "aberta" in tem:
        camadas.append(("aberta", boca))
    if "piscando" in tem and olhos > 0.001:
        camadas.append(("piscando", olhos))
        g = "gritando" if "gritando" in tem else None
        if g:
            camadas.append((g, olhos * boca))
        elif "aberta" in tem:  # sem foto de olhos fechados+boca aberta: mantém a boca
            camadas.append(("aberta", olhos * boca * 0.6))
    elif "gritando" in tem and olhos > 0.001:
        camadas.append(("gritando", olhos * boca))
    return [(n, max(0.0, min(1.0, a))) for n, a in camadas if a > 0.003]
