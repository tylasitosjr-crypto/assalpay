import { Router } from "express";
import {
  listInvoices,
  getInvoiceById,
  createSale,
  voidInvoice,
} from "../controllers/invoices.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/", listInvoices);
router.get("/:id", getInvoiceById);
router.post("/", authenticate, requireRole("admin", "caisse"), createSale);
router.post("/:id/void", authenticate, requireRole("admin"), voidInvoice);

export default router;
