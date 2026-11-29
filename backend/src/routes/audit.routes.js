import { Router } from "express";
import { listAuditLogs, createAuditLog } from "../controllers/audit.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/", authenticate, requireRole("admin"), listAuditLogs);
router.post("/", authenticate, createAuditLog);

export default router;
