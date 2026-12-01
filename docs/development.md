# 客户端与插件开发维护

本仓维护公开创作 Skill、setup、凭据处理、本地 MCP 薄桥和插件声明。平台业务与任务仍由平台 API 执行。开发者先读 AGENTS，确认实际 Git 根、origin、分支和差额，再修改本次任务相关路径。

## 源码路由

| 内容 | 入口 |
| --- | --- |
| 命令和 stdio 桥 | `bin/promptframe-creation.mjs`预检 → `lib/cli.mjs` / `dist/cli.mjs`自包含构建 |
| 用户级安装与profile | `lib/user-installation.mjs` |
| Claude Code 本机入口和插件登记 | `lib/claude-command.mjs`、`lib/claude-installation.mjs` |
| Claude 独立 MCP／Skill 备用登记与本地配置读面 | `lib/claude-mcp-installation.mjs`、`lib/claude-local-state.mjs` |
| 依赖闭包/许可证 | `scripts/build-runtime.mjs` |
| 环境地址与安全凭据 | `lib/credentials.mjs` |
| 平台 MCP HTTP 连接 | `lib/connection.mjs` |
| 共享本机账号目录与当前宿主会话的连接选择 | `lib/local-accounts.mjs`、`lib/account-bridge.mjs`，格式见[本机账号目录](local-account-directory.md) |
| 当前源码的宿主 thread 与控制版本接线 | `lib/host-context.mjs` |
| 新会话固定版本选择、完整性缓存与 stdio 接续 | `lib/runtime-bootstrap.mjs`、`lib/runtime-package.mjs`、`lib/runtime-launch.mjs` |
| 插件加载与启动 | `.codex-plugin/plugin.json`、`.mcp.json` |
| 公开视频创作规则 | `skills/video-creation/SKILL.md` |
| 插件目录索引 | `.agents/plugins/marketplace.json` |
| 发行内容、版本约束与同包核验 | `scripts/package-release.mjs`、`.github/workflows/ci.yml`、`.github/workflows/publish.yml` |

打包、版本检查和发行步骤见[发布手册](releasing.md)。

## 三种版本分别核实

1. 当前工作分支的源码 ref 和未提交差额。
2. 已发行 npm 包对应的固定 tag、registry 版本和 integrity/provenance。
3. 用户宿主实际加载的插件缓存、Skill 和 MCP 连接。

已有 `0.1.1` npm 包固定在 `creation-v0.1.1` / `3da232e267117794fcbcbb1920cbdf9f3f294c14`。后续源码即使尚未 bump package 版本，也不属于这个不可变包。文档描述新宿主行为时注明源码范围；真实发行时按[发布手册](releasing.md)同步包/lock/插件版本并使用新标签。

## 安装与运行路径

当前源码的薄桥从平台目录读取工具分类和协议角色，按固定响应元数据管理作品控制版本。Web 或另一聊天编辑时，独立读取仍受项目和素材权限约束；修改作品需要当前聊天编辑权。外部素材入库按已认证平台对准确参数返回的独立素材写入标记执行，仍校验宿主身份、项目及素材写入权限。工具名称、正文中的同名字段和模型传入的分类都不会授予权限。目录版本变化在后续正常交互中发送标准工具目录变更通知，不额外轮询平台或替换活动进程。

当前源码按平台握手结果提供标准 resources/prompts 读取。项目公开指引复用平台已验证的创作基线；资源 URI 由平台解析，每次读取重新检查账号和项目权限。带版本的引用遇到正文版本变化会提示重新列取，不静默替换内容。桥保留标准正文和元数据，按序列化 UTF-8 计算单块400000字节、整次2000000字节上限；超限不会重执行业务。后续正常读取观察到版本变化时发送对应目录通知，不启动后台轮询。未声明这些能力的平台仍可通过原工具入口读取入门说明。源码能力、公开包和宿主实际支持分别核实。

当前源码在新会话启动时读取平台初始化中的 `experimental.promptframe.creation` 兼容声明。在接收宿主工具调用前，按真实版本检查 `minBridge`，从官方 npm registry 获取固定的 `recommendedBridge`；`--bridge-version X.Y.Z` 可锁定一个兼容版本。下载只允许公开的 `@promptframe/creation` 固定版本，核 SHA-512 integrity、包身份及自包含运行文件后，再原子放入私有缓存。缓存按完整文件摘要复核，同版本不能更换完整性摘要，准备过程不运行安装脚本或注册宿主。新进程继承同一凭据路径和宿主种类，活动桥不被替换。宿主 hook 随插件安装，不由运行文件选择器更新。

获取或校验失败时，只有当前程序已经达到已知最低版本才可继续；显式锁定失败不会另选版本。平台缺少兼容声明时提示先更新平台。缓存位于安全凭据目录下的 `runtime-cache`，不会自动删除旧版本或清除不明准备锁。新运行进程启动后的错误不会触发第二次桥启动。

外部宿主可在初始化声明 `experimental.promptframe.contentTypes`，桥只转发已知种类，未声明时使用明确的文字降级。媒体能力来自宿主声明，不从模型或宿主名称推断；真实桌面是否展示图片、音频和资源仍需分别验证。源码、公开包及实际宿主加载分别核实。

`bridge --host codex`使用宿主提供的threadId。Claude通过同步SessionStart/PreToolUse hook取得当前session_id；每个调用的单次本机凭证绑定工具、参数和当前代次，桥在转发前移除，模型提供的身份字段不能代替它。`/clear`或fork更新身份，resume保留同一UUID，compact不切换控制者。启动环境仅用于识别宿主种类，缺少可信身份时不随机生成或退回旧值：独立读取仍按平台目录与ACL执行，受控和权威操作明确拒绝。

Linux/WSL原生CLI关联沿实际进程祖先、boot/birth、UID和原生可执行文件核验，不假定直接父进程。私有状态使用0700目录、0600无symlink文件与原子fsync写入；旧hook写入和旧代次响应不能回写当前控制缓存。正常SessionEnd清理本进程命名空间；异常残留不能供另一个进程认领。MCP+Skill备用安装只管理自身的精确hook项，保留其它设置，编辑冲突和未知写回执先读取原状态。

PreToolUse hook不替用户批准工具。Claude的auto模式可能先审核hook补入的输入；同一个尚未使用的精确凭证可在该审核重试时保留，实际调用后不可重放。包发行、hook安装、桌面实际会话与模型收图分别验证。

源码经 GitHub Actions 打包发行到 npm；插件目录记录包名/版本或源码位置。安装后，Codex 加载本地副本并按配置启动 Node 桥；桥通过 stdio 接收调用，读取独立安全配置，再通过 HTTPS MCP 连接所选平台。GitHub、npm 与目录索引负责获取版本，不进入正常工具调用链。Token 不进入源码、插件包或命令参数。

当前公开目录固定npm来源；`connect`复用来源和缓存定义可核的已启用官方npm插件；尚未注册时才准备用户级受管版本。受管身份按installation记录和原MCP定义核实，允许安装器Node路径变化，不将未知同名手工入口当作自身安装。`scripts/build-runtime.mjs`显式bundle MCP SDK及必要依赖，拒绝除Node builtins之外的外部import并附第三方许可证。npm_source仍只pack/unpack，不执行npm install；因此`test/package-runtime.test.mjs`从无node_modules解包核可运行。宿主注册/实际Skill及MCP启动另核，普通npm install不代替。

## 相称验证

- 普通源码检查使用本仓 `npm ci --ignore-scripts`、`npm test` 和[发布手册](releasing.md)的 pack/smoke；测试使用临时配置目录。
- 修改宿主接线时核实际宿主元数据、缺失身份和多聊天隔离，不要求模型记忆身份字段；源码控制与真实宿主旅程分别记录。
- 修改插件内容或安装流程时，从无既有依赖/凭据污染的目标环境核 manifest、Skill、桥启动和平台连接；保持现有有效凭据，升级不默认轮换 Token。
- 普通打包/文档检查不调用真实平台 setup、生成媒体或模型。接入和创作测试使用独立测试账号，并遵守平台的项目权限与用量限制。
- 文档调整无需单独增加包版本。分别记录包检查、发行、宿主安装和创作测试结果。

## 公开范围

使用说明保持公开且可移植。平台私有配置、真实端点默认值、用户样本、Token、内部资料和业务权限实现不进入本仓。组件创作需要的工具按 README 指向独立 authoring 仓；不在本仓维护第二套组件 CLI 参数手册或四包发行流程。

安装器比较 connect 的固定目标版本与已安装版本：同版复用、较新版不降级，受管旧版使用独立目录升级。官方 npm 插件为旧版时，会提示升级；Codex 0.160 升级时会删除旧缓存，因此安装器不会自动执行该操作。两种安装方式都会检查启动 Node 和包版本。安装结果包含 requestedVersion/versionStatus；错误信息仅包含版本、动作和处理指引，不输出宿主原始错误、环境或凭据。

安装发现使用 `$CODEX_HOME/config.toml` 的结构化插件登记 ID、`codex plugin marketplace list --json` 的本地根索引、有界目录 JSON 和 `plugin list --marketplace <name> --json`。TOML 使用随运行文件打包的成熟解析器，只保留相关插件身份；目录条目删除后仍查询原登记，读面无法解析该登记就保持 unknown。覆盖全部相关入口，不把不可读目录当未安装，也不调用必需全量远端插件查询。注册前持久保存 pending 登记；注册请求未确认时先查询该登记状态，确认前不重复 add 或回退旧登记。测试从 pack 的实际 npx/connect 入口核隔离配置、两个 profile、并发和失 ACK，不读个人配置。

宿主插件已安装/启用、平台连接验证与聊天加载分别报告。外部安装器不接私有 app-server 生产刷新通道；当前使用官方新聊天/新 session 路径，选择 Local 和独立非 Git 目录即可。候选包、公共 registry 固定包和真实宿主新聊天工具/两个 Skill 的验收分开记录。

Claude Code 使用官方 `plugin list --json` 与 `plugin marketplace list --json` 读取登记，不调用会健康检查 MCP 的 `mcp list/get`。本地 marketplace 的 `readFromFolder/folderVersion` 表示实际读取目录，其folderVersion与安装记录的缓存版本可不同；按实际目录版本和完整性核对；版本目录及两份 MCP 定义均验证摘要。每个登记写前保存阶段，回程未知后只观察原身份。隔离 CLI 安装不等于桌面模型会话加载。

标准 MCP 初始化后的图片和嵌入资源表示由平台的 `standardContentTypes` 协商启用。缺少该字段的平台继续使用文字降级；显式宿主限制优先。表示选择不改变会话身份、素材权限或业务调用次数。

## 本机文件传输

无上传 ID 的已尝试请求先调用平台 `inspect_create`，提交原完整请求以核对同一幂等键、项目、Session 与文件身份。该入口只读，不生成新授权或签名。明确准入拒绝和未知回执分开；只读未找到不能单独证明请求从未执行。恢复、取消或同 key 重试均不得盲目再次 create；已找到的原会话仍按原期限和原分片/完成回执接续。

本机上传由平台目录的 `creation-local-file-upload/v1` 元数据选择，桥不按工具名称维护业务名单。模型提供用于当前作品的确切单文件路径和原请求键。用户已指定的文件，以及客户端在当前任务中专为该作品生成的文件，都可以直接提交。桥不通过口头确认或文件选择器校验授权；客户端根据当前任务确定文件来源和目标作品。目录和远程 URL 均不作为本机文件路径；控制请求只带文件名、大小、SHA与原上传身份，字节流使用原会话的短期分片授权直达对象存储。

文件哈希和分片读取持有同一个文件描述符，并核对路径/描述符身份与变更。每桥最多两项传输，单次读取64KiB；原文件/分片/授权期限共用剩余预算。私有恢复目录为凭据配置同目录下的 `local-upload-state`，目录0700/文件0600，不保存Token、签名地址或完整文件路径。恢复缺失分片时重新选择同一文件，平台已传分片为准；不确定的PUT不自动重复。平台会话仍拥有校验、采用、配额和清理权威。

桥关闭时中止并等待本地传输、控制请求和文件IO；不隐式取消平台上传。正常取消沿原上传身份提交。每次正常访问时有界回收超过上传到期24小时的本地记录，活跃本地锁受保护；对象和已被引用资产只由平台既有生命周期清理。崩溃残留锁在Linux只凭精确boot/进程birth确认已退后恢复，其它平台无法确认时明确拒绝，不按PID猜测或自动覆盖锁。

完成阶段若已处于 `uploaded_unverified`，或已finalized但最小派生尚未入队，显式resume沿原completeKey、完整parts和原upload/asset重接complete，不请求分片resume或再次PUT。可不再选择本地文件；若同时给出文件，仍核原文件身份/内容。原会话和文件期限不延长。只读status不修复队列，丢失恢复回执后先查原状态；已确认派生存在时不再complete。返回的阶段与本桥是否仍在传输分别说明，崩溃记录不冒活跃IO。

已发PUT但缺确认的分片保持原pending身份；provider当前分片列表缺它不证明未开始，恢复不会再次PUT该分片。只有原分片后来可读的完成回执，或传输模块自身记录的真实not-dispatched，才继续缺失分片。任意错误文字不构成not-dispatched；必要时只沿原会话观察或明确取消。
