# VNCode roadmap

## First usable checkout

1. Start from the Terre 4.6.7 tag. Keep the original editor and runtime working end to end.
2. Create a native project in Terre, edit dialogue, save and play the changed line in the preview.
3. Run `scene inspect` against that same project. Check the reported dialogue, figures, backgrounds and source lines against the editor.

## CLI coverage before harness integration

The [feature index](../README.md) maps WebGAL 4.6.7 to CLI commands. The [acceptance notes](CLI-COVERAGE.md) cover two scripted endings, quick save/load, a gallery unlock, flowchart navigation, template styling, editor preferences, language services, custom runtimes and native export formats. Expand player assertions for visual effects and run desktop and mobile artifacts on their target systems. Keep dsh integration after CLI coverage work.

## Next creative workflow

Open a scene, select a passage, and ask dsh to draft staging using existing assets. Preview the draft, then let the author choose what to keep. Use this workflow to decide which additional CLI commands belong in the product.

Character expression generation follows once authors can select a character, compare candidate assets and try the result in the real scene. The [early roadmap](history/theia-roadmap-proposal.md) preserves ideas from the Theia proposal.
