# GTCO Stock Tracker - APMC Inward, Shop Stock, Weighing & Sales Platform

> **Domain:** Agricultural Produce Market Committee (APMC)  
> **Target User:** Commission Agent / Arhatiya  
> **Security:** Cross-Device Access Lock (Username: `SHARNU PATIL` / Password: `02161301`)  
> **Architecture:** Master-Driven Ledger (inspired by Paisabhai)  
> **Deployment:** GitHub Pages (Serverless Client-Side Single Page Application)

---

## 🌾 Complete Stock Lifecycle (Unweighed → Weighed Not Sold → Sold)

**GTCO Stock Tracker** cleanly separates **Weighing** from **Selling**, matching real APMC shop operations:

### 1. Stored (Unweighed)
- Farmers deposit unweighed raw bags (`Inward`).
- Assigned dynamic sequential Lot IDs (`U01`, `T01`, `C01`, etc.) and godown locations.

### 2. Weighed (Not Sold — Kept in Shop Stock)
- When a farmer weighs produce on the scale (`⚖️ Weigh`) and decides to wait for better market rates before selling:
  - Choose **"Save as Weighed (Not Sold — Keep in Shop)"**.
  - Displayed in the dedicated **Weighed (Not Sold)** column and in the **Shop Stock & Loose** tab.
  - Any residual loose weight (`kg`) is automatically credited to the **Shop Owner Loose Stock** pool.

### 3. Sold to APMC Buyer + Shop Bill No.
- When the farmer instructs to sell (or when selling Shop Owner converted 50 kg bags):
  - Click **`Sell`**, select the **APMC Buyer**, and enter the **Shop Bill No.** (or leave it blank to enter inline later!).
  - Displays **"Sold to: [Buyer Name]"** and a clickable **Shop Bill No.** badge (or inline editable blank field).
  - Search or use **"Fetch Bill"** by Shop Bill No. anytime to instantly verify the buyer, lot, farmer/owner, and quantity sold.

---

## 🏪 Shop Owner Loose Stock & 50 kg Bag Conversion

- **Credited to Shop Owner:** Residual loose quantities (`kg`) from farmer weighings are pooled and credited to the **Shop Owner** (not individual farmers).
- **Inspect First, Convert to 50 kg Bags:** View all collected loose kg entries per commodity with a live 50 kg conversion preview (`e.g. 229 kg = 4 × 50 kg Bags + 29 kg remaining`), then click **"Convert All (50 kg Bags)"** or convert a custom number of bags.
- **Shop Stock & Sales Tracking:** Converted 50 kg batches (`SL-UD-01`, etc.) appear in **Shop Stock** as `Weighed (Not Sold)` and can be sold to APMC buyers with a Shop Bill No. just like farmer stock.

---

## 🚚 Outward Stock Dispatches & Gate Passes

- Record stock leaving the godown with auto-generated Gate Pass numbers (`OUT-2026-0001`), vehicle/truck number, consignee, and printable Delivery Challan.

---

## 📊 Multi-Sheet Excel Export (SheetJS)

One-click export creates a multi-sheet `.xlsx` workbook containing:
- `Inward_Stock_Ledger`
- `Shop_50kg_Converted_Stock`
- `Shop_Owner_Loose_Pool`
- `Sales_Audit_Ledger`
- `Outward_Dispatches`

---

## 🚀 Live Access
**[https://smpneel0212-commits.github.io/GTCO-STOCK-TRACKEr/](https://smpneel0212-commits.github.io/GTCO-STOCK-TRACKEr/)**
- **Username:** `SHARNU PATIL` *(case-insensitive)*
- **Password:** `02161301`
