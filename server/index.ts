import "./env.js";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { attachApiRoutes } from "./routes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 5173);
const distPath = path.resolve(__dirname, "../dist");

app.use(express.json({ limit: "1mb" }));
attachApiRoutes(app);
app.use(express.static(distPath));
app.get(/.*/, (_req, res) => {
  res.sendFile(path.join(distPath, "index.html"));
});

app.listen(port, "127.0.0.1", () => {
  console.log(`Seed Audio Studio running at http://127.0.0.1:${port}`);
});
