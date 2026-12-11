# 从第 N 轮分叉新会话 · 设计

- 日期：2026-12-11
- 状态：已与用户确认（语义、形态、文案方向）
- 范围：`dsh-context-cleaner` 的对话框面板与 Host 路由

## 意图

面板里每一轮都挂着「保留到此轮，开新会话」。用户读不出方向：是前面的不要了，还是后面的不要了？点击后还有一层确认框和一层"同步失败/重试"框，看起来像功能坏了。

要保留的语义没有争议：以第 N 轮的 `turn/end` 为含切点，把第 1–N 轮复制成新会话；第 N+1 轮及以后只留在原会话；原会话完全不动。

问题只在表现形式。设计目标是把「分叉」做成**看得见的操作**：用户先看到哪几轮进新会话、哪几轮留在原会话，再做确认。

## 语义（不变）

- 切点：第 N 轮的 `turn/end` 事件 seq，包含在复制范围内。
- 新会话内容：第 1–N 轮的全部模型可见事件。
- 新会话不含：第 N+1 轮及以后的全部事件。
- 原会话：事件日志不追加、不修改、不归档。
- 已移除内容：插件写入的空 `developer/message` 替换事件（`surfaceOp: replace`）属于事件前缀的一部分，随 fork 一起复制，因此在新会话里继续保持移除。

## 目标

1. 一眼看出方向：切点在哪，切点前后各自去哪。
2. 一次点击完成创建，不叠加确认弹窗。
3. 分叉结果有身份：标题递增、直接打开新会话。
4. 修掉现存缺陷：多余的 sync、同名子会话、`(A)` 残留文案。

## 非目标

- 「丢弃前缀、从这一轮继续」——DSH 的 fork 只支持前缀；那是移除功能的使用场景。
- 会话树 / 分支导航 UI。
- 改动「移除上下文」的交互与语义。
- 修改 DSH 本体或公共契约。

## 反目标

- 继续使用「保留到…」式动词，或任何暗示会裁剪原会话的措辞。
- 每轮常驻一个长文本按钮。
- 为了修 fork 而在 Host 路由里新增动作。

## 约束

- 只使用现有扩展点：`conversation.composer.dock` 插槽、`/api/context-cleaner` 路由。
- 客户端可用的分叉 API 是 `ctx.sessions.fork({ sessionId, atSeq, increaseTitle })`：返回 `childId`，失败抛 `SessionForkError`，可从 `rpcError.code` 判断原因。它同时把子会话写入客户端列表，并按 `increaseTitle` 递增标题。
- `atSeq` 必须是已存在的、含切点的事件 seq；Host 会以 `session/fork-unavailable` 拒绝失效切点，以 `session/migration-required` 拒绝待迁移的原会话。
- 轮次数据来自插件自己的 projection：`turn.turnEndSeq` 即该轮 `turn/end` 的 seq；会话忙时（`view.busy`）不能分叉。

## 方案与取舍

| 方案 | 做法 | 取舍 |
| --- | --- | --- |
| A | 保留每轮按钮，只改文案，确认框写清前后 | 改动最小，但每轮长按钮的噪音还在，仍旧没有"切点"的位置感 |
| B | 每轮前面一个单选，底部一个「从第 N 轮分叉」 | 方向清楚，但多一步点击，且清理面板里混入第二种选择模式 |
| C | 把分叉拆到会话头部，清理面板只做移除 | 最干净，但与 DSH 侧栏原生的「分叉会话」重复，还要新开一个入口 |

**选定：B 的形态 + 预览态。** 入口仍是轮次上的小图标（点击即等价于"把这一轮选为切点"），但点击后不弹确认框：整个列表就地变成切分预览，预览即确认。既保留了 B「一次只选一轮、只有一个动作」的清晰，又省掉一次点击和一层弹窗。

## 交互规格

### 1. 入口

- 每个已完成轮次（`turnEndSeq !== null`）标题右侧一个分支图标按钮，内联 SVG，尺寸 14×14。
- `aria-label` / `title`：`从第 {turn} 轮分叉出新会话`。
- 悬停：图标高亮，并在该轮下方显示一条虚线切分线。
- 禁用条件：`view.busy === true`、正在创建、当前已有预览态。
- panel 没有可管理轮次时不渲染入口。

### 2. 预览态

点击图标后，面板进入预览态（`branchTurn`）：

- 列表上方一行：`分叉预览 · 在第 {N} 轮之后切开`
- 第 1..N 轮的轮次区块：左侧 2px 强调色竖线 + 行内小标签 `进入新会话`
- 第 N 轮与第 N+1 轮之间：一条虚线，居中文字 `在这里切开`
- 第 N+1..M 轮：整体 `opacity: .45` + 小标签 `留在原会话`，仍可读、不可操作
- 勾选框与移除动作在预览态下失效（列表只读）
- 底部原来的「已选 N 项」与「移除选中内容」隐藏，替换为：

  ```text
  新会话：第 1–{N} 轮 · {messages} 条消息 · 约 {tokens} tokens
  原会话：保持 {M} 轮不变 · 约 {tokens} tokens
  已移除的内容在新会话里继续保持移除。
  ```

  动作：`取消`（退出预览态）、`创建分叉会话`（主按钮）

- Esc 与点击遮罩在预览态下先退出预览态，再次触发才关闭面板。

数据来源：`core` 里已有的 unit `tokens` 累加；第 1–N 轮 = `turn.turn <= N`。消息条数按 unit 计数，若实现成本明显偏高可只显示轮数与 tokens。

### 3. 边界文案

- `N === M`（切在最后一轮）：`新会话包含全部 {M} 轮（与当前对话相同），原会话保持不变。`
- `N === 1`：`新会话只有第 1 轮。`

### 4. 创建与结果

- 调用 `ctx.sessions.fork({ sessionId, atSeq: turn.turnEndSeq, increaseTitle: true })`。
- 成功后 `ctx.uiWorkspace.openSession(childId)` 并关闭面板。
- 失败按错误码映射：
  - `session/fork-unavailable` → `这一轮已经不在会话里了，请刷新后再试。`
  - `session/migration-required` → `原会话需要先打开并完成格式迁移，才能分叉。`
  - 其它 → `创建分叉会话失败，请重试。`
- 不设二次确认弹窗，不设「重试同步 / 仍然打开」分支。
- 若客户端没有可用的通知扩展点，则不显示"已分叉"提示；新会话标题带 `(1)` 已提供身份。

## 修掉的缺陷

1. 删除 `sync` 路由动作与客户端调用。fork 复制的是原始事件前缀，`surfaceOp: replace` 随事件复制，移除状态已经继承；该步骤空转，一旦失败却会误报「新会话已创建，但已移除内容未能全部同步」。
2. 改用 `ctx.sessions.fork` 而非裸 `ctx.remote.session.fork`：子会话立即进入客户端列表，标题按 `(1)` 递增，失败可用结构化错误码。
3. 删除确认文案里的 `(A)` 残留，以及全部 sync 相关文案。
4. 错误码翻译成可执行的文案，而不是统一的「操作失败」。

## 文案表

| key | zh | en |
| --- | --- | --- |
| `branch.entry` | 从第 {turn} 轮分叉出新会话 | Branch a new session from turn {turn} |
| `branch.previewTitle` | 分叉预览 · 在第 {turn} 轮之后切开 | Branch preview · cut after turn {turn} |
| `branch.into` | 进入新会话 | Goes to the new session |
| `branch.cutHere` | 在这里切开 | Cut here |
| `branch.stays` | 留在原会话 | Stays in this session |
| `branch.summaryNew` | 新会话：第 1–{turn} 轮 · {messages} 条消息 · 约 {tokens} tokens | New session: turns 1–{turn} · {messages} messages · ~{tokens} tokens |
| `branch.summaryOld` | 原会话：保持 {turns} 轮不变 · 约 {tokens} tokens | This session: unchanged, {turns} turns · ~{tokens} tokens |
| `branch.removedNote` | 已移除的内容在新会话里继续保持移除。 | Content you removed stays removed in the new session. |
| `branch.lastTurn` | 新会话包含全部 {turns} 轮（与当前对话相同），原会话保持不变。 | The new session keeps all {turns} turns (identical to this conversation); this session is unchanged. |
| `branch.onlyFirst` | 新会话只有第 1 轮。 | The new session keeps only turn 1. |
| `branch.create` | 创建分叉会话 | Create branch |
| `branch.creating` | 正在创建新会话… | Creating the new session… |
| `branch.error.unavailable` | 这一轮已经不在会话里了，请刷新后再试。 | That turn is no longer in the session. Refresh and try again. |
| `branch.error.migration` | 原会话需要先打开并完成格式迁移，才能分叉。 | Open the original session and finish its format migration before branching. |
| `branch.error.failed` | 创建分叉会话失败，请重试。 | Could not create the branch. Try again. |

## 代码落点

- `client.js`：STRINGS（删除 `modal.fork`、`modal.forkConfirm`、`modal.forking`、`modal.forkFailed`、`modal.syncFailed`、`modal.retrySync`、`modal.openAnyway`、`modal.syncNotDurable` 与 sync 错误码；新增 `branch.*`）、CSS（切分线、置灰、标签、预览头部）、`renderTurn`、预览态状态机、`doFork`。
- `context-route.js`：删除 `sync` 动作及其专用错误码（`not-a-fork`、`child-busy`、`invalid-sync`、`subagent-unsupported`、`parent-not-found`、`child-not-found`），保留 `list` / `apply`。
- `locale/zh.json`、`locale/en.json`：`meta.description` 改为"从某一轮分叉出新会话"的措辞。
- `README.md`、`docs/DETAIL.zh.md`、`docs/DETAIL.md`：功能描述改为「从某一轮分叉新会话（新会话保留第 1–N 轮）」。
- `test/`：新增预览态渲染测试与错误映射测试；删除 `sync` 路由测试；`manifest` / 契约测试同步更新。

## 留给实现者的决定

- 图标造型：两段分叉线，与 DSH 侧栏「分叉会话」的视觉气质一致即可。
- 切点在可视区外时是否自动滚动到切线（建议滚动）。
- 摘要里是否保留"消息条数"（成本高可省略）。