/* PAS 全站公共增强能力库：Ctrl+K 命令面板、单设备 360° 抽屉、断面 Diff、交互式趋势图、SSE 轮询器与三语补强 */
(() => {
  'use strict';

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const num = (v, d = 2) => (v == null || Number.isNaN(Number(v)) ? '—' : Number(v).toFixed(d));

  const PAGES = [
    { path: '/pas-screen.html', title: '运行大屏 · PAS 综合态势主画面', en: 'Operations Wall', ru: 'Главный экран', cat: '页面' },
    { path: '/overview.html', title: '功能概要 · 1+3 联动态势', en: 'Feature Summary', ru: 'Обзор функций', cat: '页面' },
    { path: '/se-main.html', title: '状态估计 SE · 主画面', en: 'SE Dashboard', ru: 'SE Главная', cat: '页面' },
    { path: '/se-flow.html', title: '状态估计 SE · 接线图', en: 'SE Diagram', ru: 'SE Схема', cat: '页面' },
    { path: '/se-measurements.html', title: '状态估计 SE · 量测与估计明细', en: 'SE Measurements', ru: 'SE Измерения', cat: '页面' },
    { path: '/se-bad.html', title: '状态估计 SE · 坏数据辨识', en: 'SE Bad Data', ru: 'SE Плохие данные', cat: '页面' },
    { path: '/se-prefilter.html', title: '状态估计 SE · 前置过滤规则', en: 'SE Prefilter', ru: 'SE Предфильтр', cat: '页面' },
    { path: '/se-pseudo.html', title: '状态估计 SE · 伪量测配置', en: 'SE Pseudo', ru: 'SE Псевдо', cat: '页面' },
    { path: '/se-curves.html', title: '状态估计 SE · 历史曲线', en: 'SE Curves', ru: 'SE Кривые', cat: '页面' },
    { path: '/se-params.html', title: '状态估计 SE · 算法参数', en: 'SE Parameters', ru: 'SE Параметры', cat: '页面' },
    { path: '/se-logs.html', title: '状态估计 SE · 运行日志', en: 'SE Logs', ru: 'SE Журнал', cat: '页面' },
    { path: '/lf-main.html', title: '潮流分析 LF · 主画面', en: 'LF Dashboard', ru: 'LF Главная', cat: '页面' },
    { path: '/lf-flow.html', title: '潮流分析 LF · 在线潮流图', en: 'LF Flow Diagram', ru: 'LF Схема потоков', cat: '页面' },
    { path: '/lf-results.html', title: '潮流分析 LF · 潮流明细', en: 'LF Results', ru: 'LF Результаты', cat: '页面' },
    { path: '/lf-params.html', title: '潮流分析 LF · 参数与方式', en: 'LF Parameters', ru: 'LF Параметры', cat: '页面' },
    { path: '/lf-logs.html', title: '潮流分析 LF · 运行日志', en: 'LF Logs', ru: 'LF Журнал', cat: '页面' },
    { path: '/ca-main.html', title: '静态安全 CA · 主画面', en: 'CA Dashboard', ru: 'CA Главная', cat: '页面' },
    { path: '/ca-risks.html', title: '静态安全 CA · 风险与图谱', en: 'CA Risks & Graph', ru: 'CA Риски и схема', cat: '页面' },
    { path: '/ca-contingencies.html', title: '静态安全 CA · 预想故障集', en: 'CA Contingencies', ru: 'CA Возмущения', cat: '页面' },
    { path: '/ca-config.html', title: '静态安全 CA · 参数与限值', en: 'CA Config', ru: 'CA Настройки', cat: '页面' },
    { path: '/ca-logs.html', title: '静态安全 CA · 运行日志', en: 'CA Logs', ru: 'CA Журнал', cat: '页面' },
    { path: '/ew-main.html', title: '态势预警 EW · 主画面', en: 'EW Dashboard', ru: 'EW Главная', cat: '页面' },
    { path: '/ew-scenario.html', title: '态势预警 EW · 态势推演', en: 'EW Scenario Evolution', ru: 'EW Эволюция режимов', cat: '页面' },
    { path: '/ew-risks.html', title: '态势预警 EW · 风险预警', en: 'EW Risk Alerts', ru: 'EW Риски', cat: '页面' },
    { path: '/ew-green.html', title: '态势预警 EW · 绿电维生与氢能热电耦合', en: 'EW Green & H2-CHP Autonomy', ru: 'EW Автономность и H2-ТЭЦ', cat: '页面' },
    { path: '/dispatch.html', title: '态势预警 EW · AGC / 能量调度指令联动', en: 'AGC & Dispatch Bridge', ru: 'Шлюз АРЧМ / Диспетчер', cat: '页面' },
    { path: '/templates.html', title: '态势预警 EW · 多历史典型日模板库', en: 'Typical-Day Template Library', ru: 'Типовые сутки (тренажёр)', cat: '页面' },
    { path: '/ew-config.html', title: '态势预警 EW · 参数与预测源配置', en: 'EW Params & Forecast Sources', ru: 'EW Параметры и прогнозы', cat: '页面' },
    { path: '/ew-logs.html', title: '态势预警 EW · 运行日志', en: 'EW Logs & History', ru: 'EW Журнал и история', cat: '页面' },
    { path: '/runs.html', title: '运行管理 · 运行历史', en: 'Run History', ru: 'История запусков', cat: '运行管理' },
    { path: '/settings.html', title: '运行管理 · 系统设置（调度 / 数据源与目录 / 数据库 / 日志）', en: 'System Settings', ru: 'Настройки системы', cat: '运行管理' },
    { path: '/manual.html', title: '帮助文档 · 软件说明书（在线阅读 / HTML / PDF 下载）', en: 'Software User Manual (HTML / PDF)', ru: 'Руководство пользователя (HTML / PDF)', cat: '帮助文档' },
    { path: '/settings.html?tab=datasource', title: '系统设置 · 数据源健康体检与工作目录', en: 'Datasources & Workspace', ru: 'Источники данных', cat: '运行管理' },
  ];

  /* ==================== 1. 三语通用补强词典（覆盖旧管理 5 页与侧栏） ==================== */
  const LEGACY_DICT = {
    'en-US': {
      '在线分析平台': 'Online Analysis',
      '总览': 'Overview',
      '分析功能': 'Analysis',
      '状态估计 SE': 'State Estimation SE',
      '潮流分析 LF': 'Load Flow LF',
      '静态安全 CA': 'Security CA',
      '运行管理': 'Operations',
      '运行历史': 'Run History',
      '设备量测': 'Measurements',
      '安全限值': 'Security Limits',
      '工作目录': 'Workspace',
      '系统设置': 'Settings',
      '刷新': 'Refresh',
      '立即执行全部': 'Run All',
      '周期调度运行中': 'Daemon Running',
      '周期运行中': 'Daemon Running',
      '服务检查中': 'Checking...',
      '断面对比': 'Snapshot Diff',
      '导出报告': 'Export Report',
      '快速搜索': 'Search',
    },
    'ru-RU': {
      '在线分析平台': 'Онлайн-анализ',
      '总览': 'Обзор',
      '分析功能': 'Анализ',
      '状态估计 SE': 'Оценка сост. SE',
      '潮流分析 LF': 'Потоки LF',
      '静态安全 CA': 'Надежность CA',
      '运行管理': 'Управление',
      '运行历史': 'История',
      '设备量测': 'Измерения',
      '安全限值': 'Пределы',
      '工作目录': 'Каталог',
      '系统设置': 'Настройки',
      '刷新': 'Обновить',
      '立即执行全部': 'Запустить все',
      '周期调度运行中': 'Планировщик активен',
      '周期运行中': 'Планировщик активен',
      '服务检查中': 'Проверка...',
      '断面对比': 'Сравнение',
      '导出报告': 'Отчет',
      '快速搜索': 'Поиск',
    },
  };

  function getLang() {
    const l = localStorage.getItem('pas_se_lang') || localStorage.getItem('se_lang') || document.documentElement.lang || 'zh-CN';
    return ['zh-CN', 'en-US', 'ru-RU'].includes(l) ? l : 'zh-CN';
  }

  function applyLegacyI18n(lang) {
    const cur = lang || getLang();
    document.documentElement.lang = cur;
    // 仅对未带 data-i18n 的旧页面侧栏、顶栏标题与按钮做无侵入双语/三语映射
    const dict = LEGACY_DICT[cur] || null;
    document.querySelectorAll('.sidebar a, .sidebar .nav-group > span, .sidebar .brand small, .pas-topbar-brand small, .topbar h1, .top-actions button').forEach((el) => {
      if (el.hasAttribute('data-i18n') || el.children.length > 0) return;
      if (!el.dataset.pasZhOrig) {
        const txt = (el.textContent || '').trim();
        if (txt) el.dataset.pasZhOrig = txt;
      }
      const orig = el.dataset.pasZhOrig;
      if (!orig) return;
      if (cur === 'zh-CN') {
        el.textContent = orig;
      } else if (dict && dict[orig]) {
        el.textContent = dict[orig];
      }
    });
  }

  /* ==================== 2. 轻量事件版本探测 + 后台标签自动暂停轮询器（零 HTTP/1.1 长连接占池） ==================== */
  let _verTimer = null;
  let _verAbort = null;
  let _verInFlight = false;
  let _lastEventVer = '';
  const _sseListeners = new Set();

  function stopVersionWatcher() {
    if (_verTimer) {
      clearInterval(_verTimer);
      _verTimer = null;
    }
    if (_verAbort) {
      try { _verAbort.abort(); } catch { /* ignore */ }
      _verAbort = null;
    }
    _verInFlight = false;
  }

  async function pollEventVersionOnce() {
    if (document.hidden || _verInFlight || _sseListeners.size === 0) return;
    _verInFlight = true;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    _verAbort = ctrl;
    const timeoutId = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch { /* ignore */ } }, 4000) : null;
    try {
      const resp = await fetch('/api/events?poll=1', {
        cache: 'no-store',
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (!resp.ok) return;
      const json = await resp.json();
      const info = json?.data || json;
      const ver = String(info?.version || '');
      if (ver && _lastEventVer && ver !== _lastEventVer) {
        _sseListeners.forEach((fn) => {
          try { fn(info); } catch { /* ignore */ }
        });
      }
      if (ver) _lastEventVer = ver;
    } catch {
      /* 忽略页面切换中止或瞬时网络抖动 */
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      if (_verAbort === ctrl) _verAbort = null;
      _verInFlight = false;
    }
  }

  function ensureSSE() {
    // HTTP/1.1 下避免常驻 EventSource 占满浏览器 6 条同源连接池，改用零驻留短请求版本探测
    if (_verTimer) return;
    _verTimer = setInterval(pollEventVersionOnce, 3500);
    setTimeout(pollEventVersionOnce, 1200);
  }

  window.addEventListener('pagehide', stopVersionWatcher);
  window.addEventListener('beforeunload', stopVersionWatcher);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (_verAbort) {
        try { _verAbort.abort(); } catch { /* ignore */ }
        _verAbort = null;
      }
      _verInFlight = false;
    } else if (_sseListeners.size > 0 && !_verTimer) {
      ensureSSE();
    }
  });

  function createPoller(callback, intervalMs = 10000, { useSSE = true } = {}) {
    let timer = null;
    let lastRunAt = Date.now();
    const trigger = () => {
      if (document.hidden) return;
      lastRunAt = Date.now();
      try { callback(); } catch { /* ignore */ }
    };
    const start = () => {
      stop();
      timer = setInterval(trigger, intervalMs);
    };
    const stop = () => {
      if (timer) { clearInterval(timer); timer = null; }
    };
    const onVis = () => {
      if (document.hidden) {
        stop();
      } else {
        if (Date.now() - lastRunAt >= Math.min(intervalMs, 3000)) trigger();
        start();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    let sseCb = null;
    if (useSSE) {
      ensureSSE();
      sseCb = () => {
        // 节流：避免 SSE 首次连接重复触发
        if (Date.now() - lastRunAt >= 1200) trigger();
      };
      _sseListeners.add(sseCb);
    }
    start();
    return {
      stop() {
        stop();
        document.removeEventListener('visibilitychange', onVis);
        if (sseCb) _sseListeners.delete(sseCb);
      },
      trigger,
    };
  }

  /* ==================== 3. 统一交互式趋势图（渐变面积 + 阈值线 + 悬停十字准星 Tooltip） ==================== */
  let _tipEl = null;
  function getTipEl() {
    if (!_tipEl) {
      _tipEl = document.createElement('div');
      _tipEl.className = 'pas-chart-tip';
      _tipEl.hidden = true;
      document.body.appendChild(_tipEl);
    }
    return _tipEl;
  }

  /** 按视口坐标定位 fixed 悬浮窗：先显示并复位防挤压，再实测宽高右优先翻左与双向钳位 */
  function positionFixedTip(tip, clientX, clientY) {
    if (!tip) return;
    tip.hidden = false;
    tip.style.left = '0px';
    tip.style.top = '0px';
    const tw = tip.offsetWidth || 0;
    const th = tip.offsetHeight || 0;
    const pad = 8;
    const gap = 14;
    const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
    const vh = window.innerHeight || document.documentElement.clientHeight || 720;
    let tx = clientX + gap;
    if (tx + tw > vw - pad) tx = clientX - tw - gap;
    tx = Math.max(pad, Math.min(vw - tw - pad, tx));
    let ty = clientY - th - 10;
    if (ty < pad) ty = clientY + gap;
    ty = Math.max(pad, Math.min(vh - th - pad, ty));
    tip.style.left = `${Math.round(tx)}px`;
    tip.style.top = `${Math.round(ty)}px`;
  }

  /** 按局部容器坐标定位 absolute 悬浮窗：先显示并复位防挤压，再实测宽高右优先翻左与双向钳位 */
  function positionLocalTip(tip, containerW, containerH, relX, relY) {
    if (!tip) return;
    tip.hidden = false;
    tip.style.left = '0px';
    tip.style.top = '0px';
    const tw = tip.offsetWidth || 0;
    const th = tip.offsetHeight || 0;
    const padX = 8;
    const padY = 6;
    const gap = 12;
    let tx = relX + gap;
    if (tx + tw > containerW - padX) tx = relX - tw - gap;
    tx = Math.max(padX, Math.min(containerW - tw - padX, tx));
    let ty = relY - th - 10;
    if (ty < padY) ty = relY + gap;
    ty = Math.max(padY, Math.min(containerH - th - padY, ty));
    tip.style.left = `${Math.round(tx)}px`;
    tip.style.top = `${Math.round(ty)}px`;
  }

  function renderTrendChart(svg, {
    points = [],
    unit = '',
    color = 'var(--accent)',
    digits = 2,
    yMinForce = null,
    yMaxForce = null,
    threshold = null,
    thresholdLabel = '',
    emptyText = '暂无趋势数据',
  } = {}) {
    if (!svg) return;
    if (!points.length) {
      svg.innerHTML = `<text x="50%" y="50%" text-anchor="middle" fill="var(--text-muted)" font-size="12">${esc(emptyText)}</text>`;
      return;
    }
    const vb = (svg.getAttribute('viewBox') || '0 0 680 150').split(/\s+/).map(Number);
    const W = vb[2] || 680;
    const H = vb[3] || 150;
    const pad = { l: 46, r: 16, t: 16, b: 24 };
    const vals = points.map((p) => Number(p.y)).filter((v) => Number.isFinite(v));
    if (!vals.length) {
      svg.innerHTML = `<text x="50%" y="50%" text-anchor="middle" fill="var(--text-muted)" font-size="12">${esc(emptyText)}</text>`;
      return;
    }
    let minY = yMinForce != null ? yMinForce : Math.min(...vals);
    let maxY = yMaxForce != null ? yMaxForce : Math.max(...vals);
    if (threshold != null && Number.isFinite(threshold)) {
      minY = Math.min(minY, threshold);
      maxY = Math.max(maxY, threshold);
    }
    if (maxY - minY < 1e-6) {
      minY -= 1;
      maxY += 1;
    } else if (yMinForce == null && yMaxForce == null) {
      const m = (maxY - minY) * 0.12;
      minY -= m;
      maxY += m;
    }
    const xPos = (i) => pad.l + (points.length === 1 ? (W - pad.l - pad.r) / 2 : (i / (points.length - 1)) * (W - pad.l - pad.r));
    const yPos = (v) => pad.t + (1 - (v - minY) / (maxY - minY)) * (H - pad.t - pad.b);

    const coords = points.map((p, i) => ({ x: xPos(i), y: yPos(Number(p.y)), raw: p }));
    const linePts = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const areaPts = `${coords[0].x.toFixed(1)},${(H - pad.b).toFixed(1)} ${linePts} ${coords[coords.length - 1].x.toFixed(1)},${(H - pad.b).toFixed(1)}`;
    const gradId = `pasGrad_${Math.random().toString(36).slice(2, 8)}`;

    const gridLines = [0, 0.5, 1].map((frac) => {
      const gy = pad.t + frac * (H - pad.t - pad.b);
      const gv = maxY - frac * (maxY - minY);
      return `<line x1="${pad.l}" y1="${gy.toFixed(1)}" x2="${W - pad.r}" y2="${gy.toFixed(1)}" stroke="var(--border-color)" stroke-dasharray="3 3"/>` +
             `<text x="${pad.l - 6}" y="${(gy + 3).toFixed(1)}" text-anchor="end" fill="var(--text-muted)" font-size="10">${gv.toFixed(digits)}</text>`;
    }).join('');

    let thrSvg = '';
    if (threshold != null && Number.isFinite(threshold)) {
      const ty = yPos(threshold);
      thrSvg = `<line x1="${pad.l}" y1="${ty.toFixed(1)}" x2="${W - pad.r}" y2="${ty.toFixed(1)}" stroke="var(--sem-warn)" stroke-width="1.2" stroke-dasharray="5 3"/>` +
        (thresholdLabel ? `<text x="${W - pad.r - 4}" y="${(ty - 4).toFixed(1)}" text-anchor="end" fill="var(--sem-warn)" font-size="10">${esc(thresholdLabel)}</text>` : '');
    }

    const firstLbl = coords[0].raw.xLabel || '';
    const lastLbl = coords[coords.length - 1].raw.xLabel || '';
    const dots = coords.length <= 40
      ? coords.map((c) => `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="2.6" fill="${color}"/>`).join('')
      : '';

    svg.innerHTML = `
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${color}" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="${color}" stop-opacity="0.01"/>
        </linearGradient>
      </defs>
      ${gridLines}
      ${thrSvg}
      <polygon points="${areaPts}" fill="url(#${gradId})"/>
      <polyline fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${linePts}"/>
      ${dots}
      <line class="pas-cross-x" x1="0" y1="${pad.t}" x2="0" y2="${H - pad.b}" stroke="var(--text-muted)" stroke-dasharray="2 2" style="display:none"/>
      <circle class="pas-cross-dot" cx="0" cy="0" r="4.5" fill="${color}" stroke="var(--bg-surface)" stroke-width="2" style="display:none"/>
      <text x="${pad.l}" y="${H - 6}" fill="var(--text-muted)" font-size="10">${esc(firstLbl)}</text>
      <text x="${W - pad.r}" y="${H - 6}" text-anchor="end" fill="var(--text-muted)" font-size="10">${esc(lastLbl)}</text>
      ${unit ? `<text x="${pad.l + 4}" y="${pad.t - 4}" fill="var(--text-muted)" font-size="10">${esc(unit)}</text>` : ''}
      <rect class="pas-hit" x="${pad.l}" y="${pad.t}" width="${W - pad.l - pad.r}" height="${H - pad.t - pad.b}" fill="transparent" style="cursor:crosshair"/>
    `;

    const hit = svg.querySelector('.pas-hit');
    const crossX = svg.querySelector('.pas-cross-x');
    const crossDot = svg.querySelector('.pas-cross-dot');
    const tip = getTipEl();
    if (hit) {
      hit.addEventListener('mousemove', (ev) => {
        const rect = svg.getBoundingClientRect();
        const relX = ((ev.clientX - rect.left) / Math.max(rect.width, 1)) * W;
        let best = coords[0];
        let bestDist = Infinity;
        for (const c of coords) {
          const d = Math.abs(c.x - relX);
          if (d < bestDist) { bestDist = d; best = c; }
        }
        crossX.setAttribute('x1', best.x.toFixed(1));
        crossX.setAttribute('x2', best.x.toFixed(1));
        crossX.style.display = '';
        crossDot.setAttribute('cx', best.x.toFixed(1));
        crossDot.setAttribute('cy', best.y.toFixed(1));
        crossDot.style.display = '';
        const extra = best.raw.extra ? `<div class="tip-sub">${esc(best.raw.extra)}</div>` : '';
        const valText = `${Number(best.raw.y).toFixed(digits)}${unit ? ` ${esc(unit)}` : ''}`;
        tip.innerHTML = `<div class="tip-hd tabular">${esc(best.raw.xLabel || '')}</div><div class="tip-row"><strong class="tip-val tabular">${valText}</strong></div>${extra}`;
        positionFixedTip(tip, ev.clientX, ev.clientY);
      });
      hit.addEventListener('mouseleave', () => {
        crossX.style.display = 'none';
        crossDot.style.display = 'none';
        tip.hidden = true;
      });
    }
  }

  /* ==================== 3B. 多维工程可视化引擎（桑基图 / 环形饼图 / 半圆仪表盘 / 分级柱状图 / 双向偏差柱状图） ==================== */
  function bindSvgTip(el, htmlFn) {
    const tip = getTipEl();
    el.addEventListener('mousemove', (ev) => {
      tip.innerHTML = typeof htmlFn === 'function' ? htmlFn() : String(htmlFn || '');
      positionFixedTip(tip, ev.clientX, ev.clientY);
    });
    el.addEventListener('mouseleave', () => { tip.hidden = true; });
  }

  /**
   * 交直流能量流桑基图（3 列：电源列 -> 汇流中枢 -> 负荷与网损列）
   * 支持 compact 窄栏模式与自动标签防碰撞，确保小份额网损节点零重叠、零裁切。
   */
  function renderSankey(host, {
    leftNodes = [],
    midNode = { label: '混合电网', color: '#38bdf8' },
    rightNodes = [],
    unit = 'kW',
    height = 148,
    compact = false,
    emptyText = '暂无功率流向数据',
  } = {}) {
    if (!host) return;
    const leftClean = leftNodes.filter((n) => Number(n.value) > 0);
    const rightClean = rightNodes.filter((n) => Number(n.value) > 0);
    const sumL = leftClean.reduce((s, n) => s + Number(n.value), 0);
    const sumR = rightClean.reduce((s, n) => s + Number(n.value), 0);
    const total = Math.max(sumL, sumR);
    if (total <= 1e-6) {
      host.innerHTML = `<div class="se-empty">${esc(emptyText)}</div>`;
      return;
    }
    const W = compact ? 276 : 520;
    const H = height;
    const padTop = 18;
    const padBot = 10;
    const usableH = H - padTop - padBot;
    const gap = compact ? 9 : 10;
    const barW = compact ? 9 : 12;
    const xL = compact ? 76 : 108;
    const xM = Math.round(W / 2 - barW / 2);
    const xR = compact ? W - 102 : W - 142;

    const layoutCol = (list, colSum) => {
      const totalGap = gap * Math.max(0, list.length - 1);
      const avail = Math.max(24, usableH - totalGap);
      let y = padTop;
      return list.map((n) => {
        const val = Number(n.value);
        const h = Math.max(7, (val / Math.max(colSum, 1e-6)) * avail);
        const out = { ...n, val, y, h };
        y += h + gap;
        return out;
      });
    };

    // 标签中心 Y 防碰撞分配（保证相邻标签至少间隔 minStep，且不出底边）
    const assignLabelY = (items, minStep) => {
      const ys = items.map((n) => n.y + n.h / 2);
      for (let i = 1; i < ys.length; i++) {
        if (ys[i] - ys[i - 1] < minStep) ys[i] = ys[i - 1] + minStep;
      }
      const maxY = H - 7;
      if (ys.length && ys[ys.length - 1] > maxY) {
        const shift = ys[ys.length - 1] - maxY;
        for (let i = ys.length - 1; i >= 0; i--) {
          ys[i] -= shift;
          if (i > 0 && ys[i] - ys[i - 1] < minStep) ys[i - 1] = ys[i] - minStep;
        }
      }
      return ys.map((y) => Math.max(padTop + 4, Math.min(maxY, y)));
    };

    const lPos = layoutCol(leftClean, sumL);
    const rPos = layoutCol(rightClean, sumR);
    const lLabelYs = assignLabelY(lPos, compact ? 20 : 24);
    const rLabelYs = assignLabelY(rPos, compact ? 16 : 17);

    const midH = Math.max(26, usableH * 0.84);
    const midY = padTop + (usableH - midH) / 2;

    const ribbonPath = (x0, y0, h0, x1, y1, h1) => {
      const mx = (x0 + x1) / 2;
      return `M${x0},${y0} C${mx},${y0} ${mx},${y1} ${x1},${y1} L${x1},${y1 + h1} C${mx},${y1 + h1} ${mx},${y0 + h0} ${x0},${y0 + h0} Z`;
    };

    let midOffL = midY;
    const leftRibbons = lPos.map((n) => {
      const mh = (n.val / Math.max(sumL, 1e-6)) * midH;
      const d = ribbonPath(xL + barW, n.y, n.h, xM, midOffL, mh);
      const cy0 = n.y + n.h / 2;
      const cy1 = midOffL + mh / 2;
      const mx = (xL + barW + xM) / 2;
      const flowD = `M${xL + barW},${cy0.toFixed(1)} C${mx},${cy0.toFixed(1)} ${mx},${cy1.toFixed(1)} ${xM},${cy1.toFixed(1)}`;
      midOffL += mh;
      return `<path class="pas-sk-link" data-sk-tip="${esc(`${n.label} → ${midNode.label}<br><strong>${num(n.val, 2)} ${unit}</strong> (${((n.val / sumL) * 100).toFixed(1)}%)`)}" d="${d}" fill="${n.color}" fill-opacity="0.34" stroke="${n.color}" stroke-opacity="0.62" stroke-width="0.6"/>`
        + `<path class="pas-sk-flow" d="${flowD}" fill="none" stroke="${n.color}" stroke-width="${Math.max(1.2, Math.min(3, n.h * 0.14)).toFixed(1)}" stroke-opacity="0.78" pointer-events="none"/>`;
    }).join('');

    let midOffR = midY;
    const rightRibbons = rPos.map((n) => {
      const mh = (n.val / Math.max(sumR, 1e-6)) * midH;
      const d = ribbonPath(xM + barW, midOffR, mh, xR, n.y, n.h);
      const cy0 = midOffR + mh / 2;
      const cy1 = n.y + n.h / 2;
      const mx = (xM + barW + xR) / 2;
      const flowD = `M${xM + barW},${cy0.toFixed(1)} C${mx},${cy0.toFixed(1)} ${mx},${cy1.toFixed(1)} ${xR},${cy1.toFixed(1)}`;
      midOffR += mh;
      return `<path class="pas-sk-link" data-sk-tip="${esc(`${midNode.label} → ${n.label}<br><strong>${num(n.val, 2)} ${unit}</strong> (${((n.val / sumR) * 100).toFixed(1)}%)`)}" d="${d}" fill="${n.color}" fill-opacity="0.34" stroke="${n.color}" stroke-opacity="0.62" stroke-width="0.6"/>`
        + `<path class="pas-sk-flow" d="${flowD}" fill="none" stroke="${n.color}" stroke-width="${Math.max(1.2, Math.min(3, n.h * 0.14)).toFixed(1)}" stroke-opacity="0.78" pointer-events="none"/>`;
    }).join('');

    const fMain = compact ? 9.5 : 11;
    const fSub = compact ? 8.8 : 10;
    const leftRects = lPos.map((n, idx) => {
      const ly = lLabelYs[idx];
      return `
        <rect x="${xL}" y="${n.y.toFixed(1)}" width="${barW}" height="${n.h.toFixed(1)}" rx="3" fill="${n.color}"/>
        <text x="${xL - 5}" y="${(ly - 2).toFixed(1)}" text-anchor="end" fill="var(--text-primary)" font-size="${fMain}" font-weight="600">${esc(n.label)}</text>
        <text x="${xL - 5}" y="${(ly + 9).toFixed(1)}" text-anchor="end" fill="var(--text-secondary)" font-size="${fSub}" class="tabular">${num(n.val, 1)} ${esc(unit)}</text>`;
    }).join('');

    // 右侧采用防重叠布局：高度充裕时双行，高度紧凑时单行“名称 数值”避免纵向叠加
    const rightRects = rPos.map((n, idx) => {
      const ly = rLabelYs[idx];
      const singleLine = compact || n.h < 22;
      if (singleLine) {
        return `
          <rect x="${xR}" y="${n.y.toFixed(1)}" width="${barW}" height="${n.h.toFixed(1)}" rx="3" fill="${n.color}"/>
          <text x="${xR + barW + 5}" y="${(ly + 3.5).toFixed(1)}" text-anchor="start" fill="var(--text-primary)" font-size="${fMain}" font-weight="600">${esc(n.label)} <tspan fill="var(--text-secondary)" font-weight="500" font-size="${fSub}">${num(n.val, 1)}${compact ? '' : ' ' + esc(unit)}</tspan></text>`;
      }
      return `
        <rect x="${xR}" y="${n.y.toFixed(1)}" width="${barW}" height="${n.h.toFixed(1)}" rx="3" fill="${n.color}"/>
        <text x="${xR + barW + 6}" y="${(ly - 2).toFixed(1)}" text-anchor="start" fill="var(--text-primary)" font-size="${fMain}" font-weight="600">${esc(n.label)}</text>
        <text x="${xR + barW + 6}" y="${(ly + 10).toFixed(1)}" text-anchor="start" fill="var(--text-secondary)" font-size="${fSub}" class="tabular">${num(n.val, 1)} ${esc(unit)}</text>`;
    }).join('');

    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:${H}px;display:block">
      ${leftRibbons}
      ${rightRibbons}
      ${leftRects}
      <rect x="${xM}" y="${midY.toFixed(1)}" width="${barW}" height="${midH.toFixed(1)}" rx="4" fill="${midNode.color || 'var(--accent)'}"/>
      <text x="${W / 2}" y="${(padTop - 5).toFixed(1)}" text-anchor="middle" fill="var(--text-primary)" font-size="${fSub}" font-weight="600">${esc(midNode.label)} (${num(total, 1)} ${esc(unit)})</text>
      ${rightRects}
    </svg>`;

    host.querySelectorAll('.pas-sk-link').forEach((path) => {
      bindSvgTip(path, () => path.dataset.skTip);
    });
  }

  /**
   * 环形饼图（左侧圆环 + 中心主指标 + 右侧紧凑图例）
   */
  function renderDonut(host, {
    slices = [],
    centerTitle = '总计',
    centerValue = null,
    size = 112,
    emptyText = '暂无数据',
  } = {}) {
    if (!host) return;
    const clean = slices.map((s) => ({ ...s, val: Math.max(0, Number(s.value) || 0) }));
    const total = clean.reduce((sum, s) => sum + s.val, 0);
    const r = 40;
    const cx = 56;
    const cy = 56;
    const circ = 2 * Math.PI * r;
    let offset = 0;

    const segs = total > 0
      ? clean.filter((s) => s.val > 0).map((s) => {
        const frac = s.val / total;
        const len = Math.max(2, frac * circ);
        const dash = `${len.toFixed(2)} ${(circ - len).toFixed(2)}`;
        const curOff = offset;
        offset += len;
        return `<circle class="pas-donut-seg" data-tip="${esc(`<strong>${s.label}</strong><br>${s.val} (${(frac * 100).toFixed(1)}%)`)}" cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="13" stroke-dasharray="${dash}" stroke-dashoffset="${(-curOff).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"/>`;
      }).join('')
      : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--border-color)" stroke-width="12"/>`;

    const centerVal = centerValue != null ? centerValue : String(total);
    const legendHtml = clean.map((s) => {
      const pct = total > 0 ? `${((s.val / total) * 100).toFixed(0)}%` : '0%';
      return `<div class="pas-donut-leg-row"><span><i style="background:${s.color}"></i>${esc(s.label)}</span><strong class="tabular">${s.val} <small>${pct}</small></strong></div>`;
    }).join('');

    host.innerHTML = `<div class="pas-donut-box">
      <svg viewBox="0 0 112 112" style="width:${size}px;height:${size}px;flex:0 0 ${size}px">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--bg-subtle)" stroke-width="13"/>
        ${segs}
        <text x="${cx}" y="${cy - 1}" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-weight="700" class="tabular">${esc(centerVal)}</text>
        <text x="${cx}" y="${cy + 13}" text-anchor="middle" fill="var(--text-secondary)" font-size="9.5">${esc(centerTitle)}</text>
      </svg>
      <div class="pas-donut-legend">${legendHtml || `<span style="color:var(--text-muted)">${esc(emptyText)}</span>`}</div>
    </div>`;

    host.querySelectorAll('.pas-donut-seg').forEach((seg) => {
      bindSvgTip(seg, () => seg.dataset.tip);
    });
  }

  /**
   * 立体刻度半圆工程仪表盘（安全评分 / 合格率 / 负载指标）
   */
  function renderGauge(host, {
    value = 0,
    max = 100,
    label = '',
    unit = '',
    statusText = '',
    width = 168,
    height = 96,
  } = {}) {
    if (!host) return;
    const v = Math.max(0, Math.min(max, Number(value) || 0));
    const ratio = max > 0 ? v / max : 0;
    const color = ratio >= 0.8 ? '#22c55e' : (ratio >= 0.6 ? '#f59e0b' : '#ef4444');
    const r = 56;
    const cx = 84;
    const cy = 74;
    const arcLen = Math.PI * r;
    const filled = Math.max(0, ratio * arcLen);
    // 末端指示点坐标（从左 180° 顺时针扫到右 0°）
    const angle = Math.PI * (1 - ratio);
    const dotX = cx + r * Math.cos(angle);
    const dotY = cy - r * Math.sin(angle);
    // 外圈刻度线（0, 20, 40, 60, 80, 100）
    const ticks = [0, 0.2, 0.4, 0.6, 0.8, 1].map((frac) => {
      const a = Math.PI * (1 - frac);
      const x1 = cx + (r + 7) * Math.cos(a);
      const y1 = cy - (r + 7) * Math.sin(a);
      const x2 = cx + (r + 11) * Math.cos(a);
      const y2 = cy - (r + 11) * Math.sin(a);
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--text-secondary)" stroke-opacity="0.45" stroke-width="1.3"/>`;
    }).join('');
    // 外圈三色警戒参考细弧（0-60 红，60-80 橙，80-100 绿）
    const rOuter = r + 5.5;
    const arcSeg = (f0, f1, strokeCol) => {
      const a0 = Math.PI * (1 - f0);
      const a1 = Math.PI * (1 - f1);
      const x0 = cx + rOuter * Math.cos(a0);
      const y0 = cy - rOuter * Math.sin(a0);
      const x1 = cx + rOuter * Math.cos(a1);
      const y1 = cy - rOuter * Math.sin(a1);
      return `<path d="M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${rOuter} ${rOuter} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}" fill="none" stroke="${strokeCol}" stroke-width="2.2" stroke-opacity="0.55"/>`;
    };

    host.innerHTML = `<div class="pas-gauge-box">
      <svg viewBox="0 0 168 96" style="width:${width}px;height:${height}px;display:block;margin:0 auto">
        ${arcSeg(0, 0.59, '#ef4444')}
        ${arcSeg(0.61, 0.79, '#f59e0b')}
        ${arcSeg(0.81, 1.0, '#22c55e')}
        ${ticks}
        <path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="var(--bg-subtle)" stroke-width="11" stroke-linecap="round"/>
        <path class="pas-gauge-arc" d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="${color}" stroke-width="11" stroke-linecap="round" stroke-dasharray="${filled.toFixed(1)} ${arcLen.toFixed(1)}"/>
        <circle cx="${dotX.toFixed(1)}" cy="${dotY.toFixed(1)}" r="4.5" fill="var(--bg-surface)" stroke="${color}" stroke-width="2.6"/>
        <text x="${cx}" y="${cy - 14}" text-anchor="middle" fill="var(--text-primary)" font-size="24" font-weight="800" class="tabular">${num(v, 1)}<tspan font-size="11" font-weight="600" fill="var(--text-secondary)">${esc(unit)}</tspan></text>
        <text x="${cx}" y="${cy + 5}" text-anchor="middle" fill="${color}" font-size="11" font-weight="700">${esc(statusText || label)}</text>
      </svg>
    </div>`;
  }

  /**
   * 形象化数据流/清洗流水线图（节点 + 动态流光箭头 + 占比进度条 + 点击下钻）
   */
  function renderPipelineFlow(host, { steps = [], emptyText = '—' } = {}) {
    if (!host) return;
    if (!steps.length) {
      host.innerHTML = `<div class="se-empty">${esc(emptyText)}</div>`;
      return;
    }
    const maxVal = Math.max(1, ...steps.map((s) => Number(s.value) || 0));
    host.innerHTML = `<div class="pas-pipe-list">${steps.map((s, idx) => {
      const val = Number(s.value) || 0;
      const pct = s.pct != null ? Math.max(0, Math.min(100, Number(s.pct))) : Math.min(100, (val / maxVal) * 100);
      const tone = s.tone || 'accent';
      const tagOpen = s.href ? `<a class="pas-pipe-node tone-${esc(tone)}" href="${esc(s.href)}"` : `<div class="pas-pipe-node tone-${esc(tone)}"`;
      const tagClose = s.href ? '</a>' : '</div>';
      const tip = s.tip || `${s.label}：${s.display ?? val}`;
      const arrow = idx < steps.length - 1 ? '<div class="pas-pipe-arrow" aria-hidden="true"><span></span></div>' : '';
      return `${tagOpen} data-pipe-tip="${esc(tip)}">
          <div class="pas-pipe-top">
            <span class="pas-pipe-badge">${idx + 1}</span>
            <span class="pas-pipe-name">${esc(s.label)}</span>
            <strong class="pas-pipe-val tabular">${esc(s.display != null ? s.display : String(val))}</strong>
          </div>
          <div class="pas-pipe-bar"><i style="width:${Math.max(val > 0 ? 4 : 0, pct).toFixed(1)}%"></i></div>
        ${tagClose}${arrow}`;
    }).join('')}</div>`;
    host.querySelectorAll('.pas-pipe-node').forEach((node) => {
      bindSvgTip(node, () => node.dataset.pipeTip);
    });
  }

  /**
   * 多维健康画像雷达图（5~6 维工程指标雷达，带渐变多边形与悬停提示）
   */
  function renderRadarChart(host, {
    axes = [],
    size = 172,
    color = 'var(--accent)',
    emptyText = '—',
  } = {}) {
    if (!host) return;
    if (!axes.length) {
      host.innerHTML = `<div class="se-empty">${esc(emptyText)}</div>`;
      return;
    }
    const W = 220;
    const H = 176;
    const cx = W / 2;
    const cy = H / 2 + 4;
    const R = 58;
    const n = axes.length;
    const angleOf = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const pt = (i, frac) => {
      const a = angleOf(i);
      return [cx + R * frac * Math.cos(a), cy + R * frac * Math.sin(a)];
    };

    const rings = [0.25, 0.5, 0.75, 1].map((f) => {
      const pts = axes.map((_, i) => pt(i, f).map((v) => v.toFixed(1)).join(',')).join(' ');
      return `<polygon points="${pts}" fill="none" stroke="var(--grid-line)" stroke-width="${f === 1 ? 1.2 : 0.8}" stroke-dasharray="${f === 1 ? 'none' : '2 2'}"/>`;
    }).join('');

    const spokes = axes.map((ax, i) => {
      const [x, y] = pt(i, 1);
      const [lx, ly] = pt(i, 1.24);
      const anchor = Math.abs(lx - cx) < 8 ? 'middle' : (lx > cx ? 'start' : 'end');
      return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--grid-line)" stroke-width="0.9"/>`
        + `<text x="${lx.toFixed(1)}" y="${(ly + 3.5).toFixed(1)}" text-anchor="${anchor}" fill="var(--text-secondary)" font-size="10.5" font-weight="600">${esc(ax.label)}</text>`;
    }).join('');

    const dataPts = axes.map((ax, i) => {
      const ratio = Math.max(0.06, Math.min(1, (Number(ax.value) || 0) / (Number(ax.max) || 100)));
      return { xy: pt(i, ratio), ax, ratio };
    });
    const polyPts = dataPts.map((p) => p.xy.map((v) => v.toFixed(1)).join(',')).join(' ');
    const dots = dataPts.map((p) => {
      const tip = `<strong>${p.ax.label}</strong><br>${num(p.ax.value, 1)}${p.ax.unit || '%'}${p.ax.sub ? `<br>${p.ax.sub}` : ''}`;
      return `<circle class="pas-radar-dot" data-rd-tip="${esc(tip)}" cx="${p.xy[0].toFixed(1)}" cy="${p.xy[1].toFixed(1)}" r="3.8" fill="${color}" stroke="var(--bg-surface)" stroke-width="1.6"/>`;
    }).join('');

    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:${size}px;display:block">
      ${rings}
      ${spokes}
      <polygon points="${polyPts}" fill="${color}" fill-opacity="0.22" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>
      ${dots}
    </svg>`;
    host.querySelectorAll('.pas-radar-dot').forEach((el) => {
      bindSvgTip(el, () => el.dataset.rdTip);
    });
  }

  /**
   * 竖向分段分布直方图（母线电压区间 / 支路负载区间分布）
   */
  function renderHistogram(host, {
    bins = [],
    unit = '',
    height = 104,
    emptyText = '—',
  } = {}) {
    if (!host) return;
    if (!bins.length) {
      host.innerHTML = `<div class="se-empty">${esc(emptyText)}</div>`;
      return;
    }
    const total = bins.reduce((s, b) => s + (Number(b.count) || 0), 0);
    const maxCnt = Math.max(1, ...bins.map((b) => Number(b.count) || 0));
    const toneColor = {
      ok: 'var(--sem-ok)',
      info: '#38bdf8',
      accent: 'var(--accent)',
      warn: 'var(--sem-warn)',
      danger: 'var(--sem-danger)',
    };
    host.innerHTML = `<div class="pas-hist-grid" style="height:${height}px">${bins.map((b) => {
      const cnt = Number(b.count) || 0;
      const pctH = cnt > 0 ? Math.max(10, (cnt / maxCnt) * 100) : 4;
      const share = total > 0 ? ((cnt / total) * 100).toFixed(1) : '0.0';
      const col = b.color || toneColor[b.tone] || 'var(--accent)';
      const tip = `<strong>${b.label}</strong><br>${cnt} ${unit} (${share}%)`;
      return `<div class="pas-hist-col" data-hist-tip="${esc(tip)}">
        <div class="pas-hist-cnt tabular" style="color:${cnt > 0 ? col : 'var(--text-secondary)'}">${cnt}</div>
        <div class="pas-hist-track">
          <div class="pas-hist-bar" style="height:${pctH.toFixed(1)}%;background:${col};opacity:${cnt > 0 ? '0.88' : '0.18'}"></div>
        </div>
        <div class="pas-hist-lbl tabular" title="${esc(b.label)}">${esc(b.label)}</div>
      </div>`;
    }).join('')}</div>`;
    host.querySelectorAll('.pas-hist-col').forEach((el) => {
      bindSvgTip(el, () => el.dataset.histTip);
    });
  }

  /**
   * 预想故障全景热力矩阵墙（N-0 / N-1 / N-k 状态瓷砖阵列 + 悬停明细 + 点击下钻）
   */
  function renderHeatMatrix(host, {
    cells = [],
    onClickCell = null,
    emptyText = '—',
  } = {}) {
    if (!host) return;
    if (!cells.length) {
      host.innerHTML = `<div class="se-empty">${esc(emptyText)}</div>`;
      return;
    }
    const sevMeta = {
      critical: { cls: 'sev-critical', badge: '危' },
      high: { cls: 'sev-high', badge: '高' },
      medium: { cls: 'sev-medium', badge: '中' },
      low: { cls: 'sev-low', badge: '低' },
      normal: { cls: 'sev-ok', badge: '安' },
    };
    host.innerHTML = `<div class="pas-heat-matrix">${cells.map((c, idx) => {
      const sev = !c.converged ? 'critical' : (c.severity || (c.risk_count > 0 ? 'medium' : 'normal'));
      const meta = sevMeta[sev] || sevMeta.normal;
      const isWeather = String(c.category || '') === 'Weather';
      const shortName = String(c.contingency_name || '').replace(/^(N-[01k]|气象)\s*[:：\-]?\s*/i, '');
      const catTag = isWeather ? '❄ 气象' : c.category;
      const tip = [
        `<strong>${esc(c.contingency_name)}</strong> (${esc(isWeather ? '气象/负荷扰动' : c.category)})`,
        c.target_desc ? `<span style="color:var(--text-secondary)">${esc(c.target_desc)}</span>` : '',
        `收敛: <strong>${c.converged ? 'OK' : '发散'}</strong> · 风险: <strong>${c.risk_count}</strong>`,
        `最大负载: <strong>${num(c.max_loading_pct, 1)}%</strong> · 失电: <strong>${num(c.load_loss_kw, 1)}</strong>`,
        c.min_v_pu != null ? `最低电压: <strong>${num(c.min_v_pu, 4)} pu</strong>` : '',
      ].filter(Boolean).join('<br>');
      return `<button type="button" class="pas-heat-tile ${meta.cls}${isWeather ? ' is-weather' : ''}" data-heat-idx="${idx}" data-heat-tip="${esc(tip)}">
        <span class="pas-heat-cat">${esc(catTag)}</span>
        <span class="pas-heat-name">${esc(shortName || c.contingency_name)}</span>
        <span class="pas-heat-num tabular">${c.converged ? (c.risk_count > 0 ? `${c.risk_count}险` : '✓') : '发散'}</span>
      </button>`;
    }).join('')}</div>`;
    host.querySelectorAll('.pas-heat-tile').forEach((tile) => {
      bindSvgTip(tile, () => tile.dataset.heatTip);
      if (typeof onClickCell === 'function') {
        tile.addEventListener('click', () => {
          const item = cells[Number(tile.dataset.heatIdx)];
          if (item) onClickCell(item);
        });
      }
    });
  }

  /**
   * 水平分级柱状图（支持阈值参考线、点击联动设备 360° 抽屉）
   */
  function renderBarChart(host, {
    items = [],
    maxVal = null,
    unit = '%',
    threshold = null,
    digits = 1,
    emptyText = '暂无数据',
  } = {}) {
    if (!host) return;
    if (!items.length) {
      host.innerHTML = `<div class="se-empty">${esc(emptyText)}</div>`;
      return;
    }
    const peak = Math.max(
      maxVal || 0,
      threshold ? threshold * 1.15 : 0,
      ...items.map((x) => Number(x.value) || 0),
      1e-6,
    );
    const thrPct = threshold != null ? Math.min(100, (threshold / peak) * 100) : null;

    host.innerHTML = `<div class="pas-bar-list">${items.map((it) => {
      const val = Math.max(0, Number(it.value) || 0);
      const pct = Math.min(100, (val / peak) * 100);
      const color = it.color || (threshold != null
        ? (val >= threshold * 1.25 ? '#ef4444' : (val >= threshold ? '#f59e0b' : 'var(--accent)'))
        : 'var(--accent)');
      const labelHtml = it.device
        ? `<a class="pas-clickable" data-pas-device="${esc(it.device)}" title="打开 ${esc(it.device)} 360° 全景档案">${esc(it.label)}</a>`
        : `<span>${esc(it.label)}</span>`;
      return `<div class="pas-bar-row" data-bar-tip="${esc(`<strong>${it.label}</strong><br>${num(val, digits)} ${unit}${it.sub ? `<br>${it.sub}` : ''}`)}">
        <div class="pas-bar-label">${labelHtml}</div>
        <div class="pas-bar-track">
          ${thrPct != null ? `<span class="pas-bar-thr" style="left:${thrPct.toFixed(1)}%"></span>` : ''}
          <span class="pas-bar-fill" style="width:${Math.max(2, pct).toFixed(1)}%;background:${color}"></span>
        </div>
        <div class="pas-bar-val tabular">${num(val, digits)}${esc(unit)}${it.subShort ? ` <small>${esc(it.subShort)}</small>` : ''}</div>
      </div>`;
    }).join('')}</div>`;

    host.querySelectorAll('.pas-bar-row').forEach((row) => {
      bindSvgTip(row, () => row.dataset.barTip);
    });
  }

  /**
   * 双向偏差柱状图（例如以 1.00 pu 为中轴展现电压偏低/偏高幅度）
   */
  function renderDivergingBar(host, {
    items = [],
    center = 1.0,
    span = 0.22,
    lowWarn = 0.93,
    highWarn = 1.07,
    unit = 'pu',
    emptyText = '暂无电压越限设备',
  } = {}) {
    if (!host) return;
    if (!items.length) {
      host.innerHTML = `<div class="se-empty">${esc(emptyText)}</div>`;
      return;
    }
    const maxDev = Math.max(span, ...items.map((x) => Math.abs((Number(x.value) || center) - center)));
    host.innerHTML = `<div class="pas-bar-list">${items.map((it) => {
      const val = Number(it.value) || center;
      const dev = val - center;
      const pct = Math.min(50, (Math.abs(dev) / maxDev) * 50);
      const isBad = val < lowWarn || val > highWarn;
      const color = isBad ? '#ef4444' : (dev < 0 ? '#f59e0b' : '#38bdf8');
      const leftPos = dev < 0 ? (50 - pct) : 50;
      const labelHtml = it.device
        ? `<a class="pas-clickable" data-pas-device="${esc(it.device)}" title="打开 ${esc(it.device)} 360° 全景档案">${esc(it.label)}</a>`
        : `<span>${esc(it.label)}</span>`;
      const sign = dev >= 0 ? '+' : '';
      return `<div class="pas-bar-row" data-bar-tip="${esc(`<strong>${it.label}</strong><br>${val.toFixed(4)} ${unit}（偏差 ${sign}${(dev * 100).toFixed(2)}%）${it.sub ? `<br>${it.sub}` : ''}`)}">
        <div class="pas-bar-label">${labelHtml}</div>
        <div class="pas-bar-track pas-div-track">
          <span class="pas-div-zero"></span>
          <span class="pas-bar-fill" style="position:absolute;left:${leftPos.toFixed(1)}%;width:${Math.max(2, pct).toFixed(1)}%;background:${color}"></span>
        </div>
        <div class="pas-bar-val tabular ${isBad ? 'bad' : ''}">${val.toFixed(4)} ${esc(unit)}</div>
      </div>`;
    }).join('')}</div>`;

    host.querySelectorAll('.pas-bar-row').forEach((row) => {
      bindSvgTip(row, () => row.dataset.barTip);
    });
  }

  /* ==================== 4. 单设备 360° 全景右侧抽屉 ==================== */
  let _activeOverlay = null;
  function closeOverlay() {
    if (_activeOverlay) {
      _activeOverlay.remove();
      _activeOverlay = null;
    }
  }

  async function openDeviceDrawer(deviceName) {
    const name = String(deviceName || '').trim();
    if (!name) return;
    closeOverlay();
    const wrap = document.createElement('div');
    wrap.className = 'pas-drawer-backdrop';
    wrap.innerHTML = `
      <aside class="pas-drawer" role="dialog" aria-label="设备全景档案">
        <div class="pas-drawer-head">
          <h3><span>${esc(name)}</span><span class="se-pill neutral" id="pas-dr-type">加载中…</span></h3>
          <button class="se-btn compact" id="pas-dr-close">✕</button>
        </div>
        <div class="pas-drawer-links" id="pas-dr-links"></div>
        <div class="pas-drawer-body" id="pas-dr-body">
          <div style="color:var(--text-muted);font-size:12px">正在聚合 SE / LF / CA 与安全限值数据…</div>
        </div>
      </aside>`;
    wrap.addEventListener('click', (e) => { if (e.target === wrap) closeOverlay(); });
    wrap.querySelector('#pas-dr-close').addEventListener('click', closeOverlay);
    document.body.appendChild(wrap);
    _activeOverlay = wrap;

    try {
      const resp = await fetch(`/api/device/profile?name=${encodeURIComponent(name)}`);
      const json = await resp.json();
      if (!resp.ok || !json.ok) throw new Error(json.error || `HTTP ${resp.status}`);
      const d = json.data;
      const typeEl = wrap.querySelector('#pas-dr-type');
      if (typeEl) typeEl.textContent = d.device_type || '设备';

      const linksEl = wrap.querySelector('#pas-dr-links');
      if (linksEl) {
        linksEl.innerHTML = [
          `<a class="se-btn compact" href="${esc(d.links.se_flow)}">SE 接线图定位 ↗</a>`,
          `<a class="se-btn compact primary" href="${esc(d.links.lf_flow)}">LF 潮流图定位 ↗</a>`,
          `<a class="se-btn compact" href="${esc(d.links.ca_graph)}">CA 风险图定位 ↗</a>`,
          `<a class="se-btn compact" href="${esc(d.links.se_measurements)}">SE 量测明细 ↗</a>`,
        ].join('');
      }

      const seRows = (d.se_measurements || []).map((m) => `
        <tr><td>${esc(m.meas_type)}</td><td class="tabular">${num(m.meas_value, 3)}</td><td class="tabular">${num(m.est_value, 3)}</td><td class="tabular">${num(m.residual, 3)}</td></tr>`).join('');
      const lfBusRows = (d.lf_buses || []).map((b) => `
        <tr><td>母线 ${esc(b.domain || '')}</td><td class="tabular">${num(b.v_pu, 4)} pu</td><td class="tabular">${num(b.v_actual, 2)} ${esc(b.u_unit || 'V')}</td><td>${b.v_status && b.v_status !== 'normal' ? `<span class="se-pill bad">${esc(b.v_status)}</span>` : '<span class="se-pill ok">正常</span>'}</td></tr>`).join('');
      const lfBrRows = (d.lf_branches || []).map((b) => `
        <tr><td>${esc(b.device_type || '支路')}</td><td class="tabular">${num(b.p_from ?? b.p, 2)} kW</td><td class="tabular">${num(b.loading_pct, 1)}%</td><td>${b.load_status && b.load_status !== 'normal' ? `<span class="se-pill warn">${esc(b.load_status)}</span>` : '<span class="se-pill ok">正常</span>'}</td></tr>`).join('');
      const caRows = (d.ca_risks || []).map((r) => `
        <tr><td><span class="se-pill ${r.severity === 'critical' || r.severity === 'high' ? 'bad' : 'warn'}">${esc(r.severity)}</span></td><td>${esc(r.contingency_name)}</td><td>${esc(r.detail)}</td></tr>`).join('');
      const limRows = (d.limits || []).map((l) => `
        <tr><td>${esc(l.field)}</td><td class="tabular">${l.lower_value ?? '—'} ~ ${l.upper_value ?? '—'} ${esc(l.unit || '')}</td><td>${l.enabled ? '启用' : '停用'}</td></tr>`).join('');

      wrap.querySelector('#pas-dr-body').innerHTML = `
        <section class="pas-drawer-sec">
          <h4><span>潮流分析 LF 状态</span><span class="tabular">LF #${esc(d.run_ids?.lf ?? '—')}</span></h4>
          ${(lfBusRows || lfBrRows) ? `<table class="pas-mini-table"><thead><tr><th>类别</th><th>关键值</th><th>电压/负载</th><th>状态</th></tr></thead><tbody>${lfBusRows}${lfBrRows}</tbody></table>` : '<div style="color:var(--text-muted);font-size:12px">暂无 LF 结果</div>'}
        </section>
        <section class="pas-drawer-sec">
          <h4><span>静态安全 CA 风险 (${(d.ca_risks || []).length})</span><span class="tabular">CA #${esc(d.run_ids?.ca ?? '—')}</span></h4>
          ${caRows ? `<table class="pas-mini-table"><thead><tr><th>等级</th><th>故障场景</th><th>详情</th></tr></thead><tbody>${caRows}</tbody></table>` : '<div style="color:var(--text-muted);font-size:12px">未涉及当前 CA 风险</div>'}
        </section>
        <section class="pas-drawer-sec">
          <h4><span>状态估计 SE 量测 (${(d.se_measurements || []).length})</span><span class="tabular">SE #${esc(d.run_ids?.se ?? '—')}</span></h4>
          ${seRows ? `<table class="pas-mini-table"><thead><tr><th>量测类型</th><th>量测值</th><th>估计值</th><th>残差</th></tr></thead><tbody>${seRows}</tbody></table>` : '<div style="color:var(--text-muted);font-size:12px">暂无 SE 量测明细</div>'}
        </section>
        <section class="pas-drawer-sec">
          <h4><span>安全限值配置 (${(d.limits || []).length})</span></h4>
          ${limRows ? `<table class="pas-mini-table"><thead><tr><th>字段</th><th>限值范围</th><th>状态</th></tr></thead><tbody>${limRows}</tbody></table>` : '<div style="color:var(--text-muted);font-size:12px">未配置专属设备限值（沿用全局阈值）</div>'}
        </section>`;
    } catch (err) {
      wrap.querySelector('#pas-dr-body').innerHTML = `<div style="color:var(--sem-danger);font-size:12.5px">加载设备档案失败：${esc(err.message)}</div>`;
    }
  }

  /* ==================== 5. 历史断面 A/B Diff 对比弹窗 ==================== */
  async function openDiffModal(defaultMod = 'lf') {
    closeOverlay();
    const wrap = document.createElement('div');
    wrap.className = 'pas-cmd-backdrop';
    wrap.style.paddingTop = '6vh';
    wrap.innerHTML = `
      <div class="pas-diff-modal" role="dialog" aria-label="历史断面对比">
        <div class="pas-drawer-head">
          <h3>历史断面 A/B 差异对比 (Snapshot Diff)</h3>
          <button class="se-btn compact" id="pas-diff-close">✕</button>
        </div>
        <div class="pas-diff-bar">
          <select id="pas-diff-mod" class="se-select compact">
            <option value="lf" ${defaultMod === 'lf' ? 'selected' : ''}>潮流分析 LF</option>
            <option value="ca" ${defaultMod === 'ca' ? 'selected' : ''}>静态安全 CA</option>
            <option value="se" ${defaultMod === 'se' ? 'selected' : ''}>状态估计 SE</option>
          </select>
          <span style="font-size:12px;color:var(--text-muted)">基线 A</span>
          <select id="pas-diff-a" class="se-select compact"></select>
          <span style="font-size:12px;color:var(--text-muted)">对比 B</span>
          <select id="pas-diff-b" class="se-select compact"></select>
          <button class="se-btn compact primary" id="pas-diff-go">对比</button>
        </div>
        <div id="pas-diff-kpis" class="pas-diff-kpis"></div>
        <div style="flex:1;overflow:auto;padding:0 14px 14px">
          <table class="pas-mini-table">
            <thead><tr><th>设备 / 场景</th><th>变化指标</th><th>断面 A</th><th>断面 B</th><th>差值 Δ</th></tr></thead>
            <tbody id="pas-diff-rows"><tr><td colspan="5">正在加载…</td></tr></tbody>
          </table>
        </div>
      </div>`;
    wrap.addEventListener('click', (e) => { if (e.target === wrap) closeOverlay(); });
    wrap.querySelector('#pas-diff-close').addEventListener('click', closeOverlay);
    document.body.appendChild(wrap);
    _activeOverlay = wrap;

    const modSel = wrap.querySelector('#pas-diff-mod');
    const aSel = wrap.querySelector('#pas-diff-a');
    const bSel = wrap.querySelector('#pas-diff-b');

    async function loadDiff(keepSelection = false) {
      const mod = modSel.value;
      const qs = new URLSearchParams({ module: mod });
      if (keepSelection && aSel.value) qs.set('a', aSel.value);
      if (keepSelection && bSel.value) qs.set('b', bSel.value);
      try {
        const resp = await fetch(`/api/diff?${qs.toString()}`);
        const json = await resp.json();
        if (!resp.ok || !json.ok) throw new Error(json.error || `HTTP ${resp.status}`);
        const d = json.data;
        const opts = (d.available_runs || []).map((r) => `<option value="${r.run_id}">${esc(r.label)}</option>`).join('');
        aSel.innerHTML = opts || '<option value="">无可用断面</option>';
        bSel.innerHTML = opts || '<option value="">无可用断面</option>';
        if (d.run_a) aSel.value = String(d.run_a);
        if (d.run_b) bSel.value = String(d.run_b);

        wrap.querySelector('#pas-diff-kpis').innerHTML = (d.kpis || []).map((k) => {
          const dv = k.delta;
          const cls = dv == null || Number(dv) === 0 ? 'pas-delta-zero' : (Number(dv) > 0 ? 'pas-delta-pos' : 'pas-delta-neg');
          const sign = dv != null && Number(dv) > 0 ? '+' : '';
          return `<div class="pas-diff-kpi"><div style="color:var(--text-muted);font-size:11px">${esc(k.label)}</div><div class="tabular" style="margin-top:3px;display:flex;justify-content:space-between"><span>${k.a ?? '—'} → <strong>${k.b ?? '—'}</strong></span><span class="${cls}">${dv != null ? `${sign}${dv}` : '—'}</span></div></div>`;
        }).join('');

        wrap.querySelector('#pas-diff-rows').innerHTML = (d.changes || []).map((c) => {
          const dv = c.delta;
          const isNum = typeof dv === 'number';
          const cls = !isNum ? (String(dv).startsWith('+') ? 'pas-delta-pos' : 'pas-delta-neg') : (dv === 0 ? 'pas-delta-zero' : (dv > 0 ? 'pas-delta-pos' : 'pas-delta-neg'));
          const sign = isNum && dv > 0 ? '+' : '';
          return `<tr><td><a class="pas-clickable" data-pas-device="${esc(String(c.device).split(' [')[0])}">${esc(c.device)}</a></td><td>${esc(c.metric)}</td><td class="tabular">${esc(c.a)}</td><td class="tabular">${esc(c.b)}</td><td class="tabular ${cls}">${sign}${esc(dv)}</td></tr>`;
        }).join('') || '<tr><td colspan="5" style="color:var(--text-muted)">两期断面关键指标无显著变化</td></tr>';
      } catch (err) {
        wrap.querySelector('#pas-diff-rows').innerHTML = `<tr><td colspan="5" style="color:var(--sem-danger)">对比加载失败：${esc(err.message)}</td></tr>`;
      }
    }

    modSel.addEventListener('change', () => loadDiff(false));
    wrap.querySelector('#pas-diff-go').addEventListener('click', () => loadDiff(true));
    loadDiff(false);
  }

  /* ==================== 6. Ctrl+K 全站命令面板 ==================== */
  let _cachedDevices = null;
  async function loadDeviceNames() {
    if (_cachedDevices) return _cachedDevices;
    try {
      const resp = await fetch('/api/se/model-catalog');
      const json = await resp.json();
      if (resp.ok && json.ok && json.data) {
        const list = [];
        const seen = new Set();
        const pushDev = (name, type) => {
          const n = String(name || '').trim();
          if (!n || seen.has(n)) return;
          seen.add(n);
          list.push({ name: n, type: String(type || '') });
        };
        if (Array.isArray(json.data.devices)) {
          json.data.devices.forEach((d) => pushDev(d.name || d.device_name, d.device_type || d.table));
        } else if (json.data.devices && typeof json.data.devices === 'object') {
          Object.entries(json.data.devices).forEach(([dt, arr]) => {
            (arr || []).forEach((d) => pushDev(d.name || d.device_name, dt));
          });
        }
        if (json.data.devices_by_type && typeof json.data.devices_by_type === 'object') {
          Object.entries(json.data.devices_by_type).forEach(([dt, arr]) => {
            (arr || []).forEach((d) => pushDev(d.name || d.device_name, dt));
          });
        }
        _cachedDevices = list.slice(0, 500);
        return _cachedDevices;
      }
    } catch { /* ignore */ }
    return [];
  }

  async function openCommandPalette() {
    closeOverlay();
    const wrap = document.createElement('div');
    wrap.className = 'pas-cmd-backdrop';
    wrap.innerHTML = `
      <div class="pas-cmd-modal" role="dialog" aria-label="全站命令面板">
        <input class="pas-cmd-input" id="pas-cmd-q" placeholder="搜索页面、电网设备、14 套风格或操作（如：电化学储能、碳黑琥珀、对比、报告）…" autocomplete="off">
        <div class="pas-cmd-list" id="pas-cmd-list"></div>
        <div class="pas-cmd-foot"><span>↑↓ 选择 · Enter 执行 · Esc 关闭</span><span>快捷键：Ctrl+K 命令 · R 刷新</span></div>
      </div>`;
    wrap.addEventListener('click', (e) => { if (e.target === wrap) closeOverlay(); });
    document.body.appendChild(wrap);
    _activeOverlay = wrap;

    const input = wrap.querySelector('#pas-cmd-q');
    const listEl = wrap.querySelector('#pas-cmd-list');
    let activeIdx = 0;
    let currentItems = [];
    const devices = await loadDeviceNames();
    const themes = (window.PAS_THEME_GROUPS || []).flatMap((g) => g.items.map((it) => ({
      id: it.id,
      label: it.label[getLang()] || it.label['zh-CN'],
      group: g.label[getLang()] || g.label['zh-CN'],
    })));

    function render(qRaw) {
      const q = (qRaw || '').trim().toLowerCase();
      const items = [];
      // 快捷操作
      const sbModeNow = getSidebarMode();
      const sbHiddenNow = sbModeNow === 'docked' ? getSidebarHidden() : !document.documentElement.classList.contains('pas-sidebar-open');
      const actions = [
        { title: '设置南极环境气象工况（辐照 / 风速 / 气温 / 暴风雪）', tag: '气象', run: () => openWeatherModal() },
        { title: sbModeNow === 'float' ? '切换左栏模式：改为内嵌固定' : '切换左栏模式：改为边缘悬浮', tag: '左栏', run: () => { setSidebarMode(sbModeNow === 'float' ? 'docked' : 'float'); closeOverlay(); } },
        { title: sbHiddenNow ? '显示左侧导航栏' : '隐藏左侧导航栏', tag: '左栏', run: () => { setSidebarHidden(!sbHiddenNow); closeOverlay(); } },
        { title: '打开历史断面 A/B 对比 (LF / CA / SE)', tag: '操作', run: () => openDiffModal() },
        { title: '导出 SE→LF→CA 综合分析快照报告 (HTML)', tag: '报告', run: () => { closeOverlay(); window.open('/api/report/snapshot', '_blank'); } },
        { title: '下载软件使用说明书 · PDF 矢量版', tag: '说明书', run: () => { closeOverlay(); if (typeof window.scadaExportFile === 'function') { void window.scadaExportFile({ title: '导出 PAS 软件说明书 (PDF)', filename: 'PAS-Software-Manual.pdf', url: '/api/manual/download?format=pdf', mimeType: 'application/pdf' }); } else { window.location.href = '/api/manual/download?format=pdf'; } } },
        { title: '下载软件使用说明书 · 离线 HTML 版', tag: '说明书', run: () => { closeOverlay(); if (typeof window.scadaExportFile === 'function') { void window.scadaExportFile({ title: '导出 PAS 软件说明书 (HTML)', filename: 'PAS-Software-Manual.html', url: '/api/manual/download?format=html', mimeType: 'text/html;charset=utf-8' }); } else { window.location.href = '/api/manual/download?format=html'; } } },
        { title: '查看数据源健康体检与工作目录', tag: '诊断', run: () => { window.location.href = '/settings.html?tab=datasource'; } },
      ];
      actions.forEach((a) => {
        if (!q || a.title.toLowerCase().includes(q) || a.tag.toLowerCase().includes(q)) items.push({ group: '快捷操作', ...a });
      });
      // 页面跳转
      PAGES.forEach((p) => {
        const hay = `${p.title} ${p.en} ${p.ru} ${p.path}`.toLowerCase();
        if (!q || hay.includes(q)) {
          items.push({ group: '页面导航', title: p.title, tag: p.path, run: () => { window.location.href = p.path; } });
        }
      });
      // 设备 360° 档案
      devices.forEach((d) => {
        const hay = `${d.name} ${d.type}`.toLowerCase();
        if (q && hay.includes(q)) {
          items.push({ group: '设备 360° 档案', title: d.name, tag: d.type, run: () => openDeviceDrawer(d.name) });
        }
      });
      // 14 套主题
      themes.forEach((th) => {
        const hay = `${th.label} ${th.id} ${th.group}`.toLowerCase();
        if (!q || hay.includes(q)) {
          items.push({
            group: '切换视觉风格',
            title: th.label,
            tag: th.group,
            run: () => {
              if (window.PAS_APPLY_THEME) window.PAS_APPLY_THEME(th.id);
              closeOverlay();
            },
          });
        }
      });

      currentItems = items.slice(0, 40);
      activeIdx = 0;
      let htmlOut = '';
      let lastG = '';
      currentItems.forEach((it, idx) => {
        if (it.group !== lastG) {
          htmlOut += `<div class="pas-cmd-group">${esc(it.group)}</div>`;
          lastG = it.group;
        }
        htmlOut += `<button type="button" class="pas-cmd-item ${idx === 0 ? 'active' : ''}" data-idx="${idx}"><span>${esc(it.title)}</span><span class="pas-cmd-tag">${esc(it.tag)}</span></button>`;
      });
      listEl.innerHTML = htmlOut || '<div style="padding:14px;color:var(--text-muted);text-align:center;font-size:12px">无匹配结果</div>';
      listEl.querySelectorAll('.pas-cmd-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = currentItems[Number(btn.dataset.idx)];
          if (item) item.run();
        });
      });
    }

    input.addEventListener('input', () => render(input.value));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeIdx = Math.min(currentItems.length - 1, activeIdx + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeIdx = Math.max(0, activeIdx - 1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (currentItems[activeIdx]) currentItems[activeIdx].run();
        return;
      } else {
        return;
      }
      listEl.querySelectorAll('.pas-cmd-item').forEach((el, i) => {
        el.classList.toggle('active', i === activeIdx);
        if (i === activeIdx) el.scrollIntoView({ block: 'nearest' });
      });
    });

    render('');
    input.focus();
  }

  /* ==================== 7. 全局事件、左栏双模式（悬浮/内嵌+均可隐藏）、大屏投放模式与快捷工具条 ==================== */
  const SB_MODE_KEY = 'pas_sidebar_mode'; // 'float' | 'docked'
  const SB_HIDDEN_KEY = 'pas_sidebar_hidden'; // '0' | '1'
  let _wallClockTimer = null;
  let _sbApi = null;

  function getSidebarMode() {
    try {
      const v = localStorage.getItem(SB_MODE_KEY);
      return v === 'docked' ? 'docked' : 'float';
    } catch {
      return 'float';
    }
  }

  function getSidebarHidden() {
    try {
      return localStorage.getItem(SB_HIDDEN_KEY) === '1';
    } catch {
      return false;
    }
  }

  const SB_RAIL_KEY = 'pas_sidebar_rail';
  const SB_WIDTH_KEY = 'pas_sidebar_w';
  const SB_DEFAULT_W = 218;
  const SB_MIN_W = 176;
  const SB_MAX_W = 340;

  function getSidebarRail() {
    // 全平台统一为双模式（悬浮 / 内嵌），不再使用图标轨模式
    return false;
  }

  function getSidebarWidth() {
    try {
      const v = Number(localStorage.getItem(SB_WIDTH_KEY));
      return Number.isFinite(v) && v >= SB_MIN_W && v <= SB_MAX_W ? Math.round(v) : SB_DEFAULT_W;
    } catch { return SB_DEFAULT_W; }
  }

  function applySidebarWidthVar(w) {
    const clamped = Math.max(SB_MIN_W, Math.min(SB_MAX_W, Math.round(Number(w) || SB_DEFAULT_W)));
    document.documentElement.style.setProperty('--pas-sb-w', `${clamped}px`);
    return clamped;
  }

  function applySidebarRootClasses(mode, hidden, rail = getSidebarRail()) {
    const root = document.documentElement;
    root.classList.add('pas-sb-managed');
    root.classList.toggle('pas-sb-float', mode === 'float');
    root.classList.toggle('pas-sb-docked', mode === 'docked');
    root.classList.toggle('pas-sb-hidden', mode === 'docked' && Boolean(hidden));
    root.classList.toggle('pas-sb-rail', mode === 'docked' && !hidden && Boolean(rail));
    applySidebarWidthVar(getSidebarWidth());
  }

  // 首屏 <head> 阶段同步挂载状态类、禁动画标记与自定义宽度，杜绝切页时左栏走一遍隐藏/显示流程
  document.documentElement.classList.add('pas-sb-boot');
  applySidebarRootClasses(getSidebarMode(), getSidebarHidden(), getSidebarRail());
  const _releasePasSbBoot = () => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.documentElement.classList.remove('pas-sb-boot');
    }));
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _releasePasSbBoot, { once: true });
  else _releasePasSbBoot();

  function sbText(key) {
    const lang = getLang();
    const dict = {
      'zh-CN': {
        float_short: '悬浮',
        dock_short: '内嵌',
        show: '展开左栏',
        to_docked: '内嵌模式',
        to_float: '悬浮模式',
        to_rail: '折叠为紧凑图标轨 (56px)',
        from_rail: '展开完整导航栏',
        hide: '隐藏左栏',
        edge_float: '移至此处悬浮展开导航栏',
        edge_docked: '点击展开左侧导航栏',
        resize_tip: '拖动调整侧栏宽度 · 双击恢复默认',
        drag_sort_tip: '拖动排序（支持 Alt+↑/↓）',
      },
      'en-US': {
        float_short: 'Float',
        dock_short: 'Dock',
        show: 'Show Sidebar',
        to_docked: 'Docked Sidebar',
        to_float: 'Floating Sidebar',
        to_rail: 'Collapse to Icon Rail (56px)',
        from_rail: 'Expand Sidebar',
        hide: 'Hide Sidebar',
        edge_float: 'Hover to peek navigation',
        edge_docked: 'Click to expand sidebar',
        resize_tip: 'Drag to resize · Double-click to reset',
        drag_sort_tip: 'Drag to reorder (Alt+↑/↓)',
      },
      'ru-RU': {
        float_short: 'Поверх',
        dock_short: 'Встр.',
        show: 'Показать панель',
        to_docked: 'Встроенная панель',
        to_float: 'Плавающая панель',
        to_rail: 'Свернуть в панель иконок (56px)',
        from_rail: 'Развернуть панель',
        hide: 'Скрыть панель',
        edge_float: 'Наведите для показа меню',
        edge_docked: 'Нажмите для показа меню',
        resize_tip: 'Потяните ширину · Двойной клик для сброса',
        drag_sort_tip: 'Перетащите для сортировки (Alt+↑/↓)',
      },
    };
    return (dict[lang] || dict['zh-CN'])[key] || key;
  }

  function setSidebarRail(enable) {
    const next = Boolean(enable);
    try { localStorage.setItem(SB_RAIL_KEY, next ? '1' : '0'); } catch { /* ignore */ }
    if (getSidebarMode() !== 'docked') {
      try { localStorage.setItem(SB_MODE_KEY, 'docked'); localStorage.setItem(SB_HIDDEN_KEY, '0'); } catch { /* ignore */ }
    }
    if (_sbApi) _sbApi.sync({ mode: 'docked', hidden: false, rail: next, triggerResize: true });
    else applySidebarRootClasses('docked', false, next);
  }

  function setSidebarMode(nextMode) {
    const mode = nextMode === 'docked' ? 'docked' : 'float';
    try { localStorage.setItem(SB_MODE_KEY, mode); } catch { /* ignore */ }
    if (mode === 'docked') {
      // 切到内嵌时默认展开，方便立即看到切换反馈
      try { localStorage.setItem(SB_HIDDEN_KEY, '0'); } catch { /* ignore */ }
    }
    if (_sbApi) _sbApi.sync({ mode, hidden: mode === 'docked' ? false : true, rail: getSidebarRail(), triggerResize: true });
    else applySidebarRootClasses(mode, mode === 'float', getSidebarRail());
  }

  function setSidebarHidden(hidden) {
    const isHide = Boolean(hidden);
    const mode = getSidebarMode();
    if (mode === 'docked') {
      try { localStorage.setItem(SB_HIDDEN_KEY, isHide ? '1' : '0'); } catch { /* ignore */ }
      if (_sbApi) _sbApi.sync({ mode: 'docked', hidden: isHide, rail: getSidebarRail(), triggerResize: true });
      else applySidebarRootClasses('docked', isHide, getSidebarRail());
    } else if (_sbApi) {
      if (isHide) _sbApi.hideFloatNow();
      else _sbApi.showFloatNow();
    }
  }

  /**
   * 将顶栏无损提升至 .app-shell 顶部全宽通栏，并将 .sidebar 与 <main> 归入下方 .pas-shell-body，
   * 确保左侧栏无论悬浮或内嵌均严格位于顶栏之下、绝不遮挡或挤压顶栏。
   */
  function promoteTopbarAboveSidebar() {
    const shell = document.querySelector('.app-shell');
    if (!shell || shell.dataset.pasTopbarPromoted === '1') return shell?.querySelector(':scope > .se-topbar, :scope > .topbar') || null;
    const sidebar = shell.querySelector(':scope > .sidebar');
    const main = shell.querySelector(':scope > .main, :scope > main');
    const topbar = main?.querySelector(':scope > .se-topbar, :scope > .topbar');
    if (!sidebar || !main || !topbar) return topbar || null;

    shell.dataset.pasTopbarPromoted = '1';
    shell.classList.add('pas-topbar-first');

    const bodyWrap = document.createElement('div');
    bodyWrap.className = 'pas-shell-body';

    // 将顶栏移至 .app-shell 最顶部，其余原有子节点（sidebar / resizer / main）整体归入下方 .pas-shell-body
    const rest = Array.from(shell.children);
    shell.insertBefore(topbar, shell.firstChild);
    shell.appendChild(bodyWrap);
    rest.forEach((child) => {
      if (child !== topbar && child !== bodyWrap) bodyWrap.appendChild(child);
    });

    const syncTopbarHeight = () => {
      const h = Math.round(topbar.getBoundingClientRect().height);
      if (h > 0) document.documentElement.style.setProperty('--pas-topbar-h', `${h}px`);
    };
    syncTopbarHeight();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => requestAnimationFrame(syncTopbarHeight));
      ro.observe(topbar);
    }
    window.addEventListener('resize', syncTopbarHeight);
    return topbar;
  }

  /**
   * 左侧导航栏双模式控制器：
   * - 悬浮模式（默认）：默认隐藏使主内容满屏，鼠标移至顶栏下方左边框附近悬浮滑出，离开自动隐藏，亦支持手动一键隐藏；
   * - 内嵌模式：固定于顶栏下方左侧，支持一键隐藏使主内容满屏、点击左缘手柄重新展开，亦可一键切回悬浮。
   */
  function initSidebarController() {
    const topbar = promoteTopbarAboveSidebar();
    const sidebar = document.querySelector('.app-shell .sidebar');
    if (!sidebar || sidebar.dataset.pasSbBound === '1') return;
    sidebar.dataset.pasSbBound = '1';

    let hotzone = document.querySelector('.pas-edge-hotzone');
    if (!hotzone) {
      hotzone = document.createElement('div');
      hotzone.className = 'pas-edge-hotzone';
      hotzone.setAttribute('aria-hidden', 'true');
      document.body.appendChild(hotzone);
    }

    // 将原左栏品牌控件固定迁移至顶栏最左侧，并在品牌最左侧挂载标准顶栏显隐开关 [◧]；左栏顶部统一为 [悬浮|内嵌][<]
    const brand = sidebar.querySelector('.brand');
    let btnFloat = null;
    let btnDock = null;
    let btnHide = null;
    let btnTopToggle = null;
    const modeBarHtml = `
      <div class="ui-sidebar-mode-seg" role="group" aria-label="Sidebar Mode">
        <button type="button" class="ui-sidebar-mode-btn" id="pas-sb-float-btn" data-pas-sb-mode="float">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="10" height="16" rx="2"/><path d="M17 7h4M17 12h4M17 17h4"/></svg>
          <span data-pas-sb-lbl="float">${sbText('float_short')}</span>
        </button>
        <button type="button" class="ui-sidebar-mode-btn" id="pas-sb-dock-btn" data-pas-sb-mode="docked">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>
          <span data-pas-sb-lbl="docked">${sbText('dock_short')}</span>
        </button>
      </div>
      <button type="button" class="ui-sidebar-hide-btn" id="pas-sb-hide-btn" aria-label="${sbText('hide')}" title="${sbText('hide')}">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
      </button>`;
    if (brand && topbar && !topbar.querySelector('.pas-topbar-brand')) {
      const sbHead = document.createElement('div');
      sbHead.className = 'pas-sb-head ui-sidebar-bar';
      sbHead.innerHTML = modeBarHtml;
      brand.parentNode.insertBefore(sbHead, brand);
      btnFloat = sbHead.querySelector('#pas-sb-float-btn');
      btnDock = sbHead.querySelector('#pas-sb-dock-btn');
      btnHide = sbHead.querySelector('#pas-sb-hide-btn');

      brand.classList.add('pas-topbar-brand');
      brand.setAttribute('role', 'link');
      brand.setAttribute('tabindex', '0');
      brand.title = 'PAS 在线分析平台 · 返回总览';
      const goOverview = () => {
        if (!location.pathname.endsWith('/overview.html')) location.href = '/overview.html';
      };
      brand.addEventListener('click', goOverview);
      brand.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          goOverview();
        }
      });
      topbar.insertBefore(brand, topbar.firstChild);
    } else if (!sidebar.querySelector('.pas-sb-head')) {
      const sbHead = document.createElement('div');
      sbHead.className = 'pas-sb-head ui-sidebar-bar';
      sbHead.innerHTML = modeBarHtml;
      sidebar.prepend(sbHead);
      btnFloat = sbHead.querySelector('#pas-sb-float-btn');
      btnDock = sbHead.querySelector('#pas-sb-dock-btn');
      btnHide = sbHead.querySelector('#pas-sb-hide-btn');
    }
    if (topbar && !topbar.querySelector('#pas-topbar-sb-toggle')) {
      btnTopToggle = document.createElement('button');
      btnTopToggle.id = 'pas-topbar-sb-toggle';
      btnTopToggle.type = 'button';
      btnTopToggle.className = 'ui-sidebar-toggle pas-topbar-sb-toggle';
      btnTopToggle.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>';
      topbar.insertBefore(btnTopToggle, topbar.firstChild);
    } else if (topbar) {
      btnTopToggle = topbar.querySelector('#pas-topbar-sb-toggle');
    }

    // ⑤ 注入侧栏右边缘 6px 隐形拖拽调宽热区（支持 Pointer Events 跟手拖动 + 双击复位）
    let resizer = sidebar.querySelector('.pas-sb-resizer');
    if (!resizer) {
      resizer = document.createElement('div');
      resizer.className = 'pas-sb-resizer';
      resizer.setAttribute('role', 'separator');
      resizer.setAttribute('aria-orientation', 'vertical');
      resizer.title = sbText('resize_tip');
      sidebar.appendChild(resizer);

      let dragging = false;
      let startX = 0;
      let startW = SB_DEFAULT_W;
      resizer.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || getSidebarMode() !== 'docked' || getSidebarRail()) return;
        dragging = true;
        startX = e.clientX;
        startW = sidebar.getBoundingClientRect().width || getSidebarWidth();
        resizer.setPointerCapture(e.pointerId);
        resizer.classList.add('is-dragging');
        document.body.classList.add('is-resizing-col');
      });
      resizer.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        applySidebarWidthVar(startW + (e.clientX - startX));
      });
      const finishResize = (e) => {
        if (!dragging) return;
        dragging = false;
        if (e && resizer.hasPointerCapture?.(e.pointerId)) resizer.releasePointerCapture(e.pointerId);
        resizer.classList.remove('is-dragging');
        document.body.classList.remove('is-resizing-col');
        const finalW = applySidebarWidthVar(sidebar.getBoundingClientRect().width);
        try { localStorage.setItem(SB_WIDTH_KEY, String(finalW)); } catch { /* ignore */ }
        window.dispatchEvent(new Event('resize'));
        if (typeof window._pasSyncNavIndicator === 'function') window._pasSyncNavIndicator(false);
      };
      resizer.addEventListener('pointerup', finishResize);
      resizer.addEventListener('pointercancel', finishResize);
      resizer.addEventListener('dblclick', () => {
        applySidebarWidthVar(SB_DEFAULT_W);
        try { localStorage.setItem(SB_WIDTH_KEY, String(SB_DEFAULT_W)); } catch { /* ignore */ }
        window.dispatchEvent(new Event('resize'));
        if (typeof window._pasSyncNavIndicator === 'function') setTimeout(() => window._pasSyncNavIndicator(false), 210);
      });
    }

    const SVG_RAIL_COLLAPSE = '<svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="9" y1="4" x2="9" y2="20"/><polyline points="15 9 12 12 15 15"/></svg>';
    const SVG_RAIL_EXPAND = '<svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="9" y1="4" x2="9" y2="20"/><polyline points="13 9 16 12 13 15"/></svg>';
    const SVG_PIN = '<svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="9" y1="4" x2="9" y2="20"/></svg>';
    const SVG_FLOAT = '<svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" stroke-dasharray="3 2"/><rect x="5" y="6" width="6" height="12" rx="1" fill="currentColor" fill-opacity="0.22"/></svg>';

    let hideTimer = null;
    let isPeeking = false;
    let suppressEdgeUntil = 0;
    const TRIGGER_X = 14;
    const HIDE_DELAY_MS = 220;

    const isEffectiveFloat = () => getSidebarMode() === 'float' || document.body.classList.contains('pas-wall-mode');

    const cancelHide = () => {
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
    };

    const showFloat = () => {
      if (!isEffectiveFloat()) return;
      cancelHide();
      if (isPeeking) return;
      isPeeking = true;
      sidebar.classList.remove('is-collapsed');
      sidebar.classList.add('is-peek');
      document.documentElement.classList.add('pas-sidebar-open');
    };

    const hideFloatImmediate = () => {
      cancelHide();
      isPeeking = false;
      sidebar.classList.remove('is-peek');
      document.documentElement.classList.remove('pas-sidebar-open');
    };

    const scheduleHideFloat = (delay = HIDE_DELAY_MS) => {
      if (!isEffectiveFloat()) return;
      cancelHide();
      hideTimer = setTimeout(() => {
        hideTimer = null;
        if (!isPeeking || !isEffectiveFloat()) return;
        isPeeking = false;
        sidebar.classList.remove('is-peek');
        document.documentElement.classList.remove('pas-sidebar-open');
      }, delay);
    };

    const refreshButtons = () => {
      const mode = getSidebarMode();
      const effFloat = isEffectiveFloat();
      const isDocked = mode === 'docked';
      if (btnFloat) {
        btnFloat.classList.toggle('is-active', !isDocked);
        btnFloat.setAttribute('aria-pressed', String(!isDocked));
        btnFloat.title = sbText('to_float');
        const fl = btnFloat.querySelector('[data-pas-sb-lbl="float"]');
        if (fl) fl.textContent = sbText('float_short');
      }
      if (btnDock) {
        btnDock.classList.toggle('is-active', isDocked);
        btnDock.setAttribute('aria-pressed', String(isDocked));
        btnDock.title = sbText('to_docked');
        const dl = btnDock.querySelector('[data-pas-sb-lbl="docked"]');
        if (dl) dl.textContent = sbText('dock_short');
      }
      if (btnHide) {
        btnHide.title = sbText('hide');
        btnHide.setAttribute('aria-label', sbText('hide'));
      }
      if (btnTopToggle) {
        const visible = effFloat ? isPeeking : !getSidebarHidden();
        btnTopToggle.classList.toggle('is-active', visible);
        btnTopToggle.title = sbText(visible ? 'hide' : 'show');
        btnTopToggle.setAttribute('aria-expanded', String(visible));
      }
      if (resizer) {
        resizer.title = sbText('resize_tip');
      }
      hotzone.title = sbText(effFloat ? 'edge_float' : 'edge_docked');
    };

    const sync = ({ mode = getSidebarMode(), hidden = getSidebarHidden(), rail = getSidebarRail(), triggerResize = false } = {}) => {
      cancelHide();
      applySidebarRootClasses(mode, hidden, rail);
      sidebar.classList.remove('is-collapsed');
      if (mode === 'docked' && !document.body.classList.contains('pas-wall-mode')) {
        isPeeking = false;
        sidebar.classList.remove('is-peek');
        document.documentElement.classList.remove('pas-sidebar-open');
      } else {
        hideFloatImmediate();
      }
      refreshButtons();
      if (typeof window._pasCloseFlyout === 'function') window._pasCloseFlyout();
      if (typeof window._pasSyncNavIndicator === 'function') {
        setTimeout(() => window._pasSyncNavIndicator(false), 210);
      }
      if (triggerResize) {
        setTimeout(() => window.dispatchEvent(new Event('resize')), 40);
        setTimeout(() => window.dispatchEvent(new Event('resize')), 240);
      }
    };

    _sbApi = {
      sync,
      showFloatNow: showFloat,
      hideFloatNow: () => {
        suppressEdgeUntil = Date.now() + 450;
        hideFloatImmediate();
      },
      refreshButtons,
    };

    if (btnFloat) {
      btnFloat.addEventListener('click', (e) => {
        e.stopPropagation();
        setSidebarMode('float');
        showFloat();
        refreshButtons();
      });
    }
    if (btnDock) {
      btnDock.addEventListener('click', (e) => {
        e.stopPropagation();
        setSidebarMode('docked');
        refreshButtons();
      });
    }
    if (btnTopToggle) {
      btnTopToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isEffectiveFloat()) {
          if (isPeeking) { suppressEdgeUntil = Date.now() + 450; hideFloatImmediate(); }
          else showFloat();
        } else {
          setSidebarHidden(!getSidebarHidden());
        }
        refreshButtons();
      });
    }
    if (btnHide) {
      btnHide.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isEffectiveFloat()) {
          suppressEdgeUntil = Date.now() + 450;
          hideFloatImmediate();
        } else {
          setSidebarHidden(true);
        }
        refreshButtons();
      });
    }

    hotzone.addEventListener('mouseenter', () => {
      if (isEffectiveFloat() && Date.now() >= suppressEdgeUntil) showFloat();
    });
    hotzone.addEventListener('click', () => {
      if (isEffectiveFloat()) {
        showFloat();
      } else if (getSidebarHidden()) {
        setSidebarHidden(false);
      }
    });

    sidebar.addEventListener('mouseenter', () => {
      if (isEffectiveFloat()) showFloat();
    });
    sidebar.addEventListener('mouseleave', () => {
      if (isEffectiveFloat()) scheduleHideFloat();
    });
    sidebar.addEventListener('focusin', () => {
      if (isEffectiveFloat()) showFloat();
    });
    sidebar.addEventListener('focusout', (e) => {
      if (isEffectiveFloat() && !sidebar.contains(e.relatedTarget)) scheduleHideFloat(160);
    });

    const getTopbarBottom = () => (topbar ? Math.round(topbar.getBoundingClientRect().bottom) : 0);

    document.addEventListener('mousemove', (e) => {
      if (!isEffectiveFloat()) return;
      const tbBottom = getTopbarBottom();
      if (e.clientX <= TRIGGER_X && e.clientY >= tbBottom) {
        if (Date.now() >= suppressEdgeUntil) showFloat();
        return;
      }
      if (isPeeking) {
        const rect = sidebar.getBoundingClientRect();
        if (e.clientY >= tbBottom && e.clientX <= rect.right + 10) {
          cancelHide();
        } else if (!hideTimer) {
          scheduleHideFloat();
        }
      }
    }, { passive: true });

    document.addEventListener('mouseleave', () => {
      if (isEffectiveFloat() && isPeeking) scheduleHideFloat(120);
    });

    const langSel = document.getElementById('lang-select');
    if (langSel && !langSel.dataset.pasSbLangBound) {
      langSel.dataset.pasSbLangBound = '1';
      langSel.addEventListener('change', refreshButtons);
    }

    sync({ mode: getSidebarMode(), hidden: getSidebarHidden(), triggerResize: false });
  }

  function wallBtnText(isFull) {
    const lang = getLang();
    if (lang === 'en-US') return isFull ? 'Exit Fullscreen' : 'Fullscreen';
    if (lang === 'ru-RU') return isFull ? 'Выйти из полного экрана' : 'Полный экран';
    return isFull ? '退出全屏' : '全屏显示';
  }

  const WALL_ICO_MAX = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';
  const WALL_ICO_MIN = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg>';

  function getFullscreenEl() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function isWallCapablePage() {
    const page = document.body?.dataset?.page || '';
    return ['/pas-screen', '/se-main', '/lf-main', '/ca-main', '/ew-main', '/ew-scenario'].includes(page) || document.body?.dataset?.wallReady === '1';
  }

  function syncFullscreenBtnUI(active) {
    const btn = document.getElementById('btn-wall-mode');
    if (!btn) return;
    btn.classList.toggle('active', active);
    const tip = `${wallBtnText(active)} (F)`;
    btn.title = tip;
    btn.setAttribute('aria-label', tip);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    btn.innerHTML = `<span class="pas-btn-ico">${active ? WALL_ICO_MIN : WALL_ICO_MAX}</span>`;
  }

  function setWallMode(enable, { syncFullscreen = true } = {}) {
    const active = Boolean(enable);
    const wallCapable = isWallCapablePage();
    if (wallCapable) {
      document.body.classList.toggle('pas-wall-mode', active);
      try { localStorage.setItem('pas_wall_mode', active ? '1' : '0'); } catch { /* ignore */ }
    }
    document.documentElement.classList.toggle('pas-sb-wall', active);
    if (_sbApi) _sbApi.sync({ mode: getSidebarMode(), hidden: getSidebarHidden(), triggerResize: false });
    syncFullscreenBtnUI(active);
    requestAnimationFrame(() => {
      const crest = document.getElementById('pas-center-crest');
      if (crest && typeof crest._relayout === 'function') crest._relayout();
    });
    if (syncFullscreen) {
      try {
        const fsEl = getFullscreenEl();
        const root = document.documentElement;
        if (active && !fsEl) {
          const req = root.requestFullscreen || root.webkitRequestFullscreen;
          if (req) Promise.resolve(req.call(root)).catch(() => {});
        } else if (!active && fsEl) {
          const exit = document.exitFullscreen || document.webkitExitFullscreen;
          if (exit) Promise.resolve(exit.call(document)).catch(() => {});
        }
      } catch { /* ignore */ }
    }
    // 触发所有自适应 SVG 图表与顶栏居中徽牌重新计算宽高
    setTimeout(() => window.dispatchEvent(new Event('resize')), 60);
    setTimeout(() => window.dispatchEvent(new Event('resize')), 260);
  }

  function initWallMode() {
    const isMainScreen = isWallCapablePage();
    const topActions = document.querySelector('.se-top-actions, .top-actions');
    const titleRow = document.querySelector('.se-title-row');

    // 1. 仅在核心态势主画面注入实时呼吸状态灯 + 大屏电子时钟
    if (isMainScreen && titleRow && !document.getElementById('pas-live-dot')) {
      const dot = document.createElement('span');
      dot.id = 'pas-live-dot';
      dot.className = 'pas-live-dot';
      dot.title = '实时在线监控';
      titleRow.insertBefore(dot, titleRow.firstChild);
    }
    if (isMainScreen && topActions && !document.getElementById('pas-wall-clock')) {
      const clk = document.createElement('span');
      clk.id = 'pas-wall-clock';
      clk.className = 'pas-wall-clock tabular';
      topActions.insertBefore(clk, topActions.firstChild);
      const tick = () => {
        const d = new Date();
        const p = (n) => String(n).padStart(2, '0');
        clk.textContent = `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
      };
      tick();
      if (_wallClockTimer) clearInterval(_wallClockTimer);
      _wallClockTimer = setInterval(tick, 1000);
    }

    // 2. 全站所有页面顶栏最右侧统一注入「全屏显示 / 退出全屏」纯图标按钮
    if (topActions && !document.getElementById('btn-wall-mode')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'btn-wall-mode';
      btn.className = topActions.classList.contains('se-top-actions')
        ? 'se-chip-btn pas-wall-btn pas-icon-only'
        : 'pas-kbd-btn pas-wall-btn pas-icon-only';
      btn.addEventListener('click', () => {
        const currentlyActive = Boolean(getFullscreenEl()) || document.documentElement.classList.contains('pas-sb-wall') || document.body.classList.contains('pas-wall-mode');
        setWallMode(!currentlyActive, { syncFullscreen: true });
      });
      topActions.appendChild(btn);
      syncFullscreenBtnUI(Boolean(getFullscreenEl()));
    }

    // 监听语言切换更新全屏按钮三语提示
    const langSel = document.getElementById('lang-select');
    if (langSel && !langSel.dataset.pasWallLangBound) {
      langSel.dataset.pasWallLangBound = '1';
      langSel.addEventListener('change', () => {
        const active = Boolean(getFullscreenEl()) || document.documentElement.classList.contains('pas-sb-wall') || document.body.classList.contains('pas-wall-mode');
        setTimeout(() => syncFullscreenBtnUI(active), 0);
      });
    }

    // 浏览器原生进入/退出全屏（如按 Esc / F11）时实时同步图标与页面状态
    if (!document.documentElement.dataset.pasFsChangeBound) {
      document.documentElement.dataset.pasFsChangeBound = '1';
      const onFsChange = () => {
        const inFs = Boolean(getFullscreenEl());
        if (!inFs && (document.body.classList.contains('pas-wall-mode') || document.documentElement.classList.contains('pas-sb-wall'))) {
          setWallMode(false, { syncFullscreen: false });
        } else if (inFs) {
          syncFullscreenBtnUI(true);
          setTimeout(() => window.dispatchEvent(new Event('resize')), 80);
        }
      };
      document.addEventListener('fullscreenchange', onFsChange);
      document.addEventListener('webkitfullscreenchange', onFsChange);
    }

    // 若 URL 显式带 ?wall=1 则默认以大屏布局打开（不强制弹窗请求 fullscreen）
    if (isMainScreen && new URLSearchParams(window.location.search).get('wall') === '1') {
      setWallMode(true, { syncFullscreen: false });
    }
  }

  /* ==================== 7.2 全站统一多级可折叠树形导航目录（无分析功能/运行管理冗余层级） ==================== */
  const NAV_TREE_KEY = 'pas_nav_tree_open';
  const NAV_ICONS = {
    screen: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',
    overview: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    se: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 20 9 4 6 12 2 12"/></svg>',
    lf: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    ca: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    ew: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4"/><path d="M4.93 4.93l2.83 2.83"/><path d="M19.07 4.93l-2.83 2.83"/><path d="M12 18a6 6 0 0 0 6-6h-6V6a6 6 0 1 0 0 12z"/></svg>',
    runs: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/></svg>',
    settings: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    manual: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><line x1="8" y1="7" x2="16" y2="7"/><line x1="8" y1="11" x2="14" y2="11"/></svg>',
    folder: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
    chevron: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',
  };

  const NAV_TREE_SPEC = [
    { id: 'pas-screen', icon: 'screen', href: '/pas-screen.html', label: { 'zh-CN': '运行大屏', 'en-US': 'Operations Wall', 'ru-RU': 'Главный экран' } },
    { id: 'overview', icon: 'overview', href: '/overview.html', label: { 'zh-CN': '功能概要', 'en-US': 'Feature Summary', 'ru-RU': 'Обзор функций' } },
    {
      id: 'se',
      icon: 'se',
      href: '/se-main.html',
      label: { 'zh-CN': '状态估计 SE', 'en-US': 'State Estimation SE', 'ru-RU': 'Оценка сост. SE' },
      children: [
        { id: 'se-main', href: '/se-main.html', label: { 'zh-CN': '主画面', 'en-US': 'Dashboard', 'ru-RU': 'Главная' } },
        { id: 'se-flow', href: '/se-flow.html', label: { 'zh-CN': '潮流图', 'en-US': 'Topology', 'ru-RU': 'Схема' } },
        { id: 'se-curves', href: '/se-curves.html', label: { 'zh-CN': '历史曲线', 'en-US': 'Curves', 'ru-RU': 'Графики' } },
        {
          id: 'se-meas-group',
          icon: 'folder',
          label: { 'zh-CN': '量测管理', 'en-US': 'Measurements', 'ru-RU': 'Измерения' },
          children: [
            { id: 'se-measurements', href: '/se-measurements.html', label: { 'zh-CN': '全量测分析', 'en-US': 'All Measurements', 'ru-RU': 'Все измерения' } },
            { id: 'se-prefilter', href: '/se-prefilter.html', label: { 'zh-CN': '预过滤量测', 'en-US': 'Pre-filter', 'ru-RU': 'Фильтрация' } },
            { id: 'se-pseudo', href: '/se-pseudo.html', label: { 'zh-CN': '伪量测', 'en-US': 'Pseudo Meas', 'ru-RU': 'Псевдоизм.' } },
            { id: 'se-bad', href: '/se-bad.html', label: { 'zh-CN': '坏量测', 'en-US': 'Bad Data', 'ru-RU': 'Плохие данные' } },
          ],
        },
        { id: 'se-params', href: '/se-params.html', label: { 'zh-CN': '算法参数', 'en-US': 'Parameters', 'ru-RU': 'Параметры' } },
        { id: 'se-logs', href: '/se-logs.html', label: { 'zh-CN': '运行日志', 'en-US': 'Logs', 'ru-RU': 'Журнал' } },
      ],
    },
    {
      id: 'lf',
      icon: 'lf',
      href: '/lf-main.html',
      label: { 'zh-CN': '潮流分析 LF', 'en-US': 'Load Flow LF', 'ru-RU': 'Потоки LF' },
      children: [
        { id: 'lf-main', href: '/lf-main.html', label: { 'zh-CN': '主画面', 'en-US': 'Dashboard', 'ru-RU': 'Главная' } },
        { id: 'lf-flow', href: '/lf-flow.html', label: { 'zh-CN': '潮流图', 'en-US': 'Flow Map', 'ru-RU': 'Схема потоков' } },
        { id: 'lf-results', href: '/lf-results.html', label: { 'zh-CN': '潮流明细', 'en-US': 'Results', 'ru-RU': 'Результаты' } },
        { id: 'lf-params', href: '/lf-params.html', label: { 'zh-CN': '参数与方式', 'en-US': 'Params & Study', 'ru-RU': 'Параметры' } },
        { id: 'lf-logs', href: '/lf-logs.html', label: { 'zh-CN': '运行日志', 'en-US': 'Logs', 'ru-RU': 'Журнал' } },
      ],
    },
    {
      id: 'ca',
      icon: 'ca',
      href: '/ca-main.html',
      label: { 'zh-CN': '静态安全 CA', 'en-US': 'Security CA', 'ru-RU': 'Надежность CA' },
      children: [
        { id: 'ca-main', href: '/ca-main.html', label: { 'zh-CN': '主画面', 'en-US': 'Dashboard', 'ru-RU': 'Главная' } },
        { id: 'ca-risks', href: '/ca-risks.html', label: { 'zh-CN': '风险与图谱', 'en-US': 'Risks & Map', 'ru-RU': 'Риски и схема' } },
        { id: 'ca-contingencies', href: '/ca-contingencies.html', label: { 'zh-CN': '预想故障集', 'en-US': 'Contingencies', 'ru-RU': 'Сценарии N-1' } },
        { id: 'ca-config', href: '/ca-config.html', label: { 'zh-CN': '参数与限值', 'en-US': 'Params & Limits', 'ru-RU': 'Параметры' } },
        { id: 'ca-logs', href: '/ca-logs.html', label: { 'zh-CN': '运行日志', 'en-US': 'Logs', 'ru-RU': 'Журнал' } },
      ],
    },
    {
      id: 'ew',
      icon: 'ew',
      href: '/ew-main.html',
      label: { 'zh-CN': '态势预警 EW', 'en-US': 'Early Warning EW', 'ru-RU': 'Прогноз EW' },
      children: [
        { id: 'ew-main', href: '/ew-main.html', label: { 'zh-CN': '主画面', 'en-US': 'Dashboard', 'ru-RU': 'Главная' } },
        { id: 'ew-scenario', href: '/ew-scenario.html', label: { 'zh-CN': '态势推演', 'en-US': 'Scenario Sim', 'ru-RU': 'Моделирование' } },
        { id: 'ew-risks', href: '/ew-risks.html', label: { 'zh-CN': '风险预警', 'en-US': 'Risk Alerts', 'ru-RU': 'Риски' } },
        { id: 'ew-green', href: '/ew-green.html', label: { 'zh-CN': '绿电维生', 'en-US': 'Green Autonomy', 'ru-RU': 'Автономность' } },
        { id: 'dispatch', href: '/dispatch.html', label: { 'zh-CN': '调度联动', 'en-US': 'AGC Dispatch', 'ru-RU': 'Шлюз АРЧМ' } },
        { id: 'templates', href: '/templates.html', label: { 'zh-CN': '典型日演练', 'en-US': 'Typical Days', 'ru-RU': 'Типовые сутки' } },
        { id: 'ew-config', href: '/ew-config.html', label: { 'zh-CN': '参数与预测源', 'en-US': 'Params & Forecast', 'ru-RU': 'Параметры' } },
        { id: 'ew-logs', href: '/ew-logs.html', label: { 'zh-CN': '运行日志', 'en-US': 'Logs', 'ru-RU': 'Журнал' } },
      ],
    },
    { sep: true },
    { id: 'runs', icon: 'runs', href: '/runs.html', label: { 'zh-CN': '运行历史', 'en-US': 'Run History', 'ru-RU': 'История' } },
    {
      id: 'settings',
      icon: 'settings',
      href: '/settings.html',
      label: { 'zh-CN': '系统设置', 'en-US': 'Settings', 'ru-RU': 'Настройки' },
      children: [
        { id: 'settings-schedule', href: '/settings.html?tab=schedule', label: { 'zh-CN': '调度参数', 'en-US': 'Schedules', 'ru-RU': 'Расписание' } },
        { id: 'settings-datasource', href: '/settings.html?tab=datasource', label: { 'zh-CN': '数据源与目录', 'en-US': 'Data Sources', 'ru-RU': 'Источники' } },
        { id: 'settings-database', href: '/settings.html?tab=database', label: { 'zh-CN': '数据库状态', 'en-US': 'Database', 'ru-RU': 'База данных' } },
        { id: 'settings-logs', href: '/settings.html?tab=logs', label: { 'zh-CN': '系统日志', 'en-US': 'System Logs', 'ru-RU': 'Сист. журнал' } },
        { id: 'runtime-file-logs', href: '/runtime-logs', label: { 'zh-CN': '运行日志文件 (.log)', 'en-US': 'Runtime Log Files', 'ru-RU': 'Файлы логов (.log)' } },
      ],
    },
    { id: 'manual', icon: 'manual', href: '/manual.html', label: { 'zh-CN': '软件说明书', 'en-US': 'User Manual', 'ru-RU': 'Руководство' } },
  ];

  function loadNavOpenMap() {
    try {
      const raw = JSON.parse(localStorage.getItem(NAV_TREE_KEY) || '{}');
      return (raw && typeof raw === 'object') ? raw : {};
    } catch {
      return {};
    }
  }

  function saveNavOpenMap(map) {
    try { localStorage.setItem(NAV_TREE_KEY, JSON.stringify(map)); } catch { /* ignore */ }
  }

  function matchNavHref(href) {
    if (!href) return false;
    const curPath = window.location.pathname || '/overview.html';
    const curTab = new URLSearchParams(window.location.search).get('tab') || '';
    const [hPath, hQuery] = href.split('?');
    if (hPath === '/overview.html' && (curPath === '/' || curPath === '/index.html')) return true;
    if (curPath !== hPath) return false;
    if (hQuery) {
      const targetTab = new URLSearchParams(hQuery).get('tab') || '';
      return curTab ? curTab === targetTab : targetTab === 'schedule';
    }
    return true;
  }

  const NAV_ORDER_KEY = 'pas_nav_tree_order';
  const SVG_GRIP = '<svg width="10" height="12" viewBox="0 0 10 14" fill="currentColor" aria-hidden="true"><circle cx="3" cy="3" r="1.15"/><circle cx="7" cy="3" r="1.15"/><circle cx="3" cy="7" r="1.15"/><circle cx="7" cy="7" r="1.15"/><circle cx="3" cy="11" r="1.15"/><circle cx="7" cy="11" r="1.15"/></svg>';

  function getOrderedTopNodes() {
    const raw = NAV_TREE_SPEC.filter((n) => !n.sep);
    let saved = null;
    try {
      const parsed = JSON.parse(localStorage.getItem(NAV_ORDER_KEY) || 'null');
      if (Array.isArray(parsed) && parsed.length) saved = parsed;
    } catch { /* ignore */ }
    if (!saved) return NAV_TREE_SPEC;
    const byId = new Map(raw.map((n) => [n.id, n]));
    const ordered = [];
    saved.forEach((id) => {
      if (byId.has(id)) {
        ordered.push(byId.get(id));
        byId.delete(id);
      }
    });
    if (byId.has('pas-screen')) {
      ordered.unshift(byId.get('pas-screen'));
      byId.delete('pas-screen');
    }
    byId.forEach((n) => ordered.push(n));
    return ordered;
  }

  function saveTopOrder(ids) {
    try { localStorage.setItem(NAV_ORDER_KEY, JSON.stringify(ids)); } catch { /* ignore */ }
  }

  // ④ 浮出式菜单（Flyout Popover）：图标轨态下悬停/点击父项弹出，挂在 body 防裁切 + 150ms 延迟关闭
  let _flyoutEl = null;
  let _flyoutCloseTimer = null;
  let _flyoutActiveId = null;

  function cancelFlyoutClose() {
    if (_flyoutCloseTimer) {
      clearTimeout(_flyoutCloseTimer);
      _flyoutCloseTimer = null;
    }
  }

  function closeFlyout() {
    cancelFlyoutClose();
    _flyoutActiveId = null;
    if (_flyoutEl) {
      _flyoutEl.hidden = true;
    }
  }
  window._pasCloseFlyout = closeFlyout;

  function scheduleFlyoutClose(delay = 150) {
    cancelFlyoutClose();
    _flyoutCloseTimer = setTimeout(closeFlyout, delay);
  }

  function openFlyoutForNode(node, triggerEl, tLbl) {
    if (!node || !triggerEl) return;
    cancelFlyoutClose();
    if (!_flyoutEl) {
      _flyoutEl = document.createElement('div');
      _flyoutEl.className = 'pas-sb-flyout';
      _flyoutEl.setAttribute('role', 'menu');
      _flyoutEl.hidden = true;
      _flyoutEl.addEventListener('mouseenter', cancelFlyoutClose);
      _flyoutEl.addEventListener('mouseleave', () => scheduleFlyoutClose(150));
      document.body.appendChild(_flyoutEl);
    }
    _flyoutActiveId = node.id;
    const hasKids = Array.isArray(node.children) && node.children.length > 0;
    _flyoutEl.classList.toggle('is-tip-only', !hasKids);

    if (!hasKids) {
      _flyoutEl.innerHTML = `<a class="pas-flyout-item${matchNavHref(node.href) ? ' active' : ''}" href="${esc(node.href)}">${esc(tLbl(node))}</a>`;
    } else {
      const renderItems = (list, isSub = false) => list.map((ch) => {
        if (Array.isArray(ch.children) && ch.children.length) {
          return `<div class="pas-flyout-group-lbl">${esc(tLbl(ch))}</div>${renderItems(ch.children, true)}`;
        }
        return `<a class="pas-flyout-item${isSub ? ' is-sub' : ''}${matchNavHref(ch.href) ? ' active' : ''}" href="${esc(ch.href)}">${esc(tLbl(ch))}</a>`;
      }).join('');
      const head = node.href
        ? `<a class="pas-flyout-head" href="${esc(node.href)}">${esc(tLbl(node))}</a>`
        : `<div class="pas-flyout-head">${esc(tLbl(node))}</div>`;
      _flyoutEl.innerHTML = `${head}${renderItems(node.children)}`;
    }

    _flyoutEl.hidden = false;
    const r = triggerEl.getBoundingClientRect();
    const fw = _flyoutEl.offsetWidth || 190;
    const fh = _flyoutEl.offsetHeight || 120;
    const top = Math.min(window.innerHeight - fh - 8, Math.max(8, r.top));
    const left = Math.min(window.innerWidth - fw - 8, r.right + 6);
    _flyoutEl.style.top = `${Math.round(top)}px`;
    _flyoutEl.style.left = `${Math.round(left)}px`;
  }

  function renderSidebarTree() {
    const nav = document.querySelector('.sidebar > nav');
    if (!nav) return;
    const lang = getLang();
    const openMap = loadNavOpenMap();
    const tLbl = (node) => (node.label && (node.label[lang] || node.label['zh-CN'])) || '';

    const hasActiveDesc = (node) => {
      if (!node.children) return matchNavHref(node.href);
      return node.children.some((ch) => hasActiveDesc(ch));
    };

    // 确保当前所在页面的所有祖先分支自动处于展开状态
    const ensureOpenForActive = (nodes) => {
      nodes.forEach((n) => {
        if (n.children) {
          const activeInside = hasActiveDesc(n);
          if (activeInside && openMap[n.id] !== true) openMap[n.id] = true;
          ensureOpenForActive(n.children);
        }
      });
    };
    const topSpec = getOrderedTopNodes();
    ensureOpenForActive(topSpec);

    const topNodeMap = new Map();
    const dragTip = esc(sbText('drag_sort_tip'));

    const buildNodes = (nodes, depth) => nodes.map((node) => {
      if (node.sep) return '<div class="pas-tree-sep" role="separator"></div>';
      if (depth === 1) topNodeMap.set(node.id, node);
      const hasKids = Array.isArray(node.children) && node.children.length > 0;
      const isOpen = hasKids ? Boolean(openMap[node.id]) : false;
      const isActiveLeaf = !hasKids && matchNavHref(node.href);
      const isAncestor = hasKids && hasActiveDesc(node);
      const icoHtml = node.icon && NAV_ICONS[node.icon] ? `<span class="pas-tree-ico">${NAV_ICONS[node.icon]}</span>` : '';
      const gripHtml = depth === 1 ? `<span class="pas-tree-drag-handle" role="button" tabindex="-1" title="${dragTip}" aria-label="${dragTip}">${SVG_GRIP}</span>` : '';

      if (hasKids) {
        const labelEl = node.href
          ? `<a class="pas-tree-link" href="${esc(node.href)}">${icoHtml}<span class="pas-tree-lbl">${esc(tLbl(node))}</span></a>`
          : `<button type="button" class="pas-tree-link pas-tree-folder-btn" data-tree-toggle="${esc(node.id)}">${icoHtml}<span class="pas-tree-lbl">${esc(tLbl(node))}</span></button>`;
        return `<div class="pas-tree-item pas-tree-branch depth-${depth}${isOpen ? ' is-open' : ''}${isAncestor ? ' has-active' : ''}" data-tree-id="${esc(node.id)}"${depth === 1 ? ` data-sort-id="${esc(node.id)}" draggable="true"` : ''}>
          <div class="pas-tree-row">
            ${gripHtml}
            ${labelEl}
            <button type="button" class="pas-tree-chevron" data-tree-toggle="${esc(node.id)}" aria-expanded="${isOpen ? 'true' : 'false'}" aria-label="展开/折叠">${NAV_ICONS.chevron}</button>
          </div>
          <div class="pas-tree-children" aria-hidden="${isOpen ? 'false' : 'true'}"><div class="pas-tree-children-inner">${buildNodes(node.children, depth + 1)}</div></div>
        </div>`;
      }
      if (depth === 1) {
        return `<div class="pas-tree-item pas-sortable-leaf depth-1" data-tree-id="${esc(node.id)}" data-sort-id="${esc(node.id)}" draggable="true">
          ${gripHtml}
          <a class="pas-tree-leaf depth-1${isActiveLeaf ? ' active' : ''}" href="${esc(node.href)}">${icoHtml}<span class="pas-tree-lbl">${esc(tLbl(node))}</span></a>
        </div>`;
      }
      return `<a class="pas-tree-leaf depth-${depth}${isActiveLeaf ? ' active' : ''}" href="${esc(node.href)}">${icoHtml}<span class="pas-tree-lbl">${esc(tLbl(node))}</span></a>`;
    }).join('');

    nav.className = 'pas-tree';
    nav.innerHTML = `<span class="pas-nav-indicator" aria-hidden="true"></span>${buildNodes(topSpec, 1)}`;

    // ① 滑动指示器（Sliding Indicator）：纯 GPU transform + height 追踪
    const indicatorEl = nav.querySelector('.pas-nav-indicator');
    const syncNavIndicator = (instant = false) => {
      if (!indicatorEl) return;
      const isRail = document.documentElement.classList.contains('pas-sb-rail');
      let target = null;
      if (isRail) {
        target = nav.querySelector('.pas-tree-item.depth-1.has-active > .pas-tree-row')
          || nav.querySelector('.pas-tree-item.depth-1 > .pas-tree-leaf.active');
      } else {
        target = nav.querySelector('.pas-tree-leaf.active')
          || nav.querySelector('.pas-tree-branch.has-active > .pas-tree-row');
      }
      if (!target || target.offsetHeight === 0) {
        indicatorEl.classList.remove('is-ready');
        return;
      }
      const navRect = nav.getBoundingClientRect();
      const tRect = target.getBoundingClientRect();
      const y = tRect.top - navRect.top + nav.scrollTop + 4;
      const h = Math.max(14, tRect.height - 8);
      if (instant) indicatorEl.style.transition = 'none';
      indicatorEl.style.transform = `translate3d(0, ${Math.round(y)}px, 0)`;
      indicatorEl.style.height = `${Math.round(h)}px`;
      indicatorEl.classList.add('is-ready');
      if (instant) {
        indicatorEl.getBoundingClientRect();
        indicatorEl.style.transition = '';
      }
    };
    window._pasSyncNavIndicator = syncNavIndicator;
    requestAnimationFrame(() => syncNavIndicator(true));
    if (typeof ResizeObserver !== 'undefined') {
      if (nav._pasIndRO) nav._pasIndRO.disconnect();
      nav._pasIndRO = new ResizeObserver(() => requestAnimationFrame(() => syncNavIndicator(false)));
      nav._pasIndRO.observe(nav);
    }

    // ③ 手风琴平滑展开/收起（grid-template-rows: 0fr -> 1fr + 指示器自动重校）
    nav.querySelectorAll('[data-tree-toggle]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = btn.dataset.treeToggle;
        const branch = nav.querySelector(`.pas-tree-branch[data-tree-id="${CSS.escape(id)}"]`);
        if (!branch) return;
        const nextOpen = !branch.classList.contains('is-open');
        branch.classList.toggle('is-open', nextOpen);
        const kids = branch.querySelector(':scope > .pas-tree-children');
        if (kids) kids.setAttribute('aria-hidden', nextOpen ? 'false' : 'true');
        const chev = branch.querySelector(':scope > .pas-tree-row > .pas-tree-chevron');
        if (chev) chev.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
        const map = loadNavOpenMap();
        map[id] = nextOpen;
        saveNavOpenMap(map);
        setTimeout(() => syncNavIndicator(false), 30);
        setTimeout(() => syncNavIndicator(false), 210);
      });
    });

    // ④ 折叠图标轨（Rail）模式悬停/点击浮出式菜单
    nav.querySelectorAll('.pas-tree-item.depth-1').forEach((item) => {
      const id = item.dataset.treeId;
      const node = topNodeMap.get(id);
      if (!node) return;
      const trigger = item.querySelector(':scope > .pas-tree-row, :scope > .pas-tree-leaf');
      if (!trigger) return;
      trigger.addEventListener('mouseenter', () => {
        if (!document.documentElement.classList.contains('pas-sb-rail')) return;
        openFlyoutForNode(node, trigger, tLbl);
      });
      trigger.addEventListener('mouseleave', () => {
        if (!document.documentElement.classList.contains('pas-sb-rail')) return;
        scheduleFlyoutClose(150);
      });
      if (node.children && node.children.length) {
        const link = item.querySelector(':scope > .pas-tree-row > .pas-tree-link');
        if (link) {
          link.addEventListener('click', (e) => {
            if (!document.documentElement.classList.contains('pas-sb-rail')) return;
            e.preventDefault();
            if (_flyoutActiveId === node.id && _flyoutEl && !_flyoutEl.hidden) closeFlyout();
            else openFlyoutForNode(node, trigger, tLbl);
          });
        }
      }
    });

    // ⑥ 一级模块拖拽排序（含 6 点句柄、半透明幽灵态、2px 插入指示线 + Alt+↑/↓ 键盘微调）
    let dragSrcId = null;
    let dragAllowed = false;
    const clearDropMarks = () => {
      nav.querySelectorAll('.drop-before, .drop-after, .is-dragging').forEach((el) => {
        el.classList.remove('drop-before', 'drop-after', 'is-dragging');
      });
    };
    const commitOrderFromDOM = () => {
      const ids = Array.from(nav.querySelectorAll(':scope > .pas-tree-item.depth-1')).map((el) => el.dataset.sortId).filter(Boolean);
      if (ids.length) saveTopOrder(ids);
      setTimeout(() => syncNavIndicator(false), 20);
    };

    nav.querySelectorAll(':scope > .pas-tree-item.depth-1').forEach((item) => {
      const handle = item.querySelector('.pas-tree-drag-handle');
      if (handle) {
        handle.addEventListener('pointerdown', () => { dragAllowed = true; });
        handle.addEventListener('pointerup', () => { if (!dragSrcId) dragAllowed = false; });
        handle.addEventListener('pointercancel', () => { if (!dragSrcId) dragAllowed = false; });
      }
      item.addEventListener('dragstart', (e) => {
        if (document.documentElement.classList.contains('pas-sb-rail') || !dragAllowed) {
          e.preventDefault();
          return;
        }
        dragSrcId = item.dataset.sortId;
        item.classList.add('is-dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', dragSrcId || '');
        }
      });
      item.addEventListener('dragend', () => {
        dragSrcId = null;
        dragAllowed = false;
        clearDropMarks();
      });
      item.addEventListener('dragover', (e) => {
        if (!dragSrcId || item.dataset.sortId === dragSrcId) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        const r = item.getBoundingClientRect();
        const before = (e.clientY - r.top) < r.height / 2;
        nav.querySelectorAll('.drop-before, .drop-after').forEach((el) => {
          if (el !== item) el.classList.remove('drop-before', 'drop-after');
        });
        item.classList.toggle('drop-before', before);
        item.classList.toggle('drop-after', !before);
      });
      item.addEventListener('drop', (e) => {
        if (!dragSrcId || item.dataset.sortId === dragSrcId) return;
        e.preventDefault();
        const srcEl = nav.querySelector(`:scope > .pas-tree-item.depth-1[data-sort-id="${CSS.escape(dragSrcId)}"]`);
        if (!srcEl) return;
        const r = item.getBoundingClientRect();
        const before = (e.clientY - r.top) < r.height / 2;
        if (before) nav.insertBefore(srcEl, item);
        else nav.insertBefore(srcEl, item.nextSibling);
        clearDropMarks();
        commitOrderFromDOM();
      });
      // Alt + ↑ / ↓ 键盘无障碍微调顺序
      item.addEventListener('keydown', (e) => {
        if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
        const topItems = Array.from(nav.querySelectorAll(':scope > .pas-tree-item.depth-1'));
        const idx = topItems.indexOf(item);
        if (idx < 0) return;
        if (e.key === 'ArrowUp' && idx > 0) {
          e.preventDefault();
          nav.insertBefore(item, topItems[idx - 1]);
          commitOrderFromDOM();
        } else if (e.key === 'ArrowDown' && idx < topItems.length - 1) {
          e.preventDefault();
          nav.insertBefore(item, topItems[idx + 1].nextSibling);
          commitOrderFromDOM();
        }
      });
    });

    // 语言切换时同步刷新目录树文案
    const langSel = document.getElementById('lang-select');
    if (langSel && !langSel.dataset.pasTreeLangBound) {
      langSel.dataset.pasTreeLangBound = '1';
      langSel.addEventListener('change', () => setTimeout(renderSidebarTree, 0));
    }
  }

  /* ==================== 7.5 南极极地气象与环境工况胶囊条 + 快捷输入弹窗 ==================== */
  let _cachedWeather = null;
  let _weatherFetchInFlight = null;

  function weatherRegimeIcon(regime, icing) {
    if (icing >= 3 || regime === 'blizzard') return '❄️';
    if (regime === 'katabatic') return '💨';
    if (regime === 'polar_night') return '🌙';
    if (regime === 'polar_day') return '☀️';
    if (regime === 'extreme_cold') return '🥶';
    return '🌬️';
  }

  function weatherAlertTone(alertLevel) {
    if (alertLevel === 'extreme') return 'bad';
    if (alertLevel === 'warning') return 'warn';
    if (alertLevel === 'advisory') return 'accent';
    return 'ok';
  }

  async function fetchWeatherState(force = false) {
    if (_cachedWeather && !force) return _cachedWeather;
    if (_weatherFetchInFlight && !force) return _weatherFetchInFlight;
    _weatherFetchInFlight = fetch('/api/weather/current')
      .then((r) => r.json())
      .then((j) => {
        if (j && j.ok && j.data) {
          _cachedWeather = j.data;
          updateWeatherBadgeDOM(_cachedWeather);
          return _cachedWeather;
        }
        return _cachedWeather;
      })
      .catch(() => _cachedWeather)
      .finally(() => { _weatherFetchInFlight = null; });
    return _weatherFetchInFlight;
  }

  const WX_SVG_SUN = '<svg class="pas-wx-ico-sun" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>';
  const WX_SVG_WIND = '<svg class="pas-wx-ico-wind" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.7 7.7A2.5 2.5 0 1 1 19 12H2"/><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/></svg>';
  const WX_SVG_TEMP = '<svg class="pas-wx-ico-temp" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0Z"/></svg>';

  function updateWeatherBadgeDOM(w) {
    const btn = document.getElementById('pas-weather-pill');
    if (!btn || !w) return;
    const tone = weatherAlertTone(w.alert_level);
    btn.className = `pas-weather-pill tone-${tone}`;
    const c = w.coupling || {};
    const tip = `${w.polar_regime_label || '南极工况'}（${w.alert_label || '—'}）· 吹雪/覆冰：${w.snow_icing_label || '—'}\n` +
      `辐照 ${Math.round(Number(w.irradiance_wm2 || 0))} W/m² · 风速 ${Number(w.wind_speed_ms || 0).toFixed(1)} m/s · 气温 ${Number(w.ambient_temp_c ?? -18.5).toFixed(1)} ℃\n` +
      `理论风电：${c.wind_avail_kw ?? '—'}/${c.wind_rated_kw ?? '—'} kW (${c.wind_avail_pct ?? '—'}%) | 理论光伏：${c.pv_avail_kw ?? '—'}/${c.pv_rated_kw ?? '—'} kW (${c.pv_avail_pct ?? '—'}%)\n` +
      `极寒电池可用率：${c.storage_avail_pct ?? '—'}% | 负荷系数：×${w.load_factor ?? 1.0}\n点击设置/切换南极环境气象工况`;
    btn.title = tip;
    btn.innerHTML = `<span class="pas-w-dot ${tone}"></span>` +
      `<span class="pas-w-vals tabular"><span class="pas-wx-seg">${WX_SVG_SUN}${Math.round(Number(w.irradiance_wm2 || 0))}</span><span class="pas-wx-seg">${WX_SVG_WIND}${Number(w.wind_speed_ms || 0).toFixed(1)}</span><span class="pas-wx-seg">${WX_SVG_TEMP}${Number(w.ambient_temp_c ?? -18.5).toFixed(0)}°</span></span>` +
      `<span class="pas-w-extra tabular">${WX_SVG_WIND}${Number(c.wind_avail_kw || 0).toFixed(0)}kW · ${WX_SVG_SUN}${Number(c.pv_avail_kw || 0).toFixed(0)}kW</span>`;
  }

  function mountWeatherBadge() {
    // 若页面已有专属南极环境气象耦合条（如 overview.html 的 #ov-weather-strip），顶栏不再重复挂载
    if (document.getElementById('ov-weather-strip')) return;
    const topActions = document.querySelector('.se-top-actions');
    if (!topActions || document.getElementById('pas-weather-pill')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'pas-weather-pill';
    btn.className = 'pas-weather-pill tone-ok';
    btn.innerHTML = '<span class="pas-w-dot ok"></span><span class="pas-w-vals tabular">气象加载中…</span>';
    btn.addEventListener('click', () => openWeatherModal());
    const cmdBtn = document.getElementById('pas-cmd-trigger');
    const wallClk = document.getElementById('pas-wall-clock');
    const anchor = wallClk ? wallClk.nextSibling : (cmdBtn ? cmdBtn.nextSibling : topActions.firstChild);
    topActions.insertBefore(btn, anchor);
    fetchWeatherState(true);
  }

  async function openWeatherModal() {
    closeOverlay();
    const w = (await fetchWeatherState(true)) || {};
    const presets = w.presets || [];
    const c = w.coupling || {};
    const wrap = document.createElement('div');
    wrap.className = 'pas-cmd-backdrop';
    wrap.style.paddingTop = '5vh';
    wrap.innerHTML = `
      <div class="pas-diff-modal pas-weather-modal" role="dialog" aria-label="南极气象与环境工况输入">
        <div class="pas-drawer-head">
          <h3><span>南极极端气象与环境工况输入</span><span class="se-pill ${weatherAlertTone(w.alert_level)}" id="pw-alert-pill">${esc(w.polar_regime_label || '常规南极工况')} · ${esc(w.alert_label || '适宜')}</span></h3>
          <button type="button" class="se-btn compact" id="pw-close">✕</button>
        </div>
        <div class="pas-w-presets" id="pw-presets">
          ${presets.map((p) => `
            <button type="button" class="pas-w-preset-btn ${p.key === w.polar_regime ? 'active' : ''}" data-preset="${esc(p.key)}" title="${esc(p.note || '')}">
              <strong>${weatherRegimeIcon(p.polar_regime, p.snow_icing_level)} ${esc(p.label)}</strong>
              <span class="tabular">${p.irradiance_wm2}W/m² · ${p.wind_speed_ms}m/s · ${p.ambient_temp_c}℃</span>
            </button>`).join('')}
        </div>
        <form id="pw-form" class="pas-w-form">
          <input type="hidden" id="pw-preset-key" value="">
          <label class="se-field"><span>太阳辐照度 (W/m²)</span><input id="pw-irr" class="tabular" type="number" min="0" max="1400" step="any" value="${w.irradiance_wm2 ?? 420}" required></label>
          <label class="se-field"><span>风速 (m/s)</span><input id="pw-wind" class="tabular" type="number" min="0" max="65" step="any" value="${w.wind_speed_ms ?? 9.5}" required></label>
          <label class="se-field"><span>环境气温 (℃)</span><input id="pw-temp" class="tabular" type="number" min="-85" max="30" step="any" value="${w.ambient_temp_c ?? -18.5}" required></label>
          <label class="se-field"><span>大气压强 (hPa)</span><input id="pw-pres" class="tabular" type="number" min="850" max="1060" step="any" value="${w.pressure_hpa ?? 982}"></label>
          <label class="se-field"><span>相对湿度 (%)</span><input id="pw-hum" class="tabular" type="number" min="0" max="100" step="any" value="${w.humidity_pct ?? 58}"></label>
          <label class="se-field"><span>吹雪 / 覆冰等级</span>
            <select id="pw-icing">
              <option value="0" ${Number(w.snow_icing_level) === 0 ? 'selected' : ''}>0 · 晴朗无冰</option>
              <option value="1" ${Number(w.snow_icing_level) === 1 ? 'selected' : ''}>1 · 轻度吹雪</option>
              <option value="2" ${Number(w.snow_icing_level) === 2 ? 'selected' : ''}>2 · 中度覆冰</option>
              <option value="3" ${Number(w.snow_icing_level) === 3 ? 'selected' : ''}>3 · 极端暴风雪</option>
            </select>
          </label>
          <label class="se-field"><span>负荷环境系数 (×)</span><input id="pw-lfac" class="tabular" type="number" min="0.2" max="2.5" step="any" value="${w.load_factor ?? 1.0}"></label>
          <label class="se-field" style="grid-column:span 2"><span>工况备注</span><input id="pw-note" type="text" maxlength="200" value="${esc(w.note || '')}" placeholder="可选备注"></label>
          <div class="pas-w-coupling-bar" id="pw-coupling-bar" style="grid-column:1 / -1">
            <span>理论风电 <strong class="tabular">${c.wind_avail_kw ?? 0} / ${c.wind_rated_kw ?? 0} kW</strong> (${c.wind_avail_pct ?? 0}%)</span>
            <span>理论光伏 <strong class="tabular">${c.pv_avail_kw ?? 0} / ${c.pv_rated_kw ?? 0} kW</strong> (${c.pv_avail_pct ?? 0}%)</span>
            <span>极寒电池可用 <strong class="tabular">${c.storage_avail_pct ?? 100}%</strong></span>
            <span>采暖负荷增量 <strong class="tabular">+${c.cold_heating_delta_pct ?? 0}%</strong></span>
          </div>
          <div class="se-modal-actions" style="grid-column:1 / -1">
            <span id="pw-err" style="margin-right:auto;font-size:12px;color:var(--sem-danger)"></span>
            <button type="button" class="se-btn ghost" id="pw-cancel">取消</button>
            <button type="submit" class="se-btn" data-trigger-ca="0">保存工况</button>
            <button type="submit" class="se-btn primary" data-trigger-ca="1">保存并扫描 CA</button>
          </div>
        </form>
      </div>`;
    wrap.addEventListener('click', (e) => { if (e.target === wrap) closeOverlay(); });
    wrap.querySelector('#pw-close').addEventListener('click', closeOverlay);
    wrap.querySelector('#pw-cancel').addEventListener('click', closeOverlay);
    document.body.appendChild(wrap);
    _activeOverlay = wrap;

    const presetMap = Object.fromEntries(presets.map((p) => [p.key, p]));
    const windRated = Number(c.wind_rated_kw || 151);
    const pvRated = Number(c.pv_rated_kw || 170);
    const updatePreview = () => {
      const g = Math.max(0, Number(wrap.querySelector('#pw-irr')?.value || 0));
      const v = Math.max(0, Number(wrap.querySelector('#pw-wind')?.value || 0));
      const temp = Number(wrap.querySelector('#pw-temp')?.value ?? -18.5);
      const icing = Number(wrap.querySelector('#pw-icing')?.value || 0);
      const iceLoss = [0, 0.06, 0.18, 0.45][icing] || 0;
      const snowLoss = [0, 0.12, 0.35, 0.85][icing] || 0;
      // 近似风功率曲线（3m/s 切入，12m/s 额定，35m/s 切出；含 50kW 主风机 25m/s 切出估算）
      const wRatio = (v < 3 || v >= 35) ? 0 : (v >= 12 ? 1 : Math.max(0, Math.min(1, (v ** 3 - 27) / (1728 - 27)))) * (1 - iceLoss);
      const wEffRatio = (v >= 25 && v < 35) ? wRatio * 0.67 : wRatio;
      const wKw = windRated * wEffRatio;
      const tCell = temp + 0.025 * g;
      const tFac = Math.max(0.3, Math.min(1.18, 1 - 0.004 * (tCell - 25)));
      const pvRatio = g <= 1e-6 ? 0 : Math.max(0, Math.min(1.15, (g / 1000) * tFac * (1 - snowLoss)));
      const pvKw = pvRated * pvRatio;
      const stoPct = temp >= -10 ? 100 : Math.max(50, 100 - (-10 - temp) * 0.85);
      const heatPct = Math.max(0, (-20 - temp) * 0.8);
      const bar = wrap.querySelector('#pw-coupling-bar');
      if (bar) {
        bar.innerHTML = `
          <span>理论风电 <strong class="tabular">${wKw.toFixed(1)} / ${windRated.toFixed(0)} kW</strong> (${(wEffRatio * 100).toFixed(1)}%)</span>
          <span>理论光伏 <strong class="tabular">${pvKw.toFixed(1)} / ${pvRated.toFixed(0)} kW</strong> (${(pvRatio * 100).toFixed(1)}%)</span>
          <span>极寒电池可用 <strong class="tabular">${stoPct.toFixed(1)}%</strong></span>
          <span>采暖负荷增量 <strong class="tabular">+${heatPct.toFixed(1)}%</strong></span>`;
      }
      const alertPill = wrap.querySelector('#pw-alert-pill');
      if (alertPill) {
        let lvl = 'normal'; let lbl = '气象适宜';
        if (icing >= 3 || v >= 32 || temp <= -48 || (g <= 5 && (v < 3 || v >= 30))) { lvl = 'extreme'; lbl = '极端严酷'; }
        else if (icing >= 2 || v >= 24 || temp <= -35 || g <= 5) { lvl = 'warning'; lbl = '气象警戒'; }
        else if (icing === 1 || v < 3 || temp <= -25) { lvl = 'advisory'; lbl = '工况关注'; }
        alertPill.className = `se-pill ${weatherAlertTone(lvl)}`;
        alertPill.textContent = lbl;
      }
    };
    ['#pw-irr', '#pw-wind', '#pw-temp', '#pw-icing'].forEach((sel) => {
      wrap.querySelector(sel)?.addEventListener('input', updatePreview);
      wrap.querySelector(sel)?.addEventListener('change', updatePreview);
    });
    wrap.querySelectorAll('.pas-w-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = presetMap[btn.dataset.preset];
        if (!p) return;
        wrap.querySelectorAll('.pas-w-preset-btn').forEach((b) => b.classList.toggle('active', b === btn));
        wrap.querySelector('#pw-preset-key').value = p.key;
        wrap.querySelector('#pw-irr').value = p.irradiance_wm2;
        wrap.querySelector('#pw-wind').value = p.wind_speed_ms;
        wrap.querySelector('#pw-temp').value = p.ambient_temp_c;
        wrap.querySelector('#pw-pres').value = p.pressure_hpa;
        wrap.querySelector('#pw-hum').value = p.humidity_pct;
        wrap.querySelector('#pw-icing').value = String(p.snow_icing_level);
        wrap.querySelector('#pw-lfac').value = p.load_factor;
        wrap.querySelector('#pw-note').value = p.note || '';
        updatePreview();
      });
    });

    let triggerCa = false;
    wrap.querySelectorAll('#pw-form button[type="submit"]').forEach((b) => {
      b.addEventListener('click', () => { triggerCa = b.dataset.triggerCa === '1'; });
    });

    wrap.querySelector('#pw-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = wrap.querySelector('#pw-err');
      errEl.textContent = '';
      const payload = {
        irradiance_wm2: Number(wrap.querySelector('#pw-irr').value),
        wind_speed_ms: Number(wrap.querySelector('#pw-wind').value),
        ambient_temp_c: Number(wrap.querySelector('#pw-temp').value),
        pressure_hpa: Number(wrap.querySelector('#pw-pres').value),
        humidity_pct: Number(wrap.querySelector('#pw-hum').value),
        snow_icing_level: Number(wrap.querySelector('#pw-icing').value),
        load_factor: Number(wrap.querySelector('#pw-lfac').value),
        note: wrap.querySelector('#pw-note').value.trim(),
        trigger_ca: triggerCa,
      };
      const pk = wrap.querySelector('#pw-preset-key').value;
      if (pk && presetMap[pk]) {
        const pr = presetMap[pk];
        if (
          pr.irradiance_wm2 === payload.irradiance_wm2 &&
          pr.wind_speed_ms === payload.wind_speed_ms &&
          pr.ambient_temp_c === payload.ambient_temp_c &&
          Number(pr.snow_icing_level) === payload.snow_icing_level
        ) {
          payload.polar_regime = pr.polar_regime;
          payload.source = 'preset';
        }
      }
      try {
        const resp = await fetch('/api/weather/current', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const json = await resp.json();
        if (!resp.ok || !json.ok) throw new Error(json.error || `HTTP ${resp.status}`);
        _cachedWeather = json.data;
        updateWeatherBadgeDOM(_cachedWeather);
        window.dispatchEvent(new CustomEvent('pas-weather-updated', { detail: _cachedWeather }));
        closeOverlay();
      } catch (err) {
        errEl.textContent = err.message || '保存失败';
      }
    });
  }

  /* ==================== 7.6 顶栏「外观与语言」紧凑整合弹出面板（全站 26 页统一生效） ==================== */
  const PREFS_SWATCHES = [
    { id: 'ethereal-aurora', bg: '#070b1a', fg: '#67e8f9', zh: '极光仙境 · 琉璃夜', en: 'Ethereal Aurora', ru: 'Эфирное сияние' },
    { id: 'celestial-mist', bg: '#f1f6fd', fg: '#8b5cf6', zh: '云巅琉璃 · 晨雾白', en: 'Celestial Mist', ru: 'Небесный туман' },
    { id: 'sci-fi-cyan', bg: '#070e1e', fg: '#5eead4', zh: '星穹 · 冰湖青', en: 'Astral Cyan', ru: 'Астральный циан' },
    { id: 'sci-fi-purple', bg: '#0d091d', fg: '#c4b5fd', zh: '星穹 · 紫雾澜', en: 'Astral Violet', ru: 'Астральный фиолет' },
    { id: 'warm-paper', bg: '#f6f2e9', fg: '#15803d', zh: '护眼暖纸', en: 'Warm Paper', ru: 'Теплая бумага' },
    { id: 'minimalist-light', bg: '#f6f9fd', fg: '#3b82f6', zh: '极简明亮', en: 'Minimalist Light', ru: 'Светлый минимализм' },
  ];

  const PREFS_I18N = {
    'zh-CN': { title: '外观与语言', lang: '语言', theme: '主题', brand: '顶栏标题' },
    'en-US': { title: 'Appearance & Language', lang: 'Language', theme: 'Theme', brand: 'Banner Title' },
    'ru-RU': { title: 'Тема и язык', lang: 'Язык', theme: 'Тема', brand: 'Заголовок' },
  };

  let _prefsPopoverEl = null;
  let _prefsTriggerEl = null;

  function closePrefsPopover() {
    if (!_prefsPopoverEl) return;
    _prefsPopoverEl.hidden = true;
    if (_prefsTriggerEl) {
      _prefsTriggerEl.classList.remove('active');
      _prefsTriggerEl.setAttribute('aria-expanded', 'false');
    }
  }

  function positionPrefsPopover() {
    if (!_prefsPopoverEl || !_prefsTriggerEl || _prefsPopoverEl.hidden) return;
    const rect = _prefsTriggerEl.getBoundingClientRect();
    const popW = _prefsPopoverEl.offsetWidth || 228;
    const rightGap = Math.max(8, window.innerWidth - rect.right);
    const maxRight = Math.max(8, window.innerWidth - popW - 8);
    _prefsPopoverEl.style.top = `${Math.round(rect.bottom + 6)}px`;
    _prefsPopoverEl.style.right = `${Math.min(rightGap, maxRight)}px`;
  }

  function mountPrefsPopover() {
    const topActions = document.querySelector('.se-top-actions, .top-actions');
    if (!topActions || document.getElementById('pas-prefs-trigger')) return;

    const themeSel = document.getElementById('theme-select');
    const langSel = document.getElementById('lang-select');
    if (!themeSel && !langSel) return;

    // 1. 顶栏紧凑图标按钮（26x25 / 28x28，统一置尾）
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'pas-prefs-trigger';
    btn.className = 'pas-kbd-btn pas-prefs-btn';
    btn.setAttribute('aria-haspopup', 'true');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML =
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3a14 14 0 0 0 0 18M12 3a14 14 0 0 1 0 18"/>' +
      '</svg><span class="pas-prefs-dot" aria-hidden="true"></span>';
    topActions.appendChild(btn);

    // 2. 挂在 body 下的轻量定锚浮层，防止任何顶栏 overflow 裁切
    const pop = document.createElement('div');
    pop.id = 'pas-prefs-popover';
    pop.className = 'pas-prefs-popover';
    pop.setAttribute('role', 'dialog');
    pop.hidden = true;
    pop.innerHTML = `
      <div class="pas-prefs-sec" data-prefs-lang-sec>
        <span class="pas-prefs-lbl" data-prefs-lbl="lang">语言</span>
        <div class="pas-prefs-seg" role="radiogroup">
          <button type="button" class="pas-prefs-seg-btn" data-lang-val="zh-CN">中文</button>
          <button type="button" class="pas-prefs-seg-btn" data-lang-val="en-US">EN</button>
          <button type="button" class="pas-prefs-seg-btn" data-lang-val="ru-RU">RU</button>
        </div>
      </div>
      <div class="pas-prefs-sec" data-prefs-theme-sec>
        <span class="pas-prefs-lbl" data-prefs-lbl="theme">主题</span>
        <div class="pas-prefs-theme-slot"></div>
        <div class="pas-prefs-swatches">
          ${PREFS_SWATCHES.map((s) => `<button type="button" class="pas-prefs-swatch" data-theme-val="${s.id}" style="--sw-bg:${s.bg};--sw-fg:${s.fg}" title="${esc(s.zh)}"></button>`).join('')}
        </div>
      </div>
      <div class="pas-prefs-foot">
        <button type="button" class="pas-prefs-brand-btn" id="pas-prefs-brand-btn">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>
          <span data-prefs-lbl="brand">顶栏标题</span>
        </button>
      </div>
      <div class="pas-prefs-hidden-slot" hidden></div>
    `;
    document.body.appendChild(pop);
    _prefsPopoverEl = pop;
    _prefsTriggerEl = btn;
    pop.querySelector('#pas-prefs-brand-btn')?.addEventListener('click', () => {
      closePrefsPopover();
      openBrandingModal();
    });

    // 迁入原 DOM 节点，完整保留全站各页面已绑定的 change 监听器
    if (themeSel) {
      themeSel.classList.add('pas-prefs-select');
      pop.querySelector('.pas-prefs-theme-slot').appendChild(themeSel);
    } else {
      pop.querySelector('[data-prefs-theme-sec]').hidden = true;
    }
    if (langSel) {
      pop.querySelector('.pas-prefs-hidden-slot').appendChild(langSel);
    } else {
      pop.querySelector('[data-prefs-lang-sec]').hidden = true;
    }

    const syncUI = () => {
      const curLang = (langSel && langSel.value) || getLang();
      const curTheme = document.documentElement.getAttribute('data-theme') || (themeSel && themeSel.value) || 'minimalist-light';
      const dict = PREFS_I18N[curLang] || PREFS_I18N['zh-CN'];
      pop.setAttribute('aria-label', dict.title);
      const lblLang = pop.querySelector('[data-prefs-lbl="lang"]');
      const lblTheme = pop.querySelector('[data-prefs-lbl="theme"]');
      const lblBrand = pop.querySelector('[data-prefs-lbl="brand"]');
      if (lblLang) lblLang.textContent = dict.lang;
      if (lblTheme) lblTheme.textContent = dict.theme;
      if (lblBrand) lblBrand.textContent = dict.brand;

      pop.querySelectorAll('.pas-prefs-seg-btn').forEach((b) => {
        const active = b.dataset.langVal === curLang;
        b.classList.toggle('active', active);
        b.setAttribute('aria-checked', active ? 'true' : 'false');
      });

      const lk = curLang === 'en-US' ? 'en' : (curLang === 'ru-RU' ? 'ru' : 'zh');
      pop.querySelectorAll('.pas-prefs-swatch').forEach((b) => {
        const sw = PREFS_SWATCHES.find((x) => x.id === b.dataset.themeVal);
        if (sw) b.title = sw[lk] || sw.zh;
        b.classList.toggle('active', b.dataset.themeVal === curTheme);
      });

      const themeText = (themeSel && themeSel.selectedOptions && themeSel.selectedOptions[0])
        ? themeSel.selectedOptions[0].textContent.trim()
        : curTheme;
      const langText = curLang === 'en-US' ? 'EN' : (curLang === 'ru-RU' ? 'RU' : '中文');
      btn.title = `${dict.title} · ${themeText} / ${langText}`;
      btn.setAttribute('aria-label', btn.title);
    };

    pop.querySelectorAll('.pas-prefs-seg-btn').forEach((b) => {
      b.addEventListener('click', () => {
        const next = b.dataset.langVal;
        if (!langSel || langSel.value === next) return;
        langSel.value = next;
        langSel.dispatchEvent(new Event('change', { bubbles: true }));
        setTimeout(syncUI, 0);
      });
    });

    pop.querySelectorAll('.pas-prefs-swatch').forEach((b) => {
      b.addEventListener('click', () => {
        const next = b.dataset.themeVal;
        if (window.PAS_APPLY_THEME) {
          window.PAS_APPLY_THEME(next);
        }
        if (themeSel && themeSel.value !== next) {
          themeSel.value = next;
          themeSel.dispatchEvent(new Event('change', { bubbles: true }));
        }
        syncUI();
      });
    });

    if (themeSel) themeSel.addEventListener('change', () => setTimeout(syncUI, 0));
    if (langSel) langSel.addEventListener('change', () => setTimeout(syncUI, 0));
    window.addEventListener('pas:theme-change', syncUI);

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = pop.hidden;
      if (willOpen) {
        syncUI();
        pop.hidden = false;
        btn.classList.add('active');
        btn.setAttribute('aria-expanded', 'true');
        positionPrefsPopover();
      } else {
        closePrefsPopover();
      }
    });

    document.addEventListener('click', (e) => {
      if (pop.hidden) return;
      if (pop.contains(e.target) || btn.contains(e.target)) return;
      closePrefsPopover();
    });
    window.addEventListener('resize', positionPrefsPopover);

    // 等待 theme-registry.js / 各页脚本完成初始填充后再刷新一次 tooltip
    syncUI();
    setTimeout(syncUI, 0);
  }

  /* ==================== 7.7 全站高可读性线性矢量图标化增强（兼容三语与动态文案） ==================== */
  const UI_ICONS = {
    refresh: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>',
    auto: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4"/><circle cx="12" cy="12" r="3"/></svg>',
    pause: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
    play: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
    zap: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    diff: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/><path d="M10 12h4"/></svg>',
    download: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    funnel: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>',
    radar: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 20.5 8.5 17.5 19 6.5 19 3.5 8.5 12 2"/><circle cx="12" cy="12" r="2.2"/></svg>',
    trend: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 17 9 11 13 15 21 7"/><polyline points="15 7 21 7 21 13"/></svg>',
    shield: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    grid: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    activity: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>',
    gauge: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 14l4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/></svg>',
    alert: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    layers: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
    clock: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/></svg>',
    sparkle: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3z"/></svg>',
    terminal: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>',
  };

  function pickSemanticIcon(text, key = '') {
    const s = `${key} ${text}`.toLowerCase();
    if (/清洗|meas_flow|漏斗|量测|clean/.test(s)) return UI_ICONS.funnel;
    if (/雷达|radar|画像|质量|health/.test(s)) return UI_ICONS.radar;
    if (/健康|安全|shield|defense|security|合格|score/.test(s)) return UI_ICONS.shield;
    if (/矩阵|matrix|故障|contingenc|扫描|scan/.test(s)) return UI_ICONS.grid;
    if (/趋势|curve|trend|历史|hist/.test(s)) return UI_ICONS.trend;
    if (/能量|sankey|发电|power|流向|energy|hub|潮流|lf/.test(s)) return UI_ICONS.zap;
    if (/电压|负载|load|volt|仪表|分布|v_dist/.test(s)) return UI_ICONS.gauge;
    if (/坏|告警|风险|残差|alert|risk|bad|alarm|越限/.test(s)) return UI_ICONS.alert;
    if (/冗余|收敛|redund|conv|拓扑|layers/.test(s)) return UI_ICONS.layers;
    if (/耗时|迭代|time|elapsed|运行|clock|日志|log/.test(s)) return UI_ICONS.clock;
    if (/排行|top|求解|指标|stat/.test(s)) return UI_ICONS.activity;
    return UI_ICONS.sparkle;
  }

  function convertToIconButton(btn, iconResolver, extraTip = '') {
    if (!btn || btn.dataset.pasIconBtnBound) return;
    btn.dataset.pasIconBtnBound = '1';
    btn.classList.add('pas-icon-only');

    let obs = null;
    const observe = () => {
      if (obs) obs.observe(btn, { childList: true, characterData: true, subtree: true });
    };

    const sync = () => {
      if (obs) obs.disconnect();
      try {
        const srEl = btn.querySelector(':scope > .pas-sr-lbl');
        const icoEl = btn.querySelector(':scope > .pas-btn-ico');
        const rawText = (srEl ? srEl.textContent : btn.textContent || '').trim();
        const i18nKey = btn.getAttribute('data-i18n') || (srEl && srEl.getAttribute('data-i18n')) || '';
        const tip = rawText ? (extraTip ? `${rawText} (${extraTip})` : rawText) : (btn.title || extraTip);
        if (tip && btn.title !== tip) {
          btn.title = tip;
          btn.setAttribute('aria-label', tip);
        }
        const svgHtml = typeof iconResolver === 'function' ? iconResolver(rawText, btn) : iconResolver;
        if (!icoEl || !srEl) {
          if (btn.hasAttribute('data-i18n')) btn.removeAttribute('data-i18n');
          btn.innerHTML = `<span class="pas-btn-ico">${svgHtml}</span><span class="pas-sr-lbl"${i18nKey ? ` data-i18n="${esc(i18nKey)}"` : ''}>${esc(rawText)}</span>`;
          const newIco = btn.querySelector(':scope > .pas-btn-ico');
          if (newIco) newIco.dataset.pasIcoHtml = svgHtml;
        } else if (icoEl.dataset.pasIcoHtml !== svgHtml) {
          icoEl.innerHTML = svgHtml;
          icoEl.dataset.pasIcoHtml = svgHtml;
        }
      } finally {
        if (obs) {
          obs.takeRecords();
          observe();
        }
      }
    };

    obs = new MutationObserver(() => sync());
    sync();
  }

  function enhancePrimaryCtaIcon(btn) {
    if (!btn || btn.dataset.pasCtaIconBound) return;
    btn.dataset.pasCtaIconBound = '1';
    let obs = null;
    const observe = () => {
      if (obs) obs.observe(btn, { childList: true });
    };
    const ensure = () => {
      if (btn.querySelector(':scope > .pas-btn-ico')) return;
      if (obs) obs.disconnect();
      try {
        const txt = (btn.textContent || '').trim();
        const i18nKey = btn.getAttribute('data-i18n') || '';
        if (btn.hasAttribute('data-i18n')) btn.removeAttribute('data-i18n');
        btn.innerHTML = `<span class="pas-btn-ico">${UI_ICONS.zap}</span><span${i18nKey ? ` data-i18n="${esc(i18nKey)}"` : ''}>${esc(txt)}</span>`;
      } finally {
        if (obs) {
          obs.takeRecords();
          observe();
        }
      }
    };
    obs = new MutationObserver(() => ensure());
    ensure();
  }

  function decorateHeroTiles(strip) {
    if (!strip) return;
    strip.querySelectorAll('.pas-hero-tile').forEach((tile) => {
      const lbl = tile.querySelector('.pas-hero-lbl');
      if (!lbl || tile.querySelector('.pas-hero-ico')) return;
      const svg = pickSemanticIcon(lbl.textContent || '');
      const wrap = document.createElement('span');
      wrap.className = 'pas-hero-lbl-wrap';
      const ico = document.createElement('span');
      ico.className = 'pas-hero-ico';
      ico.innerHTML = svg;
      lbl.parentNode.insertBefore(wrap, lbl);
      wrap.appendChild(ico);
      wrap.appendChild(lbl);
    });
  }

  function enhanceVisualIcons() {
    // 1. 顶栏低频/状态按钮转为纯线性图标按钮，释放横向空间并提升视觉识别
    document.querySelectorAll('#btn-refresh, [data-action="refresh"]').forEach((b) => convertToIconButton(b, UI_ICONS.refresh, 'R'));
    const autoBtn = document.getElementById('btn-auto-refresh');
    if (autoBtn) convertToIconButton(autoBtn, UI_ICONS.auto);
    const daemonBtn = document.getElementById('btn-home-toggle-daemon');
    if (daemonBtn) {
      convertToIconButton(daemonBtn, (txt) => (/恢复|继续|启动|resume|start|продолж/i.test(txt) ? UI_ICONS.play : UI_ICONS.pause));
    }
    const diffBtn = document.getElementById('btn-diff');
    if (diffBtn) convertToIconButton(diffBtn, UI_ICONS.diff);
    const exportBtn = document.getElementById('btn-export');
    if (exportBtn) convertToIconButton(exportBtn, UI_ICONS.download);
    const ewExportBtn = document.getElementById('btn-export-risks');
    if (ewExportBtn) convertToIconButton(ewExportBtn, UI_ICONS.download);

    // 2. 主执行按钮前置柔光闪电图标
    document.querySelectorAll('#btn-home-start, #btn-run-lf, #btn-run-ca, #btn-run-ew, #btn-run-chain, [data-action="run-all"]').forEach(enhancePrimaryCtaIcon);

    // 3. 分栏面板标题前置柔光语义图标（同级包裹，不破坏 data-i18n）
    document.querySelectorAll('.se-home-panel-head h2').forEach((h2) => {
      if (h2.dataset.pasIcoBound) return;
      h2.dataset.pasIcoBound = '1';
      const svg = pickSemanticIcon(h2.textContent || '', h2.getAttribute('data-i18n') || '');
      const wrap = document.createElement('span');
      wrap.className = 'pas-head-title-wrap';
      const ico = document.createElement('span');
      ico.className = 'pas-panel-ico';
      ico.innerHTML = svg;
      h2.parentNode.insertBefore(wrap, h2);
      wrap.appendChild(ico);
      wrap.appendChild(h2);
    });

    // 4. 顶部 5 格英雄态势卡自动前置语义微图标（支持异步渲染重建）
    document.querySelectorAll('.pas-hero-strip').forEach((strip) => {
      decorateHeroTiles(strip);
      if (!strip.dataset.pasHeroObs) {
        strip.dataset.pasHeroObs = '1';
        const obs = new MutationObserver(() => {
          obs.disconnect();
          try {
            decorateHeroTiles(strip);
          } finally {
            obs.takeRecords();
            obs.observe(strip, { childList: true });
          }
        });
        obs.observe(strip, { childList: true });
      }
    });

    // 5. 底部运行状态条左侧「运行信息」文字替换为精致终端图标
    document.querySelectorAll('.se-home-logbar .se-log-title, .se-home-logbar > strong').forEach((el) => {
      if (el.dataset.pasLogIcoBound) return;
      el.dataset.pasLogIcoBound = '1';
      const txt = (el.textContent || '').trim();
      el.title = txt || '运行信息';
      el.setAttribute('aria-label', el.title);
      if (el.hasAttribute('data-i18n')) el.removeAttribute('data-i18n');
      el.innerHTML = `<span class="pas-ico" style="color:var(--accent)">${UI_ICONS.terminal}</span>`;
    });
  }

  /* ==================== 7.8 顶栏中央仙气科幻光翼主标题徽牌（可定制 + 持久化 + 智能防碰撞） ==================== */
  const BRANDING_STORE_KEY = 'pas_ui_branding';
  const DEFAULT_BRANDING = {
    title: '南极秦岭站综合能量管理系统',
    badge: '',
    enabled: true,
    presets: [
      { title: '南极秦岭站综合能量管理系统', badge: '' },
      { title: '极地微电网在线分析主控台', badge: 'PAS' },
      { title: '交直流混合微电网能量管理系统', badge: 'EMS' },
    ],
  };

  let _brandingState = null;

  function loadLocalBranding() {
    try {
      const raw = JSON.parse(localStorage.getItem(BRANDING_STORE_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        return {
          ...DEFAULT_BRANDING,
          title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : DEFAULT_BRANDING.title,
          badge: typeof raw.badge === 'string' ? raw.badge.trim() : DEFAULT_BRANDING.badge,
          enabled: raw.enabled !== false,
        };
      }
    } catch { /* ignore */ }
    return { ...DEFAULT_BRANDING };
  }

  function saveLocalBranding(cfg) {
    try {
      localStorage.setItem(BRANDING_STORE_KEY, JSON.stringify({
        title: cfg.title,
        badge: cfg.badge,
        enabled: cfg.enabled !== false,
      }));
    } catch { /* ignore */ }
  }

  function applyBrandingToDOM(cfg) {
    _brandingState = { ...DEFAULT_BRANDING, ...(cfg || {}) };
    const crest = document.getElementById('pas-center-crest');
    if (!crest) return;
    const enabled = _brandingState.enabled !== false && Boolean(_brandingState.title);
    crest.hidden = !enabled;
    if (!enabled) return;
    const titleEl = crest.querySelector('.pas-crest-title');
    const badgeEl = crest.querySelector('.pas-crest-badge');
    if (titleEl) titleEl.textContent = _brandingState.title;
    if (badgeEl) {
      const bText = (_brandingState.badge || '').trim();
      const isDup = Boolean(bText) && Boolean(_brandingState.title) && _brandingState.title.includes(bText);
      badgeEl.textContent = isDup ? '' : bText;
      badgeEl.hidden = !bText || isDup;
    }
    const showBadge = (_brandingState.badge || '').trim();
    const dupBadge = Boolean(showBadge) && Boolean(_brandingState.title) && _brandingState.title.includes(showBadge);
    crest.title = `${_brandingState.title}${showBadge && !dupBadge ? ` · ${showBadge}` : ''}（点击定制）`;
    if (typeof crest._relayout === 'function') crest._relayout();
  }

  function mountCenterCrest() {
    const bar = document.querySelector('.se-topbar, .topbar');
    if (!bar || document.getElementById('pas-center-crest')) return;

    const crest = document.createElement('button');
    crest.type = 'button';
    crest.id = 'pas-center-crest';
    crest.className = 'pas-center-crest';
    crest.setAttribute('aria-label', '定制顶栏主标题');
    crest.innerHTML = `
      <svg class="pas-crest-frame" viewBox="0 0 420 34" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="pas-crest-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.10"/>
            <stop offset="100%" stop-color="var(--accent-2, var(--accent))" stop-opacity="0.03"/>
          </linearGradient>
          <linearGradient id="pas-crest-stroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="var(--accent)" stop-opacity="0"/>
            <stop offset="14%" stop-color="var(--accent)" stop-opacity="0.48"/>
            <stop offset="50%" stop-color="var(--accent-2, var(--accent))" stop-opacity="0.68"/>
            <stop offset="86%" stop-color="var(--accent)" stop-opacity="0.48"/>
            <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
          </linearGradient>
          <linearGradient id="pas-crest-glow" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="var(--accent)" stop-opacity="0"/>
            <stop offset="50%" stop-color="var(--accent)" stop-opacity="0.95"/>
            <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <path d="M 8 0 L 412 0 L 392 27 Q 388 32 380 32 L 40 32 Q 32 32 28 27 Z" fill="url(#pas-crest-fill)"/>
        <path d="M 1 1 L 12 1 L 29 27 Q 33 32 41 32 L 379 32 Q 387 32 391 27 L 408 1 L 419 1" fill="none" stroke="url(#pas-crest-stroke)" stroke-width="1.25"/>
        <line x1="128" y1="32" x2="292" y2="32" stroke="url(#pas-crest-glow)" stroke-width="2" stroke-linecap="round"/>
      </svg>
      <span class="pas-crest-inner">
        <span class="pas-crest-wing" aria-hidden="true"></span>
        <span class="pas-crest-title"></span>
        <span class="pas-crest-badge"></span>
        <span class="pas-crest-wing" aria-hidden="true"></span>
        <span class="pas-crest-edit-ico" aria-hidden="true">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>
        </span>
      </span>
    `;
    crest.addEventListener('click', () => openBrandingModal());
    bar.appendChild(crest);

    const relayout = () => {
      if (crest.hidden) return;
      const barRect = bar.getBoundingClientRect();
      if (!barRect.width) return;
      const leftCandidates = [
        bar.querySelector(':scope > .pas-topbar-brand'),
        bar.querySelector(':scope > .se-title-group'),
        bar.querySelector(':scope > .pas-topbar-brand + div'),
      ].filter((el) => el && el !== crest);
      const leftEl = leftCandidates.length ? leftCandidates[leftCandidates.length - 1] : bar.firstElementChild;
      const rightEl = bar.querySelector('.se-top-actions, .top-actions');
      const lRight = leftCandidates.length
        ? Math.max(...leftCandidates.map((el) => el.getBoundingClientRect().right - barRect.left))
        : ((leftEl && leftEl !== crest) ? (leftEl.getBoundingClientRect().right - barRect.left) : 0);
      const rLeft = (rightEl && rightEl !== crest) ? (rightEl.getBoundingClientRect().left - barRect.left) : barRect.width;
      const gapSpace = Math.floor(rLeft - lRight - 18);
      if (gapSpace < 140) {
        crest.dataset.crowded = '1';
        return;
      }
      crest.dataset.crowded = '0';
      const mid = barRect.width / 2;
      const symSpace = Math.floor(Math.min(mid - lRight, rLeft - mid) * 2 - 18);
      let avail = symSpace;
      if (symSpace >= 350) {
        crest.style.left = '50%';
      } else {
        // 两侧按钮略不对称或大屏字号放大时平滑对齐于实际空档中点，保证标题完整舒展且零重叠
        crest.style.left = `${Math.round((lRight + rLeft) / 2)}px`;
        avail = gapSpace;
      }
      crest.style.maxWidth = `${Math.max(140, Math.min(avail, 560))}px`;
      crest.dataset.compact = avail < 290 ? '1' : '0';
    };
    crest._relayout = relayout;

    // 首屏立即可见（使用本地缓存或默认值，零闪烁），随后静默同步后端持久化配置
    applyBrandingToDOM(loadLocalBranding());
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => requestAnimationFrame(relayout));
      ro.observe(bar);
      const leftEl = bar.querySelector('.se-title-group') || bar.firstElementChild;
      const rightEl = bar.querySelector('.se-top-actions, .top-actions');
      if (leftEl && leftEl !== crest) ro.observe(leftEl);
      if (rightEl && rightEl !== crest) ro.observe(rightEl);
    }
    window.addEventListener('resize', relayout);
    setTimeout(relayout, 80);
    setTimeout(relayout, 360);

    fetch('/api/ui/branding')
      .then((r) => r.json())
      .then((j) => {
        if (j && j.ok && j.data) {
          saveLocalBranding(j.data);
          applyBrandingToDOM(j.data);
        }
      })
      .catch(() => { /* fallback to local cache */ });

    window.addEventListener('storage', (e) => {
      if (e.key === BRANDING_STORE_KEY) applyBrandingToDOM(loadLocalBranding());
    });
  }

  function openBrandingModal() {
    closeOverlay();
    const cur = _brandingState || loadLocalBranding();
    const presets = (cur.presets && cur.presets.length) ? cur.presets : DEFAULT_BRANDING.presets;
    const wrap = document.createElement('div');
    wrap.className = 'pas-cmd-backdrop';
    wrap.style.paddingTop = '10vh';
    wrap.innerHTML = `
      <div class="pas-diff-modal pas-brand-modal" role="dialog" aria-label="定制顶栏主标题">
        <div class="pas-drawer-head">
          <h3><span>顶栏主标题定制</span></h3>
          <button type="button" class="se-btn compact" id="pb-close">✕</button>
        </div>
        <div class="pas-brand-presets">
          ${presets.map((p, i) => `
            <button type="button" class="pas-brand-preset-btn${p.title === cur.title ? ' active' : ''}" data-idx="${i}">
              <strong>${esc(p.title)}</strong>
              ${p.badge ? `<span>${esc(p.badge)}</span>` : ''}
            </button>`).join('')}
        </div>
        <form id="pb-form" class="pas-brand-form">
          <label class="se-field">
            <span>主标题</span>
            <input id="pb-title" type="text" maxlength="40" required value="${esc(cur.title || DEFAULT_BRANDING.title)}" placeholder="如：南极秦岭站综合能量管理系统">
          </label>
          <label class="se-field">
            <span>副徽标（可选）</span>
            <input id="pb-badge" type="text" maxlength="16" value="${esc(cur.badge || '')}" placeholder="如：PAS / EMS">
          </label>
          <label class="pas-brand-toggle">
            <input id="pb-enabled" type="checkbox" ${cur.enabled !== false ? 'checked' : ''}>
            <span>在顶栏居中显示主标题徽牌</span>
          </label>
          <div class="se-modal-actions">
            <button type="button" class="se-btn ghost" id="pb-reset" style="margin-right:auto">恢复默认</button>
            <button type="button" class="se-btn ghost" id="pb-cancel">取消</button>
            <button type="submit" class="se-btn primary">保存生效</button>
          </div>
        </form>
      </div>`;
    wrap.addEventListener('click', (e) => { if (e.target === wrap) closeOverlay(); });
    wrap.querySelector('#pb-close').addEventListener('click', closeOverlay);
    wrap.querySelector('#pb-cancel').addEventListener('click', closeOverlay);
    document.body.appendChild(wrap);
    _activeOverlay = wrap;

    const titleInput = wrap.querySelector('#pb-title');
    const badgeInput = wrap.querySelector('#pb-badge');
    const enabledInput = wrap.querySelector('#pb-enabled');

    wrap.querySelectorAll('.pas-brand-preset-btn').forEach((b) => {
      b.addEventListener('click', () => {
        const p = presets[Number(b.dataset.idx)];
        if (!p) return;
        titleInput.value = p.title;
        badgeInput.value = p.badge || '';
        enabledInput.checked = true;
        wrap.querySelectorAll('.pas-brand-preset-btn').forEach((x) => x.classList.toggle('active', x === b));
      });
    });

    const persist = async (payload) => {
      const nextLocal = payload.reset
        ? { ...DEFAULT_BRANDING }
        : { ...DEFAULT_BRANDING, title: payload.title, badge: payload.badge, enabled: payload.enabled };
      saveLocalBranding(nextLocal);
      applyBrandingToDOM(nextLocal);
      try {
        const resp = await fetch('/api/ui/branding', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const j = await resp.json();
        if (resp.ok && j && j.ok && j.data) {
          saveLocalBranding(j.data);
          applyBrandingToDOM(j.data);
        }
      } catch { /* keep local */ }
      closeOverlay();
    };

    wrap.querySelector('#pb-reset').addEventListener('click', () => persist({ reset: true }));
    wrap.querySelector('#pb-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const title = titleInput.value.trim();
      if (!title) return;
      persist({ title, badge: badgeInput.value.trim(), enabled: enabledInput.checked });
    });
    titleInput.focus();
    titleInput.select();
  }

  function mountTopbarEnhancements() {
    // 1. 若旧运行管理页缺少 #lang-select，自动补充三语下拉
    const topActions = document.querySelector('.top-actions, .se-top-actions');
    if (topActions && !document.getElementById('pas-cmd-trigger')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'pas-cmd-trigger';
      btn.className = 'pas-kbd-btn';
      btn.title = '全站快速搜索 / 设备档案 / 切换风格 (Ctrl+K)';
      btn.setAttribute('aria-label', '搜索 Ctrl+K');
      btn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>';
      btn.addEventListener('click', openCommandPalette);
      topActions.insertBefore(btn, topActions.firstChild);
    }
    if (document.querySelector('.top-actions') && !document.getElementById('lang-select')) {
      const sel = document.createElement('select');
      sel.id = 'lang-select';
      sel.className = 'se-select compact';
      sel.setAttribute('aria-label', 'Language');
      sel.innerHTML = '<option value="zh-CN">中文</option><option value="en-US">EN</option><option value="ru-RU">RU</option>';
      sel.value = getLang();
      sel.addEventListener('change', () => {
        const next = sel.value;
        try {
          localStorage.setItem('pas_se_lang', next);
          localStorage.setItem('se_lang', next);
        } catch { /* ignore */ }
        applyLegacyI18n(next);
        if (window.PAS_POPULATE_THEME_SELECT) {
          document.querySelectorAll('#theme-select').forEach((ts) => window.PAS_POPULATE_THEME_SELECT(ts, next));
        }
      });
      const themeSel = document.getElementById('theme-select');
      if (themeSel && themeSel.parentElement) {
        themeSel.insertAdjacentElement('afterend', sel);
      } else if (topActions) {
        topActions.appendChild(sel);
      }
    }
    mountPrefsPopover();
    initSidebarController();
    renderSidebarTree();
    initWallMode();
    mountWeatherBadge();
    enhanceVisualIcons();
    mountCenterCrest();
    applyLegacyI18n(getLang());
    mountAiAssistantAssets();
  }

  function mountAiAssistantAssets() {
    if (!document.getElementById('pas-ai-css')) {
      const link = document.createElement('link');
      link.id = 'pas-ai-css';
      link.rel = 'stylesheet';
      link.href = '/assets/ai-assistant.css?v=20261204b';
      document.head.appendChild(link);
    }
    if (!document.getElementById('pas-ai-js') && !window.PAS_AI_ASSISTANT) {
      const s = document.createElement('script');
      s.id = 'pas-ai-js';
      s.src = '/assets/ai-assistant.js?v=20261204b';
      s.defer = true;
      document.head.appendChild(s);
    }
  }

  // 全局委托：点击任何 data-pas-device 元素直接打开 360° 设备抽屉；点击外部时关闭侧栏浮出菜单
  document.addEventListener('click', (e) => {
    if (_flyoutEl && !_flyoutEl.hidden) {
      const inFlyout = e.target.closest?.('.pas-sb-flyout');
      const inSidebar = e.target.closest?.('.sidebar');
      if (!inFlyout && !inSidebar) closeFlyout();
    }
    const el = e.target.closest?.('[data-pas-device]');
    if (!el) return;
    e.preventDefault();
    openDeviceDrawer(el.dataset.pasDevice);
  });

  // 全局快捷键：Ctrl+K / Cmd+K 打开命令面板，Esc 关闭，R 刷新，F 切换大屏投放
  document.addEventListener('keydown', (e) => {
    const tag = (e.target?.tagName || '').toLowerCase();
    const editing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      closePrefsPopover();
      closeFlyout();
      openCommandPalette();
      return;
    }
    if (e.key === 'Escape') {
      if (_flyoutEl && !_flyoutEl.hidden) {
        e.preventDefault();
        closeFlyout();
        return;
      }
      if (_prefsPopoverEl && !_prefsPopoverEl.hidden) {
        e.preventDefault();
        closePrefsPopover();
        return;
      }
      if (_activeOverlay) {
        e.preventDefault();
        closeOverlay();
        return;
      }
    }
    if (!editing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'r') {
      const refreshBtn = document.querySelector('#btn-refresh, [data-action="refresh"]');
      if (refreshBtn) {
        e.preventDefault();
        refreshBtn.click();
      }
      return;
    }
    if (!editing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'f') {
      const wallBtn = document.getElementById('btn-wall-mode');
      if (wallBtn) {
        e.preventDefault();
        wallBtn.click();
      }
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountTopbarEnhancements);
  } else {
    mountTopbarEnhancements();
  }

  /* ==================== 7.9 通用上中下主画面原语（微图标卡片 / 核心环形饼图 / 双轴曲线板） ==================== */
  const TMB_ICONS = {
    signal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h3l2-7 4 14 3-9 2 4h6"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
    miss: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
    filter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>',
    split: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 21V9a9 9 0 0 0 9 9"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
    target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
    bus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="8" x2="21" y2="8"/><line x1="3" y1="16" x2="21" y2="16"/><line x1="8" y1="4" x2="8" y2="20"/><line x1="16" y1="4" x2="16" y2="20"/></svg>',
    cpu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    percent: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg>',
    timer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M9 2h6"/></svg>',
    sigma: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 4H6l6 8-6 8h12"/></svg>',
    wave: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0"/></svg>',
    peak: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    server: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="7" rx="2"/><rect x="2" y="14" width="20" height="7" rx="2"/><line x1="6" y1="6.5" x2="6.01" y2="6.5"/><line x1="6" y1="17.5" x2="6.01" y2="17.5"/></svg>',
    avg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="12" x2="20" y2="12"/><polyline points="4 17 9 11 14 14 20 7"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>',
    wind: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.7 7.7A2.5 2.5 0 1 1 19 12H2"/><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/></svg>',
    temp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0Z"/></svg>',
    battery: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="18" height="10" rx="2"/><line x1="22" y1="11" x2="22" y2="13"/><line x1="6" y1="11" x2="6" y2="13"/><line x1="10" y1="11" x2="10" y2="13"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
    leaf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>',
  };

  /**
   * 渲染统一大字微图标阶段卡片 2×2 单元格
   */
  function renderStageKv(elOrId, rows) {
    const el = typeof elOrId === 'string' ? document.getElementById(elOrId) : elOrId;
    if (!el) return;
    el.innerHTML = (rows || []).map(([iconKey, label, val, cls = '', href = '']) => {
      const icoCls = cls || 'muted';
      const valHtml = href
        ? `<a class="tabular ${cls}" href="${esc(href)}" title="${esc(val)}" style="color:inherit;text-decoration:none">${esc(val)}</a>`
        : esc(val);
      return `
        <div class="se-stage-cell">
          <span class="se-cell-ico ${icoCls}" aria-hidden="true">${TMB_ICONS[iconKey] || TMB_ICONS.signal}</span>
          <div class="se-cell-txt">
            <span title="${esc(label)}">${esc(label)}</span>
            <strong class="tabular ${cls}" title="${esc(val)}">${valHtml}</strong>
          </div>
        </div>`;
    }).join('');
  }

  /**
   * 渲染与 SE 主画面像素级统一的核心环形饼图（用于中层左/右关键指标）
   */
  function renderCoreRingPie(hostEl, legendEl, { slices = [], centerVal = '—', centerSub = '', tone = 'accent' }) {
    if (!hostEl) return;
    const total = slices.reduce((acc, s) => acc + Math.max(0, Number(s.value || 0)), 0);
    const size = Math.max(142, Math.min(188, Math.min(hostEl.clientWidth || 174, hostEl.clientHeight || 174)));
    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.39;
    const strokeW = Math.max(15, Math.round(size * 0.115));
    const circ = 2 * Math.PI * r;
    const toneColor = tone === 'bad' ? 'var(--sem-danger)' : (tone === 'warn' ? 'var(--sem-warn)' : (tone === 'ok' ? 'var(--sem-ok)' : 'var(--accent)'));

    let offset = 0;
    const segs = total > 0
      ? slices.filter((s) => Number(s.value || 0) > 0).map((s) => {
        const val = Number(s.value || 0);
        const pct = val / total;
        const len = Math.max(2, pct * circ);
        const dash = `${len.toFixed(2)} ${(circ - len).toFixed(2)}`;
        const curOff = -offset;
        offset += len;
        return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${strokeW}"
          stroke-dasharray="${dash}" stroke-dashoffset="${curOff.toFixed(2)}" transform="rotate(-90 ${cx} ${cy})">
          <title>${esc(s.label)}: ${val} (${(pct * 100).toFixed(1)}%)</title></circle>`;
      }).join('')
      : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--border-color)" stroke-width="${strokeW}" opacity="0.5"/>`;

    hostEl.innerHTML = `
      <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${esc(centerSub)}">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--bg-subtle)" stroke-width="${strokeW}"/>
        ${segs}
        <circle cx="${cx}" cy="${cy}" r="${(r - strokeW * 0.68).toFixed(1)}" fill="none" stroke="var(--border-color)" stroke-width="1" stroke-dasharray="2 3" opacity="0.6"/>
        <text x="${cx}" y="${(cy - 4).toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="${toneColor}" font-size="${Math.round(size * 0.165)}" font-weight="800" class="tabular">${esc(centerVal)}</text>
        <text x="${cx}" y="${(cy + size * 0.135).toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="var(--text-secondary)" font-size="${Math.round(size * 0.08)}" font-weight="600" class="tabular">${esc(centerSub)}</text>
      </svg>`;

    if (legendEl) {
      legendEl.innerHTML = slices.map((s) => {
        const val = Number(s.value || 0);
        const pct = total > 0 ? ((val / total) * 100).toFixed(0) : '0';
        return `<span><i style="background:${s.color}"></i>${esc(s.label)} <b class="tabular">${val}</b> (${pct}%)</span>`;
      }).join('');
    }
  }

  /**
   * 渲染饼图底部 3 项带微图标的紧凑统计条
   */
  function renderPieStats(elOrId, items) {
    const el = typeof elOrId === 'string' ? document.getElementById(elOrId) : elOrId;
    if (!el) return;
    el.innerHTML = (items || []).map(([iconKey, k, v, cls = '']) => `
      <div class="se-pie-stat">
        <span>${TMB_ICONS[iconKey] || ''}${esc(k)}</span>
        <strong class="tabular ${cls}" title="${esc(v)}">${esc(v)}</strong>
      </div>`).join('');
  }

  /**
   * 渲染通用左右双 Y 轴联动 SVG 曲线板（支持面积填充、参考虚线、双圆点十字准星与点击回调）
   */
  function renderDualAxisCurve(hostEl, legendEl, cfg) {
    if (!hostEl) return;
    const rows = cfg?.rows || [];
    if (!rows.length) {
      if (legendEl) legendEl.innerHTML = '';
      hostEl.innerHTML = '<div class="se-empty">—</div>';
      return;
    }
    const left = cfg.left || {};
    const right = cfg.right || {};
    const w = Math.max(400, hostEl.clientWidth || 620);
    const h = Math.max(190, hostEl.clientHeight || 255);
    const pad = { top: 16, right: 68, bottom: 28, left: 62 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    const lColor = left.color || 'var(--accent)';
    const rColor = right.color || 'var(--sem-warn)';
    const lUnit = left.unit || '';
    const rUnit = right.unit || '';
    const lDigits = left.digits ?? 1;
    const rDigits = right.digits ?? 1;

    const lRaw = rows.map((r, i) => {
      const v = typeof left.get === 'function' ? left.get(r, i) : r[left.key];
      return v != null && Number.isFinite(Number(v)) ? Number(v) : null;
    });
    const rRaw = rows.map((r, i) => {
      const v = typeof right.get === 'function' ? right.get(r, i) : r[right.key];
      return v != null && Number.isFinite(Number(v)) ? Number(v) : null;
    });

    const calcBounds = (vals, cfgAxis, digits) => {
      const nums = vals.filter((v) => v != null);
      let mn = cfgAxis.min != null ? Number(cfgAxis.min) : (nums.length ? Math.min(...nums) : 0);
      let mx = cfgAxis.max != null ? Number(cfgAxis.max) : (nums.length ? Math.max(...nums) : 10);
      if (mx <= mn) {
        if (mn === 0) { mx = cfgAxis.defaultMax ?? 4; }
        else { mn = Math.max(cfgAxis.floorZero ? 0 : -Infinity, mn - 2); mx = mx + 2; }
      } else {
        const sp = mx - mn;
        if (cfgAxis.min == null) mn = Math.max(cfgAxis.floorZero ? 0 : -Infinity, mn - sp * 0.14);
        if (cfgAxis.max == null) mx = mx + sp * 0.14;
      }
      // 整数刻度轴保证至少 4 个整数步进，避免四舍五入后出现重复刻度标签
      if (digits === 0 && (mx - mn) < 4) {
        const mid = Math.round((mn + mx) / 2);
        mn = Math.max(cfgAxis.floorZero ? 0 : -Infinity, mid - 2);
        mx = mn + 4;
      }
      return [mn, mx];
    };

    const [lMin, lMax] = calcBounds(lRaw, left, lDigits);
    const [rMin, rMax] = calcBounds(rRaw, right, rDigits);
    const yL = (v) => pad.top + plotH - ((v - lMin) / (lMax - lMin || 1)) * plotH;
    const yR = (v) => pad.top + plotH - ((v - rMin) / (rMax - rMin || 1)) * plotH;
    const xOf = (i) => (rows.length <= 1 ? pad.left + plotW / 2 : pad.left + (i / (rows.length - 1)) * plotW);

    const lTicks = [0, 0.25, 0.5, 0.75, 1].map((k) => lMin + (lMax - lMin) * k);
    const rTicks = [0, 0.25, 0.5, 0.75, 1].map((k) => rMin + (rMax - rMin) * k);
    const maxXTicks = Math.max(2, Math.min(rows.length, Math.floor(plotW / 72)));
    const xIdxs = new Set([0, rows.length - 1]);
    for (let i = 1; i < maxXTicks - 1; i++) xIdxs.add(Math.round((i / (maxXTicks - 1)) * (rows.length - 1)));
    const xSorted = [...xIdxs].sort((a, b) => a - b);
    const xLabelOf = cfg.xLabel || ((r) => String(r.time_hm || r.time_label || (r.calc_time ? String(r.calc_time).slice(11, 16) : `#${r.run_id || ''}`)));

    const lPts = lRaw.map((v, i) => (v != null ? { i, x: xOf(i), y: yL(v), v } : null)).filter(Boolean);
    const rPts = rRaw.map((v, i) => (v != null ? { i, x: xOf(i), y: yR(v), v } : null)).filter(Boolean);
    const lPoly = lPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const rPoly = rPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const lArea = lPts.length > 1
      ? `${lPts[0].x.toFixed(1)},${(pad.top + plotH).toFixed(1)} ${lPoly} ${lPts[lPts.length - 1].x.toFixed(1)},${(pad.top + plotH).toFixed(1)}`
      : '';

    const gradId = `pasDualGrad_${Math.random().toString(36).slice(2, 8)}`;
    if (legendEl) {
      legendEl.innerHTML = `
        <span><i style="background:${lColor}"></i>${esc(left.label || '')}</span>
        <span><i style="background:${rColor}"></i>${esc(right.label || '')}</span>`;
    }

    hostEl.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="none">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${lColor}" stop-opacity="0.24"/>
            <stop offset="100%" stop-color="${lColor}" stop-opacity="0.01"/>
          </linearGradient>
        </defs>
        <rect x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" rx="4" fill="var(--bg-subtle)" opacity="0.34"/>
        ${lTicks.map((v) => {
          const y = yL(v);
          return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${w - pad.right}" y2="${y.toFixed(1)}" stroke="var(--grid-line)" stroke-dasharray="2 3"/>
                  <text x="${pad.left - 7}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${lColor}" font-size="11.5" font-weight="600" class="tabular">${v.toFixed(lDigits)}${esc(lUnit)}</text>`;
        }).join('')}
        ${rTicks.map((v) => {
          const y = yR(v);
          return `<text x="${w - pad.right + 7}" y="${(y + 4).toFixed(1)}" text-anchor="start" fill="${rColor}" font-size="11.5" font-weight="600" class="tabular">${v.toFixed(rDigits)}${esc(rUnit)}</text>`;
        }).join('')}
        ${xSorted.map((idx, ti) => {
          const x = xOf(idx);
          const anchor = ti === 0 ? 'start' : (ti === xSorted.length - 1 ? 'end' : 'middle');
          return `<line x1="${x.toFixed(1)}" y1="${pad.top}" x2="${x.toFixed(1)}" y2="${pad.top + plotH}" stroke="var(--grid-line)" stroke-dasharray="2 3" opacity="0.6"/>
                  <text x="${x.toFixed(1)}" y="${h - 7}" text-anchor="${anchor}" fill="var(--text-secondary)" font-size="11.5" class="tabular">${esc(xLabelOf(rows[idx], idx))}</text>`;
        }).join('')}
        ${lArea ? `<polygon points="${lArea}" fill="url(#${gradId})"/>` : ''}
        ${lPts.length > 1 ? `<polyline fill="none" stroke="${lColor}" stroke-width="2.3" stroke-linejoin="round" points="${lPoly}"/>` : ''}
        ${lPts.length <= 48 ? lPts.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.7" fill="${lColor}"/>`).join('') : ''}
        ${rPts.length > 1 ? `<polyline fill="none" stroke="${rColor}" stroke-width="2.1" stroke-dasharray="5 3" stroke-linejoin="round" points="${rPoly}"/>` : ''}
        ${rPts.length <= 48 ? rPts.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.4" fill="${rColor}"/>`).join('') : ''}
        <line class="pas-dual-cross" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + plotH}" stroke="${lColor}" stroke-width="1" stroke-dasharray="3 3" visibility="hidden"/>
        <circle class="pas-dual-dot-l" cx="0" cy="0" r="4.8" fill="${lColor}" stroke="var(--bg-surface)" stroke-width="1.6" visibility="hidden"/>
        <circle class="pas-dual-dot-r" cx="0" cy="0" r="4.8" fill="${rColor}" stroke="var(--bg-surface)" stroke-width="1.6" visibility="hidden"/>
        <rect class="pas-dual-overlay" x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair"/>
      </svg>
      <div class="se-chart-tip" hidden></div>`;

    const overlay = hostEl.querySelector('.pas-dual-overlay');
    const cross = hostEl.querySelector('.pas-dual-cross');
    const dotL = hostEl.querySelector('.pas-dual-dot-l');
    const dotR = hostEl.querySelector('.pas-dual-dot-r');
    const tip = hostEl.querySelector('.se-chart-tip');
    let activeIdx = -1;

    overlay?.addEventListener('mousemove', (e) => {
      const rect = overlay.getBoundingClientRect();
      const rel = Math.max(0, Math.min(1, (e.clientX - rect.left) / (rect.width || 1)));
      const idx = rows.length <= 1 ? 0 : Math.round(rel * (rows.length - 1));
      activeIdx = idx;
      const sx = xOf(idx);
      cross.setAttribute('x1', sx.toFixed(1));
      cross.setAttribute('x2', sx.toFixed(1));
      cross.setAttribute('visibility', 'visible');
      if (lRaw[idx] != null) {
        dotL.setAttribute('cx', sx.toFixed(1));
        dotL.setAttribute('cy', yL(lRaw[idx]).toFixed(1));
        dotL.setAttribute('visibility', 'visible');
      } else {
        dotL.setAttribute('visibility', 'hidden');
      }
      if (rRaw[idx] != null) {
        dotR.setAttribute('cx', sx.toFixed(1));
        dotR.setAttribute('cy', yR(rRaw[idx]).toFixed(1));
        dotR.setAttribute('visibility', 'visible');
      } else {
        dotR.setAttribute('visibility', 'hidden');
      }
      const hostRect = hostEl.getBoundingClientRect();
      const row = rows[idx];
      const hd = cfg.tipTitle ? cfg.tipTitle(row, idx) : `${xLabelOf(row, idx)}${row.run_id ? ` · #${row.run_id}` : ''}`;
      tip.innerHTML = `
        <div class="tip-hd tabular">${esc(hd)}</div>
        <div class="tip-row"><span class="tip-label">${esc(left.shortLabel || left.label || '')}</span><strong class="tip-val tabular">${lRaw[idx] != null ? `${lRaw[idx].toFixed(lDigits)}${esc(lUnit)}` : '—'}</strong></div>
        <div class="tip-row"><span class="tip-label">${esc(right.shortLabel || right.label || '')}</span><strong class="tip-val tabular">${rRaw[idx] != null ? `${rRaw[idx].toFixed(rDigits)}${esc(rUnit)}` : '—'}</strong></div>`;
      positionLocalTip(tip, hostRect.width, hostRect.height, e.clientX - hostRect.left, e.clientY - hostRect.top);
    });

    overlay?.addEventListener('mouseleave', () => {
      cross.setAttribute('visibility', 'hidden');
      dotL.setAttribute('visibility', 'hidden');
      dotR.setAttribute('visibility', 'hidden');
      tip.hidden = true;
      activeIdx = -1;
    });

    overlay?.addEventListener('click', () => {
      if (activeIdx >= 0 && typeof cfg.onPointClick === 'function') {
        cfg.onPointClick(rows[activeIdx], activeIdx);
      }
    });
  }

  function createPoller(fn, intervalMs = 10000) {
    let inFlight = false;
    let timer = null;
    const run = async () => {
      if (inFlight || document.hidden) return;
      inFlight = true;
      try {
        await fn();
      } catch {
        /* 后台轮询静默忽略瞬时网络错误 */
      } finally {
        inFlight = false;
      }
    };
    timer = setInterval(run, Math.max(1000, Number(intervalMs) || 10000));
    const onVis = () => { if (!document.hidden) run(); };
    document.addEventListener('visibilitychange', onVis);
    return {
      trigger: run,
      stop: () => {
        if (timer) { clearInterval(timer); timer = null; }
        document.removeEventListener('visibilitychange', onVis);
      },
    };
  }

  let _actionNoticeTimer = null;
  function showActionNotice(text, href = '', linkLabel = '立即查看 →', isErr = false) {
    const el = document.getElementById('notice');
    if (!el) return;
    el.className = isErr ? 'notice error' : 'notice ok';
    el.innerHTML = href
      ? `<span>${esc(text)}</span> <a class="se-btn mini primary" style="margin-left:8px" href="${esc(href)}">${esc(linkLabel)}</a>`
      : esc(text);
    el.hidden = false;
    clearTimeout(_actionNoticeTimer);
    _actionNoticeTimer = setTimeout(() => { el.hidden = true; }, href ? 6500 : 3800);
  }

  window.PAS_KIT = {
    tmbIcons: TMB_ICONS,
    renderStageKv,
    renderCoreRingPie,
    renderPieStats,
    renderDualAxisCurve,
    createPoller,
    showActionNotice,
    openCommandPalette,
    openDeviceDrawer,
    openDiffModal,
    openWeatherModal,
    openBrandingModal,
    getWeather: () => fetchWeatherState(false),
    refreshWeather: () => fetchWeatherState(true),
    renderTrendChart,
    renderSankey,
    renderDonut,
    renderGauge,
    renderBarChart,
    renderDivergingBar,
    renderPipelineFlow,
    renderRadarChart,
    renderHistogram,
    renderHeatMatrix,
    setWallMode,
    setSidebarMode,
    setSidebarHidden,
    getSidebarMode,
    setSidebarRail,
    getSidebarRail,
    createPoller,
    applyLegacyI18n,
    exportReport: () => window.open('/api/report/snapshot', '_blank'),
  };
})();

/* === QINLING_UNIFIED_PREFS_START === */
/* 全平台统一「语言 + 界面风格」偏好切换控件（14 套标准主题 + 中/英/俄三语 + 跨 iframe 联动） */
(function (global) {
  "use strict";

  const THEMES = [
    // 浅色 6 套
    { id: "minimalist-light", group: "light", bg: "#F8FAFC", accent: "#2563EB", zh: "极简明亮", en: "Light", ru: "Светлая" },
    { id: "arctic-frost",     group: "light", bg: "#F0F9FF", accent: "#0284C7", zh: "极地冰霜", en: "Arctic", ru: "Арктика" },
    { id: "warm-paper",       group: "light", bg: "#FAF8F5", accent: "#B45309", zh: "暖纸阅读", en: "Warm", ru: "Тёплая" },
    { id: "slate-daylight",   group: "light", bg: "#F1F5F9", accent: "#4F46E5", zh: "岩灰日光", en: "Daylight", ru: "Дневная" },
    { id: "bento-grid",       group: "light", bg: "#F5F5F7", accent: "#0071E3", zh: "便当网格", en: "Bento", ru: "Бенто" },
    { id: "editorial",        group: "light", bg: "#FDFBF7", accent: "#1C1917", zh: "编辑杂志", en: "Editorial", ru: "Журнал" },
    // 暗色 8 套
    { id: "precision-dark",   group: "dark",  bg: "#0B0F19", accent: "#38BDF8", zh: "精密暗黑", en: "Dark", ru: "Тёмная" },
    { id: "ocean-slate",      group: "dark",  bg: "#0C1929", accent: "#22D3EE", zh: "深海蓝灰", en: "Ocean", ru: "Океан" },
    { id: "nord-dark",        group: "dark",  bg: "#242933", accent: "#88C0D0", zh: "北欧霜夜", en: "Nord", ru: "Норд" },
    { id: "industrial-amber", group: "dark",  bg: "#141210", accent: "#F59E0B", zh: "工业琥珀", en: "Amber", ru: "Янтарь" },
    { id: "glassmorphism",    group: "dark",  bg: "#0F172A", accent: "#60A5FA", zh: "极光毛玻璃", en: "Glass", ru: "Стекло" },
    { id: "sci-fi-cyan",      group: "dark",  bg: "#071022", accent: "#67E8F9", zh: "星际青岚", en: "Sci-Fi Cyan", ru: "Неон-циан" },
    { id: "sci-fi-purple",    group: "dark",  bg: "#090614", accent: "#C084FC", zh: "幻紫星云", en: "Sci-Fi Purple", ru: "Неон-пурпур" },
    { id: "sci-fi-matrix",    group: "dark",  bg: "#06120B", accent: "#34D399", zh: "矩阵翠绿", en: "Matrix", ru: "Матрица" },
  ];

  const THEME_MAP = Object.fromEntries(THEMES.map((t) => [t.id, t]));
  const THEME_ALIASES = {
    "ethereal-scifi": "sci-fi-cyan",
    "ethereal-aurora": "sci-fi-cyan",
    "celestial-aurora": "sci-fi-cyan",
    "celestial-mist": "arctic-frost",
    "sci-fi": "sci-fi-cyan",
    "neo-brutalism": "minimalist-light",
    "nordic-frost": "arctic-frost",
    "blueprint-light": "slate-daylight",
    "obsidian-amber": "industrial-amber",
    "nord-slate": "nord-dark",
    "sci-fi-crimson": "sci-fi-purple",
    "light": "minimalist-light",
    "dark": "precision-dark",
  };

  const LANGS = [
    { id: "zh-CN", label: "中文", code: "中" },
    { id: "en-US", label: "EN",   code: "EN" },
    { id: "ru-RU", label: "RU",   code: "RU" },
  ];

  const LABELS = {
    "zh-CN": { title: "语言与界面风格", light: "浅色", dark: "暗色" },
    "en-US": { title: "Language & Theme", light: "Light", dark: "Dark" },
    "ru-RU": { title: "Язык и тема", light: "Светлые", dark: "Тёмные" },
  };

  function normalizeTheme(id, fallback = "precision-dark") {
    const raw = String(id || "").trim();
    if (THEME_MAP[raw]) return raw;
    if (THEME_ALIASES[raw]) return THEME_ALIASES[raw];
    return THEME_MAP[fallback] ? fallback : "precision-dark";
  }

  function normalizeLang(lang, fallback = "zh-CN") {
    const raw = String(lang || "").trim();
    if (raw === "zh-CN" || raw === "en-US" || raw === "ru-RU") return raw;
    if (raw.toLowerCase().startsWith("en")) return "en-US";
    if (raw.toLowerCase().startsWith("ru")) return "ru-RU";
    if (raw.toLowerCase().startsWith("zh")) return "zh-CN";
    return fallback;
  }

  function ensureStyle() {
    if (document.getElementById("ql-prefs-style")) return;
    const style = document.createElement("style");
    style.id = "ql-prefs-style";
    style.textContent = `
.ql-prefs-mount{display:inline-flex;align-items:center;position:relative;flex-shrink:0}
.ql-prefs-btn{display:inline-flex !important;align-items:center !important;gap:5px !important;height:28px !important;min-height:28px !important;padding:0 8px !important;margin:0 !important;border-radius:6px !important;border:1px solid var(--border-color,rgba(148,163,184,0.26)) !important;background:var(--bg-subtle,rgba(148,163,184,0.12)) !important;color:var(--text-primary,inherit) !important;font:600 12px/1 var(--font-ui,var(--font-sans,"Inter","Microsoft YaHei",system-ui,sans-serif)) !important;cursor:pointer !important;white-space:nowrap !important;box-shadow:none !important;transition:border-color 140ms ease,background 140ms ease,color 140ms ease !important}
.ql-prefs-btn:hover,.ql-prefs-btn[aria-expanded="true"]{border-color:var(--accent,#38BDF8) !important;color:var(--accent,#38BDF8) !important;background:var(--bg-hover,rgba(56,189,248,0.12)) !important}
.ql-prefs-dot{width:8px;height:8px;border-radius:50%;flex-shrink:0;box-shadow:0 0 0 2px rgba(148,163,184,0.22)}
.ql-prefs-globe{width:14px;height:14px;flex-shrink:0;stroke:currentColor;fill:none;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;opacity:.88}
.ql-prefs-code{font-size:11.5px;font-weight:600;letter-spacing:.02em;min-width:14px;text-align:center}
.ql-prefs-caret{width:11px;height:11px;flex-shrink:0;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;opacity:.65;transition:transform 150ms ease}
.ql-prefs-btn[aria-expanded="true"] .ql-prefs-caret{transform:rotate(180deg);opacity:1}
.ql-prefs-pop{position:fixed;z-index:99999;width:276px;max-width:calc(100vw - 16px);padding:8px;border-radius:10px;border:1px solid var(--border-strong,var(--border-color,rgba(148,163,184,0.28)));background:var(--bg-surface-solid,var(--bg-surface,#111827));color:var(--text-primary,#F8FAFC);box-shadow:0 16px 40px rgba(2,6,23,0.42);backdrop-filter:blur(14px);font-family:var(--font-ui,var(--font-sans,"Inter","Microsoft YaHei",system-ui,sans-serif));box-sizing:border-box}
.ql-prefs-pop[hidden]{display:none !important}
.ql-prefs-lang{display:grid;grid-template-columns:repeat(3,1fr);gap:3px;padding:3px;border-radius:7px;background:var(--bg-subtle,rgba(148,163,184,0.12));margin-bottom:8px}
.ql-prefs-lang-btn{height:26px !important;min-height:26px !important;padding:0 4px !important;margin:0 !important;border:0 !important;border-radius:5px !important;background:transparent !important;color:var(--text-secondary,#94A3B8) !important;font:600 12px/1 inherit !important;cursor:pointer !important;box-shadow:none !important;transition:background 120ms ease,color 120ms ease !important}
.ql-prefs-lang-btn:hover{color:var(--text-primary,#F8FAFC) !important;background:rgba(148,163,184,0.14) !important}
.ql-prefs-lang-btn.is-active{background:var(--accent,#38BDF8) !important;color:var(--accent-contrast,#0B0F19) !important}
.ql-prefs-group-lbl{font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--text-tertiary,var(--text-secondary,#94A3B8));padding:4px 2px 4px;line-height:1.2}
.ql-prefs-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;margin-bottom:6px}
.ql-prefs-grid:last-of-type{margin-bottom:0}
.ql-prefs-item{display:flex !important;align-items:center !important;gap:6px !important;height:28px !important;min-height:28px !important;padding:0 7px !important;margin:0 !important;border-radius:6px !important;border:1px solid var(--border-color,rgba(148,163,184,0.2)) !important;background:var(--bg-subtle,rgba(148,163,184,0.08)) !important;color:var(--text-primary,#F8FAFC) !important;font:500 11.5px/1 inherit !important;text-align:left !important;cursor:pointer !important;overflow:hidden !important;box-shadow:none !important;transition:border-color 120ms ease,background 120ms ease !important}
.ql-prefs-item:hover{border-color:var(--accent,#38BDF8) !important}
.ql-prefs-item.is-active{border-color:var(--accent,#38BDF8) !important;background:var(--bg-selected,rgba(56,189,248,0.16)) !important;font-weight:600 !important}
.ql-prefs-sw{display:inline-flex;align-items:center;flex-shrink:0;gap:1px}
.ql-prefs-sw i{display:inline-block;width:9px;height:9px;border-radius:50%;border:1px solid rgba(148,163,184,0.35)}
.ql-prefs-sw i:last-child{margin-left:-3px}
.ql-prefs-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0}
.ql-prefs-foot{margin-top:7px;padding-top:7px;border-top:1px solid var(--border-color,rgba(148,163,184,0.2));display:flex;align-items:center;gap:6px;flex-wrap:wrap}
html[data-ql-embedded="1"] .ql-prefs-mount,
html[data-ql-embedded="1"] #portal-ai-btn,
html[data-ql-embedded="1"] #open-ai-assistant,
html[data-ql-embedded="1"] .pas-ai-trigger-btn,
html[data-ql-embedded="1"] .pas-ai-fab,
html[data-ql-embedded="1"] #topbarAiAssistantBtn,
html[data-ql-embedded="1"] #aiAssistantBtn,
html[data-ql-embedded="1"] #aiFabBtn,
html[data-ql-embedded="1"] #btn-ai-assist,
html[data-ql-embedded="1"] #ai-assistant-fab,
html[data-ql-embedded="1"] #aiFabWrap,
html[data-ql-embedded="1"] #topbar-ai-assistant,
html[data-ql-embedded="1"] .polar-ai-trigger,
html[data-ql-embedded="1"] .polar-ai-fab,
html[data-ql-embedded="1"] #polarAiFab{display:none !important}
`;
    document.head.appendChild(style);
  }

  function detectEmbedded() {
    let embedded = false;
    try { embedded = window.self !== window.top; } catch (_) { embedded = true; }
    if (embedded) document.documentElement.dataset.qlEmbedded = "1";
    else delete document.documentElement.dataset.qlEmbedded;
    return embedded;
  }

  function mount(opts) {
    ensureStyle();
    detectEmbedded();
    const mountEl = typeof opts.mountEl === "string" ? document.querySelector(opts.mountEl) : opts.mountEl;
    if (!mountEl) return null;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ql-prefs-btn";
    btn.setAttribute("aria-haspopup", "dialog");
    btn.setAttribute("aria-expanded", "false");
    btn.innerHTML =
      '<span class="ql-prefs-dot" aria-hidden="true"></span>' +
      '<svg class="ql-prefs-globe" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>' +
      '<span class="ql-prefs-code">中</span>' +
      '<svg class="ql-prefs-caret" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

    mountEl.innerHTML = "";
    mountEl.classList.add("ql-prefs-mount");
    mountEl.appendChild(btn);

    const pop = document.createElement("div");
    pop.className = "ql-prefs-pop";
    pop.setAttribute("role", "dialog");
    pop.hidden = true;
    document.body.appendChild(pop);

    const getCurLang = () => normalizeLang(opts.getLang ? opts.getLang() : document.documentElement.lang);
    const getCurTheme = () => normalizeTheme(opts.getTheme ? opts.getTheme() : document.documentElement.getAttribute("data-theme"));

    function themeLabel(t, lang) {
      if (lang === "en-US") return t.en;
      if (lang === "ru-RU") return t.ru;
      return t.zh;
    }

    function render() {
      const lang = getCurLang();
      const theme = getCurTheme();
      const tMeta = THEME_MAP[theme] || THEMES[0];
      const lbl = LABELS[lang] || LABELS["zh-CN"];
      const lObj = LANGS.find((x) => x.id === lang) || LANGS[0];

      btn.title = `${lbl.title} · ${themeLabel(tMeta, lang)} / ${lObj.label}`;
      btn.querySelector(".ql-prefs-dot").style.background = tMeta.accent;
      btn.querySelector(".ql-prefs-code").textContent = lObj.code;

      const lightHtml = THEMES.filter((t) => t.group === "light").map((t) =>
        `<button type="button" class="ql-prefs-item${t.id === theme ? " is-active" : ""}" data-ql-theme="${t.id}" title="${themeLabel(t, lang)}">` +
        `<span class="ql-prefs-sw"><i style="background:${t.bg}"></i><i style="background:${t.accent}"></i></span>` +
        `<span class="ql-prefs-name">${themeLabel(t, lang)}</span></button>`
      ).join("");
      const darkHtml = THEMES.filter((t) => t.group === "dark").map((t) =>
        `<button type="button" class="ql-prefs-item${t.id === theme ? " is-active" : ""}" data-ql-theme="${t.id}" title="${themeLabel(t, lang)}">` +
        `<span class="ql-prefs-sw"><i style="background:${t.bg}"></i><i style="background:${t.accent}"></i></span>` +
        `<span class="ql-prefs-name">${themeLabel(t, lang)}</span></button>`
      ).join("");

      const langHtml = LANGS.map((l) =>
        `<button type="button" class="ql-prefs-lang-btn${l.id === lang ? " is-active" : ""}" data-ql-lang="${l.id}">${l.label}</button>`
      ).join("");

      const foot = typeof opts.renderFooter === "function" ? opts.renderFooter(lang, theme) : "";
      pop.innerHTML =
        `<div class="ql-prefs-lang" role="group" aria-label="Language">${langHtml}</div>` +
        `<div class="ql-prefs-group-lbl">${lbl.light}</div><div class="ql-prefs-grid">${lightHtml}</div>` +
        `<div class="ql-prefs-group-lbl">${lbl.dark}</div><div class="ql-prefs-grid">${darkHtml}</div>` +
        (foot ? `<div class="ql-prefs-foot">${foot}</div>` : "");

      if (typeof opts.onFooterMounted === "function") opts.onFooterMounted(pop, close);
    }

    function position() {
      const r = btn.getBoundingClientRect();
      const popW = 276;
      let left = r.right - popW;
      if (left < 8) left = 8;
      if (left + popW > window.innerWidth - 8) left = Math.max(8, window.innerWidth - popW - 8);
      let top = r.bottom + 6;
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;
      const pr = pop.getBoundingClientRect();
      if (pr.bottom > window.innerHeight - 8) {
        top = Math.max(8, r.top - pr.height - 6);
        pop.style.top = `${Math.round(top)}px`;
      }
    }

    function open() {
      render();
      pop.hidden = false;
      btn.setAttribute("aria-expanded", "true");
      position();
    }

    function close() {
      if (pop.hidden) return;
      pop.hidden = true;
      btn.setAttribute("aria-expanded", "false");
    }

    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (pop.hidden) open();
      else close();
    });

    pop.addEventListener("click", (ev) => {
      const lBtn = ev.target?.closest?.("[data-ql-lang]");
      if (lBtn) {
        ev.stopPropagation();
        const nextLang = lBtn.getAttribute("data-ql-lang");
        if (opts.setLang) opts.setLang(nextLang, { source: "user" });
        render();
        return;
      }
      const tBtn = ev.target?.closest?.("[data-ql-theme]");
      if (tBtn) {
        ev.stopPropagation();
        const nextTheme = tBtn.getAttribute("data-ql-theme");
        if (opts.setTheme) opts.setTheme(nextTheme, { source: "user" });
        render();
      }
    });

    document.addEventListener("click", (ev) => {
      if (pop.hidden) return;
      if (!pop.contains(ev.target) && !btn.contains(ev.target)) close();
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") close();
    });
    window.addEventListener("resize", () => { if (!pop.hidden) position(); });

    if (opts.listenMessage !== false) {
      window.addEventListener("message", (ev) => {
        const data = ev?.data;
        if (!data || data.type !== "qinling:sync-prefs") return;
        if (data.theme && opts.setTheme) {
          const nt = normalizeTheme(data.theme, getCurTheme());
          if (nt !== getCurTheme()) opts.setTheme(nt, { source: "portal" });
        }
        if (data.lang && opts.setLang) {
          const nl = normalizeLang(data.lang, getCurLang());
          if (nl !== getCurLang()) opts.setLang(nl, { source: "portal" });
        }
        render();
      });
    }

    render();
    return { sync: render, open, close, btn, pop };
  }

  global.QinlingPrefs = { THEMES, THEME_MAP, THEME_ALIASES, LANGS, normalizeTheme, normalizeLang, mount };
})(window);

(function mountPasUnifiedPrefs() {
  function boot() {
    if (!window.QinlingPrefs) return;
    const themeSel = document.getElementById("theme-select");
    const langSel = document.getElementById("lang-select");
    const hostParent = themeSel?.parentElement || langSel?.parentElement || document.querySelector(".se-topbar-actions, .top-actions, .topbar-right, .se-topbar");
    if (!hostParent || document.querySelector(".ql-prefs-mount")) return;
    if (themeSel) themeSel.style.display = "none";
    if (langSel) langSel.style.display = "none";
    const host = document.createElement("div");
    host.className = "ql-prefs-mount";
    if (themeSel) hostParent.insertBefore(host, themeSel);
    else if (langSel) hostParent.insertBefore(host, langSel);
    else hostParent.appendChild(host);
    const getL = () => {
      try {
        return localStorage.getItem("pas_se_lang") || localStorage.getItem("se_lang") || document.documentElement.lang || "zh-CN";
      } catch (_) { return document.documentElement.lang || "zh-CN"; }
    };
    const setT = (next) => {
      const nt = window.QinlingPrefs.normalizeTheme(next, "sci-fi-cyan");
      if (typeof window.PAS_APPLY_THEME === "function") window.PAS_APPLY_THEME(nt);
      else {
        document.documentElement.setAttribute("data-theme", nt);
        try { localStorage.setItem("pas_se_theme", nt); localStorage.setItem("se_theme", nt); } catch (_) {}
      }
    };
    const setL = (next) => {
      const nl = window.QinlingPrefs.normalizeLang(next, "zh-CN");
      document.documentElement.lang = nl;
      try { localStorage.setItem("pas_se_lang", nl); localStorage.setItem("se_lang", nl); } catch (_) {}
      const sel = document.getElementById("lang-select");
      if (sel) {
        if (sel.value !== nl) sel.value = nl;
        sel.dispatchEvent(new Event("change", { bubbles: true }));
      }
      window.PAS_KIT?.applyLegacyI18n?.(nl);
    };
    const widget = window.QinlingPrefs.mount({
      mountEl: host,
      getTheme: () => document.documentElement.getAttribute("data-theme") || "sci-fi-cyan",
      setTheme: setT,
      getLang: getL,
      setLang: setL,
    });
    window.addEventListener("pas:theme-change", () => widget?.sync());
  }
  const run = () => { boot(); setTimeout(boot, 180); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run, { once: true });
  else run();
})();
/* === QINLING_UNIFIED_PREFS_END === */
