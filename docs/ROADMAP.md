# VNCode roadmap

## First usable checkout

1. Start from the Terre 4.6.7 tag. Keep the original editor and runtime working end to end.
2. Create a native project in Terre, edit dialogue, save and play the changed line in the preview.
3. Run `scene inspect` against that same project. Check the reported dialogue, figures, backgrounds and source lines against the editor.

## CLI coverage before harness integration

The [CLI coverage table](CLI-COVERAGE.md) tracks the shipped commands and verification by feature. The first standalone milestone creates the two-ending Rain Stop example, validates references, previews it and exports a playable static site. Further acceptance work covers the editor's character, animation, flowchart and template workflows as well as platform-specific exports. Keep dsh integration after this coverage work.

## Next creative workflow

Open a scene, select a passage, and ask dsh to draft staging using existing assets. Preview the draft, then let the author choose what to keep. Use this workflow to decide which additional CLI commands belong in the product.

Character expression generation follows once authors can select a character, compare candidate assets and try the result in the real scene. The [early roadmap](history/theia-roadmap-proposal.md) preserves ideas from the Theia proposal.
