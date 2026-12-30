/* =========================================
   MYSHOP COMPLETE FRONTEND JAVASCRIPT
   Backend: Node.js + Express + MongoDB
========================================= */

(() => {
    "use strict";

    // ======================================
    // 1. CONFIGURATION
    // ======================================

    const API_BASE = String(
        window.MYSHOP_API_BASE || "http://localhost:5000"
    ).replace(/\/$/, "");

    const TOKEN_KEY = "myshop_token";

    let products = [];
    let customerCart = {
        items: [],
        total: 0
    };

    // ======================================
    // 2. COMMON HELPERS
    // ======================================

    function getToken() {
        return localStorage.getItem(TOKEN_KEY);
    }

    function formatINR(amount) {
        return Number(amount || 0).toLocaleString("en-IN", {
            style: "currency",
            currency: "INR",
            maximumFractionDigits: 2
        });
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    function getProductId(product) {
        if (!product) return "";

        const id = product._id || product.id;
        return id ? String(id) : "";
    }

    function authHeaders() {
        const headers = {
            "Content-Type": "application/json"
        };

        const token = getToken();

        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }

        return headers;
    }

    async function apiRequest(endpoint, options = {}) {

    const cleanEndpoint = endpoint.startsWith("/")
        ? endpoint
        : `/${endpoint}`;

    const url = `${API_BASE}${cleanEndpoint}`;

    const method = options.method || "GET";

    console.group("🌐 MYSHOP API REQUEST");

    console.log("URL:", url);
    console.log("Method:", method);
    console.log("Request body:", options.body || "No body");
    console.log("Token available:", Boolean(getToken()));

    let response;

    try {

        response = await fetch(url, {
            ...options,
            headers: {
                ...authHeaders(),
                ...(options.headers || {})
            }
        });

        console.log("HTTP status:", response.status);
        console.log("HTTP status text:", response.statusText);
        console.log("Response OK:", response.ok);

    } catch (networkError) {

        console.error("❌ NETWORK ERROR:", networkError);

        console.groupEnd();

        throw new Error(
            "Cannot connect to backend. Check whether server.js is running."
        );
    }

    const responseText = await response.text();

    console.log("Raw backend response:", responseText);

    let data = {};

    if (responseText) {
        try {
            data = JSON.parse(responseText);
        } catch {
            data = {
                message: responseText
            };
        }
    }

    console.log("Parsed backend response:", data);

    if (!response.ok) {

        console.error("❌ API REQUEST FAILED");
        console.error("Status:", response.status);
        console.error("Backend message:", data.message || data.error);

        console.groupEnd();

        throw new Error(
            data.message ||
            data.error ||
            `HTTP Error ${response.status}`
        );
    }

    console.log("✅ API REQUEST SUCCESSFUL");

    console.groupEnd();

    return data;
}

    // ======================================
    // 3. PRODUCT LOADING
    // ======================================

    async function loadProducts() {
        try {
            const data = await apiRequest("/api/products");

            const productList = Array.isArray(data)
                ? data
                : data.products || data.data || [];

            if (!Array.isArray(productList)) {
                throw new Error("Invalid products response from server.");
            }

            products = productList.filter(product =>
                getProductId(product)
            );

            renderProducts(products);

            return products;

        } catch (error) {
            console.error("Product loading error:", error);

            document.querySelectorAll(
                "#product-list, #products-list"
            ).forEach(container => {
                container.innerHTML = `
                    <p class="error-message">
                        Unable to load products.
                        ${escapeHTML(error.message)}
                    </p>
                `;
            });

            return [];
        }
    }

    // ======================================
    // 4. DISPLAY PRODUCTS
    // ======================================

    function renderProducts(productList = products) {
        const containers = document.querySelectorAll(
            "#product-list, #products-list"
        );

        containers.forEach(container => {

            if (!productList.length) {
                container.innerHTML = `
                    <p>No products found.</p>
                `;
                return;
            }

            container.innerHTML = productList.map(product => {

                const id = getProductId(product);
                const name = escapeHTML(product.name || "Product");
                const price = Number(product.price || 0);

                const category = escapeHTML(
                    product.category || "General"
                );

                const stock = Number(product.stock ?? 0);

                // Use the icon stored in MongoDB first.
                const databaseIcon = String(
                    product.icon || ""
                ).trim();

                const image = product.imageUrl || product.image || "";

                const imageHTML = databaseIcon
                    ? `
                        <div class="product-icon" aria-label="${name}">
                            ${escapeHTML(databaseIcon)}
                        </div>
                    `
                    : image
                        ? `
                            <img
                                src="${escapeHTML(image)}"
                                alt="${name}"
                                class="product-image"
                                onerror="this.style.display='none'"
                            >
                        `
                        : `
                            <div class="product-icon" aria-label="${name}">
                                🛍️
                            </div>
                        `;

                return `
                    <div class="product-card">

                        ${imageHTML}

                        <div class="product-info">

                            <h3>${name}</h3>

                            <p class="product-category">
                                ${category}
                            </p>

                            <p class="product-price">
                                ${formatINR(price)}
                            </p>

                            <p class="product-stock">
                                ${
                                    stock > 0
                                        ? `${stock} available`
                                        : "Out of stock"
                                }
                            </p>

                            <button
                                type="button"
                                class="btn add-cart-btn"
                                data-product-id="${escapeHTML(id)}"
                                ${stock <= 0 ? "disabled" : ""}
                            >
                                ${
                                    stock > 0
                                        ? "Add to Cart"
                                        : "Out of Stock"
                                }
                            </button>

                        </div>

                    </div>
                `;

            }).join("");

        });
    }
        // ======================================
    // 5. ADD PRODUCT TO CART
    // ======================================

async function addProductToCart(productId) {
    const id = String(productId || "").trim();
    if (!id) {
        alert("Product ID is missing.");
        return;
    }

    if (!getToken()) {
        alert("Please login first.");
        window.location.href = "login.html";
        return;
    }

    // The clicked button carries the product ID; the cached product list may
    // have changed after rendering, so use it only for the optional stock check.
    const product = products.find(item => getProductId(item) === id);
    if (product && Number(product.stock ?? 0) <= 0) {
        alert("This product is out of stock.");
        return;
    }

    try {
        const data = await apiRequest("/api/cart/items", {
            method: "POST",
            body: JSON.stringify({ productId: id, qty: 1 })
        });
        await loadCart();
    } catch (error) {
        console.error("Add to cart failed:", error);
        alert("Add to cart failed: " + error.message);
    }
}


    // ======================================
    // 6. LOAD CUSTOMER CART
    // ======================================

    async function loadCart() {
        if (!getToken()) {
            customerCart = {
                items: [],
                total: 0
            };

            updateCartBadge();
            renderCartPage();
            return;
        }

        try {
            const data = await apiRequest("/api/cart");

            customerCart = data.cart || data;

            if (!Array.isArray(customerCart.items)) {
                customerCart.items = [];
            }

            customerCart.total = Number(customerCart.total || 0);

            updateCartBadge();
            renderCartPage();

        } catch (error) {
            console.error("Cart loading error:", error);

            updateCartBadge();

            const cartContainer =
                document.getElementById("cart-items");

            if (cartContainer) {
                cartContainer.innerHTML = `
                    <p>Unable to load your cart:
                    ${escapeHTML(error.message)}</p>
                `;
            }
        }
    }

    // ======================================
    // 7. UPDATE CART BADGE
    // ======================================

    function updateCartBadge() {
        const count = customerCart.items.reduce(
            (total, item) => total + Number(item.qty || 0),
            0
        );

        document.querySelectorAll(
            "#cart-count, .cart-badge"
        ).forEach(badge => {
            badge.textContent = count;
        });
    }
    //=======================================
    // 7.1 cart summary                      
    //=======================================
  (function enforceDeliveryRule() {
  const summary = document.querySelector(".order-summary") || document.body;

  function applyRule() {
    const rows = document.querySelectorAll(".summary-row");
    let subtotalEl, deliveryEl, totalEl;

    rows.forEach((row) => {
      const label = row.textContent.toLowerCase();
      const val = row.querySelector("span:last-child, strong:last-child");
      if (!val) return;
      if (label.includes("subtotal")) subtotalEl = val;
      if (label.includes("delivery")) deliveryEl = val;
      if (label.includes("total amount")) totalEl = val;
    });

    if (!subtotalEl || !deliveryEl || !totalEl) return;

    const subtotal = parseFloat(subtotalEl.textContent.replace(/[^0-9.]/g, "")) || 0;
    const delivery = subtotal === 0 || subtotal >= 500 ? 0 : 99;
    const total = subtotal + delivery;

    const fmt = (n) => `₹${n.toFixed(2)}`;
    if (deliveryEl.textContent.trim() !== fmt(delivery)) deliveryEl.textContent = fmt(delivery);
    if (totalEl.textContent.trim() !== fmt(total)) totalEl.textContent = fmt(total);
  }

  document.addEventListener("DOMContentLoaded", applyRule);
  new MutationObserver(applyRule).observe(summary, { childList: true, subtree: true, characterData: true });
  applyRule();
})();
    //=======================================
    // 7.2 search filter for category and products
    //=======================================
 const searchInput = document.getElementById("search-input");

if (searchInput) {
  searchInput.addEventListener("input", () => {
    const query = searchInput.value.trim().toLowerCase();
    // Replace ".product-card" with the exact class name of your card <div>
    const productCards = document.querySelectorAll(".product-card");

    productCards.forEach((card) => {
      const text = card.innerText.toLowerCase();
      card.style.display = text.includes(query) ? "" : "none";
    });
  });
}
    // ======================================
    // 8. DISPLAY CART ITEMS
    // ======================================

    function renderCartPage() {
        const container = document.getElementById("cart-items");

        if (!container) {
            updateCartBadge();
            return;
        }

        if (!customerCart.items.length) {
            container.innerHTML = `
                <div class="empty-cart">
                    <h3>Your cart is empty 🛒</h3>
                    <p>Add some products to get started.</p>
                    <a href="category.html" class="btn">
                        Continue Shopping
                    </a>
                </div>
            `;

            updateCartTotals(0);
            updateCartBadge();
            return;
        }

        let total = 0;

        container.innerHTML = customerCart.items.map(item => {
            const product = item.product || item.productId;

            if (!product || typeof product !== "object") {
                return "";
            }

            const productId = getProductId(product);
            const name = escapeHTML(product.name || "Product");
            const price = Number(product.price || 0);
            const qty = Number(item.qty || 1);
            const subtotal = price * qty;

            total += subtotal;

            // MongoDB icon takes priority over image.
            const databaseIcon = String(product.icon || "").trim();
            const image = product.imageUrl || product.image || "";

            return `
                <div class="cart-item">

                    <div class="cart-product-info">

                        ${
                            databaseIcon
                                ? `<span class="cart-product-icon">${escapeHTML(databaseIcon)}</span>`
                                : image
                                    ? `<img
                                        src="${escapeHTML(image)}"
                                        alt="${name}"
                                        class="cart-product-image"
                                    >`
                                    : `<span class="cart-product-icon">🛍️</span>`
                        }

                        <div>
                            <h3>${name}</h3>
                            <p>${formatINR(price)}</p>
                        </div>

                    </div>

                    <div class="cart-quantity">

                        <button
                            type="button"
                            onclick="changeCartQuantity('${escapeHTML(productId)}', ${qty - 1})"
                        >
                            -
                        </button>

                        <span>${qty}</span>

                        <button
                            type="button"
                            onclick="changeCartQuantity('${escapeHTML(productId)}', ${qty + 1})"
                        >
                            +
                        </button>

                    </div>

                    <p class="cart-subtotal">
                        ${formatINR(subtotal)}
                    </p>

                    <button
                        type="button"
                        class="remove-cart-btn"
                        onclick="removeFromCart('${escapeHTML(productId)}')"
                    >
                        Remove
                    </button>

                </div>
            `;
        }).join("");

        updateCartTotals(total);
        updateCartBadge();
    }
        // ======================================
    // 9. UPDATE CART TOTAL
    // ======================================

    function updateCartTotals(total) {
        const cartTotal = document.getElementById("cart-total");
        const summaryTotal = document.getElementById("summary-total");

        if (cartTotal) {
            cartTotal.textContent = formatINR(total);
        }

        if (summaryTotal) {
            summaryTotal.textContent = formatINR(total);
        }
    }

    // ======================================
    // 10. CHANGE CART QUANTITY
    // ======================================

    async function changeCartQuantity(productId, newQty) {
        if (newQty < 1) {
            await removeFromCart(productId);
            return;
        }

        try {
            await apiRequest(
                `/api/cart/items/${encodeURIComponent(productId)}`,
                {
                    method: "PATCH",
                    body: JSON.stringify({
                        qty: Number(newQty)
                    })
                }
            );

            await loadCart();

        } catch (error) {
            console.error("Quantity update error:", error);
            alert(error.message);
        }
    }

    // ======================================
    // 11. REMOVE CART ITEM
    // ======================================

    async function removeFromCart(productId) {

        try {
            await apiRequest(
                `/api/cart/items/${encodeURIComponent(productId)}`,
                {
                    method: "DELETE"
                }
            );

            await loadCart();

        } catch (error) {
            console.error("Remove cart error:", error);
            alert(error.message);
        }
    }

    // ======================================
    // 12. SHOW CHECKOUT FORM
    // ======================================

    function showCheckoutForm() {
        if (!getToken()) {
            alert("Please login before checkout.");
            window.location.href = "login.html";
            return;
        }

        if (!customerCart.items.length) {
            alert("Your cart is empty.");
            return;
        }

        const section = document.getElementById("checkout-section");

        if (section) {
            section.hidden = false;
            section.style.display = "block";

            section.scrollIntoView({
                behavior: "smooth"
            });
        }
    }

    // ======================================
    // 13. PLACE ORDER
    // ======================================

    async function placeOrder(event) {
        if (event) {
            event.preventDefault();
        }

        if (!getToken()) {
            alert("Please login before placing an order.");
            window.location.href = "login.html";
            return;
        }

        const form = document.getElementById("checkout-form");

        if (!form) {
            alert("Checkout form not found.");
            return;
        }

        if (!form.reportValidity()) {
            return;
        }

        const formData = new FormData(form);

        const orderData = {
            customerName: formData.get("customerName") || formData.get("customer-name"),
            customerEmail: formData.get("customerEmail") || formData.get("customer-email"),
            phone: formData.get("customerPhone") || formData.get("phone"),
            house: formData.get("house"),
            street: formData.get("street"),
            landmark: formData.get("landmark"),
            city: formData.get("city"),
            state: formData.get("state"),
            pincode: formData.get("pincode"),
            instructions: formData.get("instructions") || ""
        };

        const button = document.getElementById("confirm-order-btn");
        const message = document.getElementById("checkout-message");

        try {
            if (button) {
                button.disabled = true;
                button.textContent = "Placing Order...";
            }

            const data = await apiRequest("/api/orders", {
                method: "POST",
                body: JSON.stringify(orderData)
            });

            if (message) {
                message.textContent =
                    data.message || "Order placed successfully!";
            }

            alert(data.message || "Order placed successfully!");

            form.reset();

            await loadCart();

            window.location.href = "orders.html";

        } catch (error) {
            console.error("Order placement error:", error);

            if (message) {
                message.textContent = error.message;
            }

            alert(error.message || "Unable to place order.");

        } finally {
            if (button) {
                button.disabled = false;
                button.textContent = "Confirm Order";
            }
        }
    }

// ======================================
// LOAD CUSTOMER ORDERS
// ======================================

async function loadCustomerOrders() {
    const container = document.getElementById("orders-list");

    if (!container) return;

    if (!getToken()) {
        container.innerHTML = `
            <p>Please login to view your orders.</p>
            <a href="login.html">Login</a>
        `;
        return;
    }

    try {
        container.innerHTML = "<p>Loading your orders...</p>";

        const data = await apiRequest("/api/orders");

        const orders = data.orders || [];

        if (!orders.length) {
            container.innerHTML = `
                <div class="empty-orders">
                    <h3>No orders found.</h3>
                    <p>Your placed orders will appear here.</p>
                    <a href="category.html" class="btn">
                        Continue Shopping
                    </a>
                </div>
            `;
            return;
        }

        container.innerHTML = orders.map(order => `
            <div class="order-card">

                <h3>Order #${escapeHTML(order._id)}</h3>

                <p>
                    Date:
                    ${new Date(order.createdAt).toLocaleDateString("en-IN")}
                </p>

                <p>
                    Customer: ${escapeHTML(order.customerName)}
                </p>

                <p>
                    Total: ${formatINR(order.total)}
                </p>

                <p>
                    Status:
                    <strong>${escapeHTML(order.status)}</strong>
                </p>

                <h4>Products</h4>

                <ul>
                    ${(order.items || []).map(item => `
                        <li>
                            ${escapeHTML(item.name)}
                            × ${Number(item.qty)}
                            — ${formatINR(item.price * item.qty)}
                        </li>
                    `).join("")}
                </ul>

                <p>
                    Delivery address:
                    ${escapeHTML(order.deliveryAddress)}
                </p>

            </div>
        `).join("");

    } catch (error) {
        console.error("Customer orders loading error:", error);

        container.innerHTML = `
            <p class="error-message">
                Unable to load orders: ${escapeHTML(error.message)}
            </p>
        `;
    }
}

        // ======================================
    // 14. CATEGORY FILTER
    // ======================================

    function setupCategoryFilter() {
        const filter = document.getElementById("category-filter");

        if (!filter) return;

        filter.addEventListener("change", function () {
            const selectedCategory = this.value;

            if (
                selectedCategory === "all" ||
                selectedCategory === ""
            ) {
                renderProducts(products);
                return;
            }

            const filteredProducts = products.filter(product =>
                String(product.category || "").toLowerCase() ===
                selectedCategory.toLowerCase()
            );

            renderProducts(filteredProducts);
        });
    }
    //=============================
    // function set up buttons for catogory
    //=============================
function setupCategoryButtons() {
    const buttons = document.querySelectorAll(".category-btn");

    buttons.forEach(button => {
        button.addEventListener("click", () => {

            // Remove active class from all buttons
            buttons.forEach(btn => btn.classList.remove("active"));

            // Highlight clicked button
            button.classList.add("active");

            // Get selected category
            const category = button.dataset.category;

            // Reuse your existing product filtering function
            if (category === "all") {
                renderProducts(products);
            } else {
                const filteredProducts = products.filter(product =>
                    String(product.category).trim().toLowerCase() ===
                    category.trim().toLowerCase()
                );

                renderProducts(filteredProducts);
            }
        });
    });
}
    // ======================================
    // 15. PRODUCT SEARCH
    // ======================================

    function setupProductSearch() {
        const searchInput =
            document.getElementById("product-search");

        if (!searchInput) return;

        searchInput.addEventListener("input", function () {
            const searchText = this.value.trim().toLowerCase();

            const filteredProducts = products.filter(product => {
                const name = String(product.name || "").toLowerCase();

                const category = String(
                    product.category || ""
                ).toLowerCase();

                const description = String(
                    product.description || ""
                ).toLowerCase();

                return (
                    name.includes(searchText) ||
                    category.includes(searchText) ||
                    description.includes(searchText)
                );
            });

            renderProducts(filteredProducts);
        });
    }

    // ======================================
    // 16. PRODUCT BUTTON EVENTS
    // ======================================

    function setupProductButtons() {
        document.addEventListener("click", function (event) {
            const button = event.target.closest(".add-cart-btn");

            if (!button) return;

            const productId = button.dataset.productId;

            if (!productId) {
                alert("Product ID is missing.");
                return;
            }

            addProductToCart(productId);
        });
    }

    // ======================================
    // 17. CHECKOUT FORM EVENT
    // ======================================

    function setupCheckoutForm() {
        const form = document.getElementById("checkout-form");

        if (!form) return;

        form.addEventListener("submit", placeOrder);
    }

    // ======================================
    // 18. INITIALIZE WEBSITE
    // ======================================

    async function initializeMyShop() {
        setupCategoryButtons();
        setupCategoryFilter();
        setupProductSearch();
        setupProductButtons();
        setupCheckoutForm();

        updateCartBadge();

        await Promise.all([
            loadProducts(),
            loadCart()
        ]);
        await loadCustomerOrders();

        console.log("MyShop frontend initialized successfully.");
    }

    // ======================================
    // 19. EXPOSE FUNCTIONS TO HTML
    // ======================================
    window.loadCustomerOrders = loadCustomerOrders;
    window.loadProducts = loadProducts;
    window.renderProducts = renderProducts;

    window.loadCart = loadCart;
    window.updateCartBadge = updateCartBadge;
    window.renderCartPage = renderCartPage;

    window.addProductToCart = addProductToCart;
    window.addToCart = addProductToCart;

    window.changeCartQuantity = changeCartQuantity;
    window.removeFromCart = removeFromCart;

    window.showCheckoutForm = showCheckoutForm;
    window.placeOrder = placeOrder;

    // ======================================
    // 20. START APPLICATION
    // ======================================

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeMyShop
        );
    } else {
        initializeMyShop();
    }

})();