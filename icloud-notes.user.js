// ==UserScript==
// @name         iCloud 备忘录平板字号
// @namespace    local.icloud-notes
// @version      0.14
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
  const portraitZoom = 2.3;
  // Notes switches to a single pane below 668 CSS pixels.
  const landscapeLayoutWidth = 710;
  const landscapeZoomSteps = [1.15, 1.35, 1.55, 1.75, 1.95, 2.15, portraitZoom];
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

  const landscapeZoomFallback = landscapeZoomSteps.map((zoom) => `
    @media (orientation: landscape) and (min-width: ${Math.ceil(landscapeLayoutWidth * zoom)}px) {
      ${frameSelector} { --notes-frame-zoom: ${zoom}; }
    }
  `).join('');

  const outerStyleId = 'icloud-notes-outer-layout';
  const outerStyle = `
    .cloudos-toolbar, .cloudos-toolbar-view { display: none !important; }
    .application-content:has(${frameSelector}) {
      position: fixed !important;
      inset: 0 !important;
      width: 100% !important;
      height: 100% !important;
    }
    ${frameSelector} {
      --notes-frame-zoom: ${portraitZoom};
      position: fixed !important;
      inset: 0 auto auto 0 !important;
      margin: 0 !important;
      border: 0 !important;
      width: calc(100vw / var(--notes-frame-zoom)) !important;
      height: calc(100vh / var(--notes-frame-zoom)) !important;
      transform-origin: top left !important;
      transform: scale(var(--notes-frame-zoom)) !important;
    }
    @media (orientation: landscape) {
      ${frameSelector} { --notes-frame-zoom: 1; }
    }
    ${landscapeZoomFallback}
    @supports (opacity: calc(1px / 1px)) {
      @media (orientation: landscape) {
        ${frameSelector} {
          --notes-frame-zoom: clamp(1, calc(100vw / ${landscapeLayoutWidth}px), ${portraitZoom});
        }
      }
    }
  `;

  if (window === window.top && /^\/notes(?:\/|$)/.test(location.pathname)) {
    const style = GM_addStyle(outerStyle);
    if (style) style.id = outerStyleId;
    showBadge(document);
    return;
  }

  let outerLayoutApplied = false;
  try {
    // 同源时，即使脚本只从 Notes iframe 启动，也能补上外层样式。
    const frame = window.frameElement;
    if (frame?.matches(frameSelector)) {
      const outerDoc = frame.ownerDocument;
      if (!outerDoc.getElementById(outerStyleId)) {
        const style = outerDoc.createElement('style');
        style.id = outerStyleId;
        style.textContent = outerStyle;
        outerDoc.head.append(style);
      }
      outerLayoutApplied = Boolean(outerDoc.defaultView.getComputedStyle(frame)
        .getPropertyValue('--notes-frame-zoom').trim());
      if (outerLayoutApplied) {
        showBadge(outerDoc);
        const updateZoom = () => {
          const transform = outerDoc.defaultView.getComputedStyle(frame).transform;
          const zoom = new DOMMatrixReadOnly(transform).a;
          const rootStyle = document.documentElement.style;
          if (rootStyle.getPropertyValue('--notes-zoom') !== String(zoom)) {
            rootStyle.setProperty('--notes-zoom', zoom);
          }
        };
        updateZoom();
        window.addEventListener('resize', updateZoom);
      }
    }
  } catch (error) {
    if (error.name !== 'SecurityError') throw error;
  }

  if (!outerLayoutApplied) showBadge(document, ' · frame');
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
    const portraitEditor = window.matchMedia('(orientation: portrait)').matches
      && document.querySelector('.notes-one-panel-view .notes-pad-view')?.getClientRects().length;
    const nativeBack = portraitEditor && [...document.querySelectorAll(
      '.notes-one-panel-view .nav-bar-button.back',
    )].find((button) => button.getClientRects().length && button.getAttribute('aria-disabled') !== 'true');
    (nativeBack || document.querySelector(selectedFolder))?.click();
  });
  document.body.append(backButton);

  const buttonSelector = '.nav-bar-group.center .nav-bar-button:is(.format, .checklist, .table)';
  GM_addStyle(`
    .cloudos-toolbar, .cloudos-toolbar-view { display: none !important; }
    body { min-width: 0 !important; min-height: 0 !important; }
    :root { --notes-zoom: 1; }
    @media (orientation: landscape) {
      .notes-two-columns-split-view > .split-wrapper:first-child {
        width: calc(300px / var(--notes-zoom)) !important;
        inline-size: calc(300px / var(--notes-zoom)) !important;
        flex: 0 0 calc(300px / var(--notes-zoom)) !important;
      }
    }

    .main-view > :is(.notes-one-panel-view, .notes-one-panel-with-slideout-view, .notes-two-panels-view),
    .notes-one-panel-with-slideout-view .notes-slideout {
      top: 0 !important;
      inset-block-start: 0 !important;
    }
    .main-view > .notes-three-panels-view.split-view,
    .notes-one-panel-with-slideout-view .notes-slideout {
      height: 100% !important;
      block-size: 100% !important;
    }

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

    @media (orientation: portrait) {
      #icloud-notes-back-to-list {
        inset: auto calc(12px / var(--notes-zoom)) calc(38px / var(--notes-zoom)) auto;
        background: var(--theme-color-backgroundPrimary, #fff);
        border-radius: 8px;
        min-height: calc(44px / var(--notes-zoom));
        font-size: calc(16px / var(--notes-zoom));
      }

      body:has(.notes-one-panel-view .notes-pad-view):has(.notes-one-panel-view .nav-bar-button.back)
        #icloud-notes-back-to-list { display: block; }
    }

    .folder-title-select-button, .folder-list-item-row > .disclosure-button {
      touch-action: manipulation;
    }

    ${buttonSelector} {
      min-width: calc(${20 * toolbarIconScale}px / var(--notes-zoom) + 8px) !important;
      min-height: calc(${16 * toolbarIconScale}px / var(--notes-zoom) + 4px) !important;
    }

    ${buttonSelector} > svg.icon-svg {
      transform: scale(calc(${toolbarIconScale} / var(--notes-zoom)));
      transform-origin: center;
    }

    .folder-list-item-container .folder-list-item-row {
      min-height: calc(${folderRowHeight}px / var(--notes-zoom));
    }

    .folder-list-item-container .folder-list-item-row .folder-title-select-button {
      display: flex;
      align-items: center;
      align-self: stretch;
      touch-action: manipulation;
    }

    .folder-list-item-container .folder-list-item-row :is(.disclosure-button, .chevron-placeholder) {
      box-sizing: border-box;
      width: calc(36px / var(--notes-zoom));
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
      font-size: calc(${folderFontSize}px / var(--notes-zoom)) !important;
    }

    .note-list-item-container .note-list-item-content .note-list-item-title {
      font-size: calc(${noteListFontSize}px / var(--notes-zoom)) !important;
      line-height: 1.25 !important;
    }
  `);
})();
