import { Router } from "express";
import {
  listReceipts,
  createReceipt,
  updateReceiptStatus,
  validateReceipt,
} from "../controllers/receipts.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/", listReceipts);
router.post("/", authenticate, requireRole("admin", "resp_stock", "agent_stock"), createReceipt);
router.put("/:id/status", authenticate, requireRole("admin", "resp_stock", "agent_stock"), updateReceiptStatus);
router.post("/:id/validate", authenticate, requireRole("admin", "resp_stock"), validateReceipt);

export default router;
