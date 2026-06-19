let products = [];

const state = {
  category: "Todos",
  size: null,
  search: "",
  sort: "featured",
  cart: [],
};

const money = new Intl.NumberFormat("pt-AO", {
  style: "currency",
  currency: "AOA",
  maximumFractionDigits: 0,
});

const productGrid = document.querySelector("#productGrid");
const resultCount = document.querySelector("#resultCount");
const searchInput = document.querySelector("#searchInput");
const sortSelect = document.querySelector("#sortSelect");
const cartPanel = document.querySelector("#cartPanel");
const overlay = document.querySelector("#overlay");
const cartItems = document.querySelector("#cartItems");
const cartEmpty = document.querySelector("#cartEmpty");
const cartCount = document.querySelector("#cartCount");
const cartTotal = document.querySelector("#cartTotal");
const paymentForm = document.querySelector("#paymentForm");
const paymentAlert = document.querySelector("#paymentAlert");
const paymentProof = document.querySelector("#paymentProof");
let proofFileName = "";

function formatPrice(value) {
  return money.format(value).replace("AOA", "Kz");
}

function getErrorMessage(error) {
  return error && error.message ? error.message : "Ocorreu um erro. Tente novamente.";
}

function setPaymentMessage(message, isSuccess = false) {
  paymentAlert.classList.toggle("form-success", isSuccess);
  paymentAlert.textContent = message;
}

function getFilteredProducts() {
  const term = state.search.trim().toLowerCase();
  const filtered = products.filter((product) => {
    const matchesCategory = state.category === "Todos" || product.category === state.category;
    const matchesSize = !state.size || product.sizes.includes(state.size);
    const matchesTerm = [product.name, product.category, product.color]
      .join(" ")
      .toLowerCase()
      .includes(term);

    return matchesCategory && matchesSize && matchesTerm;
  });

  if (state.sort === "low") return [...filtered].sort((a, b) => a.price - b.price);
  if (state.sort === "high") return [...filtered].sort((a, b) => b.price - a.price);

  return filtered;
}

function renderProducts() {
  const visibleProducts = getFilteredProducts();
  resultCount.textContent = `${visibleProducts.length} produto${visibleProducts.length === 1 ? "" : "s"}`;

  if (visibleProducts.length === 0) {
    productGrid.innerHTML = '<p class="empty-admin">Nenhum produto encontrado.</p>';
    return;
  }

  productGrid.innerHTML = visibleProducts
    .map((product) => {
      const stock = Number.isFinite(product.stock) ? product.stock : 0;
      const available = product.available !== false && stock > 0;

      return `
        <article class="product-card">
          <img src="${product.image}" alt="${product.name}" loading="lazy">
          <div class="product-card__body">
            <div>
              <h3>${product.name}</h3>
              <div class="meta">
                <span>${product.category}</span>
                <span>${product.color}</span>
              </div>
            </div>
            <div class="meta">
              <span>Tamanhos</span>
              <span>${product.sizes.join(", ")}</span>
            </div>
            <div class="stock-line ${available ? "stock-ok" : "stock-out"}">
              <span>${available ? "Disponivel" : "Indisponivel"}</span>
              <strong>Restam ${stock}</strong>
            </div>
            <div class="price-row">
              <strong>${formatPrice(product.price)}</strong>
              <button type="button" data-add="${product.id}" ${available ? "" : "disabled"}>
                ${available ? "Adicionar" : "Esgotado"}
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderCart() {
  cartCount.textContent = state.cart.length;
  cartEmpty.classList.toggle("is-hidden", state.cart.length > 0);

  cartItems.innerHTML = state.cart
    .map(
      (item) => `
        <div class="cart-item">
          <img src="${item.image}" alt="${item.name}">
          <div>
            <h3>${item.name}</h3>
            <span>${formatPrice(item.price)}</span>
          </div>
          <button type="button" aria-label="Remover ${item.name}" data-remove="${item.cartId}">x</button>
        </div>
      `,
    )
    .join("");

  const total = state.cart.reduce((sum, item) => sum + item.price, 0);
  cartTotal.textContent = formatPrice(total);
}

function openCart() {
  cartPanel.classList.add("is-open");
  overlay.classList.add("is-open");
  cartPanel.setAttribute("aria-hidden", "false");
}

function closeCart() {
  cartPanel.classList.remove("is-open");
  overlay.classList.remove("is-open");
  cartPanel.setAttribute("aria-hidden", "true");
}

async function loadProducts() {
  productGrid.innerHTML = '<p class="empty-admin">A carregar produtos do Supabase...</p>';

  try {
    products = await window.PassoFinoStore.listProducts();
    renderProducts();
  } catch (error) {
    products = [];
    resultCount.textContent = "0 produtos";
    productGrid.innerHTML = `<p class="empty-admin">${getErrorMessage(error)}</p>`;
  }
}

document.querySelector("#categoryFilters").addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;

  state.category = button.dataset.category;
  document.querySelectorAll("[data-category]").forEach((item) => item.classList.remove("is-active"));
  button.classList.add("is-active");
  renderProducts();
});

document.querySelector("#sizeFilters").addEventListener("click", (event) => {
  const button = event.target.closest("[data-size]");
  if (!button) return;

  const selectedSize = Number(button.dataset.size);
  state.size = state.size === selectedSize ? null : selectedSize;
  document.querySelectorAll("[data-size]").forEach((item) => {
    item.classList.toggle("is-active", Number(item.dataset.size) === state.size);
  });
  renderProducts();
});

searchInput.addEventListener("input", (event) => {
  state.search = event.target.value;
  renderProducts();
});

sortSelect.addEventListener("change", (event) => {
  state.sort = event.target.value;
  renderProducts();
});

productGrid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-add]");
  if (!button) return;

  const product = products.find((item) => String(item.id) === String(button.dataset.add));
  if (!product) return;

  const stock = Number.isFinite(product.stock) ? product.stock : 0;
  const available = product.available !== false && stock > 0;

  if (!available) return;

  state.cart.push({ ...product, cartId: `${product.id}-${Date.now()}-${Math.random()}` });
  renderCart();
  openCart();
});

cartItems.addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove]");
  if (!button) return;

  state.cart = state.cart.filter((item) => item.cartId !== button.dataset.remove);
  renderCart();
});

document.querySelector(".cart-button").addEventListener("click", openCart);
document.querySelector("#closeCart").addEventListener("click", closeCart);
overlay.addEventListener("click", closeCart);

paymentProof.addEventListener("change", () => {
  const file = paymentProof.files[0];
  proofFileName = file ? file.name : "";
  setPaymentMessage(proofFileName ? `Comprovativo selecionado: ${proofFileName}` : "", Boolean(proofFileName));
});

paymentForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (state.cart.length === 0) {
    setPaymentMessage("Adicione pelo menos um produto ao carrinho.");
    return;
  }

  if (!paymentProof.files[0]) {
    setPaymentMessage("Carregue o comprovativo do pagamento Express.");
    return;
  }

  const submitButton = paymentForm.querySelector("button[type='submit']");
  submitButton.disabled = true;
  submitButton.textContent = "A guardar...";
  setPaymentMessage("A guardar pedido no Supabase...", true);

  try {
    const total = state.cart.reduce((sum, item) => sum + item.price, 0);
    const order = {
      customer: document.querySelector("#customerName").value.trim(),
      phone: document.querySelector("#customerPhone").value.trim(),
      total,
      items: state.cart.map((item) => ({
        product_id: item.id,
        name: item.name,
        category: item.category,
        price: item.price,
        image_url: item.image,
      })),
    };

    await window.PassoFinoStore.createOrder(order, paymentProof.files[0]);

    state.cart = [];
    paymentForm.reset();
    proofFileName = "";
    renderCart();
    setPaymentMessage("Pedido registado no Supabase. O comprovativo sera confirmado pela loja.", true);
  } catch (error) {
    setPaymentMessage(getErrorMessage(error));
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Finalizar pedido";
  }
});

renderCart();
loadProducts();
