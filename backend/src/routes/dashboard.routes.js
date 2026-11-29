import { Router } from "express";
import { getDashboardSummary, getDailyReport } from "../controllers/dashboard.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/summary", getDashboardSummary);
router.get("/daily-report", authenticate, requireRole("admin"), getDailyReport);

export default router;
