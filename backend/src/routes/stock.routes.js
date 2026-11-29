import { Router } from "express";
import {
  listMovements,
  adjustStock,
  listDepots,
  createDepot,
  deleteDepot,
} from "../controllers/stock.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/movements", listMovements);
router.get("/depots", listDepots);
router.post("/depots", authenticate, requireRole("admin"), createDepot);
router.delete("/depots/:id", authenticate, requireRole("admin"), deleteDepot);
router.post("/adjust", authenticate, requireRole("admin", "resp_stock"), adjustStock);

export default router;
