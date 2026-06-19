const form = document.querySelector("#productForm");
const imageInput = document.querySelector("#productImage");
const imagePreview = document.querySelector("#imagePreview");
const previewText = document.querySelector("#previewText");
const formAlert = document.querySelector("#formAlert");
const adminList = document.querySelector("#adminList");
const credentialsForm = document.querySelector("#credentialsForm");
const credentialsAlert = document.querySelector("#credentialsAlert");
const ordersList = document.querySelector("#ordersList");
const reportRevenue = document.querySelector("#reportRevenue");
const reportOrders = document.querySelector("#reportOrders");
const reportItems = document.querySelector("#reportItems");
const reportAverage = document.querySelector("#reportAverage");
let selectedImage = "";
let selectedImageFile = null;
let products = [];
let orders = [];

function formatPrice(value) {
  return `${Number(value).toLocaleString("pt-AO")} Kz`;
}

function getErrorMessage(error) {
  return error && error.message ? error.message : "Ocorreu um erro. Tente novamente.";
}

function setAlert(element, message, isSuccess = false) {
  element.classList.toggle("form-success", isSuccess);
  element.textContent = message;
}

function parseSizes(value) {
  return (value.match(/\d+/g) || []).map(Number).filter(Boolean);
}

function renderAdminList() {
  if (products.length === 0) {
    adminList.innerHTML = '<p class="empty-admin">Ainda nao cadastraste nenhum produto no Supabase.</p>';
    return;
  }

  adminList.innerHTML = products
    .map((product) => {
      const stock = Number.isFinite(product.stock) ? product.stock : 0;
      const available = product.available !== false && stock > 0;

      return `
        <article class="admin-product">
          <img src="${product.image}" alt="${product.name}">
          <div>
            <h3>${product.name}</h3>
            <p>${product.category} - ${product.color} - ${formatPrice(product.price)}</p>
            <span>Tamanhos: ${product.sizes.join(", ")}</span>
            <strong class="${available ? "stock-ok" : "stock-out"}">
              ${available ? "Disponivel" : "Indisponivel"} - restam ${stock}
            </strong>
          </div>
          <button type="button" data-delete="${product.id}" aria-label="Apagar ${product.name}">x</button>
        </article>
      `;
    })
    .join("");
}

function renderOrders() {
  if (orders.length === 0) {
    ordersList.innerHTML = '<p class="empty-admin">Ainda nao existem pedidos registados no Supabase.</p>';
    return;
  }

  ordersList.innerHTML = orders
    .map((order) => {
      const proofLink = order.proofUrl
        ? `<a class="proof-link" href="${order.proofUrl}" target="_blank" rel="noreferrer">Abrir comprovativo</a>`
        : `<span>${order.proofFileName || "Sem ficheiro"}</span>`;

      return `
        <article class="order-card">
          <div>
            <h3>${order.customer}</h3>
            <p>${order.phone} - ${order.paymentMethod} - ${formatPrice(order.total)}</p>
            <span>${order.items.length} produto${order.items.length === 1 ? "" : "s"}</span>
          </div>
          ${proofLink}
        </article>
      `;
    })
    .join("");
}

function renderReports() {
  const totalRevenue = orders.reduce((sum, order) => sum + Number(order.total || 0), 0);
  const totalItems = orders.reduce((sum, order) => sum + (order.items ? order.items.length : 0), 0);
  const average = orders.length > 0 ? totalRevenue / orders.length : 0;

  reportRevenue.textContent = formatPrice(totalRevenue);
  reportOrders.textContent = String(orders.length);
  reportItems.textContent = String(totalItems);
  reportAverage.textContent = formatPrice(average);
}

async function loadProducts() {
  adminList.innerHTML = '<p class="empty-admin">A carregar produtos do Supabase...</p>';

  try {
    products = await window.PassoFinoStore.listProducts();
    renderAdminList();
  } catch (error) {
    products = [];
    adminList.innerHTML = `<p class="empty-admin">${getErrorMessage(error)}</p>`;
  }
}

async function loadOrders() {
  ordersList.innerHTML = '<p class="empty-admin">A carregar pedidos do Supabase...</p>';

  try {
    orders = await window.PassoFinoStore.listOrders();
    renderOrders();
    renderReports();
  } catch (error) {
    orders = [];
    ordersList.innerHTML = `<p class="empty-admin">${getErrorMessage(error)}</p>`;
    renderReports();
  }
}

function resetProductForm() {
  form.reset();
  selectedImage = "";
  selectedImageFile = null;
  imagePreview.removeAttribute("src");
  imagePreview.classList.remove("is-visible");
  previewText.classList.remove("is-hidden");
}

function showAdminError(message) {
  document.querySelector(".admin-shell").innerHTML = `
    <section class="admin-intro">
      <p class="eyebrow">Supabase</p>
      <h1>Configuracao necessaria</h1>
      <p>${message}</p>
      <a class="primary-action" href="login.html">Voltar ao login</a>
    </section>
  `;
}

imageInput.addEventListener("change", () => {
  const file = imageInput.files[0];
  if (!file) return;

  selectedImageFile = file;
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    selectedImage = reader.result;
    imagePreview.src = selectedImage;
    imagePreview.classList.add("is-visible");
    previewText.classList.add("is-hidden");
  });
  reader.readAsDataURL(file);
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const sizes = parseSizes(document.querySelector("#productSizes").value);

  if (!selectedImageFile || sizes.length === 0) {
    setAlert(formAlert, "Escolha uma imagem e informe pelo menos um tamanho.");
    return;
  }

  const submitButton = form.querySelector("button[type='submit']");
  submitButton.disabled = true;
  submitButton.textContent = "A guardar...";
  setAlert(formAlert, "A enviar produto para o Supabase...", true);

  try {
    const product = {
      name: document.querySelector("#productName").value.trim(),
      category: document.querySelector("#productCategory").value,
      color: document.querySelector("#productColor").value.trim(),
      price: Number(document.querySelector("#productPrice").value),
      sizes,
      stock: Number(document.querySelector("#productStock").value),
      available: document.querySelector("#productAvailable").checked,
    };

    await window.PassoFinoStore.createProduct(product, selectedImageFile);
    resetProductForm();
    setAlert(formAlert, "Produto guardado no Supabase. Ja aparece na loja.", true);
    await loadProducts();
  } catch (error) {
    setAlert(formAlert, getErrorMessage(error));
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Guardar produto";
  }
});

adminList.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;

  button.disabled = true;

  try {
    await window.PassoFinoStore.deleteProduct(button.dataset.delete);
    await loadProducts();
  } catch (error) {
    adminList.insertAdjacentHTML("afterbegin", `<p class="form-alert">${getErrorMessage(error)}</p>`);
    button.disabled = false;
  }
});

document.querySelector("#clearProducts").addEventListener("click", async () => {
  const button = document.querySelector("#clearProducts");
  button.disabled = true;

  try {
    await window.PassoFinoStore.clearProducts();
    await loadProducts();
  } catch (error) {
    adminList.innerHTML = `<p class="empty-admin">${getErrorMessage(error)}</p>`;
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#clearOrders").addEventListener("click", async () => {
  const button = document.querySelector("#clearOrders");
  button.disabled = true;

  try {
    await window.PassoFinoStore.clearOrders();
    await loadOrders();
  } catch (error) {
    ordersList.innerHTML = `<p class="empty-admin">${getErrorMessage(error)}</p>`;
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#logoutButton").addEventListener("click", async () => {
  await window.PassoFinoStore.signOut();
  window.location.href = "login.html";
});

credentialsForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const newEmail = document.querySelector("#newUsername").value.trim();
  const currentPassword = document.querySelector("#currentPassword").value.trim();
  const newPassword = document.querySelector("#newPassword").value.trim();
  const confirmPassword = document.querySelector("#confirmPassword").value.trim();

  if (newPassword.length > 0 && newPassword.length < 6) {
    setAlert(credentialsAlert, "A nova senha deve ter pelo menos 6 caracteres.");
    return;
  }

  if (newPassword !== confirmPassword) {
    setAlert(credentialsAlert, "A confirmacao nao corresponde a nova senha.");
    return;
  }

  const submitButton = credentialsForm.querySelector("button[type='submit']");
  submitButton.disabled = true;

  try {
    await window.PassoFinoStore.updateCredentials(newEmail, currentPassword, newPassword);
    credentialsForm.reset();
    document.querySelector("#newUsername").value = newEmail;
    setAlert(credentialsAlert, "Dados de acesso alterados no Supabase.", true);
  } catch (error) {
    setAlert(credentialsAlert, getErrorMessage(error));
  } finally {
    submitButton.disabled = false;
  }
});

async function initAdmin() {
  try {
    const user = await window.PassoFinoStore.requireAdmin();
    document.querySelector("#newUsername").value = user.email || "";
    await Promise.all([loadProducts(), loadOrders()]);
  } catch (error) {
    if (error.code === "NO_SESSION") {
      window.location.href = "login.html";
      return;
    }

    showAdminError(getErrorMessage(error));
  }
}

renderReports();
initAdmin();
