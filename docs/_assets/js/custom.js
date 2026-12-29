/* globals bootstrap:false, Prism:false */

(function () {
  'use strict';

  //  Helper functions
  function escapeHtml(html) {
    return html.replace(/×/g, '&times;')
               .replace(/«/g, '&laquo;')
               .replace(/»/g, '&raquo;')
               .replace(/←/g, '&larr;')
               .replace(/→/g, '&rarr;');
  }

  function cleanSource(html) {
    // Escape HTML, split the lines to an Array, remove empty elements
    // and finally remove the last element
    let lines = escapeHtml(html).split('\n').filter(Boolean).slice(0, -1);
    const indentSize = lines[0].length - lines[0].trim().length;
    const re = new RegExp(' {' + indentSize + '}');

    lines = lines.map(line => {
      return re.test(line) ? line.slice(Math.max(0, indentSize)) : line;
    });

    return lines.join('\n');
  }

  // Add/remove `.navbar-transparent` on scroll; should probably be throttled later
  function addNavbarTransparentClass() {
    const navBarElement = document.querySelector('#home > .navbar');

    if (!navBarElement) {
      return;
    }

    window.addEventListener('scroll', () => {
      const scroll = document.documentElement.scrollTop;

      if (scroll > 50) {
        navBarElement.classList.remove('navbar-transparent');
      } else {
        navBarElement.classList.add('navbar-transparent');
      }
    });
  }

  // Bootstrap 6 renamed Modal to Dialog. Pages on either version share this file.
  const SourceModal = bootstrap.Dialog || bootstrap.Modal;

  // Add source modals
  function addSourceModals() {
    const sourceModalElement = document.getElementById('source-modal');

    if (!sourceModalElement) {
      return;
    }

    const button = sourceModalElement.querySelector('.btn-copy');
    const pre = sourceModalElement.querySelector('pre');
    const hint = document.createElement('span');
    hint.setAttribute('role', 'status');
    button.before(hint);
    let attempt = 0;

    button.addEventListener('click', async () => {
      const current = ++attempt;
      const stillOpen = () => current === attempt && sourceModalElement.matches('dialog[open]:not(.hiding), .modal.show');
      try {
        await navigator.clipboard.writeText(pre.innerText);
      } catch {
        if (stillOpen()) {
          window.getSelection()?.selectAllChildren(pre);
          hint.textContent = 'Copy unavailable. Copy the selected code manually.';
        }
        return;
      }

      if (stillOpen()) {
        SourceModal.getOrCreateInstance(sourceModalElement).hide();
      }
    });

    document.body.addEventListener('click', event => {
      if (!event.target.matches('.source-button')) {
        return;
      }

      const sourceModal = SourceModal.getOrCreateInstance(sourceModalElement);
      // Use the markup as written when the page kept it (see preview.html). The
      // snapshot has no source button; cleanSource drops its trailing
      // whitespace line instead.
      const component = event.target.closest('.bs-component');
      const sources = window.bsComponentSources;
      let html = (sources && sources.get(component)) || component.innerHTML;

      html = Prism.highlight(cleanSource(html), Prism.languages.html, 'html');

      // Ignore pending copies from a previous example.
      attempt++;
      hint.textContent = '';
      sourceModalElement.querySelector('code').innerHTML = html;
      sourceModal.show();
    }, false);
  }

  // Toggle light and dark themes
  function toggleThemeMenu() {
    let themeMenu = document.querySelector('#theme-menu');

    if (!themeMenu) return;

    document.querySelectorAll('[data-bs-theme-value]').forEach(value => {
      value.addEventListener('click', () => {
        const theme = value.getAttribute('data-bs-theme-value');
        document.documentElement.setAttribute('data-bs-theme', theme);
      });
    });
  }

  addNavbarTransparentClass();

  addSourceModals();

  toggleThemeMenu();

  // Prevent empty `a` elements or `submit` buttons from navigating away
  const targets = document.querySelectorAll('[href="#"], [type="submit"]');

  for (const element of targets) {
    element.addEventListener('click', event => {
      event.preventDefault();
    });
  }

  // Add the "View Source" buttons in each component
  const bsComponents = document.querySelectorAll('.bs-component');

  for (const element of bsComponents) {
    const button = '<button class="source-button btn btn-primary btn-solid theme-primary btn-xs" type="button" tabindex="0"><i class="bi bi-code"></i></button>';
    element.insertAdjacentHTML('beforeend', button);
  }

  // Bootstrap 6 initializes popovers and tooltips from their data attributes
  if (!bootstrap.Dialog) {
    // Initialize popovers
    const popoverElements = document.querySelectorAll('[data-bs-toggle="popover"]');

    for (const popover of popoverElements) {
      new bootstrap.Popover(popover); // eslint-disable-line no-new
    }

    // Initialize tooltips
    const tooltipElements = document.querySelectorAll('[data-bs-toggle="tooltip"]');

    for (const tooltip of tooltipElements) {
      new bootstrap.Tooltip(tooltip); // eslint-disable-line no-new
    }
  }
})();
