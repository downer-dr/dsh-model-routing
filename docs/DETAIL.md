# 模型分工 Model routing

## 它做什么

给五类工作各指定一个模型：

| 分类 | 适合的活 |
|---|---|
| 规划与文案 | 长文论证、写说明稿、审改文字 |
| 写代码 | 写脚本、改配置、生成图表的代码（只出内容，不改文件） |
| 出图 | 生成或改写图片、封面、插图（不写代码） |
| 看图审错 | 检查图纸、界面、版面，指出问题 |
| 决策与执行 | 唯一能改文件、跑脚本、做最终验证的那一类 |

同一页还显示：中转方的调用次数与 token、本机（deepseek）最近 7 天的用量、以及一个手填的余额栏。

## 模型列表是动态的

下拉框的选项来自你在 DSH 里**已经配置好的提供方**，不是插件写死的名单：

```
~/.dsh/profiles/<profile>/cordis.patch.yml
  └─ llm-pi-ai
       └─ providers
            └─ <providerId>:  displayName / models[].id
```

所以换中转、加模型，只要在 DSH 设置里改一次，这里立刻能看到。
一个提供方都没配时，五行会变灰，并提示去设置里添加；也可以用手动输入 `provider/model` 临时添加。

## 存储位置

```
~/.dsh/model-routing.json        分工配置（routing + balances）
~/.dsh/model-routing-usage.json  调用日志（可选；不记则"中转用量"为空）
```

本机用量读 `~/.dsh/storages/cost-meter/ledger.json`（需要 dsh-cost-meter 插件）。

## 两个入口

- 左侧栏「模型分工」
- 设置 → 模型分工

两处是同一个面板。

## 局限

- **插件不调用模型。** 它只是一份"该用谁"的约定；真正发起调用的是 agent 或你自己的脚本。
- **余额只能手填**：中转站普遍没有公开的余额查询接口。
- **中转用量依赖外部记录**：没有脚本往 `model-routing-usage.json` 写，这一列就是空的。
- **模型列表靠解析 profile 配置**：DSH 大版本改动配置结构时，这里可能需要跟着改。

## 卸载

```bash
dsh plugin --profile <name> remove dsh-model-routing
```

配置文件保留，删掉 `~/.dsh/model-routing.json` 即彻底清空。
