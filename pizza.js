/**
 * MEALMATE Web Application
 * Pure PHP/MySQL-backed ordering & restaurant portal.
 * - All menu items come directly from the MySQL database (`fetch_food_items.php`).
 * - Customers must sign in to place orders (`save_order.php` verifies item prices server-side).
 * - Restaurants must sign in to add/delete menu items and manage incoming orders.
 */

const CATEGORY_EMOJIS = {
  pizza: "🍕",
  burger: "🍔",
  noodles: "🍜",
  biryani: "🍛",
  chinese: "🥢",
  desserts: "🍰",
  healthy: "🥗",
  drinks: "🥤"
};

const DELIVERY_FEE = 30;
const CART_STORAGE_KEY = "mealmate_cart_v2";

let authState = { role: "guest", user: null, restaurant: null };
let activeCategory = "all";
let activeQuery = "";
let cart = [];
let pendingDirectItem = null; // Single-item "Order Now" payload

/* ================= UTILITIES ================= */

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getCategoryEmoji(category) {
  const key = String(category || "").toLowerCase();
  return CATEGORY_EMOJIS[key === "burgers" ? "burger" : key] || "🍽️";
}

function showToast(message) {
  const container = document.getElementById("toastContainer");
  if (!container) return;
  const toast = document.createElement("div");
  toast.className = "toast-msg";
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

function showModal(modalEl) {
  if (!modalEl) return;
  modalEl.classList.add("active");
  document.body.style.overflow = "hidden";
}

function hideModal(modalEl) {
  if (!modalEl) return;
  modalEl.classList.remove("active");
  document.body.style.overflow = "auto";
}

function showPopup(msg) {
  const existing = document.getElementById("mealmateAlertPopup");
  if (existing) existing.remove();

  const overlay = document.createElement("div");
  overlay.id = "mealmateAlertPopup";
  overlay.style.cssText =
    "position:fixed;inset:0;background:rgba(0,0,0,0.6);display:flex;justify-content:center;align-items:center;z-index:9999;padding:16px;";

  const box = document.createElement("div");
  box.style.cssText =
    "background:#7a1f21;color:#fff;padding:26px 32px;border-radius:16px;text-align:center;max-width:400px;width:100%;box-shadow:0 12px 32px rgba(0,0,0,0.35);";

  const heading = document.createElement("p");
  heading.style.cssText = "font-size:1.05rem;font-weight:600;margin-bottom:16px;";
  heading.textContent = msg;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = "OK";
  btn.style.cssText =
    "background:#ffbe0b;color:#4a2c00;border:none;padding:9px 24px;border-radius:8px;font-weight:700;cursor:pointer;";
  btn.addEventListener("click", () => overlay.remove());

  box.appendChild(heading);
  box.appendChild(btn);
  overlay.appendChild(box);
  document.body.appendChild(overlay);
}

/* ================= AUTH & SESSION SYNC ================= */

async function syncAuthState() {
  try {
    const res = await fetch("auth_status.php", { credentials: "same-origin" });
    authState = await res.json();
  } catch {
    authState = { role: "guest", user: null, restaurant: null };
  }
  applyAuthUI();
}

function applyAuthUI() {
  const btnSignIn = document.getElementById("btn-signin");
  const btnSignUp = document.getElementById("btn-signup");
  const btnLogout = document.getElementById("btn-logout");
  const userPill = document.getElementById("userSessionPill");

  const customerPanel = document.getElementById("customerPanel");
  const restaurantPanel = document.getElementById("restaurantPanel");
  const myOrdersSection = document.getElementById("myOrdersSection");
  const myItemsSection = document.getElementById("myItemsSection");
  const resOrdersSection = document.getElementById("resOrdersSection");
  const addRestInput = document.getElementById("restaurant_name");

  if (authState.role === "customer" && authState.user) {
    btnSignIn.style.display = "none";
    btnSignUp.style.display = "none";
    btnLogout.style.display = "inline-block";
    userPill.style.display = "inline-flex";
    userPill.textContent = `👤 ${authState.user.name || authState.user.email}`;

    customerPanel.style.display = "block";
    restaurantPanel.style.display = "none";
    myItemsSection.style.display = "none";
    resOrdersSection.style.display = "none";
  } else if (authState.role === "restaurant" && authState.restaurant) {
    btnSignIn.style.display = "none";
    btnSignUp.style.display = "none";
    btnLogout.style.display = "inline-block";
    userPill.style.display = "inline-flex";
    userPill.textContent = `🏪 ${authState.restaurant.restaurant_name}`;

    customerPanel.style.display = "none";
    myOrdersSection.style.display = "none";
    restaurantPanel.style.display = "block";
    if (addRestInput) {
      addRestInput.value = authState.restaurant.restaurant_name || "";
    }
  } else {
    btnSignIn.style.display = "inline-block";
    btnSignUp.style.display = "inline-block";
    btnLogout.style.display = "none";
    userPill.style.display = "none";

    customerPanel.style.display = "none";
    restaurantPanel.style.display = "none";
    myOrdersSection.style.display = "none";
    myItemsSection.style.display = "none";
    resOrdersSection.style.display = "none";
  }
}

function ensureCustomerSignedIn(actionLabel = "place an order") {
  if (authState.role === "customer") return true;
  if (authState.role === "restaurant") {
    showPopup("You are signed in as a Restaurant Partner. Please logout and sign in as a Customer to place orders.");
    return false;
  }
  showPopup(`Please sign in as a Customer to ${actionLabel}.`);
  showModal(document.getElementById("signin-modal"));
  return false;
}

/* ================= LIVE MENU (DB-ONLY) ================= */

async function loadMenuItems() {
  const grid = document.getElementById("foodItemsGrid");
  const emptyBox = document.getElementById("foodItemsEmpty");
  const countLabel = document.getElementById("menuResultCount");
  const resetBtn = document.getElementById("resetFilterBtn");

  if (!grid) return;

  const params = new URLSearchParams();
  if (activeCategory && activeCategory !== "all") params.set("category", activeCategory);
  if (activeQuery) params.set("q", activeQuery);

  if (resetBtn) {
    resetBtn.style.display = activeCategory !== "all" || activeQuery ? "inline-block" : "none";
  }

  let items = [];
  try {
    const url = `fetch_food_items.php${params.toString() ? `?${params.toString()}` : ""}`;
    const res = await fetch(url);
    const data = await res.json();
    items = Array.isArray(data) ? data : [];
  } catch {
    items = [];
  }

  grid.innerHTML = "";

  if (countLabel) {
    const filterNote = activeQuery
      ? ` for "${activeQuery}"`
      : activeCategory !== "all"
      ? ` in ${activeCategory}`
      : "";
    countLabel.textContent = `${items.length} dish${items.length === 1 ? "" : "es"} available${filterNote}`;
  }

  if (items.length === 0) {
    emptyBox.style.display = "block";
    return;
  }

  emptyBox.style.display = "none";

  items.forEach((item) => {
    const price = Number(item.price) || 0;
    const emoji = getCategoryEmoji(item.category);
    const card = document.createElement("div");
    card.className = "restaurant-card";

    card.innerHTML = `
      <div>
        <div class="restaurant-card-top">
          <div class="restaurant-card-brand">
            <div class="restaurant-emoji">${emoji}</div>
            <div>
              <h3 class="restaurant-card-title">${escapeHtml(item.food_name)}</h3>
              <div class="restaurant-card-sub">${escapeHtml(item.restaurant_name)} • ${escapeHtml(item.category)}</div>
            </div>
          </div>
          <div class="restaurant-card-price">₹${price.toFixed(2)}</div>
        </div>
        <p class="restaurant-card-desc">${escapeHtml(item.description || "Freshly prepared to order.")}</p>
      </div>
      <div class="restaurant-card-actions">
        <button type="button" class="btn-add-cart">Add to Cart</button>
        <button type="button" class="btn-buy-now">Order Now</button>
      </div>
    `;

    card.querySelector(".btn-add-cart").addEventListener("click", () => {
      if (!ensureCustomerSignedIn("add items to your cart")) return;
      addToCart({
        id: Number(item.id),
        restaurant: item.restaurant_name,
        name: item.food_name,
        price
      });
    });

    card.querySelector(".btn-buy-now").addEventListener("click", () => {
      if (!ensureCustomerSignedIn("purchase this item")) return;
      openCheckoutForSingleItem({
        id: Number(item.id),
        restaurant: item.restaurant_name,
        name: item.food_name,
        price
      });
    });

    grid.appendChild(card);
  });
}

/* ================= SHOPPING CART ================= */

function loadCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    cart = Array.isArray(parsed) ? parsed.filter((i) => Number(i.id) > 0) : [];
  } catch {
    cart = [];
  }
  renderCart();
}

function saveCart() {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  renderCart();
}

function addToCart(item) {
  const existing = cart.find((c) => c.id === item.id);
  if (existing) {
    existing.qty += 1;
  } else {
    cart.push({
      id: item.id,
      restaurant: item.restaurant,
      name: item.name,
      price: Number(item.price) || 0,
      qty: 1
    });
  }
  saveCart();
  showToast(`Added "${item.name}" to cart`);
}

function updateCartQty(itemId, delta) {
  const item = cart.find((c) => c.id === itemId);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) {
    cart = cart.filter((c) => c.id !== itemId);
  }
  saveCart();
}

function renderCart() {
  const badge = document.getElementById("cartBadge");
  const listEl = document.getElementById("cartItemsList");
  const subtotalEl = document.getElementById("cartSubtotal");
  const deliveryEl = document.getElementById("cartDeliveryFee");
  const totalEl = document.getElementById("cartTotal");

  const totalQty = cart.reduce((sum, item) => sum + item.qty, 0);
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const uniqueRestaurants = new Set(cart.map((c) => c.restaurant)).size;
  const delivery = subtotal > 0 ? DELIVERY_FEE * uniqueRestaurants : 0;
  const grandTotal = subtotal + delivery;

  if (badge) badge.textContent = String(totalQty);
  if (subtotalEl) subtotalEl.textContent = subtotal.toFixed(2);
  if (deliveryEl) deliveryEl.textContent = delivery.toFixed(2);
  if (totalEl) totalEl.textContent = grandTotal.toFixed(2);

  if (!listEl) return;
  listEl.innerHTML = "";

  if (cart.length === 0) {
    listEl.innerHTML = `<div class="cart-empty">Your cart is empty. Browse the live menu to add dishes!</div>`;
    return;
  }

  cart.forEach((item) => {
    const row = document.createElement("div");
    row.className = "cart-item-row";
    row.innerHTML = `
      <div class="cart-item-info">
        <strong>${escapeHtml(item.name)}</strong>
        <small>${escapeHtml(item.restaurant)} • ₹${item.price.toFixed(2)}</small>
      </div>
      <div class="qty-controls">
        <button type="button" class="qty-btn" data-action="dec" data-id="${item.id}">−</button>
        <span>${item.qty}</span>
        <button type="button" class="qty-btn" data-action="inc" data-id="${item.id}">+</button>
      </div>
    `;
    listEl.appendChild(row);
  });
}

/* ================= CHECKOUT & ORDERS ================= */

function openCheckoutForSingleItem(item) {
  pendingDirectItem = item;
  const total = item.price + DELIVERY_FEE;
  document.getElementById("restaurantName").textContent = `Ordering from: ${item.restaurant}`;
  document.getElementById("orderSummaryText").textContent = `${item.name} × 1 (includes ₹${DELIVERY_FEE} delivery fee)`;
  document.getElementById("totalAmount").textContent = total.toFixed(2);
  showModal(document.getElementById("paymentModal"));
}

function openCheckoutForCart() {
  if (!ensureCustomerSignedIn("proceed to checkout")) return;
  if (cart.length === 0) {
    showToast("Your cart is empty.");
    return;
  }
  pendingDirectItem = null;
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const restaurants = [...new Set(cart.map((c) => c.restaurant))];
  const delivery = DELIVERY_FEE * restaurants.length;
  const total = subtotal + delivery;
  const summary = cart.map((c) => `${c.name} × ${c.qty}`).join(", ");

  document.getElementById("restaurantName").textContent = `Ordering from: ${restaurants.join(", ")}`;
  document.getElementById("orderSummaryText").textContent = `${summary} (includes ₹${delivery.toFixed(2)} delivery fee)`;
  document.getElementById("totalAmount").textContent = total.toFixed(2);
  document.getElementById("cartOverlay").classList.remove("active");
  showModal(document.getElementById("paymentModal"));
}

async function confirmCheckoutOrder() {
  if (!ensureCustomerSignedIn("place an order")) {
    hideModal(document.getElementById("paymentModal"));
    return;
  }

  const paymentMethod =
    document.querySelector('input[name="payment"]:checked')?.value || "Cash on Delivery";

  const itemsPayload = pendingDirectItem
    ? [{ id: pendingDirectItem.id, qty: 1 }]
    : cart.map((c) => ({ id: c.id, qty: c.qty }));

  const body = new URLSearchParams({
    items: JSON.stringify(itemsPayload),
    payment_method: paymentMethod
  });

  try {
    const res = await fetch("save_order.php", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      credentials: "same-origin"
    });
    const data = await res.json();

    if (data.status === "success") {
      if (!pendingDirectItem) {
        cart = [];
        saveCart();
      }
      pendingDirectItem = null;
      hideModal(document.getElementById("paymentModal"));
      showPopup(`✅ Order placed successfully (${paymentMethod})! Track it in "My Orders".`);
      if (document.getElementById("myOrdersSection").style.display === "block") {
        fetchAndRenderCustomerOrders();
      }
    } else {
      showPopup(`❌ ${data.message || "Failed to place order."}`);
    }
  } catch (err) {
    console.error("Checkout error:", err);
    showPopup("⚠️ Something went wrong while placing your order.");
  }
}

function getStatusBadgeClass(status) {
  const slug = String(status || "Pending").toLowerCase().replace(/\s+/g, "-");
  return `status-badge status-${slug}`;
}

async function fetchAndRenderCustomerOrders() {
  const grid = document.getElementById("ordersGrid");
  const empty = document.getElementById("ordersEmpty");
  if (!grid) return;
  grid.innerHTML = "";

  try {
    const res = await fetch("fetch_orders.php", { credentials: "same-origin" });
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) {
      empty.style.display = "block";
      return;
    }
    empty.style.display = "none";

    data.forEach((row) => {
      const status = row.status || "Pending";
      const card = document.createElement("div");
      card.className = "order-card";
      card.innerHTML = `
        <div class="order-header">
          <span class="order-restaurant">#${escapeHtml(row.id)} • ${escapeHtml(row.restaurant)}</span>
          <span class="${getStatusBadgeClass(status)}">${escapeHtml(status)}</span>
        </div>
        <div class="order-item">${escapeHtml(row.item)}</div>
        <div class="order-meta">
          <span class="order-price">₹${escapeHtml(row.price)}</span>
          <span>${escapeHtml(row.payment_method)}</span>
          <span>${row.order_date ? escapeHtml(new Date(row.order_date).toLocaleString()) : ""}</span>
        </div>
      `;
      grid.appendChild(card);
    });
  } catch {
    empty.style.display = "block";
    empty.textContent = "Failed to load orders.";
  }
}

/* ================= RESTAURANT PORTAL ================= */

async function fetchAndRenderMyItems() {
  const grid = document.getElementById("myItemsGrid");
  const empty = document.getElementById("myItemsEmpty");
  if (!grid) return;
  grid.innerHTML = "";

  try {
    const res = await fetch("fetch_my_items.php", { credentials: "same-origin" });
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) {
      empty.style.display = "block";
      return;
    }
    empty.style.display = "none";

    data.forEach((row) => {
      const card = document.createElement("div");
      card.className = "order-card";
      card.innerHTML = `
        <div class="order-header">
          <span class="order-restaurant">${escapeHtml(row.food_name)}</span>
          <button type="button" class="btn-card-delete">🗑️ Remove</button>
        </div>
        <div style="font-size:0.88rem; color:#555; margin-bottom:8px;">${escapeHtml(row.description || "")}</div>
        <div class="order-meta">
          <span class="order-price">₹${escapeHtml(row.price)}</span>
          <span>${escapeHtml(row.category)}</span>
        </div>
      `;

      card.querySelector(".btn-card-delete").addEventListener("click", async () => {
        const body = new FormData();
        body.set("id", row.id);
        body.set("food_name", row.food_name);
        const delRes = await fetch("delete_food_item.php", {
          method: "POST",
          body,
          credentials: "same-origin"
        });
        const delData = await delRes.json();
        if (delData.status === "success") {
          showToast(delData.message);
          fetchAndRenderMyItems();
          loadMenuItems();
        } else {
          showPopup(`❌ ${delData.message || "Delete failed."}`);
        }
      });

      grid.appendChild(card);
    });
  } catch {
    empty.style.display = "block";
    empty.textContent = "Failed to load menu items.";
  }
}

async function fetchAndRenderRestaurantOrders() {
  const grid = document.getElementById("resOrdersGrid");
  const empty = document.getElementById("resOrdersEmpty");
  if (!grid) return;
  grid.innerHTML = "";

  try {
    const res = await fetch("fetch_orders.php", { credentials: "same-origin" });
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) {
      empty.style.display = "block";
      return;
    }
    empty.style.display = "none";

    const statuses = ["Pending", "Preparing", "Out for Delivery", "Delivered"];
    data.forEach((row) => {
      const currentStatus = row.status || "Pending";
      const card = document.createElement("div");
      card.className = "order-card";
      card.innerHTML = `
        <div class="order-header">
          <span class="order-restaurant">Order #${escapeHtml(row.id)} • ${escapeHtml(row.customer_email)}</span>
          <span class="${getStatusBadgeClass(currentStatus)}">${escapeHtml(currentStatus)}</span>
        </div>
        <div class="order-item">${escapeHtml(row.item)}</div>
        <div class="order-meta" style="justify-content:space-between;">
          <div>
            <span class="order-price">₹${escapeHtml(row.price)}</span>
            <span style="margin-left:8px;">${escapeHtml(row.payment_method)}</span>
          </div>
          <select class="order-status-select" aria-label="Update order status">
            ${statuses
              .map((s) => `<option value="${s}" ${s === currentStatus ? "selected" : ""}>${s}</option>`)
              .join("")}
          </select>
        </div>
      `;

      const selectEl = card.querySelector(".order-status-select");
      selectEl.addEventListener("change", async () => {
        const body = new URLSearchParams({
          order_id: String(row.id),
          status: selectEl.value
        });
        const updRes = await fetch("update_order_status.php", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: body.toString(),
          credentials: "same-origin"
        });
        const updData = await updRes.json();
        if (updData.status === "success") {
          showToast(updData.message);
          fetchAndRenderRestaurantOrders();
        } else {
          showPopup(`❌ ${updData.message || "Update failed."}`);
        }
      });

      grid.appendChild(card);
    });
  } catch {
    empty.style.display = "block";
    empty.textContent = "Failed to load incoming orders.";
  }
}

/* ================= BOOTSTRAP ================= */

document.addEventListener("DOMContentLoaded", () => {
  loadCart();
  syncAuthState();
  loadMenuItems();

  // Hero buttons
  document.getElementById("heroExploreBtn")?.addEventListener("click", () => {
    document.getElementById("menuAnchor")?.scrollIntoView({ behavior: "smooth" });
  });
  document.getElementById("heroPartnerBtn")?.addEventListener("click", () => {
    showModal(document.getElementById("restaurant-login-modal"));
  });

  // Category filter pills
  document.querySelectorAll(".category-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".category-pill").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeCategory = btn.dataset.category || "all";
      loadMenuItems();
    });
  });

  // Search
  const searchInput = document.getElementById("searchInput");
  document.getElementById("searchBtn")?.addEventListener("click", () => {
    activeQuery = searchInput?.value.trim() || "";
    loadMenuItems();
    document.getElementById("menuAnchor")?.scrollIntoView({ behavior: "smooth" });
  });
  searchInput?.addEventListener("keypress", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      activeQuery = searchInput.value.trim();
      loadMenuItems();
      document.getElementById("menuAnchor")?.scrollIntoView({ behavior: "smooth" });
    }
  });
  document.getElementById("resetFilterBtn")?.addEventListener("click", () => {
    activeCategory = "all";
    activeQuery = "";
    if (searchInput) searchInput.value = "";
    document.querySelectorAll(".category-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.category === "all");
    });
    loadMenuItems();
  });

  // Cart drawer
  const cartOverlay = document.getElementById("cartOverlay");
  document.getElementById("openCartBtn")?.addEventListener("click", () => cartOverlay?.classList.add("active"));
  document.getElementById("closeCartBtn")?.addEventListener("click", () => cartOverlay?.classList.remove("active"));
  cartOverlay?.addEventListener("click", (e) => {
    if (e.target === cartOverlay) cartOverlay.classList.remove("active");
  });
  document.getElementById("cartItemsList")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".qty-btn");
    if (!btn) return;
    const id = Number(btn.dataset.id);
    const delta = btn.dataset.action === "inc" ? 1 : -1;
    updateCartQty(id, delta);
  });
  document.getElementById("cartCheckoutBtn")?.addEventListener("click", openCheckoutForCart);

  // Payment modal
  const paymentModal = document.getElementById("paymentModal");
  document.getElementById("closePayment")?.addEventListener("click", () => hideModal(paymentModal));
  document.getElementById("confirmPaymentBtn")?.addEventListener("click", confirmCheckoutOrder);

  // Customer Auth Modals
  const signinModal = document.getElementById("signin-modal");
  const signupModal = document.getElementById("modal-signup");
  document.getElementById("btn-signin")?.addEventListener("click", () => showModal(signinModal));
  document.getElementById("btn-signup")?.addEventListener("click", () => showModal(signupModal));
  signinModal?.querySelector(".close-btn")?.addEventListener("click", () => hideModal(signinModal));
  document.getElementById("btn-close-signup")?.addEventListener("click", () => hideModal(signupModal));
  document.getElementById("linkToCustomerSignup")?.addEventListener("click", (e) => {
    e.preventDefault();
    hideModal(signinModal);
    showModal(signupModal);
  });
  document.getElementById("linkToCustomerSignin")?.addEventListener("click", (e) => {
    e.preventDefault();
    hideModal(signupModal);
    showModal(signinModal);
  });

  document.getElementById("customer-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    try {
      const res = await fetch("login.php", {
        method: "POST",
        body: new FormData(form),
        credentials: "same-origin"
      });
      const data = await res.json();
      if (data.status === "success") {
        hideModal(signinModal);
        form.reset();
        await syncAuthState();
        showPopup(`✅ ${data.message}`);
      } else {
        showPopup(`❌ ${data.message || "Login failed."}`);
      }
    } catch {
      showPopup("⚠️ Unable to connect to server.");
    }
  });

  document.getElementById("form-signup")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    try {
      const res = await fetch("signup.php", {
        method: "POST",
        body: new FormData(form),
        credentials: "same-origin"
      });
      const data = await res.json();
      if (data.status === "success") {
        hideModal(signupModal);
        form.reset();
        showPopup(`🎉 ${data.message}`);
        showModal(signinModal);
      } else {
        showPopup(`⚠️ ${data.message || "Signup failed."}`);
      }
    } catch {
      showPopup("⚠️ Unable to complete signup.");
    }
  });

  // Restaurant Auth Modals
  const resLoginModal = document.getElementById("restaurant-login-modal");
  const resSignupModal = document.getElementById("restaurant-signup-modal");

  document.getElementById("btn-restaurant")?.addEventListener("click", () => showModal(resLoginModal));
  document.getElementById("closeRestaurantLogin")?.addEventListener("click", () => hideModal(resLoginModal));
  document.getElementById("closeRestaurantSignup")?.addEventListener("click", () => hideModal(resSignupModal));
  document.getElementById("linkToRestaurantSignup")?.addEventListener("click", (e) => {
    e.preventDefault();
    hideModal(resLoginModal);
    showModal(resSignupModal);
  });
  document.getElementById("linkToRestaurantLogin")?.addEventListener("click", (e) => {
    e.preventDefault();
    hideModal(resSignupModal);
    showModal(resLoginModal);
  });

  document.getElementById("restaurantSignupForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    try {
      const res = await fetch("res_signup.php", {
        method: "POST",
        body: new FormData(form),
        credentials: "same-origin"
      });
      const data = await res.json();
      if (data.status === "success") {
        hideModal(resSignupModal);
        form.reset();
        showPopup(`🎉 ${data.message}`);
        showModal(resLoginModal);
      } else {
        showPopup(`⚠️ ${data.message || "Registration failed."}`);
      }
    } catch {
      showPopup("⚠️ Unable to connect to server.");
    }
  });

  document.getElementById("restaurantLoginForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    try {
      const res = await fetch("res_login.php", {
        method: "POST",
        body: new FormData(form),
        credentials: "same-origin"
      });
      const data = await res.json();
      if (data.status === "success") {
        hideModal(resLoginModal);
        form.reset();
        await syncAuthState();
        showPopup(`✅ ${data.message}`);
      } else {
        showPopup(`❌ ${data.message || "Login failed."}`);
      }
    } catch {
      showPopup("⚠️ Unable to connect to server.");
    }
  });

  // Logout
  document.getElementById("btn-logout")?.addEventListener("click", async () => {
    try {
      await fetch("logout.php", {
        method: "POST",
        headers: { Accept: "application/json" },
        credentials: "same-origin"
      });
    } catch {
      // ignore
    }
    await syncAuthState();
    showToast("Signed out successfully.");
  });

  // Customer Orders Panel
  const myOrdersSection = document.getElementById("myOrdersSection");
  document.getElementById("myOrdersBtn")?.addEventListener("click", () => {
    const open = myOrdersSection.style.display === "block";
    myOrdersSection.style.display = open ? "none" : "block";
    if (!open) fetchAndRenderCustomerOrders();
  });
  document.getElementById("refreshMyOrders")?.addEventListener("click", fetchAndRenderCustomerOrders);
  document.getElementById("closeMyOrders")?.addEventListener("click", () => {
    myOrdersSection.style.display = "none";
  });

  // Restaurant Dashboard Panels
  const myItemsSection = document.getElementById("myItemsSection");
  const resOrdersSection = document.getElementById("resOrdersSection");

  document.getElementById("myItemsBtn")?.addEventListener("click", () => {
    const open = myItemsSection.style.display === "block";
    myItemsSection.style.display = open ? "none" : "block";
    if (!open) fetchAndRenderMyItems();
  });
  document.getElementById("closeMyItems")?.addEventListener("click", () => {
    myItemsSection.style.display = "none";
  });

  document.getElementById("resOrdersBtn")?.addEventListener("click", () => {
    const open = resOrdersSection.style.display === "block";
    resOrdersSection.style.display = open ? "none" : "block";
    if (!open) fetchAndRenderRestaurantOrders();
  });
  document.getElementById("refreshResOrders")?.addEventListener("click", fetchAndRenderRestaurantOrders);
  document.getElementById("closeResOrders")?.addEventListener("click", () => {
    resOrdersSection.style.display = "none";
  });

  // Add Food Item Modal
  const foodItemModal = document.getElementById("foodItemModal");
  document.getElementById("addFoodItemBtn")?.addEventListener("click", () => {
    if (authState.restaurant) {
      document.getElementById("restaurant_name").value = authState.restaurant.restaurant_name || "";
    }
    showModal(foodItemModal);
  });
  document.getElementById("closeFoodItemModal")?.addEventListener("click", () => hideModal(foodItemModal));

  document.getElementById("foodItemForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    try {
      const res = await fetch("add_food_item.php", {
        method: "POST",
        body: new FormData(form),
        credentials: "same-origin"
      });
      const data = await res.json();
      if (data.status === "success") {
        hideModal(foodItemModal);
        form.reset();
        showPopup(`✅ ${data.message}`);
        loadMenuItems();
        if (myItemsSection.style.display === "block") {
          fetchAndRenderMyItems();
        }
      } else {
        showPopup(`❌ ${data.message || "Failed to add item."}`);
      }
    } catch {
      showPopup("⚠️ Failed to connect to server.");
    }
  });

  // Backdrop click closes modals
  window.addEventListener("click", (e) => {
    if (e.target.classList?.contains("modal")) {
      hideModal(e.target);
    }
  });
});
