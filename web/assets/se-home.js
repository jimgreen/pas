/* 状态估计主画面：上中下三层对称结构（上4卡计算前/中 · 中左饼图+双轴日级曲线+右饼图 · 下4卡计算后） */
(() => {
  'use strict';

  const I18N = {
    'zh-CN': {
      'title.home': '状态估计 SE',
      'btn.start_calc': '执行 SE',
      'btn.pause_calc': '停周期',
      'btn.resume_calc': '启周期',
      'btn.open_flow': '潮流图 →',
      'action.auto_on': '自刷:开',
      'action.auto_off': '自刷:关',
      'stage.pre': '计算前',
      'stage.mid': '计算中',
      'stage.post': '计算后',
      'card.pre_meas': '量测采集统计',
      'card.pre_clean': '清洗与伪量测',
      'card.mid_params': '求解参数配置',
      'card.mid_topo': '调度与拓扑基态',
      'card.post_solve': '收敛与求解性能',
      'card.post_res': '残差与告警统计',
      'card.post_type': '分类型量测质量',
      'sec.top_residuals': '最大残差 Top 测点',
      'core.comp_title': '量测补齐率',
      'core.comp_formula': '有效 / 全状态',
      'core.comp_short': '补齐率',
      'core.bad_title': '坏数据率',
      'core.bad_formula': '坏数据 / 有效',
      'core.bad_short': '坏数据率',
      'core.state_cnt': '全状态数',
      'core.valid_cnt': '有效量测',
      'core.bad_cnt': '坏数据数',
      'core.hist_avg': '历史均值',
      'core.hist_peak': '历史峰值',
      'core.zero_bad': '零坏数据',
      'core.unacked': '未确认 {n}',
      'pie.base_cov': '状态覆盖',
      'pie.redund': '冗余有效',
      'pie.prefilter': '预过滤',
      'pie.deficit': '状态缺口',
      'pie.good': '合格有效',
      'pie.bad': '坏数据',
      'chart.daily_title': '日级双轴曲线',
      'chart.range_fit': '自适应时段',
      'chart.range_24h': '24h 全天',
      'chart.click_log': '点击查看该次运行日志',
      'lg.comp_axis': '左轴 · 量测补齐率 (%)',
      'lg.bad_axis': '右轴 · 坏数据率 (%)',
      'lg.base100': '100% 基准',
      'kv.raw_total': '采集量测总数',
      'kv.valid_cnt': '有效量测数',
      'kv.state_rank': '全状态 / 秩',
      'kv.miss_cnt': '缺测 / 坏质量',
      'kv.pf_total': '预过滤拦截',
      'kv.pf_split': '规则 / 内核过滤',
      'kv.pseudo_eff': '伪量测生效',
      'kv.policy_cnt': '屏蔽策略',
      'kv.max_iter': '最大迭代',
      'kv.tol': '收敛容差',
      'kv.bad_thr': '坏数据门槛',
      'kv.flat_pw': '平启动 / 伪权重',
      'kv.cycle': '周期调度',
      'kv.scene': '运行场景',
      'kv.bus': '母线 (交/直)',
      'kv.scale': '支路/换流/设备',
      'kv.conv_state': '收敛状态',
      'kv.conv_rate': '当日收敛率',
      'kv.solve_time': '耗时 / 迭代',
      'kv.objective': '目标函数 J(x)',
      'kv.total_res': '总残差',
      'kv.max_res': '最大残差 ‖r‖∞',
      'kv.suspect_unack': '可疑遥信 / 未确',
      'kv.host': '运行主机',
      'foot.run_info': '运行信息',
      'link.more': '更多…',
      'link.curves': '历史曲线 →',
      'link.prefilter': '预过滤',
      'link.pseudo': '伪量测',
      'link.bad': '坏量测',
      'link.params': '参数…',
      'link.logs': '日志…',
      'yes': '是',
      'no': '否',
      'conv.ok': '全网收敛',
      'conv.fail': '未收敛',
      'obs.ok': '全网可观测',
      'obs.lack': '缺秩 {n}',
      'msg.daemon_on': '周期调度已启动',
      'msg.daemon_off': '周期调度已暂停',
      'cat.U': '电压 U',
      'cat.P': '有功 P',
      'cat.Q': '无功 Q',
      'cat.I': '电流 I',
      'cat.OTHER': '其他',
      'empty.res': '暂无高残差测点',
    },
    'en-US': {
      'title.home': 'State Estimation',
      'btn.start_calc': 'Run SE',
      'btn.pause_calc': 'Pause Cycle',
      'btn.resume_calc': 'Start Cycle',
      'btn.open_flow': 'Flow Map →',
      'action.auto_on': 'Auto: On',
      'action.auto_off': 'Auto: Off',
      'stage.pre': 'Pre',
      'stage.mid': 'Params',
      'stage.post': 'Post',
      'card.pre_meas': 'Telemetry Acquisition',
      'card.pre_clean': 'Cleaning & Pseudo',
      'card.mid_params': 'Solver Parameters',
      'card.mid_topo': 'Schedule & Topology',
      'card.post_solve': 'Convergence & Perf',
      'card.post_res': 'Residuals & Alarms',
      'card.post_type': 'Quality by Type',
      'sec.top_residuals': 'Top Residual Points',
      'core.comp_title': 'Completion Rate',
      'core.comp_formula': 'Valid / States',
      'core.comp_short': 'Completion',
      'core.bad_title': 'Bad Data Rate',
      'core.bad_formula': 'Bad / Valid',
      'core.bad_short': 'Bad Rate',
      'core.state_cnt': 'States',
      'core.valid_cnt': 'Valid',
      'core.bad_cnt': 'Bad',
      'core.hist_avg': 'Avg',
      'core.hist_peak': 'Peak',
      'core.zero_bad': 'Zero Bad',
      'core.unacked': 'Unacked {n}',
      'pie.base_cov': 'Base States',
      'pie.redund': 'Redundant',
      'pie.prefilter': 'Prefiltered',
      'pie.deficit': 'Deficit',
      'pie.good': 'Qualified',
      'pie.bad': 'Bad Data',
      'chart.daily_title': 'Daily Dual-Axis Curve',
      'chart.range_fit': 'Auto Window',
      'chart.range_24h': '24h Day',
      'chart.click_log': 'Click to view run log',
      'lg.comp_axis': 'Left · Completion (%)',
      'lg.bad_axis': 'Right · Bad Rate (%)',
      'lg.base100': '100% Baseline',
      'kv.raw_total': 'Raw Telemetry',
      'kv.valid_cnt': 'Valid Meas.',
      'kv.state_rank': 'States / Rank',
      'kv.miss_cnt': 'Missing / BadQ',
      'kv.pf_total': 'Prefiltered',
      'kv.pf_split': 'Rule / Kernel',
      'kv.pseudo_eff': 'Pseudo Active',
      'kv.policy_cnt': 'Suppress Rules',
      'kv.max_iter': 'Max Iter',
      'kv.tol': 'Tolerance',
      'kv.bad_thr': 'Bad Threshold',
      'kv.flat_pw': 'Flat / Pseudo Wt',
      'kv.cycle': 'Cycle',
      'kv.scene': 'Scenario',
      'kv.bus': 'Buses (AC/DC)',
      'kv.scale': 'Br / Conv / Dev',
      'kv.conv_state': 'Convergence',
      'kv.conv_rate': 'Daily Conv Rate',
      'kv.solve_time': 'Time / Iter',
      'kv.objective': 'Objective J(x)',
      'kv.total_res': 'Total Residual',
      'kv.max_res': 'Max Res ‖r‖∞',
      'kv.suspect_unack': 'Suspect / Unack',
      'kv.host': 'Host',
      'foot.run_info': 'Run Log',
      'link.more': 'More…',
      'link.curves': 'History →',
      'link.prefilter': 'Prefilter',
      'link.pseudo': 'Pseudo',
      'link.bad': 'Bad',
      'link.params': 'Params…',
      'link.logs': 'Logs…',
      'yes': 'On',
      'no': 'Off',
      'conv.ok': 'Converged',
      'conv.fail': 'Diverged',
      'obs.ok': 'Observable',
      'obs.lack': 'Deficit {n}',
      'msg.daemon_on': 'Periodic scheduler started',
      'msg.daemon_off': 'Periodic scheduler paused',
      'cat.U': 'Voltage U',
      'cat.P': 'Active P',
      'cat.Q': 'Reactive Q',
      'cat.I': 'Current I',
      'cat.OTHER': 'Other',
      'empty.res': 'No high-residual points',
    },
    'ru-RU': {
      'title.home': 'Оценка состояния SE',
      'btn.start_calc': 'Запуск SE',
      'btn.pause_calc': 'Пауза',
      'btn.resume_calc': 'Старт',
      'btn.open_flow': 'Схема →',
      'action.auto_on': 'Авто: Вкл',
      'action.auto_off': 'Авто: Выкл',
      'stage.pre': 'До',
      'stage.mid': 'Парам.',
      'stage.post': 'Итог',
      'card.pre_meas': 'Сбор измерений',
      'card.pre_clean': 'Фильтр и псевдо',
      'card.mid_params': 'Параметры расчёта',
      'card.mid_topo': 'Цикл и топология',
      'card.post_solve': 'Сходимость и время',
      'card.post_res': 'Невязки и тревоги',
      'card.post_type': 'Качество по типам',
      'sec.top_residuals': 'Топ невязок ТИ',
      'core.comp_title': 'Полнота измерений',
      'core.comp_formula': 'Валид. / Сост.',
      'core.comp_short': 'Полнота',
      'core.bad_title': 'Доля плохих ТИ',
      'core.bad_formula': 'Плохие / Валид.',
      'core.bad_short': 'Доля сбоев',
      'core.state_cnt': 'Состояний',
      'core.valid_cnt': 'Валидных',
      'core.bad_cnt': 'Плохих',
      'core.hist_avg': 'Средн.',
      'core.hist_peak': 'Пик',
      'core.zero_bad': 'Без сбоев',
      'core.unacked': 'Не квит. {n}',
      'pie.base_cov': 'Охват сост.',
      'pie.redund': 'Избыточн.',
      'pie.prefilter': 'Предфильтр',
      'pie.deficit': 'Дефицит',
      'pie.good': 'Годные',
      'pie.bad': 'Плохие',
      'chart.daily_title': 'Суточный двухосевой график',
      'chart.range_fit': 'По данным',
      'chart.range_24h': '24ч сутки',
      'chart.click_log': 'Клик — журнал расчёта',
      'lg.comp_axis': 'Лев. ось · Полнота (%)',
      'lg.bad_axis': 'Прав. ось · Плохие (%)',
      'lg.base100': 'База 100%',
      'kv.raw_total': 'Всего ТИ',
      'kv.valid_cnt': 'Валидных ТИ',
      'kv.state_rank': 'Сост. / Ранг',
      'kv.miss_cnt': 'Пропуски',
      'kv.pf_total': 'Предфильтр',
      'kv.pf_split': 'Правила / Ядро',
      'kv.pseudo_eff': 'Псевдо ТИ',
      'kv.policy_cnt': 'Блокировки',
      'kv.max_iter': 'Макс. итер.',
      'kv.tol': 'Точность',
      'kv.bad_thr': 'Порог сбоев',
      'kv.flat_pw': 'Старт / Вес',
      'kv.cycle': 'Цикл',
      'kv.scene': 'Сценарий',
      'kv.bus': 'Узлы AC/DC',
      'kv.scale': 'Ветви/Преобр./Об.',
      'kv.conv_state': 'Сходимость',
      'kv.conv_rate': 'Сходимость дня',
      'kv.solve_time': 'Время / Итер.',
      'kv.objective': 'Цель J(x)',
      'kv.total_res': 'Сумм. невязка',
      'kv.max_res': 'Макс. ‖r‖∞',
      'kv.suspect_unack': 'Подозр. / Не квит.',
      'kv.host': 'Сервер',
      'foot.run_info': 'Журнал',
      'link.more': 'Далее…',
      'link.curves': 'Кривые →',
      'link.prefilter': 'Фильтр',
      'link.pseudo': 'Псевдо',
      'link.bad': 'Сбои',
      'link.params': 'Парам…',
      'link.logs': 'Журнал…',
      'yes': 'Да',
      'no': 'Нет',
      'conv.ok': 'Сходится',
      'conv.fail': 'Расходится',
      'obs.ok': 'Наблюдаема',
      'obs.lack': 'Дефицит {n}',
      'msg.daemon_on': 'Цикл запущен',
      'msg.daemon_off': 'Цикл остановлен',
      'cat.U': 'Напр. U',
      'cat.P': 'Актив. P',
      'cat.Q': 'Реакт. Q',
      'cat.I': 'Ток I',
      'cat.OTHER': 'Прочее',
      'empty.res': 'Нет крупных невязок',
    },
  };

  let homeData = null;
  let axisRange = 'fit'; // 'fit' | 'day24'

  const common = window.createSECommon(I18N, () => {
    if (homeData) renderHome(homeData);
  });
  const { t, esc, fmtNum, fmtTime, api, notify } = common;

  // 统一 16×16 工程线框微图标（以图标替代冗长文字，提升扫读效率）
  const ICONS = {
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
  };

  function completionTone(rate, deficiency) {
    if (rate == null) return 'accent';
    if (deficiency > 0 || rate < 80) return 'bad';
    if (rate < 100) return 'warn';
    return 'ok';
  }

  function badRateTone(rate, badCnt) {
    if (rate == null) return 'accent';
    if (rate > 2.0) return 'bad';
    if (rate > 0 || badCnt > 0) return 'warn';
    return 'ok';
  }

  function renderStageKv(elId, rows) {
    const el = document.getElementById(elId);
    if (!el) return;
    el.innerHTML = rows.map(([iconKey, label, val, cls = '']) => {
      const icoCls = cls || 'muted';
      return `
        <div class="se-stage-cell">
          <span class="se-cell-ico ${icoCls}" aria-hidden="true">${ICONS[iconKey] || ICONS.signal}</span>
          <div class="se-cell-txt">
            <span title="${esc(label)}">${esc(label)}</span>
            <strong class="tabular ${cls}" title="${esc(val)}">${esc(val)}</strong>
          </div>
        </div>`;
    }).join('');
  }

  /**
   * 渲染高质感 SVG 环形饼图（用于左/右两个核心指标展示）
   */
  function renderCoreRingPie(hostEl, legendEl, { slices, centerVal, centerSub, tone }) {
    if (!hostEl) return;
    const total = slices.reduce((acc, s) => acc + Math.max(0, Number(s.value || 0)), 0);
    const size = Math.max(142, Math.min(188, Math.min(hostEl.clientWidth || 176, hostEl.clientHeight || 176)));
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
        <text x="${cx}" y="${(cy - 4).toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="${toneColor}" font-size="${Math.round(size * 0.17)}" font-weight="800" class="tabular">${esc(centerVal)}</text>
        <text x="${cx}" y="${(cy + size * 0.135).toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="var(--text-secondary)" font-size="${Math.round(size * 0.082)}" font-weight="600" class="tabular">${esc(centerSub)}</text>
      </svg>`;

    if (legendEl) {
      legendEl.innerHTML = slices.map((s) => {
        const val = Number(s.value || 0);
        const pct = total > 0 ? ((val / total) * 100).toFixed(0) : '0';
        return `<span><i style="background:${s.color}"></i>${esc(s.label)} <b class="tabular">${val}</b> (${pct}%)</span>`;
      }).join('');
    }
  }

  function renderPieStats(elId, items) {
    const el = document.getElementById(elId);
    if (!el) return;
    el.innerHTML = items.map(([iconKey, k, v, cls = '']) => `
      <div class="se-pie-stat">
        <span>${ICONS[iconKey] || ''}${esc(k)}</span>
        <strong class="tabular ${cls}">${esc(v)}</strong>
      </div>`).join('');
  }

  /**
   * 渲染中层双轴日级曲线板（左轴：量测补齐率 %；右轴：坏数据率 %）
   */
  function renderDailyDualAxisChart(d) {
    const host = document.getElementById('home-dual-chart');
    const legend = document.getElementById('home-dual-legend');
    if (!host || !legend) return;

    const ds = d.daily_series || {};
    const points = Array.isArray(ds.points) && ds.points.length
      ? ds.points
      : (Array.isArray(d.core_history) ? d.core_history : []);
    const cm = d.core_metrics || {};
    const comp = cm.completion || {};
    const bad = cm.bad_rate || {};

    // 更新顶部标题摘要
    const dateBadge = document.getElementById('h-daily-date');
    if (dateBadge) {
      const dateStr = ds.date || (points.length ? points[points.length - 1].date : '—');
      dateBadge.textContent = points.length ? `${dateStr} · ${points.length}` : `${dateStr}`;
      dateBadge.className = `se-pill tabular ${ds.is_today && points.length ? 'ok' : 'neutral'}`;
    }
    const cCur = document.getElementById('h-c-cur');
    const cAvg = document.getElementById('h-c-avg');
    const bCur = document.getElementById('h-b-cur');
    const bMax = document.getElementById('h-b-max');
    if (cCur) {
      cCur.textContent = comp.rate_pct != null ? `${Number(comp.rate_pct).toFixed(2)}%` : '—';
      cCur.className = `tabular ${completionTone(comp.rate_pct, comp.deficiency || 0)}`;
    }
    if (cAvg) cAvg.textContent = comp.avg_pct != null ? `(${t('core.hist_avg')} ${Number(comp.avg_pct).toFixed(1)}%)` : '';
    if (bCur) {
      bCur.textContent = bad.rate_pct != null ? `${Number(bad.rate_pct).toFixed(2)}%` : '—';
      bCur.className = `tabular ${badRateTone(bad.rate_pct, bad.bad_data_count || 0)}`;
    }
    if (bMax) bMax.textContent = bad.max_pct != null ? `(${t('core.hist_peak')} ${Number(bad.max_pct).toFixed(2)}%)` : '';

    if (!points.length) {
      legend.innerHTML = '';
      host.innerHTML = '<div class="se-empty">—</div>';
      return;
    }

    const w = Math.max(400, host.clientWidth || 580);
    const h = Math.max(190, host.clientHeight || 245);
    const pad = { top: 16, right: 56, bottom: 28, left: 60 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    // 左轴：量测补齐率 (%)
    const compVals = points.map((p) => p.completion_rate).filter((v) => v != null && Number.isFinite(Number(v))).map(Number);
    let lMin = compVals.length ? Math.min(...compVals) : 0;
    let lMax = compVals.length ? Math.max(...compVals) : 100;
    if (lMin < 110) lMin = Math.min(lMin, 95);
    if (lMax - lMin < 4) {
      const mid = (lMax + lMin) / 2;
      lMin = Math.max(0, Math.floor((mid - 3) * 10) / 10);
      lMax = Math.ceil((mid + 3) * 10) / 10;
    } else {
      const span = lMax - lMin;
      lMin = Math.max(0, Math.floor((lMin - span * 0.16) * 10) / 10);
      lMax = Math.ceil((lMax + span * 0.16) * 10) / 10;
    }
    const yLeft = (v) => pad.top + plotH - ((v - lMin) / (lMax - lMin || 1)) * plotH;
    const lTicks = [0, 0.25, 0.5, 0.75, 1].map((k) => lMin + (lMax - lMin) * k);

    // 右轴：坏数据率 (%)，从 0% 起步
    const badVals = points.map((p) => Number(p.bad_data_rate ?? 0));
    const rMaxRaw = badVals.length ? Math.max(...badVals) : 0;
    const rMax = rMaxRaw <= 0 ? 2.0 : Math.ceil(Math.max(1.0, rMaxRaw * 1.3) * 10) / 10;
    const yRight = (v) => pad.top + plotH - (v / (rMax || 1)) * plotH;
    const rTicks = [0, 0.25, 0.5, 0.75, 1].map((k) => rMax * k);

    // X 轴映射：'fit'（自适应当日运行跨度）或 'day24'（00:00-24:00）
    let xOf;
    let xTicks = [];
    if (axisRange === 'day24') {
      xOf = (p) => pad.left + (Math.max(0, Math.min(1440, Number(p.minute || 0))) / 1440) * plotW;
      const hrs = plotW < 460 ? [0, 4, 8, 12, 16, 20, 24] : [0, 3, 6, 9, 12, 15, 18, 21, 24];
      xTicks = hrs.map((hr, ti) => ({
        x: pad.left + (hr / 24) * plotW,
        label: `${String(hr).padStart(2, '0')}:00`,
        anchor: ti === 0 ? 'start' : (ti === hrs.length - 1 ? 'end' : 'middle'),
      }));
    } else {
      const n = points.length;
      xOf = (_, idx) => (n <= 1 ? pad.left + plotW / 2 : pad.left + (idx / (n - 1)) * plotW);
      const maxTicks = Math.max(2, Math.min(n, Math.floor(plotW / 68)));
      const idxs = new Set([0, n - 1]);
      for (let i = 1; i < maxTicks - 1; i++) idxs.add(Math.round((i / (maxTicks - 1)) * (n - 1)));
      const sorted = [...idxs].sort((a, b) => a - b);
      xTicks = sorted.map((idx, ti) => ({
        x: xOf(points[idx], idx),
        label: points[idx].time_hm || `#${points[idx].run_id}`,
        anchor: ti === 0 ? 'start' : (ti === sorted.length - 1 ? 'end' : 'middle'),
      }));
    }

    const compPts = points
      .map((p, i) => (p.completion_rate != null ? { i, x: xOf(p, i), y: yLeft(Number(p.completion_rate)), p } : null))
      .filter(Boolean);
    const badPts = points.map((p, i) => ({
      i,
      x: xOf(p, i),
      y: yRight(Number(p.bad_data_rate ?? 0)),
      cnt: Number(p.bad_data_count || 0),
      p,
    }));

    const compPoly = compPts.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
    const compArea = compPts.length > 1
      ? `${compPts[0].x.toFixed(1)},${(pad.top + plotH).toFixed(1)} ${compPoly} ${compPts[compPts.length - 1].x.toFixed(1)},${(pad.top + plotH).toFixed(1)}`
      : '';
    const badPoly = badPts.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
    const badStroke = rMaxRaw > 0 ? 'var(--sem-danger)' : 'var(--sem-ok)';
    const has100 = lMin <= 100 && lMax >= 100;
    const y100 = has100 ? yLeft(100) : null;

    legend.innerHTML = `
      <span><i style="background:var(--accent)"></i>${esc(t('lg.comp_axis'))}</span>
      <span><i style="background:${badStroke}"></i>${esc(t('lg.bad_axis'))}</span>
      ${has100 ? `<span><i style="background:var(--sem-warn);height:2px"></i>${esc(t('lg.base100'))}</span>` : ''}`;

    host.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="none">
        <defs>
          <linearGradient id="seDailyCompGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.25"/>
            <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.01"/>
          </linearGradient>
        </defs>
        <rect x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" rx="4" fill="var(--bg-subtle)" opacity="0.34"/>
        ${lTicks.map((v) => {
          const y = yLeft(v);
          return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${w - pad.right}" y2="${y.toFixed(1)}" stroke="var(--grid-line)" stroke-dasharray="2 3"/>
                  <text x="${pad.left - 7}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--accent)" font-size="11.5" font-weight="600" class="tabular">${v.toFixed(1)}%</text>`;
        }).join('')}
        ${rTicks.map((v) => {
          const y = yRight(v);
          return `<text x="${w - pad.right + 7}" y="${(y + 4).toFixed(1)}" text-anchor="start" fill="${badStroke}" font-size="11.5" font-weight="600" class="tabular">${v.toFixed(1)}%</text>`;
        }).join('')}
        ${xTicks.map((tk) => `
          <line x1="${tk.x.toFixed(1)}" y1="${pad.top}" x2="${tk.x.toFixed(1)}" y2="${pad.top + plotH}" stroke="var(--grid-line)" stroke-dasharray="2 3" opacity="0.65"/>
          <text x="${tk.x.toFixed(1)}" y="${h - 7}" text-anchor="${tk.anchor}" fill="var(--text-secondary)" font-size="11.5" class="tabular">${esc(tk.label)}</text>`).join('')}
        ${has100 ? `<line x1="${pad.left}" y1="${y100.toFixed(1)}" x2="${w - pad.right}" y2="${y100.toFixed(1)}" stroke="var(--sem-warn)" stroke-width="1.2" stroke-dasharray="4 3" opacity="0.85"/>` : ''}

        <!-- 左轴：量测补齐率面积与折线 -->
        ${compArea ? `<polygon points="${compArea}" fill="url(#seDailyCompGrad)"/>` : ''}
        ${compPts.length > 1 ? `<polyline fill="none" stroke="var(--accent)" stroke-width="2.3" stroke-linejoin="round" points="${compPoly}"/>` : ''}
        ${compPts.length <= 64 ? compPts.map((pt) => `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="2.8" fill="var(--accent)"/>`).join('') : ''}

        <!-- 右轴：坏数据率折线 -->
        ${badPts.length > 1 ? `<polyline fill="none" stroke="${badStroke}" stroke-width="2" stroke-dasharray="${rMaxRaw > 0 ? 'none' : '5 3'}" stroke-linejoin="round" points="${badPoly}"/>` : ''}
        ${badPts.length <= 64 ? badPts.map((pt) => `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${pt.cnt > 0 ? 3.8 : 2.3}" fill="${pt.cnt > 0 ? 'var(--sem-danger)' : badStroke}"/>`).join('') : ''}

        <!-- 双轴同步联动十字准星与双圆点 -->
        <line id="dual-crosshair" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + plotH}" stroke="var(--accent)" stroke-width="1" stroke-dasharray="3 3" visibility="hidden"/>
        <circle id="dual-dot-left" cx="0" cy="0" r="4.8" fill="var(--accent)" stroke="var(--bg-surface)" stroke-width="1.6" visibility="hidden"/>
        <circle id="dual-dot-right" cx="0" cy="0" r="4.8" fill="${badStroke}" stroke="var(--bg-surface)" stroke-width="1.6" visibility="hidden"/>
        <rect id="dual-chart-overlay" x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair"/>
      </svg>
      <div class="se-chart-tip" id="dual-chart-tip" hidden></div>`;

    const overlay = document.getElementById('dual-chart-overlay');
    const cross = document.getElementById('dual-crosshair');
    const dotL = document.getElementById('dual-dot-left');
    const dotR = document.getElementById('dual-dot-right');
    const tip = document.getElementById('dual-chart-tip');
    if (!overlay || !cross || !tip) return;
    let activeRow = null;

    overlay.addEventListener('mousemove', (e) => {
      const rect = overlay.getBoundingClientRect();
      const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / (rect.width || 1)));
      let idx = 0;
      if (axisRange === 'day24') {
        const targetMin = relX * 1440;
        let bestDist = Infinity;
        points.forEach((p, i) => {
          const dist = Math.abs(Number(p.minute || 0) - targetMin);
          if (dist < bestDist) { bestDist = dist; idx = i; }
        });
      } else {
        idx = points.length <= 1 ? 0 : Math.round(relX * (points.length - 1));
      }
      const row = points[idx];
      if (!row) return;
      activeRow = row;
      const sx = xOf(row, idx);
      cross.setAttribute('x1', sx.toFixed(1));
      cross.setAttribute('x2', sx.toFixed(1));
      cross.setAttribute('visibility', 'visible');
      if (dotL && row.completion_rate != null) {
        dotL.setAttribute('cx', sx.toFixed(1));
        dotL.setAttribute('cy', yLeft(Number(row.completion_rate)).toFixed(1));
        dotL.setAttribute('visibility', 'visible');
      } else if (dotL) {
        dotL.setAttribute('visibility', 'hidden');
      }
      if (dotR) {
        dotR.setAttribute('cx', sx.toFixed(1));
        dotR.setAttribute('cy', yRight(Number(row.bad_data_rate ?? 0)).toFixed(1));
        dotR.setAttribute('visibility', 'visible');
      }
      const hostRect = host.getBoundingClientRect();
      const compTxt = row.completion_rate != null ? `${Number(row.completion_rate).toFixed(2)}%` : '—';
      const badTxt = row.bad_data_rate != null ? `${Number(row.bad_data_rate).toFixed(2)}%` : '—';
      tip.innerHTML = `
        <div class="tip-hd tabular">${esc(row.date)} ${esc(row.time_hm)} · #${row.run_id}</div>
        <div class="tip-row"><span class="tip-label">${esc(t('core.comp_short'))}</span><strong class="tip-val tabular">${compTxt} (${row.valid_meas_count}/${row.state_count})</strong></div>
        <div class="tip-row"><span class="tip-label">${esc(t('core.bad_short'))}</span><strong class="tip-val tabular">${badTxt} (${row.bad_data_count}/${row.valid_meas_count})</strong></div>
        <div class="tip-sub">${esc(t('chart.click_log'))}</div>`;
      tip.hidden = false;
      // 测量前复位位置，避免贴近边界导致宽度挤压失真
      tip.style.left = '0px';
      tip.style.top = '0px';
      const tw = tip.offsetWidth || 0;
      const th = tip.offsetHeight || 0;
      const curX = e.clientX - hostRect.left;
      const curY = e.clientY - hostRect.top;
      let leftPx = curX + 12;
      if (leftPx + tw > hostRect.width - 8) leftPx = curX - tw - 12;
      leftPx = Math.max(8, Math.min(hostRect.width - tw - 8, leftPx));
      let topPx = curY - th - 10;
      if (topPx < 6) topPx = curY + 12;
      topPx = Math.max(6, Math.min(hostRect.height - th - 6, topPx));
      tip.style.left = `${Math.round(leftPx)}px`;
      tip.style.top = `${Math.round(topPx)}px`;
    });

    overlay.addEventListener('mouseleave', () => {
      cross.setAttribute('visibility', 'hidden');
      if (dotL) dotL.setAttribute('visibility', 'hidden');
      if (dotR) dotR.setAttribute('visibility', 'hidden');
      tip.hidden = true;
      activeRow = null;
    });

    overlay.addEventListener('click', () => {
      if (activeRow && activeRow.run_id) {
        window.location.href = `/se-logs.html?run_id=${encodeURIComponent(activeRow.run_id)}`;
      }
    });
  }

  function renderHome(d) {
    homeData = d;
    const latest = d.latest;
    const obs = d.observability || {};
    const pf = d.prefilter || {};
    const ctrl = d.control || {};
    const params = d.params || {};
    const sched = d.schedule || {};
    const ts = d.today_stats || {};
    const rt = d.runtime || {};
    const cm = d.core_metrics || {};
    const comp = cm.completion || {};
    const bad = cm.bad_rate || {};

    // 顶栏收敛徽标与运行序号
    const convPill = document.getElementById('home-conv-pill');
    if (latest) {
      const ok = Boolean(latest.converged);
      convPill.className = `se-pill ${ok ? 'ok' : 'bad'}`;
      convPill.textContent = ok ? t('conv.ok') : t('conv.fail');
      document.getElementById('home-run-meta').textContent = `SE #${latest.run_id} · ${fmtTime(latest.calc_time)}`;
    } else {
      convPill.className = 'se-pill neutral';
      convPill.textContent = '—';
      document.getElementById('home-run-meta').textContent = '—';
    }

    const sePeriodicOn = Boolean(sched.enabled);
    const btnToggle = document.getElementById('btn-home-toggle-daemon');
    if (btnToggle) {
      btnToggle.dataset.running = sePeriodicOn ? '1' : '0';
      btnToggle.classList.toggle('active', sePeriodicOn);
      btnToggle.textContent = sePeriodicOn ? t('btn.pause_calc') : t('btn.resume_calc');
    }

    // 基础量测数值
    const totalMeas = Number(obs.meas_count || 0);
    const validCnt = Number(comp.valid_meas_count ?? obs.valid_meas_count ?? 0);
    const stateCnt = Number(comp.state_count ?? obs.state_count ?? 0);
    const rankCnt = Number(comp.rank ?? obs.rank ?? 0);
    const defCnt = Number(comp.deficiency ?? obs.deficiency ?? 0);
    const badCnt = Number(bad.bad_data_count ?? latest?.bad_data_count ?? ctrl.bad_total ?? 0);
    const goodCnt = Number(obs.good_meas_count ?? Math.max(0, validCnt - badCnt));
    const pfCnt = Number(pf.total || 0);
    const missCnt = Number(pf.nomeas_count || 0);
    const pseudoEff = Number(ctrl.pseudo_result_total || 0);
    const compRate = comp.rate_pct != null ? Number(comp.rate_pct) : (stateCnt > 0 ? (validCnt / stateCnt) * 100 : null);
    const badRate = bad.rate_pct != null ? Number(bad.rate_pct) : (validCnt > 0 ? (badCnt / validCnt) * 100 : null);

    // ================= 上层 4 卡：计算前量测统计 (2卡) + 计算中参数配置 (2卡) =================
    renderStageKv('card-pre-meas', [
      ['signal', t('kv.raw_total'), String(totalMeas), 'accent'],
      ['check', t('kv.valid_cnt'), String(validCnt), validCnt > 0 ? 'ok' : 'bad'],
      ['layers', t('kv.state_rank'), `${stateCnt} / ${rankCnt}`, defCnt > 0 ? 'bad' : 'ok'],
      ['miss', t('kv.miss_cnt'), String(missCnt), missCnt > 0 ? 'warn' : ''],
    ]);

    renderStageKv('card-pre-clean', [
      ['filter', t('kv.pf_total'), `${pfCnt} (${Number(pf.prefilter_rate || 0).toFixed(1)}%)`, pfCnt > 0 ? 'warn' : 'ok'],
      ['split', t('kv.pf_split'), `${pf.by_rule ?? 0} / ${pf.by_kernel ?? 0}`, ''],
      ['spark', t('kv.pseudo_eff'), `${pseudoEff} (${ctrl.pseudo_meas_enabled ?? 0}/${ctrl.pseudo_meas_total ?? 0})`, ''],
      ['shield', t('kv.policy_cnt'), `${ctrl.policy_enabled ?? 0} / ${ctrl.policy_total ?? 0}`, ''],
    ]);

    const pwTxt = params.pseudo_measurement_weight != null ? Number(params.pseudo_measurement_weight).toExponential(0) : '—';
    renderStageKv('card-mid-params', [
      ['repeat', t('kv.max_iter'), String(params.max_iterator ?? 20), ''],
      ['target', t('kv.tol'), params.tol != null ? Number(params.tol).toExponential(0) : '—', 'accent'],
      ['alert', t('kv.bad_thr'), params.baderr_eps != null ? `${Number(params.baderr_eps).toFixed(1)}σ` : '3.0σ', 'warn'],
      ['sliders', t('kv.flat_pw'), `${params.flat_start ? t('yes') : t('no')} · ${pwTxt}`, ''],
    ]);

    const periodTxt = sched.period_seconds != null ? `${sched.period_seconds}s` : `${params.do_cycle ?? 60}s`;
    const busTxt = obs.ac_bus_count != null && obs.dc_bus_count != null
      ? `${obs.bus_count ?? 0} (${obs.ac_bus_count}/${obs.dc_bus_count})`
      : String(obs.bus_count ?? 0);
    renderStageKv('card-mid-topo', [
      ['clock', t('kv.cycle'), `${sched.enabled ? t('yes') : t('no')} · ${periodTxt}`, sched.enabled ? 'ok' : ''],
      ['globe', t('kv.scene'), rt.scenario ? `${rt.runtime || 'rt'}/${rt.scenario}` : '—', ''],
      ['bus', t('kv.bus'), busTxt, ''],
      ['cpu', t('kv.scale'), `${ctrl.branch_count ?? 0}/${ctrl.converter_count ?? 0}/${ctrl.total_devices ?? 0}`, ''],
    ]);

    // ================= 中层 1：左饼图（量测补齐率） =================
    const cTone = completionTone(compRate, defCnt);
    const compBadge = document.getElementById('pie-comp-badge');
    if (compBadge) {
      compBadge.textContent = defCnt > 0 ? t('obs.lack', { n: defCnt }) : t('obs.ok');
      compBadge.className = `se-pill tabular ${defCnt > 0 ? 'bad' : 'ok'}`;
    }
    const compSlices = validCnt >= stateCnt
      ? [
        { label: t('pie.base_cov'), value: stateCnt, color: '#38bdf8' },
        { label: t('pie.redund'), value: Math.max(0, validCnt - stateCnt), color: '#22c55e' },
        { label: t('pie.prefilter'), value: Math.max(0, totalMeas - validCnt), color: '#f59e0b' },
      ]
      : [
        { label: t('core.valid_cnt'), value: validCnt, color: '#38bdf8' },
        { label: t('pie.deficit'), value: Math.max(0, stateCnt - validCnt), color: '#ef4444' },
      ];
    renderCoreRingPie(
      document.getElementById('pie-comp-host'),
      document.getElementById('pie-comp-legend'),
      {
        slices: compSlices,
        centerVal: compRate != null ? `${compRate.toFixed(1)}%` : '—',
        centerSub: `${validCnt} / ${stateCnt}`,
        tone: cTone,
      },
    );
    renderPieStats('pie-comp-stats', [
      ['check', t('core.valid_cnt'), String(validCnt), 'accent'],
      ['layers', t('core.state_cnt'), String(stateCnt), ''],
      ['avg', t('core.hist_avg'), comp.avg_pct != null ? `${Number(comp.avg_pct).toFixed(1)}%` : '—', cTone],
    ]);

    // ================= 中层 2：中间双轴日级曲线板 =================
    renderDailyDualAxisChart(d);

    // ================= 中层 3：右饼图（坏数据率） =================
    const bTone = badRateTone(badRate, badCnt);
    const unacked = Number(bad.unacked_count ?? ctrl.bad_unacked ?? 0);
    const badBadge = document.getElementById('pie-bad-badge');
    if (badBadge) {
      badBadge.textContent = unacked > 0 ? t('core.unacked', { n: unacked }) : (badCnt > 0 ? `${badCnt}` : t('core.zero_bad'));
      badBadge.className = `se-pill tabular ${unacked > 0 ? 'bad' : (badCnt > 0 ? 'warn' : 'ok')}`;
    }
    renderCoreRingPie(
      document.getElementById('pie-bad-host'),
      document.getElementById('pie-bad-legend'),
      {
        slices: [
          { label: t('pie.good'), value: goodCnt, color: '#22c55e' },
          { label: t('pie.bad'), value: badCnt, color: '#ef4444' },
        ],
        centerVal: badRate != null ? `${badRate.toFixed(2)}%` : '—',
        centerSub: `${badCnt} / ${validCnt}`,
        tone: bTone,
      },
    );
    renderPieStats('pie-bad-stats', [
      ['alert', t('core.bad_cnt'), String(badCnt), badCnt > 0 ? 'bad' : 'ok'],
      ['check', t('core.valid_cnt'), String(validCnt), ''],
      ['peak', t('core.hist_peak'), bad.max_pct != null ? `${Number(bad.max_pct).toFixed(2)}%` : '—', Number(bad.max_pct || 0) > 0 ? 'warn' : 'ok'],
    ]);

    // ================= 下层 4 卡：计算后结果统计 =================
    const convRate = Number(ts.today_conv_rate || 0);
    const convTone = convRate >= 95 ? 'ok' : (convRate >= 80 ? 'warn' : 'bad');
    const elapsed = latest?.elapsed_seconds != null ? Number(latest.elapsed_seconds) : null;
    renderStageKv('card-post-solve', [
      ['bolt', t('kv.conv_state'), latest ? (latest.converged ? t('conv.ok') : t('conv.fail')) : '—', latest?.converged ? 'ok' : 'bad'],
      ['percent', t('kv.conv_rate'), `${convRate.toFixed(1)}% (${ts.today_converged ?? 0}/${ts.today_runs ?? 0})`, convTone],
      ['timer', t('kv.solve_time'), elapsed != null ? `${elapsed.toFixed(3)}s · ${latest.iterations ?? 0}it` : '—', 'accent'],
      ['sigma', t('kv.objective'), latest ? fmtNum(latest.objective, 4) : '—', ''],
    ]);

    const totRes = latest?.total_residual != null ? fmtNum(latest.total_residual, Math.abs(Number(latest.total_residual)) >= 100 ? 1 : 2) : '—';
    const infRes = latest?.residual_inf != null ? fmtNum(latest.residual_inf, Math.abs(Number(latest.residual_inf)) >= 100 ? 1 : 2) : '—';
    renderStageKv('card-post-res', [
      ['wave', t('kv.total_res'), totRes, ''],
      ['peak', t('kv.max_res'), infRes, 'warn'],
      ['eye', t('kv.suspect_unack'), `${pf.suspect_count ?? 0} / ${unacked}`, (pf.suspect_count || unacked) ? 'bad' : 'ok'],
      ['server', t('kv.host'), rt.host || '—', ''],
    ]);

    // 下层卡 3：分类型量测质量柱图
    const byType = d.meas_by_type || [];
    if (window.PAS_KIT?.renderBarChart) {
      const catColor = { U: '#38bdf8', P: '#22c55e', Q: '#a855f7', I: '#f59e0b', OTHER: '#64748b' };
      window.PAS_KIT.renderBarChart(document.getElementById('se-type-bars'), {
        items: byType.map((c) => {
          const br = c.valid > 0 ? (c.bad / c.valid) * 100 : 0;
          return {
            label: t(`cat.${c.category}`) || c.category,
            value: Number(c.pass_rate || 0),
            color: c.bad > 0 ? '#ef4444' : (catColor[c.category] || 'var(--accent)'),
            sub: `有效 ${c.valid} · 坏数据 ${c.bad} (${br.toFixed(2)}%)`,
            subShort: `${c.valid}/${c.bad}坏`,
          };
        }),
        maxVal: 100,
        unit: '%',
        digits: 1,
      });
    }

    // 下层卡 4：最大残差 Top 5 测点
    const topRes = (d.top_residuals || []).slice(0, 5);
    if (window.PAS_KIT?.renderBarChart) {
      const badThr = Number(params.baderr_eps || 3.0);
      window.PAS_KIT.renderBarChart(document.getElementById('se-top-residuals'), {
        items: topRes.map((r) => ({
          label: r.device_name || r.measurement_name,
          device: r.device_name || '',
          value: Number(r.score || 0),
          color: r.is_bad ? '#ef4444' : (Number(r.score || 0) >= badThr * 0.7 ? '#f59e0b' : 'var(--accent)'),
          sub: `${r.measurement_type} · 量测 ${fmtNum(r.value, 3)} / 估计 ${fmtNum(r.estimated_value, 3)}`,
          subShort: r.category,
        })),
        threshold: badThr,
        unit: 'σ',
        digits: 2,
        emptyText: t('empty.res'),
      });
    }

    // 底部运行信息条
    const log = d.latest_log;
    if (log) {
      document.getElementById('h-log-time').textContent = fmtTime(log.calc_time);
      document.getElementById('h-log-msg').textContent = `[${log.level}/${log.stage}] ${log.message}`;
    } else {
      document.getElementById('h-log-time').textContent = '—';
      document.getElementById('h-log-msg').textContent = '—';
    }
  }

  let autoRefreshOn = localStorage.getItem('pas_se_home_auto') !== '0';
  let lastHomeSig = '';

  function syncAutoBtn() {
    const btn = document.getElementById('btn-auto-refresh');
    if (!btn) return;
    btn.classList.toggle('active', autoRefreshOn);
    btn.textContent = t(autoRefreshOn ? 'action.auto_on' : 'action.auto_off');
  }

  async function refreshAll(silent = false) {
    try {
      const data = await api('/api/se/home');
      const sig = `${data.latest?.run_id || 0}|${data.latest_log?.log_id || 0}|${data.today_stats?.today_runs || 0}|${data.schedule?.enabled ? 1 : 0}|${data.daily_series?.points?.length || 0}`;
      if (silent && sig === lastHomeSig) return;
      lastHomeSig = sig;
      renderHome(data);
    } catch (err) {
      if (!silent) notify(err.message, true);
    }
  }

  function bindEvents() {
    document.getElementById('btn-home-start')?.addEventListener('click', async () => {
      const btn = document.getElementById('btn-home-start');
      btn.disabled = true;
      try {
        notify(t('msg.se_submitted'));
        await api('/api/actions/trigger', { method: 'POST', body: JSON.stringify({ task: 'se' }) });
        notify(t('msg.se_done'));
        await refreshAll();
      } catch (err) {
        notify(err.message, true);
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('btn-home-toggle-daemon')?.addEventListener('click', async (e) => {
      const running = e.currentTarget.dataset.running === '1';
      const periodSec = Number(homeData?.schedule?.period_seconds ?? homeData?.params?.do_cycle ?? 60);
      try {
        await api('/api/schedules/se', {
          method: 'POST',
          body: JSON.stringify({ period_seconds: periodSec, enabled: !running }),
        });
        notify(running ? t('msg.daemon_off') : t('msg.daemon_on'));
        await refreshAll();
      } catch (err) {
        notify(err.message, true);
      }
    });

    document.querySelectorAll('#se-axis-range [data-range]').forEach((btn) => {
      btn.addEventListener('click', () => {
        axisRange = btn.dataset.range || 'fit';
        document.querySelectorAll('#se-axis-range [data-range]').forEach((b) => b.classList.toggle('active', b === btn));
        if (homeData) renderDailyDualAxisChart(homeData);
      });
    });

    let timer;
    window.addEventListener('resize', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (homeData) renderHome(homeData);
      }, 150);
    });
  }

  common.initShell({ onRefresh: () => refreshAll(false), afterRunSE: () => refreshAll(false) });
  syncAutoBtn();
  const btnAuto = document.getElementById('btn-auto-refresh');
  if (btnAuto) {
    btnAuto.addEventListener('click', () => {
      autoRefreshOn = !autoRefreshOn;
      localStorage.setItem('pas_se_home_auto', autoRefreshOn ? '1' : '0');
      syncAutoBtn();
      if (autoRefreshOn) refreshAll(true);
    });
  }
  if (window.PAS_KIT?.createPoller) {
    window.PAS_KIT.createPoller(() => { if (autoRefreshOn) refreshAll(true); }, 15000, { useSSE: true });
  } else {
    setInterval(() => {
      if (autoRefreshOn && !document.hidden) refreshAll(true);
    }, 10000);
  }
  bindEvents();
  refreshAll(false);
})();
