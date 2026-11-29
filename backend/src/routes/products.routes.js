import { Router } from "express";
import {
  listProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
} from "../controllers/products.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/", listProducts);
router.get("/:id", getProductById);
router.post("/", authenticate, requireRole("admin", "resp_stock"), createProduct);
router.put("/:id", authenticate, requireRole("admin", "resp_stock"), updateProduct);
router.delete("/:id", authenticate, requireRole("admin"), deleteProduct);

export default router;
