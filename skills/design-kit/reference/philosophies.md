# Design philosophies: what each one makes you decide

Read this after picking a direction (SKILL §1) and before the task map, for a new product or a page that must not look like every other
one. The direction gives shape, type and material. A philosophy settles what to leave out, what to show and what to ask. It is a set of
decisions, not a look: Swiss style is not "use Helvetica".

1. Apply the two that always hold.
2. Take **one lead and one counterweight** from the table. Three leads cancel out.
3. Write both in the project's `DESIGN.md`, each with **the element that carries it** ("Calm: a room tile has no color until something is
   wrong"). Delete a claim nothing on the page carries: in 120 interfaces made by five AI tools, over a quarter of the stated design reasons
   were not in the page at all [1].
4. Look for each *sign* in the screenshots before you show them.

Strength: **S** several studies, **M** one study with a described sample, **W** guidance or convention. † marks this kit's own number: a
starting point, not a finding. M-codes are patterns in `ux-patterns.md`.

## Choose

| Product | Lead | Counterweight |
| --- | --- | --- |
| Admin tool open for hours | Cooper, Raskin | Norman: keep every control recognizable |
| Dashboard, smart home | Calm | Seamful: age and doubt beside the number |
| Report, docs | Tufte (charts), Swiss (pages) | Gestalt: spacing before boxes |
| Landing page, shop front | Norman: one obvious action | Rams: claim only what is true |
| Payment, alarm, health | Norman, under stress | Rams: remove the rest |
| Learning, family | Norman, relaxed | Slow: one pause, a clear end |
| AI assistant, agent | Accountable delegate | Seamful: say what it does not know |
| One product, one story, long reading | Emptiness | Norman: the first screen still names the task |

## Always

**Honest choice.** Refusing, leaving and correcting cost no more than accepting.
- *Decide:* refuse sits beside accept, in the same layer, in the same size; consent starts off, one switch per purpose; the order button comes
  after an itemized total people can still edit (M10).
- *Sign:* the way out is visible without a second tap. Checks: `consent-default`, and "Never" in `ux-patterns.md`.
- *Harms:* a dangerous pair, which is not an equal one: for "delete or keep", error-proofing sets the weight.
- *Why:* mild dark patterns took sign-ups for a paid plan from 11% to 26%, aggressive ones to 42%; the mild ones caught people with less
  schooling most (M, 1,963 people) [2]. In Vietnam it is also law: no default consent [3]; goods, delivery, tax, shipping and payment shown
  before the order, and editable [4].

**Error-proofing (poka-yoke).** Stop the slip where it happens, so it never becomes an error message.
- *Decide:* disable what cannot work **and say why beside it**; state the format before typing, not after; put destructive actions apart from
  everyday ones, by place and by shape (M07, M20).
- *Sign:* a control that cannot be pressed has its reason in the same picture; the format is readable before anything is typed.
- *Harms:* names, addresses, creative work: odd is not wrong there.
- *Why:* forms rebuilt to published guidelines were sent with fewer failed tries (M, 65 people) [5].

## Leads and counterweights

**Rams: less, but better.** What serves no use goes.
- *Decide:* after the first full build, **remove at least three things and name them in your report**†. Tell yourself to "edit", never to
  "improve". No icon, badge or number that changes no decision.
- *Sign:* cover an element; if no task is lost, it goes. *Harms:* children's screens, first-visit selling.
- *Why:* people overlook fixes that take something away; GPT-4 added more than people did, and more again when told to "improve" instead of
  "edit" (M, 588 people, 680 runs) [6]; Claude 3.5 Sonnet leaned the same way [7]. **This one corrects you, not the user.**

**Gestalt: nearness is structure.**
- *Decide:* the gap between groups is at least 1.5 times the gap inside†; a label sits nearer its own field than the one before; a card or a line
  only where spacing cannot do it.
- *Sign:* blur the screenshot; the groups are still there. Check: `label-gap`. *Harms:* dense tables and toolbars, where the wider gap costs rows: a line
  is cheaper there.
- *Why:* how strongly things group falls off steeply as the relative distance grows (S for perception, dot patterns) [8]; NN/g sees the
  evenly spaced form often and calls it a mistake [9].

**Norman: signifiers, and the state people are in.**
- *Decide:* every control shows a fill, border, underline or icon at rest; plain text never wears that look; **one or two filled buttons per
  screen** [10]. On payment, error, lock and alarm screens drop the playfulness: people under stress see less.
- *Sign:* a still picture shows everything that can be pressed. Check: `primary-count`. *Harms:* dense tables, where cues everywhere are noise.
- *Why:* weak cues cost 22% more looking time (M, 71 people) [11].

**Tufte: ink for data.**
- *Decide:* bars start at 0; **the title states the finding** ("Đơn hàng giảm từ tháng 9"), with a verb; one series takes the accent, the rest go
  grey; label the line, not a legend.
- *Sign:* the chart title is a sentence. *Harms:* posters, persuasion.
- *Why:* cut-off bars misled readers even after a warning (S, 5 studies) [12]; a headline and a highlight raised clarity and recall, removing clutter
  alone did not (M, 24 people) [13]. "More data-ink is better" is not settled.

**Cooper: goals, and how long the window stays open.**
- *Decide:* write the end condition before the layout ("mọi đơn hôm nay đã có người giao"). Open for hours → full width, rows of 36–40 px,
  shortcuts, no hero†. Open for seconds → one function, no sidebar, 44 px controls†.
- *Sign:* the number of controls in the first view fits the length of a visit. *Harms:* people who come once a month: shortcuts and dense rows
  explain nothing to them. *Why:* W; no study found, but it is the best first question on density.

**Raskin: habit does the work.**
- *Decide:* a command keeps its place in every state; never reorder a menu by use, let people pin; undo instead of confirm (M20); no
  "beginner / expert" switch.
- *Sign:* lay the screenshots of every state side by side: each command sits in the same spot.
- *Harms:* rare tasks, which need guidance instead. *Why:* fixed menus were faster than menus that rearrange themselves, and most people
  preferred arranging their own (M, 27 people) [14].

**Calm: the edge of attention.**
- *Decide:* only the abnormal gets color and words (M22); nothing moves at rest; notices that can wait come in a few batches a day, **smoke, gas,
  water and intrusion never wait** (M21).
- *Sign:* no saturated area when all is well. *Harms:* games, selling. Calm is not "less information".
- *Why:* three batches a day raised well-being, no notices at all raised anxiety (M, 237 people) [15].

**Seamful: show where the knowledge ends.**
- *Decide:* "5–8 phút", not "6 phút"; age and source beside every live number (M18); the seams that change a decision, and only those.
- *Sign:* each live number has a time or a range next to it. *Harms:* alarms, where a range delays the act: what to do comes first, how sure second.
- *Why:* a single number is read as more exact than it is; showing the doubt improved trust and decisions in several everyday settings (S) [16].

**Slow: friction in the right place.**
- *Decide:* one pause per flow, right before the step that cannot be undone or that others will see (M30); in learning, people answer before
  the AI does; sessions end instead of running on (M25).
- *Sign:* one pause in the whole flow, and it says what will happen and to whom.
- *Harms:* frequent or urgent work. *Why:* making people think first cut blind trust in the AI, and they liked those designs least (M, 199
  people) [17]: use it where a mistake is expensive, not everywhere.

**Swiss: a grid is a promise.**
- *Decide:* at most four left text edges at 1280 px†, one type scale, ragged right, white space that is the same on every page.
- *Sign:* count the left edges. *Harms:* everything looks alike; it needs a signature. *Why:* W.

**Emptiness (ma, liubai, Đông Hồ paper).** Hara: emptiness is not simplicity but a vessel the reader fills [18].
- *Decide:* one object or one question per screen; cut content **before** adding space; tight inside a group, one very wide gap between groups.
- *Sign:* the widest gap is several times the usual one. *Harms:* comparison, dashboards, first-time forms. *Why:* W; no interface study found.

**Accountable delegate (AI products).** An agent goes only as far as people can see, stop and undo.
- *Decide:* say "AI" in words before the first message (law in Vietnam since 1/3/2026 [19]); **one approval for the whole plan**, because people tune
  out repeated prompts [20], then stop again before money or anything sent out (M30); an always visible Stop; no sparkle icon as a stand-in for words.
- *Sign:* plan, Stop and the step that cannot be undone fit in one screenshot. *Harms:* small jobs an Undo covers, where approving costs more than
  the job. *Why:* W, vendor guidance.

**Attention on loan (media, learning, home).** Borrow attention for a task, then give it back.
- *Decide:* the next item needs a tap; lists end with an end; one switch for autoplay, streaks and optional notices.
- *Sign:* scrolling down twice reaches an end or a button. *Harms:* what people start in order to leave it running: music, a photo frame, a kiosk.
- *Why:* with autoplay off, sessions got shorter (M, 76 Netflix users) [21].

**One ink first (Đông Hồ prints, Vietnamese type).** The black outline is printed last and holds the picture together [22].
- *Decide:* settle the hierarchy in greyscale, then choose colors; few flat colors, one meaning each; tone marks are part of the letter: reject a
  font whose marks touch their neighbors [23].
- *Sign:* the order of importance survives a greyscale screenshot. *Harms:* pages led by photos; charts with more series than a few flat colors can
  name. *Why:* W, craft practice; no interface study found.

**Familiar frame, one signature.** Keep the structure people expect; spend all novelty on one thing.
- *Decide:* navigation, forms and payment stay ordinary. The signature ("Dấu riêng" in `DESIGN.md`) comes from the product's own data, object
  or words, and changes structure or content, not only the hue.
- *Sign:* with the logo covered you still know whose page it is. *Harms:* a one-off page (an event, a portfolio), where the surprise is the point.
- *Why:* simple and typical sites were rated most beautiful at first sight (M, 119 real sites) [24]; layouts made by AI tools converge while their colors differ [1].

**Universal design** is the floor under all of them: the same way in for everyone, essential messages in two senses, dangerous controls shielded.
The gate measures part of it (contrast, targets, keyboard, reflow); nothing said by color or sound alone is yours to check.

## Platforms: constraints, not philosophies

Apple marks the main button by style, one or two per view. Material 3 Expressive marks it by size and place; removing the labels hurt. This kit
marks it by its fill in all six directions; in `vui` and `dam` make the one button that matters most larger too†.

## Do not build on these

- **"Asian (or Vietnamese) users like dense pages."** In ratings from 43 countries, page traits and demographics together explained 7% of how much
  people liked a page [25]. Set density by task and by how often it is used.
- **"Attractive things work better."** Effect on performance across 25 studies: g = 0.12, small [26]. Beauty changes what people expect, not
  how fast they finish.
- **"Material 3 Expressive is four times faster."** "Up to", for spotting a Send button that had also been made larger and moved [27].
- **"Users judge trust in 50 ms", "white space raises comprehension 20%".** The first study asked about liking, not trust; for the second
  we found no source that opens.

## Sources (opened 26/12/2026)

[1] arxiv.org/abs/2607.22928 (preprint) · [2] Luguri & Strahilevitz, oag.ca.gov "shining-a-light-on-dark-patterns" · [3] Decree 356/2025/NĐ-CP,
Art. 6(3) · [4] Law 122/2025/QH15, Art. 12 · [5] research.google.com/pubs/archive/42513.pdf · [6] arxiv.org/abs/2404.16692 ·
[7] arxiv.org/abs/2409.02569 · [8] Kubovy et al. 1998, lirias.kuleuven.be/retrieve/93542 · [9] nngroup.com/articles/form-design-white-space ·
[10] Apple HIG, Buttons · [11] nngroup.com/articles/flat-ui-less-attention-cause-uncertainty · [12] Yang et al. 2021, gwern.net ·
[13] Ajani et al., par.nsf.gov/servlets/purl/10350268 · [14] Findlater & McGrenere 2004 · [15] Fitz et al. 2019 · [16] Kay et al. 2016, "When (ish)
is My Bus?", its review of earlier studies · [17] Buçinca et al. 2021, arxiv.org/abs/2102.09692 · [18] designanthologymag.com, Kenya Hara · [19] Law 134/2025/QH15, Art. 11(1) ·
[20] anthropic.com/research/trustworthy-agents · [21] arxiv.org/abs/2412.16040 · [22] ich.unesco.org, Đông Hồ woodblock printing ·
[23] vietnamesetypography.com/design-challenges · [24] Tuch et al. 2012, research.google.com/pubs/archive/38315.pdf · [25] Reinecke & Gajos
2014 · [26] Thielsch et al. 2019 · [27] design.google/library/expressive-material-design-google-research
