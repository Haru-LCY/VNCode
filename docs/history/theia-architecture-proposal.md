# VNCode Architecture

Status: proposal for review (2026-12-03). Nothing in this document is implemented yet.
Every claim about upstream code cites a file in the sibling checkouts
(`../theia`, `../theia-ide`, `../WebGAL`, `../WebGAL_Terre`, `../CV-Project`).
Theia line numbers refer to the `master` checkout; every cited API was also
confirmed to exist at the stable tag `v1.77.1`, which is the version VNCode pins.

VNCode is an AI-native IDE for visual novel development: Theia for the IDE
shell, Theia AI for agents, WebGAL as the runtime, native WebGAL project
folders as the source of truth.

## 1. Investigation findings

### 1.1 How Theia IDE is assembled

Theia IDE is one Electron "application package" plus three small extensions.

- The app is `../theia-ide/applications/electron/package.json`. It lists every
  `@theia/*` package as a plain dependency and configures the product in the
  `theia` block: `target: "electron"`, `frontend.config.applicationName`,
  `electron.splashScreenOptions`, `backend.config.configurationFolder`.
- `theia build` (from `@theia/cli`) discovers extensions by walking the app's
  `dependencies` and `peerDependencies` for packages that declare
  `theiaExtensions` (`../theia/dev-packages/application-package/src/extension-package-collector.ts:39-82`),
  then generates `src-gen/{frontend,backend}` and bundles with esbuild into
  `lib/` (`../theia/dev-packages/application-manager/src/generator/*`,
  `../theia-ide/applications/electron/esbuild.mjs`).
- `theiaExtensions` entries name DI modules per process:
  `frontend`, `backend`, `electronMain`, `frontendElectron`, `backendElectron`,
  `preload` (see `../theia/packages/core/package.json` and
  `../theia-ide/theia-extensions/product/package.json`).
- The Electron entry `scripts/theia-electron-main.js` only sets the plugin
  directory and then imports the generated `lib/backend/electron-main.js`.
- Branding lives in `../theia-ide/theia-extensions/product/`:
  `theia-ide-frontend-module.ts` rebinds `AboutDialog` and replaces the
  `GettingStartedWidget` through a `WidgetFactory`; `style/index.css` defines
  `--theia-branding-logo` / `--theia-branding-icon`;
  `electron-main/icon-contribution.ts` implements
  `ElectronMainApplicationContribution`. Icons and the splash SVG sit in
  `applications/electron/resources/`, referenced from `electron-builder.yml`.
- Native modules are rebuilt for Electron by `theia rebuild:electron`
  (`DEFAULT_MODULES` in `../theia/dev-packages/application-manager/src/rebuild.ts:33`:
  `node-pty`, `native-keymap`, `find-git-repositories`, `drivelist`, `keytar`).
- Electron main (`../theia/packages/core/src/electron-main/electron-main-application.ts`)
  forks the Node backend (`startBackend`, line 878) and loads the frontend from
  `file://.../lib/frontend/index.html?port=<backend port>`
  (`createWindowUri`, v1.77.1 line 680) with `contextIsolation: true` and
  `nodeIntegration: false` (line 590). The backend is protected by a random
  token: `electron-security-token-service.ts` sets it as an `httpOnly` cookie
  for `http://localhost:<port>` and injects it into requests whose initiator is
  `file://` or the same origin; `electron-node/token/electron-token-backend-contribution.ts`
  returns 403 to anything else, and `electron-token-validator.ts` applies the
  same rule to WebSocket upgrades via `WsRequestValidatorContribution`.

Minimal application: the Theia electron example
(`../theia/examples/electron/package.json`) shows that an app is just a
`package.json` with a `theia` block, `@theia/cli` as devDependency and the
packages you want. Nothing is forked.

### 1.2 Registering widgets, views, commands, editors, panels

- Widgets: implement `WidgetFactory` and bind it; `WidgetManager` creates and
  restores by factory id (`../theia/packages/core/src/browser/widget-manager.ts:23-66`).
  `ReactWidget` (`core/src/browser/widgets/react-widget.tsx`) for React content,
  `BaseWidget` for raw DOM.
- Views: `AbstractViewContribution` + `bindViewContribution`
  (`core/src/browser/shell/view-contribution.ts:44-56`) gives a toggle command,
  menu entry and default area (`main | left | right | bottom`,
  `application-shell.ts:2289`). Example:
  `../theia/examples/api-samples/src/browser/view/sample-unclosable-view-contribution.ts`.
- Default layout: `FrontendApplicationContribution.initializeLayout`
  (`core/src/browser/frontend-application-contribution.ts:64`), used by the
  explorer (`navigator/src/browser/navigator-contribution.ts:227`) and the chat
  view (`ai-chat-ui/src/browser/ai-chat-ui-contribution.ts:191`).
- URI-opened widgets: `WidgetOpenHandler` (`core/src/browser/widget-open-handler.ts`),
  as the mini-browser does for HTML files.
- Commands, menus, keybindings: `CommandContribution`, `MenuContribution`,
  `KeybindingContribution` (`../theia-ide/theia-extensions/product/src/browser/theia-ide-contribution.tsx`).
- Languages: `LanguageGrammarDefinitionContribution` + `TextmateRegistry`
  (`../theia/packages/monaco/src/browser/textmate/textmate-contribution.ts:24`,
  `textmate-registry.ts:57-112`); a complete in-tree example is
  `ai-core/src/browser/prompttemplate-contribution.ts:76-118`. Monaco picks a
  language by exact filename, then longest `filenamePatterns` match (patterns
  containing `/` match the full path), then longest extension
  (`esm/vs/editor/common/services/languagesAssociations.js`, `getAssociationByPath`
  in `@theia/monaco-editor-core`). So `**/game/scene/*.txt` can get WebGAL
  highlighting while other `.txt` files stay plain text.
- Backend HTTP: `BackendApplicationContribution.configure(app)` /
  `onStart(server)` (`core/src/node/backend-application.ts:83-120`). Precedent
  for serving local files into an iframe behind the Electron token:
  `mini-browser/src/node/mini-browser-endpoint.ts` plus
  `mini-browser/src/electron-main/mini-browser-electron-main-contribution.ts`.
- Frontend/backend RPC: `ConnectionContainerModule` + `RpcConnectionHandler` on
  the backend, `RemoteConnectionProvider.createProxy` on the frontend
  (`ai-anthropic/src/node/anthropic-backend-module.ts`,
  `ai-anthropic/src/browser/anthropic-frontend-module.ts`).

### 1.3 Theia AI: agents, providers, tools, chat

- `Agent` (`ai-core/src/common/agent.ts`): id, name, description, `prompts`
  (`PromptVariantSet`), `languageModelRequirements`, `variables`, `functions`.
- Chat agents extend `AbstractStreamParsingChatAgent`
  (`ai-chat/src/common/chat-agents.ts:748`): set `systemPromptId`, `prompts`,
  `languageModelRequirements: [{ purpose: 'chat', identifier: 'default/universal' }]`
  (aliases in `ai-core/src/browser/frontend-language-model-alias-registry.ts`),
  then bind `Agent` and `ChatAgent` to the class
  (`ai-ide/src/browser/frontend-module.ts:176-182`; sample
  `../theia/examples/api-samples/src/browser/chat/ask-and-continue-chat-agent-contribution.ts`).
- Default agent: bind `DefaultChatAgentId` / `FallbackChatAgentId`
  (optional injections, `ai-chat/src/common/chat-agent-service.ts:142-146`) or
  set preference `ai-features.chat.defaultChatAgent`. With no agent at all the
  chat rejects with `NoChatAgentError` (`chat-service.ts:363`). The built-in
  agents (Universal, Coder, Architect...) live in `@theia/ai-ide`, which pulls
  in scm, debug, terminal and task; VNCode will not depend on it and will bind
  its own agent instead.
- Model providers are backend `ConnectionContainerModule`s that call
  `LanguageModelRegistry.addLanguageModels` (`ai-core/src/common/language-model.ts:781-788`).
  Shipped providers: `ai-openai`, `ai-anthropic`, `ai-google`, `ai-ollama`,
  `ai-llamafile`, `ai-hugging-face`, `ai-claude-code`, `ai-codex`, `ai-copilot`.
- BYOK: keys are preferences, e.g. `ai-features.openAiOfficial.openAiApiKey`
  and `ai-features.anthropic.AnthropicApiKey`
  (`ai-openai/src/common/openai-preferences.ts`,
  `ai-anthropic/src/common/anthropic-preferences.ts`). Their descriptions state
  the key is stored in clear text in `settings.json`; the alternative is an
  environment variable, used only after an explicit consent preference
  (`allowEnvironmentApiKey`, `anthropic-language-models-manager-impl.ts:73-84`).
  Custom OpenAI-compatible or Anthropic-compatible endpoints are arrays of
  `{ model, url, apiKey, headers, ... }` under
  `ai-features.openAiCustom.customOpenAiModels` and
  `ai-features.anthropicCustom.customAnthropicModels`, which covers vLLM,
  gateways and the OpenAI-compatible gateway CV-Project uses.
  `@theia/core` does ship a Keychain-backed `KeyStoreService` on `keytar`
  (`core/src/node/key-store-server.ts`, `core/src/browser/credentials-service.ts`),
  but only the VS Code plugin host uses it today.
- Tools: a `ToolRequest` is `{ id, name, parameters (JSON schema), description,
  handler(argString, ctx), confirmAlwaysAllow?, checkAutoAction? }`
  (`ai-core/src/common/language-model.ts:218-262`). Register it with a
  `ToolProvider` and `bindToolProvider` (`ai-core/src/common/tool-invocation-registry.ts`);
  reference it from a prompt as `~{toolId}` (`prompt-service-util.ts:27`).
  Handlers receive `ChatToolContext` with the chat request and response
  (`ai-chat/src/common/chat-tool-request-service.ts:51`). Confirmation is
  governed by `ai-features.chat.toolConfirmation` (`chat-tool-preferences.ts`).
  Worked example: `ai-ide/src/browser/workspace-functions.ts`.
- Reversible edits: `ChangeSet` / `ChangeSetElement` with `pending | applied |
  stale` states (`ai-chat/src/common/change-set.ts:20-79`) and the file element
  implementation in `ai-chat/src/browser/change-set-file-element.ts`; the chat
  UI renders them with accept/revert. The ready-made file tools
  (`suggestFileContent`, `writeFileReplacements`, ...) live in `ai-ide`
  (`ai-ide/src/common/file-changeset-function-ids.ts`), so VNCode writes its
  own, smaller tools on the same `ChangeSet` API.
- Custom response rendering: `ChatResponsePartRenderer` +
  `ChatContentDeserializerContribution`
  (`../theia/examples/api-samples/src/browser/chat/custom-response-content-agent-contribution.ts`).
- Variables such as `#file` are `AIVariableContribution`s
  (`ai-core/src/common/variable-service.ts:195`; minimal example
  `today-variable-contribution.ts`).
- Multimodal: requests carry `ImageMessage` with base64 or URL content
  (`language-model.ts:153-168`); the chat input accepts pasted or attached
  images (`ai-chat/src/browser/image-context-variable-contribution.ts`) and
  the Anthropic and OpenAI providers forward them
  (`anthropic-language-model.ts:144-148`). Tool results may be `image`,
  `audio` or `html` (`language-model.ts:605-611`), rendered by
  `ai-chat-ui/src/browser/chat-response-renderer/toolcall-result.tsx:52-70`.
  There is no abstraction for image or music *generation*; `LanguageModel` is
  text-in, text-or-tool-calls-out. VNCode must add its own provider interface
  for generative media (Phase 2).
- AI enablement: `AIActivationServiceImpl` in `ai-core` is active by default
  (`ai-core/src/browser/ai-activation-service.ts:53-58`); only `ai-ide` adds the
  preference gate.
- Published dependency closure at 1.77.1 of the set VNCode needs
  (`ai-core`, `ai-core-ui`, `ai-chat`, `ai-chat-ui`, `ai-openai`,
  `ai-anthropic`, `ai-ollama`) contains no `plugin-ext`, so no VS Code
  extension host is required for chat.

### 1.4 WebGAL runtime

- Native project layout is `../WebGAL/packages/webgal/public/game/`:
  `config.txt`, `scene/start.txt` (entry), `scene/`, `figure/`, `background/`,
  `bgm/`, `vocal/`, `video/`, `animation/` (+ `animationTable.json`),
  `template/template.json`, `tex/`, `userStyleSheet.css`, optional
  `flowchart.json`. `config.txt` is `Key:value;` lines (`Game_name`,
  `Game_key`, `Title_img`, `Title_bgm`, `Game_Logo`, `Enable_*`).
- Everything is fetched relative to `index.html`: `assetSetter` maps asset
  types to `./game/<dir>/<file>` (`src/Core/util/gameAssetsAccess/assetSetter.ts`);
  `initializeScript.ts` loads `./game/config.txt`, `scene/start.txt`,
  `animation/animationTable.json`, `template/template.json`,
  `userStyleSheet.css`. Scripts are plain text parsed by `webgal-parser`
  (`../WebGAL/packages/parser`, commands in `src/config/scriptConfig.ts`:
  `say`, `changeBg`, `changeFigure`, `changeFigureDiff`, `bgm`, `choose`,
  `setVar`, `if`, `label`, `jumpLabel`, `callScene`, `character`, ...).
- Layered characters are native: `game/figure/<name>/figure.json` is a
  `CharacterTemplate { version: 1, canvas, components[], presets }`
  (`src/Core/character/characterTemplate.ts`, loaded via
  `stage/pixi/assets/resourceTypes.ts:41`) and the `character:` command selects
  presets or component lists. Expression variants map onto this format.
- The engine is published as `webgal-engine@4.6.7` on npm (repo license
  MPL-2.0; `dist/webgal-engine.json` says MPL-2.0). The tarball is
  `dist/index.html`, `dist/assets/*` (hashed JS, CSS, fonts, sounds),
  `dist/webgal-serviceworker.js` and `dist/webgal-engine.json`; no game folder.
  Terre copies exactly these files into its engine template
  (`../WebGAL_Terre/packages/terre2/update-webgal.ts`, `main.ts` `ensureTemplateFiles`).
- Editor sync is built into the engine. `startPreviewSyncRuntime`
  (`src/Core/util/syncWithEditor/previewSyncRuntime.ts:82-104`) runs only over
  http(s), opens `ws(s)://<page host>/api/webgalsync` with subprotocol
  `webgal-editor-preview-sync.v1`, first asks its parent frame for an
  `embeddedLaunchId` via `postMessage` (`runtime/embeddedPreviewBootstrap.ts`,
  1 s timeout then unbound mode), then sends a `session.register-preview`
  request and waits for the response envelope before publishing
  `preview.ready.updated`, `preview.version.updated`,
  `preview.template.updated`, `preview.game-info.updated` and
  `stage.snapshot.updated`.
- Commands it accepts (`previewSyncRuntime.ts:421-460`):
  `preview.command.sync-scene { sceneName, sentenceId }` re-fetches
  `./game/scene/<sceneName>` over HTTP and fast-forwards to the line
  (`runtime/previewSyncSceneCommand.ts`), `run-scene-content { sceneContent }`
  runs an unsaved buffer, `run-snippet`, `reload-templates`,
  `set-component-visibility`, `set-font-optimization`, `set-text-read-mode`,
  `set-effect`, `seek-animation`, plus three `preview.query.*` requests.
- The protocol types exist twice: `../WebGAL/packages/webgal/src/types/editorPreviewProtocol.ts`
  and `../WebGAL_Terre/packages/editor-preview-protocol/src/index.ts`
  (private workspace package, not on npm). They differ slightly (Terre adds
  `dedicated:` launch ids; engine `master` adds `showFlowchart` and a
  `seek-animation` response payload). The published 4.6.7 bundle contains the
  v1 subprotocol, `session.register-preview`, `/api/webgalsync`, the bootstrap
  message and `run-scene-content`, so a host written against the 4.6.7 Terre
  copy works with the npm engine.
- Game state is persisted in IndexedDB keyed by `Game_key`, so each project
  needs a distinct key (`src/Core/util/coreInitialFunction/infoFetcher.ts:24-26`).

### 1.5 WebGAL Terre

- Backend: NestJS (`../WebGAL_Terre/packages/terre2/src/main.ts`), one process
  on `WEBGAL_PORT + 1` (3001) serving the editor SPA, the REST API and both
  WebSocket gateways. Electron wrapper (`packages/terre-electron/main.js`) just
  loads `http://127.0.0.1:3001`.
- Projects: `api/manageGame` (`Modules/manage-game/manage-game.controller.ts`).
  `createGame` copies `assets/templates/WebGAL_Template/game/` into
  `<userData>/games/<dir>/game/`, rewrites `Game_name` and applies a UI template
  (`manage-game.service.ts:90-170`). New scenes, animations and characters are
  plain file writes (`game-entity-creator.ts`; characters become
  `game/figure/<name>/figure.json`).
- Serving a game: `Modules/user-data/logical-static.controller.ts`
  `GET /games/:game/*`. Paths under `game/**` and `lib/**` resolve inside the
  project folder, everything else resolves inside the engine template folder,
  with a traversal guard (`isGameProjectFile`, `safeJoin`, lines 219-232).
  This overlay is the whole trick: the project folder never contains the
  engine.
- Live preview: `Modules/websocket/websocketGateway.ts` registers the `ws`
  gateway at `/api/webgalsync` and selects the v1 subprotocol;
  `editorPreviewHost.ts` tracks sockets by role, answers
  `session.register-preview`, fans editor commands out to active previews,
  forwards host events to editor sockets, and times out queries after 10 s.
- Editor side (`packages/origine2`, Vite + Fluent UI React):
  `EditorSidebar.tsx` embeds `<iframe src="/games/<game>">`, answers the
  bootstrap `postMessage`, and keeps the iframe mounted so the game keeps its
  state; `TextEditor.tsx` saves on a 500 ms debounce through
  `assetsControllerEditTextFile` and then calls
  `EditorPreviewClient.sendSyncScene({ scenePath, lineNumber })`; clicking a
  line also syncs (`TextEditor.tsx:61-80, 134-180`).
  `utils/editorPreviewClient.ts` normalises the scene name to the part after
  `scene/` and correlates request/response envelopes
  (`editorPreviewRequestOwner.ts`).
- Language support: a TextMate grammar
  (`origine2/src/config/highlighting/hl.json`, scope `source.webgal`, 8.5 KB)
  and a language server (`terre2/src/Modules/lsp`, ~3.1k lines, completion,
  diagnostics, semantic tokens over `/api/lsp2` with `vscode-languageserver`).
- Reusable without importing the app: the engine overlay rule, the host relay
  semantics, the protocol type file, the grammar JSON, and the save-then-sync
  flow. Origine's React components are tied to its stores and Fluent UI and are
  not worth lifting into Theia.

### 1.6 CV-Project

- Python 3.10-3.12, PyQt5 desktop pet, GPL-3.0 (`LICENSE`), two authors in
  history. Calls one OpenAI-compatible gateway hardcoded in
  `scripts/workbench/constants.py` (`API_BASE_URL`, `DESCRIPTION_MODEL`,
  `IMAGE_MODEL`), key from `API_KEY` env or `apikey.md`
  (`generator.py:85-105`).
- Character generation (`scripts/workbench/generator.py`,
  `LocalCharacterGenerator.generate`): (1) chat completion turns traits and
  dimensions into `{ name, persona, greeting }`; (2) `_build_image_prompt`
  requests a white-background, single-character standee image via a
  Gemini-style `generateContent` call (`_generate_source_image`, lines 339-370);
  (3) three expression variants are generated in parallel with the happy image
  attached as `inlineData` reference and a prompt that locks identity and
  allows only facial and small pose changes (`_build_reference_emotion_prompt`,
  `_generate_emotion_images`, lines 268-331), with fallback to the base image.
- Post-processing (`scripts/workbench/image_processing.py`): flood-fill from
  the border over near-white pixels (`min(r,g,b) >= 235`, chroma `<= 42`),
  MaxFilter + GaussianBlur to soften the alpha edge, crop to the alpha bbox with
  padding, then a decorative outline. `experiments/` compares it with a naive
  threshold and measures expression consistency (cosine + average hash).
- Model provider and tools: `scripts/pet_api.py` `_post_chat` posts to
  `/api/v1/chat/completions` with Bearer auth; tools are OpenAI function
  schemas (`pet_tools.py` `native_tools_for_event`) executed by
  `PetToolExecutor` with a confirmation step for destructive actions.
  Vision uses a separate VL model on screenshots.
- Character data: `character_cards/*.json` (`schema_version`, `character_id`,
  `name`, `persona`, `greeting`, trait lists, dimension dicts, `style`,
  `display_image_base64`, `emotion_images{happy,angry,shy,sad}`), images
  inlined as base64. `fgimages/` contains layered sprites of a commercial
  character (ムラサメ) and must not be redistributed.
- Verdict: nothing is reusable as code (Python, GPL-3.0, hardcoded gateway,
  PyQt). Reusable as design: the two-stage text-then-image pipeline, the
  reference-conditioned expression variants with an identity-locking prompt,
  the border flood-fill matting, the card schema fields, the consent-gated tool
  loop. These are re-implemented in TypeScript in Phase 2.

## 2. Architecture decisions

### 2.1 Repository structure

```
VNCode/
  package.json                 npm workspaces root; scripts: build, start, package
  applications/
    electron/                  @vncode/electron-app, the Theia application package
      package.json             theia block + @theia/* deps + VNCode extensions
      electron-builder.yml     mac dmg/zip, unsigned for now
      resources/               icons, splash, preload.html
      scripts/vncode-electron-main.js
  extensions/
    vncode-product/            branding: name, about dialog, welcome widget, icons, menus
    vncode-webgal/             project model, script language, preview server, sync host, preview widget
    vncode-ai/                 VNCode chat agent (Phase 0), tools and variables (Phase 1+)
  templates/
    new-project/               VNCode's own WebGAL project template (original assets only)
  examples/
    hello-vn/                  minimal playable project used for dogfooding and tests
  docs/
  scripts/                     dev helpers (asset generation for the template, checks)
```

Three extensions, not one, so that `vncode-webgal` can later be reused in a
browser target and `vncode-ai` can be left out when AI is disabled. No
`lerna`: npm workspaces plus `npm run -ws` is enough.

### 2.2 Dependency management

| Concern | Decision | Why |
| --- | --- | --- |
| Theia version | `@theia/*` pinned to `1.77.1` (latest stable on npm) | Theia IDE's stable build pairs 1.77.0 with 1.77.x; `next` moves daily |
| Electron | `45.4.1` | peer dependency of `@theia/electron@1.77.1` |
| Node | 24 | `@theia/core@1.77.1` engines `node >= 24`; Electron 45 bundles Node 22.12+, the build toolchain needs 24 |
| Package manager | npm (workspaces) | Theia's own monorepo uses npm; no yarn is installed; Theia IDE's yarn 1 setup brings nothing we need |
| TypeScript | `~5.9` for VNCode sources | matches Theia IDE's extensions at v1.77.0; Theia's published `.d.ts` are consumed, not compiled |
| Runtime | `webgal-engine@4.6.7`, `webgal-parser@4.6.7` | the exact pair Terre 4.6.7 ships; upgrade together |
| Packaging | `electron-builder@26.15.3`, `asar: true` with `asarUnpack` for native modules | same as Theia IDE, see `../theia-ide/ADOPTER.md` |
| Post-install | `theia-patch` | Theia maintained patches (`@theia/cli/bin/theia-patch.js`) |

Phase 0 Theia packages (closure verified against npm at 1.77.1, no
`plugin-ext`): `core`, `electron`, `filesystem`, `workspace`, `navigator`,
`editor`, `monaco`, `preferences`, `userstorage`, `keymaps`, `messages`,
`markers`, `outline-view`, `editor-preview`, `file-search`,
`search-in-workspace`, `variable-resolver`, `output`, `ai-core`,
`ai-core-ui`, `ai-chat`, `ai-chat-ui`, `ai-openai`, `ai-anthropic`,
`ai-ollama`. Optional: `ai-history`, `ai-google`.

Deliberately excluded for now: `plugin-ext*` and `vsx-registry` (no VS Code
extension host; it is the heaviest part of Theia IDE and VN authoring does
not need it yet), `getting-started` (depends on `plugin-ext`; VNCode ships its
own welcome widget), `terminal`, `debug`, `scm`, `task`, `ai-ide`,
`ai-mcp`, `mini-browser` (VNCode's preview widget is purpose-built).

Native modules to rebuild: `keytar`, `drivelist`, `@parcel/watcher` (core),
`native-keymap` (electron), `node-pty` (via `process`, pulled by
`file-search`), `@vscode/ripgrep` (prebuilt).

### 2.3 Theia extension structure

`vncode-product` (`frontend`, `electronMain`)
- `applyBranding`, `AboutDialog` rebind, `VNCodeWelcomeWidget` (ReactWidget,
  opened by `initializeLayout` when no workspace is open), help menu entries,
  Linux icon contribution. Modelled on `../theia-ide/theia-extensions/product`.

`vncode-webgal` (`frontend`, `backend`)
- `common/webgal-project.ts`: project detection (`<root>/game/config.txt`),
  path helpers (`sceneNameOf(uri)` = path after `game/scene/`), config parsing
  via `webgal-parser`'s `parseConfig` / `stringifyConfig`.
- `common/webgal-editor-preview-protocol.ts`: the protocol type file from
  Terre 4.6.7, kept verbatim under its MPL-2.0 header (file-level copyleft,
  see 2.9).
- `common/vncode-preview-protocol.ts`: RPC interface `VNCodePreviewService`
  at `/services/vncode/preview`: `openProject(rootUri) -> { previewUrl }`,
  `closeProject`, `syncScene(sceneName, line)`, `runSceneContent(text)`,
  `reloadTemplates`, and a client interface receiving `preview.ready.updated`
  and `stage.snapshot.updated`.
- `node/vncode-preview-server.ts` (`BackendApplicationContribution`):
  `configure(app)` mounts `GET /vncode/preview/:sessionId/*` with Terre's
  overlay rule: `game/**` from the project folder, everything else from
  `node_modules/webgal-engine/dist`; traversal guard; content type by
  extension; `404` otherwise. Sessions are created only through the RPC
  service, so only folders the user opened are ever served. The Electron token
  middleware already protects this route because the iframe origin is
  `http://localhost:<port>` and the token cookie is set for exactly that URL
  (`electron-main-application.ts:958`).
- `node/vncode-preview-sync-host.ts`: `onStart(server)` attaches a `ws`
  `WebSocketServer({ noServer: true })` for upgrades whose pathname is
  `/api/webgalsync` (the engine hardcodes that path relative to its own host),
  selects the v1 subprotocol, runs Theia's `WsRequestValidator` so the Electron
  token applies, and implements the host role of the protocol: reply to
  `session.register-preview`, broadcast commands to registered previews,
  forward host events to the RPC clients, answer unsupported queries with the
  protocol's error envelope. Socket.IO stays on `/socket.io`; engine.io only
  kills foreign upgrades that write nothing within 1 s, and the `ws` handshake
  writes immediately, so both coexist on Theia's server.
- `browser/vncode-preview-widget.ts` (`BaseWidget`, `WidgetFactory` id
  `vncode.preview`): an `<iframe sandbox="allow-scripts allow-same-origin allow-forms allow-modals">`
  (the mini-browser defaults; the engine needs IndexedDB and audio), answers
  the bootstrap `postMessage` with a launch id, toolbar with reload and a
  follow-cursor toggle. Opened to the right of the editor in the main area.
- `browser/vncode-scene-sync-contribution.ts`: on `MonacoEditorModel.onDidSaveModel`
  of a `game/scene/*.txt` file, and on explicit cursor moves in such an editor,
  call `syncScene(sceneName, cursorLine)`; a `run unsaved buffer` command sends
  `runSceneContent`. Same flow as Origine, without the 500 ms autosave.
- `browser/vncode-webgal-language-contribution.ts`:
  `monaco.languages.register({ id: 'webgal', filenamePatterns: ['**/game/scene/*.txt'] })`,
  TextMate grammar from the vendored `hl.json`, comment and bracket
  configuration. Completion from `webgal-parser`'s `SCRIPT_CONFIG` command list
  is a small follow-up; diagnostics come later.
- Commands: `VNCode: New WebGAL Project` (copies `templates/new-project`,
  sets `Game_name` and a fresh `Game_key`), `VNCode: Open WebGAL Project`,
  `VNCode: Open Preview`, `VNCode: Run Scene From Cursor`.

`vncode-ai` (`frontend`)
- Phase 0: `VNCodeChatAgent extends AbstractStreamParsingChatAgent`, id
  `VNCode`, bound as `Agent`, `ChatAgent` and `DefaultChatAgentId`; one editable
  system prompt that explains the project layout and the script syntax;
  `languageModelRequirements: [{ purpose: 'chat', identifier: 'default/universal' }]`.
  No tools. Model and key come entirely from the Theia AI preferences page.
- Phase 1 adds tools and variables (see ROADMAP).

### 2.4 WebGAL integration strategy

- Source of truth is the WebGAL project folder, byte-compatible with Terre:
  a folder created by VNCode opens in Terre and vice versa. VNCode writes no
  extra files in Phase 0. If metadata becomes necessary later (character
  provenance, generation prompts) it goes under `<root>/.vncode/` and the
  project must remain playable if that folder is deleted.
- The engine is a dependency, never copied into projects. Export to a
  standalone web build (engine dist + `game/`) is a later command.
- The preview is the real engine over HTTP with its own sync runtime; VNCode
  implements the host side of the existing protocol instead of inventing one.
  Scope for Phase 0: `sync-scene`, `run-scene-content`, `reload-templates`,
  `set-component-visibility`, and the events `preview.ready.updated`,
  `stage.snapshot.updated`.
- One project per window in Phase 0. `/api/webgalsync` is a single host per
  backend; the session id in the preview URL distinguishes projects, and the
  host tags previews with the `gameId` they register (`Game_key`).

### 2.5 AI agent integration strategy

- Theia AI as is: its chat view, prompt customisation, model selection, tool
  confirmation and change sets. VNCode contributes agents, tools, variables and
  renderers; it does not build an orchestration layer.
- Agents write through `ChangeSet`s so every edit is shown as a pending diff
  the user accepts or reverts; direct writes are reserved for actions the user
  triggers by command.
- Generative media (images, music) gets a VNCode-own provider interface in
  Phase 2, implemented on the backend, configured per provider in `vncode.*`
  preferences (base URL, model id) with secrets in the key store. No model name
  is hardcoded; empty defaults force a conscious choice.
- Multimodal input is already available (image attachments reach the model);
  tool results may return images, which the Character Workshop will use to
  show candidates inline.

### 2.6 Reuse of CV-Project

Design reference only. Phase 2 re-implements in TypeScript:
character description generation, white-background base sprite,
reference-conditioned expression variants, border flood-fill matting (with
`sharp` or an ONNX matting model as an optional upgrade), and a character
manifest derived from the card schema but stored as files, not base64, and
mapped onto WebGAL's `figure.json` presets so the engine itself switches
expressions. No file from CV-Project is copied (GPL-3.0, see 2.9).

### 2.7 Local project data model

```
<project>/
  game/
    config.txt                 Game_name, Game_key (unique per project), Title_*
    scene/start.txt            entry scene; other scenes are *.txt
    figure/<name>.png          single sprites
    figure/<name>/figure.json  layered character (engine native, used for expressions)
    background/ bgm/ vocal/ video/ tex/
    animation/animationTable.json + *.json
    template/template.json     UI template
    userStyleSheet.css
  .vncode/                     reserved, optional, later phases only
```

VNCode's internal model is a thin TypeScript view over these files
(`WebGALProject { root, config, scenes[], assets by type }`) computed from the
file system and refreshed by `FileService.onDidFilesChange`. No database, no
IR.

### 2.8 Security and credential management

- LLM keys: Theia AI preferences as upstream, documented as clear text in
  `settings.json`, with the environment-variable path for users who prefer it.
  Revisit after Phase 0 by contributing a key-store-backed preference provider
  if upstream has not done so.
- VNCode-own providers (Phase 2+): secrets through `KeyStoreService` (keytar,
  macOS Keychain), never in preferences, never logged; preferences hold only
  non-secret configuration.
- Preview server: serves only folders registered through the RPC service,
  resolves paths with a traversal guard, no directory listings, protected by
  Theia's Electron token on HTTP and WebSocket.
- Agent tools: confirmation on by default; file writes go through change sets;
  tools are scoped to the open project root.
- No telemetry, no network calls except the user's configured endpoints and the
  provider model-list discovery Theia AI performs with the user's key.

### 2.9 License compatibility

| Component | License | How VNCode uses it | Obligation |
| --- | --- | --- | --- |
| `@theia/*` | EPL-2.0 OR GPL-2.0 w/ Classpath exception | npm dependencies, unmodified | keep notices; Theia's own NOTICE in the app's third-party notices |
| Theia IDE (`theia-ide`) | MIT | structural template; small snippets adapted (branding, electron main) | retain MIT notice where code is copied |
| `webgal-engine`, `webgal-parser` | MPL-2.0 | npm dependencies; engine dist redistributed inside the app | ship MPL text and source pointer; no modification |
| Terre protocol file, `hl.json` grammar, overlay/relay logic | MPL-2.0 | protocol file and grammar vendored verbatim with headers; overlay and relay re-implemented from the behaviour | vendored files stay MPL-2.0 and are listed in NOTICE |
| CV-Project | GPL-3.0 (two authors) | design reference only | no code copied; if the maintainer later relicenses their own commits, the second author's commits would still need consent |
| WebGAL demo media | demo scenes state AI-generated images and `ondoku3.com` voices; no explicit license | not bundled | VNCode's template and example use original or CC0 assets |

Recommended VNCode license: MIT (same as Theia IDE). Apache-2.0 is equally
compatible. Either way MPL-licensed vendored files keep their own header, which
MPL expressly allows in a larger work. Final choice is the owner's call.

### 2.10 macOS development setup

Verified on this machine: macOS 15.7 (Darwin 24.6) arm64, Xcode Command Line
Tools present, Python 3.13, git 2.39, Homebrew node 23.11 and npm 11.11 on
PATH, corepack available, no yarn, ~57 GB free. Theia 1.77.1 requires Node 24.

```bash
brew install node@24
```

`node@24` is keg-only; prepend `/opt/homebrew/opt/node@24/bin` to `PATH` for
VNCode work (a `.nvmrc`-style `.node-version` file with `24` will be added for
tools that honour it). Then:

```bash
cd /Users/chunyu/yume/VNCode && npm install
```

`npm install` runs `theia-patch`; the first `npm run build` runs
`theia rebuild:electron` (compiles keytar, drivelist, native-keymap, node-pty
against Electron 45 with node-gyp, needs Python and the CLT) and
`theia build --app-target=electron --mode development`. Expect roughly 2 GB in
`node_modules` and several minutes for the first build. `npm start` launches
Electron against the generated app; `npm run package:preview` produces an
unsigned `.app` via `electron-builder --dir`. Signing and notarisation are out
of scope until distribution matters.

Git identity: `user.email` is set globally but `user.name` is not; set it
before the first commit. Nothing is pushed without approval.

## 3. Phase 0 mapping

| Acceptance item | Component |
| --- | --- |
| 1 Launches on macOS | `applications/electron` with the package set in 2.2 |
| 2 VNCode branding | `vncode-product` |
| 3 Explorer and editor | `@theia/navigator`, `@theia/monaco`, `@theia/editor-preview` |
| 4 Open a WebGAL project | `vncode-webgal` project commands, workspace = project root |
| 5 Edit and save scripts | Monaco plus the `webgal` language registration |
| 6 Preview widget | `VNCodePreviewWidget` + preview server + sync host |
| 7 Minimal playable example | `examples/hello-vn` and `templates/new-project` with original assets |
| 8 Chat infrastructure | `vncode-ai` agent + `@theia/ai-*` packages, BYOK via preferences |

## 4. Risks and open points

- Theia 1.77.1's monorepo compiles with TypeScript 6; consuming its `.d.ts`
  from TypeScript 5.9 is expected to work (Theia IDE does it at 1.77.0) but is
  verified only by building.
- The engine's sync path is root-absolute (`/api/webgalsync`); if that ever
  collides with another contribution, the preview server moves to its own
  port, which the engine supports because it derives the socket URL from its
  own page origin.
- Electron 45 stopped sending cookies from the `file://` frontend; the preview
  iframe is `http://localhost` origin and gets the cookie Theia sets for that
  URL, so it is unaffected, but this is the first thing to check when the
  preview shows 403.
- `webgal-engine` on npm has no `license` field in `package.json`; the
  repository and `webgal-engine.json` state MPL-2.0. Confirm with upstream
  before a public release.
- The engine's service worker caches hashed assets by origin; different
  engine versions have different hashes, so upgrades do not need cache
  busting, but a stale worker after an engine upgrade is worth a reload
  button, which the widget has.
