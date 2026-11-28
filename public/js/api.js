// Every request to the API goes through this function.
export async function api(path, method = "GET", body) {
  const res = await fetch("/api" + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });

  // 204 No Content: there is no body, so there is nothing to parse.
  if (res.status === 204) return null;

  const data = await res.json();

  // fetch only rejects when the network fails. A 404 or a 500 is a
  // normal response for it, so res.ok has to be checked by hand.
  if (!res.ok) {
    const error = new Error(data.error ?? "the request failed");
    error.status = res.status;
    error.details = data.details;
    throw error;
  }
  return data;
}

// kind: "loading", "error" or "ok"
export function setStatus(node, message, kind = "ok") {
  node.textContent = message;
  node.className = "status " + kind;
}

export function el(tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function link(href, text, className = "") {
  const a = el("a", text, className);
  a.href = href;
  return a;
}
