// Prevent flash of wrong theme, accessibility preferences, or language before React mounts
(function () {
  try {
    var root = document.documentElement;
    var storedTheme = localStorage.getItem('lorekeeper:theme');
    var theme = storedTheme === 'light' || storedTheme === 'dark' ? storedTheme : 'light';
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    var storedContrast = localStorage.getItem('lorekeeper:contrast');
    if (storedContrast === 'high') {
      root.setAttribute('data-contrast', 'high');
    } else {
      root.removeAttribute('data-contrast');
    }
    var storedFontSize = localStorage.getItem('lorekeeper:font-size');
    if (
      storedFontSize === 'sm' ||
      storedFontSize === 'md' ||
      storedFontSize === 'lg' ||
      storedFontSize === 'xl'
    ) {
      root.setAttribute('data-font-size', storedFontSize);
    } else {
      root.setAttribute('data-font-size', 'md');
    }
    var storedLang = localStorage.getItem('lorekeeper:language');
    root.lang = storedLang === 'pt-BR' ? 'pt-BR' : 'en';
  } catch (e) {}
})();
