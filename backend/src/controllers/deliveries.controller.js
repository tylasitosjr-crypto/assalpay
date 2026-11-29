import prisma from "../prisma.js";

export const listDeliveries = async (req, res) => {
  try {
    const deliveries = await prisma.delivery.findMany({
      include: {
        invoice: true,
        customer: true,
        depot: true,
      },
      orderBy: { createdAt: "desc" },
    });
    return res.json({ success: true, count: deliveries.length, deliveries });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur récupération livraisons", error: err.message });
  }
};

export const createDelivery = async (req, res) => {
  try {
    const { invoiceId, driver = "", note = "", items = [] } = req.body;

    let customerId = null;
    let customerName = null;
    let depotId = "DEP-01";
    let deliveryItems = items;

    if (invoiceId) {
      const inv = await prisma.invoice.findUnique({
        where: { id: invoiceId },
        include: { items: true },
      });
      if (inv) {
        customerId = inv.customerId;
        customerName = inv.customerName;
        depotId = inv.depotId;
        if (deliveryItems.length === 0) {
          deliveryItems = inv.items.map((i) => ({
            productName: i.productName,
            quantity: i.quantity,
            unit: i.unit,
          }));
        }
      }
    }

    const id = `BL-${Date.now()}`;
    const delivery = await prisma.delivery.create({
      data: {
        id,
        invoiceId: invoiceId || null,
        customerId,
        customerName: customerName || "Client",
        depotId,
        driver: driver || "Non assigné",
        note: note || null,
        items: deliveryItems,
        status: "À_PRÉPARER",
      },
    });

    return res.status(201).json({ success: true, message: "Bon de livraison créé", delivery });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur création livraison", error: err.message });
  }
};

export const updateDeliveryStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, driver } = req.body;

    const updated = await prisma.delivery.update({
      where: { id },
      data: {
        ...(status && { status }),
        ...(driver !== undefined && { driver }),
      },
    });

    return res.json({ success: true, message: `Livraison mise à jour: ${status}`, delivery: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur mise à jour livraison", error: err.message });
  }
};
