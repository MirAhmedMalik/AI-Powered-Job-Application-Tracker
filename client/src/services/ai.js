import api from "./api";

export const aiApi = {
  status: () => api.get("/ai/status").then((r) => r.data),
  match: (data) => api.post("/ai/match", data).then((r) => r.data),
  coverLetter: (data) => api.post("/ai/cover-letter", data).then((r) => r.data),
  interviewQuestions: (data) => api.post("/ai/interview-questions", data).then((r) => r.data),
};
