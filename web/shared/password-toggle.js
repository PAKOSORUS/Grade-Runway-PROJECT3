// Show/hide button for password fields. Markup: a <button data-toggle-password="<input id>">
// next to the input. It only flips the input's type between "password" and "text"
// (and its own aria-label / aria-pressed); it never reads or stores the value.
import { t, onLangChange } from "./i18n.js";

const LABEL_SHOW = () => t("login.showPassword");
const LABEL_HIDE = () => t("login.hidePassword");

document.querySelectorAll("[data-toggle-password]").forEach((btn) => {
  const input = document.getElementById(btn.dataset.togglePassword);
  if (!input) return;
  const label = () => btn.setAttribute("aria-label", input.type === "password" ? LABEL_SHOW() : LABEL_HIDE());
  label();
  onLangChange(label);
  btn.setAttribute("aria-pressed", "false");
  btn.addEventListener("click", () => {
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.setAttribute("aria-pressed", String(show));
    label();
    btn.classList.toggle("is-on", show);
  });
});
