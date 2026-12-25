---
name: video-creation
description: 在 PromptFrame 中规划、制作和接续视频，复用平台作品、素材与工具，并与 Studio 交接同一作品。适用于已连接的 Codex 或 Claude Code。
---

# 在 PromptFrame 创作

使用当前连接的 `promptframe` MCP。未连接时使用 creation-setup；已有可用连接不用重装，也不用更换 Token。

## 先读平台指引

开工前先调用 `platform_read_onboarding`。片子怎么拍、怎么看画面、怎么配声音和导出，以它返回的内容为准；工具怎么填，以 `platform_describe_tool` 为准。本文只写本机这一侧的事，和平台说法不一致时按平台的做。

宿主没有显示新工具时，用 `platform_call_tool` 调用。缺少某项能力时说明版本或原因，不猜工具名、路径或权限。

## 接续同一作品

- 先弄清用户要新建还是接着做。同名的有好几部时让用户选，只按用户的意思新建。
- 修改已有作品需要编辑权，由用户本人在 Studio 同意。网页开着、参数里写了或你自己推断，都不算同意。
- 失去编辑权就停止写入，先读作品现状，需要时重新申请。不另开网页导演，做完交回编辑权。
- 聊天身份由宿主提供，控制版本由本机的桥管理。不要在参数或 `_meta` 里填写身份、Token、controller 或 controlVersion。
- 断线、等待超时、升级或换了客户端，都拿原来的任务号接着看。结果不明时不换键重交。

## 上传本机文件

用 `platform_upload_file`，每次一个确切的文件。用户指定用于这部作品的文件，和你专为它生成的文件，直接上传；来源或用途不清楚时先问。

桥只能读它所在那台机器上的文件。用户的文件在另一台电脑上时直接说明，不要把托管沙箱里的路径当成用户的文件。

断线后用同一个 `idempotencyKey` 查询、继续或取消，不另建上传。传到 100%、校验通过和素材就绪是三回事，在本项目里就绪后才能放进作品。

## 在本机改组件

组件写在独立的作者目录里，手册从入门返回的 `navigation.componentAuthoring` 取得。上传组件用 CLI 自己的授权，不用创作 Token。

起步工程的 README 提到 `open_live_preview`，那是平台内置导演的工具，这里没有。改用本机开发连接：

1. 运行 `npx promptframe dev <组件目录> --studio-origin <Studio 网页的源站>`，让它一直开着。不加这个参数只会打开本机预览页，连不上 Studio。
2. 记下输出的 `connectionId` 和 `connectionFile`。后者是私密文件，要和桥在同一台机器上；只把路径传给 `studio_preview` 的 `connect_development`，不读出内容。
3. 节点的 `componentSource` 写 `{"kind":"local_dev","devConnectionId":<connectionId>,"moduleId":<manifest.json 里的 id>}`。

怎么连页面、采帧和定稿，照平台指引做。

连接空闲 30 分钟会退出，用户明确要常驻时才加 `--idle-timeout 0`。交付时告诉用户用 `promptframe dev status` 查看，用 `promptframe dev stop <组件目录>` 关闭。

没有 Studio 页面或连接出了问题，见[本机预览与排障](https://github.com/ty-teams/promptframe-creation/blob/main/docs/preview-frames.md)。
