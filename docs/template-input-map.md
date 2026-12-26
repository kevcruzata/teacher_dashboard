# Template input map

Every cell a teacher, or the export script, needs to fill in the seven DepEd E-Class Record templates (`2026_v1.0`). Anything not listed here is a formula, a label or a lookup table and should be left alone.

The same data is in [public/templates/maps/](../public/templates/maps/), with one JSON file per template. The JSON also has every column on its own, the cells not to write to, and the SHS subject catalog.

**How inputs were identified.** Only the SHS file has an Instructions sheet. For the rest, inputs come from labels, dropdowns, unlocked cells, cell colors and which cells the formulas read. For those files, "Required" is a judgment based on whether other sheets use the value.

## At a glance

| Template | For | Learners per sex | LRN | What is recorded |
|---|---|---|---|---|
| `ecr_shs_v26` | Grades 11–12, Strengthened SHS | 50 | Yes | Scores |
| `ecr_2to10_v26_core` | Grades 2–10: Science, Mathematics, Filipino, English, Araling Panlipunan, Makabansa | 50 | No | Scores |
| `ecr_2to10_v26_epp_tle` | Grades 2–10: EPP/TLE | 50 | No | Scores |
| `ecr_2to10_v26_gmrc_ep` | Grades 2–10: GMRC and Values Education | 50 | No | Scores by domain |
| `ecr_2to10_v26_mapeh` | Grades 2–10: MAPEH | 50 | No | Scores, two sheets per term |
| `ecr_kinder_v26` | Kindergarten | 49 (see KIN-1) | Yes | CO / DV / BG ratings |
| `ecr_grade1_v26` | Grade 1 | 50 | Yes | A–E ratings, narratives, attendance |

**Rules for every file**

- Learner order on Input Data sets the row on every other sheet. The first male learner is always the first male row, and so on.
- Enter names only on Input Data. The other sheets copy them.
- Set the highest possible score (HPS) before any scores in that column.
- For merged cells, write to the top-left cell, which is the one listed.

## Filling the templates

`scripts/update_ecr.py` reads these maps and fills any of the seven templates from a JSON payload. The payload format is described at the top of the script.

- `python3 scripts/update_ecr.py payload.json output.xlsx` fills one file.
- `python3 scripts/make_sample_ecrs.py` fills every template with made-up learners, into `sample-output/`.

The script changes only the mapped cells inside the workbook's XML, so logos, dropdowns and formulas are kept. If anything in the payload is wrong (too many learners, a score above the HPS, a missing term block), it lists every problem and writes nothing.

A blank score counts as zero once that column has an HPS. This is how the DepEd formulas work.

## School Form 2 (monthly attendance)

`scripts/sf2.py` fills `SF2_monthly_attendance.xlsx` from the marks in the app, using [sf2_monthly_attendance.json](../public/templates/maps/sf2_monthly_attendance.json). The template has one blank sheet, so the script copies it once for each month with recorded attendance.

- Each class day goes under its own weekday. If a month has weekend classes, its days are listed one after another.
- `x` is absent, `▀` (upper half shaded) is late, `–` is a learner with no mark that day. Totals are formulas that count these codes.
- The form has 21 male and 25 female rows. Rows are added when a class has more.
- Late enrolment, drop outs and transfers come from each learner’s details. A learner is listed from the month they joined, and stays listed with a remark after leaving. A Grade 1 transfer may also come from a dated transfer certificate.

## Open questions

These need an answer from you or DepEd:

- **Grade 1, Term 3 Language:** which "school" block should be used, AQ–AR or AS–AT? PACE only reads AQ–AR as "school" (G1-2).
- **Kinder:** what should happen with a 50th learner, and is `GB` a typo for `BG` (KIN-1, KIN-2)?
- **Grades 2–10:** what goes in the Remark column of Final Grades? SHS fills it with PASSED or FAILED, but these files leave it blank.

## SHS: Grades 11–12

### Input Data

| Cell | Input | Type | Required | Notes |
|---|---|---|---|---|
| F10 | Region | Dropdown: 18 regions | Yes |  |
| F11 | Division | text | Yes |  |
| F13 | School ID | text | Yes | Six digits, per the Instructions sheet. |
| F14 | School name | text | Yes |  |
| F16 | School year (starting year) | integer | Yes | Write the first year only, as a number (2026). G16 adds the second year. Pre-filled with 2026. |
| F22 | Teacher | text | Yes |  |
| F24 | Grade level | Dropdown: 11, 12 | Yes | Write as a number. |
| F25 | Section name | text | Yes | Use 'Various Sections' when learners come from different sections. |
| F28 | Subject category | Dropdown: SSHS - CORE, SSHS - ACADEMIC, SSHS - TECH-PRO | Yes | CORE is offered in Grade 11 only. |
| F29 | Cluster | Dropdown: see catalog in the JSON | Yes | Depends on category. Copy the text exactly: three Tech-Pro clusters end with trailing spaces and the lookups need them. |
| F30 | Subject | Dropdown: see catalog in the JSON | If cluster (F29) is not 'OTHER ELECTIVE / SPECIAL CURRICULAR PROGRAM' | Depends on category, cluster and grade level. |
| H33 | Term block (first term taught) | Dropdown: FIRST TERM, SECOND TERM, THIRD TERM | If the selected subject runs for 1 or 2 terms (F33 is 1 or 2) | If this is blank for a 1- or 2-term subject, every term sheet says INCORRECT SHEET and shows no learners. |
| F39 | Other elective: subject name | text | If cluster (F29) is 'OTHER ELECTIVE / SPECIAL CURRICULAR PROGRAM' |  |
| F43 | Weight: written/oral works | percent | If cluster (F29) is 'OTHER ELECTIVE / SPECIAL CURRICULAR PROGRAM' | Write as a fraction (0.25 = 25%). F43:F45 must total 1. |
| F44 | Weight: performance tasks | percent | If cluster (F29) is 'OTHER ELECTIVE / SPECIAL CURRICULAR PROGRAM' | Write as a fraction (0.25 = 25%). F43:F45 must total 1. |
| F45 | Weight: examinations | percent | If cluster (F29) is 'OTHER ELECTIVE / SPECIAL CURRICULAR PROGRAM' | Write as a fraction (0.25 = 25%). F43:F45 must total 1. |
| F46 | Exam split: Summative Test 1 | percent | If cluster (F29) is 'OTHER ELECTIVE / SPECIAL CURRICULAR PROGRAM' and it has examinations | Share of the examinations component, as a fraction. F46:F48 should total 1 (standard split is 0.3 / 0.3 / 0.4). |
| F47 | Exam split: Summative Test 2 | percent | If cluster (F29) is 'OTHER ELECTIVE / SPECIAL CURRICULAR PROGRAM' and it has examinations | Share of the examinations component, as a fraction. F46:F48 should total 1 (standard split is 0.3 / 0.3 / 0.4). |
| F48 | Exam split: Term Exam | percent | If cluster (F29) is 'OTHER ELECTIVE / SPECIAL CURRICULAR PROGRAM' and it has examinations | Share of the examinations component, as a fraction. F46:F48 should total 1 (standard split is 0.3 / 0.3 / 0.4). |
| F51 | Other elective: number of terms | Dropdown: 1, 2, 3 | If cluster (F29) is 'OTHER ELECTIVE / SPECIAL CURRICULAR PROGRAM' |  |
| H51 | Other elective: first term taught | Dropdown: FIRST TERM, SECOND TERM, THIRD TERM | If cluster (F29) is 'OTHER ELECTIVE / SPECIAL CURRICULAR PROGRAM' and F51 is 1 or 2 | A 2-term elective cannot start in the THIRD TERM. |
| F52 | Other elective: units per term | number | If cluster (F29) is 'OTHER ELECTIVE / SPECIAL CURRICULAR PROGRAM' |  |

| Learners | LRN | Name |
|---|---|---|
| Male | N11:N60 | O11:O60 |
| Female | R11:R60 | S11:S60 |

LRN is required: without it, the learner gets no final grade. Duplicate LRNs are highlighted. Name format: Last, First Middle.

**Subject catalog.** 139 subjects, plus "Other elective" under Academic and Tech-Pro. The JSON lists the grade levels, terms, units and weights for each one.

| Category | Cluster | Subjects |
|---|---|---|
| SSHS - CORE | CORE | 6 |
| SSHS - ACADEMIC | ARTS, SOCIAL SCIENCES, AND HUMANITIES | 25 |
| SSHS - ACADEMIC | BUSINESS AND ENTREPRENEURSHIP | 6 |
| SSHS - ACADEMIC | FIELD EXPERIENCE | 13 |
| SSHS - ACADEMIC | SCIENCE, TECHNOLOGY, ENGINEERING, AND MATHEMATICS | 26 |
| SSHS - ACADEMIC | SPORTS, HEALTH, AND WELLNESS | 10 |
| SSHS - TECH-PRO | AESTHETIC, WELLNESS, AND HUMAN CARE | 4 |
| SSHS - TECH-PRO | AGRI-FISHERY BUSINESS AND FOOD INNOVATION | 9 |
| SSHS - TECH-PRO | ARTISANRY AND CREATIVE ENTERPRISE | 2 |
| SSHS - TECH-PRO | AUTOMOTIVE AND SMALL ENGINE TECHNOLOGIES | 4 |
| SSHS - TECH-PRO | CONSTRUCTION AND BUILDING TECHNOLOGIES | 4 |
| SSHS - TECH-PRO | CREATIVE ARTS AND DESIGN TECHNOLOGIES | 3 |
| SSHS - TECH-PRO | HOSPITALITY AND TOURISM | 7 |
| SSHS - TECH-PRO | ICT SUPPORT AND COMPUTER PROGRAMMING TECHNOLOGIES | 6 |
| SSHS - TECH-PRO | INDUSTRIAL TECHNOLOGIES | 6 |
| SSHS - TECH-PRO | MARITIME | 3 |
| SSHS - TECH-PRO | WORK IMMERSION | 5 |

### Term 1, Term 2, Term 3

HPS row: 14. Learner rows: 17–66 / 68–117 (male / female). Fill only the terms in which the subject is taught.

| Component | Score columns | Weight |
|---|---|---|
| Written / oral works | D–M | by subject |
| Product / performance tasks | Q–Z | by subject |
| Examinations | AD–AF | by subject |

Weights come from the subject. Some subjects have no examinations, or only a Term Exam: check weights in subjectCatalog before writing AD:AF.

Final Grades has no inputs.

### Template problems

| ID | Severity | Where | Problem |
|---|---|---|---|
| SHS-1 | High | INPUT DATA: F28:H31 | Saving with openpyxl removes the Category, Cluster and Subject dropdowns, two conditional-format rules and the dynamic-array markers on 82 cells. The score dropdowns depend on those arrays. 'scripts/update_ecr.py' avoids this by not using openpyxl. |

## Grades 2–10: Core, EPP/TLE, GMRC/EP and MAPEH

### Input Data (same cells in all four)

| Cell | Input | Type | Required | Notes |
|---|---|---|---|---|
| E10 | Region | Dropdown: 18 regions | Yes |  |
| E11 | Division | text | Yes |  |
| E13 | School ID | text | Yes |  |
| E14 | School name | text | Yes |  |
| E15 | School year | Dropdown: 2026-2027, 2027-2028, 2028-2029, 2029-2030 | Yes |  |
| E16 | School head | text | Optional | No other sheet reads this cell. |
| E23 | Subject teacher | text | Yes |  |
| E24 | Subject | Dropdown: depends on the file, see below | Yes |  |
| E25 | Grade level | Dropdown: 2, 3, 4, 5, 6, 7, 8, 9, 10 | Yes |  |
| E26 | Section | text | Yes |  |

| Learners | Name |
|---|---|
| Male | K11:K60 |
| Female | N11:N60 |

Names only. There is no LRN column.

| File | Subject options |
|---|---|
| Core | Science, Mathematics, Filipino, English, Araling Panlipunan, Makabansa |
| EPP/TLE | EPP/TLE, TLE |
| GMRC/EP | GMRC, Values Education |
| MAPEH | MAPEH |

### Term sheets: Core, EPP/TLE and MAPEH

HPS row: 15. Learner rows: 18–67 / 69–118 (male / female).

| Component | Score columns | Core weight | EPP/TLE and MAPEH weight |
|---|---|---|---|
| Written / oral works | F–J | 20% | 20% |
| Product / performance tasks | N–P | 50% | 60% |
| Examinations | T–V | 30% | 20% |

Examination columns are Summative Test 1, Summative Test 2 and Term Exam, in that order.

MAPEH has two sheets per term: `TERM n M and A` (Music and Arts) and `TERM n PE and H` (Physical Education and Health). Fill both.

### Term sheets: GMRC/EP

HPS row: 16. Learner rows: 19–68 / 70–119 (male / female).

| Component | Score columns | Weight |
|---|---|---|
| Written / oral works: cognitive | F–J | 10% |
| Written / oral works: affective | N–R | 10% |
| Performance tasks: cognitive | V–X | 10% |
| Performance tasks: affective | AB–AD | 10% |
| Performance tasks: behavioral | AH–AJ | 30% |
| Examinations | AN–AP | 30% |

### Final Grades

Everything is calculated except **Remark**, which is blank and unlocked.

| File | Remark column | Learner rows (male / female) |
|---|---|---|
| Core, EPP/TLE, GMRC/EP | K | 14–63 / 65–114 |
| MAPEH | Q | 15–64 / 66–115 |

### Template problems

| ID | Severity | Where | Problem |
|---|---|---|---|
| EPP-1 | Medium | FINAL GRADES: J6 | School year shows the school name: the formula reads E14 instead of E15. |
| EPP-2 | Low | TERM 1, TERM 2, TERM 3: T69:T118, V18:V67 | Excel's score check is wrong: female ST1 scores are checked against the ST2 column, and male Term Exam rows all check the first learner only. The app must do its own check. |
| GMRC-1 | Medium | TERM 1, TERM 2, TERM 3: F19:J119 | Excel's score check compares cognitive written works with the affective HPS (N16:R16) in all terms. Typing a valid score by hand can be rejected. |
| GMRC-2 | Medium | TERM 1, TERM 2: V19:X119, AB19:AD119 | Cognitive performance tasks are checked against the behavioral HPS (AH16:AJ16). So are affective tasks: AB:AD in Term 1, AC:AD in Term 2. |
| MAPEH-1 | Low | TERM 1 PE and H: AA10 | The subject heading says 'Music and Arts' instead of 'Physical Education and Health'. |

## Kindergarten

### Input Data

| Cell | Input | Type | Required | Notes |
|---|---|---|---|---|
| F10 | Region | Dropdown: 18 regions | Yes |  |
| F11 | Division | text | Yes |  |
| F12 | City/Municipality | text | Optional | No other sheet reads this cell. |
| F13 | District | text | Optional | No other sheet reads this cell. |
| F15 | School ID | text | Yes |  |
| F16 | School name | text | Yes |  |
| F18 | School year | Dropdown: 2026-2027, 2027-2028, 2028-2029, 2029-2030 | Yes |  |
| F19 | School head | text | Optional | No other sheet reads this cell. |
| F26 | Adviser | text | Yes |  |
| F27 | Grade level | Dropdown: Kinder | Yes | Use 'Kinder'. |
| F28 | Section | text | Yes |  |

| Learners | Name | LRN | Birthdate |
|---|---|---|---|
| Male | L11:L59 | M11:M59 | N11:N59 |
| Female | Q11:Q59 | R11:R59 | S11:S59 |

Write birthdates as real Excel dates, not text. Ages are calculated from them.

### Term 1, 2 and 3 Summary

Rating: `CO`, `DV` or `BG`. Learner rows: 16–64 / 66–114 (male / female). The columns are the same in all three terms.

| Column | Domain | Item | Description |
|---|---|---|---|
| N | I. Sensory Perceptual and Motor Development | 1 | Identifies external body parts and their functions |
| O | I. Sensory Perceptual and Motor Development | 2 | Identifies ways to care for and protects one’s body |
| P | I. Sensory Perceptual and Motor Development | 3 | Demonstrates gross motor skills (locomotor, non-locomotor) |
| Q | I. Sensory Perceptual and Motor Development | 4 | Moves body parts as directed |
| R | I. Sensory Perceptual and Motor Development | 5 | Demonstrates fine motor skills (tearing, cutting, rolling, molding with playdough) |
| S | II. Socio-emotional Development | 1 | Identifies and expresses feelings in appropriate ways |
| T | II. Socio-emotional Development | 2 | Recognizes and respect feelings of others |
| U | II. Socio-emotional Development | 3 | Expresses needs and preferences |
| V | II. Socio-emotional Development | 4 | Behaves appropriately in different situations |
| W | II. Socio-emotional Development | 5 | Participates in classroom routines and activities |
| X | II. Socio-emotional Development | 6 | Follows classroom and school rules |
| Y | II. Socio-emotional Development | 7 | Fulfills classroom responsibilities |
| Z | III. Cognitive Development | 1 | Identifies attributes of objects (color, shape, size) |
| AA | III. Cognitive Development | 2 | Matches objects based on attributes |
| AB | III. Cognitive Development | 3 | Identifies attributes of objects (color, shape, size) |
| AC | III. Cognitive Development | 4 | Matches objects based on attributes |
| AD | III. Cognitive Development | 5 | Identifies attributes of objects (color, shape, size) |
| AE | III. Cognitive Development | 6 | Matches objects based on attributes |
| AF | III. Cognitive Development | 7 | Identifies attributes of objects (color, shape, size) |
| AG | III. Cognitive Development | 8 | Matches objects based on attributes |
| AH | III. Cognitive Development | 9 | Identifies attributes of objects (color, shape, size) |
| AI | III. Cognitive Development | 10 | Matches objects based on attributes |
| AJ | III. Cognitive Development | 11 | Identifies attributes of objects (color, shape, size) |
| AK | III. Cognitive Development | 12 | Matches objects based on attributes |
| AL | III. Cognitive Development | 13 | Identifies attributes of objects (color, shape, size) |
| AM | III. Cognitive Development | 14 | Matches objects based on attributes |
| AN | III. Cognitive Development | 15 | Identifies attributes of objects (color, shape, size) |
| AO | III. Cognitive Development | 16 | Matches objects based on attributes |
| AP | III. Cognitive Development | 17 | Identifies attributes of objects (color, shape, size) |
| AQ | III. Cognitive Development | 18 | Matches objects based on attributes |
| AR | III. Cognitive Development | 19 | Identifies attributes of objects (color, shape, size) |
| AS | III. Cognitive Development | 20 | Matches objects based on attributes |
| AT | IV. Language, Literacy, and Communication Development / A. Listening and Viewing | 1 | Identifies familiar environmental sound |
| AU | IV. Language, Literacy, and Communication Development / A. Listening and Viewing | 2 | Recalls what happens first, middle and end in a story |
| AV | IV. Language, Literacy, and Communication Development / A. Listening and Viewing | 3 | Retells story in sequence |
| AW | IV. Language, Literacy, and Communication Development / A. Listening and Viewing | 4 | Follows 1-2 step instructions |
| AX | IV. Language, Literacy, and Communication Development / B. Sight Word Recognition | 5 | Recognizes non-decodable words in and out of context automatically |
| AY | IV. Language, Literacy, and Communication Development / B. Sight Word Recognition | 6 | Recognizes sight words |
| AZ | IV. Language, Literacy, and Communication Development / C. Speaking | 7 | Identifies first and last name |
| BA | IV. Language, Literacy, and Communication Development / C. Speaking | 8 | Identifies classmates, teachers, family member |
| BB | IV. Language, Literacy, and Communication Development / C. Speaking | 9 | Identifies familiar objects at home, in school and in the community |
| BC | IV. Language, Literacy, and Communication Development / C. Speaking | 10 | Uses polite greetings and courteous expressions in varied situations |
| BD | IV. Language, Literacy, and Communication Development / C. Speaking | 11 | Retells personal experiences to story events |
| BE | IV. Language, Literacy, and Communication Development / C. Speaking | 12 | Expresses ideas and feelings using phrases and simple sentences |
| BF | IV. Language, Literacy, and Communication Development / D. Reading | 13 | Orally segment sounds a. syllable b. onset and rime c. phoneme by phoneme |
| BG | IV. Language, Literacy, and Communication Development / D. Reading | 14 | Identifies uppercase letters |
| BH | IV. Language, Literacy, and Communication Development / D. Reading | 15 | Identifies lowercase letters |
| BI | IV. Language, Literacy, and Communication Development / D. Reading | 16 | Matches upper and lowercase letters |
| BJ | IV. Language, Literacy, and Communication Development / D. Reading | 17 | Identifies letter sound |
| BK | IV. Language, Literacy, and Communication Development / D. Reading | 18 | Matches letters and their corresponding sounds |
| BL | IV. Language, Literacy, and Communication Development / E. Comprehension | 19 | Uses a variety of strategies to gain meaning of leveled texts |
| BM | IV. Language, Literacy, and Communication Development / E. Comprehension | 20 | Uses print and illustrations to make meaning |
| BN | IV. Language, Literacy, and Communication Development / F. Concepts of Print | 21 | Demonstrates book handling skills |
| BO | IV. Language, Literacy, and Communication Development / F. Concepts of Print | 22 | Distinguishes between letters, words, and sentences |
| BP | IV. Language, Literacy, and Communication Development / F. Concepts of Print | 23 | Demonstrates awareness of print (left to right and top to bottom) |
| BQ | IV. Language, Literacy, and Communication Development / G. Writing | 24 | Traces/draws/copies shapes, designs, pictures |
| BR | IV. Language, Literacy, and Communication Development / G. Writing | 25 | Traces/copies/writes name, words |
| BS | IV. Language, Literacy, and Communication Development / G. Writing | 26 | Writes uppercase and lowercase letters |
| BT | IV. Language, Literacy, and Communication Development / G. Writing | 27 | Spells sight words |
| BU | IV. Language, Literacy, and Communication Development / G. Writing | 28 | Spells simple words phonetically |

### Template problems

| ID | Severity | Where | Problem |
|---|---|---|---|
| KIN-1 | High | TERM 1–3 SUMMARY: A16:BU114 | Input Data has 50 slots per sex, but the term sheets hold 49. Learner 50 (row 60) never appears. Row numbers also skip 30, so match learners by row, not by printed number. |
| KIN-2 | Medium | TERM 1 SUMMARY: N66:BU114 | The dropdown for female learners says 'GB' where every other one says 'BG'. It looks like a typo. |
| KIN-3 | Medium | All | No sheet explains CO, DV or BG. Training slides for DepEd Order 15, s. 2026 use Consistent, Developing and Beginning. |
| KIN-4 | Medium | TERM 1–3 SUMMARY: Z12:AS14 | The 20 cognitive items share only two descriptions, alternating between odd and even numbers. The item numbers are the only way to tell them apart. |
| KIN-5 | Low | TERM 2 SUMMARY: I51:L114 | Ages from row 51 down use different cut-off dates (June 1 and May 31) from the other rows and terms (June 8 and April 8), which are fixed to 2026–2027. |

## Grade 1

### Input Data

| Cell | Input | Type | Required | Notes |
|---|---|---|---|---|
| F10 | Region | Dropdown: 18 regions | Yes |  |
| F11 | Division | text | Yes |  |
| F12 | City/Municipality | text | Optional | No other sheet reads this cell. |
| F13 | District | text | Optional | No other sheet reads this cell. |
| F15 | School ID | text | Yes |  |
| F16 | School name | text | Yes |  |
| F18 | School year | Dropdown: 2026-2027, 2027-2028, 2028-2029, 2029-2030 | Yes |  |
| F19 | School head | text | Optional | No other sheet reads this cell. |
| F26 | Adviser | text | Yes |  |
| F27 | Grade level | Dropdown: 1 | Yes | Use 1. The dropdown also lists 2 and 3, but this file is for Grade 1. |
| F28 | Section | text | Yes |  |

| Learners | Name | LRN | Birthdate |
|---|---|---|---|
| Male | L11:L60 | M11:M60 | N11:N60 |
| Female | Q11:Q60 | R11:R60 | S11:S60 |

Write birthdates as real Excel dates, not text. Ages are calculated from them.

### Term 1, 2 and 3 Summary

Learner rows: 14–63 / 65–114 (male / female). These narratives feed the SF9 report card.

| Column | Input |
|---|---|
| N (merged N:P) | What your child can do (Mga Nagagawa) |
| Q (merged Q:S) | What your child is learning to improve (Dapat Linangin) |

### Reading and Literacy, and Language

Rating: `A` to `E` (Advancing, Benchmarking, Connecting, Developing, Emerging). Learner rows: 15–64 / 66–115 (male / female). Each column is one skill, shown by its color:

| Letter | Skill |
|---|---|
| L | Listening |
| S | Speaking |
| R | Reading |
| W | Writing |

A dash means the competency is not assessed that term and its cells are blacked out.

**Reading and Literacy**: `TERM n READING & LITERACY`

| Item | Competency | Term 1 | Term 2 | Term 3 |
|---|---|---|---|---|
| 1 | Chant rhymes and poems. | K (L), L (S) | – | – |
| 2 | Segment a two to three syllable word into its syllabic parts. | M (L), N (S) | – | – |
| 3 | Identify rhyming words in nursery rhymes, poems, and chants. | O (L), P (S) | – | – |
| 4 | Say two or three words that rhyme. | Q (L), R (S) | – | – |
| 5 | Identify initial sounds (vowels, consonants, and semi-vowels, if any). | S (L), T (S) | – | – |
| 6 | Produce the sound of the letters of L1. | U (L), V (S), W (R) | U (L), V (S), W (R) | U (L), V (S), W (R) |
| 7 | Identify the letters in L1. | X (L), Y (S), Z (R) | X (L), Y (S), Z (R) | X (L), Y (S), Z (R) |
| 8 | Isolate sounds (consonants and vowels) in a word (beginning and/or ending). | AA (L), AB (S), AC (R) | AA (L), AB (S), AC (R) | AA (L), AB (S), AC (R) |
| 9 | Substitute individual sounds in simple words to make new words. | AD (L), AE (S), AF (R) | AD (L), AE (S), AF (R) | AD (L), AE (S), AF (R) |
| 10 | Sound out words accurately. | AG (L), AH (S), AI (R) | AG (L), AH (S), AI (R) | AG (L), AH (S), AI (R) |
| 11 | Use vocabulary referring to self, family, school, community, and environment. | AJ (L), AK (S), AL (R) | AJ (L), AK (S), AL (R) | AJ (L), AK (S), AL (R) |
| 12a | Identify words with different functions (naming and describing words). (words that label persons, places, things, animals, actions, situations, ideas, and emotions) | AM (L), AN (S), AO (R) | AM (L), AN (S), AO (R), AP (W) | AM (L), AN (S), AO (R), AP (W) |
| 12b | Identify words with different functions (naming and describing words). (words that describe persons, places, things, animals, actions, situations, ideas, and emotions) | AQ (L), AR (S), AS (R) | AQ (L), AR (S), AS (R), AT (W) | AQ (L), AR (S), AS (R), AT (W) |
| 13 | Read high-frequency words accurately for meaning. | AU (L), AV (S), AW (R) | AU (L), AV (S), AW (R) | AU (L), AV (S), AW (R) |
| 14 | Read content-specific words (Math, Makabansa, and GMRC) accurately for meaning. | AX (L), AY (S), AZ (R) | AX (L), AY (S), AZ (R) | AX (L), AY (S), AZ (R) |
| 15 | Write words legibly and correctly. | BA (L), BB (S), BC (R), BD (W) | BA (L), BB (S), BC (R), BD (W) | BA (L), BB (S), BC (R), BD (W) |
| 16 | Recognize environmental print (symbols). | BE (L), BF (S), BG (R) | BE (L), BF (S), BG (R) | BE (L), BF (S), BG (R) |
| 17 | Recognize the parts of the book (cover page, title page, etc.). | BH (L), BI (S), BJ (R) | BH (L), BI (S), BJ (R) | BH (L), BI (S), BJ (R) |
| 18 | Recognize proper eye movement skills in reading: left to right, top to bottom, and return sweep | BK (L), BL (S), BM (R) | BK (L), BL (S), BM (R) | BK (L), BL (S), BM (R) |
| 19 | Read sentences with appropriate speed, accuracy, and expression. | – | – | BN (L), BO (S), BP (R) |
| 20a | Comprehend stories. (Note important details in stories (character, setting, and events)) | BQ (L), BR (S) | BQ (L), BR (S), BS (R) | BQ (L), BR (S), BS (R) |
| 20b | Comprehend stories. (Sequence events in stories) | BT (L), BU (S) | BT (L), BU (S), BV (R) | BT (L), BU (S), BV (R) |
| 20c | Comprehend stories. (Infer the character's feelings and traits) | BW (L), BX (S) | BW (L), BX (S), BY (R) | BW (L), BX (S), BY (R) |
| 20d | Comprehend stories. (Predict possible ending) | BZ (L), CA (S) | BZ (L), CA (S), CB (R) | BZ (L), CA (S), CB (R) |
| 20e | Comprehend stories. (Relate story events to one’s experience) | CC (L), CD (S) | CC (L), CD (S), CE (R) | CC (L), CD (S), CE (R) |
| 20f | Comprehend stories. (Identify cause and effect of events) | – | CF (L), CG (S), CH (R) | CF (L), CG (S), CH (R) |
| 20g | Comprehend stories. (Identify problem and solution in stories) | – | – | CI (L), CJ (S), CK (R) |
| 21a | Comprehend informational text. (Note significant details in informational texts (list and describe)) | CL (L), CM (S) | CL (L), CM (S), CN (R) | CL (L), CM (S), CN (R) |
| 21b | Comprehend informational text. (Identify problem and solution) | CO (L), CP (S) | CO (L), CP (S), CQ (R) | CO (L), CP (S), CQ (R) |
| 22a | Narrate one’s personal experiences. (oneself and family) | CR (S), CS (W) | CR (S), CS (W) | CR (S), CS (W) |
| 22b | Narrate one’s personal experiences. (school) | – | – | CT (S), CU (W) |
| 22c | Narrate one’s personal experiences. (community) | – | – | CV (S), CW (W) |
| 23 | Use own words in retelling myths, legends, fables, and narrative poems. | CX (S) | CX (S) | CX (S), CY (W) |
| 24a | Express ideas about: (oneself) | CZ (S), DA (W) | CZ (S), DA (W) | CZ (S), DA (W) |
| 24b | Express ideas about: (school) | – | – | DB (S), DC (W) |
| 24c | Express ideas about: (community) | – | – | DD (S), DE (W) |
| 25 | Respond creatively to texts (myths, legends, fables, and narrative poems). | DF (S), DG (W) | DF (S), DG (W) | DF (S), DG (W) |

**Language**: `TERM n LANGUAGE`

| Item | Competency | Term 1 | Term 2 | Term 3 |
|---|---|---|---|---|
| 1a | Talk about one’s personal experiences. (oneself) | K (L), L (S) | K (L), L (S) | – |
| 1b | Talk about one’s personal experiences. (school) | – | – | M (L), N (S) |
| 1c | Talk about one’s personal experiences. (community) | – | – | O (L), P (S) |
| 2a | Participate in classroom interactions using verbal and non-verbal responses. (Respond to teacher’s instruction) | Q (L), R (S) | Q (L), R (S) | Q (L), R (S) |
| 2b | Participate in classroom interactions using verbal and non-verbal responses. (Ask and respond to questions) | S (L), T (S) | S (L), T (S) | S (L), T (S) |
| 3a | Interact purposely and participate in conversations and discussions, in pairs, in groups, or in whole-class discussions. (Make requests) | U (L), V (S) | U (L), V (S) | U (L), V (S) |
| 3b | Interact purposely and participate in conversations and discussions, in pairs, in groups, or in whole-class discussions. (Offer information) | W (L), X (S) | W (L), X (S) | W (L), X (S) |
| 3c | Interact purposely and participate in conversations and discussions, in pairs, in groups, or in whole-class discussions. (Communicate needs) | Y (L), Z (S) | Y (L), Z (S) | Y (L), Z (S) |
| 3d | Interact purposely and participate in conversations and discussions, in pairs, in groups, or in whole-class discussions. (Clarify information) | AA (L), AB (S) | AA (L), AB (S) | AA (L), AB (S) |
| 3e | Interact purposely and participate in conversations and discussions, in pairs, in groups, or in whole-class discussions. (Seek help) | AC (L), AD (S) | AC (L), AD (S) | AC (L), AD (S) |
| 3f | Interact purposely and participate in conversations and discussions, in pairs, in groups, or in whole-class discussions. (Take part in or take turns in conversation or discussion) | AE (L), AF (S) | AE (L), AF (S) | AE (L), AF (S) |
| 4a | Use common and socially acceptable expressions (e.g., greetings, leave-taking). (Use simple and appropriate personal greetings) | AG (L), AH (S) | AG (L), AH (S) | AG (L), AH (S) |
| 4b | Use common and socially acceptable expressions (e.g., greetings, leave-taking). (Use familiar terms of address) | AI (L), AJ (S) | AI (L), AJ (S) | AI (L), AJ (S) |
| 4c | Use common and socially acceptable expressions (e.g., greetings, leave-taking). (Greet and respond appropriately to greetings) | AK (L), AL (S) | AK (L), AL (S) | AK (L), AL (S) |
| 5 | Share confidently thoughts, preferences, needs, feelings, and ideas with peers, teachers, and other adults. | AM (L), AN (S) | AM (L), AN (S) | AM (L), AN (S) |
| 6a | Express ideas using a variety of symbols (e.g., drawings, emojis, scribbles). (oneself) | AO (L), AP (S) | AO (L), AP (S) | – |
| 6b | Express ideas using a variety of symbols (e.g., drawings, emojis, scribbles). (school) | – | – | AQ (L), AR (S), AS (L), AT (S) |
| 6c | Express ideas using a variety of symbols (e.g., drawings, emojis, scribbles). (community) | – | – | AU (L), AV (S) |
| 7a | Use words to represent ideas and events. (words that represent people, animals and objects, locations (naming words)) | AU (L), AV (S) | AU (L), AV (S) | AW (L), AX (S) |
| 7b | Use words to represent ideas and events. (words that represent activities and situations (action words)) | AW (L), AX (S) | AW (L), AX (S) | AY (L), AZ (S) |
| 7c | Use words to represent ideas and events. (words that represent qualities or attributes (describing words)) | AY (L), AZ (S) | AY (L), AZ (S) | BA (L), BB (S) |
| 8a | Use high-frequency and content-specific words. (oneself) | BA (L), BB (S) | BA (L), BB (S) | – |
| 8b | Use high-frequency and content-specific words. (school) | – | – | BE (L), BF (S) |
| 8c | Use high-frequency and content-specific words. (community) | – | – | BG (L), BH (S) |
| 9a | Use language to express connections between ideas. (Express compare and contrast) | BG (L), BH (S) | BG (L), BH (S) | BI (L), BJ (S) |
| 9b | Use language to express connections between ideas. (Express cause and effect) | BI (L), BJ (S) | BI (L), BJ (S) | BK (L), BL (S) |
| 9c | Use language to express connections between ideas. (Use time words to relate ideas) | BK (L), BL (S) | BK (L), BL (S) | BM (L), BN (S) |
| 10 | Participate in and contribute to group oral language activities (e.g., singing, chanting, sabayang bigkas). | BM (L), BN (S) | BM (L), BN (S) | BO (L), BP (S) |
| 11 | Notice the features (e.g., sounds, intonation, signs) of their first language and other languages in familiar contexts. | BO (L), BP (S) | BO (L), BP (S) | BQ (L), BR (S) |
| 12a | Recognize how a change in intonation (volume, pitch) and body language can change the meanings of utterances/expressions. (Recognize the difference between statements, questions, commands and exclamations) | BQ (L), BR (S) | BQ (L), BR (S) | BS (L), BT (S) |
| 12b | Recognize how a change in intonation (volume, pitch) and body language can change the meanings of utterances/expressions. (Respond to change of tones and cues through facial expressions, gestures and actions) | BS (L), BT (S) | BS (L), BT (S) | BU (L), BV (S) |
| 13a | Recognize how language reflects cultural practices and norms. (Share about the language(s) spoken at home) | BU (L), BV (S) | BU (L), BV (S) | BW (L), BX (S) |
| 13b | Recognize how language reflects cultural practices and norms. (Share words and phrases in their language) | BW (L), BX (S) | BW (L), BX (S) | BY (L), BZ (S) |
| 13c | Recognize how language reflects cultural practices and norms. (Notice how local names of streets, places and landmarks have origins in their language) | BY (L), BZ (S) | BY (L), BZ (S) | CA (L), CB (S) |
| 13d | Recognize how language reflects cultural practices and norms. (Explore local terms for food and their origins) | CA (L), CB (S) | CA (L), CB (S) | CC (L), CD (S) |
| 14 | View and listen to a range of texts for enjoyment and interest. | CC (L) | CC (L) | CE (L) |
| 15 | Recognize icons and symbols in various texts found in familiar contexts (e.g., printed and digital texts, books, magazines, environmental print). | CD (L), CE (S) | CD (L), CE (S) | CF (L), CG (S) |
| 16a | Engage with or respond to a range of texts (View or listen to spoken texts) | CF (L), CG (S) | CF (L), CG (S) | CH (L), CI (S) |
| 16b | Engage with or respond to a range of texts (Identify a variety of purposes for viewing and listening to texts) | CH (L), CI (S) | CH (L), CI (S) | CJ (L), CK (S) |
| 16c | Engage with or respond to a range of texts (Discuss what is interesting or entertaining in a text) | CJ (L), CK (S) | CJ (L), CK (S) | CL (L), CM (S) |
| 16d | Engage with or respond to a range of texts (Express personal preferences) | CL (L), CM (S) | CL (L), CM (S) | CN (L), CO (S) |
| 17 | Give reason/s for choosing books/texts for enjoyment and interest. | CN (L), CO (S) | CN (L), CO (S) | CP (L), CQ (S) |
| 18a | Record and report ideas and events using some learnt vocabulary. (Note and report main points) | CP (L), CQ (S) | CP (L), CQ (S) | CR (L), CS (S) |
| 18b | Record and report ideas and events using some learnt vocabulary. (Sequence up to key three (3) key events) | CR (L), CS (S) | CR (L), CS (S) | CT (L), CU (S) |
| 18c | Record and report ideas and events using some learnt vocabulary. (Relate ideas or events to one’s experience) | CT (L), CU (S) | CT (L), CU (S) | CV (L), CW (S) |
| 19 | Use own words in retelling information from various texts (e.g., legends, fables, and jokes). | CV (L), CW (S) | CV (L), CW (S) | CX (L), CY (S) |
| 20a | Draw and discuss information or ideas from a range of texts (e.g.,stories, images) (Note and describe main points (e.g., main characters and events)) | CX (L), CY (S) | CX (L), CY (S) | CZ (L), DA (S) |
| 20b | Draw and discuss information or ideas from a range of texts (e.g.,stories, images) (Sequence up to key three (3) key events) | CZ (L), DA (S) | CZ (L), DA (S) | DB (L), DC (S) |
| 20c | Draw and discuss information or ideas from a range of texts (e.g.,stories, images) (Infer the character’s feelings and traits) | DB (L), DC (S) | DB (L), DC (S) | DD (L), DE (S) |
| 20d | Draw and discuss information or ideas from a range of texts (e.g.,stories, images) (Predict possible endings) | DD (L), DE (S) | DD (L), DE (S) | DF (L), DG (S) |
| 20e | Draw and discuss information or ideas from a range of texts (e.g.,stories, images) (Relate ideas or events to one’s experience) | DF (L), DG (S) | DF (L), DG (S) | DH (L), DI (S) |

### Mathematics

Sheet: `TERM 1-3 MATHEMATICS`. Rating: `A` to `E`. Learner rows: 16–65 / 67–116 (male / female).

| Term | Column | Item | Competency |
|---|---|---|---|
| 1 | K | 1 | Count up to 100 (includes counting up or down from a given number and identifying a number that is 1 more or 1 less than a given number). |
| 1 | L | 2 | Read and write numerals up to 100. |
| 1 | M | 3 | Recognize and represent numbers up to 100 using a variety of concrete and pictorial models (e.g., number line, block or bar models, and numerals). |
| 1 | N | 4 | Compare two numbers up to 20. |
| 1 | O | 5 | Order numbers up to 20 from smallest to largest, and vice versa. |
| 1 | P | 6 | Describe the position of objects using ordinal numbers: 1st, 2nd, 3rd, up to 10th. |
| 1 | Q | 7 | Compose and decompose numbers up to 10 using concrete materials |
| 1 | R | 8 | Illustrate addition of numbers with sums up to 20 using a variety of concrete and pictorial models and describes addition as “counting up,” and “putting together.” |
| 1 | S | 9a | Illustrate by applying the following properties of addition, using sums up to 20: (the sum of zero and any number is equal to the number) |
| 1 | T | 9b | Illustrate by applying the following properties of addition, using sums up to 20: (changing the order of the addends does not change the sum) |
| 1 | U | 10 | Solve problems (given orally or in pictures) involving addition with sums up to 20. |
| 1 | V | 11 | Identify simple 2-dimensional shapes (triangle, rectangle, square) of different size and in different orientation. |
| 1 | W | 12 | Compare and distinguish 2-dimensional shapes according to features such as sides and corners. |
| 1 | X | 13 | Compose and decompose triangles, squares, and rectangles. |
| 1 | Y | 14 | Measure the length of an object and the distance between two objects using non-standard units. |
| 1 | Z | 15 | Compare lengths and distances using non-standard units. |
| 1 | AA | 16 | Solve problems involving lengths and distances using non-standard units. |
| 2 | AB | 1 | Order numbers up to 100 from smallest to largest, and vice versa. |
| 2 | AC | 2 | Counts by 2s, 5s and 10s up to 100. |
| 2 | AD | 3 | Determine: the place value of a digit in a 2-digit number |
| 2 | AE | 4 | Determine: the value of a digit |
| 2 | AF | 5 | Determine: the digit of a number, given its place value |
| 2 | AG | 6 | Decompose any 2-digit number into tens and ones. |
| 2 | AH | 7 | Add numbers by expressing addends as tens and ones (expanded form). |
| 2 | AI | 8a | Add numbers with sums up to 100 without regrouping, using a variety of concrete and pictorial models for: (2-digit and 1-digit numbers) |
| 2 | AJ | 8b | Add numbers with sums up to 100 without regrouping, using a variety of concrete and pictorial models for: (2-digit and 2-digit numbers) |
| 2 | AK | 9 | Solve problems (given orally or in pictures) involving addition with sums up to 100 without regrouping. |
| 2 | AL | 10 | Illustrate subtraction involving numbers up to 20 using a variety of concrete and pictorial models and describes subtraction as “taking away.” |
| 2 | AM | 11 | Find the missing number in addition or subtraction sentences involving numbers up to 20. |
| 2 | AN | 12 | Write an equivalent expression to a given addition or subtraction expression (e.g., 2+3 = 1+4; 10-5 = 6-1). |
| 2 | AO | 13 | Solve subtraction problems (given orally or in pictures) where both numbers are less than 20. |
| 2 | AP | 14a | Subtract numbers where both numbers are less than 100 using concrete and pictorial models, without regrouping: (2-digit minus 1-digit numbers) |
| 2 | AQ | 14b | Subtract numbers where both numbers are less than 100 using concrete and pictorial models, without regrouping: (2-digit minus 2-digit numbers) |
| 2 | AR | 15 | Subtract numbers by expressing minuends and subtrahends as tens and ones (expanded form), without regrouping. |
| 2 | AS | 16 | Collect data in one variable through a simple interview. |
| 2 | AT | 17 | Present data in a pictograph without a scale. |
| 2 | AU | 18 | Interpret a pictograph without a scale. |
| 2 | AV | 19 | Organize data in a pictograph without a scale into a table. |
| 3 | AW | 1 | Determine the next term/s in a repeating pattern (patterns could use rhythmic properties, visual elements in the arts, …) |
| 3 | AX | 2 | Create repeating patterns using objects, images, or numbers. |
| 3 | AY | 3 | Illustrate 1/2 and 1/4 as parts of a whole. |
| 3 | AZ | 4 | Compare 1/2 and 1/4 using models. |
| 3 | BA | 5 | Count halves and quarters. |
| 3 | BB | 6 | Recognize coins (excluding centavo coins) and bills up to ₱100 and their notations. |
| 3 | BC | 7 | Determine the value of a number of bills and/or a number of coins (excluding centavo coins) up to ₱100. |
| 3 | BD | 8 | Compare different denominations of peso coins (excluding centavo coins) and bills up to ₱100. |
| 3 | BE | 9 | Solve 1-step problems (given orally or in pictures) involving addition of money where the sum is up to ₱100, or subtraction of money where both amounts are less than ₱100. |
| 3 | BF | 10 | Identify the position of objects moved in half turn or in quarter turn, in clockwise or in counter-clockwise direction, given an initial facing direction. |
| 3 | BG | 11 | Read and write time by the hour, half hour, and quarter hour using an analog clock. |
| 3 | BH | 12 | Give the days of the week and months of the year in the correct order. |
| 3 | BI | 13 | Determine the day and month of the year using a calendar. |
| 3 | BJ | 14 | Solve problems involving time (hour, half hour, quarter hour, days in a week, and months in a year). |

### GMRC

Sheet: `TERM 1-3 GMRC`. Rating: `A` to `E`. Learner rows: 15–64 / 66–115 (male / female).

| Term | Column | Item | Competency |
|---|---|---|---|
| 1 | K | 1 | Tiwala sa Sarili (Self-Confidence) |
| 1 | L | 2 | Pagiging Totoo (Sincerity) |
| 1 | M | 3 | Tiyaga (Perseverance) |
| 1 | N | 4 | Madasalin (Prayerful) |
| 1 | O | 5 | Mapagpasalamat (Gratitude) |
| 1 | P | 6 | Magalang (Respectful) |
| 1 | Q | 7 | Kalinisan (Cleanliness) |
| 2 | R | 1 | Magalang (Respectful) |
| 2 | S | 2 | Responsable (Responsible) |
| 2 | T | 3 | Matulungin (Helpful) |
| 2 | U | 4 | Matulungin (Helpful) |
| 2 | V | 5 | Madasalin (Prayerful) |
| 2 | W | 6 | Kalinisan (Cleanliness) |
| 2 | X | 7 | Masunurin (Obedient) |
| 2 | Y | 8 | Tiwala sa Sarili (Self-Confidence) |
| 2 | Z | 9 | Mapagbigay (Generosity) |
| 3 | AA | 1 | Magalang (Respectful) |
| 3 | AB | 2 | Kalinisan (Cleanliness) |
| 3 | AC | 3 | Mapagmalasakit (Compassion) |
| 3 | AD | 4 | Mapagbigay (Generosity) |
| 3 | AE | 5 | Mabuting Mamamayan (Good Citizenship) |
| 3 | AF | 6 | Magalang (Respectful) |
| 3 | AG | 7 | Mapagmalasakit (Compassion) |
| 3 | AH | 8 | Pagmamahal sa Bayan (Love of Country) |

### Makabansa

Sheet: `G1 PACE FORM MAKABANSA`. Rating: `A` to `E`. Learner rows: 15–64 / 66–115 (male / female).

| Term | Column | Item | Competency |
|---|---|---|---|
| 1 | K | 1a | Nailalarawan na ang bawat tao ay may iba’t-ibang: (Katangiang Pisikal) |
| 1 | L | 1b | Nailalarawan na ang bawat tao ay may iba’t-ibang: (Pangangailangan) |
| 1 | M | 2 | Naipaliliwanag ang karapatan at tungkulin ng bawat bata. |
| 1 | N | 3 | Napahahalagahan ang indibidwalidad ng bawat tao. |
| 2 | O | 1 | Naipaliliwanag ang konsepto ng pamilya batay sa bumubuo nito tulad ng two-parent, solo parent, extended family, at iba pa. |
| 2 | P | 2 | Naipaliliwanag ang papel at tungkulin ng mga kasapi ng pamilya. |
| 2 | Q | 3 | Napahahalagahan ang papel at tungkulin ng mga kasapi ng pamilya. |
| 3 | R | 1 | Nailalahad ang mga batayang impormasyon tulad ng pangalan, pinagmulan, laki at lawak, kinaroroonan, at kwento ng sariling paaralan. |
| 3 | S | 2 | Naipaliliwanag ang tungkulin ng mga taong bumubuo sa paaralan tulad ng punong-guro, guro, doctor, nars, dyanitor, mag-aaral at iba pa. |
| 3 | T | 3 | Natutukoy ang kahalagahan ng mga palatandaan at estruktura mula sa tahanan patungo sa paaralan. |
| 3 | U | 4 | Napahahalagahan ang sariling paaralan bilang bahagi ng pamayanan. |
| 3 | V | 5 | Natutukoy ang iba pang kasapi ng pamayanan na umaagapay sa pamilya at paaralan. |
| 3 | W | 6 | Naipaliliwanag ang papel ng mga kasapi ng kinabibilangang pamayanan. |
| 3 | X | 7 | Napahahalagahan ang papel ng mga kasapi ng kinabibilangang pamayanan. |

### Attendance Summary

Enter the days present per month. Learner rows: 13–62 / 64–113 (male / female). Row 116 holds the class days, already filled in; change them only if your calendar differs.

| Month | Column | Class days |
|---|---|---|
| June | F | 16.0 |
| July | G | 23.0 |
| August | H | 19.0 |
| September (Term 1) | I | 11.0 |
| September (Term 2) | J | 11.0 |
| October | K | 22.0 |
| November | L | 19.0 |
| December | M | 13.0 |
| January | N | 20.0 |
| February | O | 20.0 |
| March | P | 21.0 |
| April | Q | 6.0 |

### SF9 report card

| Cell | Input | Type | Required | Notes |
|---|---|---|---|---|
| D15 | SF9: learner shown | text | Yes | Pre-filled with 'sample'. Must match a name in the roster exactly. The sheet shows one learner at a time. |
| C5 | SF9 heading: region | text | Yes |  |
| C6 | SF9 heading: schools division office | text | Yes |  |
| C7 | SF9 heading: district | text | Yes |  |
| C8 | SF9 heading: municipality/city, province | text | Yes |  |
| C10 | SF9 heading: school name | text | Yes | Pre-filled with 'ABC ELEMENTARY SCHOOL'. |
| C13 | SF9 heading: school year | text | Yes |  |
| M72 | SF9: adviser name above signature line | text | Optional | Inferred from the layout. |
| M75 | SF9: school head name above signature line | text | Optional | Inferred from the layout. |

### PACE form

| Cell | Input | Type | Required | Notes |
|---|---|---|---|---|
| G6 | PACE: learner shown | text | Yes | Pre-filled with 'sample'. Must match a name in the roster exactly. The sheet shows one learner at a time. |

### Template problems

| ID | Severity | Where | Problem |
|---|---|---|---|
| G1-1 | High | PACE - GRADE 1: I139:I161, R98:R152 | The Term 3 Language sheet has an extra 'school' block (AS:AT), but PACE still uses the old positions. Most Term 3 Language ratings after that point appear beside the wrong competency. |
| G1-2 | High | TERM 3 LANGUAGE: AQ:AR, AS:AT | Competency 6b, 'school', appears twice. AQ:AR is the one PACE shows as 'school'. PACE shows AS:AT as 'community', while the real community columns are AU:AV. |
| G1-3 | Medium | PACE - GRADE 1: I109, I110, R112, R141 | Wrong source: I109 and I110 read the Reading sheet instead of Language, R112 reads Term 2 and R141 reads Term 1. All four should read Term 3 Language. |
| G1-4 | Medium | SF9 - GRADE 1: Q26 | July attendance shows the August figure (lookup column 6 instead of 5). |
| G1-5 | Medium | TERM 1-3 MATHEMATICS: F16:F65, H16:H65 | Male learners show the next learner's LRN and birthdate: the formulas are one row off. |
| G1-6 | Medium | SF9 - GRADE 1 and PACE - GRADE 1: D15, G6 | Each form shows one learner at a time. A full class needs one copy per learner. Lookups use names, so two learners with the same name will both show the first one. |
| G1-7 | Low | TERM 1 and TERM 2 READING & LITERACY: CT:CW, CY, DB:DE | These columns are blacked out for Terms 1 and 2 but still have a dropdown (in Term 2, so do CI:CJ). Leave them blank. |
| G1-8 | Low | TERM 2 READING & LITERACY: CY | Competency 23 (writing) is blacked out for male learners but open for female learners. Treated as not assessed in this map. |
