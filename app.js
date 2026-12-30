/**
 * Skepsi — Minimalist Blog Engine
 *
 * Static blog powered by markdown files.
 * Articles are listed in articles/posts.json and stored as .md files.
 */

(function () {
  'use strict';

  // --- DOM Elements ---
  const siteLogo          = document.getElementById('site-logo');
  const heroSection       = document.getElementById('hero-section');
  const articleList       = document.getElementById('article-list');
  const articlesContainer = document.getElementById('articles-container');
  const loadingState      = document.getElementById('loading-state');
  const emptyState        = document.getElementById('empty-state');
  const articleReader     = document.getElementById('article-reader');
  const articleTitle      = document.getElementById('article-title');
  const articleDate       = document.getElementById('article-date');
  const articleContent    = document.getElementById('article-content');
  const backButton        = document.getElementById('back-button');
  const themeToggle       = document.getElementById('theme-toggle');
  const themeColorMeta    = document.querySelector('meta[name="theme-color"]');
  const footerYear        = document.getElementById('footer-year');
  const progressBar       = document.getElementById('progress-bar');
  const tocMobile         = document.getElementById('toc-mobile');
  const tocMobileToggle   = document.getElementById('toc-mobile-toggle');
  const tocMobileList     = document.getElementById('toc-mobile-list');
  const tocChevron        = document.getElementById('toc-chevron');
  const tocDesktop        = document.getElementById('toc-desktop');
  const tocDesktopList    = document.getElementById('toc-desktop-list');
  const articleNav        = document.getElementById('article-nav');
  const navPrev           = document.getElementById('nav-prev');
  const navPrevTitle      = document.getElementById('nav-prev-title');
  const navNext           = document.getElementById('nav-next');
  const navNextTitle      = document.getElementById('nav-next-title');
  const shareButton       = document.getElementById('share-button');
  const shareIcon         = document.getElementById('share-icon');
  const shareLabel        = document.getElementById('share-label');
  const tabArticles       = document.getElementById('tab-articles');
  const tabShots          = document.getElementById('tab-shots');
  const shotsView         = document.getElementById('shots-view');
  const shotsContainer    = document.getElementById('shots-container');
  const shotsLoading      = document.getElementById('shots-loading');

  // --- State ---
  let tocHeadings         = [];
  let scrollRAF           = null;
  let revealObserver      = null;
  let activeTab           = 'articles';
  let activeShot          = null;
  let postsPromise        = null;
  let articleListRendered = false;
  let loadRequestId       = 0;
  let shotsLoaded         = false;
  let shotsPromise        = null;
  const articleCache      = new Map();
  const copyTimers        = new WeakMap();

  // --- Footer year ---
  footerYear.textContent = new Date().getFullYear();

  // --- Theme ---
  function getStoredTheme() {
    try { return localStorage.getItem('skepsi-theme'); } catch { return null; }
  }

  function applyTheme(theme, persist) {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    if (themeColorMeta) themeColorMeta.setAttribute('content', isDark ? '#000000' : '#ffffff');
    if (persist) {
      try { localStorage.setItem('skepsi-theme', theme); } catch {}
    }
  }

  function initTheme() {
    const stored = getStoredTheme();
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    applyTheme(stored || (media.matches ? 'dark' : 'light'), false);

    // Follow OS theme changes when the user hasn't picked a manual preference
    media.addEventListener('change', (e) => {
      if (!getStoredTheme()) applyTheme(e.matches ? 'dark' : 'light', false);
    });
  }

  themeToggle.addEventListener('click', () => {
    applyTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark', true);
  });

  initTheme();

  // --- Markdown & sanitization ---
  marked.setOptions({ breaks: true, gfm: true });

  function renderMarkdown(md) {
    const raw = marked.parse(md);
    return window.DOMPurify ? window.DOMPurify.sanitize(raw) : raw;
  }

  // --- Helpers ---
  function formatDate(dateString) {
    return new Date(dateString + 'T00:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  }

  function formatDateShort(dateString) {
    return new Date(dateString + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function getParam(key) {
    return new URLSearchParams(window.location.search).get(key);
  }

  function setParams(obj) {
    const url = new URL(window.location.href);
    Object.entries(obj).forEach(([k, v]) => {
      if (v == null) url.searchParams.delete(k);
      else url.searchParams.set(k, v);
    });
    return url;
  }

  function articleHref(slug) {
    return `?article=${encodeURIComponent(slug)}`;
  }

  function isPlainLeftClick(e) {
    return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
  }

  function slugify(text) {
    return text.toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').trim();
  }

  async function copyText(text) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const inp = document.createElement('input');
    inp.value = text;
    inp.setAttribute('readonly', '');
    inp.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(inp);
    inp.select();
    const ok = document.execCommand('copy');
    inp.remove();
    if (!ok) throw new Error('Copy failed');
  }

  async function handleCopyButton(text, button, labelEl, copiedClass, onSuccess) {
    const prevTimer = copyTimers.get(button);
    if (prevTimer) clearTimeout(prevTimer);

    try {
      await copyText(text);
      if (onSuccess) onSuccess();
      labelEl.textContent = 'Copied!';
      button.classList.add(copiedClass);
    } catch {
      labelEl.textContent = 'Failed';
      button.classList.remove(copiedClass);
    }

    const timer = setTimeout(() => {
      labelEl.textContent = 'Share';
      button.classList.remove(copiedClass);
      copyTimers.delete(button);
    }, 2000);
    copyTimers.set(button, timer);
  }

  // --- Cached data loaders ---
  function getPosts() {
    if (!postsPromise) {
      postsPromise = fetch('articles/posts.json')
        .then((res) => {
          if (!res.ok) throw new Error('Failed to load posts index');
          return res.json();
        })
        .then((posts) => posts.slice().sort((a, b) => new Date(b.date) - new Date(a.date)))
        .catch((err) => {
          postsPromise = null;
          throw err;
        });
    }
    return postsPromise;
  }

  function getArticleMarkdown(slug) {
    if (articleCache.has(slug)) return Promise.resolve(articleCache.get(slug));
    return fetch(`articles/${encodeURIComponent(slug)}.md`)
      .then((res) => {
        if (!res.ok) throw new Error('Not found');
        return res.text();
      })
      .then((text) => {
        const cleaned = text.replace(/^---[\s\S]*?---\n*/, '');
        articleCache.set(slug, cleaned);
        return cleaned;
      });
  }

  // --- Routing ---
  function navigateToArticle(slug) {
    window.history.pushState({}, '', setParams({ article: slug, tab: null, shot: null }));
    loadArticle(slug);
  }

  function navigateToHome() {
    window.history.pushState({}, '', setParams({ article: null, tab: null, shot: null }));
    showArticleList();
    setActiveTab('articles');
    ensureArticleListLoaded();
  }

  function navigateToShots(shotIndex) {
    const params = { article: null, tab: 'shots', shot: shotIndex != null ? shotIndex : null };
    window.history.pushState({}, '', setParams(params));
    showShotsView(shotIndex);
  }

  // --- Tabs ---
  function setActiveTab(tab) {
    activeTab = tab;
    const isArticles = tab === 'articles';
    const isShots = tab === 'shots';
    tabArticles.classList.toggle('tab-active', isArticles);
    tabShots.classList.toggle('tab-active', isShots);
    if (isArticles) tabArticles.setAttribute('aria-current', 'page');
    else tabArticles.removeAttribute('aria-current');
    if (isShots) tabShots.setAttribute('aria-current', 'page');
    else tabShots.removeAttribute('aria-current');
  }

  siteLogo.addEventListener('click', (e) => {
    if (!isPlainLeftClick(e)) return;
    e.preventDefault();
    if (activeTab === 'articles' && articleReader.classList.contains('hidden')) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    navigateToHome();
  });

  tabArticles.addEventListener('click', () => {
    if (activeTab === 'articles' && articleReader.classList.contains('hidden')) return;
    navigateToHome();
  });

  tabShots.addEventListener('click', () => {
    if (activeTab === 'shots') {
      if (activeShot != null) {
        deactivateShot();
        window.history.replaceState({}, '', setParams({ tab: 'shots', shot: null }));
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    navigateToShots();
  });

  backButton.addEventListener('click', () => {
    navigateToHome();
  });

  // --- Views ---
  function showArticleList() {
    loadRequestId++;
    heroSection.classList.remove('hidden');
    articleList.classList.remove('hidden');
    shotsView.classList.add('hidden');
    articleReader.classList.add('hidden');
    progressBar.classList.add('hidden');
    progressBar.style.width = '0%';
    document.title = 'Skepsi';
    cleanupArticleView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function showShotsView(highlightIndex) {
    loadRequestId++;
    heroSection.classList.add('hidden');
    articleList.classList.add('hidden');
    articleReader.classList.add('hidden');
    progressBar.classList.add('hidden');
    progressBar.style.width = '0%';
    cleanupArticleView();
    shotsView.classList.remove('hidden');
    shotsView.classList.remove('page-enter');
    void shotsView.offsetWidth;
    shotsView.classList.add('page-enter');
    document.title = 'Shots! — Skepsi';
    setActiveTab('shots');
    window.scrollTo({ top: 0, behavior: 'instant' });
    loadShots(highlightIndex);
  }

  function showArticleReader() {
    heroSection.classList.add('hidden');
    articleList.classList.add('hidden');
    shotsView.classList.add('hidden');
    articleReader.classList.remove('hidden');
    articleReader.classList.remove('page-enter');
    void articleReader.offsetWidth;
    articleReader.classList.add('page-enter');
    progressBar.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function setMobileTocOpen(open) {
    tocMobileList.classList.toggle('hidden', !open);
    tocMobileToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    tocChevron.style.transform = open ? 'rotate(180deg)' : '';
  }

  function cleanupArticleView() {
    tocHeadings = [];
    tocDesktopList.innerHTML = '';
    tocMobileList.innerHTML = '';
    tocMobile.classList.add('hidden');
    tocDesktop.classList.add('hidden');
    setMobileTocOpen(false);
    articleNav.classList.add('hidden');
    navPrev.classList.add('hidden');
    navNext.classList.add('hidden');
    if (revealObserver) { revealObserver.disconnect(); revealObserver = null; }
  }

  // --- Progress bar ---
  function updateProgressBar() {
    if (articleReader.classList.contains('hidden')) return;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    progressBar.style.width = Math.min(docHeight > 0 ? (window.scrollY / docHeight) * 100 : 0, 100) + '%';
  }

  // --- TOC ---
  function generateTOC() {
    const headings = articleContent.querySelectorAll('h1, h2, h3');
    tocHeadings = [];
    if (headings.length < 2) {
      tocMobile.classList.add('hidden');
      tocDesktop.classList.add('hidden');
      return;
    }

    headings.forEach((heading, index) => {
      if (!heading.id) heading.id = slugify(heading.textContent) || `heading-${index}`;
      const baseId = heading.id;
      let counter = 1;
      while (tocHeadings.some((h) => h.id === heading.id)) heading.id = `${baseId}-${counter++}`;
      tocHeadings.push({ id: heading.id, text: heading.textContent, level: heading.tagName.toLowerCase(), element: heading });
    });

    [tocDesktopList, tocMobileList].forEach((list, isM) => {
      list.innerHTML = '';
      tocHeadings.forEach((h) => {
        const a = document.createElement('a');
        a.href = `#${h.id}`;
        a.textContent = h.text;
        a.className = isM
          ? `toc-link-mobile${h.level === 'h3' ? ' toc-link-mobile-h3' : ''}`
          : `toc-link${h.level === 'h3' ? ' toc-link-h3' : ''}`;
        if (!isM) a.setAttribute('data-toc-id', h.id);
        a.addEventListener('click', (e) => {
          e.preventDefault();
          if (isM) setMobileTocOpen(false);
          document.getElementById(h.id)?.scrollIntoView({ behavior: 'smooth' });
        });
        list.appendChild(a);
      });
    });

    tocMobile.classList.remove('hidden');
    tocDesktop.classList.remove('hidden');
    updateActiveTOC();
  }

  function updateActiveTOC() {
    if (!tocHeadings.length || articleReader.classList.contains('hidden')) return;
    const scrollPos = window.scrollY + 120;
    let activeId = tocHeadings[0]?.id;
    for (let i = tocHeadings.length - 1; i >= 0; i--) {
      const top = tocHeadings[i].element.getBoundingClientRect().top + window.scrollY;
      if (top <= scrollPos) { activeId = tocHeadings[i].id; break; }
    }
    tocDesktopList.querySelectorAll('.toc-link').forEach((l) =>
      l.classList.toggle('active', l.getAttribute('data-toc-id') === activeId));
  }

  tocMobileToggle.addEventListener('click', () => {
    setMobileTocOpen(tocMobileList.classList.contains('hidden'));
  });

  // --- Scroll reveal ---
  function setupScrollReveal() {
    articleContent.querySelectorAll('h1,h2,h3,p,blockquote,pre,ul,ol,.table-wrapper,table,hr,img')
      .forEach((el) => el.classList.add('reveal'));
    document.getElementById('article-meta')?.classList.add('reveal');

    revealObserver = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('revealed');
          revealObserver.unobserve(e.target);
        }
      }),
      { threshold: 0, rootMargin: '0px 0px -24px 0px' }
    );
    document.querySelectorAll('.reveal').forEach((el) => revealObserver.observe(el));
  }

  // --- Scroll handler ---
  function onScroll() {
    if (articleReader.classList.contains('hidden') || scrollRAF) return;
    scrollRAF = requestAnimationFrame(() => {
      updateProgressBar();
      updateActiveTOC();
      scrollRAF = null;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });

  // --- Load articles index ---
  async function ensureArticleListLoaded() {
    if (articleListRendered) return;
    try {
      const posts = await getPosts();
      loadingState.classList.add('hidden');
      if (posts.length) {
        renderArticleList(posts);
      } else {
        emptyState.classList.remove('hidden');
      }
      articleListRendered = true;
    } catch {
      loadingState.textContent = 'Could not load articles.';
    }
  }

  function renderArticleList(posts) {
    articlesContainer.innerHTML = '';
    const fragment = document.createDocumentFragment();

    posts.forEach((post) => {
      const item = document.createElement('div');
      item.className = 'article-item';

      const link = document.createElement('a');
      link.href = articleHref(post.slug);
      link.className = 'article-link cursor-pointer';
      link.setAttribute('data-slug', post.slug);

      const row = document.createElement('div');
      row.className = 'flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1 sm:gap-4';

      const textWrap = document.createElement('div');
      textWrap.className = 'min-w-0 flex-1';

      const title = document.createElement('h2');
      title.className = 'text-base sm:text-lg md:text-xl font-serif font-normal leading-snug mb-0.5 sm:mb-1';
      title.textContent = post.title;
      textWrap.appendChild(title);

      if (post.excerpt) {
        const excerpt = document.createElement('p');
        excerpt.className = 'text-sm text-black/60 dark:text-white/60 font-light line-clamp-2 sm:line-clamp-1';
        excerpt.textContent = post.excerpt;
        textWrap.appendChild(excerpt);
      }

      const time = document.createElement('time');
      time.dateTime = post.date;
      time.className = 'text-xs font-mono text-black/55 dark:text-white/55 whitespace-nowrap sm:pt-1.5 tracking-wide';
      time.textContent = formatDateShort(post.date);

      row.appendChild(textWrap);
      row.appendChild(time);
      link.appendChild(row);

      link.addEventListener('click', (e) => {
        if (!isPlainLeftClick(e)) return;
        e.preventDefault();
        navigateToArticle(post.slug);
      });

      item.appendChild(link);
      fragment.appendChild(item);
    });

    articlesContainer.appendChild(fragment);
  }

  // --- Load article ---
  async function loadArticle(slug) {
    const requestId = ++loadRequestId;
    cleanupArticleView();
    showArticleReader();
    setActiveTab('articles');
    articleTitle.textContent = '';
    articleDate.textContent = '';
    articleContent.innerHTML = '<p class="text-black/55 dark:text-white/55 font-light">Loading...</p>';

    try {
      const [posts, content] = await Promise.all([
        getPosts(),
        getArticleMarkdown(slug).catch(() => null),
      ]);
      if (requestId !== loadRequestId) return;

      const post = posts.find((p) => p.slug === slug);
      if (!post || content == null) {
        articleTitle.textContent = 'Article not found';
        articleDate.textContent = '';
        articleContent.innerHTML = '<p class="text-black/60 dark:text-white/60">This article does not exist.</p>';
        progressBar.classList.add('hidden');
        progressBar.style.width = '0%';
        document.title = 'Article not found — Skepsi';
        return;
      }

      articleTitle.textContent = post.title;
      articleDate.textContent = formatDate(post.date);
      articleDate.dateTime = post.date;
      articleContent.innerHTML = renderMarkdown(content);

      articleContent.querySelectorAll('table').forEach((table) => {
        if (!table.parentElement.classList.contains('table-wrapper')) {
          const wrapper = document.createElement('div');
          wrapper.className = 'table-wrapper';
          table.parentNode.insertBefore(wrapper, table);
          wrapper.appendChild(table);
        }
      });

      generateTOC();
      setupScrollReveal();
      renderArticleNav(slug, posts);
      document.title = `${post.title} — Skepsi`;
    } catch {
      if (requestId !== loadRequestId) return;
      articleTitle.textContent = 'Error';
      articleDate.textContent = '';
      articleContent.innerHTML = '<p class="text-black/60 dark:text-white/60">Could not load this article.</p>';
      progressBar.classList.add('hidden');
      progressBar.style.width = '0%';
      document.title = 'Error — Skepsi';
    }
  }

  // --- Prev / Next nav ---
  function bindArticleNavLink(link, titleEl, post) {
    if (!post) {
      link.classList.add('hidden');
      link.onclick = null;
      return;
    }
    link.href = articleHref(post.slug);
    link.classList.remove('hidden');
    titleEl.textContent = post.title;
    link.onclick = (e) => {
      if (!isPlainLeftClick(e)) return;
      e.preventDefault();
      navigateToArticle(post.slug);
    };
  }

  function renderArticleNav(currentSlug, sortedPosts) {
    const idx = sortedPosts.findIndex((p) => p.slug === currentSlug);
    if (idx === -1) { articleNav.classList.add('hidden'); return; }
    const prev = idx < sortedPosts.length - 1 ? sortedPosts[idx + 1] : null;
    const next = idx > 0 ? sortedPosts[idx - 1] : null;
    if (!prev && !next) { articleNav.classList.add('hidden'); return; }
    articleNav.classList.remove('hidden');
    bindArticleNavLink(navPrev, navPrevTitle, prev);
    bindArticleNavLink(navNext, navNextTitle, next);
  }

  // --- Shots ---
  async function loadShots(highlightIndex) {
    if (!shotsLoaded) {
      if (!shotsPromise) {
        shotsPromise = fetch('articles/shots.md')
          .then((res) => {
            if (!res.ok) throw new Error('Failed to load shots');
            return res.text();
          })
          .then((text) => {
            const blocks = text.split(/\n\s*---\s*\n/).map((s) => s.trim()).filter((s) => s.length > 0);
            shotsLoading.classList.add('hidden');
            renderShots(blocks);
            shotsLoaded = true;
          })
          .catch(() => {
            shotsPromise = null;
            shotsLoading.textContent = 'Could not load shots.';
          });
      }
      await shotsPromise;
      if (!shotsLoaded) return;
    }

    if (activeTab !== 'shots') return;
    if (highlightIndex != null) {
      const idx = parseInt(highlightIndex, 10);
      if (!isNaN(idx)) requestAnimationFrame(() => activateShot(idx, true));
    } else {
      deactivateShot();
    }
  }

  function toggleShotSelection(idx) {
    if (activeShot === idx) {
      deactivateShot();
      window.history.replaceState({}, '', setParams({ tab: 'shots', shot: null }));
    } else {
      activateShot(idx, false);
      window.history.replaceState({}, '', setParams({ tab: 'shots', shot: idx }));
    }
  }

  function renderShots(blocks) {
    shotsContainer.innerHTML = '';
    const fragment = document.createDocumentFragment();
    const datePattern = /^[A-Za-z]{3,}\s+\d{1,2},?\s+\d{4}$/;

    blocks.forEach((block, i) => {
      const lines = block.split('\n');
      const firstLine = lines[0].trim();
      let date = '';
      let body = '';
      if (datePattern.test(firstLine)) {
        date = firstLine;
        body = lines.slice(1).join('\n').trim();
      } else {
        body = block;
      }

      const card = document.createElement('div');
      card.className = 'shot-card';
      card.id = `shot-${i}`;
      card.tabIndex = 0;
      card.style.animationDelay = `${Math.min(i, 10) * 0.05}s`;
      card.setAttribute('data-shot-index', i);

      card.innerHTML = `
        <div class="shot-header">
          <div class="shot-avatar" aria-hidden="true">P</div>
          <div class="shot-meta">
            <span class="shot-name">Pixcel25</span>
            <span class="shot-handle">@pixcel25</span>
          </div>
        </div>
        <div class="shot-text">${renderMarkdown(body)}</div>
        <div class="shot-footer">
          ${date ? `<time class="shot-date">${date}</time>` : '<span class="shot-date"></span>'}
          <button type="button" class="shot-share-btn" aria-label="Share this shot" data-index="${i}">
            <svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="18" cy="5" r="3" stroke-width="1.8"/>
              <circle cx="6" cy="12" r="3" stroke-width="1.8"/>
              <circle cx="18" cy="19" r="3" stroke-width="1.8"/>
              <path stroke-width="1.8" d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98"/>
            </svg>
            <span class="shot-share-label">Share</span>
          </button>
        </div>`;

      card.addEventListener('click', (e) => {
        if (e.target.closest('.shot-share-btn')) return;
        toggleShotSelection(i);
      });

      card.addEventListener('keydown', (e) => {
        if (e.target.closest('.shot-share-btn')) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleShotSelection(i);
        }
      });

      const shareBtn = card.querySelector('.shot-share-btn');
      const shareBtnLabel = shareBtn.querySelector('.shot-share-label');
      shareBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const fullUrl = setParams({ article: null, tab: 'shots', shot: i }).toString();
        handleCopyButton(fullUrl, shareBtn, shareBtnLabel, 'shot-share-copied');
      });

      fragment.appendChild(card);
    });

    shotsContainer.appendChild(fragment);
  }

  function activateShot(idx, scroll) {
    deactivateShot();
    const card = document.getElementById(`shot-${idx}`);
    if (!card) return;
    activeShot = idx;
    card.classList.add('shot-highlighted');
    card.setAttribute('aria-current', 'true');
    if (scroll) setTimeout(() => card.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
  }

  function deactivateShot() {
    if (activeShot != null) {
      const prev = document.getElementById(`shot-${activeShot}`);
      prev?.classList.remove('shot-highlighted');
      prev?.removeAttribute('aria-current');
    }
    activeShot = null;
  }

  // --- Article share button ---
  if (shareButton) {
    shareButton.addEventListener('click', () => {
      handleCopyButton(window.location.href, shareButton, shareLabel, 'copied', () => {
        shareIcon.classList.remove('share-animate');
        void shareIcon.offsetWidth;
        shareIcon.classList.add('share-animate');
      });
    });
  }

  // --- Browser back/forward ---
  window.addEventListener('popstate', () => {
    const slug = getParam('article');
    const tab  = getParam('tab');
    const shot = getParam('shot');
    if (slug) loadArticle(slug);
    else if (tab === 'shots') showShotsView(shot);
    else {
      showArticleList();
      setActiveTab('articles');
      ensureArticleListLoaded();
    }
  });

  // --- Init ---
  function init() {
    const slug = getParam('article');
    const tab  = getParam('tab');
    const shot = getParam('shot');

    if (slug) {
      loadArticle(slug);
    } else if (tab === 'shots') {
      showShotsView(shot);
    } else {
      setActiveTab('articles');
      ensureArticleListLoaded();
    }
  }

  init();
})();
