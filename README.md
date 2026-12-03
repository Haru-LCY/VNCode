# VNCode

## WebGAL 功能 → CLI

覆盖基线为 WebGAL / Terre 4.6.7。下表记录作者能从命令行完成的操作和实际验收范围。仓库测试会对照上游注册表检查 37 条剧本指令、55 个 Terre API 操作和 18 种预览消息在 README 中都有对应入口。

| WebGAL 功能 | CLI（下列命令均以 `vncode` 开头） | 当前覆盖 |
| --- | --- | --- |
| 新建原生工程、默认模板、独立存档标识 | `init <目录> --name <标题>` | 实测，Terre 可打开 |
| 列出工程、读取配置 | `terre call ManageGameController_getGameList` / `terre call ManageGameController_getGameConfig` | 实测 |
| 设置名称、简介、包名、Steam AppID、标识、默认语言、启动图、标题图与音乐、Live2D 内存 | `config read` / `config write --from <config.txt>`，或 `terre call ManageGameController_setGameConfig` | 本地原样读写原生配置，保留未知字段须先读后改 |
| 启用鉴赏、流程图、继续游戏、紧急回避，设置未解锁节点显示方式 | 同上，修改 `game/config.txt` | 各选项可配置，具体游戏行为可通过 `play run` 验收 |
| 浏览、读取和替换完整剧本，创建场景与分支 | `scene list` / `scene read <场景>` / `scene write <场景> --from <文件或 ->` | 实测，含双结局 |
| 定位对白、背景、立绘及多行跨度 | `scene inspect <场景> --json` | 实测，行号从 1 开始 |
| 编排对白、演出、变量、跳转等引擎指令 | `scene commands` / `scene insert <场景> --line <行> --from <JSON>` / `scene parse <场景>` | 37 条指令均已从 JSON 插入并经原生解析器读回；双结局用例覆盖部分播放效果 |
| 跨场景搜索、局部替换、撤销插入或替换 | `scene search <原文>` / `scene replace <场景> --find <原文> --with <新文>` / `scene undo <场景> --from <回执>` | 实测重复匹配、保留换行、拒绝撤销后续已改的文本 |
| 引用校验，定位缺失文件和分支标签 | `validate --json` | 实测；动态路径列入 `skipped` |
| 导入背景、立绘、音乐、语音、视频、纹理 | `asset import <分类> <文件> [--name <目标>]` | 实测背景和子目录，其余分类共用导入器 |
| 浏览、复制、重命名、删除和回收文件，创建目录，上传，获取图片尺寸 | `terre call` 加下方素材操作 ID | 接口 |
| 创建和编辑角色，调整画布、叠层顺序、图层位置/缩放/旋转、组合表情 | `character read <角色>` / `character write <角色> --from <文件或 ->` | 原生 `figure.json` 整份读写；CLI 与编辑器文档模型往返 |
| 制作动画，管理关键帧、属性轨道、时间、缓动 | `animation read <名称>` / `animation write <名称> --from <文件或 ->` | v1/v2 文档读写；v2 与编辑器文档模型往返 |
| 注册动画、重建嵌套动画目录索引 | `animation index`；`animation write` 自动执行 | 生成引擎读取的 `animationTable.json` |
| 编排主线和角色流程图，保存节点位置、场景和连线 | `flowchart read` / `flowchart write --from <文件或 ->` | CLI 与 Terre 双向保存布局和连线；实测经过两个节点后打开流程图，点选起点，恢复至起点对白。测试用的按钮启用条件见验收记录 |
| 建立、应用、导入、导出模板，修改游戏内 UI 样式 | `terre call` 加下方模板操作 ID；`template list` / `template read <路径>` / `template write <路径> --from <文件>` | ZIP 导入、配置读取和删除实测；修改选项按钮的 SCSS 后，在 Chrome 中断言实际颜色 |
| 本地播放、导出静态网页、自带播放器的衍生工程 | `preview [--port <端口>]` / `build web --out <空目录>` | 标准双结局工程实测；对带独立入口的站点重新构建并在浏览器跑通分支和快存快读 |
| 跳至指定语句、播放草稿或片段，重载模板，定位动画，调整变换 | `live send <协议名> --body '<JSON>'` | 跳转、变换查询实测；各消息验收见下表 |
| 读取舞台状态和快进超时、预览就绪等事件 | `live wait <事件名>` | 跳转后收到舞台快照 |
| 查询衍生引擎、创建衍生工程、读取图标 | `terre call` 加下方工程操作 ID | Terre 接口 |
| 导出桌面应用、Android Gradle 工程 | `build desktop <Terre工程名>` / `build android <Terre工程名>` | macOS 发行版实测，检查 .app 的游戏包和 Android 工程内的游戏配置及清单。Windows、APK 构建与设备试玩待验收 |
| 管理用户数据目录、迁移旧版本数据 | `terre call` 加下方用户数据操作 ID | 接口 |
| 编辑器偏好、面板、布局及编辑器交互 | `editor run --from <步骤.json> [--profile <目录>]` | 主题与换行偏好经真实 Terre 重载读回；可输出可访问性树、点击、输入、拖动、截图 |
| WebGAL 语言服务的脚本诊断、光标处补全 | `lsp diagnose <场景>` / `lsp complete <场景> --line <行> --column <列>` | 真实 Terre 报告错误参数类型，并从工程中补全背景素材名 |
| 播放器内交互、分支、快进、回想、重播、存读档、鉴赏与断言 | `play run --from <步骤.json>` | 真实 Chrome 选择两个结局并断言对白、快存后推进再快读、返回标题打开鉴赏并找到刚解锁的 CG；其余界面操作可按控件驱动 |
| 角色组件和预设、动画引用和帧时间、分支条件、模板样式与渲染 | `validate` / `play run` 的 `dialogue`、`style`、`screenshot` | 静态检查贴图、预设与组件名、动画索引、帧时间、静态 `-when` 和样式语法；渲染效果可编写试玩断言 |

### 使用方式

在仓库根目录使用 Node.js 20+ 和 Yarn 1.22.22。下方索引及示例中的 `vncode` 指工作区可执行文件。工程命令默认使用当前目录，可传 `--project <目录>`；`--from -` 从标准输入读取。JSON 文档写入采用完整替换，修改已有角色或动画时可先读出、编辑并传回，以保留其他字段。

```sh
corepack yarn install --frozen-lockfile
cli=./node_modules/.bin/vncode
"$cli" init ./my-game --name 我的游戏
"$cli" scene inspect start --project ./my-game --json
"$cli" preview --project ./my-game
```

Terre 接口命令需要运行中的后端，可传 `--server <URL>`。先用 `terre describe <ID>` 查看路径参数和请求体，再用 `terre call <ID>` 调用。预览协议还需要已连接的播放器；初次从源码使用请先运行 `corepack yarn workspace @webgal/editor-preview-protocol build`。命令回执表示宿主收到请求，`stage.snapshot.updated` 可确认实际播放位置。

[双结局示例和复现步骤](docs/CLI-COVERAGE.md) · [架构](docs/ARCHITECTURE.md) · [路线图](docs/ROADMAP.md) · [WebGAL Terre 上游](https://github.com/OpenWebGAL/WebGAL_Terre) · [MPL-2.0 许可证](LICENSE)

<details>
<summary>原生剧本指令（37 项）</summary>

使用 `scene insert <场景> --from <JSON>` 批量插入以下指令，或用 `scene write <场景> --from <文件>` 提交原生脚本。使用 `scene parse <场景>` 查看指令、内容、解析后的参数和源文件行号。

| 功能 | 剧本指令 |
| --- | --- |
| 对白、旁白、全屏文字、文本框和电影模式 | `say`、`intro`、`setTextbox`、`filmMode` |
| 背景、立绘、差分、合成角色、小头像 | `changeBg`、`changeFigure`、`changeFigureDiff`、`character`、`miniAvatar` |
| 场景切换、调用与返回、分支、标签、游戏结束 | `changeScene`、`callScene`、`return`、`choose`、`label`、`jumpLabel`、`chooseLabel`、`end` |
| 条件、变量、变量显示、玩家输入 | `if`、`setVar`、`showVars`、`getUserInput` |
| 音乐、音效、视频、鉴赏解锁 | `bgm`、`playEffect`、`playVideo`、`unlockCg`、`unlockBgm` |
| 动画、变换、滤镜、过渡、等待 | `setAnimation`、`setTempAnimation`、`setComplexAnimation`、`setTransform`、`setFilter`、`setTransition`、`wait` |
| Pixi 演出、样式与 Steam 调用 | `pixiInit`、`pixiPerform`、`applyStyle`、`callSteam` |

</details>

<details>
<summary>Terre 后端命令（55 项）</summary>

用 `terre describe <ID>` 查询具体参数；将工程名称等路径参数传给 `--params`，数据传给 `--body`，上传使用 `--upload`。已实测的操作见主表，其余为接口接入。

| 功能 | CLI |
| --- | --- |
| 服务测试 | `terre call AppController_apiTest` |
| 查询操作系统 | `terre call AppController_getOsInfo` |
| 查看数据目录状态 | `terre call UserDataController_getStatus` |
| 迁移旧目录 | `terre call UserDataController_migrateLegacy` |
| 迁移到指定位置 | `terre call UserDataController_setPath` |
| 恢复默认位置 | `terre call UserDataController_resetPath` |
| 打开目录 | `terre call UserDataController_open` |
| 浏览素材 | `terre call AssetsController_readAssets` |
| 打开素材目录 | `terre call AssetsController_openDict` |
| 新建文件 | `terre call AssetsController_createNewFile` |
| 新建目录 | `terre call AssetsController_createNewFolder` |
| 上传素材 | `terre call AssetsController_upload` |
| 删除文件或目录 | `terre call AssetsController_deleteFileOrDir` |
| 重命名 | `terre call AssetsController_rename` |
| 移至回收站 | `terre call AssetsController_trashFileOrDir` |
| 保存文本 | `terre call AssetsController_editTextFile` |
| 读取图片尺寸 | `terre call AssetsController_getImageDimensions` |
| 复制并自动编号 | `terre call AssetsController_copyFileWithIncrement` |
| 工程列表 | `terre call ManageGameController_getGameList` |
| 新建工程 | `terre call ManageGameController_createGame` |
| 打开工程目录 | `terre call ManageGameController_openGameDict` |
| 列出衍生引擎 | `terre call ManageGameController_getDerivativeEngines` |
| 打开素材目录 | `terre call ManageGameController_openGameAssetsDict` |
| 导出网页 | `terre call ManageGameController_ejectGameAsWeb` |
| 导出桌面可执行文件 | `terre call ManageGameController_ejectGameAsExe` |
| 导出 Android 工程 | `terre call ManageGameController_ejectGameAsAndroid` |
| 浏览工程素材 | `terre call ManageGameController_readGameAssets` |
| 修改文件名 | `terre call ManageGameController_editFileName` |
| 删除文件 | `terre call ManageGameController_deleteFile` |
| 新建场景 | `terre call ManageGameController_createNewScene` |
| 新建动画 | `terre call ManageGameController_createNewAnimation` |
| 新建角色 | `terre call ManageGameController_createNewCharacter` |
| 保存场景 | `terre call ManageGameController_editScene` |
| 保存文本 | `terre call ManageGameController_editTextFile` |
| 重建动画索引 | `terre call ManageGameController_updateAnimationTable` |
| 读取工程配置 | `terre call ManageGameController_getGameConfig` |
| 保存工程配置 | `terre call ManageGameController_setGameConfig` |
| 上传文件 | `terre call ManageGameController_uploadFiles` |
| 创建目录 | `terre call ManageGameController_mkDir` |
| 删除工程路径 | `terre call ManageGameController_delete` |
| 重命名工程路径 | `terre call ManageGameController_rename` |
| 移至回收站 | `terre call ManageGameController_trash` |
| 读取图标 | `terre call ManageGameController_getIcons` |
| 读取流程图 | `terre call ManageGameController_getFlowchart` |
| 保存流程图 | `terre call ManageGameController_setFlowchart` |
| 列出模板 | `terre call ManageTemplateController_getTemplateList` |
| 创建模板 | `terre call ManageTemplateController_createTemplate` |
| 读取配置 | `terre call ManageTemplateController_getTemplateConfig` |
| 更新配置 | `terre call ManageTemplateController_updateTemplateConfig` |
| 删除模板 | `terre call ManageTemplateController_deleteTemplate` |
| 移至回收站 | `terre call ManageTemplateController_trashTemplate` |
| 应用到游戏 | `terre call ManageTemplateController_applyTemplateToGame` |
| 查询指定类的样式 | `terre call ManageTemplateController_getStyleByClassName` |
| 导出 ZIP | `terre call ManageTemplateController_outputTemplate` |
| 导入 ZIP | `terre call ManageTemplateController_importTemplate` |

</details>

<details>
<summary>实时预览协议（9 条命令、3 个查询、6 种事件）</summary>

| 功能 | CLI |
| --- | --- |
| 同步场景与执行位置 | `live send preview.command.sync-scene` |
| 运行场景草稿 | `live send preview.command.run-scene-content` |
| 运行脚本片段 | `live send preview.command.run-snippet` |
| 刷新模板 | `live send preview.command.reload-templates` |
| 设置演出效果 | `live send preview.command.set-effect` |
| 切换组件可见性 | `live send preview.command.set-component-visibility` |
| 切换字体优化 | `live send preview.command.set-font-optimization` |
| 设置文本阅读状态 | `live send preview.command.set-text-read-mode` |
| 定位动画时间 | `live send preview.command.seek-animation` |
| 查询参照框 | `live send preview.query.reference-box` |
| 查询基础变换 | `live send preview.query.base-transform` |
| 查询变换基准 | `live send preview.query.transform-baseline` |
| 等候预览就绪 | `live wait preview.ready.updated` |
| 等候版本更新 | `live wait preview.version.updated` |
| 等候模板更新 | `live wait preview.template.updated` |
| 等候游戏信息更新 | `live wait preview.game-info.updated` |
| 接收舞台快照 | `live wait stage.snapshot.updated` |
| 接收快进超时 | `live wait preview.event.fast-preview-timeout` |

</details>
