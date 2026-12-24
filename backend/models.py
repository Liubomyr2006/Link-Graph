from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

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


class Node(Model):
    id: Key
    type: Kind
    label: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)
    ]
    data: Details = Field(default_factory=Details)
    position: Point | None = None


class Edge(Model):
    id: Key
    source: Key
    target: Key
    label: str
    relation: Relation = "related"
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
    name: Title
    description: str = ""
    conclusions: str = ""
    comments: list[Comment] = Field(default_factory=list, max_length=20000)


class Change(Model):
    rev: int = Field(ge=1)
    document: Document
    action: Literal[
        "edit",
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


class NewCase(Model):
    name: Title
    description: str = ""


class Revision(Model):
    rev: int


class Settings(Model):
    language: Literal["uk", "en", "de", "fr", "ru", "zh"] | None = None
    theme: Literal["light", "dark"] | None = None
    auto: Literal["on", "off"] | None = None
    l: str | None = Field(default=None, pattern=r"^[0-9]{2,4}px$")
    r: str | None = Field(default=None, pattern=r"^[0-9]{2,4}px$")
