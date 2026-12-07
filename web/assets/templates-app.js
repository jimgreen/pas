/* 多历史典型日模板库与离线实操演练工作台（含交互式悬浮曲线 + 智能异日对比） */
(() => {
  'use strict';

  const I18N = {
    'zh-CN': {
      'brand.sub': '在线分析平台',
      'title.templates': '历史典型日模板库',
      'action.discover': '挖掘历史典型日',
      'action.capture': '沉淀当前断面',
      'action.import': '导入 JSON',
      'action.restore_live': '恢复实时在线',
      'panel.list': '极地典型日模板目录',
      'panel.compare': '典型日横向对比与越冬实操演练要点',
      'tag.all': '全部工况',
      'tag.polar_day': '极昼高光伏',
      'tag.polar_night': '极夜低光',
      'tag.blizzard': '暴风雪强风',
      'tag.extreme_cold': '极寒高采暖',
      'tag.custom': '现场断面沉淀',
    },
    'en-US': {
      'brand.sub': 'Online Analysis',
      'title.templates': 'Typical-Day Library',
      'action.discover': 'Mine History',
      'action.capture': 'Capture Live',
      'action.import': 'Import JSON',
      'action.restore_live': 'Restore Live',
      'panel.list': 'Polar Typical-Day Catalog',
      'panel.compare': 'Comparison & Training Guide',
      'tag.all': 'All Scenarios',
      'tag.polar_day': 'Polar Day PV',
      'tag.polar_night': 'Polar Night',
      'tag.blizzard': 'Blizzard Wind',
      'tag.extreme_cold': 'Extreme Cold',
      'tag.custom': 'Live Capture',
    },
    'ru-RU': {
      'brand.sub': 'Онлайн-анализ',
      'title.templates': 'Библиотека типовых суток',
      'action.discover': 'Поиск в истории',
      'action.capture': 'Снимок режима',
      'action.import': 'Импорт JSON',
      'action.restore_live': 'В онлайн',
      'panel.list': 'Каталог полярных режимов',
      'panel.compare': 'Сравнение и тренажёр',
      'tag.all': 'Все режимы',
      'tag.polar_day': 'Полярный день',
      'tag.polar_night': 'Полярная ночь',
      'tag.blizzard': 'Метель / ветер',
      'tag.extreme_cold': 'Экстр. холод',
      'tag.custom': 'Снимок станции',
    },
  };

  const st = {
    lang: localStorage.getItem('pas_se_lang') || 'zh-CN',
    list: [],
    selected: null,
    compareId: null,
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

  /** 带渐变面积、虚线网格、鼠标悬浮十字准线与实时读数浮层的 96 点交互图 */
  function renderChart(host, points) {
    if (!host) return;
    if (!Array.isArray(points) || !points.length) {
      host.innerHTML = '<div class="se-empty">无 96 点时序曲线</div>';
      return;
    }
    const W = Math.max(540, host.clientWidth || 740);
    const H = Math.max(185, host.clientHeight || 215);
    const pad = { l: 44, r: 44, t: 24, b: 22 };
    const iw = W - pad.l - pad.r;
    const ih = H - pad.t - pad.b;
    const loads = points.map((p) => Number(p.load_kw || 0));
    const winds = points.map((p) => Number(p.wind_kw || 0));
    const pvs = points.map((p) => Number(p.pv_kw || 0));
    const temps = points.map((p) => Number(p.ambient_temp_c ?? -18.5));
    const pMax = Math.max(10, ...loads, ...winds, ...pvs) * 1.12;
    const tMin = Math.min(...temps) - 2;
    const tMax = Math.max(...temps) + 2;
    const xOf = (i) => pad.l + (points.length > 1 ? (i / (points.length - 1)) * iw : 0);
    const yP = (v) => pad.t + ih - (Math.max(0, v) / pMax) * ih;
    const yT = (v) => pad.t + ih - ((v - tMin) / Math.max(1, tMax - tMin)) * ih;
    const poly = (arr, yFn) => arr.map((v, i) => `${xOf(i).toFixed(1)},${yFn(v).toFixed(1)}`).join(' ');
    const area = (arr, yFn) => `${pad.l.toFixed(1)},${(pad.t + ih).toFixed(1)} ${poly(arr, yFn)} ${(pad.l + iw).toFixed(1)},${(pad.t + ih).toFixed(1)}`;

    const hGrid = [0.25, 0.5, 0.75, 1.0].map((frac) => {
      const y = (pad.t + ih * (1 - frac)).toFixed(1);
      return `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" stroke="var(--border-color)" stroke-opacity="0.45" stroke-dasharray="3 3"/>
              <text x="${pad.l - 4}" y="${Number(y) + 3}" text-anchor="end" fill="var(--text-secondary)" font-size="9.5">${(pMax * frac).toFixed(0)}</text>`;
    }).join('');

    const xTicks = [0, 24, 48, 72, Math.min(95, points.length - 1)].map((idx) =>
      `<text x="${xOf(idx).toFixed(1)}" y="${H - 5}" text-anchor="middle" fill="var(--text-secondary)" font-size="10">${esc(points[idx]?.time_label || '')}</text>`
    ).join('');

    host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:100%;display:block;cursor:crosshair" id="tpl-svg-chart">
      <defs>
        <linearGradient id="tplGradLoad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f59e0b" stop-opacity="0.26"/><stop offset="100%" stop-color="#f59e0b" stop-opacity="0.01"/></linearGradient>
        <linearGradient id="tplGradPv" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.22"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0.01"/></linearGradient>
      </defs>
      ${hGrid}
      <line x1="${pad.l}" y1="${pad.t}" x2="${pad.l}" y2="${pad.t + ih}" stroke="var(--border-color)"/>
      <line x1="${pad.l}" y1="${pad.t + ih}" x2="${W - pad.r}" y2="${pad.t + ih}" stroke="var(--border-color)"/>
      <polygon fill="url(#tplGradLoad)" points="${area(loads, yP)}"/>
      <polygon fill="url(#tplGradPv)" points="${area(pvs, yP)}"/>
      <polyline fill="none" stroke="#f59e0b" stroke-width="2" points="${poly(loads, yP)}"/>
      <polyline fill="none" stroke="#22c55e" stroke-width="1.9" points="${poly(winds, yP)}"/>
      <polyline fill="none" stroke="#38bdf8" stroke-width="1.9" points="${poly(pvs, yP)}"/>
      <polyline fill="none" stroke="#a855f7" stroke-width="1.5" stroke-dasharray="4 3" points="${poly(temps, yT)}"/>
      <line id="tpl-svg-cross" x1="0" y1="${pad.t}" x2="0" y2="${pad.t + ih}" stroke="var(--accent)" stroke-width="1" stroke-dasharray="3 2" visibility="hidden"/>
      <circle id="tpl-svg-dot" cx="0" cy="0" r="3.5" fill="#f59e0b" stroke="#ffffff" stroke-width="1.2" visibility="hidden"/>
      <text x="${pad.l}" y="14" fill="#f59e0b" font-size="10.5" font-weight="700">━ 负荷(kW)</text>
      <text x="${pad.l + 78}" y="14" fill="#22c55e" font-size="10.5" font-weight="700">━ 风电(kW)</text>
      <text x="${pad.l + 154}" y="14" fill="#38bdf8" font-size="10.5" font-weight="700">━ 光伏(kW)</text>
      <text x="${pad.l + 230}" y="14" fill="#a855f7" font-size="10.5" font-weight="700">┅ 气温(℃)</text>
      <text x="${W - 4}" y="${pad.t + 8}" text-anchor="end" fill="#a855f7" font-size="10">${tMax.toFixed(0)}℃</text>
      <text x="${W - 4}" y="${pad.t + ih}" text-anchor="end" fill="#a855f7" font-size="10">${tMin.toFixed(0)}℃</text>
      ${xTicks}
    </svg><div class="tpl-chart-tip tabular" id="tpl-chart-tip" hidden></div>`;

    const svg = host.querySelector('#tpl-svg-chart');
    const cross = host.querySelector('#tpl-svg-cross');
    const dot = host.querySelector('#tpl-svg-dot');
    const tip = host.querySelector('#tpl-chart-tip');
    if (svg && cross && dot && tip) {
      svg.addEventListener('mousemove', (ev) => {
        const rect = svg.getBoundingClientRect();
        const relX = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * W;
        const frac = Math.max(0, Math.min(1, (relX - pad.l) / Math.max(1, iw)));
        const idx = Math.round(frac * (points.length - 1));
        const p = points[idx];
        if (!p) return;
        const cx = xOf(idx).toFixed(1);
        const cy = yP(Number(p.load_kw || 0)).toFixed(1);
        cross.setAttribute('x1', cx);
        cross.setAttribute('x2', cx);
        cross.setAttribute('visibility', 'visible');
        dot.setAttribute('cx', cx);
        dot.setAttribute('cy', cy);
        dot.setAttribute('visibility', 'visible');
        tip.innerHTML = [
          `<span class="tpl-tip-seg"><strong>${esc(p.time_label)} (#${idx})</strong></span>`,
          `<span class="tpl-tip-seg">负荷 <b style="color:#f59e0b">${fmt(p.load_kw, 1)}kW</b></span>`,
          `<span class="tpl-tip-seg">风 <b style="color:#22c55e">${fmt(p.wind_kw, 1)}kW</b></span>`,
          `<span class="tpl-tip-seg">光 <b style="color:#38bdf8">${fmt(p.pv_kw, 1)}kW</b></span>`,
          `<span class="tpl-tip-seg">温 <b style="color:#a855f7">${fmt(p.ambient_temp_c, 1)}℃</b></span>`,
          `<span class="tpl-tip-seg">风速 ${fmt(p.wind_speed_ms, 1)}m/s</span>`,
        ].join('');
        tip.hidden = false;
      });
      svg.addEventListener('mouseleave', () => {
        cross.setAttribute('visibility', 'hidden');
        dot.setAttribute('visibility', 'hidden');
        tip.hidden = true;
      });
    }
  }

  function renderCompare() {
    const a = st.selected;
    // 自动避开自己和自己对比，优先选择不同工况的另一套模板
    let b = st.list.find((x) => x.template_id === Number(st.compareId));
    if (!b || (a && b.template_id === a.template_id && st.list.length > 1)) {
      b = st.list.find((x) => x.template_id !== a?.template_id && x.tag !== a?.tag)
        || st.list.find((x) => x.template_id !== a?.template_id)
        || a;
      if (b) {
        st.compareId = b.template_id;
        if ($('#tpl-compare-b')) $('#tpl-compare-b').value = String(b.template_id);
      }
    }
    if ($('#tpl-cmp-th-a')) $('#tpl-cmp-th-a').textContent = a ? a.name.slice(0, 14) : '当前模板';
    if ($('#tpl-cmp-th-b')) $('#tpl-cmp-th-b').textContent = b ? b.name.slice(0, 14) : '对比模板';
    const tb = $('#tpl-cmp-tbody');
    if (!tb || !a) return;
    const sa = a.summary || {};
    const sb = (b || a).summary || {};
    const rows = [
      ['峰值负荷 (kW)', sa.load_peak_kw, sb.load_peak_kw],
      ['平均负荷 (kW)', sa.load_avg_kw, sb.load_avg_kw],
      ['风电峰值 (kW)', sa.wind_peak_kw, sb.wind_peak_kw],
      ['光伏峰值 (kW)', sa.pv_peak_kw, sb.pv_peak_kw],
      ['最大辐照 (W/m²)', sa.max_irr_wm2, sb.max_irr_wm2],
      ['最大风速 (m/s)', sa.max_wind_ms, sb.max_wind_ms],
      ['最低气温 (℃)', sa.min_temp_c, sb.min_temp_c],
    ];
    tb.innerHTML = rows.map(([lbl, va, vb]) => {
      const diff = (va != null && vb != null) ? Number(va) - Number(vb) : null;
      return `<tr>
        <td>${esc(lbl)}</td>
        <td class="tabular"><strong>${fmt(va, 1)}</strong></td>
        <td class="tabular">${fmt(vb, 1)}</td>
        <td class="tabular" style="color:${diff == null ? 'var(--text-secondary)' : (diff >= 0 ? 'var(--sem-warn)' : 'var(--sem-ok)')}">${diff == null ? '—' : `${diff >= 0 ? '+' : ''}${diff.toFixed(1)}`}</td>
      </tr>`;
    }).join('');
  }

  async function selectTemplate(tid) {
    const seq = ++st.reqSeq;
    try {
      const tpl = await apiGet(`/api/templates/${tid}`);
      if (seq !== st.reqSeq) return;
      st.selected = tpl;
      $('#btn-tpl-replay').disabled = false;
      $('#btn-tpl-export').disabled = false;
      $('#btn-tpl-delete').disabled = false;
      $('#tpl-detail-title').textContent = (tpl.date_label && !String(tpl.name || '').includes(tpl.date_label))
        ? `${tpl.name}（${tpl.date_label}）`
        : String(tpl.name || '—');
      const basis = tpl.summary?.data_basis;
      $('#tpl-detail-src').textContent = tpl.source_type === 'forecast_history'
        ? `${basis || '历史实测'} (${tpl.raw_sample_points}点)`
        : (tpl.source_type === 'imported' ? '离线导入 JSON' : '现场实时断面');
      $('#tpl-detail-notes').textContent = tpl.training_notes || '暂无专项演练指导要点，可直接载入 EW 开展全网 96 点电-氢-热推演。';
      const s = tpl.summary || {};
      $('#tpl-detail-chips').innerHTML = `
        <div class="pas-stat-chip"><span>峰值负荷</span><strong class="tabular">${fmt(s.load_peak_kw, 1)} kW</strong></div>
        <div class="pas-stat-chip"><span>风电 / 光伏峰值</span><strong class="tabular">${fmt(s.wind_peak_kw, 1)} / ${fmt(s.pv_peak_kw, 1)} kW</strong></div>
        <div class="pas-stat-chip"><span>最大辐照</span><strong class="tabular">${fmt(s.max_irr_wm2, 0)} W/m²</strong></div>
        <div class="pas-stat-chip"><span>最大风速</span><strong class="tabular">${fmt(s.max_wind_ms, 1)} m/s</strong></div>
        <div class="pas-stat-chip"><span>最低气温</span><strong class="tabular">${fmt(s.min_temp_c, 1)} ℃</strong></div>`;
      renderChart($('#tpl-chart-host'), tpl.points || []);
      renderList();
      renderCompare();
    } catch (err) {
      if (seq === st.reqSeq) notify(err.message || '读取模板详情失败', true);
    }
  }

  function renderList() {
    const host = $('#tpl-list');
    if (!host) return;
    $('#tpl-count-pill').textContent = `${st.list.length} 模板`;
    $('#tpl-list-meta').textContent = `${st.list.filter((x) => x.source_type === 'forecast_history').length} 历史挖掘 · ${st.list.filter((x) => x.source_type !== 'forecast_history').length} 自定义`;
    if (!st.list.length) {
      host.innerHTML = '<div class="se-empty">暂无模板，请点击「挖掘历史典型日」或「沉淀当前断面」</div>';
      return;
    }
    host.innerHTML = st.list.map((it) => {
      const s = it.summary || {};
      const active = st.selected?.template_id === it.template_id;
      const pillCls = it.tag === 'blizzard' ? 'bad' : (it.tag === 'polar_night' || it.tag === 'extreme_cold' ? 'warn' : (it.tag === 'polar_day' ? 'ok' : 'accent'));
      return `<div class="tpl-card ${active ? 'is-active' : ''}" data-tpl-id="${it.template_id}">
        <div class="tpl-card-head">
          <strong>${esc(it.name)}</strong>
          <span class="se-pill ${pillCls}">${esc(it.tag_label || it.tag)}</span>
        </div>
        <div class="tpl-card-meta tabular se-muted">
          <span>峰荷 ${fmt(s.load_peak_kw, 1)}kW · 风光 ${fmt(s.ren_peak_kw, 1)}kW</span>
          <span>${fmt(s.min_temp_c, 1)}℃ · ${fmt(s.max_wind_ms, 1)}m/s</span>
        </div>
      </div>`;
    }).join('');
    host.querySelectorAll('[data-tpl-id]').forEach((card) => {
      card.addEventListener('click', () => selectTemplate(Number(card.dataset.tplId)));
    });

    const cmpSel = $('#tpl-compare-b');
    if (cmpSel) {
      cmpSel.innerHTML = st.list.map((it) => `<option value="${it.template_id}">${esc(it.name)}</option>`).join('');
      if (st.compareId && st.list.some((x) => x.template_id === Number(st.compareId))) {
        cmpSel.value = String(st.compareId);
      }
    }
  }

  async function loadList(keepSelected = true) {
    try {
      const tag = $('#tpl-tag-filter')?.value || 'all';
      const items = await apiGet(`/api/templates?tag=${encodeURIComponent(tag)}&auto_discover=1`);
      st.list = Array.isArray(items) ? items : [];
      renderList();
      if (st.list.length) {
        const targetId = (keepSelected && st.selected && st.list.some((x) => x.template_id === st.selected.template_id))
          ? st.selected.template_id
          : st.list[0].template_id;
        await selectTemplate(targetId);
      } else {
        st.selected = null;
        $('#btn-tpl-replay').disabled = true;
        $('#btn-tpl-export').disabled = true;
        $('#btn-tpl-delete').disabled = true;
      }
    } catch (err) {
      notify(err.message || '加载模板库失败', true);
    }
  }

  function bind() {
    $('#theme-select')?.addEventListener('change', (e) => window.PAS_THEME?.applyTheme?.(e.target.value));
    $('#lang-select')?.addEventListener('change', (e) => applyLang(e.target.value));
    $('#tpl-tag-filter')?.addEventListener('change', () => loadList(false));
    $('#tpl-compare-b')?.addEventListener('change', (e) => {
      st.compareId = Number(e.target.value);
      renderCompare();
    });

    $('#btn-tpl-discover')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      btn.disabled = true;
      try {
        notify('正在按最新预测批次扫描秦岭站全部历史气象/出力极值日…');
        const res = await apiPost('/api/templates/discover', { force: true });
        notify(`已挖掘更新 ${res.discovered} 个真实极地典型日模板`);
        await loadList(false);
      } catch (err) {
        notify(err.message || '挖掘失败', true);
      } finally {
        btn.disabled = false;
      }
    });

    const closeCap = () => { $('#tpl-capture-modal').hidden = true; };
    $('#btn-tpl-capture')?.addEventListener('click', () => { $('#tpl-capture-modal').hidden = false; });
    $('#tpl-cap-close')?.addEventListener('click', closeCap);
    $('#tpl-cap-cancel')?.addEventListener('click', closeCap);
    $('#tpl-capture-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        const payload = Object.fromEntries(new FormData(ev.target).entries());
        const tpl = await apiPost('/api/templates/capture', payload);
        closeCap();
        ev.target.reset();
        notify(`已沉淀模板：${tpl.name}`);
        await loadList(false);
        await selectTemplate(tpl.template_id);
      } catch (err) {
        notify(err.message || '沉淀当前断面失败', true);
      }
    });

    $('#btn-tpl-import')?.addEventListener('click', () => $('#tpl-import-file')?.click());
    $('#tpl-import-file')?.addEventListener('change', async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      try {
        const obj = JSON.parse(await file.text());
        const tpl = await apiPost('/api/templates/import', obj);
        notify(`已导入离线模板：${tpl.name}`);
        await loadList(false);
        await selectTemplate(tpl.template_id);
      } catch (err) {
        notify(err.message || 'JSON 导入失败', true);
      } finally {
        ev.target.value = '';
      }
    });

    $('#btn-tpl-replay')?.addEventListener('click', async (ev) => {
      if (!st.selected) return;
      const btn = ev.currentTarget;
      btn.disabled = true;
      try {
        notify(`正在载入「${st.selected.name}」执行 EW 96 点离线演练…`);
        const res = await apiPost(`/api/templates/${st.selected.template_id}/replay`, {});
        const lat = res.home?.latest || {};
        $('#tpl-replay-meta').textContent = `🔒 演练锁保护中：${st.selected.name} · EW #${res.ew_run_id}`;
        const banner = $('#tpl-replay-banner');
        banner.hidden = false;
        banner.innerHTML = `离线演练已加锁保护（EW #${res.ew_run_id}，后台调度不会覆盖）：纯电储 <strong>${fmt(lat.green_survival_hours, 2)}h</strong> · 电-氢 <strong>${fmt(lat.green_survival_with_h2_hours, 2)}h</strong> · CHP <strong>${fmt(lat.chp_survival_hours, 2)}h</strong> · 评分 <strong>${fmt(lat.security_score, 1)}</strong>`;
        notify('离线演练计算完成且已开启演练保护锁');
      } catch (err) {
        notify(err.message || '离线演练失败', true);
      } finally {
        btn.disabled = false;
      }
    });

    $('#btn-tpl-live')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      btn.disabled = true;
      try {
        notify('正在解除演练保护锁并恢复实时在线预测库…');
        const res = await apiPost('/api/ew/run', { source: 'restore_live' });
        $('#tpl-replay-meta').textContent = `已恢复实时在线 · EW #${res.ew_run_id ?? ''}`;
        $('#tpl-replay-banner').hidden = true;
        notify('已解锁并恢复秦岭站实时在线预测源');
      } catch (err) {
        notify(err.message || '恢复实时失败', true);
      } finally {
        btn.disabled = false;
      }
    });

    $('#btn-tpl-export')?.addEventListener('click', async () => {
      if (!st.selected) return;
      try {
        const pkg = await apiGet(`/api/templates/${st.selected.template_id}/export`);
        const text = JSON.stringify(pkg, null, 2);
        const filename = `pas-typical-day-${st.selected.template_id}.json`;
        if (typeof window.scadaExportFile === 'function') {
          const res = await window.scadaExportFile({ title: '导出典型日 JSON 模板包', filename, content: text, mimeType: 'application/json;charset=utf-8' });
          if (res && !res.cancelled) notify(res.mode === 'server' ? `已保存到 ${res.relative_path}` : '已导出典型日 JSON 模板包');
          return;
        }
        const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        notify('已导出典型日 JSON 模板包');
      } catch (err) {
        notify(err.message || '导出失败', true);
      }
    });

    const closeDel = () => { $('#tpl-del-modal').hidden = true; };
    $('#btn-tpl-delete')?.addEventListener('click', () => {
      if (!st.selected) return;
      $('#tpl-del-msg').innerHTML = `确认永久删除典型日模板「<strong>${esc(st.selected.name)}</strong>」？删除后无法撤销。`;
      $('#tpl-del-modal').hidden = false;
      $('#tpl-del-cancel')?.focus();
    });
    $('#tpl-del-cancel')?.addEventListener('click', closeDel);
    $('#tpl-del-ok')?.addEventListener('click', async () => {
      if (!st.selected) return;
      const tid = st.selected.template_id;
      closeDel();
      try {
        await apiPost(`/api/templates/${tid}/delete`, {});
        notify('模板已删除');
        st.selected = null;
        await loadList(false);
      } catch (err) {
        notify(err.message || '删除失败', true);
      }
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { closeCap(); closeDel(); }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    window.PAS_THEME?.applyTheme?.(localStorage.getItem('pas_se_theme') || 'ethereal-aurora');
    applyLang(st.lang);
    bind();
    loadList();
  });
})();
