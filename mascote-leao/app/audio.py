"""Captura do microfone e detecção de voz por energia (100% local)."""
from __future__ import annotations

import math
import threading

import numpy as np
import sounddevice as sd


def listar_microfones() -> list[tuple[int, str]]:
    """Lista dispositivos de entrada, preferindo a API WASAPI no Windows (menor latência)."""
    apis = sd.query_hostapis()
    preferida = next((i for i, a in enumerate(apis) if "WASAPI" in a["name"]), None)
    itens = []
    for i, d in enumerate(sd.query_devices()):
        if d["max_input_channels"] <= 0:
            continue
        if preferida is not None and d["hostapi"] != preferida:
            continue
        itens.append((i, d["name"]))
    if not itens:  # fallback: qualquer API
        itens = [(i, d["name"]) for i, d in enumerate(sd.query_devices()) if d["max_input_channels"] > 0]
    return itens


class MonitorAudio:
    """Abre o microfone e mantém o nível atual em dBFS (thread do áudio -> leitura pela UI)."""

    def __init__(self):
        self._stream: sd.InputStream | None = None
        self._lock = threading.Lock()
        self._nivel_db = -100.0
        self.erro: str | None = None

    @property
    def ativo(self) -> bool:
        return self._stream is not None

    def nivel_db(self) -> float:
        with self._lock:
            return self._nivel_db

    def _callback(self, dados, frames, tempo, status):
        rms = float(np.sqrt(np.mean(np.square(dados[:, 0], dtype=np.float32))))
        db = 20 * math.log10(rms) if rms > 1e-7 else -100.0
        with self._lock:
            # sobe instantâneo, desce suave: evita "picotar" entre sílabas
            self._nivel_db = db if db > self._nivel_db else self._nivel_db * 0.6 + db * 0.4

    def iniciar(self, dispositivo: int | None):
        self.parar()
        self.erro = None
        try:
            info = sd.query_devices(dispositivo, "input")
            taxa = int(info["default_samplerate"]) or 48000
            self._stream = sd.InputStream(
                device=dispositivo, channels=1, samplerate=taxa, dtype="float32",
                blocksize=int(taxa * 0.01), latency="low", callback=self._callback,
            )
            self._stream.start()
        except Exception as e:  # noqa: BLE001
            self._stream = None
            self.erro = str(e)

    def parar(self):
        if self._stream is not None:
            try:
                self._stream.stop()
                self._stream.close()
            finally:
                self._stream = None
        with self._lock:
            self._nivel_db = -100.0


class DetectorVoz:
    """Transforma o nível em estado: silencio / falando / gritando, com tempo de soltura."""

    def __init__(self):
        self.limiar_db = -40.0
        self.limiar_grito_db = -12.0
        self.soltura_ms = 250
        self.usar_grito = True
        self._ultimo_som = -1e9
        self.falando = False

    def atualizar(self, nivel_db: float, agora_ms: float) -> str:
        if nivel_db >= self.limiar_db:
            self._ultimo_som = agora_ms
            self.falando = True
        elif agora_ms - self._ultimo_som > self.soltura_ms:
            self.falando = False
        if not self.falando:
            return "silencio"
        if self.usar_grito and nivel_db >= self.limiar_grito_db:
            return "gritando"
        return "falando"
