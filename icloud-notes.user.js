// ==UserScript==
// @name         iCloud 备忘录平板字号
// @namespace    local.icloud-notes
// @version      0.5
// @description  调整文件夹名称和笔记列表标题字号
// @match        https://www.icloud.com/notes*
// @match        https://www.icloud.com/applications/notes3/*
// @grant        GM_addStyle
// @run-at       document-end
// ==/UserScript==

const folderFontSize = 18;
const noteListFontSize = 20;
// 格式、清单和表格图标的放大倍数。
const toolbarIconScale = 1.4;
// 横屏时为 Notes 提供更宽的布局视口，并缩窄两列列表。
const landscapeScale = 0.85;
const wideLayout = '(min-width: 760px) and (orientation: landscape)';

if (window === window.top && location.pathname.startsWith('/notes')) {
  const frame = 'iframe[src*="/applications/notes3/"]';
  GM_addStyle(`
    body:has(${frame}) header.cloudos-toolbar { display: none !important; }
    .application-content:has(${frame}) {
      position: fixed !important;
      inset: 0 !important;
      width: 100% !important;
      height: 100% !important;
    }
    @media ${wideLayout} {
      ${frame} {
        width: ${100 / landscapeScale}% !important;
        height: ${100 / landscapeScale}% !important;
        transform-origin: top left !important;
        transform: scale(${landscapeScale}) !important;
      }
    }
  `);
} else {
  GM_addStyle(`
  :root { --notes-list-scale: 1; }
  @media (min-width: ${760 / landscapeScale}px) and (orientation: landscape) {
    :root { --notes-list-scale: ${landscapeScale}; }
  }
  .nav-bar-group.center .nav-bar-button:is(.format, .checklist, .table) {
    min-width: calc(20px * ${toolbarIconScale} / var(--notes-list-scale) + 8px) !important;
    min-height: calc(16px * ${toolbarIconScale} / var(--notes-list-scale) + 4px) !important;
  }
  .nav-bar-group.center .nav-bar-button:is(.format, .checklist, .table) > svg.icon-svg {
    transform: scale(calc(${toolbarIconScale} / var(--notes-list-scale)));
    transform-origin: center;
  }

  .folder-list-item-row .folder-title {
    font-size: calc(${folderFontSize}px / var(--notes-list-scale)) !important;
  }

  .note-list-item-container .note-list-item-content .note-list-item-title {
    font-size: calc(${noteListFontSize}px / var(--notes-list-scale)) !important;
    line-height: 1.25 !important;
  }
`);
}
