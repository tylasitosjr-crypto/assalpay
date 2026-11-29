import { Router } from "express";
import {
  listExpenses,
  createExpense,
  updateExpenseStatus,
} from "../controllers/expenses.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/", listExpenses);
router.post("/", authenticate, createExpense);
router.put("/:id/status", authenticate, requireRole("admin"), updateExpenseStatus);

export default router;
