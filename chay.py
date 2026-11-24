"""Chạy cùng một địa chỉ cho giao diện và API."""
import socket
import threading
import webbrowser
from pathlib import Path
import uvicorn
from fastapi.staticfiles import StaticFiles
from backend.api import app

if __name__ == "__main__":
    app.mount("/", StaticFiles(directory=Path(__file__).parent / "dist", html=True))
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        url = f"http://127.0.0.1:{listener.getsockname()[1]}"
        print(url, flush=True)
        listener.listen()
        threading.Timer(1, webbrowser.open, args=(url,)).start()
        uvicorn.Server(uvicorn.Config(app)).run(sockets=[listener])
