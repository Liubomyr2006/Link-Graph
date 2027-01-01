from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

Ref = Annotated[str, StringConstraints(pattern=r"^[a-zA-Z0-9._:-]{1,500}$")]
Name = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)
]
Currency = Annotated[str, StringConstraints(pattern=r"^[A-Z]{3}$")]


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", str_max_length=1200, allow_inf_nan=False)


class Transfer(Record):
    id: Ref
    day: date
    sender: Name
    recipient: Name
    currency: Currency
    amount: Decimal = Field(gt=0, max_digits=20, decimal_places=6)
    reference: str = ""
    source: str = ""


class Role(Record):
    id: Ref
    owner: Ref
    company: Ref
    role: Literal["owner", "founder", "director", "parent"]
    share: Decimal = Field(default=Decimal(0), ge=0, le=100, decimal_places=6)
    start: date | None = None
    end: date | None = None
    source: Name
    trust: int = Field(default=50, ge=0, le=100)

    @model_validator(mode="after")
    def valid(self):
        if self.owner == self.company or (
            self.end and self.start and self.end < self.start
        ):
            raise ValueError("Invalid ownership period or company")
        if self.role in ("owner", "parent") and not self.share:
            raise ValueError("Missing ownership percentage")
        if self.role in ("director", "founder") and self.share:
            raise ValueError("Record ownership separately")
        return self


class Claim(Record):
    id: Ref
    subject: Ref
    kind: Literal[
        "birth", "address", "ownership", "transaction", "statement", "location"
    ]
    topic: str = ""
    value: Name
    source: Name
    trust: int = Field(default=50, ge=0, le=100)


class Mention(Record):
    kind: Name
    value: Name
    where: Name
    excerpt: str


class Scan(Record):
    format: Name
    sha: str = Field(pattern=r"^[a-f0-9]{64}$")
    valid: bool
    meta: dict[Name, str] = Field(default_factory=dict, max_length=40)
    mentions: list[Mention] = Field(default_factory=list, max_length=500)
    issues: list[Name] = Field(default_factory=list, max_length=10)
    fingerprint: str = Field(default="", pattern=r"^([0-9a-f]{16})?$")
    lat: float | None = Field(default=None, ge=-90, le=90)
    lon: float | None = Field(default=None, ge=-180, le=180)
    at: str = ""
