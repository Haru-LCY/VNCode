# VNCode

基于 WebGAL Terre 4.6.7 的 AI 原生视觉小说创作工具。图形编辑器与 CLI 操作同一个原生 WebGAL 工程。

使用 Node.js 20+ 和 Yarn 1.22.22。在仓库根目录运行：

```sh
corepack yarn install --frozen-lockfile
corepack yarn dev
```

在编辑器里新建项目后，将下面的路径换成含有 `game/` 的工程目录。命令也支持 `chapter/intro.txt` 这样的场景名。

```sh
./node_modules/.bin/vncode scene inspect start --project /path/to/project --json
```

输出按源码顺序列出对白、背景与角色指令。行号从 1 开始。对白的 `speaker: null` 表示这行没有显式指定说话人；背景和立绘指令保留原始参数，空目标表示清除。结果描述脚本中的指令，实际播放的分支取决于游戏状态。

[CLI 功能覆盖与双结局示例](docs/CLI-COVERAGE.md) · [架构](docs/ARCHITECTURE.md) · [路线图](docs/ROADMAP.md)

## 上游 WebGAL Terre

![WebGAL Terre Slogan CN](https://github.com/OpenWebGAL/WebGAL_Terre/assets/30483415/69919753-9068-4465-8b11-a0de89b5a244)


<a href="https://www.producthunt.com/posts/webgal?utm_source=badge-featured&utm_medium=badge&utm_souce=badge-webgal" target="_blank"><img src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=443280&theme=light" alt="WebGAL - Galgame&#0032;Editing&#0046;&#0032;Redefined | Product Hunt" style="width: 250px; height: 54px;" width="250" height="54" /></a>

### [English](README_EN.md) | [日本語](README_JP.md)

## 这是 WebGAL 可视化编辑器项目。如果你想要查看 WebGAL 的源代码，请前往 [WebGAL代码仓库](https://github.com/OpenWebGAL/WebGAL)

# WebGAL_Terre

**重新定义Galgame的制作方式**

以最快捷的方式创建属于你自己的 Galgame，并支持导出为网页和 Windows 可执行文件。

方便地上传、管理和预览你的游戏素材。

多标签页的编辑器，可以让你快速在多个剧本间切换。

## 立即体验

##### 下载链接

https://github.com/OpenWebGAL/WebGAL_Terre/releases

## 使用说明

https://docs.openwebgal.com/

## 参与贡献

[WebGAL Terre 贡献指南](https://docs.openwebgal.com/developers/terre.html)

### 赞助

WebGAL 是一款开源软件，因此你可以免费在 MPL-2.0 开源协议的范畴下使用本软件，并可用于商业使用。

但即便如此，你的赞助也可以给予开发者前进的动力，让这个项目变得更好。

[赞助本项目](https://docs.openwebgal.com/sponsor/)


# Sponsors

<a href="https://openwebgal.com/">
<img alt="Sponsor" src="https://raw.githubusercontent.com/OpenWebGAL/static/main/sponsors.png">
</a>
