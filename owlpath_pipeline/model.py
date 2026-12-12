"""Shared types. Expr is the internal form (every leaf an object); Logic is the output form."""
from dataclasses import dataclass, field
from typing import Any

DEFAULT_MIN_GRADE = "C"

# JSON-shaped dicts; kept as aliases rather than classes so they serialize directly.
#   Expr:  {"and": [Expr]} | {"or": [Expr]} | {"course": str, "minGrade"?: str} | {"external": str, "minGrade"?: str}
#          | {"courseOrHigher": str, "minGrade"?: str}
#   Logic: same, but an in-graph course with grade C is a plain str, and
#          {"course": X, "minGrade": "C"} is never written.
Expr = dict[str, Any]
Logic = str | dict[str, Any]
ChoiceOption = str | list[str]


def option_courses(option: ChoiceOption) -> list[str]:
    """Every course needed for this program requirement alternative, in catalog order."""
    return [option] if isinstance(option, str) else option


@dataclass
class ParseResult:
    """Parsed prerequisite prose. The build classifies specific courses as in-graph or external."""
    expr: Expr | None
    notes: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


@dataclass
class RawCourse:
    """One course as read from its catalog page, before parsing the requirement prose."""
    id: str
    title: str
    credits: str
    description: str
    prereq_text: str | None
    coreq_text: str | None
    url: str
    warnings: list[str] = field(default_factory=list)  # reader problems, reported by the build
    catalog_note: str | None = None
