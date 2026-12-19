"""Mascote Leão: mascote que reage à voz, para lives (OBS / TikTok LIVE Studio)."""
from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path

from PySide6.QtCore import QPoint, QRectF, QSize, Qt, QThread, QTimer, Signal
from PySide6.QtGui import QColor, QGuiApplication, QIcon, QPainter, QPainterPath, QPen, QPixmap
from PySide6.QtWidgets import (
    QApplication, QCheckBox, QComboBox, QFileDialog, QFrame, QGridLayout, QHBoxLayout, QLabel,
    QLineEdit, QMenu, QMessageBox, QPushButton, QScrollArea, QSlider, QSpinBox, QVBoxLayout, QWidget,
)

from animacao import Animador, pesos_camadas
from audio import DetectorVoz, MonitorAudio, listar_microfones
from servidor_obs import ServidorOBS

RAIZ = Path(__file__).resolve().parent.parent
PASTA_CONFIG = Path(os.environ.get("APPDATA", Path.home() / ".config")) / "MascoteLeao"
ARQ_CONFIG = PASTA_CONFIG / "config.json"

EXPRESSOES = [
    ("fechada", "Boca fechada", "Estado padrão, em silêncio", True),
    ("aberta", "Boca aberta", "Enquanto você fala", True),
    ("piscando", "Piscando", "Piscadas automáticas no silêncio", False),
    ("gritando", "Gritando / rindo", "Quando a voz fica bem alta", False),
]

PADRAO = {
    "microfone": None,
    "sensibilidade": 60,
    "soltura_ms": 250,
    "grito_db": -12,
    "usar_grito": True,
    "piscar": True,
    "suave": True,
    "movimento": 100,
    "tamanho": 45,
    "sempre_no_topo": True,
    "fundo_verde": False,
    "espelhar": False,
    "porta_obs": 8765,
    "servidor_obs": False,
    "pos": None,
    "modo": "cena",
    "canto": "inferior_direito",
    "tamanho_cena": 25,
    "imagens": {k: str(RAIZ / "imagens" / "transparentes" / f"{k}.png") for k, *_ in EXPRESSOES},
    "imagens_cena": {k: str(RAIZ / "imagens" / "originais" / f"{k}.jpg") for k, *_ in EXPRESSOES},
}

ACENTO = "#E8A33D"
CSS = f"""
* {{ font-family: 'Segoe UI Variable Text','Segoe UI',sans-serif; font-size: 10pt; color: #E9E6E1; }}
QWidget#raiz {{ background: #121214; }}
QFrame#painel {{ background: #1A1A1D; border: 1px solid #26262A; border-radius: 10px; }}
QLabel#titulo {{ font-size: 9pt; font-weight: 600; color: #8E8A84; letter-spacing: 1px; }}
QLabel#marca {{ font-size: 15pt; font-weight: 700; }}
QLabel#sub {{ color: #8E8A84; font-size: 9pt; }}
QLabel#valor {{ color: {ACENTO}; font-weight: 600; }}
QComboBox, QLineEdit, QSpinBox {{ background: #222226; border: 1px solid #2E2E33; border-radius: 6px; padding: 6px 8px; }}
QComboBox:hover, QLineEdit:hover {{ border-color: #3A3A40; }}
QComboBox QAbstractItemView {{ background: #222226; selection-background-color: #34302A; border: 1px solid #2E2E33; }}
QPushButton {{ background: #26262A; border: 1px solid #323238; border-radius: 6px; padding: 7px 12px; }}
QPushButton:hover {{ background: #2E2E33; }}
QPushButton:checked {{ background: #34302A; border-color: {ACENTO}; color: {ACENTO}; }}
QPushButton#principal {{ background: {ACENTO}; color: #1A1408; border: none; font-weight: 700; font-size: 11pt; padding: 12px; }}
QPushButton#principal:hover {{ background: #F0B354; }}
QPushButton#principal[rodando="true"] {{ background: #2A2A2E; color: #E9E6E1; border: 1px solid #C9503F; }}
QSlider::groove:horizontal {{ height: 4px; background: #2E2E33; border-radius: 2px; }}
QSlider::sub-page:horizontal {{ background: {ACENTO}; border-radius: 2px; }}
QSlider::handle:horizontal {{ background: #E9E6E1; width: 14px; height: 14px; margin: -5px 0; border-radius: 7px; }}
QCheckBox::indicator {{ width: 16px; height: 16px; border-radius: 4px; border: 1px solid #3A3A40; background: #222226; }}
QCheckBox::indicator:checked {{ background: {ACENTO}; border-color: {ACENTO}; }}
QScrollArea {{ border: none; background: transparent; }}
QScrollBar:vertical {{ background: transparent; width: 8px; }}
QScrollBar::handle:vertical {{ background: #2E2E33; border-radius: 4px; min-height: 30px; }}
QScrollBar::add-line, QScrollBar::sub-line {{ height: 0; }}
"""


def carregar_config() -> dict:
    cfg = json.loads(json.dumps(PADRAO))
    try:
        dados = json.loads(ARQ_CONFIG.read_text(encoding="utf-8"))
        imgs = {**cfg["imagens"], **dados.get("imagens", {})}
        cena = {**cfg["imagens_cena"], **dados.get("imagens_cena", {})}
        cfg.update(dados)
        cfg["imagens"], cfg["imagens_cena"] = imgs, cena
    except Exception:  # noqa: BLE001
        pass
    return cfg


def salvar_config(cfg: dict):
    PASTA_CONFIG.mkdir(parents=True, exist_ok=True)
    ARQ_CONFIG.write_text(json.dumps(cfg, indent=2, ensure_ascii=False), encoding="utf-8")


# ---------------------------------------------------------------- Desenho animado
MARGEM_RECORTE = 0.07  # folga em volta do mascote recortado para o balanço/pulo não ser cortado
MARGEM = MARGEM_RECORTE  # no modo cena completa vira 0: o quadro ocupa a janela inteira


def desenhar_mascote(p: QPainter, area: QRectF, fotos: dict[str, QPixmap], params: dict | None):
    """Desenha as fotos misturadas com opacidade + transformação suave, ancorado na base."""
    if not fotos or "fechada" not in fotos:
        return
    ref = fotos["fechada"]
    dpr = ref.devicePixelRatio() or 1.0
    w, h = ref.width() / dpr, ref.height() / dpr
    m = globals()["MARGEM"]
    fit = min(area.width() / (w * (1 + 2 * m)), area.height() / (h * (1 + m)))
    w, h = w * fit, h * fit
    p.save()
    p.setRenderHint(QPainter.SmoothPixmapTransform)
    p.setRenderHint(QPainter.Antialiasing)
    # base centralizada no fundo da área
    p.translate(area.center().x(), area.bottom())
    if params:
        p.translate(0, params["dy"] * h)
        p.rotate(params["rot"])
        p.scale(params["sx"], params["sy"])
        camadas = pesos_camadas(params, set(fotos))
    else:
        camadas = [("fechada", 1.0)]
    alvo = QRectF(-w / 2, -h, w, h)
    for nome, alfa in camadas:
        p.setOpacity(alfa)
        p.drawPixmap(alvo, fotos[nome], QRectF(fotos[nome].rect()))
    p.restore()


# ---------------------------------------------------------------- Janela do mascote
class JanelaMascote(QWidget):
    """Janela comum do Windows (com barra de título), só com o leão dentro.

    Não fica por cima de nada: é para ser capturada no TikTok LIVE Studio / OBS
    como "Captura de janela". Ao redimensionar, mantém o formato da imagem.
    """

    alternar_menu = Signal()
    sair = Signal()
    redimensionada = Signal(QSize)

    def __init__(self):
        super().__init__(None, Qt.Window)
        self.setWindowTitle("Mascote Leão")
        self.setAttribute(Qt.WA_OpaquePaintEvent)
        self.fotos: dict[str, QPixmap] = {}
        self.params: dict | None = None
        self.proporcao = 16 / 9
        self.fundo_verde = False
        self._ajustando = False
        self._aviso = QTimer(self, singleShot=True, interval=150)
        self._aviso.timeout.connect(lambda: self.redimensionada.emit(self.size()))

    def definir_topo(self, topo: bool):
        pass  # janela normal: nunca fica por cima das outras

    def definir_proporcao(self, largura: int, altura: int):
        self.proporcao = largura / altura
        self._corrigir()

    def definir_fotos(self, fotos: dict[str, QPixmap]):
        self.fotos = fotos
        self.update()

    def _corrigir(self):
        """Mantém exatamente o formato da imagem (sem faixas pretas)."""
        if self._ajustando:
            return
        alvo_h = round(self.width() / self.proporcao)
        if abs(alvo_h - self.height()) > 1:
            self._ajustando = True
            self.resize(self.width(), alvo_h)
            self._ajustando = False

    def resizeEvent(self, e):
        QTimer.singleShot(0, self._corrigir)
        self._aviso.start()
        super().resizeEvent(e)

    def quadro(self, params: dict):
        chave = (round(params["boca"], 3), round(params["olhos"], 3))
        if chave != getattr(self, "_chave", None):
            self._chave = chave
            self.params = params
            self.update()

    def mouseDoubleClickEvent(self, e):
        self.alternar_menu.emit()

    def keyPressEvent(self, e):
        if e.key() in (Qt.Key_M, Qt.Key_Escape, Qt.Key_F1):
            self.alternar_menu.emit()

    def paintEvent(self, _):
        p = QPainter(self)
        p.fillRect(self.rect(), QColor(0, 0, 0))
        desenhar_mascote(p, QRectF(self.rect()), self.fotos, self.params)

    def contextMenuEvent(self, e):
        m = QMenu(self)
        m.addAction("Abrir / fechar menu  (M ou duplo clique)", self.alternar_menu.emit)
        m.addSeparator()
        m.addAction("Fechar programa", self.sair.emit)
        m.exec(e.globalPos())

    def closeEvent(self, e):
        e.ignore()
        self.sair.emit()


# ---------------------------------------------------------------- Widgets visuais
class Medidor(QWidget):
    """Barra de nível do microfone com marcas de limiar."""

    def __init__(self):
        super().__init__()
        self.setFixedHeight(34)
        self.nivel = -100.0
        self.limiar = -40.0
        self.grito = -12.0
        self.usar_grito = True
        self.ativo = False

    @staticmethod
    def _x(db, w):
        return max(0.0, min(1.0, (db + 80) / 80)) * w

    def paintEvent(self, _):
        p = QPainter(self)
        p.setRenderHint(QPainter.Antialiasing)
        w, h = self.width(), 14
        y = 4
        fundo = QPainterPath()
        fundo.addRoundedRect(QRectF(0, y, w, h), 7, 7)
        p.fillPath(fundo, QColor("#222226"))
        nx = self._x(self.nivel, w)
        if nx > 1:
            barra = QPainterPath()
            barra.addRoundedRect(QRectF(0, y, nx, h), 7, 7)
            cor = QColor("#C9503F") if self.usar_grito and self.nivel >= self.grito else (
                QColor(ACENTO) if self.ativo else QColor("#4A4A52"))
            p.fillPath(barra, cor)
        for db, cor in ((self.limiar, "#E9E6E1"),) + (((self.grito, "#C9503F"),) if self.usar_grito else ()):
            x = self._x(db, w)
            p.setPen(QPen(QColor(cor), 2))
            p.drawLine(int(x), y - 3, int(x), y + h + 3)
        p.setPen(QColor("#6B6862"))
        f = p.font()
        f.setPointSize(8)
        p.setFont(f)
        for db in (-80, -60, -40, -20, 0):
            x = self._x(db, w)
            x = min(max(x, 14), w - 14)
            p.drawText(QRectF(x - 20, y + h + 2, 40, 14), Qt.AlignCenter, f"{db}")


class Previa(QWidget):
    """Pré-visualização animada em fundo xadrez (mostra que o fundo é transparente)."""

    def __init__(self):
        super().__init__()
        self.setMinimumSize(300, 320)
        self.originais: dict[str, QPixmap] = {}
        self.fotos: dict[str, QPixmap] = {}
        self.params: dict | None = None
        self.legenda = ""
        self.espelhar = False
        self._xadrez: QPixmap | None = None

    def definir_fotos(self, originais: dict[str, QPixmap], espelhar: bool):
        self.originais, self.espelhar = originais, espelhar
        self._reescalar()

    def resizeEvent(self, e):
        self._xadrez = None
        self._reescalar()
        super().resizeEvent(e)

    def _reescalar(self):
        """Fotos pré-redimensionadas para o tamanho da prévia (barato desenhar a 60 fps)."""
        self.fotos = {}
        ref = self.originais.get("fechada")
        if not ref:
            return
        area = self.rect().adjusted(16, 16, -16, -36)
        m = globals()["MARGEM"]
        alvo = ref.size().scaled(int(area.width() / (1 + 2 * m)), int(area.height() / (1 + m)),
                                 Qt.KeepAspectRatio)
        dpr = self.devicePixelRatioF() or 1.0
        for k, px in self.originais.items():
            img = px.toImage()
            if self.espelhar:
                img = img.mirrored(True, False)
            e = QPixmap.fromImage(img.scaled(alvo * dpr, Qt.KeepAspectRatio, Qt.SmoothTransformation))
            e.setDevicePixelRatio(dpr)
            self.fotos[k] = e

    def paintEvent(self, _):
        p = QPainter(self)
        r = self.rect()
        if self._xadrez is None or self._xadrez.size() != r.size():
            self._xadrez = QPixmap(r.size())
            q = QPainter(self._xadrez)
            tam = 12
            for yy in range(0, r.height(), tam):
                for xx in range(0, r.width(), tam):
                    q.fillRect(xx, yy, tam, tam, QColor("#1E1E22") if (xx // tam + yy // tam) % 2 else QColor("#18181B"))
            q.end()
        p.drawPixmap(0, 0, self._xadrez)
        if self.fotos:
            desenhar_mascote(p, QRectF(r.adjusted(16, 16, -16, -36)), self.fotos, self.params)
        else:
            p.setPen(QColor("#6B6862"))
            p.drawText(r, Qt.AlignCenter, "Selecione as imagens do mascote")
        p.setPen(QColor("#8E8A84"))
        p.drawText(r.adjusted(0, 0, 0, -10), Qt.AlignHCenter | Qt.AlignBottom, self.legenda)


def painel(titulo: str) -> tuple[QFrame, QVBoxLayout]:
    f = QFrame()
    f.setObjectName("painel")
    lay = QVBoxLayout(f)
    lay.setContentsMargins(16, 14, 16, 16)
    lay.setSpacing(10)
    t = QLabel(titulo.upper())
    t.setObjectName("titulo")
    lay.addWidget(t)
    return f, lay


class LinhaSlider(QWidget):
    mudou = Signal(int)

    def __init__(self, rotulo, minimo, maximo, valor, fmt):
        super().__init__()
        self.fmt = fmt
        g = QGridLayout(self)
        g.setContentsMargins(0, 0, 0, 0)
        g.setVerticalSpacing(4)
        g.addWidget(QLabel(rotulo), 0, 0)
        self.v = QLabel()
        self.v.setObjectName("valor")
        g.addWidget(self.v, 0, 1, Qt.AlignRight)
        self.s = QSlider(Qt.Horizontal)
        self.s.setRange(minimo, maximo)
        self.s.setValue(valor)
        g.addWidget(self.s, 1, 0, 1, 2)
        self.s.valueChanged.connect(self._mudou)
        self._mudou(valor)

    def _mudou(self, v):
        self.v.setText(self.fmt(v))
        self.mudou.emit(v)


# ---------------------------------------------------------------- Remoção de fundo (thread)
class TrabalhoFundo(QThread):
    progresso = Signal(str)
    pronto = Signal(dict, str)

    def __init__(self, caminhos, saida):
        super().__init__()
        self.caminhos, self.saida = caminhos, saida

    def run(self):
        try:
            from fundo import remover_fundo
            r = remover_fundo(self.caminhos, self.saida, self.progresso.emit)
            self.pronto.emit(r, "")
        except Exception as e:  # noqa: BLE001
            self.pronto.emit({}, str(e))


# ---------------------------------------------------------------- Janela principal
class Principal(QWidget):
    def __init__(self):
        super().__init__()
        self.setObjectName("raiz")
        self.setWindowTitle("Mascote Leão")
        self.cfg = carregar_config()
        self.audio = MonitorAudio()
        self.detector = DetectorVoz()
        self.obs = ServidorOBS()
        self.mascote = JanelaMascote()
        self.mascote.alternar_menu.connect(self.alternar_menu)
        self.mascote.sair.connect(self.sair)
        self.mascote.redimensionada.connect(lambda _: self._escalar())
        self._saindo = False
        self.originais: dict[str, QPixmap] = {}
        self.escaladas: dict[str, QPixmap] = {}
        self.rodando = False
        self.testando = False
        self.estado_atual = ""
        self.animador = Animador()

        self._montar()
        self._modo_mudou()
        self._aplicar_detector()

        self.timer = QTimer(self)
        self.timer.setTimerType(Qt.PreciseTimer)
        self.timer.timeout.connect(self._tick)
        self.timer.start(16)
        if self.cfg["servidor_obs"]:
            self.chk_obs.setChecked(True)
        # abre o leão já reagindo à voz; o menu é aberto/fechado à parte
        QTimer.singleShot(0, self._alternar)

    def alternar_menu(self):
        if self.isVisible():
            self.hide()
        else:
            self.show()
            self.raise_()
            self.activateWindow()

    def sair(self):
        self._saindo = True
        self.close()
        QApplication.quit()

    # ------------------------------------------------------------ montagem da UI
    def _montar(self):
        raiz = QHBoxLayout(self)
        raiz.setContentsMargins(18, 18, 18, 18)
        raiz.setSpacing(16)

        # Coluna esquerda: marca, prévia, botão principal
        esq = QVBoxLayout()
        esq.setSpacing(12)
        cab = QHBoxLayout()
        marca = QLabel("Mascote Leão")
        marca.setObjectName("marca")
        cab.addWidget(marca)
        cab.addStretch()
        self.lbl_status = QLabel("● Parado")
        self.lbl_status.setObjectName("sub")
        cab.addWidget(self.lbl_status)
        esq.addLayout(cab)

        fp, lp = painel("Pré-visualização")
        self.previa = Previa()
        lp.addWidget(self.previa, 1)
        esq.addWidget(fp, 1)

        self.btn_iniciar = QPushButton("Iniciar mascote")
        self.btn_iniciar.setObjectName("principal")
        self.btn_iniciar.setCursor(Qt.PointingHandCursor)
        self.btn_iniciar.clicked.connect(self._alternar)
        esq.addWidget(self.btn_iniciar)
        dica = QLabel("Feche este menu quando quiser: o leão continua na tela. Para abrir de novo, "
                      "dê dois cliques no leão, aperte M com ele selecionado ou clique com o botão direito.")
        dica.setObjectName("sub")
        dica.setWordWrap(True)
        esq.addWidget(dica)
        bsair = QPushButton("Fechar programa")
        bsair.clicked.connect(self.sair)
        esq.addWidget(bsair)

        wesq = QWidget()
        wesq.setLayout(esq)
        wesq.setMinimumWidth(360)
        raiz.addWidget(wesq, 5)

        # Coluna direita: configurações (rolável)
        conteudo = QWidget()
        dir_ = QVBoxLayout(conteudo)
        dir_.setContentsMargins(0, 0, 6, 0)
        dir_.setSpacing(12)

        # Microfone
        f, l = painel("Microfone")
        linha = QHBoxLayout()
        self.cmb_mic = QComboBox()
        self.cmb_mic.setMinimumWidth(200)
        linha.addWidget(self.cmb_mic, 1)
        b = QPushButton("↻")
        b.setToolTip("Atualizar lista")
        b.setFixedWidth(36)
        b.clicked.connect(self._listar_mics)
        linha.addWidget(b)
        self.btn_testar = QPushButton("Testar microfone")
        self.btn_testar.setCheckable(True)
        self.btn_testar.clicked.connect(self._testar)
        linha.addWidget(self.btn_testar)
        l.addLayout(linha)
        self.medidor = Medidor()
        l.addWidget(self.medidor)
        self.lbl_voz = QLabel("Fale algo para ver a barra reagir. A linha branca é o ponto em que o leão abre a boca.")
        self.lbl_voz.setObjectName("sub")
        self.lbl_voz.setWordWrap(True)
        l.addWidget(self.lbl_voz)
        dir_.addWidget(f)
        self._listar_mics()
        self.cmb_mic.currentIndexChanged.connect(self._mic_mudou)

        # Detecção
        f, l = painel("Detecção de voz")
        self.sl_sens = LinhaSlider("Sensibilidade", 0, 100, self.cfg["sensibilidade"],
                                   lambda v: f"{v}%  ({self._sens_db(v):.0f} dB)")
        self.sl_sens.mudou.connect(lambda v: self._set("sensibilidade", v))
        l.addWidget(self.sl_sens)
        self.sl_solt = LinhaSlider("Tempo para considerar que parou de falar", 60, 1200,
                                   self.cfg["soltura_ms"], lambda v: f"{v} ms")
        self.sl_solt.mudou.connect(lambda v: self._set("soltura_ms", v))
        l.addWidget(self.sl_solt)
        self.chk_grito = QCheckBox("Usar expressão de grito quando a voz ficar alta")
        self.chk_grito.setChecked(self.cfg["usar_grito"])
        self.chk_grito.toggled.connect(lambda v: self._set("usar_grito", v))
        l.addWidget(self.chk_grito)
        self.sl_grito = LinhaSlider("Volume para grito", -40, 0, self.cfg["grito_db"], lambda v: f"{v} dB")
        self.sl_grito.mudou.connect(lambda v: self._set("grito_db", v))
        l.addWidget(self.sl_grito)
        self.chk_piscar = QCheckBox("Piscar automaticamente")
        self.chk_piscar.setChecked(self.cfg["piscar"])
        self.chk_piscar.toggled.connect(lambda v: self._set("piscar", v))
        l.addWidget(self.chk_piscar)
        dir_.addWidget(f)



        # Expressões
        f, l = painel("Imagens do mascote")
        g = QGridLayout()
        g.setHorizontalSpacing(10)
        g.setVerticalSpacing(8)
        self.campos: dict[str, QLineEdit] = {}
        for i, (chave, nome, desc, obrig) in enumerate(EXPRESSOES):
            rot = QLabel(f"{nome}{'' if obrig else '  (opcional)'}")
            rot.setToolTip(desc)
            g.addWidget(rot, i, 0)
            campo = QLineEdit(self._imgs().get(chave) or "")
            campo.setPlaceholderText(desc)
            campo.setReadOnly(True)
            self.campos[chave] = campo
            g.addWidget(campo, i, 1)
            bs = QPushButton("Escolher")
            bs.clicked.connect(lambda _=False, c=chave: self._escolher(c))
            g.addWidget(bs, i, 2)
            if not obrig:
                bl = QPushButton("✕")
                bl.setFixedWidth(32)
                bl.setToolTip("Remover")
                bl.clicked.connect(lambda _=False, c=chave: self._definir_imagem(c, ""))
                g.addWidget(bl, i, 3)
        g.setColumnStretch(1, 1)
        l.addLayout(g)
        lf = QHBoxLayout()
        self.btn_fundo = QPushButton("Remover fundo das imagens")
        self.btn_fundo.setToolTip("Roda localmente. Usa o mesmo recorte em todas as expressões, sem alterar o leão.")
        self.btn_fundo.clicked.connect(self._remover_fundo)
        lf.addWidget(self.btn_fundo)
        self.lbl_fundo = QLabel("Use se suas imagens tiverem cenário atrás do leão.")
        self.lbl_fundo.setObjectName("sub")
        self.lbl_fundo.setWordWrap(True)
        lf.addWidget(self.lbl_fundo, 1)
        l.addLayout(lf)
        dir_.addWidget(f)

        # Aparência
        f, l = painel("Mascote na tela")
        gm = QGridLayout()
        rot_modo = QLabel("Formato")
        rot_modo.setVisible(False)
        gm.addWidget(rot_modo, 0, 0)
        self.cmb_modo = QComboBox()
        self.cmb_modo.addItem("Cena completa (com o fundo da cabana)", "cena")
        self.cmb_modo.addItem("Só o leão (fundo transparente)", "recorte")
        self.cmb_modo.setVisible(False)
        self.cmb_modo.setCurrentIndex(max(0, self.cmb_modo.findData(self.cfg["modo"])))
        gm.addWidget(self.cmb_modo, 0, 1)
        rot_pos = QLabel("Posição")
        rot_pos.setVisible(False)
        gm.addWidget(rot_pos, 1, 0)
        self.cmb_canto = QComboBox()
        for txt, d in (("Canto inferior direito", "inferior_direito"), ("Canto inferior esquerdo", "inferior_esquerdo"),
                       ("Canto superior direito", "superior_direito"), ("Canto superior esquerdo", "superior_esquerdo"),
                       ("Livre (arrastar com o mouse)", "livre")):
            self.cmb_canto.addItem(txt, d)
        self.cmb_canto.setCurrentIndex(max(0, self.cmb_canto.findData(self.cfg["canto"])))
        self.cmb_canto.setVisible(False)
        gm.addWidget(self.cmb_canto, 1, 1)
        gm.setColumnStretch(1, 1)
        l.addLayout(gm)
        self.sl_tam = LinhaSlider("Tamanho", 10, 120, self.cfg["tamanho_cena" if self.cfg["modo"] == "cena" else "tamanho"],
                                  lambda v: f"{v}%")
        self.sl_tam.mudou.connect(self._tam_mudou)
        l.addWidget(self.sl_tam)
        self.lbl_px = QLabel()
        self.lbl_px.setObjectName("sub")
        l.addWidget(self.lbl_px)
        for attr, texto, chave in (
            ("chk_topo", "Manter sempre no topo", "sempre_no_topo"),
            ("chk_espelhar", "Espelhar horizontalmente", "espelhar"),
            ("chk_verde", "Fundo verde (chroma key), só se o programa de live não aceitar transparência", "fundo_verde"),
        ):
            c = QCheckBox(texto)
            c.setChecked(self.cfg[chave])
            c.toggled.connect(lambda v, k=chave: self._aparencia(k, v))
            setattr(self, attr, c)
            l.addWidget(c)
            c.setVisible(chave == "espelhar")
        dir_.addWidget(f)

        # Transmissão
        f, l = painel("OBS / TikTok LIVE Studio")
        info = QLabel(
            "<b>Captura de janela</b>: adicione uma fonte de Captura de Janela e escolha "
            "<i>Mascote Leão (captura)</i>. No OBS use o método <i>Windows 10 (1903 e superior)</i> "
            "para manter a transparência.<br><br>"
            "<b>Fonte de navegador (OBS)</b>: transparência perfeita, sem janela na tela.")
        info.setObjectName("sub")
        info.setWordWrap(True)
        l.addWidget(info)
        lo = QHBoxLayout()
        self.chk_obs = QCheckBox("Ativar fonte de navegador")
        self.chk_obs.toggled.connect(self._alternar_obs)
        lo.addWidget(self.chk_obs)
        lo.addStretch()
        lo.addWidget(QLabel("Porta"))
        self.spn_porta = QSpinBox()
        self.spn_porta.setRange(1024, 65535)
        self.spn_porta.setValue(self.cfg["porta_obs"])
        self.spn_porta.valueChanged.connect(lambda v: self._set("porta_obs", v))
        lo.addWidget(self.spn_porta)
        l.addLayout(lo)
        lu = QHBoxLayout()
        self.txt_url = QLineEdit()
        self.txt_url.setReadOnly(True)
        lu.addWidget(self.txt_url, 1)
        bc = QPushButton("Copiar")
        bc.clicked.connect(lambda: QGuiApplication.clipboard().setText(self.txt_url.text()))
        lu.addWidget(bc)
        l.addLayout(lu)
        self._atualizar_url()
        dir_.addWidget(f)
        dir_.addStretch()
        self.cmb_modo.currentIndexChanged.connect(self._modo_mudou)
        self.cmb_canto.currentIndexChanged.connect(self._canto_mudou)

        sc = QScrollArea()
        sc.setWidgetResizable(True)
        sc.setWidget(conteudo)
        conteudo.setObjectName("raiz")
        raiz.addWidget(sc, 6)

    # ------------------------------------------------------------ helpers
    @staticmethod
    def _sens_db(v):
        return -10 - v * 0.6  # 0% -> -10 dB (pouco sensível), 100% -> -70 dB

    def _set(self, chave, valor):
        self.cfg[chave] = valor
        self._aplicar_detector()
        salvar_config(self.cfg)

    def _aplicar_detector(self):
        d = self.detector
        d.limiar_db = self._sens_db(self.cfg["sensibilidade"])
        d.soltura_ms = self.cfg["soltura_ms"]
        d.usar_grito = self.cfg["usar_grito"] and "gritando" in self.originais
        d.limiar_grito_db = self.cfg["grito_db"]
        self.medidor.limiar, self.medidor.grito, self.medidor.usar_grito = d.limiar_db, d.limiar_grito_db, d.usar_grito
        if hasattr(self, "sl_grito"):
            self.sl_grito.setEnabled(d.usar_grito)

    def _listar_mics(self):
        atual = self.cfg.get("microfone")
        self.cmb_mic.blockSignals(True)
        self.cmb_mic.clear()
        self.cmb_mic.addItem("Microfone padrão do Windows", None)
        try:
            for idx, nome in listar_microfones():
                self.cmb_mic.addItem(nome, nome)
        except Exception as e:  # noqa: BLE001
            self.lbl_voz.setText(f"Não foi possível listar microfones: {e}")
        i = self.cmb_mic.findData(atual)
        self.cmb_mic.setCurrentIndex(max(i, 0))
        self.cmb_mic.blockSignals(False)

    def _indice_mic(self):
        nome = self.cmb_mic.currentData()
        if nome is None:
            return None
        for idx, n in listar_microfones():
            if n == nome:
                return idx
        return None

    def _mic_mudou(self):
        self._set("microfone", self.cmb_mic.currentData())
        if self.audio.ativo:
            self._abrir_audio()

    def _abrir_audio(self):
        self.audio.iniciar(self._indice_mic())
        if self.audio.erro:
            self.lbl_voz.setText(f"Erro ao abrir o microfone: {self.audio.erro}")
        return not self.audio.erro

    def _atualizar_audio(self):
        precisa = self.rodando or self.testando
        if precisa and not self.audio.ativo:
            self._abrir_audio()
        elif not precisa and self.audio.ativo:
            self.audio.parar()

    # ------------------------------------------------------------ imagens
    def _escolher(self, chave):
        arq, _ = QFileDialog.getOpenFileName(self, "Escolher imagem", str(RAIZ / "imagens"),
                                             "Imagens (*.png *.webp *.jpg *.jpeg *.gif *.bmp)")
        if arq:
            self._definir_imagem(chave, arq)

    def _definir_imagem(self, chave, caminho):
        self._imgs()[chave] = caminho
        self.campos[chave].setText(caminho)
        salvar_config(self.cfg)
        self._carregar_imagens()

    def _imgs(self) -> dict:
        return self.cfg["imagens_cena" if self.cfg["modo"] == "cena" else "imagens"]

    def _tam_chave(self):
        return "tamanho_cena" if self.cfg["modo"] == "cena" else "tamanho"

    def _modo_mudou(self):
        global MARGEM
        self.cfg["modo"] = self.cmb_modo.currentData()
        MARGEM = 0.0 if self.cfg["modo"] == "cena" else MARGEM_RECORTE
        salvar_config(self.cfg)
        for k, campo in self.campos.items():
            campo.setText(self._imgs().get(k) or "")
        self.sl_tam.s.blockSignals(True)
        self.sl_tam.s.setValue(self.cfg[self._tam_chave()])
        self.sl_tam.v.setText(f"{self.cfg[self._tam_chave()]}%")
        self.sl_tam.s.blockSignals(False)
        self.btn_fundo.setEnabled(self.cfg["modo"] != "cena")
        self.chk_verde.setEnabled(self.cfg["modo"] != "cena")
        self._carregar_imagens()

    def _posicionar(self):  # não usado: a janela é comum e o usuário a coloca onde quiser
        return
        """Encaixa a janela no canto escolhido da tela (sem folga, exatamente na borda)."""
        canto = self.cfg["canto"]
        if canto == "livre":
            if self.cfg.get("pos"):
                self.mascote.move(*self.cfg["pos"])
            return
        tela = QGuiApplication.primaryScreen().geometry()
        w, h = self.mascote.width(), self.mascote.height()
        x = tela.left() if "esquerdo" in canto else tela.right() + 1 - w
        y = tela.top() if "superior" in canto else tela.bottom() + 1 - h
        self.mascote.move(x, y)

    def _canto_mudou(self):
        self.cfg["canto"] = self.cmb_canto.currentData()
        salvar_config(self.cfg)

    def _carregar_imagens(self):
        self.originais = {}
        for chave, *_ in EXPRESSOES:
            c = self._imgs().get(chave)
            if c and Path(c).exists():
                px = QPixmap(c)
                if not px.isNull():
                    self.originais[chave] = px
        self._aplicar_detector()
        self._escalar()
        self.obs.definir_imagens({k: self._imgs()[k] for k in self.originais})
        self.estado_atual = ""

    def _escalar(self):
        """Redimensiona uma vez (não a cada quadro) para gastar o mínimo de CPU."""
        self.escaladas = {}
        dpr = self.mascote.devicePixelRatioF() or 1.0
        ref = self.originais.get("fechada")
        if ref:
            self.mascote.definir_proporcao(ref.width(), ref.height())
        jan = self.mascote.size()
        for k, px in self.originais.items():
            alvo = QSize(max(1, int(jan.width() * dpr)), max(1, int(jan.height() * dpr)))
            img = px.toImage()
            if self.cfg["espelhar"]:
                img = img.mirrored(True, False)
            e = QPixmap.fromImage(img.scaled(alvo, Qt.KeepAspectRatio, Qt.SmoothTransformation))
            e.setDevicePixelRatio(dpr)
            self.escaladas[k] = e
        self.lbl_px.setText(f"Janela: {jan.width()} × {jan.height()} px (pode redimensionar pela borda)")
        self.mascote.definir_fotos(self.escaladas)
        self.previa.definir_fotos(self.originais, self.cfg["espelhar"])

    def _tam_mudou(self, v):
        self.cfg[self._tam_chave()] = v
        salvar_config(self.cfg)
        ref = self.originais.get("fechada")
        if ref:
            self.mascote.resize(round(ref.width() * v / 100), round(ref.height() * v / 100))

    def _aparencia(self, chave, v):
        self.cfg[chave] = v
        salvar_config(self.cfg)
        if chave == "espelhar":
            self._escalar()
        elif chave == "sempre_no_topo":
            self.mascote.definir_topo(v)
        elif chave == "fundo_verde":
            self.mascote.fundo_verde = v
            self.mascote.update()

    def _remover_fundo(self):
        caminhos = {k: self._imgs()[k] for k in self.originais}
        if not caminhos:
            return
        try:
            import rembg  # noqa: F401
        except ImportError:
            QMessageBox.information(self, "Remover fundo", "Para usar esta função rode instalar.bat novamente "
                                    "(ele instala o removedor de fundo local).")
            return
        self.btn_fundo.setEnabled(False)
        self.lbl_fundo.setText("Preparando (na primeira vez baixa o modelo, ~170 MB)...")
        saida = PASTA_CONFIG / "imagens" / time.strftime("%Y%m%d-%H%M%S")
        self._trab = TrabalhoFundo(caminhos, str(saida))
        self._trab.progresso.connect(self.lbl_fundo.setText)
        self._trab.pronto.connect(self._fundo_pronto)
        self._trab.start()

    def _fundo_pronto(self, resultado, erro):
        self.btn_fundo.setEnabled(True)
        if erro:
            self.lbl_fundo.setText(f"Erro: {erro}")
            return
        for k, c in resultado.items():
            self._imgs()[k] = c
            self.campos[k].setText(c)
        salvar_config(self.cfg)
        self._carregar_imagens()
        self.lbl_fundo.setText("Pronto. Fundo removido de todas as expressões.")

    # ------------------------------------------------------------ início / parada
    def _testar(self, ligado):
        self.testando = ligado
        self.btn_testar.setText("Parar teste" if ligado else "Testar microfone")
        self._atualizar_audio()

    def _alternar(self):
        if not self.rodando:
            if not {"fechada", "aberta"} <= self.originais.keys():
                QMessageBox.warning(self, "Imagens", "Selecione pelo menos as imagens de boca fechada e boca aberta.")
                return
            self.rodando = True
            self._atualizar_audio()
            if not self.audio.ativo:
                self.rodando = False
                return
            self.mascote.definir_topo(self.cfg["sempre_no_topo"])
            self.mascote.fundo_verde = self.cfg["fundo_verde"]
            self._tick()
            if not self.mascote.isVisible():
                self._tam_mudou(self.cfg[self._tam_chave()])
                self.mascote.show()
        else:
            self.rodando = False
            self._atualizar_audio()
        self.btn_iniciar.setText("Pausar reação à voz" if self.rodando else "Retomar reação à voz")
        self.btn_iniciar.setProperty("rodando", self.rodando)
        self.btn_iniciar.style().unpolish(self.btn_iniciar)
        self.btn_iniciar.style().polish(self.btn_iniciar)

    def _salvar_pos(self, p: QPoint):
        self.cfg["pos"] = [p.x(), p.y()]
        self.cfg["canto"] = "livre"
        self.cmb_canto.blockSignals(True)
        self.cmb_canto.setCurrentIndex(self.cmb_canto.findData("livre"))
        self.cmb_canto.blockSignals(False)
        salvar_config(self.cfg)

    def _alternar_obs(self, v):
        self.cfg["servidor_obs"] = v
        salvar_config(self.cfg)
        if v:
            erro = self.obs.iniciar(self.cfg["porta_obs"])
            if erro:
                QMessageBox.warning(self, "Fonte de navegador", f"Não foi possível usar a porta: {erro}")
                self.chk_obs.setChecked(False)
                return
        else:
            self.obs.parar()
        self.spn_porta.setEnabled(not v)
        self._atualizar_url()

    def _atualizar_url(self):
        self.txt_url.setText(f"http://127.0.0.1:{self.cfg['porta_obs']}/")

    # ------------------------------------------------------------ loop (~60 fps)
    def _tick(self):
        agora = time.perf_counter() * 1000
        dt = agora - getattr(self, "_ultimo_tick", agora)
        self._ultimo_tick = agora
        ouvindo = self.audio.ativo
        nivel = self.audio.nivel_db() if ouvindo else -100.0
        estado_voz = self.detector.atualizar(nivel, agora)

        an = self.animador
        an.piscar = self.cfg["piscar"] and ("piscando" in self.originais or "gritando" in self.originais)
        an.intensidade = 0.0
        params = an.atualizar(dt, nivel, self.detector.limiar_db, estado_voz)
        if True:
            # troca direta: troca direta de foto, sem fades nem movimento
            params["boca"] = 1.0 if estado_voz != "silencio" else 0.0
            params["olhos"] = 1.0 if (estado_voz == "gritando" or params["olhos"] > 0.5) else 0.0

        self.medidor.nivel = nivel
        self.medidor.ativo = estado_voz != "silencio"
        self.medidor.update()

        self.mascote.quadro(params)
        self.previa.params = params
        self.obs.publicar({**params, "cena": 1.0 if self.cfg["modo"] == "cena" else 0.0})

        nomes = {"silencio": "Em silêncio", "falando": "Falando", "gritando": "Gritando"}
        self.previa.legenda = nomes[estado_voz] if (self.rodando or self.testando) else "Pré-visualização"
        if self.isVisible() and not self.isMinimized():
            self.previa.update()
        txt = "● Ao vivo" if self.rodando else ("● Testando" if self.testando else "● Parado")
        cor = "#6CC07A" if self.rodando else (ACENTO if self.testando else "#8E8A84")
        if self.lbl_status.text() != txt:
            self.lbl_status.setText(txt)
            self.lbl_status.setStyleSheet(f"color:{cor}")

    def closeEvent(self, e):
        if not self._saindo:  # fechar o menu só esconde; o leão continua
            e.ignore()
            self.hide()
            return
        self.audio.parar()
        self.obs.parar()
        self.mascote.close()
        super().closeEvent(e)


def main():
    QApplication.setHighDpiScaleFactorRoundingPolicy(Qt.HighDpiScaleFactorRoundingPolicy.PassThrough)
    app = QApplication(sys.argv)
    app.setStyle("Fusion")
    app.setStyleSheet(CSS)
    icone = RAIZ / "imagens" / "transparentes" / "fechada.png"
    if icone.exists():
        app.setWindowIcon(QIcon(str(icone)))
    app.setQuitOnLastWindowClosed(False)
    w = Principal()
    w.resize(1100, 760)
    w.show()
    sys.exit(app.exec())


if __name__ == "__main__":
    main()
