import "./env.js";
import express from "express";
import { createServer as createViteServer } from "vite";
import { attachApiRoutes } from "./routes.js";

const app = express();
const port = Number(process.env.PORT || 5173);

app.use(express.json({ limit: "1mb" }));
attachApiRoutes(app);

const vite = await createViteServer({
  server: { middlewareMode: true },
  appType: "spa",
});

app.use(vite.middlewares);

app.listen(port, "127.0.0.1", () => {
  console.log(`Seed Audio Studio running at http://127.0.0.1:${port}`);
});
