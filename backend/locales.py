import json
from functools import lru_cache
from pathlib import Path
from typing import Literal, get_args

Language = Literal["uk", "en", "de", "fr", "ru", "zh"]
LANGUAGES = get_args(Language)
DIRECTORY = Path(__file__).resolve().parents[1] / "static" / "locales"


@lru_cache(maxsize=len(LANGUAGES))
def messages(lang: Language):
    if lang not in LANGUAGES:
        raise ValueError("language")
    return json.loads((DIRECTORY / f"{lang}.json").read_text(encoding="utf-8"))
