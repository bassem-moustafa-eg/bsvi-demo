/* Boot watchdog.
 * A chunk that fails to arrive must never leave a silent spinner: the page
 * states what happened and offers a retry that bypasses the cached copy.
 * Loaded from index.html before the app module, allowed by the CSP ('self'). */
(function () {
  /* Clickjacking guard.
   *
   * `frame-ancestors` is a header-only directive: inside a <meta> tag browsers
   * ignore it, and this deployment is static so no header can be sent. The
   * meta tag that used to claim it has been removed, because a directive that
   * is ignored is worse than none — it reads as protection that is not there.
   * A framed copy is broken out of, and hidden if the browser refuses. */
  try {
    if (window.top !== window.self) {
      try { window.top.location = window.location.href } catch (e) { /* the browser refused */ }
      var hideFramed = function () {
        try { document.documentElement.style.display = 'none' } catch (e) {}
      }
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hideFramed)
      else hideFramed()
    }
  } catch (e) { /* no window.top: nothing to guard */ }

  var shown = false
  function lang() { try { return localStorage.getItem('pvm.lang') || 'ar' } catch (e) { return 'ar' } }
  function retry() {
    try { sessionStorage.removeItem('pvm.boot-reloaded') } catch (e) {}
    location.replace(location.pathname + '?r=' + Date.now() + location.hash)
  }
  function show() {
    if (shown) return
    shown = true
    var root = document.getElementById('root')
    if (root) root.style.display = 'none'
    if (document.getElementById('boot-failed')) return
    var ar = lang() !== 'en'
    var wrap = document.createElement('div')
    wrap.id = 'boot-failed'
    wrap.setAttribute('dir', ar ? 'rtl' : 'ltr')
    wrap.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;padding:24px;background:#f5f7fa;font-family:system-ui,Segoe UI,Arial,sans-serif;color:#15181d;text-align:center'
    wrap.innerHTML =
      '<div style="max-width:420px">' +
      '<div style="font-size:15px;font-weight:600;margin-bottom:8px">' +
      (ar ? 'التطبيق ما اكتملش تحميله' : 'The app did not finish loading') +
      '</div>' +
      '<p style="font-size:13.5px;line-height:1.7;color:#475569;margin:0 0 16px">' +
      (ar
        ? 'ملف من ملفات التطبيق ما وصلش. ده بيحصل غالبًا لما نسخة جديدة تتنشر والصفحة مفتوحة. جرّب تاني، وبياناتك زي ما هي.'
        : 'One of the app files did not arrive, usually because a new version was published while this page was open. Try again, your data is unchanged.') +
      '</p>' +
      '<button id="boot-retry" style="background:#10243a;color:#fff;border:0;border-radius:8px;padding:11px 20px;font-size:14px;cursor:pointer">' +
      (ar ? 'إعادة المحاولة' : 'Try again') +
      '</button>' +
      '</div>'
    document.body.appendChild(wrap)
    document.getElementById('boot-retry').addEventListener('click', retry)
  }
  window.addEventListener('error', function (e) {
    var t = e && e.target
    if (t && (t.tagName === 'SCRIPT' || t.tagName === 'LINK')) show()
  }, true)
  window.addEventListener('vite:preloadError', function () {
    try {
      if (!sessionStorage.getItem('pvm.boot-reloaded')) {
        sessionStorage.setItem('pvm.boot-reloaded', '1')
        retry()
        return
      }
    } catch (e) {}
    show()
  })
  window.addEventListener('unhandledrejection', function (e) {
    var m = String((e && e.reason && (e.reason.message || e.reason)) || '')
    if (/dynamically imported module|module script failed|Loading chunk/i.test(m)) show()
  })
  setTimeout(function () { if (!window.__pvmMounted) show() }, 12000)
})()
