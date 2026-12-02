/* PAS 运行大屏主画面：上中下三层对称大字微图标综合态势屏（SE → LF → CA → EW 联动 + 16 主题 + 三语） */
(() => {
  'use strict';

  const THEMES = (window.PAS_THEMES && window.PAS_THEMES.length) ? window.PAS_THEMES : [
    'minimalist-light', 'arctic-frost', 'warm-paper', 'slate-daylight', 'bento-grid', 'editorial',
    'precision-dark', 'ocean-slate', 'nord-dark', 'industrial-amber', 'glassmorphism',
    'sci-fi-cyan', 'sci-fi-purple', 'sci-fi-matrix',
  ];

  const I18N = {
    'zh-CN': {
      'brand.subtitle': '在线分析平台', 'nav.screen': '运行大屏', 'nav.summary': '功能概要', 'nav.analysis': '分析功能', 'nav.ops': '运行管理',
      'nav.se': '状态估计 SE', 'nav.lf': '潮流分析 LF', 'nav.ca': '静态安全 CA', 'nav.ew': '态势预警 EW',
      'nav.runs': '运行历史', 'nav.settings': '系统设置',
      'service.checking': '服务检查中', 'service.daemon': '周期调度运行中', 'service.online': 'Web 在线 · 周期停止', 'service.offline': '服务暂不可用',
      'theme.light': '极简明亮', 'theme.dark': '精密暗黑', 'theme.bento': '便当盒网格', 'theme.glass': '毛玻璃拟态',
      'theme.editorial': '编辑杂志', 'theme.cyan': '科幻 · 电光青', 'theme.purple': '科幻 · 赛博紫', 'theme.matrix': '科幻 · 矩阵绿',
      'title.screen': '运行大屏',
      'action.run_chain': '串联执行', 'action.refresh': '刷新', 'action.exec': '执行',
      'action.enter': '进入 SE →', 'action.enter_lf': '进入 LF →', 'action.enter_ca': '进入 CA →', 'action.more': '全部 →',
      'ov.alerts': '跨模块重点告警', 'ov.recent_runs': '三模块联合运行动态',
      'col.module': '模块', 'col.severity': '等级', 'col.target': '对象', 'col.detail': '详情',
      'col.source': '来源', 'col.summary': '摘要', 'col.elapsed': '耗时',
      'sync.all': '全链路已同步', 'sync.partial': '待级联同步', 'sync.none': '未就绪',
      'msg.running_chain': '正在按顺序串联执行 SE → LF → CA…',
      'msg.chain_ok': 'SE → LF → CA 全链路串联执行完成',
      'msg.cascade_saved': '级联自动触发策略已更新',
    },
    'en-US': {
      'brand.subtitle': 'Online Analysis', 'nav.screen': 'Operations Wall', 'nav.summary': 'Feature Summary', 'nav.analysis': 'Analysis', 'nav.ops': 'Operations',
      'nav.se': 'State Estimation SE', 'nav.lf': 'Load Flow LF', 'nav.ca': 'Security CA', 'nav.ew': 'Early Warning EW',
      'nav.runs': 'Runs', 'nav.settings': 'Settings',
      'service.checking': 'Checking', 'service.daemon': 'Daemon Running', 'service.online': 'Web Online · Idle', 'service.offline': 'Offline',
      'theme.light': 'Minimal Light', 'theme.dark': 'Precision Dark', 'theme.bento': 'Bento Grid', 'theme.glass': 'Glassmorphism',
      'theme.editorial': 'Editorial', 'theme.cyan': 'Sci-Fi Cyan', 'theme.purple': 'Sci-Fi Purple', 'theme.matrix': 'Sci-Fi Matrix',
      'title.screen': 'Operations Wall',
      'action.run_chain': 'Run SE→LF→CA Chain', 'action.refresh': 'Refresh', 'action.exec': 'Run',
      'action.enter': 'Open SE →', 'action.enter_lf': 'Open LF →', 'action.enter_ca': 'Open CA →', 'action.more': 'All →',
      'ov.alerts': 'Cross-Module Alerts', 'ov.recent_runs': 'Unified Run Feed',
      'col.module': 'Mod', 'col.severity': 'Level', 'col.target': 'Target', 'col.detail': 'Detail',
      'col.source': 'Source', 'col.summary': 'Summary', 'col.elapsed': 'Time',
      'sync.all': 'Chain Synced', 'sync.partial': 'Out of Sync', 'sync.none': 'Not Ready',
      'msg.running_chain': 'Running SE → LF → CA sequentially…',
      'msg.chain_ok': 'SE → LF → CA chain completed',
      'msg.cascade_saved': 'Cascade policy saved',
    },
    'ru-RU': {
      'brand.subtitle': 'Онлайн-анализ', 'nav.screen': 'Главный экран', 'nav.summary': 'Обзор функций', 'nav.analysis': 'Анализ', 'nav.ops': 'Управление',
      'nav.se': 'Оценка сост. SE', 'nav.lf': 'Потоки LF', 'nav.ca': 'Надежность CA', 'nav.ew': 'Прогноз EW',
      'nav.runs': 'Запуски', 'nav.settings': 'Настройки',
      'service.checking': 'Проверка', 'service.daemon': 'Планировщик активен', 'service.online': 'Веб онлайн', 'service.offline': 'Нет связи',
      'theme.light': 'Светлая', 'theme.dark': 'Темная', 'theme.bento': 'Бенто', 'theme.glass': 'Стекло',
      'theme.editorial': 'Журнал', 'theme.cyan': 'Неон циан', 'theme.purple': 'Кибер фиол.', 'theme.matrix': 'Матрица',
      'title.screen': 'Главный экран',
      'action.run_chain': 'Запуск SE→LF→CA', 'action.refresh': 'Обновить', 'action.exec': 'Пуск',
      'action.enter': 'SE →', 'action.enter_lf': 'LF →', 'action.enter_ca': 'CA →', 'action.more': 'Все →',
      'ov.alerts': 'Сводка тревог', 'ov.recent_runs': 'Лента расчетов',
      'col.module': 'Мод', 'col.severity': 'Уровень', 'col.target': 'Объект', 'col.detail': 'Детали',
      'col.source': 'Источник', 'col.summary': 'Итог', 'col.elapsed': 'Время',
      'sync.all': 'Синхронизировано', 'sync.partial': 'Требует синхр.', 'sync.none': 'Нет данных',
      'msg.running_chain': 'Последовательный запуск SE → LF → CA…',
      'msg.chain_ok': 'Цепочка SE → LF → CA завершена',
      'msg.cascade_saved': 'Каскадный режим обновлен',
    },
  };

  const st = {
    lang: localStorage.getItem('pas_se_lang') || 'zh-CN',
    theme: localStorage.getItem('pas_se_theme') || 'minimalist-light',
    midView: 'sankey',
    lastData: null,
    lastEw: null,
  };

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const num = (v, d = 2) => (v == null || Number.isNaN(Number(v)) ? '—' : Number(v).toFixed(d));
  const t = (k) => (I18N[st.lang] || I18N['zh-CN'])[k] ?? I18N['zh-CN'][k] ?? k;

  async function api(url, body = null) {
    const opts = body != null ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {};
    const resp = await fetch(url, opts);
    const data = await resp.json();
    if (!resp.ok || data.ok === false) throw new Error(data.error || `HTTP ${resp.status}`);
    return data.data;
  }

  let timer = null;
  function notify(msg, isErr = false) {
    const el = $('#notice');
    if (!el) return;
    el.textContent = msg;
    el.className = `notice ${isErr ? 'error' : 'ok'}`;
    el.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { el.hidden = true; }, isErr ? 6000 : 3500);
  }

  function applyTheme(theme) {
    st.theme = THEMES.includes(theme) ? theme : 'minimalist-light';
    document.documentElement.dataset.theme = st.theme;
    localStorage.setItem('pas_se_theme', st.theme);
    if ($('#theme-select')) $('#theme-select').value = st.theme;
  }

  function applyLang(lang) {
    st.lang = I18N[lang] ? lang : 'zh-CN';
    document.documentElement.lang = st.lang;
    localStorage.setItem('pas_se_lang', st.lang);
    if ($('#lang-select')) $('#lang-select').value = st.lang;
    $$('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  }

  function sevCls(sev) {
    if (sev === 'critical' || sev === 'high' || sev === '严重' || sev === '高' || sev === '危急') return 'bad';
    if (sev === 'medium' || sev === '中' || sev === '警戒') return 'warn';
    if (sev === 'low' || sev === '低' || sev === '关注') return 'neutral';
    return 'ok';
  }

  /**
   * 渲染中层宽幅主视窗（交直流功率流向桑基图 / 端到端链路计算耗时）
   */
  function renderCenterVisual() {
    const d = st.lastData;
    if (!d || !window.PAS_KIT) return;
    const se = d.se?.latest;
    const lf = d.lf?.latest;
    const ca = d.ca?.latest;
    const pu = lf?.p_unit || 'kW';

    const sankeyWrap = $('#ov-sankey-wrap');
    const timingWrap = $('#ov-timing-wrap');
    const legendEl = $('#ov-center-legend');
    const metaEl = $('#ov-sankey-meta');
    const genEl = $('#ov-center-gen');
    const lossEl = $('#ov-center-loss');

    if (genEl) genEl.textContent = lf ? `${num(lf.total_gen_p, 1)} ${pu}` : '—';
    if (lossEl) {
      lossEl.textContent = lf ? `${num(lf.loss_rate, 2)}%` : '—';
      lossEl.className = `tabular ${!lf ? '' : (Number(lf.loss_rate) >= 5 ? 'warn' : 'ok')}`;
    }

    if (st.midView === 'sankey') {
      if (sankeyWrap) sankeyWrap.hidden = false;
      if (timingWrap) timingWrap.hidden = true;
      if (metaEl) {
        metaEl.textContent = lf ? `负荷 ${num(lf.total_load_p, 1)} · 网损 ${num(lf.total_loss_p, 2)} ${pu}` : '交直流功率流向';
      }
      const host = $('#ov-sankey');
      const h = Math.max(210, Math.min(280, (host?.clientHeight || 240) - 8));
      window.PAS_KIT.renderSankey(host, {
        leftNodes: [
          { label: '交流发电', value: Number(lf?.ac_gen_p || 0), color: '#38bdf8' },
          { label: '直流发电', value: Number(lf?.dc_gen_p || 0), color: '#22c55e' },
        ],
        midNode: { label: '交直流混合电网', color: 'var(--accent)' },
        rightNodes: [
          { label: '交流负荷', value: Number(lf?.ac_load_p || 0), color: '#6366f1' },
          { label: '直流负荷', value: Number(lf?.dc_load_p || 0), color: '#14b8a6' },
          { label: '交流网损', value: Number(lf?.ac_loss_p || 0), color: '#f59e0b' },
          { label: '直流网损', value: Number(lf?.dc_loss_p || 0), color: '#ef4444' },
        ],
        unit: pu,
        height: h,
      });
      if (legendEl) {
        legendEl.innerHTML = `
          <span><i style="background:#38bdf8"></i>交流发电 ${lf ? num(lf.ac_gen_p, 1) : '—'}</span>
          <span><i style="background:#22c55e"></i>直流发电 ${lf ? num(lf.dc_gen_p, 1) : '—'}</span>
          <span><i style="background:#6366f1"></i>交流负荷 ${lf ? num(lf.ac_load_p, 1) : '—'}</span>
          <span><i style="background:#14b8a6"></i>直流负荷 ${lf ? num(lf.dc_load_p, 1) : '—'}</span>`;
      }
    } else {
      if (sankeyWrap) sankeyWrap.hidden = true;
      if (timingWrap) timingWrap.hidden = false;
      const tm = d.diagnostics?.timing || {};
      const seT = Number(tm.se_seconds || se?.elapsed_seconds || 0);
      const lfT = Number(tm.lf_seconds || lf?.elapsed_seconds || 0);
      const caT = Number(tm.ca_seconds || ca?.elapsed_seconds || 0);
      const totT = Number(tm.total_seconds || (seT + lfT + caT));
      if (metaEl) metaEl.textContent = `SE → LF → CA 端到端计算耗时 · 合计 ${num(totT, 2)} s`;
      window.PAS_KIT.renderBarChart($('#ov-time-bars'), {
        items: [
          { label: '状态估计 SE', value: seT, color: '#38bdf8', sub: `SE #${se?.run_id ?? '—'}` },
          { label: '潮流分析 LF', value: lfT, color: '#22c55e', sub: `LF #${lf?.run_id ?? '—'}` },
          { label: '静态安全 CA', value: caT, color: '#f59e0b', sub: `CA #${ca?.run_id ?? '—'}` },
        ],
        unit: 's',
        digits: 2,
      });
      if (legendEl) {
        legendEl.innerHTML = `
          <span><i style="background:#38bdf8"></i>SE ${num(seT, 2)} s</span>
          <span><i style="background:#22c55e"></i>LF ${num(lfT, 2)} s</span>
          <span><i style="background:#f59e0b"></i>CA ${num(caT, 2)} s</span>`;
      }
    }
  }

  async function loadScreen() {
    const [d, ewRes] = await Promise.all([
      api('/api/pipeline/status'),
      api('/api/ew/home').catch(() => null),
    ]);
    st.lastData = d;
    st.lastEw = ewRes?.latest || null;

    const ws = d.workspace || {};
    const lk = d.linkage || {};
    const sched = d.scheduler || {};
    const kit = window.PAS_KIT;

    if ($('#service-dot')) $('#service-dot').className = `status-dot ${sched.daemon_running ? 'ok' : ''}`;
    if ($('#service-state')) $('#service-state').textContent = sched.daemon_running ? t('service.daemon') : t('service.online');
    if ($('#ov-scenario-meta')) $('#ov-scenario-meta').textContent = `${ws.runtime || 'realtime'} / ${ws.scenario || '—'}`;

    const syncPill = $('#ov-sync-pill');
    if (syncPill) {
      if (lk.all_synced) {
        syncPill.textContent = `${t('sync.all')} (SE #${lk.se_run_id} → LF #${lk.lf_run_id} → CA #${lk.ca_run_id})`;
        syncPill.className = 'se-pill ok tabular';
      } else if (lk.se_run_id || lk.lf_run_id || lk.ca_run_id) {
        syncPill.textContent = t('sync.partial');
        syncPill.className = 'se-pill warn';
      } else {
        syncPill.textContent = t('sync.none');
        syncPill.className = 'se-pill neutral';
      }
    }

    if ($('#chk-se-lf')) $('#chk-se-lf').checked = Boolean(d.cascade_policy?.se_to_lf);
    if ($('#chk-lf-ca')) $('#chk-lf-ca').checked = Boolean(d.cascade_policy?.lf_to_ca);
    if ($('#chk-lf-ew')) $('#chk-lf-ew').checked = Boolean(d.cascade_policy?.lf_to_ew ?? true);
    if ($('#arrow-se-lf')) $('#arrow-se-lf').title = lk.se_lf_synced ? 'SE → LF 已同步' : 'SE → LF 待同步';
    if ($('#arrow-lf-ca')) $('#arrow-lf-ca').title = lk.lf_ca_synced ? 'LF → CA 已同步' : 'LF → CA 待同步';

    /* ===== 上层卡 1：状态估计 SE ===== */
    const se = d.se?.latest;
    const seValid = Number(se?.valid_meas_count ?? se?.meas_count ?? 0);
    const seStates = Number(se?.state_count ?? 0);
    const seBad = Number(se?.bad_data_count ?? 0);
    const seCompRate = se?.completion_rate != null
      ? Number(se.completion_rate)
      : (seStates > 0 ? (seValid / seStates) * 100 : null);
    const seBadRate = se?.bad_data_rate != null
      ? Number(se.bad_data_rate)
      : (seValid > 0 ? (seBad / seValid) * 100 : null);
    const compCls = seCompRate == null ? '' : (seCompRate >= 100 ? 'ok' : (seCompRate >= 80 ? 'warn' : 'bad'));
    const badCls = seBadRate == null ? '' : (seBadRate <= 1 ? 'ok' : (seBadRate <= 5 ? 'warn' : 'bad'));

    if ($('#ov-se-pill')) {
      $('#ov-se-pill').textContent = se ? (se.converged ? `收敛 · #${se.run_id}` : `未收敛 · #${se.run_id}`) : '—';
      $('#ov-se-pill').className = `se-pill tabular ${se ? (se.converged ? 'ok' : 'bad') : 'neutral'}`;
    }
    kit?.renderStageKv('ov-se-kv', [
      ['percent', '量测补齐率', seCompRate != null ? `${num(seCompRate, 1)}%` : '—', compCls],
      ['alert', '坏数据率', seBadRate != null ? `${num(seBadRate, 2)}%` : '—', badCls],
      ['wave', '残差 / 迭代', se ? `${num(se.total_residual, 2)} / ${se.iterations ?? 0}` : '—', 'accent'],
      ['timer', '计算耗时', se ? `${num(se.elapsed_seconds, 2)} s` : '—', ''],
    ]);

    /* ===== 上层卡 2：潮流分析 LF ===== */
    const lf = d.lf?.latest;
    const lfViol = (lf?.v_violation_count || 0) + (lf?.overload_count || 0);
    const ldVal = lf?.max_loading_pct != null ? Number(lf.max_loading_pct) : null;
    const ldCls = ldVal == null ? '' : (ldVal >= 100 ? 'bad' : (ldVal >= 80 ? 'warn' : 'ok'));

    if ($('#ov-lf-pill')) {
      $('#ov-lf-pill').textContent = lf ? (lf.converged ? `收敛 · #${lf.run_id}` : `未收敛 · #${lf.run_id}`) : '—';
      $('#ov-lf-pill').className = `se-pill tabular ${lf ? (lf.converged ? 'ok' : 'bad') : 'neutral'}`;
    }
    kit?.renderStageKv('ov-lf-kv', [
      ['link', '基态溯源 SE', lf?.source_se_run_id ? `SE #${lf.source_se_run_id} ${lk.se_lf_synced ? '✓' : '⚠'}` : '模型默认', lk.se_lf_synced ? 'ok' : 'warn'],
      ['bolt', '发电 / 负荷', lf ? `${num(lf.total_gen_p, 1)} / ${num(lf.total_load_p, 1)}` : '—', 'accent'],
      ['percent', '全网网损率', lf ? `${num(lf.loss_rate, 2)}%` : '—', lf && Number(lf.loss_rate) >= 5 ? 'warn' : 'ok'],
      ['peak', '最大负载 / 越限', lf ? `${num(lf.max_loading_pct, 1)}% / ${lfViol}` : '—', ldCls],
    ]);

    /* ===== 上层卡 3：静态安全 CA ===== */
    const ca = d.ca?.latest;
    const caTone = ca ? sevCls(ca.risk_level) : '';
    const caScore = ca?.security_score != null ? Number(ca.security_score) : null;
    const caScoreCls = caScore == null ? '' : (caScore >= 85 ? 'ok' : (caScore >= 65 ? 'warn' : 'bad'));

    if ($('#ov-ca-pill')) {
      $('#ov-ca-pill').textContent = ca ? `${ca.risk_level} · ${num(ca.security_score, 1)}` : '—';
      $('#ov-ca-pill').className = `se-pill tabular ${ca ? sevCls(ca.risk_level) : 'neutral'}`;
    }
    kit?.renderStageKv('ov-ca-kv', [
      ['link', '基态溯源 LF', ca?.source_lf_run_id ? `LF #${ca.source_lf_run_id} ${lk.lf_ca_synced ? '✓' : '⚠'}` : '现场基态', lk.lf_ca_synced ? 'ok' : 'warn'],
      ['shield', '安全健康分', caScore != null ? `${num(caScore, 1)} 分` : '—', caScoreCls],
      ['alert', 'N-0 / N-1 风险', ca ? `${ca.n0_risk_count ?? 0} / ${ca.n1_risk_count ?? 0}` : '—', (ca?.n0_risk_count || 0) + (ca?.n1_risk_count || 0) > 0 ? 'warn' : 'ok'],
      ['target', '最严重故障', ca?.worst_contingency || '无高危故障', ca?.worst_contingency ? caTone : 'ok'],
    ]);

    /* ===== 上层卡 4：极地气象与态势预警 EW ===== */
    const w = d.weather || {};
    const c = w.coupling || {};
    const ew = (d.ew && d.ew.latest) || st.lastEw;
    const wCls = w.alert_level === 'extreme' ? 'bad' : (w.alert_level === 'warning' ? 'warn' : (w.alert_level === 'advisory' ? 'neutral' : 'ok'));
    const hasSurv = ew?.green_survival_hours != null && Number.isFinite(Number(ew.green_survival_hours));
    const hasChp = ew?.chp_survival_hours != null && Number.isFinite(Number(ew.chp_survival_hours));
    const survTxt = hasSurv
      ? (hasChp
        ? `${num(ew.green_survival_hours, 1)} / ${num(ew.chp_survival_hours, 1)} h`
        : (Number(ew.green_survival_capped) === 1 ? `≥${num(ew.green_survival_hours, 1)} h` : `${num(ew.green_survival_hours, 2)} h`))
      : `${num(c.storage_avail_pct, 0)}% 电池`;
    const survCls = hasSurv
      ? ((hasChp && Number(ew.chp_survival_hours) >= 24) || Number(ew.green_survival_capped) === 1 || Number(ew.green_survival_hours) >= 24 ? 'ok' : (Number(ew.green_survival_hours) >= 12 ? 'accent' : 'warn'))
      : 'accent';

    // 更新顶栏调度审批角标与典型日计数
    const dispBtn = $('#btn-ov-dispatch');
    if (dispBtn && d.dispatch) {
      const pend = Number(d.dispatch.pending_approval || 0);
      dispBtn.textContent = pend > 0 ? `调度审批 (${pend})` : '调度审批';
      dispBtn.className = `se-btn ${pend > 0 ? 'primary' : 'ghost'}`;
    }
    const tplBtn = $('#btn-ov-templates');
    if (tplBtn && d.templates_count != null) {
      tplBtn.textContent = d.templates_count > 0 ? `典型日 (${d.templates_count})` : '典型日';
    }

    if ($('#ov-wx-pill')) {
      const isTplMode = ew?.forecast_source === 'typical_day_template';
      $('#ov-wx-pill').textContent = isTplMode
        ? `离线演练 · ${ew.scenario_label || '典型日'}`
        : (w.polar_regime_label ? `${w.polar_regime_label} · ${w.alert_label || '适宜'}` : '南极工况');
      $('#ov-wx-pill').className = `se-pill ${isTplMode ? 'accent' : wCls}`;
    }
    kit?.renderStageKv('ov-wx-kv', [
      ['sun', '辐照 / 风速', w.irradiance_wm2 != null ? `${num(w.irradiance_wm2, 0)} / ${num(w.wind_speed_ms, 1)}m/s` : '—', 'accent'],
      ['temp', '气温 / 吹雪', w.ambient_temp_c != null ? `${num(w.ambient_temp_c, 1)}℃ · ${w.snow_icing_label || '晴'}` : '—', wCls === 'bad' ? 'bad' : (wCls === 'warn' ? 'warn' : '')],
      ['wind', '风 / 光可发', c.wind_avail_kw != null ? `${num(c.wind_avail_kw, 0)} / ${num(c.pv_avail_kw, 0)} kW` : '—', 'ok'],
      ['leaf', hasChp ? '电储 / CHP维生' : (hasSurv ? '绿电维生时长' : '电池可用率'), survTxt, survCls],
    ]);

    /* ===== 中层左饼图：SE 量测补齐率 ===== */
    if (kit) {
      const covered = Math.min(seValid, seStates);
      const redundant = Math.max(0, seValid - seStates);
      const missing = Math.max(0, seStates - seValid);
      const seBadge = $('#ov-pie-se-badge');
      if (seBadge) {
        seBadge.textContent = seCompRate != null ? (seCompRate >= 100 ? '全网可观测' : '补齐不足') : '—';
        seBadge.className = `se-pill ${compCls || 'neutral'}`;
      }
      const seSlices = [
        { label: '状态覆盖', value: covered, color: '#38bdf8' },
        { label: '冗余量测', value: redundant, color: '#22c55e' },
      ];
      if (missing > 0) seSlices.push({ label: '缺口状态', value: missing, color: '#f59e0b' });
      kit.renderCoreRingPie($('#ov-pie-se'), $('#ov-pie-se-legend'), {
        slices: seSlices,
        centerVal: seCompRate != null ? `${num(seCompRate, 1)}%` : '—',
        centerSub: seStates > 0 ? `${seValid} / ${seStates}` : '有效 / 状态',
        tone: compCls || 'accent',
      });
      kit.renderPieStats('ov-pie-se-stats', [
        ['layers', '有效量测', se ? String(seValid) : '—', 'accent'],
        ['cpu', '全状态数', se ? String(seStates) : '—', ''],
        ['alert', '坏数据率', seBadRate != null ? `${num(seBadRate, 2)}%` : '—', badCls],
      ]);

      /* ===== 中层右饼图：CA 安全风险构成 ===== */
      const cCrit = Number(ca?.critical_count || 0);
      const cHigh = Number(ca?.high_count || 0);
      const cMed = Number(ca?.medium_count || 0);
      const cLow = Number(ca?.low_count || 0);
      const riskTotal = cCrit + cHigh + cMed + cLow;
      const caBadge = $('#ov-pie-ca-badge');
      if (caBadge) {
        caBadge.textContent = ca ? `${ca.risk_level || '安全'} · ${num(ca.security_score, 1)}分` : '—';
        caBadge.className = `se-pill tabular ${ca ? sevCls(ca.risk_level) : 'neutral'}`;
      }
      const caSlices = riskTotal > 0
        ? [
          { label: '严重', value: cCrit, color: '#ef4444' },
          { label: '高危', value: cHigh, color: '#f97316' },
          { label: '中等', value: cMed, color: '#f59e0b' },
          { label: '低危', value: cLow, color: '#22c55e' },
        ]
        : [{ label: '全网安全', value: Math.max(1, Number(ca?.n1_total_count || 1)), color: '#22c55e' }];
      kit.renderCoreRingPie($('#ov-pie-ca'), $('#ov-pie-ca-legend'), {
        slices: caSlices,
        centerVal: ca ? String(riskTotal) : '—',
        centerSub: ca ? `全网风险 · ${ca.n1_total_count ?? 0}故障` : '风险总计',
        tone: riskTotal === 0 ? 'ok' : (cCrit + cHigh > 0 ? 'bad' : 'warn'),
      });
      kit.renderPieStats('ov-pie-ca-stats', [
        ['shield', '安全评分', caScore != null ? num(caScore, 1) : '—', caScoreCls],
        ['alert', 'N-0 风险', ca ? String(ca.n0_risk_count ?? 0) : '—', (ca?.n0_risk_count || 0) > 0 ? 'bad' : 'ok'],
        ['target', 'N-1 风险', ca ? String(ca.n1_risk_count ?? 0) : '—', (ca?.n1_risk_count || 0) > 0 ? 'warn' : 'ok'],
      ]);

      /* ===== 中层中间宽幅主视窗 ===== */
      renderCenterVisual();
    }

    const ch = d.chain;
    const banner = $('#ov-chain-banner');
    if (banner) banner.hidden = true;
    if (ch?.last_chain?.steps?.length && $('#ov-scenario-meta')) {
      const stepsTxt = ch.last_chain.steps.map((s) => `${s.task.toUpperCase()}#${s.run_id ?? '—'}`).join('→');
      $('#ov-scenario-meta').title = `${ws.runtime || 'realtime'} / ${ws.scenario || '—'} · 最近串联：${stepsTxt}`;
    }

    /* ===== 下层左表：跨模块重点告警 ===== */
    const alerts = d.alerts || [];
    if ($('#ov-alert-count')) {
      $('#ov-alert-count').textContent = String(alerts.length);
      $('#ov-alert-count').className = `se-pill tabular ${alerts.length ? 'warn' : 'ok'}`;
    }
    if ($('#ov-alerts-tbody')) {
      $('#ov-alerts-tbody').innerHTML = alerts.length ? alerts.map((a) => {
        const rawTarget = String(a.target || '');
        const cleanDev = rawTarget.includes('→') ? rawTarget.split('→').pop().trim() : rawTarget.trim();
        return `<tr>
          <td><span class="se-tag">${esc(a.module)}</span></td>
          <td><span class="se-pill ${sevCls(a.severity)}">${esc(a.severity)}</span></td>
          <td><a class="pas-clickable" data-pas-device="${esc(cleanDev)}" title="打开 ${esc(cleanDev)} 360° 全景档案">${esc(rawTarget)}</a> <a class="se-link" href="${esc(a.href)}" title="前往所属模块" style="font-size:11px;opacity:.72">↗</a></td>
          <td>${esc(a.detail)}</td>
        </tr>`;
      }).join('') : `<tr><td colspan="4" class="se-empty">—</td></tr>`;
    }

    /* ===== 下层右表：三模块联合运行动态 ===== */
    const runs = d.recent_runs || [];
    if ($('#ov-runs-tbody')) {
      $('#ov-runs-tbody').innerHTML = runs.length ? runs.map((r) => `<tr>
        <td><span class="se-tag">${esc(r.module)}</span></td>
        <td class="tabular"><a class="se-link" href="${esc(r.href)}">#${r.run_id}</a></td>
        <td>${esc(r.source || '—')}</td>
        <td>${esc(r.summary || '—')}</td>
        <td class="tabular">${r.elapsed_seconds != null ? `${num(r.elapsed_seconds, 2)} s` : '—'}</td>
      </tr>`).join('') : `<tr><td colspan="5" class="se-empty">—</td></tr>`;
    }

    /* ===== 底部单行：实时链路诊断 + 计算耗时分解 ===== */
    const diagStrip = $('#ov-diag-strip');
    const diag = d.diagnostics;
    if (diagStrip && diag) {
      const stale = Boolean(diag.se_stale);
      const ageMin = diag.se_age_seconds != null ? Math.floor(diag.se_age_seconds / 60) : null;
      const seAtt = diag.se_latest_attempt || {};
      let leftHtml = '';
      if (stale) {
        const ageTxt = ageMin != null ? (ageMin >= 60 ? `${(ageMin / 60).toFixed(1)}h` : `${ageMin}m`) : '—';
        const links = seAtt.quality_issue
          ? ` <a class="se-link" href="/se-bad.html">坏数据</a> · <a class="se-link" href="/se-prefilter.html">预过滤</a> · <a class="se-link" href="/se-pseudo.html">伪量测</a>`
          : ` <a class="se-link" href="/se-logs.html">SE日志</a>`;
        leftHtml = `<div class="ov-diag-left"><span class="se-pill warn">基态滞后 ${esc(ageTxt)}</span><span class="se-footer-msg">SE #${esc(seAtt.id)} 失败，沿用有效断面 SE #${esc(se?.run_id ?? '—')}</span>${links}</div>`;
      } else {
        leftHtml = `<div class="ov-diag-left"><span class="se-pill ok">链路正常</span><span class="se-footer-msg">SE #${esc(se?.run_id ?? '—')} → LF #${esc(lf?.run_id ?? '—')} → CA #${esc(ca?.run_id ?? '—')} · 点击告警设备可穿透 360° 档案</span></div>`;
      }
      const tm = diag.timing || {};
      const tot = Math.max(0.001, Number(tm.total_seconds || 0));
      const pSe = Math.max(4, Math.round((Number(tm.se_seconds || 0) / tot) * 100));
      const pLf = Math.max(4, Math.round((Number(tm.lf_seconds || 0) / tot) * 100));
      const pCa = Math.max(4, 100 - pSe - pLf);
      const rightHtml = `<div class="pas-timing-bar tabular" title="SE + LF + CA 端到端计算耗时分解">
        <span>链路 ${num(tm.total_seconds, 2)}s</span>
        <span class="pas-timing-track"><span class="pas-timing-se" style="width:${pSe}%"></span><span class="pas-timing-lf" style="width:${pLf}%"></span><span class="pas-timing-ca" style="width:${pCa}%"></span></span>
        <span>SE ${num(tm.se_seconds, 2)}s · LF ${num(tm.lf_seconds, 2)}s · CA ${num(tm.ca_seconds, 2)}s</span>
      </div>`;
      diagStrip.className = `se-home-footer ov-diag-footer ${stale ? 'is-stale' : ''}`;
      diagStrip.innerHTML = `${leftHtml}${rightHtml}`;
    }
  }

  function bind() {
    $('#theme-select')?.addEventListener('change', (e) => applyTheme(e.target.value));
    $('#lang-select')?.addEventListener('change', (e) => { applyLang(e.target.value); loadScreen().catch(() => {}); });
    $('#btn-refresh')?.addEventListener('click', () => loadScreen().catch((e) => notify(e.message, true)));
    $('#btn-ov-diff')?.addEventListener('click', () => window.PAS_KIT?.openDiffModal('lf'));
    $('#btn-ov-report')?.addEventListener('click', () => window.PAS_KIT?.exportReport());
    $('#btn-ov-weather-edit')?.addEventListener('click', () => window.PAS_KIT?.openWeatherModal());

    $$('[data-ov-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        st.midView = btn.dataset.ovView || 'sankey';
        $$('[data-ov-view]').forEach((b) => b.classList.toggle('active', b === btn));
        renderCenterVisual();
      });
    });

    $('#chk-se-lf')?.addEventListener('change', async (e) => {
      try {
        await api('/api/pipeline/cascade', { se_to_lf: e.target.checked });
        notify(t('msg.cascade_saved'));
      } catch (err) { notify(err.message, true); e.target.checked = !e.target.checked; }
    });
    $('#chk-lf-ca')?.addEventListener('change', async (e) => {
      try {
        await api('/api/pipeline/cascade', { lf_to_ca: e.target.checked });
        notify(t('msg.cascade_saved'));
      } catch (err) { notify(err.message, true); e.target.checked = !e.target.checked; }
    });
    $('#chk-lf-ew')?.addEventListener('change', async (e) => {
      try {
        await api('/api/pipeline/cascade', { lf_to_ew: e.target.checked });
        notify(t('msg.cascade_saved'));
      } catch (err) { notify(err.message, true); e.target.checked = !e.target.checked; }
    });

    $('#btn-run-chain')?.addEventListener('click', async () => {
      const btn = $('#btn-run-chain');
      btn.disabled = true;
      notify(t('msg.running_chain'));
      try {
        const tasks = $('#chk-lf-ew')?.checked ? ['se', 'lf', 'ca', 'ew'] : ['se', 'lf', 'ca'];
        await api('/api/actions/run-chain', { tasks, async: false });
        notify(t('msg.chain_ok'));
        await loadScreen();
      } catch (err) {
        notify(err.message, true);
        await loadScreen().catch(() => {});
      } finally {
        btn.disabled = false;
      }
    });

    $$('[data-trigger]').forEach((b) => b.addEventListener('click', async () => {
      const task = b.dataset.trigger;
      b.disabled = true;
      try {
        await api('/api/actions/trigger', { task });
        notify(`${task.toUpperCase()} 执行完成`);
        await loadScreen();
      } catch (err) {
        notify(err.message, true);
      } finally {
        b.disabled = false;
      }
    }));

    let rTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(rTimer);
      rTimer = setTimeout(() => { if (st.lastData) renderCenterVisual(); }, 160);
    });
  }

  applyTheme(st.theme);
  applyLang(st.lang);
  bind();
  window.addEventListener('pas-weather-updated', () => loadScreen().catch(() => {}));
  loadScreen().catch((err) => notify(err.message, true));
  if (window.PAS_KIT?.createPoller) {
    window.PAS_KIT.createPoller(() => loadScreen().catch(() => {}), 15000, { useSSE: true });
  } else {
    if (window.PAS_KIT?.createPoller) {
      window.PAS_KIT.createPoller(() => loadScreen(), 10000);
    } else {
      setInterval(() => { if (!document.hidden) loadScreen().catch(() => {}); }, 10000);
    }
  }
})();
