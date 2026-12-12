"""Read catalog course listings saved from a browser as PDFs.

catalog.kennesaw.edu answers automated clients with HTTP 202 (a bot check), so the
2026-27 "Courses" listing is saved by hand, one expanded PDF per prefix, into
data/<year>/catalog/<level>/. Labels are found by their text, not by position.
"""
import dataclasses
import re
import unicodedata
from pathlib import Path

from pypdf import PdfReader

from . import config
from .model import RawCourse

HEADER = re.compile(r"^([A-Z]{2,4} \d{4}[A-Z]?): (.+)$")
# "3", "1-3", "1 - 3", "Variable 1-12", "1-4 Variable", "1-3 (Repeatable)", "1-9 repeatable" Credit Hours.
CREDITS = re.compile(r"^(?:Variable )?(\d+)(?: ?- ?(\d+))?(?: \(?(?:[Vv]ariable|[Rr]epeatable)\)?)? Credit Hours?$")
FIELD = re.compile(r"^(Prerequisite|Concurrent|Corequisite):\s*(.*)$")
FOOTER = re.compile(r"^(\d{1,2}/\d{1,2}/\d{2}, \d{1,2}:\d{2} [AP]M\b|https?://)")
# A line that looks like a prerequisite field but isn't one of FIELD's exact labels: never description text.
NEAR_FIELD = re.compile(r"^(Pre-?req|Co-?req|Concurrent)", re.IGNORECASE)
SECTION_END = re.compile(r"^(Course Learning Outcomes|Notes:)")
# Page chrome the browser prints; it can land anywhere in the text stream.
CHROME = re.compile(r"^(Contract All Courses \|?|\d{4}-\d{4} (?:Undergraduate|Graduate) Catalog|Kennesaw State University|Courses)$")
# The line that opens the page's closing chrome (pagination, then the footer). Once a course has
# started, nothing from such a line on belongs to the listing; above the first course it is just skipped.
LISTING_END = re.compile(r"^(Page: \d+ \||(?:Contract|Expand) All Courses \|? ?Print this Page|Print this Page)")


def pdf_text(path: Path) -> str:
    return "\n".join(page.extract_text() or "" for page in PdfReader(path).pages)


def _lines(text: str) -> list[str]:
    text = unicodedata.normalize("NFKC", text)  # ligatures, NBSP
    text = re.sub(r" (?=Notes: )", "\n", text)  # PDF text sometimes runs Notes onto the description
    lines = (" ".join(line.split()) for line in text.splitlines())
    return [line for line in lines if line and not FOOTER.match(line) and not CHROME.match(line)]


def _loose_credits(line: str) -> str:
    """Any other "... Credit Hours" line with whole numbers ("1 to 5", "3, 6 or 9", "(0-1)"): keep enumerated options distinct from ranges."""
    if not re.search(r"credit hours?$", line, re.IGNORECASE) or re.search(r"\d\.\d", line):
        return ""
    nums = [int(n) for n in re.findall(r"\d+", line)]
    if not nums:
        return ""
    if len(nums) > 1 and re.search(r"\bor\b", line, re.IGNORECASE):
        return ", ".join(map(str, nums[:-1])) + " or " + str(nums[-1])
    lo, hi = min(nums), max(nums)
    return str(lo) if lo == hi else f"{lo}-{hi}"


def _course(cid: str, title: str, body: list[str], url: str) -> RawCourse:
    credits = ""
    fields: dict[str, list[str]] = {}
    description: list[str] = []
    current: list[str] | None = None
    skipping = False  # inside a section we deliberately leave out
    warnings: list[str] = []
    # Undergraduate listings label the description; graduate listings print it straight
    # after the field lines, so there each field is one line and the text after it is the description.
    labeled = "Description" in body
    for line in body:
        if not credits and ((m := CREDITS.match(line)) or (loose := _loose_credits(line))):
            credits = (m.group(1) + (f"-{m.group(2)}" if m.group(2) else "")) if m else loose
            if not labeled:  # graduate: a course with no field lines starts its description here
                current = description
        elif m := FIELD.match(line):
            current, skipping = fields.setdefault(m.group(1), []), False
            current.append(m.group(2))
            if not labeled:
                current = description
        elif line == "Description":
            current, skipping = description, False
        elif line.startswith("Notes:"):
            current, skipping = fields.setdefault("Notes", []), False
            current.append(line.removeprefix("Notes:").strip())
        elif SECTION_END.match(line):
            current, skipping = None, True
        elif NEAR_FIELD.match(line):
            warnings.append(f"unrecognized line: {line}")
        elif current is not None:
            current.append(line)
        elif not skipping:
            warnings.append(f"unrecognized line: {line}")
    if not description:
        warnings.append("empty description")
    if not credits:
        warnings.append("no credit hours found")

    def joined(label: str) -> str | None:
        parts = fields.get(label)
        return " ".join(" ".join(parts).split()) or None if parts else None

    coreq_parts = [p for p in (joined("Concurrent"), joined("Corequisite")) if p]
    coreq = coreq_parts[0] if len(coreq_parts) == 1 else (
        " and ".join(f"({p})" for p in coreq_parts) or None)
    return RawCourse(id=cid, title=title, credits=credits, description=" ".join(description),
                     prereq_text=joined("Prerequisite"), coreq_text=coreq, url=url,
                     warnings=warnings, catalog_note=joined("Notes"))


def parse_listing(text: str, url: str) -> dict[str, RawCourse]:
    """Map course id to RawCourse for one expanded listing's text."""
    courses: dict[str, RawCourse] = {}
    head: tuple[str, str] | None = None
    body: list[str] = []
    for line in _lines(text):
        if head and LISTING_END.match(line):
            break
        if m := HEADER.match(line):
            if head:
                courses[head[0]] = _course(*head, body, url)
            head, body = (m.group(1), m.group(2)), []
        elif head:
            body.append(line)
    if head:
        courses[head[0]] = _course(*head, body, url)
    return courses


def load_catalog(directory: Path, catoid: int) -> dict[str, RawCourse]:
    """Every course in every saved listing PDF, each with its prefix's listing URL in catalog `catoid`."""
    catalog: dict[str, RawCourse] = {}
    for path in sorted(directory.glob("*.pdf")):
        listing = parse_listing(pdf_text(path), "")
        if not listing:
            raise ValueError(f"no courses found in {path.name}; was the listing saved expanded?")
        for cid, course in listing.items():
            if cid in catalog:
                raise ValueError(f"{cid} appears in more than one saved listing ({path.name})")
            url = config.COURSE_LISTING_URL.format(prefix=cid.split()[0], catoid=catoid)
            catalog[cid] = dataclasses.replace(course, url=url)
    return catalog
