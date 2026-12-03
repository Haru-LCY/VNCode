# VNCode CLI 功能覆盖

基线为 WebGAL Terre 4.6.7。在仓库根目录执行 `corepack yarn install --frozen-lockfile`，下文的 `vncode` 指 `./node_modules/.bin/vncode`。独立命令直接操作包含 `game/config.txt` 的本地工程，支持 `--json`。Terre 的默认工程库为 `~/.webgal_terre/games`，配置了其他数据目录时请使用实际目录。

| 创作操作 | 命令或接口 | 验收状态 |
| --- | --- | --- |
| 创建工程、生成独立存档标识、应用默认模板 | `init <目录> --name <游戏名>` | 从空目录创建，Terre 列表识别，播放器加载 |
| 导入背景、立绘、音乐、语音、视频、纹理 | `asset import <分类> <源文件> --name <相对路径>` | 已验证背景导入、子目录与同名冲突；其他分类共用复制逻辑 |
| 增改剧本、写入分支和所有原生脚本指令 | `scene write <场景> --from <文件或 ->` | 两个结局实际播放；整篇替换支持标准输入 |
| 枚举场景、定位对白和素材 | `scene list`、`scene inspect <场景>` | 已测行号、多行对白、角色和背景 |
| 检查脚本引用 | `validate` | 检查入口、分支场景与标签、解析器识别的音画引用、标题图和音乐；缺失时退出码 1。远程与动态路径列入 skipped。角色组件、动画关键帧和运行时条件待专项校验 |
| 独立预览与静态 Web 导出 | `preview [--port 4315]`、`build web --out <目录>` | Chrome 分别在预览和独立导出的站点选择两条分支，均显示对应结局 |
| 编辑器预览联动 | `live list/send/wait` | 已实测变换查询、跳转与舞台快照；草稿、片段、效果、关键帧定位等复用同一协议，仍需逐项回归 |
| 项目配置、文件夹、重命名、回收站、素材上传、图标 | `terre list/describe/call` | 后端接口可发现并调用，已实测项目列表与配置查询 |
| 动画、角色、流程图 | Terre 的 createNewAnimation、updateAnimationTable、createNewCharacter、getFlowchart、setFlowchart 等操作 | 后端接口已接入；角色与动画编辑器的图层、预设、关键帧往返验收待完成 |
| 模板管理 | Terre 的 ManageTemplateController 操作 | 已实测 ZIP 导入、配置读取和删除测试模板；创建、应用、导出等接口已接入，模板编辑往返待验证 |
| 桌面和 Android 导出、衍生引擎 | Terre 的 ejectGameAsExe、ejectGameAsAndroid、derivativeEngines 等操作 | 依赖对应发行模板和工具链，产物未验证 |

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

打开最后一条命令打印的本机地址。预览实时读取磁盘文件，重新载入游戏即可读取最新剧本。导出目录可交给普通静态 HTTP 服务器。独立预览和导出支持标准工程，使用自定义引擎的工程走 Terre 自己的导出接口。

### 调用正在运行的 Terre

默认服务地址为 `http://localhost:3001`，可通过 `--server` 指定源代码版后端。CLI 从该实例的 `/api-json` 读取操作和请求格式。上传文件使用可重复的 `--upload`，表单字段由 `--body` 提供。`terre call` 返回上游响应，包括部分操作在 HTTP 成功时返回的业务状态。

```sh
vncode terre list --json
vncode terre describe ManageGameController_getGameConfig
vncode terre call ManageGameController_getGameConfig --params '{"gameName":"vncode-rain-stop"}'
```

Terre 的 WebSocket 预览控制需要运行中的后端及连接到该后端的游戏预览。源码安装首次使用前运行 `corepack yarn workspace @webgal/editor-preview-protocol build`。未指定 `--launch` 时按上游规则路由至活动预览；专用预览可以传它的 launch ID。以下跳转请求使用从 0 开始的协议位置。命令回执来自宿主，实际播放位置由舞台事件确认。可先在一个终端等待，再从另一个终端发请求。

```sh
vncode live list
vncode live wait stage.snapshot.updated
vncode live send preview.command.sync-scene --body '{"sceneName":"stay.txt","sentenceId":0}'
```

下一批优先验收角色图层和表情预设、动画关键帧、流程图与模板，使用 CLI 写入、Terre 读取，接着在 Terre 保存后从 CLI 读回。
