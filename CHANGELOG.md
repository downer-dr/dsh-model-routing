# 更新记录

## 1.4.4

- 外观：下拉框圆角加大（10px）、去掉浏览器自带的白色 focus 描边，深色主题下不再有一圈白边。


## 1.4.3

- 修：1.4.2 漏了 optionStyle 的定义，页面会白屏。补上辅助函数（按主题取可读配色）。


## 1.4.2

- 修：深色主题下下拉框里的选项看不见（原生选项底色浅、文字继承白色）。
  现在每次渲染按当前主题算一套可读配色，浅色/深色都清楚；主题跟着系统走。


## 1.4.1

- 修：仍然缺模型（如 deepseek-v4-pro）。新增第五个来源——运行时 llm 服务：
  ctx.llm.listProviders() + ctx.llm.listModels(provider)，由 adapter 自己报的可发现模型列表。
  缓存随每次 /catalog、/state 请求刷新；单个 provider 报错只跳过它。
  tried 里每个 provider 一行，便于诊断。
- 说明：这个版本的 llm 服务没有 models-updated 事件（只有 llm/stream），所以没有做事件订阅。


## 1.4.0

- 修：有些模型读不到（例如 deepseek-v4-pro）。除了 providers / allowedModels / agent-default-model，
  现在还会从计费账本 cost-meter 的 byProviderModel 里补齐机器上真实用过的模型。
- 新增：工作区下拉。Host 读 workspace.json 里的工作区列表，客户端直接列出可选；
  取不到就退回手填，不会白屏。


## 1.3.0

- 修：读不到 DSH 已配模型。现在同时读 providers / allowedModels / agent-default-model 三个来源，
  只有默认模型的机器上下拉框也不会是空的。
- 修：保存后切走再进来那一行变空。已保存的值不再依赖目录，永远显示并保持选中。
- 新增：按工作区分工。顶部可选「默认 / 当前工作区 / 自定义路径」，
  工作区可以有自己的一套覆盖，也能一键清除。
- 新增：routing_for 工具支持 workspace 参数，返回里带 scope。
- 文案：「已不存在」改成「不在当前列表」。


## 1.2.1

- 重发：1.2.0 的元数据写进去了但 tarball 没上传成功（registry 上 404），换版本号重新发布。内容与 1.2.0 相同。


## 1.2.0

- 新增：分工表会写进系统提示（每次装配实时读取，改配置立即生效，可在 config 里用 injectPrompt: false 关掉）。
- 新增：工具 routing_for(task)，任务分 planning / code / image / review / execute / list，
  返回一行 JSON 告诉你该用哪个 provider/model；agent 拿它去开 subagent，而不是凭猜。
- 修：上一版模型列表读不出来的问题（缩进写死 → 改为按 providers 实际缩进解析）。


## 1.1.1

- 修：模型列表在某些 profile 里读不出来（原来写死了 YAML 缩进，只认 llm-pi-ai 下第 6 个空格那一层）。
  现在按 providers: 的实际缩进解析，并且同时支持 map 写法（id:）和 list 写法（- id: x）。
- 新增：目录接口会带回 tried 字段（读了哪些文件、为什么没结果），读不到时能看出卡在哪。

## 1.1.0

- 「代码与出图」拆成两类：**写代码**、**出图**
  - 写脚本要的是精确，出图要的是画面感，合在一类两头都不对
  - 旧配置里的 `code_image` 会自动补进 `code` 与 `image`，升级不掉值
- 界面、locale 与文档同步为五类


## 1.0.0

首个版本。

- 四类工作各指定一个模型：规划与文案、代码与出图、看图审错、决策与执行
- 模型候选从 profile 的 `cordis.patch.yml` 读取：`llm-pi-ai` 的 `providers`，以及 `allowedModels` 里的内置提供方
- 一个提供方都没配时，四行变灰并提示；可手动输入 `provider/model` 临时添加
- 显示中转用量（读 `~/.dsh/model-routing-usage.json`）、本机最近 7 天用量（读 cost-meter 的账本）、以及手填余额
- 界面上有未保存修改提示；保存后回读确认，不一致会明确报错
- 中英双语，按界面语言切换
- 侧栏与设置两处入口