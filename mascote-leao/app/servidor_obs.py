"""Fonte de Navegador para o OBS: http://127.0.0.1:PORTA/

Opcional. É o jeito mais confiável de ter transparência real no OBS
(a página tem fundo transparente e recebe o estado via Server-Sent Events).
Só escuta em 127.0.0.1, nada sai do computador.
"""
from __future__ import annotations

import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PAGINA = """<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;background:transparent;overflow:hidden;height:100%}
#m{position:absolute;left:7%;right:7%;bottom:0;top:6%;transform-origin:50% 100%;will-change:transform}
img{position:absolute;left:0;bottom:0;width:100%;height:100%;object-fit:contain;object-position:50% 100%;opacity:0}
</style></head><body><div id="m"></div><script>
const m=document.getElementById('m');let imgs={},ordem=[];
function carregar(lista){m.innerHTML='';imgs={};ordem=lista;
 for(const n of lista){const i=new Image();i.src='/img/'+n+'?t='+Date.now();m.appendChild(i);imgs[n]=i}}
function quadro(q){
 const e=x=>x*x*(3-2*x),tem=new Set(ordem),b=q.boca,o=e(e(q.olhos)),op={};
 op.fechada=1;op.aberta=tem.has('aberta')?b:0;
 if(tem.has('piscando')){op.piscando=o;op.gritando=tem.has('gritando')?o*b:0;}
 else op.gritando=o*b;
 // a ordem dos <img> segue a ordem de desenho: fechada, aberta, piscando, gritando
 for(const n in imgs)imgs[n].style.opacity=op[n]||0;
 m.style.inset=q.cena?'0':'6% 7% 0 7%';
 m.style.transform=`translateY(${q.dy*100}%) rotate(${q.rot}deg) scale(${q.sx},${q.sy})`;}
const es=new EventSource('/eventos');
es.addEventListener('imagens',e=>carregar(JSON.parse(e.data)));
es.addEventListener('q',e=>quadro(JSON.parse(e.data)));
</script></body></html>"""


class ServidorOBS:
    def __init__(self):
        self.imagens: dict[str, str] = {}
        self.estado = ""
        self._versao = 0
        self._cond = threading.Condition()
        self._srv: ThreadingHTTPServer | None = None

    def publicar(self, params: dict):
        if self._srv is None:
            return
        import json
        estado = json.dumps({k: round(v, 4) for k, v in params.items()})
        if estado != self.estado:
            with self._cond:
                self.estado = estado
                self._cond.notify_all()

    def definir_imagens(self, imagens: dict[str, str]):
        with self._cond:
            ordem = ["fechada", "aberta", "piscando", "gritando"]
            self.imagens = {k: imagens[k] for k in ordem if imagens.get(k)}
            self._versao += 1
            self._cond.notify_all()

    def iniciar(self, porta: int) -> str | None:
        self.parar()
        dono = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_GET(self):
                if self.path == "/":
                    corpo = PAGINA.encode()
                    self.send_response(200)
                    self.send_header("Content-Type", "text/html; charset=utf-8")
                    self.end_headers()
                    self.wfile.write(corpo)
                elif self.path.startswith("/img/"):
                    nome = self.path[5:].split("?")[0]
                    caminho = dono.imagens.get(nome)
                    if not caminho or not Path(caminho).exists():
                        self.send_error(404)
                        return
                    dados = Path(caminho).read_bytes()
                    self.send_response(200)
                    self.send_header("Content-Type", "image/png" if caminho.lower().endswith(".png") else "image/jpeg")
                    self.send_header("Cache-Control", "no-store")
                    self.send_header("Content-Length", str(len(dados)))
                    self.end_headers()
                    try:
                        self.wfile.write(dados)
                    except OSError:
                        pass
                elif self.path == "/eventos":
                    self.send_response(200)
                    self.send_header("Content-Type", "text/event-stream")
                    self.send_header("Cache-Control", "no-cache")
                    self.end_headers()
                    import json
                    versao, estado = -1, None
                    try:
                        while dono._srv is not None:
                            with dono._cond:
                                dono._cond.wait_for(lambda: dono._versao != versao or dono.estado != estado or dono._srv is None, timeout=15)
                                nv, ne, lista = dono._versao, dono.estado, list(dono.imagens)
                            msg = ""
                            if nv != versao:
                                msg += f"event: imagens\ndata: {json.dumps(lista)}\n\n"
                                estado = None
                            if ne != estado or nv != versao:
                                msg += f"event: q\ndata: {ne}\n\n"
                            msg = msg or ": ping\n\n"
                            versao, estado = nv, ne
                            self.wfile.write(msg.encode())
                            self.wfile.flush()
                    except (BrokenPipeError, ConnectionResetError, OSError):
                        pass
                else:
                    self.send_error(404)

        try:
            self._srv = ThreadingHTTPServer(("127.0.0.1", porta), H)
            self._srv.daemon_threads = True
        except OSError as e:
            self._srv = None
            return str(e)
        threading.Thread(target=self._srv.serve_forever, daemon=True).start()
        return None

    def parar(self):
        srv, self._srv = self._srv, None
        if srv:
            with self._cond:
                self._cond.notify_all()
            srv.shutdown()
            srv.server_close()
            time.sleep(0.05)
