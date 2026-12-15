// Empty by default so the app calls the same origin it is served from (CloudFront in
// production). For local dev, set VITE_API_BASE_URL or rely on the Vite proxy in
// vite.config.js, which forwards /v1 to the Spring Boot backend on port 8080.
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "";
