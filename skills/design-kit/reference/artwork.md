# Artwork: ads, posts, covers, flyers, and the files they come from

Read this before you check, judge or rebuild a picture with words in it, or a Photoshop, Illustrator, CorelDRAW or Canva design. The command measures.
You read the words, say where they are, and judge what no number shows. † marks this kit's own number: a starting point, not a finding.

## The loop

1. `design-kit check-art <file> [--for reels|instagram|link|youtube|youtube-banner|zalo|google-play|merchant] [--print 210x297]`. The first run saves a sheet in
   `.design-kit/shots/art/` with a ruler along the picture.
2. Live text (.psd, .ai, PDF) is measured at once. **Text that is only pixels has to be pointed at**: open the sheet, write `<picture name>.regions.json`
   beside the file (below), run again with `--strict`. "Not measured" is not a pass.
3. Open the new sheet. Is every box on its words? Then answer the four questions beside the picture: real size, grayscale, squint, colour difference.
4. Fix the source, export again, run again. At most 3 rounds. No source left: advise, or rebuild (below).

## The regions file

```json
{ "size": [1080, 1350],
  "text": [ { "text": "SALE CUỐI NĂM", "box": [120, 130, 712, 112], "color": "#ffe600", "bold": true },
            { "text": "Giảm 20%\nđến hết 31/01", "box": [560, 440, 380, 104], "color": "#00a651" } ],
  "items": [ { "name": "nồi cơm điện", "box": [60, 770, 225, 300] } ],
  "codes": [ { "name": "mã đặt hàng", "box": [800, 1080, 200, 200], "says": "0912 000 000" } ],
  "charts": [ { "name": "điện mỗi tháng", "kind": "column", "box": [80, 420, 600, 300], "unit": "kWh",
                "values": [ { "label": "Cũ", "value": 30, "color": "#9aa4ad", "box": [120, 440, 120, 260] },
                            { "label": "Mới", "value": 18, "color": "#00a651", "box": [300, 544, 120, 156] } ] } ] }
```

- `size` is the picture **you** read the numbers from, so a scaled-down view is fine; its shape must match. Numbers read off the ruler of the sheet are pixels of the
  file (points in a PDF or .ai): leave `size` out.
- **Every word that is in the picture, one entry per block of one colour and one size**, `\n` where the line breaks. A missing break makes the letters look twice as
  tall, and the command then says that the text does not fit its box.
- Close around the letters, accents included, and inside the panel or button they sit on. `color` is the letters, not the outline or the shadow.
- `items`: the product, the face, the button, the code. They are held against the parts a place covers, and their share of the colour difference is listed.
- `codes`: codes that read are found without help. Box every one **you see**, so that one that does not read is a finding instead of silence. `says` is what the picture
  claims it holds (an account number, an address): it is compared with the content. You looked and there is none: `"codes": []`.
- `charts`: copy the numbers printed on the chart (`1290000`, not `"1.290.000"`), the machine measures the shapes. `kind`: `column` stands up, `bar` lies down, both need
  a `box` for each value; `pie` and `line` do not. No numbers on the chart: that is your finding, do not guess them.
- No words at all: `{"text": []}`. Never write that to silence the command.
- Several pages: give each entry its `page`, and list the pages you have looked at in `"pages": [1, 2]`. A page you never mention counts as not looked at.
- **"Not measured" with a reason is an instruction**, not an obstacle: a box that lies over another box, words that do not fit their box, a gap, a patch in the colour of
  the letters. Draw the box again. If the box was right, something covers the words or they fade out: that is your finding. Letters set far apart: add `px`.
- Beside a .psd or PDF with the same name the file serves both; text the source file already gives exactly is not measured twice.

## What to change for each finding

| Finding | Change |
| --- | --- |
| `contrast` | Take the colour it names, or put a plain panel or a dark or light band of the photo behind the words. An outline or a shadow alone rarely saves thin letters: only one that goes all the way round and reaches the ratio by itself makes the finding soft; then look at the small view. "Letters are missing": move what covers them. "No colour passes": the background runs from dark to light under the words, so only a panel or another spot helps |
| `text-size` | Cut words first, then enlarge. An ad that needs 11 px text says too much: move terms to the caption or the page it links to |
| `edge`, `safe-zone` | Move the words, not the frame |
| `place` | Recompose for the new shape. Do not stretch, and do not add bars |
| `code` | Does not read: make the code again from its content and place it as a vector or at full size, never a screenshot of a screenshot. Margin: four cells of plain light colour on every side. Holds an example address or not what the picture says: **stop and ask the user which one is right**, above all for a bank account |
| `code-print` | Dark cells on a light ground, not the reverse; a smaller logo in the middle; shorter content makes bigger cells |
| `chart` | Start the columns at 0. If the difference then looks too small to matter, it is small: write the difference as a number, or use a dot or line chart. Slices that do not add up: find out what is missing, do not scale them |
| `chart-colour` | One colour for the point that matters, grey for the rest; write names on the shapes instead of a legend |
| `fonts` | One family, or one for the headline and one for the rest. A pre-Unicode font (VNI-…, .Vn…): retype in a Unicode font, then read every accent |
| `sharpness`, `resolution` | Find the larger original. Enlarging does not add detail |
| `links` | CorelDRAW: embed the pictures, or send the PDF |

## Diagnosing what the command does not judge

Look at the sheet and write each point as **what you see → what it does to the reader → one change**. No beauty score, and no point without something on the sheet
to show for it. At most five points, the one that costs the most first.

| Look for | On the sheet | Usual change |
| --- | --- | --- |
| **The offer** | At real size, in two seconds†: what is it, what do I get, what do I do next? | One headline with the benefit, one line of proof, one action |
| **Order** | Squint: the first thing that stands out must be the product or the headline | Make one thing clearly the largest, at least 1.6 times the next†; everything else smaller and quieter |
| **Competition** | The colour-difference list: a large share under "everything else" is decoration pulling the eye | Remove dots, bursts, glows and frames before you move anything |
| **Colour** | The count of strong hue families and the vivid share. Many of each is noise; neither number has a limit from research | One dominant colour, one accent kept for the action, the rest neutral. Take the first from the product or the brand |
| **Grayscale** | Do headline, price and background still differ? | Change lightness, not only hue. This is also what colour-blind readers see |
| **Alignment** | Follow the left edges of the text boxes down the ruler | One or two shared edges; centre everything or nothing |
| **Grouping** | Is the price nearer to its product than to anything else? | Space inside a group smaller than the space around it |
| **Photo** | Cut-out edges, light from two sides, a face or product cut at a joint, a gaze that leaves the frame | A better photo beats every effect. Keep the product's real shape and colour |
| **Vietnamese** | Accents on capitals clear of the line above; no letter from another font | Line height 1.2 or more; a font with Vietnamese |

Do not present as rules: the rule of thirds, "more saturated sells more", "red means urgent". The studies the kit read do not support them
(`docs/tieu-chi-tai-lieu-va-hinh.md`, §11). What stands out first is **your** reading or a hint computed from colour, never eye tracking: say so.

## No editable source left

Say which of these you are doing; the user may want only the first.

1. **Advise.** The findings with their numbers, then your points, then what was not measured. Name the exact colour, size and place of each change, so a designer can
   do it without asking.
2. **Rebuild.** A page at the picture's exact size, from the kit's tokens: `<body style="margin:0;width:1080px;height:1350px">`, live text, the product photo cut from the old
   picture only when no better file exists. Same words, prices, dates and conditions: list what you could not read and ask; do not guess a digit.
   `design-kit check <page> --viewports 1080x1350 --schemes light --shots <dir>` saves it as `<dir>/<page>/light-1080.png`, exactly that size. Its `overflow`
   finding at 390 px is expected here: the page is a picture, not a site. Then `check-art` on the PNG with a regions file.
3. **Do not** paint over or refill part of a photo to hide old text without saying so, change how the product or a person looks, or add claims, badges, ratings or
   discounts that were not there.

## File by file

| File | What you get | Not here |
| --- | --- | --- |
| PNG, JPEG, WebP… | everything, once the text is pointed at. Font size is an estimate (−12 to +15%, decorative fonts up to 25% off). Of a moving picture only the first frame | the words: you read them |
| Photoshop | layers, live text, fonts, sizes, colours on the merged picture. Hidden layers are counted, not measured | CMYK, Lab, 32-bit, or saved without the merged picture: export a PNG. Words painted into a layer need a regions file |
| Illustrator | the PDF inside the .ai. Saved without it: save again with Create PDF Compatible File | text turned to outlines, and a scan with an invisible text layer, need a regions file |
| Canva | nothing on disk to open. Download **PDF Print** (text stays live) or PNG. An official Canva connector exists; the kit has read its documentation only, not run it | the design itself, unless that connector is there and the user agrees |
| CorelDRAW (X4 or later) | fonts, page size, linked pictures, leftover placeholder text, the small preview | how it looks: export a PDF or PNG. One real file was available to test this on |

The command changes no file. To change a design, change it in its own program, or rebuild. Export with the fonts present: a missing font is replaced in silence.

## Print

`--print 210x297` judges size in points (8 pt or more†) and the resolution of placed pictures at that size. **Not checked**: bleed, ink coverage, CMYK
conversion, PDF/X, spot colours, folds. Ask the printer for their profile and send a proof.

## Report

Verdict before and after; for each change the number that asked for it; your points, marked as judgement; what was not measured and why; which rules of the place were
used and that they change often. A design may hold prices or customers that are not public: the sheets show them, and the default folder keeps itself out of git.
