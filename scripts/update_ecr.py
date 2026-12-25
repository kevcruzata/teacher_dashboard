"""Fill a DepEd E-Class Record template from a JSON payload.

Cell positions come from public/templates/maps/<template>.json; none are written here.
Values are patched straight into the sheet XML, so logos, dropdowns and formulas stay
exactly as they are in the template. Uses the standard library only.

    python3 scripts/update_ecr.py payload.json output.xlsx

Payload:
    {
      "template": "ecr_shs_v26",
      "meta": {"<field id from the map>": value},
      "learners": [{"key": "L1", "lastName": "", "firstName": "", "sex": "M", "lrn": "", "birthdate": "2020-05-01"}],
      "sheets": {
        "<score grid id>": {
          "hps": {"writtenWorks": [20, 25]},
          "scores": {"L1": {"writtenWorks": [18, null]}}
        },
        "<other grid id>": {"values": {"L1": {"<column key>": value}}}
      }
    }

Lists are in column order, and null leaves the cell empty.
"""

import datetime
import hashlib
import io
import json
import re
import sys
import zipfile
from pathlib import Path
from xml.sax.saxutils import escape, unescape

TEMPLATES = Path(__file__).resolve().parent.parent / "public" / "templates"
OTHER_ELECTIVE = "OTHER ELECTIVE / SPECIAL CURRICULAR PROGRAM"
TERM_BLOCKS = ["FIRST TERM", "SECOND TERM", "THIRD TERM"]
SEXES = {"M": "male", "F": "female"}

ROW = re.compile(r"<row\b[^>]*?/>|<row\b[^>]*>.*?</row>", re.S)
CELL = re.compile(r"<c\b[^>]*?/>|<c\b[^>]*>.*?</c>", re.S)
CONTROL_CHARS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


class PayloadError(ValueError):
    """The payload cannot be written safely. 'errors' lists every problem found."""

    def __init__(self, errors):
        self.errors = errors
        super().__init__("\n".join(f"- {error}" for error in errors))


def is_blank(value):
    return value is None or value == ""


def is_number(value, whole=False):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return False
    return not whole or value == int(value)


# --- Payload to cells ---------------------------------------------------------


class Filler:
    """Checks a payload against a template map and collects the cells to write."""

    def __init__(self, template_map, payload):
        self.map = template_map
        self.payload = payload
        self.meta = payload.get("meta", {})
        self.cells = {}  # {sheet: {cell: value}}
        self.errors = []
        self.warnings = []
        self.positions = {}  # {learner key: (sex, index)}
        self.catalog_entry = None
        self.terms = {1, 2, 3}

    def run(self):
        if "subjectCatalog" in self.map:
            self.check_subject()
        self.fill_fields()
        self.fill_roster()
        self.fill_grids()
        if self.errors:
            raise PayloadError(self.errors)
        return self.cells

    def put(self, sheet, cell, value):
        if not is_blank(value):
            self.cells.setdefault(sheet, {})[cell] = value

    # Senior High School subjects

    @property
    def is_elective(self):
        return self.meta.get("cluster") == OTHER_ELECTIVE

    def check_subject(self):
        """Match the subject to the catalog and work out which terms it is taught in."""
        meta = self.meta
        if self.is_elective:
            count = meta.get("otherTerms")
            block = meta.get("otherTermBlock")
            self.check_elective_weights()
        else:
            same_subject = [
                entry
                for entry in self.map["subjectCatalog"]
                if (entry["category"], entry["cluster"], entry["subject"])
                == (meta.get("subjectCategory"), meta.get("cluster"), meta.get("subject"))
            ]
            if not same_subject:
                self.errors.append(
                    "subjectCategory, cluster and subject do not match the catalog: "
                    f"{meta.get('subjectCategory')!r}, {meta.get('cluster')!r}, {meta.get('subject')!r}"
                )
                return
            self.catalog_entry = same_subject[0]
            offering = next(
                (o for o in self.catalog_entry["offerings"] if o["gradeLevel"] == meta.get("gradeLevel")), None
            )
            if not offering:
                self.errors.append(f"{meta['subject']} is not offered in Grade {meta.get('gradeLevel')}")
                return
            count = offering["terms"]
            block = meta.get("termBlock")

        self.term_count = count
        if count in (1, 2) and block in TERM_BLOCKS:
            first = TERM_BLOCKS.index(block) + 1
            if first + count > 4:
                self.errors.append("A 2-term subject cannot start in the THIRD TERM")
            self.terms = set(range(first, first + count))

    def check_elective_weights(self):
        parts = [self.meta.get(k) for k in ("weightWrittenWorks", "weightPerformanceTasks", "weightExaminations")]
        split = [self.meta.get(k) for k in ("weightSummative1", "weightSummative2", "weightTermExam")]
        groups = [("Component weights", parts)]
        if parts[2]:
            groups.append(("Exam split", split))
        for label, group in groups:
            numbers = [value or 0 for value in group]
            if not all(is_number(value) and 0 <= value <= 1 for value in numbers):
                self.errors.append(f"{label} must be fractions from 0 to 1")
            elif abs(sum(numbers) - 1) > 0.0001:
                self.errors.append(f"{label} must total 1 (100%), but total {sum(numbers):g}")

    def applies(self, rule):
        """Whether a conditional field ('requiredWhen' in the map) is needed."""
        partial = getattr(self, "term_count", None) in (1, 2)
        return {
            "catalogSubject": not self.is_elective,
            "partialYearSubject": not self.is_elective and partial,
            "otherElective": self.is_elective,
            "partialYearElective": self.is_elective and partial,
            "electiveWithExams": self.is_elective and bool(self.meta.get("weightExaminations")),
        }[rule]

    def component_in_use(self, component, index):
        """Whether the subject has this exam at all. Only SHS subjects vary."""
        if component["key"] != "examinations" or "subjectCatalog" not in self.map:
            return True
        if self.is_elective:
            weights = [self.meta.get(k) for k in ("weightSummative1", "weightSummative2", "weightTermExam")]
            return bool(self.meta.get("weightExaminations")) and bool(weights[index])
        if not self.catalog_entry:
            return True
        weights = self.catalog_entry["weights"]
        split = [weights["summativeTest1"], weights["summativeTest2"], weights["termExam"]]
        return bool(weights["examinations"]) and bool(split[index])

    # Single cells

    def fill_fields(self):
        known = {field["id"] for field in self.map["fields"]}
        for name in self.meta:
            if name not in known:
                self.errors.append(f"meta.{name} is not a field in this template")

        for field in self.map["fields"]:
            name, value = field["id"], self.meta.get(field["id"])
            needed = self.applies(field["requiredWhen"]) if "requiredWhen" in field else field["required"]
            if is_blank(value):
                if needed:
                    self.errors.append(f"meta.{name} is required ({field['label']})")
                continue
            if "requiredWhen" in field and not needed:
                self.warnings.append(f"meta.{name} was ignored: it does not apply to this subject")
                continue
            if "options" in field and value not in field["options"]:
                self.errors.append(f"meta.{name} must be one of {field['options']}, not {value!r}")
            elif field["type"] in ("integer", "number", "percent"):
                if not is_number(value, whole=field["type"] == "integer") or value < 0:
                    self.errors.append(f"meta.{name} must be a number, not {value!r}")
            self.put(field["sheet"], field["cell"], value)

    # Learners

    def full_name(self, learner):
        if learner.get("name"):
            return learner["name"].strip()
        given = " ".join(learner[k].strip() for k in ("firstName", "middleName", "nameExt") if learner.get(k))
        return f"{(learner.get('lastName') or '').strip()}, {given}" if given and learner.get("lastName") else ""

    def fill_roster(self):
        roster = self.map["roster"]
        counts = {"male": 0, "female": 0}
        names, lrns = set(), set()
        for number, learner in enumerate(self.payload.get("learners", []), 1):
            key = learner.get("key")
            where = f"Learner {key or number}"
            sex = SEXES.get(learner.get("sex"))
            name = self.full_name(learner)
            if not key or key in self.positions:
                self.errors.append(f"{where}: 'key' is missing or repeated")
                continue
            if not sex:
                self.errors.append(f"{where}: sex must be 'M' or 'F'")
                continue
            if not name:
                self.errors.append(f"{where}: name is missing")
            index = counts[sex]
            counts[sex] += 1
            self.positions[key] = (sex, index)
            if index >= roster["capacityPerSex"]:
                continue  # reported once below

            values = {"name": name}
            if "lrn" in roster[sex]:
                lrn = str(learner.get("lrn") or "")
                if not re.fullmatch(r"\d{12}", lrn):
                    self.errors.append(f"{where}: LRN must have 12 digits")
                elif lrn in lrns:
                    self.errors.append(f"{where}: LRN {lrn} is used twice")
                lrns.add(lrn)
                values["lrn"] = lrn
            if "birthdate" in roster[sex]:
                try:
                    born = datetime.date.fromisoformat(learner.get("birthdate") or "")
                    values["birthdate"] = (born - datetime.date(1899, 12, 30)).days
                except ValueError:
                    self.errors.append(f"{where}: birthdate must look like 2020-05-01")
            if name in names:
                self.warnings.append(f"{where}: another learner has the same name")
            names.add(name)
            for part, value in values.items():
                self.put(roster["sheet"], f"{roster[sex][part]}{roster['rows']['startRow'] + index}", value)

        for sex, count in counts.items():
            if count > roster["capacityPerSex"]:
                self.errors.append(f"{count} {sex} learners, but this template holds {roster['capacityPerSex']}")
        for field in ("sf9Learner", "paceLearner"):
            if self.meta.get(field) and self.meta[field] not in names:
                self.errors.append(f"meta.{field}: {self.meta[field]!r} is not in the class list")

    # Scores, ratings, narratives and attendance

    def fill_grids(self):
        grids = {grid["id"]: grid for grid in self.map["grids"]}
        for grid_id, data in self.payload.get("sheets", {}).items():
            grid = grids.get(grid_id)
            if not grid:
                self.errors.append(f"sheets.{grid_id} is not in this template")
            elif "subjectCatalog" in self.map and grid["term"] not in self.terms:
                self.errors.append(f"sheets.{grid_id}: this subject is not taught in term {grid['term']}")
            elif grid["kind"] == "scores":
                self.fill_scores(grid, data)
            else:
                self.fill_values(grid, data)

    def learner_row(self, grid, key):
        if key not in self.positions:
            self.errors.append(f"sheets.{grid['id']}: learner {key!r} is not in the class list")
            return None
        sex, index = self.positions[key]
        rows = grid["learnerRows"][sex]
        row = rows["startRow"] + index
        return row if row <= rows["endRow"] else None

    def fill_scores(self, grid, data):
        components = {component["key"]: component for component in grid["components"]}
        whole = grid["scoreType"] == "integer"
        limits = {}

        def slots(values_by_component, where):
            for name, values in values_by_component.items():
                if name not in components:
                    self.errors.append(f"{where}: unknown component {name!r}")
                    continue
                columns = components[name]["columns"]
                if len(values) > len(columns):
                    self.errors.append(f"{where}.{name}: {len(values)} entries, but there are {len(columns)} columns")
                for index, (value, column) in enumerate(zip(values, columns)):
                    if value is not None:
                        yield f"{where}.{name}[{index + 1}]", components[name], index, column, value

        for where, component, index, column, value in slots(data.get("hps", {}), f"{grid['id']}.hps"):
            if not is_number(value, whole=True) or not 0 < value <= grid.get("hpsMax", float("inf")):
                self.errors.append(f"{where}: {value!r} is not a valid highest possible score")
            elif not self.component_in_use(component, index):
                self.errors.append(f"{where}: this subject has no {column['label']}")
            else:
                limits[column["col"]] = value
                self.put(grid["sheet"], column["hpsCell"], value)

        for key, scores in data.get("scores", {}).items():
            row = self.learner_row(grid, key)
            if row is None:
                continue
            for where, _, _, column, value in slots(scores, f"{grid['id']}.{key}"):
                limit = limits.get(column["col"])
                if limit is None:
                    self.errors.append(f"{where}: set the highest possible score first")
                elif not is_number(value, whole) or not 0 <= value <= limit:
                    self.errors.append(f"{where}: {value!r} is not between 0 and {limit}")
                else:
                    self.put(grid["sheet"], f"{column['col']}{row}", value)

    def fill_values(self, grid, data):
        columns = {column["key"]: column for column in grid["columns"]}
        class_days = {}
        if grid["kind"] == "daysPresent":
            prefilled = {f["cell"]: self.meta.get(f["id"], f["prefilled"]) for f in self.map["fields"] if "prefilled" in f}
            class_days = {key: prefilled[column["classDaysCell"]] for key, column in columns.items()}

        for key, values in data.get("values", {}).items():
            row = self.learner_row(grid, key)
            if row is None:
                continue
            for name, value in values.items():
                where = f"{grid['id']}.{key}.{name}"
                if name not in columns:
                    self.errors.append(f"{where}: no such column, or not assessed this term")
                    continue
                if is_blank(value):
                    continue
                if grid["kind"] == "ratings" and value not in grid["options"]:
                    self.errors.append(f"{where}: {value!r} is not one of {grid['options']}")
                elif class_days and not (is_number(value, whole=True) and 0 <= value <= class_days[name]):
                    self.errors.append(f"{where}: {value!r} is not between 0 and {class_days[name]} class days")
                else:
                    self.put(grid["sheet"], f"{columns[name]['col']}{row}", value)


# --- Cells to workbook --------------------------------------------------------


def column_number(cell):
    number = 0
    for letter in re.match(r"[A-Z]+", cell)[0]:
        number = number * 26 + ord(letter) - 64
    return number


def cell_xml(cell, value, style):
    if isinstance(value, (int, float)):
        return f'<c r="{cell}"{style}><v>{value}</v></c>'
    text = escape(CONTROL_CHARS.sub("", str(value)))
    return f'<c r="{cell}"{style} t="inlineStr"><is><t xml:space="preserve">{text}</t></is></c>'


def patch_sheet(xml, values, sheet):
    """Write values into a sheet's XML, keeping each cell's style."""
    by_row = {}
    for cell, value in values.items():
        by_row.setdefault(int(re.search(r"\d+", cell)[0]), {})[cell] = value

    def patch_row(match):
        row_xml = match[0]
        row_values = by_row.pop(int(re.search(r'\br="(\d+)"', row_xml)[1]), None)
        if not row_values:
            return row_xml
        cells = {re.search(r'\br="([A-Z]+\d+)"', c)[1]: c for c in CELL.findall(row_xml)}
        for cell, value in row_values.items():
            old = cells.get(cell, "<c>")
            if "<f" in old:
                raise RuntimeError(f"{sheet}!{cell} holds a formula. The template map is wrong.")
            style = re.search(r'\ss="\d+"', old.split(">")[0])
            cells[cell] = cell_xml(cell, value, style[0] if style else "")
        opening = re.match(r"<row\b[^>]*>", row_xml)[0]
        if opening.endswith("/>"):
            opening = opening[:-2] + ">"
        return opening + "".join(cells[c] for c in sorted(cells, key=column_number)) + "</row>"

    xml = ROW.sub(patch_row, xml)
    if by_row:
        raise RuntimeError(f"{sheet} has no rows {sorted(by_row)}. The template map is wrong.")
    return xml


def sheet_paths(archive):
    """Return {sheet name: path inside the .xlsx}."""
    relations = {}
    for tag in re.findall(r"<Relationship\b[^>]*>", archive.read("xl/_rels/workbook.xml.rels").decode("utf-8")):
        target = re.search(r'\bTarget="([^"]+)"', tag)[1]
        relations[re.search(r'\bId="([^"]+)"', tag)[1]] = target[1:] if target.startswith("/") else f"xl/{target}"
    paths = {}
    for tag in re.findall(r"<sheet\b[^>]*>", archive.read("xl/workbook.xml").decode("utf-8")):
        name = unescape(re.search(r'\bname="([^"]*)"', tag)[1], {"&quot;": '"', "&apos;": "'"})
        paths[name] = relations[re.search(r'\br:id="([^"]+)"', tag)[1]]
    return paths


def recalculate_on_open(workbook_xml):
    """Ask Excel to work out every formula again when the file is opened."""
    return re.sub(
        r"<calcPr\b([^>]*?)(/?)>",
        lambda m: "<calcPr" + re.sub(r'\sfullCalcOnLoad="[^"]*"', "", m[1]) + f' fullCalcOnLoad="1"{m[2]}>',
        workbook_xml,
        count=1,
    )


def fill(template_bytes, template_map, payload):
    """Return (xlsx bytes, report). Raises PayloadError if anything in the payload is wrong."""
    filler = Filler(template_map, payload)
    cells = filler.run()
    output = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(template_bytes)) as source, zipfile.ZipFile(output, "w") as target:
        sheets = {path: name for name, path in sheet_paths(source).items()}
        for item in source.infolist():
            data = source.read(item.filename)
            name = sheets.get(item.filename)
            if name in cells:
                data = patch_sheet(data.decode("utf-8"), cells[name], name).encode("utf-8")
            elif item.filename == "xl/workbook.xml":
                data = recalculate_on_open(data.decode("utf-8")).encode("utf-8")
            target.writestr(item, data, zipfile.ZIP_DEFLATED)
    canonical = json.dumps(payload, sort_keys=True, ensure_ascii=False).encode("utf-8")
    report = {
        "template": template_map["template"],
        "filledCells": sum(len(values) for values in cells.values()),
        "warnings": filler.warnings,
        "payloadHash": hashlib.sha256(canonical).hexdigest(),
    }
    return output.getvalue(), report


def load_map(template):
    if not re.fullmatch(r"\w+", str(template)) or not (TEMPLATES / "maps" / f"{template}.json").exists():
        raise PayloadError([f"Unknown template: {template!r}"])
    return json.loads((TEMPLATES / "maps" / f"{template}.json").read_text(encoding="utf-8"))


def generate_ecr(payload, output_path):
    """Fill the payload's template and save it. Returns the report."""
    template_map = load_map(payload.get("template"))
    data, report = fill((TEMPLATES / template_map["template"]).read_bytes(), template_map, payload)
    Path(output_path).parent.mkdir(parents=True, exist_ok=True)
    Path(output_path).write_bytes(data)
    return report


def main():
    if len(sys.argv) != 3:
        sys.exit("Usage: python3 scripts/update_ecr.py payload.json output.xlsx")
    try:
        report = generate_ecr(json.loads(Path(sys.argv[1]).read_text(encoding="utf-8")), sys.argv[2])
    except PayloadError as error:
        sys.exit(f"Nothing was written. Fix these first:\n{error}")
    print(f"Saved {sys.argv[2]}: {report['filledCells']} cells filled")
    for warning in report["warnings"]:
        print(f"Warning: {warning}")


if __name__ == "__main__":
    main()
