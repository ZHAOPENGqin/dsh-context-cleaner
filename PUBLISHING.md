# 发布到 DSH 插件市场

仓库：<https://github.com/ZHAOPENGqin/dsh-context-cleaner>

npm 包名：`dsh-context-cleaner`

## 1. 推送到 GitHub

如果本地还不是 Git 仓库：

```powershell
cd D:\Tools\D\deepseek\local\dsh-context-cleaner
git init
git add .
git commit -m "feat: add dsh-context-cleaner bundle"
git branch -M main
git remote add origin https://github.com/ZHAOPENGqin/dsh-context-cleaner.git
git push -u origin main
```

推送后，在仓库页面 About 中添加 topics：

```text
dsh-plugin
deepseek-harness
dsh
```

## 2. 发布到 npm

```powershell
npm login
npm pack --dry-run
npm publish --access public
```

发布后验证：

```powershell
npm view dsh-context-cleaner version
npm view dsh-context-cleaner dsh.bundle
```

## 3. 提交到 Open Plugin Market

打开收录申请：

<https://github.com/polang233/dsh-plugin-index/issues/new?template=plugin-add.yml>

建议填写：

- 标题：`[plugin-add] dsh-context-cleaner`
- 插件地址：`dsh-context-cleaner`（或仓库地址）
- 简短说明：

```text
按轮次清理单个 DSH 会话的模型上下文：支持简单/完全模式、正倒序、注入上下文/压缩摘要分组，以及从任意已完成轮次分叉出一个新会话。主聊天记录保持不变，只影响后续模型请求。
```

- 插件实际效果：上传 1～3 张插件面板截图，并说明已测试 DSH `0.2.2-rc.5`。
- 补充信息：

```text
源码：https://github.com/ZHAOPENGqin/dsh-context-cleaner
许可证：MIT
npm：dsh-context-cleaner@0.1.0
```

## 4. 提交到 awesome-dsh-plugin（dsh-market 使用该目录）

在 <https://github.com/awesome-dsh-plugin/awesome-dsh-plugin> 创建 PR，新增文件：

```text
data/plugins/ZHAOPENGqin__dsh-context-cleaner.yml
```

内容：

```yaml
url: https://github.com/ZHAOPENGqin/dsh-context-cleaner
name: ZHAOPENGqin/dsh-context-cleaner
category: ui
description:
  en: 'Clean selected messages from a single DSH session context by turn, and fork a clean session from a completed turn.'
  zh: '按轮次清理单个 DSH 会话的模型上下文，并从任意一轮分叉出一个干净的新会话。'
```

提交前以该仓库当前的 `contributing.md` 为准。

## 5. 在 DSH 中验证

1. 打开 **Plugins → Experimental plugins**，启用 **Custom plugin indexes**。
2. 进入 **Discover → Add index source**，添加：

```text
https://dshopen.org/index.json
```

3. 搜索 `Context cleaner` 或 `会话管理`，确认可以安装。
4. 在一个新会话中测试面板功能。

也可以跳过市场，直接在 **Plugins → Add plugin** 输入 `dsh-context-cleaner` 验证 npm 安装。
