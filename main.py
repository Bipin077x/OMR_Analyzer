import os
import sys
import webbrowser
import threading
import time
import socket
import uvicorn

def get_local_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('8.8.8.8', 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"

def is_port_available(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        return s.connect_ex(('127.0.0.1', port)) != 0

def find_available_port(start_port: int = 8000) -> int:
    port = start_port
    while port < start_port + 50:
        if is_port_available(port):
            return port
        port += 1
    return start_port

def open_browser(url: str, local_ip: str, port: int):
    time.sleep(1.2)
    print(f"\n=======================================================")
    print(f"  OMR QuickGrader - Academic Precision CV 2.0 Engine")
    print(f"  Desktop URL:        {url}")
    print(f"  Mobile Network URL: http://{local_ip}:{port}")
    print(f"=======================================================\n")
    try:
        webbrowser.open(url)
    except Exception as e:
        print(f"Could not open browser automatically: {e}")

if __name__ == "__main__":
    port = find_available_port(8000)
    local_ip = get_local_ip()
    local_url = f"http://127.0.0.1:{port}"

    threading.Thread(target=open_browser, args=(local_url, local_ip, port), daemon=True).start()

    uvicorn.run(
        "backend.server:app",
        host="0.0.0.0",
        port=port,
        reload=False,
        log_level="info"
    )
