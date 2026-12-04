# 模型分工 / Model routing

给五类工作各指定一个模型，并看用量和余额：规划与文案、写代码、出图、看图审错、决策与执行。模型列表不是写死的——它读你在 DSH 里已经配好的提供方。

Assign a model to each of five kinds of work, and watch usage and balance. The model list is not hard-coded: it is read from the providers you already configured in DSH.

## 安装 / Install

`
dsh plugin add dsh-model-routing
`

装不上的话，用仓库地址或压缩包：

`
dsh plugin add https://github.com/downer-dr/dsh-model-routing.git

# 或者（不依赖 git）
https://codeload.github.com/downer-dr/dsh-model-routing/tar.gz/refs/heads/master
`

本地开发直接指向目录：DSH → 插件 → 添加插件。

**装完重启会话（或刷新页面），侧栏就有「模型分工」。**

Install with dsh plugin add dsh-model-routing, or use the git URL / tarball above.
Restart the session (or refresh) afterwards; **Model routing** then appears in the sidebar.

## 它解决什么 / What it solves

一个会话里的事不是一类：写方案要长上下文、出图要能画、审图要能看图、改文件必须谨慎。这些活的最佳模型不是同一个。
插件把分工变成一份可以随时改的配置，并把用量集中到一页上。

Work in one session is not one kind: planning needs a long context, image work needs a drawing model, review needs vision, and edits must be careful. The best model differs per job. This plugin turns that division into one editable config page, with usage in the same place.

## 按工作区分工 / Per-workspace routing

同一个默认配置，不同工作区可以有各自的覆盖：

- 页面顶部选「默认」→ 读写全局那套
- 选「当前工作区」或手填路径 → 只读写这个工作区的覆盖，缺的落到默认
- 有覆盖时会显示「覆盖 N 项」，可一键清除

配置存在 ~/.dsh/model-routing.json 的 workspaces 字段里，键是工作区路径（比较时忽略大小写和结尾分隔符）。

模型列表从三个地方读：providers、llowedModels、以及 gent-default-model——
只要机器上配过默认模型，下拉框就不会是空的。

## 它不只是记着 / It acts, not just records

配好之后，这份分工会被真正用起来，有两条路：

1. **系统提示**：每次装配提示时实时读当前配置，把「哪类任务用哪个模型」写成一小段提示注入进去
   （30 行以内）。改配置立即生效，不用重启；不想注入就设 `injectPrompt: false`。
2. **工具 routing_for**：agent 遇到要分出去做的活（写代码、出图、审图）时先查一下
   `routing_for {task: "code"}`，拿到 provider/model 再带去 `subagent`，而不是凭猜。

```
routing_for {task: "list"}    → 五类各是什么，一行 JSON
routing_for {task: "code"}    → {"ok":1,"task":"code","provider":"...","model":"..."}
routing_for {task: "nope"}    → {"ok":0,"error":"unknown_task"}
```

它仍然**不会**替 DSH 内核切换当前会话的模型——那需要改内核行为，插件做不到。
能做到的是：让 agent 知道该派谁，并且有一条可查、可验证的路径。

## 用法 / Usage

1. 安装本插件并在插件管理里启用；
2. 打开左侧栏的「模型分工」（设置里也有同一页）；
3. 每一行选一个模型，点「保存」。

1. Install and enable the plugin.
2. Open **Model routing** in the sidebar (the same page is under Settings).
3. Pick a model on each row and press **Save**.

## 模型从哪来 / Where the list comes from

下拉里的选项来自你的 profile 配置（`~/.dsh/profiles/<name>/cordis.patch.yml` 里 `llm-pi-ai` 的 `providers`）：提供方 id + 模型 id。
所以**先在 DSH 设置里把提供方配好**，这里才有东西可选；没配就用手动添加。

The dropdown is built from your profile config (`llm-pi-ai` → `providers` in `~/.dsh/profiles/<name>/cordis.patch.yml`): provider id plus model ids.
So configure providers in DSH Settings first; otherwise use the manual input.

## 存在哪 / Where it is stored

```
~/.dsh/model-routing.json      分工配置（routing + balances）
~/.dsh/model-routing-usage.json  调用日志（可选，用于中转用量表）
```

本机（deepseek）那块的用量读 `~/.dsh/storages/cost-meter/ledger.json`，装了 dsh-cost-meter 才有数。

## 局限 / Limitations

- **它不调用模型**。这份配置是一份"该用谁"的约定，真正调用由 agent 或你自己的脚本完成。
- 余额只能手填：中转站一般没有公开的余额接口。
- 用量表里的"中转"一列来自 `model-routing-usage.json`，需要外部脚本往里记；不记就是空的。
- 模型列表读取依赖 profile 配置文件的结构，DSH 大版本改动时可能失效。

- **It does not call models.** The config is an agreement about who should do what; the actual calls come from the agent or your own scripts.
- Balance is manual: relays rarely expose a public balance API.
- The relay usage column reads `model-routing-usage.json`, which needs an external script to record calls.
- Catalog parsing depends on the profile config layout and may need updating when DSH changes it.

## 许可 / License

MIT.
