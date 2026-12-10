/**
 * R-34 IPTV — Main App Controller
 */
(() => {
  const state = {
    view: 'home', // home | live | movies | series | favorites | history
    catalog: [],
    activeSubName: 'الباقة التجريبية 4K (جاهزة للاختبار)',
    activeCategory: 'الكل',
    activeFavFolder: 'الكل',
    only4KFilter: false,
    searchTypeFilter: 'all'
  };

  function toast(msg) {
    const stack = document.getElementById('toastStack');
    const div = document.createElement('div');
    div.className = 'toast';
    div.textContent = msg;
    stack.appendChild(div);
    setTimeout(() => div.remove(), 3600);
  }
  window.R34Toast = toast;

  function escapeHtml(str = '') {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function updateSidebarBadges() {
    const liveCount = state.catalog.filter((i) => i.type === 'live').length;
    const movCount = state.catalog.filter((i) => i.type === 'movie').length;
    const serCount = state.catalog.filter((i) => i.type === 'series').length;
    const favCount = window.R34Vault.getFavorites().length;

    document.getElementById('badgeLive').textContent = liveCount;
    document.getElementById('badgeMovies').textContent = movCount;
    document.getElementById('badgeSeries').textContent = serCount;
    document.getElementById('badgeFav').textContent = favCount;
    document.getElementById('activeSubName').textContent = state.activeSubName;
    document.getElementById('activeSubMeta').textContent = `${state.catalog.length} قناة ومحتوى`;
  }

  function renderCard(item, isFavView = false) {
    const saved = window.R34Vault.isFavorite(item);
    const isPoster = item.type === 'movie' || item.type === 'series';
    const q = (item.quality || 'HD').toUpperCase();
    const qClass = (q === '4K' || q === 'UHD') ? 'uhd' : (q === 'FHD' ? 'fhd' : '');
    const initials = (item.name || 'R34').slice(0, 6);

    const card = document.createElement('div');
    card.className = 'media-card';
    card.tabIndex = 0;

    card.innerHTML = `
      <div class="card-thumb ${isPoster ? 'poster' : ''}">
        ${item.logo
          ? `<img src="${escapeHtml(item.logo)}" alt="${escapeHtml(item.name)}" loading="lazy" onerror="this.remove()">`
          : `<div class="thumb-fallback">${escapeHtml(initials)}</div>`}
        <span class="quality-tag ${qClass}">${escapeHtml(q)}</span>
        <button class="fav-heart-btn ${saved ? 'saved' : ''}" title="حفظ في المفضلة الدائمة">${saved ? '❤' : '♡'}</button>
      </div>
      <div class="card-body">
        <div class="card-title">${escapeHtml(item.name)}</div>
        <div class="card-sub">${escapeHtml(item.category || 'عام')} ${item.type === 'series' ? '• مسلسل' : item.type === 'movie' ? '• فيلم' : '• بث مباشر'}</div>
        ${isFavView ? `
          <span class="relink-badge ${item.relinked ? 'ok' : 'cached'}">${item.relinked ? '✓' : '★'} ${escapeHtml(item.relinkLabel || '')}</span>
          <select class="ctrl-select fav-folder-sel" style="margin-top:6px;padding:4px 8px;font-size:11px" title="نقل إلى مجلد">
            ${window.R34Vault.getFolders().map((fl) => `<option value="${escapeHtml(fl)}" ${(item.folder || 'الكل') === fl ? 'selected' : ''}>📁 ${escapeHtml(fl)}</option>`).join('')}
          </select>
        ` : ''}
      </div>
    `;

    const folderSel = card.querySelector('.fav-folder-sel');
    if (folderSel) {
      folderSel.addEventListener('click', (e) => e.stopPropagation());
      folderSel.addEventListener('change', (e) => {
        e.stopPropagation();
        window.R34Vault.updateFavoriteFolder(item.id, folderSel.value);
        toast(`تم نقل "${item.name}" إلى مجلد "${folderSel.value}"`);
        renderView();
      });
    }

    card.querySelector('.fav-heart-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      const res = window.R34Vault.toggleFavorite(item);
      toast(res.saved
        ? `تم حفظ "${item.name}" في خزنة المفضلة الدائمة`
        : `تمت إزالة "${item.name}" من المفضلة`);
      updateSidebarBadges();
      renderView();
    });

    card.addEventListener('click', () => handleItemClick(item));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleItemClick(item);
    });
    return card;
  }

  async function handleItemClick(item) {
    if (item.type === 'series') {
      openSeriesModal(item);
    } else {
      window.R34Player.open(item);
    }
  }

  async function openSeriesModal(seriesItem) {
    const modal = document.getElementById('seriesModal');
    const titleEl = document.getElementById('seriesModalTitle');
    const bodyEl = document.getElementById('seriesModalBody');
    titleEl.textContent = seriesItem.name;
    bodyEl.innerHTML = '<p style="color:var(--text-muted)">جاري تحميل الحلقات...</p>';
    modal.classList.add('open');

    try {
      const episodes = await window.R34Parser.fetchXtreamSeriesEpisodes(seriesItem);
      if (!episodes.length) {
        if (seriesItem.url) {
          modal.classList.remove('open');
          window.R34Player.open(seriesItem);
          return;
        }
        bodyEl.innerHTML = '<p>لا توجد حلقات متاحة لهذا المسلسل حالياً.</p>';
        return;
      }

      bodyEl.innerHTML = `
        ${seriesItem.plot ? `<p style="color:var(--text-muted);line-height:1.6;margin-bottom:10px">${escapeHtml(seriesItem.plot)}</p>` : ''}
        <div style="display:flex;flex-direction:column;gap:8px" id="epListWrap"></div>
      `;
      const wrap = bodyEl.querySelector('#epListWrap');
      episodes.forEach((ep) => {
        const btn = document.createElement('button');
        btn.className = 'btn';
        btn.style.justifyContent = 'space-between';
        btn.innerHTML = `<span>▶ ${escapeHtml(ep.title)}</span><span style="color:var(--accent)">تشغيل 4K</span>`;
        btn.addEventListener('click', () => {
          modal.classList.remove('open');
          window.R34Player.open({
            ...seriesItem,
            name: `${seriesItem.name} — ${ep.title}`,
            url: ep.url,
            type: 'series'
          });
        });
        wrap.appendChild(btn);
      });
    } catch (err) {
      bodyEl.innerHTML = `<p style="color:var(--danger)">تعذر جلب الحلقات: ${escapeHtml(err.message)}</p>`;
    }
  }

  function renderCategoryBar(items, container) {
    const cats = ['الكل', ...Array.from(new Set(items.map((i) => i.category || 'عام'))).slice(0, 45)];
    if (!cats.includes(state.activeCategory)) state.activeCategory = 'الكل';

    const strip = document.createElement('div');
    strip.className = 'category-strip';
    cats.forEach((c) => {
      const btn = document.createElement('button');
      btn.className = `cat-pill ${state.activeCategory === c ? 'active' : ''}`;
      btn.textContent = c;
      btn.addEventListener('click', () => {
        state.activeCategory = c;
        renderView();
      });
      strip.appendChild(btn);
    });
    container.appendChild(strip);
  }

  function renderView() {
    const area = document.getElementById('contentArea');
    area.innerHTML = '';

    document.querySelectorAll('.nav-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.view === state.view);
    });

    if (state.view === 'home') {
      renderHome(area);
      return;
    }

    if (state.view === 'favorites') {
      renderFavorites(area);
      return;
    }

    if (state.view === 'history') {
      renderHistory(area);
      return;
    }

    const typeMap = { live: 'live', movies: 'movie', series: 'series' };
    const titleMap = { live: '📡 البث المباشر (Live TV)', movies: '🎬 مكتبة الأفلام 4K', series: '📺 المسلسلات والحلقات' };
    const mediaType = typeMap[state.view];

    let items = state.catalog.filter((i) => i.type === mediaType);
    if (state.only4KFilter) {
      items = items.filter((i) => ['4K', 'UHD'].includes((i.quality || '').toUpperCase()));
    }

    const head = document.createElement('div');
    head.className = 'section-head';
    head.innerHTML = `
      <div class="section-title">${titleMap[state.view]} <span style="font-size:14px;color:var(--text-muted)">(${items.length})</span></div>
      <div style="display:flex;gap:8px;align-items:center">
        <button class="btn ${state.only4KFilter ? 'btn-primary' : ''}" id="toggle4KBtn">🔥 فلتر 4K فقط</button>
      </div>
    `;
    area.appendChild(head);
    head.querySelector('#toggle4KBtn').addEventListener('click', () => {
      state.only4KFilter = !state.only4KFilter;
      renderView();
    });

    renderCategoryBar(items, area);

    const filtered = state.activeCategory === 'الكل'
      ? items
      : items.filter((i) => (i.category || 'عام') === state.activeCategory);

    if (!filtered.length) {
      area.innerHTML += `
        <div class="empty-state">
          <h3>لا يوجد محتوى مطابق في هذا القسم</h3>
          <p>يمكنك إضافة اشتراك Xtream Codes أو ملف M3U من زر "إدارة الاشتراكات" بالأعلى.</p>
          <button class="btn btn-primary" onclick="document.getElementById('openSubModalBtn').click()">➕ إضافة اشتراك جديد</button>
        </div>`;
      return;
    }

    const grid = document.createElement('div');
    grid.className = 'media-grid';
    filtered.slice(0, 120).forEach((item) => grid.appendChild(renderCard(item)));
    area.appendChild(grid);
  }

  function renderHome(area) {
    const resolvedFavs = window.R34Vault.resolveFavoritesAgainstCatalog(state.catalog);
    const uhdCount = state.catalog.filter((i) => ['4K', 'UHD'].includes((i.quality || '').toUpperCase())).length;

    const hero = document.createElement('div');
    hero.className = 'hero-banner';
    hero.innerHTML = `
      <div>
        <h2>مرحباً بك في <span style="color:var(--accent)">R-34 IPTV</span> — مشغل المستقبل بدقة 4K</h2>
        <p>بث مباشر، أفلام، ومسلسلات بأقصى سلاسة ودقة 4K، مع بحث ذكي يفهم اللهجة والأخطاء الإملائية، وخزنة مفضلة دائمة تحفظ قنواتك وأفلامك داخل التطبيق وتعيد ربطها تلقائياً عند تجديد اشتراكك دون أن تضيع أبداً.</p>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn btn-primary" id="heroAddSub">➕ ربط اشتراك (Xtream / M3U)</button>
        <button class="btn btn-success" id="heroBackup">💾 نسخ احتياطي للمفضلة</button>
      </div>
    `;
    area.appendChild(hero);
    hero.querySelector('#heroAddSub').addEventListener('click', () => openSubModal());
    hero.querySelector('#heroBackup').addEventListener('click', () => {
      window.R34Vault.exportBackup();
      toast('تم تنزيل نسخة احتياطية من مفضلتك الدائمة');
    });

    const stats = document.createElement('div');
    stats.className = 'stats-grid';
    stats.innerHTML = `
      <div class="stat-card"><div class="stat-label">إجمالي القنوات والمحتوى</div><div class="stat-val">${state.catalog.length}</div></div>
      <div class="stat-card"><div class="stat-label">محتوى بدقة 4K UHD</div><div class="stat-val" style="color:var(--accent)">${uhdCount}</div></div>
      <div class="stat-card"><div class="stat-label">المفضلة المحفوظة بالخزنة</div><div class="stat-val" style="color:var(--success)">${resolvedFavs.length}</div></div>
      <div class="stat-card"><div class="stat-label">حالة حماية المفضلة</div><div class="stat-val" style="font-size:17px;color:var(--success);margin-top:8px">🔒 محمية ومستقلة</div></div>
    `;
    area.appendChild(stats);

    if (resolvedFavs.length) {
      const fHead = document.createElement('div');
      fHead.className = 'section-head';
      fHead.innerHTML = `<div class="section-title">❤️ مفضلتك الدائمة (وصول سريع)</div>`;
      area.appendChild(fHead);
      const fGrid = document.createElement('div');
      fGrid.className = 'media-grid';
      fGrid.style.marginBottom = '26px';
      resolvedFavs.slice(0, 8).forEach((item) => fGrid.appendChild(renderCard(item, true)));
      area.appendChild(fGrid);
    }

    const qHead = document.createElement('div');
    qHead.className = 'section-head';
    qHead.innerHTML = `<div class="section-title">🔥 مختارات 4K الجاهزة للتشغيل</div>`;
    area.appendChild(qHead);

    const grid = document.createElement('div');
    grid.className = 'media-grid';
    state.catalog.slice(0, 12).forEach((item) => grid.appendChild(renderCard(item)));
    area.appendChild(grid);
  }

  function renderFavorites(area) {
    const resolved = window.R34Vault.resolveFavoritesAgainstCatalog(state.catalog);
    const folders = window.R34Vault.getFolders();

    const head = document.createElement('div');
    head.className = 'section-head';
    head.innerHTML = `
      <div>
        <div class="section-title">🔒 خزنة المفضلة الدائمة (${resolved.length})</div>
        <p style="font-size:13px;color:var(--text-muted);margin-top:4px">
          محفوظة محلياً داخل R-34 بشكل مستقل عن الاشتراك — عند تجديد أو تغيير سيرفرك يتم إعادة ربط قنواتك تلقائياً بأعلى جودة متاحة.
        </p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-success" id="favExportBtn">⬇ تصدير نسخة احتياطية</button>
        <button class="btn" id="favImportBtn">⬆ استيراد مفضلة</button>
        <input type="file" id="favImportInput" accept=".json" style="display:none">
      </div>
    `;
    area.appendChild(head);

    head.querySelector('#favExportBtn').addEventListener('click', () => {
      window.R34Vault.exportBackup();
      toast('تم تصدير ملف المفضلة الاحتياطي بنجاح');
    });

    const importInput = head.querySelector('#favImportInput');
    head.querySelector('#favImportBtn').addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const res = window.R34Vault.importBackup(await f.text());
        toast(`تم استيراد ${res.added} عنصر جديد (الإجمالي: ${res.total})`);
        updateSidebarBadges();
        renderView();
      } catch (err) {
        toast(err.message);
      }
    });

    // Folder Filter Strip
    const strip = document.createElement('div');
    strip.className = 'category-strip';
    folders.forEach((f) => {
      const b = document.createElement('button');
      b.className = `cat-pill ${state.activeFavFolder === f ? 'active' : ''}`;
      b.textContent = f;
      b.addEventListener('click', () => {
        state.activeFavFolder = f;
        renderView();
      });
      strip.appendChild(b);
    });
    const addFolderBtn = document.createElement('button');
    addFolderBtn.className = 'cat-pill';
    addFolderBtn.style.borderStyle = 'dashed';
    addFolderBtn.textContent = '➕ مجلد جديد';
    addFolderBtn.addEventListener('click', () => {
      const name = prompt('اكتب اسم مجلد المفضلة الجديد (مثال: دوري الأبطال، أنمي):');
      if (name && name.trim()) {
        window.R34Vault.addFolder(name.trim());
        state.activeFavFolder = name.trim();
        toast(`تم إنشاء مجلد "${name.trim()}"`);
        renderView();
      }
    });
    strip.appendChild(addFolderBtn);
    area.appendChild(strip);

    const list = state.activeFavFolder === 'الكل'
      ? resolved
      : resolved.filter((x) => (x.folder || 'الكل') === state.activeFavFolder);

    if (!list.length) {
      area.innerHTML += `
        <div class="empty-state">
          <h3>خزنة المفضلة فارغة حالياً</h3>
          <p>اضغط على أيقونة القلب ♡ على أي قناة أو فيلم أو مسلسل لحفظه بشكل دائم داخل البرنامج.</p>
        </div>`;
      return;
    }

    const grid = document.createElement('div');
    grid.className = 'media-grid';
    list.forEach((item) => grid.appendChild(renderCard(item, true)));
    area.appendChild(grid);
  }

  function renderHistory(area) {
    const hist = window.R34Vault.getHistory();
    const head = document.createElement('div');
    head.className = 'section-head';
    head.innerHTML = `<div class="section-title">🕒 سجل المشاهدة الأخيرة (${hist.length})</div>`;
    area.appendChild(head);

    if (!hist.length) {
      area.innerHTML += `<div class="empty-state"><h3>لم تشاهد أي محتوى بعد</h3><p>ستظهر هنا آخر القنوات والأفلام التي قمت بتشغيلها للعودة إليها بضغطة زر.</p></div>`;
      return;
    }
    const grid = document.createElement('div');
    grid.className = 'media-grid';
    hist.forEach((item) => grid.appendChild(renderCard(item)));
    area.appendChild(grid);
  }

  // Smart Search UI Wiring
  function initSmartSearch() {
    const input = document.getElementById('smartSearchInput');
    const dropdown = document.getElementById('searchDropdown');
    const clearBtn = document.getElementById('clearSearchBtn');
    const voiceBtn = document.getElementById('voiceSearchBtn');

    function renderDropdown() {
      const q = input.value.trim();
      const recents = window.R34Search.getRecentSearches();

      let html = `
        <div class="search-chips">
          <span class="chip ${state.searchTypeFilter === 'all' ? 'active' : ''}" data-sf="all">الكل</span>
          <span class="chip ${state.searchTypeFilter === 'live' ? 'active' : ''}" data-sf="live">📡 مباشر</span>
          <span class="chip ${state.searchTypeFilter === 'movie' ? 'active' : ''}" data-sf="movie">🎬 أفلام</span>
          <span class="chip ${state.searchTypeFilter === 'series' ? 'active' : ''}" data-sf="series">📺 مسلسلات</span>
          <span class="chip" data-quick="4K">🔥 4K</span>
          <span class="chip" data-quick="رياضة">⚽ رياضة</span>
        </div>
      `;

      if (!q) {
        if (recents.length) {
          html += `<div style="font-size:12px;color:var(--text-muted);margin:6px 0">عمليات البحث الأخيرة:</div><div class="search-chips">`;
          recents.forEach((r) => {
            html += `<span class="chip" data-quick="${escapeHtml(r)}">🕒 ${escapeHtml(r)}</span>`;
          });
          html += `</div>`;
        } else {
          html += `<div style="font-size:13px;color:var(--text-muted);padding:8px">اكتب اسم قناة، فيلم، مسلسل، أو كلمة مثل "رياضة" أو "4K" للبحث الفوري الذكي...</div>`;
        }
        dropdown.innerHTML = html;
      } else {
        // Combine active catalog + permanent favorites so favorites are always searchable
        const combined = [...state.catalog, ...window.R34Vault.resolveFavoritesAgainstCatalog(state.catalog)];
        const seen = new Set();
        const unique = combined.filter((x) => {
          const k = `${x.type}::${x.name}::${x.url}`;
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });

        const results = window.R34Search.search(q, unique, { type: state.searchTypeFilter, limit: 25 });
        if (!results.length) {
          html += `<div style="padding:14px;text-align:center;color:var(--text-muted)">لا توجد نتائج مطابقة لـ "${escapeHtml(q)}"</div>`;
        } else {
          html += `<div style="font-size:12px;color:var(--accent);margin-bottom:6px">تم العثور على ${results.length} نتيجة ذكية:</div>`;
          results.forEach((item, idx) => {
            const typeIcon = item.type === 'live' ? '📡' : item.type === 'movie' ? '🎬' : '📺';
            html += `
              <div class="search-result-row" data-idx="${idx}">
                <div>
                  <div style="font-weight:800;font-size:14px">${typeIcon} ${escapeHtml(item.name)}</div>
                  <div style="font-size:11px;color:var(--text-muted)">${escapeHtml(item.category || 'عام')}</div>
                </div>
                <span class="quality-tag ${['4K','UHD'].includes((item.quality||'').toUpperCase()) ? 'uhd' : ''}" style="position:static">${escapeHtml(item.quality || 'HD')}</span>
              </div>
            `;
          });
        }
        dropdown.innerHTML = html;

        dropdown.querySelectorAll('.search-result-row').forEach((row) => {
          row.addEventListener('click', () => {
            const item = results[Number(row.dataset.idx)];
            window.R34Search.saveRecentSearch(q);
            dropdown.classList.remove('open');
            handleItemClick(item);
          });
        });
      }

      dropdown.querySelectorAll('[data-sf]').forEach((c) => {
        c.addEventListener('click', () => {
          state.searchTypeFilter = c.dataset.sf;
          renderDropdown();
        });
      });
      dropdown.querySelectorAll('[data-quick]').forEach((c) => {
        c.addEventListener('click', () => {
          input.value = c.dataset.quick;
          renderDropdown();
        });
      });
    }

    input.addEventListener('focus', () => {
      dropdown.classList.add('open');
      renderDropdown();
    });
    input.addEventListener('input', () => {
      dropdown.classList.add('open');
      renderDropdown();
    });
    clearBtn.addEventListener('click', () => {
      input.value = '';
      renderDropdown();
      input.focus();
    });

    voiceBtn.addEventListener('click', () => {
      const ok = window.R34Search.startVoiceSearch(
        (text) => {
          input.value = text;
          dropdown.classList.add('open');
          renderDropdown();
        },
        (listening) => voiceBtn.classList.toggle('listening', listening)
      );
      if (!ok) toast('البحث الصوتي يتطلب متصفح Chrome أو Edge');
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.smart-search-wrap')) {
        dropdown.classList.remove('open');
      }
    });
  }

  // Subscription Manager Modal
  function openSubModal() {
    renderSavedSubscriptions();
    document.getElementById('subModal').classList.add('open');
  }

  function renderSavedSubscriptions() {
    const wrap = document.getElementById('savedSubsList');
    const subs = window.R34Vault.getSubscriptions();
    if (!subs.length) {
      wrap.innerHTML = `<p style="font-size:12px;color:var(--text-muted)">لا توجد اشتراكات محفوظة بعد — يتم عرض الباقة التجريبية 4K حالياً.</p>`;
      return;
    }
    wrap.innerHTML = '';
    subs.forEach((sub) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;background:#080d1a;border:1px solid var(--border);padding:10px 12px;border-radius:10px;';
      row.innerHTML = `
        <div>
          <div style="font-weight:800;font-size:14px">${escapeHtml(sub.name)}</div>
          <div style="font-size:11px;color:var(--text-muted)">${sub.kind === 'xtream' ? 'Xtream Codes' : 'M3U Playlist'}</div>
        </div>
        <div style="display:flex;gap:6px">
          <button class="btn btn-primary" data-load>تفعيل</button>
          <button class="btn btn-danger" data-del>حذف</button>
        </div>
      `;
      row.querySelector('[data-load]').addEventListener('click', () => activateSubscription(sub));
      row.querySelector('[data-del]').addEventListener('click', () => {
        window.R34Vault.deleteSubscription(sub.id);
        toast('تم حذف الاشتراك (مفضلتك الدائمة ما زالت محفوظة بأمان 100%)');
        renderSavedSubscriptions();
      });
      wrap.appendChild(row);
    });
  }

  async function activateSubscription(sub) {
    toast(`جاري تحميل الاشتراك: ${sub.name}...`);
    try {
      let items = [];
      if (sub.kind === 'xtream') {
        const res = await window.R34Parser.fetchXtream(sub);
        items = res.items;
      } else if (sub.kind === 'm3u-url') {
        items = await window.R34Parser.fetchM3UUrl(sub.url);
      } else if (sub.kind === 'm3u-text') {
        items = window.R34Parser.parseM3U(sub.rawText);
      }
      state.catalog = items;
      state.activeSubName = sub.name;
      state.activeCategory = 'الكل';

      const relinkedCount = window.R34Vault.resolveFavoritesAgainstCatalog(items).filter((f) => f.relinked).length;
      document.getElementById('subModal').classList.remove('open');
      updateSidebarBadges();
      renderView();
      toast(`تم تحميل ${items.length} محتوى! وتم ربط ${relinkedCount} من مفضلتك الدائمة تلقائياً.`);
    } catch (err) {
      toast(`خطأ: ${err.message}`);
    }
  }

  function initSubModal() {
    const modal = document.getElementById('subModal');
    document.getElementById('openSubModalBtn').addEventListener('click', openSubModal);
    document.getElementById('subPillBtn').addEventListener('click', openSubModal);
    document.getElementById('closeSubModalBtn').addEventListener('click', () => modal.classList.remove('open'));
    document.getElementById('closeSeriesModalBtn').addEventListener('click', () => {
      document.getElementById('seriesModal').classList.remove('open');
    });

    // Tabs
    const tabBtns = modal.querySelectorAll('.tab-btn');
    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        tabBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('tabXtream').style.display = btn.dataset.tab === 'xtream' ? 'flex' : 'none';
        document.getElementById('tabM3u').style.display = btn.dataset.tab === 'm3u' ? 'flex' : 'none';
      });
    });

    // Xtream Connect
    document.getElementById('connectXtreamBtn').addEventListener('click', async () => {
      const name = document.getElementById('xtName').value.trim() || 'اشتراك Xtream';
      const serverUrl = document.getElementById('xtServer').value.trim();
      const username = document.getElementById('xtUser').value.trim();
      const password = document.getElementById('xtPass').value.trim();
      if (!serverUrl || !username || !password) {
        toast('يرجى إدخال رابط السيرفر واسم المستخدم وكلمة المرور');
        return;
      }
      const sub = { id: 'sub_' + Date.now(), kind: 'xtream', name, serverUrl, username, password };
      window.R34Vault.saveSubscription(sub);
      renderSavedSubscriptions();
      await activateSubscription(sub);
    });

    // M3U URL Connect
    document.getElementById('connectM3uUrlBtn').addEventListener('click', async () => {
      const name = document.getElementById('m3uName').value.trim() || 'قائمة M3U';
      const url = document.getElementById('m3uUrl').value.trim();
      if (!url) {
        toast('يرجى إدخال رابط قائمة M3U / M3U8');
        return;
      }
      const sub = { id: 'sub_' + Date.now(), kind: 'm3u-url', name, url };
      window.R34Vault.saveSubscription(sub);
      renderSavedSubscriptions();
      await activateSubscription(sub);
    });

    // Local M3U File Upload
    document.getElementById('m3uFileInput').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      const items = window.R34Parser.parseM3U(text);
      if (!items.length) {
        toast('لم يتم العثور على قنوات صالحة داخل الملف');
        return;
      }
      state.catalog = items;
      state.activeSubName = file.name;
      state.activeCategory = 'الكل';
      const relinkedCount = window.R34Vault.resolveFavoritesAgainstCatalog(items).filter((f) => f.relinked).length;
      modal.classList.remove('open');
      updateSidebarBadges();
      renderView();
      toast(`تم استيراد ${items.length} قناة من الملف وربط ${relinkedCount} من مفضلتك تلقائياً!`);
    });

    // Load Demo 4K Pack
    document.getElementById('loadDemoBtn').addEventListener('click', () => {
      state.catalog = window.R34Parser.getDemoCatalog();
      state.activeSubName = 'الباقة التجريبية 4K (جاهزة للاختبار)';
      modal.classList.remove('open');
      updateSidebarBadges();
      renderView();
      toast('تم تحميل الباقة التجريبية 4K بنجاح');
    });
  }

  async function bootstrap() {
    await window.R34Vault.hydrateFromIDB();
    window.R34Player.init();
    initSmartSearch();
    initSubModal();

    // Sidebar Navigation
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.view = btn.dataset.view;
        state.activeCategory = 'الكل';
        document.getElementById('sidebar').classList.remove('open');
        renderView();
      });
    });

    document.getElementById('mobileMenuBtn').addEventListener('click', () => {
      document.getElementById('sidebar').classList.toggle('open');
    });

    window.addEventListener('r34:favorites-changed', () => {
      updateSidebarBadges();
      renderView();
    });

    // Register Service Worker if served over http/https
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    // Load Demo 4K catalog immediately so app is alive on first open
    state.catalog = window.R34Parser.getDemoCatalog();
    updateSidebarBadges();
    renderView();
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
