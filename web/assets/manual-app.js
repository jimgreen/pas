/* PAS 软件说明书站内阅读器：同源加载离线说明书 + 左侧联动目录 + 搜索定位 + 截图放大灯箱 + HTML/PDF 导出 */
(() => {
  'use strict';

  const I18N = {
    'zh-CN': {
      'brand.subtitle': '在线分析平台', 'nav.screen': '运行大屏', 'nav.summary': '功能概要',
      'nav.analysis': '分析功能', 'nav.ops': '运行管理',
      'nav.se': '状态估计 SE', 'nav.lf': '潮流分析 LF', 'nav.ca': '静态安全 CA', 'nav.ew': '态势预警 EW',
      'nav.runs': '运行历史', 'nav.settings': '系统设置', 'nav.manual': '软件说明书',
      'service.online': 'Web 在线',
      'title.manual': '软件说明书',
      'toc.title': '目录与示例导航',
      'ph.search': '搜索功能、公式或示例…',
      'action.dl_pdf': '下载 PDF',
      'action.dl_html': '下载 HTML',
      'action.open_raw': '独立阅览',
      'action.print': '打印',
      'msg.pdf_gen': '正在生成高清 A4 矢量 PDF，请稍候…',
      'msg.html_gen': '正在打包离线单文件 HTML（含全部内嵌截图）…',
    },
    'en-US': {
      'brand.subtitle': 'Online Analysis', 'nav.screen': 'Operations Wall', 'nav.summary': 'Feature Summary',
      'nav.analysis': 'Analysis', 'nav.ops': 'Operations',
      'nav.se': 'State Estimation SE', 'nav.lf': 'Load Flow LF', 'nav.ca': 'Security CA', 'nav.ew': 'Early Warning EW',
      'nav.runs': 'Runs', 'nav.settings': 'Settings', 'nav.manual': 'User Manual',
      'service.online': 'Web Online',
      'title.manual': 'User Manual',
      'toc.title': 'Contents & Tutorials',
      'ph.search': 'Search features, formulas, tutorials…',
      'action.dl_pdf': 'Download PDF',
      'action.dl_html': 'Download HTML',
      'action.open_raw': 'Standalone View',
      'action.print': 'Print',
      'msg.pdf_gen': 'Preparing A4 vector PDF, please wait…',
      'msg.html_gen': 'Packaging standalone HTML with embedded screenshots…',
    },
    'ru-RU': {
      'brand.subtitle': 'Онлайн-анализ', 'nav.screen': 'Главный экран', 'nav.summary': 'Обзор функций',
      'nav.analysis': 'Анализ', 'nav.ops': 'Управление',
      'nav.se': 'Оценка сост. SE', 'nav.lf': 'Потоки LF', 'nav.ca': 'Надежность CA', 'nav.ew': 'Прогноз EW',
      'nav.runs': 'Запуски', 'nav.settings': 'Настройки', 'nav.manual': 'Руководство',
      'service.online': 'Веб онлайн',
      'title.manual': 'Руководство',
      'toc.title': 'Оглавление и примеры',
      'ph.search': 'Поиск разделов и примеров…',
      'action.dl_pdf': 'Скачать PDF',
      'action.dl_html': 'Скачать HTML',
      'action.open_raw': 'Отдельно',
      'action.print': 'Печать',
      'msg.pdf_gen': 'Подготовка PDF A4, подождите…',
      'msg.html_gen': 'Сборка автономного HTML с иллюстрациями…',
    },
  };

  const st = {
    lang: localStorage.getItem('pas_se_lang') || 'zh-CN',
    theme: localStorage.getItem('pas_se_theme') || 'ethereal-aurora',
    tocItems: [],
  };

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const t = (k) => (I18N[st.lang] || I18N['zh-CN'])[k] ?? I18N['zh-CN'][k] ?? k;

  let noticeTimer = null;
  function notify(msg, isErr = false) {
    const el = $('#notice');
    if (!el) return;
    el.textContent = msg;
    el.className = `notice ${isErr ? 'error' : 'ok'}`;
    el.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { el.hidden = true; }, isErr ? 5500 : 3500);
  }

  function applyTheme(theme) {
    if (window.PAS_THEME?.applyTheme) {
      st.theme = window.PAS_THEME.applyTheme(theme);
    } else {
      st.theme = theme || 'minimalist-light';
      document.documentElement.dataset.theme = st.theme;
      localStorage.setItem('pas_se_theme', st.theme);
    }
    if ($('#theme-select')) $('#theme-select').value = st.theme;
  }

  function applyLang(lang) {
    st.lang = I18N[lang] ? lang : 'zh-CN';
    document.documentElement.lang = st.lang;
    localStorage.setItem('pas_se_lang', st.lang);
    if ($('#lang-select')) $('#lang-select').value = st.lang;
    $$('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    $$('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
    if (window.PAS_THEME?.populateSelect && $('#theme-select')) {
      window.PAS_THEME.populateSelect($('#theme-select'), st.lang);
    }
  }

  function openLightbox(src, caption) {
    const lb = $('#manual-lightbox');
    const img = $('#manual-lb-img');
    const cap = $('#manual-lb-cap');
    if (!lb || !img) return;
    img.src = src;
    img.alt = caption || '';
    if (cap) cap.textContent = caption || '';
    lb.hidden = false;
  }

  function closeLightbox() {
    const lb = $('#manual-lightbox');
    if (lb) lb.hidden = true;
  }

  function buildToc(host) {
    const list = $('#manual-toc-list');
    if (!list || !host) return;
    const headings = Array.from(host.querySelectorAll('h2, h3, .doc-tutorial-hd'));
    st.tocItems = [];
    list.innerHTML = '';
    let autoId = 1;
    headings.forEach((h) => {
      if (h.closest('.doc-toc')) return;
      if (!h.id) h.id = `man-hd-${autoId++}`;
      const isH2 = h.tagName === 'H2';
      const isTut = h.classList.contains('doc-tutorial-hd');
      const rawTxt = h.textContent.replace(/\s+/g, ' ').trim();
      const a = document.createElement('a');
      a.href = `#${h.id}`;
      a.className = `manual-toc-item ${isH2 ? 'lv-2' : (isTut ? 'lv-tut' : 'lv-3')}`;
      a.textContent = rawTxt;
      a.title = rawTxt;
      a.dataset.targetId = h.id;
      a.addEventListener('click', (ev) => {
        ev.preventDefault();
        h.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setActiveToc(h.id);
      });
      list.appendChild(a);
      st.tocItems.push({ id: h.id, el: h, link: a, text: rawTxt.toLowerCase() });
    });
    if ($('#manual-toc-count')) $('#manual-toc-count').textContent = String(st.tocItems.length);
    if (st.tocItems.length) setActiveToc(st.tocItems[0].id);

    const pane = $('#manual-reader-pane');
    if (pane && typeof IntersectionObserver !== 'undefined') {
      const io = new IntersectionObserver((entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length) setActiveToc(visible[0].target.id);
      }, { root: pane, rootMargin: '-8% 0px -72% 0px', threshold: 0.01 });
      st.tocItems.forEach((it) => io.observe(it.el));
    }
  }

  function setActiveToc(id) {
    st.tocItems.forEach((it) => {
      it.link.classList.toggle('is-active', it.id === id);
    });
  }

  function filterManual(qRaw) {
    const q = String(qRaw || '').trim().toLowerCase();
    const host = $('#manual-content-host');
    if (!host) return;
    let firstMatch = null;
    st.tocItems.forEach((it) => {
      const sec = it.el.closest('section.doc-sec');
      const secMatch = !q || it.text.includes(q) || (sec && sec.textContent.toLowerCase().includes(q));
      it.link.hidden = !secMatch;
      if (secMatch && !firstMatch && q && it.text.includes(q)) firstMatch = it;
    });
    host.querySelectorAll('section.doc-sec').forEach((sec) => {
      const ok = !q || sec.textContent.toLowerCase().includes(q);
      sec.classList.toggle('is-search-dim', !ok);
    });
    if (firstMatch) {
      firstMatch.el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveToc(firstMatch.id);
    }
  }

  async function loadManual() {
    const host = $('#manual-content-host');
    if (!host) return;
    try {
      const resp = await fetch('/docs/pas-software-manual.html', { cache: 'no-cache' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const htmlText = await resp.text();
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlText, 'text/html');
      const root = doc.getElementById('pas-manual-root') || doc.body;
      // 规范化图片相对路径为 /docs/...
      root.querySelectorAll('img').forEach((img) => {
        const rawSrc = img.getAttribute('src') || '';
        if (rawSrc && !rawSrc.startsWith('http') && !rawSrc.startsWith('/') && !rawSrc.startsWith('data:')) {
          img.setAttribute('src', `/docs/${rawSrc}`);
        }
        img.loading = 'lazy';
        img.style.cursor = 'zoom-in';
      });
      host.innerHTML = '';
      host.appendChild(document.importNode(root, true));

      // 绑定所有截图点击放大预览
      host.querySelectorAll('figure.doc-shot img').forEach((img) => {
        const cap = img.closest('figure')?.querySelector('figcaption')?.textContent?.trim() || img.alt || '';
        img.addEventListener('click', () => openLightbox(img.src, cap));
      });

      // 站内目录链接改为平滑滚动
      host.querySelectorAll('.doc-toc a[href^="#"]').forEach((a) => {
        a.addEventListener('click', (ev) => {
          ev.preventDefault();
          const target = host.querySelector(a.getAttribute('href'));
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });

      const secCnt = host.querySelectorAll('section.doc-sec').length;
      const imgCnt = host.querySelectorAll('figure.doc-shot img').length;
      const tutCnt = host.querySelectorAll('.doc-tutorial').length;
      if ($('#manual-meta-stats')) {
        $('#manual-meta-stats').textContent = `A4 打印版 · ${secCnt} 章 · ${imgCnt} 张实景截图 · ${tutCnt} 个实战教学`;
      }
      buildToc(host);
    } catch (err) {
      host.innerHTML = `<div class="se-empty">说明书加载失败：${err.message}</div>`;
    }
  }

  function bind() {
    $('#theme-select')?.addEventListener('change', (e) => applyTheme(e.target.value));
    $('#lang-select')?.addEventListener('change', (e) => applyLang(e.target.value));
    $('#btn-print-manual')?.addEventListener('click', () => {
      const w = window.open('/docs/pas-software-manual.html', '_blank', 'noopener');
      if (w) {
        w.addEventListener('load', () => { try { w.print(); } catch { /* ignore */ } });
      } else {
        window.print();
      }
    });
    $('#btn-dl-pdf')?.addEventListener('click', () => notify(t('msg.pdf_gen')));
    $('#btn-dl-html')?.addEventListener('click', () => notify(t('msg.html_gen')));
    $('#manual-search')?.addEventListener('input', (e) => filterManual(e.target.value));
    $('#manual-lb-close')?.addEventListener('click', closeLightbox);
    $('#manual-lightbox')?.addEventListener('click', (e) => {
      if (e.target === $('#manual-lightbox')) closeLightbox();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeLightbox();
    });
  }

  applyTheme(st.theme);
  applyLang(st.lang);
  bind();
  loadManual();

  // 更新服务状态指示灯
  fetch('/api/health?lite=1').then((r) => r.json()).then((j) => {
    if (j?.ok && $('#service-dot')) $('#service-dot').className = 'status-dot ok';
  }).catch(() => {});
})();
