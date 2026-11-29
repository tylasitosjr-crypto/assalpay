import prisma from "../prisma.js";

export const listCustomers = async (req, res) => {
  try {
    const customers = await prisma.customer.findMany({
      include: {
        creditPayments: {
          orderBy: { date: "desc" },
          take: 10,
        },
      },
      orderBy: { debtAmount: "desc" },
    });
    return res.json({ success: true, count: customers.length, customers });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur récupération clients", error: err.message });
  }
};

export const createCustomer = async (req, res) => {
  try {
    const { name, phone, email, address, creditLimit = 0 } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: "Le nom du client est requis" });
    }

    const count = await prisma.customer.count();
    const id = `CLI-${String(count + 1).padStart(3, "0")}`;

    const customer = await prisma.customer.create({
      data: {
        id,
        name: name.trim(),
        phone: phone || null,
        email: email || null,
        address: address || null,
        creditLimit: Number(creditLimit) || 0,
        debtAmount: 0,
      },
    });

    return res.status(201).json({ success: true, message: "Client créé avec succès", customer });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur création client", error: err.message });
  }
};

export const updateCustomer = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, phone, email, address, creditLimit } = req.body;

    const updated = await prisma.customer.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(phone !== undefined && { phone }),
        ...(email !== undefined && { email }),
        ...(address !== undefined && { address }),
        ...(creditLimit !== undefined && { creditLimit: Number(creditLimit) }),
      },
    });

    return res.json({ success: true, message: "Client mis à jour", customer: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Erreur mise à jour client", error: err.message });
  }
};

export const collectCredit = async (req, res) => {
  try {
    const { id } = req.params;
    const { amount, method = "Cash", note = "", sessionId } = req.body;

    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      return res.status(400).json({ success: false, message: "Montant d'encaissement invalide" });
    }

    const customer = await prisma.customer.findUnique({ where: { id } });
    if (!customer) {
      return res.status(404).json({ success: false, message: "Client non trouvé" });
    }

    if (numAmount > customer.debtAmount) {
      return res.status(400).json({
        success: false,
        message: `Le montant (${numAmount} FDJ) dépasse la dette actuelle (${customer.debtAmount} FDJ)`,
      });
    }

    // Atomic transaction
    const [payment, updatedCustomer, log] = await prisma.$transaction([
      prisma.creditPayment.create({
        data: {
          customerId: id,
          sessionId: sessionId || null,
          amount: numAmount,
          method,
          note: note || null,
          collectedBy: req.user?.name || "Caisse",
          date: new Date(),
        },
      }),
      prisma.customer.update({
        where: { id },
        data: {
          debtAmount: Math.max(0, customer.debtAmount - numAmount),
        },
      }),
      prisma.auditLog.create({
        data: {
          id: `LOG-${Date.now()}`,
          userId: req.user?.id,
          userName: req.user?.name || "Caisse",
          action: "CREDIT_COLLECTED",
          details: {
            customerId: id,
            customerName: customer.name,
            amount: numAmount,
            method,
            newDebt: Math.max(0, customer.debtAmount - numAmount),
          },
        },
      }),
    ]);

    return res.json({
      success: true,
      message: `Encaissement de ${numAmount} FDJ enregistré avec succès`,
      payment,
      customer: updatedCustomer,
    });
  } catch (err) {
    console.error("Collect credit error:", err);
    return res.status(500).json({ success: false, message: "Erreur encaissement crédit", error: err.message });
  }
};

export const getCustomerProfile = async (req, res) => {
  try {
    const { id } = req.params;

    const customer = await prisma.customer.findUnique({
      where: { id },
      include: {
        creditPayments: {
          orderBy: { date: "desc" },
        },
      },
    });

    if (!customer) {
      return res.status(404).json({ success: false, message: "Client introuvable" });
    }

    const [invoices, products] = await Promise.all([
      prisma.invoice.findMany({
        where: { customerId: id },
        include: { items: true, payments: true },
        orderBy: { date: "desc" },
      }),
      prisma.product.findMany({
        where: { active: true },
        select: { id: true, ref: true, name: true, category: true, unitBase: true },
      }),
    ]);

    const activeInvoices = invoices.filter((i) => i.status !== "ANNULÉ");
    const productCatalogMap = new Map(products.map((p) => [p.id, p]));

    // Aggregate product purchases & category interest
    const productStatsMap = {};
    const categoryStatsMap = {};
    const paymentMethodCount = {};

    activeInvoices.forEach((inv) => {
      (inv.payments || []).forEach((p) => {
        paymentMethodCount[p.method] = (paymentMethodCount[p.method] || 0) + (p.amount || 0);
      });

      (inv.items || []).forEach((item) => {
        const prod = productCatalogMap.get(item.productId);
        const category = prod?.category || "Autre";
        const key = item.productId || item.productName;
        const lineTotal = (item.quantity || 0) * (item.unitPrice || 0);
        const baseQty = (item.quantity || 0) * (item.unitFactor || 1);

        if (!productStatsMap[key]) {
          productStatsMap[key] = {
            productId: item.productId,
            productName: item.productName,
            category,
            totalQty: 0,
            totalBaseUnits: 0,
            totalSpent: 0,
            orderCount: 0,
            lastBoughtAt: inv.date,
          };
        }
        productStatsMap[key].totalQty += item.quantity || 0;
        productStatsMap[key].totalBaseUnits += baseQty;
        productStatsMap[key].totalSpent += lineTotal;
        productStatsMap[key].orderCount += 1;
        if (new Date(inv.date) > new Date(productStatsMap[key].lastBoughtAt)) {
          productStatsMap[key].lastBoughtAt = inv.date;
        }

        if (!categoryStatsMap[category]) {
          categoryStatsMap[category] = { category, totalSpent: 0, itemsCount: 0 };
        }
        categoryStatsMap[category].totalSpent += lineTotal;
        categoryStatsMap[category].itemsCount += 1;
      });
    });

    const topProducts = Object.values(productStatsMap).sort(
      (a, b) => b.totalSpent - a.totalSpent || b.totalBaseUnits - a.totalBaseUnits
    );

    const boughtProductIds = new Set(topProducts.map((p) => p.productId).filter(Boolean));
    const notBoughtProducts = products.filter((p) => !boughtProductIds.has(p.id));

    const categoryInterests = Object.values(categoryStatsMap).sort(
      (a, b) => b.totalSpent - a.totalSpent
    );

    const totalSpent = activeInvoices.reduce((s, i) => s + (i.total || 0), 0);
    const totalPaid = activeInvoices.reduce((s, i) => s + (i.paidAmount || 0), 0);
    const orderCount = activeInvoices.length;
    const avgOrderValue = orderCount > 0 ? Math.round(totalSpent / orderCount) : 0;
    const lastOrderDate = activeInvoices[0]?.date || null;

    const preferredPaymentMethod =
      Object.entries(paymentMethodCount).sort((a, b) => b[1] - a[1])[0]?.[0] || "—";

    return res.json({
      success: true,
      profile: {
        customer,
        stats: {
          totalSpent,
          totalPaid,
          orderCount,
          avgOrderValue,
          lastOrderDate,
          preferredPaymentMethod,
          uniqueProductsCount: topProducts.length,
          catalogProductsCount: products.length,
        },
        topProducts,
        notBoughtProducts,
        categoryInterests,
        invoices,
        creditPayments: customer.creditPayments || [],
      },
    });
  } catch (err) {
    console.error("Customer profile error:", err);
    return res.status(500).json({ success: false, message: "Erreur chargement profil client", error: err.message });
  }
};
