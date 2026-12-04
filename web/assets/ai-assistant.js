/* PAS 全站 DeepSeek + Agent Harness AI 助手弹窗（SSE 流式、42 MCP 工具轨迹、高危审批门禁、三语同步） */
(() => {
  'use strict';

  if (window.PAS_AI_ASSISTANT) return;

  const esc = (v) =>
    String(v ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  const I18N = {
    'zh-CN': {
      title: 'AI 助手',
      btnLabel: 'AI 助手',
      modeDeepSeek: 'DeepSeek',
      modeLocal: '本地 Harness',
      ctxPrefix: '当前页面',
      toolsSuffix: '个工具',
      newChat: '新对话',
      settings: 'DeepSeek 与 Harness 设置',
      dockToggle: '切换右侧停靠 / 居中宽屏',
      close: '关闭 (Esc)',
      placeholder: '输入巡检、诊断或调控指令… (Enter 发送)',
      send: '发送',
      stop: '停止',
      thinking: '思考过程',
      runningTool: '调用中…',
      approvalHead: 'Harness 高危安全门禁 · 待人工确认',
      reject: '拒绝',
      approve: '确认执行',
      approvedDone: '已批准执行',
      rejectedDone: '已拒绝取消',
      copy: '复制',
      copied: '已复制',
      delSession: '删除当前会话',
      delConfirm: '确认删除当前对话记录？',
      emptyHead: 'DeepSeek + Agent Harness · 实时工具编排',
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
      cfgBack: '返回对话',
      cfgSaved: '配置已保存',
      cfgTesting: '正在探测 DeepSeek 连通性…',
      cfgClearConfirm: '确认清空数据库中已保存的 DeepSeek API Key？',
    },
    'en-US': {
      title: 'AI Assistant',
      btnLabel: 'AI Assistant',
      modeDeepSeek: 'DeepSeek',
      modeLocal: 'Local Harness',
      ctxPrefix: 'Page',
      toolsSuffix: 'tools',
      newChat: 'New Chat',
      settings: 'DeepSeek & Harness Settings',
      dockToggle: 'Toggle Dock / Center',
      close: 'Close (Esc)',
      placeholder: 'Ask for inspection, diagnosis or dispatch… (Enter)',
      send: 'Send',
      stop: 'Stop',
      thinking: 'Reasoning',
      runningTool: 'Running…',
      approvalHead: 'Harness Safety Gate · Confirmation Required',
      reject: 'Reject',
      approve: 'Confirm Execute',
      approvedDone: 'Approved',
      rejectedDone: 'Rejected',
      copy: 'Copy',
      copied: 'Copied',
      delSession: 'Delete session',
      delConfirm: 'Delete current conversation?',
      emptyHead: 'DeepSeek + Agent Harness · Live MCP Orchestration',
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
      cfgTest: 'Test Connection',
      cfgClearKey: 'Clear Saved Key',
      cfgBack: 'Back to Chat',
      cfgSaved: 'Configuration saved',
      cfgTesting: 'Testing DeepSeek endpoint…',
      cfgClearConfirm: 'Clear saved DeepSeek API Key?',
    },
    'ru-RU': {
      title: 'ИИ-ассистент',
      btnLabel: 'ИИ-ассистент',
      modeDeepSeek: 'DeepSeek',
      modeLocal: 'Локальный Harness',
      ctxPrefix: 'Страница',
      toolsSuffix: 'инстр.',
      newChat: 'Новый чат',
      settings: 'Настройки DeepSeek и Harness',
      dockToggle: 'Сбоку / по центру',
      close: 'Закрыть (Esc)',
      placeholder: 'Запросите осмотр, диагностику, прогноз H2-ТЭЦ или черновик команды…',
      send: 'Отправить',
      stop: 'Стоп',
      thinking: 'Ход мыслей',
      runningTool: 'Выполнение…',
      approvalHead: 'Защита Harness · Требуется подтверждение',
      reject: 'Отклонить',
      approve: 'Подтвердить',
      approvedDone: 'Выполнено',
      rejectedDone: 'Отклонено',
      copy: 'Копировать',
      copied: 'Скопировано',
      delSession: 'Удалить чат',
      delConfirm: 'Удалить текущий диалог?',
      emptyHead: 'DeepSeek + Agent Harness · Оркестрация MCP',
      cfgApiKey: 'DeepSeek API Key (или DEEPSEEK_API_KEY)',
      cfgBaseUrl: 'API Base URL (OpenAI / DeepSeek)',
      cfgModel: 'Модель',
      cfgPolicy: 'Политика подтверждений',
      cfgPolicyHigh: 'Только опасная запись и управление',
      cfgPolicyAll: 'Все изменения и расчёты',
      cfgScope: 'Набор инструментов',
      cfgScopeSmart: 'Умный подбор по странице',
      cfgScopeAll: 'Все 42 инструмента MCP',
      cfgMaxSteps: 'Макс. шагов рассуждения',
      cfgSave: 'Сохранить',
      cfgTest: 'Проверить связь',
      cfgClearKey: 'Очистить ключ',
      cfgBack: 'К диалогу',
      cfgSaved: 'Настройки сохранены',
      cfgTesting: 'Проверка подключения DeepSeek…',
      cfgClearConfirm: 'Очистить сохранённый DeepSeek API Key?',
    },
  };

  function getLang() {
    const l = localStorage.getItem('pas_se_lang') || localStorage.getItem('se_lang') || document.documentElement.lang || 'zh-CN';
    return I18N[l] ? l : 'zh-CN';
  }

  function t(key) {
    const lang = getLang();
    return (I18N[lang] && I18N[lang][key]) || I18N['zh-CN'][key] || key;
  }

  function getPageQuickPrompts() {
    const p = (location.pathname || '').toLowerCase();
    if (p.includes('/ew-')) {
      return [
        { label: '24h 氢热电耦合分析', sub: '纯电 / 电氢 / CHP 维生对比', prompt: '请调用工具分析未来 24h 纯电储、电-氢联合与电-氢-热 CHP 协同维生时长，并给出热电联供调度建议。' },
        { label: '诊断 24h 预警风险', sub: '越限与绿电触底时段', prompt: '请查询未来 24h EW 安全预警风险明细，指出最高危时段、影响设备及应对措施。' },
        { label: '转 AGC 调控草案', sub: '安全生成待审批预案', prompt: '请结合当前 EW 耦合和风险，查看 AGC 调度队列并生成调控草案，列出安全门禁检查结果（不要直接审批）。' },
        { label: '全站交接班巡检', sub: 'SE→LF→CA→EW 四级核查', prompt: '请执行全站交接班巡检，汇报 SE/LF/CA/EW 同步状态与重点告警。' },
      ];
    }
    if (p.includes('/dispatch')) {
      return [
        { label: '核查 AGC 闭锁与队列', sub: '15 台可控设备安全边界', prompt: '请查询 AGC 与能量调度总览，汇报当前控制模式、可控/闭锁设备边界与待审批工单。' },
        { label: '风险自动转调控草案', sub: 'CA/EW → 待审批工单', prompt: '请根据最新 CA/EW 风险调用工具生成控制指令草案，逐条说明物理边界门禁状态。' },
        { label: '24h 氢热电建议', sub: '燃料电池与电采暖协同', prompt: '请查询 24h 氢能热电耦合结果，说明建议启停燃料电池或削减电采暖的时段。' },
        { label: '四库健康体检', sub: '数据库与预测源核查', prompt: '请执行四库与数据源健康体检，列出异常项。' },
      ];
    }
    if (p.includes('/templates')) {
      return [
        { label: '盘点极地典型日库', sub: '极昼/极夜/暴风雪/极寒', prompt: '请列出当前多历史典型日模板库清单，并说明各极端场景的特点与演练要点。' },
        { label: '暴风雪演练复盘方案', sub: '分时段电氢热操作预案', prompt: '请结合典型日模板库，为暴风雪极端天气演练设计一套分时段电-氢-热与柴发应急操作预案。' },
        { label: '24h 维生对比', sub: '当前在线 vs 耦合收益', prompt: '请分析当前 24h 氢能热电耦合维生收益。' },
        { label: '全站交接班巡检', sub: '当前运行态势核查', prompt: '请汇报全站实时态势与演练锁状态。' },
      ];
    }
    if (p.includes('/ca-')) {
      return [
        { label: '诊断最高危 N-1 风险', sub: '越限排行与薄弱断面', prompt: '请查询最新 CA 静态安全风险，重点分析高危 N-1 故障与薄弱设备。' },
        { label: '风险转 AGC 预案', sub: '生成待审批控制草案', prompt: '请结合最新 CA 风险与 AGC 调度状态，给出安全的负荷削减或机组调整草案建议。' },
        { label: '全站链路同步核查', sub: 'SE→LF→CA 溯源检查', prompt: '请核查 SE→LF→CA→EW 四级管线同步状态和最近运行结果。' },
        { label: '四库健康体检', sub: '限值库与模型源状态', prompt: '请执行四库与数据源健康体检。' },
      ];
    }
    if (p.includes('/se-')) {
      return [
        { label: 'SE 坏数据与残差诊断', sub: '合格率与高残差测点', prompt: '请查询状态估计 SE 概览与坏数据列表，分析合格率偏低或高残差的可能原因。' },
        { label: '全站四级链路态势', sub: 'SE→LF→CA→EW 同步态', prompt: '请查询全站管线状态与重点告警，确认 SE 是否正常驱动下游 LF/CA/EW。' },
        { label: '四库与 SCADA 源体检', sub: '量测库连通与更新时间', prompt: '请执行四库与数据源健康体检，核查 SCADA 源库与模型文件状态。' },
        { label: '24h 氢热电耦合', sub: '未来 24h 维生评估', prompt: '请分析未来 24h 电-氢-热 CHP 耦合维生时长。' },
      ];
    }
    if (p.includes('/lf-')) {
      return [
        { label: '潮流断面与越限诊断', sub: '电压越限与重载支路', prompt: '请查询在线潮流 LF 主页与异常结果，汇报电压越限节点、重载支路与网损。' },
        { label: '检查方式覆写与 CA 风险', sub: '方式修改对 N-1 影响', prompt: '请查看当前 LF 方式覆写项与最新 CA 静态安全风险。' },
        { label: '全站四级链路态势', sub: 'SE→LF→CA→EW 核查', prompt: '请查询全站管线实时态势与重点告警。' },
        { label: '24h 氢热电耦合', sub: '绿电维生时长评估', prompt: '请查询未来 24h 氢能与热电联供耦合维生分析。' },
      ];
    }
    return [
      { label: '全站交接班巡检', sub: 'SE→LF→CA→EW 综合简报', prompt: '请生成南极秦岭站 PAS 交接班巡检报告：核查四级管线同步态、24h 氢热电维生、高危风险与待审批调度指令。' },
      { label: '24h 氢热电耦合分析', sub: '纯电 / 电氢 / CHP 对比', prompt: '请查询未来 24h 氢能与电-热-冷 CHP 耦合维生结果，对比三档维生时长并给出调度建议。' },
      { label: 'AGC 调度与安全门禁', sub: '待审批工单与闭锁检查', prompt: '请查询 AGC 能量调度总览与高危 CA 风险，汇报当前待审批指令及设备物理边界状态。' },
      { label: '四库与数据源体检', sub: 'SQLite 与预测源就绪度', prompt: '请执行四库与数据源健康体检，汇报各库连通性与缺失项。' },
    ];
  }

  /* ==================== 轻量级零依赖安全 Markdown 渲染 ==================== */
  function renderInline(raw) {
    let s = esc(raw);
    // 站内链接 [text](/path)
    s = s.replace(/\[([^\]]+)\]\((\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
    // 外部 http(s) 链接
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    // 加粗 **text**
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    // 行内代码（若疑似设备名则加 data-pas-device 可点击开 360° 抽屉）
    s = s.replace(/`([^`]+)`/g, (_, code) => {
      const trimmed = code.trim();
      const looksLikeDevice = /[-－]\d+$|储能|柴发|柴油|风机|光伏|电池|锅炉|母线|线路|断路器|换流器|采暖|负荷/.test(trimmed)
        && !trimmed.includes('/') && !trimmed.includes('=') && trimmed.length <= 36;
      if (looksLikeDevice) {
        return `<code class="pas-ai-dev-chip" data-pas-device="${trimmed}" title="点击查看设备 360° 全景画像">${trimmed}</code>`;
      }
      return `<code>${trimmed}</code>`;
    });
    return s;
  }

  function renderMarkdown(md) {
    const src = String(md || '').replace(/\r\n/g, '\n');
    const codeBlocks = [];
    const stripped = src.replace(/```([\w-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const idx = codeBlocks.length;
      codeBlocks.push(`<pre class="pas-ai-code"><code class="lang-${esc(lang)}">${esc(code.trimEnd())}</code></pre>`);
      return `\u0000CODE${idx}\u0000`;
    });

    const lines = stripped.split('\n');
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trim = line.trim();
      if (!trim) {
        i++;
        continue;
      }
      if (/^\u0000CODE\d+\u0000$/.test(trim)) {
        const idx = Number(trim.slice(5, -1));
        out.push(codeBlocks[idx] || '');
        i++;
        continue;
      }
      // Markdown 表格
      if (trim.startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|?$/.test(lines[i + 1].trim())) {
        const parseRow = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        const headers = parseRow(lines[i]);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) {
          rows.push(parseRow(lines[i]));
          i++;
        }
        out.push(
          `<table><thead><tr>${headers.map((h) => `<th>${renderInline(h)}</th>`).join('')}</tr></thead>` +
            `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${renderInline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
        );
        continue;
      }
      // 标题
      const hm = trim.match(/^(#{1,4})\s+(.+)$/);
      if (hm) {
        const tag = hm[1].length <= 3 ? 'h3' : 'h4';
        out.push(`<${tag}>${renderInline(hm[2])}</${tag}>`);
        i++;
        continue;
      }
      // 引用
      if (trim.startsWith('>')) {
        const bq = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          bq.push(renderInline(lines[i].trim().replace(/^>\s?/, '')));
          i++;
        }
        out.push(`<blockquote>${bq.join('<br>')}</blockquote>`);
        continue;
      }
      // 无序列表
      if (/^[-*•]\s+/.test(trim)) {
        const lis = [];
        while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
          lis.push(`<li>${renderInline(lines[i].trim().replace(/^[-*•]\s+/, ''))}</li>`);
          i++;
        }
        out.push(`<ul>${lis.join('')}</ul>`);
        continue;
      }
      // 有序列表
      if (/^\d+\.\s+/.test(trim)) {
        const lis = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          lis.push(`<li>${renderInline(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`);
          i++;
        }
        out.push(`<ol>${lis.join('')}</ol>`);
        continue;
      }
      // 段落
      const para = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !lines[i].trim().startsWith('|') &&
        !/^#{1,4}\s+/.test(lines[i].trim()) &&
        !lines[i].trim().startsWith('>') &&
        !/^[-*•]\s+/.test(lines[i].trim()) &&
        !/^\d+\.\s+/.test(lines[i].trim()) &&
        !/^\u0000CODE\d+\u0000$/.test(lines[i].trim())
      ) {
        para.push(renderInline(lines[i]));
        i++;
      }
      out.push(`<p>${para.join('<br>')}</p>`);
    }
    return out.join('');
  }

  /* ==================== 核心状态与 DOM 管理 ==================== */
  const state = {
    open: false,
    dockMode: localStorage.getItem('pas_ai_dock') === 'center' ? 'center' : 'dock',
    view: 'chat', // 'chat' | 'settings'
    busy: false,
    abortCtrl: null,
    status: null,
    sessionId: localStorage.getItem('pas_ai_session') || '',
    messages: [],
    pendingApprovals: [],
  };

  let modalEl = null;
  let fabEl = null;
  let topBtnEl = null;

  async function apiJson(url, opts = {}) {
    const resp = await fetch(url, {
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      ...opts,
    });
    const data = await resp.json().catch(() => ({ ok: false, error: `HTTP ${resp.status}` }));
    return data;
  }

  async function refreshStatus() {
    const res = await apiJson('/api/ai/status');
    if (res && res.ok && res.data) {
      state.status = res.data;
      state.pendingApprovals = res.data.pending_approvals || [];
      updateBadgesAndHeader();
      if (state.open && state.view === 'settings') {
        renderSettingsView();
      }
    }
  }

  async function loadSession(sid) {
    if (!sid) {
      state.sessionId = '';
      state.messages = [];
      try { localStorage.removeItem('pas_ai_session'); } catch { /* ignore */ }
      renderChatBody();
      return;
    }
    const res = await apiJson(`/api/ai/sessions/${encodeURIComponent(sid)}`);
    if (res && res.ok && res.data) {
      state.sessionId = res.data.session_id;
      state.messages = Array.isArray(res.data.messages) ? res.data.messages : [];
      state.pendingApprovals = res.data.pending_approvals || [];
      try { localStorage.setItem('pas_ai_session', state.sessionId); } catch { /* ignore */ }
      renderChatBody();
      updateBadgesAndHeader();
    } else {
      state.sessionId = '';
      state.messages = [];
      try { localStorage.removeItem('pas_ai_session'); } catch { /* ignore */ }
      renderChatBody();
    }
  }

  function updateBadgesAndHeader() {
    const pendingCount = (state.pendingApprovals || []).filter((a) => a.status === 'pending').length;
    const isDeepSeek = state.status?.mode === 'deepseek';
    if (topBtnEl) {
      const labelEl = topBtnEl.querySelector('.pas-ai-top-label');
      if (labelEl) labelEl.textContent = t('btnLabel');
      let dot = topBtnEl.querySelector('.pas-ai-badge-dot');
      if (pendingCount > 0) {
        if (!dot) {
          dot = document.createElement('span');
          dot.className = 'pas-ai-badge-dot';
          topBtnEl.appendChild(dot);
        }
        dot.textContent = String(pendingCount);
      } else if (dot) {
        dot.remove();
      }
    }
    if (fabEl) {
      fabEl.classList.toggle('is-local', !isDeepSeek);
      const lbl = fabEl.querySelector('.pas-ai-fab-label');
      if (lbl) lbl.textContent = t('btnLabel');
    }
    if (!modalEl) return;
    const pill = modalEl.querySelector('#pas-ai-mode-pill');
    if (pill) {
      pill.textContent = isDeepSeek ? t('modeDeepSeek') : t('modeLocal');
      pill.classList.toggle('is-local', !isDeepSeek);
    }
    const modelSel = modalEl.querySelector('#pas-ai-model-sel');
    if (modelSel && state.status?.model) {
      if (![...modelSel.options].some((o) => o.value === state.status.model)) {
        const opt = document.createElement('option');
        opt.value = state.status.model;
        opt.textContent = state.status.model;
        modelSel.appendChild(opt);
      }
      modelSel.value = state.status.model;
    }
    const ctxEl = modalEl.querySelector('#pas-ai-ctx-info');
    if (ctxEl) {
      const pageTitle = document.querySelector('h1')?.textContent?.trim() || document.title || location.pathname;
      const toolsCnt = state.status?.tools_count || 42;
      ctxEl.innerHTML = `${esc(t('ctxPrefix'))}: <strong>${esc(pageTitle.slice(0, 22))}</strong> · ${toolsCnt} ${esc(t('toolsSuffix'))}`;
    }
    const sessSel = modalEl.querySelector('#pas-ai-session-sel');
    if (sessSel) {
      const list = state.status?.sessions || [];
      sessSel.innerHTML = `<option value="">+ ${esc(t('newChat'))}</option>` +
        list.map((s) => `<option value="${esc(s.session_id)}">${esc(s.title || s.session_id)} (${s.message_count || 0})</option>`).join('');
      sessSel.value = list.some((s) => s.session_id === state.sessionId) ? state.sessionId : '';
    }
  }

  function renderTraceItem(tr, running = false) {
    const risk = tr.risk_level || 'read_only';
    const badge = tr.risk_badge || '只读';
    const statusIcon = running ? '⟳' : tr.ok === false ? '✕' : '✓';
    const msText = running ? t('runningTool') : `${tr.elapsed_ms ?? 0}ms`;
    const argsJson = JSON.stringify(tr.arguments || {}, null, 2);
    const preview = tr.preview || '';
    return `
      <details class="pas-ai-trace">
        <summary>
          <span>${statusIcon}</span>
          <span class="pas-ai-risk-tag r-${esc(risk)}">${esc(badge)}</span>
          <span class="pas-ai-trace-name">${esc(tr.name)}</span>
          <span class="pas-ai-trace-ms">${esc(msText)}</span>
        </summary>
        <div class="pas-ai-trace-detail">args: ${esc(argsJson)}${preview ? `\n\nresult: ${esc(preview)}` : ''}</div>
      </details>`;
  }

  function renderApprovalCard(ap) {
    const decided = ap.status && ap.status !== 'pending';
    return `
      <div class="pas-ai-approval r-${esc(ap.risk_level || 'high_risk_control')}" data-approval-id="${esc(ap.approval_id)}">
        <div class="pas-ai-approval-title">
          <span class="pas-ai-risk-tag r-${esc(ap.risk_level || 'high_risk_control')}">${esc(ap.risk_badge || '高危')}</span>
          <span>${esc(ap.summary || ap.tool_name)}</span>
        </div>
        <pre class="pas-ai-approval-args">${esc(JSON.stringify(ap.arguments || {}, null, 2))}</pre>
        <div class="pas-ai-approval-actions">
          ${
            decided
              ? `<span class="pas-ai-pill ${ap.status === 'rejected' ? 'is-local' : ''}">${esc(ap.status === 'approved' ? t('approvedDone') : t('rejectedDone'))}</span>`
              : `<button type="button" class="pas-ai-btn" data-ap-decide="reject" data-ap-id="${esc(ap.approval_id)}">${esc(t('reject'))}</button>
                 <button type="button" class="pas-ai-btn danger" data-ap-decide="approve" data-ap-id="${esc(ap.approval_id)}">${esc(t('approve'))}</button>`
          }
        </div>
      </div>`;
  }

  function renderChatBody() {
    if (!modalEl) return;
    const body = modalEl.querySelector('#pas-ai-body');
    if (!body) return;
    if (!state.messages.length) {
      const prompts = getPageQuickPrompts();
      body.innerHTML = `
        <div class="pas-ai-empty">
          <div class="pas-ai-empty-hd">
            <span>${esc(t('emptyHead'))}</span>
            <span class="pas-ai-pill ${state.status?.mode === 'deepseek' ? '' : 'is-local'}">${esc(state.status?.mode === 'deepseek' ? (state.status?.model || 'deepseek-chat') : t('modeLocal'))}</span>
          </div>
          <div class="pas-ai-quick-grid">
            ${prompts
              .map(
                (q, idx) => `
              <button type="button" class="pas-ai-quick-card" data-quick-idx="${idx}">
                <span>${esc(q.label)}</span>
                <small>${esc(q.sub)}</small>
              </button>`
              )
              .join('')}
          </div>
        </div>`;
      body.querySelectorAll('[data-quick-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = prompts[Number(btn.dataset.quickIdx)];
          if (item) sendMessage(item.prompt);
        });
      });
      return;
    }

    body.innerHTML = state.messages
      .map((m, idx) => {
        if (m.role === 'user') {
          return `<div class="pas-ai-msg role-user"><div class="pas-ai-bubble">${esc(m.content)}</div></div>`;
        }
        const thinkHtml = m.reasoning
          ? `<details class="pas-ai-think"><summary>${esc(t('thinking'))}</summary><pre>${esc(m.reasoning)}</pre></details>`
          : '';
        const traceHtml =
          m.tool_trace && m.tool_trace.length
            ? `<div class="pas-ai-traces">${m.tool_trace.map((tr) => renderTraceItem(tr, Boolean(tr._running))).join('')}</div>`
            : '';
        const apHtml =
          m.pending_approvals && m.pending_approvals.length
            ? m.pending_approvals.map((ap) => renderApprovalCard(ap)).join('')
            : '';
        const metaPieces = [];
        if (m.model) metaPieces.push(m.model);
        else if (m.mode === 'local_harness') metaPieces.push(t('modeLocal'));
        if (m.tool_trace?.length) metaPieces.push(`${m.tool_trace.length} tools`);
        return `
          <div class="pas-ai-msg role-assistant" data-msg-idx="${idx}">
            ${thinkHtml}
            ${traceHtml}
            <div class="pas-ai-bubble pas-ai-md">${renderMarkdown(m.content || (m._streaming ? '…' : ''))}</div>
            ${apHtml}
            ${
              !m._streaming
                ? `<div class="pas-ai-msg-meta">
                     <span>${esc(metaPieces.join(' · '))}</span>
                     <button type="button" class="pas-ai-copy-btn" data-copy-idx="${idx}">${esc(t('copy'))}</button>
                   </div>`
                : ''
            }
          </div>`;
      })
      .join('');

    body.querySelectorAll('[data-copy-idx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const msg = state.messages[Number(btn.dataset.copyIdx)];
        if (!msg) return;
        try {
          await navigator.clipboard.writeText(msg.content || '');
          btn.textContent = t('copied');
          setTimeout(() => { btn.textContent = t('copy'); }, 1500);
        } catch { /* ignore */ }
      });
    });

    body.querySelectorAll('[data-ap-decide]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const aid = btn.dataset.apId;
        const approved = btn.dataset.apDecide === 'approve';
        decideApproval(aid, approved);
      });
    });

    body.scrollTop = body.scrollHeight;
  }

  function renderQuickChips() {
    if (!modalEl) return;
    const host = modalEl.querySelector('#pas-ai-chips');
    if (!host) return;
    const prompts = getPageQuickPrompts();
    host.innerHTML = prompts
      .map((q, i) => `<button type="button" class="pas-ai-chip" data-chip-idx="${i}">${esc(q.label)}</button>`)
      .join('');
    host.querySelectorAll('[data-chip-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = prompts[Number(btn.dataset.chipIdx)];
        if (item && !state.busy) sendMessage(item.prompt);
      });
    });
  }

  function renderSettingsView() {
    if (!modalEl) return;
    const host = modalEl.querySelector('#pas-ai-settings');
    if (!host) return;
    const s = state.status || {};
    const models = s.available_models || [
      { id: 'deepseek-chat', label: 'DeepSeek-V3 (deepseek-chat)' },
      { id: 'deepseek-reasoner', label: 'DeepSeek-R1 (deepseek-reasoner)' },
    ];
    host.innerHTML = `
      <div class="pas-ai-form-grid">
        <div class="pas-ai-field is-full">
          <label for="ai-cfg-key">${esc(t('cfgApiKey'))}</label>
          <div class="pas-ai-key-row">
            <input id="ai-cfg-key" type="password" autocomplete="off" placeholder="${esc(s.api_key_masked || 'sk-...')}" value="">
            <button type="button" class="pas-ai-btn" id="ai-cfg-clear-key">${esc(t('cfgClearKey'))}</button>
          </div>
        </div>
        <div class="pas-ai-field is-full">
          <label for="ai-cfg-url">${esc(t('cfgBaseUrl'))}</label>
          <input id="ai-cfg-url" type="text" value="${esc(s.base_url || 'https://api.deepseek.com')}">
        </div>
        <div class="pas-ai-field">
          <label for="ai-cfg-model">${esc(t('cfgModel'))}</label>
          <select id="ai-cfg-model">
            ${models.map((m) => `<option value="${esc(m.id)}" ${m.id === s.model ? 'selected' : ''}>${esc(m.label || m.id)}</option>`).join('')}
          </select>
        </div>
        <div class="pas-ai-field">
          <label for="ai-cfg-steps">${esc(t('cfgMaxSteps'))}</label>
          <select id="ai-cfg-steps">
            ${[4, 6, 8, 12, 16].map((n) => `<option value="${n}" ${Number(s.max_steps || 8) === n ? 'selected' : ''}>${n}</option>`).join('')}
          </select>
        </div>
        <div class="pas-ai-field">
          <label for="ai-cfg-policy">${esc(t('cfgPolicy'))}</label>
          <select id="ai-cfg-policy">
            <option value="high_risk_only" ${s.approval_policy !== 'all_mutations' ? 'selected' : ''}>${esc(t('cfgPolicyHigh'))}</option>
            <option value="all_mutations" ${s.approval_policy === 'all_mutations' ? 'selected' : ''}>${esc(t('cfgPolicyAll'))}</option>
          </select>
        </div>
        <div class="pas-ai-field">
          <label for="ai-cfg-scope">${esc(t('cfgScope'))}</label>
          <select id="ai-cfg-scope">
            <option value="smart" ${s.tool_scope !== 'all' ? 'selected' : ''}>${esc(t('cfgScopeSmart'))}</option>
            <option value="all" ${s.tool_scope === 'all' ? 'selected' : ''}>${esc(t('cfgScopeAll'))}</option>
          </select>
        </div>
      </div>
      <div class="pas-ai-settings-actions">
        <button type="button" class="pas-ai-btn primary" id="ai-cfg-save">${esc(t('cfgSave'))}</button>
        <button type="button" class="pas-ai-btn" id="ai-cfg-test">${esc(t('cfgTest'))}</button>
        <button type="button" class="pas-ai-btn" id="ai-cfg-back" style="margin-left:auto">${esc(t('cfgBack'))}</button>
      </div>
      <div class="pas-ai-test-msg" id="ai-cfg-msg" hidden></div>`;

    const msgBox = host.querySelector('#ai-cfg-msg');
    const showMsg = (txt, kind = '') => {
      msgBox.hidden = false;
      msgBox.className = `pas-ai-test-msg ${kind}`;
      msgBox.textContent = txt;
    };

    host.querySelector('#ai-cfg-back').addEventListener('click', () => setView('chat'));

    host.querySelector('#ai-cfg-save').addEventListener('click', async () => {
      const payload = {
        base_url: host.querySelector('#ai-cfg-url').value.trim(),
        model: host.querySelector('#ai-cfg-model').value,
        max_steps: Number(host.querySelector('#ai-cfg-steps').value),
        approval_policy: host.querySelector('#ai-cfg-policy').value,
        tool_scope: host.querySelector('#ai-cfg-scope').value,
      };
      const k = host.querySelector('#ai-cfg-key').value.trim();
      if (k) payload.api_key = k;
      const res = await apiJson('/api/ai/config', { method: 'POST', body: JSON.stringify(payload) });
      if (res && res.ok) {
        state.status = res.data;
        updateBadgesAndHeader();
        host.querySelector('#ai-cfg-key').value = '';
        host.querySelector('#ai-cfg-key').placeholder = res.data.api_key_masked || 'sk-...';
        showMsg(t('cfgSaved'), 'is-ok');
      } else {
        showMsg(res?.error || '保存失败', 'is-err');
      }
    });

    host.querySelector('#ai-cfg-clear-key').addEventListener('click', async () => {
      if (!window.confirm(t('cfgClearConfirm'))) return;
      const res = await apiJson('/api/ai/config', { method: 'POST', body: JSON.stringify({ clear_api_key: true }) });
      if (res && res.ok) {
        state.status = res.data;
        updateBadgesAndHeader();
        host.querySelector('#ai-cfg-key').value = '';
        host.querySelector('#ai-cfg-key').placeholder = res.data.api_key_masked || 'sk-...';
        showMsg(t('cfgSaved'), 'is-ok');
      }
    });

    host.querySelector('#ai-cfg-test').addEventListener('click', async () => {
      showMsg(t('cfgTesting'));
      const payload = {
        base_url: host.querySelector('#ai-cfg-url').value.trim(),
        model: host.querySelector('#ai-cfg-model').value,
      };
      const k = host.querySelector('#ai-cfg-key').value.trim();
      if (k) payload.api_key = k;
      const res = await apiJson('/api/ai/config/test', { method: 'POST', body: JSON.stringify(payload) });
      if (res && res.ok && res.data?.ok) {
        showMsg(`✓ ${res.data.model} 连通正常（${res.data.latency_ms}ms）`, 'is-ok');
      } else {
        showMsg(`✕ ${res?.error || res?.data?.error || '连接失败'}`, 'is-err');
      }
    });
  }

  function setView(v) {
    state.view = v;
    if (!modalEl) return;
    const isCfg = v === 'settings';
    modalEl.querySelector('#pas-ai-body').hidden = isCfg;
    modalEl.querySelector('#pas-ai-foot').hidden = isCfg;
    modalEl.querySelector('#pas-ai-settings').hidden = !isCfg;
    modalEl.querySelector('#pas-ai-btn-settings')?.classList.toggle('is-active', isCfg);
    if (isCfg) renderSettingsView();
    else renderChatBody();
  }

  function setBusy(flag) {
    state.busy = flag;
    if (!modalEl) return;
    const btn = modalEl.querySelector('#pas-ai-send');
    if (btn) {
      btn.classList.toggle('is-stop', flag);
      btn.textContent = flag ? t('stop') : t('send');
    }
  }

  /* ==================== SSE 流式消费引擎 ==================== */
  async function consumeSseStream(url, payload, assistantMsg) {
    const ctrl = new AbortController();
    state.abortCtrl = ctrl;
    setBusy(true);
    let mutated = false;

    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });
      if (!resp.ok || !resp.body) {
        const txt = await resp.text().catch(() => '');
        assistantMsg.content += `\n⚠ HTTP ${resp.status}: ${txt.slice(0, 240)}`;
        assistantMsg._streaming = false;
        renderChatBody();
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buf = '';

      const dispatchEvent = (evName, dataStr) => {
        let data = {};
        try { data = JSON.parse(dataStr); } catch { data = { raw: dataStr }; }
        if (evName === 'meta') {
          if (data.session_id) {
            state.sessionId = data.session_id;
            try { localStorage.setItem('pas_ai_session', state.sessionId); } catch { /* ignore */ }
          }
          if (data.mode) assistantMsg.mode = data.mode;
          if (data.model) assistantMsg.model = data.model;
        } else if (evName === 'thinking') {
          assistantMsg.reasoning = (assistantMsg.reasoning || '') + (data.text || '');
        } else if (evName === 'tool_start') {
          assistantMsg.tool_trace = assistantMsg.tool_trace || [];
          assistantMsg.tool_trace.push({ ...data, _running: true });
        } else if (evName === 'tool_result') {
          assistantMsg.tool_trace = assistantMsg.tool_trace || [];
          const idx = assistantMsg.tool_trace.findIndex((x) => x.id === data.id);
          if (idx >= 0) assistantMsg.tool_trace[idx] = { ...data, _running: false };
          else assistantMsg.tool_trace.push({ ...data, _running: false });
          if (data.risk_level && data.risk_level !== 'read_only' && data.ok) {
            mutated = true;
          }
        } else if (evName === 'approval_required') {
          assistantMsg.pending_approvals = assistantMsg.pending_approvals || [];
          assistantMsg.pending_approvals.push(data);
          state.pendingApprovals.push(data);
          updateBadgesAndHeader();
        } else if (evName === 'delta') {
          assistantMsg.content = (assistantMsg.content || '') + (data.text || '');
        } else if (evName === 'error') {
          assistantMsg.content = (assistantMsg.content || '') + `\n⚠ ${data.error || '请求失败'}`;
        } else if (evName === 'done') {
          assistantMsg._streaming = false;
        }
        renderChatBody();
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let sep;
        while ((sep = buf.indexOf('\n\n')) !== -1) {
          const block = buf.slice(0, sep);
          buf = buf.slice(sep + 2);
          let evName = 'message';
          const dataLines = [];
          for (const line of block.split('\n')) {
            if (line.startsWith('event:')) evName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
          }
          if (dataLines.length) dispatchEvent(evName, dataLines.join('\n'));
        }
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        assistantMsg.content = (assistantMsg.content || '') + '\n*(已手动中止)*';
      } else {
        assistantMsg.content = (assistantMsg.content || '') + `\n⚠ ${err?.message || err}`;
      }
    } finally {
      assistantMsg._streaming = false;
      state.abortCtrl = null;
      setBusy(false);
      renderChatBody();
      refreshStatus();
      // 若本次操作修改了后台状态（如生成工单、运行 EW、恢复实时），自动温和触发页面数据刷新
      if (mutated) {
        const refreshBtn = document.querySelector('#btn-refresh, [data-action="refresh"]');
        if (refreshBtn && !refreshBtn.disabled) {
          try { refreshBtn.click(); } catch { /* ignore */ }
        }
      }
    }
  }

  async function sendMessage(text) {
    const clean = String(text || '').trim();
    if (!clean || state.busy) return;
    if (state.view !== 'chat') setView('chat');

    state.messages.push({ role: 'user', content: clean });
    const assistantMsg = {
      role: 'assistant',
      content: '',
      reasoning: '',
      tool_trace: [],
      pending_approvals: [],
      _streaming: true,
    };
    state.messages.push(assistantMsg);
    renderChatBody();

    const ta = modalEl?.querySelector('#pas-ai-input');
    if (ta) {
      ta.value = '';
      ta.style.height = '36px';
    }

    await consumeSseStream(
      '/api/ai/chat/stream',
      {
        message: clean,
        session_id: state.sessionId || null,
        page_context: {
          page_path: location.pathname || '/',
          page_title: document.querySelector('h1')?.textContent?.trim() || document.title || '',
          lang: getLang(),
        },
      },
      assistantMsg
    );
  }

  async function decideApproval(approvalId, approved) {
    if (state.busy || !approvalId) return;
    // 更新卡片状态防止重复点击
    for (const m of state.messages) {
      for (const ap of m.pending_approvals || []) {
        if (ap.approval_id === approvalId) ap.status = approved ? 'approved' : 'rejected';
      }
    }
    state.pendingApprovals = (state.pendingApprovals || []).filter((a) => a.approval_id !== approvalId);
    updateBadgesAndHeader();

    const assistantMsg = {
      role: 'assistant',
      content: '',
      reasoning: '',
      tool_trace: [],
      pending_approvals: [],
      _streaming: true,
    };
    state.messages.push(assistantMsg);
    renderChatBody();

    await consumeSseStream(
      `/api/ai/approvals/${encodeURIComponent(approvalId)}/decide/stream`,
      { approved, actor: '值班员' },
      assistantMsg
    );
  }

  /* ==================== 弹窗 DOM 创建与拖拽 ==================== */
  function buildModal() {
    if (modalEl) return modalEl;
    modalEl = document.createElement('section');
    modalEl.id = 'pas-ai-modal';
    modalEl.className = `pas-ai-modal${state.dockMode === 'center' ? ' mode-center' : ''}`;
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-label', t('title'));
    modalEl.hidden = true;

    modalEl.innerHTML = `
      <header class="pas-ai-head" id="pas-ai-head">
        <div class="pas-ai-brand">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/>
            <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z"/>
          </svg>
          <span id="pas-ai-title">${esc(t('title'))}</span>
        </div>
        <span class="pas-ai-pill is-local" id="pas-ai-mode-pill">${esc(t('modeLocal'))}</span>
        <span class="pas-ai-head-spacer"></span>
        <select class="pas-ai-model-sel" id="pas-ai-model-sel" aria-label="Model">
          <option value="deepseek-chat">deepseek-chat</option>
          <option value="deepseek-reasoner">deepseek-reasoner</option>
        </select>
        <button type="button" class="pas-ai-icon-btn" id="pas-ai-btn-new" title="${esc(t('newChat'))}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>
        </button>
        <button type="button" class="pas-ai-icon-btn" id="pas-ai-btn-settings" title="${esc(t('settings'))}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
        </button>
        <button type="button" class="pas-ai-icon-btn" id="pas-ai-btn-dock" title="${esc(t('dockToggle'))}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/></svg>
        </button>
        <button type="button" class="pas-ai-icon-btn" id="pas-ai-btn-close" title="${esc(t('close'))}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </header>
      <div class="pas-ai-subbar">
        <span class="pas-ai-ctx-tag" id="pas-ai-ctx-info"></span>
        <select class="pas-ai-session-sel" id="pas-ai-session-sel" aria-label="Session"></select>
        <button type="button" class="pas-ai-icon-btn" id="pas-ai-btn-del" title="${esc(t('delSession'))}" style="width:22px;height:22px">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>
        </button>
      </div>
      <div class="pas-ai-body" id="pas-ai-body"></div>
      <div class="pas-ai-settings" id="pas-ai-settings" hidden></div>
      <footer class="pas-ai-foot" id="pas-ai-foot">
        <div class="pas-ai-chips" id="pas-ai-chips"></div>
        <div class="pas-ai-input-wrap">
          <textarea class="pas-ai-textarea" id="pas-ai-input" rows="1" placeholder="${esc(t('placeholder'))}"></textarea>
          <button type="button" class="pas-ai-send-btn" id="pas-ai-send">${esc(t('send'))}</button>
        </div>
      </footer>`;

    document.body.appendChild(modalEl);

    // 绑定控制按钮
    modalEl.querySelector('#pas-ai-btn-close').addEventListener('click', close);
    modalEl.querySelector('#pas-ai-btn-new').addEventListener('click', () => {
      if (state.busy) return;
      setView('chat');
      loadSession('');
      modalEl.querySelector('#pas-ai-input')?.focus();
    });
    modalEl.querySelector('#pas-ai-btn-settings').addEventListener('click', () => {
      setView(state.view === 'settings' ? 'chat' : 'settings');
    });
    modalEl.querySelector('#pas-ai-btn-dock').addEventListener('click', () => {
      state.dockMode = state.dockMode === 'center' ? 'dock' : 'center';
      try { localStorage.setItem('pas_ai_dock', state.dockMode); } catch { /* ignore */ }
      modalEl.style.left = '';
      modalEl.style.top = '';
      modalEl.style.right = '';
      modalEl.style.bottom = '';
      modalEl.style.transform = '';
      modalEl.classList.toggle('mode-center', state.dockMode === 'center');
    });
    modalEl.querySelector('#pas-ai-model-sel').addEventListener('change', async (e) => {
      const m = e.target.value;
      const res = await apiJson('/api/ai/config', { method: 'POST', body: JSON.stringify({ model: m }) });
      if (res && res.ok) {
        state.status = res.data;
        updateBadgesAndHeader();
      }
    });
    modalEl.querySelector('#pas-ai-session-sel').addEventListener('change', (e) => {
      if (state.busy) return;
      setView('chat');
      loadSession(e.target.value);
    });
    modalEl.querySelector('#pas-ai-btn-del').addEventListener('click', async () => {
      if (state.busy || !state.sessionId) return;
      if (!window.confirm(t('delConfirm'))) return;
      await apiJson(`/api/ai/sessions/${encodeURIComponent(state.sessionId)}`, { method: 'DELETE' });
      await loadSession('');
      await refreshStatus();
    });

    const ta = modalEl.querySelector('#pas-ai-input');
    ta.addEventListener('input', () => {
      ta.style.height = '36px';
      ta.style.height = `${Math.min(110, ta.scrollHeight)}px`;
    });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (!state.busy) sendMessage(ta.value);
      }
    });
    modalEl.querySelector('#pas-ai-send').addEventListener('click', () => {
      if (state.busy) {
        try { state.abortCtrl?.abort(); } catch { /* ignore */ }
        return;
      }
      sendMessage(ta.value);
    });

    // 标题栏鼠标拖拽移动
    const head = modalEl.querySelector('#pas-ai-head');
    head.addEventListener('mousedown', (e) => {
      if (e.target.closest('button, select, option, input')) return;
      const rect = modalEl.getBoundingClientRect();
      const ox = e.clientX - rect.left;
      const oy = e.clientY - rect.top;
      modalEl.classList.add('is-dragging');
      modalEl.style.transform = 'none';
      modalEl.style.right = 'auto';
      modalEl.style.bottom = 'auto';
      modalEl.style.width = `${rect.width}px`;
      modalEl.style.height = `${rect.height}px`;
      modalEl.style.left = `${rect.left}px`;
      modalEl.style.top = `${rect.top}px`;

      const onMove = (ev) => {
        const nx = Math.max(6, Math.min(window.innerWidth - 120, ev.clientX - ox));
        const ny = Math.max(6, Math.min(window.innerHeight - 60, ev.clientY - oy));
        modalEl.style.left = `${nx}px`;
        modalEl.style.top = `${ny}px`;
      };
      const onUp = () => {
        modalEl.classList.remove('is-dragging');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    renderQuickChips();
    renderChatBody();
    return modalEl;
  }

  function applyLangToModal() {
    updateBadgesAndHeader();
    if (!modalEl) return;
    const title = modalEl.querySelector('#pas-ai-title');
    if (title) title.textContent = t('title');
    const ta = modalEl.querySelector('#pas-ai-input');
    if (ta) ta.placeholder = t('placeholder');
    const btn = modalEl.querySelector('#pas-ai-send');
    if (btn) btn.textContent = state.busy ? t('stop') : t('send');
    renderQuickChips();
    if (state.view === 'settings') renderSettingsView();
    else renderChatBody();
  }

  async function open(initialPrompt = '') {
    buildModal();
    state.open = true;
    modalEl.hidden = false;
    if (fabEl) fabEl.hidden = true;
    await refreshStatus();
    if (state.sessionId && !state.messages.length) {
      await loadSession(state.sessionId);
    }
    updateBadgesAndHeader();
    renderChatBody();
    if (initialPrompt) {
      sendMessage(initialPrompt);
    } else {
      setTimeout(() => modalEl.querySelector('#pas-ai-input')?.focus(), 50);
    }
  }

  function close() {
    state.open = false;
    if (modalEl) modalEl.hidden = true;
    if (fabEl) fabEl.hidden = false;
  }

  function toggle() {
    if (state.open) close();
    else open();
  }

  function mountTriggers() {
    // 1. 顶栏紧凑按钮
    const topActions = document.querySelector('.top-actions, .se-top-actions');
    if (topActions && !document.getElementById('pas-ai-trigger')) {
      topBtnEl = document.createElement('button');
      topBtnEl.type = 'button';
      topBtnEl.id = 'pas-ai-trigger';
      topBtnEl.className = 'pas-ai-top-btn';
      topBtnEl.title = `${t('title')} (Ctrl+J)`;
      topBtnEl.innerHTML =
        '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/></svg>' +
        `<span class="pas-ai-top-label">${esc(t('btnLabel'))}</span><span class="pas-ai-kbd">^J</span>`;
      topBtnEl.addEventListener('click', toggle);
      const cmdBtn = document.getElementById('pas-cmd-trigger');
      if (cmdBtn && cmdBtn.parentElement === topActions) {
        cmdBtn.insertAdjacentElement('afterend', topBtnEl);
      } else {
        topActions.insertBefore(topBtnEl, topActions.firstChild);
      }
    }

    // 2. 右下角微型悬浮入口（大屏/滚动深处随时呼出）
    if (!document.getElementById('pas-ai-fab')) {
      fabEl = document.createElement('button');
      fabEl.type = 'button';
      fabEl.id = 'pas-ai-fab';
      fabEl.className = 'pas-ai-fab is-local';
      fabEl.title = `${t('title')} (Ctrl+J)`;
      fabEl.innerHTML = `<span class="pas-ai-fab-dot"></span><span class="pas-ai-fab-label">${esc(t('btnLabel'))}</span>`;
      fabEl.addEventListener('click', toggle);
      document.body.appendChild(fabEl);
    }

    // 静默拉一次状态以更新状态点与待审批角标
    refreshStatus().catch(() => {});
  }

  // 全局快捷键 Ctrl+J / Cmd+J 切换 AI 助手，Esc 关闭
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
      e.preventDefault();
      toggle();
      return;
    }
    if (e.key === 'Escape' && state.open) {
      e.preventDefault();
      close();
    }
  });

  // 监听语言与主题变化实时同步
  document.addEventListener('change', (e) => {
    if (e.target && e.target.id === 'lang-select') {
      setTimeout(applyLangToModal, 30);
    }
  });
  window.addEventListener('storage', (e) => {
    if (e.key === 'pas_se_lang' || e.key === 'se_lang') applyLangToModal();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountTriggers);
  } else {
    mountTriggers();
  }

  window.PAS_AI_ASSISTANT = {
    open,
    close,
    toggle,
    sendMessage,
    refreshStatus,
  };
})();
