const state = {
    categories: [],
    articles: [],
    filters: {
        search: "",
        category: "all",
    },
    showStock: true,
    showValue: true,
};

const els = {
    apiStatus: document.getElementById("api-status"),
    pillArticles: document.getElementById("pill-articles"),
    pillStock: document.getElementById("pill-stock"),
    pillValue: document.getElementById("pill-value"),
    searchInput: document.getElementById("search-input"),
    categoryFilter: document.getElementById("category-filter"),
    categoryInput: document.getElementById("category-input"),
    refreshBtn: document.getElementById("refresh-btn"),
    clearFilters: document.getElementById("clear-filters"),
    createForm: document.getElementById("create-form"),
    formError: document.getElementById("form-error"),
    articles: document.getElementById("articles"),
    emptyState: document.getElementById("empty-state"),
    resultsInfo: document.getElementById("results-info"),
    toggleStock: document.getElementById("toggle-stock"),
    toggleValue: document.getElementById("toggle-value"),
    toast: document.getElementById("toast"),
};

document.addEventListener("DOMContentLoaded", () => {
    bindEvents();
    bootstrap();
});

function bindEvents() {
    els.searchInput.addEventListener("input", () => {
        state.filters.search = els.searchInput.value.trim().toLowerCase();
        renderArticles();
    });

    els.categoryFilter.addEventListener("change", () => {
        state.filters.category = els.categoryFilter.value;
        refreshArticles();
    });

    els.refreshBtn.addEventListener("click", refreshArticles);
    els.clearFilters.addEventListener("click", () => {
        els.searchInput.value = "";
        els.categoryFilter.value = "all";
        state.filters = { search: "", category: "all" };
        refreshArticles();
    });

    els.createForm.addEventListener("submit", handleCreate);

    els.toggleStock.addEventListener("change", () => {
        state.showStock = els.toggleStock.checked;
        renderArticles();
    });

    els.toggleValue.addEventListener("change", () => {
        state.showValue = els.toggleValue.checked;
        renderArticles();
    });

    els.articles.addEventListener("click", (event) => {
        const trigger = event.target.closest("[data-delete]");
        if (!trigger) return;
        const id = Number(trigger.dataset.delete);
        const article = state.articles.find((a) => a.id === id);
        if (!article) return;
        const confirmed = confirm(`Supprimer "${article.description}" ?`);
        if (confirmed) {
            deleteArticle(article);
        }
    });
}

async function bootstrap() {
    renderSkeletons();
    await loadCategories();
    await refreshArticles();
}

function renderSkeletons() {
    els.articles.innerHTML = "";
    for (let i = 0; i < 3; i++) {
        const shimmer = document.createElement("div");
        shimmer.className = "shimmer";
        els.articles.appendChild(shimmer);
    }
}

async function loadCategories() {
    try {
        const response = await fetch("/categories?size=200&sort=categorie,asc");
        if (!response.ok) {
            throw new Error("Impossible de charger les categories");
        }
        const data = await response.json();
        const categories = (data._embedded?.categories || []).map(parseCategory);
        state.categories = categories;
        hydrateCategorySelects(categories);
    } catch (error) {
        showToast(error.message, true);
    }
}

function hydrateCategorySelects(categories) {
    els.categoryFilter.innerHTML = '<option value="all">Toutes les categories</option>';
    els.categoryInput.innerHTML = '<option value="" disabled selected>Choisir une categorie</option>';

    categories.forEach((cat) => {
        const option = new Option(cat.name, cat.name);
        els.categoryFilter.appendChild(option);

        const optionForm = new Option(cat.name, cat.id);
        els.categoryInput.appendChild(optionForm);
    });
}

function buildArticlesUrl() {
    const params = new URLSearchParams({
        projection: "articleDto",
        size: 200,
        sort: "id,desc",
    });

    let base = "/ecommerce";
    if (state.filters.category !== "all") {
        base += "/search/findByCategorie_Categorie";
        params.set("categorie", state.filters.category);
    }

    return `${base}?${params.toString()}`;
}

async function refreshArticles() {
    try {
        setApiStatus("Chargement...", false);
        renderSkeletons();
        const response = await fetch(buildArticlesUrl());
        if (!response.ok) {
            throw new Error("L'API ne repond pas comme prevu");
        }
        const data = await response.json();
        const resources = data._embedded?.articles || [];
        state.articles = resources.map(parseArticle);
        setApiStatus("API OK", true);
        renderArticles();
        showToast("Articles synchronises");
    } catch (error) {
        setApiStatus("Erreur API", false);
        els.articles.innerHTML = "";
        els.emptyState.hidden = false;
        els.resultsInfo.textContent = error.message;
        showToast(error.message, true);
    }
}

function parseCategory(raw) {
    const href = raw._links?.self?.href || "";
    const id = Number(href.split("/").pop());
    return {
        id,
        name: raw.categorie || raw.name || `Categorie ${id || ""}`,
    };
}

function parseArticle(raw) {
    const href = raw._links?.self?.href || "";
    const id = Number(raw.id ?? href.split("/").pop());
    const description = raw.description ?? raw.desc ?? "Sans titre";
    const price = Number(raw.price ?? raw.prix ?? 0);
    const quantity = Number(raw.quantity ?? raw.quant ?? 0);
    const category = raw.cat ?? raw.categorie ?? raw.category ?? raw?.categorie?.categorie ?? "-";

    return {
        id,
        description,
        price,
        quantity,
        category,
        self: href || `/ecommerce/${id}`,
    };
}

function renderArticles() {
    const searchTerm = state.filters.search;
    const filtered = state.articles.filter((article) => {
        const matchesSearch = article.description.toLowerCase().includes(searchTerm);
        return matchesSearch;
    });

    els.articles.innerHTML = "";

    if (!filtered.length) {
        els.emptyState.hidden = false;
        els.resultsInfo.textContent = "0 article affiche";
        updatePills(filtered);
        return;
    }

    els.emptyState.hidden = true;
    filtered.forEach((article) => {
        const card = document.createElement("article");
        card.className = "article-card";
        card.innerHTML = `
            <div class="meta-row">
                <h3>${article.description}</h3>
                <span class="badge">${article.category}</span>
            </div>
            <div class="metrics">
                ${state.showStock ? `<span class="metric">${article.quantity} en stock</span>` : ""}
                ${state.showValue ? `<span class="metric">${formatCurrency(article.price * article.quantity)}</span>` : ""}
                <span class="metric">${formatCurrency(article.price)} / unite</span>
            </div>
            <div class="meta-row">
                <div class="links">
                    <a class="link" href="${article.self}" target="_blank" rel="noopener">HAL</a>
                </div>
                <button class="danger" data-delete="${article.id}">Supprimer</button>
            </div>
        `;
        els.articles.appendChild(card);
    });

    els.resultsInfo.textContent = `${filtered.length} article(s) affiche(s)`;
    updatePills(filtered);
}

async function handleCreate(event) {
    event.preventDefault();
    els.formError.hidden = true;

    const form = event.target;
    const formData = new FormData(form);

    const description = formData.get("description")?.trim();
    const price = Number(formData.get("price"));
    const quantity = Number(formData.get("quantity"));
    const categoryId = formData.get("categoryId");

    if (!description || !categoryId) {
        els.formError.hidden = false;
        els.formError.textContent = "Veuillez renseigner la description et la categorie.";
        return;
    }

    const payload = {
        description,
        price,
        quantity,
        categorie: `/categories/${categoryId}`,
    };

    const submitBtn = form.querySelector("button[type='submit']");
    submitBtn.disabled = true;

    try {
        const response = await fetch("/ecommerce", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
        });

        if (!response.ok) {
            throw new Error("Impossible de creer l'article");
        }

        form.reset();
        els.categoryInput.selectedIndex = 0;
        await refreshArticles();
        showToast("Article ajoute");
    } catch (error) {
        els.formError.hidden = false;
        els.formError.textContent = error.message;
        showToast(error.message, true);
    } finally {
        submitBtn.disabled = false;
    }
}

async function deleteArticle(article) {
    try {
        const response = await fetch(article.self, { method: "DELETE" });
        if (!response.ok) {
            throw new Error("La suppression a echoue");
        }
        state.articles = state.articles.filter((a) => a.id !== article.id);
        renderArticles();
        showToast("Article supprime");
    } catch (error) {
        showToast(error.message, true);
    }
}

function updatePills(list) {
    const articleCount = list.length;
    const stockCount = list.reduce((sum, a) => sum + (Number.isFinite(a.quantity) ? a.quantity : 0), 0);
    const totalValue = list.reduce(
        (sum, a) => sum + (Number.isFinite(a.quantity) && Number.isFinite(a.price) ? a.quantity * a.price : 0),
        0
    );

    els.pillArticles.textContent = `${articleCount} articles`;
    els.pillStock.textContent = `${stockCount} unites en stock`;
    els.pillValue.textContent = `${formatCurrency(totalValue)}`;
}

function setApiStatus(label, ok) {
    els.apiStatus.textContent = label;
    els.apiStatus.style.color = ok ? "#4ade80" : "#fecdd3";
}

function showToast(message, isError = false) {
    els.toast.textContent = message;
    els.toast.style.background = isError ? "#b91c1c" : "var(--ink)";
    els.toast.hidden = false;
    requestAnimationFrame(() => {
        els.toast.classList.add("visible");
    });
    setTimeout(() => {
        els.toast.classList.remove("visible");
        els.toast.hidden = true;
    }, 2400);
}

function formatCurrency(value) {
    if (Number.isNaN(value)) return "-";
    return Intl.NumberFormat("fr-FR", {
        style: "currency",
        currency: "EUR",
        minimumFractionDigits: 2,
    }).format(value);
}
