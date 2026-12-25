// Lets people install the page like an app and open it without internet.
// Shown only where that can work: on a secure address, and not inside a preview.
const box = document.getElementById('install');
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
let ready = false;
try { ready = isSecureContext && !self.claude && !!navigator.serviceWorker; } catch { /* a sandbox refuses even the question */ }

if (ready) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  if (!installed) box.hidden = false;
}
// Chrome, Edge and Android offer a real install button. Safari only has the menu, which the text explains.
addEventListener('beforeinstallprompt', (offer) => {
  if (!ready) return;
  const button = Object.assign(document.createElement('button'), { textContent: 'Install it now' });
  button.addEventListener('click', () => { offer.prompt(); button.remove(); });
  document.getElementById('install-button').replaceChildren(button);
});
addEventListener('appinstalled', () => { box.hidden = true; });
