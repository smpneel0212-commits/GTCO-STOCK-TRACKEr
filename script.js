/**
 * GTCO Stock Tracker - APMC Agent Ledger & Inventory Platform
 * Master-driven architecture inspired by Paisabhai.
 * Protected with Paisabhai Cross-Device Access Lock (SHARNU PATIL / 02161301).
 *
 * Lifecycle Support:
 * 1. Stored (Unweighed) -> 2. Weighed (Not Sold - Kept in Shop Stock) -> 3. Sold (Buyer + Optional Shop Bill No.)
 * Residual loose stock (kg) is credited to SHOP OWNER and convertible into 50 kg bags in Shop Stock.
 */

(function () {
  'use strict';

  // Authentication configuration matching Paisabhai
  const AUTH_CONFIG = {
    username: 'SHARNU PATIL',
    password: '02161301',
    storageKey: 'gtco_auth_session_v1'
  };

  const STORAGE_KEY = 'gtco_stock_tracker_v4';
  const LEGACY_STORAGE_KEY_V3 = 'gtco_stock_tracker_v3';

  // Standard APMC Master Reference
  const STANDARD_APMC_COMMODITIES = [
    { id: 'comm_ud', code: 'UD', prefix: 'U', name: 'Black Gram', localName: 'Urad', unitKg: 100 },
    { id: 'comm_tr', code: 'TR', prefix: 'T', name: 'Pigeon Pea', localName: 'Toor / Tuvar', unitKg: 50 },
    { id: 'comm_ch', code: 'CH', prefix: 'C', name: 'Bengal Gram', localName: 'Chana', unitKg: 50 },
    { id: 'comm_mg', code: 'MG', prefix: 'M', name: 'Green Gram', localName: 'Moong', unitKg: 50 },
    { id: 'comm_jw', code: 'JW', prefix: 'J', name: 'Sorghum', localName: 'Jowar', unitKg: 50 },
    { id: 'comm_sf', code: 'SF', prefix: 'S', name: 'Safflower', localName: 'Kusub', unitKg: 50 }
  ];

  // Official Mandi Farmers Master List
  const INITIAL_FARMERS = [
    { id: 'f_smpatil', name: 'SMPATIL', mobile: '', village: 'NEELAHALLI', notes: 'Lead farmer' },
    { id: 'f_raju_mankar', name: 'RAJU MANKAR', mobile: '', village: 'NEELAHALLI', notes: '' },
    { id: 'f_baswaraj_sharnaiyya', name: 'BASWARAJ SHARNAIYYA', mobile: '', village: 'NEELAHALLI', notes: '' },
    { id: 'f_anil_pujari', name: 'ANIL PUJARI', mobile: '', village: 'NEELAHALLI', notes: '' },
    { id: 'f_devappa_k', name: 'DEVAPPA K', mobile: '', village: 'NEELAHALLI', notes: '' },
    { id: 'f_beerban_hola', name: 'BEERBAN HOLA', mobile: '', village: 'NEELAHALLI', notes: '' },
    { id: 'f_sharanu_post', name: 'SHARANU POST', mobile: '', village: 'NEELAHALLI', notes: '' },
    { id: 'f_siddu_bamnalli', name: 'SIDDU BAMNALLI', mobile: '', village: 'BAMNALLI', notes: '' },
    { id: 'f_jhangir_saab', name: 'JHANGIR SAAB', mobile: '', village: 'NEELAHALLI', notes: '' },
    { id: 'f_chandamma_byader', name: 'CHANDAMMA BYADER', mobile: '', village: 'NEELAHALLI', notes: '' },
    { id: 'f_shankappa_malagi', name: 'SHANKAPPA MALAGI', mobile: '', village: 'NEELAHALLI', notes: '' },
    { id: 'f_kalappa_madival', name: 'KALAPPA MADIVAL', mobile: '', village: 'NEELAHALLI', notes: '' },
    { id: 'f_jagadevi_patil', name: 'JAGADEVI POLICE PATIL', mobile: '', village: 'NEELAHALLI', notes: '' },
    { id: 'f_marthand_pujari', name: 'MARTHAND PUJARI', mobile: '', village: 'NEELAHALLI', notes: '' },
    { id: 'f_bmpatil', name: 'BMPATIL', mobile: '', village: 'NEELAHALLI', notes: '' },
    { id: 'f_nagappa_ambanna', name: 'NAGAPPA AMBANNA', mobile: '', village: 'NEELAHALLI', notes: '' },
    { id: 'f_baswaraj_devar', name: 'BASWARAJ DEVAR', mobile: '', village: 'KOKNALLI', notes: '' },
    { id: 'f_kashappa_byader', name: 'KASHAPPA BYADER', mobile: '', village: 'NEELAHALLI', notes: '' }
  ];

  const INITIAL_LOCATIONS = [
    { id: 'loc_bay_a', name: 'BAY A', desc: 'Main APMC Floor Godown' },
    { id: 'loc_godown_1', name: 'Godown 1', desc: 'Central Storage Bin' }
  ];

  const INITIAL_BUYERS = [
    { id: 'buyer_mandi', name: 'APMC Mandi Traders', contact: 'Rajesh Kumar', license: 'APMC-KA-2026' },
    { id: 'buyer_shree', name: 'Shree Traders', contact: 'Anand Patil', license: 'APMC-MH-0412' }
  ];

  // Helper to build initial seeded lot with full lifecycle metadata
  function buildSeedData() {
    const soldSpecs = [
      { lotId: 'U01', date: '2026-09-20T10:00', soldAt: '2026-09-20T16:00', farmerId: 'f_smpatil', raw: 11, bags: 11, loose: 0, loc: 'loc_bay_a', rate: 7500 },
      { lotId: 'U02', date: '2026-09-22T09:30', soldAt: '2026-09-22T15:30', farmerId: 'f_raju_mankar', raw: 14, bags: 19, loose: 7, loc: 'loc_godown_1', rate: 7500 },
      { lotId: 'U03', date: '2026-09-22T11:00', soldAt: '', farmerId: 'f_baswaraj_sharnaiyya', raw: 53, bags: 0, loose: 0, loc: 'loc_godown_1', rate: 0, unweighed: true },
      { lotId: 'U04', date: '2026-09-24T09:15', soldAt: '2026-09-24T14:00', farmerId: 'f_smpatil', raw: 16.5, bags: 17, loose: 39, loc: 'loc_godown_1', rate: 7600 },
      { lotId: 'U05', date: '2026-09-24T09:30', soldAt: '2026-09-24T14:30', farmerId: 'f_smpatil', raw: 63, bags: 63, loose: 10, loc: 'loc_godown_1', rate: 7600 },
      { lotId: 'U06', date: '2026-09-24T10:00', soldAt: '2026-09-24T14:45', farmerId: 'f_anil_pujari', raw: 15, bags: 20, loose: 13, loc: 'loc_godown_1', rate: 7600 },
      { lotId: 'U07', date: '2026-09-24T10:15', soldAt: '2026-09-24T15:00', farmerId: 'f_devappa_k', raw: 7, bags: 9, loose: 5, loc: 'loc_godown_1', rate: 7600 },
      { lotId: 'U08', date: '2026-09-24T10:30', soldAt: '2026-09-24T15:15', farmerId: 'f_beerban_hola', raw: 5, bags: 6, loose: 1, loc: 'loc_godown_1', rate: 7600 },
      { lotId: 'U09', date: '2026-09-24T10:45', soldAt: '2026-09-24T15:30', farmerId: 'f_sharanu_post', raw: 7.5, bags: 10, loose: 3, loc: 'loc_godown_1', rate: 7600 },
      { lotId: 'U10', date: '2026-09-24T11:00', soldAt: '2026-09-24T15:45', farmerId: 'f_siddu_bamnalli', raw: 3, bags: 4, loose: 16, loc: 'loc_godown_1', rate: 7600 },
      { lotId: 'U11', date: '2026-09-24T11:15', soldAt: '', farmerId: 'f_jhangir_saab', raw: 6, bags: 0, loose: 0, loc: 'loc_godown_1', rate: 0, unweighed: true },
      { lotId: 'U12', date: '2026-09-24T11:30', soldAt: '2026-09-24T16:00', farmerId: 'f_chandamma_byader', raw: 5, bags: 6, loose: 2, loc: 'loc_godown_1', rate: 7600 },
      { lotId: 'U13', date: '2026-09-24T11:45', soldAt: '2026-09-24T16:15', farmerId: 'f_shankappa_malagi', raw: 14, bags: 18, loose: 18, loc: 'loc_godown_1', rate: 7600 },
      { lotId: 'U14', date: '2026-09-24T12:00', soldAt: '2026-09-24T16:30', farmerId: 'f_kalappa_madival', raw: 9, bags: 11, loose: 13, loc: 'loc_godown_1', rate: 7600 },
      { lotId: 'U15', date: '2026-09-24T12:15', soldAt: '2026-09-24T16:45', farmerId: 'f_jagadevi_patil', raw: 5, bags: 7, loose: 8, loc: 'loc_godown_1', rate: 7600 },
      { lotId: 'U16', date: '2026-09-24T12:30', soldAt: '', farmerId: 'f_marthand_pujari', raw: 18, bags: 0, loose: 0, loc: 'loc_godown_1', rate: 0, unweighed: true },
      { lotId: 'U17', date: '2026-09-24T12:45', soldAt: '2026-09-24T17:00', farmerId: 'f_nagappa_ambanna', raw: 8, bags: 8, loose: 25, loc: 'loc_godown_1', rate: 7600 },
      { lotId: 'U18', date: '2026-09-24T13:00', soldAt: '2026-09-24T17:15', farmerId: 'f_baswaraj_devar', raw: 3, bags: 3, loose: 46, loc: 'loc_godown_1', rate: 7600 },
      { lotId: 'U19', date: '2026-09-24T13:15', soldAt: '2026-09-24T17:30', farmerId: 'f_kashappa_byader', raw: 1, bags: 1, loose: 23, loc: 'loc_godown_1', rate: 7600 }
    ];

    const inwardLots = [];
    const sales = [];

    soldSpecs.forEach((spec, idx) => {
      const payable = (spec.bags * 100 * spec.rate) / 100;
      const isUnweighed = Boolean(spec.unweighed);
      inwardLots.push({
        lotId: spec.lotId,
        arrivalDateTime: spec.date,
        farmerId: spec.farmerId,
        commodityId: 'comm_ud',
        unweighedBags: spec.raw,
        locationId: spec.loc,
        status: isUnweighed ? 'Stored (Unweighed)' : 'Sold',
        weighedBags: spec.bags,
        weighUnitKg: 100,
        residualLooseKg: spec.loose,
        weighedDateTime: isUnweighed ? '' : spec.soldAt,
        buyerId: isUnweighed ? '' : 'buyer_mandi',
        billNumber: '', // Blank space by default matching user CSV
        ratePerQtl: spec.rate,
        totalBuyerPayable: payable,
        soldDateTime: spec.soldAt
      });

      if (!isUnweighed) {
        sales.push({
          id: `sale_seed_${idx + 1}`,
          ownerType: 'farmer',
          lotId: spec.lotId,
          farmerId: spec.farmerId,
          commodityId: 'comm_ud',
          buyerId: 'buyer_mandi',
          billNumber: '', // Blank space by default matching user CSV
          dateTime: spec.soldAt,
          soldBags: spec.bags,
          bagSizeKg: 100,
          residualLooseKg: spec.loose,
          ratePerQtl: spec.rate,
          totalBuyerPayable: payable
        });
      }
    });

    return { inwardLots, sales };
  }

  class MandiApp {
    constructor() {
      this.state = this.loadState();
      this.currentView = 'inward';
      this.currentMasterTab = 'farmers';
      this.filters = {
        text: '',
        farmerId: '',
        commodityId: '',
        buyerId: '',
        locationId: '',
        status: ''
      };
      this.quickAddCallback = null;
      this.isAuthenticated = false;
      this.editingBillKey = null;
    }

    loadState() {
      const savedV4 = localStorage.getItem(STORAGE_KEY);
      if (savedV4) {
        try {
          const parsed = JSON.parse(savedV4);
          if (parsed && Array.isArray(parsed.inwardLots)) {
            if (!parsed.outwardDispatches) parsed.outwardDispatches = [];
            if (!parsed.looseConversions) parsed.looseConversions = [];
            if (!parsed.shopStockLots) parsed.shopStockLots = [];
            return parsed;
          }
        } catch (e) {
          console.error('Failed to parse v4 storage', e);
        }
      }

      // Check legacy v3 storage and migrate without losing any user entries
      const savedV3 = localStorage.getItem(LEGACY_STORAGE_KEY_V3);
      if (savedV3) {
        try {
          const v3 = JSON.parse(savedV3);
          if (v3 && Array.isArray(v3.inwardLots) && v3.inwardLots.length > 0) {
            const migrated = this.migrateV3ToV4(v3);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
            return migrated;
          }
        } catch (e) {
          console.error('Failed to migrate v3 storage', e);
        }
      }

      const seed = buildSeedData();
      const freshState = {
        schemaVersion: 4,
        inwardLots: seed.inwardLots,
        outwardDispatches: [],
        sales: seed.sales,
        looseConversions: [],
        shopStockLots: [],
        masters: {
          farmers: JSON.parse(JSON.stringify(INITIAL_FARMERS)),
          commodities: JSON.parse(JSON.stringify(STANDARD_APMC_COMMODITIES)),
          locations: JSON.parse(JSON.stringify(INITIAL_LOCATIONS)),
          buyers: JSON.parse(JSON.stringify(INITIAL_BUYERS))
        }
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(freshState));
      return freshState;
    }

    migrateV3ToV4(v3) {
      const commodities = (v3.masters && v3.masters.commodities) || STANDARD_APMC_COMMODITIES;
      const oldSales = Array.isArray(v3.sales) ? v3.sales : [];

      const migratedLots = v3.inwardLots.map(lot => {
        const comm = commodities.find(c => c.id === lot.commodityId);
        const unitKg = (comm && comm.unitKg) ? comm.unitKg : 100;
        const sale = oldSales.find(s => s.lotId === lot.lotId);
        const isSold = lot.status === 'Weighed & Sold' || lot.status === 'Sold' || Boolean(sale);

        return {
          lotId: lot.lotId,
          arrivalDateTime: lot.arrivalDateTime || '',
          farmerId: lot.farmerId,
          commodityId: lot.commodityId,
          unweighedBags: lot.unweighedBags,
          locationId: lot.locationId,
          status: isSold ? 'Sold' : (lot.status === 'Weighed (Not Sold)' ? 'Weighed (Not Sold)' : 'Stored (Unweighed)'),
          weighedBags: sale ? sale.soldBags : (lot.weighedBags || 0),
          weighUnitKg: lot.weighUnitKg || unitKg,
          residualLooseKg: sale ? (sale.residualLooseKg || 0) : (lot.residualLooseKg || 0),
          weighedDateTime: lot.weighedDateTime || (sale ? sale.dateTime : ''),
          buyerId: sale ? (sale.buyerId || '') : (lot.buyerId || ''),
          billNumber: sale ? (sale.billNumber || '') : (lot.billNumber || ''),
          ratePerQtl: sale ? (sale.ratePerQtl || 0) : (lot.ratePerQtl || 0),
          totalBuyerPayable: sale ? (sale.totalBuyerPayable || 0) : (lot.totalBuyerPayable || 0),
          soldDateTime: sale ? (sale.dateTime || '') : (lot.soldDateTime || '')
        };
      });

      const migratedSales = oldSales.map((s, idx) => {
        const comm = commodities.find(c => c.id === s.commodityId);
        return {
          id: s.id || `sale_mig_${idx}_${Date.now()}`,
          ownerType: s.ownerType || 'farmer',
          lotId: s.lotId,
          farmerId: s.farmerId,
          commodityId: s.commodityId,
          buyerId: s.buyerId || '',
          billNumber: s.billNumber || '',
          dateTime: s.dateTime || '',
          soldBags: s.soldBags || 0,
          bagSizeKg: s.bagSizeKg || (comm ? comm.unitKg : 100),
          residualLooseKg: s.residualLooseKg || 0,
          ratePerQtl: s.ratePerQtl || 0,
          totalBuyerPayable: s.totalBuyerPayable || 0
        };
      });

      return {
        schemaVersion: 4,
        inwardLots: migratedLots,
        outwardDispatches: v3.outwardDispatches || [],
        sales: migratedSales,
        looseConversions: v3.looseConversions || [],
        shopStockLots: v3.shopStockLots || [],
        masters: v3.masters || {
          farmers: INITIAL_FARMERS,
          commodities: STANDARD_APMC_COMMODITIES,
          locations: INITIAL_LOCATIONS,
          buyers: INITIAL_BUYERS
        }
      };
    }

    saveState() {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    }

    // -------------------------------------------------------------
    // AUTHENTICATION LOGIC (PAISABHAI COMPATIBLE)
    // -------------------------------------------------------------
    checkAuth() {
      const isAuth = localStorage.getItem(AUTH_CONFIG.storageKey) === 'true';
      if (isAuth) {
        this.isAuthenticated = true;
        this.showAppShell();
        this.init();
      } else {
        this.isAuthenticated = false;
        this.showLoginView();
      }
    }

    showLoginView() {
      const loginView = document.getElementById('view-login');
      const appShell = document.getElementById('app-shell');
      if (loginView) loginView.classList.remove('hidden');
      if (appShell) appShell.classList.add('hidden');
      const usernameEl = document.getElementById('login-username');
      if (usernameEl) {
        usernameEl.value = '';
        setTimeout(() => usernameEl.focus(), 150);
      }
      const passEl = document.getElementById('login-password');
      if (passEl) passEl.value = '';
      const errEl = document.getElementById('login-error');
      if (errEl) errEl.classList.add('hidden');
      this.initLucide();
    }

    showAppShell() {
      const loginView = document.getElementById('view-login');
      const appShell = document.getElementById('app-shell');
      if (loginView) loginView.classList.add('hidden');
      if (appShell) appShell.classList.remove('hidden');
      this.initLucide();
    }

    handleLogin(e) {
      if (e) e.preventDefault();
      const userEl = document.getElementById('login-username');
      const passEl = document.getElementById('login-password');
      const errEl = document.getElementById('login-error');
      const errText = document.getElementById('login-error-text');

      const user = userEl ? userEl.value.trim() : '';
      const pass = passEl ? passEl.value.trim() : '';

      if (user.toUpperCase() === AUTH_CONFIG.username.toUpperCase() && pass === AUTH_CONFIG.password) {
        localStorage.setItem(AUTH_CONFIG.storageKey, 'true');
        this.isAuthenticated = true;
        if (errEl) errEl.classList.add('hidden');
        this.showAppShell();
        this.init();
      } else {
        if (errEl) {
          errEl.classList.remove('hidden');
          if (errText) errText.textContent = 'Invalid username or password. Please try again.';
        }
        if (passEl) {
          passEl.value = '';
          passEl.focus();
        }
      }
      this.initLucide();
    }

    logout() {
      localStorage.removeItem(AUTH_CONFIG.storageKey);
      this.isAuthenticated = false;
      this.showLoginView();
    }

    togglePasswordVisibility() {
      const passEl = document.getElementById('login-password');
      const eyeIcon = document.getElementById('eye-icon');
      if (!passEl) return;
      if (passEl.type === 'password') {
        passEl.type = 'text';
        if (eyeIcon) eyeIcon.setAttribute('data-lucide', 'eye-off');
      } else {
        passEl.type = 'password';
        if (eyeIcon) eyeIcon.setAttribute('data-lucide', 'eye');
      }
      this.initLucide();
    }

    // -------------------------------------------------------------
    // INITIALIZATION & NAVIGATION
    // -------------------------------------------------------------
    init() {
      this.populateFilterDropdowns();
      this.renderAll();
      this.initLucide();

      const dtInput = document.getElementById('inward-datetime');
      if (dtInput) dtInput.value = this.getLocalDatetimeNow();
    }

    getLocalDatetimeNow() {
      const now = new Date();
      const offset = now.getTimezoneOffset() * 60000;
      return new Date(now - offset).toISOString().slice(0, 16);
    }

    initLucide() {
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    navigate(viewName) {
      this.currentView = viewName;
      document.querySelectorAll('.view-panel').forEach(p => p.classList.remove('active'));
      document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.mob-nav-tab').forEach(t => t.classList.remove('active'));

      const panel = document.getElementById(`view-${viewName}`);
      const navBtn = document.getElementById(`nav-btn-${viewName}`);
      const mobBtn = document.getElementById(`mob-nav-${viewName}`);

      if (panel) panel.classList.add('active');
      if (navBtn) navBtn.classList.add('active');
      if (mobBtn) mobBtn.classList.add('active');

      this.initLucide();
    }

    switchMasterTab(tabName) {
      this.currentMasterTab = tabName;
      document.querySelectorAll('.master-panel').forEach(p => p.classList.add('hidden'));
      document.querySelectorAll('.master-subtab').forEach(t => t.classList.remove('active'));

      const targetPanel = document.getElementById(`master-panel-${tabName}`);
      const targetTab = document.getElementById(`master-tab-${tabName}`);

      if (targetPanel) targetPanel.classList.remove('hidden');
      if (targetTab) targetTab.classList.add('active');

      this.initLucide();
    }

    openModal(id) {
      const modal = document.getElementById(id);
      if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('show');
        this.initLucide();
      }
    }

    closeModal(id) {
      const modal = document.getElementById(id);
      if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('show');
      }
    }

    // -------------------------------------------------------------
    // MASTER MANAGEMENT (FARMERS, COMMODITIES, LOCATIONS, BUYERS)
    // -------------------------------------------------------------
    openFarmerModal(isQuickAdd = false) {
      document.getElementById('form-master-farmer').reset();
      document.getElementById('farmer-edit-id').value = '';
      document.getElementById('modal-farmer-title').textContent = 'Add New Farmer';
      this.quickAddCallback = isQuickAdd ? 'farmer' : null;
      this.openModal('modal-farmer');
    }

    editFarmer(id) {
      const farmer = this.state.masters.farmers.find(f => f.id === id);
      if (!farmer) return;
      document.getElementById('farmer-edit-id').value = farmer.id;
      document.getElementById('farmer-input-name').value = farmer.name;
      document.getElementById('farmer-input-mobile').value = farmer.mobile || '';
      document.getElementById('farmer-input-village').value = farmer.village || '';
      document.getElementById('farmer-input-notes').value = farmer.notes || '';
      document.getElementById('modal-farmer-title').textContent = 'Edit Farmer';
      this.openModal('modal-farmer');
    }

    handleSaveFarmer(e) {
      e.preventDefault();
      const id = document.getElementById('farmer-edit-id').value || `farmer_${Date.now()}`;
      const name = document.getElementById('farmer-input-name').value.trim();
      const mobile = document.getElementById('farmer-input-mobile').value.trim();
      const village = document.getElementById('farmer-input-village').value.trim();
      const notes = document.getElementById('farmer-input-notes').value.trim();

      const existingIndex = this.state.masters.farmers.findIndex(f => f.id === id);
      const farmerObj = { id, name, mobile, village, notes };

      if (existingIndex >= 0) {
        this.state.masters.farmers[existingIndex] = farmerObj;
      } else {
        this.state.masters.farmers.push(farmerObj);
      }

      this.saveState();
      this.closeModal('modal-farmer');
      this.populateFilterDropdowns();
      this.populateInwardDropdowns();
      this.renderAll();

      if (this.quickAddCallback === 'farmer') {
        const select = document.getElementById('inward-farmer');
        if (select) select.value = id;
        this.quickAddCallback = null;
      }
    }

    deleteFarmer(id) {
      const farmer = this.state.masters.farmers.find(f => f.id === id);
      if (!farmer) return;
      const count = this.state.inwardLots.filter(l => l.farmerId === id).length;
      if (count > 0 && !confirm(`Farmer "${farmer.name}" has ${count} associated lot(s). Delete anyway?`)) {
        return;
      }
      this.state.masters.farmers = this.state.masters.farmers.filter(f => f.id !== id);
      this.saveState();
      this.populateFilterDropdowns();
      this.populateInwardDropdowns();
      this.renderAll();
    }

    openCommodityModal(isQuickAdd = false) {
      document.getElementById('form-master-commodity').reset();
      document.getElementById('commodity-edit-id').value = '';
      document.getElementById('commodity-input-unit').value = '50';
      document.getElementById('modal-commodity-title').textContent = 'Add New Commodity';
      this.quickAddCallback = isQuickAdd ? 'commodity' : null;
      this.openModal('modal-commodity');
    }

    editCommodity(id) {
      const comm = this.state.masters.commodities.find(c => c.id === id);
      if (!comm) return;
      document.getElementById('commodity-edit-id').value = comm.id;
      document.getElementById('commodity-input-code').value = comm.code;
      document.getElementById('commodity-input-prefix').value = comm.prefix;
      document.getElementById('commodity-input-name').value = comm.name;
      document.getElementById('commodity-input-local').value = comm.localName || '';
      document.getElementById('commodity-input-unit').value = comm.unitKg || 50;
      document.getElementById('modal-commodity-title').textContent = 'Edit Commodity';
      this.openModal('modal-commodity');
    }

    handleSaveCommodity(e) {
      e.preventDefault();
      const id = document.getElementById('commodity-edit-id').value || `comm_${Date.now()}`;
      const code = document.getElementById('commodity-input-code').value.trim().toUpperCase();
      const prefix = document.getElementById('commodity-input-prefix').value.trim().toUpperCase();
      const name = document.getElementById('commodity-input-name').value.trim();
      const localName = document.getElementById('commodity-input-local').value.trim();
      const unitKg = parseFloat(document.getElementById('commodity-input-unit').value) || 50;

      const existingIndex = this.state.masters.commodities.findIndex(c => c.id === id);
      const commObj = { id, code, prefix, name, localName, unitKg };

      if (existingIndex >= 0) {
        this.state.masters.commodities[existingIndex] = commObj;
      } else {
        this.state.masters.commodities.push(commObj);
      }

      this.saveState();
      this.closeModal('modal-commodity');
      this.populateFilterDropdowns();
      this.populateInwardDropdowns();
      this.renderAll();

      if (this.quickAddCallback === 'commodity') {
        const select = document.getElementById('inward-commodity');
        if (select) {
          select.value = id;
          this.updateInwardLotPreview();
        }
        this.quickAddCallback = null;
      }
    }

    deleteCommodity(id) {
      const comm = this.state.masters.commodities.find(c => c.id === id);
      if (!comm) return;
      const count = this.state.inwardLots.filter(l => l.commodityId === id).length;
      if (count > 0 && !confirm(`Commodity "${comm.name}" has ${count} registered lot(s). Delete anyway?`)) {
        return;
      }
      this.state.masters.commodities = this.state.masters.commodities.filter(c => c.id !== id);
      this.saveState();
      this.populateFilterDropdowns();
      this.populateInwardDropdowns();
      this.renderAll();
    }

    populateDefaultAPMCCommodities() {
      STANDARD_APMC_COMMODITIES.forEach(c => {
        if (!this.state.masters.commodities.some(item => item.code === c.code)) {
          this.state.masters.commodities.push({ ...c });
        }
      });
      this.saveState();
      this.populateFilterDropdowns();
      this.populateInwardDropdowns();
      this.renderAll();
    }

    openLocationModal(isQuickAdd = false) {
      document.getElementById('form-master-location').reset();
      document.getElementById('location-edit-id').value = '';
      document.getElementById('modal-location-title').textContent = 'Add Storage Location';
      this.quickAddCallback = isQuickAdd ? 'location' : null;
      this.openModal('modal-location');
    }

    editLocation(id) {
      const loc = this.state.masters.locations.find(l => l.id === id);
      if (!loc) return;
      document.getElementById('location-edit-id').value = loc.id;
      document.getElementById('location-input-name').value = loc.name;
      document.getElementById('location-input-desc').value = loc.desc || '';
      document.getElementById('modal-location-title').textContent = 'Edit Storage Location';
      this.openModal('modal-location');
    }

    handleSaveLocation(e) {
      e.preventDefault();
      const id = document.getElementById('location-edit-id').value || `loc_${Date.now()}`;
      const name = document.getElementById('location-input-name').value.trim();
      const desc = document.getElementById('location-input-desc').value.trim();

      const existingIndex = this.state.masters.locations.findIndex(l => l.id === id);
      const locObj = { id, name, desc };

      if (existingIndex >= 0) {
        this.state.masters.locations[existingIndex] = locObj;
      } else {
        this.state.masters.locations.push(locObj);
      }

      this.saveState();
      this.closeModal('modal-location');
      this.populateFilterDropdowns();
      this.populateInwardDropdowns();
      this.renderAll();

      if (this.quickAddCallback === 'location') {
        const select = document.getElementById('inward-location');
        if (select) select.value = id;
        this.quickAddCallback = null;
      }
    }

    deleteLocation(id) {
      const loc = this.state.masters.locations.find(l => l.id === id);
      if (!loc) return;
      this.state.masters.locations = this.state.masters.locations.filter(l => l.id !== id);
      this.saveState();
      this.populateFilterDropdowns();
      this.populateInwardDropdowns();
      this.renderAll();
    }

    openBuyerModal(isQuickAdd = false) {
      document.getElementById('form-master-buyer').reset();
      document.getElementById('buyer-edit-id').value = '';
      document.getElementById('modal-buyer-title').textContent = 'Add Buyer / Trader';
      this.quickAddCallback = isQuickAdd ? 'buyer' : null;
      this.openModal('modal-buyer');
    }

    editBuyer(id) {
      const buyer = this.state.masters.buyers.find(b => b.id === id);
      if (!buyer) return;
      document.getElementById('buyer-edit-id').value = buyer.id;
      document.getElementById('buyer-input-name').value = buyer.name;
      document.getElementById('buyer-input-contact').value = buyer.contact || '';
      document.getElementById('buyer-input-license').value = buyer.license || '';
      document.getElementById('modal-buyer-title').textContent = 'Edit Buyer';
      this.openModal('modal-buyer');
    }

    handleSaveBuyer(e) {
      e.preventDefault();
      const id = document.getElementById('buyer-edit-id').value || `buyer_${Date.now()}`;
      const name = document.getElementById('buyer-input-name').value.trim();
      const contact = document.getElementById('buyer-input-contact').value.trim();
      const license = document.getElementById('buyer-input-license').value.trim();

      const existingIndex = this.state.masters.buyers.findIndex(b => b.id === id);
      const buyerObj = { id, name, contact, license };

      if (existingIndex >= 0) {
        this.state.masters.buyers[existingIndex] = buyerObj;
      } else {
        this.state.masters.buyers.push(buyerObj);
      }

      this.saveState();
      this.closeModal('modal-buyer');
      this.populateFilterDropdowns();
      this.populateBuyerDropdown('sell-buyer');
      this.renderAll();

      if (this.quickAddCallback === 'buyer') {
        const select = document.getElementById('sell-buyer');
        if (select) select.value = id;
        this.quickAddCallback = null;
      }
    }

    deleteBuyer(id) {
      const buyer = this.state.masters.buyers.find(b => b.id === id);
      if (!buyer) return;
      this.state.masters.buyers = this.state.masters.buyers.filter(b => b.id !== id);
      this.saveState();
      this.populateFilterDropdowns();
      this.populateBuyerDropdown('sell-buyer');
      this.renderAll();
    }

    // -------------------------------------------------------------
    // SEQUENCE GENERATORS & STOCK HELPERS
    // -------------------------------------------------------------
    getNextLotId(commodityId) {
      const comm = this.state.masters.commodities.find(c => c.id === commodityId);
      const prefix = comm && comm.prefix ? comm.prefix : 'U';
      let maxNum = 0;
      this.state.inwardLots.forEach(lot => {
        if (lot.lotId && lot.lotId.startsWith(prefix)) {
          const num = parseInt(lot.lotId.slice(prefix.length), 10);
          if (!isNaN(num) && num > maxNum) maxNum = num;
        }
      });
      return `${prefix}${(maxNum + 1).toString().padStart(2, '0')}`;
    }

    getNextShopLotId(commodityId) {
      const comm = this.state.masters.commodities.find(c => c.id === commodityId);
      const code = comm && comm.code ? comm.code : 'GEN';
      const prefix = `SL-${code}-`;
      let maxNum = 0;
      (this.state.shopStockLots || []).forEach(sl => {
        if (sl.shopLotId && sl.shopLotId.startsWith(prefix)) {
          const num = parseInt(sl.shopLotId.slice(prefix.length), 10);
          if (!isNaN(num) && num > maxNum) maxNum = num;
        }
      });
      return `${prefix}${(maxNum + 1).toString().padStart(2, '0')}`;
    }

    getNextGatePassNumber() {
      const year = new Date().getFullYear();
      let maxSeq = 0;
      (this.state.outwardDispatches || []).forEach(o => {
        const match = o.gatePassNo && o.gatePassNo.match(/OUT-\d+-(\d+)/);
        if (match) {
          const seq = parseInt(match[1], 10);
          if (seq > maxSeq) maxSeq = seq;
        }
      });
      return `OUT-${year}-${(maxSeq + 1).toString().padStart(4, '0')}`;
    }

    getLotOutwardBags(lotId) {
      return (this.state.outwardDispatches || [])
        .filter(o => o.lotId === lotId)
        .reduce((sum, o) => sum + (parseFloat(o.bags) || 0), 0);
    }

    getLotAvailableBags(lotId) {
      const lot = this.state.inwardLots.find(l => l.lotId === lotId);
      if (!lot) return 0;
      const baseBags = (lot.status === 'Weighed (Not Sold)' || lot.status === 'Sold') && lot.weighedBags > 0
        ? lot.weighedBags
        : lot.unweighedBags;
      return Math.max(0, baseBags - this.getLotOutwardBags(lotId));
    }

    // Shop Owner Loose Stock Summary per Commodity (in kgs -> 50 kg bags)
    getLoosePoolByCommodity() {
      const pool = {};

      // Sum residual loose from all weighed/sold farmer lots (credited to Shop Owner)
      this.state.inwardLots.forEach(lot => {
        if ((lot.status === 'Weighed (Not Sold)' || lot.status === 'Sold') && (lot.residualLooseKg || 0) > 0) {
          if (!pool[lot.commodityId]) {
            pool[lot.commodityId] = { commodityId: lot.commodityId, totalCollectedKg: 0, totalConvertedKg: 0 };
          }
          pool[lot.commodityId].totalCollectedKg += parseFloat(lot.residualLooseKg) || 0;
        }
      });

      // Subtract conversions into 50 kg bags
      (this.state.looseConversions || []).forEach(conv => {
        if (!pool[conv.commodityId]) {
          pool[conv.commodityId] = { commodityId: conv.commodityId, totalCollectedKg: 0, totalConvertedKg: 0 };
        }
        pool[conv.commodityId].totalConvertedKg += parseFloat(conv.kgUsed) || 0;
      });

      Object.values(pool).forEach(entry => {
        entry.totalCollectedKg = Math.round(entry.totalCollectedKg * 100) / 100;
        entry.totalConvertedKg = Math.round(entry.totalConvertedKg * 100) / 100;
        entry.availableKg = Math.max(0, Math.round((entry.totalCollectedKg - entry.totalConvertedKg) * 100) / 100);
        entry.convertible50KgBags = Math.floor(entry.availableKg / 50);
        entry.remainingAfterConvKg = Math.round((entry.availableKg % 50) * 100) / 100;
      });

      return pool;
    }

    // -------------------------------------------------------------
    // DROPDOWN POPULATORS
    // -------------------------------------------------------------
    populateFilterDropdowns() {
      const farmerSelect = document.getElementById('filter-farmer');
      const currentFarmer = farmerSelect.value;
      farmerSelect.innerHTML = `<option value="">👤 All Farmers (${this.state.masters.farmers.length})</option>` +
        this.state.masters.farmers.map(f => `<option value="${f.id}">${this.escape(f.name)} (${f.village || ''})</option>`).join('');
      farmerSelect.value = currentFarmer;

      const commSelect = document.getElementById('filter-commodity');
      const currentComm = commSelect.value;
      commSelect.innerHTML = `<option value="">🌾 All Commodities</option>` +
        this.state.masters.commodities.map(c => `<option value="${c.id}">${this.escape(c.name)} (${c.localName || c.code})</option>`).join('');
      commSelect.value = currentComm;

      const buyerSelect = document.getElementById('filter-buyer');
      if (buyerSelect) {
        const currentBuyer = buyerSelect.value;
        buyerSelect.innerHTML = `<option value="">🤝 All Buyers (${this.state.masters.buyers.length})</option>` +
          this.state.masters.buyers.map(b => `<option value="${b.id}">${this.escape(b.name)}</option>`).join('');
        buyerSelect.value = currentBuyer;
      }

      const locSelect = document.getElementById('filter-location');
      const currentLoc = locSelect.value;
      locSelect.innerHTML = `<option value="">📍 All Locations</option>` +
        this.state.masters.locations.map(l => `<option value="${l.id}">${this.escape(l.name)}</option>`).join('');
      locSelect.value = currentLoc;
    }

    populateInwardDropdowns() {
      const farmerSelect = document.getElementById('inward-farmer');
      farmerSelect.innerHTML = `<option value="" disabled selected>-- Select Farmer --</option>` +
        this.state.masters.farmers.map(f => `<option value="${f.id}">${this.escape(f.name)} ${f.village ? `(${f.village})` : ''}</option>`).join('');

      const commSelect = document.getElementById('inward-commodity');
      commSelect.innerHTML = `<option value="" disabled selected>-- Select Commodity --</option>` +
        this.state.masters.commodities.map(c => `<option value="${c.id}">${this.escape(c.name)} [${c.localName || c.code}] - ${c.unitKg}kg</option>`).join('');
      const uradComm = this.state.masters.commodities.find(c => c.code === 'UD');
      if (uradComm) commSelect.value = uradComm.id;

      const locSelect = document.getElementById('inward-location');
      locSelect.innerHTML = `<option value="" disabled selected>-- Select Location --</option>` +
        this.state.masters.locations.map(l => `<option value="${l.id}">${this.escape(l.name)}</option>`).join('');
      if (this.state.masters.locations.length > 0) locSelect.value = this.state.masters.locations[0].id;
    }

    populateBuyerDropdown(selectId = 'sell-buyer') {
      const buyerSelect = document.getElementById(selectId);
      if (!buyerSelect) return;
      buyerSelect.innerHTML = `<option value="" disabled selected>-- Select APMC Buyer --</option>` +
        this.state.masters.buyers.map(b => `<option value="${b.id}">${this.escape(b.name)}</option>`).join('');
    }

    updateInwardLotPreview() {
      const commId = document.getElementById('inward-commodity').value;
      const preview = document.getElementById('inward-lot-preview');
      preview.value = commId ? this.getNextLotId(commId) : 'Select Commodity';
    }

    // -------------------------------------------------------------
    // INWARD ENTRY SUBMISSION
    // -------------------------------------------------------------
    openNewInwardModal() {
      this.populateInwardDropdowns();
      document.getElementById('inward-datetime').value = this.getLocalDatetimeNow();
      this.openModal('modal-inward');
      this.updateInwardLotPreview();
    }

    handleInwardSubmit(e) {
      e.preventDefault();
      const farmerId = document.getElementById('inward-farmer').value;
      const commodityId = document.getElementById('inward-commodity').value;
      const unweighedBags = parseFloat(document.getElementById('inward-bags').value);
      const arrivalDateTime = document.getElementById('inward-datetime').value;
      const locationId = document.getElementById('inward-location').value;

      if (!farmerId || !commodityId || !locationId || isNaN(unweighedBags) || unweighedBags <= 0) {
        alert('Please fill all mandatory fields properly.');
        return;
      }

      const comm = this.state.masters.commodities.find(c => c.id === commodityId);
      const lotId = this.getNextLotId(commodityId);
      const lotRecord = {
        lotId,
        farmerId,
        commodityId,
        unweighedBags,
        arrivalDateTime,
        locationId,
        status: 'Stored (Unweighed)',
        weighedBags: 0,
        weighUnitKg: comm ? comm.unitKg : 50,
        residualLooseKg: 0,
        weighedDateTime: '',
        buyerId: '',
        billNumber: '',
        ratePerQtl: 0,
        totalBuyerPayable: 0,
        soldDateTime: ''
      };

      this.state.inwardLots.unshift(lotRecord);
      this.saveState();
      this.closeModal('modal-inward');
      document.getElementById('form-inward').reset();
      this.renderAll();
      this.navigate('inward');
    }

    // -------------------------------------------------------------
    // WEIGHING WORKFLOW (SAVE AS WEIGHED NOT SOLD, OR WEIGH & SELL)
    // -------------------------------------------------------------
    openWeighModal(lotId) {
      const lot = this.state.inwardLots.find(l => l.lotId === lotId);
      if (!lot) return;

      const farmer = this.state.masters.farmers.find(f => f.id === lot.farmerId) || { name: 'Unknown' };
      const comm = this.state.masters.commodities.find(c => c.id === lot.commodityId) || { name: 'Unknown', unitKg: 50 };

      document.getElementById('weigh-lot-id').value = lot.lotId;
      document.getElementById('weigh-display-lot').textContent = lot.lotId;
      document.getElementById('weigh-display-farmer').textContent = farmer.name;
      document.getElementById('weigh-display-commodity').textContent = `${comm.name} (${comm.localName || comm.code})`;
      document.getElementById('weigh-display-rawbags').textContent = `${lot.unweighedBags} raw bags`;

      const defaultUnit = comm.unitKg === 100 ? '100' : '50';
      document.getElementById('weigh-unit-kg').value = defaultUnit;
      document.getElementById('weigh-unit-label').textContent = defaultUnit;
      document.getElementById('weigh-datetime').value = this.getLocalDatetimeNow();

      const unitKg = parseInt(defaultUnit, 10);
      const estBags = Math.floor(lot.unweighedBags);
      document.getElementById('weigh-input-total-kg').value = estBags * unitKg;
      document.getElementById('weigh-input-bags').value = estBags;
      document.getElementById('weigh-input-loose').value = 0;

      this.updateWeighCalculations();
      this.openModal('modal-weigh');
    }

    handleWeighUnitChange() {
      const unitKg = parseInt(document.getElementById('weigh-unit-kg').value, 10) || 50;
      document.getElementById('weigh-unit-label').textContent = unitKg;
      this.handleWeighTotalChange();
    }

    handleWeighTotalChange() {
      const unitKg = parseInt(document.getElementById('weigh-unit-kg').value, 10) || 50;
      const totalKg = parseFloat(document.getElementById('weigh-input-total-kg').value);
      if (!isNaN(totalKg) && totalKg >= 0) {
        const bags = Math.floor(totalKg / unitKg);
        const loose = Math.round((totalKg % unitKg) * 100) / 100;
        document.getElementById('weigh-input-bags').value = bags;
        document.getElementById('weigh-input-loose').value = loose;
      }
      this.updateWeighCalculations();
    }

    handleWeighBagOrLooseChange() {
      const unitKg = parseInt(document.getElementById('weigh-unit-kg').value, 10) || 50;
      const bags = parseInt(document.getElementById('weigh-input-bags').value, 10) || 0;
      const loose = parseFloat(document.getElementById('weigh-input-loose').value) || 0;
      document.getElementById('weigh-input-total-kg').value = (bags * unitKg) + loose;
      this.updateWeighCalculations();
    }

    updateWeighCalculations() {
      const unitKg = parseInt(document.getElementById('weigh-unit-kg').value, 10) || 50;
      const bags = parseInt(document.getElementById('weigh-input-bags').value, 10) || 0;
      const loose = parseFloat(document.getElementById('weigh-input-loose').value) || 0;
      const wholeKg = bags * unitKg;
      const totalKg = wholeKg + loose;

      document.getElementById('weigh-live-calc-text').textContent =
        `Yield: ${bags} Whole Bags (${wholeKg} kg) + ${loose} kg Loose = ${totalKg} kg Total Net (${(totalKg / 100).toFixed(2)} Qtl)`;
      document.getElementById('weigh-loose-notice-kg').textContent = `${loose} kg`;
    }

    handleWeighSubmit(e, sellImmediately = false) {
      if (e) e.preventDefault();
      const lotId = document.getElementById('weigh-lot-id').value;
      const lot = this.state.inwardLots.find(l => l.lotId === lotId);
      if (!lot) return;

      const unitKg = parseInt(document.getElementById('weigh-unit-kg').value, 10) || 50;
      const weighedBags = parseInt(document.getElementById('weigh-input-bags').value, 10);
      const residualLooseKg = parseFloat(document.getElementById('weigh-input-loose').value);
      const weighedDateTime = document.getElementById('weigh-datetime').value;

      if (isNaN(weighedBags) || weighedBags < 0 || isNaN(residualLooseKg) || residualLooseKg < 0) {
        alert('Please enter valid bag and loose weights.');
        return;
      }

      lot.weighedBags = weighedBags;
      lot.weighUnitKg = unitKg;
      lot.residualLooseKg = residualLooseKg;
      lot.weighedDateTime = weighedDateTime;
      lot.status = 'Weighed (Not Sold)';

      this.saveState();
      this.closeModal('modal-weigh');
      this.renderAll();

      if (sellImmediately) {
        this.openSellModal('farmer', lot.lotId);
      }
    }

    // -------------------------------------------------------------
    // SELLING WORKFLOW (FARMER WEIGHED LOTS & SHOP 50KG LOTS)
    // -------------------------------------------------------------
    openSellModal(targetType, targetId) {
      this.populateBuyerDropdown('sell-buyer');
      document.getElementById('sell-target-type').value = targetType;
      document.getElementById('sell-target-id').value = targetId;

      let displayLot = '';
      let displayOwner = '';
      let commodityId = '';
      let bags = 0;
      let unitKg = 50;
      let existingBuyerId = '';
      let existingBill = '';
      let existingRate = 7600;
      let existingDate = this.getLocalDatetimeNow();
      let isEdit = false;

      if (targetType === 'farmer') {
        const lot = this.state.inwardLots.find(l => l.lotId === targetId);
        if (!lot) return;
        const farmer = this.state.masters.farmers.find(f => f.id === lot.farmerId) || { name: 'Unknown' };
        displayLot = lot.lotId;
        displayOwner = farmer.name;
        commodityId = lot.commodityId;
        bags = lot.weighedBags || Math.floor(lot.unweighedBags);
        unitKg = lot.weighUnitKg || 100;
        isEdit = lot.status === 'Sold';
        existingBuyerId = lot.buyerId || '';
        existingBill = lot.billNumber || '';
        existingRate = lot.ratePerQtl || 7600;
        if (lot.soldDateTime) existingDate = lot.soldDateTime.slice(0, 16);
      } else {
        const shopLot = (this.state.shopStockLots || []).find(sl => sl.id === targetId);
        if (!shopLot) return;
        displayLot = shopLot.shopLotId;
        displayOwner = 'SHOP OWNER (50kg Loose Conv.)';
        commodityId = shopLot.commodityId;
        bags = shopLot.bags;
        unitKg = shopLot.bagSizeKg || 50;
        isEdit = shopLot.status === 'Sold';
        existingBuyerId = shopLot.buyerId || '';
        existingBill = shopLot.billNumber || '';
        existingRate = shopLot.ratePerQtl || 7600;
        if (shopLot.soldDateTime) existingDate = shopLot.soldDateTime.slice(0, 16);
      }

      const comm = this.state.masters.commodities.find(c => c.id === commodityId) || { name: 'Unknown' };

      document.getElementById('sell-modal-title').textContent = isEdit
        ? `Update Sale & Shop Bill (${displayLot})`
        : `Sell Weighed Stock to Buyer (${displayLot})`;
      document.getElementById('sell-display-lot').textContent = displayLot;
      document.getElementById('sell-display-owner').textContent = displayOwner;
      document.getElementById('sell-display-commodity').textContent = comm.name;
      document.getElementById('sell-display-qty').textContent = `${bags} Bags (${bags * unitKg} kg)`;

      const buyerEl = document.getElementById('sell-buyer');
      if (existingBuyerId) {
        buyerEl.value = existingBuyerId;
      } else if (this.state.masters.buyers.length > 0) {
        buyerEl.value = '';
      }
      document.getElementById('sell-bill-number').value = existingBill;
      document.getElementById('sell-datetime').value = existingDate;
      document.getElementById('sell-rate').value = existingRate;

      this.updateSellAmountPreview();
      this.openModal('modal-sell');
    }

    updateSellAmountPreview() {
      const targetType = document.getElementById('sell-target-type').value;
      const targetId = document.getElementById('sell-target-id').value;
      const rate = parseFloat(document.getElementById('sell-rate').value) || 0;

      let totalKg = 0;
      if (targetType === 'farmer') {
        const lot = this.state.inwardLots.find(l => l.lotId === targetId);
        if (lot) totalKg = (lot.weighedBags || 0) * (lot.weighUnitKg || 100);
      } else {
        const sl = (this.state.shopStockLots || []).find(s => s.id === targetId);
        if (sl) totalKg = sl.bags * (sl.bagSizeKg || 50);
      }

      const payable = (totalKg * rate) / 100;
      document.getElementById('sell-buyer-amount').value =
        `₹ ${payable.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }

    handleSellSubmit(e) {
      e.preventDefault();
      const targetType = document.getElementById('sell-target-type').value;
      const targetId = document.getElementById('sell-target-id').value;
      const buyerId = document.getElementById('sell-buyer').value;
      const billNumber = document.getElementById('sell-bill-number').value.trim();
      const soldDateTime = document.getElementById('sell-datetime').value;
      const ratePerQtl = parseFloat(document.getElementById('sell-rate').value) || 0;

      if (!buyerId) {
        alert('Please select which APMC buyer purchased this stock.');
        return;
      }

      let saleRecord = null;

      if (targetType === 'farmer') {
        const lot = this.state.inwardLots.find(l => l.lotId === targetId);
        if (!lot) return;

        const unitKg = lot.weighUnitKg || 100;
        const bags = lot.weighedBags || 0;
        const totalBuyerPayable = (bags * unitKg * ratePerQtl) / 100;

        lot.status = 'Sold';
        lot.buyerId = buyerId;
        lot.billNumber = billNumber;
        lot.ratePerQtl = ratePerQtl;
        lot.totalBuyerPayable = totalBuyerPayable;
        lot.soldDateTime = soldDateTime;

        // Update or insert corresponding sale record
        const existingSale = this.state.sales.find(s => s.ownerType === 'farmer' && s.lotId === lot.lotId);
        if (existingSale) {
          existingSale.buyerId = buyerId;
          existingSale.billNumber = billNumber;
          existingSale.dateTime = soldDateTime;
          existingSale.soldBags = bags;
          existingSale.bagSizeKg = unitKg;
          existingSale.residualLooseKg = lot.residualLooseKg || 0;
          existingSale.ratePerQtl = ratePerQtl;
          existingSale.totalBuyerPayable = totalBuyerPayable;
          saleRecord = existingSale;
        } else {
          saleRecord = {
            id: `sale_${Date.now()}`,
            ownerType: 'farmer',
            lotId: lot.lotId,
            farmerId: lot.farmerId,
            commodityId: lot.commodityId,
            buyerId,
            billNumber,
            dateTime: soldDateTime,
            soldBags: bags,
            bagSizeKg: unitKg,
            residualLooseKg: lot.residualLooseKg || 0,
            ratePerQtl,
            totalBuyerPayable
          };
          this.state.sales.unshift(saleRecord);
        }
      } else {
        const shopLot = (this.state.shopStockLots || []).find(sl => sl.id === targetId);
        if (!shopLot) return;

        const unitKg = shopLot.bagSizeKg || 50;
        const bags = shopLot.bags;
        const totalBuyerPayable = (bags * unitKg * ratePerQtl) / 100;

        shopLot.status = 'Sold';
        shopLot.buyerId = buyerId;
        shopLot.billNumber = billNumber;
        shopLot.ratePerQtl = ratePerQtl;
        shopLot.totalBuyerPayable = totalBuyerPayable;
        shopLot.soldDateTime = soldDateTime;

        const existingSale = this.state.sales.find(s => s.ownerType === 'shop' && s.shopLotRefId === shopLot.id);
        if (existingSale) {
          existingSale.buyerId = buyerId;
          existingSale.billNumber = billNumber;
          existingSale.dateTime = soldDateTime;
          existingSale.ratePerQtl = ratePerQtl;
          existingSale.totalBuyerPayable = totalBuyerPayable;
          saleRecord = existingSale;
        } else {
          saleRecord = {
            id: `sale_shop_${Date.now()}`,
            ownerType: 'shop',
            shopLotRefId: shopLot.id,
            lotId: shopLot.shopLotId,
            farmerId: '',
            commodityId: shopLot.commodityId,
            buyerId,
            billNumber,
            dateTime: soldDateTime,
            soldBags: bags,
            bagSizeKg: unitKg,
            residualLooseKg: 0,
            ratePerQtl,
            totalBuyerPayable
          };
          this.state.sales.unshift(saleRecord);
        }
      }

      this.saveState();
      this.closeModal('modal-sell');
      this.renderAll();
      if (saleRecord) this.showInvoiceSlip(saleRecord);
    }

    // -------------------------------------------------------------
    // INLINE SHOP BILL NUMBER EDITING & DIRECT BILL FETCH
    // -------------------------------------------------------------
    startEditBill(billKey) {
      this.editingBillKey = billKey;
      this.renderAll();
      setTimeout(() => {
        const inp = document.getElementById(`inline-bill-input-${billKey}`);
        if (inp) inp.focus();
      }, 40);
    }

    cancelEditBill() {
      this.editingBillKey = null;
      this.renderAll();
    }

    saveInlineBill(targetType, targetId, inputId) {
      const inp = document.getElementById(inputId);
      if (!inp) return;
      const newBill = inp.value.trim();

      if (targetType === 'farmer') {
        const lot = this.state.inwardLots.find(l => l.lotId === targetId);
        if (lot) lot.billNumber = newBill;
        const sale = this.state.sales.find(s => s.ownerType === 'farmer' && s.lotId === targetId);
        if (sale) sale.billNumber = newBill;
      } else if (targetType === 'shop') {
        const sl = (this.state.shopStockLots || []).find(s => s.id === targetId);
        if (sl) sl.billNumber = newBill;
        const sale = this.state.sales.find(s => s.ownerType === 'shop' && s.shopLotRefId === targetId);
        if (sale) sale.billNumber = newBill;
      } else if (targetType === 'sale') {
        const sale = this.state.sales.find(s => s.id === targetId);
        if (sale) {
          sale.billNumber = newBill;
          if (sale.ownerType === 'farmer') {
            const lot = this.state.inwardLots.find(l => l.lotId === sale.lotId);
            if (lot) lot.billNumber = newBill;
          } else {
            const sl = (this.state.shopStockLots || []).find(s => s.id === sale.shopLotRefId);
            if (sl) sl.billNumber = newBill;
          }
        }
      }

      this.editingBillKey = null;
      this.saveState();
      this.renderAll();
    }

    handleBillLookup(e) {
      if (e) e.preventDefault();
      const query = (document.getElementById('bill-lookup-input').value || '').trim().toLowerCase();
      if (!query) return;

      const match = this.state.sales.find(s => (s.billNumber || '').toLowerCase() === query)
        || this.state.sales.find(s => (s.billNumber || '').toLowerCase().includes(query));

      if (!match) {
        alert(`No sold record found with Shop Bill Number matching "${query}".`);
        return;
      }

      this.showInvoiceSlip(match);
    }

    fetchByBillNumber(billNumber) {
      const match = this.state.sales.find(s => s.billNumber === billNumber);
      if (match) this.showInvoiceSlip(match);
    }

    openBillByTarget(targetType, targetId) {
      let match = null;
      if (targetType === 'farmer') {
        match = this.state.sales.find(s => s.ownerType === 'farmer' && s.lotId === targetId);
      } else if (targetType === 'shop') {
        match = this.state.sales.find(s => s.ownerType === 'shop' && s.shopLotRefId === targetId);
      } else if (targetType === 'sale') {
        match = this.state.sales.find(s => s.id === targetId);
      }
      if (match) this.showInvoiceSlip(match);
    }

    renderBillCell(billNumber, targetType, targetId, keyPrefix) {
      const billKey = `${keyPrefix}_${targetId}`;
      const inputId = `inline-bill-input-${billKey}`;
      const isEmpty = !billNumber || billNumber.trim() === '';
      const isEditing = this.editingBillKey === billKey || isEmpty;

      if (isEditing) {
        return `
          <div class="inline-flex items-center gap-1">
            <input type="text" id="${inputId}" value="${this.escape(billNumber || '')}"
              placeholder="Enter Bill #"
              onkeydown="if(event.key==='Enter'){event.preventDefault(); app.saveInlineBill('${targetType}','${targetId}','${inputId}');}"
              class="bill-input-inline">
            <button type="button" onclick="app.saveInlineBill('${targetType}','${targetId}','${inputId}')" title="Save Bill #"
              class="p-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold">
              <i data-lucide="check" class="w-3 h-3"></i>
            </button>
            ${!isEmpty ? `
              <button type="button" onclick="app.cancelEditBill()" title="Cancel"
                class="p-1 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 text-[10px]">
                <i data-lucide="x" class="w-3 h-3"></i>
              </button>
            ` : ''}
          </div>
        `;
      }

      return `
        <div class="inline-flex items-center gap-1">
          <button type="button" onclick="app.openBillByTarget('${targetType}', '${targetId}')" title="Click to verify Buyer & Bill Slip"
            class="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 border border-blue-200 font-mono font-bold text-xs text-blue-800 transition">
            ${this.escape(billNumber)}
          </button>
          <button type="button" onclick="app.startEditBill('${billKey}')" title="Edit Bill #"
            class="p-1 text-slate-400 hover:text-slate-700">
            <i data-lucide="pencil" class="w-3 h-3"></i>
          </button>
        </div>
      `;
    }

    // -------------------------------------------------------------
    // SHOP OWNER LOOSE STOCK CONVERSION TO 50 KG BAGS
    // -------------------------------------------------------------
    convertLooseTo50KgBags(commodityId, convertAll = true) {
      const pool = this.getLoosePoolByCommodity()[commodityId];
      if (!pool || pool.convertible50KgBags <= 0) {
        alert('Not enough loose stock (need at least 50 kg) to convert into a 50 kg bag.');
        return;
      }

      let bagsToConvert = pool.convertible50KgBags;
      if (!convertAll) {
        const customInput = document.getElementById(`conv-bags-input-${commodityId}`);
        bagsToConvert = customInput ? parseInt(customInput.value, 10) : pool.convertible50KgBags;
      }

      if (isNaN(bagsToConvert) || bagsToConvert <= 0 || bagsToConvert > pool.convertible50KgBags) {
        alert(`Please enter between 1 and ${pool.convertible50KgBags} bags (50 kg each).`);
        return;
      }

      const kgUsed = bagsToConvert * 50;
      const now = this.getLocalDatetimeNow();
      const shopLotId = this.getNextShopLotId(commodityId);
      const shopLotRecordId = `shoplot_${Date.now()}`;

      if (!this.state.looseConversions) this.state.looseConversions = [];
      if (!this.state.shopStockLots) this.state.shopStockLots = [];

      this.state.looseConversions.unshift({
        id: `conv_${Date.now()}`,
        dateTime: now,
        commodityId,
        bagsConverted: bagsToConvert,
        bagSizeKg: 50,
        kgUsed,
        shopLotId
      });

      this.state.shopStockLots.unshift({
        id: shopLotRecordId,
        shopLotId,
        dateTime: now,
        commodityId,
        bags: bagsToConvert,
        bagSizeKg: 50,
        totalKg: kgUsed,
        status: 'Weighed (Not Sold)',
        buyerId: '',
        billNumber: '',
        ratePerQtl: 0,
        totalBuyerPayable: 0,
        soldDateTime: ''
      });

      this.saveState();
      this.renderAll();
    }

    // -------------------------------------------------------------
    // OUTWARD STOCK DISPATCH WORKFLOW
    // -------------------------------------------------------------
    openNewOutwardModal(preselectedLotId = '') {
      const select = document.getElementById('outward-lot-id');
      const lotsWithStock = this.state.inwardLots.filter(l => this.getLotAvailableBags(l.lotId) > 0);

      if (lotsWithStock.length === 0) {
        alert('No stock available in godown to dispatch. Record an Inward arrival first.');
        return;
      }

      select.innerHTML = `<option value="" disabled ${!preselectedLotId ? 'selected' : ''}>-- Select Available Lot --</option>` +
        lotsWithStock.map(l => {
          const farmer = this.state.masters.farmers.find(f => f.id === l.farmerId) || { name: 'Unknown' };
          const comm = this.state.masters.commodities.find(c => c.id === l.commodityId) || { name: 'Unknown' };
          const avail = this.getLotAvailableBags(l.lotId);
          return `<option value="${l.lotId}" ${l.lotId === preselectedLotId ? 'selected' : ''}>Lot ${l.lotId} - ${farmer.name} (${comm.name}) - ${avail} Bags in Store</option>`;
        }).join('');

      document.getElementById('outward-gatepass').value = this.getNextGatePassNumber();
      document.getElementById('outward-datetime').value = this.getLocalDatetimeNow();
      document.getElementById('outward-bags').value = '';
      document.getElementById('outward-receiver').value = '';
      document.getElementById('outward-vehicle').value = '';
      document.getElementById('outward-notes').value = '';

      this.handleOutwardLotSelect();
      this.openModal('modal-outward');
    }

    handleOutwardLotSelect() {
      const lotId = document.getElementById('outward-lot-id').value;
      const lot = this.state.inwardLots.find(l => l.lotId === lotId);
      const infoBox = document.getElementById('outward-lot-info-box');

      if (!lot) {
        if (infoBox) infoBox.classList.add('hidden');
        return;
      }

      const farmer = this.state.masters.farmers.find(f => f.id === lot.farmerId) || { name: 'Unknown' };
      const comm = this.state.masters.commodities.find(c => c.id === lot.commodityId) || { name: 'Unknown' };
      const avail = this.getLotAvailableBags(lot.lotId);

      document.getElementById('outward-info-farmer').textContent = farmer.name;
      document.getElementById('outward-info-commodity').textContent = comm.name;
      document.getElementById('outward-info-available').textContent = `${avail} Bags`;

      const bagsInput = document.getElementById('outward-bags');
      bagsInput.max = avail;
      bagsInput.placeholder = `Max ${avail} bags`;

      if (infoBox) infoBox.classList.remove('hidden');
    }

    handleOutwardSubmit(e) {
      e.preventDefault();
      const lotId = document.getElementById('outward-lot-id').value;
      const lot = this.state.inwardLots.find(l => l.lotId === lotId);
      if (!lot) return;

      const avail = this.getLotAvailableBags(lotId);
      const bags = parseFloat(document.getElementById('outward-bags').value);

      if (isNaN(bags) || bags <= 0) {
        alert('Please enter a valid number of outward bags.');
        return;
      }

      if (bags > avail) {
        alert(`Cannot dispatch ${bags} bags. Only ${avail} bags available in Lot ${lotId}.`);
        return;
      }

      const gatePassNo = document.getElementById('outward-gatepass').value.trim();
      const dateTime = document.getElementById('outward-datetime').value;
      const type = document.getElementById('outward-type').value;
      const receiver = document.getElementById('outward-receiver').value.trim();
      const vehicleNo = document.getElementById('outward-vehicle').value.trim();
      const notes = document.getElementById('outward-notes').value.trim();

      const outwardRecord = {
        id: `out_${Date.now()}`,
        gatePassNo,
        dateTime,
        lotId,
        farmerId: lot.farmerId,
        commodityId: lot.commodityId,
        bags,
        type,
        receiver,
        vehicleNo,
        notes
      };

      if (!this.state.outwardDispatches) this.state.outwardDispatches = [];
      this.state.outwardDispatches.unshift(outwardRecord);

      this.saveState();
      this.closeModal('modal-outward');
      this.renderAll();
      this.showOutwardSlip(outwardRecord);
    }

    showOutwardSlip(outward) {
      const farmer = this.state.masters.farmers.find(f => f.id === outward.farmerId) || { name: 'Unknown' };
      const comm = this.state.masters.commodities.find(c => c.id === outward.commodityId) || { name: 'Unknown' };

      const html = `
        <div class="text-center pb-3 border-b border-dashed border-slate-300">
          <h2 class="text-base font-extrabold text-amber-800">GTCO AGRO COMMODITY GODOWN</h2>
          <p class="text-[11px] text-slate-500">APMC Market Yard - Main Gate Store & Godown</p>
          <div class="inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-100 text-amber-900 border border-amber-300">
            Official Outward Gate Pass / Delivery Challan
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2 text-[11px]">
          <div><strong class="text-slate-500">Gate Pass #:</strong> <span class="font-mono font-bold text-amber-800">${outward.gatePassNo}</span></div>
          <div class="text-right"><strong class="text-slate-500">Date:</strong> ${this.formatDateTime(outward.dateTime)}</div>
          <div><strong class="text-slate-500">Source Lot ID:</strong> <span class="lot-badge">${outward.lotId}</span></div>
          <div class="text-right"><strong class="text-slate-500">Dispatch Purpose:</strong> <span class="font-bold">${outward.type}</span></div>
          <div><strong class="text-slate-500">Farmer:</strong> <span class="font-bold">${this.escape(farmer.name)}</span></div>
          <div class="text-right"><strong class="text-slate-500">Commodity:</strong> ${this.escape(comm.name)} (${comm.localName || comm.code})</div>
          <div><strong class="text-slate-500">Dispatched To:</strong> <span class="font-bold text-slate-900">${this.escape(outward.receiver)}</span></div>
          <div class="text-right"><strong class="text-slate-500">Vehicle / Truck #:</strong> <span class="font-mono font-bold uppercase">${this.escape(outward.vehicleNo)}</span></div>
        </div>

        <div class="my-3 p-3 bg-amber-50 border border-amber-200 rounded-xl text-center">
          <div class="text-[11px] font-bold text-amber-900 uppercase">Total Produce Dispatched</div>
          <div class="text-2xl font-extrabold text-amber-950 font-mono my-0.5">${outward.bags} Bags</div>
          <div class="text-[11px] text-slate-600 font-semibold">${comm.name} • Standard Mandi Packing</div>
        </div>

        ${outward.notes ? `<div class="p-2 rounded-lg bg-slate-100 text-[11px] text-slate-600"><strong>Driver/Notes:</strong> ${this.escape(outward.notes)}</div>` : ''}

        <div class="pt-6 grid grid-cols-2 text-center text-[10px] text-slate-500">
          <div>
            <div class="border-t border-slate-300 w-32 mx-auto pt-1 font-bold">Godown Clerk / In-Charge</div>
          </div>
          <div>
            <div class="border-t border-slate-300 w-32 mx-auto pt-1 font-bold">Driver / Receiver Signature</div>
          </div>
        </div>
      `;

      document.getElementById('outward-slip-print-area').innerHTML = html;
      this.openModal('modal-outward-slip');
    }

    showOutwardSlipById(id) {
      const outward = (this.state.outwardDispatches || []).find(o => o.id === id);
      if (outward) this.showOutwardSlip(outward);
    }

    // -------------------------------------------------------------
    // INVOICE / BILL VERIFICATION SLIP
    // -------------------------------------------------------------
    showInvoiceSlipBySaleId(saleId) {
      const sale = this.state.sales.find(s => s.id === saleId);
      if (sale) this.showInvoiceSlip(sale);
    }

    showInvoiceSlipByLot(lotId) {
      const sale = this.state.sales.find(s => s.ownerType === 'farmer' && s.lotId === lotId);
      if (sale) this.showInvoiceSlip(sale);
    }

    showInvoiceSlip(sale) {
      const isShopSale = sale.ownerType === 'shop';
      const farmer = isShopSale
        ? { name: 'SHOP OWNER (Loose Conv.)', village: 'APMC Shop Stock' }
        : (this.state.masters.farmers.find(f => f.id === sale.farmerId) || { name: 'Unknown', village: '' });
      const buyer = this.state.masters.buyers.find(b => b.id === sale.buyerId) || { name: 'Not Assigned' };
      const comm = this.state.masters.commodities.find(c => c.id === sale.commodityId) || { name: 'Unknown', unitKg: 100 };
      const unitKg = sale.bagSizeKg || comm.unitKg || 100;
      const wholeKg = sale.soldBags * unitKg;
      const looseKg = sale.residualLooseKg || 0;
      const totalKg = wholeKg + looseKg;

      const html = `
        <div class="text-center pb-3 border-b border-dashed border-slate-300">
          <h2 class="text-base font-extrabold text-brand-800">GTCO AGRO COMMODITY TRADING CO.</h2>
          <p class="text-[11px] text-slate-500">APMC Commission Agent / Arhatiya - Shop No. 14</p>
          <div class="inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-200 text-slate-800">
            Sauda Chitthi / APMC Sale & Bill Verification
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2 text-[11px]">
          <div><strong class="text-slate-500">Shop Bill No.:</strong> <span class="font-mono font-bold text-blue-700">${sale.billNumber ? this.escape(sale.billNumber) : 'BLANK (Not Entered)'}</span></div>
          <div class="text-right"><strong class="text-slate-500">Sale Date:</strong> ${this.formatDateTime(sale.dateTime)}</div>
          <div><strong class="text-slate-500">Sold To (Buyer):</strong> <span class="font-bold text-emerald-800">${this.escape(buyer.name)}</span></div>
          <div class="text-right"><strong class="text-slate-500">Lot ID:</strong> <span class="${isShopSale ? 'shop-lot-badge' : 'lot-badge'}">${this.escape(sale.lotId)}</span></div>
          <div><strong class="text-slate-500">Seller / Owner:</strong> <span class="font-bold">${this.escape(farmer.name)}</span> ${farmer.village ? `(${this.escape(farmer.village)})` : ''}</div>
          <div class="text-right"><strong class="text-slate-500">Commodity:</strong> ${this.escape(comm.name)} (${comm.localName || comm.code})</div>
        </div>

        <table class="w-full text-left border-collapse text-[11px] my-2">
          <thead>
            <tr class="bg-slate-100 border-b border-slate-200 font-bold text-slate-700">
              <th class="p-1.5">Description</th>
              <th class="p-1.5 text-right">Bags (${unitKg} kg)</th>
              <th class="p-1.5 text-right">Weight</th>
              <th class="p-1.5 text-right">Rate/Qtl</th>
              <th class="p-1.5 text-right">Buyer Payable</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr>
              <td class="p-1.5 font-bold">Sold Whole Bags</td>
              <td class="p-1.5 text-right font-bold">${sale.soldBags} Bags</td>
              <td class="p-1.5 text-right font-mono">${wholeKg} kg</td>
              <td class="p-1.5 text-right">₹ ${sale.ratePerQtl || 0}</td>
              <td class="p-1.5 text-right font-mono font-bold text-brand-700">₹ ${(sale.totalBuyerPayable || 0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
            </tr>
            ${looseKg > 0 ? `
            <tr class="bg-amber-50 text-amber-900">
              <td class="p-1.5 font-bold">Residual Loose Stock</td>
              <td class="p-1.5 text-right">Excluded from Buyer</td>
              <td class="p-1.5 text-right font-mono font-bold">${looseKg} kg</td>
              <td class="p-1.5 text-right">--</td>
              <td class="p-1.5 text-right font-bold">Credited to SHOP OWNER</td>
            </tr>` : ''}
            <tr class="border-t-2 border-slate-900 font-bold bg-slate-100">
              <td class="p-1.5">Net Total</td>
              <td class="p-1.5 text-right">${sale.soldBags} Bags${looseKg > 0 ? ` + ${looseKg} kg` : ''}</td>
              <td class="p-1.5 text-right font-mono">${totalKg} kg (${(totalKg / 100).toFixed(2)} Qtl)</td>
              <td class="p-1.5 text-right">Buyer Net</td>
              <td class="p-1.5 text-right font-mono text-brand-800 text-xs">₹ ${(sale.totalBuyerPayable || 0).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
            </tr>
          </tbody>
        </table>

        <div class="p-2 rounded-xl bg-slate-100 text-[10px] text-slate-600 leading-tight">
          <strong>Shop Audit:</strong> Sold to <strong>${this.escape(buyer.name)}</strong>.
          ${looseKg > 0 ? `Residual loose (${looseKg} kg) is credited to the <strong>Shop Owner Loose Stock</strong> pool.` : ''}
        </div>
      `;

      document.getElementById('invoice-print-area').innerHTML = html;
      this.openModal('modal-invoice');
    }

    // -------------------------------------------------------------
    // SEARCH & FILTER ENGINE
    // -------------------------------------------------------------
    handleFilterChange() {
      this.filters.text = (document.getElementById('filter-search-text').value || '').toLowerCase().trim();
      this.filters.farmerId = document.getElementById('filter-farmer').value;
      this.filters.commodityId = document.getElementById('filter-commodity').value;
      const buyerEl = document.getElementById('filter-buyer');
      this.filters.buyerId = buyerEl ? buyerEl.value : '';
      this.filters.locationId = document.getElementById('filter-location').value;
      this.filters.status = document.getElementById('filter-status').value;

      const hasActive = Boolean(
        this.filters.text || this.filters.farmerId || this.filters.commodityId ||
        this.filters.buyerId || this.filters.locationId || this.filters.status
      );
      const indicator = document.getElementById('active-filter-indicator');
      if (indicator) {
        indicator.classList.toggle('hidden', !hasActive);
      }

      this.renderAll();
    }

    resetFilters() {
      document.getElementById('filter-search-text').value = '';
      document.getElementById('filter-farmer').value = '';
      document.getElementById('filter-commodity').value = '';
      const buyerEl = document.getElementById('filter-buyer');
      if (buyerEl) buyerEl.value = '';
      document.getElementById('filter-location').value = '';
      document.getElementById('filter-status').value = '';
      this.handleFilterChange();
    }

    matchesFilter(item, type) {
      const f = this.filters;
      const farmerId = item.farmerId || '';
      const commodityId = item.commodityId || '';
      const buyerId = item.buyerId || '';

      if (f.farmerId && farmerId !== f.farmerId) return false;
      if (f.commodityId && commodityId !== f.commodityId) return false;
      if (f.buyerId && buyerId !== f.buyerId) return false;

      if (type === 'lot') {
        if (f.locationId && item.locationId !== f.locationId) return false;
        if (f.status && item.status !== f.status) return false;
      } else if (type === 'shopLot') {
        if (f.status && item.status !== f.status) return false;
      }

      if (f.text) {
        const farmer = this.state.masters.farmers.find(it => it.id === farmerId);
        const comm = this.state.masters.commodities.find(it => it.id === commodityId);
        const buyer = this.state.masters.buyers.find(it => it.id === buyerId);
        const farmerName = farmer ? `${farmer.name} ${farmer.village || ''}`.toLowerCase() : (type === 'shopLot' || item.ownerType === 'shop' ? 'shop owner' : '');
        const commName = comm ? `${comm.name} ${comm.localName || ''} ${comm.code}`.toLowerCase() : '';
        const buyerName = buyer ? buyer.name.toLowerCase() : '';
        const lotId = (item.lotId || item.shopLotId || '').toLowerCase();
        const billNo = (item.billNumber || '').toLowerCase();

        let extraMatch = false;
        if (type === 'lot') {
          const loc = this.state.masters.locations.find(it => it.id === item.locationId);
          const locName = loc ? loc.name.toLowerCase() : '';
          extraMatch = locName.includes(f.text);
        } else if (type === 'outward') {
          const gatePass = (item.gatePassNo || '').toLowerCase();
          const vehicle = (item.vehicleNo || '').toLowerCase();
          const receiver = (item.receiver || '').toLowerCase();
          extraMatch = gatePass.includes(f.text) || vehicle.includes(f.text) || receiver.includes(f.text);
        }

        const matches = farmerName.includes(f.text) || commName.includes(f.text) || buyerName.includes(f.text) ||
                        lotId.includes(f.text) || billNo.includes(f.text) || extraMatch;
        if (!matches) return false;
      }

      return true;
    }

    // -------------------------------------------------------------
    // RENDER FUNCTIONS
    // -------------------------------------------------------------
    renderAll() {
      this.renderKPIs();
      this.renderInwardTable();
      this.renderShopStockView();
      this.renderOutwardTable();
      this.renderSalesTable();
      this.renderMasterFarmers();
      this.renderMasterCommodities();
      this.renderMasterLocations();
      this.renderMasterBuyers();
      this.initLucide();
    }

    renderKPIs() {
      const filteredLots = this.state.inwardLots.filter(l => this.matchesFilter(l, 'lot'));
      const filteredShopLots = (this.state.shopStockLots || []).filter(sl => this.matchesFilter(sl, 'shopLot'));
      const filteredOutwards = (this.state.outwardDispatches || []).filter(o => this.matchesFilter(o, 'outward'));
      const filteredSales = this.state.sales.filter(s => this.matchesFilter(s, 'sale'));

      let totalInwardBags = 0;
      let unweighedRawBags = 0;
      let farmerWeighedUnsoldBags = 0;
      let farmerWeighedUnsoldLots = 0;

      filteredLots.forEach(l => {
        totalInwardBags += l.unweighedBags;
        if (l.status === 'Stored (Unweighed)') {
          unweighedRawBags += l.unweighedBags;
        } else if (l.status === 'Weighed (Not Sold)') {
          farmerWeighedUnsoldBags += (l.weighedBags || 0);
          farmerWeighedUnsoldLots++;
        }
      });

      let shopConvertedUnsoldBags = 0;
      let shopConvertedUnsoldLots = 0;
      filteredShopLots.forEach(sl => {
        if (sl.status === 'Weighed (Not Sold)') {
          shopConvertedUnsoldBags += (sl.bags || 0);
          shopConvertedUnsoldLots++;
        }
      });

      let totalOutwardBags = 0;
      filteredOutwards.forEach(o => {
        totalOutwardBags += (parseFloat(o.bags) || 0);
      });

      let totalSoldBags = 0;
      filteredSales.forEach(s => {
        totalSoldBags += (s.soldBags || 0);
      });

      const pool = this.getLoosePoolByCommodity();
      let totalLooseAvailableKg = 0;
      let totalConvertible50Kg = 0;
      Object.values(pool).forEach(entry => {
        if (this.filters.commodityId && entry.commodityId !== this.filters.commodityId) return;
        totalLooseAvailableKg += entry.availableKg;
        totalConvertible50Kg += entry.convertible50KgBags;
      });
      const remAfterConv = Math.round((totalLooseAvailableKg % 50) * 100) / 100;

      document.getElementById('kpi-unweighed-bags').textContent = unweighedRawBags;
      document.getElementById('kpi-inward-total-sub').textContent = `${totalInwardBags} inward • ${totalOutwardBags} outward`;

      document.getElementById('kpi-weighed-unsold-bags').textContent = farmerWeighedUnsoldBags + shopConvertedUnsoldBags;
      document.getElementById('kpi-weighed-unsold-sub').textContent = `${farmerWeighedUnsoldBags} farmer + ${shopConvertedUnsoldBags} shop (50kg)`;

      document.getElementById('kpi-sold-bags').textContent = totalSoldBags;
      document.getElementById('kpi-sold-bills-sub').textContent = `${filteredSales.length} commercial sale(s)`;

      document.getElementById('kpi-loose-kg').textContent = totalLooseAvailableKg;
      document.getElementById('kpi-loose-conv-sub').textContent = `${totalConvertible50Kg} × 50kg convertible (+${remAfterConv}kg)`;

      document.getElementById('badge-inward-count').textContent = this.state.inwardLots.length;
      document.getElementById('badge-shopstock-count').textContent =
        this.state.inwardLots.filter(l => l.status === 'Weighed (Not Sold)').length +
        (this.state.shopStockLots || []).filter(sl => sl.status === 'Weighed (Not Sold)').length;
      document.getElementById('badge-outward-count').textContent = (this.state.outwardDispatches || []).length;
      document.getElementById('badge-sales-count').textContent = this.state.sales.length;

      document.getElementById('badge-master-farmers').textContent = this.state.masters.farmers.length;
      document.getElementById('badge-master-commodities').textContent = this.state.masters.commodities.length;
      document.getElementById('badge-master-locations').textContent = this.state.masters.locations.length;
      document.getElementById('badge-master-buyers').textContent = this.state.masters.buyers.length;
    }

    renderInwardTable() {
      const tbody = document.getElementById('inward-table-body');
      const filtered = this.state.inwardLots.filter(l => this.matchesFilter(l, 'lot'));

      if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="10" class="text-center py-10 text-slate-400">No matching lots found.</td></tr>`;
        return;
      }

      tbody.innerHTML = filtered.map(lot => {
        const farmer = this.state.masters.farmers.find(f => f.id === lot.farmerId) || { name: 'Unknown', village: '' };
        const comm = this.state.masters.commodities.find(c => c.id === lot.commodityId) || { name: 'Unknown', localName: '', unitKg: 100 };
        const loc = this.state.masters.locations.find(l => l.id === lot.locationId) || { name: 'Unknown' };
        const buyer = lot.buyerId ? (this.state.masters.buyers.find(b => b.id === lot.buyerId) || { name: 'Unknown Buyer' }) : null;

        const outwardBags = this.getLotOutwardBags(lot.lotId);
        const inStockBags = this.getLotAvailableBags(lot.lotId);
        const unitKg = lot.weighUnitKg || comm.unitKg || 100;

        // Column 6: Weighed (Not Sold)
        let weighedNotSoldHtml = `<span class="text-slate-300 text-xs">--</span>`;
        if (lot.status === 'Weighed (Not Sold)') {
          weighedNotSoldHtml = `
            <div class="inline-flex flex-col items-center">
              <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-900 border border-indigo-200">
                ${lot.weighedBags} Bags (${lot.weighedBags * unitKg} kg)
              </span>
              <span class="text-[10px] text-indigo-600 font-semibold mt-0.5">In Shop Stock</span>
            </div>
          `;
        }

        // Column 7: Sold Status & Buyer
        let soldBuyerHtml = '';
        if (lot.status === 'Sold') {
          soldBuyerHtml = `
            <div class="flex flex-col">
              <span class="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800">
                <i data-lucide="check-circle-2" class="w-3.5 h-3.5 text-emerald-600"></i>
                Sold to: ${buyer ? this.escape(buyer.name) : 'Buyer'}
              </span>
              <span class="text-[10px] text-slate-500 font-mono">${lot.weighedBags} Bags (${unitKg}kg)${lot.residualLooseKg > 0 ? ` • +${lot.residualLooseKg}kg loose→Shop` : ''}</span>
            </div>
          `;
        } else if (lot.status === 'Weighed (Not Sold)') {
          soldBuyerHtml = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">Weighed — Not Sold</span>`;
        } else {
          soldBuyerHtml = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">Stored (Unweighed)</span>`;
        }

        // Column 8: Shop Bill No.
        const billHtml = lot.status === 'Sold'
          ? this.renderBillCell(lot.billNumber || '', 'farmer', lot.lotId, 'inw')
          : `<span class="text-slate-300 text-xs">--</span>`;

        // Column 10: Actions
        let actionHtml = '';
        if (lot.status === 'Stored (Unweighed)') {
          actionHtml += `
            <button onclick="app.openWeighModal('${lot.lotId}')" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition">
              <i data-lucide="scale" class="w-3 h-3"></i> Weigh
            </button>
          `;
        } else if (lot.status === 'Weighed (Not Sold)') {
          actionHtml += `
            <button onclick="app.openSellModal('farmer', '${lot.lotId}')" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition">
              <i data-lucide="indian-rupee" class="w-3 h-3"></i> Sell
            </button>
          `;
        } else {
          actionHtml += `
            <button onclick="app.openSellModal('farmer', '${lot.lotId}')" title="Change Buyer / Bill #" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition">
              <i data-lucide="edit-3" class="w-3 h-3"></i>
            </button>
            <button onclick="app.showInvoiceSlipByLot('${lot.lotId}')" title="Print / View Sale Slip" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 font-bold text-xs transition">
              <i data-lucide="receipt" class="w-3 h-3"></i>
            </button>
          `;
        }

        if (inStockBags > 0) {
          actionHtml += `
            <button onclick="app.openNewOutwardModal('${lot.lotId}')" title="Dispatch Outward" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs transition">
              <i data-lucide="truck" class="w-3 h-3"></i>
            </button>
          `;
        }

        return `
          <tr class="hover:bg-slate-50/80 transition">
            <td class="py-3 px-3"><span class="lot-badge">${lot.lotId}</span></td>
            <td class="py-3 px-3 text-slate-600 text-xs whitespace-nowrap">${this.formatDate(lot.arrivalDateTime)}</td>
            <td class="py-3 px-3 font-bold text-slate-900">
              ${this.escape(farmer.name)}
              ${farmer.village ? `<span class="block text-[10px] text-slate-400 font-normal">${this.escape(farmer.village)}</span>` : ''}
            </td>
            <td class="py-3 px-3 font-semibold text-slate-800">${this.escape(comm.name)} <span class="text-slate-400 text-xs">(${comm.localName || ''})</span></td>
            <td class="py-3 px-3 text-center font-bold font-mono text-slate-800">${lot.unweighedBags}</td>
            <td class="py-3 px-3 text-center bg-indigo-50/20">${weighedNotSoldHtml}</td>
            <td class="py-3 px-3 bg-emerald-50/20">${soldBuyerHtml}</td>
            <td class="py-3 px-3">${billHtml}</td>
            <td class="py-3 px-3 text-center text-xs">
              <span class="font-semibold text-slate-700 block">${this.escape(loc.name)}</span>
              <span class="font-mono text-[10px] text-slate-500">Out: ${outwardBags} | Bal: ${inStockBags}</span>
            </td>
            <td class="py-3 px-3 text-right space-x-1 whitespace-nowrap">${actionHtml}</td>
          </tr>
        `;
      }).join('');
    }

    renderShopStockView() {
      // Section A: Farmer Weighed Stock (Not Sold)
      const weighedLots = this.state.inwardLots.filter(l => l.status === 'Weighed (Not Sold)' && this.matchesFilter(l, 'lot'));
      const farmerWeighedBody = document.getElementById('shop-farmer-weighed-body');
      const farmerBadge = document.getElementById('shop-farmer-weighed-badge');
      if (farmerBadge) farmerBadge.textContent = `${weighedLots.length} Lot(s) Pending Sale`;

      if (weighedLots.length === 0) {
        farmerWeighedBody.innerHTML = `<tr><td colspan="8" class="text-center py-8 text-slate-400 text-xs">No farmer weighed stock waiting for sale right now. Weigh an inward lot and choose "Save as Weighed (Not Sold)" to keep it in Shop Stock.</td></tr>`;
      } else {
        farmerWeighedBody.innerHTML = weighedLots.map(lot => {
          const farmer = this.state.masters.farmers.find(f => f.id === lot.farmerId) || { name: 'Unknown', village: '' };
          const comm = this.state.masters.commodities.find(c => c.id === lot.commodityId) || { name: 'Unknown' };
          const loc = this.state.masters.locations.find(l => l.id === lot.locationId) || { name: 'Unknown' };
          const unitKg = lot.weighUnitKg || 50;
          return `
            <tr class="hover:bg-indigo-50/30 transition">
              <td class="py-3 px-4"><span class="lot-badge">${lot.lotId}</span></td>
              <td class="py-3 px-4 text-xs text-slate-600">${this.formatDateTime(lot.weighedDateTime)}</td>
              <td class="py-3 px-4 font-bold text-slate-900">${this.escape(farmer.name)} <span class="text-xs font-normal text-slate-400">(${farmer.village})</span></td>
              <td class="py-3 px-4 font-semibold">${this.escape(comm.name)}</td>
              <td class="py-3 px-4 text-center">
                <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-900 border border-indigo-200">
                  ${lot.weighedBags} Bags (${lot.weighedBags * unitKg} kg)
                </span>
              </td>
              <td class="py-3 px-4 text-slate-600">${this.escape(loc.name)}</td>
              <td class="py-3 px-4"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">Weighed — Not Sold</span></td>
              <td class="py-3 px-4 text-right">
                <button onclick="app.openSellModal('farmer', '${lot.lotId}')" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition">
                  <i data-lucide="indian-rupee" class="w-3.5 h-3.5"></i> Sell to Buyer
                </button>
              </td>
            </tr>
          `;
        }).join('');
      }

      // Section B: Shop Owner Loose Stock Pool & 50 kg Bag Conversion
      const pool = this.getLoosePoolByCommodity();
      const convCardsContainer = document.getElementById('shop-loose-conversion-cards');
      const entries = Object.values(pool).filter(e => !this.filters.commodityId || e.commodityId === this.filters.commodityId);

      if (entries.length === 0) {
        convCardsContainer.innerHTML = `<div class="col-span-full text-center py-6 text-slate-400 text-xs border border-dashed border-slate-200 rounded-xl">No loose stock collected yet.</div>`;
      } else {
        convCardsContainer.innerHTML = entries.map(entry => {
          const comm = this.state.masters.commodities.find(c => c.id === entry.commodityId) || { name: 'Unknown', localName: '' };
          const canConvert = entry.convertible50KgBags > 0;
          return `
            <div class="p-4 rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/80 to-white space-y-3">
              <div class="flex items-start justify-between">
                <div>
                  <span class="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">Shop Owner Pool</span>
                  <h3 class="text-base font-extrabold text-slate-900 mt-1">${this.escape(comm.name)} <span class="text-xs font-semibold text-slate-500">(${comm.localName || comm.code})</span></h3>
                </div>
                <div class="text-right">
                  <div class="text-xs text-slate-500">Unconverted Loose</div>
                  <div class="text-xl font-extrabold font-mono text-rose-700">${entry.availableKg} kg</div>
                </div>
              </div>

              <div class="grid grid-cols-3 gap-2 text-center text-xs bg-white p-2.5 rounded-xl border border-amber-100">
                <div>
                  <span class="block text-[10px] text-slate-400 font-bold uppercase">Collected</span>
                  <span class="font-mono font-bold text-slate-800">${entry.totalCollectedKg} kg</span>
                </div>
                <div>
                  <span class="block text-[10px] text-slate-400 font-bold uppercase">Converted</span>
                  <span class="font-mono font-bold text-emerald-700">${entry.totalConvertedKg} kg</span>
                </div>
                <div>
                  <span class="block text-[10px] text-slate-400 font-bold uppercase">50 kg Preview</span>
                  <span class="font-mono font-bold text-indigo-800">${entry.convertible50KgBags} Bags + ${entry.remainingAfterConvKg} kg</span>
                </div>
              </div>

              ${canConvert ? `
                <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div class="flex items-center gap-1.5">
                    <label class="text-[11px] font-bold text-slate-600">50 kg Bags:</label>
                    <input type="number" id="conv-bags-input-${entry.commodityId}" min="1" max="${entry.convertible50KgBags}" value="${entry.convertible50KgBags}"
                      class="w-16 px-2 py-1 rounded-lg border border-slate-300 text-xs font-mono font-bold text-center bg-white">
                    <button type="button" onclick="app.convertLooseTo50KgBags('${entry.commodityId}', false)"
                      class="px-2.5 py-1.5 rounded-lg border border-amber-400 bg-white hover:bg-amber-50 text-amber-900 text-xs font-bold transition">
                      Convert Custom
                    </button>
                  </div>
                  <button type="button" onclick="app.convertLooseTo50KgBags('${entry.commodityId}', true)"
                    class="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition flex items-center gap-1.5">
                    <i data-lucide="package-plus" class="w-3.5 h-3.5"></i>
                    <span>Convert All (${entry.convertible50KgBags} × 50 kg Bags)</span>
                  </button>
                </div>
              ` : `
                <div class="text-xs text-slate-500 font-semibold text-center py-1">
                  ${entry.availableKg > 0 ? `Need ${(50 - entry.availableKg).toFixed(1)} kg more to pack next 50 kg bag.` : 'All loose stock converted to 50 kg bags!'}
                </div>
              `}
            </div>
          `;
        }).join('');
      }

      // Detailed Source Loose Stock Audit List
      const looseLots = this.state.inwardLots.filter(l => (l.residualLooseKg || 0) > 0 && this.matchesFilter(l, 'lot'));
      const sourceBody = document.getElementById('shop-loose-source-body');
      let sourceSum = 0;
      looseLots.forEach(l => { sourceSum += (l.residualLooseKg || 0); });
      document.getElementById('shop-loose-source-total-pill').textContent = `${sourceSum} kg Collected (Shop Owner)`;

      if (looseLots.length === 0) {
        sourceBody.innerHTML = `<tr><td colspan="6" class="text-center py-6 text-slate-400 text-xs">No loose stock entries found.</td></tr>`;
      } else {
        sourceBody.innerHTML = looseLots.map(l => {
          const farmer = this.state.masters.farmers.find(f => f.id === l.farmerId) || { name: 'Unknown' };
          const comm = this.state.masters.commodities.find(c => c.id === l.commodityId) || { name: 'Unknown' };
          return `
            <tr class="hover:bg-slate-50">
              <td class="py-2 px-3"><span class="lot-badge">${l.lotId}</span></td>
              <td class="py-2 px-3 text-slate-500">${this.formatDate(l.weighedDateTime || l.arrivalDateTime)}</td>
              <td class="py-2 px-3 text-slate-700 font-semibold">${this.escape(farmer.name)}</td>
              <td class="py-2 px-3">${this.escape(comm.name)}</td>
              <td class="py-2 px-3 text-right"><span class="loose-badge">+ ${l.residualLooseKg} kg</span></td>
              <td class="py-2 px-3 text-right font-bold text-amber-800">SHOP OWNER</td>
            </tr>
          `;
        }).join('');
      }

      // Section C: Shop Owner Converted 50 kg Bags Stock
      const shopLots = (this.state.shopStockLots || []).filter(sl => this.matchesFilter(sl, 'shopLot'));
      const shopBody = document.getElementById('shop-converted-bags-body');
      const shopBadge = document.getElementById('shop-converted-badge');
      if (shopBadge) shopBadge.textContent = `${shopLots.length} Converted Batch(es)`;

      if (shopLots.length === 0) {
        shopBody.innerHTML = `<tr><td colspan="8" class="text-center py-8 text-slate-400 text-xs">No converted 50 kg Shop Stock bags yet. Use "Convert All to 50 kg Bags" above to convert your loose stock!</td></tr>`;
      } else {
        shopBody.innerHTML = shopLots.map(sl => {
          const comm = this.state.masters.commodities.find(c => c.id === sl.commodityId) || { name: 'Unknown' };
          const buyer = sl.buyerId ? (this.state.masters.buyers.find(b => b.id === sl.buyerId) || { name: 'Buyer' }) : null;

          const weighedUnsoldCol = sl.status === 'Weighed (Not Sold)'
            ? `<span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-900 border border-indigo-200">${sl.bags} Bags (50 kg = ${sl.totalKg} kg)</span>`
            : `<span class="text-slate-300 text-xs">--</span>`;

          const soldBuyerCol = sl.status === 'Sold'
            ? `<div class="flex flex-col">
                <span class="inline-flex items-center gap-1 text-xs font-bold text-emerald-800">
                  <i data-lucide="check-circle-2" class="w-3.5 h-3.5 text-emerald-600"></i>
                  Sold to: ${buyer ? this.escape(buyer.name) : 'Buyer'}
                </span>
                <span class="text-[10px] text-slate-500 font-mono">${sl.bags} × 50 kg (${sl.totalKg} kg)</span>
              </div>`
            : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">Weighed — Not Sold</span>`;

          const billCol = sl.status === 'Sold'
            ? this.renderBillCell(sl.billNumber || '', 'shop', sl.id, 'shl')
            : `<span class="text-slate-300 text-xs">--</span>`;

          const actionsCol = sl.status === 'Weighed (Not Sold)'
            ? `<button onclick="app.openSellModal('shop', '${sl.id}')" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition">
                <i data-lucide="indian-rupee" class="w-3.5 h-3.5"></i> Sell
              </button>`
            : `<button onclick="app.openSellModal('shop', '${sl.id}')" title="Edit Buyer / Bill #" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition">
                <i data-lucide="edit-3" class="w-3 h-3"></i>
              </button>`;

          return `
            <tr class="hover:bg-slate-50 transition">
              <td class="py-3 px-4"><span class="shop-lot-badge">${sl.shopLotId}</span></td>
              <td class="py-3 px-4 text-xs text-slate-600">${this.formatDateTime(sl.dateTime)}</td>
              <td class="py-3 px-4 font-bold text-amber-900">SHOP OWNER <span class="block text-[10px] text-slate-400 font-normal">Converted Loose</span></td>
              <td class="py-3 px-4 font-semibold">${this.escape(comm.name)}</td>
              <td class="py-3 px-4 text-center bg-indigo-50/20">${weighedUnsoldCol}</td>
              <td class="py-3 px-4 bg-emerald-50/20">${soldBuyerCol}</td>
              <td class="py-3 px-4">${billCol}</td>
              <td class="py-3 px-4 text-right space-x-1">${actionsCol}</td>
            </tr>
          `;
        }).join('');
      }
    }

    renderOutwardTable() {
      const tbody = document.getElementById('outward-table-body');
      const filtered = (this.state.outwardDispatches || []).filter(o => this.matchesFilter(o, 'outward'));

      if (filtered.length === 0) {
        tbody.innerHTML = `
          <tr>
            <td colspan="9" class="text-center py-10 text-slate-400">
              <div class="flex flex-col items-center justify-center gap-2">
                <i data-lucide="truck" class="w-8 h-8 text-slate-300"></i>
                <p class="font-semibold text-xs">No outward dispatches recorded yet.</p>
                <p class="text-[11px] text-slate-400">Click "+ Outward" to dispatch bags from godown to a buyer truck.</p>
              </div>
            </td>
          </tr>
        `;
        return;
      }

      tbody.innerHTML = filtered.map(o => {
        const farmer = this.state.masters.farmers.find(f => f.id === o.farmerId) || { name: 'Unknown' };
        const comm = this.state.masters.commodities.find(c => c.id === o.commodityId) || { name: 'Unknown' };

        return `
          <tr class="hover:bg-slate-50/80 transition">
            <td class="py-3 px-4 font-mono font-bold text-amber-800">${o.gatePassNo}</td>
            <td class="py-3 px-4 text-slate-600 text-xs">${this.formatDateTime(o.dateTime)}</td>
            <td class="py-3 px-4"><span class="lot-badge">${o.lotId}</span></td>
            <td class="py-3 px-4">${this.escape(comm.name)}</td>
            <td class="py-3 px-4 font-bold text-slate-900">${this.escape(farmer.name)}</td>
            <td class="py-3 px-4 text-center font-bold font-mono text-amber-700 text-sm">${o.bags} Bags</td>
            <td class="py-3 px-4 font-semibold text-slate-800">${this.escape(o.receiver)}</td>
            <td class="py-3 px-4 font-mono font-bold uppercase text-slate-700">${this.escape(o.vehicleNo)}</td>
            <td class="py-3 px-4 text-right">
              <button onclick='app.showOutwardSlipById("${o.id}")' class="px-2.5 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition inline-flex items-center gap-1">
                <i data-lucide="receipt" class="w-3.5 h-3.5"></i> Pass
              </button>
            </td>
          </tr>
        `;
      }).join('');
    }

    renderSalesTable() {
      const tbody = document.getElementById('sales-table-body');
      const filtered = this.state.sales.filter(s => this.matchesFilter(s, 'sale'));

      if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="9" class="text-center py-10 text-slate-400">No matching sales bills found.</td></tr>`;
        return;
      }

      tbody.innerHTML = filtered.map(s => {
        const isShop = s.ownerType === 'shop';
        const farmer = isShop
          ? { name: 'SHOP OWNER (50kg Conv.)', village: '' }
          : (this.state.masters.farmers.find(f => f.id === s.farmerId) || { name: 'Unknown', village: '' });
        const buyer = this.state.masters.buyers.find(b => b.id === s.buyerId) || { name: 'Unknown' };
        const comm = this.state.masters.commodities.find(c => c.id === s.commodityId) || { name: 'Unknown', unitKg: 100 };
        const unitKg = s.bagSizeKg || comm.unitKg || 100;
        const wholeKg = s.soldBags * unitKg;

        const targetType = isShop ? 'shop' : 'farmer';
        const targetId = isShop ? s.shopLotRefId : s.lotId;

        return `
          <tr class="hover:bg-slate-50/80 transition">
            <td class="py-3 px-4">${this.renderBillCell(s.billNumber || '', 'sale', s.id, 'sal')}</td>
            <td class="py-3 px-4 text-slate-600 text-xs whitespace-nowrap">${this.formatDate(s.dateTime)}</td>
            <td class="py-3 px-4 font-bold text-emerald-800">${this.escape(buyer.name)}</td>
            <td class="py-3 px-4"><span class="${isShop ? 'shop-lot-badge' : 'lot-badge'}">${this.escape(s.lotId)}</span></td>
            <td class="py-3 px-4 font-bold ${isShop ? 'text-amber-900' : 'text-slate-900'}">
              ${this.escape(farmer.name)} ${farmer.village ? `<span class="text-slate-400 text-xs font-normal">(${this.escape(farmer.village)})</span>` : ''}
            </td>
            <td class="py-3 px-4 font-semibold text-slate-800">${this.escape(comm.name)}</td>
            <td class="py-3 px-4 font-bold font-mono text-emerald-800">${s.soldBags} Bags (${unitKg}kg)</td>
            <td class="py-3 px-4 font-mono text-xs text-slate-700">${wholeKg} kg (${(wholeKg / 100).toFixed(2)} Qtl)</td>
            <td class="py-3 px-4 text-right space-x-1 whitespace-nowrap">
              <button onclick="app.openSellModal('${targetType}', '${targetId}')" title="Edit Buyer / Bill #" class="px-2 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition inline-flex items-center">
                <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
              </button>
              <button onclick='app.showInvoiceSlipBySaleId("${s.id}")' class="px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 font-bold text-xs transition inline-flex items-center gap-1">
                <i data-lucide="receipt" class="w-3.5 h-3.5"></i> Slip
              </button>
            </td>
          </tr>
        `;
      }).join('');
    }

    renderMasterFarmers() {
      const tbody = document.getElementById('master-farmers-table-body');
      if (this.state.masters.farmers.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="text-center py-8 text-slate-400 text-xs">No farmers added yet.</td></tr>`;
        return;
      }

      // Check linked GTCO-LEDGER data from shared domain localStorage
      let ledgerAdvances = [];
      try {
        const rawLedger = localStorage.getItem('GTCO_LEDGER_DATA_V2');
        if (rawLedger) {
          const parsedLedger = JSON.parse(rawLedger);
          if (parsedLedger && parsedLedger.advances) {
            ledgerAdvances = parsedLedger.advances;
          }
        }
      } catch (e) {
        console.warn('GTCO-LEDGER data read skipped', e);
      }

      tbody.innerHTML = this.state.masters.farmers.map(f => {
        const fNameClean = (f.name || '').trim().toLowerCase();
        const matches = ledgerAdvances.filter(a => (a.farmerName || '').trim().toLowerCase() === fNameClean || (a.farmerId || '') === f.id);
        const unpaidBal = matches.reduce((sum, a) => sum + (Number(a.unpaidBalance) || 0), 0);
        const seedAdv = matches.filter(a => (a.purpose || '').toLowerCase().includes('seed'));

        const ledgerBadge = unpaidBal > 0
          ? `<a href="https://smpneel0212-commits.github.io/GTCO-LEDGER/?farmer=${encodeURIComponent(f.name)}" target="_blank" class="inline-flex items-center gap-1 font-mono font-bold text-xs text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 hover:bg-amber-100" title="Unpaid Advance / Seed Balance in GTCO-LEDGER">₹${unpaidBal.toLocaleString('en-IN')} ${seedAdv.length > 0 ? '🌱' : ''} <i data-lucide="arrow-up-right" class="w-3 h-3 text-amber-600"></i></a>`
          : `<a href="https://smpneel0212-commits.github.io/GTCO-LEDGER/?farmer=${encodeURIComponent(f.name)}" target="_blank" class="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 hover:bg-emerald-100" title="Record Advance / Bill in GTCO-LEDGER">Settle ADV <i data-lucide="external-link" class="w-3 h-3"></i></a>`;

        return `
        <tr class="hover:bg-slate-50">
          <td class="py-2.5 px-4 font-bold text-slate-900">${this.escape(f.name)}</td>
          <td class="py-2.5 px-4 text-slate-600">${this.escape(f.mobile || '--')}</td>
          <td class="py-2.5 px-4 font-semibold text-blue-700">${this.escape(f.village || '--')}</td>
          <td class="py-2.5 px-4 text-slate-500 text-xs">${this.escape(f.notes || '--')}</td>
          <td class="py-2.5 px-4 text-right">${ledgerBadge}</td>
          <td class="py-2.5 px-4 text-right space-x-1">
            <button onclick="app.editFarmer('${f.id}')" class="p-1 text-slate-600 hover:text-brand-700" title="Edit"><i data-lucide="edit" class="w-3.5 h-3.5"></i></button>
            <button onclick="app.deleteFarmer('${f.id}')" class="p-1 text-slate-400 hover:text-rose-600" title="Delete"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
          </td>
        </tr>
      `}).join('');
    }

    renderMasterCommodities() {
      const tbody = document.getElementById('master-commodities-table-body');
      if (this.state.masters.commodities.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="text-center py-8 text-slate-400 text-xs">No commodities added.</td></tr>`;
        return;
      }
      tbody.innerHTML = this.state.masters.commodities.map(c => `
        <tr class="hover:bg-slate-50">
          <td class="py-2.5 px-4 font-mono font-bold text-slate-900">${c.code}</td>
          <td class="py-2.5 px-4 font-bold">${this.escape(c.name)}</td>
          <td class="py-2.5 px-4 text-slate-600">${this.escape(c.localName || '--')}</td>
          <td class="py-2.5 px-4 text-center font-bold text-blue-700">${c.unitKg} kg</td>
          <td class="py-2.5 px-4 text-center"><span class="lot-badge">${c.prefix}</span></td>
          <td class="py-2.5 px-4 text-right space-x-1">
            <button onclick="app.editCommodity('${c.id}')" class="p-1 text-slate-600 hover:text-brand-700" title="Edit"><i data-lucide="edit" class="w-3.5 h-3.5"></i></button>
            <button onclick="app.deleteCommodity('${c.id}')" class="p-1 text-slate-400 hover:text-rose-600" title="Delete"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
          </td>
        </tr>
      `).join('');
    }

    renderMasterLocations() {
      const tbody = document.getElementById('master-locations-table-body');
      if (this.state.masters.locations.length === 0) {
        tbody.innerHTML = `<tr><td colspan="3" class="text-center py-8 text-slate-400 text-xs">No storage locations added yet.</td></tr>`;
        return;
      }
      tbody.innerHTML = this.state.masters.locations.map(l => `
        <tr class="hover:bg-slate-50">
          <td class="py-2.5 px-4 font-bold text-slate-900">${this.escape(l.name)}</td>
          <td class="py-2.5 px-4 text-slate-600 text-xs">${this.escape(l.desc || '--')}</td>
          <td class="py-2.5 px-4 text-right space-x-1">
            <button onclick="app.editLocation('${l.id}')" class="p-1 text-slate-600 hover:text-brand-700" title="Edit"><i data-lucide="edit" class="w-3.5 h-3.5"></i></button>
            <button onclick="app.deleteLocation('${l.id}')" class="p-1 text-slate-400 hover:text-rose-600" title="Delete"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
          </td>
        </tr>
      `).join('');
    }

    renderMasterBuyers() {
      const tbody = document.getElementById('master-buyers-table-body');
      if (this.state.masters.buyers.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="text-center py-8 text-slate-400 text-xs">No buyers added yet.</td></tr>`;
        return;
      }
      tbody.innerHTML = this.state.masters.buyers.map(b => `
        <tr class="hover:bg-slate-50">
          <td class="py-2.5 px-4 font-bold text-slate-900">${this.escape(b.name)}</td>
          <td class="py-2.5 px-4 text-slate-600">${this.escape(b.contact || '--')}</td>
          <td class="py-2.5 px-4 text-slate-600 text-xs">${this.escape(b.license || '--')}</td>
          <td class="py-2.5 px-4 text-right space-x-1">
            <button onclick="app.editBuyer('${b.id}')" class="p-1 text-slate-600 hover:text-brand-700" title="Edit"><i data-lucide="edit" class="w-3.5 h-3.5"></i></button>
            <button onclick="app.deleteBuyer('${b.id}')" class="p-1 text-slate-400 hover:text-rose-600" title="Delete"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
          </td>
        </tr>
      `).join('');
    }

    // -------------------------------------------------------------
    // EXCEL EXPORT (SHEETJS MULTI-SHEET)
    // -------------------------------------------------------------
    exportToExcel() {
      if (!window.XLSX) {
        alert('SheetJS is loading. Please try again in a moment.');
        return;
      }

      const wb = XLSX.utils.book_new();

      // Sheet 1: Inward & Stock Lifecycle
      const inwardRows = this.state.inwardLots.map(l => {
        const farmer = this.state.masters.farmers.find(f => f.id === l.farmerId) || { name: 'Unknown', village: '' };
        const comm = this.state.masters.commodities.find(c => c.id === l.commodityId) || { name: 'Unknown' };
        const loc = this.state.masters.locations.find(item => item.id === l.locationId) || { name: 'Unknown' };
        const buyer = l.buyerId ? (this.state.masters.buyers.find(b => b.id === l.buyerId) || { name: '' }) : { name: '' };
        const outwardBags = this.getLotOutwardBags(l.lotId);
        return {
          'Lot ID': l.lotId,
          'Arrival Date': l.arrivalDateTime,
          'Farmer': farmer.name,
          'Village': farmer.village,
          'Commodity': comm.name,
          'Inward Raw Bags': l.unweighedBags,
          'Status': l.status,
          'Weighed (Not Sold) Bags': l.status === 'Weighed (Not Sold)' ? l.weighedBags : 0,
          'Sold Bags': l.status === 'Sold' ? l.weighedBags : 0,
          'Bag Unit (kg)': l.weighUnitKg || comm.unitKg || 100,
          'Residual Loose (kg -> Shop Owner)': l.residualLooseKg || 0,
          'Sold To (Buyer)': buyer.name,
          'Shop Bill No.': l.billNumber || '',
          'Outward Dispatched': outwardBags,
          'In Store': this.getLotAvailableBags(l.lotId),
          'Location': loc.name
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(inwardRows.length ? inwardRows : [{ Info: 'Empty' }]), 'Inward_Stock_Ledger');

      // Sheet 2: Shop Stock (Converted 50 kg Loose Bags + Farmer Weighed Unsold)
      const shopRows = (this.state.shopStockLots || []).map(sl => {
        const comm = this.state.masters.commodities.find(c => c.id === sl.commodityId) || { name: 'Unknown' };
        const buyer = sl.buyerId ? (this.state.masters.buyers.find(b => b.id === sl.buyerId) || { name: '' }) : { name: '' };
        return {
          'Shop Lot ID': sl.shopLotId,
          'Converted Date': sl.dateTime,
          'Owner': 'SHOP OWNER (Loose Conv.)',
          'Commodity': comm.name,
          '50 kg Bags': sl.bags,
          'Total kg': sl.totalKg,
          'Status': sl.status,
          'Sold To (Buyer)': buyer.name,
          'Shop Bill No.': sl.billNumber || ''
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(shopRows.length ? shopRows : [{ Info: 'No shop converted bags' }]), 'Shop_50kg_Converted_Stock');

      // Sheet 3: Shop Owner Loose Summary
      const poolRows = Object.values(this.getLoosePoolByCommodity()).map(entry => {
        const comm = this.state.masters.commodities.find(c => c.id === entry.commodityId) || { name: 'Unknown' };
        return {
          'Credited To': 'SHOP OWNER',
          'Commodity': comm.name,
          'Total Loose Collected (kg)': entry.totalCollectedKg,
          'Converted to 50kg (kg)': entry.totalConvertedKg,
          'Unconverted Loose Balance (kg)': entry.availableKg,
          'Convertible 50kg Bags': entry.convertible50KgBags
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(poolRows.length ? poolRows : [{ Info: 'Empty' }]), 'Shop_Owner_Loose_Pool');

      // Sheet 4: Sales Ledger
      const salesRows = this.state.sales.map(s => {
        const isShop = s.ownerType === 'shop';
        const farmer = isShop ? { name: 'SHOP OWNER', village: '' } : (this.state.masters.farmers.find(f => f.id === s.farmerId) || { name: 'Unknown', village: '' });
        const buyer = this.state.masters.buyers.find(b => b.id === s.buyerId) || { name: 'Unknown' };
        const comm = this.state.masters.commodities.find(c => c.id === s.commodityId) || { name: 'Unknown' };
        return {
          'Shop Bill No.': s.billNumber || '',
          'Sale Date': s.dateTime,
          'Sold To (Buyer)': buyer.name,
          'Lot ID': s.lotId,
          'Seller / Owner': farmer.name,
          'Commodity': comm.name,
          'Sold Bags': s.soldBags,
          'Bag Size (kg)': s.bagSizeKg || 100,
          'Total Weight (kg)': s.soldBags * (s.bagSizeKg || 100),
          'Rate / Quintal': s.ratePerQtl,
          'Buyer Payable ₹': s.totalBuyerPayable
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(salesRows.length ? salesRows : [{ Info: 'Empty' }]), 'Sales_Audit_Ledger');

      // Sheet 5: Outward Dispatches
      const outwardRows = (this.state.outwardDispatches || []).map(o => {
        const farmer = this.state.masters.farmers.find(f => f.id === o.farmerId) || { name: 'Unknown' };
        const comm = this.state.masters.commodities.find(c => c.id === o.commodityId) || { name: 'Unknown' };
        return {
          'Gate Pass #': o.gatePassNo,
          'Date': o.dateTime,
          'Lot ID': o.lotId,
          'Farmer': farmer.name,
          'Commodity': comm.name,
          'Dispatched Bags': o.bags,
          'Purpose': o.type,
          'Receiver': o.receiver,
          'Vehicle #': o.vehicleNo,
          'Notes': o.notes
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(outwardRows.length ? outwardRows : [{ Info: 'No outward dispatches' }]), 'Outward_Dispatches');

      const dateStr = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `GTCO_Stock_Tracker_Ledger_${dateStr}.xlsx`);
    }

    // -------------------------------------------------------------
    // UTILITIES
    // -------------------------------------------------------------
    formatDate(isoStr) {
      if (!isoStr) return '--';
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return isoStr;
      return d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
    }

    formatDateTime(isoStr) {
      if (!isoStr) return '--';
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return isoStr;
      return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    }

    escape(str) {
      if (!str) return '';
      return String(str).replace(/[&<>"']/g, m => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[m]));
    }
  }

  // Global instance
  window.app = new MandiApp();
  document.addEventListener('DOMContentLoaded', () => {
    window.app.checkAuth();
  });
})();
