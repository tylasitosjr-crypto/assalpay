import { Router } from "express";
import {
  listCustomers,
  createCustomer,
  updateCustomer,
  collectCredit,
  getCustomerProfile,
} from "../controllers/customers.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/", listCustomers);
router.get("/:id/profile", getCustomerProfile);
router.post("/", authenticate, requireRole("admin", "caisse"), createCustomer);
router.put("/:id", authenticate, requireRole("admin", "caisse"), updateCustomer);
router.post("/:id/collect-credit", authenticate, requireRole("admin", "caisse"), collectCredit);

export default router;
