// Small makers for page pieces, number formats, and the name bubble.

// h("div.card.wide", {onclick, tip, ...}, children...). Text is always added as text, never as HTML.
// `tip` is what hovering, tapping or a screen reader gives for something that is mostly a picture.
export function h(spec, props = {}, ...children) {
  const [tag, ...classes] = spec.split(".");
  const node = document.createElement(tag || "div");
  if (classes.length) node.className = classes.join(" ");
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "tip") {
      node.dataset.tip = value;
      if (!("aria-label" in props)) node.setAttribute("aria-label", value.replaceAll("\n", ", "));
    } else if (key === "style") {
      for (const [name, part] of Object.entries(value)) node.style.setProperty(name, part);
    } else if (key.startsWith("on")) {
      node.addEventListener(key.slice(2), value);
    } else {
      node.setAttribute(key, value === true ? "" : value);
    }
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

// Picture for an item id, "animal_<key>" or "machine_<key>".
export const picture = (id, size) => h("img", {
  src: `icons/${id}.webp`, width: size, height: size, alt: "", loading: "lazy", decoding: "async", draggable: "false",
});

// A picture with no text needs its name read out.
export const named = (id, size, tip, className = "") =>
  h("span", { tip, role: "img", class: `pic ${className}`.trim() }, picture(id, size));

// A small picture with a short text, explained by its tip.
export const chip = (id, text, tip, size = 28) => h("span.chip", { tip, role: "img" }, picture(id, size), text);

// Like Godot's roundi: halves go away from zero.
export const round = (amount) => Math.sign(amount) * Math.round(Math.abs(amount)) || 0;
// With `fine`, amounts under 100 get one decimal, for when they are too small to tell apart.
export const number = (amount, fine = false) =>
  (fine && Math.abs(amount) < 99.95 ? round(amount * 10) / 10 : round(amount)).toLocaleString("en-US");
export const gold = (amount, fine) => number(amount, fine) + "g";
export const signed = (amount, fine) => (amount > 0 && number(amount, fine) !== "0" ? "+" : "") + gold(amount, fine);
export const moneyClass = (amount) => (amount > 0 ? "good" : "bad");
export const capital = (text) => text[0].toUpperCase() + text.slice(1);

// Whether a name has every word that was typed in a search box.
export const matches = (name, typed) =>
  typed.toLowerCase().split(/\s+/).every((word) => name.toLowerCase().includes(word));

export function duration(hours) {
  if (hours <= 0) return "-";
  const whole = Math.floor(hours);
  const minutes = Math.round((hours - whole) * 60);
  if (hours < 1) return `${minutes}m`;
  if (hours < 24) return minutes ? `${whole}h ${minutes}m` : `${whole}h`;
  const days = Math.floor(hours / 24);
  const rest = Math.round(hours - days * 24);
  return rest ? `${days}d ${rest}h` : `${days}d`;
}

// Swaps a panel's contents, keeping the keyboard where it was if that thing is still there.
export function fill(node, ...children) {
  const key = node.contains(document.activeElement) ? document.activeElement.dataset.key : undefined;
  node.replaceChildren(...children.flat().filter(Boolean));
  if (key) node.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}

// --- The name bubble: hover with a mouse, tap or hold with a finger, or move there with the keyboard ---

const HOLD = 350;

export function startBubble() {
  const bubble = h("div.bubble", { "aria-hidden": "true" });
  document.body.append(bubble);
  let timer = 0;
  let held = false;
  let from = null;

  const hide = () => {
    clearTimeout(timer);
    bubble.classList.remove("on");
  };
  // `box` is taken when the finger goes down, since a tap may redraw what was tapped.
  const show = (text, box, linger = 0) => {
    bubble.textContent = text;
    const { offsetWidth: wide, offsetHeight: tall } = bubble;
    const left = Math.min(Math.max(box.left + box.width / 2 - wide / 2, 6), document.documentElement.clientWidth - wide - 6);
    const top = box.top - tall - 8 > 4 ? box.top - tall - 8 : box.bottom + 8;
    bubble.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    bubble.classList.add("on");
    if (linger) timer = setTimeout(hide, linger);
  };
  const tipped = (event) => event.target.closest?.("[data-tip]");

  document.addEventListener("pointerover", (event) => {
    if (event.pointerType !== "mouse") return;
    hide();
    const target = tipped(event);
    if (target) timer = setTimeout(() => target.isConnected && show(target.dataset.tip, target.getBoundingClientRect()), 80);
  });
  document.addEventListener("pointerdown", (event) => {
    hide();
    held = false;
    from = null;
    const target = tipped(event);
    if (event.pointerType === "mouse" || !target) return;
    from = { text: target.dataset.tip, box: target.getBoundingClientRect(), x: event.clientX, y: event.clientY };
    timer = setTimeout(() => {
      held = true;
      show(from.text, from.box, 2500);
    }, HOLD);
  });
  document.addEventListener("pointermove", (event) => {
    if (!from || held || Math.hypot(event.clientX - from.x, event.clientY - from.y) < 12) return;
    from = null;
    hide();
  });
  document.addEventListener("pointerup", () => {
    if (from && !held) {
      hide();
      show(from.text, from.box, 2000);
    }
    from = null;
  });
  document.addEventListener("pointercancel", () => {
    from = null;
    held = false;
    hide();
  });
  // Holding shows the name without pressing the button, and without the browser's own menu.
  document.addEventListener("click", (event) => {
    if (!held) return;
    held = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  document.addEventListener("contextmenu", (event) => {
    if (held || from) event.preventDefault();
  });
  document.addEventListener("focusin", (event) => {
    const target = tipped(event);
    if (target?.matches(":focus-visible")) show(target.dataset.tip, target.getBoundingClientRect());
  });
  document.addEventListener("focusout", hide);
  // The page may still be gliding to a stop when a finger goes down: that shouldn't cancel a hold.
  document.addEventListener("scroll", () => (from && !held ? bubble.classList.remove("on") : hide()), { passive: true, capture: true });
  document.addEventListener("keydown", (event) => event.key === "Escape" && hide());
  document.documentElement.addEventListener("pointerleave", (event) => event.pointerType === "mouse" && hide());
}
