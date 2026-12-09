# Molecule Lab accessibility conformance report

In the layout of the VPAT® 2.5 WCAG edition (ITI). This is a self-assessment by the project, not a third-party audit.

- **Product:** Molecule Lab 0.4.0, the page `index.html` and its statement pages `credits.html`, `privacy.html` and `accessibility.html`.
- **Report date:** 2026-12-04.
- **Standard:** Web Content Accessibility Guidelines (WCAG) 2.2, levels A and AA. Level AAA is not assessed.
- **Contact:** the project's issue page, https://github.com/Joona-t/lovespark-molecule-lab/issues (choose "Accessibility problem").

## Evaluation methods used

Automated checks and code review only. Every result below comes from `tools/check_layout.py`, the unit tests in `tests/`, or reading the code; the check's state names are given in brackets.

- `tools/check_layout.py`: 190 page states and the 3 statement pages in each of 4 themes x 3 fonts x 3 sizes (1440 x 900, 768 x 1024, 390 x 844) in Chromium, as Playwright 1.60 ships it. In each: axe-core 4.11.1 with the WCAG 2.0, 2.1 and 2.2 A and AA tags and best practice, no rules turned off, zero violations required; the contrast of every line of text measured on the painted pixels; focus position after every click, key and search; sideways scroll, text cut off, text on text, and target sizes. Also states for forced colours (Chromium's emulation), print (print emulation), the WCAG text-spacing overrides, a 320 CSS pixel window, 200% zoom, a touch screen, reduced motion, no WebGL and a lost WebGL context.
- The same states in WebKit 26.4, Safari's engine (Playwright 1.60's build), one theme, font and size (a smoke run). In it, focus after a mouse click, the clipboard, forced colours and the device-pixel-ratio state are not checked (WebKit does not focus a button on a click; Playwright reads the clipboard only in Chromium; the others need Chromium). Firefox could not be started where this report was made, so it has no result.
- Unit tests that read the source: every element category has its own colour and corner mark; one live region per purpose; no inline script or style.

**Not used:** no screen reader (VoiceOver, NVDA, JAWS, TalkBack), no real phone or tablet, no Windows High Contrast theme itself, no printer, no testing by disabled people. These are the main reason the page claims only partial conformance.

## Terms

- **Supports:** the functionality meets the criterion without known defects, in the checks named.
- **Partially Supports:** some functionality does not meet the criterion, or it could not be checked well enough to say so.
- **Does Not Support:** the majority of functionality does not meet the criterion.
- **Not Applicable:** the criterion is not relevant to the product.

## Table 1: Success Criteria, Level A

| Criteria | Conformance Level | Remarks and Explanations |
|---|---|---|
| 1.1.1 Non-text Content | Partially Supports | The 3D picture is `role="img"`, named "3D picture:" and its title, and described by a text that says what each atom is bonded to; the Bonds and angles tables give every length and angle as text; decorative images have `alt=""`. axe passes in every state. Partly: whether the description serves a screen-reader user has not been tried with a screen reader. |
| 1.2.1 Audio-only and Video-only (Prerecorded) | Not Applicable | No audio or video. |
| 1.2.2 Captions (Prerecorded) | Not Applicable | No audio or video. |
| 1.2.3 Audio Description or Media Alternative (Prerecorded) | Not Applicable | No video. |
| 1.3.1 Info and Relationships | Supports | Native headings, lists, description lists for facts, fieldsets with legends, tables with captions and `th scope` (`measure-water`, `measure-crystal`); table cells named with period and group. axe passes. |
| 1.3.2 Meaningful Sequence | Supports | Reading order matches the visual order; the f-block is reached in reading order by the arrow keys (`table-keys`). |
| 1.3.3 Sensory Characteristics | Supports | Instructions name controls and keys, not only shapes or places. |
| 1.4.1 Use of Color | Supports | Each category has its own corner mark (unit test and check 5b); protons carry "+"; current and pressed states have a ring or fill and `aria-current`, `aria-pressed` or `checked`. |
| 1.4.2 Audio Control | Not Applicable | No audio. |
| 2.1.1 Keyboard | Supports | Every control is a native control; the picture turns and zooms by keys and by buttons; the table moves by arrows, Home, End, Ctrl+Home and Ctrl+End (`table-keys`); Copy link, Save picture, Full screen and Copy citation are buttons (`copy-link`, `save-picture`, `full-screen`, `cite-pubchem`). |
| 2.1.2 No Keyboard Trap | Supports | Focus is asserted after every action; Tab leaves the picture; full screen is left with Escape or the same button (`full-screen-off`). |
| 2.1.4 Character Key Shortcuts | Supports | Single-key commands act only while the picture or the table has focus. |
| 2.2.1 Timing Adjustable | Not Applicable | No time limits for the person; network timeouts only end a request. |
| 2.2.2 Pause, Stop, Hide | Supports | One Motion control stops the turning model and the moving background; remembered, off under reduced motion and on a live change of that setting (`run_motion`). |
| 2.3.1 Three Flashes or Below Threshold | Supports | Nothing flashes. |
| 2.4.1 Bypass Blocks | Supports | A skip link to the picture (or the title without WebGL) on the app page (`skip-link`, `no-webgl`), and to the text on each statement page. |
| 2.4.2 Page Titled | Supports | "Molecule Lab · LoveSpark"; each statement page is titled by its subject ("Privacy · Molecule Lab"). |
| 2.4.3 Focus Order | Supports | Focus stays on the control acted on (assertions after every action in every state). Five actions move it on purpose, each to where the next step is: a typed search and the "Did you mean …?" button to the title of what is shown, Forget all to the search box (the list it was in is gone), the skip link to the picture or, without WebGL, the title (`skip-link`, `no-webgl`), and a refused Copy link to the box that holds the link, selected (`copy-link-refused`). The arrow keys move it through the periodic table (`table-keys`). |
| 2.4.4 Link Purpose (In Context) | Supports | Links name their target; links that open a new tab say so. |
| 2.5.1 Pointer Gestures | Supports | Turn, tilt and zoom buttons (`turn-buttons`); pinch and two-finger turning are optional. |
| 2.5.2 Pointer Cancellation | Partially Supports | Every button acts on click (the up-event), except the six turn, tilt and zoom buttons: they take their first step on the press (`pointerdown` in `src/app.js`) and repeat while held, stopping on release, leave or cancel. A step only turns or zooms the picture and is undone by the opposite button or by 0, but the criterion's exceptions ask for completion on the up-event, so these six do not meet it as written. |
| 2.5.3 Label in Name | Supports | Visible labels begin the accessible names; Full screen's name follows its visible label ("Full screen", "Leave full screen"). |
| 2.5.4 Motion Actuation | Not Applicable | No device-motion input. |
| 3.1.1 Language of Page | Supports | `lang="en"` on every page. |
| 3.2.1 On Focus | Supports | Focus never changes context. |
| 3.2.2 On Input | Supports | Theme, font, style, labels, numbers and Built-in only act in place, keep focus and are announced (`builtin-only`, `measure-numbers`). |
| 3.2.6 Consistent Help | Supports | "Report a problem" is in the footer, in the same place among the same links, on every page. |
| 3.3.1 Error Identification | Supports | A formula that does not compile: the message names the character, the field is `aria-invalid` and the fault is selected (`formula-bad`). |
| 3.3.2 Labels or Instructions | Supports | The search field is labelled with examples; hints under the table and the picture. |
| 3.3.7 Redundant Entry | Supports | Earlier lookups are kept and offered again. |
| 4.1.2 Name, Role, Value | Supports | Native controls; radios for exclusive choices, `aria-pressed` toggles, `aria-current` for the shown cell and chip. axe passes in every state. |

## Table 2: Success Criteria, Level AA

| Criteria | Conformance Level | Remarks and Explanations |
|---|---|---|
| 1.2.4 Captions (Live) | Not Applicable | No audio. |
| 1.2.5 Audio Description (Prerecorded) | Not Applicable | No video. |
| 1.3.4 Orientation | Supports | No orientation lock; checked at 1440 x 900, 768 x 1024 and 390 x 844. |
| 1.3.5 Identify Input Purpose | Not Applicable | The only field is a chemical search, not information about the person. |
| 1.4.3 Contrast (Minimum) | Supports | Every line of text measured on the painted pixels in all 4 themes and 3 sizes, every state and every statement page; axe's color-contrast passes (its "needs review" items, gradients and canvases, are covered by the pixel measurement). |
| 1.4.4 Resize Text | Supports | The page at 200% zoom (`zoom-200`: the viewport halved at the same layout) keeps everything in view without sideways scroll; three fonts, OpenDyslexic among them, fit at every size; the picture follows the device pixel ratio (`pixel-ratio`). |
| 1.4.5 Images of Text | Supports | No images of text. A saved picture's caption strip is part of a file the person asked for, not of the page. |
| 1.4.10 Reflow | Supports | A 320 CSS pixel window (`reflow-320`): no sideways page scroll, nothing cut off; the periodic table scrolls inside its own region, which the criterion allows for two-dimensional layouts. |
| 1.4.11 Non-text Contrast | Partially Supports | The picture's edge against the stage is at 3:1 for at least 90% of edge pixels in the dark-atom, ring and cell-outline states; focus rings at 3:1 (`table-enter`). Partly: the measure is a share of edge pixels on screenshots, not every graphical object. |
| 1.4.12 Text Spacing | Supports | The WCAG overrides (line height 1.5, paragraph spacing 2, letter spacing 0.12, word spacing 0.16 times the font size) applied through the CSSOM (`text-spacing`): no text cut off or on other text. |
| 1.4.13 Content on Hover or Focus | Supports | Only native `title` tooltips; no custom hover content. |
| 2.4.5 Multiple Ways | Supports | Four pages, each linked from the footer of every page. |
| 2.4.6 Headings and Labels | Supports | Every section and group is headed or named; axe passes. |
| 2.4.7 Focus Visible | Supports | A 3 px outline with a 2 px halo on every control; focus asserted on screen after every action. |
| 2.4.11 Focus Not Obscured (Minimum) | Supports | No sticky header or overlay; the focused element is asserted inside the viewport after every action; in full screen only the picture's own controls are on screen (`full-screen`). |
| 2.5.7 Dragging Movements | Supports | Every drag has a button alternative. |
| 2.5.8 Target Size (Minimum) | Supports | Every control is at least 24 x 24 CSS pixels, most at least 44 (the check measures every button, link, select and checkbox label; the 0.4.0 controls and footer links at 44 or more; `touch` state). |
| 3.1.2 Language of Parts | Supports | No passages in another language. |
| 3.2.3 Consistent Navigation | Supports | The footer links are in the same order on every page (one template, `tools/build_pages.py`). |
| 3.2.4 Consistent Identification | Supports | The same controls have the same names in every state and page. |
| 3.3.3 Error Suggestion | Supports | Suggestions for lower case ("Did you mean H2O?"), D and T, counts and dots. |
| 3.3.4 Error Prevention (Legal, Financial, Data) | Not Applicable | No transactions. |
| 3.3.8 Accessible Authentication (Minimum) | Not Applicable | No sign-in. |
| 4.1.3 Status Messages | Partially Supports | `role="status"` live regions for results, picks, limits, copies, saving and full screen; each announcement is asserted by the check. Partly: never heard on a real screen reader. |

## Legal disclaimer

This report describes the state of Molecule Lab 0.4.0 on the date above, from the evaluation methods named. It is not a guarantee. Problems can be reported on the issue page.
