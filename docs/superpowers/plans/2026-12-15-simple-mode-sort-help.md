# 会话管理升级：简单模式、倒序、其他上下文说明 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`-[ ]`) syntax for tracking.

**Goal:** 给会话管理面板加上简单 / 完全两种模式、正倒序切换，以及"其他上下文"的悬停说明。

**Architecture:** 勾选状态仍是 unit id 集合，`apply` 路由契约只多一个 `mode` 字段并在 `simple` 时校验整组；分组、排序、偏好读写、说明条目都是 `client.core.js` 里的纯函数，`client.js` 只负责渲染与状态。

**Tech Stack:** 原生 React（DSH Client 模块表）、`node:test`、`localStorage`。

**Spec:** `docs/superpowers/specs/2026-12-15-simple-mode-sort-help-design.md`

## Global Constraints

- 测试命令：在工作目录执行 `node --test test/`，全部通过才算完成。
- 新文本 UTF-8、LF；只改与任务相关的文件，不全库格式化。
- 新增可见文案同时提供 `zh` 与 `en`，key 集合必须一致（`client-contract` 测试会比对）。
- 样式只用 `--dsw-alias-*` 主题 token；不 `require` 任何 `@deepseek-ai/dsh-client-*` 包。
- 默认模式 `simple`、默认排序 `asc`；存储键 `dsh-context-cleaner.mode`、`dsh-context-cleaner.order`。
- 提交标题格式 `<type>: AI <subject>`，`git add` 与 `git commit` 分开执行。

## Review Focus

1. `localStorage` 不可用或抛错 → 回退默认值且不崩溃（Task 2 测试）。
2. 一轮只有提问、没有回复 → 简单模式仍是一组且可勾选（Task 2 测试）。
3. 分叉预览中切换排序 → 切分线仍在两组之间（Task 3 测试）。
4. `apply` 请求缺 `mode` 或 `mode` 非法 → 缺省按 `full`，非法返回 400 `invalid-body`（Task 1 测试）。
5. "其他上下文"只有未知 kind / 一行都没有 → 前者显示"其他上下文"条目，后者不渲染感叹号（Task 4 测试）。

---

### Task 1: 路由校验简单模式的整组选择

**Files:**
- Modify: `context-core.js`（文件末尾）
- Modify: `context-route.js`（`apply`）
- Test: `test/context-core.test.mjs`、`test/context-route.test.mjs`

**Interfaces:**
- Produces: `findPartialTurns(view, unitIds): number[]` — 返回"部分选中"的轮次号（该轮 grouped units 中有的 id 在 `unitIds` 里、有的不在）；整组未选或整组选中都不返回。
- Produces: `apply` 请求体可选字段 `mode: 'simple' | 'full'`，缺省 `full`。

- [ ] **Step 1: 写失败的 core 测试**

```js
test('findPartialTurns reports turns selected by half', () => {
  let state = createInitialState()
  state = applyEvent(state, ev(0, 'turn/start', { turn: 1 }))
  state = applyEvent(state, surface(1, 'user/message', userMessage('u1', 'hello')))
  state = applyEvent(state, assistantEvent(2, 1, 1, 'a1', [{ type: 'text', text: 'reply' }]))
  const view = buildView(state)
  assert.deepEqual(findPartialTurns(view, [1]), [1])
  assert.deepEqual(findPartialTurns(view, [1, 2]), [])
  assert.deepEqual(findPartialTurns(view, [2, 999]), [1])
})
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test test/context-core.test.mjs`
Expected: FAIL，`findPartialTurns` 未定义。

- [ ] **Step 3: 实现 `findPartialTurns`**

在 `context-core.js` 导出：遍历 `view.turns`，对每轮统计 `turn.units` 中 id 在集合里的数量，`count > 0 && count < units.length` 时收集 `turn.turn`。

- [ ] **Step 4: 运行确认通过**

Run: `node --test test/context-core.test.mjs`，Expected: PASS。

- [ ] **Step 5: 写失败的路由测试**

在 `test/context-route.test.mjs` 用 `applyState()` 与 `appendableAgent()` 追加：

```js
test('apply in simple mode rejects a half-selected turn and accepts a whole one', async () => {
  const state = applyState()
  const half = appendableAgent(state)
  const rejected = await post(handlerFor({ state, agent: half.agent }), {
    action: 'apply', sessionId: 's1', asOfSeq: 3, unitIds: [2], mode: 'simple',
  })
  assert.equal(rejected.response.status, 400)
  assert.equal(rejected.json.code, 'invalid-selection')
  assert.equal(half.appended.length, 0)

  const whole = appendableAgent(state)
  const accepted = await post(handlerFor({ state, agent: whole.agent }), {
    action: 'apply', sessionId: 's1', asOfSeq: 3, unitIds: [2, 3], mode: 'simple',
  })
  assert.equal(accepted.json.ok, true)
  assert.equal(whole.appended.length, 1)
})

test('apply without mode behaves as full and rejects an unknown mode', async () => {
  const state = applyState()
  const full = appendableAgent(state)
  const legacy = await post(handlerFor({ state, agent: full.agent }), {
    action: 'apply', sessionId: 's1', asOfSeq: 3, unitIds: [2],
  })
  assert.equal(legacy.json.ok, true)

  const bad = await post(handlerFor({ state, agent: appendableAgent(state).agent }), {
    action: 'apply', sessionId: 's1', asOfSeq: 3, unitIds: [2], mode: 'turbo',
  })
  assert.equal(bad.response.status, 400)
  assert.equal(bad.json.code, 'invalid-body')
})
```

- [ ] **Step 6: 运行确认失败**

Run: `node --test test/context-route.test.mjs`，Expected: 第一个新测试 PASS（`mode` 被忽略），第二个的 `invalid-body` 断言 FAIL。

- [ ] **Step 7: 在 `apply` 中读取并校验 `mode`**

在读取 `unitIds` 之后、取 agent 之前：`const mode = body.mode ?? 'full'`；`mode` 不是 `'simple'` 或 `'full'` 时抛 `HttpError(400, 'invalid-body', 'mode must be simple or full')`。在 `planRemovals` 之前：`mode === 'simple'` 且 `findPartialTurns(buildView(state), unitIds).length > 0` 时抛 `HttpError(400, 'invalid-selection', 'simple mode removes whole turns')`。

- [ ] **Step 8: 运行确认通过并提交**

Run: `node --test test/`，Expected: 全部 PASS。

```bash
git add context-core.js context-route.js test/context-core.test.mjs test/context-route.test.mjs
git commit -m "feat: AI validate whole-turn selection in simple mode"
```

---

### Task 2: 客户端纯函数——偏好、排序、分组、切分线、说明条目

**Files:**
- Modify: `client.core.js`
- Test: `test/client-core.test.mjs`

**Interfaces:**
- Produces:
  - `DEFAULT_MODE = 'simple'`、`DEFAULT_ORDER = 'asc'`、`MODE_KEY = 'dsh-context-cleaner.mode'`、`ORDER_KEY = 'dsh-context-cleaner.order'`
  - `readPreference(storage, key, allowed, fallback): string` — `storage` 缺失、`getItem` 抛错或值不在 `allowed` 中都返回 `fallback`
  - `writePreference(storage, key, value): void` — 抛错时静默
  - `sortTurns(turns, order): Turn[]` — `asc` 返回原数组，`desc` 返回倒序副本
  - `cutIndex(displayedTurns, cutTurn): number` — 返回显示顺序中最后一个 `turn.turn <= cutTurn` 的下标；没有则 `-1`
  - `groupTurnUnits(turn): { ids:number[], tokens:number, text:string, replyText:string, stepCount:number, toolCount:number, toolTokens:number, selectable:boolean }` — `text` 为 user unit 的 `text`（无则 `''`），其余来自 assistant unit（无则 0 / `''`），`selectable` 为所有 unit 都 selectable
  - `toggleGroup(selected, ids): Set` — ids 全在集合中则全部删除，否则全部加入；不修改入参
  - `helpEntriesFor(sessionUnits): string[]` — 按首次出现顺序去重的条目 key：`memory` / `runtime` / `skills` / `time` / `compaction` / `context`

- [ ] **Step 1: 写失败测试**

```js
test('preferences fall back when storage is missing, throws, or holds an unknown value', () => {
  const throwing = { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') } }
  assert.equal(readPreference(undefined, MODE_KEY, ['simple', 'full'], DEFAULT_MODE), 'simple')
  assert.equal(readPreference(throwing, MODE_KEY, ['simple', 'full'], DEFAULT_MODE), 'simple')
  assert.equal(readPreference({ getItem: () => 'full' }, MODE_KEY, ['simple', 'full'], DEFAULT_MODE), 'full')
  assert.equal(readPreference({ getItem: () => 'turbo' }, MODE_KEY, ['simple', 'full'], DEFAULT_MODE), 'simple')
  assert.doesNotThrow(() => writePreference(throwing, ORDER_KEY, 'desc'))
})

test('sortTurns reverses a copy in desc and keeps asc identical', () => {
  const turns = [{ turn: 1 }, { turn: 2 }, { turn: 3 }]
  assert.equal(sortTurns(turns, 'asc'), turns)
  assert.deepEqual(sortTurns(turns, 'desc').map(t => t.turn), [3, 2, 1])
  assert.deepEqual(turns.map(t => t.turn), [1, 2, 3])
})

test('cutIndex lands after the last kept turn in display order', () => {
  const asc = [{ turn: 1 }, { turn: 2 }, { turn: 3 }]
  const desc = sortTurns(asc, 'desc')
  assert.equal(cutIndex(asc, 2), 1)
  assert.equal(cutIndex(desc, 2), 1)
  assert.equal(cutIndex(asc, 1), 0)
  assert.equal(cutIndex(desc, 1), 2)
  assert.equal(cutIndex([], 1), -1)
})

test('groupTurnUnits merges the question and the reply of one turn', () => {
  const turn = { turn: 4, units: [
    { id: 10, kind: 'user', text: 'do it', tokens: 2, selectable: true },
    { id: 11, kind: 'assistant', text: 'done', tokens: 30, stepCount: 2, toolCount: 1, toolTokens: 5, selectable: true },
  ] }
  assert.deepEqual(groupTurnUnits(turn), {
    ids: [10, 11], tokens: 32, text: 'do it', replyText: 'done', stepCount: 2, toolCount: 1, toolTokens: 5, selectable: true,
  })
  assert.deepEqual(groupTurnUnits({ turn: 5, units: [{ id: 12, kind: 'user', text: 'q', tokens: 1, selectable: true }] }),
    { ids: [12], tokens: 1, text: 'q', replyText: '', stepCount: 0, toolCount: 0, toolTokens: 0, selectable: true })
})

test('toggleGroup adds or removes the whole group', () => {
  const added = toggleGroup(new Set([99]), [10, 11])
  assert.deepEqual([...added].sort(), [10, 11, 99])
  assert.deepEqual([...toggleGroup(added, [10, 11])], [99])
  assert.deepEqual([...added].sort(), [10, 11, 99])
})

test('helpEntriesFor lists each present context kind once', () => {
  const units = [
    { kind: 'context', sourceKind: 'time-context' },
    { kind: 'compaction' },
    { kind: 'context', sourceKind: 'skill-catalog' },
    { kind: 'context', sourceKind: 'agent-instructions' },
    { kind: 'context', sourceKind: 'runtime-context' },
    { kind: 'context', sourceKind: 'time-context' },
    { kind: 'context', sourceKind: 'some-future-context' },
  ]
  assert.deepEqual(helpEntriesFor(units), ['time', 'compaction', 'skills', 'memory', 'runtime', 'context'])
  assert.deepEqual(helpEntriesFor([]), [])
})
```

同时在文件顶部的解构里加入这些新名字。

- [ ] **Step 2: 运行确认失败**

Run: `node --test test/client-core.test.mjs`，Expected: FAIL，解构出的函数为 `undefined`。

- [ ] **Step 3: 实现并在返回对象中导出以上函数**

`helpEntriesFor` 用一张 `sourceKind → key` 表（`agent-instructions→memory`、`runtime-context→runtime`、`skill-catalog→skills`、`time-context→time`），`kind === 'compaction'` → `compaction`，其余 → `context`。

- [ ] **Step 4: 运行确认通过并提交**

Run: `node --test test/client-core.test.mjs`，Expected: PASS。

```bash
git add client.core.js test/client-core.test.mjs
git commit -m "feat: AI add client helpers for modes, ordering and context help"
```

---

### Task 3: 面板——模式切换、简单模式行、排序与切分线

**Files:**
- Modify: `client.js`（`STRINGS`、`CSS`、`createButton`、`renderTurn`、body 组装、头部）
- Test: `test/client-render.test.mjs`、`test/client-contract.test.mjs`

**Interfaces:**
- Consumes: Task 2 的 `readPreference`、`writePreference`、`sortTurns`、`cutIndex`、`groupTurnUnits`、`toggleGroup`、`DEFAULT_MODE`、`DEFAULT_ORDER`、`MODE_KEY`、`ORDER_KEY`。
- Produces: 新增 `useState` 必须排在现有 10 个之后，固定为下标 10 `mode`、11 `order`、12 `helpOpen`（渲染测试按下标注入初值）。
- Produces: 文案 key：`mode.simple`、`mode.full`、`order.toDesc`（"倒序"）、`order.toAsc`（"正序"）、`modal.kind.group`（"一组问答"）、`modal.replyPrefix`（"DSH 回复：{text}"）。

- [ ] **Step 1: 更新渲染测试夹具并写失败测试**

`createReact` 的 `primed` 末尾追加 `'simple'`、`'asc'`、`false`。新增：

```js
const twoTurns = () => [
  { turn: 1, turnEndSeq: 101, units: [
    { id: 11, kind: 'user', text: 'first question', tokens: 10, selectable: true },
    { id: 12, kind: 'assistant', text: 'first reply', tokens: 100, stepCount: 2, toolCount: 1, toolTokens: 5, selectable: true },
  ] },
  { turn: 2, turnEndSeq: 102, units: [
    { id: 21, kind: 'user', text: 'second question', tokens: 10, selectable: true },
    { id: 22, kind: 'assistant', text: 'second reply', tokens: 100, selectable: true },
  ] },
]

test('simple mode renders one checkbox per turn with the question and the reply', async () => {
  const view = makeView({ turns: twoTurns() })
  const { module, ctx, component } = loadComponent(view)
  await module.apply(ctx)
  const tree = component()({ sessionId: 's1', t: (key) => key })
  const boxes = collectNodes(tree, node => node.props?.type === 'checkbox')
  assert.equal(boxes.length, 3, 'two turns plus the other-context row')
  const joined = collectStrings(tree).join('\n')
  assert.ok(joined.includes('modal.kind.group'))
  assert.ok(joined.includes('modal.replyPrefix'))
  assert.ok(joined.includes('modal.steps'))
})

test('checking a simple-mode row selects every unit of the turn', async () => {
  const view = makeView({ turns: twoTurns() })
  const { module, ctx, component, setters } = loadComponent(view)
  await module.apply(ctx)
  const tree = component()({ sessionId: 's1', t: (key) => key })
  const box = collectNodes(tree, node => node.props?.type === 'checkbox')[0]
  box.props.onChange()
  assert.deepEqual([...setters[4]].sort(), [11, 12])
})

test('full mode keeps two checkboxes per turn', async () => {
  const view = makeView({ turns: twoTurns() })
  const { module, ctx, component } = loadComponent(view, true, { 10: 'full' })
  await module.apply(ctx)
  const boxes = collectNodes(component()({ sessionId: 's1', t: (key) => key }), node => node.props?.type === 'checkbox')
  assert.equal(boxes.length, 5)
})

test('descending order lists the newest turn first and keeps other context last', async () => {
  const view = makeView({ turns: twoTurns() })
  const { module, ctx, component } = loadComponent(view, true, { 11: 'desc' })
  await module.apply(ctx)
  const tree = component()({ sessionId: 's1', t: (key) => key })
  const keys = collectNodes(tree, node => node.props?.className === 'dsh-context-cleaner-turn').map(node => node.key)
  assert.deepEqual(keys.slice(0, 2), ['turn-2', 'turn-1'])
})

test('the cut line follows the last kept turn in either order', async () => {
  for (const [order, expected] of [['asc', 1], ['desc', 2]]) {
    const view = makeView({ turns: twoTurns() })
    const { module, ctx, component } = loadComponent(view, true, { 8: view.turns[0], 11: order })
    await module.apply(ctx)
    const sections = collectNodes(component()({ sessionId: 's1', t: (key) => key }), node =>
      node.props?.className === 'dsh-context-cleaner-cut' || node.props?.className?.startsWith('dsh-context-cleaner-turn'))
    assert.equal(sections[expected].props.className, 'dsh-context-cleaner-cut', order)
  }
})

test('switching the mode clears the selection and persists the choice', async () => {
  const stored = []
  const storage = { getItem: () => null, setItem: (key, value) => stored.push([key, value]) }
  const view = makeView({ turns: twoTurns() })
  const { module, ctx, component, setters } = loadComponent(view, true, { 4: new Set([11]) })
  await module.apply(ctx)
  const tree = component()({ sessionId: 's1', t: (key) => key })
  const full = findNode(tree, node => node.props?.['data-mode'] === 'full')
  full.props.onClick()
  assert.deepEqual([...setters[4]], [])
  assert.deepEqual(stored, [['dsh-context-cleaner.mode', 'full']])
})
```

`loadComponent` 需接受可选的 `storage`，并把它放进 vm 上下文的 `localStorage`；渲染夹具的 `core` 桩需补 `sortTurns`、`cutIndex`、`groupTurnUnits`、`toggleGroup`、`readPreference`、`writePreference` 及常量，默认直接取真实实现（夹具里已经加载了 `realCore`）。

- [ ] **Step 2: 运行确认失败**

Run: `node --test test/client-render.test.mjs`，Expected: 新测试 FAIL。

- [ ] **Step 3: 实现面板改动**

- 三个新 `useState`：`mode` 初值 `core.readPreference(localStorage, core.MODE_KEY, ['simple','full'], core.DEFAULT_MODE)`（`localStorage` 用 `typeof` 守卫）；`order` 同理；`helpOpen` 为 `false`。
- `setMode(value)`：写偏好、清空 `selected` 与 `selectedRef`、`setBranchTurn(null)`。`setOrder(value)`：写偏好。
- 头部右侧在关闭按钮左边渲染：两个 `button[data-mode]`（`aria-pressed`）与一个排序按钮（`onClick` 在 `asc`/`desc` 间切换，文字 `order.toDesc` / `order.toAsc`）。
- `renderTurn`：`mode === 'simple'` 时只渲染一行 `renderGroupRow(turn, locked)`——勾选框 `checked = group.ids.every(id => selected.has(id))`，`onChange` 用 `core.toggleGroup`；徽标 `modal.kind.group`；主文本 `group.text`；次行 `modal.replyPrefix` + 步骤 / 工具信息；tokens 为 `group.tokens`。`full` 保持现状。
- body：用 `const displayed = core.sortTurns(view.turns, order)` 渲染；切分线不再写在 `renderTurn` 内，而是在 `branchTurn !== null` 时插到 `displayed` 中下标 `core.cutIndex(displayed, branchTurn.turn)` 的 section 之后。

- [ ] **Step 4: 更新契约测试并运行全部测试**

`client-contract` 的 key 列表加入 `'mode.simple'`、`'mode.full'`、`'order.toDesc'`、`'order.toAsc'`、`'modal.kind.group'`、`'modal.replyPrefix'`。
Run: `node --test test/`，Expected: 全部 PASS。

- [ ] **Step 5: 提交**

```bash
git add client.js test/client-render.test.mjs test/client-contract.test.mjs
git commit -m "feat: AI add simple mode and descending order to the session panel"
```

---

### Task 4: "其他上下文"的感叹号与说明弹出层

**Files:**
- Modify: `client.js`（`STRINGS`、`CSS`、"其他上下文"标题）
- Test: `test/client-render.test.mjs`、`test/client-contract.test.mjs`

**Interfaces:**
- Consumes: Task 2 的 `helpEntriesFor`；Task 3 的 `helpOpen` 状态（下标 12）。
- Produces: 文案 key `help.label`（"这些上下文是什么"）、`help.title`，以及每个条目两项：`help.<key>.meaning`、`help.<key>.risk`，`<key>` ∈ `memory | runtime | skills | time | compaction | context`。弹出层元素 `id="dsh-context-cleaner-help"`、`role="tooltip"`；按钮 `className="dsh-context-cleaner-help"`。

- [ ] **Step 1: 写失败测试**

```js
test('the other-context header shows a help icon that opens the list of kinds', async () => {
  const view = makeView({ sessionUnits: [
    makeView().sessionUnits[0],
    { id: 21, kind: 'context', sourceKind: 'skill-catalog', text: 'skills', tokens: 50, selectable: true, sourceCount: 45 },
  ] })
  const { module, ctx, component } = loadComponent(view)
  await module.apply(ctx)
  const closed = component()({ sessionId: 's1', t: (key) => key })
  const icon = findNode(closed, node => node.props?.className === 'dsh-context-cleaner-help')
  assert.ok(icon, 'help icon rendered')
  assert.equal(icon.props['aria-describedby'], 'dsh-context-cleaner-help')
  assert.equal(findNode(closed, node => node.props?.role === 'tooltip'), undefined)

  const open = loadComponent(view, true, { 12: true })
  await open.module.apply(ctx)
  const joined = collectStrings(open.component()({ sessionId: 's1', t: (key) => key })).join('\n')
  for (const key of ['help.memory.meaning', 'help.memory.risk', 'help.skills.meaning', 'help.skills.risk']) {
    assert.ok(joined.includes(key), key)
  }
  assert.equal(joined.includes('help.time.meaning'), false, 'absent kinds are not listed')
})

test('no help icon without other-context rows', async () => {
  const view = makeView({ memory: null, sessionUnits: [] })
  const { module, ctx, component } = loadComponent(view)
  await module.apply(ctx)
  assert.equal(findNode(component()({ sessionId: 's1', t: (key) => key }), node => node.props?.className === 'dsh-context-cleaner-help'), undefined)
})
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test test/client-render.test.mjs`，Expected: 两个新测试 FAIL。

- [ ] **Step 3: 实现感叹号与弹出层**

- "其他上下文"标题行右侧渲染按钮 `.dsh-context-cleaner-help`（圆形 `!`，`type="button"`，`aria-label` `help.label`，`aria-describedby`），事件 `onMouseEnter/onFocus → setHelpOpen(true)`，`onMouseLeave/onBlur → setHelpOpen(false)`。
- `helpOpen` 时在同一标题行的相对定位容器里渲染 `#dsh-context-cleaner-help`（`role="tooltip"`）：标题 `help.title`，随后对 `core.helpEntriesFor(view.sessionUnits)` 每项渲染徽标（复用 `badgeOf` 的文案）+ `help.<key>.meaning` + `help.<key>.risk`。
- CSS：容器 `position: relative`；弹出层 `position:absolute; right:0; bottom:calc(100% + 6px); max-width:440px; z-index:2`，背景、边框、文字色用 `--dsw-alias-bg-layer-1`、`--dsw-alias-border-l1`、`--dsw-alias-label-primary` / `-secondary`，阴影沿用面板的 `box-shadow` 值。
- Esc 处理里：`helpOpen` 为真时先关闭弹出层。
- 文案按设计文档"文案表"填写 `zh`，并给出对应 `en`。

- [ ] **Step 4: 更新契约测试并运行全部测试**

`client-contract` key 列表加入 `'help.label'`、`'help.title'`、`'help.memory.risk'`、`'help.context.risk'`。
Run: `node --test test/`，Expected: 全部 PASS。

- [ ] **Step 5: 提交**

```bash
git add client.js test/client-render.test.mjs test/client-contract.test.mjs
git commit -m "feat: AI explain other context kinds and removal effects on hover"
```

---

### Task 5: 文档、安装与实机验证

**Files:**
- Modify: `README.md`、`docs/DETAIL.zh.md`、`docs/DETAIL.md`、`locale/zh.json`、`locale/en.json`
- Test: `test/manifest.test.mjs`

- [ ] **Step 1: 写失败的清单测试**

```js
test('copy describes the simple mode, ordering and context help', () => {
  const readme = read('README.md')
  for (const word of ['简单模式', '倒序', '感叹号']) assert.ok(readme.includes(word), word)
  assert.ok(read('docs/DETAIL.md').includes('Simple mode'))
})
```

- [ ] **Step 2: 运行确认失败**

Run: `node --test test/manifest.test.mjs`，Expected: FAIL。

- [ ] **Step 3: 更新文档**

`README.md` 功能列表新增三条（简单 / 完全模式与默认值；正倒序切换、其他上下文始终在底部；感叹号说明及"多数会自动补回"的结论），`locale/*.json` 的 `meta.description` 提到模式与排序，`docs/DETAIL*.md` 各加一段同样内容。

- [ ] **Step 4: 运行全部测试**

Run: `node --test test/`，Expected: 全部 PASS。

- [ ] **Step 5: 提交**

```bash
git add README.md docs/DETAIL.md docs/DETAIL.zh.md locale/en.json locale/zh.json test/manifest.test.mjs
git commit -m "docs: AI describe panel modes, ordering and context help"
```

- [ ] **Step 6: 重新安装并验证**

用 `plugin_manager` `install_bundle`，`target` 为插件目录绝对路径；读取结果的 `application` 字段。用 `cordis_inspect` 查 Client `Slots.listSubTree` 中 `conversation.composer.dock` 的 `context-cleaner` 注册项确认客户端已加载。在报告中如实写明哪些只能在页面上由用户确认（悬停、倒序外观、深浅色）。
