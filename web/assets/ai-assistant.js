/* PAS 全站 DeepSeek + Agent Harness AI 智能工作台（多用户隔离、四边自由缩放、风格跟随主画面、历史侧栏、结果直览/分屏、指令排队与插入） */
(() => {
  'use strict';

  if (window.PAS_AI_ASSISTANT) return;

  const STORAGE_CLIENT_ID = 'pas_ai_client_id';
  const STORAGE_WIN_RECT = 'pas_ai_win_rect_v2';
  const STORAGE_PREFS = 'pas_ai_prefs_v2';

  const esc = (v) =>
    String(v ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  const genClientId = () => {
    const arr = new Uint8Array(4);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(arr);
    else for (let i = 0; i < 4; i += 1) arr[i] = Math.floor(Math.random() * 256);
    const hex = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
    return `pas-${hex}`;
  };

  const loadClientId = () => {
    try {
      const saved = String(localStorage.getItem(STORAGE_CLIENT_ID) || '').replace(/[^A-Za-z0-9_-]/g, '');
      if (saved) return saved.slice(0, 48);
      const fresh = genClientId();
      localStorage.setItem(STORAGE_CLIENT_ID, fresh);
      return fresh;
    } catch (_) {
      return genClientId();
    }
  };

  const loadJson = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  };

  const saveJson = (key, val) => {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {
      /* ignore quota */
    }
  };

  const I18N = {
    'zh-CN': {
      title: 'AI 工作台',
      btnLabel: 'AI 助手',
      modeDeepSeek: 'DeepSeek',
      modeLocal: '本地 Harness',
      ctxPrefix: '当前页',
      toolsSuffix: '工具',
      concurrency: '并发',
      sidebarToggle: '历史指令侧栏',
      histTitle: '历史指令',
      searchPh: '检索指令或结果…',
      timeAll: '全部时间',
      timeToday: '今天',
      time24h: '近 24 小时',
      time7d: '近 7 天',
      stAll: '全部状态',
      stDone: '已完成',
      stWorking: '执行中',
      stCancelled: '已中止',
      stError: '异常',
      resetFilter: '重置',
      histEmpty: '暂无匹配历史指令',
      newChat: '新对话',
      settings: '设置',
      modeDock: '右侧停靠',
      modeCenter: '居中宽屏',
      modeMax: '最大化',
      resetSize: '复位窗口',
      close: '关闭 (Esc)',
      tabLog: '日志',
      tabResult: '结果',
      tabSplit: '分屏',
      prevResult: '上一份 (Alt+←)',
      nextResult: '下一份 (Alt+→)',
      srcToggle: '源码',
      webToggle: '网页',
      copy: '复制',
      copied: '已复制',
      download: '下载',
      print: '打印/PDF',
      fullscreen: '全屏',
      exitFullscreen: '退出全屏',
      viewResult: '看结果',
      resultEmpty: '发送指令或从左侧选择历史指令后，在此纯净浏览结果报告',
      queueTitle: '等候序列',
      queueClear: '清空队列',
      queueEmptyConfirm: '确认清空全部排队中的指令？',
      steerNow: '插入当前',
      steerPending: '提交中',
      steerApplied: '已注入执行',
      steerDone: '已落实',
      moveUp: '上移',
      moveDown: '下移',
      editQueue: '编辑',
      delQueue: '删除',
      placeholder: '输入巡检、诊断或调控指令… (Enter 发送 / Shift+Enter 换行 / ↑↓ 翻历史)',
      placeholderBusy: '执行中：回车加入等候序列，或点「插入当前」实时修正当前任务…',
      send: '发送',
      enqueue: '入队',
      cancel: '中止',
      thinking: '思考链',
      logsLabel: '执行步骤',
      runningTool: '调用中…',
      approvalHead: 'Harness 高危安全门禁 · 待人工确认',
      reject: '拒绝',
      approve: '确认执行',
      approvedDone: '已批准执行',
      rejectedDone: '已拒绝取消',
      ctxFill: '填入输入框编辑重发',
      ctxOpenResult: '在结果页直览',
      ctxDelOne: '删除此条历史',
      ctxDelFiltered: '批量删除当前筛选',
      ctxClearAll: '清空全部历史',
      delOneConfirmTitle: '删除历史指令',
      delOneConfirmMsg: '确认永久删除该条历史指令及结果记录？',
      delBatchConfirmTitle: '批量删除筛选历史',
      delBatchConfirmMsg: '确认删除当前筛选命中的 {n} 条非运行中历史指令？',
      clearAllConfirmTitle: '清空全部历史指令',
      clearAllConfirmMsg: '确认清空当前工位全部历史指令？（运行中的指令将受保护保留）',
      cancelText: '取消',
      confirmDelText: '确认删除',
      emptyHead: 'DeepSeek + Agent Harness · 实时工具编排工作台',
      cfgTitle: 'DeepSeek、Harness 与工位设置',
      cfgClientId: '当前独立工位标识（Client ID，多用户隔离键）',
      cfgClientRegen: '换新工位',
      cfgClientApply: '切换工位',
      cfgApiKey: 'DeepSeek API Key（或服务端环境变量 DEEPSEEK_API_KEY）',
      cfgBaseUrl: 'API Base URL（兼容 OpenAI / DeepSeek 协议）',
      cfgModel: '推理模型',
      cfgPolicy: 'Harness 安全门禁策略',
      cfgPolicyHigh: '仅拦截高危写配置 / 控机',
      cfgPolicyAll: '拦截全部写配置、控机与触发计算',
      cfgScope: '工具装载策略',
      cfgScopeSmart: '按页面与意图智能路由',
      cfgScopeAll: '装载全部 42 个 MCP 工具',
      cfgMaxSteps: '最大自主推理步数',
      cfgSave: '保存配置',
      cfgTest: '测试连接',
      cfgClearKey: '清空已存 Key',
      cfgBack: '返回工作台',
      cfgSaved: '配置已保存',
      cfgTesting: '正在探测 DeepSeek 连通性…',
      cfgClearConfirmTitle: '清空 API Key',
      cfgClearConfirmMsg: '确认清空数据库中已保存的 DeepSeek API Key？',
    },
    'en-US': {
      title: 'AI Workbench',
      btnLabel: 'AI Assistant',
      modeDeepSeek: 'DeepSeek',
      modeLocal: 'Local Harness',
      ctxPrefix: 'Page',
      toolsSuffix: 'tools',
      concurrency: 'Active',
      sidebarToggle: 'History Sidebar',
      histTitle: 'Command History',
      searchPh: 'Search prompts or results…',
      timeAll: 'All Time',
      timeToday: 'Today',
      time24h: 'Last 24h',
      time7d: 'Last 7d',
      stAll: 'All Status',
      stDone: 'Done',
      stWorking: 'Running',
      stCancelled: 'Cancelled',
      stError: 'Error',
      resetFilter: 'Reset',
      histEmpty: 'No matching history',
      newChat: 'New',
      settings: 'Settings',
      modeDock: 'Dock Right',
      modeCenter: 'Center',
      modeMax: 'Maximize',
      resetSize: 'Reset Size',
      close: 'Close (Esc)',
      tabLog: 'Logs',
      tabResult: 'Result',
      tabSplit: 'Split',
      prevResult: 'Prev (Alt+←)',
      nextResult: 'Next (Alt+→)',
      srcToggle: 'Source',
      webToggle: 'Web',
      copy: 'Copy',
      copied: 'Copied',
      download: 'Download',
      print: 'Print/PDF',
      fullscreen: 'Fullscreen',
      exitFullscreen: 'Exit Full',
      viewResult: 'Result',
      resultEmpty: 'Send a command or select a history item to inspect the report here.',
      queueTitle: 'Queue',
      queueClear: 'Clear Queue',
      queueEmptyConfirm: 'Clear all queued commands?',
      steerNow: 'Inject Now',
      steerPending: 'Sending',
      steerApplied: 'Injected',
      steerDone: 'Applied',
      moveUp: 'Up',
      moveDown: 'Down',
      editQueue: 'Edit',
      delQueue: 'Remove',
      placeholder: 'Enter inspection, diagnosis or control command… (Enter send / ↑↓ history)',
      placeholderBusy: 'Running: Enter to queue, or click "Inject Now" to steer live…',
      send: 'Send',
      enqueue: 'Queue',
      cancel: 'Abort',
      thinking: 'Reasoning',
      logsLabel: 'Steps',
      runningTool: 'Running…',
      approvalHead: 'Harness Safety Gate · Confirmation Required',
      reject: 'Reject',
      approve: 'Confirm Execute',
      approvedDone: 'Approved',
      rejectedDone: 'Rejected',
      ctxFill: 'Load into input',
      ctxOpenResult: 'Open in Result view',
      ctxDelOne: 'Delete item',
      ctxDelFiltered: 'Delete filtered items',
      ctxClearAll: 'Clear all history',
      delOneConfirmTitle: 'Delete History',
      delOneConfirmMsg: 'Permanently delete this command and its result?',
      delBatchConfirmTitle: 'Delete Filtered History',
      delBatchConfirmMsg: 'Delete {n} non-running filtered history commands?',
      clearAllConfirmTitle: 'Clear All History',
      clearAllConfirmMsg: 'Clear all command history for this client? (Running tasks are protected)',
      cancelText: 'Cancel',
      confirmDelText: 'Delete',
      emptyHead: 'DeepSeek + Agent Harness · Live MCP Workbench',
      cfgTitle: 'DeepSeek, Harness & Client Isolation',
      cfgClientId: 'Client ID (Multi-user Isolation Key)',
      cfgClientRegen: 'New ID',
      cfgClientApply: 'Switch',
      cfgApiKey: 'DeepSeek API Key (or env DEEPSEEK_API_KEY)',
      cfgBaseUrl: 'API Base URL (OpenAI / DeepSeek compatible)',
      cfgModel: 'Model',
      cfgPolicy: 'Harness Approval Gate',
      cfgPolicyHigh: 'Gate high-risk write & control only',
      cfgPolicyAll: 'Gate all mutations & compute triggers',
      cfgScope: 'Tool Routing Scope',
      cfgScopeSmart: 'Smart page & intent routing',
      cfgScopeAll: 'Expose all 42 MCP tools',
      cfgMaxSteps: 'Max Reasoning Steps',
      cfgSave: 'Save',
      cfgTest: 'Test',
      cfgClearKey: 'Clear Key',
      cfgBack: 'Back',
      cfgSaved: 'Configuration saved',
      cfgTesting: 'Testing DeepSeek endpoint…',
      cfgClearConfirmTitle: 'Clear API Key',
      cfgClearConfirmMsg: 'Clear saved DeepSeek API Key from database?',
    },
    'ru-RU': {
      title: 'ИИ-консоль',
      btnLabel: 'ИИ-ассистент',
      modeDeepSeek: 'DeepSeek',
      modeLocal: 'Лок. Harness',
      ctxPrefix: 'Стр.',
      toolsSuffix: 'инстр.',
      concurrency: 'Активн.',
      sidebarToggle: 'История команд',
      histTitle: 'История команд',
      searchPh: 'Поиск команд и результатов…',
      timeAll: 'За всё время',
      timeToday: 'Сегодня',
      time24h: '24 часа',
      time7d: '7 дней',
      stAll: 'Все статусы',
      stDone: 'Готово',
      stWorking: 'В работе',
      stCancelled: 'Прервано',
      stError: 'Ошибка',
      resetFilter: 'Сброс',
      histEmpty: 'Нет записей истории',
      newChat: 'Новый',
      settings: 'Настройки',
      modeDock: 'Справа',
      modeCenter: 'По центру',
      modeMax: 'На весь экран',
      resetSize: 'Сбросить размер',
      close: 'Закрыть (Esc)',
      tabLog: 'Логи',
      tabResult: 'Результат',
      tabSplit: 'Сплит',
      prevResult: 'Пред. (Alt+←)',
      nextResult: 'След. (Alt+→)',
      srcToggle: 'Код',
      webToggle: 'Веб',
      copy: 'Копировать',
      copied: 'Скопировано',
      download: 'Скачать',
      print: 'Печать/PDF',
      fullscreen: 'Полный',
      exitFullscreen: 'Свернуть',
      viewResult: 'Результат',
      resultEmpty: 'Отправьте команду или выберите запись слева для просмотра отчёта.',
      queueTitle: 'Очередь',
      queueClear: 'Очистить',
      queueEmptyConfirm: 'Очистить всю очередь команд?',
      steerNow: 'Вставить сейчас',
      steerPending: 'Отправка',
      steerApplied: 'Внедрено',
      steerDone: 'Выполнено',
      moveUp: 'Вверх',
      moveDown: 'Вниз',
      editQueue: 'Изм.',
      delQueue: 'Удал.',
      placeholder: 'Введите команду… (Enter — отправить / ↑↓ история)',
      placeholderBusy: 'В работе: Enter — в очередь, или «Вставить сейчас»…',
      send: 'Отправить',
      enqueue: 'В очередь',
      cancel: 'Прервать',
      thinking: 'Размышления',
      logsLabel: 'Шаги',
      runningTool: 'Выполнение…',
      approvalHead: 'Защита Harness · Требуется подтверждение',
      reject: 'Отклонить',
      approve: 'Подтвердить',
      approvedDone: 'Выполнено',
      rejectedDone: 'Отклонено',
      ctxFill: 'Вставить в поле ввода',
      ctxOpenResult: 'Открыть результат',
      ctxDelOne: 'Удалить запись',
      ctxDelFiltered: 'Удалить отфильтрованные',
      ctxClearAll: 'Очистить всю историю',
      delOneConfirmTitle: 'Удалить запись',
      delOneConfirmMsg: 'Удалить выбранную команду и её результат?',
      delBatchConfirmTitle: 'Массовое удаление',
      delBatchConfirmMsg: 'Удалить {n} завершённых команд по текущему фильтру?',
      clearAllConfirmTitle: 'Очистить историю',
      clearAllConfirmMsg: 'Очистить всю историю текущего клиента? (Активные задачи защищены)',
      cancelText: 'Отмена',
      confirmDelText: 'Удалить',
      emptyHead: 'DeepSeek + Agent Harness · Рабочая консоль MCP',
      cfgTitle: 'Настройки DeepSeek, Harness и клиента',
      cfgClientId: 'Идентификатор клиента (Client ID, изоляция пользователей)',
      cfgClientRegen: 'Новый ID',
      cfgClientApply: 'Применить',
      cfgApiKey: 'DeepSeek API Key (или DEEPSEEK_API_KEY)',
      cfgBaseUrl: 'API Base URL',
      cfgModel: 'Модель',
      cfgPolicy: 'Политика подтверждения Harness',
      cfgPolicyHigh: 'Только высокий риск (запись / управление)',
      cfgPolicyAll: 'Все изменения и расчёты',
      cfgScope: 'Область инструментов',
      cfgScopeSmart: 'Умный выбор по странице и запросу',
      cfgScopeAll: 'Все 42 инструмента MCP',
      cfgMaxSteps: 'Макс. шагов',
      cfgSave: 'Сохранить',
      cfgTest: 'Проверить',
      cfgClearKey: 'Очистить ключ',
      cfgBack: 'Назад',
      cfgSaved: 'Сохранено',
      cfgTesting: 'Проверка подключения…',
      cfgClearConfirmTitle: 'Очистить ключ',
      cfgClearConfirmMsg: 'Удалить сохранённый DeepSeek API Key?',
    },
  };

  const QUICK_PROMPTS = {
    se: [
      '巡检当前状态估计收敛率、残差均值与全部坏数据清单',
      '分析坏量测主要集中在哪些设备并给出转伪量测建议',
      '汇总 SE→LF→CA→EW 四库健康状态与最近执行周期',
    ],
    lf: [
      '分析当前在线潮流全网网损、最薄弱电压节点与最重载支路',
      '列出当前启用的潮流方式覆写并评估越限裕度',
      '联动核查潮流收敛结果与静态安全风险',
    ],
    ca: [
      '排查当前 N-1 静态安全越限风险清单与电网健康评分',
      '分析高风险预想故障对热电耦合与供电可靠性的影响',
      '结合静态安全风险生成待审批能量调度建议草案',
    ],
    ew: [
      '汇报未来 24h 绿电维生时长、储氢与 CHP 采暖耦合余量',
      '分析当前南极气象耦合折减对风机与光伏出力的影响',
      '结合 24h 预警风险生成待确认的调度指令草案',
    ],
    dispatch: [
      '汇总当前 AGC/能量调度运行模式、待审批工单与闭锁状态',
      '根据最新 CA 与 EW 风险评估是否需要生成新的调控草案',
      '核查未来 24h 储氢与柴发备用裕度',
    ],
    templates: [
      '列出典型日模板库清单与当前演练锁状态',
      '分析极寒暴风雪典型日与实时工况的绿电维生差距',
      '汇总当前全站在线分析流水线状态',
    ],
    overview: [
      '全站快速体检：汇总 SE/LF/CA/EW 状态、24h 氢热维生与四库健康',
      '排查当前最高优先级越限风险与待审批调度指令',
      '查询储氢、CHP 热电耦合与南极气象耦合折减情况',
    ],
  };

  const getLang = () => {
    const l = (window.PAS_I18N && window.PAS_I18N.getLang && window.PAS_I18N.getLang())
      || document.documentElement.lang || 'zh-CN';
    if (I18N[l]) return l;
    if (l.startsWith('en')) return 'en-US';
    if (l.startsWith('ru')) return 'ru-RU';
    return 'zh-CN';
  };
  const tr = (key) => (I18N[getLang()] || I18N['zh-CN'])[key] || I18N['zh-CN'][key] || key;

  const inferDomain = () => {
    const p = (location.pathname || '').toLowerCase();
    if (p.includes('/se-') || p.endsWith('/measurements.html')) return 'se';
    if (p.includes('/lf-') || p.includes('/analysis/lf')) return 'lf';
    if (p.includes('/ca-') || p.includes('/analysis/ca') || p.endsWith('/limits.html')) return 'ca';
    if (p.includes('/dispatch')) return 'dispatch';
    if (p.includes('/templates')) return 'templates';
    if (p.includes('/ew-')) return 'ew';
    return 'overview';
  };

  const fmtTime = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(11, 19);
    const pad = (n) => String(n).padStart(2, '0');
    const now = new Date();
    const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    if (sameDay) return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const extractHtmlArtifact = (mdText) => {
    const raw = String(mdText || '').trim();
    if (!raw) return null;
    if (/^\s*(?:<!doctype\s+html|<html[\s>])/i.test(raw)) return raw;
    const m = raw.match(/```(?:html|htm)\s*\n([\s\S]*?)```/i);
    if (m && m[1] && /<(?:html|body|div|table|svg|section|style|script)\b/i.test(m[1])) {
      return m[1].trim();
    }
    return null;
  };

  /* 收集当前主画面计算后的主题 CSS 变量，用于同步至结果页内嵌 HTML iframe */
  const collectHostThemeVars = () => {
    const cs = getComputedStyle(document.documentElement);
    const keys = [
      '--bg-canvas', '--bg-surface', '--bg-subtle', '--table-stripe', '--table-hover',
      '--text-primary', '--text-secondary', '--accent', '--accent-2', '--accent-hover',
      '--accent-soft', '--border-color', '--radius-card', '--radius-btn', '--shadow-card',
      '--sem-ok', '--sem-ok-bg', '--sem-warn', '--sem-warn-bg', '--sem-danger', '--sem-danger-bg',
    ];
    const out = {};
    keys.forEach((k) => {
      const v = cs.getPropertyValue(k).trim();
      if (v) out[k] = v;
    });
    out['--bg-page'] = out['--bg-canvas'] || '#0b0f19';
    return {
      theme: document.documentElement.dataset.theme || 'ethereal-aurora',
      colorScheme: cs.colorScheme || 'dark',
      vars: out,
    };
  };

  const buildThemedIframeHtml = (htmlFragment) => {
    const pack = collectHostThemeVars();
    const cssLines = Object.entries(pack.vars).map(([k, v]) => `  ${k}: ${v};`).join('\n');
    const bridgeStyle = `<style id="pas-theme-bridge">
:root {
  color-scheme: ${pack.colorScheme};
${cssLines}
}
html, body {
  background: var(--bg-canvas, #0b0f19) !important;
  color: var(--text-primary, #f1f5f9) !important;
  font-family: "Inter", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  margin: 0;
  padding: 12px 14px;
}
table { border-collapse: collapse; width: 100%; }
th, td { border: 1px solid var(--border-color, rgba(148,163,184,0.25)); padding: 5px 8px; vertical-align: middle; }
th { background: var(--bg-subtle, rgba(30,41,59,0.5)); }
a { color: var(--accent, #38bdf8); }
</style>
<script>
window.addEventListener('message', function(ev) {
  if (!ev.data || ev.data.type !== 'pas-theme-sync') return;
  var root = document.documentElement;
  if (ev.data.theme) root.setAttribute('data-theme', ev.data.theme);
  if (ev.data.colorScheme) root.style.colorScheme = ev.data.colorScheme;
  var vars = ev.data.vars || {};
  Object.keys(vars).forEach(function(k) { root.style.setProperty(k, vars[k]); });
});
<\/script>`;
    if (/<\/head>/i.test(htmlFragment)) {
      return htmlFragment.replace(/<\/head>/i, `${bridgeStyle}\n</head>`);
    }
    if (/<html[\s>]/i.test(htmlFragment)) {
      return htmlFragment.replace(/<html([^>]*)>/i, `<html$1><head>${bridgeStyle}</head>`);
    }
    return `<!doctype html><html data-theme="${esc(pack.theme)}"><head><meta charset="utf-8">${bridgeStyle}</head><body>${htmlFragment}</body></html>`;
  };

  /* 轻量高密度 Markdown 渲染（支持表格、标题、列表、引用、代码块、站内路径链接与设备画像点击） */
  const renderMarkdown = (raw) => {
    const text = String(raw || '').replace(/\r\n/g, '\n');
    const codeBlocks = [];
    let work = text.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, body) => {
      const idx = codeBlocks.length;
      codeBlocks.push(`<pre><code class="lang-${esc(lang)}">${esc(body)}</code></pre>`);
      return `\u0000CB${idx}\u0000`;
    });

    const inlineFmt = (line) => {
      let s = esc(line);
      s = s.replace(/`([^`]+)`/g, (_, code) => {
        const clean = code.trim();
        if (/^\/[a-z0-9_-]+\.html(?:\?[^\s]*)?$/i.test(clean)) {
          return `<a href="${clean}" class="pas-ai-page-link">${clean}</a>`;
        }
        if (/[\u4e00-\u9fa5A-Za-z0-9]+[-_#]?\d+/.test(clean) && clean.length <= 36 && !clean.includes(' ') && !clean.startsWith('pas_')) {
          return `<code class="pas-ai-dev-link" data-dev-name="${clean}" title="点击查看设备 360° 画像">${clean}</code>`;
        }
        return `<code>${clean}</code>`;
      });
      s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      s = s.replace(/\[([^\]]+)\]\((\/[a-z0-9/_-]+\.html(?:\?[^)]*)?)\)/gi, '<a href="$2">$1</a>');
      return s;
    };

    const lines = work.split('\n');
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const ln = lines[i];
      if (!ln.trim()) { i += 1; continue; }
      if (/^\u0000CB\d+\u0000$/.test(ln.trim())) {
        const idx = Number(ln.trim().slice(3, -1));
        out.push(codeBlocks[idx] || '');
        i += 1;
        continue;
      }
      // 表格
      if (ln.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
        const parseRow = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        const head = parseRow(ln);
        i += 2;
        const bodyRows = [];
        while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
          bodyRows.push(parseRow(lines[i]));
          i += 1;
        }
        const ths = head.map((c) => `<th>${inlineFmt(c)}</th>`).join('');
        const trs = bodyRows.map((r) => `<tr>${head.map((_, ci) => `<td>${inlineFmt(r[ci] ?? '')}</td>`).join('')}</tr>`).join('');
        out.push(`<table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`);
        continue;
      }
      const hm = ln.match(/^(#{1,4})\s+(.*)$/);
      if (hm) {
        const lvl = hm[1].length;
        out.push(`<h${lvl}>${inlineFmt(hm[2])}</h${lvl}>`);
        i += 1;
        continue;
      }
      if (/^\s*>\s?/.test(ln)) {
        const qLines = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          qLines.push(inlineFmt(lines[i].replace(/^\s*>\s?/, '')));
          i += 1;
        }
        out.push(`<blockquote>${qLines.join('<br>')}</blockquote>`);
        continue;
      }
      if (/^\s*[-*•]\s+/.test(ln)) {
        const items = [];
        while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
          items.push(`<li>${inlineFmt(lines[i].replace(/^\s*[-*•]\s+/, ''))}</li>`);
          i += 1;
        }
        out.push(`<ul>${items.join('')}</ul>`);
        continue;
      }
      if (/^\s*\d+\.\s+/.test(ln)) {
        const items = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          items.push(`<li>${inlineFmt(lines[i].replace(/^\s*\d+\.\s+/, ''))}</li>`);
          i += 1;
        }
        out.push(`<ol>${items.join('')}</ol>`);
        continue;
      }
      const pLines = [];
      while (
        i < lines.length && lines[i].trim()
        && !/^(#{1,4}\s|>\s?|[-*•]\s+|\d+\.\s+|\u0000CB\d+\u0000$)/.test(lines[i])
        && !(lines[i].includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1]))
      ) {
        pLines.push(inlineFmt(lines[i]));
        i += 1;
      }
      out.push(`<p>${pLines.join('<br>')}</p>`);
    }
    return out.join('');
  };

  /* 高亮关键词 */
  const highlightEsc = (text, kw) => {
    const raw = String(text || '');
    const k = String(kw || '').trim();
    if (!k) return esc(raw);
    const low = raw.toLowerCase();
    const kl = k.toLowerCase();
    let idx = 0;
    let res = '';
    while (idx < raw.length) {
      const hit = low.indexOf(kl, idx);
      if (hit < 0) {
        res += esc(raw.slice(idx));
        break;
      }
      res += esc(raw.slice(idx, hit)) + `<mark>${esc(raw.slice(hit, hit + k.length))}</mark>`;
      idx = hit + k.length;
    }
    return res;
  };

  const savedPrefs = loadJson(STORAGE_PREFS, {});
  const state = {
    clientId: loadClientId(),
    open: false,
    winMode: savedPrefs.winMode || 'dock', // dock | center | max
    viewMode: savedPrefs.viewMode || 'split', // log | result | split
    sidebarOpen: savedPrefs.sidebarOpen !== false,
    sidebarWidth: Math.max(196, Math.min(380, Number(savedPrefs.sidebarWidth || 244))),
    splitPct: Math.max(26, Math.min(72, Number(savedPrefs.splitPct || 44))),
    settingsOpen: false,
    resultFullscreen: false,
    resultShowSource: false,
    status: null,
    sessionId: null,
    commands: [],
    selectedRunId: null,
    filterKeyword: '',
    filterTime: 'all', // all | today | 24h | 7d
    filterStatus: 'all', // all | done | working | cancelled | error
    queue: [], // [{ id, text }]
    queueCollapsed: false,
    streaming: false,
    activeRunId: null,
    abortCtrl: null,
    inputHistory: [],
    inputHistIdx: -1,
    pendingApprovals: {},
    dragQueueIdx: -1,
  };

  let rootEl = null;
  let modalEl = null;
  let backdropEl = null;
  let ctxMenuEl = null;
  let confirmEl = null;
  let resizeObs = null;

  const persistPrefs = () => {
    saveJson(STORAGE_PREFS, {
      winMode: state.winMode,
      viewMode: state.viewMode,
      sidebarOpen: state.sidebarOpen,
      sidebarWidth: state.sidebarWidth,
      splitPct: state.splitPct,
    });
  };

  /* 统一带多用户隔离头的 API 请求 */
  const apiFetch = (url, opts = {}) => {
    const headers = Object.assign({ 'X-PAS-Client-Id': state.clientId }, opts.headers || {});
    return fetch(url, Object.assign({}, opts, { headers }));
  };

  /* ==================== 窗口尺寸、位置与 8 向缩放 ==================== */
  const defaultRectForMode = (mode) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (mode === 'center') {
      const w = Math.min(1120, Math.max(640, Math.round(vw * 0.80)));
      const h = Math.min(820, Math.max(480, Math.round(vh * 0.84)));
      return {
        left: Math.max(10, Math.round((vw - w) / 2)),
        top: Math.max(10, Math.round((vh - h) / 2)),
        width: w,
        height: h,
      };
    }
    // dock 右侧宽屏停靠（默认宽屏三栏并排，绝不触发浮层遮挡主区）
    const w = Math.min(1060, Math.max(840, Math.round(vw * 0.68)));
    const h = Math.max(480, vh - 70);
    return {
      left: Math.max(10, vw - w - 12),
      top: 56,
      width: Math.min(w, vw - 20),
      height: h,
    };
  };

  const clampRect = (r) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const minW = Math.min(540, vw - 16);
    const minH = Math.min(400, vh - 16);
    const width = Math.max(minW, Math.min(vw - 12, Math.round(r.width)));
    const height = Math.max(minH, Math.min(vh - 12, Math.round(r.height)));
    const left = Math.max(6, Math.min(vw - width - 6, Math.round(r.left)));
    const top = Math.max(6, Math.min(vh - height - 6, Math.round(r.top)));
    return { left, top, width, height };
  };

  const applyWindowRect = (rect, persist = false) => {
    if (!modalEl || state.winMode === 'max') return;
    const c = clampRect(rect);
    modalEl.style.left = `${c.left}px`;
    modalEl.style.top = `${c.top}px`;
    modalEl.style.width = `${c.width}px`;
    modalEl.style.height = `${c.height}px`;
    if (persist) saveJson(STORAGE_WIN_RECT, c);
    updateResponsiveLayout();
  };

  const restoreWindowRect = (forceDefault = false) => {
    if (!modalEl) return;
    modalEl.classList.remove('mode-dock', 'mode-center', 'mode-max');
    modalEl.classList.add(`mode-${state.winMode}`);
    if (backdropEl) {
      backdropEl.classList.remove('mode-dock', 'mode-center', 'mode-max');
      backdropEl.classList.add(`mode-${state.winMode}`);
    }
    if (state.winMode === 'max') {
      updateResponsiveLayout();
      return;
    }
    const saved = !forceDefault ? loadJson(STORAGE_WIN_RECT, null) : null;
    if (saved && typeof saved.width === 'number' && typeof saved.height === 'number') {
      applyWindowRect(saved, false);
    } else {
      applyWindowRect(defaultRectForMode(state.winMode), false);
    }
  };

  let lastOverlayMode = false;
  const updateResponsiveLayout = () => {
    if (!modalEl) return;
    const ws = modalEl.querySelector('.pas-ai-workspace');
    if (!ws) return;
    const w = modalEl.getBoundingClientRect().width || window.innerWidth;
    const overlay = w < 780;
    if (overlay && !lastOverlayMode && state.sidebarOpen) {
      // 从宽屏缩窄到悬浮侧栏区间时，自动收起侧栏避免遮挡主区
      state.sidebarOpen = false;
    }
    lastOverlayMode = overlay;
    ws.classList.toggle('sb-overlay', overlay);
    ws.classList.toggle('sb-collapsed', !state.sidebarOpen);
    // 窗口过窄时分屏自动让位为当前单页，避免双栏挤压
    if (state.viewMode === 'split' && w < 720) {
      const st = modalEl.querySelector('.pas-ai-stage');
      if (st) {
        st.classList.remove('view-split');
        st.classList.add('view-log');
      }
    } else {
      syncStageViewClass();
    }
    requestAnimationFrame(updateSidebarIndicator);
  };

  /* 主题化内置模态确认框（默认聚焦安全取消项） */
  const showConfirm = ({ title, message, confirmLabel, danger = true }) =>
    new Promise((resolve) => {
      if (confirmEl) confirmEl.remove();
      const mask = document.createElement('div');
      mask.className = 'pas-ai-confirm-mask';
      mask.innerHTML = `
        <div class="pas-ai-confirm-card" role="dialog" aria-modal="true">
          <div class="pas-ai-confirm-title">${esc(title)}</div>
          <div class="pas-ai-confirm-msg">${esc(message)}</div>
          <div class="pas-ai-confirm-btns">
            <button type="button" class="pas-ai-btn" data-act="cancel">${esc(tr('cancelText'))}</button>
            <button type="button" class="pas-ai-btn ${danger ? 'danger' : 'primary'}" data-act="ok">${esc(confirmLabel || tr('confirmDelText'))}</button>
          </div>
        </div>
      `;
      const finish = (val) => {
        mask.remove();
        confirmEl = null;
        resolve(val);
      };
      mask.addEventListener('click', (e) => {
        if (e.target === mask) finish(false);
        const btn = e.target.closest('button[data-act]');
        if (!btn) return;
        finish(btn.dataset.act === 'ok');
      });
      mask.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
      });
      (rootEl || document.body).appendChild(mask);
      confirmEl = mask;
      const cancelBtn = mask.querySelector('button[data-act="cancel"]');
      if (cancelBtn) cancelBtn.focus();
    });

  /* 关闭右键菜单 */
  const closeCtxMenu = () => {
    if (ctxMenuEl) {
      ctxMenuEl.remove();
      ctxMenuEl = null;
    }
  };

  /* ==================== 数据过滤、索引与同步 ==================== */
  const getFilteredCommands = () => {
    const kw = state.filterKeyword.trim().toLowerCase();
    const st = state.filterStatus;
    const tf = state.filterTime;
    const now = Date.now();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    return state.commands.filter((c) => {
      if (st !== 'all' && String(c.status || '').toLowerCase() !== st) return false;
      if (tf !== 'all') {
        const ts = Date.parse(c.created_at || '');
        if (!Number.isNaN(ts)) {
          if (tf === 'today' && ts < todayStart.getTime()) return false;
          if (tf === '24h' && now - ts > 86400_000) return false;
          if (tf === '7d' && now - ts > 7 * 86400_000) return false;
        }
      }
      if (kw) {
        const steers = (c.steers || []).map((s) => s.text || '').join(' ');
        const hay = `${c.prompt || ''} ${steers} ${c.reply || ''} ${c.reply_preview || ''}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  };

  const getCommandById = (runId) => state.commands.find((c) => c.run_id === runId) || null;

  const upsertCommand = (patch) => {
    if (!patch || !patch.run_id) return null;
    const idx = state.commands.findIndex((c) => c.run_id === patch.run_id);
    if (idx >= 0) {
      state.commands[idx] = Object.assign({}, state.commands[idx], patch);
      return state.commands[idx];
    }
    const fresh = Object.assign(
      {
        run_id: patch.run_id,
        session_id: state.sessionId || '',
        prompt: '',
        status: 'working',
        mode: state.status?.mode || 'local_harness',
        model: state.status?.model || 'deepseek-chat',
        reply: '',
        reasoning: '',
        tool_trace: [],
        logs: [],
        steers: [],
        progress: 6,
        created_at: new Date().toISOString(),
      },
      patch
    );
    state.commands.unshift(fresh);
    return fresh;
  };

  const refreshStatusAndCommands = async () => {
    try {
      const [stRes, cmdRes] = await Promise.all([
        apiFetch('/api/ai/status').then((r) => r.json()),
        apiFetch('/api/ai/commands?limit=120').then((r) => r.json()),
      ]);
      if (stRes && stRes.ok && stRes.data) {
        state.status = stRes.data;
        if (!state.sessionId && stRes.data.sessions && stRes.data.sessions.length) {
          state.sessionId = stRes.data.sessions[0].session_id;
        }
      }
      if (cmdRes && cmdRes.ok && Array.isArray(cmdRes.data)) {
        // 保留本地流式进行中尚未落盘的活跃任务
        const liveLocal = state.activeRunId ? getCommandById(state.activeRunId) : null;
        state.commands = cmdRes.data;
        if (liveLocal && state.streaming) {
          upsertCommand(liveLocal);
        }
        if (!state.selectedRunId && state.commands.length) {
          state.selectedRunId = state.commands[0].run_id;
        } else if (state.selectedRunId && !getCommandById(state.selectedRunId)) {
          state.selectedRunId = state.commands[0]?.run_id || null;
        }
      }
      renderHeaderAndContext();
      renderSidebar();
      renderLogPane();
      renderResultPane();
      syncTriggerState();
    } catch (_) {
      /* ignore transient */
    }
  };

  /* ==================== 渲染各区域 ==================== */
  const syncTriggerState = () => {
    const isLocal = !state.status?.configured;
    document.querySelectorAll('.pas-ai-trigger-btn, .pas-ai-fab').forEach((btn) => {
      btn.classList.toggle('is-local', isLocal);
      btn.classList.toggle('is-busy', state.streaming);
      const lbl = btn.querySelector('.pas-ai-btn-text');
      if (lbl) lbl.textContent = tr('btnLabel');
    });
  };

  const renderHeaderAndContext = () => {
    if (!modalEl) return;
    const st = state.status;
    const modeBadge = modalEl.querySelector('#pas-ai-mode-badge');
    if (modeBadge) {
      const isDs = Boolean(st?.configured);
      modeBadge.textContent = isDs ? `${tr('modeDeepSeek')} · ${st.model}` : tr('modeLocal');
      modeBadge.className = `pas-ai-badge ${isDs ? 'is-ok' : 'is-warn'}`;
    }
    const concBadge = modalEl.querySelector('#pas-ai-conc-badge');
    if (concBadge && st) {
      concBadge.textContent = `${tr('concurrency')} ${st.total_active_runs ?? 0}/${st.max_concurrent_runs ?? 100}`;
      concBadge.title = `Client: ${state.clientId}`;
    }
    const toolsBadge = modalEl.querySelector('#pas-ai-tools-badge');
    if (toolsBadge && st) {
      toolsBadge.textContent = `${st.tools_count || 42} ${tr('toolsSuffix')}`;
    }
    const pagePill = modalEl.querySelector('#pas-ai-page-pill');
    if (pagePill) {
      pagePill.textContent = `${tr('ctxPrefix')}: ${location.pathname || '/'}`;
    }
    const clientPill = modalEl.querySelector('#pas-ai-client-pill');
    if (clientPill) {
      clientPill.textContent = state.clientId;
    }
    const sbBtn = modalEl.querySelector('#pas-ai-sb-toggle');
    if (sbBtn) sbBtn.classList.toggle('active', state.sidebarOpen);
  };

  const updateSidebarIndicator = () => {
    if (!modalEl) return;
    const list = modalEl.querySelector('#pas-ai-sb-list');
    const ind = modalEl.querySelector('#pas-ai-sb-indicator');
    if (!list || !ind) return;
    const sel = list.querySelector('.pas-ai-cmd-item.selected');
    if (!sel) {
      ind.style.opacity = '0';
      return;
    }
    ind.style.opacity = '1';
    ind.style.height = `${Math.max(18, sel.offsetHeight - 8)}px`;
    ind.style.transform = `translateY(${sel.offsetTop + 4}px)`;
  };

  const renderSidebar = () => {
    if (!modalEl) return;
    const list = modalEl.querySelector('#pas-ai-sb-list');
    const countEl = modalEl.querySelector('#pas-ai-sb-count');
    if (!list) return;
    const items = getFilteredCommands();
    if (countEl) countEl.textContent = `${items.length}/${state.commands.length}`;

    if (!items.length) {
      list.innerHTML = `<div id="pas-ai-sb-indicator" class="pas-ai-sb-indicator"></div><div class="pas-ai-sb-empty">${esc(tr('histEmpty'))}</div>`;
      return;
    }

    const html = items.map((c) => {
      const isSel = c.run_id === state.selectedRunId;
      const isWorking = c.status === 'working' || (state.streaming && state.activeRunId === c.run_id);
      const stCls = isWorking ? 'st-working' : `st-${c.status || 'done'}`;
      const steerCnt = (c.steers || []).length;
      const elapsed = c.elapsed_ms ? `${(Number(c.elapsed_ms) / 1000).toFixed(1)}s` : '';
      return `
        <div class="pas-ai-cmd-item ${isSel ? 'selected' : ''}" data-run-id="${esc(c.run_id)}">
          <div class="pas-ai-cmd-top">
            <span class="pas-ai-cmd-dot ${stCls}"></span>
            <div class="pas-ai-cmd-prompt">${highlightEsc(c.prompt || '(空指令)', state.filterKeyword)}</div>
          </div>
          <div class="pas-ai-cmd-meta">
            <span>${esc(fmtTime(c.created_at))}</span>
            ${elapsed ? `<span>${esc(elapsed)}</span>` : ''}
            ${steerCnt ? `<span class="pas-ai-cmd-chip">+${steerCnt}</span>` : ''}
            ${(c.tool_trace || []).length ? `<span class="pas-ai-cmd-chip">${c.tool_trace.length}T</span>` : ''}
          </div>
          <button type="button" class="pas-ai-cmd-del" data-del-id="${esc(c.run_id)}" title="${esc(tr('ctxDelOne'))}" ${isWorking ? 'disabled' : ''}>✕</button>
        </div>
      `;
    }).join('');
    list.innerHTML = `<div id="pas-ai-sb-indicator" class="pas-ai-sb-indicator"></div>${html}`;
    requestAnimationFrame(updateSidebarIndicator);
  };

  const renderStepCard = (c) => {
    const isSel = c.run_id === state.selectedRunId;
    const isWorking = c.status === 'working' || (state.streaming && state.activeRunId === c.run_id);
    const stBadge = isWorking
      ? `<span class="pas-ai-badge is-accent">${esc(tr('stWorking'))}</span>`
      : c.status === 'error'
        ? `<span class="pas-ai-badge is-danger">${esc(tr('stError'))}</span>`
        : c.status === 'cancelled'
          ? `<span class="pas-ai-badge">${esc(tr('stCancelled'))}</span>`
          : `<span class="pas-ai-badge is-ok">${esc(tr('stDone'))}</span>`;

    const pct = isWorking ? Math.max(8, Math.min(96, Number(c.progress || 15))) : 100;
    const lastLog = (c.logs && c.logs.length) ? c.logs[c.logs.length - 1].message : '';

    const steersHtml = (c.steers && c.steers.length)
      ? `<div class="pas-ai-steer-list">${c.steers.map((s) => {
          const st = s.status || 'applied';
          const lbl = st === 'pending' ? tr('steerPending') : st === 'done' ? tr('steerDone') : tr('steerApplied');
          return `<div class="pas-ai-steer-row"><span>↳ ${esc(s.text)}</span><span class="steer-tag st-${esc(st)}">${esc(lbl)}</span></div>`;
        }).join('')}</div>`
      : '';

    const thinkHtml = c.reasoning
      ? `<details class="pas-ai-thinking"><summary>${esc(tr('thinking'))}</summary><div class="pas-ai-thinking-body">${esc(c.reasoning)}</div></details>`
      : '';

    const toolsHtml = (c.tool_trace && c.tool_trace.length)
      ? `<div class="pas-ai-tools">${c.tool_trace.map((t) => {
          const cls = t.running ? 'is-run' : (t.ok === false ? 'is-err' : 'is-ok');
          const ms = t.running ? tr('runningTool') : (t.elapsed_ms != null ? `${Math.round(t.elapsed_ms)}ms` : '');
          return `<span class="pas-ai-tool-chip ${cls}" title="${esc(t.preview || JSON.stringify(t.arguments || {}))}">⚙ ${esc(t.name)} <span class="pas-ai-tool-ms">${esc(ms)}</span></span>`;
        }).join('')}</div>`
      : '';

    const logsHtml = (c.logs && c.logs.length)
      ? `<details class="pas-ai-logs-box" ${isWorking ? 'open' : ''}><summary>${esc(tr('logsLabel'))} (${c.logs.length})</summary><div class="pas-ai-log-lines">${c.logs.map((l) => `<div>[${esc(String(l.pct ?? ''))}%] ${esc(l.message || '')}</div>`).join('')}</div></details>`
      : '';

    const approvals = Object.values(state.pendingApprovals).filter((ap) => ap.run_id === c.run_id || (!ap.run_id && isSel));
    const apHtml = approvals.map((ap) => `
      <div class="pas-ai-approval" data-ap-id="${esc(ap.approval_id)}">
        <div class="pas-ai-approval-head">
          <span>⚠ ${esc(tr('approvalHead'))}</span>
          <span class="pas-ai-badge is-danger">${esc(ap.risk_badge || ap.risk_level)}</span>
        </div>
        <div>${esc(ap.summary || ap.tool_name)}</div>
        <pre class="pas-ai-approval-args">${esc(JSON.stringify(ap.arguments || {}, null, 2))}</pre>
        <div class="pas-ai-approval-btns">
          ${ap.status === 'pending'
            ? `<button type="button" class="pas-ai-btn xs" data-ap-act="reject" data-ap-id="${esc(ap.approval_id)}">${esc(tr('reject'))}</button>
               <button type="button" class="pas-ai-btn xs danger" data-ap-act="approve" data-ap-id="${esc(ap.approval_id)}">${esc(tr('approve'))}</button>`
            : `<span class="pas-ai-badge ${ap.status === 'approved' ? 'is-ok' : ''}">${esc(ap.status === 'approved' ? tr('approvedDone') : tr('rejectedDone'))}</span>`}
        </div>
      </div>
    `).join('');

    const replyHtml = c.reply
      ? `<div class="pas-ai-md">${renderMarkdown(c.reply)}</div>`
      : (isWorking ? `<div class="pas-ai-prog-wrap"><div class="pas-ai-prog-track"><div class="pas-ai-prog-fill" style="width:${pct}%"></div></div><span>${esc(lastLog || tr('stWorking'))}</span></div>` : '');

    return `
      <div class="pas-ai-step-card ${isSel ? 'is-selected' : ''} ${isWorking ? 'st-working' : ''}" data-card-run="${esc(c.run_id)}">
        <div class="pas-ai-step-head">
          <div class="pas-ai-step-prompt">${esc(c.prompt || '')}</div>
          <div class="pas-ai-step-acts">
            ${stBadge}
            <button type="button" class="pas-ai-btn xs accent-outline" data-open-res="${esc(c.run_id)}">${esc(tr('viewResult'))}</button>
          </div>
        </div>
        ${isWorking && c.reply ? `<div class="pas-ai-prog-wrap"><div class="pas-ai-prog-track"><div class="pas-ai-prog-fill" style="width:${pct}%"></div></div><span>${esc(lastLog || `${pct}%`)}</span></div>` : ''}
        ${steersHtml}
        ${thinkHtml}
        ${toolsHtml}
        ${logsHtml}
        ${apHtml}
        ${replyHtml}
      </div>
    `;
  };

  const renderLogPane = (stickBottom = false) => {
    if (!modalEl) return;
    const box = modalEl.querySelector('#pas-ai-log-scroll');
    if (!box) return;
    const items = getFilteredCommands().slice().reverse(); // 日志流按时间正序，最新在底
    if (!items.length) {
      const domain = inferDomain();
      const prompts = QUICK_PROMPTS[domain] || QUICK_PROMPTS.overview;
      box.innerHTML = `
        <div class="pas-ai-welcome">
          <div class="pas-ai-welcome-head">✦ ${esc(tr('emptyHead'))}</div>
          <div class="pas-ai-quick-grid">
            ${prompts.map((p) => `<button type="button" class="pas-ai-quick-btn" data-quick="${esc(p)}">${esc(p)}</button>`).join('')}
          </div>
        </div>
      `;
      return;
    }
    const wasNearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 64;
    box.innerHTML = items.map(renderStepCard).join('');
    if (stickBottom || wasNearBottom) {
      box.scrollTop = box.scrollHeight;
    }
  };

  const syncStageViewClass = () => {
    if (!modalEl) return;
    const st = modalEl.querySelector('.pas-ai-stage');
    if (st) {
      st.classList.remove('view-log', 'view-result', 'view-split');
      st.classList.add(`view-${state.viewMode}`);
    }
    modalEl.querySelectorAll('.pas-ai-tab[data-view]').forEach((b) => {
      b.classList.toggle('active', b.dataset.view === state.viewMode);
    });
    modalEl.classList.toggle('result-fullscreen', state.resultFullscreen);
    const fsBtn = modalEl.querySelector('#pas-ai-res-fs');
    if (fsBtn) fsBtn.textContent = state.resultFullscreen ? tr('exitFullscreen') : tr('fullscreen');
  };

  const renderResultPane = () => {
    if (!modalEl) return;
    const titleEl = modalEl.querySelector('#pas-ai-res-title');
    const bodyEl = modalEl.querySelector('#pas-ai-res-body');
    const pagerEl = modalEl.querySelector('#pas-ai-pager-label');
    const srcBtn = modalEl.querySelector('#pas-ai-res-src');
    const prevBtn = modalEl.querySelector('#pas-ai-res-prev');
    const nextBtn = modalEl.querySelector('#pas-ai-res-next');
    if (!bodyEl) return;

    const list = getFilteredCommands();
    const cur = getCommandById(state.selectedRunId) || list[0] || null;
    const idx = cur ? list.findIndex((c) => c.run_id === cur.run_id) : -1;
    if (pagerEl) pagerEl.textContent = idx >= 0 ? `${idx + 1} / ${list.length}` : '0 / 0';
    if (prevBtn) prevBtn.disabled = idx <= 0;
    if (nextBtn) nextBtn.disabled = idx < 0 || idx >= list.length - 1;

    if (!cur) {
      if (titleEl) titleEl.textContent = '—';
      if (srcBtn) srcBtn.hidden = true;
      bodyEl.classList.remove('is-iframe');
      bodyEl.innerHTML = `<div class="pas-ai-result-empty">${esc(tr('resultEmpty'))}</div>`;
      return;
    }

    if (titleEl) titleEl.textContent = cur.prompt || cur.run_id;
    const htmlArt = extractHtmlArtifact(cur.reply || '');
    if (srcBtn) {
      srcBtn.hidden = !htmlArt;
      srcBtn.textContent = state.resultShowSource ? tr('webToggle') : tr('srcToggle');
    }

    if (htmlArt && !state.resultShowSource) {
      bodyEl.classList.add('is-iframe');
      bodyEl.innerHTML = `<iframe id="pas-ai-res-iframe" class="pas-ai-result-iframe" sandbox="allow-scripts allow-same-origin allow-forms"></iframe>`;
      const ifr = bodyEl.querySelector('#pas-ai-res-iframe');
      if (ifr) ifr.srcdoc = buildThemedIframeHtml(htmlArt);
      return;
    }

    bodyEl.classList.remove('is-iframe');
    const reply = cur.reply || (cur.status === 'working' ? `⏳ ${tr('stWorking')}…` : '—');
    const steersBanner = (cur.steers && cur.steers.length)
      ? `<div class="pas-ai-steer-list" style="margin-bottom:10px">${cur.steers.map((s) => `<div class="pas-ai-steer-row"><span>↳ ${esc(s.text)}</span><span class="steer-tag st-${esc(s.status || 'done')}">${esc(s.status === 'pending' ? tr('steerPending') : s.status === 'applied' ? tr('steerApplied') : tr('steerDone'))}</span></div>`).join('')}</div>`
      : '';
    if (htmlArt && state.resultShowSource) {
      bodyEl.innerHTML = `${steersBanner}<div class="pas-ai-md"><pre><code>${esc(htmlArt)}</code></pre></div>`;
    } else {
      bodyEl.innerHTML = `${steersBanner}<div class="pas-ai-md">${renderMarkdown(reply)}</div>`;
    }
  };

  /* 同步主题到结果页内嵌 HTML iframe */
  const syncThemeToIframe = () => {
    if (!modalEl) return;
    const ifr = modalEl.querySelector('#pas-ai-res-iframe');
    if (!ifr || !ifr.contentWindow) return;
    const pack = collectHostThemeVars();
    try {
      ifr.contentWindow.postMessage({ type: 'pas-theme-sync', ...pack }, '*');
    } catch (_) {
      /* ignore */
    }
  };

  /* ==================== 等候序列（Queue）与插入当前（Steer） ==================== */
  const renderQueue = () => {
    if (!modalEl) return;
    const wrap = modalEl.querySelector('#pas-ai-queue');
    const cnt = modalEl.querySelector('#pas-ai-queue-cnt');
    const list = modalEl.querySelector('#pas-ai-queue-list');
    if (!wrap || !list) return;

    wrap.hidden = state.queue.length === 0;
    wrap.classList.toggle('collapsed', state.queueCollapsed);
    if (cnt) cnt.textContent = String(state.queue.length);

    list.innerHTML = state.queue.map((q, idx) => `
      <div class="pas-ai-q-item" draggable="true" data-q-idx="${idx}" data-q-id="${esc(q.id)}">
        <span class="pas-ai-q-grip" title="拖拽排序">⋮⋮</span>
        <span class="pas-ai-q-idx">#${idx + 1}</span>
        <span class="pas-ai-q-text" title="${esc(q.text)}">${esc(q.text)}</span>
        <div class="pas-ai-q-acts">
          ${state.streaming ? `<button type="button" class="pas-ai-btn xs accent-outline" data-q-act="steer" data-q-idx="${idx}">${esc(tr('steerNow'))}</button>` : ''}
          <button type="button" class="pas-ai-icon-btn" data-q-act="up" data-q-idx="${idx}" ${idx === 0 ? 'disabled' : ''} title="${esc(tr('moveUp'))}">↑</button>
          <button type="button" class="pas-ai-icon-btn" data-q-act="down" data-q-idx="${idx}" ${idx === state.queue.length - 1 ? 'disabled' : ''} title="${esc(tr('moveDown'))}">↓</button>
          <button type="button" class="pas-ai-icon-btn" data-q-act="edit" data-q-idx="${idx}" title="${esc(tr('editQueue'))}">✎</button>
          <button type="button" class="pas-ai-icon-btn danger" data-q-act="del" data-q-idx="${idx}" title="${esc(tr('delQueue'))}">✕</button>
        </div>
      </div>
    `).join('');
  };

  const syncComposerButtons = () => {
    if (!modalEl) return;
    const sendBtn = modalEl.querySelector('#pas-ai-send');
    const steerBtn = modalEl.querySelector('#pas-ai-steer-btn');
    const cancelBtn = modalEl.querySelector('#pas-ai-cancel-btn');
    const input = modalEl.querySelector('#pas-ai-input');
    if (sendBtn) sendBtn.textContent = state.streaming ? tr('enqueue') : tr('send');
    if (steerBtn) steerBtn.hidden = !state.streaming;
    if (cancelBtn) cancelBtn.hidden = !state.streaming;
    if (input) input.placeholder = state.streaming ? tr('placeholderBusy') : tr('placeholder');
    syncTriggerState();
    renderQueue();
  };

  /* 向当前运行中指令插入补充指令（Steer） */
  const injectSteer = async (text) => {
    const clean = String(text || '').trim();
    if (!clean) return false;
    if (!state.streaming || !state.activeRunId) {
      enqueueOrRun(clean);
      return false;
    }
    const rid = state.activeRunId;
    const rec = getCommandById(rid);
    const localEntry = { id: `st_${Date.now()}`, text: clean, status: 'pending' };
    if (rec) {
      rec.steers = [...(rec.steers || []), localEntry];
      renderLogPane(true);
      renderSidebar();
    }
    try {
      const resp = await apiFetch(`/api/ai/runs/${encodeURIComponent(rid)}/steer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean }),
      }).then((r) => r.json());
      if (resp && resp.ok && resp.data && resp.data.injected) {
        localEntry.status = 'applied';
        renderLogPane(true);
        if (state.selectedRunId === rid) renderResultPane();
        return true;
      }
      // 当前刚结束未能注入 -> 自动转普通排队执行
      if (rec) rec.steers = (rec.steers || []).filter((x) => x !== localEntry);
      enqueueOrRun(clean);
      return false;
    } catch (_) {
      localEntry.status = 'pending';
      return false;
    }
  };

  /* 中止当前执行任务 */
  const cancelActiveRun = async () => {
    if (!state.streaming) return;
    const rid = state.activeRunId;
    if (rid) {
      apiFetch(`/api/ai/runs/${encodeURIComponent(rid)}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      }).catch(() => {});
    }
    if (state.abortCtrl) {
      try { state.abortCtrl.abort(); } catch (_) {}
    }
  };

  /* ==================== SSE 流式消费与排队自动续跑 ==================== */
  const consumeSseStream = async (url, body, onEvent) => {
    const ctrl = new AbortController();
    state.abortCtrl = ctrl;
    const res = await apiFetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok || !res.body) {
      const txt = await res.text().catch(() => `HTTP ${res.status}`);
      throw new Error(txt || `HTTP ${res.status}`);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buf = '';
    let curEvent = 'message';
    let curData = [];
    const dispatch = () => {
      if (!curData.length) return;
      const joined = curData.join('\n');
      curData = [];
      let parsed = {};
      try { parsed = JSON.parse(joined); } catch (_) { parsed = { raw: joined }; }
      onEvent(curEvent, parsed);
      curEvent = 'message';
    };
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const rawLine of lines) {
        const line = rawLine.replace(/\r$/, '');
        if (!line) {
          dispatch();
        } else if (line.startsWith('event:')) {
          curEvent = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          curData.push(line.slice(5).trim());
        }
      }
    }
    dispatch();
  };

  const runPromptNow = async (promptText) => {
    const text = String(promptText || '').trim();
    if (!text) return;

    state.streaming = true;
    const tempId = `tmp_${Date.now()}`;
    state.activeRunId = tempId;
    state.selectedRunId = tempId;
    const rec = upsertCommand({
      run_id: tempId,
      session_id: state.sessionId || '',
      prompt: text,
      status: 'working',
      reply: '',
      reasoning: '',
      tool_trace: [],
      logs: [{ pct: 5, message: '提交任务至 Agent Harness…' }],
      steers: [],
      progress: 8,
      created_at: new Date().toISOString(),
    });
    syncComposerButtons();
    renderSidebar();
    renderLogPane(true);
    renderResultPane();

    let realRunId = tempId;
    try {
      await consumeSseStream(
        '/api/ai/chat/stream',
        {
          message: text,
          session_id: state.sessionId,
          page_context: {
            page_path: location.pathname || '/',
            page_title: document.title || '',
            lang: getLang(),
          },
        },
        (ev, data) => {
          if (ev === 'meta') {
            if (data.session_id) state.sessionId = data.session_id;
            if (data.run_id && data.run_id !== realRunId) {
              rec.run_id = data.run_id;
              if (state.selectedRunId === realRunId) state.selectedRunId = data.run_id;
              realRunId = data.run_id;
              state.activeRunId = realRunId;
            }
            if (data.mode) rec.mode = data.mode;
            if (data.model) rec.model = data.model;
            renderSidebar();
          } else if (ev === 'progress') {
            rec.progress = Number(data.pct || rec.progress || 20);
            rec.logs = [...(rec.logs || []), data];
            renderLogPane(true);
          } else if (ev === 'thinking') {
            rec.reasoning = (rec.reasoning || '') + String(data.text || '');
            renderLogPane(true);
          } else if (ev === 'tool_start') {
            rec.tool_trace = [...(rec.tool_trace || []), Object.assign({ running: true }, data)];
            renderLogPane(true);
          } else if (ev === 'tool_result') {
            const list = rec.tool_trace || [];
            const idx = list.findIndex((t) => t.id === data.id && t.running);
            if (idx >= 0) list[idx] = Object.assign({ running: false }, data);
            else list.push(Object.assign({ running: false }, data));
            rec.tool_trace = list;
            renderLogPane(true);
            renderSidebar();
          } else if (ev === 'steer_applied') {
            const list = rec.steers || [];
            (data.steers || []).forEach((stText) => {
              const hit = list.find((x) => x.text === stText && x.status === 'pending');
              if (hit) hit.status = 'applied';
              else if (!list.some((x) => x.text === stText)) list.push({ text: stText, status: 'applied' });
            });
            rec.steers = list;
            renderLogPane(true);
            renderSidebar();
          } else if (ev === 'approval_required') {
            state.pendingApprovals[data.approval_id] = data;
            renderLogPane(true);
          } else if (ev === 'delta') {
            rec.reply = (rec.reply || '') + String(data.text || '');
            renderLogPane(true);
            if (state.selectedRunId === rec.run_id) renderResultPane();
          } else if (ev === 'error') {
            rec.status = 'error';
            rec.reply = (rec.reply || '') + `\n⚠ ${data.error || '请求失败'}`;
          } else if (ev === 'done') {
            rec.status = data.cancelled ? 'cancelled' : (data.error ? 'error' : 'done');
            rec.elapsed_ms = data.elapsed_ms || rec.elapsed_ms;
            if (Array.isArray(data.steers) && data.steers.length) rec.steers = data.steers;
            else (rec.steers || []).forEach((s) => { if (!data.cancelled) s.status = 'done'; });
          }
        }
      );
      if (rec.status === 'working') rec.status = 'done';
    } catch (err) {
      if (err && err.name === 'AbortError') {
        rec.status = 'cancelled';
        if (!rec.reply.includes('中止')) rec.reply = `${rec.reply}\n*(已中止)*`.trim();
      } else {
        rec.status = 'error';
        rec.reply = `${rec.reply}\n⚠ ${err?.message || err}`.trim();
      }
    } finally {
      state.streaming = false;
      state.activeRunId = null;
      state.abortCtrl = null;
      syncComposerButtons();
      renderSidebar();
      renderLogPane(true);
      if (state.selectedRunId === rec.run_id) renderResultPane();
      refreshStatusAndCommands();
      // 自动出队执行下一条排队指令
      if (state.queue.length > 0) {
        const nextItem = state.queue.shift();
        renderQueue();
        if (nextItem && nextItem.text) {
          setTimeout(() => runPromptNow(nextItem.text), 140);
        }
      }
    }
  };

  const enqueueOrRun = (rawText) => {
    const text = String(rawText || '').trim();
    if (!text) return;
    if (state.inputHistory[0] !== text) {
      state.inputHistory.unshift(text);
      if (state.inputHistory.length > 40) state.inputHistory.pop();
    }
    state.inputHistIdx = -1;
    if (state.streaming) {
      state.queue.push({ id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, text });
      state.queueCollapsed = false;
      renderQueue();
      return;
    }
    runPromptNow(text);
  };

  const handleApprovalDecision = async (approvalId, approved) => {
    const ap = state.pendingApprovals[approvalId];
    if (!ap || ap.status !== 'pending') return;
    ap.status = approved ? 'approved' : 'rejected';
    renderLogPane(true);

    const rec = getCommandById(ap.run_id) || getCommandById(state.selectedRunId);
    try {
      await consumeSseStream(
        `/api/ai/approvals/${encodeURIComponent(approvalId)}/decide/stream`,
        { approved, actor: state.clientId },
        (ev, data) => {
          if (!rec) return;
          if (ev === 'tool_result') {
            rec.tool_trace = [...(rec.tool_trace || []), data];
            renderLogPane(true);
          } else if (ev === 'delta') {
            rec.reply = `${rec.reply || ''}\n${data.text || ''}`;
            renderLogPane(true);
            if (state.selectedRunId === rec.run_id) renderResultPane();
          }
        }
      );
    } catch (err) {
      if (rec) rec.reply = `${rec.reply || ''}\n⚠ ${err?.message || err}`;
    } finally {
      state.abortCtrl = null;
      refreshStatusAndCommands();
    }
  };

  /* ==================== 历史指令删除（单删 / 批量删筛选 / 清空全部） ==================== */
  const deleteCommandsWithConfirm = async (mode, singleRunId = null) => {
    let payload = null;
    let title = '';
    let message = '';
    if (mode === 'single') {
      const rec = getCommandById(singleRunId);
      if (!rec || rec.status === 'working' || (state.streaming && state.activeRunId === singleRunId)) return;
      title = tr('delOneConfirmTitle');
      message = `${tr('delOneConfirmMsg')} 「${(rec.prompt || '').slice(0, 36)}」`;
      payload = { run_ids: [singleRunId] };
    } else if (mode === 'filtered') {
      const deletable = getFilteredCommands().filter((c) => c.status !== 'working' && !(state.streaming && state.activeRunId === c.run_id));
      if (!deletable.length) return;
      title = tr('delBatchConfirmTitle');
      message = tr('delBatchConfirmMsg').replace('{n}', String(deletable.length));
      payload = { run_ids: deletable.map((c) => c.run_id) };
    } else if (mode === 'all') {
      const deletable = state.commands.filter((c) => c.status !== 'working' && !(state.streaming && state.activeRunId === c.run_id));
      if (!deletable.length) return;
      title = tr('clearAllConfirmTitle');
      message = tr('clearAllConfirmMsg');
      payload = { clear_all: true };
    }
    const ok = await showConfirm({ title, message, confirmLabel: tr('confirmDelText'), danger: true });
    if (!ok) return;
    try {
      await apiFetch('/api/ai/commands/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      await refreshStatusAndCommands();
    } catch (_) {
      /* ignore */
    }
  };

  /* 侧栏右键菜单 */
  const openSidebarContextMenu = (x, y, runId) => {
    closeCtxMenu();
    const rec = getCommandById(runId);
    const isWorking = rec && (rec.status === 'working' || (state.streaming && state.activeRunId === runId));
    const menu = document.createElement('div');
    menu.className = 'pas-ai-ctxmenu';
    menu.innerHTML = `
      <button type="button" data-act="fill" ${!rec ? 'disabled' : ''}>✎ ${esc(tr('ctxFill'))}</button>
      <button type="button" data-act="result" ${!rec ? 'disabled' : ''}>▤ ${esc(tr('ctxOpenResult'))}</button>
      <div class="pas-ai-ctxmenu-sep"></div>
      <button type="button" class="danger" data-act="delOne" ${!rec || isWorking ? 'disabled' : ''}>✕ ${esc(tr('ctxDelOne'))}</button>
      <button type="button" class="danger" data-act="delFiltered">⌫ ${esc(tr('ctxDelFiltered'))}</button>
      <button type="button" class="danger" data-act="clearAll">🗑 ${esc(tr('ctxClearAll'))}</button>
    `;
    (rootEl || document.body).appendChild(menu);
    const mw = menu.offsetWidth || 180;
    const mh = menu.offsetHeight || 160;
    menu.style.left = `${Math.min(window.innerWidth - mw - 8, Math.max(8, x))}px`;
    menu.style.top = `${Math.min(window.innerHeight - mh - 8, Math.max(8, y))}px`;
    menu.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.act;
      closeCtxMenu();
      if (act === 'fill' && rec) {
        const inp = modalEl.querySelector('#pas-ai-input');
        if (inp) { inp.value = rec.prompt || ''; inp.focus(); }
      } else if (act === 'result' && rec) {
        state.selectedRunId = rec.run_id;
        state.viewMode = 'result';
        persistPrefs();
        syncStageViewClass();
        renderSidebar();
        renderResultPane();
      } else if (act === 'delOne') {
        deleteCommandsWithConfirm('single', runId);
      } else if (act === 'delFiltered') {
        deleteCommandsWithConfirm('filtered');
      } else if (act === 'clearAll') {
        deleteCommandsWithConfirm('all');
      }
    });
    ctxMenuEl = menu;
  };

  /* ==================== 结果页工具：复制、下载、打印/PDF、翻页 ==================== */
  const stepResult = (delta) => {
    const list = getFilteredCommands();
    if (!list.length) return;
    const idx = list.findIndex((c) => c.run_id === state.selectedRunId);
    const nextIdx = Math.max(0, Math.min(list.length - 1, (idx < 0 ? 0 : idx) + delta));
    state.selectedRunId = list[nextIdx].run_id;
    state.resultShowSource = false;
    renderSidebar();
    renderLogPane(false);
    renderResultPane();
  };

  /** 兼容非 HTTPS 局域网 HTTP 与模态 dialog（Top Layer）的统一剪贴板写入。 */
  const safeCopyText = async (value) => {
    const text = String(value ?? '');
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return;
      } catch (_) { /* 回退至同步选区复制，兼容非安全上下文或权限限制 */ }
    }
    const openDialogs = document.querySelectorAll('dialog[open]');
    const host = openDialogs.length ? openDialogs[openDialogs.length - 1] : document.body;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    host.appendChild(textarea);
    textarea.focus({ preventScroll: true });
    textarea.select();
    let copied = false;
    const onCopy = (event) => {
      if (event.clipboardData) {
        event.clipboardData.setData('text/plain', text);
        event.preventDefault();
        copied = true;
      }
    };
    document.addEventListener('copy', onCopy);
    try { copied = document.execCommand('copy') || copied; } catch (_) { /* 忽略同步复制异常 */ }
    document.removeEventListener('copy', onCopy);
    textarea.remove();
    if (!copied) {
      throw new Error('浏览器拒绝访问剪贴板，请使用 Ctrl+C 手动复制');
    }
  };

  const copyCurrentResult = async () => {
    const cur = getCommandById(state.selectedRunId);
    if (!cur || !cur.reply) return;
    try {
      await safeCopyText(cur.reply);
      const btn = modalEl.querySelector('#pas-ai-res-copy');
      if (btn) {
        const old = btn.textContent;
        btn.textContent = tr('copied');
        setTimeout(() => { btn.textContent = old; }, 1200);
      }
    } catch (_) {}
  };

  const downloadCurrentResult = () => {
    const cur = getCommandById(state.selectedRunId);
    if (!cur || !cur.reply) return;
    const htmlArt = extractHtmlArtifact(cur.reply);
    const isHtml = Boolean(htmlArt);
    const content = isHtml ? buildThemedIframeHtml(htmlArt) : `# ${cur.prompt}\n\n${cur.reply}`;
    const filename = `pas-ai-${cur.run_id}.${isHtml ? 'html' : 'md'}`;
    const mime = isHtml ? 'text/html;charset=utf-8' : 'text/markdown;charset=utf-8';
    if (typeof window.scadaExportFile === 'function') {
      void window.scadaExportFile({ title: '导出 AI 分析结果', filename, content, mimeType: mime });
      return;
    }
    const blob = new Blob([content], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  };

  const printCurrentResult = () => {
    const cur = getCommandById(state.selectedRunId);
    if (!cur || !cur.reply) return;
    const htmlArt = extractHtmlArtifact(cur.reply);
    const docHtml = htmlArt
      ? buildThemedIframeHtml(htmlArt)
      : buildThemedIframeHtml(`<h1>${esc(cur.prompt)}</h1><div class="pas-ai-md">${renderMarkdown(cur.reply)}</div>`);
    const win = window.open('', '_blank', 'width=960,height=760');
    if (!win) return;
    win.document.open();
    win.document.write(docHtml);
    win.document.close();
    setTimeout(() => { try { win.focus(); win.print(); } catch (_) {} }, 250);
  };

  /* ==================== 设置面板 ==================== */
  const renderSettingsPanel = () => {
    if (!modalEl) return;
    const panel = modalEl.querySelector('#pas-ai-settings');
    if (!panel) return;
    panel.hidden = !state.settingsOpen;
    if (!state.settingsOpen) return;
    const st = state.status || {};
    panel.innerHTML = `
      <div class="pas-ai-settings-head">
        <strong>⚙ ${esc(tr('cfgTitle'))}</strong>
        <button type="button" class="pas-ai-btn xs" id="pas-ai-cfg-back">${esc(tr('cfgBack'))}</button>
      </div>
      <div class="pas-ai-form-grid">
        <div class="pas-ai-field full">
          <label>${esc(tr('cfgClientId'))}</label>
          <div style="display:flex;gap:6px">
            <input id="pas-ai-cfg-cid" type="text" value="${esc(state.clientId)}" style="flex:1;font-family:var(--ai-mono)" />
            <button type="button" class="pas-ai-btn xs" id="pas-ai-cfg-cid-regen">${esc(tr('cfgClientRegen'))}</button>
            <button type="button" class="pas-ai-btn xs accent-outline" id="pas-ai-cfg-cid-apply">${esc(tr('cfgClientApply'))}</button>
          </div>
        </div>
        <div class="pas-ai-field full">
          <label>${esc(tr('cfgApiKey'))}</label>
          <input id="pas-ai-cfg-key" type="password" autocomplete="off" placeholder="${esc(st.api_key_masked || 'sk-...')}" value="${esc(st.api_key_masked || '')}" />
        </div>
        <div class="pas-ai-field">
          <label>${esc(tr('cfgBaseUrl'))}</label>
          <input id="pas-ai-cfg-url" type="text" value="${esc(st.base_url || 'https://api.deepseek.com')}" />
        </div>
        <div class="pas-ai-field">
          <label>${esc(tr('cfgModel'))}</label>
          <select id="pas-ai-cfg-model">
            <option value="deepseek-chat" ${st.model === 'deepseek-chat' ? 'selected' : ''}>DeepSeek-V3 (deepseek-chat)</option>
            <option value="deepseek-reasoner" ${st.model === 'deepseek-reasoner' ? 'selected' : ''}>DeepSeek-R1 (deepseek-reasoner)</option>
          </select>
        </div>
        <div class="pas-ai-field">
          <label>${esc(tr('cfgPolicy'))}</label>
          <select id="pas-ai-cfg-policy">
            <option value="high_risk_only" ${st.approval_policy !== 'all_mutations' ? 'selected' : ''}>${esc(tr('cfgPolicyHigh'))}</option>
            <option value="all_mutations" ${st.approval_policy === 'all_mutations' ? 'selected' : ''}>${esc(tr('cfgPolicyAll'))}</option>
          </select>
        </div>
        <div class="pas-ai-field">
          <label>${esc(tr('cfgScope'))}</label>
          <select id="pas-ai-cfg-scope">
            <option value="smart" ${st.tool_scope !== 'all' ? 'selected' : ''}>${esc(tr('cfgScopeSmart'))}</option>
            <option value="all" ${st.tool_scope === 'all' ? 'selected' : ''}>${esc(tr('cfgScopeAll'))}</option>
          </select>
        </div>
        <div class="pas-ai-field">
          <label>${esc(tr('cfgMaxSteps'))}</label>
          <input id="pas-ai-cfg-steps" type="number" min="2" max="16" value="${esc(st.max_steps || 8)}" />
        </div>
      </div>
      <div id="pas-ai-cfg-msg" class="pas-ai-test-msg" hidden></div>
      <div class="pas-ai-settings-foot">
        <button type="button" class="pas-ai-btn xs danger" id="pas-ai-cfg-clear">${esc(tr('cfgClearKey'))}</button>
        <div style="display:flex;gap:6px">
          <button type="button" class="pas-ai-btn xs" id="pas-ai-cfg-test">${esc(tr('cfgTest'))}</button>
          <button type="button" class="pas-ai-btn xs primary" id="pas-ai-cfg-save">${esc(tr('cfgSave'))}</button>
        </div>
      </div>
    `;

    const msgBox = panel.querySelector('#pas-ai-cfg-msg');
    const setMsg = (txt, cls) => {
      msgBox.hidden = false;
      msgBox.className = `pas-ai-test-msg ${cls || ''}`;
      msgBox.textContent = txt;
    };

    panel.querySelector('#pas-ai-cfg-back').addEventListener('click', () => {
      state.settingsOpen = false;
      renderSettingsPanel();
    });
    panel.querySelector('#pas-ai-cfg-cid-regen').addEventListener('click', () => {
      panel.querySelector('#pas-ai-cfg-cid').value = genClientId();
    });
    panel.querySelector('#pas-ai-cfg-cid-apply').addEventListener('click', async () => {
      const nextId = String(panel.querySelector('#pas-ai-cfg-cid').value || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48);
      if (!nextId) return;
      state.clientId = nextId;
      try { localStorage.setItem(STORAGE_CLIENT_ID, nextId); } catch (_) {}
      state.sessionId = null;
      state.selectedRunId = null;
      await refreshStatusAndCommands();
      setMsg(`已切换至独立工位：${nextId}`, 'ok');
    });
    panel.querySelector('#pas-ai-cfg-save').addEventListener('click', async () => {
      const payload = {
        api_key: panel.querySelector('#pas-ai-cfg-key').value.trim(),
        base_url: panel.querySelector('#pas-ai-cfg-url').value.trim(),
        model: panel.querySelector('#pas-ai-cfg-model').value,
        approval_policy: panel.querySelector('#pas-ai-cfg-policy').value,
        tool_scope: panel.querySelector('#pas-ai-cfg-scope').value,
        max_steps: Number(panel.querySelector('#pas-ai-cfg-steps').value || 8),
      };
      const res = await apiFetch('/api/ai/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((r) => r.json());
      if (res && res.ok) {
        state.status = res.data;
        renderHeaderAndContext();
        setMsg(tr('cfgSaved'), 'ok');
      } else {
        setMsg(res?.error || '保存失败', 'err');
      }
    });
    panel.querySelector('#pas-ai-cfg-test').addEventListener('click', async () => {
      setMsg(tr('cfgTesting'), '');
      const payload = {
        api_key: panel.querySelector('#pas-ai-cfg-key').value.trim(),
        base_url: panel.querySelector('#pas-ai-cfg-url').value.trim(),
        model: panel.querySelector('#pas-ai-cfg-model').value,
      };
      const res = await apiFetch('/api/ai/config/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((r) => r.json());
      if (res && res.ok) {
        setMsg(`OK · ${res.data?.model || payload.model} (${res.data?.latency_ms || 0}ms)`, 'ok');
      } else {
        setMsg(res?.error || res?.data?.error || '连接失败', 'err');
      }
    });
    panel.querySelector('#pas-ai-cfg-clear').addEventListener('click', async () => {
      const ok = await showConfirm({
        title: tr('cfgClearConfirmTitle'),
        message: tr('cfgClearConfirmMsg'),
        confirmLabel: tr('confirmDelText'),
        danger: true,
      });
      if (!ok) return;
      const res = await apiFetch('/api/ai/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clear_api_key: true }),
      }).then((r) => r.json());
      if (res && res.ok) {
        state.status = res.data;
        renderHeaderAndContext();
        renderSettingsPanel();
      }
    });
  };

  /* ==================== 构建 DOM 与绑定交互 ==================== */
  const buildModal = () => {
    if (rootEl) return;
    rootEl = document.createElement('div');
    rootEl.id = 'pas-ai-root';
    rootEl.style.setProperty('--ai-sb-w', `${state.sidebarWidth}px`);
    rootEl.style.setProperty('--ai-split-w', `${state.splitPct}%`);

    backdropEl = document.createElement('div');
    backdropEl.className = 'pas-ai-backdrop';
    backdropEl.addEventListener('click', () => {
      if (state.winMode !== 'dock') closeModal();
    });

    modalEl = document.createElement('div');
    modalEl.className = 'pas-ai-modal';
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-label', tr('title'));
    modalEl.innerHTML = `
      <div class="pas-ai-rz" data-dir="n"></div>
      <div class="pas-ai-rz" data-dir="s"></div>
      <div class="pas-ai-rz" data-dir="w"></div>
      <div class="pas-ai-rz" data-dir="e"></div>
      <div class="pas-ai-rz" data-dir="nw"></div>
      <div class="pas-ai-rz" data-dir="ne"></div>
      <div class="pas-ai-rz" data-dir="sw"></div>
      <div class="pas-ai-rz" data-dir="se"></div>
      <div class="pas-ai-shell">
        <div class="pas-ai-header" id="pas-ai-drag-handle">
          <div class="pas-ai-header-left">
            <button type="button" class="pas-ai-icon-btn" id="pas-ai-sb-toggle" title="${esc(tr('sidebarToggle'))}">☰</button>
            <span class="pas-ai-title" id="pas-ai-title-txt">✦ ${esc(tr('title'))}</span>
            <span class="pas-ai-badge" id="pas-ai-mode-badge">—</span>
            <span class="pas-ai-badge" id="pas-ai-conc-badge">0/100</span>
          </div>
          <div class="pas-ai-header-actions">
            <button type="button" class="pas-ai-icon-btn" id="pas-ai-new-chat" title="${esc(tr('newChat'))}">＋</button>
            <button type="button" class="pas-ai-icon-btn" id="pas-ai-win-dock" title="${esc(tr('modeDock'))}">◧</button>
            <button type="button" class="pas-ai-icon-btn" id="pas-ai-win-center" title="${esc(tr('modeCenter'))}">▣</button>
            <button type="button" class="pas-ai-icon-btn" id="pas-ai-win-max" title="${esc(tr('modeMax'))}">⛶</button>
            <button type="button" class="pas-ai-icon-btn" id="pas-ai-open-settings" title="${esc(tr('settings'))}">⚙</button>
            <button type="button" class="pas-ai-icon-btn danger" id="pas-ai-close" title="${esc(tr('close'))}">✕</button>
          </div>
        </div>

        <div class="pas-ai-ctxbar">
          <div class="pas-ai-ctxbar-left">
            <span class="pas-ai-ctx-pill" id="pas-ai-page-pill"></span>
            <span class="pas-ai-badge is-accent" id="pas-ai-tools-badge">42</span>
          </div>
          <div class="pas-ai-ctxbar-right">
            <span class="pas-ai-ctx-pill" id="pas-ai-client-pill" title="独立多用户隔离 Client ID"></span>
          </div>
        </div>

        <div class="pas-ai-workspace">
          <div class="pas-ai-sb-scrim" id="pas-ai-sb-scrim"></div>
          <aside class="pas-ai-sidebar">
            <div class="pas-ai-sb-head">
              <span class="pas-ai-sb-title"><span id="pas-ai-hist-title">${esc(tr('histTitle'))}</span> <span class="pas-ai-sb-count" id="pas-ai-sb-count">0/0</span></span>
              <button type="button" class="pas-ai-icon-btn danger" id="pas-ai-sb-clear" title="${esc(tr('ctxClearAll'))}">🗑</button>
            </div>
            <div class="pas-ai-sb-filter">
              <div class="pas-ai-sb-search-wrap">
                <input id="pas-ai-sb-search" class="pas-ai-sb-search" type="text" placeholder="${esc(tr('searchPh'))}" />
                <button type="button" class="pas-ai-sb-search-clear" id="pas-ai-sb-search-clear" hidden>✕</button>
              </div>
              <div class="pas-ai-sb-filter-row">
                <select id="pas-ai-sb-time" class="pas-ai-select">
                  <option value="all">${esc(tr('timeAll'))}</option>
                  <option value="today">${esc(tr('timeToday'))}</option>
                  <option value="24h">${esc(tr('time24h'))}</option>
                  <option value="7d">${esc(tr('time7d'))}</option>
                </select>
                <select id="pas-ai-sb-status" class="pas-ai-select">
                  <option value="all">${esc(tr('stAll'))}</option>
                  <option value="done">${esc(tr('stDone'))}</option>
                  <option value="working">${esc(tr('stWorking'))}</option>
                  <option value="cancelled">${esc(tr('stCancelled'))}</option>
                  <option value="error">${esc(tr('stError'))}</option>
                </select>
                <button type="button" class="pas-ai-icon-btn" id="pas-ai-sb-reset" title="${esc(tr('resetFilter'))}">↺</button>
              </div>
            </div>
            <div class="pas-ai-sb-list" id="pas-ai-sb-list">
              <div id="pas-ai-sb-indicator" class="pas-ai-sb-indicator"></div>
            </div>
          </aside>
          <div class="pas-ai-sb-resizer" id="pas-ai-sb-resizer"></div>

          <section class="pas-ai-main">
            <div class="pas-ai-stage-bar">
              <div class="pas-ai-tabs" role="tablist">
                <button type="button" class="pas-ai-tab" data-view="log" id="pas-ai-tab-log">${esc(tr('tabLog'))}</button>
                <button type="button" class="pas-ai-tab" data-view="result" id="pas-ai-tab-result">${esc(tr('tabResult'))}</button>
                <button type="button" class="pas-ai-tab" data-view="split" id="pas-ai-tab-split">${esc(tr('tabSplit'))}</button>
              </div>
              <div class="pas-ai-stage-tools">
                <button type="button" class="pas-ai-icon-btn" id="pas-ai-res-prev" title="${esc(tr('prevResult'))}">◀</button>
                <span class="pas-ai-pager-label" id="pas-ai-pager-label">0 / 0</span>
                <button type="button" class="pas-ai-icon-btn" id="pas-ai-res-next" title="${esc(tr('nextResult'))}">▶</button>
                <button type="button" class="pas-ai-icon-btn" id="pas-ai-res-src" hidden>${esc(tr('srcToggle'))}</button>
                <button type="button" class="pas-ai-icon-btn" id="pas-ai-res-copy">${esc(tr('copy'))}</button>
                <button type="button" class="pas-ai-icon-btn" id="pas-ai-res-dl">${esc(tr('download'))}</button>
                <button type="button" class="pas-ai-icon-btn" id="pas-ai-res-print">${esc(tr('print'))}</button>
                <button type="button" class="pas-ai-icon-btn" id="pas-ai-res-fs">${esc(tr('fullscreen'))}</button>
              </div>
            </div>

            <div class="pas-ai-stage view-${esc(state.viewMode)}">
              <div class="pas-ai-pane-log">
                <div class="pas-ai-log-scroll" id="pas-ai-log-scroll"></div>
              </div>
              <div class="pas-ai-split-resizer" id="pas-ai-split-resizer"></div>
              <div class="pas-ai-pane-result">
                <div class="pas-ai-result-head">
                  <div class="pas-ai-result-title" id="pas-ai-res-title">—</div>
                </div>
                <div class="pas-ai-result-body" id="pas-ai-res-body"></div>
              </div>
              <div class="pas-ai-settings" id="pas-ai-settings" hidden></div>
            </div>

            <div class="pas-ai-queue" id="pas-ai-queue" hidden>
              <div class="pas-ai-queue-head" id="pas-ai-queue-head">
                <span>⏳ <span id="pas-ai-queue-title">${esc(tr('queueTitle'))}</span> (<span id="pas-ai-queue-cnt">0</span>)</span>
                <button type="button" class="pas-ai-icon-btn danger" id="pas-ai-queue-clear">${esc(tr('queueClear'))}</button>
              </div>
              <div class="pas-ai-queue-list" id="pas-ai-queue-list"></div>
            </div>

            <div class="pas-ai-composer">
              <textarea id="pas-ai-input" class="pas-ai-input" rows="1" placeholder="${esc(tr('placeholder'))}"></textarea>
              <div class="pas-ai-composer-btns">
                <button type="button" class="pas-ai-btn accent-outline" id="pas-ai-steer-btn" hidden>${esc(tr('steerNow'))}</button>
                <button type="button" class="pas-ai-btn danger" id="pas-ai-cancel-btn" hidden>${esc(tr('cancel'))}</button>
                <button type="button" class="pas-ai-btn primary" id="pas-ai-send">${esc(tr('send'))}</button>
              </div>
            </div>
          </section>
        </div>
      </div>
    `;

    rootEl.appendChild(backdropEl);
    rootEl.appendChild(modalEl);
    document.body.appendChild(rootEl);

    bindModalEvents();
    restoreWindowRect(false);
    syncStageViewClass();
    syncComposerButtons();

    if (window.ResizeObserver) {
      resizeObs = new ResizeObserver(() => updateResponsiveLayout());
      resizeObs.observe(modalEl);
    }
  };

  const bindModalEvents = () => {
    // 窗口 8 向缩放
    modalEl.querySelectorAll('.pas-ai-rz').forEach((handle) => {
      handle.addEventListener('mousedown', (e) => {
        if (state.winMode === 'max') return;
        e.preventDefault();
        e.stopPropagation();
        const dir = handle.dataset.dir;
        const startX = e.clientX;
        const startY = e.clientY;
        const r0 = modalEl.getBoundingClientRect();
        const orig = { left: r0.left, top: r0.top, width: r0.width, height: r0.height };
        modalEl.classList.add('is-resizing');
        const onMove = (ev) => {
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;
          const next = Object.assign({}, orig);
          if (dir.includes('e')) next.width = orig.width + dx;
          if (dir.includes('s')) next.height = orig.height + dy;
          if (dir.includes('w')) { next.width = orig.width - dx; next.left = orig.left + dx; }
          if (dir.includes('n')) { next.height = orig.height - dy; next.top = orig.top + dy; }
          const minW = Math.min(540, window.innerWidth - 16);
          const minH = Math.min(400, window.innerHeight - 16);
          if (next.width < minW) {
            if (dir.includes('w')) next.left = orig.left + (orig.width - minW);
            next.width = minW;
          }
          if (next.height < minH) {
            if (dir.includes('n')) next.top = orig.top + (orig.height - minH);
            next.height = minH;
          }
          applyWindowRect(next, false);
        };
        const onUp = () => {
          modalEl.classList.remove('is-resizing');
          document.removeEventListener('mousemove', onMove);
          document.removeEventListener('mouseup', onUp);
          const cur = modalEl.getBoundingClientRect();
          applyWindowRect({ left: cur.left, top: cur.top, width: cur.width, height: cur.height }, true);
        };
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
      });
    });

    // 标题栏拖动窗口移动 + 双击复位
    const dragHead = modalEl.querySelector('#pas-ai-drag-handle');
    dragHead.addEventListener('dblclick', (e) => {
      if (e.target.closest('button')) return;
      if (state.winMode === 'max') state.winMode = 'dock';
      persistPrefs();
      restoreWindowRect(true);
      try { localStorage.removeItem(STORAGE_WIN_RECT); } catch (_) {}
    });
    dragHead.addEventListener('mousedown', (e) => {
      if (e.target.closest('button') || state.winMode === 'max') return;
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      const r0 = modalEl.getBoundingClientRect();
      modalEl.classList.add('is-dragging');
      const onMove = (ev) => {
        applyWindowRect({
          left: r0.left + (ev.clientX - startX),
          top: r0.top + (ev.clientY - startY),
          width: r0.width,
          height: r0.height,
        }, false);
      };
      const onUp = () => {
        modalEl.classList.remove('is-dragging');
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        const cur = modalEl.getBoundingClientRect();
        applyWindowRect({ left: cur.left, top: cur.top, width: cur.width, height: cur.height }, true);
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });

    // 侧栏调宽轨
    const sbRz = modalEl.querySelector('#pas-ai-sb-resizer');
    sbRz.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const startX = e.clientX;
      const w0 = state.sidebarWidth;
      sbRz.classList.add('active');
      modalEl.classList.add('is-resizing');
      const onMove = (ev) => {
        state.sidebarWidth = Math.max(196, Math.min(380, Math.round(w0 + (ev.clientX - startX))));
        rootEl.style.setProperty('--ai-sb-w', `${state.sidebarWidth}px`);
      };
      const onUp = () => {
        sbRz.classList.remove('active');
        modalEl.classList.remove('is-resizing');
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        persistPrefs();
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });

    // 分屏分隔轨
    const spRz = modalEl.querySelector('#pas-ai-split-resizer');
    spRz.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const stage = modalEl.querySelector('.pas-ai-stage');
      const rect = stage.getBoundingClientRect();
      spRz.classList.add('active');
      modalEl.classList.add('is-resizing');
      const onMove = (ev) => {
        const pct = ((ev.clientX - rect.left) / Math.max(200, rect.width)) * 100;
        state.splitPct = Math.max(26, Math.min(72, Math.round(pct)));
        rootEl.style.setProperty('--ai-split-w', `${state.splitPct}%`);
      };
      const onUp = () => {
        spRz.classList.remove('active');
        modalEl.classList.remove('is-resizing');
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        persistPrefs();
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });

    // 顶栏按钮
    modalEl.querySelector('#pas-ai-sb-toggle').addEventListener('click', () => {
      state.sidebarOpen = !state.sidebarOpen;
      persistPrefs();
      renderHeaderAndContext();
      updateResponsiveLayout();
    });
    modalEl.querySelector('#pas-ai-sb-scrim').addEventListener('click', () => {
      state.sidebarOpen = false;
      persistPrefs();
      renderHeaderAndContext();
      updateResponsiveLayout();
    });
    modalEl.querySelector('#pas-ai-new-chat').addEventListener('click', () => {
      state.sessionId = null;
      const inp = modalEl.querySelector('#pas-ai-input');
      if (inp) inp.focus();
    });
    const setWinMode = (mode) => {
      state.winMode = mode;
      persistPrefs();
      restoreWindowRect(true);
    };
    modalEl.querySelector('#pas-ai-win-dock').addEventListener('click', () => setWinMode('dock'));
    modalEl.querySelector('#pas-ai-win-center').addEventListener('click', () => setWinMode('center'));
    modalEl.querySelector('#pas-ai-win-max').addEventListener('click', () => setWinMode(state.winMode === 'max' ? 'dock' : 'max'));
    modalEl.querySelector('#pas-ai-open-settings').addEventListener('click', () => {
      state.settingsOpen = !state.settingsOpen;
      renderSettingsPanel();
    });
    modalEl.querySelector('#pas-ai-close').addEventListener('click', closeModal);

    // 历史侧栏筛选与交互
    const searchInp = modalEl.querySelector('#pas-ai-sb-search');
    const searchClr = modalEl.querySelector('#pas-ai-sb-search-clear');
    searchInp.addEventListener('input', () => {
      state.filterKeyword = searchInp.value;
      searchClr.hidden = !state.filterKeyword;
      renderSidebar();
      renderLogPane(false);
      renderResultPane();
    });
    searchClr.addEventListener('click', () => {
      searchInp.value = '';
      state.filterKeyword = '';
      searchClr.hidden = true;
      renderSidebar();
      renderLogPane(false);
      renderResultPane();
    });
    modalEl.querySelector('#pas-ai-sb-time').addEventListener('change', (e) => {
      state.filterTime = e.target.value;
      renderSidebar();
      renderLogPane(false);
      renderResultPane();
    });
    modalEl.querySelector('#pas-ai-sb-status').addEventListener('change', (e) => {
      state.filterStatus = e.target.value;
      renderSidebar();
      renderLogPane(false);
      renderResultPane();
    });
    modalEl.querySelector('#pas-ai-sb-reset').addEventListener('click', () => {
      state.filterKeyword = '';
      state.filterTime = 'all';
      state.filterStatus = 'all';
      searchInp.value = '';
      searchClr.hidden = true;
      modalEl.querySelector('#pas-ai-sb-time').value = 'all';
      modalEl.querySelector('#pas-ai-sb-status').value = 'all';
      renderSidebar();
      renderLogPane(false);
      renderResultPane();
    });
    modalEl.querySelector('#pas-ai-sb-clear').addEventListener('click', () => deleteCommandsWithConfirm('all'));

    const sbList = modalEl.querySelector('#pas-ai-sb-list');
    sbList.addEventListener('click', (e) => {
      const delBtn = e.target.closest('button[data-del-id]');
      if (delBtn) {
        e.stopPropagation();
        if (!delBtn.disabled) deleteCommandsWithConfirm('single', delBtn.dataset.delId);
        return;
      }
      const item = e.target.closest('.pas-ai-cmd-item');
      if (!item) return;
      state.selectedRunId = item.dataset.runId;
      state.resultShowSource = false;
      renderSidebar();
      renderResultPane();
      renderLogPane(false);
      const card = modalEl.querySelector(`.pas-ai-step-card[data-card-run="${CSS.escape(state.selectedRunId)}"]`);
      if (card) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      const ws = modalEl.querySelector('.pas-ai-workspace');
      if (ws && ws.classList.contains('sb-overlay')) {
        state.sidebarOpen = false;
        updateResponsiveLayout();
      }
    });
    sbList.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const item = e.target.closest('.pas-ai-cmd-item');
      openSidebarContextMenu(e.clientX, e.clientY, item ? item.dataset.runId : null);
    });

    // 页签切换与结果页工具栏
    modalEl.querySelectorAll('.pas-ai-tab[data-view]').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.viewMode = tab.dataset.view;
        state.resultFullscreen = false;
        persistPrefs();
        syncStageViewClass();
        renderResultPane();
      });
    });
    modalEl.querySelector('#pas-ai-res-prev').addEventListener('click', () => stepResult(-1));
    modalEl.querySelector('#pas-ai-res-next').addEventListener('click', () => stepResult(1));
    modalEl.querySelector('#pas-ai-res-src').addEventListener('click', () => {
      state.resultShowSource = !state.resultShowSource;
      renderResultPane();
    });
    modalEl.querySelector('#pas-ai-res-copy').addEventListener('click', copyCurrentResult);
    modalEl.querySelector('#pas-ai-res-dl').addEventListener('click', downloadCurrentResult);
    modalEl.querySelector('#pas-ai-res-print').addEventListener('click', printCurrentResult);
    modalEl.querySelector('#pas-ai-res-fs').addEventListener('click', () => {
      state.resultFullscreen = !state.resultFullscreen;
      if (state.resultFullscreen && state.viewMode === 'log') state.viewMode = 'result';
      syncStageViewClass();
    });

    // 日志流区域代理点击（快捷指令 / 看结果 / 高危审批 / 设备画像）
    const logScroll = modalEl.querySelector('#pas-ai-log-scroll');
    logScroll.addEventListener('click', (e) => {
      const qBtn = e.target.closest('button[data-quick]');
      if (qBtn) {
        enqueueOrRun(qBtn.dataset.quick);
        return;
      }
      const resBtn = e.target.closest('button[data-open-res]');
      if (resBtn) {
        state.selectedRunId = resBtn.dataset.openRes;
        if (state.viewMode === 'log') state.viewMode = 'result';
        persistPrefs();
        syncStageViewClass();
        renderSidebar();
        renderResultPane();
        return;
      }
      const apBtn = e.target.closest('button[data-ap-act]');
      if (apBtn) {
        handleApprovalDecision(apBtn.dataset.apId, apBtn.dataset.apAct === 'approve');
        return;
      }
      const devEl = e.target.closest('.pas-ai-dev-link');
      if (devEl && window.PAS_KIT && typeof window.PAS_KIT.openDeviceProfile === 'function') {
        window.PAS_KIT.openDeviceProfile(devEl.dataset.devName);
        return;
      }
      const card = e.target.closest('.pas-ai-step-card');
      if (card && card.dataset.cardRun && card.dataset.cardRun !== state.selectedRunId) {
        state.selectedRunId = card.dataset.cardRun;
        renderSidebar();
        renderResultPane();
      }
    });

    // 结果区设备画像点击
    modalEl.querySelector('#pas-ai-res-body').addEventListener('click', (e) => {
      const devEl = e.target.closest('.pas-ai-dev-link');
      if (devEl && window.PAS_KIT && typeof window.PAS_KIT.openDeviceProfile === 'function') {
        window.PAS_KIT.openDeviceProfile(devEl.dataset.devName);
      }
    });

    // 底部等候序列托盘
    modalEl.querySelector('#pas-ai-queue-head').addEventListener('click', (e) => {
      if (e.target.closest('#pas-ai-queue-clear')) return;
      state.queueCollapsed = !state.queueCollapsed;
      renderQueue();
    });
    modalEl.querySelector('#pas-ai-queue-clear').addEventListener('click', async (e) => {
      e.stopPropagation();
      const ok = await showConfirm({
        title: tr('queueClear'),
        message: tr('queueEmptyConfirm'),
        confirmLabel: tr('confirmDelText'),
        danger: true,
      });
      if (!ok) return;
      state.queue = [];
      renderQueue();
    });
    const qList = modalEl.querySelector('#pas-ai-queue-list');
    qList.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-q-act]');
      if (!btn || btn.disabled) return;
      const idx = Number(btn.dataset.qIdx);
      const act = btn.dataset.qAct;
      const item = state.queue[idx];
      if (!item) return;
      if (act === 'del') {
        state.queue.splice(idx, 1);
      } else if (act === 'up' && idx > 0) {
        [state.queue[idx - 1], state.queue[idx]] = [state.queue[idx], state.queue[idx - 1]];
      } else if (act === 'down' && idx < state.queue.length - 1) {
        [state.queue[idx + 1], state.queue[idx]] = [state.queue[idx], state.queue[idx + 1]];
      } else if (act === 'edit') {
        state.queue.splice(idx, 1);
        const inp = modalEl.querySelector('#pas-ai-input');
        if (inp) { inp.value = item.text; inp.focus(); }
      } else if (act === 'steer') {
        state.queue.splice(idx, 1);
        renderQueue();
        injectSteer(item.text);
        return;
      }
      renderQueue();
    });
    // 等候序列拖拽排序
    qList.addEventListener('dragstart', (e) => {
      const row = e.target.closest('.pas-ai-q-item');
      if (!row) return;
      state.dragQueueIdx = Number(row.dataset.qIdx);
      row.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    qList.addEventListener('dragover', (e) => {
      e.preventDefault();
      const row = e.target.closest('.pas-ai-q-item');
      qList.querySelectorAll('.pas-ai-q-item').forEach((r) => r.classList.remove('drag-over'));
      if (row) row.classList.add('drag-over');
    });
    qList.addEventListener('drop', (e) => {
      e.preventDefault();
      const row = e.target.closest('.pas-ai-q-item');
      if (!row || state.dragQueueIdx < 0) return;
      const toIdx = Number(row.dataset.qIdx);
      const fromIdx = state.dragQueueIdx;
      state.dragQueueIdx = -1;
      if (fromIdx === toIdx) return;
      const [moved] = state.queue.splice(fromIdx, 1);
      state.queue.splice(toIdx, 0, moved);
      renderQueue();
    });
    qList.addEventListener('dragend', () => {
      state.dragQueueIdx = -1;
      qList.querySelectorAll('.pas-ai-q-item').forEach((r) => r.classList.remove('dragging', 'drag-over'));
    });

    // 底部输入框与操作按钮
    const inp = modalEl.querySelector('#pas-ai-input');
    const autoResizeInput = () => {
      inp.style.height = 'auto';
      inp.style.height = `${Math.min(112, Math.max(34, inp.scrollHeight))}px`;
    };
    inp.addEventListener('input', autoResizeInput);
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const v = inp.value.trim();
        if (!v) return;
        inp.value = '';
        autoResizeInput();
        enqueueOrRun(v);
      } else if (e.key === 'ArrowUp' && !inp.value.includes('\n') && inp.selectionStart === 0) {
        if (state.inputHistory.length) {
          e.preventDefault();
          state.inputHistIdx = Math.min(state.inputHistory.length - 1, state.inputHistIdx + 1);
          inp.value = state.inputHistory[state.inputHistIdx] || '';
          autoResizeInput();
        }
      } else if (e.key === 'ArrowDown' && state.inputHistIdx >= 0) {
        e.preventDefault();
        state.inputHistIdx -= 1;
        inp.value = state.inputHistIdx >= 0 ? (state.inputHistory[state.inputHistIdx] || '') : '';
        autoResizeInput();
      }
    });
    modalEl.querySelector('#pas-ai-send').addEventListener('click', () => {
      const v = inp.value.trim();
      if (!v) return;
      inp.value = '';
      autoResizeInput();
      enqueueOrRun(v);
    });
    modalEl.querySelector('#pas-ai-steer-btn').addEventListener('click', () => {
      const v = inp.value.trim();
      if (!v) return;
      inp.value = '';
      autoResizeInput();
      injectSteer(v);
    });
    modalEl.querySelector('#pas-ai-cancel-btn').addEventListener('click', cancelActiveRun);
  };

  /* ==================== 打开/关闭与快捷键 ==================== */
  const openModal = (initialPrompt = '') => {
    buildModal();
    state.open = true;
    modalEl.classList.add('open');
    backdropEl.classList.add('open');
    restoreWindowRect(false);
    refreshStatusAndCommands();
    const inp = modalEl.querySelector('#pas-ai-input');
    if (initialPrompt && inp) {
      inp.value = initialPrompt;
    }
    setTimeout(() => { if (inp) inp.focus(); }, 60);
  };

  const closeModal = () => {
    closeCtxMenu();
    if (!modalEl) return;
    state.open = false;
    state.resultFullscreen = false;
    modalEl.classList.remove('open', 'result-fullscreen');
    backdropEl.classList.remove('open');
  };

  /* 注入顶栏入口按钮（兼容 PAS 全部页面） */
  const mountTriggerButton = () => {
    const host = document.querySelector('.topbar-actions, .nav-actions, .screen-top-actions, header .actions, .header-right');
    if (host) {
      if (!host.querySelector('.pas-ai-trigger-btn')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pas-ai-trigger-btn';
        btn.innerHTML = `<span class="pas-ai-dot"></span><span class="pas-ai-btn-text">${esc(tr('btnLabel'))}</span>`;
        btn.addEventListener('click', () => (state.open ? closeModal() : openModal()));
        host.insertBefore(btn, host.firstChild);
      }
      return;
    }
    if (!document.querySelector('.pas-ai-fab')) {
      const fab = document.createElement('button');
      fab.type = 'button';
      fab.className = 'pas-ai-fab';
      fab.innerHTML = `<span class="pas-ai-dot"></span><span class="pas-ai-btn-text">${esc(tr('btnLabel'))}</span>`;
      fab.addEventListener('click', () => (state.open ? closeModal() : openModal()));
      document.body.appendChild(fab);
    }
  };

  /* 刷新三语静态文本 */
  const applyI18nLabels = () => {
    syncTriggerState();
    if (!modalEl) return;
    const setTxt = (sel, key, prefix = '') => {
      const el = modalEl.querySelector(sel);
      if (el) el.textContent = `${prefix}${tr(key)}`;
    };
    setTxt('#pas-ai-title-txt', 'title', '✦ ');
    setTxt('#pas-ai-hist-title', 'histTitle');
    setTxt('#pas-ai-tab-log', 'tabLog');
    setTxt('#pas-ai-tab-result', 'tabResult');
    setTxt('#pas-ai-tab-split', 'tabSplit');
    setTxt('#pas-ai-res-copy', 'copy');
    setTxt('#pas-ai-res-dl', 'download');
    setTxt('#pas-ai-res-print', 'print');
    setTxt('#pas-ai-queue-title', 'queueTitle');
    setTxt('#pas-ai-queue-clear', 'queueClear');
    setTxt('#pas-ai-steer-btn', 'steerNow');
    setTxt('#pas-ai-cancel-btn', 'cancel');
    const search = modalEl.querySelector('#pas-ai-sb-search');
    if (search) search.placeholder = tr('searchPh');
    renderHeaderAndContext();
    syncStageViewClass();
    syncComposerButtons();
    renderSidebar();
    renderLogPane(false);
    renderResultPane();
    if (state.settingsOpen) renderSettingsPanel();
  };

  /* 全局事件监听：主题跟随、三语切换、全局快捷键、窗口尺寸变化 */
  document.addEventListener('click', (e) => {
    if (ctxMenuEl && !e.target.closest('.pas-ai-ctxmenu')) closeCtxMenu();
  });
  window.addEventListener('keydown', (e) => {
    if (!state.open) {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'K' || e.key === 'k')) {
        e.preventDefault();
        openModal();
      }
      return;
    }
    if (e.key === 'Escape') {
      if (ctxMenuEl) { closeCtxMenu(); return; }
      if (confirmEl) return;
      if (state.resultFullscreen) { state.resultFullscreen = false; syncStageViewClass(); return; }
      if (state.settingsOpen) { state.settingsOpen = false; renderSettingsPanel(); return; }
      closeModal();
    } else if (e.altKey && e.key === 'ArrowLeft') {
      e.preventDefault();
      stepResult(-1);
    } else if (e.altKey && e.key === 'ArrowRight') {
      e.preventDefault();
      stepResult(1);
    }
  });
  window.addEventListener('resize', () => {
    if (state.open && modalEl && state.winMode !== 'max') {
      const r = modalEl.getBoundingClientRect();
      applyWindowRect({ left: r.left, top: r.top, width: r.width, height: r.height }, false);
    }
  });

  // 监听主画面主题变化（pas:theme-change + MutationObserver data-theme）
  window.addEventListener('pas:theme-change', () => setTimeout(syncThemeToIframe, 30));
  window.addEventListener('storage', (e) => {
    if (e.key && e.key.includes('theme')) setTimeout(syncThemeToIframe, 30);
    if (e.key && e.key.includes('lang')) applyI18nLabels();
  });
  window.addEventListener('pas:lang-change', applyI18nLabels);
  if (window.MutationObserver) {
    new MutationObserver(() => {
      syncThemeToIframe();
      applyI18nLabels();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'lang'] });
  }

  const init = () => {
    mountTriggerButton();
    // 后台静默探测一次状态以点亮顶栏绿/黄状态灯
    apiFetch('/api/ai/status').then((r) => r.json()).then((res) => {
      if (res && res.ok && res.data) {
        state.status = res.data;
        syncTriggerState();
      }
    }).catch(() => {});
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.PAS_AI_ASSISTANT = {
    open: openModal,
    close: closeModal,
    toggle: () => (state.open ? closeModal() : openModal()),
    ask: (prompt) => { openModal(); enqueueOrRun(prompt); },
    steer: (text) => injectSteer(text),
    cancel: () => cancelActiveRun(),
    getClientId: () => state.clientId,
    setViewMode: (m) => {
      if (['log', 'result', 'split'].includes(m)) {
        state.viewMode = m;
        persistPrefs();
        syncStageViewClass();
        renderResultPane();
      }
    },
    getState: () => ({
      open: state.open,
      clientId: state.clientId,
      winMode: state.winMode,
      viewMode: state.viewMode,
      streaming: state.streaming,
      queueLength: state.queue.length,
      commandsCount: state.commands.length,
      selectedRunId: state.selectedRunId,
    }),
  };
})();
