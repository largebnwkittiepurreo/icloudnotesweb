// ==UserScript==
// @name         iCloud 备忘录平板字号
// @namespace    local.icloud-notes
// @version      0.12
// @description  隐藏 iCloud 横幅、调整列表字号并显示脚本版本
// @match        https://www.icloud.com/notes
// @match        https://www.icloud.com/notes/*
// @match        https://www.icloud.com/applications/notes3/*
// @grant        GM_addStyle
// @grant        GM_info
// @grant        unsafeWindow
// @run-at       document-end
// ==/UserScript==

(() => {
  const appZoom = 2.3;
  const folderFontSize = 24;
  const folderRowHeight = 56;
  const noteListFontSize = 24;
  const toolbarIconScale = 1.4;
  const frameSelector = 'iframe[src*="/applications/notes3/"]';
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

    const content = frame.closest('.application-content');
    if (content) {
      content.style.setProperty('position', 'fixed', 'important');
      content.style.setProperty('inset', '0', 'important');
      content.style.setProperty('width', '100%', 'important');
      content.style.setProperty('height', '100%', 'important');
    }

    frame.style.setProperty('position', 'fixed', 'important');
    frame.style.setProperty('inset', '0 auto auto 0', 'important');
    frame.style.setProperty('margin', '0', 'important');
    frame.style.setProperty('border', '0', 'important');
    frame.style.setProperty('width', `${100 / appZoom}vw`, 'important');
    frame.style.setProperty('height', `${100 / appZoom}vh`, 'important');
    frame.style.setProperty('transform-origin', 'top left', 'important');
    frame.style.setProperty('transform', `scale(${appZoom})`, 'important');
    showBadge(doc);
    return true;
  }

  if (window === window.top && /^\/notes(?:\/|$)/.test(location.pathname)) {
    GM_addStyle(`
      .cloudos-toolbar, .cloudos-toolbar-view { display: none !important; }
      ${frameSelector} {
        position: fixed !important;
        inset: 0 auto auto 0 !important;
        margin: 0 !important;
        border: 0 !important;
        width: ${100 / appZoom}vw !important;
        height: ${100 / appZoom}vh !important;
        transform-origin: top left !important;
        transform: scale(${appZoom}) !important;
      }
    `);
    applyOuterLayout(document, document.querySelector(frameSelector));
    return;
  }

  let outerLayoutApplied = false;
  try {
    // 同源时，即使浏览器只在 Notes iframe 里运行脚本，也可以设置外层页面。
    const frame = window.frameElement;
    outerLayoutApplied = Boolean(frame?.matches(frameSelector))
      && applyOuterLayout(frame.ownerDocument, frame);
  } catch (error) {
    if (error.name !== 'SecurityError') throw error;
  }

  if (!outerLayoutApplied) showBadge(document, ' · frame');
  const zoom = outerLayoutApplied ? appZoom : 1;
  const folderRow = '.folder-panel-view .folder-list-item-container';
  const selectedFolder = `${folderRow}[aria-selected="true"] > .folder-list-item-row > .folder-title-select-button`;

  let pendingFolderChange;
  const patchedControllers = new WeakSet();

  document.addEventListener('click', (event) => {
    if (!event.isTrusted) return;
    pendingFolderChange = undefined;

    const folder = event.target.closest?.('.folder-title-select-button')?.closest(folderRow);
    if (!folder || folder.getAttribute('aria-selected') === 'true') return;

    const controller = unsafeWindow.NotesApp?.Debug?.notesList?.noteListContentViewController;
    if (typeof controller?.update !== 'function' || typeof controller.selectItemIfNeeded !== 'function') return;

    if (!patchedControllers.has(controller)) {
      const update = controller.update;
      const updateWithoutAutoSelect = function (...args) {
        if (pendingFolderChange?.controller !== this
          || pendingFolderChange.previousFolder === this.selectedFolder
          || this.isNavigating) {
          return update.apply(this, args);
        }

        // 原应用仍然更新列表，只跳过该次更新中的正文自动选中。
        const selectItem = this.selectItemIfNeeded;
        const ownMethod = Object.hasOwn(this, 'selectItemIfNeeded');
        const skipSelection = function () {
          if (this.selectedNote) this.selectedNote = null;
        };
        this.selectItemIfNeeded = typeof exportFunction === 'function'
          ? exportFunction(skipSelection, unsafeWindow)
          : skipSelection;
        try {
          return update.apply(this, args);
        } finally {
          if (ownMethod) this.selectItemIfNeeded = selectItem;
          else delete this.selectItemIfNeeded;
        }
      };

      controller.update = typeof exportFunction === 'function'
        ? exportFunction(updateWithoutAutoSelect, unsafeWindow)
        : updateWithoutAutoSelect;
      patchedControllers.add(controller);
    }

    pendingFolderChange = { controller, previousFolder: controller.selectedFolder };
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
    body { min-width: 0 !important; min-height: 0 !important; }

    #icloud-notes-back-to-list {
      display: none;
      position: fixed;
      bottom: 0;
      inset-inline-start: 132px;
      z-index: 100;
      min-height: 36px;
      padding: 0 8px;
      border: 0;
      background: transparent;
      color: var(--key-color, #a86d00);
      font: 600 15px system-ui, sans-serif;
      white-space: nowrap;
      touch-action: manipulation;
    }

    @supports (left: anchor(right)) {
      .folder-panel-view .bottom-toolbar .folder-add-button {
        anchor-name: --notes-new-folder;
      }
      #icloud-notes-back-to-list {
        position-anchor: --notes-new-folder;
        inset-inline-start: auto;
        left: anchor(right);
        top: anchor(top);
        bottom: auto;
      }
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

    .folder-list-item-container .folder-list-item-row {
      min-height: ${folderRowHeight / zoom}px;
    }

    .folder-list-item-container .folder-list-item-row .folder-title-select-button {
      display: flex;
      align-items: center;
      align-self: stretch;
      touch-action: manipulation;
    }

    .folder-list-item-container .folder-list-item-row :is(.disclosure-button, .chevron-placeholder) {
      box-sizing: border-box;
      width: ${36 / zoom}px;
      margin: 0;
      padding: 0;
    }

    .folder-list-item-container .folder-list-item-row .disclosure-button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      align-self: stretch;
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
