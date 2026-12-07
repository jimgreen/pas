/* 站内 AGC / 能量调度控制指令安全审批与半自动/闭环联动工作台 */
(() => {
  'use strict';

  const I18N = {
    'zh-CN': {
      'brand.sub': '在线分析平台',
      'title.dispatch': 'AGC / 调度指令联动',
      'action.generate': '从 CA/EW 生成草案',
      'action.new_order': '新建指令',
      'action.refresh': '刷新',
      'action.save': '保存策略',
      'panel.orders': '安全审批与控制指令队列',
      'panel.policy': '联动模式与闭环接口预留',
      'tab.devices': 'AGC/Schedule 可控台账',
      'tab.audits': '安全审计留痕',
      'col.source': '来源',
      'col.device': '目标设备',
      'col.action': '调控动作',
      'col.power': '现值 → 目标 (kW)',
      'col.window': '时机',
      'col.safety': '安全门禁',
      'col.status': '状态',
      'col.ops': '审批与联动操作',
      'cfg.mode': '控制联动模式',
      'cfg.approval': '强制审批门禁',
      'cfg.dual_review': '双人复核门禁',
      'cfg.agc_guard': 'AGC 闭锁硬拦截',
      'cfg.bounds': '物理边界强校核',
      'cfg.max_shed': '单次减载上限(kW)',
      'cfg.operator': '审批操作员',
      'cfg.webhook': 'Webhook 地址（可选）',
      'modal.new_title': '新建控制指令草案',
      'filter.all': '全部状态',
      'status.draft': '草案',
      'status.pending_approval': '待审批',
      'status.approved': '已批准',
      'status.dispatched': '已签发',
      'status.dry_run_verified': '仿真校核',
      'status.rejected': '已驳回',
      'status.revoked': '已撤销',
    },
    'en-US': {
      'brand.sub': 'Online Analysis',
      'title.dispatch': 'AGC / Dispatch Bridge',
      'action.generate': 'Generate from CA/EW',
      'action.new_order': 'New Order',
      'action.refresh': 'Refresh',
      'action.save': 'Save Policy',
      'panel.orders': 'Safety Approval & Control Queue',
      'panel.policy': 'Control Mode & Closed-Loop Reserve',
      'tab.devices': 'AGC/Schedule Devices',
      'tab.audits': 'Audit Trail',
      'col.source': 'Source',
      'col.device': 'Target Device',
      'col.action': 'Action',
      'col.power': 'Cur → Target (kW)',
      'col.window': 'Window',
      'col.safety': 'Safety Guard',
      'col.status': 'Status',
      'col.ops': 'Operations',
      'cfg.mode': 'Control Mode',
      'cfg.approval': 'Require Approval',
      'cfg.dual_review': 'Dual-Person Review',
      'cfg.agc_guard': 'AGC Lock Guard',
      'cfg.bounds': 'Power Bounds Guard',
      'cfg.max_shed': 'Max Shed (kW)',
      'cfg.operator': 'Operator',
      'cfg.webhook': 'Webhook URL (Optional)',
      'modal.new_title': 'New Control Order Draft',
      'filter.all': 'All Status',
      'status.draft': 'Draft',
      'status.pending_approval': 'Pending',
      'status.approved': 'Approved',
      'status.dispatched': 'Dispatched',
      'status.dry_run_verified': 'Dry-Run OK',
      'status.rejected': 'Rejected',
      'status.revoked': 'Revoked',
    },
    'ru-RU': {
      'brand.sub': 'Онлайн-анализ',
      'title.dispatch': 'Шлюз АРЧМ / Диспетчер',
      'action.generate': 'Создать из CA/EW',
      'action.new_order': 'Новая команда',
      'action.refresh': 'Обновить',
      'action.save': 'Сохранить',
      'panel.orders': 'Очередь согласования и команд',
      'panel.policy': 'Режим управления и шлюз',
      'tab.devices': 'Управляемые устр.',
      'tab.audits': 'Журнал аудита',
      'col.source': 'Источник',
      'col.device': 'Устройство',
      'col.action': 'Команда',
      'col.power': 'Тек. → Цель (кВт)',
      'col.window': 'Окно',
      'col.safety': 'Блокировка',
      'col.status': 'Статус',
      'col.ops': 'Действия',
      'cfg.mode': 'Режим шлюза',
      'cfg.approval': 'Обяз. согласование',
      'cfg.dual_review': 'Двойная проверка',
      'cfg.agc_guard': 'Защита АРЧМ',
      'cfg.bounds': 'Контроль пределов',
      'cfg.max_shed': 'Макс. разгрузка (кВт)',
      'cfg.operator': 'Диспетчер',
      'cfg.webhook': 'Webhook (опционально)',
      'modal.new_title': 'Новая команда управления',
      'filter.all': 'Все статусы',
      'status.draft': 'Черновик',
      'status.pending_approval': 'На согласовании',
      'status.approved': 'Одобрено',
      'status.dispatched': 'Отправлено',
      'status.dry_run_verified': 'Проверка Dry-Run',
      'status.rejected': 'Отклонено',
      'status.revoked': 'Отозвано',
    },
  };

  const MODE_LABEL = {
    dry_run: '仿真校核 (Dry-Run)',
    semi_auto: '人工审批半自动',
    closed_loop_reserved: '闭环接口预留',
  };

  const st = {
    lang: localStorage.getItem('pas_se_lang') || 'zh-CN',
    data: null,
    pendingConfirm: null,
    selectedIds: new Set(),
    previewPkg: null,
    previewOrderId: null,
    highlightId: Number(new URLSearchParams(window.location.search).get('highlight') || 0) || null,
    highlightDone: false,
    reqSeq: 0,
  };

  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const fmt = (v, d = 1) => (v == null || Number.isNaN(Number(v)) ? '—' : Number(v).toFixed(d));
  const t = (k) => (I18N[st.lang] || I18N['zh-CN'])[k] ?? I18N['zh-CN'][k] ?? k;

  let noticeTimer = null;
  function notify(msg, isErr = false) {
    const el = $('#notice');
    if (!el) return;
    el.textContent = msg;
    el.className = `notice ${isErr ? 'error' : 'ok'}`;
    el.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { el.hidden = true; }, isErr ? 5500 : 3800);
  }

  async function apiGet(url) {
    const r = await fetch(url, { cache: 'no-cache' });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || `HTTP ${r.status}`);
    return j.data;
  }

  async function apiPost(url, body = {}) {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || `HTTP ${r.status}`);
    return j.data;
  }

  function applyLang(lang) {
    st.lang = I18N[lang] ? lang : 'zh-CN';
    localStorage.setItem('pas_se_lang', st.lang);
    document.documentElement.lang = st.lang;
    if ($('#lang-select')) $('#lang-select').value = st.lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const val = t(el.dataset.i18n);
      if (val && val !== el.dataset.i18n) el.textContent = val;
    });
    if (window.PAS_THEME?.populateSelect && $('#theme-select')) {
      window.PAS_THEME.populateSelect($('#theme-select'), st.lang);
    }
  }

  function statusPill(status) {
    const cls = status === 'dispatched' || status === 'dry_run_verified' ? 'ok'
      : (status === 'approved' ? 'accent' : (status === 'pending_approval' ? 'warn' : (status === 'rejected' || status === 'revoked' ? 'bad' : 'neutral')));
    return `<span class="se-pill ${cls}">${esc(t(`status.${status}`) || status)}</span>`;
  }

  function openConfirm({ title, body, okLabel = '确认执行', onOk }) {
    st.pendingConfirm = onOk;
    $('#disp-confirm-title').textContent = title;
    $('#disp-confirm-body').innerHTML = body;
    $('#disp-confirm-note').value = '';
    $('#disp-confirm-ok').textContent = okLabel;
    $('#disp-confirm-modal').hidden = false;
    $('#disp-confirm-cancel')?.focus();
  }

  function closeConfirm() {
    st.pendingConfirm = null;
    $('#disp-confirm-modal').hidden = true;
  }

  /** 根据当前表格行勾选态同步表头全选框（checked 与 indeterminate）。 */
  function syncSelectAllCheckbox() {
    const chkAll = $('#disp-chk-all');
    if (!chkAll) return;
    const rowChks = Array.from(document.querySelectorAll('#disp-orders-tbody .disp-row-chk'));
    const total = rowChks.length;
    const checkedCount = rowChks.filter((c) => c.checked).length;
    chkAll.checked = total > 0 && checkedCount === total;
    chkAll.indeterminate = checkedCount > 0 && checkedCount < total;
  }

  function updateBatchBar() {
    const bar = $('#disp-batch-bar');
    if (bar) {
      const cnt = st.selectedIds.size;
      bar.hidden = cnt === 0;
      if ($('#disp-batch-label')) $('#disp-batch-label').textContent = `已选 ${cnt} 条指令`;
    }
    syncSelectAllCheckbox();
  }

  function syncNewDeviceDefaults() {
    const sel = $('#disp-new-device');
    const opt = sel?.selectedOptions?.[0];
    if (!opt) return;
    const mn = Number(opt.dataset.min);
    const mx = Number(opt.dataset.max);
    const cat = opt.dataset.cat || '';
    const locked = opt.dataset.locked === '1';
    const inp = $('#disp-new-target');
    const actSel = $('#disp-new-action');
    const hint = $('#disp-new-bounds-hint');
    if (inp && Number.isFinite(mn) && Number.isFinite(mx)) {
      inp.min = String(mn);
      inp.max = String(mx);
      const rec = cat.includes('采暖') ? mn : (cat.includes('柴油') ? Math.min(mx, mn + 15) : (cat.includes('储能') ? Math.min(mx, 30) : Math.min(mx, mn + 10)));
      inp.value = String(Number(rec.toFixed(1)));
    }
    if (actSel) {
      if (cat.includes('采暖')) actSel.value = 'shed_flexible_load';
      else if (cat.includes('柴油')) actSel.value = 'start_diesel';
      else if (cat.includes('燃料电池')) actSel.value = 'start_fuel_cell';
      else if (cat.includes('制氢')) actSel.value = 'start_electrolyzer';
      else if (cat.includes('储能')) actSel.value = 'adjust_storage';
    }
    if (hint) {
      hint.textContent = `允许边界：[${fmt(mn, 1)}, ${fmt(mx, 1)}] kW${locked ? ' · ⚠ AGC 当前闭锁保护' : ' · 安全门禁允许'}`;
    }
  }

  function render(data) {
    st.data = data;
    const cfg = data.config || {};
    const agc = data.context?.agc || {};
    const sch = data.context?.schedule || {};
    const cnt = data.counts || {};
    const devs = data.context?.controllable_devices || [];

    const modePill = $('#disp-mode-pill');
    if (modePill) {
      modePill.textContent = MODE_LABEL[cfg.control_mode] || cfg.control_mode || '—';
      modePill.className = `se-pill ${cfg.control_mode === 'closed_loop_reserved' ? 'warn' : (cfg.control_mode === 'semi_auto' ? 'accent' : 'ok')}`;
    }
    const meta = $('#disp-ctx-meta');
    if (meta) {
      meta.textContent = `AGC: ${agc.connected ? `${agc.loop_mode === 'closed' ? '闭环' : '开环'} · 周期#${agc.latest_cycle ?? '—'}` : '未连接'} · Schedule: ${sch.connected ? (sch.active_daily_plan_id || '已连接') : '未连接'}`;
    }

    const strip = $('#disp-kpi-strip');
    if (strip) {
      const kpis = [
        { k: 'AGC 实时通道', v: agc.connected ? (agc.loop_mode === 'closed' ? '已连·闭环' : '已连·开环') : '离线', tone: agc.connected ? 'ok' : 'bad' },
        { k: 'Schedule 计划库', v: sch.connected ? '已接入' : '离线', tone: sch.connected ? 'ok' : 'bad' },
        { k: '可控 / 闭锁设备', v: `${devs.length} / ${(agc.locked_devices || []).length}`, tone: (agc.locked_devices || []).length ? 'warn' : 'ok' },
        { k: '待安全审批', v: String(cnt.pending_approval || 0), tone: (cnt.pending_approval || 0) > 0 ? 'warn' : 'neutral' },
        { k: '已批准待签发', v: String(cnt.approved || 0), tone: (cnt.approved || 0) > 0 ? 'accent' : 'neutral' },
        { k: '已签发 / 校核', v: String((cnt.dispatched || 0) + (cnt.dry_run_verified || 0)), tone: 'ok' },
      ];
      strip.innerHTML = kpis.map((x) => `
        <div class="pas-stat-chip">
          <span>${esc(x.k)}</span>
          <strong class="tabular" style="color:var(--sem-${x.tone === 'accent' ? 'info' : (x.tone === 'bad' ? 'danger' : (x.tone === 'ok' ? 'ok' : 'warn'))}, var(--text-primary))">${esc(x.v)}</strong>
        </div>`).join('');
    }

    const form = $('#disp-cfg-form');
    if (form) {
      ['control_mode', 'require_approval', 'dual_person_review', 'enforce_agc_lock_guard', 'enforce_power_bounds', 'max_load_shed_kw', 'operator_default', 'webhook_url'].forEach((k) => {
        const el = form.elements.namedItem(k);
        if (el && cfg[k] != null) el.value = String(cfg[k]);
      });
    }

    const devSel = $('#disp-new-device');
    if (devSel) {
      devSel.innerHTML = devs.length
        ? devs.map((d) => `<option value="${esc(d.device_name)}" data-min="${d.p_min_kw}" data-max="${d.p_max_kw}" data-cat="${esc(d.category)}" data-locked="${d.agc_locked ? '1' : '0'}">${esc(d.device_name)} [${esc(d.category)} · ${fmt(d.p_min_kw, 0)}~${fmt(d.p_max_kw, 0)}kW${d.agc_locked ? ' · AGC闭锁' : ''}]</option>`).join('')
        : '<option value="站区柔性电采暖负荷" data-min="12.1" data-max="45.4" data-cat="柔性电采暖">站区柔性电采暖负荷</option>';
    }

    const orders = data.orders || [];
    const validIds = new Set(orders.map((o) => o.order_id));
    Array.from(st.selectedIds).forEach((id) => { if (!validIds.has(id)) st.selectedIds.delete(id); });
    if ($('#disp-orders-count')) $('#disp-orders-count').textContent = `${orders.length} 条`;

    const tb = $('#disp-orders-tbody');
    if (tb) {
      tb.innerHTML = orders.length ? orders.map((o) => {
        const safeTone = o.safety_status === 'pass' ? 'ok' : (o.safety_status === 'warn' ? 'warn' : 'bad');
        const safeTxt = o.safety_status === 'pass' ? '通过' : (o.safety_status === 'warn' ? '告警' : '拦截');
        const ops = [];
        if (o.status === 'draft') ops.push(`<button type="button" class="se-btn mini" data-act="submit" data-id="${o.order_id}">送审</button>`);
        if (o.status === 'draft' || o.status === 'pending_approval') {
          ops.push(`<button type="button" class="se-btn mini primary" data-act="approve" data-id="${o.order_id}">批准</button>`);
          ops.push(`<button type="button" class="se-btn mini ghost" data-act="reject" data-id="${o.order_id}">驳回</button>`);
        }
        if (o.status === 'approved') {
          ops.push(`<button type="button" class="se-btn mini primary" data-act="dispatch" data-id="${o.order_id}">${cfg.control_mode === 'dry_run' ? '仿真校核' : '签发下发'}</button>`);
        }
        if (o.status !== 'revoked' && o.status !== 'rejected') {
          ops.push(`<button type="button" class="se-btn mini ghost" data-act="revoke" data-id="${o.order_id}">撤销</button>`);
        }
        ops.push(`<button type="button" class="se-btn mini ghost" data-preview="${o.order_id}">报文</button>`);
        const isHi = st.highlightId && o.order_id === st.highlightId;
        return `<tr data-row-id="${o.order_id}" class="${isHi ? 'disp-row-highlight' : ''}">
          <td><input type="checkbox" class="disp-row-chk" data-chk-id="${o.order_id}" ${st.selectedIds.has(o.order_id) ? 'checked' : ''} aria-label="选择 #${o.order_id}"></td>
          <td class="tabular">#${o.order_id}</td>
          <td><span class="se-tag">${esc(o.source_module)}${o.source_run_id ? ` #${o.source_run_id}` : ''}</span></td>
          <td title="${esc(o.reason)}"><strong>${esc(o.device_name)}</strong><div class="se-muted disp-reason-sub">${esc(o.reason || '—')}</div></td>
          <td>${esc(o.action_label || o.action_type)}</td>
          <td class="tabular">${fmt(o.current_kw, 1)} → <strong>${fmt(o.target_kw, 1)}</strong></td>
          <td class="tabular">${esc(o.effective_window || '立即')}</td>
          <td title="${esc(o.safety_notes)}"><span class="se-pill ${safeTone}">${safeTxt}</span></td>
          <td>${statusPill(o.status)}</td>
          <td class="disp-ops-cell">${ops.join(' ')}</td>
        </tr>`;
      }).join('') : '<tr><td colspan="10" class="se-empty">暂无指令单，请点击右上角「从 CA/EW 生成草案」</td></tr>';

      tb.querySelectorAll('[data-act]').forEach((btn) => {
        btn.addEventListener('click', () => handleOrderAction(Number(btn.dataset.id), btn.dataset.act, btn));
      });
      tb.querySelectorAll('[data-preview]').forEach((btn) => {
        btn.addEventListener('click', () => previewOrderPackage(Number(btn.dataset.preview)));
      });
      tb.querySelectorAll('.disp-row-chk').forEach((chk) => {
        chk.addEventListener('change', () => {
          const oid = Number(chk.dataset.chkId);
          if (chk.checked) st.selectedIds.add(oid);
          else st.selectedIds.delete(oid);
          updateBatchBar();
        });
      });

      if (st.highlightId && !st.highlightDone) {
        const hiRow = tb.querySelector(`tr[data-row-id="${st.highlightId}"]`);
        if (hiRow) {
          hiRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
          st.highlightDone = true;
        }
      }
    }
    updateBatchBar();

    if ($('#disp-right-meta')) $('#disp-right-meta').textContent = `${devs.length} 台设备 · ${(data.audits || []).length} 条审计`;
    const devTb = $('#disp-devices-tbody');
    if (devTb) {
      devTb.innerHTML = devs.length ? devs.map((d) => `<tr>
        <td><strong>${esc(d.device_name)}</strong> <small class="se-muted">${esc(d.category)}</small></td>
        <td><span class="se-tag">${esc(d.target_system)}</span></td>
        <td class="tabular">${fmt(d.p_min_kw, 0)} ~ ${fmt(d.p_max_kw, 0)}</td>
        <td class="tabular">${fmt(d.current_kw, 1)}</td>
        <td title="${esc(d.lock_reason || '')}"><span class="se-pill ${d.agc_locked ? 'bad' : 'ok'}">${d.agc_locked ? 'AGC闭锁' : '可控'}</span></td>
      </tr>`).join('') : '<tr><td colspan="5" class="se-empty">未检测到外部可控设备库</td></tr>';
    }
    const audTb = $('#disp-audits-tbody');
    if (audTb) {
      const auds = data.audits || [];
      audTb.innerHTML = auds.length ? auds.map((a) => `<tr>
        <td class="tabular">${esc(String(a.acted_at || '').slice(11, 19))}</td>
        <td class="tabular">#${a.order_id}</td>
        <td>${esc(a.actor)}</td>
        <td><span class="se-tag">${esc(a.action)}</span></td>
        <td title="${esc(a.note)}">${esc(a.note)}</td>
      </tr>`).join('') : '<tr><td colspan="5" class="se-empty">暂无审计记录</td></tr>';
    }
  }

  async function handleOrderAction(orderId, action, triggerBtn = null) {
    const order = (st.data?.orders || []).find((x) => x.order_id === orderId);
    const actor = $('#disp-cfg-form')?.elements?.namedItem('operator_default')?.value || '值班调度员';
    const highRisk = ['approve', 'dispatch', 'revoke'].includes(action);
    const exec = async (note = '') => {
      if (triggerBtn) triggerBtn.disabled = true;
      try {
        await apiPost(`/api/dispatch/orders/${orderId}/transition`, { action, actor, note });
        notify(`指令 #${orderId} 已执行动作：${action}`);
        await load();
      } catch (err) {
        notify(err.message || '操作失败', true);
      } finally {
        if (triggerBtn) triggerBtn.disabled = false;
      }
    };
    if (!highRisk) {
      await exec();
      return;
    }
    const actionTxt = { approve: '批准该控制指令', dispatch: '签发/下发该控制指令', revoke: '永久撤销该控制指令' }[action] || action;
    openConfirm({
      title: `高危安全确认 · #${orderId}`,
      body: `确认要对设备 <strong>${esc(order?.device_name || '')}</strong>（目标功率 <strong>${fmt(order?.target_kw, 1)} kW</strong>）执行「<strong>${actionTxt}</strong>」？<br><span class="se-muted">当前门禁结果：${esc(order?.safety_notes || '—')}</span>`,
      okLabel: action === 'revoke' ? '确认撤销' : '确认执行',
      onOk: async () => {
        const note = $('#disp-confirm-note')?.value || '';
        closeConfirm();
        await exec(note);
      },
    });
  }

  function handleBatchAction(action) {
    const ids = Array.from(st.selectedIds);
    if (!ids.length) return;
    const actor = $('#disp-cfg-form')?.elements?.namedItem('operator_default')?.value || '值班调度员';
    const txt = { approve: '批量批准', dispatch: '批量签发/仿真校核', revoke: '批量撤销' }[action] || action;
    openConfirm({
      title: `批量安全确认 · ${ids.length} 条指令`,
      body: `确认对勾选的 <strong>${ids.length}</strong> 条指令（#${ids.join(', #')}）执行「<strong>${txt}</strong>」？系统将逐条执行 Safety Guard 物理边界与 AGC 闭锁校核。`,
      okLabel: `确认${txt}`,
      onOk: async () => {
        const note = $('#disp-confirm-note')?.value || '';
        closeConfirm();
        try {
          const res = await apiPost('/api/dispatch/orders/batch', { order_ids: ids, action, actor, note });
          st.selectedIds.clear();
          document.querySelectorAll('#disp-orders-tbody .disp-row-chk').forEach((c) => { c.checked = false; });
          const chkAll = $('#disp-chk-all');
          if (chkAll) {
            chkAll.checked = false;
            chkAll.indeterminate = false;
          }
          updateBatchBar();
          const msg = res.failed_count > 0
            ? `${txt}完成：成功 ${res.succeeded_count} 条，安全门禁拦截 ${res.failed_count} 条（${res.failed[0]?.error || ''}）`
            : `${txt}完成：全部 ${res.succeeded_count} 条已通过`;
          notify(msg, res.failed_count > 0 && res.succeeded_count === 0);
          await load();
        } catch (err) {
          notify(err.message || '批量执行失败', true);
        }
      },
    });
  }

  async function previewOrderPackage(orderId) {
    try {
      const pkg = await apiGet(`/api/dispatch/orders/${orderId}/export`);
      st.previewPkg = pkg;
      st.previewOrderId = orderId;
      $('#disp-pkg-title').textContent = `控制协议报文预览 · 指令 #${orderId} (${pkg.protocol || 'V1'})`;
      $('#disp-pkg-pre').textContent = JSON.stringify(pkg, null, 2);
      $('#disp-pkg-modal').hidden = false;
    } catch (err) {
      notify(err.message || '加载报文失败', true);
    }
  }

  async function load() {
    const seq = ++st.reqSeq;
    try {
      const f = $('#disp-status-filter')?.value || 'all';
      const data = await apiGet(`/api/dispatch/overview?status=${encodeURIComponent(f)}`);
      if (seq !== st.reqSeq) return;
      render(data);
    } catch (err) {
      if (seq === st.reqSeq) notify(err.message || '加载联动数据失败', true);
    }
  }

  function bind() {
    $('#theme-select')?.addEventListener('change', (e) => window.PAS_THEME?.applyTheme?.(e.target.value));
    $('#lang-select')?.addEventListener('change', (e) => applyLang(e.target.value));
    $('#disp-status-filter')?.addEventListener('change', load);
    $('#btn-refresh')?.addEventListener('click', load);
    $('#disp-new-device')?.addEventListener('change', syncNewDeviceDefaults);

    $('#btn-disp-generate')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      btn.disabled = true;
      try {
        const actor = $('#disp-cfg-form')?.elements?.namedItem('operator_default')?.value || '值班调度员';
        const res = await apiPost('/api/dispatch/generate', { actor });
        notify(res.created_count > 0 ? `已从最新 CA/EW 生成 ${res.created_count} 条调控建议草案` : '当前无新增调控建议（已有同设备待处理工单）');
        await load();
      } catch (err) {
        notify(err.message || '生成草案失败', true);
      } finally {
        btn.disabled = false;
      }
    });

    $('#btn-disp-save-cfg')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      btn.disabled = true;
      try {
        const payload = Object.fromEntries(new FormData($('#disp-cfg-form')).entries());
        await apiPost('/api/dispatch/config', payload);
        notify('联动控制策略已保存');
        await load();
      } catch (err) {
        notify(err.message || '策略保存失败', true);
      } finally {
        btn.disabled = false;
      }
    });

    $('#disp-chk-all')?.addEventListener('change', (ev) => {
      const checked = ev.target.checked;
      ev.target.indeterminate = false;
      document.querySelectorAll('#disp-orders-tbody .disp-row-chk').forEach((c) => {
        c.checked = checked;
        const oid = Number(c.dataset.chkId);
        if (checked) st.selectedIds.add(oid);
        else st.selectedIds.delete(oid);
      });
      updateBatchBar();
    });
    $('#btn-batch-approve')?.addEventListener('click', () => handleBatchAction('approve'));
    $('#btn-batch-dispatch')?.addEventListener('click', () => handleBatchAction('dispatch'));
    $('#btn-batch-revoke')?.addEventListener('click', () => handleBatchAction('revoke'));
    $('#btn-batch-clear')?.addEventListener('click', () => {
      st.selectedIds.clear();
      const chkAll = $('#disp-chk-all');
      if (chkAll) {
        chkAll.checked = false;
        chkAll.indeterminate = false;
      }
      document.querySelectorAll('#disp-orders-tbody .disp-row-chk').forEach((c) => { c.checked = false; });
      updateBatchBar();
    });

    document.querySelectorAll('[data-disp-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        const tab = b.dataset.dispTab;
        document.querySelectorAll('[data-disp-tab]').forEach((x) => x.classList.toggle('active', x === b));
        $('#disp-panel-devices').hidden = tab !== 'devices';
        $('#disp-panel-audits').hidden = tab !== 'audits';
      });
    });

    const closeCreate = () => { $('#disp-create-modal').hidden = true; };
    $('#btn-disp-new')?.addEventListener('click', () => {
      $('#disp-create-modal').hidden = false;
      syncNewDeviceDefaults();
    });
    $('#disp-create-close')?.addEventListener('click', closeCreate);
    $('#disp-create-cancel')?.addEventListener('click', closeCreate);
    $('#disp-create-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const subBtn = $('#disp-create-submit');
      if (subBtn) subBtn.disabled = true;
      try {
        const payload = Object.fromEntries(new FormData(ev.target).entries());
        payload.status = 'pending_approval';
        payload.source_module = 'MANUAL';
        payload.actor = $('#disp-cfg-form')?.elements?.namedItem('operator_default')?.value || '值班调度员';
        await apiPost('/api/dispatch/orders', payload);
        closeCreate();
        notify('控制指令草案已提交至审批队列');
        await load();
      } catch (err) {
        notify(err.message || '创建失败', true);
      } finally {
        if (subBtn) subBtn.disabled = false;
      }
    });

    /** 兼容非 HTTPS 局域网 HTTP 与模态 dialog（Top Layer）的统一剪贴板写入。 */
    const safeCopyText = async (value) => {
      const text = String(value ?? '');
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
          await navigator.clipboard.writeText(text);
          return;
        } catch { /* 回退至同步选区复制，兼容非安全上下文或权限限制 */ }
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
      try { copied = document.execCommand('copy') || copied; } catch { /* 忽略同步复制异常 */ }
      document.removeEventListener('copy', onCopy);
      textarea.remove();
      if (!copied) {
        throw new Error('浏览器拒绝访问剪贴板，请使用 Ctrl+C 手动复制');
      }
    };

    const closePkg = () => { $('#disp-pkg-modal').hidden = true; };
    $('#disp-pkg-close')?.addEventListener('click', closePkg);
    $('#disp-pkg-copy')?.addEventListener('click', async () => {
      if (!st.previewPkg) return;
      try {
        await safeCopyText(JSON.stringify(st.previewPkg, null, 2));
        notify('控制协议 JSON 已复制到剪贴板');
      } catch {
        notify('剪贴板受限，请直接点击「下载 .json」', true);
      }
    });
    $('#disp-pkg-download')?.addEventListener('click', async () => {
      if (!st.previewPkg) return;
      const text = JSON.stringify(st.previewPkg, null, 2);
      const filename = `pas-dispatch-order-${st.previewOrderId || 'pkg'}.json`;
      if (typeof window.scadaExportFile === 'function') {
        const res = await window.scadaExportFile({ title: '导出调度控制报文 JSON', filename, content: text, mimeType: 'application/json;charset=utf-8' });
        if (res && !res.cancelled) notify(res.mode === 'server' ? `已保存到 ${res.relative_path}` : `已导出指令 #${st.previewOrderId} 控制报文`);
        return;
      }
      const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      notify(`已下载指令 #${st.previewOrderId} 控制报文`);
    });

    $('#disp-confirm-cancel')?.addEventListener('click', closeConfirm);
    $('#disp-confirm-ok')?.addEventListener('click', () => { if (st.pendingConfirm) st.pendingConfirm(); });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { closeConfirm(); closeCreate(); closePkg(); }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    window.PAS_THEME?.applyTheme?.(localStorage.getItem('pas_se_theme') || 'ethereal-aurora');
    applyLang(st.lang);
    bind();
    load();
  });
})();
