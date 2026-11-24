"""The only way out for the preview browser: a tiny local proxy that can be switched off.

Blocking requests inside the browser is not enough (a page can send a "beacon" while it closes).
With cut() the proxy closes every connection and refuses new ones, so nothing can leave on any channel.
It also refuses private addresses, and connects to exactly the address it checked.
"""
import asyncio
import ipaddress
import socket
from urllib.parse import urlsplit

MAX_HEAD = 64 * 1024


async def public_address(host: str) -> str:
    """An IP address of the host, or '' when any of its addresses is private or it does not exist."""
    try:
        infos = await asyncio.get_running_loop().getaddrinfo(host, None, type=socket.SOCK_STREAM)
        found = [i[4][0].split("%")[0] for i in infos]
        return found[0] if found and all(ipaddress.ip_address(a).is_global for a in found) else ""
    except (OSError, UnicodeError, ValueError):
        return ""


class Gate:
    def __init__(self):
        self._server: asyncio.Server | None = None
        self._writers: set[asyncio.StreamWriter] = set()
        self.is_cut = False
        self.port = 0

    async def start(self) -> "Gate":
        self._server = await asyncio.start_server(self._handle, "127.0.0.1", 0, limit=MAX_HEAD)
        self.port = self._server.sockets[0].getsockname()[1]
        return self

    def cut(self) -> None:
        self.is_cut = True
        if self._server:
            self._server.close()
        for w in list(self._writers):
            w.transport.abort()

    async def _pipe(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        try:
            while not self.is_cut and (data := await reader.read(65536)):
                writer.write(data)
                await writer.drain()
        except (OSError, asyncio.CancelledError):
            pass
        finally:
            writer.close()

    async def _handle(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        self._writers.add(writer)
        upstream = None
        try:
            head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), 15)
            method, target, _ = head.split(b"\r\n", 1)[0].decode("latin-1").split(" ", 2)
            if method == "CONNECT":
                host, _, port = target.rpartition(":")
                first = b""
                ok = port == "443"
            else:  # plain http: reading only
                parts = urlsplit(target)
                host, port = parts.hostname or "", str(parts.port or 80)
                ok = method == "GET" and parts.scheme == "http"
                path = (parts.path or "/") + (f"?{parts.query}" if parts.query else "")
                lines = [x for x in head.split(b"\r\n")[1:] if x and not x.lower().startswith((b"proxy-", b"connection:"))]
                first = f"GET {path} HTTP/1.1\r\n".encode() + b"\r\n".join(lines) + b"\r\nConnection: close\r\n\r\n"
            address = await public_address(host.strip("[]")) if ok and not self.is_cut else ""
            if not address or self.is_cut:
                writer.write(b"HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
                await writer.drain()
                return
            up_reader, upstream = await asyncio.wait_for(asyncio.open_connection(address, int(port)), 20)
            self._writers.add(upstream)
            if method == "CONNECT":
                writer.write(b"HTTP/1.1 200 OK\r\n\r\n")
            else:
                upstream.write(first)
            await asyncio.gather(self._pipe(up_reader, writer), self._pipe(reader, upstream) if method == "CONNECT" else asyncio.sleep(0))
        except (OSError, ValueError, asyncio.TimeoutError, asyncio.IncompleteReadError, asyncio.LimitOverrunError):
            pass
        finally:
            for w in (writer, upstream):
                if w is not None:
                    self._writers.discard(w)
                    w.close()
