
/* =========================================
   MYSHOP ADMIN DASHBOARD
   Backend: Node.js + Express + MongoDB
========================================= */

// Uses the same host as the frontend.
// Example: http://192.168.1.20:5000
// You can override this by defining window.MYSHOP_API_BASE
// before loading this file.
const ADMIN_API =
  window.MYSHOP_API_BASE ||
  `http://${window.location.hostname}:5000`;

// =========================================
// 1. AUTHENTICATION
// =========================================

function adminToken() {
  return localStorage.getItem("myshop_token");
}

function adminLogout() {
  localStorage.removeItem("myshop_token");
  localStorage.removeItem("myshop_user");
  window.location.href = "login.html";
}

// =========================================
// 2. API REQUEST
// =========================================

async function adminRequest(endpoint, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...options.headers
  };

  if (adminToken()) {
    headers.Authorization = `Bearer ${adminToken()}`;
  }

  const response = await fetch(`${ADMIN_API}${endpoint}`, {
    ...options,
    headers
  });

  let data;

  try {
    data = await response.json();
  } catch {
    throw new Error("Invalid server response.");
  }

  if (!response.ok) {
    throw new Error(
      data.message || data.error || `Request failed (${response.status}).`
    );
  }

  return data;
}
// ======================================
// ADMIN DASHBOARD TAB NAVIGATION
// ======================================
function setupAdminTabs() {
    const tabs = document.querySelectorAll(".admin-tab");

    console.log("Admin tabs found:", tabs.length);

    if (tabs.length === 0) {
        console.error("Admin tabs not found. Check admin.html.");
        return;
    }

    tabs.forEach(tab => {
        tab.addEventListener("click", function () {

            const sectionId = this.dataset.section;

            document.querySelectorAll(
                "#products-section, #orders-section, #customers-section, #history-section"
            ).forEach(section => {
                section.style.display = "none";
            });

            const selectedSection = document.getElementById(sectionId);

            if (selectedSection) {
                selectedSection.style.display = "block";
            }

            tabs.forEach(button => {
                button.classList.remove("active");
            });

            this.classList.add("active");

        });
    });

    // Display Product Management initially
    document.getElementById("products-section").style.display = "block";
    document.getElementById("orders-section").style.display = "none";
    document.getElementById("customers-section").style.display = "none";
    document.getElementById("history-section").style.display = "none";
}
// =========================================
// 3. COMMON HELPERS
// =========================================

function adminElement(...ids) {
  for (const id of ids) {
    const element = document.getElementById(id);
    if (element) return element;
  }

  return null;
}

function adminEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function adminMoney(value) {
  return "₹" + Number(value || 0).toLocaleString("en-IN");
}

function adminMessage(message, success = false) {
  const element = adminElement("admin-message", "message");

  if (!element) {
    alert(message);
    return;
  }

  element.textContent = message;
  element.style.color = success ? "#15803d" : "#dc2626";
}

function adminDate(value) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

// =========================================
// 4. VERIFY ADMIN ACCESS
// =========================================

async function checkAdminAccess() {
  if (!adminToken()) {
    window.location.href = "login.html";
    return false;
  }

  try {
    const data = await adminRequest("/api/auth/me");

    if (!data.user || data.user.role !== "admin") {
      adminMessage("Admin access required.");
      adminLogout();
      return false;
    }

    localStorage.setItem(
      "myshop_user",
      JSON.stringify(data.user)
    );

    const nameElement = adminElement("admin-name");

    if (nameElement) {
      nameElement.textContent =
        data.user.name || "Administrator";
    }

    return true;

  } catch (error) {
    console.error("Admin authentication error:", error);
    adminLogout();
    return false;
  }
}

// =========================================
// 5. DASHBOARD SUMMARY
// =========================================

async function loadAdminSummary() {
  try {
    const data = await adminRequest("/api/admin/summary");
    const summary = data.summary || data;

    const values = {
      "total-products": summary.totalProducts ?? 0,
      "total-customers": summary.totalCustomers ?? 0,
      "total-orders": summary.totalOrders ?? 0,
      "total-revenue": adminMoney(summary.totalRevenue)
    };

    for (const [id, value] of Object.entries(values)) {
      const element = document.getElementById(id);

      if (element) {
        element.textContent = value;
      }
    }

  } catch (error) {
    console.error("Summary loading error:", error);
    adminMessage(error.message);
  }
}

// =========================================
// 6. LOAD PRODUCTS
// =========================================

async function loadAdminProducts() {
  const container = adminElement("admin-products");

  if (!container) return;

  try {
    const data = await adminRequest("/api/admin/products");
    const products = data.products || [];

    if (!products.length) {
      container.innerHTML = `
        <tr>
          <td colspan="5">No products found.</td>
        </tr>
      `;
      return;
    }

    container.innerHTML = products.map(product => `
      <tr>
        <td>
          <strong>${adminEscape(product.name)}</strong>
          ${product.active === false
            ? '<div class="muted">Inactive</div>'
            : ""}
        </td>

        <td>${adminEscape(product.category || "General")}</td>

        <td>${adminMoney(product.price)}</td>

        <td>${Number(product.stock || 0)}</td>

        <td>
          <button
            type="button"
            class="secondary-btn small-btn"
            onclick="editAdminProduct('${adminEscape(product._id)}')">
            Edit
          </button>

          <button
            type="button"
            class="danger-btn small-btn"
            onclick="deleteAdminProduct('${adminEscape(product._id)}')">
            Delete
          </button>
        </td>
      </tr>
    `).join("");

  } catch (error) {
    console.error("Product loading error:", error);

    container.innerHTML = `
      <tr>
        <td colspan="5">${adminEscape(error.message)}</td>
      </tr>
    `;

    adminMessage(error.message);
  }
}

// =========================================
// 7. ADD PRODUCT
// =========================================

async function addAdminProduct(event) {
  event.preventDefault();

  const name = adminElement("product-name");
  const description = adminElement("product-description");
  const category = adminElement("product-category");
  const price = adminElement("product-price");
  const stock = adminElement("product-stock");
  const imageUrl = adminElement("product-image");
  const icon = adminElement("product-icon");

  if (!name || !price || !stock) {
    adminMessage("Product form fields are missing.");
    return;
  }

  const product = {
    name: name.value.trim(),
    description: description?.value.trim() || "",
    category: category?.value.trim() || "General",
    price: Number(price.value),
    stock: Number(stock.value),
    imageUrl: imageUrl?.value.trim() || "",
    icon: icon?.value.trim() || "🛍️"
  };

  if (
    !product.name ||
    !Number.isFinite(product.price) ||
    product.price < 0 ||
    !Number.isInteger(product.stock) ||
    product.stock < 0
  ) {
    adminMessage("Enter valid product details.");
    return;
  }

  const submitButton = event.submitter;

  try {
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Adding...";
    }

    await adminRequest("/api/admin/products", {
      method: "POST",
      body: JSON.stringify(product)
    });

    adminMessage("Product added successfully!", true);

    adminElement("product-form")?.reset();

    await Promise.all([
      loadAdminProducts(),
      loadAdminSummary()
    ]);

  } catch (error) {
    console.error("Add product error:", error);
    adminMessage(error.message);

  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = "Add Product";
    }
  }
}

// =========================================
// 8. EDIT PRODUCT
// =========================================

async function editAdminProduct(productId) {
  try {
    const data = await adminRequest("/api/admin/products");

    const product = (data.products || []).find(
      item => String(item._id) === String(productId)
    );

    if (!product) {
      adminMessage("Product not found.");
      return;
    }

    const name = prompt("Product name:", product.name || "");
    if (name === null) return;

    const category = prompt(
      "Product category:",
      product.category || "General"
    );
    if (category === null) return;

    const price = prompt(
      "Product price:",
      String(product.price ?? 0)
    );
    if (price === null) return;

    const stock = prompt(
      "Product stock:",
      String(product.stock ?? 0)
    );
    if (stock === null) return;

    const description = prompt(
      "Product description:",
      product.description || ""
    );
    if (description === null) return;

    const imageUrl = prompt(
      "Product image URL:",
      product.imageUrl || ""
    );
    if (imageUrl === null) return;

    const updatedProduct = {
      name: name.trim(),
      category: category.trim() || "General",
      price: Number(price),
      stock: Number(stock),
      description: description.trim(),
      imageUrl: imageUrl.trim(),
      icon: product.icon || "🛍️"
    };

    if (
      !updatedProduct.name ||
      !Number.isFinite(updatedProduct.price) ||
      updatedProduct.price < 0 ||
      !Number.isInteger(updatedProduct.stock) ||
      updatedProduct.stock < 0
    ) {
      adminMessage("Enter valid product details.");
      return;
    }

    await adminRequest(`/api/admin/products/${productId}`, {
      method: "PATCH",
      body: JSON.stringify(updatedProduct)
    });

    adminMessage("Product updated successfully!", true);

    await Promise.all([
      loadAdminProducts(),
      loadAdminSummary()
    ]);

  } catch (error) {
    console.error("Edit product error:", error);
    adminMessage(error.message);
  }
}

// =========================================
// 9. DELETE PRODUCT
// =========================================

async function deleteAdminProduct(productId) {
  const confirmed = confirm(
    "Are you sure you want to delete this product?"
  );

  if (!confirmed) return;

  try {
    await adminRequest(`/api/admin/products/${productId}`, {
      method: "DELETE"
    });

    adminMessage("Product deleted successfully!", true);

    await Promise.all([
      loadAdminProducts(),
      loadAdminSummary()
    ]);

  } catch (error) {
    console.error("Delete product error:", error);
    adminMessage(error.message);
  }
}

// =========================================
// 10. LOAD ORDERS
// =========================================

async function loadAdminOrders() {
  const container = adminElement("admin-orders");

  if (!container) return;

  try {
    const data = await adminRequest("/api/admin/orders");
    const orders = data.orders || [];

    if (!orders.length) {
      container.innerHTML = `
        <tr>
          <td colspan="4">No orders available.</td>
        </tr>
      `;
      return;
    }

    const validStatuses = [
      "Processing",
      "Shipped",
      "Delivered",
      "Cancelled"
    ];

    container.innerHTML = orders.map(order => {
      const orderId = adminEscape(order._id);
      const status = validStatuses.includes(order.status)
        ? order.status
        : "Processing";

      return `
        <tr>
          <td title="${orderId}">
            ${orderId.slice(-10)}
          </td>

          <td>
            ${adminEscape(order.customerName || order.userId?.name || "-")}
          </td>

          <td>${adminMoney(order.total)}</td>

          <td>
            <select
              aria-label="Order status"
              onchange="updateAdminOrderStatus('${orderId}', this.value)"
              ${status === "Cancelled" ? "disabled" : ""}>

              ${validStatuses.map(option => `
                <option
                  value="${option}"
                  ${status === option ? "selected" : ""}>
                  ${option}
                </option>
              `).join("")}

            </select>
          </td>
        </tr>
      `;
    }).join("");

  } catch (error) {
    console.error("Order loading error:", error);

    container.innerHTML = `
      <tr>
        <td colspan="4">${adminEscape(error.message)}</td>
      </tr>
    `;

    adminMessage(error.message);
  }
}

// =========================================
// 11. UPDATE ORDER STATUS
// =========================================

async function updateAdminOrderStatus(orderId, status) {
  const validStatuses = [
    "Processing",
    "Shipped",
    "Delivered",
    "Cancelled"
  ];

  if (!validStatuses.includes(status)) {
    adminMessage("Invalid order status.");
    return;
  }

  try {
    await adminRequest(
      `/api/admin/orders/${orderId}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ status })
      }
    );

    adminMessage("Order status updated successfully!", true);

    await Promise.all([
      loadAdminOrders(),
      loadAdminSummary()
    ]);

  } catch (error) {
    console.error("Order update error:", error);
    adminMessage(error.message);
    await loadAdminOrders();
  }
}

// =========================================
// 12. LOAD CUSTOMERS
// =========================================

async function loadAdminCustomers() {
  const container = adminElement("admin-customers");

  if (!container) return;

  try {
    const data = await adminRequest("/api/admin/customers");
    const customers = data.customers || [];

    if (!customers.length) {
      container.innerHTML = `
        <tr>
          <td colspan="4">No customers found.</td>
        </tr>
      `;
      return;
    }

    container.innerHTML = customers.map(customer => `
      <tr>
        <td>${adminEscape(customer.name || "-")}</td>
        <td>${adminEscape(customer.identifier || "-")}</td>
        <td>${adminEscape(customer.phone || "-")}</td>
        <td>${adminEscape(customer.role || "customer")}</td>
      </tr>
    `).join("");

  } catch (error) {
    console.error("Customer loading error:", error);

    container.innerHTML = `
      <tr>
        <td colspan="4">${adminEscape(error.message)}</td>
      </tr>
    `;

    adminMessage(error.message);
  }
}

// =========================================
// 13. LOAD LOGIN HISTORY
// =========================================

async function loadAdminLoginHistory() {
  const container = adminElement("login-history");

  if (!container) return;

  try {
    const data = await adminRequest(
      "/api/admin/login-history"
    );

    const history = data.history || data.loginHistory || [];

    if (!history.length) {
      container.innerHTML = `
        <tr>
          <td colspan="5">No login history available.</td>
        </tr>
      `;
      return;
    }

    container.innerHTML = history.map(item => {
      // server.js populates userId with name, identifier and role.
      const user = item.userId && typeof item.userId === "object"
        ? item.userId
        : null;

      const name = user?.name || "-";
      const identifier = user?.identifier || item.identifier || "-";
      const role = user?.role || "-";

      const loginStatus = item.success
        ? "Successful"
        : "Failed";

      return `
        <tr>
          <td>${adminEscape(name)}</td>
          <td>${adminEscape(identifier)}</td>
          <td>${adminEscape(role)}</td>
          <td>
            <span class="status">
              ${loginStatus}
            </span>
          </td>
          <td>${adminEscape(adminDate(item.createdAt))}</td>
        </tr>
      `;
    }).join("");

  } catch (error) {
    console.error("Login history error:", error);

    container.innerHTML = `
      <tr>
        <td colspan="5">${adminEscape(error.message)}</td>
      </tr>
    `;

    adminMessage(error.message);
  }
}
// =========================================
// 14. INITIALIZE DASHBOARD
// =========================================

document.addEventListener("DOMContentLoaded", async () => {

  console.log("DOM READY");

  // Initialize dashboard navigation
  setupAdminTabs();

  const logoutButton = adminElement("admin-logout");

  if (logoutButton) {
    logoutButton.addEventListener("click", adminLogout);
  }

  const authorized = await checkAdminAccess();

  if (!authorized) return;

  const productForm = adminElement("product-form");

  if (productForm) {
    productForm.addEventListener("submit", addAdminProduct);
  }

  await Promise.all([
    loadAdminSummary(),
    loadAdminProducts(),
    loadAdminOrders(),
    loadAdminCustomers(),
    loadAdminLoginHistory()
  ]);

});

// =========================================
// 15. GLOBAL FUNCTIONS
// =========================================

window.adminLogout = adminLogout;
window.loadAdminSummary = loadAdminSummary;
window.loadAdminProducts = loadAdminProducts;
window.loadAdminOrders = loadAdminOrders;
window.loadAdminCustomers = loadAdminCustomers;
window.loadAdminLoginHistory = loadAdminLoginHistory;
window.addAdminProduct = addAdminProduct;
window.editAdminProduct = editAdminProduct;
window.deleteAdminProduct = deleteAdminProduct;
window.updateAdminOrderStatus = updateAdminOrderStatus;
console.log("ADMIN JS LOADED");

document.addEventListener("DOMContentLoaded", () => {
    console.log("DOM READY");

    setupAdminTabs();
});
console.log("Checking admin tabs...");

console.log("Tabs:", document.querySelectorAll(".admin-tab").length);

console.log("Products:", document.getElementById("products-section"));
console.log("Orders:", document.getElementById("orders-section"));
console.log("Customers:", document.getElementById("customers-section"));
console.log("History:", document.getElementById("history-section"));