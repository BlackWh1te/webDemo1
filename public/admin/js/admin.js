const API_URL = window.location.origin.replace('/admin', '');

let currentOffers = [];
let categories = [];

async function loadAdminData() {
  try {
    const [offersRes, categoriesRes] = await Promise.all([
      fetch(`${API_URL}/api/offers`),
      fetch(`${API_URL}/api/categories`)
    ]);
    currentOffers = await offersRes.json();
    categories = await categoriesRes.json();
    renderTable();
    populateCategorySelect();
  } catch (error) {
    console.error('Error loading admin data:', error);
  }
}

function renderTable() {
  const tbody = document.getElementById('offersTableBody');
  tbody.innerHTML = '';
  
  currentOffers.forEach(offer => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${offer.id}</td>
      <td>${offer.title}</td>
      <td>$${offer.original_price.toFixed(2)}</td>
      <td>$${offer.discounted_price.toFixed(2)}</td>
      <td>${offer.discount_code || '-'}</td>
      <td>${offer.category_name || 'General'}</td>
      <td>${offer.expiry_date ? new Date(offer.expiry_date).toLocaleDateString() : '-'}</td>
      <td>
        <span class="status-badge ${offer.is_active ? 'status-active' : 'status-inactive'}">
          ${offer.is_active ? 'Active' : 'Inactive'}
        </span>
      </td>
      <td>
        <button class="action-btn edit-btn" onclick="editOffer(${offer.id})">Edit</button>
        <button class="action-btn delete-btn" onclick="deleteOffer(${offer.id})">Delete</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function populateCategorySelect() {
  const select = document.getElementById('category_id');
  select.innerHTML = '<option value="">Select Category</option>';
  categories.forEach(cat => {
    const option = document.createElement('option');
    option.value = cat.id;
    option.textContent = cat.name;
    select.appendChild(option);
  });
}

function openModal(offer = null) {
  const modal = document.getElementById('offerModal');
  const form = document.getElementById('offerForm');
  const modalTitle = document.getElementById('modalTitle');
  
  form.reset();
  document.getElementById('offerId').value = '';
  
  if (offer) {
    modalTitle.textContent = 'Edit Offer';
    document.getElementById('offerId').value = offer.id;
    document.getElementById('title').value = offer.title;
    document.getElementById('description').value = offer.description || '';
    document.getElementById('original_price').value = offer.original_price;
    document.getElementById('discounted_price').value = offer.discounted_price;
    document.getElementById('discount_code').value = offer.discount_code || '';
    document.getElementById('category_id').value = offer.category_id || '';
    document.getElementById('expiry_date').value = offer.expiry_date || '';
    document.getElementById('is_active').value = offer.is_active ? '1' : '0';
  } else {
    modalTitle.textContent = 'Add New Offer';
  }
  
  modal.classList.add('active');
}

function closeModal() {
  document.getElementById('offerModal').classList.remove('active');
}

function editOffer(id) {
  const offer = currentOffers.find(o => o.id === id);
  if (offer) openModal(offer);
}

async function deleteOffer(id) {
  if (!confirm('Are you sure you want to delete this offer?')) return;
  
  try {
    const res = await fetch(`${API_URL}/api/offers/${id}`, { method: 'DELETE' });
    if (res.ok) {
      currentOffers = currentOffers.filter(o => o.id !== id);
      renderTable();
    }
  } catch (error) {
    console.error('Error deleting offer:', error);
  }
}

document.getElementById('addOfferBtn').addEventListener('click', () => openModal());

document.getElementById('offerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const id = document.getElementById('offerId').value;
  const data = {
    title: document.getElementById('title').value,
    description: document.getElementById('description').value,
    original_price: parseFloat(document.getElementById('original_price').value),
    discounted_price: parseFloat(document.getElementById('discounted_price').value),
    discount_code: document.getElementById('discount_code').value,
    category_id: document.getElementById('category_id').value || null,
    expiry_date: document.getElementById('expiry_date').value,
    is_active: parseInt(document.getElementById('is_active').value)
  };
  
  try {
    const method = id ? 'PUT' : 'POST';
    const url = id ? `${API_URL}/api/offers/${id}` : `${API_URL}/api/offers`;
    
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    
    if (res.ok) {
      closeModal();
      loadAdminData();
    }
  } catch (error) {
    console.error('Error saving offer:', error);
  }
});

document.getElementById('logoutBtn').addEventListener('click', () => {
  window.location.href = '/';
});

loadAdminData();