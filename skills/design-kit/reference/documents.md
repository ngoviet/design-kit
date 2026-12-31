# Documents: Word, PowerPoint, Excel, PDF

Read this before you check, repair or restyle a .docx, .pptx, .xlsx or .pdf. The commands do what can be measured. You do what needs someone who
understands the content. † marks this kit's own number: a starting point, not a finding.

## The loop

1. **Keep the original.** Every change goes to a new file; the user's file is only read.
2. `design-kit check-doc <file|folder> --strict`, then open the page sheets in `.design-kit/shots/docs/`. **"not measured" is not a pass**:
   `design-kit setup --docs` gets pdf.js, the user installs LibreOffice. `--office` draws with the Microsoft Office on this Windows machine and shows what
   Office readers see; ask first, since it starts their Office. It skips a file that would make Office contact another machine.
3. `design-kit fix-doc <file> --dry-run`: `fixed` is what it does alone, `asks` is what it has to be told, each with its exact key.
4. Read the document, write the answers file (below).
5. `design-kit fix-doc <file> --ra <copy> --answers answers.json`, always on the original. **Finish the answers before you restyle**: running it again
   starts from the original, and a restyle done in between is gone. `asks` may be empty: then nothing is left for you to answer.
6. `check-doc <copy> --strict`, its page sheet beside the original's: same words, same order, same number of pages unless that was the fix.
7. Restyle the copy (below) into a third file, then `check-doc <restyled> --against <original> --strict` and look at the sheets again. One round is
   restyle, check, look. At most 3 rounds.

Ending at `fail` is a right ending when only the user can decide: say which finding is left and what you need to know.

## Answers come from the content

```json
{
  "title": "Báo giá nồi cơm điện, tháng 1/2027",
  "alt": { "slide 2 · Picture 4": "Nồi cơm điện 3 lít, nắp mở, thấy lòng nồi chống dính", "slide 1 · Picture 2": null },
  "headings": { "paragraph 4": 1, "paragraph 9": 2 },
  "tables": { "slide 3 · Table 2": true },
  "columns": { "Kho!C": ",", "Kho!E": "dmy", "Kho!A": "text" }
}
```

- **alt**: what the picture shows and why it is there, one sentence in the document's language. Open the picture first. For a chart: what is plotted and the
  one thing it shows, read from its data. `null` only for decoration.
- **headings**: the level in the outline: 1 for a chapter, no level skipped. The look stays as it was, unless the file already has real headings of that level.
- **tables**: `true` only when the first row names the columns. In a PowerPoint table with a style that row and the color bands change: look after.
- **columns**: `","` or `"."` is the **decimal** mark: `"1.234"` read with `","` is 1234. `03/04/2026` is April or March: `"dmy"`, `"mdy"`. Read the neighbours
  and the totals; one cell nobody can read keeps the whole column as it is, and so does a column with two currencies: split it first. `"text"` for codes.
- **title**: names the topic, not the file.

Two readings left, or a picture you cannot identify → ask the user. A finding left open is better than a made-up answer.

## Restyle: right first, then good-looking

Use the company's own template, colors and font when there is one. Colors that differ from page to page are not a template: ask, or pick one. Change **styles, the slide master, cell styles**, not one paragraph at a time: one change
fixes every page and the file stays easy to edit. A file that hard-codes size and color on every run ignores its styles: clear those attributes first, in the
same step for every run of that role.

**With what**: a library that is already here and keeps what it does not know (python-docx, python-pptx, openpyxl for a workbook without charts or pictures).
None → edit the XML inside the zip, with a zip library installed with `--ignore-scripts` in a folder of your own, never in the user's project.

| | Do | Avoid |
| --- | --- | --- |
| All | one font family, two at most; one accent color on few things; equal gaps between equal things | color as the only signal; bold, color and capitals on the same line |
| Word | title, headings, body, captions as styles; body 11 pt, headings 14 and 18 pt†; numbers right-aligned, the unit in the header row; light header row, thin rules | a box around every cell, spaces or empty paragraphs to move text |
| PowerPoint | one message per slide, said in its title; text in placeholders, 18 pt or more: too much → split the slide; shapes that mean the same share one color | shrinking text to fit, a picture stretched to fill |
| Excel | data as a plain rectangle; header row frozen and repeated in print; `#,##0` for amounts, `0.0%` for ratios, `dd/mm/yyyy`, the unit in the header; numbers right-aligned; a total row that stands out; A4, one page across, page numbers | merged cells in data, a unit typed into a number, red as the only minus sign, a format that hides digits (`#,##0,`) |
| Charts | bars from zero; at most 4 category colors; labels on the marks instead of a legend | 3D, two value axes, more digits than the reader needs |
| PDF | fix the source, export again with tags and a title | editing the PDF |

### If you edit the XML

Order matters: `a:rPr` holds `a:ln`, fill, effects, `a:latin`, `a:ea`, `a:cs`, `a:hlinkClick`; `a:pPr` holds `a:lnSpc`, `a:spcBef`, `a:spcAft`, bullets, `a:tabLst`; `a:tc` holds
`a:txBody` then `a:tcPr`; `w:pPr` starts with `w:pStyle`, `w:rPr` with `w:rStyle`. In the wrong order PowerPoint opens the file and drops the formatting, or the cell's text.
Some values make Office refuse the whole file while LibreOffice opens it: `algn="center"` (it is `ctr`), `sz="20.5"` (hundredths: `2050`), `val="#1F3A5F"` (no `#`), a shape
without `a:bodyPr`, `w:jc w:val="middle"`, a table cell without a paragraph. No check looks for these: **open the result in the real Office before you hand it over**
(`--office` fails on a file Office refuses) and read the page, since dropped text does not fail. Renaming a sheet means its formulas, defined names and
print areas too.

### Charts

`chart` and `chart-colour` read the chart inside the file; `fix-doc` never changes one, since that changes what the reader concludes. Tell the user, or do it in the program
that made the file: axis from 0 for columns, bars and areas; no 3D; no "Total" among slices; labels taken from the data, not typed. A soft note about an **automatic** axis means that
Excel will cut it by itself because the numbers lie close together: set the minimum to 0 by hand, or use a line or dots.

## What must survive

- Words, numbers, dates, formulas, order, pictures, charts, comments, tracked changes. `fix-doc` compares both files itself. **After any other tool run
  `check-doc <new> --against <original> --strict`**: a library that rewrites the whole file can drop what it does not know (`exceljs` loses every chart).
  Thousands separators, a unit moved to the header, curly quotes and split paragraphs count as the same. Tell the user every `kept` line that is left.
- It reads content, not looks, and it cannot say that a number was right to begin with. **It does not see**: numbers Word makes by itself (a list that runs on from 4
  instead of starting at 1), which rows a merged cell covers, the ranges behind a chart, a defined name or a drop-down list, text inside pictures, what a macro does.
  Text on the slide master and a figure moved to another label are only soft. Look at those yourself. Text in an old TCVN3 or VNI font turned into Unicode is reported as
  lost although it is right: compare it by eye.
- A wrong number, a typo, a `#DIV/0!`, a total that misses a row: report the cell or page, do not correct it unasked. "Fix the errors" does not cover an
  **amount**: for `sums`, say both readings (the price is wrong, or the total is) and ask.
- The grouping mark a reader sees in Excel, dot or comma, follows the regional settings of their computer, not the file.
- Signed, restricted or password-locked: tell the user, do not remove the lock. `.doc`, `.xls`, `.ppt`: ask for a copy in the new format; in a folder they are named as not
  read and `--strict` fails.

## The file is private

Documents hold customer names, prices, debts, and the page sheets show them. The default folder keeps itself out of git. Never put a sheet on a page others can
open, and delete the sheets when the work is done. Neither command sends anything anywhere.

## Report

The verdict before and after; what the command changed; **what you answered** (alt text, heading levels, how each column was read), for the user to confirm; what
you restyled; what is left and why; what was not measured, and which program drew the pages.

## No command yet

Labels, diagrams, maps, email, ink and bleed of print files: `docs/tieu-chi-tai-lieu-va-hinh.md` (Vietnamese, §4–9) has the criteria with
their sources. Measure by hand, and say in the report that no gate ran. Ads, flyers, Canva, PSD, AI, CDR, QR codes
and charts that are only a picture have `check-art`: `reference/artwork.md`. Video and captions have `check-video`: `reference/video.md`.
