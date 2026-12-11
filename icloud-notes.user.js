// ==UserScript==
// @name         iCloud 备忘录平板字号
// @namespace    local.icloud-notes
// @version      0.2
// @description  调整文件夹名称和笔记列表标题字号
// @match        https://www.icloud.com/applications/notes3/*
// @grant        GM_addStyle
// @run-at       document-end
// ==/UserScript==

const folderFontSize = 18;
const noteListFontSize = 20;
// 实验性编辑区缩放。1 为原始大小，1.15 为放大 15%。
const editorZoom = 1.15;

GM_addStyle(`
  .notes-note-editor-view-controller .editor-container {
    zoom: ${editorZoom};
  }

  .folder-list-item-row .folder-title {
    font-size: ${folderFontSize}px !important;
  }

  .note-list-item-container .note-list-item-content .note-list-item-title {
    font-size: ${noteListFontSize}px !important;
    line-height: 1.25 !important;
  }
`);
