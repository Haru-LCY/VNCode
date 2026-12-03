# VNCode architecture

VNCode is an AI-native visual novel authoring environment derived from WebGAL Terre 4.6.7. An author works with the graphical editor and playable preview. External agents such as DeepSeek Harness (dsh) operate on the same local project through files and the VNCode CLI.

## Source and ownership

- Keep the Terre Git history and MPL-2.0 notices. The `upstream` remote tracks OpenWebGAL/WebGAL_Terre and `origin` points to Haru-LCY/VNCode.
- Keep Terre's Yarn 1 workspaces. `packages/origine2` owns the editor, `packages/terre2` owns project management and game serving, and `packages/editor-preview-protocol` describes preview messages.
- Reuse the pinned WebGAL engine and parser. Scene text, assets and configuration in the native WebGAL project remain authoritative.
- Put the first agent-facing command in `packages/vncode-cli`. Keep scene inspection callable without a GUI or running model. The command reports positions in the source file so an author or agent can find the same instruction in Terre.
- dsh initially invokes the CLI as a shell tool. A future editor integration can provide the selected scene, selected line and preview state to the same workflow.

The [original Theia investigation](history/theia-architecture-proposal.md) records earlier source research and a superseded implementation proposal.
