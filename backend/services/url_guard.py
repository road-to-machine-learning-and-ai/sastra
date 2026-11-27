"""Outbound URL guard against server-side request forgery (SSRF).

The web_fetch tool and URL ingestion fetch URLs chosen by users (or by the
model on a user's behalf). Without a guard, those requests could reach
localhost, the Docker network (postgres, the admin API) or cloud metadata
endpoints such as 169.254.169.254. Every hop — including each redirect — must
resolve only to public internet addresses.
"""
from __future__ import annotations

import ipaddress
import socket
from urllib.parse import urlsplit

import httpx


class BlockedURLError(ValueError):
    """Raised when a URL points somewhere the server must not fetch."""


def _is_public(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if ip.version == 6 and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    return ip.is_global and not ip.is_multicast


def assert_public_url(url: str) -> None:
    """Raise BlockedURLError unless `url` is http(s) and resolves only to public IPs."""
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https"):
        raise BlockedURLError("Only http(s) URLs can be fetched.")
    host = parts.hostname
    if not host:
        raise BlockedURLError("URL has no host.")
    try:
        port = parts.port or (443 if parts.scheme == "https" else 80)
    except ValueError as e:
        raise BlockedURLError("URL has an invalid port.") from e
    try:
        infos = socket.getaddrinfo(host, port, proto=socket.IPPROTO_TCP)
    except socket.gaierror as e:
        raise BlockedURLError(f"Could not resolve host {host!r}.") from e
    for info in infos:
        ip = ipaddress.ip_address(info[4][0].split("%", 1)[0])
        if not _is_public(ip):
            raise BlockedURLError(f"Refusing to fetch {host!r}: it resolves to a non-public address.")


def _check_request(request: httpx.Request) -> None:
    assert_public_url(str(request.url))


def safe_client(**kwargs) -> httpx.Client:
    """An httpx.Client that validates the initial URL and every redirect hop."""
    hooks = kwargs.pop("event_hooks", {}) or {}
    hooks = {**hooks, "request": [_check_request, *hooks.get("request", [])]}
    return httpx.Client(event_hooks=hooks, **kwargs)
