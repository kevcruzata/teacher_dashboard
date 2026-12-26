"""Fill a DepEd E-Class Record template from a JSON payload.

Cell positions come from public/templates/maps/<template>.json; none are written here.
Values are patched straight into the sheet XML, so logos, dropdowns and formulas stay
exactly as they are in the template. The only formatting changed is horizontal alignment:
scores, ratings and attendance are centered, and Input Data entries are left-aligned.
Learner rows that nobody uses are hidden.
Uses the standard library only.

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


# --- Alignment ----------------------------------------------------------------


def input_alignment(template_map):
    """Return {sheet: {cell: 'left' or 'center'}} for every input cell, filled or not."""
    alignment = {}
    roster = template_map["roster"]
    for field in template_map["fields"]:
        if field["sheet"] == roster["sheet"]:
            alignment.setdefault(field["sheet"], {})[field["cell"]] = "left"
    for row in range(roster["rows"]["startRow"], roster["rows"]["endRow"] + 1):
        for sex in ("male", "female"):
            for column in roster[sex].values():
                alignment[roster["sheet"]][f"{column}{row}"] = "left"

    for grid in template_map["grids"]:
        if grid["kind"] == "text":
            continue
        cells = alignment.setdefault(grid["sheet"], {})
        for column in [c for part in grid.get("components", [grid]) for c in part["columns"]]:
            if "hpsCell" in column:
                cells[column["hpsCell"]] = "center"
            for rows in grid["learnerRows"].values():
                for row in range(rows["startRow"], rows["endRow"] + 1):
                    cells[f"{column['col']}{row}"] = "center"
    return alignment


class Styles:
    """Adds aligned copies of existing cell styles to styles.xml."""

    def __init__(self, xml):
        self.xml = xml
        self.section = re.search(r"<cellXfs\b[^>]*>(.*?)</cellXfs>", xml, re.S)
        self.formats = re.findall(r"<xf\b[^>]*?/>|<xf\b[^>]*>.*?</xf>", self.section[1], re.S)
        self.copies = {}

    def aligned(self, style, horizontal):
        """Return the index of a style like 'style', but with this horizontal alignment."""
        key = (style, horizontal)
        if key not in self.copies:
            new = self.align(self.formats[style], horizontal)
            if new == self.formats[style]:
                self.copies[key] = style
            else:
                self.copies[key] = len(self.formats)
                self.formats.append(new)
        return self.copies[key]

    @staticmethod
    def align(xf, horizontal):
        old = re.search(r"<alignment\b([^>]*?)/>", xf)
        attributes = old[1] if old else ""
        if f'horizontal="{horizontal}"' in attributes:
            return xf
        attributes = re.sub(r'\s(?:horizontal|indent)="[^"]*"', "", attributes)
        alignment = f'<alignment horizontal="{horizontal}"{attributes}/>'
        opening = re.match(r"<xf\b[^>]*>", xf)[0]
        body = "" if opening.endswith("/>") else xf[len(opening) : -len("</xf>")]
        attributes = re.sub(r'\sapplyAlignment="[^"]*"', "", opening[3:].rstrip("/>"))
        body = body.replace(old[0], alignment) if old else alignment + body
        return f'<xf{attributes} applyAlignment="1">{body}</xf>'

    def to_xml(self):
        start, end = self.section.span()
        section = f'<cellXfs count="{len(self.formats)}">{"".join(self.formats)}</cellXfs>'
        return self.xml[:start] + section + self.xml[end:]


# --- Unused rows --------------------------------------------------------------


def unused_rows(template_map, positions):
    """Return {sheet: rows after the last boy and after the last girl}, for every sheet that lists the class."""
    counts = {sex: sum(1 for listed, _ in positions.values() if listed == sex) for sex in SEXES.values()}
    unused = {}
    for listed in template_map["grids"] + template_map.get("computedRosters", []):
        rows = unused.setdefault(listed["sheet"], set())
        for sex, block in listed["learnerRows"].items():
            rows.update(range(block["startRow"] + counts[sex], block["endRow"] + 1))
    return unused


def unused_roster_rows(xml, template_map, positions):
    """The same for the class list. School details sit beside its first rows, so those rows stay."""
    roster = template_map["roster"]
    number_column = min(column_number(column) for column in roster["male"].values()) - 1
    first, last = roster["rows"]["startRow"], roster["rows"]["endRow"]
    used = first - 1 + max([index + 1 for _, index in positions.values()], default=0)
    for row_xml in ROW.findall(xml):
        row = int(re.search(r'\br="(\d+)"', row_xml)[1])
        if first <= row <= last:
            for cell in CELL.findall(row_xml):
                if re.search(r"<v>|<f|<is>", cell) and column_number(re.search(r'\br="([A-Z]+)', cell)[1]) < number_column:
                    used = max(used, row)
    for start_column, start, end in re.findall(r'<mergeCell ref="([A-Z]+)(\d+):[A-Z]+(\d+)"', xml):
        if column_number(start_column) < number_column and int(start) <= last:
            used = max(used, min(int(end), last))
    return set(range(used + 1, last + 1))


def hide_rows(xml, rows):
    """Hide rows instead of deleting them: every formula and the file's layout stay as DepEd made them,
    and a learner who joins later still has a row. Hidden rows are not printed."""

    def hide(match):
        opening = match[0]
        if int(re.search(r'\br="(\d+)"', opening)[1]) not in rows:
            return opening
        return re.sub(r'\shidden="[^"]*"', "", opening).replace("<row", '<row hidden="1"', 1)

    return re.sub(r"<row\b[^>]*>", hide, xml)


# --- Report cards -------------------------------------------------------------


def repair_lookups(xml, corrections):
    """Point the card's lookups at the right cells, and leave an empty cell empty.
    Excel shows an empty cell it looks up as 0, which reads as a real 0 on a report card."""

    def repair(match):
        cell = match[0]
        found = re.search(r"<f\b[^>]*?(?:/>|>(.*?)</f>)", cell, re.S)
        if not found:
            return cell
        opening = cell.split(">")[0]
        ref = re.search(r'\br="([A-Z]+\d+)"', opening)[1]
        formula = escape(corrections[ref]) if ref in corrections else found[1]
        if not formula or (ref not in corrections and "VLOOKUP(" not in formula):
            return cell
        if formula.startswith("VLOOKUP("):
            formula = f'IF({formula}="","",{formula})'
        opening = re.sub(r'\st="[^"]*"', "", opening)
        return f"{opening}><f>{formula}</f></c>"

    return CELL.sub(repair, xml)


def quoted(text):
    """Text inside a formula. Excel allows 255 characters."""
    return '"' + CONTROL_CHARS.sub("", str(text))[:250].replace('"', '""') + '"'


def fill_certificate(xml, cells, certificate, names):
    """The transfer certificate on the SF9. The two grades are the same for the class. A transfer belongs to
    one learner, so those lines are formulas that follow the learner chosen on the sheet."""
    new = {}
    for part, label in (("admittedTo", "Admitted to Grade: "), ("eligibleFor", "Eligible for Admission to Grade: ")):
        if not is_blank(certificate.get(part)):
            font = '<rPr><rFont val="Bookman Old Style"/><color rgb="FF000000"/><sz val="10"/>'
            value = escape(CONTROL_CHARS.sub("", str(certificate[part])))
            new[cells[part]] = ' t="inlineStr"', (
                f'<is><r>{font}</rPr><t xml:space="preserve">{label}</t></r>'
                f'<r>{font}<u/></rPr><t xml:space="preserve">  {value}  </t></r></is>'
            )
    transfers = [t for t in certificate.get("transfers", []) if t["learner"] in names]
    if len(transfers) > 60:  # Excel nests 64 IFs at most
        raise PayloadError(["The report card holds at most 60 transfers"])
    if transfers:
        admitted = quoted("Admitted in: _____________ Date: __________")
        head = quoted("_" * 28)
        for t in reversed(transfers):
            chosen = f"{cells['learnerCell']}={quoted(names[t['learner']])}"
            line = f"Admitted in: {t.get('school') or '_____________'}   Date: {t.get('date') or '__________'}"
            admitted = f"IF({chosen},{quoted(line)},{admitted})"
            head = f"IF({chosen},{quoted(t.get('schoolHead') or '_' * 28)},{head})"
        new[cells["admittedIn"]] = "", f"<f>{escape(admitted)}</f>"
        new[cells["schoolHead"]] = "", f"<f>{escape(head)}</f>"

    def write(match):
        opening = match[0].split(">")[0].rstrip("/")
        ref = re.search(r'\br="([A-Z]+\d+)"', opening)[1]
        if ref not in new:
            return match[0]
        kind, content = new[ref]
        opening = re.sub(r'\st="[^"]*"', "", opening)
        return f"{opening}{kind}>{content}</c>"

    return CELL.sub(write, xml)


# --- Cells to workbook --------------------------------------------------------


def column_number(cell):
    number = 0
    for letter in re.match(r"[A-Z]+", cell)[0]:
        number = number * 26 + ord(letter) - 64
    return number


def cell_xml(cell, value, style):
    if value is None:
        return f'<c r="{cell}"{style}/>'
    if isinstance(value, (int, float)):
        return f'<c r="{cell}"{style}><v>{value}</v></c>'
    text = escape(CONTROL_CHARS.sub("", str(value)))
    return f'<c r="{cell}"{style} t="inlineStr"><is><t xml:space="preserve">{text}</t></is></c>'


def patch_sheet(xml, values, alignment, styles, sheet):
    """Write values into a sheet's XML and align its input cells. Other formatting is kept."""
    by_row = {}
    for cell in {**alignment, **values}:
        by_row.setdefault(int(re.search(r"\d+", cell)[0]), []).append(cell)

    def patch_row(match):
        row_xml = match[0]
        row_cells = by_row.pop(int(re.search(r'\br="(\d+)"', row_xml)[1]), None)
        if not row_cells:
            return row_xml
        cells = {re.search(r'\br="([A-Z]+\d+)"', c)[1]: c for c in CELL.findall(row_xml)}
        for cell in row_cells:
            old = cells.get(cell, "<c/>")
            if "<f" in old:
                raise RuntimeError(f"{sheet}!{cell} holds a formula. The template map is wrong.")
            style = re.search(r'\ss="(\d+)"', old.split(">")[0])
            style = int(style[1]) if style else 0
            if cell in alignment:
                style = styles.aligned(style, alignment[cell])
            if cell in values or not re.search(r"<v>|<is>", old):
                cells[cell] = cell_xml(cell, values.get(cell), f' s="{style}"')
            else:  # keep what the template already has here
                opening = re.sub(r'\ss="\d+"', "", old.split(">")[0])
                cells[cell] = f'{opening} s="{style}">' + old.split(">", 1)[1]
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
    alignment = input_alignment(template_map)
    output = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(template_bytes)) as source, zipfile.ZipFile(output, "w") as target:
        sheets = {path: name for name, path in sheet_paths(source).items()}
        styles = Styles(source.read("xl/styles.xml").decode("utf-8"))
        patched = {}
        unused = unused_rows(template_map, filler.positions)
        cards = {card["sheet"]: card for card in template_map.get("cards", [])}
        names = {learner.get("key"): filler.full_name(learner) for learner in payload.get("learners", [])}
        for path, name in sheets.items():
            if name in cells or name in alignment or name in unused or name in cards:
                xml = source.read(path).decode("utf-8")
                rows = unused.get(name, set())
                if name == template_map["roster"]["sheet"]:
                    rows = unused_roster_rows(xml, template_map, filler.positions)
                xml = patch_sheet(xml, cells.get(name, {}), alignment.get(name, {}), styles, name)
                if name in cards:
                    xml = repair_lookups(xml, cards[name]["corrections"])
                    if "certificate" in cards[name]:
                        xml = fill_certificate(xml, cards[name]["certificate"], payload.get("certificate", {}), names)
                patched[path] = xml if payload.get("keepBlankRows") else hide_rows(xml, rows)
        patched["xl/styles.xml"] = styles.to_xml()
        patched["xl/workbook.xml"] = recalculate_on_open(source.read("xl/workbook.xml").decode("utf-8"))
        for item in source.infolist():
            xml = patched.get(item.filename)
            data = source.read(item.filename) if xml is None else xml.encode("utf-8")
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
