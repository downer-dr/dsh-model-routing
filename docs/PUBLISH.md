# 发布清单（dsh-model-routing）

> 查证时间 2026-12-03。规则来自 awesome-dsh-plugin 的贡献指南与 dshmarket 的 README。
> 市场规则会变，动手前以仓库里的 `contributing.md` 为准。

## 结论：上架 = 一个仓库 + 一个 PR

```
插件列表的数据源   awesome-dsh-plugin 仓库的 data/plugins/*.yml
dshmarket（市场应用）  只是读这份列表，明确不直接收条目
所以「上架」= 公开 GitHub 仓库 + 往 awesome-dsh-plugin 提一个 YAML PR
合并后站点与市场一般 1 天内自动收录
```

## 硬门槛（CI 会查，逐条对）

| 项 | 现状 |
|---|---|
| 公开 GitHub 仓库 | ⬜ 待建（`suner/dsh-model-routing`） |
| 仓库创建满 1 天 | ⬜ 建完要等到第二天 |
| 提交数 ≥ 10 | ⬜ 待补（现在还没初始化仓库） |
| `package.json` 声明 `dsh.bundle` | ✅ 已声明 |
| `cordis.patch.yml` 在默认分支 | ✅ 有 |
| 打 `dsh-plugin` topic | ⬜ 建仓库后点一下 |
| 中英双语展示元数据 | ✅ `locale/en.json` + `locale/zh.json` |
| MIT LICENSE / README / 图标 / 详情页 | ✅ 四项齐全 |
| 真实可用代码（占位仓库不收） | ✅ host + client 都能跑 |

## 步骤

### ① 建仓库并推送

```bash
cd "D:\deep seek work\chajia\plugins\dsh-model-routing"
git init
git add .
git commit -m "feat: model routing panel for DSH"
# 再补到 10 个提交（CI 查提交数）：可以按功能拆分提交，
# 例如 locale、docs、icon、client i18n、catalog 解析 各一个
git remote add origin https://github.com/suner/dsh-model-routing.git
git push -u origin main
```

**注意**：这台机器现在直连 GitHub 可能不通（之前的系统代理已关）。推之前先试 `git ls-remote`，不通就开代理或换 https + token。

### ② 打 topic

GitHub 仓库页 → 右上 About 的齿轮 → Topics 填 `dsh-plugin` → 保存。

### ③ （推荐）发 npm

市场装包优先走 npm tarball，且会校验 `repository` 与仓库一致（防冒名）。

```bash
# 本机 .npmrc 指向镜像时，必须显式指定官方源
pnpm publish --access public --no-git-checks --registry=https://registry.npmjs.org
```

包名 `dsh-model-routing` 先在 https://registry.npmjs.org/dsh-model-routing 确认没被占。

### ④ 提 PR 到 awesome-dsh-plugin

新增一个文件 `data/plugins/suner__dsh-model-routing.yml`，内容见本目录 `market-entry.yml`。
一个 PR 只加一个文件。

### ⑤ 等收录

合并后 `https://awesome-dsh-plugin.com/plugins.json` 重建，市场打开时实时拉取，一般 1 天内能看到。

## 发布前最后一道自检

- [ ] 目录里没有真名、学号、手机号（`.gitignore` 已挡，但仓库是新的，再搜一次）
- [ ] 没有密钥（本插件不含 key，配置只存在用户本机 `~/.dsh/model-routing.json`）
- [ ] README 里「局限」那几条写的是真实行为
- [ ] 版本号 1.0.0，与 market-entry 里一致
