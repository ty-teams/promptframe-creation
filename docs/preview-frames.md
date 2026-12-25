# 本机预览与排障

在作品里选来源、切换和采帧的做法由平台提供，见 `platform_read_onboarding`，以及 `platform_describe_tool` 返回的 `studio_preview` 和 `render_contact_sheet`。这一页只写本机这一侧。

## 不经过 Studio 看刚改的组件

起步工程没有直接出图的命令，用本机预览页：

```bash
npx promptframe dev <组件目录>
```

打开输出的地址，加上帧号就停在那一帧，例如 `http://127.0.0.1:5173/?startFrame=60&totalFrames=120`。`totalFrames` 要在 `manifest.json` 的 `designedDurationRange` 之内。用你自己的浏览器工具打开并截图。改完代码页面自动更新，不用构建。

这里只有单个组件和它的示例参数，看不到作品里的字、其他节点和声音。你没有浏览器工具时，先上传构建一次，再用 `render_contact_sheet` 看。

## 连不上或看不到新代码

- 页面刷新或重新打开后，页面编号会变，要重新读取页面，再连接一次。
- 重启 `promptframe dev` 后，同一目录的 `connectionId` 不变，节点不用改；`connectionFile` 会换新，用新路径重新连接。
- 浏览器和开发服务不在同一台电脑时，页面访问不到本机回环地址。把开发服务的端口用 SSH 转发到浏览器那台电脑的相同端口。
- 浏览器可能询问是否允许网站访问本机或本地网络，要由用户允许。
- 页面一直没有加载新代码时，先运行 `npx promptframe validate <组件目录>`。没通过检查的版本不会送到页面。
