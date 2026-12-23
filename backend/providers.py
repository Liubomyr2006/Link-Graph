import asyncio
import hashlib
import ipaddress
import os
import re
import socket
from typing import Literal

import dns.asyncresolver
import dns.exception
import dns.resolver
import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from backend.models import Edge as GraphEdge
from backend.models import Graph
from backend.models import Node as GraphNode

router = APIRouter()


class SearchRequest(BaseModel):
    query: str = Field(min_length=2, max_length=300)


class ExpandRequest(BaseModel):
    node_id: str
    node_type: str


class LinkMetadataRequest(BaseModel):
    url: str


EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
DOMAIN_RE = re.compile(
    r"^(?=.{1,253}\.?$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}\.?$"
)
GITHUB_API = "https://api.github.com"


def make_node_id(prefix: str, value: str) -> str:
    digest = hashlib.sha1(value.lower().encode("utf-8")).hexdigest()[:12]
    return f"{prefix}:{digest}"


def classify(query: str) -> Literal["email", "domain", "username"]:
    value = query.strip()
    if EMAIL_RE.fullmatch(value):
        return "email"
    if DOMAIN_RE.fullmatch(value):
        return "domain"
    if re.fullmatch(r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})", value):
        return "username"
    raise HTTPException(status_code=400, detail="Введіть нікнейм, email або домен")


def build_graph(
    root_label: str, root_type: str, values: list[tuple[str, str, str]]
) -> Graph:
    root_id = make_node_id(root_type, root_label)
    nodes = [
        GraphNode(
            id=root_id, label=root_label, type=root_type, data={"query": root_label}
        )
    ]
    edges: list[GraphEdge] = []

    for kind, label, relation in values:
        child_id = make_node_id(kind, label)
        nodes.append(
            GraphNode(id=child_id, label=label, type=kind, data={"value": label})
        )
        edges.append(
            GraphEdge(
                id=f"{root_id}-{child_id}",
                source=root_id,
                target=child_id,
                label=relation,
            )
        )

    unique_nodes = {item.id: item for item in nodes}
    return Graph(
        nodes=list(unique_nodes.values()),
        edges=list({e.id: e for e in edges if e.source != e.target}.values()),
    )


def github_headers() -> dict[str, str]:
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "link-graph-local",
    }
    token = os.getenv("GITHUB_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


async def github_user(username: str) -> list[tuple[str, str, str]]:
    async with httpx.AsyncClient(timeout=12.0, follow_redirects=True) as client:
        response = await client.get(
            f"{GITHUB_API}/users/{username}", headers=github_headers()
        )

    if response.status_code == 404:
        raise HTTPException(status_code=404, detail="GitHub-користувача не знайдено")
    if response.status_code in (403, 429):
        raise HTTPException(status_code=429, detail="Перевищено ліміт GitHub API")
    response.raise_for_status()
    user = response.json()

    values: list[tuple[str, str, str]] = []
    if user.get("html_url"):
        values.append(("profile", user["html_url"], "GitHub profile"))
    if user.get("email"):
        values.append(("email", user["email"], "public email"))
    if user.get("blog"):
        website = user["blog"].strip()
        if not re.match(r"^https?://", website):
            website = f"https://{website}"
        domain = re.sub(r"^https?://", "", website).split("/")[0].lower()
        values.append(("domain", domain, "website"))
    if user.get("company"):
        values.append(("profile", user["company"], "company"))
    if user.get("name"):
        values.append(("profile", user["name"], "display name"))
    return values


async def github_repositories(username: str) -> list[tuple[str, str, str]]:
    async with httpx.AsyncClient(timeout=12.0, follow_redirects=True) as client:
        response = await client.get(
            f"{GITHUB_API}/users/{username}/repos",
            params={"per_page": 15, "sort": "updated"},
            headers=github_headers(),
        )
    if response.status_code in (403, 429):
        raise HTTPException(status_code=429, detail="Перевищено ліміт GitHub API")
    response.raise_for_status()
    repos = response.json()
    return [
        ("repository", repo["html_url"], "owns repository")
        for repo in repos
        if repo.get("html_url")
    ]


async def dns_records(domain: str) -> list[tuple[str, str, str]]:
    resolver = dns.asyncresolver.Resolver()
    resolver.timeout = 3
    resolver.lifetime = 5
    values: list[tuple[str, str, str]] = []
    for record_type in ("A", "AAAA", "CNAME", "MX", "NS", "TXT"):
        try:
            answers = await resolver.resolve(domain, record_type)
            for answer in answers:
                values.append(("dns", str(answer).strip('"'), record_type))
        except (
            dns.resolver.NXDOMAIN,
            dns.resolver.NoAnswer,
            dns.resolver.NoNameservers,
            dns.exception.Timeout,
        ):
            continue
    return values


@router.post("/api/search", response_model=Graph)
async def search(request: SearchRequest) -> Graph:
    query = request.query.strip()
    kind = classify(query)

    if kind == "username":
        values = await github_user(query)
        values.extend(await github_repositories(query))
        return build_graph(query, "username", values)

    if kind == "email":
        async with httpx.AsyncClient(timeout=12.0, follow_redirects=True) as client:
            response = await client.get(
                f"{GITHUB_API}/search/users",
                params={"q": f"{query} in:email"},
                headers=github_headers(),
            )
        if response.status_code in (403, 429):
            raise HTTPException(status_code=429, detail="Перевищено ліміт GitHub API")
        response.raise_for_status()
        values = [
            ("profile", profile["html_url"], "possible GitHub account")
            for profile in response.json().get("items", [])
        ]
        return build_graph(query, "email", values)

    return build_graph(query, "domain", await dns_records(query))


@router.post("/api/expand", response_model=Graph)
async def expand(request: ExpandRequest) -> Graph:
    if classify(request.node_id) != request.node_type:
        raise HTTPException(400, "type")
    if request.node_type == "username":
        values = await github_user(request.node_id)
        values.extend(await github_repositories(request.node_id))
        return build_graph(request.node_id, "username", values)
    if request.node_type == "domain":
        return build_graph(
            request.node_id, "domain", await dns_records(request.node_id)
        )
    raise HTTPException(status_code=400, detail="Цей тип вузла не підтримує розширення")


@router.post("/api/link-meta")
async def link_metadata(request: LinkMetadataRequest) -> dict:
    try:
        url = httpx.URL(request.url.strip())
        if (
            url.scheme not in ("https", "http")
            or url.userinfo
            or not url.host
            or url.port is not None
        ):
            raise HTTPException(400, "URL")
        hosts = await asyncio.wait_for(
            asyncio.get_running_loop().getaddrinfo(
                url.host, None, type=socket.SOCK_STREAM
            ),
            5,
        )
        addresses = [ipaddress.ip_address(h[4][0]) for h in hosts]
        if not addresses or any(
            not ip.is_global or ip.is_multicast for ip in addresses
        ):
            raise HTTPException(400, "URL")
        async with httpx.AsyncClient(timeout=10, trust_env=False) as client:
            async with client.stream(
                "GET",
                url.copy_with(host=str(addresses[0])),
                headers={"Host": url.raw_host.decode(), "Accept-Encoding": "identity"},
                extensions={"sni_hostname": url.host},
            ) as response:
                response.raise_for_status()
                body = bytearray()
                async for chunk in response.aiter_bytes(16384):
                    body.extend(chunk)
                    if len(body) >= 500000:
                        break
                content = body.decode("utf-8", "replace")
        title_match = re.search(
            r"<title[^>]*>(.*?)</title>", content, re.IGNORECASE | re.DOTALL
        )
        description_match = re.search(
            r'<meta[^>]+(?:name|property)=["\'](?:description|og:description)["\'][^>]+content=["\']([^"\']+)["\']',
            content,
            re.IGNORECASE,
        )
        title = (
            re.sub(r"<[^>]+>", "", title_match.group(1)).strip()
            if title_match
            else url.host
        )
        description = description_match.group(1).strip() if description_match else ""
        return {
            "url": str(url),
            "title": title,
            "description": description,
            "content_type": response.headers.get("content-type", ""),
        }
    except (httpx.HTTPError, httpx.InvalidURL, OSError, ValueError) as error:
        raise HTTPException(
            status_code=502, detail=f"Не вдалося прочитати посилання: {error}"
        )
