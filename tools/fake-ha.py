#!/usr/bin/env python3
"""A stand-in for Home Assistant's Assist pipeline, to test Penguin Frog without a hub.

It speaks just enough of the WebSocket API for one voice command: auth, assist_pipeline/run,
the binary audio frames, and the pipeline events. The "spoken answer" is your own recording
played back, so one command checks the side button, the microphone and the speaker.

    python3 tools/fake-ha.py                  # listens on localhost:8123
    adb reverse tcp:8123 tcp:8123             # the R1 reaches it as localhost
    HA_URL=http://localhost:8123 HA_TOKEN=test ./ha-setup.sh

Standard library only. Not a test of Home Assistant itself.
"""
import base64, hashlib, io, json, socket, struct, sys, threading, wave

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
RATE = 16000
HANDLER = 1
last_wav = b""


def read_exact(conn, n):
    data = b""
    while len(data) < n:
        chunk = conn.recv(n - len(data))
        if not chunk:
            raise ConnectionError("closed")
        data += chunk
    return data


def read_frame(conn):
    """One WebSocket frame from the client -> (opcode, payload). Fragmented messages are not handled."""
    b0, b1 = read_exact(conn, 2)
    n = b1 & 0x7F
    if n == 126:
        n = struct.unpack(">H", read_exact(conn, 2))[0]
    elif n == 127:
        n = struct.unpack(">Q", read_exact(conn, 8))[0]
    mask = read_exact(conn, 4) if b1 & 0x80 else b"\0\0\0\0"
    payload = bytes(c ^ mask[i % 4] for i, c in enumerate(read_exact(conn, n)))
    return b0 & 0x0F, payload


def send_json(conn, obj):
    data = json.dumps(obj).encode()
    head = bytes([0x81, len(data)]) if len(data) < 126 else bytes([0x81, 126]) + struct.pack(">H", len(data))
    conn.sendall(head + data)


def event(conn, kind, data=None):
    send_json(conn, {"id": 1, "type": "event", "event": {"type": kind, "data": data or {}}})


def websocket(conn, key):
    global last_wav
    accept = base64.b64encode(hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest()).decode()
    conn.sendall(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                  f"Sec-WebSocket-Accept: {accept}\r\n\r\n").encode())
    send_json(conn, {"type": "auth_required", "ha_version": "fake"})
    pcm = b""
    while True:
        op, payload = read_frame(conn)
        if op == 8:
            conn.sendall(bytes([0x88, 0]))          # answer the close, as a real server does
            return
        if op == 1:
            msg = json.loads(payload)
            if msg.get("type") == "auth":
                send_json(conn, {"type": "auth_ok", "ha_version": "fake"})
            elif msg.get("type") == "assist_pipeline/run":
                print("run:", {k: v for k, v in msg.items() if k != "type"})
                send_json(conn, {"id": msg["id"], "type": "result", "success": True, "result": None})
                event(conn, "run-start", {"runner_data": {"stt_binary_handler_id": HANDLER}})
                event(conn, "stt-start")
        elif op == 2 and payload[:1] == bytes([HANDLER]):
            if len(payload) > 1:
                pcm += payload[1:]
                continue
            samples = struct.unpack(f"<{len(pcm) // 2}h", pcm[: len(pcm) // 2 * 2])
            secs = len(samples) / RATE
            peak = max((abs(s) for s in samples), default=0)
            print(f"heard {secs:.1f} s of audio, peak {peak} of 32767" + ("  <- silent microphone?" if peak < 300 else ""))
            buf = io.BytesIO()
            with wave.open(buf, "wb") as w:
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(pcm)
            last_wav = buf.getvalue()
            event(conn, "stt-end", {"stt_output": {"text": f"{secs:.1f} seconds of you talking"}})
            event(conn, "intent-end", {"intent_output": {"conversation_id": "fake-conversation", "response": {
                "speech": {"plain": {"speech": "Ribbit. No house here, so this is your own voice coming back."}}}}})
            event(conn, "tts-end", {"tts_output": {"url": "/tts.wav"}})
            event(conn, "run-end")
            pcm = b""


def serve(conn):
    try:
        head = b""
        while b"\r\n\r\n" not in head:
            head += conn.recv(4096) or (_ for _ in ()).throw(ConnectionError("closed"))
        lines = head.decode(errors="replace").split("\r\n")
        headers = {k.lower(): v for k, v in (l.split(": ", 1) for l in lines[1:] if ": " in l)}
        if "sec-websocket-key" in headers:
            websocket(conn, headers["sec-websocket-key"])
        elif lines[0].split(" ")[1].startswith("/tts.wav"):
            conn.sendall(f"HTTP/1.1 200 OK\r\nContent-Type: audio/wav\r\nContent-Length: {len(last_wav)}\r\nConnection: close\r\n\r\n".encode() + last_wav)
        else:
            conn.sendall(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
    except (ConnectionError, OSError):
        pass
    finally:
        conn.close()


def listen(family, host):
    server = socket.socket(family)
    server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    server.bind((host, PORT))
    server.listen()
    while True:
        threading.Thread(target=serve, args=(server.accept()[0],), daemon=True).start()


# both loopback addresses: adb reverse connects to "localhost", which macOS may resolve to ::1
threading.Thread(target=listen, args=(socket.AF_INET6, "::1"), daemon=True).start()
print(f"fake Home Assistant on localhost:{PORT}", flush=True)
listen(socket.AF_INET, "127.0.0.1")
