const API_URL = window.location.origin;

(function() {
  'use strict';

  const state = {
    offers: [],
    loading: false,
    error: null,
    retryCount: 0,
    maxRetries: 3
  };

  document.addEventListener('DOMContentLoaded', init, { once: true });

  function init() {
    initTheme();
    initMobileMenu();
    initScrollAnimations();
    initParallax();
    loadOffers();
    initCacheClear();
  }

  function initParallax() {
    let ticking = false;
    let mouseX = 0, mouseY = 0;
    const smoke = document.querySelector('.hero-smoke');
    const glow = document.querySelector('.hero-glow');
    const header = document.querySelector('.apalon-header');
    const container = document.querySelector('.hero-container');

    document.addEventListener('mousemove', (e) => {
      mouseX = (e.clientX / window.innerWidth - 0.5) * 20;
      mouseY = (e.clientY / window.innerHeight - 0.5) * 20;

      if (container) {
        container.style.transform = `translate(${mouseX}px, ${mouseY}px)`;
      }

      if (smoke) {
        const clouds = smoke.querySelectorAll('.smoke-cloud');
        clouds.forEach((cloud, i) => {
          const depth = (i + 1) * 5;
          cloud.style.transform = `translate(${mouseX * depth}px, ${mouseY * depth}px)`;
        });
      }
    }, { passive: true });

    window.addEventListener('scroll', () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          const scrolled = window.scrollY;
          const rate = scrolled * 0.3;

          if (smoke) {
            smoke.style.transform = `translateY(${rate}px)`;
            smoke.style.opacity = Math.max(0, 1 - scrolled / 500);
          }

          if (glow) {
            const scale = 1 + scrolled * 0.0005;
            const opacity = Math.max(0.3, 0.5 - scrolled * 0.001);
            glow.style.transform = `translate(-50%, -50%) scale(${scale})`;
            glow.style.opacity = opacity;
          }

          if (header) {
            header.classList.toggle('scrolled', scrolled > 50);
          }

          ticking = false;
        });
        ticking = true;
      }
    }, { passive: true });
  }

  function initTheme() {
    const themeToggle = document.getElementById('themeToggle');
    if (!themeToggle) return;

    const savedTheme = localStorage.getItem('theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = savedTheme || (prefersDark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', theme);

    const toggleHandler = () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('theme', next);
      localStorage.setItem('themeUpdated', Date.now().toString());
    };

    themeToggle.addEventListener('click', toggleHandler, { passive: true });
  }

  function initMobileMenu() {
    const btn = document.getElementById('mobileMenuBtn');
    const nav = document.querySelector('.nav-menu');
    const header = document.querySelector('.apalon-header');

    if (!btn || !nav) return;

    const closeMenu = () => {
      nav.classList.remove('active');
      btn.classList.remove('active');
    };

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      nav.classList.toggle('active');
      btn.classList.toggle('active');
    }, { passive: true });

    document.querySelectorAll('.nav-link').forEach(link => {
      link.addEventListener('click', closeMenu, { passive: true });
    });

    document.addEventListener('click', (e) => {
      if (nav.classList.contains('active') && !nav.contains(e.target) && !btn.contains(e.target)) {
        closeMenu();
      }
    }, { passive: true });

    if ('ontouchstart' in window) {
      document.body.classList.add('touch-device');
    }
  }

  function initScrollAnimations() {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('animate-fade-in-up');
          entry.target.style.opacity = '1';
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });

    const elements = document.querySelectorAll('.section-header, .offer-card, .category-card');
    elements.forEach((el, i) => {
      el.style.opacity = '0';
      el.style.transitionDelay = `${(i % 6) * 0.1}s`;
      observer.observe(el);
    });
  }

  function initCacheClear() {
    const themeUpdated = localStorage.getItem('themeUpdated');
    if (themeUpdated && Date.now() - parseInt(themeUpdated, 10) > 7 * 24 * 60 * 60 * 1000) {
      localStorage.removeItem('themeUpdated');
    }
  }

  async function loadOffers() {
    const grid = document.getElementById('offersGrid');
    if (!grid) return;

    if (state.loading) return;
    state.loading = true;

    if (state.retryCount === 0) {
      grid.innerHTML = renderSkeletonCards(6);
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      const res = await fetch(`${API_URL}/api/offers`, {
        signal: controller.signal,
        headers: { 'Accept': 'application/json' }
      });

      clearTimeout(timeoutId);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const offers = await res.json();

      if (!Array.isArray(offers)) {
        throw new Error('Invalid response format');
      }

      state.offers = offers;
      state.error = null;
      state.retryCount = 0;

      displayOffers(offers.slice(0, 6));
    } catch (error) {
      state.retryCount++;
      state.error = error.message;

      console.error('Load offers error:', error.message);

      if (state.retryCount < state.maxRetries) {
        setTimeout(loadOffers, Math.min(1000 * Math.pow(2, state.retryCount), 10000));
      } else {
        grid.innerHTML = renderError(error.message);
      }
    } finally {
      state.loading = false;
    }
  }

  function displayOffers(offers) {
    const grid = document.getElementById('offersGrid');
    if (!grid) return;

    if (!offers || offers.length === 0) {
      grid.innerHTML = '<p class="empty-message">No offers available</p>';
      return;
    }

    grid.innerHTML = offers.map((offer, i) => createOfferCard(offer, i)).join('');

    grid.querySelectorAll('.copy-btn').forEach(btn => {
      btn.addEventListener('click', function() {
        const code = this.dataset.code;
        if (code) copyCode(code, this);
      }, { passive: true });
    });
  }

  function createOfferCard(offer, index) {
    if (!offer || typeof offer !== 'object') return '';

    const discount = offer.original_price > 0 && offer.discounted_price > 0
      ? Math.round((1 - offer.discounted_price / offer.original_price) * 100)
      : 0;

    const isExpiringSoon = offer.expiry_date
      ? new Date(offer.expiry_date) - new Date() < 7 * 24 * 60 * 60 * 1000
      : false;

    const safeTitle = escapeHtml(offer.title || '');
    const safeDesc = escapeHtml(offer.description || '');
    const safeCategory = escapeHtml(offer.category_name || 'General');
    const safeCode = escapeHtml(offer.discount_code || '');

    const originalPrice = parseFloat(offer.original_price) || 0;
    const discountedPrice = parseFloat(offer.discounted_price) || 0;
    const expiryDate = offer.expiry_date
      ? new Date(offer.expiry_date).toLocaleDateString()
      : '';

    return `
      <article class="offer-card" style="animation-delay: ${index * 0.1}s" aria-label="${safeTitle}">
        <div class="offer-header">
          <span>Special Deal</span>
          <span class="offer-category">${safeCategory}</span>
        </div>
        <div class="offer-body">
          <h3 class="offer-title">${safeTitle}</h3>
          ${safeDesc ? `<p class="offer-description">${safeDesc}</p>` : ''}
          <div class="offer-pricing">
            <span class="original-price" aria-label="Original price">$${originalPrice.toFixed(2)}</span>
            <span class="discounted-price" aria-label="Discounted price">$${discountedPrice.toFixed(2)}</span>
            <span class="discount-badge" aria-label="${discount}% off">${discount}% OFF</span>
          </div>
          ${safeCode ? `
            <div class="discount-code">
              Code: <span>${safeCode}</span>
            </div>
          ` : ''}
        </div>
        <div class="offer-footer">
          ${expiryDate ? `
            <span class="expiry-date ${isExpiringSoon ? 'warning' : ''}">
              ${isExpiringSoon ? '⚠️ ' : ''}Expires: ${expiryDate}
            </span>
          ` : '<span></span>'}
          ${safeCode ? `
            <button class="copy-btn" data-code="${safeCode}" aria-label="Copy discount code">Copy Code</button>
          ` : ''}
        </div>
      </article>
    `;
  }

  function copyCode(code, btn) {
    if (!code || !btn) return;

    navigator.clipboard.writeText(code).then(() => {
      const original = btn.textContent;
      btn.textContent = 'Copied!';
      btn.setAttribute('aria-pressed', 'true');
      btn.style.background = 'var(--success)';

      setTimeout(() => {
        btn.textContent = original;
        btn.removeAttribute('aria-pressed');
        btn.style.background = '';
      }, 2000);
    }).catch((err) => {
      console.error('Copy failed:', err);
    });
  }

  function escapeHtml(text) {
    if (text == null || typeof text !== 'string') return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function renderSkeletonCards(count) {
    return Array(count).fill(`
      <div class="offer-card skeleton">
        <div class="offer-header skeleton-header"></div>
        <div class="offer-body">
          <div class="skeleton-title"></div>
          <div class="skeleton-text"></div>
          <div class="skeleton-text short"></div>
        </div>
      </div>
    `).join('');
  }

  function renderError(message) {
    return `
      <p class="error-message" role="alert">
        Failed to load offers
        ${message ? `<small>(${escapeHtml(message)})</small>` : ''}
        <button onclick="loadOffers()">Retry</button>
      </p>
    `;
  }

  window.loadOffers = loadOffers;

})();