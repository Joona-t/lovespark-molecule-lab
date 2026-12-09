# Font sources

Every font here is under the SIL Open Font License 1.1, and each family's licence text, with its copyright line and any
Reserved Font Name, is beside it. Read and checked 2026-12-04: the name table of each file (family, version, glyph count)
was read with `node tools/rename_font.mjs --names <file>`, and each licence text was fetched from the address given.

| File | Family on the page | Made from | Version | Glyphs | Licence text | Reserved Font Name |
|---|---|---|---|---|---|---|
| `molecule-lab-text.woff2` | Molecule Lab Text | Lexend, a Latin subset (variable: weight axis 100 to 900, 9 named instances, read from the file's `fvar` table; the page declares 300 to 700) | 1.007 | 290 | `OFL-lexend.txt`, from https://raw.githubusercontent.com/googlefonts/lexend/main/OFL.txt | "RevReading Lexend" |
| `molecule-lab-display.woff2` | Molecule Lab Display | Black Han Sans, a Latin subset | 1.001 | 104 | `OFL-blackhansans.txt`, from https://raw.githubusercontent.com/zesstype/Black-Han-Sans/master/OFL.txt | "Black Han Sans(검은고딕)" |
| `atkinson.woff2`, `atkinson-bold.woff2` | Atkinson Hyperlegible | Atkinson Hyperlegible, a Latin subset | 1.006 | 241 each | `OFL-atkinson.txt`, from https://raw.githubusercontent.com/googlefonts/atkinson-hyperlegible/main/OFL.txt | none declared |
| `opendyslexic.woff2`, `opendyslexic-bold.woff2` | OpenDyslexic | OpenDyslexic, the upstream files unchanged | 0.990 | 1,786 each | `OFL-opendyslexic.txt`, from https://raw.githubusercontent.com/antijingoist/opendyslexic/main/OFL.txt | "OpenDyslexic" |

## What was done to each, and why

- **The Reserved Font Name rule.** The OFL says no Modified Version of the Font Software may use a Reserved Font Name
  without written permission. A subset is a modified version. So a subset whose licence reserves a name is renamed.
- **Lexend** and **Black Han Sans**: 0.3.0 shipped Latin subsets under their own names. Black Han Sans's upstream licence
  reserves "Black Han Sans(검은고딕)" (the copy Google Fonts ships has no such line; the upstream one is followed),
  and Lexend's reserves "RevReading Lexend". In 0.4.0 both subsets were renamed with `tools/rename_font.mjs`
  (name IDs 1, 3, 4, 6 and 16, and the PostScript names of Lexend's named instances); no other byte of any table was
  changed. Their copyright lines are kept as they were. Source files of the renamed fonts: the subsets shipped in 0.3.0
  (`fonts/lexend.woff2`, sha256 1ec8f6ee2750554b4bc59ff0b507d316a82a7ba37e0e5bebc41d3bd9b9faad46, and
  `fonts/BlackHanSans-400-latin.woff2`, in git history). How those subsets were first cut is not recorded `[unverified]`.
- **Atkinson Hyperlegible**: neither the Google Fonts copy nor the upstream licence declares a Reserved Font Name, so the
  subsets keep their name.
- **OpenDyslexic**: its licence reserves "OpenDyslexic". The 0.3.0 files (version 0.920) matched no upstream file, so in
  0.4.0 they were replaced by the upstream files themselves, unchanged:
  `https://raw.githubusercontent.com/antijingoist/opendyslexic/main/compiled/OpenDyslexic-Regular.woff2`
  (sha256 0441bc21071e42db57c217f93fbc48d3b55a2987c02814c94dc93621c42e8695) and `.../OpenDyslexic-Bold.woff2`
  (sha256 b534a0b84ef3cca941ebdb506ce3f4e0010aa4ef881271bac8b6959dbf694fbf), last changed upstream in commit
  77bda89f (2025-04-10). Unchanged files may keep the reserved name.
