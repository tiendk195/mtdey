"""Tiny RoPhim proxy for MTDEY (Python stdlib only).

RoPhim's API sends no CORS headers and its domain moves every so often
(rophimz.id -> rophimz.vc in Dec 2026). This service tries the candidate
domains from $DOMAINS in order, follows redirects server-side, and remembers
the host that worked, so a domain move needs no client-side change.

It only ever proxies to the configured candidate domains (plus hosts they
redirect to) — it is not an open proxy.
"""

import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

CANDIDATES = [
    d.strip()
    for d in os.environ.get("DOMAINS", "rophimz.vc,rophimz.id").split(",")
    if d.strip()
]
learned = None  # host that last served a 200 (directly or via redirect)


def ordered_candidates():
    seen = []
    for d in ([learned] if learned else []) + CANDIDATES:
        if d and d not in seen:
            seen.append(d)
    return seen


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        print(fmt % args, flush=True)

    def do_GET(self):
        self._handle(False)

    def do_HEAD(self):
        self._handle(True)

    def _handle(self, head_only):
        if self.path == "/healthz":
            self._send(200, b"ok", "text/plain", head_only)
            return
        if self.path.startswith("/clubc/"):
            ep_id = self.path[len("/clubc/"):].split("?")[0]
            if not ep_id.isdigit():
                self._send(400, b'{"error":"bad episode id"}', "application/json", head_only)
                return
            self._clubc(ep_id, head_only)
            return
        ua = self.headers.get("User-Agent", "Mozilla/5.0")
        last_err = "no candidates"
        for domain in ordered_candidates():
            url = "https://{}{}".format(domain, self.path)
            req = urllib.request.Request(
                url,
                headers={
                    "User-Agent": ua,
                    "Accept": "*/*",
                    "Accept-Language": self.headers.get("Accept-Language", ""),
                },
                method="GET",
            )
            try:
                with urllib.request.urlopen(req, timeout=12) as resp:
                    body = resp.read()
                    final_host = urllib.parse.urlparse(resp.geturl()).hostname
                    if final_host:
                        global learned
                        learned = final_host
                    ctype = resp.headers.get("Content-Type", "application/octet-stream")
                    self._send(resp.status, body, ctype, head_only)
                    return
            except urllib.error.HTTPError as e:
                last_err = "{} HTTP {}".format(domain, e.code)
                try:
                    e.read()
                except Exception:
                    pass
            except Exception as e:  # DNS, timeout, TLS, ...
                last_err = "{} {}: {}".format(domain, type(e).__name__, e)
        body = json.dumps({"error": "all RoPhim domains failed", "detail": last_err}).encode()
        self._send(502, body, "application/json", head_only)

    def _clubc(self, ep_id, head_only):
        """Resolve a RoPhim episode to its direct HLS URL.

        The clubc embed page ships the stream link XOR-obfuscated; decoding it
        here lets MTDEY play the stream in its own player instead of the embed
        iframe, which fails when embedded outside RoPhim's domain.
        """
        req = urllib.request.Request(
            "https://api.clubc.org/embed/{}".format(ep_id),
            headers={"User-Agent": self.headers.get("User-Agent", "Mozilla/5.0")},
        )
        try:
            with urllib.request.urlopen(req, timeout=12) as resp:
                html = resp.read()
            m = re.search(rb'"encrypted_url"\s*:\s*"([0-9a-fA-F]+)"', html)
            if not m:
                raise ValueError("encrypted_url not found")
            enc = bytes.fromhex(m.group(1).decode())
            key = b"mySecretKey2024"
            url = bytes(b ^ key[i % len(key)] for i, b in enumerate(enc)).decode("utf-8")
            if not url.startswith("http"):
                raise ValueError("decoded stream URL is invalid")
            body = json.dumps({"m3u8": url, "episode": ep_id}).encode()
            self._send(200, body, "application/json", head_only)
        except Exception as e:
            body = json.dumps({"error": "clubc resolve failed", "detail": str(e)}).encode()
            self._send(502, body, "application/json", head_only)

    def _send(self, status, body, ctype, head_only=False):
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if not head_only:
            self.wfile.write(body)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "10000"))
    print("RoPhim proxy listening on port {} (candidates: {})".format(port, CANDIDATES), flush=True)
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
