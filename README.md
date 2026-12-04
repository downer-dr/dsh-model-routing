# 模型分工 / Model routing

给五类工作各指定一个模型，并看用量和余额：规划与文案、写代码、出图、看图审错、决策与执行。模型列表不是写死的——它读你在 DSH 里已经配好的提供方。

Assign a model to each of five kinds of work, and watch usage and balance. The model list is not hard-coded: it is read from the providers you already configured in DSH.

## 它解决什么 / What it solves

一个会话里的事不是一类：写方案要长上下文、出图要能画、审图要能看图、改文件必须谨慎。这些活的最佳模型不是同一个。
插件把"分工"变成一份可以随时改的配置，并把用量集中到一页上。

Work in one session is not one kind: planning needs a long context, image work needs a drawing model, review needs vision, and edits must be careful. The best model differs per job. This plugin turns that division into one editable config page, with usage in the same place.

## 安装 / Install

**方式一：npm（推荐，发布后可用）**

```
dsh plugin add dsh-model-routing
```

**方式二：从仓库装**

```
dsh plugin add https://github.com/downer-dr/dsh-model-routing.git
```

或者用固定版本的压缩包（不依赖 git）：

```
https://codeload.github.com/downer-dr/dsh-model-routing/tar.gz/refs/heads/master
```

**方式三：本地目录**

DSH → 插件 → 添加插件，选这个目录即可；开发时用这个最快。

---

**English**: install with dsh plugin add dsh-model-routing (npm) or
dsh plugin add https://github.com/downer-dr/dsh-model-routing.git, or point Plugins → Add plugin
at a local checkout.


**注意**：装完要重启对应会话（或刷新页面）才能在侧栏看到「模型分工」。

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
