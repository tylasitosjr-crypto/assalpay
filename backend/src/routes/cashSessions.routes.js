import { Router } from "express";
import {
  getActiveSession,
  listSessions,
  openSession,
  closeSession,
} from "../controllers/cashSessions.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/active", authenticate, getActiveSession);
router.get("/", authenticate, requireRole("admin", "caisse"), listSessions);
router.post("/open", authenticate, requireRole("admin", "caisse"), openSession);
router.post("/:id/close", authenticate, requireRole("admin", "caisse"), closeSession);

export default router;
