import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting Grispella database seed...");

  // 1. Seed Company Settings
  await prisma.companySetting.upsert({
    where: { id: "COMPANY-1" },
    update: {},
    create: {
      id: "COMPANY-1",
      name: "GRISPELLA GENERAL TRADING SARL",
      phone: "+253 21 35 00 00 / +253 77 00 00 00",
      email: "contact@grispella.com",
      address: "Zone Industrielle / Boulevard de la République, Djibouti",
      nif: "NIF-DJ-2026-009842",
      currency: "FDJ",
      data: {
        rc: "RC-DJI-2026-B-1142",
        timezone: "UTC+3 (Djibouti)",
      },
    },
  });

  // 2. Seed Depots
  const depots = [
    { id: "DEP-01", name: "Dépôt Principal (Zone Industrielle)", location: "Zone Industrielle", manager: "Mohamed Aden", capacity: "5000 m³" },
    { id: "DEP-02", name: "Dépôt Port de Djibouti", location: "Port de Djibouti", manager: "Hassan Liban", capacity: "3000 m³" },
    { id: "DEP-03", name: "Magasin Central (Vente Comptoir)", location: "Boulevard de la République", manager: "Fathia Omar", capacity: "800 m³" },
  ];

  for (const d of depots) {
    await prisma.depot.upsert({
      where: { id: d.id },
      update: d,
      create: d,
    });
  }

  // 2.5 Seed Roles
  const roles = [
    {
      id: "role_admin",
      name: "admin",
      label: "Administrateur",
      badge: "Accès Total",
      description: "Accès total au système, gestion des utilisateurs, rôles, prix et rapports",
      color: "#10b981",
      icon: "👑",
      defaultPath: "/",
      allowedRoutes: [
        "/", "/pos", "/invoices", "/customers", "/cash-register", "/products",
        "/stock", "/movements", "/receipts", "/deliveries", "/suppliers",
        "/expenses", "/reports", "/audit", "/settings", "/roles"
      ],
      permissions: {
        canAdjustStock: true,
        canEditProducts: true,
        canViewCosts: true,
        canApproveReceipts: true,
        canApproveDeliveries: true,
        canManageSuppliers: true,
        canManageExpenses: true,
        canViewReports: true,
        canViewAudit: true,
        canManageSettings: true,
        canAccessPOS: true,
        canAccessCashRegister: true,
        canVoidInvoices: true,
        canCollectCredit: true,
        canManageRoles: true,
      },
      isSystem: true,
    },
    {
      id: "role_caisse",
      name: "caisse",
      label: "Caisse / Caissier",
      badge: "Ventes & Encaissements",
      description: "Ventes au comptoir, facturation, encaissement crédits et gestion de caisse",
      color: "#3b82f6",
      icon: "🛒",
      defaultPath: "/pos",
      allowedRoutes: ["/", "/pos", "/invoices", "/customers", "/cash-register"],
      permissions: {
        canAdjustStock: false,
        canEditProducts: false,
        canViewCosts: false,
        canApproveReceipts: false,
        canApproveDeliveries: false,
        canManageSuppliers: false,
        canManageExpenses: false,
        canViewReports: false,
        canViewAudit: false,
        canManageSettings: false,
        canAccessPOS: true,
        canAccessCashRegister: true,
        canVoidInvoices: false,
        canCollectCredit: true,
        canManageRoles: false,
      },
      isSystem: true,
    },
    {
      id: "role_resp_stock",
      name: "resp_stock",
      label: "Responsable Stock",
      badge: "Gestion Entrepôt & Logistique",
      description: "Supervision des dépôts, ajustements d'inventaire, réceptions et bons de livraison",
      color: "#f59e0b",
      icon: "🏬",
      defaultPath: "/stock",
      allowedRoutes: ["/", "/products", "/stock", "/movements", "/receipts", "/deliveries", "/suppliers"],
      permissions: {
        canAdjustStock: true,
        canEditProducts: true,
        canViewCosts: false,
        canApproveReceipts: true,
        canApproveDeliveries: true,
        canManageSuppliers: true,
        canManageExpenses: false,
        canViewReports: false,
        canViewAudit: false,
        canManageSettings: false,
        canAccessPOS: false,
        canAccessCashRegister: false,
        canVoidInvoices: false,
        canCollectCredit: false,
        canManageRoles: false,
      },
      isSystem: true,
    },
    {
      id: "role_agent_stock",
      name: "agent_stock",
      label: "Agent Stock",
      badge: "Opérations Entrepôt",
      description: "Saisie des entrées/sorties, scan et préparation des commandes sans modification de prix",
      color: "#8b5cf6",
      icon: "📦",
      defaultPath: "/stock",
      allowedRoutes: ["/", "/products", "/stock", "/movements", "/receipts", "/deliveries"],
      permissions: {
        canAdjustStock: false,
        canEditProducts: false,
        canViewCosts: false,
        canApproveReceipts: false,
        canApproveDeliveries: false,
        canManageSuppliers: false,
        canManageExpenses: false,
        canViewReports: false,
        canViewAudit: false,
        canManageSettings: false,
        canAccessPOS: false,
        canAccessCashRegister: false,
        canVoidInvoices: false,
        canCollectCredit: false,
        canManageRoles: false,
      },
      isSystem: true,
    },
  ];

  for (const r of roles) {
    await prisma.role.upsert({
      where: { name: r.name },
      update: r,
      create: r,
    });
  }

  // 3. Seed Users
  const staff = [
    {
      id: "usr-admin-01",
      customId: "USR-01",
      username: "admin",
      email: "admin@grispella.com",
      password: await bcrypt.hash("password123", 10),
      name: "Abdourahman Hassan",
      role: "admin",
      title: "Directeur Général / Administrateur",
      badge: "Accès Total",
      avatar: "👑",
    },
    {
      id: "usr-caisse-02",
      customId: "USR-02",
      username: "caisse",
      email: "caisse@grispella.com",
      password: await bcrypt.hash("password123", 10),
      name: "Fathia Omar",
      role: "caisse",
      title: "Caissière Principale",
      badge: "Ventes & Caisse",
      avatar: "🛒",
    },
    {
      id: "usr-stock-03",
      customId: "USR-03",
      username: "resp_stock",
      email: "stock@grispella.com",
      password: await bcrypt.hash("password123", 10),
      name: "Mohamed Aden",
      role: "resp_stock",
      title: "Responsable Entrepôt & Stock",
      badge: "Gestion Entrepôt",
      avatar: "🏬",
    },
    {
      id: "usr-agent-04",
      customId: "USR-04",
      username: "agent_stock",
      email: "agent@grispella.com",
      password: await bcrypt.hash("password123", 10),
      name: "Ali Barkhad",
      role: "agent_stock",
      title: "Agent Manutention & Scan",
      badge: "Opérations Entrepôt",
      avatar: "📦",
    },
  ];

  for (const s of staff) {
    await prisma.user.upsert({
      where: { username: s.username },
      update: s,
      create: s,
    });
  }

  // 4. Seed Suppliers
  const suppliers = [
    { id: "FOU-001", name: "Dubai Global Agro Commodities FZE", phone: "+971 4 222 3344", email: "orders@dubaiglobalagro.ae", address: "Dubai, EAU", nif: "AE-98213-DXB", contact: "Tariq Mansoor" },
    { id: "FOU-002", name: "Mombasa Grain Exporters Ltd", phone: "+254 41 234 5678", email: "sales@mombasagrain.co.ke", address: "Mombasa, Kenya", nif: "KE-11029-MBA", contact: "James Mwangi" },
    { id: "FOU-003", name: "Société Industrielle de l'Est Africain", phone: "+253 21 35 11 22", email: "commercial@siea-dj.com", address: "Boulevard de la République, Djibouti", nif: "DJ-4455-SIEA", contact: "Farah Daher" },
  ];

  for (const sup of suppliers) {
    await prisma.supplier.upsert({
      where: { id: sup.id },
      update: sup,
      create: sup,
    });
  }

  // 5. Seed Customers
  const customers = [
    { id: "CLI-000", name: "Client Comptoir / Vente Directe", phone: "—", address: "Djibouti", creditLimit: 0, debtAmount: 0 },
    { id: "CLI-001", name: "Supermarché Al-Baraka", phone: "+253 77 12 34 56", address: "Avenue 13, Quartier 4, Djibouti", creditLimit: 500000, debtAmount: 125000 },
    { id: "CLI-002", name: "Épicerie Centrale Balbala", phone: "+253 77 88 99 00", address: "Balbala PK12, Djibouti", creditLimit: 250000, debtAmount: 45000 },
    { id: "CLI-003", name: "Al-Nour Alimentation Générale", phone: "+253 77 44 55 66", address: "Arhiba, Djibouti", creditLimit: 300000, debtAmount: 0 },
  ];

  for (const c of customers) {
    await prisma.customer.upsert({
      where: { id: c.id },
      update: c,
      create: c,
    });
  }

  // 6. Seed Products
  const products = [
    {
      id: "prod-1",
      customId: "prod-1",
      ref: "ART-1001",
      barcode: "600123456789",
      name: "Huile Végétale Raffinée 5L",
      category: "Alimentaire",
      unitBase: "pièce",
      purchasePrice: 2100,
      stockAlertThreshold: 20,
      saleUnits: [
        { unit: "carton", factor: 4, label: "Carton (4 bidons)", priceGross: 9600, priceRetail: 10400 },
        { unit: "pièce", factor: 1, label: "Bidon 5L", priceGross: 2500, priceRetail: 2700 },
      ],
      stockByDepot: {
        "DEP-01": { physical: 150, reserved: 10, transit: 0 },
        "DEP-02": { physical: 80, reserved: 0, transit: 0 },
        "DEP-03": { physical: 35, reserved: 0, transit: 0 },
      },
    },
    {
      id: "prod-2",
      customId: "prod-2",
      ref: "ART-1002",
      barcode: "600987654321",
      name: "Riz Basmati Super Qualité 25kg",
      category: "Alimentaire",
      unitBase: "sac",
      purchasePrice: 6500,
      stockAlertThreshold: 30,
      saleUnits: [
        { unit: "sac", factor: 1, label: "Sac 25kg", priceGross: 7800, priceRetail: 8200 },
      ],
      stockByDepot: {
        "DEP-01": { physical: 220, reserved: 25, transit: 0 },
        "DEP-02": { physical: 150, reserved: 0, transit: 0 },
        "DEP-03": { physical: 45, reserved: 0, transit: 0 },
      },
    },
    {
      id: "prod-3",
      customId: "prod-3",
      ref: "ART-1003",
      barcode: "600554433221",
      name: "Sucre Blanc Raffiné 50kg",
      category: "Alimentaire",
      unitBase: "sac",
      purchasePrice: 10800,
      stockAlertThreshold: 25,
      saleUnits: [
        { unit: "sac", factor: 1, label: "Sac 50kg", priceGross: 12500, priceRetail: 13200 },
      ],
      stockByDepot: {
        "DEP-01": { physical: 180, reserved: 0, transit: 0 },
        "DEP-02": { physical: 100, reserved: 0, transit: 0 },
        "DEP-03": { physical: 20, reserved: 0, transit: 0 },
      },
    },
    {
      id: "prod-4",
      customId: "prod-4",
      ref: "ART-1004",
      barcode: "600778899001",
      name: "Pâtes Alimentaires Spaghetti 500g",
      category: "Alimentaire",
      unitBase: "pièce",
      purchasePrice: 170,
      stockAlertThreshold: 50,
      saleUnits: [
        { unit: "carton", factor: 24, label: "Carton (24 paquets)", priceGross: 4800, priceRetail: 5200 },
        { unit: "paquet", factor: 1, label: "Paquet 500g", priceGross: 210, priceRetail: 230 },
      ],
      stockByDepot: {
        "DEP-01": { physical: 400, reserved: 40, transit: 0 },
        "DEP-02": { physical: 250, reserved: 0, transit: 0 },
        "DEP-03": { physical: 90, reserved: 0, transit: 0 },
      },
    },
    {
      id: "prod-5",
      customId: "prod-5",
      ref: "ART-1005",
      barcode: "600332211445",
      name: "Lait Concentré Sucré 390g",
      category: "Boissons & Laiterie",
      unitBase: "boîte",
      purchasePrice: 260,
      stockAlertThreshold: 48,
      saleUnits: [
        { unit: "carton", factor: 48, label: "Carton (48 boîtes)", priceGross: 14400, priceRetail: 15300 },
        { unit: "boîte", factor: 1, label: "Boîte 390g", priceGross: 310, priceRetail: 330 },
      ],
      stockByDepot: {
        "DEP-01": { physical: 80, reserved: 0, transit: 0 },
        "DEP-02": { physical: 60, reserved: 0, transit: 0 },
        "DEP-03": { physical: 12, reserved: 0, transit: 0 },
      },
    },
    {
      id: "prod-6",
      customId: "prod-6",
      ref: "ART-1006",
      barcode: "600667788990",
      name: "Savon de Ménage Multiusage (Pack x10)",
      category: "Hygiène",
      unitBase: "pack",
      purchasePrice: 520,
      stockAlertThreshold: 30,
      saleUnits: [
        { unit: "carton", factor: 10, label: "Carton (10 packs)", priceGross: 6500, priceRetail: 7000 },
        { unit: "pack", factor: 1, label: "Pack 10 savons", priceGross: 680, priceRetail: 750 },
      ],
      stockByDepot: {
        "DEP-01": { physical: 95, reserved: 5, transit: 0 },
        "DEP-02": { physical: 40, reserved: 0, transit: 0 },
        "DEP-03": { physical: 18, reserved: 0, transit: 0 },
      },
    },
  ];

  for (const p of products) {
    const createdProd = await prisma.product.upsert({
      where: { ref: p.ref },
      update: p,
      create: p,
    });

    // Populate StockLevel entries
    for (const [depotId, st] of Object.entries(p.stockByDepot)) {
      await prisma.stockLevel.upsert({
        where: {
          productId_depotId: {
            productId: createdProd.id,
            depotId,
          },
        },
        update: {
          physical: st.physical,
          reserved: st.reserved || 0,
          transit: st.transit || 0,
        },
        create: {
          productId: createdProd.id,
          depotId,
          physical: st.physical,
          reserved: st.reserved || 0,
          transit: st.transit || 0,
        },
      });
    }
  }

  // 7. Seed Initial Invoices
  await prisma.invoice.upsert({
    where: { id: "FACT-2026-0001" },
    update: {},
    create: {
      id: "FACT-2026-0001",
      invoiceNumber: "FACT-2026-0001",
      date: new Date(Date.now() - 3600000 * 4),
      customerId: "CLI-001",
      customerName: "Supermarché Al-Baraka",
      depotId: "DEP-01",
      subtotal: 213000,
      discount: 3000,
      total: 210000,
      paidAmount: 185000,
      status: "PARTIEL",
      items: {
        create: [
          { productId: "prod-1", productName: "Huile Végétale Raffinée 5L", unit: "carton", unitFactor: 4, quantity: 10, unitPrice: 9600, total: 96000 },
          { productId: "prod-2", productName: "Riz Basmati Super Qualité 25kg", unit: "sac", unitFactor: 1, quantity: 15, unitPrice: 7800, total: 117000 },
        ],
      },
      payments: {
        create: [
          { method: "Waafi", amount: 150000, reference: "WFI-99120" },
          { method: "Cash", amount: 35000 },
        ],
      },
    },
  });

  await prisma.invoice.upsert({
    where: { id: "FACT-2026-0002" },
    update: {},
    create: {
      id: "FACT-2026-0002",
      invoiceNumber: "FACT-2026-0002",
      date: new Date(Date.now() - 3600000 * 2),
      customerId: "CLI-000",
      customerName: "Client Comptoir / Vente Directe",
      depotId: "DEP-03",
      subtotal: 24000,
      discount: 0,
      total: 24000,
      paidAmount: 24000,
      status: "PAYÉ",
      items: {
        create: [
          { productId: "prod-4", productName: "Pâtes Alimentaires Spaghetti 500g", unit: "carton", unitFactor: 24, quantity: 5, unitPrice: 4800, total: 24000 },
        ],
      },
      payments: {
        create: [
          { method: "Cash", amount: 24000 },
        ],
      },
    },
  });

  // 8. Seed Stock Movements
  const movements = [
    {
      id: "MVT-0001",
      date: new Date(Date.now() - 86400000),
      type: "IN",
      productId: "prod-1",
      productName: "Huile Végétale Raffinée 5L",
      depotId: "DEP-01",
      quantity: 160,
      unit: "pièce",
      documentRef: "REC-2026-001",
      lot: "LOT-2026-A1",
      userName: "Mohamed Aden (Resp. Stock)",
      reason: "Réception conteneur maritime",
    },
    {
      id: "MVT-0002",
      date: new Date(Date.now() - 3600000 * 4),
      type: "OUT",
      productId: "prod-1",
      productName: "Huile Végétale Raffinée 5L",
      depotId: "DEP-01",
      quantity: 40,
      unit: "pièce",
      documentRef: "FACT-2026-0001",
      userName: "Fathia Omar (Caisse)",
      reason: "Vente en gros Supermarché Al-Baraka",
    },
  ];

  for (const m of movements) {
    await prisma.stockMovement.upsert({
      where: { id: m.id },
      update: m,
      create: m,
    });
  }

  // 9. Seed Receipts
  await prisma.receipt.upsert({
    where: { id: "REC-2026-001" },
    update: {},
    create: {
      id: "REC-2026-001",
      supplierId: "FOU-001",
      depotId: "DEP-01",
      invoiceRef: "INV-DXB-9982",
      status: "VALIDÉ",
      totalCost: 1250000,
      createdBy: "Mohamed Aden",
      validatedBy: "Abdourahman Hassan",
      validatedAt: new Date(Date.now() - 86400000),
      items: {
        create: [
          { productId: "prod-1", productName: "Huile Végétale Raffinée 5L", quantity: 200, unit: "pièce", costPrice: 2100, lot: "LOT-2026-A1", expiryDate: "2027-12-31" },
        ],
      },
    },
  });

  // 10. Seed Deliveries
  await prisma.delivery.upsert({
    where: { id: "BL-2026-001" },
    update: {},
    create: {
      id: "BL-2026-001",
      invoiceId: "FACT-2026-0001",
      customerId: "CLI-001",
      customerName: "Supermarché Al-Baraka",
      depotId: "DEP-01",
      driver: "Hassan Liban",
      status: "LIVRÉ",
      note: "Livraison effectuée avec succès au quai de déchargement",
      items: [
        { productName: "Huile Végétale 5L", quantity: 10, unit: "carton" },
        { productName: "Riz Basmati 25kg", quantity: 15, unit: "sac" },
      ],
    },
  });

  // 11. Seed Expenses
  await prisma.expense.upsert({
    where: { id: "EXP-001" },
    update: {},
    create: {
      id: "EXP-001",
      date: new Date(Date.now() - 3600000 * 5),
      category: "Transport",
      beneficiary: "Équipe Déchargeurs Port",
      amount: 15000,
      paymentMethod: "Cash",
      description: "Déchargement conteneur 40 pieds",
      approvalStatus: "APPROUVÉ",
      approvedBy: "Abdourahman Hassan",
    },
  });

  // 12. Seed Audit Log
  await prisma.auditLog.upsert({
    where: { id: "LOG-001" },
    update: {},
    create: {
      id: "LOG-001",
      timestamp: new Date(Date.now() - 86400000),
      userName: "Abdourahman Hassan (admin)",
      action: "SYSTEM_INITIALIZED",
      details: { note: "Initialisation complète de la base de données PostgreSQL Grispella" },
    },
  });

  console.log("✅ Grispella PostgreSQL database successfully seeded!");
}

main()
  .catch((e) => {
    console.error("❌ Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
