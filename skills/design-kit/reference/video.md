# Video, animated GIF, captions

Read this before you check, judge or advise on a clip. The command decodes and counts; you look at the scenes, read the words in them and judge.
† marks this kit's own number: a starting point, not a finding.

## The loop

1. `design-kit check-video <clip> [--for reels|shorts|tiktok|youtube|web]`. Captions named after the clip (`clip.srt`, `clip.vi.vtt`) are checked with it.
   It saves one picture per scene in `.design-kit/shots/video/<clip>/` and a sheet beside that folder.
2. Open the sheet. Then the words that are part of the picture: for every picture that has some, write `<picture name>.regions.json` beside it
   (`artwork.md`, "The regions file") and run `design-kit check-art <that folder> --strict`, with `--for reels` when it goes to Reels.
   **Until then nothing has measured the words in the video**, and your report says so.
3. Fix in the editing project, export again, run again. At most 3 rounds. You cannot fix the exported file: re-encoding it only loses quality.

## What to change for each finding

| Finding | Change |
| --- | --- |
| `flash` (hard) | Fewer than four flashes in any second, or a smaller area, or a smaller step between light and dark. A strobe, a glitch or a "camera flash" transition repeated fast is the usual cause. Tell the user plainly: this can set off a seizure |
| `flash` (soft) | Stripes, squares or lines of text that swap light and dark. The count cannot tell them apart, so `flash` also says "not measured": ask the user to watch that part. Text scrolling by is fine, a pattern that flips in place is not |
| `file` | Export or download it again. A file cut short plays until the cut, so nobody notices at first |
| `code`, `code-print` | As in `artwork.md`. In a video also the time: long enough to take out a phone and open the camera, at least 5 s† |
| `captions` | Save as UTF-8, correct the times named. Captions that start after the end belong to another cut of the video |
| `reading` | Fewer words before a longer time. Break the line where the sense breaks, not in the middle of a name or a number |
| `place` | Recompose for the shape; do not stretch, do not add bars. Bitrate and weight: export settings of the project |
| `bars` | Export at the shape of the picture and let the player fill the rest |
| `start` | Export with "fast start" (web optimised). It changes the order inside the file, not the picture |

## What only a person who watches can say

Write each point as **what you see at which second → what it does to the viewer → one change**; at most five, the most costly first.

- **First second**: is it clear what this is about before a thumb moves on? A logo on an empty screen is not an answer.
- **One thing per scene.** The sheet shows it: two offers in one picture are two scenes.
- **Time to read**: read the words of each scene aloud at a normal pace; the scene must last longer than that†.
- **Without sound**: does the story still hold with captions only?
- **Last picture**: the name, the price or offer, and one thing to do. It is the one that stays.

You saw a dozen pictures, not the video. Say that, and do not describe movement, rhythm or sound you have not seen.

## Not measured

Loudness, speech, whether captions match what is said, how long words in the picture stay, a flash that travels across the screen, flashing in HDR video.
"Not measured" for HEVC (many phones) means this machine has no graphics decoder for it: ask for an H.264 export. The count of flashes is not a certificate; a
broadcaster asks for its own test.

## The clip is private

Pictures taken out of it stay under `.design-kit/`, which git ignores. Do not put them on a page others can open, and do not describe the people in it beyond what the
advice needs.

## Report

The verdict, hard findings with their second, your points, what was not measured, and how many pictures you looked at.
