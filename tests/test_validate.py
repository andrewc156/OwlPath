from owlpath_pipeline.validate import validate_dataset


def course(id, prereqs=None, coreqs=None, groups=("major-required",)):
    return {
        "id": id, "title": "t", "credits": "3", "description": "d",
        "catalogYear": "2026-2027", "catalogUrl": "https://catalog.kennesaw.edu/",
        "groups": list(groups), "prereqs": prereqs, "coreqs": coreqs, "notes": [],
    }


PROGRAM = {"id": "bs-cs", "name": "BS Computer Science", "filters": [{"label": "AI", "groups": ["conc-ai"]}]}


def dataset(courses, choices=()):
    return {"catalogYear": "2026-2027", "source": "test", "program": PROGRAM,
            "choices": [list(c) for c in choices], "courses": courses}


def test_valid_dataset_has_no_errors():
    data = dataset([course("CSE 1321"), course("CSE 1321L"),
                    course("CSE 1322", prereqs={"and": [{"course": "CSE 1321", "minGrade": "B"}, "CSE 1321L"]})])
    assert validate_dataset(data) == []


def test_string_leaf_is_a_course_reference():
    data = dataset([course("CS 3305", prereqs={"or": ["MATH 2345", {"external": "CSE 2300"}]})])
    assert any("MATH 2345" in e and "unknown" in e for e in validate_dataset(data))


def test_object_leaf_with_default_grade_is_error():
    data = dataset([course("CSE 1321"), course("CSE 1322", prereqs={"course": "CSE 1321", "minGrade": "C"})])
    assert any("short form" in e for e in validate_dataset(data))


def test_dangling_course_reference_is_error():
    data = dataset([course("CSE 1322", prereqs="CSE 1321")])
    assert any("CSE 1321" in e and "unknown" in e for e in validate_dataset(data))


def test_external_reference_need_not_exist():
    data = dataset([course("CS 3305", prereqs={"or": [{"external": "MTRE 2610"}, {"external": "CPE 3000"}]})])
    assert validate_dataset(data) == []


def test_prereq_cycle_is_error():
    data = dataset([course("CS 1000", prereqs="CS 2000"), course("CS 2000", prereqs="CS 1000")])
    assert any("cycle" in e for e in validate_dataset(data))


def test_mutual_corequisites_are_allowed():
    data = dataset([course("CSE 1321", coreqs="CSE 1321L"), course("CSE 1321L", coreqs="CSE 1321")])
    assert validate_dataset(data) == []


def test_schema_violation_is_error():
    bad = course("CS 3305"); bad["groups"] = ["not-a-group"]
    assert validate_dataset(dataset([bad])) != []


def test_missing_program_block_is_error():
    d = dataset([course("CSE 1321")])
    del d["program"]
    assert validate_dataset(d)


def test_choice_with_unknown_course_is_error():
    d = dataset([course("CSE 1321")], choices=[("CSE 1321", "ZZZ 9999")])
    assert "choices: unknown course ZZZ 9999" in validate_dataset(d)


def test_choice_needs_two_courses():
    d = dataset([course("CSE 1321")], choices=[("CSE 1321",)])
    assert validate_dataset(d)


def test_choice_validates_course_references_inside_a_sequence():
    d = dataset([course("AA 1000"), course("AA 2000"), course("BB 1000")],
                choices=[(["AA 1000", "AA 2000"], "BB 1000")])
    assert validate_dataset(d) == []
    d["choices"][0][0][1] = "ZZ 9999"
    assert validate_dataset(d) == ["choices: unknown course ZZ 9999"]


def less_common(hidden, choices, courses):
    return {**dataset(courses, choices=choices), "lessCommon": list(hidden)}


def test_less_common_inside_or_is_valid():
    d = less_common(["BB 1000"], [("AA 1000", "BB 1000")],
                    [course("AA 1000"), course("BB 1000"), course("CC 2000", prereqs={"or": ["AA 1000", "BB 1000"]})])
    assert validate_dataset(d) == []


def test_less_common_must_be_in_a_choice_with_a_shown_option():
    d = less_common(["BB 1000"], [], [course("AA 1000"), course("BB 1000")])
    assert "lessCommon: BB 1000 needs an either/or requirement with a shown option" in validate_dataset(d)
    d = less_common(["AA 1000", "BB 1000"], [("AA 1000", "BB 1000")], [course("AA 1000"), course("BB 1000")])
    assert validate_dataset(d)


def test_less_common_cannot_be_a_required_prereq():
    d = less_common(["BB 1000"], [("AA 1000", "BB 1000")],
                    [course("AA 1000"), course("BB 1000"),
                     course("CC 2000", prereqs={"and": [{"course": "BB 1000", "minGrade": "B"}, "AA 1000"]})])
    assert "lessCommon: BB 1000 is a required prereq of CC 2000, so it can't be hidden" in validate_dataset(d)


def test_hidden_sequence_member_needs_a_fully_shown_alternative():
    d = less_common(["AA 2000"], [(["AA 1000", "AA 2000"], "BB 1000")],
                    [course("AA 1000"), course("AA 2000"), course("BB 1000")])
    assert validate_dataset(d) == []
    d["lessCommon"].append("BB 1000")
    assert len(validate_dataset(d)) == 2


def test_less_common_unknown_course_is_error():
    d = less_common(["ZZZ 9999"], [], [course("AA 1000")])
    assert "lessCommon: unknown course ZZZ 9999" in validate_dataset(d)


def test_concentration_groups_follow_pattern():
    ok = course("CS 3305", groups=("conc-cyber-and-network-security",))
    assert validate_dataset(dataset([ok])) == []
    bad = course("CS 3306", groups=("Conc AI",))
    assert validate_dataset(dataset([bad])) != []


def test_catalog_url_must_be_a_ksu_catalog_link():
    # The link feeds an href in the app, so it must point at the KSU catalog.
    for url in ("javascript:alert(1)", "https://evil.example/", "http://catalog.kennesaw.edu/x",
                "https://catalog.kennesaw.edu.evil.example/"):
        bad = course("CS 3305")
        bad["catalogUrl"] = url
        assert any("catalogUrl" in e for e in validate_dataset(dataset([bad]))), url
    ok = course("CS 3305")
    ok["catalogUrl"] = "https://catalog.kennesaw.edu/preview_course_nopop.php?catoid=84&coid=1"
    assert validate_dataset(dataset([ok])) == []
