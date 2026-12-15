window.__ModuleLoader__.load({
  id: 'dsh-context-cleaner',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement

    const STRINGS = {
      zh: {
        'button.label': '上下文清理',
        'modal.title': '会话管理',
        'modal.subtitle': '只影响模型后续看到的上下文；主聊天记录不会被修改。',
        'modal.systemPrompt': '系统提示（当前生效，不可移除）',
        'modal.systemSuperseded': '有 {count} 条更早的系统提示已被取代（不可移除）',
        'modal.sessionContext': '其他上下文',
        'modal.turnLabel': '第 {turn} 轮',
        'modal.kind.user': '你发送的',
        'modal.kind.assistant': 'DSH 回复',
        'modal.kind.context': '上下文',
        'modal.kind.compaction': '压缩摘要',
        'modal.kind.system': '系统',
        'modal.kind.memory': '记忆',
        'modal.kind.runtime': '运行时',
        'modal.kind.skills': '技能目录',
        'modal.kind.time': '时间',
        'modal.memory': 'AGENTS.md 记忆',
        'modal.memoryTokens': '约 {tokens} tokens · {files} 个文件',
        'modal.timeGroup': '时间 · {count} 条 · 约 {tokens} tokens',
        'modal.expand': '展开',
        'modal.collapse': '收起',
        'modal.sourceFiles': '文件：{files}',
        'modal.sourceEntries': '{count} 条技能',
        'modal.tokens': '约 {tokens} tokens',
        'modal.steps': '{count} 个步骤',
        'modal.messages': '{count} 条消息',
        'modal.tools': '{count} 个工具输出 · 约 {tokens} tokens',
        'modal.toolNames': '工具：{names}',
        'modal.compactionWarning': '删除压缩摘要会永久失去被它压缩的早期上下文。',
        'modal.empty': '模型当前没有可管理的消息。',
        'modal.emptyText': '（空内容）',
        'modal.selected': '已选 {count} 项，约 {tokens} tokens',
        'modal.remove': '移除选中内容',
        'modal.confirmTitle': '确认移除？',
        'modal.confirmBody': '将从模型上下文中移除 {count} 项（约 {tokens} tokens）。主聊天记录仍保留，操作不可撤销。',
        'modal.cancel': '取消',
        'modal.confirm': '确认移除',
        'modal.refresh': '刷新',
        'modal.close': '关闭',
        'modal.loading': '加载中…',
        'modal.error': '操作失败，请重试。',
        'modal.sensitive': '仅影响后续请求；本地日志、导出和已发送给模型提供商的内容不会被擦除。',
        'modal.removedToast': '已移除 {count} 项（约 {tokens} tokens）；下一轮生效。',
        'modal.removedCount': '已从上下文移除 {count} 条（约 {tokens} tokens）',
        'modal.userWarning': '删除你自己的消息后，后续回复可能缺少前文，模型可能对上下文感到困惑。',
        'modal.partialSelection': '部分选择已失效，已刷新。',
        'modal.notDurable': '已从当前上下文移除，但当前会话没有持久化监听，重启后可能不保留。',
        'modal.stale': '会话有更新，已刷新列表。',
        'modal.busy.running': '当前会话正在运行，等本轮结束后再试。',
        'modal.busy.pending-input': '有排队消息，等队列清空后再试。',
        'modal.busy.compacting': '正在压缩上下文，请稍后。',
        'branch.entry': '从第 {turn} 轮分叉出新会话',
        'branch.previewTitle': '分叉预览 · 在第 {turn} 轮之后切开',
        'branch.into': '进入新会话',
        'branch.cutHere': '在这里切开',
        'branch.stays': '留在原会话',
        'branch.summaryNew': '新会话：第 1–{turn} 轮 · {messages} 条消息 · 约 {tokens} tokens',
        'branch.summaryOld': '原会话：保持 {turns} 轮不变 · 约 {tokens} tokens',
        'branch.removedNote': '已移除的内容在新会话里继续保持移除。',
        'branch.lastTurn': '新会话包含全部 {turns} 轮（与当前对话相同），原会话保持不变。',
        'branch.onlyFirst': '新会话只有第 1 轮。',
        'branch.create': '创建分叉会话',
        'branch.creating': '正在创建新会话…',
        'branch.error.unavailable': '这一轮已经不在会话里了，请刷新后再试。',
        'branch.error.migration': '原会话需要先打开并完成格式迁移，才能分叉。',
        'branch.error.failed': '创建分叉会话失败，请重试。',
        'branch.error.unsupported': '当前 DSH 版本不支持从指定轮次分叉，请升级后再试。',
        'mode.simple': '简单模式',
        'mode.full': '完全模式',
        'mode.hint': '简单模式按一问一答整组移除；完全模式可分别选择。',
        'order.toDesc': '倒序',
        'order.toAsc': '正序',
        'order.hint': '切换会话的新旧顺序；其他上下文始终在底部。',
        'modal.kind.group': '一组问答',
        'modal.replyPrefix': 'DSH 回复：{text}',
        'help.label': '这些上下文是什么',
        'help.title': '其他上下文：含义与删除后果',
        'help.memory.meaning': '从 ~/.dsh/AGENTS.md、项目 AGENTS.md 等文件加载的工作区指令，告诉模型本项目的规范和约束。',
        'help.memory.risk': '下一次请求时 DSH 会重新读取这些文件并再次注入，不会丢失，但也省不下 tokens。',
        'help.runtime.meaning': 'DSH 在每次请求前注入的运行环境快照：工作目录、文件权限、当前版本等；新版会取代旧版。',
        'help.runtime.risk': '最新一份会在下一次请求时重新注入；删除被取代的旧快照是安全的，能真正节省 tokens。',
        'help.skills.meaning': '当前可用技能的名称与摘要清单，模型据此决定是否加载某个技能。',
        'help.skills.risk': '最新一份会在下一次请求时重新注入；删除被取代的旧清单是安全的。',
        'help.time.meaning': '每步请求前采样的当前时间、时区和距上一条消息的间隔。',
        'help.time.risk': '删除最近一条后，约 10 分钟内的请求看不到当前时间，模型对日期和耗时的判断可能出错；更早的快照可以安全删除。',
        'help.compaction.meaning': '上下文压缩后替代早期对话的摘要。',
        'help.compaction.risk': '被压缩的早期对话已不在模型上下文里，删除摘要等于永久失去这部分记忆；主聊天记录不受影响。',
        'help.context.meaning': '由其他插件或系统注入的提示内容。',
        'help.context.risk': '取决于来源：有的会在下次请求时重新注入，有的不会；删除后模型将失去这部分信息。',
        'modal.errorCodes.invalid-body': '请求无效，请刷新后重试。',
        'modal.errorCodes.agent-not-live': '会话当前没有运行中的 agent。',
        'modal.errorCodes.busy': '会话正在忙，请稍后重试。',
        'modal.errorCodes.stale': '会话有更新，请刷新后重试。',
        'modal.errorCodes.invalid-selection': '选择已失效，请刷新后重试。',
        'modal.errorCodes.append-failed': '会话拒绝了这次移除。',
        'modal.errorCodes.flush-failed': '移除已提交，但未能确认保存。',
        'modal.errorCodes.not-durable': '移除只在当前进程生效，重启后可能不保留。',
        'modal.errorCodes.internal': '内部错误，请重试。',
      },
      en: {
        'button.label': 'Clean context',
        'modal.title': 'Context cleaner',
        'modal.subtitle': "Only the model's future context is affected; the chat transcript is unchanged.",
        'modal.systemPrompt': 'System prompt (currently effective, read-only)',
        'modal.systemSuperseded': '{count} earlier system prompts are superseded (read-only)',
        'modal.sessionContext': 'Other context',
        'modal.turnLabel': 'Turn {turn}',
        'modal.kind.user': 'You sent',
        'modal.kind.assistant': 'DSH reply',
        'modal.kind.context': 'Context',
        'modal.kind.compaction': 'Summary',
        'modal.kind.system': 'System',
        'modal.kind.memory': 'Memory',
        'modal.kind.runtime': 'Runtime',
        'modal.kind.skills': 'Skills',
        'modal.kind.time': 'Time',
        'modal.memory': 'AGENTS.md memory',
        'modal.memoryTokens': '~{tokens} tokens · {files} files',
        'modal.timeGroup': 'Time · {count} entries · ~{tokens} tokens',
        'modal.expand': 'Show',
        'modal.collapse': 'Hide',
        'modal.sourceFiles': 'Files: {files}',
        'modal.sourceEntries': '{count} skills',
        'modal.tokens': '~{tokens} tokens',
        'modal.steps': '{count} steps',
        'modal.messages': '{count} messages',
        'modal.tools': '{count} tool results · ~{tokens} tokens',
        'modal.toolNames': 'Tools: {names}',
        'modal.compactionWarning': 'Removing a compaction summary permanently loses the older context it condensed.',
        'modal.empty': 'There are no removable messages in the model context.',
        'modal.emptyText': '(empty)',
        'modal.selected': '{count} selected · ~{tokens} tokens',
        'modal.remove': 'Remove selected',
        'modal.confirmTitle': 'Remove from context?',
        'modal.confirmBody': '{count} items (~{tokens} tokens) will be removed from the model context. The chat transcript keeps them; this cannot be undone.',
        'modal.cancel': 'Cancel',
        'modal.confirm': 'Remove',
        'modal.refresh': 'Refresh',
        'modal.close': 'Close',
        'modal.loading': 'Loading…',
        'modal.error': 'The operation failed. Try again.',
        'modal.sensitive': 'Only future requests are affected; local logs, exports, and content already sent to the model provider are not erased.',
        'modal.removedToast': 'Removed {count} items (~{tokens} tokens); effective from the next turn.',
        'modal.removedCount': '{count} removed from context (~{tokens} tokens)',
        'modal.userWarning': 'Removing your own message can leave later replies without their prompt; the model may be confused.',
        'modal.partialSelection': 'Part of the selection expired; the list was refreshed.',
        'modal.notDurable': 'Removed from the current context, but no durability listener confirmed it; it may not survive a restart.',
        'modal.stale': 'The session changed; the list was refreshed.',
        'modal.busy.running': 'The session is running. Try again after this turn.',
        'modal.busy.pending-input': 'Queued input is pending. Try again after it drains.',
        'modal.busy.compacting': 'The context is being compacted. Try again shortly.',
        'branch.entry': 'Branch a new session from turn {turn}',
        'branch.previewTitle': 'Branch preview · cut after turn {turn}',
        'branch.into': 'Goes to the new session',
        'branch.cutHere': 'Cut here',
        'branch.stays': 'Stays in this session',
        'branch.summaryNew': 'New session: turns 1–{turn} · {messages} messages · ~{tokens} tokens',
        'branch.summaryOld': 'This session: unchanged, {turns} turns · ~{tokens} tokens',
        'branch.removedNote': 'Content you removed stays removed in the new session.',
        'branch.lastTurn': 'The new session keeps all {turns} turns (identical to this conversation); this session is unchanged.',
        'branch.onlyFirst': 'The new session keeps only turn 1.',
        'branch.create': 'Create branch',
        'branch.creating': 'Creating the new session…',
        'branch.error.unavailable': 'That turn is no longer in the session. Refresh and try again.',
        'branch.error.migration': 'Open the original session and finish its format migration before branching.',
        'branch.error.failed': 'Could not create the branch. Try again.',
        'branch.error.unsupported': 'This DSH version cannot branch from a chosen turn. Upgrade and try again.',
        'mode.simple': 'Simple',
        'mode.full': 'Full',
        'mode.hint': 'Simple mode removes a question and its reply together; Full mode selects them separately.',
        'order.toDesc': 'Newest first',
        'order.toAsc': 'Oldest first',
        'order.hint': 'Switch between oldest-first and newest-first turns; other context stays at the bottom.',
        'modal.kind.group': 'Q&A pair',
        'modal.replyPrefix': 'DSH reply: {text}',
        'help.label': 'What these contexts are',
        'help.title': 'Other context: meaning and effect of removal',
        'help.memory.meaning': 'Workspace instructions loaded from ~/.dsh/AGENTS.md, the project AGENTS.md and similar files; they tell the model the rules of this project.',
        'help.memory.risk': 'DSH re-reads those files and injects them again on the next request, so nothing is lost, but no tokens are saved either.',
        'help.runtime.meaning': 'A snapshot of the running environment injected before every request: working directory, file permissions, current version and so on; a newer snapshot replaces older ones.',
        'help.runtime.risk': 'The latest snapshot is injected again on the next request; removing superseded snapshots is safe and does save tokens.',
        'help.skills.meaning': 'The names and summaries of the skills currently available; the model uses it to decide whether to load a skill.',
        'help.skills.risk': 'The latest catalog is injected again on the next request; removing superseded catalogs is safe.',
        'help.time.meaning': 'The current time, time zone and elapsed time since the previous message, sampled before each step.',
        'help.time.risk': 'After the latest one is removed, requests for about 10 minutes see no current time, so dates and durations may be misjudged; older snapshots can be removed safely.',
        'help.compaction.meaning': 'The summary that replaced earlier conversation after a context compaction.',
        'help.compaction.risk': 'The earlier conversation it condensed is no longer in the model context, so removing the summary loses it for good; the chat transcript is unaffected.',
        'help.context.meaning': 'Prompt content injected by another plugin or by the system.',
        'help.context.risk': 'It depends on the source: some are injected again on the next request, some are not; the model loses this information once removed.',
        'modal.errorCodes.invalid-body': 'Invalid request. Refresh and try again.',
        'modal.errorCodes.agent-not-live': 'The session has no live agent.',
        'modal.errorCodes.busy': 'The session is busy. Try again later.',
        'modal.errorCodes.stale': 'The session changed. Refresh and try again.',
        'modal.errorCodes.invalid-selection': 'The selection expired. Refresh and try again.',
        'modal.errorCodes.append-failed': 'The session rejected the removal.',
        'modal.errorCodes.flush-failed': 'The removal was committed but not confirmed saved.',
        'modal.errorCodes.not-durable': 'The removal is only in this process and may not survive a restart.',
        'modal.errorCodes.internal': 'Internal error. Try again.',
      },
    }

    const CSS = `
      .dsh-context-cleaner-trigger {
        display: inline-flex; align-items: center; justify-content: center;
        width: 24px; height: 24px; padding: 0; border-radius: 7px;
        border: 1px solid var(--dsw-alias-border-l1, #d0d7de);
        background: var(--dsw-alias-bg-layer-2, #f6f8fa);
        color: var(--dsw-alias-label-secondary, #4b5563);
        cursor: pointer;
      }
      .dsh-context-cleaner-trigger:hover { color: var(--dsw-alias-label-primary, #1f2328); }
      .dsh-context-cleaner-overlay {
        position: fixed; inset: 0; z-index: 1000;
        display: flex; align-items: center; justify-content: center;
        background: rgba(0, 0, 0, 0.55);
      }
      .dsh-context-cleaner-panel {
        width: min(760px, 92vw); max-height: 82vh;
        display: flex; flex-direction: column; overflow: hidden;
        background: var(--dsw-alias-bg-layer-1, #ffffff);
        color: var(--dsw-alias-label-primary, #1f2328);
        border: 1px solid var(--dsw-alias-border-l1, #d0d7de);
        border-radius: 14px;
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.35);
      }
      .dsh-context-cleaner-header {
        display: flex; align-items: flex-start; justify-content: space-between;
        gap: 16px; padding: 18px 20px 12px;
        border-bottom: 1px solid var(--dsw-alias-border-l1, #d0d7de);
      }
      .dsh-context-cleaner-header h2 { margin: 0; font-size: 16px; font-weight: 600; line-height: 1.4; color: var(--dsw-alias-label-primary, #1f2328); }
      .dsh-context-cleaner-header p { margin: 4px 0 0; font-size: 12px; color: var(--dsw-alias-label-secondary, #4b5563); }
      .dsh-context-cleaner-close {
        border: 0; background: transparent; color: var(--dsw-alias-label-secondary, #4b5563);
        font-size: 20px; line-height: 1; cursor: pointer; padding: 2px 4px;
      }
      .dsh-context-cleaner-close:hover { color: var(--dsw-alias-label-primary, #1f2328); }
      .dsh-context-cleaner-head-actions { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
      .dsh-context-cleaner-segment { display: inline-flex; border: 1px solid var(--dsw-alias-border-l1, #d0d7de); border-radius: 7px; overflow: hidden; }
      .dsh-context-cleaner-segment button {
        border: 0; background: transparent; color: var(--dsw-alias-label-secondary, #4b5563);
        font-size: 12px; padding: 3px 10px; cursor: pointer;
      }
      .dsh-context-cleaner-segment button[aria-pressed="true"] {
        background: var(--dsw-alias-state-business-primary, #1d4ed8); color: #fff;
      }
      .dsh-context-cleaner-sort {
        display: inline-flex; align-items: center; gap: 4px;
        border: 1px solid var(--dsw-alias-border-l1, #d0d7de); border-radius: 7px;
        background: var(--dsw-alias-bg-layer-2, #f6f8fa); color: var(--dsw-alias-label-primary, #1f2328);
        font-size: 12px; padding: 3px 10px; cursor: pointer;
      }
      .dsh-context-cleaner-body { overflow: auto; padding: 8px 20px 4px; }
      .dsh-context-cleaner-system {
        margin: 8px 0 10px; padding: 10px 12px; border-radius: 9px;
        background: var(--dsw-alias-bg-layer-2, #f6f8fa);
      }
      .dsh-context-cleaner-system-head { display: flex; align-items: center; gap: 8px; font-size: 12px; }
      .dsh-context-cleaner-system-label { color: var(--dsw-alias-label-secondary, #4b5563); }
      .dsh-context-cleaner-superseded { margin-top: 6px; font-size: 11px; color: var(--dsw-alias-label-secondary, #4b5563); }
      .dsh-context-cleaner-memory {
        margin-top: 8px; padding-top: 8px;
        border-top: 1px dashed var(--dsw-alias-border-l1, #d0d7de);
      }
      .dsh-context-cleaner-memory-files {
        margin-top: 4px; font-size: 11px; color: var(--dsw-alias-label-secondary, #4b5563);
        word-break: break-all;
      }
      .dsh-context-cleaner-group {
        margin-top: 4px; padding-left: 8px;
        border-left: 2px solid var(--dsw-alias-border-l1, #d0d7de);
      }
      .dsh-context-cleaner-turn { margin: 10px 0; }
      .dsh-context-cleaner-turn-head {
        display: flex; align-items: center; gap: 10px;
        font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-secondary, #4b5563);
        padding: 4px 0 6px;
      }
      .dsh-context-cleaner-turn-label { flex: 1; }
      .dsh-context-cleaner-help-wrap { position: relative; display: inline-flex; }
      .dsh-context-cleaner-help {
        display: inline-flex; align-items: center; justify-content: center;
        width: 18px; height: 18px; padding: 0; border-radius: 999px;
        border: 1px solid var(--dsw-alias-border-l1, #d0d7de);
        background: transparent; color: var(--dsw-alias-label-secondary, #4b5563);
        font-size: 11px; font-weight: 700; line-height: 1; cursor: help;
      }
      .dsh-context-cleaner-help:hover, .dsh-context-cleaner-help:focus-visible {
        color: var(--dsw-alias-label-primary, #1f2328);
        background: var(--dsw-alias-bg-layer-2, #f6f8fa);
      }
      .dsh-context-cleaner-popover {
        position: absolute; right: 0; bottom: calc(100% + 8px); z-index: 2;
        width: max-content; max-width: min(440px, 70vw); padding: 10px 12px;
        border: 1px solid var(--dsw-alias-border-l1, #d0d7de); border-radius: 10px;
        background: var(--dsw-alias-bg-layer-1, #ffffff); color: var(--dsw-alias-label-primary, #1f2328);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18); font-size: 12px; line-height: 1.5; text-align: left;
      }
      .dsh-context-cleaner-popover-title { font-weight: 600; margin-bottom: 6px; }
      .dsh-context-cleaner-popover-entry { display: grid; grid-template-columns: auto 1fr; gap: 2px 8px; margin-top: 6px; }
      .dsh-context-cleaner-popover-risk { grid-column: 2; color: var(--dsw-alias-label-secondary, #4b5563); }
      .dsh-context-cleaner-turn-into {
        box-shadow: inset 2px 0 0 var(--dsw-alias-state-business-primary, #1d4ed8);
        padding-left: 8px;
      }
      .dsh-context-cleaner-turn-stays { opacity: 0.45; }
      .dsh-context-cleaner-tag {
        font-size: 11px; padding: 0 6px; border-radius: 999px;
        border: 1px solid var(--dsw-alias-border-l1, #d0d7de);
        color: var(--dsw-alias-label-secondary, #4b5563);
      }
      .dsh-context-cleaner-cut {
        display: flex; align-items: center; gap: 8px; margin: 6px 0;
        font-size: 11px; color: var(--dsw-alias-label-secondary, #4b5563);
      }
      .dsh-context-cleaner-cut::before, .dsh-context-cleaner-cut::after {
        content: ''; flex: 1;
        border-top: 1px dashed var(--dsw-alias-border-l1, #d0d7de);
      }
      .dsh-context-cleaner-preview-head {
        margin: 8px 0 2px; font-size: 12px; font-weight: 600;
        color: var(--dsw-alias-label-primary, #1f2328);
      }
      .dsh-context-cleaner-branch-note {
        font-size: 11px; color: var(--dsw-alias-label-secondary, #4b5563);
      }
      .dsh-context-cleaner-row {
        display: grid; grid-template-columns: 18px auto 1fr auto;
        align-items: start; gap: 8px; padding: 8px 10px; margin: 4px 0;
        border-radius: 8px; background: var(--dsw-alias-bg-layer-2, #f6f8fa);
        color: var(--dsw-alias-label-primary, #1f2328);
        font-size: 13px; cursor: pointer;
      }
      .dsh-context-cleaner-row:hover { background: var(--dsw-alias-interactive-bg-hover, #eef2f7); }
      .dsh-context-cleaner-row:has(input:checked) {
        box-shadow: inset 3px 0 0 var(--dsw-alias-state-business-primary, #1d4ed8);
      }
      .dsh-context-cleaner-row-readonly { cursor: default; opacity: 0.78; }
      .dsh-context-cleaner-check { margin-top: 2px; accent-color: var(--dsw-alias-state-business-primary, #1d4ed8); }
      .dsh-context-cleaner-branch {
        display: inline-flex; align-items: center; justify-content: center;
        width: 22px; height: 22px; padding: 0; border-radius: 6px;
        border: 1px solid var(--dsw-alias-border-l1, #d0d7de);
        background: transparent; color: var(--dsw-alias-label-secondary, #4b5563); cursor: pointer;
      }
      .dsh-context-cleaner-branch:hover {
        color: var(--dsw-alias-label-primary, #1f2328);
        background: var(--dsw-alias-bg-layer-2, #f6f8fa);
      }
      .dsh-context-cleaner-branch:disabled { opacity: 0.45; cursor: default; }
      .dsh-context-cleaner-turn:has(.dsh-context-cleaner-branch:hover)::after {
        content: ''; display: block; margin-top: 2px;
        border-top: 1px dashed var(--dsw-alias-state-business-primary, #1d4ed8);
      }
      .dsh-context-cleaner-badge {
        font-size: 11px; line-height: 17px; padding: 0 7px; border-radius: 999px;
        border: 1px solid var(--dsw-alias-border-l1, #d0d7de);
        background: var(--dsw-alias-bg-layer-3, #eef2f7);
        color: var(--dsw-alias-label-secondary, #4b5563);
        white-space: nowrap;
      }
      .dsh-context-cleaner-text {
        min-width: 0; white-space: pre-wrap; word-break: break-word;
        color: var(--dsw-alias-label-primary, #1f2328); font-weight: 500; line-height: 1.45;
        display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
      }
      .dsh-context-cleaner-tokens { font-size: 11px; color: var(--dsw-alias-label-secondary, #4b5563); white-space: nowrap; }
      .dsh-context-cleaner-tools {
        grid-column: 2 / -1; font-size: 11px; color: var(--dsw-alias-label-secondary, #4b5563);
        display: flex; gap: 8px; flex-wrap: wrap;
      }
      .dsh-context-cleaner-reply {
        min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
        -webkit-line-clamp: 1; display: block;
      }
      .dsh-context-cleaner-warning { grid-column: 2 / -1; font-size: 11px; color: var(--dsw-alias-state-warning-primary, #9a6700); }
      .dsh-context-cleaner-empty { padding: 28px 8px; text-align: center; color: var(--dsw-alias-label-secondary, #4b5563); }
      .dsh-context-cleaner-footer {
        padding: 12px 20px 16px; border-top: 1px solid var(--dsw-alias-border-l1, #d0d7de);
        display: flex; flex-direction: column; gap: 8px;
      }
      .dsh-context-cleaner-summary { font-size: 12px; font-weight: 500; color: var(--dsw-alias-label-primary, #1f2328); }
      .dsh-context-cleaner-actions { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
      .dsh-context-cleaner-link, .dsh-context-cleaner-primary, .dsh-context-cleaner-danger {
        border-radius: 7px; padding: 5px 11px; font-size: 12px; cursor: pointer;
        border: 1px solid var(--dsw-alias-border-l1, #d0d7de);
        background: var(--dsw-alias-bg-layer-2, #f6f8fa);
        color: var(--dsw-alias-label-primary, #1f2328);
      }
      .dsh-context-cleaner-primary { background: var(--dsw-alias-state-business-primary, #1d4ed8); border-color: transparent; color: #fff; }
      .dsh-context-cleaner-danger { background: var(--dsw-alias-state-error-primary, #b91c1c); border-color: transparent; color: #fff; }
      .dsh-context-cleaner-link:disabled, .dsh-context-cleaner-primary:disabled, .dsh-context-cleaner-danger:disabled { opacity: 0.45; cursor: default; }
      .dsh-context-cleaner-sensitive { font-size: 11px; color: var(--dsw-alias-label-secondary, #4b5563); }
      .dsh-context-cleaner-removed { font-size: 11px; color: var(--dsw-alias-label-secondary, #4b5563); }
      .dsh-context-cleaner-confirm-warning { flex-basis: 100%; font-size: 11px; color: var(--dsw-alias-state-warning-primary, #9a6700); }
      .dsh-context-cleaner-busy { font-size: 12px; color: var(--dsw-alias-state-warning-primary, #9a6700); }
      .dsh-context-cleaner-confirm, .dsh-context-cleaner-pending {
        margin: 0 20px 14px; padding: 10px 12px; border-radius: 9px;
        background: var(--dsw-alias-bg-layer-2, #f6f8fa);
        display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
        font-size: 12px;
      }
      .dsh-context-cleaner-confirm > div:first-child, .dsh-context-cleaner-pending > div:first-child { flex: 1; min-width: 220px; }
      .dsh-context-cleaner-error, .dsh-context-cleaner-notice {
        margin: 10px 20px 0; padding: 8px 10px; border-radius: 8px; font-size: 12px;
      }
      .dsh-context-cleaner-error { background: var(--dsw-alias-state-error-primary, #b91c1c); color: #fff; }
      .dsh-context-cleaner-notice { background: var(--dsw-alias-bg-layer-2, #f6f8fa); color: var(--dsw-alias-label-secondary, #4b5563); }
      .dsh-context-cleaner-loading { padding: 28px; text-align: center; color: var(--dsw-alias-label-secondary, #4b5563); }
    `

    /** Fill named placeholders in a localized template. */
    function fmt(template, values) {
      return String(template).replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''))
    }

    /** Call the Host route with a JSON body. */
    async function post(body) {
      const response = await fetch('api/context-cleaner', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      return response.json()
    }

    /** The session currently shown in the main view. */
    function mainSessionId(ctx) {
      const snapshot = ctx.sessions?.list?.getSnapshot?.()
      const byId = snapshot?.byId ?? {}
      for (const [id, row] of Object.entries(byId)) {
        if ((row?.retainedBy?.mainView ?? 0) > 0) return id
      }
      return undefined
    }

    /** Translate a route error into the closest localized message. */
    function messageOf(result, t) {
      const key = `modal.errorCodes.${result?.code ?? 'internal'}`
      const text = t(key)
      if (text !== key) return text
      return typeof result?.message === 'string' && result.message.length > 0 ? result.message : t('modal.error')
    }

    /** Badge locale key per injected source kind; other kinds fall back to the node kind. */
    const SOURCE_BADGES = {
      'agent-instructions': 'memory',
      'runtime-context': 'runtime',
      'skill-catalog': 'skills',
      'time-context': 'time',
    }

    /** Localized badge text for one unit. */
    function badgeOf(unit, t) {
      const badge = SOURCE_BADGES[unit.sourceKind]
      return t(badge === undefined ? `modal.kind.${unit.kind}` : `modal.kind.${badge}`)
    }

    /** Badge lookup for each help entry key. */
    const HELP_BADGES = {
      memory: { sourceKind: 'agent-instructions' },
      runtime: { sourceKind: 'runtime-context' },
      skills: { sourceKind: 'skill-catalog' },
      time: { sourceKind: 'time-context' },
      compaction: { kind: 'compaction' },
      context: { kind: 'context' },
    }

    /** Resolve the plugin's translate function. */
    function translator(ctx, props) {
      const bound = ctx.locale?.bind?.('contextCleaner')
      return (key) => {
        if (typeof bound === 'function') {
          const value = bound(key)
          if (value !== key) return value
        }
        if (typeof props.t === 'function') return props.t(key)
        return key
      }
    }

    /** Create the composer-dock button and its modal. */
    function createButton(ctx, core) {
      function ContextCleanerButton(props) {
        const [open, setOpen] = React.useState(false)
        const [view, setView] = React.useState(null)
        const [loading, setLoading] = React.useState(false)
        const [error, setError] = React.useState(null)
        const [notice, setNotice] = React.useState(null)
        const [selected, setSelected] = React.useState(() => new Set())
        const [confirming, setConfirming] = React.useState(false)
        const [branching, setBranching] = React.useState(false)
        const [branchTurn, setBranchTurn] = React.useState(null)
        const [timeOpen, setTimeOpen] = React.useState(false)
        const [mode, setModeState] = React.useState(() => core.readMode(globalThis.localStorage))
        const [order, setOrderState] = React.useState(() => core.readOrder(globalThis.localStorage))
        const [helpOpen, setHelpOpen] = React.useState(false)
        const triggerRef = React.useRef(null)
        const branchingRef = React.useRef(false)
        const closeRef = React.useRef(null)
        const selectedRef = React.useRef(selected)
        const modeRef = React.useRef(mode)
        const helpRef = React.useRef(null)
        React.useEffect(() => {
          selectedRef.current = selected
        }, [selected])
        React.useEffect(() => {
          modeRef.current = mode
        }, [mode])
        const sessionId = props.sessionId ?? mainSessionId(ctx)
        const t = translator(ctx, props)
        const row = sessionId === undefined ? undefined : ctx.sessions?.list?.getSnapshot?.().byId?.[sessionId]
        const hidden = sessionId === undefined || row?.origin === 'subagent' || row?.blank === true

        async function load() {
          if (sessionId === undefined) return
          setLoading(true)
          setError(null)
          try {
            const result = await post({ action: 'list', sessionId })
            if (result.ok !== true) {
              setError(messageOf(result, t))
              return
            }
            setView(result.view)
            const units = core.flattenUnits(result.view)
            const previous = selectedRef.current
            const merged = core.mergeSelection(previous, units)
            const next = modeRef.current === 'simple'
              ? core.dropPartialGroups(merged, result.view.turns)
              : merged
            if (previous.size > 0 && next.size < previous.size) setNotice(t('modal.partialSelection'))
            setSelected(next)
          } catch {
            setError(t('modal.error'))
          } finally {
            setLoading(false)
          }
        }

        function close() {
          setOpen(false)
          setConfirming(false)
          setBranchTurn(null)
          setBranching(false)
          setError(null)
          setNotice(null)
          setSelected(new Set())
          selectedRef.current = new Set()
          setView(null)
          triggerRef.current?.focus?.()
        }

        React.useEffect(() => {
          setSelected(new Set())
          selectedRef.current = new Set()
          setView(null)
          setError(null)
          setNotice(null)
          setConfirming(false)
          setBranchTurn(null)
          setBranching(false)
        }, [sessionId])

        function toggle(unit) {
          if (unit.selectable !== true) return
          setSelected(previous => core.toggleUnit(previous, unit.id))
        }

        /** Switch the display mode; a half-group selection would be meaningless afterwards. */
        function setMode(next) {
          core.writePreference(globalThis.localStorage, core.MODE_KEY, next)
          setModeState(next)
          setSelected(new Set())
          selectedRef.current = new Set()
          setBranchTurn(null)
        }

        /** Switch between oldest-first and newest-first turns. */
        function setOrder(next) {
          core.writePreference(globalThis.localStorage, core.ORDER_KEY, next)
          setOrderState(next)
        }

        async function applySelected() {
          if (view === null) return
          setLoading(true)
          setError(null)
          try {
            const result = await post({ action: 'apply', sessionId, asOfSeq: view.asOfSeq, unitIds: [...selected], mode })
            if (result.ok === true) {
              setConfirming(false)
              setSelected(new Set())
              await load()
              setNotice(fmt(t('modal.removedToast'), {
                count: result.removedUnits,
                tokens: core.formatTokens(result.tokens),
              }))
            } else if (result.code === 'not-durable') {
              setConfirming(false)
              setSelected(new Set())
              await load()
              setNotice(t('modal.notDurable'))
            } else if (result.code === 'busy') {
              setError(t(`modal.busy.${result.reason ?? 'running'}`))
              await load()
            } else if (result.code === 'stale') {
              await load()
              setNotice(t('modal.stale'))
            } else {
              setError(messageOf(result, t))
            }
          } catch {
            setError(t('modal.error'))
          } finally {
            setLoading(false)
          }
        }

        React.useEffect(() => {
          if (!open) return undefined
          void load()
          return undefined
        }, [open, sessionId])

        React.useEffect(() => {
          if (!open) return undefined
          function onKey(event) {
            if (event.key !== 'Escape') return
            if (helpOpen) {
              setHelpOpen(false)
              return
            }
            if (branchTurn !== null) {
              setBranchTurn(null)
              return
            }
            if (confirming) return
            close()
          }
          document.addEventListener('keydown', onKey)
          return () => document.removeEventListener('keydown', onKey)
        }, [open, confirming, branchTurn, helpOpen])

        React.useEffect(() => {
          if (open) closeRef.current?.focus?.()
        }, [open])

        if (hidden) return null

        const units = view === null ? [] : core.flattenUnits(view)
        const summary = core.summarizeSelection(units, selected)
        const busy = view?.busy === true
        const canApply = summary.count > 0 && !busy && !loading
        const removesUser = units.some(unit => unit.kind === 'user' && selected.has(unit.id))
        const countText = fmt(t('modal.selected'), {
          count: summary.count,
          tokens: core.formatTokens(summary.tokens),
        })
        const confirmText = fmt(t('modal.confirmBody'), {
          count: summary.count,
          tokens: core.formatTokens(summary.tokens),
        })

        function renderUnit(unit, key, locked = false) {
          const checked = selected.has(unit.id)
          const children = [
            h('input', {
              key: 'check',
              type: 'checkbox',
              className: 'dsh-context-cleaner-check',
              checked,
              disabled: locked || unit.selectable !== true,
              onChange: () => toggle(unit),
              'aria-label': `${badgeOf(unit, t)} ${unit.text}`,
            }),
            h('span', {
              key: 'badge',
              className: 'dsh-context-cleaner-badge',
              'data-kind': unit.sourceKind ?? unit.kind,
            }, badgeOf(unit, t)),
            h('span', { key: 'text', className: 'dsh-context-cleaner-text' }, unit.text || t('modal.emptyText')),
            h('span', { key: 'tokens', className: 'dsh-context-cleaner-tokens' },
              fmt(t('modal.tokens'), { tokens: core.formatTokens(unit.tokens) })),
          ]
          if (Array.isArray(unit.sources) && unit.sources.length > 0) {
            children.push(h('div', { key: 'sources', className: 'dsh-context-cleaner-tools' },
              fmt(t('modal.sourceFiles'), { files: unit.sources.join(', ') })))
          } else if (unit.sourceKind === 'skill-catalog' && Number.isFinite(unit.sourceCount) && unit.sourceCount > 0) {
            children.push(h('div', { key: 'entries', className: 'dsh-context-cleaner-tools' },
              fmt(t('modal.sourceEntries'), { count: unit.sourceCount })))
          }
          if (unit.warning === 'compaction') {
            children.push(h('span', { key: 'warning', className: 'dsh-context-cleaner-warning' }, t('modal.compactionWarning')))
          }
          if (unit.kind === 'user' && unit.messageCount > 1) {
            children.push(h('div', { key: 'messages', className: 'dsh-context-cleaner-tools' },
              fmt(t('modal.messages'), { count: unit.messageCount })))
          }
          if (unit.kind === 'assistant' && unit.stepCount > 1) {
            children.push(h('div', { key: 'steps', className: 'dsh-context-cleaner-tools' },
              fmt(t('modal.steps'), { count: unit.stepCount })))
          }
          if (unit.kind === 'assistant' && unit.toolCount > 0) {
            children.push(h('div', { key: 'tools', className: 'dsh-context-cleaner-tools' },
              fmt(t('modal.tools'), { count: unit.toolCount, tokens: core.formatTokens(unit.toolTokens) }),
              unit.toolNames?.length
                ? h('span', { className: 'dsh-context-cleaner-tool-names' },
                  fmt(t('modal.toolNames'), { names: unit.toolNames.join(', ') }))
                : null,
            ))
          }
          return h('label', {
            key,
            title: unit.text,
            className: unit.selectable === true
              ? 'dsh-context-cleaner-row'
              : 'dsh-context-cleaner-row dsh-context-cleaner-row-readonly',
          }, children)
        }

        function renderSystem() {
          const system = view?.systemPrompt ?? null
          const memory = view?.memory ?? null
          if (system === null && memory === null) return null
          return h('div', { className: 'dsh-context-cleaner-system' },
            system === null
              ? null
              : h('div', { className: 'dsh-context-cleaner-system-head' },
                h('span', { className: 'dsh-context-cleaner-badge', 'data-kind': 'system' }, t('modal.kind.system')),
                h('span', { className: 'dsh-context-cleaner-system-label' }, t('modal.systemPrompt')),
                branchTurn === null ? null : h('span', { className: 'dsh-context-cleaner-tag' }, t('branch.into')),
                h('span', { className: 'dsh-context-cleaner-tokens' },
                  fmt(t('modal.tokens'), { tokens: core.formatTokens(system.tokens) })),
              ),
            system !== null && view.supersededSystemCount > 0
              ? h('div', { className: 'dsh-context-cleaner-superseded' },
                fmt(t('modal.systemSuperseded'), { count: view.supersededSystemCount }))
              : null,
            memory === null
              ? null
              : h('div', { className: 'dsh-context-cleaner-memory' },
                h('div', { className: 'dsh-context-cleaner-system-head' },
                  h('span', { className: 'dsh-context-cleaner-badge', 'data-kind': 'memory' }, t('modal.kind.memory')),
                  h('span', { className: 'dsh-context-cleaner-system-label' }, t('modal.memory')),
                  h('span', { className: 'dsh-context-cleaner-tokens' },
                    fmt(t('modal.memoryTokens'), {
                      tokens: core.formatTokens(memory.tokens),
                      files: memory.files.length,
                    })),
                ),
                memory.files.length === 0
                  ? null
                  : h('div', { className: 'dsh-context-cleaner-memory-files' }, memory.files.join(', ')),
              ),
          )
        }

        /** One merged row per turn in simple mode: the question and its reply are removed together. */
        function renderGroupRow(turn, key, locked = false) {
          const group = core.groupTurnUnits(turn)
          const checked = group.ids.length > 0 && group.ids.every(id => selected.has(id))
          const disabled = locked || group.selectable !== true
          const meta = []
          if (group.stepCount > 1) meta.push(fmt(t('modal.steps'), { count: group.stepCount }))
          if (group.toolCount > 0) meta.push(fmt(t('modal.tools'), { count: group.toolCount, tokens: core.formatTokens(group.toolTokens) }))
          return h('label', {
            key,
            title: group.replyText.length === 0 ? group.text : `${group.text}\n\n${group.replyText}`,
            className: group.selectable === true
              ? 'dsh-context-cleaner-row'
              : 'dsh-context-cleaner-row dsh-context-cleaner-row-readonly',
          },
          h('input', {
            key: 'check',
            type: 'checkbox',
            className: 'dsh-context-cleaner-check',
            checked,
            disabled,
            onChange: () => setSelected(previous => core.toggleGroup(previous, group.ids)),
            'aria-label': `${t('modal.kind.group')} ${group.text}`,
          }),
          h('span', { key: 'badge', className: 'dsh-context-cleaner-badge', 'data-kind': 'group' }, t('modal.kind.group')),
          h('span', { key: 'text', className: 'dsh-context-cleaner-text' }, group.text || t('modal.emptyText')),
          h('span', { key: 'tokens', className: 'dsh-context-cleaner-tokens' },
            fmt(t('modal.tokens'), { tokens: core.formatTokens(group.tokens) })),
          group.replyText.length === 0 && meta.length === 0
            ? null
            : h('div', { key: 'reply', className: 'dsh-context-cleaner-tools' },
              group.replyText.length > 0
                ? h('span', { className: 'dsh-context-cleaner-reply' }, fmt(t('modal.replyPrefix'), { text: group.replyText }))
                : null,
              meta.length > 0 ? meta.join(' · ') : null),
          )
        }

        /** The branch entry button shown on one completed turn. */
        function renderBranchButton(turn) {
          const label = fmt(t('branch.entry'), { turn: turn.turn })
          return h('button', {
            type: 'button',
            className: 'dsh-context-cleaner-branch',
            title: label,
            'aria-label': label,
            onClick: () => setBranchTurn(turn),
          }, h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true },
            h('path', {
              d: 'M4 2v4.2a2 2 0 0 0 2 2h4.2',
              fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round',
            }),
            h('path', {
              d: 'M4 14V9.8a2 2 0 0 1 2-2h4.2',
              fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round',
            }),
            h('circle', { cx: 12.6, cy: 8.9, r: 1.6, fill: 'currentColor' })))
        }

        /** One turn block, optionally rendered as part of a branch preview. */
        function renderTurn(turn, cut = null) {
          const into = cut !== null && turn.turn <= cut.turn
          const stays = cut !== null && turn.turn > cut.turn
          let tag = null
          if (into) tag = t('branch.into')
          else if (stays) tag = t('branch.stays')
          const canBranch = cut === null && !confirming && turn.turnEndSeq !== null && !busy && !loading
          const className = [
            'dsh-context-cleaner-turn',
            into ? 'dsh-context-cleaner-turn-into' : '',
            stays ? 'dsh-context-cleaner-turn-stays' : '',
          ].filter(name => name.length > 0).join(' ')
          const rows = mode === 'simple'
            ? [renderGroupRow(turn, `turn-${turn.turn}-group`, cut !== null)]
            : turn.units.map((unit, index) =>
              renderUnit(unit, `turn-${turn.turn}-${unit.id}-${index}`, cut !== null))
          return h('section', { key: `turn-${turn.turn}`, className },
            h('header', { className: 'dsh-context-cleaner-turn-head' },
              h('span', { className: 'dsh-context-cleaner-turn-label' },
                fmt(t('modal.turnLabel'), { turn: turn.turn })),
              tag === null ? null : h('span', { className: 'dsh-context-cleaner-tag' }, tag),
              canBranch ? renderBranchButton(turn) : null,
            ),
            ...rows,
          )
        }

        /** Boundary sentence for the preview summary, or null for a middle cut. */
        function branchNoteOf(summary) {
          if (summary.lastTurn <= summary.cutTurn) return fmt(t('branch.lastTurn'), { turns: summary.lastTurn })
          if (summary.cutTurn === 1) return t('branch.onlyFirst')
          return null
        }

        /** Fixed placement outside the scrolling body: below the button in the upper half of the viewport, above it otherwise. */
        function helpPopoverStyle() {
          const rect = helpRef.current?.getBoundingClientRect?.()
          if (rect === undefined) return undefined
          const right = Math.max(8, globalThis.innerWidth - rect.right)
          return rect.top < globalThis.innerHeight / 2
            ? { position: 'fixed', top: rect.bottom + 8, right }
            : { position: 'fixed', bottom: globalThis.innerHeight - rect.top + 8, right }
        }

        /** The hover help next to "other context": what each kind is and what removal does. */
        function renderHelp() {
          const entries = core.helpEntriesFor(view?.sessionUnits ?? [])
          return h('span', {
            ref: helpRef,
            className: 'dsh-context-cleaner-help-wrap',
            onMouseEnter: () => setHelpOpen(true),
            onMouseLeave: () => setHelpOpen(false),
          },
            h('button', {
              type: 'button',
              className: 'dsh-context-cleaner-help',
              'aria-label': t('help.label'),
              'aria-describedby': 'dsh-context-cleaner-help',
              onFocus: () => setHelpOpen(true),
              onBlur: () => setHelpOpen(false),
            }, '!'),
            helpOpen
              ? h('div', {
                id: 'dsh-context-cleaner-help',
                role: 'tooltip',
                className: 'dsh-context-cleaner-popover',
                style: helpPopoverStyle(),
              },
                h('div', { className: 'dsh-context-cleaner-popover-title' }, t('help.title')),
                ...entries.map(key => h('div', { key, className: 'dsh-context-cleaner-popover-entry' },
                  h('span', { className: 'dsh-context-cleaner-badge', 'data-kind': key }, badgeOf(HELP_BADGES[key], t)),
                  h('span', null, t(`help.${key}.meaning`)),
                  h('span', { className: 'dsh-context-cleaner-popover-risk' }, t(`help.${key}.risk`)),
                )),
              )
              : null,
          )
        }

        /** The one-line header shown while previewing a cut. */
        function renderBranchPreview(cut) {
          return h('div', { className: 'dsh-context-cleaner-preview-head' },
            fmt(t('branch.previewTitle'), { turn: cut.turn }))
        }

        /** The footer that replaces removal controls while previewing a cut. */
        function renderBranchFooter(cut, busyReason) {
          const summary = core.summarizeBranch(view, cut)
          const note = branchNoteOf(summary)
          return h('footer', { className: 'dsh-context-cleaner-footer' },
            note === null ? null : h('div', { className: 'dsh-context-cleaner-branch-note' }, note),
            h('div', { className: 'dsh-context-cleaner-summary' }, fmt(t('branch.summaryNew'), {
              turn: summary.cutTurn,
              messages: summary.keptMessages,
              tokens: core.formatTokens(summary.keptTokens),
            })),
            h('div', { className: 'dsh-context-cleaner-summary' }, fmt(t('branch.summaryOld'), {
              turns: summary.lastTurn,
              tokens: core.formatTokens(summary.leftTokens),
            })),
            h('div', { className: 'dsh-context-cleaner-sensitive' }, t('branch.removedNote')),
            busy ? h('div', { className: 'dsh-context-cleaner-busy' },
              t(`modal.busy.${busyReason ?? 'running'}`)) : null,
            h('div', { className: 'dsh-context-cleaner-actions' },
              h('button', {
                type: 'button',
                className: 'dsh-context-cleaner-link',
                onClick: () => setBranchTurn(null),
                disabled: branching,
              }, t('modal.cancel')),
              h('button', {
                type: 'button',
                className: 'dsh-context-cleaner-primary',
                onClick: () => createBranch(cut),
                disabled: branching || busy,
              }, t(branching ? 'branch.creating' : 'branch.create')),
            ),
          )
        }

        /** Create the branch session at the cut and open it. */
        async function createBranch(cut) {
          if (cut.turnEndSeq === null || branchingRef.current) return
          if (typeof ctx.sessions?.fork !== 'function') {
            setError(t('branch.error.unsupported'))
            return
          }
          branchingRef.current = true
          setBranching(true)
          setError(null)
          try {
            const childId = await ctx.sessions.fork({
              sessionId,
              atSeq: cut.turnEndSeq,
              increaseTitle: true,
            })
            ctx.uiWorkspace.openSession(childId)
            close()
          } catch (error) {
            const key = core.branchErrorKey(error?.rpcError?.code)
            if (key === 'branch.error.unavailable') {
              setBranchTurn(null)
              await load()
            }
            setError(t(key))
          } finally {
            branchingRef.current = false
            setBranching(false)
          }
        }

        const trigger = h('button', {
          ref: triggerRef,
          type: 'button',
          className: 'dsh-context-cleaner-trigger',
          'aria-label': t('button.label'),
          title: t('button.label'),
          onClick: () => setOpen(true),
        }, h('svg', {
          viewBox: '0 0 24 24',
          width: 16,
          height: 16,
          'aria-hidden': true,
        },
        h('rect', { x: 3, y: 5, width: 14, height: 2.4, rx: 1.2, fill: 'currentColor' }),
        h('rect', { x: 3, y: 10.8, width: 10, height: 2.4, rx: 1.2, fill: 'currentColor' }),
        h('rect', { x: 3, y: 16.6, width: 12, height: 2.4, rx: 1.2, fill: 'currentColor' }),
        h('rect', { x: 16, y: 16.6, width: 5, height: 2.4, rx: 1.2, fill: 'currentColor' })))

        if (!open) return trigger

        const timeUnits = view === null ? [] : view.sessionUnits.filter(unit => unit.sourceKind === 'time-context')
        const foldTimes = timeUnits.length > 1
        const listedUnits = foldTimes
          ? view.sessionUnits.filter(unit => unit.sourceKind !== 'time-context')
          : (view?.sessionUnits ?? [])

        const body = view === null
          ? (loading ? h('div', { className: 'dsh-context-cleaner-loading' }, t('modal.loading')) : null)
          : h('div', { className: 'dsh-context-cleaner-body' },
            branchTurn === null ? null : renderBranchPreview(branchTurn),
            renderSystem(),
            ...renderTurnList(view.turns),
            listedUnits.length > 0 || foldTimes
              ? h('section', { className: 'dsh-context-cleaner-turn' },
                h('header', { className: 'dsh-context-cleaner-turn-head' },
                  h('span', { className: 'dsh-context-cleaner-turn-label' }, t('modal.sessionContext')),
                  renderHelp()),
                branchTurn === null ? null : h('span', { className: 'dsh-context-cleaner-tag' }, t('branch.into')),
                ...listedUnits.map((unit, index) => renderUnit(unit, `session-${unit.id}-${index}`, branchTurn !== null)),
                foldTimes
                  ? h('div', { className: 'dsh-context-cleaner-group' },
                    h('div', { className: 'dsh-context-cleaner-turn-head' },
                      h('span', { className: 'dsh-context-cleaner-turn-label' },
                        fmt(t('modal.timeGroup'), {
                          count: timeUnits.length,
                          tokens: core.formatTokens(timeUnits.reduce((sum, unit) => sum + unit.tokens, 0)),
                        })),
                      h('button', {
                        type: 'button',
                        className: 'dsh-context-cleaner-link',
                        onClick: () => setTimeOpen(value => !value),
                      }, t(timeOpen ? 'modal.collapse' : 'modal.expand')),
                    ),
                    timeOpen
                      ? timeUnits.map((unit, index) => renderUnit(unit, `time-${unit.id}-${index}`))
                      : null,
                  )
                  : null,
              )
              : null,
            core.hasManageableUnits(view)
              ? null
              : h('div', { className: 'dsh-context-cleaner-empty' }, t('modal.empty')),
          )

        /** Turns in the chosen order, with the branch cut line after the last kept turn. */
        function renderTurnList(turns) {
          const displayed = core.sortTurns(turns, order)
          const cut = branchTurn
          const cutAt = cut === null ? -1 : core.cutIndex(displayed, cut.turn)
          const items = []
          displayed.forEach((turn, index) => {
            items.push(renderTurn(turn, cut))
            if (index === cutAt) items.push(h('div', { key: 'branch-cut', className: 'dsh-context-cleaner-cut' }, t('branch.cutHere')))
          })
          return items
        }

        const modal = h('div', {
          className: 'dsh-context-cleaner-overlay',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': 'dsh-context-cleaner-title',
          onClick: (event) => {
            if (event.target !== event.currentTarget) return
            if (branchTurn !== null) {
              setBranchTurn(null)
              return
            }
            if (confirming) return
            close()
          },
        },
        h('div', { className: 'dsh-context-cleaner-panel', onClick: (event) => event.stopPropagation() },
          h('style', null, CSS),
          h('header', { className: 'dsh-context-cleaner-header' },
            h('div', null,
              h('h2', { id: 'dsh-context-cleaner-title' }, t('modal.title')),
              h('p', null, t('modal.subtitle')),
            ),
            h('div', { className: 'dsh-context-cleaner-head-actions' },
              h('div', {
                className: 'dsh-context-cleaner-segment',
                role: 'group',
                'aria-label': t('mode.hint'),
                title: t('mode.hint'),
              }, ['simple', 'full'].map(value => h('button', {
                key: value,
                type: 'button',
                'data-mode': value,
                'aria-pressed': mode === value,
                onClick: () => { if (mode !== value) setMode(value) },
              }, t(`mode.${value}`)))),
              h('button', {
                type: 'button',
                className: 'dsh-context-cleaner-sort',
                'data-order': order,
                title: t('order.hint'),
                'aria-label': t('order.hint'),
                onClick: () => setOrder(order === 'asc' ? 'desc' : 'asc'),
              }, t(order === 'asc' ? 'order.toDesc' : 'order.toAsc')),
            ),
            h('button', {
              ref: closeRef,
              type: 'button',
              className: 'dsh-context-cleaner-close',
              onClick: close,
              'aria-label': t('modal.close'),
            }, '×'),
          ),
          error !== null ? h('div', { className: 'dsh-context-cleaner-error', role: 'alert' }, error) : null,
          notice !== null ? h('div', { className: 'dsh-context-cleaner-notice', role: 'status' }, notice) : null,
          body,
          view === null
            ? null
            : branchTurn !== null
              ? renderBranchFooter(branchTurn, view.busyReason)
              : h('footer', { className: 'dsh-context-cleaner-footer' },
              h('div', { className: 'dsh-context-cleaner-summary' }, countText),
              view.removedCount > 0
                ? h('div', { className: 'dsh-context-cleaner-removed' },
                  fmt(t('modal.removedCount'), {
                    count: view.removedCount,
                    tokens: core.formatTokens(view.removedTokens),
                  }))
                : null,
              busy ? h('div', { className: 'dsh-context-cleaner-busy' },
                t(`modal.busy.${view.busyReason ?? 'running'}`)) : null,
              h('div', { className: 'dsh-context-cleaner-actions' },
                h('button', {
                  type: 'button',
                  className: 'dsh-context-cleaner-link',
                  onClick: () => { void load() },
                  disabled: loading,
                }, t('modal.refresh')),
                h('button', {
                  type: 'button',
                  className: 'dsh-context-cleaner-link',
                  onClick: close,
                }, t('modal.cancel')),
                h('button', {
                  type: 'button',
                  className: 'dsh-context-cleaner-primary',
                  onClick: () => setConfirming(true),
                  disabled: !canApply,
                }, t('modal.remove')),
              ),
              h('div', { className: 'dsh-context-cleaner-sensitive' }, t('modal.sensitive')),
            ),
          confirming && branchTurn === null
            ? h('div', { className: 'dsh-context-cleaner-confirm' },
              h('div', null, t('modal.confirmTitle'), ' ', confirmText),
              removesUser
                ? h('div', { className: 'dsh-context-cleaner-confirm-warning' }, t('modal.userWarning'))
                : null,
              h('button', {
                type: 'button',
                className: 'dsh-context-cleaner-link',
                onClick: () => setConfirming(false),
              }, t('modal.cancel')),
              h('button', {
                type: 'button',
                className: 'dsh-context-cleaner-danger',
                onClick: () => { void applySelected() },
                disabled: loading,
              }, t('modal.confirm')),
            )
            : null,
        ))

        return h(React.Fragment, null, trigger, ReactDOM.createPortal(modal, document.body))
      }

      ContextCleanerButton.displayName = 'ContextCleanerButton'
      return ContextCleanerButton
    }

    return {
      inject: ['slots', 'sessions', 'uiSession', 'uiWorkspace', 'remote', 'locale'],
      async apply(ctx) {
        const core = await require.async('./client.core.js')
        ctx.effect(
          () => ctx.locale.register('contextCleaner', { zh: STRINGS.zh, en: STRINGS.en }),
          'context-cleaner: locale',
        )
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'context-cleaner',
          order: 30,
        }, createButton(ctx, core)))
      },
    }
  },
})
