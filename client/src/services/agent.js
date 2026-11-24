import api from "./api";

const clean = (params = {}) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== "" && v != null && v !== false));
const get = (url, params) => api.get(url, { params: clean(params) }).then((r) => r.data);
const post = (url, body) => api.post(url, body ?? {}).then((r) => r.data);

export const agentApi = {
  capabilities: () => get("/agent/capabilities"), // { agent, apply, autoSubmit, explain }
  task: (id) => get(`/tasks/${id}`),
};

export const cvApi = {
  get: () => get("/cv").then((d) => d.cv),
  upload: (file) =>
    api
      .post("/cv", file, { headers: { "Content-Type": file.type || "application/octet-stream", "X-File-Name": encodeURIComponent(file.name) } })
      .then((r) => r.data),
  retry: () => post("/cv/parse"),
  saveProfile: (profile) => api.put("/cv/profile", profile).then((r) => r.data.cv),
  remove: () => api.delete("/cv"),
  async download(name) {
    const res = await api.get("/cv/file", { responseType: "blob" });
    const url = URL.createObjectURL(res.data);
    Object.assign(document.createElement("a"), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};

export const postingsApi = {
  list: (params) => get("/postings", params),
  get: (id) => get(`/postings/${id}`),
  sources: () => get("/postings/sources"),
  refresh: () => post("/postings/refresh"),
  resolveLink: (url) => post("/postings/link", { url }),
  save: (id) => post(`/postings/${id}/save`),
};

export const matchesApi = {
  list: (params) => get("/matches", params),
  run: () => post("/matches/run"),
  explain: (postingId) => post(`/matches/${postingId}/explain`),
};

export const applicationsApi = {
  list: () => get("/applications"),
  get: (id) => get(`/applications/${id}`),
  create: (postingId) => post("/applications", { postingId }),
  screenshot: (id) => api.get(`/applications/${id}/screenshot`, { responseType: "blob" }).then((r) => r.data),
  approve: (id, formHash, answers) => post(`/applications/${id}/approve`, { formHash, answers }),
  reject: (id) => post(`/applications/${id}/reject`),
  submitted: (id) => post(`/applications/${id}/submitted`),
  remove: (id) => api.delete(`/applications/${id}`),
};
