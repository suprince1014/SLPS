const whatsappCta = document.querySelector(".whatsapp-cta");
const siteFooter = document.querySelector(".site-footer");
const fontThemeStorageKey = "slps-font-theme";
const fontThemes = ["default", "editorial", "classic", "modern"];

function applyFontTheme(theme) {
  if (theme === "default") {
    document.body.removeAttribute("data-font-theme");
    return;
  }
  document.body.dataset.fontTheme = theme;
}

function getStoredFontTheme() {
  try {
    const storedTheme = window.localStorage.getItem(fontThemeStorageKey);
    return fontThemes.includes(storedTheme) ? storedTheme : "default";
  } catch (error) {
    console.error("Could not read the saved font theme:", error);
    return "default";
  }
}

function updateWhatsAppVisibility() {
  if (!whatsappCta || !siteFooter) return;

  const footerBounds = siteFooter.getBoundingClientRect();
  const footerIsVisible = footerBounds.top < window.innerHeight && footerBounds.bottom > 0;
  whatsappCta.classList.toggle("is-hidden", footerIsVisible);
}

window.addEventListener("scroll", updateWhatsAppVisibility, { passive: true });
window.addEventListener("resize", updateWhatsAppVisibility);
updateWhatsAppVisibility();

let activeFontTheme = fontThemes.indexOf(getStoredFontTheme());
applyFontTheme(fontThemes[activeFontTheme]);

window.addEventListener("storage", (event) => {
  if (event.key !== fontThemeStorageKey) return;
  activeFontTheme = fontThemes.indexOf(fontThemes.includes(event.newValue) ? event.newValue : "default");
  applyFontTheme(fontThemes[activeFontTheme]);
});

// Keep the landing page's rotating type choice available to linked SLPS pages.
if (document.querySelector(".hero")) {
  window._fontThemeTimer = window.setInterval(() => {
    activeFontTheme = (activeFontTheme + 1) % fontThemes.length;
    const nextTheme = fontThemes[activeFontTheme];
    applyFontTheme(nextTheme);
    try {
      window.localStorage.setItem(fontThemeStorageKey, nextTheme);
    } catch (error) {
      console.error("Could not save the active font theme:", error);
    }
  }, 30000);
}
