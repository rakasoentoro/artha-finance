try {
  var saved = localStorage.getItem('artha-color-scheme');
  if (saved === 'light' || saved === 'dark') {
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute('content', saved);
  }
} catch {
  // Ignore storage restrictions in private browsing modes
}
