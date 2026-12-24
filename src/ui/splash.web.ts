/** Fades out and removes the loading screen written into public/index.html. */
export function hideSplash() {
  const el = document.getElementById('splash');
  if (!el) return;
  el.classList.add('done');
  setTimeout(() => el.remove(), 250);
}
