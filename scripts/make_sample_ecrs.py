"""Fill every ECR template with made-up learners, so the results can be checked in Excel.

    python3 scripts/make_sample_ecrs.py [output folder]     (default: sample-output)

Each .xlsx is saved next to the .json payload that produced it. The data is the same on every run.
"""

import json
import random
import sys
from pathlib import Path

from update_ecr import OTHER_ELECTIVE, generate_ecr, load_map

BOYS = ["Abad, Marco", "Bautista, Joel Reyes", "Castro, Paolo", "Domingo, Rafael Cruz", "Estrada, Nico", "Flores, Andres Lim"]
GIRLS = ["Garcia, Ana", "Hernandez, Bea Santos", "Ignacio, Carla", "Jimenez, Diana Cruz", "Lopez, Ella", "Peña, Faith Ramos"]
MISSING, FAILING = "L2", "L9"  # one learner with missed work, one with low scores

SCHOOL = {"region": "Region V", "division": "Sample Division", "schoolId": "123456", "schoolName": "Sample School"}
SHS = {**SCHOOL, "schoolYearStart": 2026, "teacher": "Sample Teacher", "section": "Diamond"}
GRADES_2_TO_10 = {**SCHOOL, "schoolYear": "2026-2027", "schoolHead": "Sample Principal", "teacher": "Sample Teacher", "section": "Sampaguita"}
ADVISER = {
    **SCHOOL,
    "schoolYear": "2026-2027",
    "schoolHead": "Sample Principal",
    "municipality": "Sample City",
    "district": "Sample District",
    "adviser": "Sample Adviser",
    "section": "Sampaguita",
}
SF9 = {
    "sf9Learner": BOYS[0],
    "paceLearner": BOYS[0],
    "sf9Region": "Region V",
    "sf9Division": "SCHOOLS DIVISION OFFICE OF SAMPLE DIVISION",
    "sf9District": "Sample District",
    "sf9Municipality": "Sample City, Sample Province",
    "sf9School": "SAMPLE SCHOOL",
    "sf9SchoolYear": "School Year 2026-2027",
    "sf9AdviserName": "Sample Adviser",
    "sf9SchoolHeadName": "Sample Principal",
}
ELECTIVE = {
    "subjectCategory": "SSHS - ACADEMIC",
    "cluster": OTHER_ELECTIVE,
    "otherElective": "Sample Robotics Elective",
    "weightWrittenWorks": 0.25,
    "weightPerformanceTasks": 0.5,
    "weightExaminations": 0.25,
    "weightSummative1": 0.3,
    "weightSummative2": 0.3,
    "weightTermExam": 0.4,
    "otherTerms": 2,
    "otherTermBlock": "FIRST TERM",
    "otherUnits": 2,
}

# file name: (template, meta, terms taught)
SAMPLES = {
    "shs_core_3_terms": (
        "ecr_shs_v26",
        {**SHS, "gradeLevel": 11, "subjectCategory": "SSHS - CORE", "cluster": "CORE", "subject": "General Science"},
        [1, 2, 3],
    ),
    "shs_1_term_subject": (
        "ecr_shs_v26",
        {
            **SHS,
            "gradeLevel": 12,
            "subjectCategory": "SSHS - ACADEMIC",
            "cluster": "ARTS, SOCIAL SCIENCES, AND HUMANITIES",
            "subject": "Contemporary Literature 1",
            "termBlock": "SECOND TERM",
        },
        [2],
    ),
    "shs_other_elective_2_terms": ("ecr_shs_v26", {**SHS, "gradeLevel": 11, **ELECTIVE}, [1, 2]),
    "grades_2_to_10_core": ("ecr_2to10_v26_core", {**GRADES_2_TO_10, "subject": "Science", "gradeLevel": 7}, [1, 2, 3]),
    "grades_2_to_10_epp_tle": ("ecr_2to10_v26_epp_tle", {**GRADES_2_TO_10, "subject": "TLE", "gradeLevel": 8}, [1, 2, 3]),
    "grades_2_to_10_gmrc_ep": ("ecr_2to10_v26_gmrc_ep", {**GRADES_2_TO_10, "subject": "GMRC", "gradeLevel": 4}, [1, 2, 3]),
    "grades_2_to_10_mapeh": ("ecr_2to10_v26_mapeh", {**GRADES_2_TO_10, "subject": "MAPEH", "gradeLevel": 9}, [1, 2, 3]),
    "kinder": ("ecr_kinder_v26", {**ADVISER, "gradeLevel": "Kinder"}, [1, 2, 3]),
    "grade_1": ("ecr_grade1_v26", {**ADVISER, "gradeLevel": 1, **SF9}, [1, 2, 3]),
}

HPS = {"written": [10, 15, 20], "performance": [30, 50], "examinations": [30, 30, 50]}


def learners(birth_year):
    people = [(name, "M") for name in BOYS] + [(name, "F") for name in GIRLS]
    result = []
    for number, (name, sex) in enumerate(people, 1):
        last, given = name.split(", ")
        result.append(
            {
                "key": f"L{number}",
                "lastName": last,
                "firstName": given,
                "sex": sex,
                "lrn": f"{900000000000 + number}",
                "birthdate": f"{birth_year}-{number:02d}-15",
            }
        )
    return result


def sample_scores(grid, people, rng):
    kinds = {c["key"]: next(HPS[k] for k in HPS if c["key"].startswith(k)) for c in grid["components"]}
    scores = {}
    for person in people:
        low, high = (0.3, 0.5) if person["key"] == FAILING else (0.7, 1)
        scores[person["key"]] = {name: [round(h * rng.uniform(low, high)) for h in hps] for name, hps in kinds.items()}
    first = next(iter(kinds))
    scores[MISSING][first][1] = None
    return {"hps": kinds, "scores": scores}


def sample_values(grid, people, rng):
    if grid["kind"] == "ratings":
        pick = lambda column: rng.choice(grid["options"])
    elif grid["kind"] == "daysPresent":
        pick = lambda column: rng.randint(4, 6)
    elif grid["id"] == "remarks":
        pick = lambda column: "Sample remark"
    else:
        pick = lambda column: f"Sample term {grid['term']} note: {column['label'].split(' (')[0].lower()}."
    return {"values": {p["key"]: {c["key"]: pick(c) for c in grid["columns"]} for p in people}}


def build_payload(template, meta, terms):
    rng = random.Random(template)
    people = learners({"ecr_kinder_v26": 2021, "ecr_grade1_v26": 2020}.get(template, 2010))
    sheets = {}
    for grid in load_map(template)["grids"]:
        if grid.get("term") in terms or "term" not in grid:
            make = sample_scores if grid["kind"] == "scores" else sample_values
            sheets[grid["id"]] = make(grid, people, rng)
    return {"template": template, "meta": meta, "learners": people, "sheets": sheets}


def main():
    folder = Path(sys.argv[1] if len(sys.argv) > 1 else "sample-output")
    folder.mkdir(parents=True, exist_ok=True)
    for name, sample in SAMPLES.items():
        payload = build_payload(*sample)
        (folder / f"{name}.json").write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding="utf-8")
        report = generate_ecr(payload, folder / f"{name}.xlsx")
        print(f"{name}.xlsx: {report['filledCells']} cells filled", *report["warnings"], sep="\n  ")


if __name__ == "__main__":
    main()
