"""Kiruvchi ma'lumotlar sxemalari (Pydantic). Frontend camelCase yuboradi."""
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator
from pydantic.alias_generators import to_camel


class In(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="ignore", str_strip_whitespace=True)


class LoginIn(In):
    email: str
    password: str


class RegisterIn(In):
    role: str
    name: str = ""
    email: str = ""
    password: str = ""
    phone: str = ""
    district_id: int = 2
    sports: list[int] = []
    level: str = "beginner"


class ChangePasswordIn(In):
    old_password: str
    new_password: str


class ForgotIn(In):
    email: str


class ResetIn(In):
    token: str
    password: str


class UserPatch(In):
    name: str | None = None
    email: EmailStr | None = None
    phone: str | None = Field(None, max_length=30)
    district_id: int | None = None
    sports: list[int] | None = None
    level: str | None = None
    bio: str | None = Field(None, max_length=300)
    telegram: str | None = Field(None, max_length=64)
    availability: dict[str, list[str]] | None = None
    position: str | None = Field(None, max_length=60)
    lang: str | None = None
    avatar: str | None = None     # data URL yoki null


class GameIn(In):
    sport_id: int | None = None
    title: str = ""
    description: str = Field("", max_length=600)
    starts_at: datetime | None = None
    duration: int = Field(90, ge=15, le=600)
    district_id: int = 2
    address: str = Field("", max_length=200)
    lat: float | None = None
    lng: float | None = None
    needed: int = 10
    level: str = "any"
    price: int = Field(0, ge=0, le=10_000_000)
    positions: list[str] = []
    recurring: bool = False
    image: str | None = None


class RequestIn(In):
    game_id: int
    message: str = Field("", max_length=300)


class RespondIn(In):
    accept: bool


class InviteIn(In):
    game_id: int
    player_id: int


class ReviewIn(In):
    game_id: int
    to_id: int
    rating: int
    comment: str = Field("", max_length=500)


class MessageIn(In):
    text: str


class ReportIn(In):
    target_type: str
    target_id: int
    reason: str = ""

    @field_validator("target_type")
    @classmethod
    def _tt(cls, v):
        if v not in ("user", "game"):
            raise ValueError("target_type")
        return v


class ResolveIn(In):
    status: str = "resolved"


class SportIn(In):
    uz: str = ""
    ru: str = ""
    en: str = ""
    emoji: str = "🏅"
    color: str = "#0a7f47"
    positions: list[str] = []


class SportPatch(In):
    color: str | None = None
    emoji: str | None = None
    positions: list[str] | None = None


class BlockIn(In):
    blocked: bool


class NoShowIn(In):
    value: bool


class DirectMessageIn(In):
    text: str = ""
    game_id: int | None = None
