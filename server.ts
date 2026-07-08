import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { execSync, spawn } from "child_process";

const PORT = 3000;

// Programmatically install Python dependencies on server startup
try {
  console.log("Checking and installing Flask + SQLAlchemy + Flask-CORS...");
  execSync("python3 -m pip install flask flask-sqlalchemy flask-cors --break-system-packages", { stdio: "inherit" });
} catch (err) {
  console.error("Could not install/verify pip packages, proceeding anyway...", err);
}

// Spawn the Flask backend on port 5000
let flaskProcess: any = null;
try {
  console.log("Spawning Flask process backend/app.py on port 5000...");
  flaskProcess = spawn("python3", ["backend/app.py"], { stdio: "inherit" });
  
  flaskProcess.on("close", (code: number) => {
    console.log(`Flask process exited with code ${code}`);
  });
} catch (err) {
  console.error("Failed to spawn Flask process:", err);
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // Proxy /api/* to Flask server running on port 5000
  app.all("/api/*", async (req, res) => {
    const targetUrl = `http://127.0.0.1:5000${req.originalUrl}`;
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json"
      };

      const options: RequestInit = {
        method: req.method,
        headers
      };

      if (req.method !== "GET" && req.method !== "HEAD" && req.body) {
        options.body = JSON.stringify(req.body);
      }

      const flaskRes = await fetch(targetUrl, options);
      const data = await flaskRes.json();
      res.status(flaskRes.status).json(data);
    } catch (error: any) {
      console.error(`Proxy failure connecting to Flask at ${targetUrl}:`, error.message);
      res.status(502).json({ message: "Could not connect to the Flask server." });
    }
  });

  // Vite Integration for Serving Frontend
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`PCEA Server with Proxy running on port ${PORT}`);
  });
}

startServer();
