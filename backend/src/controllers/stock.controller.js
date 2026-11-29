import prisma from "../prisma.js";

export const listMovements = async (req, res) => {
  try {
    const { type, depotId, productId, limit = 100 } = req.query;

    const where = {};
    if (type) where.type = type;
    if (depotId) where.depotId = depotId;
    if (productId) where.productId = productId;

    const movements = await prisma.stockMovement.findMany({
      where,
      orderBy: { date: "desc" },
      take: Number(limit) || 100,
    });

    return res.json({ success: true, count: movements.length, movements });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur récupération mouvements", error: err.message });
  }
};

export const adjustStock = async (req, res) => {
  try {
    const { productId, depotId, quantity, type = "ADJUSTMENT", reason = "" } = req.body;

    if (!productId || !depotId || quantity === undefined || quantity === null) {
      return res.status(400).json({ success: false, message: "Produit, dépôt et quantité sont requis" });
    }

    const numQty = Number(quantity);
    if (isNaN(numQty) || numQty < 0) {
      return res.status(400).json({ success: false, message: "Quantité physique invalide" });
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { stockLevels: { where: { depotId } } },
    });

    if (!product) {
      return res.status(404).json({ success: false, message: "Produit introuvable" });
    }

    const previousStock = product.stockLevels?.[0]?.physical || 0;
    const diff = numQty - previousStock;

    // Run atomic transaction
    await prisma.$transaction(async (tx) => {
      // 1. Update or create StockLevel
      await tx.stockLevel.upsert({
        where: {
          productId_depotId: {
            productId,
            depotId,
          },
        },
        update: {
          physical: numQty,
        },
        create: {
          productId,
          depotId,
          physical: numQty,
        },
      });

      // 2. Update Product JSON
      const prevByDepot = (product.stockByDepot && typeof product.stockByDepot === "object") ? product.stockByDepot : {};
      await tx.product.update({
        where: { id: productId },
        data: {
          stockByDepot: {
            ...prevByDepot,
            [depotId]: { ...(prevByDepot[depotId] || {}), physical: numQty },
          },
        },
      });

      // 3. Create StockMovement
      await tx.stockMovement.create({
        data: {
          id: `MVT-ADJ-${Date.now()}`,
          type: type || "ADJUSTMENT",
          productId,
          productName: product.name,
          depotId,
          quantity: Math.abs(diff),
          unit: product.unitBase || "pièce",
          documentRef: `ADJ-${new Date().toISOString().slice(0, 10)}`,
          reason: `${reason || "Ajustement d'inventaire"} (Précédent: ${previousStock} → Nouveau: ${numQty})`,
          userName: req.user?.name || "Responsable Stock",
          userId: req.user?.id || null,
        },
      });

      // 4. Audit Log
      await tx.auditLog.create({
        data: {
          id: `LOG-${Date.now()}`,
          userId: req.user?.id || null,
          userName: req.user?.name || "Responsable Stock",
          action: "STOCK_ADJUSTED",
          details: { productId, depotId, previousStock, newStock: numQty, reason },
        },
      });
    });

    return res.json({
      success: true,
      message: `Stock mis à jour pour ${product.name} sur ${depotId} : ${numQty} unités`,
    });
  } catch (err) {
    console.error("Adjust stock error:", err);
    return res.status(500).json({ success: false, message: "Erreur ajustement stock", error: err.message });
  }
};

export const listDepots = async (req, res) => {
  try {
    const depots = await prisma.depot.findMany({
      where: { active: true },
      include: {
        stockLevels: true,
      },
      orderBy: { id: "asc" },
    });
    return res.json({ success: true, depots });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur récupération dépôts", error: err.message });
  }
};

export const createDepot = async (req, res) => {
  try {
    const { id, name, location, address, manager, capacity } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: "Le nom du dépôt est requis" });
    }

    const loc = (location || address || "Djibouti").trim();
    let depotId = id ? id.trim().toUpperCase() : "";
    if (!depotId) {
      const allCount = await prisma.depot.count();
      depotId = `DEP-${String(allCount + 1).padStart(2, "0")}`;
      // Ensure unique ID
      let idx = allCount + 1;
      while (await prisma.depot.findUnique({ where: { id: depotId } })) {
        idx++;
        depotId = `DEP-${String(idx).padStart(2, "0")}`;
      }
    }

    const existing = await prisma.depot.findUnique({ where: { id: depotId } });
    if (existing && existing.active) {
      return res.status(409).json({ success: false, message: `Un dépôt avec l'ID "${depotId}" existe déjà` });
    }

    const depot = await prisma.depot.upsert({
      where: { id: depotId },
      update: {
        name: name.trim(),
        location: loc,
        manager: manager?.trim() || null,
        capacity: capacity?.trim() || null,
        active: true,
      },
      create: {
        id: depotId,
        name: name.trim(),
        location: loc,
        manager: manager?.trim() || null,
        capacity: capacity?.trim() || null,
        active: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        id: `LOG-${Date.now()}`,
        userId: req.user?.id,
        userName: req.user?.name || "Admin",
        action: "DEPOT_CREATED",
        details: { depotId: depot.id, name: depot.name, location: depot.location },
      },
    }).catch(() => null);

    return res.status(201).json({ success: true, message: "Dépôt ajouté avec succès", depot });
  } catch (err) {
    console.error("Create depot error:", err);
    return res.status(500).json({ success: false, message: "Erreur création dépôt", error: err.message });
  }
};

export const deleteDepot = async (req, res) => {
  try {
    const { id } = req.params;
    const depot = await prisma.depot.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            invoices: true,
            movements: true,
            receipts: true,
            deliveries: true,
          },
        },
      },
    });

    if (!depot) {
      // Already absent from database, return success so client can clean local state
      return res.json({ success: true, message: `Dépôt "${id}" retiré` });
    }

    if (!depot.active) {
      return res.json({ success: true, message: `Dépôt "${depot.name}" déjà inactif` });
    }

    const activeCount = await prisma.depot.count({ where: { active: true } });
    if (activeCount <= 1) {
      return res.status(400).json({
        success: false,
        message: "Impossible de supprimer le dernier dépôt actif. Au moins un dépôt doit être conservé.",
      });
    }

    const hasHistory =
      (depot._count?.invoices || 0) > 0 ||
      (depot._count?.movements || 0) > 0 ||
      (depot._count?.receipts || 0) > 0 ||
      (depot._count?.deliveries || 0) > 0;

    if (!hasHistory) {
      // Safe permanent delete: no sales, receipts or movements linked
      await prisma.stockLevel.deleteMany({ where: { depotId: id } });
      await prisma.depot.delete({ where: { id } });
    } else {
      // Soft-delete so historical records remain intact
      await prisma.depot.update({
        where: { id },
        data: { active: false },
      });
    }

    await prisma.auditLog.create({
      data: {
        id: `LOG-${Date.now()}`,
        userId: req.user?.id || "USR-01",
        userName: req.user?.name || "Administrateur",
        action: "DEPOT_REMOVED",
        details: { depotId: id, name: depot.name, permanent: !hasHistory },
      },
    }).catch(() => null);

    return res.json({
      success: true,
      message: `Dépôt "${depot.name}" (${id}) supprimé avec succès`,
    });
  } catch (err) {
    console.error("Delete depot error:", err);
    return res.status(500).json({ success: false, message: "Erreur suppression dépôt", error: err.message });
  }
};
