import { Router } from "express";
import {
  listDeliveries,
  createDelivery,
  updateDeliveryStatus,
} from "../controllers/deliveries.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/", listDeliveries);
router.post("/", authenticate, requireRole("admin", "caisse", "resp_stock", "agent_stock"), createDelivery);
router.put("/:id/status", authenticate, requireRole("admin", "resp_stock", "agent_stock"), updateDeliveryStatus);

export default router;
