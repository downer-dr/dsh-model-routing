# 更新记录

## 1.0.0

首个版本。

- 四类工作各指定一个模型：规划与文案、代码与出图、看图审错、决策与执行
- 模型候选从 profile 的 `cordis.patch.yml` 读取：`llm-pi-ai` 的 `providers`，以及 `allowedModels` 里的内置提供方
- 一个提供方都没配时，四行变灰并提示；可手动输入 `provider/model` 临时添加
- 显示中转用量（读 `~/.dsh/model-routing-usage.json`）、本机最近 7 天用量（读 cost-meter 的账本）、以及手填余额
- 界面上有未保存修改提示；保存后回读确认，不一致会明确报错
- 中英双语，按界面语言切换
- 侧栏与设置两处入口
