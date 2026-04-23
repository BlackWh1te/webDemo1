(function() {
  'use strict';

  const state = {
    offers: [],
    filtered: [],
    categories: [],
    currentPage: 1,
    perPage: 12,
    searchTerm: '',
    categoryId: '',
    sortBy: 'newest'
  };

  const API_URL = window.location.origin;

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    initTheme();
    initMobileMenu();
    loadData();
    initFilters();
  }

  function initTheme() {
    const themeToggle = document.getElementById('themeToggle');
    if (!themeToggle) return;
    const savedTheme = localStorage.getItem('theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    themeToggle.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('theme', next);
    }, { passive: true });
  }

  function initMobileMenu() {
    const btn = document.getElementById('mobileMenuBtn');
    const nav = document.querySelector('.nav-menu');
    if (!btn || !nav) return;
    btn.addEventListener('click', () => {
      nav.classList.toggle('active');
      btn.classList.toggle('active');
    }, { passive: true });
  }

  async function loadData() {
    const grid = document.getElementById('offersGrid');
    if (!grid) return;

    try {
      const [offersRes, catRes] = await Promise.all([
        fetch(`${API_URL}/api/offers`),
        fetch(`${API_URL}/api/categories`)
      ]);

      state.offers = await offersRes.json();
      state.categories = await catRes.json();
      state.filtered = [...state.offers];

      populateCategories();
      applyFilters();
    } catch (error) {
      console.error('Error loading data:', error);
    }
  }

  function populateCategories() {
    const select = document.getElementById('categoryFilter');
    if (!select) return;

    state.categories.forEach(cat => {
      const option = document.createElement('option');
      option.value = cat.id;
      option.textContent = cat.name;
      select.appendChild(option);
    });
  }

  function initFilters() {
    const searchInput = document.getElementById('searchInput');
    const categorySelect = document.getElementById('categoryFilter');
    const sortSelect = document.getElementById('sortFilter');

    if (searchInput) {
      searchInput.addEventListener('input', debounce(() => {
        state.searchTerm = searchInput.value.toLowerCase();
        state.currentPage = 1;
        applyFilters();
      }, 300));
    }

    if (categorySelect) {
      categorySelect.addEventListener('change', () => {
        state.categoryId = categorySelect.value;
        state.currentPage = 1;
        applyFilters();
      });
    }

    if (sortSelect) {
      sortSelect.addEventListener('change', () => {
        state.sortBy = sortSelect.value;
        applyFilters();
      });
    }
  }

  function applyFilters() {
    let filtered = [...state.offers];

    if (state.searchTerm) {
      filtered = filtered.filter(offer =>
        offer.title.toLowerCase().includes(state.searchTerm) ||
        (offer.description && offer.description.toLowerCase().includes(state.searchTerm)) ||
        (offer.discount_code && offer.discount_code.toLowerCase().includes(state.searchTerm))
      );
    }

    if (state.categoryId) {
      filtered = filtered.filter(offer => offer.category_id == state.categoryId);
    }

    switch (state.sortBy) {
      case 'price-low':
        filtered.sort((a, b) => a.discounted_price - b.discounted_price);
        break;
      case 'price-high':
        filtered.sort((a, b) => b.discounted_price - a.discounted_price);
        break;
      case 'discount':
        filtered.sort((a, b) => {
          const discA = (1 - a.discounted_price / a.original_price);
          const discB = (1 - b.discounted_price / b.original_price);
          return discB - discA;
        });
        break;
      default:
        filtered.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }

    state.filtered = filtered;
    renderOffers();
  }

  function renderOffers() {
    const grid = document.getElementById('offersGrid');
    if (!grid) return;

    const start = (state.currentPage - 1) * state.perPage;
    const end = start + state.perPage;
    const pageOffers = state.filtered.slice(start, end);

    if (pageOffers.length === 0) {
      grid.innerHTML = '<p class="empty-message">No offers found matching your criteria</p>';
      document.getElementById('pagination').innerHTML = '';
      return;
    }

    grid.innerHTML = pageOffers.map(offer => createOfferCard(offer)).join('');

    grid.querySelectorAll('.copy-btn').forEach(btn => {
      btn.addEventListener('click', function() {
        const code = this.dataset.code;
        if (code) copyCode(code, this);
      }, { passive: true });
    });

    renderPagination();
  }

  function createOfferCard(offer) {
    const discount = Math.round((1 - offer.discounted_price / offer.original_price) * 100);
    const isExpiringSoon = offer.expiry_date && new Date(offer.expiry_date) - new Date() < 7 * 24 * 60 * 60 * 1000;

    return `
      <article class="offer-card">
        <div class="offer-header">
          <span>Special Deal</span>
          <span class="offer-category">${escapeHtml(offer.category_name) || 'General'}</span>
        </div>
        <div class="offer-body">
          <h3 class="offer-title">${escapeHtml(offer.title)}</h3>
          ${offer.description ? `<p class="offer-description">${escapeHtml(offer.description)}</p>` : ''}
          <div class="offer-pricing">
            <span class="original-price">$${offer.original_price.toFixed(2)}</span>
            <span class="discounted-price">$${offer.discounted_price.toFixed(2)}</span>
            <span class="discount-badge">${discount}% OFF</span>
          </div>
          ${offer.discount_code ? `
            <div class="discount-code">
              Code: <span>${escapeHtml(offer.discount_code)}</span>
            </div>
          ` : ''}
        </div>
        <div class="offer-footer">
          ${offer.expiry_date ? `
            <span class="expiry-date ${isExpiringSoon ? 'warning' : ''}">
              ${isExpiringSoon ? '⚠️ ' : ''}Expires: ${new Date(offer.expiry_date).toLocaleDateString()}
            </span>
          ` : '<span></span>'}
          ${offer.discount_code ? `
            <button class="copy-btn" data-code="${escapeHtml(offer.discount_code)}">Copy Code</button>
          ` : ''}
        </div>
      </article>
    `;
  }

  function renderPagination() {
    const container = document.getElementById('pagination');
    if (!container) return;

    const totalPages = Math.ceil(state.filtered.length / state.perPage);
    if (totalPages <= 1) {
      container.innerHTML = '';
      return;
    }

    let html = '';

    if (state.currentPage > 1) {
      html += `<button class="pagination-btn" onclick="goToPage(${state.currentPage - 1})">Prev</button>`;
    }

    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || (i >= state.currentPage - 1 && i <= state.currentPage + 1)) {
        html += `<button class="pagination-btn ${i === state.currentPage ? 'active' : ''}" onclick="goToPage(${i})">${i}</button>`;
      } else if (i === state.currentPage - 2 || i === state.currentPage + 2) {
        html += `<span class="pagination-ellipsis">...</span>`;
      }
    }

    if (state.currentPage < totalPages) {
      html += `<button class="pagination-btn" onclick="goToPage(${state.currentPage + 1})">Next</button>`;
    }

    container.innerHTML = html;
  }

  window.goToPage = function(page) {
    state.currentPage = page;
    renderOffers();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  function copyCode(code, btn) {
    if (!code || !btn) return;
    navigator.clipboard.writeText(code).then(() => {
      btn.textContent = 'Copied!';
      btn.style.background = 'var(--success)';
      setTimeout(() => {
        btn.textContent = 'Copy Code';
        btn.style.background = '';
      }, 2000);
    });
  }

  function escapeHtml(text) {
    if (text == null) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function debounce(fn, delay) {
    let timer;
    return function(...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

})();