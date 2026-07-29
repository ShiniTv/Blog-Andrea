/** Script inline para evitar flash de tema (sin React). */
export const THEME_BOOT_SCRIPT = `(function(){try{var k='andrea-theme';var s=localStorage.getItem(k);var m=s==='dark'||s==='light'?s:(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.dataset.theme=m;document.documentElement.style.colorScheme=m;}catch(e){}})();`;
