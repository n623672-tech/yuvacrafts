const API_URL = '/api';

// --- Shared Utilities ---
function showToast(message, isError = false) {
  const toast = document.getElementById('toastMessage');
  if (!toast) return;
  toast.textContent = message;
  toast.style.borderLeftColor = isError ? 'var(--danger-color)' : 'var(--success-color)';
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 3000);
}

function openModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.add('active');
  
  if (id === 'wishlistModal') renderWishlistModal();
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.remove('active');
}

// --- Dynamic Settings ---
async function fetchSettings() {
  try {
    const res = await fetch(`${API_URL}/settings`);
    const data = await res.json();
    
    // Populate Index
    if (data.phone) {
      document.querySelectorAll('.site-phone').forEach(el => {
        if (el.tagName === 'A') el.href = `tel:${data.phone}`;
        el.textContent = data.phone;
      });
    }
    if (data.email) {
      document.querySelectorAll('.site-email').forEach(el => {
        if (el.tagName === 'A') el.href = `mailto:${data.email}`;
        el.textContent = data.email;
      });
    }
    if (data.instagram) {
      document.querySelectorAll('.site-insta').forEach(el => {
        if (el.tagName === 'A') el.href = data.instagram;
      });
    }
    if (data.facebook) {
      document.querySelectorAll('.site-fb').forEach(el => {
        if (el.tagName === 'A') el.href = data.facebook;
      });
    }
    
    // Populate Admin settings form if exists
    const setPhone = document.getElementById('setPhone');
    if (setPhone) {
      setPhone.value = data.phone || '';
      document.getElementById('setEmail').value = data.email || '';
      document.getElementById('setInsta').value = data.instagram || '';
      document.getElementById('setFb').value = data.facebook || '';
      document.getElementById('setRazorKey').value = data.razorpay_key_id || '';
      document.getElementById('setRazorSecret').value = data.razorpay_key_secret || '';
    }
  } catch (err) {
    console.error("Error fetching settings:", err);
  }
}

// --- Wishlist Logic ---
let wishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');

function updateWishlistCount() {
  const countEl = document.getElementById('wishlistCount');
  if (countEl) countEl.textContent = `(${wishlist.length})`;
}

function toggleWishlist(productJson) {
  const product = JSON.parse(decodeURIComponent(productJson));
  const exists = wishlist.find(p => p.id === product.id);
  
  if (exists) {
    wishlist = wishlist.filter(p => p.id !== product.id);
    showToast('Removed from Wishlist');
  } else {
    wishlist.push(product);
    showToast('Added to Wishlist');
  }
  
  localStorage.setItem('wishlist', JSON.stringify(wishlist));
  updateWishlistCount();
  
  // Update heart icon if on index
  const heartIcon = document.getElementById(`heart-${product.id}`);
  if (heartIcon) {
    heartIcon.textContent = exists ? '🤍' : '❤️';
  }
}

function renderWishlistModal() {
  const container = document.getElementById('wishlistContainer');
  if (!container) return;
  
  if (wishlist.length === 0) {
    container.innerHTML = '<div style="text-align:center; padding: 2rem; color: var(--text-secondary);">Your wishlist is empty.</div>';
    return;
  }
  
  container.innerHTML = wishlist.map(p => `
    <div style="display: flex; gap: 1rem; align-items: center; background: var(--glass-bg); padding: 1rem; border-radius: 8px; border: 1px solid var(--border-color);">
      <img src="${p.image}" style="width: 60px; height: 60px; object-fit: cover; border-radius: 4px;">
      <div style="flex: 1;">
        <h4 style="margin-bottom: 0.2rem;">${p.name}</h4>
        <div style="color: var(--primary-color); font-weight: 600;">₹${p.price}</div>
      </div>
      <button onclick="toggleWishlist('${encodeURIComponent(JSON.stringify(p))}'); renderWishlistModal();" style="width: auto; background: transparent; border: none; font-size: 1.2rem;">🗑️</button>
    </div>
  `).join('');
}

// --- Track Order ---
const trackForm = document.getElementById('trackOrderForm');
if (trackForm) {
  trackForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const orderId = document.getElementById('trackOrderId').value.trim();
    const resEl = document.getElementById('trackResult');
    
    try {
      resEl.style.display = 'block';
      resEl.innerHTML = 'Fetching...';
      const res = await fetch(`${API_URL}/track/${orderId}`);
      const data = await res.json();
      
      if (data.success) {
        resEl.innerHTML = `
          <h4 style="margin-bottom: 0.5rem; color: var(--primary-color);">Status: <span style="text-transform: uppercase;">${data.status}</span></h4>
          <div><strong>Item:</strong> ${data.gift_name}</div>
          <div><strong>Amount:</strong> ₹${data.amount}</div>
        `;
      } else {
        resEl.innerHTML = `<span style="color: var(--danger-color);">${data.error}</span>`;
      }
    } catch (err) {
      resEl.innerHTML = `<span style="color: var(--danger-color);">Error fetching tracking info.</span>`;
    }
  });
}

// --- Customer Auth & Account ---
let isCustomerLoggedIn = false;

async function checkAuthStatus() {
  try {
    const res = await fetch(`${API_URL}/auth/check`);
    const data = await res.json();
    if (data.authenticated) {
      if (data.is_admin) {
        const adminLink = document.getElementById('adminLink');
        if (adminLink) adminLink.style.display = 'inline-block';
      } else {
        isCustomerLoggedIn = true;
        const accBtn = document.getElementById('accountBtn');
        if (accBtn) accBtn.textContent = '👤 My Account';
      }
    }
  } catch (err) { }
}

function handleAuthClick() {
  if (isCustomerLoggedIn) {
    openModal('myAccountModal');
    fetchMyOrders();
  } else {
    openModal('authModal');
  }
}

let authMode = 'login';
function toggleAuthMode() {
  const modeInput = document.getElementById('authMode');
  const title = document.getElementById('authTitle');
  const submitBtn = document.getElementById('authSubmitBtn');
  const toggleBtn = document.getElementById('authToggleBtn');
  
  if (authMode === 'login') {
    authMode = 'register';
    modeInput.value = 'register';
    title.textContent = 'Create Account';
    submitBtn.textContent = 'Register';
    toggleBtn.textContent = 'Already have an account? Login';
  } else {
    authMode = 'login';
    modeInput.value = 'login';
    title.textContent = 'Customer Login';
    submitBtn.textContent = 'Login';
    toggleBtn.textContent = 'Create an account instead';
  }
}

const authForm = document.getElementById('authForm');
if (authForm) {
  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const mode = document.getElementById('authMode').value;
    const email = document.getElementById('authEmail').value.trim();
    const phone = document.getElementById('authPhone').value.trim();
    
    try {
      const res = await fetch(`${API_URL}/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, phone })
      });
      const data = await res.json();
      
      if (data.success) {
        showToast(data.message);
        closeModal('authModal');
        checkAuthStatus();
      } else {
        showToast(data.message || data.error, true);
      }
    } catch (err) {
      showToast('Authentication failed', true);
    }
  });
}

async function logoutCustomer() {
  await fetch(`${API_URL}/auth/logout`, { method: 'POST' });
  isCustomerLoggedIn = false;
  document.getElementById('accountBtn').textContent = '👤 Account';
  closeModal('myAccountModal');
  showToast('Logged out');
}

async function fetchMyOrders() {
  const container = document.getElementById('myOrdersContainer');
  if (!container) return;
  
  container.innerHTML = '<div style="text-align:center; padding: 2rem;">Loading orders...</div>';
  try {
    const res = await fetch(`${API_URL}/my-orders`);
    const orders = await res.json();
    
    if (orders.length === 0) {
      container.innerHTML = '<div style="color: var(--text-secondary); text-align:center; padding: 1rem;">No orders found.</div>';
      return;
    }
    
    container.innerHTML = orders.map(o => `
      <div style="background: var(--glass-bg); padding: 1rem; border-radius: 8px; border: 1px solid var(--border-color);">
        <div style="display:flex; justify-content: space-between; margin-bottom: 0.5rem;">
          <strong>${o.id}</strong>
          <span class="status-badge ${o.status === 'pending' ? 'status-cod' : 'status-online'}">${o.status}</span>
        </div>
        <div style="color: var(--text-secondary); font-size: 0.9rem;">${o.gift_name}</div>
        <div style="color: var(--primary-color); font-weight: 600; margin-top: 0.5rem;">₹${o.amount}</div>
        <div style="color: var(--text-secondary); font-size: 0.8rem; margin-top: 0.5rem;">${new Date(o.date).toLocaleDateString()}</div>
      </div>
    `).join('');
  } catch (err) {
    container.innerHTML = '<div style="color: var(--danger-color);">Failed to load orders.</div>';
  }
}

// --- Storefront Products & Checkout ---
let currentCheckoutProduct = null;
let selectedPaymentMethod = 'online';
let allProducts = [];

async function fetchAndRenderProducts(category = 'All') {
  const container = document.getElementById('giftsContainer');
  if (!container) return;
  
  try {
    const url = category === 'All' ? `${API_URL}/products` : `${API_URL}/products?category=${encodeURIComponent(category)}`;
    const res = await fetch(url);
    const products = await res.json();
    allProducts = products;
    
    if (products.length === 0) {
      container.innerHTML = '<div style="text-align: center; grid-column: 1/-1; padding: 2rem; color: var(--text-secondary);">No gifts found in this category.</div>';
      return;
    }
    
    container.innerHTML = products.map(product => {
      const pJson = encodeURIComponent(JSON.stringify(product));
      const isWished = wishlist.find(w => w.id === product.id);
      return `
      <div class="gift-card group">
        <div style="position: absolute; top: 1rem; right: 1rem; z-index: 10; cursor: pointer; font-size: 1.5rem; background: rgba(0,0,0,0.5); border-radius: 50%; width: 40px; height: 40px; display: flex; align-items: center; justify-content: center; backdrop-filter: blur(5px);" onclick="toggleWishlist('${pJson}')" id="heart-${product.id}">
          ${isWished ? '🤍' : '❤️'}
        </div>
        <img src="${product.image || 'https://via.placeholder.com/300'}" alt="${product.name}" class="gift-image">
        <div class="gift-details">
          <h3 class="gift-title">${product.name}</h3>
          <p class="gift-desc">${product.description}</p>
          <div class="gift-price">₹${product.price}</div>
          <button class="gold-btn" onclick="openCheckout('${product.id}')">Buy Now</button>
        </div>
      </div>
    `}).join('');
  } catch (error) {
    container.innerHTML = '<div style="color: red; grid-column: 1/-1;">Failed to load products.</div>';
  }
}

function openCheckout(productId) {
  const product = allProducts.find(p => p.id === productId);
  if (!product) return;
  
  currentCheckoutProduct = product;
  document.getElementById('checkoutProductId').value = product.id;
  
  document.getElementById('checkoutProductDetails').innerHTML = `
    <div style="display:flex; align-items:center; gap:1rem;">
      <img src="${product.image}" style="width: 80px; height: 80px; object-fit: cover; border-radius: 8px;">
      <div>
        <h4 style="margin-bottom: 0.5rem; font-family: var(--font-heading);">${product.name}</h4>
        <div style="color: var(--primary-color); font-weight: bold; font-size: 1.2rem;">₹${product.price}</div>
      </div>
    </div>
  `;
  
  openModal('checkoutModal');
}

function selectPayment(method) {
  selectedPaymentMethod = method;
  document.querySelectorAll('.payment-method').forEach(el => el.classList.remove('active'));
  document.querySelector(`.payment-method[data-method="${method}"]`).classList.add('active');
}

const checkoutForm = document.getElementById('checkoutForm');
if (checkoutForm) {
  checkoutForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('payButton');
    btn.disabled = true;
    btn.textContent = 'Processing...';

    const orderData = {
      product_id: document.getElementById('checkoutProductId').value,
      customerName: document.getElementById('custName').value,
      address: document.getElementById('custAddress').value,
      payment_method: selectedPaymentMethod
    };

    try {
      const res = await fetch(`${API_URL}/checkout/create_order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderData)
      });
      const data = await res.json();

      if (data.success) {
        if (data.method === 'cod' || data.mock) {
          showToast(`Order Placed Successfully! ID: ORD-${data.order_db_id}`);
          closeModal('checkoutModal');
          checkoutForm.reset();
        } else {
          // Razorpay Flow
          const options = {
            key: data.key,
            amount: data.amount,
            currency: "INR",
            name: "Yuva Return Gifts",
            description: currentCheckoutProduct.name,
            order_id: data.razorpay_order_id,
            handler: async function (response) {
              const verifyRes = await fetch(`${API_URL}/checkout/verify_payment`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(response)
              });
              const verifyData = await verifyRes.json();
              if (verifyData.success) {
                showToast(`Payment Successful! Order ID: ORD-${data.order_db_id}`);
                closeModal('checkoutModal');
                checkoutForm.reset();
              } else {
                showToast('Payment Verification Failed', true);
              }
            },
            prefill: {
              name: orderData.customerName
            },
            theme: { color: "#d4af37" }
          };
          const rzp = new Razorpay(options);
          rzp.open();
        }
      } else {
        showToast('Failed to create order', true);
      }
    } catch (err) {
      showToast('An error occurred', true);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Proceed to Pay';
    }
  });
}

// --- Admin Logic ---
const loginForm = document.getElementById('loginForm');
if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value.trim();
    
    const res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (data.success && data.is_admin) {
      document.getElementById('loginContent').style.display = 'none';
      document.getElementById('adminContent').style.display = 'block';
      fetchAndRenderAdminOrders();
      fetchAndRenderInventory();
      showToast('Logged in successfully');
    } else {
      showToast(data.message || 'Access Denied', true);
    }
  });
}

const logoutBtn = document.getElementById('logoutBtn');
if (logoutBtn) {
  logoutBtn.addEventListener('click', async () => {
    await fetch(`${API_URL}/auth/logout`, { method: 'POST' });
    window.location.reload();
  });
}

const addGiftForm = document.getElementById('addGiftForm');
if (addGiftForm) {
  addGiftForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    btn.disabled = true;
    btn.textContent = 'Uploading...';
    
    try {
      // 1. Upload Image
      const fileInput = document.getElementById('giftImageFile');
      let imageUrl = '';
      if (fileInput.files.length > 0) {
        const formData = new FormData();
        formData.append('file', fileInput.files[0]);
        const uploadRes = await fetch(`${API_URL}/upload`, { method: 'POST', body: formData });
        const uploadData = await uploadRes.json();
        if (uploadData.success) {
          imageUrl = uploadData.url;
        } else {
          showToast(uploadData.error, true);
          return;
        }
      }

      // 2. Create Product
      const productData = {
        name: document.getElementById('giftName').value,
        price: document.getElementById('giftPrice').value,
        desc: document.getElementById('giftDesc').value,
        category: document.getElementById('giftCategory').value,
        image: imageUrl
      };
      
      const res = await fetch(`${API_URL}/products`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(productData)
      });
      
      const data = await res.json();
      if (data.success) {
        showToast('Product added successfully!');
        addGiftForm.reset();
        fetchAndRenderInventory();
      } else {
        showToast('Failed to add product', true);
      }
    } catch (err) {
      showToast('An error occurred', true);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Add Product';
    }
  });
}

const settingsForm = document.getElementById('settingsForm');
if (settingsForm) {
  settingsForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
      phone: document.getElementById('setPhone').value,
      email: document.getElementById('setEmail').value,
      instagram: document.getElementById('setInsta').value,
      facebook: document.getElementById('setFb').value,
      razorpay_key_id: document.getElementById('setRazorKey').value.trim(),
      razorpay_key_secret: document.getElementById('setRazorSecret').value.trim()
    };
    
    const res = await fetch(`${API_URL}/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    
    if (res.ok) {
      showToast('Settings saved successfully');
      fetchSettings();
    } else {
      showToast('Failed to save settings', true);
    }
  });
}

async function fetchAndRenderAdminOrders() {
  const container = document.getElementById('ordersContainer');
  const table = document.getElementById('ordersTable');
  const msg = document.getElementById('noOrdersMsg');
  
  if (!container) return;
  
  const res = await fetch(`${API_URL}/orders`);
  const orders = await res.json();
  
  if (orders.length === 0) {
    msg.style.display = 'block';
    table.style.display = 'none';
    return;
  }
  
  msg.style.display = 'none';
  table.style.display = 'table';
  
  container.innerHTML = orders.map(o => `
    <tr>
      <td><strong>${o.id}</strong><br><small style="color:var(--text-secondary)">${new Date(o.date).toLocaleDateString()}</small></td>
      <td>${o.customer_name}</td>
      <td>${o.gift_name}</td>
      <td style="color:var(--primary-color); font-weight:600;">₹${o.amount}</td>
      <td><span class="status-badge ${o.status === 'pending' ? 'status-cod' : 'status-online'}">${o.status}</span></td>
      <td>
        <select onchange="updateOrderStatus(${o.db_id}, this.value)" style="padding: 0.3rem; font-size: 0.8rem; background: var(--bg-color);">
          <option value="pending" ${o.status === 'pending' ? 'selected' : ''}>Pending</option>
          <option value="processing" ${o.status === 'processing' ? 'selected' : ''}>Processing</option>
          <option value="shipped" ${o.status === 'shipped' ? 'selected' : ''}>Shipped</option>
          <option value="delivered" ${o.status === 'delivered' ? 'selected' : ''}>Delivered</option>
          <option value="paid" ${o.status === 'paid' ? 'selected' : ''}>Paid</option>
        </select>
      </td>
    </tr>
  `).join('');
}

async function updateOrderStatus(id, newStatus) {
  await fetch(`${API_URL}/orders/${id}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: newStatus })
  });
  showToast('Order status updated');
  fetchAndRenderAdminOrders();
}

async function fetchAndRenderInventory() {
  const container = document.getElementById('inventoryContainer');
  if (!container) return;
  
  const res = await fetch(`${API_URL}/products`);
  const products = await res.json();
  
  container.innerHTML = products.map(p => `
    <tr>
      <td><img src="${p.image}" style="width: 50px; height: 50px; object-fit: cover; border-radius: 4px; border: 1px solid var(--border-color);"></td>
      <td>${p.name}</td>
      <td>₹${p.price}</td>
      <td>
        <button onclick="deleteProduct(${p.id})" style="background: transparent; color: var(--danger-color); border: 1px solid var(--danger-color); padding: 0.3rem 0.8rem; font-size: 0.8rem;">Delete</button>
      </td>
    </tr>
  `).join('');
}

async function deleteProduct(id) {
  if (confirm('Are you sure you want to delete this product?')) {
    const res = await fetch(`${API_URL}/products/${id}`, { method: 'DELETE' });
    if (res.ok) {
      showToast('Product deleted');
      fetchAndRenderInventory();
    }
  }
}

// Check admin auth state on load if on admin page
async function checkAdminAuth() {
  try {
    const res = await fetch(`${API_URL}/auth/check`);
    const data = await res.json();
    if (data.authenticated && data.is_admin) {
      const loginContent = document.getElementById('loginContent');
      const adminContent = document.getElementById('adminContent');
      if (loginContent && adminContent) {
        loginContent.style.display = 'none';
        adminContent.style.display = 'block';
        fetchAndRenderAdminOrders();
        fetchAndRenderInventory();
      }
    }
  } catch (err) {}
}

// Initialization
document.addEventListener('DOMContentLoaded', () => {
  fetchSettings();
  updateWishlistCount();
  checkAuthStatus();
  if (document.getElementById('giftsContainer')) {
    fetchAndRenderProducts();
  }
  if (document.getElementById('adminContent')) {
    checkAdminAuth();
  }
});
