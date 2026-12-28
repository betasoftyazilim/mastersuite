'use strict';

(() => {
  const I18N = {
    tr: {
      pageTitle: 'Master Suite — Minimum-Token Mühendislik, UI/UX, SEO ve Güvenlik Eklentisi',
      skipLink: 'Ana içeriğe geç',
      navArchitecture: 'Mimari',
      navBrain: 'M0–M6 Beyin',
      navSchema: 'Şema Gezgini',
      navInstall: 'Kurulum',
      navFaq: 'SSS',
      openMenuLabel: 'Gezinme menüsünü aç',
      closeMenuLabel: 'Menüyü kapat',
      heroEyebrow: 'Açık Kaynak · MIT Lisansı · 5 Platform',
      heroTitle: 'Minimum-Token AI Mühendislik, Şema ve Kalite Eklentisi',
      heroLead: 'Antigravity, Claude Code, Cursor, Windsurf ve Codex için tek çatı altında 76 MCP aracı, M0–M6 Command Brain, 37 uzman ajan, 51 kural ve OWASP 2025 güvenlik kapıları.',
      heroCtaInstall: 'Hızlı Kurulum',
      heroCtaRepo: 'GitHub Deposu',
      statusTitle: 'Canlı Depo Özeti',
      statusLive: 'Doğrulandı',
      statVersion: 'Güncel Sürüm',
      statTools: 'MCP Aracı (LITE: 10)',
      statClones: 'Toplam Klon',
      statReleases: 'Release İndirme',
      statStars: 'GitHub Yıldız',
      statSchemas: 'Şema Dosyası',
      statsFootnote: 'Klon sayacı 13.12.2026 itibarıyla birikimlidir; release sayacı v3.2.75+ arşivlerini kapsar.',
      kpi1Label: 'LITE modunda şema yükü azalması (29.887 → 4.842 karakter)',
      kpi2Label: 'Windows & Ubuntu CI doğrulama testi (0 hata, 0 atlanan)',
      kpi3Label: 'Birikimli git clone + release arşiv toplamı',
      kpi4Label: 'Dosya bazlı dinamik yüklenen domain kuralı ve beceri hubı',
      brainEyebrow: 'M0–M6 Command Brain & brain.db v4',
      brainTitle: 'Yedi Motorlu Karar, Hafıza ve Koruma Boru Hattı',
      brainLead: 'Her görev token bütçesini ölçer, doğru domain şemasını yükler, çift protokol hook ile sır ve sözdizimi güvenliğini uygular, öğrenilen dersleri SQLite FTS5 ile hatırlar.',
      brainFigCap: 'Master Suite M0–M6 boru hattı ve schema/orchestration.json (v3.2.0) veri akışı.',
      m0Title: 'M0 · Token Kapısı & Rollover',
      m0Desc: 'Fast/Lean/Brake modlarıyla bağlamı yönetir; %60/%75/%90 eşiklerinde otomatik özet arşivler.',
      m1Title: 'M1 · Akıllı Yönlendirici',
      m1Desc: 'route_task ile dosya uzantısı ve niyete göre 19 domain arasından tek kural kartı çıkarır.',
      m2Title: 'M2 · Hook & AI Host Kalkanı',
      m2Desc: 'call_mcp_tool dahil dual-protocol BOM, sır ve sözdizimi kontrolü; host_sync.js ile güncelleme onarımı.',
      m3Title: 'M3 · SQLite brain.db v4',
      m3Desc: '21 tablo ve 4 FTS5 indeks ile dersler, direktifler, dosya hotspotları ve doğrulama kayıtları.',
      m4Title: 'M4 · Öz-Evrim & Beceri İndeksi',
      m4Desc: 'Eksik becerileri tespit eder, yerel beceri indeksini yönetir ve geliştirme kuyruğuna alır.',
      m5Title: 'M5 · Çelişki & Hafıza Hijyeni',
      m5Desc: 'Bayat kayıtları arşivler, yakın kopyaları birleştirir ve çelişen çözümleri işaretler.',
      m6Title: 'M6 · Gözlemlenebilirlik & Gate',
      m6Desc: 'schema_feed.js, result_gate.js ve ROI metrikleriyle her değişikliği kanıtla kapatır.',
      schemaEyebrow: 'Tek Doğruluk Kaynağı',
      schemaTitle: 'İnteraktif Schema & Domain Gezgini',
      schemaLead: 'schema/orchestration.json (v3.2.0) ve schema/domains/*.json dosyalarını doğrudan depodan okuyarak filtreleyin.',
      searchLabel: 'Domain veya şema ara',
      searchPlaceholder: 'Örn. php, html, seo, rust, content...',
      filterAll: 'Tümü',
      filterCode: 'Kod',
      filterDesign: 'Tasarım',
      filterDevops: 'DevOps',
      filterQa: 'QA & SEO',
      filterPm: 'PM & İçerik',
      schemaEmpty: 'Aramanızla eşleşen şema bulunamadı.',
      schemaRulesUnit: 'kural',
      schemaToolsUnit: 'araç',
      schemaGatesUnit: 'kapı',
      schemaMetaPrefix: 'Gösterilen şema:',
      archEyebrow: 'Simetrik Klasör Ağacı',
      archTitle: '6-Domain Hub, 13 MCP Merkezi ve 37 Uzman Ajan',
      archLead: 'Tüm beceriler, kurallar, ajan rolleri ve bağımsız MCP klasörleri kilitli 6-domain mimarisinde tutulur.',
      mcpHeading: '13 Bağımsız MCP Merkezi (mcp/)',
      agentsHeading: '37 Uzman Ajan Rolü (agents/)',
      installEyebrow: 'Çoklu Platform Kurulumu',
      installTitle: '1 Dakikada Kurun ve Otomatik Senkronlayın',
      installLead: 'node install.js komutu Antigravity yapılandırmasını (hooks, mcp, skills.json) ve host kalkanını tek seferde uygular.',
      copyBtn: 'Kopyala',
      copiedBtn: 'Kopyalandı',
      copyDoneAria: 'Komut panoya kopyalandı.',
      verifyTitle: 'Kurulum Sonrası Doğrulama',
      faqEyebrow: 'Sık Sorulan Sorular',
      faqTitle: 'Merak Edilenler',
      faq1Q: 'Master Suite token kullanımını nasıl azaltır?',
      faq1A: 'Dosya bazlı tek sefer kural enjeksiyonu, 4000 karakterlik çıktı limiti ve MASTER_SUITE_LITE=1 modu ile MCP şema yükünü 29.887 karakterden 4.842 karaktere (%83,8 azalma) düşürür.',
      faq2Q: 'Hangi yapay zeka geliştirme araçlarıyla çalışır?',
      faq2A: 'Antigravity (yerel plugin.json ve skills.json ile), Claude Code, Cursor, Windsurf ve Codex CLI ortamlarını tek depodan destekler.',
      faq3Q: 'İndirme ve klon sayıları nasıl hesaplanıyor?',
      faq3A: 'GitHub Releases arşiv indirmeleri (.zip / .tar.gz) v3.2.75 itibarıyla canlı sayılır. Klonlar ise .github/stats/traffic.json dosyasında tarih anahtarlı biriktirilerek 14 gün sınırını aşar.',
      faq4Q: 'Schema yapısı ne işe yarar?',
      faq4A: 'schema/orchestration.json ve 21 schema/domains/*.json dosyası; domain uzantılarını, kural yönlendirmelerini, ajan rollerini ve kalite kapılarını tek doğruluk kaynağında tanımlar.',
      faq5Q: 'Ticari projelerde kullanılabilir mi?',
      faq5A: 'Evet. MIT lisansı ile ticari, kurumsal ve kişisel projelerde kaynak göstererek özgürce kullanılabilir.',
      footerDesc: 'Minimum-token mühendislik, UI/UX, SEO ve güvenlik eklentisi. Tek doğruluk kaynağı şema mimarisi ve çapraz oturum hafıza.',
      footerSections: 'Bölümler',
      footerResources: 'Kaynaklar',
      footerMeta: 'Lisans & Sürüm',
      footerLicense: 'MIT Lisansı',
      footerReleases: 'Sürümler & Arşivler',
      footerTraffic: 'Trafik & Sayaçlar',
      footerRights: 'BetaSoft Yazılım · MIT Lisansı altında açık kaynak.',
      scrollTop: 'Üste Git',
    },
    en: {
      pageTitle: 'Master Suite — Minimum-Token Engineering, UI/UX, SEO & Security Plugin',
      skipLink: 'Skip to main content',
      navArchitecture: 'Architecture',
      navBrain: 'M0–M6 Brain',
      navSchema: 'Schema Explorer',
      navInstall: 'Install',
      navFaq: 'FAQ',
      openMenuLabel: 'Open navigation menu',
      closeMenuLabel: 'Close menu',
      heroEyebrow: 'Open Source · MIT License · 5 Platforms',
      heroTitle: 'Minimum-Token AI Engineering, Schema & Quality Plugin',
      heroLead: '76 MCP tools, M0–M6 Command Brain, 37 specialized agents, 51 domain rules, and OWASP 2025 security gates across Antigravity, Claude Code, Cursor, Windsurf, and Codex.',
      heroCtaInstall: 'Quick Install',
      heroCtaRepo: 'GitHub Repository',
      statusTitle: 'Live Repository Summary',
      statusLive: 'Verified',
      statVersion: 'Latest Release',
      statTools: 'MCP Tools (LITE: 10)',
      statClones: 'Total Clones',
      statReleases: 'Release Downloads',
      statStars: 'GitHub Stars',
      statSchemas: 'Schema Files',
      statsFootnote: 'Clone counter accumulates from 2026-12-13; release counter tracks v3.2.75+ archives.',
      kpi1Label: 'Schema payload reduction in LITE mode (29,887 → 4,842 chars)',
      kpi2Label: 'Windows & Ubuntu CI assertions (0 failed, 0 skipped)',
      kpi3Label: 'Cumulative git clones + release archive downloads',
      kpi4Label: 'Dynamically loaded domain rules and skill hubs',
      brainEyebrow: 'M0–M6 Command Brain & brain.db v4',
      brainTitle: 'Seven-Engine Decision, Memory & Guard Pipeline',
      brainLead: 'Every task evaluates its token budget, loads the exact domain schema, runs dual-protocol secret and syntax guards, and recalls lessons via SQLite FTS5.',
      brainFigCap: 'Master Suite M0–M6 pipeline and schema/orchestration.json (v3.2.0) data flow.',
      m0Title: 'M0 · Token Gate & Rollover',
      m0Desc: 'Balances Fast/Lean/Brake modes and archives summaries automatically at 60%/75%/90% thresholds.',
      m1Title: 'M1 · Smart Router',
      m1Desc: 'route_task selects the single matching rule card from 19 domains by extension and intent.',
      m2Title: 'M2 · Hook & AI Host Shield',
      m2Desc: 'Dual-protocol BOM, secret, and syntax checks incl. call_mcp_tool; auto-repair via host_sync.js.',
      m3Title: 'M3 · SQLite brain.db v4',
      m3Desc: '21 tables and 4 FTS5 indexes storing lessons, directives, hotspots, and verification logs.',
      m4Title: 'M4 · Self-Evolution & Skill Index',
      m4Desc: 'Detects capability gaps, maintains the local skill index, and queues verified upgrades.',
      m5Title: 'M5 · Conflict & Memory Hygiene',
      m5Desc: 'Archives stale items, merges near-duplicates, and flags conflicting resolutions.',
      m6Title: 'M6 · Observability & Gate',
      m6Desc: 'Closes every change with evidence via schema_feed.js, result_gate.js, and ROI metrics.',
      schemaEyebrow: 'Single Source of Truth',
      schemaTitle: 'Interactive Schema & Domain Explorer',
      schemaLead: 'Filter schema/orchestration.json (v3.2.0) and all 21 schema/domains/*.json definitions read directly from the repo.',
      searchLabel: 'Search domain or schema',
      searchPlaceholder: 'e.g. php, html, seo, rust, content...',
      filterAll: 'All',
      filterCode: 'Code',
      filterDesign: 'Design',
      filterDevops: 'DevOps',
      filterQa: 'QA & SEO',
      filterPm: 'PM & Content',
      schemaEmpty: 'No schemas matched your query.',
      schemaRulesUnit: 'rules',
      schemaToolsUnit: 'tools',
      schemaGatesUnit: 'gates',
      schemaMetaPrefix: 'Showing schemas:',
      archEyebrow: 'Symmetric Folder Tree',
      archTitle: '6-Domain Hubs, 13 MCP Folders & 37 Specialized Agents',
      archLead: 'All skills, rules, agents, and standalone MCP hubs follow the locked 6-domain directory structure.',
      mcpHeading: '13 Standalone MCP Hubs (mcp/)',
      agentsHeading: '37 Specialized Agent Roles (agents/)',
      installEyebrow: 'Multi-Platform Setup',
      installTitle: 'Install & Auto-Sync in 1 Minute',
      installLead: 'node install.js configures Antigravity (hooks, mcp, skills.json) and syncs the host shield in one step.',
      copyBtn: 'Copy',
      copiedBtn: 'Copied',
      copyDoneAria: 'Command copied to clipboard.',
      verifyTitle: 'Post-Install Verification',
      faqEyebrow: 'Frequently Asked Questions',
      faqTitle: 'Common Questions',
      faq1Q: 'How does Master Suite reduce token usage?',
      faq1A: 'One-time per-domain rule loading, a 4,000-char output cap, and MASTER_SUITE_LITE=1 cut MCP schema overhead from 29,887 to 4,842 characters (-83.8%).',
      faq2Q: 'Which AI coding assistants are supported?',
      faq2A: 'Antigravity (native plugin.json & skills.json), Claude Code, Cursor, Windsurf, and Codex CLI from one repository.',
      faq3Q: 'How are downloads and clones counted?',
      faq3A: 'GitHub Releases archive downloads (.zip / .tar.gz) are tracked live from v3.2.75+. Clones accumulate daily in .github/stats/traffic.json past GitHub’s 14-day window.',
      faq4Q: 'What does the schema layer do?',
      faq4A: 'schema/orchestration.json and 21 schema/domains/*.json files define file triggers, rules, agent roles, and quality gates in one source of truth.',
      faq5Q: 'Can I use it in commercial projects?',
      faq5A: 'Yes. It is licensed under MIT for commercial, enterprise, and personal use with attribution.',
      footerDesc: 'Minimum-token engineering, UI/UX, SEO & security plugin with schema-driven routing and cross-session memory.',
      footerSections: 'Sections',
      footerResources: 'Resources',
      footerMeta: 'License & Version',
      footerLicense: 'MIT License',
      footerReleases: 'Releases & Archives',
      footerTraffic: 'Traffic & Counters',
      footerRights: 'BetaSoft Yazılım · Open source under the MIT License.',
      scrollTop: 'Back to top',
    },
  };

  let currentLang = 'tr';
  let activeGroup = 'all';
  let siteData = null;

  function detectInitialLang() {
    try {
      const urlParam = new URLSearchParams(window.location.search).get('lang');
      if (urlParam === 'en' || urlParam === 'tr') return urlParam;
      const saved = window.localStorage.getItem('ms_lang');
      if (saved === 'en' || saved === 'tr') return saved;
    } catch { /* ignore */ }
    return 'tr';
  }

  function t(key) {
    const dict = I18N[currentLang] || I18N.tr;
    return dict[key] || I18N.tr[key] || key;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function applyLang(lang, persist = true) {
    currentLang = lang === 'en' ? 'en' : 'tr';
    document.documentElement.lang = currentLang;
    document.title = t('pageTitle');
    if (persist) {
      try { window.localStorage.setItem('ms_lang', currentLang); } catch { /* ignore */ }
    }
    document.querySelectorAll('[data-i18n]').forEach((node) => {
      const key = node.getAttribute('data-i18n');
      if (key) node.textContent = t(key);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((node) => {
      const key = node.getAttribute('data-i18n-placeholder');
      if (key) node.setAttribute('placeholder', t(key));
    });
    document.querySelectorAll('[data-i18n-aria]').forEach((node) => {
      const key = node.getAttribute('data-i18n-aria');
      if (key) node.setAttribute('aria-label', t(key));
    });
    document.querySelectorAll('button[data-lang]').forEach((btn) => {
      const isActive = btn.getAttribute('data-lang') === currentLang;
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });
    renderSchemas();
  }

  function setText(id, value) {
    const node = document.getElementById(id);
    if (node && value !== undefined && value !== null) node.textContent = String(value);
  }

  function renderMetrics(data) {
    if (!data) return;
    const c = data.counts || {};
    const s = data.stats || {};
    setText('statVersion', `v${data.version || '3.2.77'}`);
    setText('statTools', String(c.mcpTools || 76));
    setText('statSchemas', String(c.schemaFiles || 26));
    setText('statClones', String(s.totalClones ?? 267));
    setText('statReleases', String(s.totalReleaseDownloads ?? 0));
    setText('kpiInstalls', String(s.totalInstalls ?? 267));
    setText('kpiRulesSkills', `${c.rules || 51} · ${c.skills || 12}`);
    setText('footerVersion', `v${data.version || '3.2.77'}`);
    setText('footerSchemaVer', `schema v${data.schemaVersion || '3.2.0'}`);
  }

  function renderMcpAndAgents(data) {
    if (!data) return;
    const mcpList = document.getElementById('mcpList');
    if (mcpList && Array.isArray(data.mcpHubs)) {
      mcpList.textContent = '';
      for (const name of data.mcpHubs) {
        mcpList.appendChild(el('span', 'ms-agent-pill ms-mono', `${name}/`));
      }
    }
    const agentHubs = document.getElementById('agentHubsGrid');
    if (agentHubs && Array.isArray(data.agentHubs)) {
      agentHubs.textContent = '';
      for (const hub of data.agentHubs) {
        const col = el('div', 'col-12 col-md-6');
        const box = el('div', 'ms-card p-3 h-100');
        const head = el('div', 'd-flex align-items-center justify-content-between mb-2');
        head.appendChild(el('h3', 'h6 fw-bold mb-0 ms-mono', `${hub.hub}/`));
        head.appendChild(el('span', 'ms-schema-pill ms-num', String(hub.count)));
        box.appendChild(head);
        const list = el('div', 'd-flex flex-wrap gap-1');
        for (const a of hub.agents) {
          list.appendChild(el('span', 'ms-schema-pill', a));
        }
        box.appendChild(list);
        col.appendChild(box);
        agentHubs.appendChild(col);
      }
    }
  }

  function renderSchemas() {
    const grid = document.getElementById('schemaGrid');
    const meta = document.getElementById('schemaResultCount');
    if (!grid || !siteData || !Array.isArray(siteData.domains)) return;
    const searchEl = document.getElementById('schemaSearch');
    const q = searchEl ? searchEl.value.trim().toLocaleLowerCase(currentLang === 'tr' ? 'tr-TR' : 'en-US') : '';

    const filtered = siteData.domains.filter((d) => {
      if (activeGroup !== 'all' && d.group !== activeGroup) return false;
      if (!q) return true;
      const hay = `${d.id} ${d.title} ${d.summary} ${d.schemaFile} ${(d.extensions || []).join(' ')}`.toLocaleLowerCase('en-US');
      return hay.includes(q);
    });

    grid.textContent = '';
    if (meta) meta.textContent = `${t('schemaMetaPrefix')} ${filtered.length} / ${siteData.domains.length}`;

    if (!filtered.length) {
      const empty = el('div', 'col-12');
      empty.appendChild(el('p', 'text-muted mb-0', t('schemaEmpty')));
      grid.appendChild(empty);
      return;
    }

    for (const d of filtered) {
      const col = el('div', 'col-12 col-md-6 col-xl-4');
      const card = el('article', 'ms-card ms-card-interactive p-3 h-100 d-flex flex-column');
      const top = el('div', 'd-flex align-items-start justify-content-between gap-2 mb-2');
      top.appendChild(el('h3', 'h6 fw-bold mb-0', d.title));
      top.appendChild(el('span', 'ms-schema-pill ms-num', d.id));
      card.appendChild(top);
      card.appendChild(el('p', 'small text-muted mb-2 flex-grow-1', d.summary));
      const fileLine = el('div', 'mb-2');
      fileLine.appendChild(el('code', 'small ms-mono text-break', d.schemaFile));
      card.appendChild(fileLine);
      const counts = el('div', 'd-flex flex-wrap gap-2 small');
      counts.appendChild(el('span', 'ms-badge-ok ms-num', `${d.rulesCount} ${t('schemaRulesUnit')}`));
      counts.appendChild(el('span', 'ms-schema-pill ms-num', `${d.toolsCount} ${t('schemaToolsUnit')}`));
      if (d.gatesCount > 0) {
        counts.appendChild(el('span', 'ms-schema-pill ms-num', `${d.gatesCount} ${t('schemaGatesUnit')}`));
      }
      card.appendChild(counts);
      col.appendChild(card);
      grid.appendChild(col);
    }
  }

  async function refreshLiveStats() {
    try {
      const [repoRes, trafficRes] = await Promise.allSettled([
        fetch('https://api.github.com/repos/betasoftyazilim/mastersuite', {
          headers: { Accept: 'application/vnd.github+json' },
        }),
        fetch('https://raw.githubusercontent.com/betasoftyazilim/mastersuite/main/.github/stats/traffic.json', {
          headers: { Accept: 'application/json; charset=utf-8' },
        }),
      ]);
      if (repoRes.status === 'fulfilled' && repoRes.value.ok) {
        const repo = await repoRes.value.json();
        if (typeof repo.stargazers_count === 'number') setText('statStars', String(repo.stargazers_count));
      }
      if (trafficRes.status === 'fulfilled' && trafficRes.value.ok) {
        const tr = await trafficRes.value.json();
        if (typeof tr.totalClones === 'number') setText('statClones', String(tr.totalClones));
        if (typeof tr.totalReleaseDownloads === 'number') setText('statReleases', String(tr.totalReleaseDownloads));
        if (typeof tr.totalInstalls === 'number') setText('kpiInstalls', String(tr.totalInstalls));
      }
    } catch { /* keep local snapshot */ }
  }

  async function loadSiteData() {
    try {
      const res = await fetch('data/site-data.json', {
        headers: { Accept: 'application/json; charset=utf-8' },
      });
      if (!res.ok) return;
      siteData = await res.json();
      renderMetrics(siteData);
      renderMcpAndAgents(siteData);
      renderSchemas();
    } catch { /* keep static fallback */ }
  }

  function wireCopyButtons() {
    const live = document.getElementById('copyLiveStatus');
    document.querySelectorAll('button[data-copy-target]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const targetId = btn.getAttribute('data-copy-target');
        const target = targetId ? document.getElementById(targetId) : null;
        if (!target) return;
        const text = target.textContent || '';
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
          }
          const origKey = 'copyBtn';
          btn.textContent = t('copiedBtn');
          if (live) live.textContent = t('copyDoneAria');
          window.setTimeout(() => { btn.textContent = t(origKey); }, 2000);
        } catch { /* ignore */ }
      });
    });
  }

  function wireScrollTop() {
    const btn = document.getElementById('scrollTopBtn');
    if (!btn) return;
    const onScroll = () => {
      if (window.scrollY > 240) btn.classList.add('is-visible');
      else btn.classList.remove('is-visible');
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    btn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  function wireControls() {
    document.querySelectorAll('button[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => applyLang(btn.getAttribute('data-lang') || 'tr', true));
    });
    const search = document.getElementById('schemaSearch');
    if (search) search.addEventListener('input', () => renderSchemas());
    document.querySelectorAll('button[data-group]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeGroup = btn.getAttribute('data-group') || 'all';
        document.querySelectorAll('button[data-group]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        renderSchemas();
      });
    });
    wireCopyButtons();
    wireScrollTop();
  }

  document.addEventListener('DOMContentLoaded', async () => {
    wireControls();
    applyLang(detectInitialLang(), false);
    await loadSiteData();
    refreshLiveStats();
  });
})();
