// ==========================================================
// 1. UNGROUPED HERO TEXT ROTATOR (AUTONOMOUS)
// ==========================================================
const heroTexts = [
  {
    title: "A community that<br /><em>grows together.</em>",
    description: "Celebrating our roots, supporting one another, and building a brighter future for every generation."
  },
  {
    title: "Traditions that<br /><em>bring us closer.</em>",
    description: "Keeping our culture alive through shared celebrations, stories and the bonds we build together."
  },
  {
    title: "A helping hand.<br /><em>A stronger future.</em>",
    description: "Standing alongside our community and creating opportunities for people to learn, grow and thrive."
  },
  {
    title: "A place to meet,<br /><em>share and celebrate.</em>",
    description: "Our community spaces welcome gatherings, celebrations and the moments that bring people closer."
  },
  {
    title: "Proud of our roots.<br /><em>Open to the future.</em>",
    description: "Our shared identity connects generations and inspires us to build a stronger community together."
  },
  {
    title: "Faith, culture<br /><em>and community.</em>",
    description: "Honouring the traditions and values that connect our community, wherever life takes us."
  },
  {
    title: "Together, we make<br /><em>room to thrive.</em>",
    description: "When we share our time and support, we create more opportunities for every generation."
  },
  {
    title: "One community.<br /><em>Many generations.</em>",
    description: "A welcoming Samaj where our heritage is celebrated and every generation has a place."
  }
];

const heroCopy = document.querySelector(".hero-copy");
const heroTitle = document.querySelector("#hero-title");
const heroDescription = document.querySelector("#hero-description");
let currentTextIndex = 0;

function updateHeroText(index) {
  if (!heroTitle || !heroDescription) return;
  currentTextIndex = (index + heroTexts.length) % heroTexts.length;

  if (heroCopy) {
    heroCopy.classList.remove("is-changing");
    void heroCopy.offsetWidth;
    heroCopy.classList.add("is-changing");
  }

  heroTitle.innerHTML = heroTexts[currentTextIndex].title;
  heroDescription.textContent = heroTexts[currentTextIndex].description;
}

// Initialise text and run purely automatically (every 7.5 seconds)
updateHeroText(0);
window.setInterval(() => {
  updateHeroText(currentTextIndex + 1);
}, 7500);

// ==========================================================
// 2. UNGROUPED HERO BACKGROUND IMAGE ROTATOR (AUTONOMOUS)
// ==========================================================
const heroBackgroundLayers = Array.from(document.querySelectorAll(".hero-background-layer"));
const heroImages = Array.from({ length: 8 }, (_, i) => `assets/hero-${String(i + 1).padStart(2, "0")}.webp`);

let currentImageIndex = 0;
let currentBackgroundLayer = 0;
let currentBackgroundIndex = -1;
let pendingImageIndex = null;
let isBackgroundTransitioning = false;

// Preload hero background images
heroImages.forEach((src) => {
  const img = new Image();
  img.src = src;
});

function changeBackgroundImage(nextIndex) {
  if (heroBackgroundLayers.length === 0) return;
  currentImageIndex = (nextIndex + heroImages.length) % heroImages.length;
  const bgUrl = `url("${heroImages[currentImageIndex]}")`;

  if (currentBackgroundIndex === -1) {
    const layer = heroBackgroundLayers[currentBackgroundLayer];
    if (layer) {
      layer.style.backgroundImage = bgUrl;
      layer.dataset.imageIndex = String(currentImageIndex);
      layer.classList.add("is-visible");
    }
    currentBackgroundIndex = currentImageIndex;
    return;
  }

  if (isBackgroundTransitioning) {
    pendingImageIndex = currentImageIndex;
    return;
  }

  if (currentImageIndex !== currentBackgroundIndex) {
    const incomingLayerIndex = 1 - currentBackgroundLayer;
    const incomingLayer = heroBackgroundLayers[incomingLayerIndex];
    if (incomingLayer) {
      incomingLayer.style.backgroundImage = bgUrl;
      incomingLayer.dataset.imageIndex = String(currentImageIndex);
      isBackgroundTransitioning = true;
      window.requestAnimationFrame(() => incomingLayer.classList.add("is-visible"));
    }
  }
}

heroBackgroundLayers.forEach((layer, layerIndex) => {
  layer.addEventListener("transitionend", (event) => {
    if (!isBackgroundTransitioning || event.propertyName !== "opacity" || !layer.classList.contains("is-visible")) return;
    heroBackgroundLayers[currentBackgroundLayer].classList.remove("is-visible");
    currentBackgroundLayer = layerIndex;
    currentBackgroundIndex = Number(layer.dataset.imageIndex || currentImageIndex);
    isBackgroundTransitioning = false;

    if (pendingImageIndex !== null) {
      const next = pendingImageIndex;
      pendingImageIndex = null;
      if (next !== currentBackgroundIndex) changeBackgroundImage(next);
    }
  });
});

// Initialise background image and run purely automatically (every 6 seconds)
changeBackgroundImage(0);
window.setInterval(() => {
  changeBackgroundImage(currentImageIndex + 1);
}, 6000);

const menuToggle = document.querySelector(".menu-toggle");
const primaryNav = document.querySelector("#primary-nav");

function closeMenu() {
  menuToggle.setAttribute("aria-expanded", "false");
  primaryNav.classList.remove("is-open");
}

menuToggle.addEventListener("click", () => {
  const isExpanded = menuToggle.getAttribute("aria-expanded") === "true";
  menuToggle.setAttribute("aria-expanded", String(!isExpanded));
  primaryNav.classList.toggle("is-open", !isExpanded);
});
primaryNav.querySelectorAll("a").forEach((link) => link.addEventListener("click", closeMenu));

document.addEventListener("click", (event) => {
  if (primaryNav.classList.contains("is-open") && !primaryNav.contains(event.target) && !menuToggle.contains(event.target)) {
    closeMenu();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && primaryNav.classList.contains("is-open")) {
    closeMenu();
  }
});

const authDialog = document.querySelector(".auth-dialog");

document.querySelectorAll("[data-open-auth]").forEach((button) => {
  button.addEventListener("click", () => {
    closeMenu();
    if (!authDialog.open) authDialog.showModal();
    document.body.classList.add("dialog-open");
  });
});

if (window.location.search.includes("auth=true")) {
  if (authDialog && !authDialog.open) {
    authDialog.showModal();
    document.body.classList.add("dialog-open");
  }
}

document.querySelector(".dialog-close").addEventListener("click", () => authDialog.close());
authDialog.addEventListener("click", (event) => {
  if (event.target === authDialog) authDialog.close();
});
authDialog.addEventListener("close", () => document.body.classList.remove("dialog-open"));
document.querySelector("#current-year").textContent = String(new Date().getFullYear());
