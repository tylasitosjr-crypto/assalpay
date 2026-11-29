import prisma from "../prisma.js";

export const getDashboardSummary = async (req, res) => {
  try {
    const { period = "today" } = req.query;

    const now = new Date();
    let startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate()); // start of today
    if (period === "week") {
      startDate = new Date(now.getTime() - 7 * 86400000);
    } else if (period === "month") {
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (period === "all") {
      startDate = new Date(2020, 0, 1);
    }

    // Invoices in period
    const invoices = await prisma.invoice.findMany({
      where: {
        date: { gte: startDate },
        status: { not: "ANNULÉ" },
      },
      include: { payments: true },
    });

    const totalSales = invoices.reduce((sum, inv) => sum + (inv.total || 0), 0);
    const totalPaidOnSales = invoices.reduce((sum, inv) => sum + (inv.paidAmount || 0), 0);
    const totalCreditCreated = totalSales - totalPaidOnSales;

    // Credit collected in period
    const creditPayments = await prisma.creditPayment.findMany({
      where: { date: { gte: startDate } },
    });
    const totalCreditCollected = creditPayments.reduce((sum, cp) => sum + (cp.amount || 0), 0);

    // Total cash collected = sales paid + collected credit
    const totalCollected = totalPaidOnSales + totalCreditCollected;

    // Approved expenses in period
    const expenses = await prisma.expense.findMany({
      where: {
        date: { gte: startDate },
        approvalStatus: "APPROUVÉ",
      },
    });
    const totalExpenses = expenses.reduce((sum, e) => sum + (e.amount || 0), 0);

    // Net cash flow
    const netCashFlow = totalCollected - totalExpenses;

    // Payment methods breakdown
    const PAYMENT_METHODS = ["Cash", "Waafi", "CAC", "Saba", "Exim Bank"];
    const paymentMethodsBreakdown = {};
    PAYMENT_METHODS.forEach((m) => { paymentMethodsBreakdown[m] = 0; });

    invoices.forEach((inv) => {
      (inv.payments || []).forEach((p) => {
        if (paymentMethodsBreakdown[p.method] !== undefined) {
          paymentMethodsBreakdown[p.method] += p.amount || 0;
        }
      });
    });

    creditPayments.forEach((cp) => {
      if (paymentMethodsBreakdown[cp.method] !== undefined) {
        paymentMethodsBreakdown[cp.method] += cp.amount || 0;
      }
    });

    // Total customer debt across system
    const customers = await prisma.customer.findMany({
      select: { debtAmount: true },
    });
    const totalCustomerDebt = customers.reduce((sum, c) => sum + (c.debtAmount || 0), 0);

    // Total stock valuation and alert count
    const products = await prisma.product.findMany({
      where: { active: true },
      include: { stockLevels: true },
    });

    let totalStockValue = 0;
    let lowStockCount = 0;

    products.forEach((p) => {
      const totalUnits = (p.stockLevels || []).reduce((sum, sl) => sum + sl.physical, 0);
      totalStockValue += totalUnits * (p.purchasePrice || 0);
      if (totalUnits <= (p.stockAlertThreshold || 10)) {
        lowStockCount++;
      }
    });

    // Recent 5 invoices and recent 5 movements
    const recentInvoices = await prisma.invoice.findMany({
      take: 5,
      orderBy: { date: "desc" },
      include: { payments: true },
    });

    const recentMovements = await prisma.stockMovement.findMany({
      take: 5,
      orderBy: { date: "desc" },
    });

    return res.json({
      success: true,
      summary: {
        totalSales,
        totalPaidOnSales,
        totalCreditCreated,
        totalCreditCollected,
        totalCollected,
        totalExpenses,
        netCashFlow,
        totalCustomerDebt,
        totalStockValue,
        lowStockCount,
        productsCount: products.length,
        invoicesCount: invoices.length,
        paymentMethodsBreakdown,
        recentInvoices,
        recentMovements,
      },
    });
  } catch (err) {
    console.error("Dashboard summary error:", err);
    return res.status(500).json({ success: false, message: "Erreur calcul dashboard", error: err.message });
  }
};

export const getDailyReport = async (req, res) => {
  try {
    const dateStr = req.query.date || new Date().toISOString().split("T")[0];
    const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
    const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);

    const [invoices, creditPayments, expenses, movements, cashSessions, products] = await Promise.all([
      prisma.invoice.findMany({
        where: { date: { gte: startOfDay, lte: endOfDay } },
        include: { items: true, payments: true },
        orderBy: { date: "desc" },
      }),
      prisma.creditPayment.findMany({
        where: { date: { gte: startOfDay, lte: endOfDay } },
        include: { customer: { select: { name: true } } },
        orderBy: { date: "desc" },
      }),
      prisma.expense.findMany({
        where: { date: { gte: startOfDay, lte: endOfDay } },
        orderBy: { date: "desc" },
      }),
      prisma.stockMovement.findMany({
        where: { date: { gte: startOfDay, lte: endOfDay } },
        orderBy: { date: "desc" },
      }),
      prisma.cashSession.findMany({
        where: {
          OR: [
            { openedAt: { gte: startOfDay, lte: endOfDay } },
            { closedAt: { gte: startOfDay, lte: endOfDay } },
          ],
        },
        orderBy: { openedAt: "desc" },
      }),
      prisma.product.findMany({
        where: { active: true },
        include: { stockLevels: true },
      }),
    ]);

    const activeInvoices = invoices.filter((i) => i.status !== "ANNULÉ");
    const voidedInvoices = invoices.filter((i) => i.status === "ANNULÉ");
    const approvedExpenses = expenses.filter((e) => e.approvalStatus === "APPROUVÉ");

    const paymentBreakdown = {};
    activeInvoices.forEach((inv) => {
      (inv.payments || []).forEach((p) => {
        paymentBreakdown[p.method] = (paymentBreakdown[p.method] || 0) + (p.amount || 0);
      });
    });
    creditPayments.forEach((cp) => {
      paymentBreakdown[cp.method] = (paymentBreakdown[cp.method] || 0) + (cp.amount || 0);
    });

    const totalSales = activeInvoices.reduce((s, i) => s + (i.total || 0), 0);
    const totalPaidOnSales = activeInvoices.reduce((s, i) => s + (i.paidAmount || 0), 0);
    const totalCreditCreated = Math.max(0, totalSales - totalPaidOnSales);
    const totalCreditCollected = creditPayments.reduce((s, c) => s + (c.amount || 0), 0);
    const totalRevenue = Object.values(paymentBreakdown).reduce((s, v) => s + v, 0);
    const totalExpenses = approvedExpenses.reduce((s, e) => s + (e.amount || 0), 0);

    const productMap = new Map(products.map((p) => [p.id, p]));
    const marginByProduct = {};
    activeInvoices.forEach((inv) => {
      (inv.items || []).forEach((item) => {
        const prod = productMap.get(item.productId);
        const purchasePrice = prod?.purchasePrice || 0;
        const unitCost = purchasePrice * (item.unitFactor || 1);
        const revenue = (item.quantity || 0) * (item.unitPrice || 0);
        const cost = (item.quantity || 0) * unitCost;
        const margin = revenue - cost;
        if (!marginByProduct[item.productName]) {
          marginByProduct[item.productName] = { productName: item.productName, qty: 0, revenue: 0, cost: 0, margin: 0 };
        }
        marginByProduct[item.productName].qty += item.quantity || 0;
        marginByProduct[item.productName].revenue += revenue;
        marginByProduct[item.productName].cost += cost;
        marginByProduct[item.productName].margin += margin;
      });
    });

    const stockValue = products.reduce((sum, p) => {
      const qty = (p.stockLevels || []).reduce((s, sl) => s + (sl.physical || 0), 0);
      return sum + qty * (p.purchasePrice || 0);
    }, 0);

    return res.json({
      success: true,
      date: dateStr,
      summary: {
        totalSales,
        totalPaidOnSales,
        totalCreditCreated,
        totalCreditCollected,
        totalRevenue,
        totalExpenses,
        netProfit: totalRevenue - totalExpenses,
        invoicesCount: activeInvoices.length,
        voidedCount: voidedInvoices.length,
        movementsCount: movements.length,
        stockValue,
      },
      paymentBreakdown,
      invoices: activeInvoices,
      voidedInvoices,
      creditPayments,
      expenses: approvedExpenses,
      allExpenses: expenses,
      margins: Object.values(marginByProduct).sort((a, b) => b.margin - a.margin),
      movements,
      cashSessions,
    });
  } catch (err) {
    console.error("Daily report error:", err);
    return res.status(500).json({ success: false, message: "Erreur génération rapport journalier", error: err.message });
  }
};
