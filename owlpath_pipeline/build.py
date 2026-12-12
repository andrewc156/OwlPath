"""Build data/<year>/<major>/courses.json from the committed catalog snapshot (catalog/<level>/catalog-courses.json),
or with --from-pdfs from listing PDFs saved by hand in catalog/<level>/.

Pass 1 collects every course the program needs (required leaves pull new courses in). Shared per-level
overrides (catalog/<level>/overrides.json) replace a course's parsed prerequisites there, so they steer the closure.
Auto-built (unchecked) majors also pull in the first option the catalog fully has of an OR with no option on the
map, then warn on any course whose prerequisites can't be met by courses on the map.
Pass 2 marks each leaf as an in-graph course or an external alternative, then the
trees are converted to the short output form.

CLI: .venv/bin/python -m owlpath_pipeline.build <program> [--draft] [--from-pdfs]   (reads/writes data/<year>/<program>/)
"""
import argparse
import json
import sys
from collections.abc import Callable
from pathlib import Path

from . import config
from .model import Expr, Logic, ParseResult, RawCourse, option_courses
from .prereq_parser import parse_requirement
from .validate import validate_dataset

def source(level: str) -> str:
    return (f"KSU {config.CATALOGS[level]['name']} Catalog {config.CATALOG_YEAR} "
            f"({config.CATALOG_BASE}, catoid={config.catoid(level)})")


def _required_ids(expr: Expr | None, under_or: bool = False) -> list[str]:
    if expr is None or "courseOrHigher" in expr or "qualification" in expr:
        return []
    if "course" in expr:
        return [] if under_or else [expr["course"]]
    if "and" in expr:
        return [i for child in expr["and"] for i in _required_ids(child, under_or)]
    return [i for child in expr["or"] for i in _required_ids(child, True)]


def _classify(expr: Expr | None, graph: set[str], owner: str, warnings: list[str]) -> Expr | None:
    """Turn leaves into course (in graph) or external; warn on an OR with no in-graph alternative."""
    if expr is None:
        return None
    if "courseOrHigher" in expr or "qualification" in expr:
        return expr
    if "course" in expr:
        kind = "course" if expr["course"] in graph else "external"
        return {kind: expr["course"], **{k: v for k, v in expr.items() if k != "course"}}
    op = "and" if "and" in expr else "or"
    children = [_classify(c, graph, owner, warnings) for c in expr[op]]
    out = {op: children}
    if op == "or" and not _has_available_option(out):
        names = ", ".join(_leaf_ids(out))
        warnings.append(f"{owner}: no in-program alternative in ({names})")
    return out


def _met(expr: Expr | None, graph: set[str]) -> bool:
    """Whether a requirement can be met with map courses or a course-level rule confirmed separately."""
    if expr is None or "courseOrHigher" in expr:
        return True
    # Preserve a course path even when placement or permission may also qualify.
    if "qualification" in expr:
        return False
    if "course" in expr:
        return expr["course"] in graph
    if "and" in expr:
        return all(_met(c, graph) for c in expr["and"])
    return any(_met(c, graph) for c in expr["or"])


def _pullable(expr: Expr, exists: Callable[[str], bool]) -> bool:
    """Whether the catalog has what expr needs: every course of an AND, one option of an OR."""
    if "courseOrHigher" in expr:
        return True
    if "qualification" in expr:
        return False
    if "course" in expr:
        return exists(expr["course"])
    if "and" in expr:
        return all(_pullable(c, exists) for c in expr["and"])
    return any(_pullable(c, exists) for c in expr["or"])


def _pulls(expr: Expr | None, graph: set[str], exists: Callable[[str], bool],
           found: list[tuple[list[str], list[str]]]) -> list[str]:
    """Courses to add so expr can be met (auto-built majors). An OR with no option met on the map takes every
    course of its first option that the catalog fully has (an option is a leaf or an AND group), and an OR
    nested in that option is settled the same way. Each OR settled is recorded in found as (its ids, added)."""
    if expr is None or "qualification" in expr or _met(expr, graph):
        return []
    if "course" in expr:
        return [expr["course"]] if exists(expr["course"]) else []
    if "and" in expr:
        return [i for c in expr["and"] for i in _pulls(c, graph, exists, found)]
    option = next((c for c in expr["or"] if _pullable(c, exists)), None)
    if option is None:
        return []
    added = list(dict.fromkeys(_pulls(option, graph, exists, found)))
    found.append((_leaf_ids(expr), added))
    return added


def _has_available_option(expr: Expr) -> bool:
    if "course" in expr or "courseOrHigher" in expr or "qualification" in expr:
        return True
    if "external" in expr:
        return False
    return any(_has_available_option(c) for c in expr.get("and", expr.get("or", [])))


def _leaf_ids(expr: Expr) -> list[str]:
    for key in ("course", "external", "courseOrHigher"):
        if key in expr:
            return [expr[key]]
    return [i for c in expr.get("and", expr.get("or", [])) for i in _leaf_ids(c)]


def to_output(expr: Expr) -> Logic:
    """Short form: an in-graph course with grade C becomes a plain string."""
    if "course" in expr:
        return expr["course"] if len(expr) == 1 else dict(expr)
    if "external" in expr or "courseOrHigher" in expr or "qualification" in expr:
        return dict(expr)
    op = "and" if "and" in expr else "or"
    return {op: [to_output(c) for c in expr[op]]}


def _has_external(logic) -> bool:
    if isinstance(logic, dict):
        return "external" in logic or any(_has_external(c) for k in ("and", "or") for c in logic.get(k, []))
    return False


def check_overrides(overrides: dict, known: set[str]) -> None:
    """Overrides use catalog terms (each major's build decides which specific courses belong on the map)."""
    for cid, o in overrides.items():
        if cid not in known:
            raise ValueError(f"override for {cid}: stale override, the course is not in the catalog")
        if not isinstance(o, dict) or not str(o.get("reason", "")).strip():
            raise ValueError(f"override for {cid}: a non-empty reason is required")
        unknown = set(o) - {"reason", "prereqs", "coreqs", "notes", "prereqByMajor"}
        if unknown:
            raise ValueError(f"override for {cid}: unknown fields {sorted(unknown)}")
        if "prereqByMajor" in o:
            branches = o["prereqByMajor"]
            if ("prereqs" in o or not isinstance(branches, dict) or set(branches) != {"business", "nonbusiness"}
                    or not all(isinstance(cid, str) and cid.strip() for cid in branches.values())):
                raise ValueError(f"override for {cid}: expected one prerequisite course per major type")
        if _has_external(o.get("prereqs")) or _has_external(o.get("coreqs")):
            raise ValueError(f"override for {cid}: external leaf; overrides use course leaves, "
                             "each major's build decides node or text")


def _from_override(logic) -> Expr | None:
    """Override logic (output short form, course leaves) -> internal Expr."""
    if logic is None:
        return None
    if isinstance(logic, str):
        return {"course": logic}
    if "course" in logic or "courseOrHigher" in logic or "qualification" in logic:
        return dict(logic)
    op = "and" if "and" in logic else "or"
    return {op: [_from_override(c) for c in logic[op]]}


def load_overrides(level: str, data_dir: Path | None = None) -> dict:
    """The level's shared overrides (catalog/<level>/overrides.json) merged over the other level's."""
    data_dir = data_dir or config.DATA_DIR
    merged: dict = {}
    for lv in [l for l in config.CATALOGS if l != level] + [level]:
        path = data_dir / "catalog" / lv / "overrides.json"
        if path.exists():
            merged.update(json.loads(path.read_text()))
    return merged


def _in_catalog(get_raw: Callable[[str], RawCourse], cid: str) -> bool:
    try:
        get_raw(cid)
    except KeyError:
        return False
    return True


def build_dataset(program: dict[str, list[str]], get_raw: Callable[[str], RawCourse],
                  overrides: dict, meta: dict, *, auto: bool = False,
                  notes_out: list[str] | None = None, college: str | None = None) -> tuple[dict, list[str]]:
    """auto=True (auto-built majors): an OR with no option on the map pulls in every course of its first option
    the catalog fully has, as prereq-only, and each pull is appended to notes_out. Afterwards every course whose
    prerequisites can't be met by courses on the map is a warning (it would never unlock). Checked majors keep
    the no-option warning instead, for a person to settle.
    meta carries program, choices (each alternative is one id or a sequence of ids) and lessCommon as-is.
    lessCommon is optional and defaults to []; level (which catalog, for `source`) defaults to undergraduate."""
    for choice in meta["choices"]:
        for option in choice:
            for cid in option_courses(option):
                if cid not in program:
                    raise ValueError(f"choices: {cid} is not in program.json")
    warnings: list[str] = []
    raws: dict[str, RawCourse] = {}
    parsed: dict[str, tuple[ParseResult, ParseResult]] = {}
    notes_of: dict[str, list[str]] = {}
    groups = {cid: list(g) for cid, g in program.items()}
    check_overrides(overrides, {cid for cid in overrides if _in_catalog(get_raw, cid)})

    # Pass 1: closure over required leaves.
    major_type = None
    if meta["program"]["name"].startswith("BBA "):
        major_type = "business"
    elif college in {name for _, name in config.COLLEGES if name != "Coles College of Business"}:
        major_type = "nonbusiness"
    # A non-BBA program housed in Coles does not establish business-major status by itself.
    conditional = set()

    def close(worklist: list[str]) -> None:
        while worklist:
            cid = worklist.pop(0)
            if cid in raws:
                continue
            try:
                raws[cid] = get_raw(cid)
            except KeyError as e:
                warnings.append(f"{cid}: course page not found ({e})")
                groups.pop(cid, None)
                continue
            r = raws[cid]
            o = overrides.get(cid, {})
            catalog_pre = parse_requirement(r.prereq_text) if r.prereq_text else ParseResult(None)
            catalog_co = parse_requirement(r.coreq_text) if r.coreq_text else ParseResult(None)
            pre = ParseResult(_from_override(o["prereqs"])) if "prereqs" in o else catalog_pre
            co = ParseResult(_from_override(o["coreqs"])) if "coreqs" in o else catalog_co
            if "prereqByMajor" in o:
                pre = ParseResult(_from_override(o["prereqByMajor"].get(major_type)))
                if major_type is None:
                    conditional.add(cid)
            parsed[cid] = (pre, co)
            # An override that replaces the prerequisites keeps the catalog's notes unless it sets its own.
            notes_of[cid] = list(o["notes"]) if "notes" in o else list(dict.fromkeys(catalog_pre.notes + catalog_co.notes))
            if r.catalog_note and r.catalog_note not in notes_of[cid]:
                notes_of[cid].append(r.catalog_note)
            warnings.extend(f"{cid}: {w}" for w in r.warnings + pre.warnings + co.warnings)
            for req in _required_ids(pre.expr) + _required_ids(co.expr):
                if req not in groups:
                    groups[req] = ["prereq-only"]
                    worklist.append(req)

    close(sorted(program))
    if auto:
        def exists(cid: str) -> bool:
            return cid in raws or _in_catalog(get_raw, cid)

        pulled = True
        while pulled:  # a pulled course can bring an OR of its own
            pulled = False
            for owner in sorted(parsed):
                for expr in parsed[owner][0].expr, parsed[owner][1].expr:
                    found: list[tuple[list[str], list[str]]] = []
                    adds = [i for i in dict.fromkeys(_pulls(expr, set(raws), exists, found)) if i not in raws]
                    if not adds:
                        continue
                    for i in adds:
                        groups.setdefault(i, ["prereq-only"])
                    close(adds)
                    pulled = True
                    if notes_out is not None:
                        notes_out += [f"{owner}: added {', '.join(added)} so ({', '.join(ors)}) has an option on the map"
                                      for ors, added in found if added]
    graph = set(raws)
    unreachable = [] if not auto else [
        f"{cid}: prerequisites can't be met by courses on the map (text only: "
        f"{', '.join(sorted({i for i in _leaf_ids(parsed[cid][0].expr) if i not in graph}))})"
        for cid in sorted(graph) if not _met(parsed[cid][0].expr, graph)]

    # Pass 2: classify leaves, convert, apply overrides.
    courses = []
    for cid in sorted(graph):
        r, (pre, co) = raws[cid], parsed[cid]
        prereqs = _classify(pre.expr, graph, cid, warnings)
        coreqs = _classify(co.expr, graph, cid, warnings)
        notes = notes_of[cid]
        c = {
            "id": cid, "title": r.title, "credits": r.credits, "description": r.description,
            "catalogYear": config.CATALOG_YEAR, "catalogUrl": r.url, "groups": groups[cid],
            "prereqs": to_output(prereqs) if prereqs else None,
            "coreqs": to_output(coreqs) if coreqs else None,
            "notes": notes,
        }
        courses.append(c)
        if cid in conditional:
            c["majorDependentPrereqs"] = True

    # An override settles its course's parse warnings, but never hides a course that can't unlock.
    warnings = [w for w in warnings if w.split(":", 1)[0] not in overrides] + unreachable
    return {"catalogYear": config.CATALOG_YEAR, "source": source(meta.get("level", "undergraduate")),
            "program": meta["program"], "choices": meta["choices"], "lessCommon": meta.get("lessCommon", []), "courses": courses}, warnings


def catalog_get_raw(level: str = "undergraduate", directory: Path | None = None) -> Callable[[str], RawCourse]:
    """Look courses up in the saved listing PDFs for `level` (catalog/<level>/); a missing id raises KeyError."""
    from .catalog_pdf import load_catalog

    return load_catalog(directory or config.catalog_pdf_dir(level), config.catoid(level)).__getitem__


def level_get_raw(level: str, source: str = "snapshot", data_dir: Path | None = None) -> Callable[[str], RawCourse]:
    """Look a course up in `level` first, then in the other level; KeyError if neither has it.
    source is "snapshot" (catalog-courses.json under data_dir, a level without one is skipped) or "pdf" (listing
    PDFs saved by hand in data_dir's catalog/<level>/)."""
    if source not in ("pdf", "snapshot"):
        raise ValueError(f"unknown catalog source {source!r}; expected 'pdf' or 'snapshot'")
    levels = [level] + [l for l in config.CATALOGS if l != level]
    tables: list = []
    for lv in levels:
        if source == "snapshot":
            from .snapshot import load_courses
            try:
                tables.append(load_courses(lv, data_dir or config.DATA_DIR).__getitem__)
            except FileNotFoundError:
                continue
        else:
            try:
                tables.append(catalog_get_raw(lv, Path(data_dir) / "catalog" / lv if data_dir else None))
            except ValueError:  # level not set up (no catoid)
                continue

    def get_raw(cid: str) -> RawCourse:
        for table in tables:
            try:
                return table(cid)
            except KeyError:
                continue
        raise KeyError(cid)

    return get_raw


def _report(warnings: list[str], errors: list[str], notes: list[str] | None = None) -> str:
    lines = [f"# Build report — {config.CATALOG_YEAR}", ""]
    if errors:
        lines += ["## Validation errors", "", *[f"- {e}" for e in errors], ""]
    lines += ["## Warnings needing review", ""]
    if not warnings:
        lines.append("None.")
    by_course: dict[str, list[str]] = {}
    for w in warnings:
        cid, msg = w.split(": ", 1)
        by_course.setdefault(cid, []).append(msg)
    for cid in sorted(by_course):
        lines.append(f"- **{cid}**")
        lines += [f"  - {m}" for m in by_course[cid]]
    if notes:
        lines += ["", "## Notes", "", *[f"- {n}" for n in notes]]
    return "\n".join(lines) + "\n"


def major_report(warnings: list[str], errors: list[str], notes: list[str],
                 draft_warnings: list[str], left_out: list[str]) -> str:
    text = _report(warnings, errors, notes)
    if draft_warnings:
        text += "\n## Drafting warnings\n\n" + "".join(f"- {w}\n" for w in draft_warnings)
    if left_out:
        text += "\n## Left out on purpose\n\n" + "".join(f"- {x}\n" for x in left_out)
    return text


def program_colleges(data_dir: Path) -> dict[tuple[int, int], str]:
    """(catoid, poid) -> the picker's college name, from each level's snapshot programs.json."""
    out: dict[tuple[int, int], str] = {}
    for level in config.CATALOGS:
        f = data_dir / "catalog" / level / "programs.json"
        if f.exists():
            snap = json.loads(f.read_text(encoding="utf-8"))
            for p in snap.get("programs", []):
                out[(snap.get("catoid", config.catoid(level)), p["poid"])] = config.college_name(p.get("college", ""))
    return out


def program_college(spec: dict, mid: str, colleges: dict) -> str:
    if "catoid" in spec and "poid" in spec:
        key = spec["catoid"], spec["poid"]
    else:
        key = next((key for key, name in config.KNOWN_PROGRAM_IDS.items() if name == mid), None)
    return colleges.get(key, config.OTHER_COLLEGE)


def build_major(folder: Path, source: str = "snapshot", data_dir: Path | None = None,
                get_raw_for: Callable[[str], Callable[[str], RawCourse]] | None = None, *,
                college: str | None = None):
    """Build one major from its program.json: the one path shared by the build CLI and publish.
    Unchecked majors build with auto=True. Returns (spec, dataset, warnings, errors, notes); the spec's
    draftWarnings count as unresolved warnings for the caller (they hold a major) but stay in spec."""
    spec = json.loads((folder / "program.json").read_text(encoding="utf-8"))
    if "level" not in spec:
        raise ValueError(f"{folder.name}/program.json needs \"level\": one of {sorted(config.CATALOGS)}")
    level, checked = spec["level"], bool(spec.get("checked"))
    meta = {"program": spec["program"], "choices": spec["choices"], "lessCommon": spec.get("lessCommon", []),
            "level": level}
    get_raw = get_raw_for(level) if get_raw_for else level_get_raw(level, source, data_dir)
    if college is None:
        college = program_college(spec, folder.name, program_colleges(data_dir or config.DATA_DIR))
    notes: list[str] = []
    dataset, warnings = build_dataset(spec["courses"], get_raw, load_overrides(level, data_dir), meta,
                                      auto=not checked, notes_out=notes, college=college)
    dataset["checked"] = checked
    return spec, dataset, warnings, validate_dataset(dataset), notes


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(prog="python -m owlpath_pipeline.build")
    ap.add_argument("program", choices=config.programs(), help="which major to build, e.g. bs-cs")
    ap.add_argument("--draft", action="store_true", help="write output even with unresolved warnings")
    ap.add_argument("--from-pdfs", action="store_true", help="read courses from listing PDFs saved by hand instead of the catalog snapshot")
    ap.add_argument("--accept-checked", action="store_true",
                    help="write a checked major's changed build (only after the user's OK)")
    args = ap.parse_args(argv)

    out = config.program_dir(args.program)
    try:
        spec, dataset, warnings, errors, notes = build_major(out, "pdf" if args.from_pdfs else "snapshot")
    except ValueError as e:
        if "needs \"level\"" in str(e):
            raise SystemExit(str(e))
        raise
    draft_warnings = spec.get("draftWarnings", [])
    unresolved = len(warnings) + len(draft_warnings)

    # Never write a dataset that fails validation, and never replace the reviewed
    # one with output that still has unresolved warnings unless --draft is given.
    path = out / "courses.json"
    text = json.dumps(dataset, sort_keys=True, indent=2) + "\n"
    # Like publish: a checked major's reviewed courses.json changes only with --accept-checked.
    held_checked = (spec.get("checked") is True and path.exists() and path.read_text() != text
                    and not args.accept_checked)
    if not errors and (args.draft or not unresolved) and not held_checked:
        path.write_text(text)
    (out / "build-report.md").write_text(major_report(warnings, errors, notes, draft_warnings,
                                                       spec.get("leftOut", [])))
    print(f"{len(dataset['courses'])} courses, {unresolved} unresolved warnings, {len(errors)} validation errors")
    if held_checked:
        print(f"{args.program} is checked and this build changes its courses.json; not written. "
              f"Rerun with --accept-checked after the user's OK.")
        return 1
    if errors or (unresolved and not args.draft):
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
