'use strict';

(() => {
  const WORKBENCH_SCENARIOS = {
    php: {
      label: 'PHP + OWASP',
      intent: 'fix / security-audit',
      domain: 'php + backend',
      schema: 'schema/domains/php.json',
      rule: 'rules/code/php.md (+ security.md)',
      agents: 'developer, security-expert',
      gates: 'php -l, bom, scan, owasp-2025',
      budget: 'M0: lean (2,140 chars loaded)',
    },
    html: {
      label: 'HTML5 + SEO',
      intent: 'build / web-ui',
      domain: 'html + ui-ux',
      schema: 'schema/domains/html.json',
      rule: 'rules/code/html.md (+ seo.md)',
      agents: 'frontend-developer, seo-expert',
      gates: 'seo.js, ui.js, bom, zero-inline',
      budget: 'M0: normal (2,680 chars loaded)',
    },
    rust: {
      label: 'Rust + FFI',
      intent: 'build / systems',
      domain: 'rust + architecture',
      schema: 'schema/domains/rust.json',
      rule: 'rules/code/rust.md',
      agents: 'rust-engineer, zero-error-verifier',
      gates: 'cargo check, clippy, bom, proof',
      budget: 'M0: normal (1,920 chars loaded)',
    },
    wpf: {
      label: 'C# + WPF',
      intent: 'fix / desktop-ui',
      domain: 'net + ui-ux',
      schema: 'schema/domains/net.json',
      rule: 'rules/code/net.md',
      agents: 'dotnet-architect, ui-ux-reviewer',
      gates: 'dotnet build, bom, async-guard',
      budget: 'M0: lean (2,050 chars loaded)',
    },
  };

  const MOTORS = {
    M0: {
      code: 'M0',
      file: 'tools/brain/m0-token-handoff/rollover.js',
      gate: '60% / 75% / 90% rollover',
      proof: 'budget.mode=lean | auto-archive=active | max=4000 chars',
      tr: { name: 'Token Kapısı', title: 'M0 · Token Bütçe Kapısı ve Bağlam Devri', desc: 'Görev karmaşıklığını ve bağlam yüzdesini ölçer; Fast, Lean ve Brake modlarını seçer, eşik aşımında otomatik özet arşivler.' },
      en: { name: 'Token Gate', title: 'M0 · Token Budget Gate & Context Rollover', desc: 'Measures task complexity and context usage; selects Fast, Lean, or Brake modes and archives summaries at threshold limits.' },
    },
    M1: {
      code: 'M1',
      file: 'tools/brain/m1-router/index.js',
      gate: '19 domain intent routing',
      proof: 'route_task -> domains=php [ext] | single rule card loaded',
      tr: { name: 'Router', title: 'M1 · Niyet ve Dosya Tabanlı Yönlendirici', desc: 'route_task ile dosya uzantısı, yol ve görev niyetini okuyarak 19 domain arasından tek hedef kural ve ajan kartı üretir.' },
      en: { name: 'Router', title: 'M1 · Intent & File-Aware Router', desc: 'Reads file extensions, paths, and intent via route_task to dispatch one exact rule and agent card across 19 domains.' },
    },
    M2: {
      code: 'M2',
      file: 'tools/brain/m2-hook-arch/host_sync.js',
      gate: 'PreToolUse secret deny (exit 0)',
      proof: 'dual-protocol hook.js | call_mcp_tool normalized | skills.json 12/12',
      tr: { name: 'Hook & Shield', title: 'M2 · Çift Protokol Hook ve Host Güncelleme Kalkanı', desc: 'Antigravity (call_mcp_tool dahil), Claude Code ve Codex üzerinde BOM temizliği, sır engeli, sözdizimi kontrolü ve ayar onarımı yapar.' },
      en: { name: 'Hook & Shield', title: 'M2 · Dual-Protocol Hooks & Host Update Shield', desc: 'Runs BOM stripping, secret blocking, syntax checks (incl. call_mcp_tool), and non-destructive host config repair.' },
    },
    M3: {
      code: 'M3',
      file: 'tools/brain/m3-memory/brain_db.js',
      gate: '21 tables + 4 FTS5 indexes',
      proof: 'brain.db v4 | project-first recall | jaccard dedup',
      tr: { name: 'brain.db v4', title: 'M3 · Kalıcı SQLite Hafıza (brain.db v4)', desc: 'Proje öncelikli dersler, kullanıcı direktifleri, hata parmak izleri, dosya hotspotları ve doğrulama geçmişini FTS5 ile saklar.' },
      en: { name: 'brain.db v4', title: 'M3 · Persistent SQLite Memory (brain.db v4)', desc: 'Stores project-first lessons, directives, error fingerprints, file hotspots, and verification runs indexed with FTS5.' },
    },
    M4: {
      code: 'M4',
      file: 'tools/brain/m4-evolve/skill_index.js',
      gate: 'brain_gap queue + approval',
      proof: 'inverted skill index | zero duplicate queue entries',
      tr: { name: 'Evrim', title: 'M4 · Öz-Evrim ve Beceri İndeksi', desc: 'Eksik yetenekleri yerel beceri indeksinde arar; gerçekten eksikse kanıtla geliştirme kuyruğuna kaydeder.' },
      en: { name: 'Evolution', title: 'M4 · Self-Evolution & Skill Index', desc: 'Checks the local inverted skill index for gaps and queues evidence-backed upgrades without duplicating entries.' },
    },
    M5: {
      code: 'M5',
      file: 'tools/brain/m5-hygiene/resolve_conflict.js',
      gate: 'stale archive + conflict flag',
      proof: 'dry-run safe | preserves unresolved conflicts for review',
      tr: { name: 'Hijyen', title: 'M5 · Hafıza Hijyeni ve Çelişki Çözücü', desc: 'Bayat dersleri arşivler, yakın kopyaları birleştirir ve birbiriyle çelişen çözümleri manuel inceleme için korur.' },
      en: { name: 'Hygiene', title: 'M5 · Memory Hygiene & Conflict Resolver', desc: 'Archives stale records, merges near-duplicates, and preserves conflicting fixes for explicit review.' },
    },
    M6: {
      code: 'M6',
      file: 'tools/brain/m6-observability/result_gate.js',
      gate: 'proof-first closure gate',
      proof: 'schema_feed.js | roi_report.js | FAIL=0 required',
      tr: { name: 'Kanıt Gate', title: 'M6 · Gözlemlenebilirlik ve Kapanış Kapısı', desc: 'Somut komut çıktısı olmadan kapanışı reddeder; ROI ve doğrulama metriklerini gerçek kayıtlardan raporlar.' },
      en: { name: 'Proof Gate', title: 'M6 · Observability & Closure Gate', desc: 'Blocks completion without literal command output and reports ROI and verification history from real records.' },
    },
  };

  const MCP_DESCS = {
    'agent-browser': { tr: 'Otonom tarayıcı snapshot ve smoke testi', en: 'Autonomous browser snapshots and smoke tests' },
    'ast-grep': { tr: 'AST tabanlı yapısal kod arama ve dönüşüm', en: 'AST-based structural code search and rewrite' },
    'brave-search': { tr: 'Brave Search canlı web araması', en: 'Live web search via Brave Search' },
    'cloudflare-aws': { tr: 'Cloudflare v4 ve AWS CLI işlemleri', en: 'Cloudflare v4 and AWS CLI operations' },
    'context7': { tr: 'Güncel kütüphane ve API dokümantasyonu', en: 'Up-to-date library and API documentation' },
    'database': { tr: 'Salt-okunur SQLite/MySQL/PostgreSQL/MSSQL/MongoDB', en: 'Read-only SQLite/MySQL/PostgreSQL/MSSQL/MongoDB' },
    'github': { tr: 'GitHub REST v3 depo ve issue işlemleri', en: 'GitHub REST v3 repo and issue operations' },
    'obscura': { tr: 'Stealth/CDP fetch, smoke ve oturum kontrolü', en: 'Stealth/CDP fetch, smoke, and session control' },
    'openrouter': { tr: 'OpenRouter çoklu-LLM yönlendirme', en: 'OpenRouter multi-LLM routing' },
    'playwright-mcp': { tr: 'Erişilebilirlik ağacı E2E tarayıcı otomasyonu', en: 'Accessibility-tree E2E browser automation' },
    'rea': { tr: 'Tersine mühendislik CLI entegrasyonu', en: 'Reverse-engineering CLI integration' },
    'repomix': { tr: 'Token-dostu depo paketleme', en: 'Token-efficient repository packing' },
    'slack-notion': { tr: 'Slack ve Notion çalışma alanı araçları', en: 'Slack and Notion workspace tools' },
  };

  const I18N = {
    tr: {
      pageTitle: 'Master Suite — Minimum-Token Mühendislik, Şema ve Kalite Eklentisi',
      skipLink: 'Ana içeriğe geç',
      navBrain: 'M0–M6',
      navSchema: 'Şemalar',
      navArchitecture: 'Mimari',
      navInstall: 'Kurulum',
      navFaq: 'SSS',
      openMenuLabel: 'Gezinme menüsünü aç',
      closeMenuLabel: 'Menüyü kapat',
      heroKicker: 'Açık Kaynak Mühendislik Eklentisi · MIT',
      heroTitle: 'Minimum-Token AI Mühendislik Altyapısı',
      heroLead: '76 MCP aracı, M0–M6 Command Brain, 37 uzman ajan ve 26 şema dosyasıyla tek depoda doğrulanmış kodlama, güvenlik ve SEO disiplini.',
      heroCtaInstall: 'Hızlı Kurulum',
      heroCtaSchema: 'Şemaları İncele',
      wbHeading: 'Canlı route_task Simülatörü',
      wbLblIntent: 'Niyet',
      wbLblDomain: 'Domain',
      wbLblSchema: 'Şema Dosyası',
      wbLblRule: 'Tek Sefer Kural',
      wbLblAgents: 'Uzman Ajanlar',
      wbLblGates: 'Kalite Kapıları',
      wbStatVer: 'Sürüm',
      wbStatClones: 'Toplam Klon',
      wbStatReleases: 'Release İndirme',
      wbStatStars: 'Yıldız',
      benchKicker: 'Ölçülmüş Verimlilik',
      benchTitle: 'Şema Yükünde %83,8 Azalma',
      benchLead: 'MASTER_SUITE_LITE=1 modu başlangıçta yalnızca 10 çekirdek araç yükler; diğer 66 araç tool_search ve tool_exec ile talep üzerine açılır.',
      barFullLabel: 'Tam Mod (76 MCP aracı)',
      barLiteLabel: 'LITE Modu (10 çekirdek araç + talep üzerine keşif)',
      kpiCiSub: 'Windows ve Ubuntu CI doğrulama testi',
      kpiBrainSub: 'M0–M6 brain ve hook regresyon testi',
      kpiInstallsSub: 'Birikimli klon + release arşiv toplamı',
      kpiRulesSub: 'Dinamik kural ve SKILL.md hubı',
      brainKicker: 'Yedi Motorlu Mimari',
      brainTitle: 'M0–M6 Command Brain İnceleyici',
      brainLead: 'Her motorun gerçek kaynak dosyasını, kalite kapısını ve çalışma kanıtını incelemek için bir aşama seçin.',
      motorFileLbl: 'Kaynak Dosya',
      motorGateLbl: 'Koruma Kapısı',
      motorProofLbl: 'Kanıt Çıktısı',
      brainFigCap: 'M0–M6 boru hattından schema/orchestration.json (v3.2.0) katmanına yönlendirme diyagramı.',
      schemaKicker: 'Tek Doğruluk Kaynağı',
      schemaTitle: 'IDE Tarzı Schema & Domain Gezgini',
      schemaLead: 'Soldan bir domain şeması seçin; uzantıları, bağlı kuralları, araçları ve gerçek JSON özetini sağ panelde görüntüleyin.',
      searchLabel: 'Şema veya domain ara',
      searchPlaceholder: 'php, html, seo, rust, content...',
      filterAll: 'Tümü',
      filterCode: 'Kod',
      filterDesign: 'Tasarım',
      filterDevops: 'DevOps',
      filterQa: 'QA & SEO',
      filterPm: 'PM & İçerik',
      detailFileLbl: 'Dosya Yolu',
      detailExtLbl: 'Tetikleyici Uzantılar',
      detailRulesLbl: 'Bağlı Kurallar',
      detailToolsLbl: 'Araçlar',
      detailJsonLbl: 'Yapılandırılmış Şema Özeti (JSON)',
      detailEmpty: 'Eşleşen şema bulunamadı.',
      archKicker: 'Kilitli 6-Domain Ağacı',
      archTitle: '13 MCP Merkezi ve 37 Uzman Ajan Matrisi',
      archLead: 'Tüm entegrasyonlar bağımsız mcp/ klasörlerinde, tüm uzman roller 6 simetrik agents/ hubında tutulur.',
      mcpHeading: '13 Bağımsız MCP Merkezi',
      agentsHeading: '37 Uzman Ajan Rolü',
      installKicker: 'Çoklu Platform',
      installTitle: '1 Dakikada Kurun ve Senkronlayın',
      installLead: 'node install.js komutu Antigravity (hooks, mcp, skills.json) ve host güncelleme kalkanını tek seferde uygular.',
      copyBtn: 'Kopyala',
      copiedBtn: 'Kopyalandı',
      copyDoneAria: 'Komut panoya kopyalandı.',
      verifyTitle: 'Doğrulama Komutları',
      faqKicker: 'Sık Sorulan Sorular',
      faqTitle: 'Merak Edilenler',
      faqLead: 'Mimari, token tasarrufu, canlı sayaçlar ve lisans hakkında kısa ve net yanıtlar.',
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
      footerMeta: 'Lisans ve Sürüm',
      footerReleases: 'Sürümler ve Arşivler',
      footerTraffic: 'Trafik ve Sayaçlar',
      footerLicense: 'MIT Lisansı',
      footerRights: 'BetaSoft Yazılım · MIT Lisansı altında açık kaynak.',
      scrollTop: 'Üste Git',
    },
    en: {
      pageTitle: 'Master Suite — Minimum-Token Engineering, Schema & Quality Plugin',
      skipLink: 'Skip to main content',
      navBrain: 'M0–M6',
      navSchema: 'Schemas',
      navArchitecture: 'Architecture',
      navInstall: 'Install',
      navFaq: 'FAQ',
      openMenuLabel: 'Open navigation menu',
      closeMenuLabel: 'Close menu',
      heroKicker: 'Open Source Engineering Plugin · MIT',
      heroTitle: 'Minimum-Token AI Engineering Infrastructure',
      heroLead: '76 MCP tools, M0–M6 Command Brain, 37 specialized agents, and 26 schema files delivering verified coding, security, and SEO discipline.',
      heroCtaInstall: 'Quick Install',
      heroCtaSchema: 'Explore Schemas',
      wbHeading: 'Live route_task Simulator',
      wbLblIntent: 'Intent',
      wbLblDomain: 'Domain',
      wbLblSchema: 'Schema File',
      wbLblRule: 'One-Time Rule',
      wbLblAgents: 'Assigned Agents',
      wbLblGates: 'Quality Gates',
      wbStatVer: 'Version',
      wbStatClones: 'Total Clones',
      wbStatReleases: 'Release Downloads',
      wbStatStars: 'Stars',
      benchKicker: 'Measured Efficiency',
      benchTitle: '83.8% Lower Schema Overhead',
      benchLead: 'MASTER_SUITE_LITE=1 boots with only 10 core tools; the other 66 are discovered on demand via tool_search and tool_exec.',
      barFullLabel: 'Full Mode (76 MCP tools)',
      barLiteLabel: 'LITE Mode (10 core tools + on-demand discovery)',
      kpiCiSub: 'Windows and Ubuntu CI assertions',
      kpiBrainSub: 'M0–M6 brain and hook regression tests',
      kpiInstallsSub: 'Cumulative clones + release archives',
      kpiRulesSub: 'Dynamic rules and SKILL.md hubs',
      brainKicker: 'Seven-Engine Architecture',
      brainTitle: 'M0–M6 Command Brain Inspector',
      brainLead: 'Select any stage to inspect its real source file, guard gate, and literal proof signal.',
      motorFileLbl: 'Source File',
      motorGateLbl: 'Guard Gate',
      motorProofLbl: 'Proof Output',
      brainFigCap: 'Routing flow from the M0–M6 pipeline into schema/orchestration.json (v3.2.0).',
      schemaKicker: 'Single Source of Truth',
      schemaTitle: 'IDE-Style Schema & Domain Explorer',
      schemaLead: 'Select a domain schema on the left to inspect triggers, linked rules, tools, and live JSON summary.',
      searchLabel: 'Search schema or domain',
      searchPlaceholder: 'php, html, seo, rust, content...',
      filterAll: 'All',
      filterCode: 'Code',
      filterDesign: 'Design',
      filterDevops: 'DevOps',
      filterQa: 'QA & SEO',
      filterPm: 'PM & Content',
      detailFileLbl: 'File Path',
      detailExtLbl: 'Trigger Extensions',
      detailRulesLbl: 'Linked Rules',
      detailToolsLbl: 'Tools',
      detailJsonLbl: 'Structured Schema Summary (JSON)',
      detailEmpty: 'No matching schema found.',
      archKicker: 'Locked 6-Domain Tree',
      archTitle: '13 MCP Hubs & 37 Specialized Agents Matrix',
      archLead: 'Every integration lives in standalone mcp/ folders; every specialized role lives in 6 symmetric agents/ hubs.',
      mcpHeading: '13 Standalone MCP Hubs',
      agentsHeading: '37 Specialized Agent Roles',
      installKicker: 'Multi-Platform',
      installTitle: 'Install & Sync in 1 Minute',
      installLead: 'node install.js configures Antigravity (hooks, mcp, skills.json) and the host update shield in one command.',
      copyBtn: 'Copy',
      copiedBtn: 'Copied',
      copyDoneAria: 'Command copied to clipboard.',
      verifyTitle: 'Verification Commands',
      faqKicker: 'Frequently Asked Questions',
      faqTitle: 'Common Questions',
      faqLead: 'Short, factual answers on architecture, token efficiency, live counters, and licensing.',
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
      footerReleases: 'Releases & Archives',
      footerTraffic: 'Traffic & Counters',
      footerLicense: 'MIT License',
      footerRights: 'BetaSoft Yazılım · Open source under the MIT License.',
      scrollTop: 'Back to top',
    },
  };

  let currentLang = 'tr';
  let activeScenario = 'php';
  let activeMotor = 'M0';
  let activeGroup = 'all';
  let selectedDomainId = 'php';
  let siteData = null;

  function detectInitialLang() {
    try {
      const p = new URLSearchParams(window.location.search).get('lang');
      if (p === 'en' || p === 'tr') return p;
      const s = window.localStorage.getItem('ms_lang');
      if (s === 'en' || s === 'tr') return s;
    } catch { /* ignore */ }
    return 'tr';
  }

  function lookup(key) {
    if (!key) return null;
    if (I18N[currentLang] && Object.prototype.hasOwnProperty.call(I18N[currentLang], key)) {
      return I18N[currentLang][key];
    }
    if (Object.prototype.hasOwnProperty.call(I18N.tr, key)) {
      return I18N.tr[key];
    }
    return null;
  }

  function t(key) {
    const val = lookup(key);
    return val !== null ? val : '';
  }

  function setText(id, val) {
    const n = document.getElementById(id);
    if (n && val !== undefined && val !== null) n.textContent = String(val);
  }

  function el(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }

  function renderWorkbench(key) {
    activeScenario = WORKBENCH_SCENARIOS[key] ? key : 'php';
    const sc = WORKBENCH_SCENARIOS[activeScenario];
    document.querySelectorAll('button[data-scenario]').forEach((btn) => {
      const active = btn.getAttribute('data-scenario') === activeScenario;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    setText('wbIntent', sc.intent);
    setText('wbDomain', sc.domain);
    setText('wbSchema', sc.schema);
    setText('wbRule', sc.rule);
    setText('wbAgents', sc.agents);
    setText('wbGates', sc.gates);
    setText('wbBudget', sc.budget);
  }

  function renderMotor(code) {
    activeMotor = MOTORS[code] ? code : 'M0';
    const m = MOTORS[activeMotor];
    const loc = m[currentLang] || m.tr;
    document.querySelectorAll('button[data-motor]').forEach((btn) => {
      const active = btn.getAttribute('data-motor') === activeMotor;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      const nameNode = btn.querySelector('.ms-motor-name');
      const mk = btn.getAttribute('data-motor');
      if (nameNode && MOTORS[mk]) nameNode.textContent = (MOTORS[mk][currentLang] || MOTORS[mk].tr).name;
    });
    setText('motorDetailTitle', loc.title);
    setText('motorDetailDesc', loc.desc);
    setText('motorDetailFile', m.file);
    setText('motorDetailGate', m.gate);
    setText('motorDetailProof', m.proof);
  }

  function renderMcpAndAgents() {
    if (!siteData) return;
    const mcpBox = document.getElementById('mcpList');
    if (mcpBox && Array.isArray(siteData.mcpHubs)) {
      mcpBox.textContent = '';
      for (const name of siteData.mcpHubs) {
        const row = el('div', 'ms-mcp-row d-flex flex-wrap justify-content-between align-items-baseline gap-2');
        row.appendChild(el('code', 'ms-chip-dark', `${name}/`));
        const d = MCP_DESCS[name];
        row.appendChild(el('span', 'small ms-muted-dark', d ? (d[currentLang] || d.tr) : name));
        mcpBox.appendChild(row);
      }
    }
    const agentsBox = document.getElementById('agentHubsGrid');
    if (agentsBox && Array.isArray(siteData.agentHubs)) {
      agentsBox.textContent = '';
      for (const hub of siteData.agentHubs) {
        const row = el('div', 'ms-agent-row');
        const head = el('div', 'd-flex align-items-center justify-content-between mb-2');
        head.appendChild(el('h4', 'h6 fw-bold mb-0 ms-mono text-white', `${hub.hub}/`));
        head.appendChild(el('span', 'ms-chip-dark ms-num', String(hub.count)));
        row.appendChild(head);
        const list = el('div', 'd-flex flex-wrap gap-1');
        for (const a of hub.agents) list.appendChild(el('span', 'ms-chip-dark', a));
        row.appendChild(list);
        agentsBox.appendChild(row);
      }
    }
  }

  function renderSchemaDetail(domain) {
    if (!domain) return;
    setText('detailTitle', domain.title);
    setText('detailSummary', domain.summary);
    setText('detailFile', domain.schemaFile);
    setText('detailCountBadge', `${domain.rulesCount} rules / ${domain.toolsCount} tools`);

    const extBox = document.getElementById('detailExts');
    if (extBox) {
      extBox.textContent = '';
      const exts = Array.isArray(domain.extensions) && domain.extensions.length ? domain.extensions : ['—'];
      for (const x of exts) extBox.appendChild(el('span', 'ms-chip-light', x));
    }
    const rulesBox = document.getElementById('detailRules');
    if (rulesBox) {
      rulesBox.textContent = '';
      const rules = Array.isArray(domain.rules) && domain.rules.length ? domain.rules : ['—'];
      for (const r of rules) rulesBox.appendChild(el('span', 'ms-chip-ok', r));
    }
    const toolsBox = document.getElementById('detailTools');
    if (toolsBox) {
      toolsBox.textContent = '';
      const tools = Array.isArray(domain.tools) && domain.tools.length ? domain.tools : ['—'];
      for (const tl of tools) toolsBox.appendChild(el('span', 'ms-chip-light', tl));
    }
    const jsonPre = document.getElementById('detailJson');
    if (jsonPre) {
      const payload = domain.previewJson || {
        id: domain.id,
        schemaFile: domain.schemaFile,
        extensions: domain.extensions || [],
        rules: domain.rules || [],
        tools: domain.tools || [],
      };
      jsonPre.textContent = JSON.stringify(payload, null, 2);
    }
  }

  function renderSchemaExplorer() {
    const listBox = document.getElementById('schemaList');
    const countEl = document.getElementById('schemaResultCount');
    if (!listBox || !siteData || !Array.isArray(siteData.domains)) return;
    const searchEl = document.getElementById('schemaSearch');
    const q = searchEl ? searchEl.value.trim().toLocaleLowerCase('en-US') : '';

    const filtered = siteData.domains.filter((d) => {
      if (activeGroup !== 'all' && d.group !== activeGroup) return false;
      if (!q) return true;
      const hay = `${d.id} ${d.title} ${d.summary} ${d.schemaFile} ${(d.extensions || []).join(' ')} ${(d.keywords || []).join(' ')}`.toLocaleLowerCase('en-US');
      return hay.includes(q);
    });

    listBox.textContent = '';
    if (countEl) countEl.textContent = `${filtered.length} / ${siteData.domains.length}`;

    if (!filtered.length) {
      listBox.appendChild(el('p', 'small text-muted p-3 mb-0', t('detailEmpty')));
      return;
    }

    if (!filtered.some((d) => d.id === selectedDomainId)) {
      selectedDomainId = filtered[0].id;
    }

    for (const d of filtered) {
      const btn = el('button', 'ms-schema-item');
      btn.type = 'button';
      const isActive = d.id === selectedDomainId;
      if (isActive) {
        btn.classList.add('is-active');
        btn.setAttribute('aria-current', 'true');
      }
      const left = el('div', 'min-w-0');
      left.appendChild(el('div', 'fw-semibold small text-truncate', d.title));
      left.appendChild(el('div', 'ms-mono small text-muted text-truncate', d.schemaFile));
      btn.appendChild(left);
      btn.appendChild(el('span', 'ms-chip-light ms-num flex-shrink-0', d.id));
      btn.addEventListener('click', () => {
        selectedDomainId = d.id;
        renderSchemaExplorer();
      });
      listBox.appendChild(btn);
    }

    const activeDom = filtered.find((d) => d.id === selectedDomainId) || filtered[0];
    renderSchemaDetail(activeDom);
  }

  function applyLang(lang, persist = true) {
    currentLang = lang === 'en' ? 'en' : 'tr';
    document.documentElement.lang = currentLang;
    const titleVal = lookup('pageTitle');
    if (titleVal !== null) document.title = titleVal;
    if (persist) {
      try { window.localStorage.setItem('ms_lang', currentLang); } catch { /* ignore */ }
    }
    document.querySelectorAll('[data-i18n]').forEach((node) => {
      const val = lookup(node.getAttribute('data-i18n'));
      if (val !== null) node.textContent = val;
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((node) => {
      const val = lookup(node.getAttribute('data-i18n-placeholder'));
      if (val !== null) node.setAttribute('placeholder', val);
    });
    document.querySelectorAll('[data-i18n-aria]').forEach((node) => {
      const val = lookup(node.getAttribute('data-i18n-aria'));
      if (val !== null) node.setAttribute('aria-label', val);
    });
    document.querySelectorAll('button[data-lang]').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-lang') === currentLang ? 'true' : 'false');
    });
    renderMotor(activeMotor);
    renderMcpAndAgents();
    renderSchemaExplorer();
  }

  function renderMetrics(data) {
    if (!data) return;
    const c = data.counts || {};
    const s = data.stats || {};
    setText('wbVersion', `v${data.version || '3.2.78'}`);
    setText('wbClones', String(s.totalClones ?? 267));
    setText('wbReleases', String(s.totalReleaseDownloads ?? 0));
    setText('kpiInstalls', String(s.totalInstalls ?? 267));
    setText('kpiRulesSkills', `${c.rules || 51} / ${c.skills || 12}`);
    setText('footerVersion', `v${data.version || '3.2.78'}`);
    setText('footerSchemaVer', `schema v${data.schemaVersion || '3.2.0'}`);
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
        if (typeof repo.stargazers_count === 'number') setText('wbStars', String(repo.stargazers_count));
      }
      if (trafficRes.status === 'fulfilled' && trafficRes.value.ok) {
        const tr = await trafficRes.value.json();
        if (typeof tr.totalClones === 'number') setText('wbClones', String(tr.totalClones));
        if (typeof tr.totalReleaseDownloads === 'number') setText('wbReleases', String(tr.totalReleaseDownloads));
        if (typeof tr.totalInstalls === 'number') setText('kpiInstalls', String(tr.totalInstalls));
      }
    } catch { /* keep local snapshot */ }
  }

  async function loadSiteData() {
    try {
      const metaTag = document.querySelector('meta[name="ms-asset-version"]');
      const tag = metaTag ? metaTag.getAttribute('content') : '';
      const url = tag ? `data/site-data.json?v=${encodeURIComponent(tag)}` : 'data/site-data.json';
      const res = await fetch(url, {
        headers: { Accept: 'application/json; charset=utf-8' },
      });
      if (!res.ok) return;
      siteData = await res.json();
      renderMetrics(siteData);
      renderMcpAndAgents();
      renderSchemaExplorer();
    } catch { /* keep static fallback */ }
  }

  function wireControls() {
    document.querySelectorAll('button[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => applyLang(btn.getAttribute('data-lang') || 'tr', true));
    });
    document.querySelectorAll('button[data-scenario]').forEach((btn) => {
      btn.addEventListener('click', () => renderWorkbench(btn.getAttribute('data-scenario') || 'php'));
    });
    document.querySelectorAll('button[data-motor]').forEach((btn) => {
      btn.addEventListener('click', () => renderMotor(btn.getAttribute('data-motor') || 'M0'));
    });
    const search = document.getElementById('schemaSearch');
    if (search) search.addEventListener('input', () => renderSchemaExplorer());
    document.querySelectorAll('button[data-group]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeGroup = btn.getAttribute('data-group') || 'all';
        document.querySelectorAll('button[data-group]').forEach((b) => b.classList.toggle('active', b === btn));
        renderSchemaExplorer();
      });
    });

    const live = document.getElementById('copyLiveStatus');
    document.querySelectorAll('button[data-copy-target]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const targetId = btn.getAttribute('data-copy-target');
        const target = targetId ? document.getElementById(targetId) : null;
        if (!target) return;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(target.textContent || '');
          }
          btn.textContent = t('copiedBtn');
          if (live) live.textContent = t('copyDoneAria');
          window.setTimeout(() => { btn.textContent = t('copyBtn'); }, 2000);
        } catch { /* ignore */ }
      });
    });

    const topBtn = document.getElementById('scrollTopBtn');
    if (topBtn) {
      const onScroll = () => topBtn.classList.toggle('is-visible', window.scrollY > 240);
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
      topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    wireControls();
    renderWorkbench('php');
    applyLang(detectInitialLang(), false);
    await loadSiteData();
    refreshLiveStats();
  });
})();
