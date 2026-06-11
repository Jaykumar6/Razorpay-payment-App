
// ─── Auth helpers ─────────────────────────────────────────────────────────────
const getToken = () => localStorage.getItem("token");
const getUser = () => JSON.parse(localStorage.getItem("user") || "null");
const setAuth = (token, user) => {
  localStorage.setItem("token", token);
  localStorage.setItem("user", JSON.stringify(user));
};
const clearAuth = () => {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
};
const isLoggedIn = () => !!getToken();
 
// ─── Cart helpers ─────────────────────────────────────────────────────────────
const getCart = () => JSON.parse(localStorage.getItem("cart") || "[]");
const saveCart = (cart) => localStorage.setItem("cart", JSON.stringify(cart));
const clearCart = () => localStorage.removeItem("cart");
 
const addToCart = (product) => {
  const cart = getCart();
  const existing = cart.find((i) => i.productId === product._id);
  if (existing) {
    existing.quantity += 1;
  } else {
    cart.push({ productId: product._id, name: product.name, price: product.price, quantity: 1, image: product.image });
  }
  saveCart(cart);
  updateCartBadge();
  showToast(`"${product.name}" added to cart`, "success");
};
 
const removeFromCart = (productId) => {
  const cart = getCart().filter((i) => i.productId !== productId);
  saveCart(cart);
  updateCartBadge();
};
 
const cartTotal = () => getCart().reduce((sum, i) => sum + i.price * i.quantity, 0);
 
const updateCartBadge = () => {
  const badge = document.getElementById("cart-count");
  if (badge) badge.textContent = getCart().length;
};
 
// ─── API helper ───────────────────────────────────────────────────────────────
const api = async (path, options = {}) => {
  const headers = { "Content-Type": "application/json", ...options.headers };
  if (getToken()) headers["Authorization"] = `Bearer ${getToken()}`;
  const res = await fetch(`/api${path}`, { ...options, headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Request failed");
  return data;
};
 
// ─── Toast notification ───────────────────────────────────────────────────────
const showToast = (msg, type = "success") => {
  let toast = document.getElementById("toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "toast";
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.className = `show toast-${type}`;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { toast.className = ""; }, 3000);
};
 
// ─── Logout ───────────────────────────────────────────────────────────────────
const logout = () => {
  clearAuth();
  clearCart();
  window.location.href = "/";
};
 
// ─── Render navbar ─────────────────────────────────────────────────────────────
const renderNav = () => {
  const nav = document.getElementById("main-nav");
  if (!nav) return;
  const user = getUser();
  nav.innerHTML = `
    <a href="/" class="nav-brand">⚡ PayFlow</a>
    <div class="nav-links">
      <a href="/shop">Shop</a>
      ${user ? `<a href="/orders">Orders</a>` : ""}
      <a href="/checkout" class="nav-cart-btn">🛒 Cart <span id="cart-count">${getCart().length}</span></a>
      ${user
        ? `<span class="nav-user">👤 ${user.name.split(" ")[0]}</span>
           <button id="logout-btn" class="btn btn-outline" style="padding:0.4rem 1rem;font-size:0.82rem">Logout</button>`
        : `<a href="/login" class="btn btn-primary" style="padding:0.4rem 1rem;font-size:0.82rem;color:black">Login</a>`}
    </div>
  `;
 
  const logoutBtn = document.getElementById("logout-btn");
  if (logoutBtn) logoutBtn.addEventListener("click", logout);
};
 
// ─── Run on load ──────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  renderNav();
  updateCartBadge();
});