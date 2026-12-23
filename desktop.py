import socket
import sys
import threading
import time
from contextlib import contextmanager
from urllib.request import build_opener, ProxyHandler

import uvicorn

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


def main():
    from app import app
    import webview

    if "--migrate" in sys.argv:
        from backend.legacy import migrate

        source = sys.argv[sys.argv.index("--migrate") + 1]
        result = migrate(source, app.state.store)
        (root_path() / "migration.log").write_text(
            "\n".join(map(str, result)), encoding="utf-8"
        )
    with local_server(app) as url:
        if "--smoke" in sys.argv:
            client = build_opener(ProxyHandler({}))
            for path in ("/", "/static/app.js", "/api/cases"):
                with client.open(url + path, timeout=10) as response:
                    if response.status != 200:
                        raise RuntimeError(path)
            return
        webview.settings["ALLOW_DOWNLOADS"] = True
        window = webview.create_window(
            "Link Graph 2.0",
            url,
            width=1440,
            height=900,
            min_size=(920, 620),
            background_color="#111420",
        )

        def closing():
            try:
                if window.evaluate_js("Boolean(window.pendingChanges)"):
                    return window.create_confirmation_dialog(
                        "Link Graph", window.evaluate_js("window.closeMessage")
                    )
            except Exception:
                return False
            return True

        window.events.closing += closing
        webview.start(
            gui="edgechromium" if sys.platform == "win32" else None,
            private_mode=False,
            storage_path=str(root_path() / "webview"),
        )


if __name__ == "__main__":
    try:
        main()
    except Exception:
        import traceback

        root_path().mkdir(parents=True, exist_ok=True)
        log = root_path() / "startup.log"
        log.write_text(traceback.format_exc(), encoding="utf-8")
        if sys.platform == "win32" and "--smoke" not in sys.argv:
            import ctypes

            ctypes.windll.user32.MessageBoxW(
                None, f"Link Graph could not start. See {log}", "Link Graph", 16
            )
        raise
