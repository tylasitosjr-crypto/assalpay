import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

// Routes
import authRoutes from "./routes/auth.routes.js";
import productsRoutes from "./routes/products.routes.js";
import customersRoutes from "./routes/customers.routes.js";
import suppliersRoutes from "./routes/suppliers.routes.js";
import invoicesRoutes from "./routes/invoices.routes.js";
import stockRoutes from "./routes/stock.routes.js";
import receiptsRoutes from "./routes/receipts.routes.js";
import deliveriesRoutes from "./routes/deliveries.routes.js";
import cashSessionsRoutes from "./routes/cashSessions.routes.js";
import expensesRoutes from "./routes/expenses.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import auditRoutes from "./routes/audit.routes.js";
import rolesRoutes from "./routes/roles.routes.js";
import prisma from "./prisma.js";

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(
  cors({
    origin: true, // Allow any calling domain (web, mobile, cross-origin)
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "x-user-id",
      "x-user-name",
      "x-user-role",
    ],
  })
);
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Request logger in dev
if (process.env.NODE_ENV !== "production") {
  app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () => {
      const duration = Date.now() - start;
      console.log(`[API] ${req.method} ${req.originalUrl} - ${res.statusCode} (${duration}ms)`);
    });
    next();
  });
}

// Health check endpoint
app.get("/api/health", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: "ok",
      database: "connected",
      system: "GRISPELLA POS & Inventory API",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      status: "degraded",
      database: "disconnected",
      error: err.message,
    });
  }
});

// Mount modular API routes
app.use("/api/auth", authRoutes);
app.use("/api/products", productsRoutes);
app.use("/api/customers", customersRoutes);
app.use("/api/suppliers", suppliersRoutes);
app.use("/api/invoices", invoicesRoutes);
app.use("/api/stock", stockRoutes);
app.use("/api/receipts", receiptsRoutes);
app.use("/api/deliveries", deliveriesRoutes);
app.use("/api/cash-sessions", cashSessionsRoutes);
app.use("/api/expenses", expensesRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/audit", auditRoutes);
app.use("/api/roles", rolesRoutes);

// Company settings endpoint
app.get("/api/settings", async (req, res) => {
  try {
    const settings = await prisma.companySetting.findFirst({
      where: { id: "COMPANY-1" },
    });
    res.json({ success: true, settings });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.put("/api/settings", async (req, res) => {
  try {
    const updated = await prisma.companySetting.upsert({
      where: { id: "COMPANY-1" },
      update: req.body,
      create: { id: "COMPANY-1", ...req.body },
    });
    res.json({ success: true, settings: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Serve Frontend Production Build (SPA support) ──────────────────────────
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDist = path.resolve(__dirname, "../../frontend/dist");

if (fs.existsSync(frontendDist)) {
  console.log(`📦 Serving frontend static assets from: ${frontendDist}`);
  app.use(express.static(frontendDist));

  // SPA fallback: any non-API route serves index.html
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api") || req.path.startsWith("/images")) {
      return next();
    }
    const indexPath = path.join(frontendDist, "index.html");
    if (fs.existsSync(indexPath)) {
      return res.sendFile(indexPath);
    }
    next();
  });
}

// 404 handler for API routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route introuvable: ${req.method} ${req.originalUrl}`,
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("Unhandled API error:", err);
  res.status(500).json({
    success: false,
    message: "Erreur interne du serveur",
    error: process.env.NODE_ENV === "development" ? err.message : undefined,
  });
});

// Start listening
app.listen(PORT, "0.0.0.0", () => {
  console.log(`🚀 Grispella API Backend running on http://localhost:${PORT}`);
  console.log(`📊 Connected to PostgreSQL via Prisma ORM`);
  console.log(`🩺 Health check: http://localhost:${PORT}/api/health`);
});
