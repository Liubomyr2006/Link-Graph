from datetime import datetime
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    SecretStr,
    StringConstraints,
    model_validator,
)

from backend.locales import Language
from backend.records import Claim, Role, Scan, Transfer

Key = Annotated[str, StringConstraints(pattern=r"^[a-zA-Z0-9._:-]{1,500}$")]
Title = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)
]
Kind = Literal[
    "input",
    "username",
    "email",
    "domain",
    "profile",
    "repository",
    "dns",
    "link",
    "file",
    "folder",
    "image",
]
Relation = Literal["related", "supports", "contradicts", "possible", "owns"]


class Model(BaseModel):
    model_config = ConfigDict(
        allow_inf_nan=False,
        extra="forbid",
        str_max_length=20000,
        str_strip_whitespace=False,
    )


class Point(Model):
    x: float = Field(ge=-1e7, le=1e7)
    y: float = Field(ge=-1e7, le=1e7)


class Details(Model):
    model_config = ConfigDict(extra="ignore")
    value: str = ""
    query: str = ""
    tag: str = ""
    status: str = ""
    group: str = ""
    source: str = ""
    confidence: int | None = Field(default=None, ge=0, le=100)
    color: str = Field(default="#6985ed", pattern="^#[a-fA-F0-9]{6}$")
    size: int = Field(default=46, ge=24, le=110)
    pinned: bool = False
    created: str = ""
    file_id: Key | None = None
    url: str = ""


CustomKey = Annotated[str, StringConstraints(pattern=r"^custom:[a-zA-Z0-9_-]{1,64}$")]
Property = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)
]


class EntityType(Model):
    id: CustomKey
    kind: Literal["node", "edge"]
    name: Title
    icon: Literal[
        "user",
        "house",
        "map-pin",
        "car",
        "briefcase",
        "phone",
        "building",
        "banknote",
        "globe",
        "mail",
        "file",
        "server",
        "link",
        "star",
        "flag",
        "tag",
        "camera",
        "shield",
        "plane",
        "box",
    ]
    color: str = Field(pattern=r"^#[a-fA-F0-9]{6}$")
    fields: list[Property] = Field(default_factory=list, max_length=24)

    @model_validator(mode="after")
    def fields_unique(self):
        if len(set(self.fields)) != len(self.fields):
            raise ValueError("Duplicate field")
        return self


class Event(Model):
    trust: int | None = Field(default=None, ge=0, le=100)
    id: Key
    title: Title
    at: str = Field(pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$")
    note: str = ""
    place: str = Field(default="", max_length=250)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lon: float | None = Field(default=None, ge=-180, le=180)
    nodes: list[Key] = Field(default_factory=list, max_length=10000)
    starts: list[Key] = Field(default_factory=list, max_length=30000)
    ends: list[Key] = Field(default_factory=list, max_length=30000)

    @model_validator(mode="after")
    def valid(self):
        datetime.fromisoformat(self.at)
        if (self.lat is None) != (self.lon is None):
            raise ValueError("Incomplete location")
        if len(set(self.starts + self.ends)) != len(self.starts) + len(self.ends):
            raise ValueError("Duplicate transition")
        return self


Lines = Annotated[
    list[Annotated[str, StringConstraints(max_length=1000)]], Field(max_length=200)
]


class Profile(Model):
    full_name: str = Field(default="", max_length=300)
    aliases: Lines = Field(default_factory=list)
    contacts: Lines = Field(default_factory=list)
    organizations: Lines = Field(default_factory=list)
    places: Lines = Field(default_factory=list)
    sources: Lines = Field(default_factory=list)
    organization_ids: list[Key] = Field(default_factory=list, max_length=200)
    documents: list[Key] = Field(default_factory=list, max_length=500)
    photo: str = Field(
        default="",
        max_length=150000,
        pattern=r"^(data:image/jpeg;base64,[a-zA-Z0-9+/]+={0,2})?$",
    )


class Fact(Model):
    text: str = Field(default="", max_length=2000)
    verdict: Literal["supports", "contradicts", "pending"]
    node_id: Key | None = None
    event_id: Key | None = None


class Hypothesis(Model):
    id: Key
    title: Title
    status: Literal["open", "confirmed", "rejected", "paused"] = "open"
    note: str = ""
    facts: list[Fact] = Field(default_factory=list, max_length=1000)


class Node(Model):
    profile: Profile | None = None
    id: Key
    type: Kind | CustomKey
    properties: dict[Property, str] = Field(default_factory=dict, max_length=24)
    label: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)
    ]
    data: Details = Field(default_factory=Details)
    position: Point | None = None


class Edge(Model):
    caption: Literal[
        "",
        "evidence",
        "githubProfile",
        "publicEmail",
        "website",
        "company",
        "displayName",
        "ownsRepo",
        "possibleGithub",
        "mention",
    ] = ""
    id: Key
    source: Key
    target: Key
    label: str
    relation: Relation | CustomKey = "related"
    properties: dict[Property, str] = Field(default_factory=dict, max_length=24)
    bidirectional: bool = False


class Graph(Model):
    nodes: list[Node] = Field(max_length=10000)
    edges: list[Edge] = Field(max_length=30000)
    notes: dict[Key, str] = Field(default_factory=dict)

    @model_validator(mode="after")
    def consistent(self):
        for item in self.nodes:
            if item.type == "link" and not item.label.lower().startswith(
                ("https://", "http://")
            ):
                if not item.data.url.lower().startswith(("https://", "http://")):
                    raise ValueError("Invalid link")
        ids = {n.id for n in self.nodes}
        if len(ids) != len(self.nodes) or len(ids | {e.id for e in self.edges}) != len(
            ids
        ) + len(self.edges):
            raise ValueError("Duplicate graph identifier")
        if any(
            e.source not in ids or e.target not in ids or e.source == e.target
            for e in self.edges
        ):
            raise ValueError("Invalid edge")
        if not self.notes.keys() <= ids:
            raise ValueError("Unknown note target")
        return self


class Comment(Model):
    text: str = Field(min_length=1, max_length=5000)
    node_id: Key | None = None
    created: str
    label: str = ""


class Document(Graph):
    transfers: list[Transfer] = Field(default_factory=list, max_length=30000)
    roles: list[Role] = Field(default_factory=list, max_length=10000)
    claims: list[Claim] = Field(default_factory=list, max_length=10000)
    scans: dict[Key, Scan] = Field(default_factory=dict, max_length=10000)
    dismissed: list[tuple[Key, Key]] = Field(default_factory=list, max_length=10000)
    hypotheses: list[Hypothesis] = Field(default_factory=list, max_length=1000)
    name: Title
    description: str = ""
    conclusions: str = ""
    comments: list[Comment] = Field(default_factory=list, max_length=20000)

    events: list[Event] = Field(default_factory=list, max_length=10000)
    types: list[EntityType] = Field(default_factory=list, max_length=200)

    @model_validator(mode="after")
    def references(self):
        types = {x.id: x for x in self.types}
        if len(types) != len(self.types) or len({e.id for e in self.events}) != len(
            self.events
        ):
            raise ValueError("Duplicate identifier")
        for kind, items in (("node", self.nodes), ("edge", self.edges)):
            for item in items:
                code = item.type if kind == "node" else item.relation
                definition = types.get(code)
                if code.startswith("custom:") and (
                    not definition or definition.kind != kind
                ):
                    raise ValueError("Unknown type")
                if not item.properties.keys() <= set(
                    definition.fields if definition else []
                ):
                    raise ValueError("Unknown property")
        nodes = {n.id for n in self.nodes}
        for rows in (self.transfers, self.roles, self.claims):
            if len({r.id for r in rows}) != len(rows):
                raise ValueError("Duplicate record")
        if (
            any(r.owner not in nodes or r.company not in nodes for r in self.roles)
            or any(c.subject not in nodes for c in self.claims)
            or not self.scans.keys() <= nodes
        ):
            raise ValueError("Missing record target")
        edges = {e.id for e in self.edges}
        events = {e.id for e in self.events}
        if len({h.id for h in self.hypotheses}) != len(self.hypotheses):
            raise ValueError("Duplicate hypothesis")
        for h in self.hypotheses:
            for fact in h.facts:
                if not (fact.text.strip() or fact.node_id or fact.event_id):
                    raise ValueError("Empty fact")
                if (
                    fact.node_id
                    and fact.node_id not in nodes
                    or fact.event_id
                    and fact.event_id not in events
                ):
                    raise ValueError("Invalid evidence reference")
        for node in self.nodes:
            if node.profile:
                refs = node.profile.organization_ids + node.profile.documents
                if node.id in refs or not set(refs) <= nodes:
                    raise ValueError("Invalid profile link")
        for e in self.events:
            if not set(e.nodes) <= nodes or not set(e.starts + e.ends) <= edges:
                raise ValueError("Unknown event target")
        return self


class Change(Model):
    rev: int = Field(ge=1)
    document: Document
    action: Literal[
        "edit",
        "merge",
        "scan",
        "extract",
        "statement",
        "claim",
        "ownership",
        "dismiss",
        "move",
        "delete",
        "link",
        "layout",
        "search",
        "comment",
        "group",
        "undo",
        "redo",
        "metadata",
        "add",
    ] = "edit"


Password = Annotated[SecretStr, Field(min_length=10, max_length=512)]


class Unlock(Model):
    password: Password


class Protect(Unlock):
    rev: int = Field(ge=1)


class ChangePassword(Protect):
    current_password: Password


class NewCase(Model):
    password: Password | None = None
    name: Title
    description: str = ""


class Revision(Model):
    rev: int


class Settings(Model):
    language: Language | None = None
    theme: Literal["light", "dark"] | None = None
    auto: Literal["on", "off"] | None = None
    l: str | None = Field(default=None, pattern=r"^[0-9]{2,4}px$")
    r: str | None = Field(default=None, pattern=r"^[0-9]{2,4}px$")
