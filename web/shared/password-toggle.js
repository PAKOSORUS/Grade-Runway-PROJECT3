// Show/hide button for password fields. Markup: a <button data-toggle-password="<input id>">
// next to the input. It only flips the input's type between "password" and "text"
// (and its own aria-label / aria-pressed); it never reads or stores the value.
const LABEL_SHOW = "แสดงรหัสผ่าน";
const LABEL_HIDE = "ซ่อนรหัสผ่าน";

document.querySelectorAll("[data-toggle-password]").forEach((btn) => {
  const input = document.getElementById(btn.dataset.togglePassword);
  if (!input) return;
  btn.setAttribute("aria-label", LABEL_SHOW);
  btn.setAttribute("aria-pressed", "false");
  btn.addEventListener("click", () => {
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.setAttribute("aria-pressed", String(show));
    btn.setAttribute("aria-label", show ? LABEL_HIDE : LABEL_SHOW);
    btn.classList.toggle("is-on", show);
  });
});
