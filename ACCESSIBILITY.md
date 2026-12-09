# Accessibility

Molecule Lab aims to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA. Measured against them, version 0.5.0 **partially conforms**: the criteria the page touches are met in the automated checks below, but it has not yet been tried with real screen readers, by people who use them, or on real phones. The full criterion-by-criterion report is `docs/ACCESSIBILITY-CONFORMANCE.md`.

## What is built in

- **The picture has words.** The 3D picture is an image named after what it shows, and a description under it counts the atoms and bonds and says what each atom is bonded to. For a big molecule the bonds are summed by kind, and every atom is listed in a disclosure. **Bonds and angles** gives every bond length and angle as a table, with the atoms named as in the description; **Labels**, then **Numbers**, shows those same names on the picture.
- **Nothing needs dragging.** Buttons turn, tilt and zoom the picture (hold one to keep going); with the picture focused, the arrow keys turn it, + and − zoom and 0 resets. On a touch screen, two fingers turn and pinch, and one finger scrolls the page.
- **Focus stays where you acted**, and a status message says what changed. Apart from the arrow keys moving through the periodic table, five actions move focus on purpose, each to where the next step is: a typed search and the "Did you mean H2O?" button move it to the title of what is now shown; **Forget all** moves it to the search box, since the list it was in is gone; the skip link moves it to the picture (or the title, without WebGL); and when the browser refuses **Copy link**, focus goes to a box under the buttons that holds the link, selected, ready to copy by hand.
- **Colour is never the only cue.** Each element category has its own corner mark; protons carry a "+".
- **Errors say where.** A formula that does not compile names the character where it went wrong, and the field is marked.
- **Motion** has one control for the model and the moving background. It starts off when your system asks for reduced motion.
- **Three fonts**: the theme font, OpenDyslexic and Atkinson Hyperlegible; four colour themes, one of them dark. Windows High Contrast keeps every state visible.
- **Full screen, Copy link and Save picture** are ordinary buttons, at least 44 pixels square, and say what they did.
- **Works offline and without PubChem**: after one visit the lab opens without a connection, and with Built-in only on nothing is sent to PubChem (the site's own server still serves the page; `privacy.html` says what is sent where).

## How it is checked

Every change runs `tools/check_layout.py`: every page state in four themes, three fonts and three screen sizes (desktop, tablet, phone) in Chromium, with axe-core 4.11.1 on each (no rules turned off), the contrast of every line of text measured on the painted pixels, where focus is after every action, sideways scrolling, text cut off or overlapping, and target sizes. It also runs the WCAG text-spacing overrides, a 320 pixel wide window, the page at 200% zoom, a touch screen, forced colours and print. A smoke run of every state (one theme, font and size) also runs in WebKit, Safari's engine. A Firefox smoke run is in the gates and in CI, but Firefox could not start in the sandbox where 0.4.0 was checked, so it has no result yet.

## Known limits

- Not tested with real screen readers (VoiceOver, NVDA, JAWS, TalkBack), or by people who use them.
- Not tested on real phones or tablets; only emulated sizes and touch.
- Windows High Contrast is tested only through Chromium's forced-colours emulation, and printing only through print emulation.
- The 3D picture itself cannot be explored atom by atom with a screen reader; the description, the list of every atom's bonds and the bonds and angles tables carry the same information as text.

## Tell us

If something does not work for you, use **Report a problem** (the project's issue page on GitHub) and choose "Accessibility problem". Say what you were trying to do, and with what browser and assistive technology.
