import faulthandler
import logging
import os
import shutil
import socket
import sys
import tempfile
import threading
import time
from contextlib import contextmanager
from urllib.request import ProxyHandler, build_opener

import uvicorn

from backend.locales import LANGUAGES, Language, messages
from database import root_path


@contextmanager
def local_server(app):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        url = f"http://127.0.0.1:{sock.getsockname()[1]}"
        server = uvicorn.Server(
            uvicorn.Config(
                app,
                log_config=None,
                access_log=False,
                loop="asyncio",
                http="h11",
                ws="none",
                timeout_graceful_shutdown=6,
            )
        )
        thread = threading.Thread(
            target=server.run, kwargs={"sockets": [sock]}, daemon=True
        )
        thread.start()
        try:
            for _ in range(300):
                if server.started:
                    break
                if not thread.is_alive():
                    raise RuntimeError("Server stopped")
                time.sleep(0.05)
            else:
                raise TimeoutError("Server startup")
            yield url
        finally:
            server.should_exit = True
            thread.join(10)


@contextmanager
def window_test_home():
    folder = tempfile.mkdtemp(prefix="linkgraph-webview-")
    previous = os.environ.get("LINK_GRAPH_HOME")
    try:
        os.environ["LINK_GRAPH_HOME"] = folder
        yield
    finally:
        if previous is None:
            os.environ.pop("LINK_GRAPH_HOME", None)
        else:
            os.environ["LINK_GRAPH_HOME"] = previous
        for delay in (0, 0.1, 0.25, 0.5, 1, 2):
            if delay:
                time.sleep(delay)
            try:
                shutil.rmtree(folder)
                break
            except OSError as error:
                if not os.path.exists(folder):
                    break
                if not isinstance(error, PermissionError) and getattr(
                    error, "winerror", None
                ) not in (2, 3, 5, 32, 145):
                    raise
        else:
            logging.getLogger(__name__).warning(
                "WebView2 test cache is still in use at %s", folder
            )


def main():
    import webview

    from app import app

    if "--migrate" in sys.argv:
        from backend.legacy import migrate

        source = sys.argv[sys.argv.index("--migrate") + 1]
        result = migrate(source, app.state.store)
        (root_path() / "migration.log").write_text(
            "\n".join(map(str, result)), encoding="utf-8"
        )
    testing = "--window-test" in sys.argv

    @app.post("/api/window", include_in_schema=False)
    def pending(dirty: bool, message: str, lang: Language = "uk"):
        t = messages(lang)
        window.localization.update(
            {
                "global.ok": "OK",
                "global.cancel": t["cancel"],
                "global.quit": t["close"],
                "global.save": t["save"],
                "global.open": t["openFile"],
            }
        )
        window.confirm_close = dirty and not testing
        window.localization["global.quitConfirmation"] = message[:240]
        return {"ok": True}

    checked = threading.Event()
    if testing:
        from fastapi.responses import HTMLResponse, Response

        from app import STATIC

        @app.get("/window-check", include_in_schema=False)
        def window_check():
            logging.info("Desktop requested application HTML")
            html = (STATIC / "index.html").read_text(encoding="utf-8")
            return HTMLResponse(
                html.replace("</head>", '<script src="/verify.js"></script></head>')
            )

        @app.get("/verify.js", include_in_schema=False)
        def verify_script():
            return Response(
                """
            const report = value => fetch('/check?result='+encodeURIComponent(value),{method:'POST'});
            window.addEventListener('error',event=>report(event.message || 'Resource failed'),true);
            window.addEventListener('unhandledrejection',event=>report(String(event.reason)));
            let clicked=false;
            const timer=setInterval(()=>{
              const button=document.querySelector('#dashboard [data-action=example]');
              if(button && !clicked){clicked=true;report('dashboard');button.click()}
              if(document.querySelectorAll('#items .entry').length===7 && document.querySelector('#cy canvas') && !window.pendingChanges){
                clearInterval(timer);report('graph')
              }
            },200)
            """,
                media_type="application/javascript",
            )

        @app.post("/check", include_in_schema=False)
        def check(result: str):
            logging.info("WebView reported %s", result[:180])
            if result == "graph" and app.state.store.listing()[0]["nodes"] == 7:
                checked.set()
            return {"ok": True}

    with local_server(app) as url:
        if "--smoke" in sys.argv:
            client = build_opener(ProxyHandler({}))
            import secrets

            from database import Store

            with tempfile.TemporaryDirectory() as folder:
                store = Store(folder)
                password = secrets.token_urlsafe(24)
                sample = store.create(
                    {"name": "Smoke", "nodes": [], "edges": []}, password=password
                )
                store.vault.forget(sample["id"])
                reopened = store.unlock(sample["id"], password)
                if reopened["document"]["name"] != "Smoke":
                    raise RuntimeError("Encrypted case failed to reopen")
                store.vault.forget(sample["id"])
            for path in (
                "/",
                "/static/app.js",
                *(f"/static/locales/{lang}.json" for lang in LANGUAGES),
                "/static/atlas/countries.json",
                "/static/atlas/cities.json",
                "/api/cases",
            ):
                with client.open(url + path, timeout=10) as response:
                    if response.status != 200:
                        raise RuntimeError(path)
            return
        webview.settings["ALLOW_DOWNLOADS"] = True
        window = webview.create_window(
            "Link Graph 0.4.1",
            url + "/window-check" if testing else url,
            width=1440,
            height=900,
            min_size=(920, 620),
            background_color="#111420",
        )

        def verify_window():
            logging.info("Waiting for graph")
            checked.wait(35)
            logging.info("Closing test window. Graph ready: %s", checked.is_set())
            window.destroy()

        webview.start(
            verify_window if testing else None,
            gui="edgechromium" if sys.platform == "win32" else None,
            private_mode=False,
            storage_path=str(root_path() / "webview"),
        )
        if testing and not checked.is_set():
            raise RuntimeError("The desktop window did not render the example graph")


if __name__ == "__main__":
    try:
        if "--window-test" in sys.argv:
            log_dir = root_path()
            log_dir.mkdir(exist_ok=True, parents=True)
            test_log = (log_dir / "window-test.log").open("w", encoding="utf-8")
            logging.basicConfig(stream=test_log, level=logging.INFO, force=True)
            logging.getLogger("pywebview").addHandler(logging.StreamHandler(test_log))
            faulthandler.dump_traceback_later(50, file=test_log)
            logging.info("Starting WebView2 test")
            with window_test_home():
                main()
            logging.info("Window closed successfully")
            faulthandler.cancel_dump_traceback_later()
        else:
            main()
    except Exception:
        import traceback

        if "--window-test" in sys.argv:
            logging.exception("Window check failed")
            sys.exit(1)
        root_path().mkdir(parents=True, exist_ok=True)
        log = root_path() / "startup.log"
        log.write_text(traceback.format_exc(), encoding="utf-8")
        if (
            sys.platform == "win32"
            and "--smoke" not in sys.argv
            and "--window-test" not in sys.argv
        ):
            import ctypes
            import locale

            code = locale.windows_locale.get(
                ctypes.windll.kernel32.GetUserDefaultUILanguage(), "en"
            ).split("_")[0]
            text = messages(code if code in LANGUAGES else "en")["startupError"]
            ctypes.windll.user32.MessageBoxW(None, f"{text}\n{log}", "Link Graph", 16)
        raise
