const API = import.meta.env.VITE_API_URL ?? "/api";

function getAuthHeaders(token, includeJson = false) {
  return {
    ...(includeJson ? { "Content-Type": "application/json" } : {}),
    ...(token ? { "Authorization": `Bearer ${token}` } : {}),
  };
}

async function parseJsonResponse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data?.error || "Error de solicitud");
    error.status = res.status;
    error.data = data;
    throw error;
  }
  return data;
}

export async function getEntrevista(id, token = localStorage.getItem("token")) {
  const res = await fetch(`${API}/entrevistas/${id}`, {
    headers: getAuthHeaders(token),
  });
  return parseJsonResponse(res);
}

export async function createEntrevistaStep1(payload, token = localStorage.getItem("token")) {
  const res = await fetch(`${API}/entrevistas/step1`, {
    method: "POST",
    headers: getAuthHeaders(token, true),
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res);
}

export async function updateEntrevistaStep1(id, payload, token = localStorage.getItem("token")) {
  const res = await fetch(`${API}/entrevistas/${id}/step1`, {
    method: "PUT",
    headers: getAuthHeaders(token, true),
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res);
}
