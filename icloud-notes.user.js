// ==UserScript==
// @name         iCloud 备忘录平板字号
// @namespace    local.icloud-notes
// @version      0.7
// @description  放大备忘录、调整列表字号并显示脚本版本
// @match        https://www.icloud.com/notes
// @match        https://www.icloud.com/notes/*
// @match        https://www.icloud.com/applications/notes3/*
// @grant        GM_addStyle
// @grant        GM_info
// @run-at       document-end
// ==/UserScript==

(() => {
  const appZoom = 1.2;
  const folderFontSize = 18;
  const noteListFontSize = 20;
  const toolbarIconScale = 1.4;
  const frameSelector = 'iframe[src*="/applications/notes3/"]';
  const frameZoomAttribute = 'data-icloud-notes-custom-zoom';
  const badgeStyle = 'position:fixed;right:12px;bottom:12px;z-index:2147483647;'
    + 'padding:4px 8px;border-radius:999px;background:#087443;color:#fff;'
    + 'font:12px/1.25 system-ui,sans-serif;pointer-events:none;';

  function showBadge(doc, suffix = '') {
    const id = 'icloud-notes-custom-version';
    if (doc.getElementById(id)) return;
    const badge = doc.createElement('div');
    badge.id = id;
    badge.style.cssText = badgeStyle;
    badge.textContent = `Notes+ v${GM_info.script.version}${suffix}`;
    doc.body.append(badge);
  }

  function applyOuterLayout(doc, frame) {
    if (!frame) return false;

    for (const toolbar of doc.querySelectorAll('.cloudos-toolbar, .cloudos-toolbar-view')) {
      toolbar.style.setProperty('display', 'none', 'important');
    }

    if (frame.hasAttribute(frameZoomAttribute)) {
      showBadge(doc);
      return true;
    }

    const content = frame.closest('.application-content');
    if (content) {
      content.style.setProperty('position', 'fixed', 'important');
      content.style.setProperty('inset', '0', 'important');
      content.style.setProperty('width', '100%', 'important');
      content.style.setProperty('height', '100%', 'important');
    }

    frame.style.setProperty('width', `${100 / appZoom}%`, 'important');
    frame.style.setProperty('height', `${100 / appZoom}%`, 'important');
    frame.style.setProperty('transform-origin', 'top left', 'important');
    frame.style.setProperty('transform', `scale(${appZoom})`, 'important');
    frame.setAttribute(frameZoomAttribute, '');
    showBadge(doc);
    return true;
  }

  if (window === window.top && /^\/notes(?:\/|$)/.test(location.pathname)) {
    GM_addStyle(`
      .cloudos-toolbar, .cloudos-toolbar-view { display: none !important; }
    `);
    const setLayout = () => applyOuterLayout(document, document.querySelector(frameSelector));
    if (!setLayout()) {
      const frameObserver = new MutationObserver(() => {
        if (setLayout()) frameObserver.disconnect();
      });
      frameObserver.observe(document.body, { childList: true, subtree: true });
    }
    return;
  }

  let zoomApplied = false;
  try {
    // 同源时，即使浏览器只在 Notes iframe 里运行脚本，也可以设置外层页面。
    const frame = window.frameElement;
    zoomApplied = Boolean(frame?.matches(frameSelector))
      && (frame.hasAttribute(frameZoomAttribute) || applyOuterLayout(frame.ownerDocument, frame));
  } catch (error) {
    if (error.name !== 'SecurityError') throw error;
  }

  if (!zoomApplied) showBadge(document, ' · frame');
  const zoom = zoomApplied ? appZoom : 1;
  const folderRow = '.folder-panel-view .folder-list-item-container';
  const selectedFolder = `${folderRow}[aria-selected="true"] > .folder-list-item-row > .folder-title-select-button`;

  document.addEventListener('click', (event) => {
    if (!event.isTrusted) return;
    const title = event.target.closest?.('.folder-title-select-button');
    const folder = title?.closest(folderRow);
    if (folder?.getAttribute('aria-expanded') === 'false') {
      folder.querySelector(':scope > .folder-list-item-row > .disclosure-button')?.click();
    }
  }, true);

  const backButton = document.createElement('button');
  backButton.type = 'button';
  backButton.id = 'icloud-notes-back-to-list';
  backButton.textContent = '‹ 返回笔记列表';
  backButton.addEventListener('click', () => {
    document.querySelector(selectedFolder)?.click();
  });
  document.body.append(backButton);

  const buttonSelector = '.nav-bar-group.center .nav-bar-button:is(.format, .checklist, .table)';
  GM_addStyle(`
    .cloudos-toolbar, .cloudos-toolbar-view { display: none !important; }

    #icloud-notes-back-to-list {
      display: none;
      position: fixed;
      bottom: 12px;
      left: 12px;
      z-index: 100;
      min-height: 40px;
      padding: 0 12px;
      border: 1px solid var(--theme-color-separator, #767676);
      border-radius: 8px;
      background: var(--theme-color-backgroundPrimary, #fff);
      color: var(--theme-color-labelPrimary, #222);
      font: 14px system-ui, sans-serif;
      touch-action: manipulation;
    }

    body:has(:is(.notes-one-panel-view, .notes-two-panels-view) ${selectedFolder}):not(:has(.notes-three-panels-view))
      #icloud-notes-back-to-list { display: block; }

    .folder-title-select-button, .folder-list-item-row > .disclosure-button {
      touch-action: manipulation;
    }

    ${buttonSelector} {
      min-width: ${20 * toolbarIconScale / zoom + 8}px !important;
      min-height: ${16 * toolbarIconScale / zoom + 4}px !important;
    }

    ${buttonSelector} > svg.icon-svg {
      transform: scale(${toolbarIconScale / zoom});
      transform-origin: center;
    }

    .folder-list-item-row .folder-title {
      font-size: ${folderFontSize / zoom}px !important;
    }

    .note-list-item-container .note-list-item-content .note-list-item-title {
      font-size: ${noteListFontSize / zoom}px !important;
      line-height: 1.25 !important;
    }
  `);
})();
