import api from "./api";

// drop empty filters so the URL stays clean
const clean = (params = {}) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== "" && v != null && v !== false));
const get = (url, params) => api.get(url, { params: clean(params) }).then((r) => r.data);

export const jobsApi = {
  // list, board and events return short cards (no notes or description). Use get(id) for the full job.
  list: (params) => get("/jobs", params), // { items, total, page, pages, limit }
  board: (params) => get("/jobs/board", params), // { items, totals, total, limit }
  events: (from, to, overdue = false) => get("/jobs/events", { from, to, overdue: overdue ? "1" : "" }),
  options: () => get("/jobs/options"), // [{ _id, company, role }]
  stats: (params) => get("/jobs/stats", params),
  get: (id) => get(`/jobs/${id}`),
  create: (data) => api.post("/jobs", data).then((r) => r.data),
  update: (id, data) => api.put(`/jobs/${id}`, data).then((r) => r.data),
  toggleStar: (id) => api.patch(`/jobs/${id}/star`).then((r) => r.data),
  remove: (id) => api.delete(`/jobs/${id}`).then((r) => r.data),

  // download CSV (needs the auth header, so we fetch a blob)
  async exportCsv(params) {
    const res = await api.get("/jobs/export", { params: clean(params), responseType: "blob" });
    const name = /filename="(.+)"/.exec(res.headers["content-disposition"] || "")?.[1] || "jobs.csv";
    const url = URL.createObjectURL(res.data);
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
