# VNCode CLI 验收记录

完整功能索引和待补项维护在 [README](../README.md)。本页提供可复现的操作和实测范围。

基线为 WebGAL Terre 4.6.7。在仓库根目录执行 `corepack yarn install --frozen-lockfile`，下文的 `vncode` 指 `./node_modules/.bin/vncode`。独立命令直接操作包含 `game/config.txt` 的本地工程，支持 `--json`。Terre 的默认工程库为 `~/.webgal_terre/games`，配置了其他数据目录时请使用实际目录。

| 创作操作 | 命令或接口 | 验收状态 |
| --- | --- | --- |
| 创建工程、生成独立存档标识、应用默认模板 | `init <目录> --name <游戏名>` | 从空目录创建，Terre 列表识别，播放器加载 |
| 导入背景、立绘、音乐、语音、视频、纹理 | `asset import <分类> <源文件> --name <相对路径>` | 已验证背景导入、子目录与同名冲突；其他分类共用复制逻辑 |
| 增改剧本、写入分支和所有原生脚本指令 | `scene write <场景> --from <文件或 ->` | 两个结局实际播放；整篇替换支持标准输入 |
| 枚举场景、定位对白和素材 | `scene list`、`scene inspect <场景>` | 已测行号、多行对白、角色和背景 |
| 检查脚本与工程资源 | `validate` | 检查入口、场景与标签、音画文件、合成角色及预设、动画索引与帧时间、静态 `-when` 和模板样式语法。错误时返回 1；远程或动态引用列在 `skipped` |
| 独立预览与静态 Web 导出 | `preview [--port 4315]`、`build web --out <目录>` | Chrome 分别在预览和独立导出的站点选择两条分支，均显示对应结局 |
| 编辑器预览联动 | `live list/send/wait` | 已实测变换查询、跳转与舞台快照；草稿、片段、效果、关键帧定位等复用同一协议，仍需逐项回归 |
| 项目配置、文件夹、重命名、回收站、素材上传、图标 | `terre list/describe/call` | 后端接口可发现并调用，已实测项目列表与配置查询 |
| 合成角色 | `character read/write <角色路径>` | Terre 角色编辑器模型加载双层角色、移动表情层并通过保存接口回写，CLI 读回图层顺序、偏移和预设 |
| 动画关键帧、目录 | `animation read/write <名称>`、`animation index` | Terre 时间轴模型把关键帧从 320 ms 调整到 500 ms；CLI 读回，嵌套路径已进入引擎索引。另测 v1 与并发写入 |
| 流程图 | `flowchart read/write` | CLI 写入两个节点与一条连线，通过 Terre 流程图接口修改布局，再用 CLI 读回位置与连线 |
| 模板管理与样式修改 | Terre 的 ManageTemplateController 操作、`template list/read/write` | 实测 ZIP 导入、配置读取、删除和选项按钮样式在真实播放器生效 |
| 编辑器与语言服务 | `editor run`、`lsp diagnose/complete` | 实测偏好持久化、参数类型诊断、工程素材名补全 |
| 桌面和 Android 导出 | `build desktop <工程名>`、`build android <工程名>` | Terre macOS 发行版导出 .app 和 Android Gradle 源码工程，核对打包游戏配置、AndroidManifest.xml。Windows、APK 和设备运行待验收 |

### 从零制作《雨停之前》

以下命令在仓库根目录执行。示例复用 Terre 自带素材。每次导出使用新的或空的目标目录。

```sh
cli=./node_modules/.bin/vncode
game="$PWD/rain-stop"
"$cli" init "$game" --name 雨停之前
"$cli" asset import background packages/terre2/assets/templates/WebGAL_Template/game/background/bg.webp --name rain-stop.webp --project "$game"
for scene in start stay leave; do
  "$cli" scene write "$scene" --from "examples/rain-stop/$scene.txt" --project "$game"
done
"$cli" validate --project "$game" --json
"$cli" build web --project "$game" --out "$PWD/rain-stop-web"
"$cli" preview --project "$game"
```

打开最后一条命令打印的本机地址。预览实时读取磁盘文件，重新载入游戏即可读取最新剧本。导出目录可交给普通静态 HTTP 服务器。工程根目录已有 `index.html` 时，独立预览优先使用工程自带的播放器，Web 导出复制该工程的公开文件；导出位置须在工程之外。

### 自动试玩与编辑器操作

机器上安装 Chrome 后，在仓库根目录执行以下命令。每次 `play run` 会启动临时预览和独立的浏览器配置。使用 `--show` 观看过程，使用 `--url` 测试已部署的网址。跨进程保留存档时，传相同的 `--profile <目录>` 并固定 `--port <端口>` 或 URL，使浏览器存储源一致。

```sh
"$cli" play run --project "$game" --from examples/rain-stop/play-stay.json
"$cli" play run --project "$game" --from examples/rain-stop/play-leave.json
```

两份用例会走到不同结局并检查具体对白。“赶上末班车”还会快速存档，推进到下一句，再快速读档并核对恢复的对白。任一步失败时命令输出步骤编号，以非零状态退出。

| 步骤中的 `action` | 字段和行为 |
| --- | --- |
| `start`、`next` | 开始并推进游戏。非中文标题可给 `start` 指定 `language`（首次选择的语言）及 `text`（开始按钮文字） |
| `choose`、`dialogue` | `text` 为选项全文或对白片段。可设 `advance` 为最多自动推进的次数，默认 0 |
| `snapshot`、`expect`、`text` | 查看当前可访问性树、等待控件可见、读取控件文本 |
| `click`、`hover`、`press`、`fill`、`select`、`drag` | 通过 `selector` 或精确 `text` 定位；键盘传 `key`，填值/选择传 `value`，拖动传目标选择器 `to` |
| `upload`、`download` | 给文件输入控件设置 `files`，或点击下载控件并把文件保存到 `path` |
| `style`、`screenshot`、`reload` | 读取计算样式 `property`，可传 `value` 断言；保存整页截图到 `path`；重新加载 |
| `preferences` | 在 `editor run` 中读取 Terre 偏好；可传 `values` 对象修改已有字段并重载。用 `--profile` 指定应持久化的浏览器配置 |

步骤可使用 `frame` 指定 iframe 的 CSS 选择器。编辑器使用 `editor run --server <Terre URL> --from <步骤.json>`，也可用 `--url` 指向具体编辑页面。两个命令均支持 `--browser <Playwright Chromium channel>`，默认使用 `chrome`。

### 按指令编辑和诊断

```sh
"$cli" scene search 末班车 --project "$game"
printf '%s\n' '[{"command":"say","content":"雨小了。","args":{"speaker":"遥"}}]' |
  "$cli" scene insert start --project "$game" --line 3 --from - > edit.json
"$cli" scene parse start --project "$game"
"$cli" scene undo start --project "$game" --from edit.json
```

`scene insert` 接收有序的 JSON 数组，省略 `--line` 时追加到文件末尾。请把要播放的内容插在 `end` 和无条件跳转之前。原生多行语法通过 `scene write` 写入。`scene replace <场景> --find <文本> --with <文本>` 默认要求唯一匹配；`--all` 替换当前场景内全部匹配。插入与替换均返回可供撤销的回执。

`lsp diagnose start --project <目录>` 返回 Terre 语言服务诊断。`lsp complete start --line 2 --column 10 --project <目录>` 请求光标处补全。两个命令均支持 `--server`，需要素材名补全时使用该 Terre 实例已登记的工程目录。命令行行列从 1 开始，LSP 响应中的原生范围从 0 开始。

### 调用正在运行的 Terre

默认服务地址为 `http://localhost:3001`，可通过 `--server` 指定源代码版后端。CLI 从该实例的 `/api-json` 读取操作和请求格式。上传文件使用可重复的 `--upload`，表单字段由 `--body` 提供。`terre call` 返回上游响应，包括部分操作在 HTTP 成功时返回的业务状态。

```sh
vncode terre list --json
vncode terre describe ManageGameController_getGameConfig
vncode terre call ManageGameController_getGameConfig --params '{"gameName":"vncode-rain-stop"}'
```

Terre 的 WebSocket 预览控制需要运行中的后端及连接到该后端的游戏预览。源码安装首次使用前运行 `corepack yarn workspace @webgal/editor-preview-protocol build`。未指定 `--launch` 时按上游规则路由至活动预览；专用预览可以传它的 launch ID。以下跳转请求使用从 0 开始的协议位置。命令回执来自宿主，实际播放位置由舞台事件确认。可先在一个终端等待，再从另一个终端发请求。

平台导出使用同一服务地址和 Terre 工程列表里的 `dir`。例如 `vncode build android vncode-rain-stop --server http://localhost:3001`。本地实例需要装有对应平台的 Terre 发行模板，命令检查新写出的游戏包或 Android 资源文件并返回路径；远程实例返回 `requested`，产物位于服务器的数据目录。

```sh
vncode live list
vncode live wait stage.snapshot.updated
vncode live send preview.command.sync-scene --body '{"sceneName":"stay.txt","sentenceId":0}'
```

### 原生文档编辑

下列命令在工程目录中运行，也可传 `--project`。角色名相对于 `game/figure`，动画名相对于 `game/animation`，支持子目录。需要 `jq` 的示例在改动一个字段时保留其余内容。

```sh
vncode animation read enter-from-left-v2 --json | jq '.keyframes[-1].time = 500' | vncode animation write my-entrance --from -
vncode animation read my-entrance
vncode flowchart read
```

角色与动画的往返验收覆盖原生文档、编辑器序列化和 Terre 保存接口。模板样式验收曾修改 `Stage/Choose/choose.scss`，在分支出现时读取按钮的计算颜色并匹配 `rgb(18, 52, 86)`。动画曲线和角色合成画面仍需按工程验收。

在《雨停之前》的测试副本中开启了 `Enable_flowchart` 和 `Enable_Appreciation`，写入关联 `start.txt` 和 `stay.txt` 的两个流程图节点，并在 `stay` 开头插入 `unlockCg:rain-stop.webp -name=雨后;`。选择“留下等雨停”后，真实浏览器的 IndexedDB 中有两个节点的进度与快照。回到标题打开鉴赏界面可见该背景。仅用配置启用流程图时，按钮在本次试玩的分支中消失；测试副本在分支入口加入 `setVar:Enable_flowchart=true -global;` 后，`play run` 成功打开流程图、点击“车站”节点并断言恢复到“末班车还有三分钟。”。
