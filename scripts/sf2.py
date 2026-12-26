"""Fill in School Form 2 (SF2), the monthly attendance report: one copy of DepEd's sheet for each month.

Runs in the browser with 'update_ecr' beside it. Standard library only. The cells come from
public/templates/maps/sf2_monthly_attendance.json.

Payload:
    schoolId, schoolName, schoolHead, schoolYear, gradeLevel, section, teacher
    learners   [{name, sex: "M" | "F", joined?, left?}], in the order to list them
               joined  {how: "late" | "transfer", date: the first day in class, school?}
               left    {how: "dropped" | "transfer", date: the last day in class, school?, reason?}
    days       [{date: "YYYY-MM-DD", marks: one of "P" "L" "A" None for each learner,
               or "N" when not in the class that day}]
    keepBlankRows  leave rows without a learner in view
"""

import datetime
import io
import re
import zipfile
from xml.sax.saxutils import escape

from update_ecr import CELL, CONTROL_CHARS, ROW, PayloadError, Styles, column_number, hide_rows, recalculate_on_open, sheet_paths

SEX = {"M": "male", "F": "female"}
WEEKDAYS = ["M", "T", "W", "TH", "F", "SAT", "SUN"]
MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]


class Formula:
    """A live formula and its result, so apps that do not calculate still show the number."""

    def __init__(self, text, result):
        self.text, self.result = text, result


# --- The sheet ----------------------------------------------------------------


def add_rows(xml, drawing, last, extra):
    """Make a block of learner rows longer: copy the row before its last one. Everything below moves down."""
    source = last - 1
    moved = lambda row: row + extra if row > source else row
    move_refs = lambda text: re.sub(r"([A-Z]+)(\d+)", lambda m: f"{m[1]}{moved(int(m[2]))}", text)

    def renumber(row_xml, row):
        row_xml = re.sub(r'(<row\b[^>]*?\br=")\d+', rf"\g<1>{row}", row_xml, count=1)
        return re.sub(r'(<c\b[^>]*?\br="[A-Z]+)\d+', rf"\g<1>{row}", row_xml)

    def shift(match):
        row = int(re.search(r'\br="(\d+)"', match[0])[1])
        copies = "".join(renumber(match[0], source + n) for n in range(1, extra + 1)) if row == source else ""
        return renumber(match[0], moved(row)) + copies

    def shift_merges(match):
        refs = re.findall(r'ref="([^"]+)"', match[0])
        beside = [ref for ref in refs if set(re.findall(r"\d+", ref)) == {str(source)}]
        refs = [move_refs(ref) for ref in refs]
        refs += [re.sub(r"\d+", str(source + n), ref) for n in range(1, extra + 1) for ref in beside]
        return f'<mergeCells count="{len(refs)}">' + "".join(f'<mergeCell ref="{ref}"/>' for ref in refs) + "</mergeCells>"

    xml = ROW.sub(shift, xml)
    xml = re.sub(r"<mergeCells\b.*?</mergeCells>", shift_merges, xml, flags=re.S)
    xml = re.sub(r'<dimension ref="[^"]*"', lambda m: move_refs(m[0]), xml)
    drawing = re.sub(r"(<xdr:row>)(\d+)", lambda m: f"{m[1]}{moved(int(m[2]) + 1) - 1}", drawing)
    return xml, drawing


def fit_class(xml, drawing, layout, counts):
    """Return the sheet, its drawing and its layout with a row for every learner."""
    rows = {sex: dict(block) for sex, block in layout["learnerRows"].items()}
    below = 0
    for sex in ("male", "female"):
        block = {key: row + below for key, row in rows[sex].items()}
        extra = max(0, counts[sex] - (block["endRow"] - block["startRow"] + 1))
        if extra:
            xml, drawing = add_rows(xml, drawing, block["endRow"], extra)
        rows[sex] = {"startRow": block["startRow"], "endRow": block["endRow"] + extra, "totalRow": block["totalRow"] + extra}
        below += extra

    down = lambda cell: re.sub(r"\d+", lambda m: str(int(m[0]) + below), cell)
    summary = layout["summary"]
    return xml, drawing, {
        **layout,
        "learnerRows": rows,
        "combinedTotalRow": layout["combinedTotalRow"] + below,
        "summary": {
            **summary,
            "month": down(summary["month"]),
            "classDays": down(summary["classDays"]),
            "rows": {key: row + below for key, row in summary["rows"].items()},
        },
        "signatures": {key: [down(cell) for cell in cells] for key, cells in layout["signatures"].items()},
    }


class Alignments:
    """Copies of the form's cell formats with another alignment or number format."""

    def __init__(self, styles):
        self.styles = styles
        self.copies = {}

    def get(self, style, horizontal, vertical, number_format=None, font_of=None):
        """'font_of' is a style whose font to use instead."""
        key = (style, horizontal, vertical, number_format, font_of)
        if key not in self.copies:
            xf = self.styles.align(self.styles.formats[style], horizontal)
            shrink = ' shrinkToFit="1"' if horizontal == "left" else ""  # long names stay readable
            alignment = f'<alignment horizontal="{horizontal}" vertical="{vertical}"{shrink}/>'
            xf = re.sub(r"<alignment\b[^>]*?/>", alignment, xf)
            if number_format is not None:
                xf = re.sub(r'\snumFmtId="\d+"|\sapplyNumberFormat="\d"', "", xf)
                xf = xf.replace("<xf", f'<xf numFmtId="{number_format}" applyNumberFormat="1"', 1)
            if font_of is not None:
                font = re.search(r'\sfontId="\d+"', self.styles.formats[font_of])[0]
                xf = re.sub(r'\sfontId="\d+"', font, xf)
            self.copies[key] = len(self.styles.formats)
            self.styles.formats.append(xf)
        return self.copies[key]


def cell_xml(cell, value, style, half_shade):
    opening = f'<c r="{cell}" s="{style}"'
    if value is None:
        return opening + "/>"
    if isinstance(value, Formula):
        kind = ' t="str"' if isinstance(value.result, str) else ""
        return f'{opening}{kind}><f>{escape(value.text)}</f><v>{escape(str(value.result))}</v></c>'
    if isinstance(value, (int, float)):
        return f"{opening}><v>{value}</v></c>"
    text = escape(CONTROL_CHARS.sub("", str(value)))
    if value == half_shade:  # large enough to fill the upper half of the box
        text = f'<r><rPr><sz val="16"/><rFont val="Arial"/></rPr><t>{text}</t></r>'
    else:
        text = f'<t xml:space="preserve">{text}</t>'
    return f'{opening} t="inlineStr"><is>{text}</is></c>'


def write_cells(xml, cells, alignments, half_shade, same_font):
    """'cells' is {cell: (value, horizontal, vertical, number format)}. 'same_font' is {column: column whose
    font it takes}: DepEd's summary mixes several sizes."""
    by_row = {}
    for cell in cells:
        by_row.setdefault(int(re.search(r"\d+", cell)[0]), []).append(cell)

    def style_of(row_cells, cell):
        style = re.search(r'\ss="(\d+)"', row_cells.get(cell, ""))
        return int(style[1]) if style else 0

    def write_row(match):
        wanted = by_row.pop(int(re.search(r'\br="(\d+)"', match[0])[1]), None)
        if not wanted:
            return match[0]
        old = {re.search(r'\br="([A-Z]+\d+)"', c)[1]: c for c in CELL.findall(match[0])}
        for cell in wanted:
            value, *look = cells[cell]
            column = re.match("[A-Z]+", cell)[0]
            font_of = style_of(old, cell.replace(column, same_font[column])) if column in same_font else None
            old[cell] = cell_xml(cell, value, alignments.get(style_of(old, cell), *look, font_of), half_shade)
        opening = re.match(r"<row\b[^>]*>", match[0])[0]
        return opening + "".join(old[c] for c in sorted(old, key=column_number)) + "</row>"

    xml = ROW.sub(write_row, xml)
    if by_row:
        raise RuntimeError(f"The SF2 has no rows {sorted(by_row)}. The template map is wrong.")
    return xml


# --- One month ----------------------------------------------------------------


def day_columns(dates, days):
    """Each class day goes under its own weekday. With weekend classes there is no such column, so the days
    are listed one after another instead."""
    columns, week = days["columns"], days["daysPerWeek"]
    if all(date.weekday() < week for date in dates):
        first = dates[0].replace(day=1)
        monday = first - datetime.timedelta(first.weekday())
        if first.weekday() >= week:  # the month starts on a weekend
            monday += datetime.timedelta(7)
        return {date: columns[(date - monday).days // 7 * week + date.weekday()] for date in dates}
    if len(dates) > len(columns):
        raise PayloadError([f"{MONTHS[dates[0].month - 1]} {dates[0].year} has {len(dates)} class days. The SF2 holds {len(columns)}."])
    return dict(zip(dates, columns))


def longest_absence(marks):
    longest = run = 0
    for mark in marks:
        run = run + 1 if mark == "A" else 0
        longest = max(longest, run)
    return longest


def remark(learner, month_start, month_end):
    """Leaving is noted from then on. Joining is noted in its own month."""
    joined, left = learner.get("joined"), learner.get("left")
    lines = []
    if joined and month_start <= joined["date"] <= month_end:
        school = f" from {joined['school']}" if joined.get("school") else ""
        lines.append("Late enrollment" if joined["how"] == "late" else f"Transferred in{school}")
    if left and left["date"] <= month_end:
        if left["how"] == "dropped":
            lines.append("Dropped out" + (f": {left['reason']}" if left.get("reason") else ""))
        else:
            lines.append("Transferred out" + (f" to {left['school']}" if left.get("school") else ""))
    return "; ".join(lines)


def listed_learners(payload, days):
    """{sex: [(place in the class list, learner)]} of everyone who had joined by the end of the month."""
    end = f"{days[0][0]:%Y-%m}-31"
    return {
        sex: [
            (n, learner) for n, learner in enumerate(payload["learners"])
            if learner["sex"] == letter
            and (not learner.get("joined") or learner["joined"]["date"] <= end or any(marks[n] in ("P", "L", "A") for _, marks in days))
        ]
        for letter, sex in SEX.items()
    }


def month_cells(payload, layout, days, listed_by_sex):
    """Everything to write on the sheet of one month."""
    codes, columns, learner_columns = layout["codes"], layout["days"]["columns"], layout["learnerColumns"]
    dates = [date for date, _ in days]
    title = f"{MONTHS[dates[0].month - 1]} {dates[0].year}"
    month_start, month_end = f"{dates[0]:%Y-%m}-01", f"{dates[0]:%Y-%m}-31"  # compared as text
    column_of = day_columns(dates, layout["days"])
    cells = {}

    def put(cell, value, horizontal="center", vertical="center", number_format=None):
        cells[cell] = (value, horizontal, vertical, number_format)

    fields = {**payload, "month": title}
    for field, cell in layout["fields"].items():
        put(cell, str(fields.get(field) or "") or None, "left")
    for date, column in column_of.items():
        put(f"{column}{layout['days']['dateRow']}", date.day)
        put(f"{column}{layout['days']['dayRow']}", WEEKDAYS[date.weekday()])

    totals = {}  # {sex: {name: number}}, for the summary
    present_by_day = {}
    span = lambda row, last=None: f"{columns[0]}{row}:{columns[-1]}{last or row}"
    for sex, listed in listed_by_sex.items():
        block = layout["learnerRows"][sex]
        start, end, total_row = block["startRow"], block["endRow"], block["totalRow"]
        absent_sum = tardy_sum = five = 0
        moves = {"joined": 0, "leftBefore": 0, "lateEnrolment": 0, "transferredIn": 0, "dropOut": 0, "transferredOut": 0}
        present = {date: 0 for date in dates}
        for row, (n, learner) in enumerate(listed, start):
            marks = [day[n] for _, day in days]
            put(f"{learner_columns['number']}{row}", row - start + 1)
            put(f"{learner_columns['name']}{row}", learner["name"], "left")
            for date, mark in zip(dates, marks):
                present[date] += mark in ("P", "L")
                code = {"A": codes["absent"], "L": codes["tardy"], None: codes["unmarked"], "N": codes["unmarked"]}.get(mark)
                put(f"{column_of[date]}{row}", code, "center", "top" if mark == "L" else "center")
            absent, tardy = marks.count("A"), marks.count("L")
            absent_sum, tardy_sum = absent_sum + absent, tardy_sum + tardy
            five += longest_absence(marks) >= 5
            put(f"{learner_columns['absent']}{row}", Formula(f'COUNTIF({span(row)},"{codes["absent"]}")', absent))
            put(f"{learner_columns['tardy']}{row}", Formula(
                f'COUNTIF({span(row)},"{codes["tardy"]}")+COUNTIF({span(row)},"{codes["cutting"]}")', tardy))
            note = remark(learner, month_start, month_end)
            if note:
                put(f"{learner_columns['remarks']}{row}", note, "left")
            joined, left = learner.get("joined"), learner.get("left")
            if joined:
                moves["joined"] += 1  # so not in the enrolment of June
                if month_start <= joined["date"] <= month_end:
                    moves["lateEnrolment" if joined["how"] == "late" else "transferredIn"] += 1
            if left and left["date"] < month_start:
                moves["leftBefore"] += 1
            elif left and left["date"] <= month_end:
                moves["dropOut" if left["how"] == "dropped" else "transferredOut"] += 1
        names = f"{learner_columns['name']}{start}:{learner_columns['name']}{end}"
        for date, column in column_of.items():
            box = f"{column}{start}:{column}{end}"
            put(f"{column}{total_row}", Formula(
                f'COUNTA({names})-COUNTIF({box},"{codes["absent"]}")-COUNTIF({box},"{codes["unmarked"]}")', present[date]))
        for key, result in (("absent", absent_sum), ("tardy", tardy_sum)):
            column = learner_columns[key]
            put(f"{column}{total_row}", Formula(f"SUM({column}{start}:{column}{end})", result), number_format=0)
        totals[sex] = {
            "names": names, "row": total_row, "count": len(listed), **moves, "five": five,
            "present": sum(present.values()), "absent": absent_sum, "tardy": tardy_sum,
        }
        present_by_day[sex] = present

    male, female = totals["male"], totals["female"]
    combined = layout["combinedTotalRow"]
    for date, column in column_of.items():
        put(f"{column}{combined}", Formula(f"{column}{male['row']}+{column}{female['row']}", sum(p[date] for p in present_by_day.values())))
    for key in ("absent", "tardy"):
        column = learner_columns[key]
        put(f"{column}{combined}", Formula(f"{column}{male['row']}+{column}{female['row']}", male[key] + female[key]), number_format=0)

    summary = layout["summary"]
    rows, days_cell = summary["rows"], summary["classDays"]
    put(summary["month"], MONTHS[dates[0].month - 1], "right")
    date_row = layout["days"]["dateRow"]
    put(days_cell, Formula(f"COUNT({span(date_row)})", len(dates)))

    all_totals = {key: male[key] + female[key] for key in male if key not in ("names", "row")}
    less = lambda number: f"-{number}" if number else ""
    for sex, column in summary["columns"].items():
        at = lambda key: f"{column}{rows[key]}"
        is_total = sex == "total"
        own = all_totals if is_total else totals[sex]
        enrolled = own["count"] - own["joined"]
        registered = own["count"] - own["leftBefore"] - own["dropOut"] - own["transferredOut"]
        average = own["present"] / len(dates)
        counted = {
            "enrolment": enrolled, "registered": registered, "fiveConsecutiveAbsences": own["five"],
            **{key: own[key] for key in ("lateEnrolment", "transferredIn", "dropOut", "transferredOut")},
        }
        for key, number in counted.items():
            if is_total:
                number = Formula(f"{summary['columns']['male']}{rows[key]}+{summary['columns']['female']}{rows[key]}", number)
            elif key == "enrolment":
                number = Formula(f"COUNTA({own['names']}){less(own['joined'])}", number)
            elif key == "registered":  # follows the numbers below it if the teacher corrects them
                number = Formula(f"COUNTA({own['names']}){less(own['leftBefore'])}-{at('dropOut')}-{at('transferredOut')}", number)
            put(at(key), number, number_format=0)
        rate = lambda top, bottom, result: Formula(f'IF({bottom}=0,"",{top}/{bottom})', result)
        put(at("enrolmentRate"), rate(at("registered"), at("enrolment"), registered / enrolled if enrolled else ""), number_format=9)
        put(at("averageDailyAttendance"), rate(f"SUM({span(combined if is_total else own['row'])})", days_cell, average), number_format=2)
        put(at("attendanceRate"), rate(at("averageDailyAttendance"), at("registered"), average / registered if registered else ""), number_format=9)

    for key, name in (("teacher", payload.get("teacher")), ("schoolHead", payload.get("schoolHead"))):
        for n, cell in enumerate(layout["signatures"][key]):
            put(cell, name if name and n == 0 else None, "centerContinuous", "bottom")
    return title, cells


# --- The workbook -------------------------------------------------------------


def check(payload):
    errors = []
    if not payload.get("learners"):
        errors.append("Add your class list.")
    if not payload.get("days"):
        errors.append("Record attendance for at least one day.")
    for learner in payload.get("learners", []):
        if learner.get("sex") not in SEX or not str(learner.get("name") or "").strip():
            errors.append("Every learner needs a name and a sex.")
            break
    for day in payload.get("days", []):
        if len(day["marks"]) != len(payload["learners"]) or not {*day["marks"]} <= {"P", "L", "A", "N", None}:
            errors.append(f"The marks of {day['date']} do not match the class list.")
    if errors:
        raise PayloadError(errors)


def by_month(days):
    months = {}
    for day in sorted(days, key=lambda d: d["date"]):
        date = datetime.date.fromisoformat(day["date"])
        months.setdefault((date.year, date.month), []).append((date, day["marks"]))
    return list(months.values())


def copy_name(path, n):
    """'xl/drawings/drawing1.xml' for the third month is 'xl/drawings/drawing3.xml'."""
    return re.sub(r"\d+(\.\w+)$", rf"{n}\1", path)


def rels_of(path):
    folder, name = path.rsplit("/", 1)
    return f"{folder}/_rels/{name}.rels"


def fill(template_bytes, layout, payload):
    """Return (xlsx bytes, report). Raises PayloadError if anything in the payload is wrong."""
    check(payload)
    months = by_month(payload["days"])
    counts = {sex: sum(1 for learner in payload["learners"] if learner["sex"] == letter) for letter, sex in SEX.items()}

    with zipfile.ZipFile(io.BytesIO(template_bytes)) as source:
        parts = {name: source.read(name) for name in source.namelist()}
        sheet_path = sheet_paths(source)[layout["sheet"]]
    text = lambda path: parts[path].decode("utf-8")
    relations = text(rels_of(sheet_path))
    owned = ["xl/" + target for target in re.findall(r'Target="\.\./([^"]+)"', relations)]  # the drawing and printer settings
    drawing_path = next(path for path in owned if "/drawings/" in path)

    xml, drawing, layout = fit_class(text(sheet_path), text(drawing_path), layout, counts)
    xml = re.sub(r'\sxr:uid="[^"]*"', "", xml, count=1)
    xml = re.sub(r"<selection\b[^>]*/>", '<selection activeCell="A1" sqref="A1"/>', xml)
    teacher_row = re.search(r"\d+", layout["signatures"]["teacher"][0])[0]  # too low for a name as DepEd made it
    xml = re.sub(rf'(<row r="{teacher_row}"[^>]*?\sht=")[^"]*', r"\g<1>15", xml)
    parts[drawing_path] = drawing.encode("utf-8")

    styles = Styles(text("xl/styles.xml"))
    alignments = Alignments(styles)
    content_types, workbook, workbook_rels = text("[Content_Types].xml"), text("xl/workbook.xml"), text("xl/_rels/workbook.xml.rels")
    templates = {path: parts[path] for path in owned}
    drawing_rels = parts.get(rels_of(drawing_path))
    columns = layout["summary"]["columns"]
    same_font = {columns["male"]: columns["female"], columns["total"]: columns["female"]}
    titles = []
    for n, days in enumerate(months, 1):
        listed = listed_learners(payload, days)
        title, cells = month_cells(payload, layout, days, listed)
        titles.append(title)
        sheet = write_cells(xml, cells, alignments, layout["codes"]["tardy"], same_font)
        if not payload.get("keepBlankRows"):
            sheet = hide_rows(sheet, {
                row for sex, block in layout["learnerRows"].items()
                for row in range(block["startRow"] + len(listed[sex]), block["endRow"] + 1)
            })
        if n > 1:
            sheet = re.sub(r'\stabSelected="1"', "", sheet)
        path = copy_name(sheet_path, n)
        parts[path] = sheet.encode("utf-8")
        own_relations = relations
        for part, content in templates.items():
            parts[copy_name(part, n)] = content
            own_relations = own_relations.replace(f"../{part[3:]}", f"../{copy_name(part, n)[3:]}")
        parts[rels_of(path)] = own_relations.encode("utf-8")
        if drawing_rels:
            parts[rels_of(copy_name(drawing_path, n))] = drawing_rels
        if n > 1:
            for part in (sheet_path, drawing_path):
                override = re.search(rf'<Override PartName="/{re.escape(part)}"[^>]*>', content_types)[0]
                content_types = content_types.replace("</Types>", override.replace(part, copy_name(part, n)) + "</Types>")
            relation = f'<Relationship Id="rIdMonth{n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="{path[3:]}"/>'
            workbook_rels = workbook_rels.replace("</Relationships>", relation + "</Relationships>")

    first_id = re.search(r'<sheet\b[^>]*\br:id="([^"]+)"', workbook)[1]
    sheets = "".join(
        f'<sheet name="{title}" sheetId="{n}" r:id="{first_id if n == 1 else f"rIdMonth{n}"}"/>' for n, title in enumerate(titles, 1)
    )
    workbook = re.sub(r"<sheets>.*?</sheets>", f"<sheets>{sheets}</sheets>", workbook, flags=re.S)
    # The heading repeats on every printed page. The form's other names point at files that are gone.
    repeated = re.search(r'name="_xlnm\.Print_Titles"[^>]*>[^<]*!([^<!]+)<', workbook)[1]
    names = "".join(f'<definedName name="_xlnm.Print_Titles" localSheetId="{n}">\'{title}\'!{repeated}</definedName>' for n, title in enumerate(titles))
    workbook = re.sub(r"<definedNames>.*?</definedNames>", lambda _: f"<definedNames>{names}</definedNames>", workbook, flags=re.S)

    workbook = re.sub(r"<mc:AlternateContent\b.*?</mc:AlternateContent>", "", workbook, flags=re.S)  # a folder path on someone's computer

    parts["xl/workbook.xml"] = recalculate_on_open(workbook).encode("utf-8")
    parts["xl/_rels/workbook.xml.rels"] = workbook_rels.encode("utf-8")
    parts["[Content_Types].xml"] = content_types.encode("utf-8")
    parts["xl/styles.xml"] = styles.to_xml().encode("utf-8")
    if "docProps/app.xml" in parts:  # lists the old sheet names
        parts["docProps/app.xml"] = re.sub(r"<(HeadingPairs|TitlesOfParts)>.*?</\1>", "", text("docProps/app.xml"), flags=re.S).encode("utf-8")

    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as target:
        for name, content in parts.items():
            target.writestr(name, content)

    warnings = []
    unmarked = sum(day["marks"].count(None) for day in payload["days"])
    if unmarked:
        what = "1 mark is missing. It shows" if unmarked == 1 else f"{unmarked} marks are missing. They show"
        warnings.append(f"{what} as {layout['codes']['unmarked']} and {'is' if unmarked == 1 else 'are'} not counted as present.")
    return output.getvalue(), {"warnings": warnings, "sheets": titles}
