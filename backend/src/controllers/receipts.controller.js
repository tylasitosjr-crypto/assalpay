import prisma from "../prisma.js";

export const listReceipts = async (req, res) => {
  try {
    const receipts = await prisma.receipt.findMany({
      include: {
        items: true,
        supplier: true,
        depot: true,
      },
      orderBy: { createdAt: "desc" },
    });
    return res.json({ success: true, count: receipts.length, receipts });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur récupération réceptions", error: err.message });
  }
};

export const createReceipt = async (req, res) => {
  try {
    const {
      supplierId,
      depotId = "DEP-01",
      invoiceRef,
      items = [],
    } = req.body;

    if (!supplierId) {
      return res.status(400).json({ success: false, message: "Le fournisseur est requis" });
    }
    if (!items || items.length === 0) {
      return res.status(400).json({ success: false, message: "Au moins un article doit être renseigné" });
    }

    let totalCost = 0;
    const preparedItems = items.map((it) => {
      const qty = Number(it.quantity) || 1;
      const cost = Number(it.costPrice) || 0;
      totalCost += qty * cost;
      return {
        productId: it.productId || null,
        productName: it.productName || "Article",
        quantity: qty,
        unit: it.unit || "carton",
        costPrice: cost,
        lot: it.lot || null,
        expiryDate: it.expiryDate || null,
      };
    });

    const receiptId = `REC-${new Date().getFullYear()}-${String(Date.now()).slice(-3)}`;

    const receipt = await prisma.receipt.create({
      data: {
        id: receiptId,
        supplierId,
        depotId,
        invoiceRef: invoiceRef || null,
        status: "BROUILLON",
        totalCost,
        createdBy: req.user?.name || "Stock",
        items: {
          create: preparedItems,
        },
      },
      include: {
        items: true,
        supplier: true,
      },
    });

    return res.status(201).json({ success: true, message: "Réception enregistrée", receipt });
  } catch (err) {
    console.error("Create receipt error:", err);
    return res.status(500).json({ success: false, message: "Erreur création réception", error: err.message });
  }
};

export const updateReceiptStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!["BROUILLON", "CONTRÔLE"].includes(status)) {
      return res.status(400).json({ success: false, message: "Statut invalide pour cette opération" });
    }

    const updated = await prisma.receipt.update({
      where: { id },
      data: { status },
    });

    return res.json({ success: true, message: `Statut passé à ${status}`, receipt: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur mise à jour statut", error: err.message });
  }
};

export const validateReceipt = async (req, res) => {
  try {
    const { id } = req.params;

    const receipt = await prisma.receipt.findUnique({
      where: { id },
      include: { items: true, supplier: true },
    });

    if (!receipt) {
      return res.status(404).json({ success: false, message: "Réception introuvable" });
    }

    if (receipt.status === "VALIDÉ") {
      return res.status(400).json({ success: false, message: "Cette réception est déjà validée" });
    }

    // Atomic transaction: increment stock and create movements
    await prisma.$transaction(async (tx) => {
      for (const item of receipt.items) {
        if (item.productId) {
          // Increment stock level
          await tx.stockLevel.upsert({
            where: {
              productId_depotId: {
                productId: item.productId,
                depotId: receipt.depotId,
              },
            },
            update: {
              physical: { increment: item.quantity },
            },
            create: {
              productId: item.productId,
              depotId: receipt.depotId,
              physical: item.quantity,
            },
          });

          // Update product cost price if specified
          if (item.costPrice > 0) {
            await tx.product.update({
              where: { id: item.productId },
              data: { purchasePrice: item.costPrice },
            });
          }

          // Create stock movement
          await tx.stockMovement.create({
            data: {
              id: `MVT-IN-${Date.now()}-${item.productId}`,
              type: "IN",
              productId: item.productId,
              productName: item.productName,
              depotId: receipt.depotId,
              quantity: item.quantity,
              unit: item.unit || "pièce",
              documentRef: receipt.id,
              lot: item.lot || null,
              reason: `Réception fournisseur ${receipt.supplier?.name || receipt.supplierId}`,
              userName: req.user?.name || "Responsable Stock",
              userId: req.user?.id || null,
            },
          });
        }
      }

      // Mark receipt validated
      await tx.receipt.update({
        where: { id },
        data: {
          status: "VALIDÉ",
          validatedBy: req.user?.name || "Responsable Stock",
          validatedAt: new Date(),
        },
      });

      // Audit Log
      await tx.auditLog.create({
        data: {
          id: `LOG-${Date.now()}`,
          userId: req.user?.id || null,
          userName: req.user?.name || "Responsable Stock",
          action: "RECEIPT_VALIDATED",
          details: { receiptId: id, totalCost: receipt.totalCost },
        },
      });
    });

    return res.json({ success: true, message: `Réception ${id} validée et stocks incrémentés avec succès` });
  } catch (err) {
    console.error("Validate receipt error:", err);
    return res.status(500).json({ success: false, message: "Erreur validation réception", error: err.message });
  }
};
