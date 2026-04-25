#!/usr/bin/env python3
# Owner: Navatej Reddy Muddam
"""AutoLens web-demo launcher.

Run `python demo.py` and your browser opens to the app. The pieces:
    autolens/app.py        HTTP routes
    autolens/samples.py    sample plates for the Examples tab
    autolens/deps.py       first-run pip installer
    webapp/                static SPA (HTML, CSS, JS, shader)
    backend/providers/     OCR + vehicle-lookup chain (shared with mobile)
"""
import os
import webbrowser
from threading import Thread
from time import sleep

from autolens.deps import bootstrap

bootstrap()

import uvicorn  # noqa: E402  (install may have just happened)

from autolens.app import app  # noqa: E402


def open_browser_soon(url: str, delay: float = 1.5) -> None:
    def later():
        sleep(delay)
        try:
            webbrowser.open(url)
        except Exception:
            pass

    Thread(target=later, daemon=True).start()


if __name__ == "__main__":
    host = os.environ.get("HOST", "127.0.0.1")
    port = int(os.environ.get("PORT", 7860))
    url = f"http://{host}:{port}"
    print(f"\nAutoLens running at {url}\n")
    open_browser_soon(url)
    uvicorn.run(app, host=host, port=port, log_level="info")
