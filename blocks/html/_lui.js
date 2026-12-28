// design-kit · lối lùi cho trình duyệt cũ (sàn Chromium 108: TV Samsung, LG đời 2024). Chỉ thêm khi trình duyệt chưa có: popovertarget (Chrome 114),
// command/commandfor (135), dialog closedby (134). Bỏ được tệp này khi app chỉ chạy trên trình duyệt từ 2026.
(() => {
  // Popover: lớp .mo thay cho :popover-open (CSS lùi ở _base.css). Esc và bấm ra ngoài thì đóng, focus về nút.
  if (!("showPopover" in HTMLElement.prototype)) for (const b of document.querySelectorAll("[popovertarget]")) {
    const m = document.getElementById(b.getAttribute("popovertarget"));
    if (!m) continue;
    const dat = (mo) => {
      m.classList.toggle("mo", mo);
      b.setAttribute("aria-expanded", String(mo));
      m.dispatchEvent(new CustomEvent("doi-popover", { detail: mo }));
    };
    dat(false);
    b.addEventListener("click", () => dat(b.getAttribute("popovertargetaction") === "hide" ? false : !m.classList.contains("mo")));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && m.classList.contains("mo")) { dat(false); b.focus(); } });
    document.addEventListener("click", (e) => { if (m.classList.contains("mo") && !m.contains(e.target) && !b.contains(e.target)) dat(false); });
  }
  // command="show-modal" | "close" cho <dialog>.
  if (!("commandForElement" in HTMLButtonElement.prototype)) document.addEventListener("click", (e) => {
    const b = e.target.closest?.("button[commandfor]");
    const d = b && document.getElementById(b.getAttribute("commandfor"));
    if (!d) return;
    const c = b.getAttribute("command");
    if (c === "show-modal" && !d.open) d.showModal();
    if (c === "close" && d.open) d.close(b.value);
  });
  // closedby="any": bấm ngoài hộp thì đóng. So toạ độ chứ không so e.target: hộp có đệm thì bấm vào đệm cũng trúng chính nó.
  if (!("closedBy" in HTMLDialogElement.prototype)) for (const d of document.querySelectorAll('dialog[closedby="any"]')) {
    d.addEventListener("pointerdown", (e) => {
      const r = d.getBoundingClientRect();
      d.dataset.ngoai = String(e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom));
    });
    d.addEventListener("click", (e) => { if (e.target === d && d.dataset.ngoai === "true") d.close(); });
  }
})();
