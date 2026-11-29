import prisma from "../prisma.js";

export const listInvoices = async (req, res) => {
  try {
    const invoices = await prisma.invoice.findMany({
      include: {
        items: true,
        payments: true,
        customer: true,
        depot: true,
      },
      orderBy: { date: "desc" },
    });
    return res.json({ success: true, count: invoices.length, invoices });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur récupération factures", error: err.message });
  }
};

export const getInvoiceById = async (req, res) => {
  try {
    const { id } = req.params;
    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: {
        items: true,
        payments: true,
        customer: true,
        depot: true,
      },
    });

    if (!invoice) {
      return res.status(404).json({ success: false, message: "Facture introuvable" });
    }

    return res.json({ success: true, invoice });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur récupération facture", error: err.message });
  }
};

export const createSale = async (req, res) => {
  try {
    const {
      customerId,
      customerName,
      depotId = "DEP-01",
      sessionId,
      items = [],
      payments = [],
      discount = 0,
      autoDelivery = false,
      driverName = "",
    } = req.body;

    if (!customerId) {
      return res.status(400).json({ success: false, message: "Le client est requis" });
    }
    if (!items || items.length === 0) {
      return res.status(400).json({ success: false, message: "Le panier ne peut pas être vide" });
    }

    // Calculate subtotal
    let subtotal = 0;
    const preparedItems = items.map((it) => {
      const qty = Number(it.quantity) || 1;
      const unitPrice = Number(it.unitPrice) || 0;
      const factor = Number(it.unitFactor) || 1;
      const lineTotal = qty * unitPrice;
      subtotal += lineTotal;
      return {
        productId: it.productId,
        productName: it.productName,
        unit: it.unit || "pièce",
        unitFactor: factor,
        quantity: qty,
        unitPrice,
        total: lineTotal,
        baseQuantity: qty * factor,
      };
    });

    const disc = Math.max(0, Number(discount) || 0);
    const total = Math.max(0, subtotal - disc);

    // Sum payments
    let paidAmount = 0;
    const preparedPayments = (payments || []).map((p) => {
      const amt = Number(p.amount) || 0;
      paidAmount += amt;
      return {
        method: p.method || "Cash",
        amount: amt,
        reference: p.reference || null,
      };
    });

    let status = "PAYÉ";
    if (paidAmount === 0) status = "NON PAYÉ";
    else if (paidAmount < total) status = "PARTIEL";

    const invoiceId = `FACT-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;

    // Run as atomic database transaction
    const result = await prisma.$transaction(async (tx) => {
      // 1. Verify and update stock for each product
      for (const item of preparedItems) {
        if (item.productId) {
          const product = await tx.product.findUnique({
            where: { id: item.productId },
            include: { stockLevels: { where: { depotId } } },
          });

          if (product) {
            const currentStock = product.stockLevels?.[0]?.physical || 0;
            // Update or create StockLevel
            await tx.stockLevel.upsert({
              where: {
                productId_depotId: {
                  productId: item.productId,
                  depotId,
                },
              },
              update: {
                physical: Math.max(0, currentStock - item.baseQuantity),
              },
              create: {
                productId: item.productId,
                depotId,
                physical: 0,
              },
            });

            // Update JSON fallback in product
            const prevByDepot = (product.stockByDepot && typeof product.stockByDepot === "object") ? product.stockByDepot : {};
            const prevDepotObj = prevByDepot[depotId] || { physical: 0 };
            const newPhysical = Math.max(0, (prevDepotObj.physical || currentStock) - item.baseQuantity);
            await tx.product.update({
              where: { id: item.productId },
              data: {
                stockByDepot: {
                  ...prevByDepot,
                  [depotId]: { ...prevDepotObj, physical: newPhysical },
                },
              },
            });

            // Create Stock Movement record
            await tx.stockMovement.create({
              data: {
                id: `MVT-OUT-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                type: "OUT",
                productId: item.productId,
                productName: item.productName,
                depotId,
                quantity: item.baseQuantity,
                unit: product.unitBase || "pièce",
                documentRef: invoiceId,
                reason: `Vente ${customerName || customerId}`,
                userName: req.user?.name || "Caisse",
                userId: req.user?.id || null,
              },
            });
          }
        }
      }

      // 2. Create the Invoice
      const createdInvoice = await tx.invoice.create({
        data: {
          id: invoiceId,
          invoiceNumber: invoiceId,
          customerId,
          customerName: customerName || "Client Comptoir",
          depotId,
          sessionId: sessionId || null,
          userId: req.user?.id || null,
          subtotal,
          discount: disc,
          total,
          paidAmount,
          status,
          items: {
            create: preparedItems.map(({ baseQuantity, ...it }) => it),
          },
          payments: {
            create: preparedPayments,
          },
        },
        include: {
          items: true,
          payments: true,
        },
      });

      // 3. Update customer debt if credit sale
      const remainingDebt = Math.max(0, total - paidAmount);
      if (remainingDebt > 0 && customerId !== "CLI-000") {
        await tx.customer.update({
          where: { id: customerId },
          data: {
            debtAmount: { increment: remainingDebt },
          },
        });
      }

      // 4. Create Delivery BL if requested
      if (autoDelivery) {
        await tx.delivery.create({
          data: {
            id: `BL-${Date.now()}`,
            invoiceId,
            customerId,
            customerName: customerName || "Client",
            depotId,
            driver: driverName || "Non assigné",
            status: "À_PRÉPARER",
            items: preparedItems.map((i) => ({ productName: i.productName, quantity: i.quantity, unit: i.unit })),
          },
        });
      }

      // 5. Audit Log
      await tx.auditLog.create({
        data: {
          id: `LOG-${Date.now()}`,
          userId: req.user?.id || null,
          userName: req.user?.name || "Caisse",
          action: "SALE_CREATED",
          details: { invoiceId, total, paidAmount, status, customerName },
        },
      });

      return createdInvoice;
    });

    return res.status(201).json({
      success: true,
      message: `Vente ${invoiceId} enregistrée avec succès`,
      invoice: result,
    });
  } catch (err) {
    console.error("Create sale error:", err);
    return res.status(500).json({ success: false, message: "Erreur enregistrement vente", error: err.message });
  }
};

export const voidInvoice = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason = "" } = req.body;

    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!invoice) {
      return res.status(404).json({ success: false, message: "Facture introuvable" });
    }

    if (invoice.status === "ANNULÉ") {
      return res.status(400).json({ success: false, message: "Cette facture est déjà annulée" });
    }

    // Atomic transaction to rollback stock and debt
    await prisma.$transaction(async (tx) => {
      // 1. Rollback stock for each item
      for (const item of invoice.items) {
        if (item.productId) {
          const totalBaseQty = item.quantity * (item.unitFactor || 1);
          await tx.stockLevel.updateMany({
            where: {
              productId: item.productId,
              depotId: invoice.depotId,
            },
            data: {
              physical: { increment: totalBaseQty },
            },
          });

          // Stock movement
          await tx.stockMovement.create({
            data: {
              id: `MVT-IN-${Date.now()}-${item.productId}`,
              type: "IN",
              productId: item.productId,
              productName: item.productName,
              depotId: invoice.depotId,
              quantity: totalBaseQty,
              unit: "pièce",
              documentRef: invoice.id,
              reason: `Annulation facture ${invoice.id} (${reason || "Erreur saisie"})`,
              userName: req.user?.name || "Admin",
              userId: req.user?.id || null,
            },
          });
        }
      }

      // 2. Rollback customer debt if there was unpaid amount
      const unpaid = Math.max(0, invoice.total - invoice.paidAmount);
      if (unpaid > 0 && invoice.customerId !== "CLI-000") {
        await tx.customer.update({
          where: { id: invoice.customerId },
          data: {
            debtAmount: { decrement: unpaid },
          },
        });
      }

      // 3. Mark invoice as ANNULÉ
      await tx.invoice.update({
        where: { id },
        data: {
          status: "ANNULÉ",
          voidedBy: req.user?.name || "Admin",
          voidedAt: new Date(),
        },
      });

      // 4. Audit log
      await tx.auditLog.create({
        data: {
          id: `LOG-${Date.now()}`,
          userId: req.user?.id || null,
          userName: req.user?.name || "Admin",
          action: "INVOICE_VOIDED",
          details: { invoiceId: id, reason },
        },
      });
    });

    return res.json({ success: true, message: `Facture ${id} annulée avec succès et stocks réintégrés` });
  } catch (err) {
    console.error("Void invoice error:", err);
    return res.status(500).json({ success: false, message: "Erreur annulation facture", error: err.message });
  }
};
