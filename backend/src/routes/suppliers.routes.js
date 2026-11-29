import { Router } from "express";
import { listSuppliers, createSupplier } from "../controllers/suppliers.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/", listSuppliers);
router.post("/", authenticate, requireRole("admin", "resp_stock"), createSupplier);

export default router;
