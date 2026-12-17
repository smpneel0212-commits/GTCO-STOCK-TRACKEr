/**
 * GTCO Stock Tracker - APMC Agent Ledger & Inventory Platform
 * Master-driven architecture inspired by Paisabhai.
 * Protected with Paisabhai Cross-Device Access Lock (SHA-256 hashed credentials).
 *
 * Lifecycle Support:
 * 1. Stored (Unweighed) -> 2. Weighed (Not Sold - Kept in Shop Stock) -> 3. Sold (Buyer + Optional Shop Bill No.)
 * Residual loose stock (kg) is credited to SHOP OWNER and convertible into 50 kg bags in Shop Stock.
 */

(function () {
  'use strict';

  // Authentication configuration (SHA-256 hashed — no plaintext password in source)
  const AUTH_CONFIG = {
    username: 'SHARNU PATIL',
    passwordHash: '395c8d37eef9c600c8ba00126ee0a944ce65f2d99e8303eed08566b3efa09052',
    storageKey: 'gtco_auth_session_v1',
    customHashKey: 'gtco_custom_pw_hash_v1',
    alertCfgKey: 'gtco_login_alert_cfg_v1'
  };

  const STORAGE_KEY = 'gtco_stock_tracker_v6';
  const LEGACY_STORAGE_KEY_V5 = 'gtco_stock_tracker_v5';
  const LEGACY_STORAGE_KEY_V4 = 'gtco_stock_tracker_v4';
  const LEGACY_STORAGE_KEY_V3 = 'gtco_stock_tracker_v3';
  const APMC_BILLS_URL = 'https://smpneel0212-commits.github.io/APMC-BILLS/';
  const PENDING_BILL_HANDOFF_KEY = 'gtco_pending_bill_handoff_v1';
  const GTCO_BRIDGE_CHANNEL = 'gtco_apmc_bridge_v1';

  const STANDARD_ESTABLISHMENTS = [
    { id: 'shop_mc', name: 'MC Patil Traders', city: 'Sedam APMC Yard', shortName: 'MC Patil (Sedam)', type: 'Shop' },
    { id: 'shop_pc', name: 'Patil and Company', city: 'Kalaburagi APMC Yard', shortName: 'Patil & Co. (Kalaburagi)', type: 'Shop' },
    { id: 'shop_gd', name: 'Main Godown', city: 'Godown / Overflow Reserve', shortName: 'Main Godown', type: 'Godown' }
  ];

  const STANDARD_LOCATIONS = [
    { id: 'loc_mc_floor', name: 'MC Patil Traders - Sedam Shop Floor', desc: 'Sedam APMC Yard Shop Floor' },
    { id: 'loc_pc_floor', name: 'Patil and Company - Kalaburagi Shop Floor', desc: 'Kalaburagi APMC Yard Shop Floor' },
    { id: 'loc_main_godown', name: 'Main Godown (Reserve Storage)', desc: 'Primary godown for extra stock when shop is full' },
    { id: 'loc_ext_warehouse', name: 'External Warehouse', desc: 'Third-party / overflow warehouse storage' }
  ];

  // Standard APMC Master Reference (available via "Load Standard Commodities")
  const STANDARD_APMC_COMMODITIES = [
    { id: 'comm_ud', code: 'UD', prefix: 'U', name: 'Black Gram', localName: 'Urad', unitKg: 50 },
    { id: 'comm_tr', code: 'TR', prefix: 'T', name: 'Pigeon Pea', localName: 'Toor / Tuvar', unitKg: 50 },
    { id: 'comm_ch', code: 'CH', prefix: 'C', name: 'Bengal Gram', localName: 'Chana', unitKg: 50 },
    { id: 'comm_mg', code: 'MG', prefix: 'M', name: 'Green Gram', localName: 'Moong', unitKg: 50 },
    { id: 'comm_jw', code: 'JW', prefix: 'J', name: 'Sorghum', localName: 'Jowar', unitKg: 50 },
    { id: 'comm_sf', code: 'SF', prefix: 'S', name: 'Safflower', localName: 'Kusub', unitKg: 50 }
  ];

  const STANDARD_FARMERS = [
    'AIYAPPA PUJARI', 'AKSHAY SHETTY', 'ANIL PUJARI', 'APPUSHETTY', 'ARJAPPA KONK',
    'AZAM AUTOMOBILE', 'BASSAPPA LINGAMPALLI', 'BASWARAJ BHEEMRAO', 'BASWARAJ CHITAPUR',
    'BASWARAJ DEVAR', 'BASWARAJ DHOL', 'BASWARAJ KONK', 'RAJSHEKHER MANKAR',
    'BASWARAJ SHARNAIYA', 'BHEEMRAO KONK', 'BHEEMU (HUCH)', 'BHEEMU CHITAPUR',
    'BHEEMU DEBBI', 'CHANDAMMA BYADER', 'CHANNU POLICE PATIL', 'DADA SAHEB MARTUR',
    'DANDAPPA', 'DEVAPPA K', 'ERANNA PUJARI', 'GUNDAPPA GIRMAL', 'HAMALI',
    'HANMANTH HUGAR', 'HASHANNA PUJARI', 'JAGADEVI POLICE PATIL', 'JAGU HAMAL',
    'JAGU SHETTY', 'JAGU TENT HOUSE', 'JAGUSWAMY', 'JHANGIR SAAB', 'KALAPPA MADIVAL',
    'KARIYAPPA', 'KASHAPPA BYADER', 'MAHADEVAPPA MASTER', 'MARTHAND PUJARI',
    'MEHBOOBSAAB', 'MONAPPA KAMBAR', 'NAGAMGOUDTI', 'NAGAPPA SALALLI', 'NAGU GIRMAL',
    'RAJU MADIVAL', 'RAMALU HADPAD', 'RUDRAPPA KATTIMANI', 'SANGAPPA MALAGI',
    'SHAMRAO BAVA', 'SHANKAPPA MALAGI', 'SHANKREPPA JAMADAR', 'SHANKREPPA PUJARI',
    'SHANTAMMA DEBBI', 'SHARNU POLICE PATIL', 'SHARNU POST', 'SHEKAPPA JAMADAR',
    'SHIV MALAGI', 'SHIVRAJ PANCHAYAT', 'SIDDAPPA BELKOTI', 'SIDDU GOWDA MARTUR',
    'SIDDU MALKHED', 'SHARNU M PATIL', 'SURYAKANTH', 'TIPPANNA M', 'UDAY KUMAR',
    'VEERESH SHETTY', 'VINOD POST', 'VISHWANATH TIPPANNA', 'AIYYAPPA PUJARI BENAKNALLI',
    'YALLAPPA PUJARI', 'JAGADEVI POST', 'MAHESH KURKUNTA', 'MANJUNATH MADIVAL',
    'BASSAMMA PATIL', 'AKANKSHA PATIL'
  ].map((name, idx) => ({ id: `farm_std_${(idx + 1).toString().padStart(3, '0')}`, name, village: '', phone: '' }));

  class MandiApp {
    constructor() {
      this.state = this.loadState();
      this.currentView = 'inward';
      this.currentMasterTab = 'farmers';
      this.filters = {
        text: '',
        shopId: '',
        farmerId: '',
        commodityId: '',
        buyerId: '',
        locationId: '',
        status: ''
      };
      this.quickAddTargetId = null;
      this.isAuthenticated = false;
      this.editingBillKey = null;
      const urlParams = new URLSearchParams(window.location.search || '');
      this.isPickMode = urlParams.get('pickFor') === 'apmc-bills';
      this.bridgeChannel = null;
      this._lastStorageRaw = '';
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          this.bridgeChannel = new BroadcastChannel(GTCO_BRIDGE_CHANNEL);
        }
      } catch (e) {
        console.warn('BroadcastChannel unavailable', e);
      }
      this.initExternalSyncListeners();
    }

    initExternalSyncListeners() {
      if (this._externalListenersAttached) return;
      this._externalListenersAttached = true;

      if (this.bridgeChannel) {
        this.bridgeChannel.onmessage = (event) => {
          const msg = event && event.data;
          if (!msg || typeof msg !== 'object' || msg.source === 'gtco') return;
          if (msg.type === 'GTCO_STATE_SYNC') {
            if (msg.snapshot && typeof msg.snapshot === 'object' && Array.isArray(msg.snapshot.inwardLots)) {
              const serialized = JSON.stringify(msg.snapshot);
              if (serialized !== this._lastStorageRaw) {
                localStorage.setItem(STORAGE_KEY, serialized);
              }
            }
            this.syncFromExternalStorage(true);
          }
        };
      }

      if (typeof window !== 'undefined') {
        window.addEventListener('storage', (event) => {
          if (event.key === STORAGE_KEY) {
            this.syncFromExternalStorage(true);
          }
        });
        window.addEventListener('focus', () => {
          this.syncFromExternalStorage(false);
        });
      }
    }

    syncFromExternalStorage(force = false) {
      try {
        const currentRaw = localStorage.getItem(STORAGE_KEY) || '';
        if (!force && currentRaw === this._lastStorageRaw) return;
        this.state = this.loadState();
        if (this.isAuthenticated) {
          this.populateFilterDropdowns();
          this.renderAll();
          this.initLucide();
        }
      } catch (e) {
        console.warn('Could not refresh GTCO state from storage', e);
      }
    }

    ensureStateDefaults(state) {
      if (!state.inwardLots) state.inwardLots = [];
      if (!state.outwardDispatches) state.outwardDispatches = [];
      if (!state.stockTransfers) state.stockTransfers = [];
      if (!state.looseConversions) state.looseConversions = [];
      if (!state.looseBatches) state.looseBatches = [];
      if (!state.shopStockLots) state.shopStockLots = [];
      if (!state.loosePurchases) state.loosePurchases = [];
      if (!state.sales) state.sales = [];
      if (!state.masters) state.masters = {};
      if (!state.masters.farmers) state.masters.farmers = [];
      if (!state.masters.commodities) state.masters.commodities = JSON.parse(JSON.stringify(STANDARD_APMC_COMMODITIES));
      if (!Array.isArray(state.masters.farmers)) state.masters.farmers = [];
      const existingFarmerNames = new Set(state.masters.farmers.map(f => String(f.name || '').trim().toLowerCase()));
      STANDARD_FARMERS.forEach(sf => {
        if (!existingFarmerNames.has(sf.name.toLowerCase())) {
          state.masters.farmers.push({ ...sf });
        }
      });
      if (!state.masters.buyers) state.masters.buyers = [];

      if (!Array.isArray(state.masters.shops) || state.masters.shops.length === 0) {
        state.masters.shops = JSON.parse(JSON.stringify(STANDARD_ESTABLISHMENTS));
      } else {
        STANDARD_ESTABLISHMENTS.forEach(std => {
          if (!state.masters.shops.some(s => s.id === std.id)) {
            state.masters.shops.push({ ...std });
          }
        });
      }

      if (!Array.isArray(state.masters.locations) || state.masters.locations.length === 0) {
        state.masters.locations = JSON.parse(JSON.stringify(STANDARD_LOCATIONS));
      }

      const defaultShopId = state.masters.shops[0] ? state.masters.shops[0].id : 'shop_mc';
      const defaultLocId = state.masters.locations[0] ? state.masters.locations[0].id : 'loc_mc_floor';

      state.inwardLots.forEach(l => {
        if (!l.currentShopId) l.currentShopId = l.shopId || defaultShopId;
        if (!l.originShopId) l.originShopId = l.currentShopId;
        if (!l.sourceType) l.sourceType = l.farmerId ? 'farmer' : 'market';
        if (!l.locationId) l.locationId = defaultLocId;
        if (!Array.isArray(l.movementHistory) || l.movementHistory.length === 0) {
          l.movementHistory = [{
            id: `mv_init_${l.lotId}`,
            dateTime: l.arrivalDateTime || '',
            action: l.sourceType === 'market' ? 'Market Purchase' : 'Farmer Arrival',
            fromShopId: '',
            fromLocationId: '',
            toShopId: l.originShopId,
            toLocationId: l.locationId,
            bags: l.unweighedBags || 0,
            reason: l.sourceType === 'market' ? (l.purchaseSource || 'Own Market Purchase') : 'Farmer Inward',
            vehicleNo: '',
            notes: ''
          }];
        }
      });

      state.looseBatches.forEach(b => {
        if (!b.id) b.id = this.generateId('lbatch');
        b.bagSizeKg = parseFloat(b.bagSizeKg) || 50;
        b.bags = parseInt(b.bags, 10) || 0;
        if (b.originalBags === undefined) b.originalBags = b.bags;
        b.totalKg = b.bags > 0 ? (parseFloat(b.totalKg) || this.calcNetKg(b.bags, b.bagSizeKg)) : 0;
        if (b.originalKg === undefined) b.originalKg = this.calcNetKg(b.originalBags, b.bagSizeKg);
        if (!b.status) b.status = b.bags > 0 ? 'In Loose Pool' : 'Transferred to Floor';
        if (!Array.isArray(b.movementHistory) || b.movementHistory.length === 0) {
          b.movementHistory = [{
            id: `mv_init_${b.id}`,
            dateTime: b.dateTime || '',
            action: 'Converted Loose to Batch',
            fromShopId: '',
            fromLocationId: '',
            toShopId: 'SHOP_LOOSE_POOL',
            toLocationId: '',
            bags: b.originalBags || b.bags || 0,
            reason: `Converted ${b.originalKg || b.totalKg} kg Shop Owner loose stock into ${b.originalBags || b.bags} × ${b.bagSizeKg} kg bag(s)`,
            vehicleNo: '',
            notes: b.notes || ''
          }];
        }
      });

      state.shopStockLots.forEach(sl => {
        if (!sl.shopId) sl.shopId = defaultShopId;
        if (!sl.originShopId) sl.originShopId = sl.shopId;
        if (!sl.locationId) sl.locationId = defaultLocId;
        if (!Array.isArray(sl.movementHistory) || sl.movementHistory.length === 0) {
          sl.movementHistory = [{
            id: `mv_init_${sl.id}`,
            dateTime: sl.dateTime || '',
            action: 'Converted 50kg Loose',
            fromShopId: '',
            fromLocationId: '',
            toShopId: sl.originShopId,
            toLocationId: sl.locationId,
            bags: sl.bags || 0,
            reason: 'Shop Owner 50 kg Bag Conversion',
            vehicleNo: '',
            notes: ''
          }];
        }
      });

      state.sales.forEach(s => {
        if (!s.shopId) s.shopId = defaultShopId;
        if (!s.sourceType) s.sourceType = s.ownerType === 'shop' ? 'shop' : (s.farmerId ? 'farmer' : 'market');
      });

      state.outwardDispatches.forEach(o => {
        if (!o.shopId) o.shopId = defaultShopId;
      });

      // Upgrade schema < 7: set Urad (comm_ud) default bag size to 50 kg
      if ((state.schemaVersion || 0) < 7) {
        const ud = (state.masters.commodities || []).find(c => c.id === 'comm_ud' || c.code === 'UD');
        if (ud && ud.unitKg === 100) ud.unitKg = 50;
        state.inwardLots.forEach(l => {
          if (l.status === 'Stored (Unweighed)' && l.commodityId === 'comm_ud' && l.weighUnitKg === 100) {
            l.weighUnitKg = 50;
          }
        });
        state.schemaVersion = 7;
      }

      return state;
    }

    loadState() {
      const savedV6 = localStorage.getItem(STORAGE_KEY);
      if (savedV6) {
        try {
          const parsed = JSON.parse(savedV6);
          if (parsed && Array.isArray(parsed.inwardLots)) {
            const prevVer = parsed.schemaVersion || 0;
            const ready = this.ensureStateDefaults(parsed);
            if (prevVer < 7) localStorage.setItem(STORAGE_KEY, JSON.stringify(ready));
            this._lastStorageRaw = localStorage.getItem(STORAGE_KEY) || '';
            return ready;
          }
        } catch (e) {
          console.error('Failed to parse v6 storage', e);
        }
      }

      // Migrate v5 -> v6 preserving both masters and any user-entered v5 operational data
      const savedV5 = localStorage.getItem(LEGACY_STORAGE_KEY_V5);
      if (savedV5) {
        try {
          const v5 = JSON.parse(savedV5);
          if (v5 && Array.isArray(v5.inwardLots)) {
            v5.schemaVersion = 6;
            const migrated = this.ensureStateDefaults(v5);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
            return migrated;
          }
        } catch (e) {
          console.warn('Could not migrate v5 storage', e);
        }
      }

      // Preserve user's Master Directories if upgrading from v4/v3 while starting operational entries empty
      let preservedMasters = null;
      for (const oldKey of [LEGACY_STORAGE_KEY_V4, LEGACY_STORAGE_KEY_V3]) {
        const oldRaw = localStorage.getItem(oldKey);
        if (oldRaw) {
          try {
            const oldParsed = JSON.parse(oldRaw);
            if (oldParsed && oldParsed.masters) {
              preservedMasters = oldParsed.masters;
              break;
            }
          } catch (e) {
            console.warn('Could not read legacy masters', e);
          }
        }
      }

      const freshState = this.ensureStateDefaults({
        schemaVersion: 7,
        inwardLots: [],
        outwardDispatches: [],
        stockTransfers: [],
        sales: [],
        looseConversions: [],
        looseBatches: [],
        loosePurchases: [],
        shopStockLots: [],
        masters: preservedMasters || {
          farmers: [],
          commodities: JSON.parse(JSON.stringify(STANDARD_APMC_COMMODITIES)),
          locations: JSON.parse(JSON.stringify(STANDARD_LOCATIONS)),
          buyers: [],
          shops: JSON.parse(JSON.stringify(STANDARD_ESTABLISHMENTS))
        }
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(freshState));
      return freshState;
    }

    broadcastBridgeMessage(type, extra = {}) {
      const msg = {
        type,
        msgId: `gtco_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        snapshot: this.state,
        ...extra
      };
      try {
        if (this.bridgeChannel) this.bridgeChannel.postMessage(msg);
      } catch (e) {
        console.warn('BroadcastChannel send failed', e);
      }
      if (window.opener && !window.opener.closed) {
        try {
          window.opener.postMessage(msg, '*');
        } catch (e) {
          console.warn('window.opener postMessage failed', e);
        }
      }
    }

    resolveApmcBillsBaseUrl() {
      if (typeof window !== 'undefined' && window.GTCO_BILLS_BASE_URL) {
        return window.GTCO_BILLS_BASE_URL;
      }
      if (typeof window !== 'undefined' && /^\/GTCO-STOCK-TRACKEr(?:\/|$)/i.test(window.location.pathname || '')) {
        return `${window.location.origin}/APMC-BILLS/`;
      }
      return APMC_BILLS_URL;
    }

    returnToBillingPortal() {
      this.broadcastBridgeMessage('GTCO_STATE_SYNC');
      if (window.opener && !window.opener.closed) {
        try { window.opener.focus(); } catch (e) { /* ignore */ }
        window.close();
        return;
      }
      window.location.href = this.resolveApmcBillsBaseUrl();
    }

    saveState() {
      const serialized = JSON.stringify(this.state);
      localStorage.setItem(STORAGE_KEY, serialized);
      this._lastStorageRaw = serialized;
      this.broadcastBridgeMessage('GTCO_STATE_SYNC', { source: 'gtco' });
      if (window.GtcoSyncEngine && !this._suppressCloudMark) {
        window.GtcoSyncEngine.markLocalChanged('gtco');
      }
    }

    clearAllEntries() {
      if (!confirm('Delete ALL entries (Inward Lots, Market Purchases, Transfers, Weighed Stock, Shop Stock, Loose Stock, Outward Dispatches, and Sales)? Your Master lists (Farmers, Commodities, Shops, Locations, Buyers) will be preserved.')) {
        return;
      }
      this.state.inwardLots = [];
      this.state.outwardDispatches = [];
      this.state.stockTransfers = [];
      this.state.sales = [];
      this.state.looseConversions = [];
      this.state.looseBatches = [];
      this.state.loosePurchases = [];
      this.state.shopStockLots = [];
      this.saveState();
      this.renderAll();
    }

    clearAllFarmers() {
      if (this.state.masters.farmers.length === 0) return;
      if (!confirm(`Delete all ${this.state.masters.farmers.length} farmer(s) from your Farmers Directory?`)) {
        return;
      }
      this.state.masters.farmers = [];
      this.saveState();
      this.populateFilterDropdowns();
      this.populateInwardDropdowns();
      this.renderAll();
    }

    // -------------------------------------------------------------
    // CROSS-DEVICE SYNC, BACKUP & RESTORE UI
    // -------------------------------------------------------------
    initSyncEngine() {
      if (!window.GtcoSyncEngine || this._syncInitialized) return;
      this._syncInitialized = true;
      window.GtcoSyncEngine.init({
        appName: 'gtco',
        onStatusChange: (status) => this.updateSyncHeaderBadge(status),
        onToast: (msg, isErr) => this.showToast(msg, isErr),
        onRemoteDataApplied: (scopes, source) => {
          if (scopes.includes('gtco')) {
            this._suppressCloudMark = true;
            try {
              this.state = this.loadState();
              if (this.isAuthenticated) {
                this.populateFilterDropdowns();
                this.renderAll();
              }
            } finally {
              this._suppressCloudMark = false;
            }
            if (source === 'cloud') {
              this.showToast('Synced latest data from Cloud.');
            }
          }
          this.refreshSyncModalStatus();
        }
      });
    }

    showToast(msg, isError = false) {
      const el = document.getElementById('gtco-toast');
      if (!el) return;
      el.textContent = msg;
      el.className = `fixed bottom-4 right-4 left-4 sm:left-auto sm:max-w-sm z-[60] px-4 py-2.5 rounded-xl shadow-lg text-xs font-bold text-white ${isError ? 'bg-rose-700' : 'bg-slate-900'}`;
      if (this._toastTimer) clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => {
        el.classList.add('hidden');
      }, 3600);
    }

    updateSyncHeaderBadge(status) {
      if (!status && window.GtcoSyncEngine) status = window.GtcoSyncEngine.getStatusSummary();
      if (!status) return;
      const dot = document.getElementById('sync-header-dot');
      const label = document.getElementById('sync-header-label');
      if (dot) {
        if (status.isSyncing) {
          dot.className = 'w-2 h-2 rounded-full bg-amber-400 animate-pulse flex-shrink-0';
        } else if (status.lastError) {
          dot.className = 'w-2 h-2 rounded-full bg-rose-500 flex-shrink-0';
        } else if (status.configured) {
          dot.className = 'w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0';
        } else {
          dot.className = 'w-2 h-2 rounded-full bg-slate-400 flex-shrink-0';
        }
      }
      if (label) {
        label.textContent = status.isSyncing ? 'Syncing...' : (status.configured ? 'Synced' : 'Sync');
      }
      this.refreshSyncModalStatus(status);
    }

    refreshSyncModalStatus(status) {
      if (!window.GtcoSyncEngine) return;
      if (!status) status = window.GtcoSyncEngine.getStatusSummary();
      const counts = window.GtcoSyncEngine.getBackupCounts();
      const titleEl = document.getElementById('sync-status-title');
      const subEl = document.getElementById('sync-status-sub');
      if (titleEl) {
        if (status.lastError) {
          titleEl.textContent = `Cloud Error: ${status.lastError}`;
          titleEl.className = 'font-bold text-rose-700';
        } else if (status.configured) {
          const when = status.lastCloudSyncAt ? this.formatDateTime(status.lastCloudSyncAt) : 'Connected';
          titleEl.textContent = `Cloud Sync Active (${status.provider.toUpperCase()} • ${status.roomId}) — ${when}`;
          titleEl.className = 'font-bold text-emerald-800';
        } else {
          titleEl.textContent = 'Mode: Local Browser Storage Only (Use JSON Backup or connect Cloud)';
          titleEl.className = 'font-bold text-slate-800';
        }
      }
      if (subEl) {
        subEl.textContent = `Local data: ${counts.lots} inward lots • ${counts.sales} stock sales • ${counts.bills} APMC bills`;
      }
    }

    openSyncModal() {
      if (window.GtcoSyncEngine) {
        const cfg = window.GtcoSyncEngine.readCfg();
        document.getElementById('sync-enabled').checked = Boolean(cfg.enabled);
        document.getElementById('sync-provider').value = cfg.provider || 'firebase';
        document.getElementById('sync-room').value = cfg.roomId || 'gtco-patil-main';
        document.getElementById('sync-endpoint').value = cfg.endpoint || '';
        document.getElementById('sync-apikey').value = cfg.apiKey || '';
        document.getElementById('sync-device-name').value = cfg.deviceName || '';
        document.getElementById('sync-auto').checked = cfg.autoSync !== false;
        this.toggleSyncProviderFields();
        this.refreshSyncModalStatus();
      }
      this.openModal('modal-sync');
      this.initLucide();
    }

    toggleSyncProviderFields() {
      const provider = document.getElementById('sync-provider').value;
      const isSupa = provider === 'supabase';
      document.getElementById('sync-endpoint-label').textContent = isSupa ? 'Supabase Project URL' : 'Firebase Realtime DB URL';
      document.getElementById('sync-endpoint').placeholder = isSupa ? 'https://xxxx.supabase.co' : 'https://your-app-default-rtdb.firebaseio.com';
      document.getElementById('sync-apikey-label').textContent = isSupa ? 'Supabase Anon Key *' : 'Auth Secret / Key (Optional)';
      document.getElementById('sync-guide-firebase').classList.toggle('hidden', isSupa);
      document.getElementById('sync-guide-supabase').classList.toggle('hidden', !isSupa);
    }

    async handleSaveSyncSettings(e) {
      if (e) e.preventDefault();
      if (!window.GtcoSyncEngine) return;
      const enabled = document.getElementById('sync-enabled').checked;
      const provider = document.getElementById('sync-provider').value;
      const roomId = document.getElementById('sync-room').value.trim() || 'gtco-patil-main';
      const endpoint = document.getElementById('sync-endpoint').value.trim();
      const apiKey = document.getElementById('sync-apikey').value.trim();
      const deviceName = document.getElementById('sync-device-name').value.trim();
      const autoSync = document.getElementById('sync-auto').checked;

      window.GtcoSyncEngine.saveCfg({ enabled, provider, roomId, endpoint, apiKey, deviceName, autoSync });
      if (!enabled || !endpoint) {
        this.showToast('Sync settings saved (Cloud Sync paused).');
        this.refreshSyncModalStatus();
        return;
      }
      await this.handleCloudSyncNow('auto');
    }

    async handleCloudSyncNow(mode = 'auto') {
      if (!window.GtcoSyncEngine) return;
      try {
        window.GtcoSyncEngine.saveCfg({
          enabled: true,
          provider: document.getElementById('sync-provider').value,
          roomId: document.getElementById('sync-room').value.trim() || 'gtco-patil-main',
          endpoint: document.getElementById('sync-endpoint').value.trim(),
          apiKey: document.getElementById('sync-apikey').value.trim(),
          deviceName: document.getElementById('sync-device-name').value.trim(),
          autoSync: document.getElementById('sync-auto').checked
        });
        const res = await window.GtcoSyncEngine.syncNow(mode);
        const msg = mode === 'push'
          ? 'Pushed local data to Cloud.'
          : (mode === 'pull' ? 'Pulled latest Cloud data to this device.' : (res.pulledScopes.length ? 'Updated from Cloud!' : 'Already up to date with Cloud.'));
        this.showToast(msg);
      } catch (err) {
        this.showToast(err && err.message ? err.message : 'Cloud sync failed.', true);
      }
      this.refreshSyncModalStatus();
    }

    handleDownloadBackup() {
      if (window.GtcoSyncEngine) window.GtcoSyncEngine.downloadCombinedBackup();
    }

    handleShareBackup() {
      if (window.GtcoSyncEngine) window.GtcoSyncEngine.shareCombinedBackup();
    }

    handleRestoreBackupInput(e) {
      const file = e && e.target && e.target.files && e.target.files[0];
      if (!file || !window.GtcoSyncEngine) return;
      window.GtcoSyncEngine.restoreFromFile(
        file,
        () => {
          this.refreshSyncModalStatus();
          if (e.target) e.target.value = '';
        },
        () => {
          if (e.target) e.target.value = '';
        }
      );
    }

    async handleCopyMobileSyncLink() {
      if (!window.GtcoSyncEngine) return;
      try {
        window.GtcoSyncEngine.saveCfg({
          enabled: true,
          provider: document.getElementById('sync-provider').value,
          roomId: document.getElementById('sync-room').value.trim() || 'gtco-patil-main',
          endpoint: document.getElementById('sync-endpoint').value.trim(),
          apiKey: document.getElementById('sync-apikey').value.trim(),
          deviceName: document.getElementById('sync-device-name').value.trim(),
          autoSync: document.getElementById('sync-auto').checked
        });
        const link = window.GtcoSyncEngine.buildMobileSetupLink();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(link);
          this.showToast('Mobile Setup Link copied! Send it to your phone (e.g. WhatsApp) and tap it.');
        } else {
          window.prompt('Copy and open this link on your mobile phone:', link);
        }
      } catch (err) {
        this.showToast(err && err.message ? err.message : 'Enter Cloud URL first.', true);
      }
    }

    // -------------------------------------------------------------
    // AUTHENTICATION LOGIC (PAISABHAI COMPATIBLE)
    // -------------------------------------------------------------
    checkAuth() {
      this.initSyncEngine();
      this.isAuthenticated = true;
      localStorage.setItem(AUTH_CONFIG.storageKey, 'true');
      this.showAppShell();
      this.init();
      const sessionEntry = this.recordDeviceSession('Active', true);
      this.sendLoginEmailAlert(sessionEntry);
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

    async sha256Hex(text) {
      const data = new TextEncoder().encode(String(text || ''));
      const digest = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
    }

    getDeviceFingerprint() {
      let devId = localStorage.getItem('gtco_device_id_v1');
      if (!devId) {
        devId = 'dev_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36);
        localStorage.setItem('gtco_device_id_v1', devId);
      }
      const isMob = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
      const syncCfg = window.GtcoSyncEngine ? window.GtcoSyncEngine.readCfg() : {};
      const deviceName = (syncCfg && syncCfg.deviceName) ? syncCfg.deviceName : (isMob ? 'Mobile Phone' : 'Shop PC');
      return {
        deviceId: devId,
        deviceName,
        platform: isMob ? 'Mobile' : 'Desktop',
        userAgent: (navigator.userAgent || '').slice(0, 110)
      };
    }

    recordDeviceSession(status = 'Active', skipSave = false) {
      if (!this.state.deviceSessions) this.state.deviceSessions = [];
      const info = this.getDeviceFingerprint();
      const nowIso = new Date().toISOString();
      const idx = this.state.deviceSessions.findIndex(d => d.deviceId === info.deviceId);
      const entry = {
        ...info,
        status,
        lastActiveAt: nowIso,
        loginAt: idx >= 0 ? (this.state.deviceSessions[idx].loginAt || nowIso) : nowIso
      };
      if (status === 'Active' && idx >= 0) {
        entry.loginCount = (this.state.deviceSessions[idx].loginCount || 1) + 1;
      } else if (idx >= 0) {
        entry.loginCount = this.state.deviceSessions[idx].loginCount || 1;
      } else {
        entry.loginCount = 1;
      }
      if (idx >= 0) this.state.deviceSessions[idx] = entry;
      else this.state.deviceSessions.unshift(entry);
      if (!skipSave) this.saveState();
      return entry;
    }

    async sendLoginEmailAlert(sessionEntry) {
      try {
        const raw = localStorage.getItem(AUTH_CONFIG.alertCfgKey);
        if (!raw) return;
        const cfg = JSON.parse(raw);
        if (!cfg || !cfg.enabled || !cfg.webhookUrl) return;
        const whenStr = new Date().toLocaleString('en-IN');
        const payload = {
          email: cfg.recipientEmail || '',
          _subject: `GTCO Stock Tracker Login Alert: ${sessionEntry.deviceName}`,
          subject: `GTCO Stock Tracker Login Alert: ${sessionEntry.deviceName}`,
          message: `New login on GTCO Stock Tracker\nDevice: ${sessionEntry.deviceName} (${sessionEntry.platform})\nTime: ${whenStr}\nBrowser: ${sessionEntry.userAgent}`
        };
        await fetch(cfg.webhookUrl.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify(payload)
        });
      } catch (e) { /* silent fail so login never blocks */ }
    }

    saveHealthAlertSettings(e) {
      if (e) e.preventDefault();
      const enabled = Boolean(document.getElementById('health-alert-enabled')?.checked);
      const recipientEmail = (document.getElementById('health-alert-email')?.value || '').trim();
      const webhookUrl = (document.getElementById('health-alert-webhook')?.value || '').trim();
      localStorage.setItem(AUTH_CONFIG.alertCfgKey, JSON.stringify({ enabled, recipientEmail, webhookUrl }));
      this.showToast('Login Email Alert settings saved.');
      this.renderHealthView();
    }

    clearDeviceSessions() {
      this.state.deviceSessions = [];
      this.recordDeviceSession('Active');
      this.renderHealthView();
      this.showToast('Cleared old device sessions.');
    }

    renderHealthView() {
      const tbody = document.getElementById('health-devices-body');
      const countEl = document.getElementById('health-active-count');
      const totalEl = document.getElementById('health-total-count');
      const sessions = this.state.deviceSessions || [];
      const activeCount = sessions.filter(s => s.status === 'Active').length;
      if (countEl) countEl.textContent = String(activeCount);
      if (totalEl) totalEl.textContent = String(sessions.length);

      try {
        const raw = localStorage.getItem(AUTH_CONFIG.alertCfgKey);
        if (raw) {
          const cfg = JSON.parse(raw);
          const enEl = document.getElementById('health-alert-enabled');
          const emEl = document.getElementById('health-alert-email');
          const whEl = document.getElementById('health-alert-webhook');
          if (enEl) enEl.checked = Boolean(cfg.enabled);
          if (emEl && !emEl.value) emEl.value = cfg.recipientEmail || '';
          if (whEl && !whEl.value) whEl.value = cfg.webhookUrl || '';
        }
      } catch (e) {}

      if (!tbody) return;
      if (sessions.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="text-center py-6 text-slate-400 text-xs">No device login history recorded yet.</td></tr>`;
        return;
      }
      tbody.innerHTML = sessions.map(s => `
        <tr class="hover:bg-slate-50">
          <td class="py-3 px-4 font-bold text-slate-900">${this.escape(s.deviceName)} <span class="text-[10px] text-slate-500">(${this.escape(s.platform)})</span></td>
          <td class="py-3 px-4"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${s.status === 'Active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}">${this.escape(s.status)}</span></td>
          <td class="py-3 px-4 text-xs font-mono text-slate-600">${this.formatDateTime(s.loginAt)}</td>
          <td class="py-3 px-4 text-xs font-mono text-slate-600">${this.formatDateTime(s.lastActiveAt)}</td>
          <td class="py-3 px-4 text-xs font-mono font-bold text-slate-700">${s.loginCount || 1}</td>
        </tr>
      `).join('');
    }

    async handleLogin(e) {
      if (e) e.preventDefault();
      const userEl = document.getElementById('login-username');
      const passEl = document.getElementById('login-password');
      const errEl = document.getElementById('login-error');
      const errText = document.getElementById('login-error-text');

      const user = userEl ? userEl.value.trim() : '';
      const pass = passEl ? passEl.value.trim() : '';
      const expectedHash = localStorage.getItem(AUTH_CONFIG.customHashKey) || AUTH_CONFIG.passwordHash;
      const enteredHash = await this.sha256Hex(pass);

      if (user.toUpperCase() === AUTH_CONFIG.username.toUpperCase() && enteredHash === expectedHash) {
        localStorage.setItem(AUTH_CONFIG.storageKey, 'true');
        this.isAuthenticated = true;
        if (errEl) errEl.classList.add('hidden');
        this.showAppShell();
        this.init();
        const sessionEntry = this.recordDeviceSession('Active');
        this.sendLoginEmailAlert(sessionEntry);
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
      this.recordDeviceSession('Logged Out');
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

      const pickBanner = document.getElementById('gtco-pick-mode-banner');
      if (pickBanner) pickBanner.classList.toggle('hidden', !this.isPickMode);
      this.broadcastBridgeMessage('GTCO_STATE_SYNC');

      const dtInput = document.getElementById('inward-datetime');
      if (dtInput) dtInput.value = this.getLocalDatetimeNow();
    }

    getLocalDatetimeNow() {
      const now = new Date();
      const offset = now.getTimezoneOffset() * 60000;
      return new Date(now - offset).toISOString().slice(0, 16);
    }

    generateId(prefix) {
      this._uidSeq = (this._uidSeq || 0) + 1;
      return `${prefix}_${Date.now()}_${this._uidSeq}`;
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
    resolveQuickAddTarget(target, defaultSelectId) {
      if (!target) return null;
      return typeof target === 'string' ? target : defaultSelectId;
    }

    applyQuickAddSelection(selectId, createdId) {
      if (!selectId) return;
      this.populateInwardDropdowns();
      this.populateEditLotDropdowns();
      this.populateEditShopLotDropdowns();
      this.populateBuyerDropdown('sell-buyer');
      this.populateBuyerDropdown('edit-shoplot-buyer');
      const transShop = document.getElementById('transfer-to-shop');
      const transLoc = document.getElementById('transfer-to-location');
      if (transShop) this.populateEntitySelect('transfer-to-shop', this.state.masters.shops, s => `${s.name} (${s.city})`, '-- Select Destination Shop / Godown --');
      if (transLoc) this.populateEntitySelect('transfer-to-location', this.state.masters.locations, l => l.name, '-- Select Storage / Warehouse --');
      const select = document.getElementById(selectId);
      if (select) {
        select.value = createdId;
        if (selectId === 'inward-commodity') this.updateInwardLotPreview();
      }
      this.quickAddTargetId = null;
    }

    openFarmerModal(target = false) {
      document.getElementById('form-master-farmer').reset();
      document.getElementById('farmer-edit-id').value = '';
      document.getElementById('modal-farmer-title').textContent = 'Add New Farmer';
      this.quickAddTargetId = this.resolveQuickAddTarget(target, 'inward-farmer');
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
      const id = document.getElementById('farmer-edit-id').value || this.generateId('farmer');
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
      this.applyQuickAddSelection(this.quickAddTargetId, id);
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

    openCommodityModal(target = false) {
      document.getElementById('form-master-commodity').reset();
      document.getElementById('commodity-edit-id').value = '';
      document.getElementById('commodity-input-unit').value = '50';
      document.getElementById('modal-commodity-title').textContent = 'Add New Commodity';
      this.quickAddTargetId = this.resolveQuickAddTarget(target, 'inward-commodity');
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
      const id = document.getElementById('commodity-edit-id').value || this.generateId('comm');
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
      this.applyQuickAddSelection(this.quickAddTargetId, id);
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
        const existing = this.state.masters.commodities.find(item => item.code === c.code);
        if (!existing) {
          this.state.masters.commodities.push({ ...c });
        } else if (c.code === 'UD' && existing.unitKg === 100) {
          existing.unitKg = 50;
        }
      });
      this.saveState();
      this.populateFilterDropdowns();
      this.populateInwardDropdowns();
      this.renderAll();
    }

    openLocationModal(target = false) {
      document.getElementById('form-master-location').reset();
      document.getElementById('location-edit-id').value = '';
      document.getElementById('modal-location-title').textContent = 'Add Storage Location';
      this.quickAddTargetId = this.resolveQuickAddTarget(target, 'inward-location');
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
      const id = document.getElementById('location-edit-id').value || this.generateId('loc');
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
      this.applyQuickAddSelection(this.quickAddTargetId, id);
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

    openBuyerModal(target = false) {
      document.getElementById('form-master-buyer').reset();
      document.getElementById('buyer-edit-id').value = '';
      document.getElementById('modal-buyer-title').textContent = 'Add Buyer / Trader';
      this.quickAddTargetId = this.resolveQuickAddTarget(target, 'sell-buyer');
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
      const id = document.getElementById('buyer-edit-id').value || this.generateId('buyer');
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
      this.applyQuickAddSelection(this.quickAddTargetId, id);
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

    openShopModal(target = false) {
      document.getElementById('form-master-shop').reset();
      document.getElementById('shop-edit-id').value = '';
      document.getElementById('modal-shop-title').textContent = 'Add Shop / Godown / Warehouse';
      this.quickAddTargetId = this.resolveQuickAddTarget(target, 'inward-shop');
      this.openModal('modal-shop');
    }

    editShop(id) {
      const shop = (this.state.masters.shops || []).find(s => s.id === id);
      if (!shop) return;
      document.getElementById('shop-edit-id').value = shop.id;
      document.getElementById('shop-input-name').value = shop.name;
      document.getElementById('shop-input-city').value = shop.city || '';
      document.getElementById('shop-input-type').value = shop.type || 'Shop';
      document.getElementById('modal-shop-title').textContent = 'Edit Shop / Godown';
      this.openModal('modal-shop');
    }

    handleSaveShop(e) {
      e.preventDefault();
      const id = document.getElementById('shop-edit-id').value || this.generateId('shop');
      const name = document.getElementById('shop-input-name').value.trim();
      const city = document.getElementById('shop-input-city').value.trim();
      const type = document.getElementById('shop-input-type').value || 'Shop';
      const cityShort = city.split(' ')[0] || type;
      const shortName = name.length > 16 ? `${name.split(' ').slice(0, 2).join(' ')} (${cityShort})` : `${name} (${cityShort})`;

      const existingIndex = (this.state.masters.shops || []).findIndex(s => s.id === id);
      const shopObj = { id, name, city, shortName, type };
      if (!this.state.masters.shops) this.state.masters.shops = [];
      if (existingIndex >= 0) {
        this.state.masters.shops[existingIndex] = shopObj;
      } else {
        this.state.masters.shops.push(shopObj);
      }

      this.saveState();
      this.closeModal('modal-shop');
      this.populateFilterDropdowns();
      this.populateInwardDropdowns();
      this.renderAll();
      this.applyQuickAddSelection(this.quickAddTargetId, id);
    }

    deleteShop(id) {
      if ((this.state.masters.shops || []).length <= 1) {
        alert('At least one shop / establishment is required.');
        return;
      }
      const shop = this.state.masters.shops.find(s => s.id === id);
      if (!shop) return;
      const inUse = this.state.inwardLots.filter(l => l.currentShopId === id).length;
      if (inUse > 0 && !confirm(`"${shop.name}" currently holds ${inUse} stock lot(s). Remove from list anyway?`)) {
        return;
      }
      this.state.masters.shops = this.state.masters.shops.filter(s => s.id !== id);
      this.saveState();
      this.populateFilterDropdowns();
      this.populateInwardDropdowns();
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

    isLotCodeTaken(code, options = {}) {
      const clean = String(code || '').trim().toLowerCase();
      if (!clean) return false;
      const inInward = (this.state.inwardLots || []).some(l =>
        (!options.ignoreInwardLotId || l.lotId !== options.ignoreInwardLotId) &&
        String(l.lotId || '').trim().toLowerCase() === clean
      );
      if (inInward) return true;
      const inShopLots = (this.state.shopStockLots || []).some(sl =>
        (!options.ignoreShopLotId || sl.id !== options.ignoreShopLotId) &&
        String(sl.shopLotId || '').trim().toLowerCase() === clean
      );
      if (inShopLots) return true;
      const inBatches = (this.state.looseBatches || []).some(b =>
        (!options.ignoreBatchId || b.id !== options.ignoreBatchId) &&
        String(b.batchNumber || '').trim().toLowerCase() === clean
      );
      return inBatches;
    }

    getUniqueSplitLotId(baseLotId, tag = 'T') {
      const cleanBase = String(baseLotId || 'LOT').replace(/-(?:T|S|F)\d+$/, '');
      let n = 1;
      while (this.isLotCodeTaken(`${cleanBase}-${tag}${n}`)) {
        n++;
      }
      return `${cleanBase}-${tag}${n}`;
    }

    getNextShopLotId(commodityId) {
      const comm = this.state.masters.commodities.find(c => c.id === commodityId);
      const code = comm && comm.code ? comm.code : 'GEN';
      const prefix = `SL-${code}-`;
      let maxNum = 0;
      const scanCode = (val) => {
        if (val && val.startsWith(prefix)) {
          const num = parseInt(val.slice(prefix.length), 10);
          if (!isNaN(num) && num > maxNum) maxNum = num;
        }
      };
      (this.state.shopStockLots || []).forEach(sl => scanCode(sl.shopLotId));
      (this.state.looseBatches || []).forEach(b => scanCode(b.batchNumber));
      (this.state.inwardLots || []).forEach(l => scanCode(l.lotId));
      let nextNum = maxNum + 1;
      while (this.isLotCodeTaken(`${prefix}${nextNum.toString().padStart(2, '0')}`)) {
        nextNum++;
      }
      return `${prefix}${nextNum.toString().padStart(2, '0')}`;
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

    getNextTransferNo() {
      const year = new Date().getFullYear();
      let maxSeq = 0;
      (this.state.stockTransfers || []).forEach(t => {
        const match = t.transferNo && t.transferNo.match(/TRN-\d+-(\d+)/);
        if (match) {
          const seq = parseInt(match[1], 10);
          if (seq > maxSeq) maxSeq = seq;
        }
      });
      return `TRN-${year}-${(maxSeq + 1).toString().padStart(4, '0')}`;
    }

    getNextSplitLotId(baseLotId, items, fieldName, tag = 'T') {
      const cleanBase = baseLotId.replace(/-(?:T|S)\d+$/, '');
      let n = 1;
      while (items.some(item => item[fieldName] === `${cleanBase}-${tag}${n}`)) {
        n++;
      }
      return `${cleanBase}-${tag}${n}`;
    }

    getShop(shopId) {
      if (shopId === 'SHOP_LOOSE_POOL') {
        return {
          id: 'SHOP_LOOSE_POOL',
          name: 'Shop Owner Loose Pool',
          city: 'Loose Pool',
          shortName: 'Loose Pool',
          type: 'Pool'
        };
      }
      return (this.state.masters.shops || []).find(s => s.id === shopId) || {
        id: shopId || '',
        name: 'MC Patil Traders',
        city: 'Sedam APMC',
        shortName: 'MC Patil (Sedam)',
        type: 'Shop'
      };
    }

    getShopBadgeHtml(shopId, originShopId = '') {
      const shop = this.getShop(shopId);
      let cls = 'bg-emerald-50 text-emerald-800 border-emerald-200';
      if (shop.id === 'SHOP_LOOSE_POOL' || shop.type === 'Pool') {
        cls = 'bg-purple-50 text-purple-900 border-purple-200';
      } else if (shop.id === 'shop_pc' || /kalaburagi|gulbarga/i.test(shop.city || shop.name)) {
        cls = 'bg-indigo-50 text-indigo-800 border-indigo-200';
      } else if (shop.type === 'Godown' || shop.type === 'Warehouse' || /godown|warehouse/i.test(shop.name)) {
        cls = 'bg-amber-50 text-amber-800 border-amber-200';
      }
      const movedTag = (originShopId && originShopId !== shop.id)
        ? `<span class="block text-[10px] text-cyan-700 font-semibold mt-0.5">Moved from: ${this.escape(this.getShop(originShopId).shortName || this.getShop(originShopId).name)}</span>`
        : '';
      return `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${cls}">${this.escape(shop.shortName || shop.name)}</span>${movedTag}`;
    }

    getOwnerDisplay(item) {
      if (!item) return { name: 'Unknown', sub: '', isShop: false, isMarket: false };
      if (item.ownerType === 'shop') {
        return {
          name: 'SHOP OWNER (50kg Conv.)',
          sub: this.getShop(item.shopId).shortName || '',
          isShop: true,
          isMarket: false
        };
      }
      if (item.sourceType === 'market') {
        const rateTxt = item.purchaseRatePerQtl > 0 ? `@ ₹${item.purchaseRatePerQtl}/Qtl` : 'Own Stock';
        return {
          name: item.purchaseSource ? `MARKET: ${item.purchaseSource}` : 'OWN MARKET PURCHASE',
          sub: rateTxt,
          isShop: false,
          isMarket: true
        };
      }
      const farmer = this.state.masters.farmers.find(f => f.id === item.farmerId);
      return {
        name: farmer ? farmer.name : 'Unknown Farmer',
        sub: farmer ? (farmer.village || '') : '',
        isShop: false,
        isMarket: false
      };
    }

    appendMovement(targetObj, entry) {
      if (!targetObj) return;
      if (!Array.isArray(targetObj.movementHistory)) targetObj.movementHistory = [];
      targetObj.movementHistory.push({
        id: entry.id || this.generateId('mv'),
        dateTime: entry.dateTime || this.getLocalDatetimeNow(),
        action: entry.action || 'Update',
        fromShopId: entry.fromShopId || '',
        fromLocationId: entry.fromLocationId || '',
        toShopId: entry.toShopId || '',
        toLocationId: entry.toLocationId || '',
        bags: entry.bags || 0,
        reason: entry.reason || '',
        vehicleNo: entry.vehicleNo || '',
        refId: entry.refId || '',
        notes: entry.notes || ''
      });
    }

    round2(n) {
      return Math.round((parseFloat(n) || 0) * 100) / 100;
    }

    calcNetKg(bags, unitKg = 50) {
      const b = parseFloat(bags) || 0;
      const u = parseFloat(unitKg) || 50;
      return Math.round(b * u * 100) / 100;
    }

    getLotWeighedNetKg(lot) {
      if (!lot) return 0;
      if (lot.initialWeighedNetKg > 0) return this.round2(lot.initialWeighedNetKg);
      const comm = this.state.masters.commodities.find(c => c.id === lot.commodityId);
      const unitKg = lot.weighUnitKg || (comm && comm.unitKg) || 50;
      const bags = (lot.status === 'Weighed (Not Sold)' || lot.status === 'Sold') && lot.weighedBags > 0
        ? lot.weighedBags
        : (lot.unweighedBags || 0);
      return this.calcNetKg(bags, unitKg);
    }

    getLotCurrentNetKg(lot, bagsOverride = null) {
      if (!lot) return 0;
      const comm = this.state.masters.commodities.find(c => c.id === lot.commodityId);
      const unitKg = lot.weighUnitKg || (comm && comm.unitKg) || 50;
      if (bagsOverride !== null) {
        const baseBags = (lot.status === 'Weighed (Not Sold)' || lot.status === 'Sold') && lot.weighedBags > 0
          ? lot.weighedBags
          : (lot.unweighedBags || 0);
        if (lot.currentNetKg > 0 && baseBags > 0) {
          return this.round2((bagsOverride / baseBags) * lot.currentNetKg);
        }
        return this.calcNetKg(bagsOverride, unitKg);
      }
      if (lot.status === 'Sold' && lot.soldNetKg > 0) return this.round2(lot.soldNetKg);
      if (lot.currentNetKg > 0) return this.round2(lot.currentNetKg);
      return this.getLotWeighedNetKg(lot);
    }

    formatVarianceBadgeHtml(varianceKg) {
      const v = this.round2(varianceKg);
      if (!v) return '';
      if (v < 0) {
        return `<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-bold">${v} kg Dry/Var</span>`;
      }
      return `<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-cyan-100 text-cyan-900 border border-cyan-200 text-[10px] font-bold">+${v} kg Moisture</span>`;
    }

    formatBagNetDesc(unitKg) {
      const u = parseFloat(unitKg) || 50;
      if (u === 49) return '50kg @ 49kg net';
      if (u === 48.5) return '50kg @ 48.5kg net';
      return `${u}kg`;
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

    // Shop Owner Loose Stock Summary per Commodity (in kgs -> custom or standard weight bags)
    getLoosePoolByCommodity() {
      const pool = {};
      const prefs = this.looseConvUnitPrefs || {};
      const ensurePoolEntry = (cid) => {
        if (!pool[cid]) {
          pool[cid] = {
            commodityId: cid,
            totalCollectedKg: 0,
            totalConvertedKg: 0,
            inPoolBatchKg: 0,
            inPoolBatchBags: 0,
            inPoolBatchCount: 0,
            shopKg: {}
          };
        }
        return pool[cid];
      };

      // Sum residual loose from all inward/weighed lots (credited to Shop Owner)
      this.state.inwardLots.forEach(lot => {
        const kg = parseFloat(lot.residualLooseKg) || 0;
        if (kg > 0) {
          const entry = ensurePoolEntry(lot.commodityId);
          const sId = lot.currentShopId || lot.originShopId || 'shop_mc';
          entry.totalCollectedKg += kg;
          entry.shopKg[sId] = (entry.shopKg[sId] || 0) + kg;
        }
      });

      // Sum direct loose purchases (small farmers / hamals selling loose kg)
      (this.state.loosePurchases || []).forEach(lp => {
        const kg = parseFloat(lp.kg) || 0;
        if (kg > 0) {
          const entry = ensurePoolEntry(lp.commodityId);
          const sId = lp.shopId || 'shop_mc';
          entry.totalCollectedKg += kg;
          entry.shopKg[sId] = (entry.shopKg[sId] || 0) + kg;
        }
      });

      // Subtract conversions into bag batches / shop lots
      (this.state.looseConversions || []).forEach(conv => {
        const entry = ensurePoolEntry(conv.commodityId);
        entry.totalConvertedKg += parseFloat(conv.kgUsed) || 0;
      });

      // Sum converted batches still held in Shop Owner Loose Pool (not moved to any shop floor yet)
      (this.state.looseBatches || []).forEach(b => {
        if ((b.bags || 0) > 0) {
          const entry = ensurePoolEntry(b.commodityId);
          const bKg = parseFloat(b.totalKg) > 0 ? parseFloat(b.totalKg) : this.calcNetKg(b.bags, b.bagSizeKg || 50);
          entry.inPoolBatchKg += bKg;
          entry.inPoolBatchBags += parseInt(b.bags, 10) || 0;
          entry.inPoolBatchCount += 1;
        }
      });

      Object.values(pool).forEach(entry => {
        const targetUnitKg = parseFloat(prefs[entry.commodityId]) || 49;
        entry.totalCollectedKg = this.round2(entry.totalCollectedKg);
        entry.totalConvertedKg = this.round2(entry.totalConvertedKg);
        entry.inPoolBatchKg = this.round2(entry.inPoolBatchKg);
        entry.movedToFloorKg = Math.max(0, this.round2(entry.totalConvertedKg - entry.inPoolBatchKg));
        entry.availableKg = Math.max(0, this.round2(entry.totalCollectedKg - entry.totalConvertedKg));
        entry.targetUnitKg = targetUnitKg;
        entry.convertible50KgBags = targetUnitKg > 0 ? Math.floor((entry.availableKg + 1e-9) / targetUnitKg) : 0;
        entry.remainingAfterConvKg = Math.max(0, this.round2(entry.availableKg - this.calcNetKg(entry.convertible50KgBags, targetUnitKg)));
        const shopEntries = Object.entries(entry.shopKg || {}).sort((a, b) => b[1] - a[1]);
        entry.primaryShopId = shopEntries.length > 0 ? shopEntries[0][0] : 'shop_mc';
      });

      return pool;
    }

    getSelectedLooseUnitKg(commodityId) {
      const sel = document.getElementById(`conv-unit-select-${commodityId}`);
      if (!this.looseConvUnitPrefs) this.looseConvUnitPrefs = {};
      if (sel) {
        if (sel.value === 'custom') {
          const customEl = document.getElementById(`conv-custom-unit-${commodityId}`);
          const customVal = customEl ? parseFloat(customEl.value) : NaN;
          return !isNaN(customVal) && customVal > 0 ? customVal : 0;
        }
        return parseFloat(sel.value) || 49;
      }
      return parseFloat(this.looseConvUnitPrefs[commodityId]) || 49;
    }

    handleLooseUnitSelectChange(commodityId) {
      const sel = document.getElementById(`conv-unit-select-${commodityId}`);
      if (!sel) return;
      if (!this.looseConvUnitPrefs) this.looseConvUnitPrefs = {};
      if (!this.looseConvCustomMode) this.looseConvCustomMode = {};

      const isCustom = sel.value === 'custom';
      this.looseConvCustomMode[commodityId] = isCustom;
      const customWrap = document.getElementById(`conv-custom-unit-wrap-${commodityId}`);
      if (customWrap) customWrap.classList.toggle('hidden', !isCustom);

      if (isCustom) {
        const customEl = document.getElementById(`conv-custom-unit-${commodityId}`);
        if (customEl && (!customEl.value || parseFloat(customEl.value) <= 0)) {
          customEl.value = this.looseConvUnitPrefs[commodityId] && this.looseConvUnitPrefs[commodityId] !== 49 && this.looseConvUnitPrefs[commodityId] !== 48.5
            ? this.looseConvUnitPrefs[commodityId]
            : 25;
        }
        const val = customEl ? parseFloat(customEl.value) : 25;
        if (val > 0) this.looseConvUnitPrefs[commodityId] = val;
        if (customEl) setTimeout(() => customEl.focus(), 10);
      } else {
        this.looseConvUnitPrefs[commodityId] = parseFloat(sel.value) || 49;
      }

      const pool = this.getLoosePoolByCommodity()[commodityId];
      const unitKg = this.getSelectedLooseUnitKg(commodityId);
      const bagsInput = document.getElementById(`conv-bags-input-${commodityId}`);
      if (bagsInput && pool && unitKg > 0) {
        const maxBags = Math.floor((pool.availableKg + 1e-9) / unitKg);
        bagsInput.value = Math.max(1, maxBags);
      }
      this.updateLooseConvPreview(commodityId);
      this.renderKPIs();
    }

    handleLooseCustomUnitInput(commodityId) {
      if (!this.looseConvUnitPrefs) this.looseConvUnitPrefs = {};
      if (!this.looseConvCustomMode) this.looseConvCustomMode = {};
      this.looseConvCustomMode[commodityId] = true;
      const unitKg = this.getSelectedLooseUnitKg(commodityId);
      if (unitKg > 0) {
        this.looseConvUnitPrefs[commodityId] = unitKg;
        const pool = this.getLoosePoolByCommodity()[commodityId];
        const bagsInput = document.getElementById(`conv-bags-input-${commodityId}`);
        if (bagsInput && pool) {
          const maxBags = Math.floor((pool.availableKg + 1e-9) / unitKg);
          if (maxBags >= 1) bagsInput.value = maxBags;
        }
      }
      this.updateLooseConvPreview(commodityId);
      this.renderKPIs();
    }

    fillMaxLooseBags(commodityId) {
      const pool = this.getLoosePoolByCommodity()[commodityId];
      const unitKg = this.getSelectedLooseUnitKg(commodityId);
      const bagsInput = document.getElementById(`conv-bags-input-${commodityId}`);
      if (!pool || !bagsInput) return;
      if (!unitKg || unitKg <= 0) {
        alert('Enter a valid bag weight (kg) first.');
        return;
      }
      const maxBags = Math.floor((pool.availableKg + 1e-9) / unitKg);
      if (maxBags < 1) {
        alert(`Available loose stock is ${pool.availableKg} kg, which is less than 1 × ${unitKg} kg bag. Enter a smaller custom weight (≤ ${pool.availableKg} kg).`);
        return;
      }
      bagsInput.value = maxBags;
      this.updateLooseConvPreview(commodityId);
    }

    updateLooseConvPreview(commodityId) {
      const pool = this.getLoosePoolByCommodity()[commodityId];
      const previewEl = document.getElementById(`conv-live-preview-${commodityId}`);
      const pillEl = document.getElementById(`conv-convertible-pill-${commodityId}`);
      const batchInput = document.getElementById(`conv-batch-id-${commodityId}`);
      const bagsInput = document.getElementById(`conv-bags-input-${commodityId}`);
      if (!pool || !previewEl) return;

      const unitKg = this.getSelectedLooseUnitKg(commodityId);
      const bags = bagsInput ? (parseInt(bagsInput.value, 10) || 0) : 0;
      const batchCode = ((batchInput && batchInput.value) || '').trim().toUpperCase() || 'BATCH';

      if (!unitKg || unitKg <= 0) {
        if (pillEl) pillEl.textContent = `Enter valid kg/bag`;
        previewEl.textContent = 'Enter a valid weight per bag (kg) above 0.';
        previewEl.className = 'text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800';
        return;
      }

      const maxBags = Math.floor((pool.availableKg + 1e-9) / unitKg);
      const remAfterMax = Math.max(0, this.round2(pool.availableKg - this.calcNetKg(maxBags, unitKg)));
      if (pillEl) {
        pillEl.textContent = `${maxBags} Bag(s) @ ${unitKg}kg (+${remAfterMax}kg)`;
      }

      if (bags <= 0) {
        previewEl.textContent = 'Enter at least 1 bag to convert.';
        previewEl.className = 'text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800';
        return;
      }

      const kgUsed = this.calcNetKg(bags, unitKg);
      if (kgUsed > pool.availableKg + 1e-6) {
        previewEl.textContent = `Cannot pack ${bags} × ${unitKg} kg = ${kgUsed} kg (only ${pool.availableKg} kg unconverted available). Reduce bags or bag weight.`;
        previewEl.className = 'text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800';
        return;
      }

      const remKg = Math.max(0, this.round2(pool.availableKg - kgUsed));
      previewEl.textContent = `Batch ${batchCode}: ${bags} Bag(s) × ${unitKg} kg = ${kgUsed} kg → Stays in Loose Pool • Remaining Loose: ${remKg} kg`;
      previewEl.className = 'text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900';
    }

    refreshLooseCardPreview(commodityId) {
      this.handleLooseUnitSelectChange(commodityId);
    }

    // -------------------------------------------------------------
    // DROPDOWN POPULATORS (SHARED HELPERS)
    // -------------------------------------------------------------
    populateEntitySelect(selectId, items, labelFn, placeholder) {
      const el = document.getElementById(selectId);
      if (!el) return;
      const prev = el.value;
      el.innerHTML = `<option value="" disabled selected>${placeholder}</option>` +
        items.map(item => `<option value="${item.id}">${this.escape(labelFn(item))}</option>`).join('');
      if (prev && items.some(i => i.id === prev)) el.value = prev;
    }

    populateFilterDropdowns() {
      const shopSelect = document.getElementById('filter-shop');
      if (shopSelect) {
        const currentShop = shopSelect.value;
        shopSelect.innerHTML = `<option value="">🏪 All Shops & Godown</option>` +
          (this.state.masters.shops || []).map(s => `<option value="${s.id}">${this.escape(s.name)} (${this.escape(s.city)})</option>`).join('');
        shopSelect.value = currentShop;
      }

      const farmerSelect = document.getElementById('filter-farmer');
      const currentFarmer = farmerSelect.value;
      farmerSelect.innerHTML = `<option value="">👤 All Farmers & Market</option>` +
        `<option value="__MARKET__">🛒 Market Purchases (Own Stock)</option>` +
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

    syncDefaultLocationForShop(shopSelectId, locSelectId) {
      const shopEl = document.getElementById(shopSelectId);
      const locEl = document.getElementById(locSelectId);
      if (!shopEl || !locEl || (this.state.masters.locations || []).length === 0) return;
      const sid = shopEl.value;
      const prefLoc = sid === 'shop_pc' ? 'loc_pc_floor' : (sid === 'shop_gd' ? 'loc_main_godown' : 'loc_mc_floor');
      locEl.value = this.state.masters.locations.some(l => l.id === prefLoc)
        ? prefLoc
        : this.state.masters.locations[0].id;
    }

    populateInwardDropdowns() {
      this.populateEntitySelect('inward-shop', this.state.masters.shops || [], s => `${s.name} — ${s.city}`, '-- Select Shop / Yard --');
      this.populateEntitySelect('inward-farmer', this.state.masters.farmers, f => `${f.name}${f.village ? ` (${f.village})` : ''}`, '-- Select Farmer --');
      this.populateEntitySelect('inward-commodity', this.state.masters.commodities, c => `${c.name} [${c.localName || c.code}] - ${c.unitKg}kg`, '-- Select Commodity --');
      this.populateEntitySelect('inward-location', this.state.masters.locations, l => l.name, '-- Select Location --');

      const shopSelect = document.getElementById('inward-shop');
      if (shopSelect && !shopSelect.value) {
        shopSelect.value = this.filters.shopId || ((this.state.masters.shops || [])[0] ? this.state.masters.shops[0].id : '');
      }

      const commSelect = document.getElementById('inward-commodity');
      const uradComm = this.state.masters.commodities.find(c => c.code === 'UD');
      if (commSelect && !commSelect.value && uradComm) commSelect.value = uradComm.id;

      const locSelect = document.getElementById('inward-location');
      if (locSelect && !locSelect.value) {
        this.syncDefaultLocationForShop('inward-shop', 'inward-location');
      }
    }

    populateEditLotDropdowns() {
      this.populateEntitySelect('edit-lot-shop', this.state.masters.shops || [], s => `${s.name} (${s.city})`, '-- Select Shop / Yard --');
      this.populateEntitySelect('edit-lot-farmer', this.state.masters.farmers, f => `${f.name}${f.village ? ` (${f.village})` : ''}`, '-- Select Farmer --');
      this.populateEntitySelect('edit-lot-commodity', this.state.masters.commodities, c => `${c.name} [${c.localName || c.code}] - ${c.unitKg}kg`, '-- Select Commodity --');
      this.populateEntitySelect('edit-lot-location', this.state.masters.locations, l => l.name, '-- Select Location --');
      this.populateBuyerDropdown('edit-lot-buyer');
    }

    populateEditShopLotDropdowns() {
      this.populateEntitySelect('edit-shoplot-shop', this.state.masters.shops || [], s => `${s.name} (${s.city})`, '-- Select Shop / Yard --');
      this.populateEntitySelect('edit-shoplot-location', this.state.masters.locations || [], l => l.name, '-- Select Storage Location --');
      this.populateEntitySelect('edit-shoplot-commodity', this.state.masters.commodities, c => `${c.name} (${c.code})`, '-- Select Commodity --');
      this.populateBuyerDropdown('edit-shoplot-buyer');
    }

    populateBuyerDropdown(selectId = 'sell-buyer') {
      this.populateEntitySelect(selectId, this.state.masters.buyers, b => b.name, '-- Select APMC Buyer --');
    }

    updateInwardLotPreview() {
      const commId = document.getElementById('inward-commodity').value;
      const preview = document.getElementById('inward-lot-preview');
      preview.value = commId ? this.getNextLotId(commId) : 'Select Commodity';
    }

    // -------------------------------------------------------------
    // INWARD / MARKET PURCHASE SUBMISSION
    // -------------------------------------------------------------
    toggleInwardSourceFields() {
      const sourceType = document.getElementById('inward-source-type').value;
      const farmerWrap = document.getElementById('inward-farmer-wrap');
      const marketWrap = document.getElementById('inward-market-wrap');
      const farmerEl = document.getElementById('inward-farmer');
      const marketEl = document.getElementById('inward-purchase-source');
      const bagsWrap = document.getElementById('inward-bags-wrap');
      const looseKgWrap = document.getElementById('inward-loose-kg-wrap');
      const bagsEl = document.getElementById('inward-bags');
      const looseKgEl = document.getElementById('inward-loose-kg');

      const isFarmer = sourceType === 'farmer';
      const isLooseBuy = sourceType === 'loose_buy';
      if (farmerWrap) farmerWrap.classList.toggle('hidden', !isFarmer);
      if (marketWrap) marketWrap.classList.toggle('hidden', isFarmer);
      if (farmerEl) farmerEl.required = isFarmer;
      if (marketEl) marketEl.required = !isFarmer;

      if (bagsWrap) bagsWrap.classList.toggle('hidden', isLooseBuy);
      if (looseKgWrap) looseKgWrap.classList.toggle('hidden', !isLooseBuy);
      if (bagsEl) bagsEl.required = !isLooseBuy;
      if (looseKgEl) looseKgEl.required = isLooseBuy;

      if (isLooseBuy) {
        const previewEl = document.getElementById('inward-lot-preview');
        if (previewEl) previewEl.value = 'LOOSE POOL (kg)';
      } else {
        this.updateInwardLotPreview();
      }
    }

    openNewInwardModal() {
      this.populateInwardDropdowns();
      const sourceEl = document.getElementById('inward-source-type');
      if (sourceEl) sourceEl.value = 'farmer';
      this.toggleInwardSourceFields();
      document.getElementById('inward-datetime').value = this.getLocalDatetimeNow();
      this.openModal('modal-inward');
      this.updateInwardLotPreview();
    }

    handleInwardSubmit(e) {
      e.preventDefault();
      const currentShopId = document.getElementById('inward-shop').value;
      const sourceType = document.getElementById('inward-source-type').value || 'farmer';
      const farmerId = sourceType === 'farmer' ? document.getElementById('inward-farmer').value : '';
      const purchaseSource = sourceType !== 'farmer' ? document.getElementById('inward-purchase-source').value.trim() : '';
      const purchaseRatePerQtl = sourceType !== 'farmer' ? (parseFloat(document.getElementById('inward-purchase-rate').value) || 0) : 0;
      const commodityId = document.getElementById('inward-commodity').value;
      const arrivalDateTime = document.getElementById('inward-datetime').value;
      const locationId = document.getElementById('inward-location').value;

      if (sourceType === 'loose_buy') {
        const looseKg = parseFloat(document.getElementById('inward-loose-kg').value);
        if (!currentShopId || !commodityId || !locationId || isNaN(looseKg) || looseKg <= 0) {
          alert('Please fill Shop, Commodity, Location, and Loose Weight (kg) properly.');
          return;
        }
        if (!purchaseSource) {
          alert('Please enter who sold the loose stock (e.g., Hamal / Small Farmer).');
          return;
        }
        if (!this.state.loosePurchases) this.state.loosePurchases = [];
        this.state.loosePurchases.unshift({
          id: this.generateId('lp'),
          dateTime: arrivalDateTime,
          shopId: currentShopId,
          locationId,
          commodityId,
          sellerName: purchaseSource,
          kg: this.round2(looseKg),
          ratePerQtl: purchaseRatePerQtl,
          totalAmount: purchaseRatePerQtl > 0 ? this.round2((looseKg / 100) * purchaseRatePerQtl) : 0
        });
        this.saveState();
        this.closeModal('modal-inward');
        document.getElementById('form-inward').reset();
        const sourceEl = document.getElementById('inward-source-type');
        if (sourceEl) sourceEl.value = 'farmer';
        this.toggleInwardSourceFields();
        this.renderAll();
        this.navigate('shopstock');
        this.showToast(`Added ${looseKg} kg loose stock from ${purchaseSource} to Shop Loose Pool.`);
        return;
      }

      const unweighedBags = parseFloat(document.getElementById('inward-bags').value);

      if (!currentShopId || !commodityId || !locationId || isNaN(unweighedBags) || unweighedBags <= 0) {
        alert('Please fill all mandatory fields properly.');
        return;
      }
      if (sourceType === 'farmer' && !farmerId) {
        alert('Please select a Farmer.');
        return;
      }
      if (sourceType === 'market' && !purchaseSource) {
        alert('Please enter where the market purchase was bought from.');
        return;
      }

      const comm = this.state.masters.commodities.find(c => c.id === commodityId);
      const rawCustomLot = (document.getElementById('inward-lot-preview')?.value || '').trim();
      const lotId = (rawCustomLot && rawCustomLot !== 'Select Commodity')
        ? rawCustomLot.toUpperCase()
        : this.getNextLotId(commodityId);
      const lotExists = this.isLotCodeTaken(lotId);
      if (lotExists) {
        alert(`Lot ID "${lotId}" already exists (even if sold/moved/batched, Lot IDs cannot be reused). Please enter a unique Lot ID.`);
        return;
      }
      const lotRecord = {
        lotId,
        originShopId: currentShopId,
        currentShopId,
        sourceType,
        farmerId,
        purchaseSource,
        purchaseRatePerQtl,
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
        soldDateTime: '',
        movementHistory: [{
          id: this.generateId('mv'),
          dateTime: arrivalDateTime,
          action: sourceType === 'market' ? 'Market Purchase' : 'Farmer Arrival',
          fromShopId: '',
          fromLocationId: '',
          toShopId: currentShopId,
          toLocationId: locationId,
          bags: unweighedBags,
          reason: sourceType === 'market' ? `Bought from: ${purchaseSource}` : 'Farmer brought stock',
          vehicleNo: '',
          notes: ''
        }]
      };

      this.state.inwardLots.unshift(lotRecord);
      this.saveState();
      this.closeModal('modal-inward');
      document.getElementById('form-inward').reset();
      const sourceEl = document.getElementById('inward-source-type');
      if (sourceEl) sourceEl.value = 'farmer';
      this.toggleInwardSourceFields();
      this.renderAll();
      this.navigate('inward');
    }

    // -------------------------------------------------------------
    // WEIGHING WORKFLOW (SAVE AS WEIGHED NOT SOLD, OR WEIGH & SELL)
    // -------------------------------------------------------------
    openWeighModal(lotId) {
      const lot = this.state.inwardLots.find(l => l.lotId === lotId);
      if (!lot) return;

      const owner = this.getOwnerDisplay(lot);
      const comm = this.state.masters.commodities.find(c => c.id === lot.commodityId) || { name: 'Unknown', unitKg: 50 };

      document.getElementById('weigh-lot-id').value = lot.lotId;
      document.getElementById('weigh-display-lot').textContent = lot.lotId;
      document.getElementById('weigh-display-farmer').textContent = owner.name;
      document.getElementById('weigh-display-commodity').textContent = `${comm.name} (${comm.localName || comm.code})`;
      document.getElementById('weigh-display-rawbags').textContent = `${lot.unweighedBags} raw bags`;

      const defaultUnit = comm.unitKg === 100 ? '100' : '49';
      document.getElementById('weigh-unit-kg').value = defaultUnit;
      document.getElementById('weigh-unit-label').textContent = defaultUnit;
      document.getElementById('weigh-datetime').value = this.getLocalDatetimeNow();

      const unitKg = parseFloat(defaultUnit) || 49;
      const estBags = Math.floor(lot.unweighedBags);
      this.weighInputMode = 'bags';
      this.syncWeighPresetUI(unitKg);
      const rateEl = document.getElementById('weigh-rate');
      if (rateEl) rateEl.value = lot.weighedRatePerQtl || lot.purchaseRatePerQtl || '';
      document.getElementById('weigh-input-total-kg').value = this.calcNetKg(estBags, unitKg);
      document.getElementById('weigh-input-bags').value = estBags;
      document.getElementById('weigh-input-loose').value = 0;

      this.updateWeighCalculations();
      this.openModal('modal-weigh');
    }

    syncWeighPresetUI(unitKg) {
      const btn49 = document.getElementById('weigh-preset-49');
      const btn485 = document.getElementById('weigh-preset-485');
      const badge = document.getElementById('weigh-deduction-badge');
      const activeCls = 'text-left p-2.5 rounded-xl border-2 border-indigo-600 bg-white shadow-sm transition-all';
      const inactiveCls = 'text-left p-2.5 rounded-xl border border-slate-300 bg-white/80 hover:border-amber-500 transition-all';
      if (btn49) btn49.className = unitKg === 49 ? activeCls : inactiveCls;
      if (btn485) btn485.className = unitKg === 48.5 ? activeCls : inactiveCls;
      if (badge) {
        if (unitKg === 49) {
          badge.textContent = '-1 kg Empty Bag (Clean)';
          badge.className = 'px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold';
        } else if (unitKg === 48.5) {
          badge.textContent = '-1.5 kg (Bag + 0.5 kg Karda)';
          badge.className = 'px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold';
        } else if (unitKg === 50) {
          badge.textContent = '50 kg Flat (No Deduction)';
          badge.className = 'px-2 py-0.5 rounded-full bg-slate-200 text-slate-800 text-[10px] font-extrabold';
        } else {
          badge.textContent = `${unitKg} kg Bag`;
          badge.className = 'px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-extrabold';
        }
      }
    }

    setWeighUnitPreset(unitKg) {
      const sel = document.getElementById('weigh-unit-kg');
      if (sel) sel.value = String(unitKg);
      this.handleWeighUnitChange();
    }

    handleWeighUnitChange() {
      const unitKg = parseFloat(document.getElementById('weigh-unit-kg').value) || 49;
      document.getElementById('weigh-unit-label').textContent = unitKg;
      this.syncWeighPresetUI(unitKg);
      if (this.weighInputMode === 'total') {
        this.handleWeighTotalChange();
      } else {
        this.handleWeighBagOrLooseChange();
      }
    }

    handleWeighTotalChange() {
      this.weighInputMode = 'total';
      const unitKg = parseFloat(document.getElementById('weigh-unit-kg').value) || 49;
      const totalKg = parseFloat(document.getElementById('weigh-input-total-kg').value);
      if (!isNaN(totalKg) && totalKg >= 0) {
        const bags = Math.floor((totalKg + 1e-9) / unitKg);
        const loose = Math.max(0, Math.round((totalKg - this.calcNetKg(bags, unitKg)) * 100) / 100);
        document.getElementById('weigh-input-bags').value = bags;
        document.getElementById('weigh-input-loose').value = loose;
      }
      this.updateWeighCalculations();
    }

    handleWeighBagOrLooseChange() {
      this.weighInputMode = 'bags';
      const unitKg = parseFloat(document.getElementById('weigh-unit-kg').value) || 49;
      const bags = parseInt(document.getElementById('weigh-input-bags').value, 10) || 0;
      const loose = parseFloat(document.getElementById('weigh-input-loose').value) || 0;
      document.getElementById('weigh-input-total-kg').value = Math.round((this.calcNetKg(bags, unitKg) + loose) * 100) / 100;
      this.updateWeighCalculations();
    }

    updateWeighCalculations() {
      const unitKg = parseFloat(document.getElementById('weigh-unit-kg').value) || 49;
      const bags = parseInt(document.getElementById('weigh-input-bags').value, 10) || 0;
      const loose = parseFloat(document.getElementById('weigh-input-loose').value) || 0;
      const wholeKg = this.calcNetKg(bags, unitKg);
      const totalKg = Math.round((wholeKg + loose) * 100) / 100;

      let tareNote = '';
      if (unitKg === 49) {
        tareNote = ` • ${bags} kg bag wt excluded`;
      } else if (unitKg === 48.5) {
        const deductedKg = Math.round(bags * 1.5 * 100) / 100;
        tareNote = ` • ${deductedKg} kg bag+karda excluded`;
      }

      const bagKind = (unitKg === 49 || unitKg === 48.5) ? `× 50kg Bags (@ ${unitKg} kg net)` : `Whole Bags (@ ${unitKg} kg)`;
      document.getElementById('weigh-live-calc-text').textContent =
        `Yield: ${bags} ${bagKind} = ${wholeKg} kg Product Net + ${loose} kg Loose = ${totalKg} kg Net (${(totalKg / 100).toFixed(2)} Qtl)${tareNote}`;
      document.getElementById('weigh-loose-notice-kg').textContent = `${loose} kg`;
    }

    handleWeighSubmit(e, sellImmediately = false) {
      if (e) e.preventDefault();
      const lotId = document.getElementById('weigh-lot-id').value;
      const lot = this.state.inwardLots.find(l => l.lotId === lotId);
      if (!lot) return;

      const unitKg = parseFloat(document.getElementById('weigh-unit-kg').value) || 49;
      const weighedBags = parseInt(document.getElementById('weigh-input-bags').value, 10);
      const residualLooseKg = parseFloat(document.getElementById('weigh-input-loose').value);
      const weighedDateTime = document.getElementById('weigh-datetime').value;

      if (isNaN(weighedBags) || weighedBags < 0 || isNaN(residualLooseKg) || residualLooseKg < 0) {
        alert('Please enter valid bag and loose weights.');
        return;
      }

      const weighRateInput = document.getElementById('weigh-rate');
      const weighedRatePerQtl = weighRateInput && weighRateInput.value !== ''
        ? (parseFloat(weighRateInput.value) || 0)
        : (lot.weighedRatePerQtl || lot.purchaseRatePerQtl || 0);
      const initialNetKg = this.calcNetKg(weighedBags, unitKg);

      lot.weighedBags = weighedBags;
      lot.weighUnitKg = unitKg;
      lot.initialWeighedNetKg = initialNetKg;
      lot.currentNetKg = initialNetKg;
      lot.weighedRatePerQtl = weighedRatePerQtl;
      lot.residualLooseKg = residualLooseKg;
      lot.weighedDateTime = weighedDateTime;
      lot.status = 'Weighed (Not Sold)';
      this.appendMovement(lot, {
        dateTime: weighedDateTime,
        action: 'Weighed Stock',
        fromShopId: lot.currentShopId,
        fromLocationId: lot.locationId,
        toShopId: lot.currentShopId,
        toLocationId: lot.locationId,
        bags: weighedBags,
        reason: `${weighedBags} bags (${this.formatBagNetDesc(unitKg)} = ${initialNetKg}kg net${weighedRatePerQtl > 0 ? ` @ ₹${weighedRatePerQtl}/Qtl` : ''}) + ${residualLooseKg}kg loose`
      });

      this.saveState();
      this.closeModal('modal-weigh');
      this.renderAll();

      if (sellImmediately) {
        this.redirectToBillingPortal('farmer', lot.lotId);
      }
    }

    formatCommodityForBilling(comm) {
      if (!comm) return 'Unknown Commodity';
      const id = String(comm.id || '').toLowerCase();
      const combined = `${comm.name || ''} ${comm.localName || ''}`;
      if (id === 'comm_tr' || /pigeon\s*pea|toor|tuvar|\btur\b/i.test(combined)) return 'Tur (Pigeon Pea)';
      if (id === 'comm_mg' || /green\s*gram|moong/i.test(combined)) return 'Moong';
      if (id === 'comm_ud' || /black\s*gram|urad/i.test(combined)) return 'Urad';
      if (id === 'comm_ch' || /bengal\s*gram|chana/i.test(combined)) return 'Chana (Bengal Gram)';
      if (/soyabean|soybean/i.test(combined)) return 'Soyabean';
      if (comm.localName && comm.name && comm.localName.toLowerCase() !== comm.name.toLowerCase()) {
        return `${comm.localName} (${comm.name})`;
      }
      return comm.name || comm.localName || 'Unknown Commodity';
    }

    redirectToBillingPortal(targetType, targetId) {
      this.saveState();

      let payload = null;
      if (targetType === 'farmer') {
        const lot = this.state.inwardLots.find(l => l.lotId === targetId);
        if (!lot) return;
        const commObj = this.state.masters.commodities.find(c => c.id === lot.commodityId);
        const unitKg = lot.weighUnitKg || (commObj && commObj.unitKg) || 50;
        const availBags = this.getLotAvailableBags(lot.lotId);
        const bags = availBags > 0 ? availBags : (lot.weighedBags || lot.unweighedBags || 0);
        const initialWeighedKg = (lot.initialWeighedNetKg > 0 && (lot.weighedBags || 0) > 0)
          ? this.round2((bags / Math.max(1, lot.weighedBags)) * lot.initialWeighedNetKg)
          : this.calcNetKg(bags, unitKg);
        const currentNetKg = this.getLotCurrentNetKg(lot, bags);
        const netQtyQntl = Math.round((currentNetKg / 100) * 1000) / 1000;
        const weighedNetQtyQntl = Math.round((initialWeighedKg / 100) * 1000) / 1000;
        const weighedRatePerQtl = lot.weighedRatePerQtl || lot.purchaseRatePerQtl || 0;
        const shopId = lot.currentShopId || lot.shopId || 'shop_mc';
        const originShop = lot.originShopId || shopId;
        const firmId = (shopId === 'shop_pc' || (shopId === 'shop_gd' && originShop === 'shop_pc')) ? 'firm2' : 'firm1';
        const sourceType = lot.sourceType || (lot.farmerId ? 'farmer' : 'market');
        const owner = this.getOwnerDisplay(lot);
        const farmerName = sourceType === 'market'
          ? (lot.purchaseSource ? `Market: ${lot.purchaseSource}` : 'Own Market Purchase')
          : owner.name;

        payload = {
          from: 'gtco',
          targetType: 'farmer',
          targetId: lot.lotId,
          lotId: lot.lotId,
          shopId,
          firmId,
          sourceType,
          billType: sourceType === 'farmer' ? 'unpaid' : 'tax_paid',
          farmer: farmerName,
          commodity: this.formatCommodityForBilling(commObj),
          bags: String(bags),
          netQty: String(netQtyQntl),
          weighedNetQty: String(weighedNetQtyQntl),
          weighedRatePerQtl: weighedRatePerQtl ? String(weighedRatePerQtl) : '',
          unitKg: String(unitKg),
          createdAt: new Date().toISOString()
        };
      } else {
        const sl = (this.state.shopStockLots || []).find(s => s.id === targetId);
        if (!sl) return;
        const commObj = this.state.masters.commodities.find(c => c.id === sl.commodityId);
        const unitKg = sl.bagSizeKg || (commObj && commObj.unitKg) || 50;
        const bags = sl.bags || 0;
        const totalKg = (sl.totalKg && sl.totalKg > 0) ? sl.totalKg : this.calcNetKg(bags, unitKg);
        const initialWeighedKg = sl.initialWeighedNetKg > 0 ? sl.initialWeighedNetKg : totalKg;
        const netQtyQntl = Math.round((totalKg / 100) * 1000) / 1000;
        const weighedNetQtyQntl = Math.round((initialWeighedKg / 100) * 1000) / 1000;
        const weighedRatePerQtl = sl.weighedRatePerQtl || 0;
        const shopId = sl.shopId || 'shop_mc';
        const firmId = shopId === 'shop_pc' ? 'firm2' : 'firm1';

        payload = {
          from: 'gtco',
          targetType: 'shop',
          targetId: sl.id,
          lotId: sl.shopLotId,
          shopId,
          firmId,
          sourceType: 'shop',
          billType: 'tax_paid',
          farmer: 'SHOP OWNER (50kg Conv.)',
          commodity: this.formatCommodityForBilling(commObj),
          bags: String(bags),
          netQty: String(netQtyQntl),
          weighedNetQty: String(weighedNetQtyQntl),
          weighedRatePerQtl: weighedRatePerQtl ? String(weighedRatePerQtl) : '',
          unitKg: String(unitKg),
          createdAt: new Date().toISOString()
        };
      }

      if (!payload) return;

      try {
        localStorage.setItem(PENDING_BILL_HANDOFF_KEY, JSON.stringify(payload));
      } catch (err) {
        console.warn('Could not save pending bill handoff', err);
      }

      if (this.isPickMode && window.opener && !window.opener.closed) {
        this.broadcastBridgeMessage('GTCO_SELECT_LOT', { payload });
        const titleEl = document.getElementById('gtco-pick-mode-title');
        if (titleEl) {
          titleEl.innerHTML = `Sent Lot <strong>${this.escape(payload.lotId)}</strong> (${this.escape(payload.commodity)}) to APMC Billing Portal!`;
        }
        try { window.opener.focus(); } catch (e) { /* ignore */ }
        window.close();
        return;
      }

      this.broadcastBridgeMessage('GTCO_STATE_SYNC');

      const params = new URLSearchParams({
        from: 'gtco',
        targetType: payload.targetType,
        targetId: String(payload.targetId),
        lotId: String(payload.lotId),
        shopId: String(payload.shopId),
        firmId: payload.firmId,
        sourceType: payload.sourceType,
        billType: payload.billType,
        farmer: payload.farmer,
        commodity: payload.commodity,
        bags: payload.bags,
        netQty: payload.netQty,
        weighedNetQty: payload.weighedNetQty,
        weighedRatePerQtl: payload.weighedRatePerQtl,
        unitKg: payload.unitKg
      });

      const baseUrl = this.resolveApmcBillsBaseUrl();
      window.location.href = `${baseUrl}?${params.toString()}`;
    }

    // -------------------------------------------------------------
    // SELLING WORKFLOW (FULL OR PARTIAL BAGS FOR FARMER & SHOP LOTS)
    // -------------------------------------------------------------
    openSellModal(targetType, targetId) {
      this.populateBuyerDropdown('sell-buyer');
      document.getElementById('sell-target-type').value = targetType;
      document.getElementById('sell-target-id').value = targetId;

      let displayLot = '';
      let displayOwner = '';
      let commodityId = '';
      let availBags = 0;
      let unitKg = 50;
      let existingBuyerId = '';
      let existingBill = '';
      let existingRate = 7600;
      let existingDate = this.getLocalDatetimeNow();
      let isEdit = false;
      let initialWeighedKg = 0;
      let currentNetKg = 0;
      let weighedRate = 0;

      if (targetType === 'farmer') {
        const lot = this.state.inwardLots.find(l => l.lotId === targetId);
        if (!lot) return;
        const owner = this.getOwnerDisplay(lot);
        const commObj = this.state.masters.commodities.find(c => c.id === lot.commodityId);
        displayLot = lot.lotId;
        displayOwner = `${owner.name} • ${this.getShop(lot.currentShopId).shortName}`;
        commodityId = lot.commodityId;
        isEdit = lot.status === 'Sold';
        availBags = isEdit
          ? (lot.weighedBags || Math.floor(lot.unweighedBags) || 0)
          : this.getLotAvailableBags(lot.lotId);
        unitKg = lot.weighUnitKg || (commObj && commObj.unitKg) || 50;
        existingBuyerId = lot.buyerId || '';
        existingBill = lot.billNumber || '';
        weighedRate = lot.weighedRatePerQtl || lot.purchaseRatePerQtl || 0;
        existingRate = lot.ratePerQtl || weighedRate || 7600;
        initialWeighedKg = this.getLotWeighedNetKg(lot);
        currentNetKg = isEdit
          ? (lot.soldNetKg > 0 ? lot.soldNetKg : initialWeighedKg)
          : this.getLotCurrentNetKg(lot, availBags);
        if (lot.soldDateTime) existingDate = lot.soldDateTime.slice(0, 16);
      } else {
        const shopLot = (this.state.shopStockLots || []).find(sl => sl.id === targetId);
        if (!shopLot) return;
        displayLot = shopLot.shopLotId;
        displayOwner = `SHOP OWNER (50kg Loose Conv.) • ${this.getShop(shopLot.shopId).shortName}`;
        commodityId = shopLot.commodityId;
        availBags = shopLot.bags || 0;
        unitKg = shopLot.bagSizeKg || 50;
        isEdit = shopLot.status === 'Sold';
        existingBuyerId = shopLot.buyerId || '';
        existingBill = shopLot.billNumber || '';
        weighedRate = shopLot.weighedRatePerQtl || 0;
        existingRate = shopLot.ratePerQtl || weighedRate || 7600;
        initialWeighedKg = shopLot.initialWeighedNetKg > 0 ? shopLot.initialWeighedNetKg : (shopLot.totalKg || this.calcNetKg(availBags, unitKg));
        currentNetKg = isEdit
          ? (shopLot.soldNetKg > 0 ? shopLot.soldNetKg : (shopLot.totalKg || initialWeighedKg))
          : (shopLot.totalKg || this.calcNetKg(availBags, unitKg));
        if (shopLot.soldDateTime) existingDate = shopLot.soldDateTime.slice(0, 16);
      }

      if (!isEdit && availBags <= 0) {
        alert('No remaining bags available in stock to sell for this lot.');
        return;
      }

      const comm = this.state.masters.commodities.find(c => c.id === commodityId) || { name: 'Unknown' };
      this.sellNetKgManuallyEdited = false;
      this.activeSellMeta = { targetType, targetId, availBags, unitKg, isEdit, initialWeighedKg, currentNetKg, weighedRate };

      document.getElementById('sell-modal-title').textContent = isEdit
        ? `Update Sale & Shop Bill (${displayLot})`
        : `Sell Weighed Stock to Buyer (${displayLot})`;
      document.getElementById('sell-display-lot').textContent = displayLot;
      document.getElementById('sell-display-owner').textContent = displayOwner;
      document.getElementById('sell-display-commodity').textContent = comm.name;
      const availNetKg = initialWeighedKg > 0 ? initialWeighedKg : this.calcNetKg(availBags, unitKg);
      document.getElementById('sell-display-qty').textContent = `${availBags} Bags (${availNetKg} kg • ${(availNetKg / 100).toFixed(2)} Qtl)`;
      const weighRateEl = document.getElementById('sell-display-weigh-rate');
      if (weighRateEl) {
        weighRateEl.textContent = weighedRate > 0 ? `Rate @ Weigh: ₹${weighedRate}/Qtl` : this.formatBagNetDesc(unitKg);
      }
      const soldNetEl = document.getElementById('sell-sold-net-kg');
      if (soldNetEl) soldNetEl.value = currentNetKg;

      const bagsInput = document.getElementById('sell-bags');
      const decBtn = document.getElementById('sell-bags-dec');
      const incBtn = document.getElementById('sell-bags-inc');
      const quickPicks = document.getElementById('sell-quick-picks');

      if (bagsInput) {
        bagsInput.min = 1;
        bagsInput.max = Math.max(1, availBags);
        bagsInput.value = availBags;
        bagsInput.disabled = isEdit || availBags <= 1;
      }
      if (decBtn) decBtn.disabled = isEdit || availBags <= 1;
      if (incBtn) incBtn.disabled = isEdit || availBags <= 1;

      if (quickPicks) {
        if (isEdit) {
          quickPicks.innerHTML = `<span class="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-600">Locked on Sold Record</span>`;
        } else if (availBags > 1) {
          const halfBags = Math.floor(availBags / 2);
          const candidates = [1, 2, 3, 5, halfBags, availBags]
            .filter((v, idx, arr) => v >= 1 && v <= availBags && arr.indexOf(v) === idx)
            .sort((a, b) => a - b);
          quickPicks.innerHTML = candidates.map(v => {
            const label = v === availBags ? `All (${v})` : (v === halfBags && v !== 1 && v !== 2 && v !== 3 && v !== 5 ? `Half (${v})` : `${v}`);
            return `<button type="button" onclick="app.setSellBags(${v})" class="px-2 py-0.5 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-600 hover:text-white text-indigo-800 text-[11px] font-bold transition">${label}</button>`;
          }).join('');
        } else {
          quickPicks.innerHTML = `<span class="text-[10px] font-bold text-indigo-700">1 Bag Total</span>`;
        }
      }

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

    setSellBags(bags) {
      const meta = this.activeSellMeta;
      const inp = document.getElementById('sell-bags');
      if (!inp || !meta || meta.isEdit) return;
      const clamped = Math.max(1, Math.min(meta.availBags, parseInt(bags, 10) || 1));
      inp.value = clamped;
      this.sellNetKgManuallyEdited = false;
      this.updateSellAmountPreview();
    }

    handleSellBagsInput() {
      this.sellNetKgManuallyEdited = false;
      this.updateSellAmountPreview();
    }

    handleSellNetKgInput() {
      this.sellNetKgManuallyEdited = true;
      this.updateSellAmountPreview();
    }

    resetSellSoldNetKg() {
      const meta = this.activeSellMeta || { availBags: 0, unitKg: 50, isEdit: false };
      const bagsInput = document.getElementById('sell-bags');
      const sellBags = meta.isEdit ? meta.availBags : (parseInt(bagsInput && bagsInput.value, 10) || meta.availBags);
      const storedKg = this.calcNetKg(sellBags, meta.unitKg || 50);
      const soldNetEl = document.getElementById('sell-sold-net-kg');
      if (soldNetEl) soldNetEl.value = storedKg;
      this.sellNetKgManuallyEdited = false;
      this.updateSellAmountPreview();
    }

    adjustSellBags(delta) {
      const inp = document.getElementById('sell-bags');
      if (!inp || inp.disabled) return;
      const current = parseInt(inp.value, 10) || 1;
      this.setSellBags(current + delta);
    }

    updateSellAmountPreview() {
      const meta = this.activeSellMeta || { targetType: 'farmer', targetId: '', availBags: 0, unitKg: 50, isEdit: false, initialWeighedKg: 0, currentNetKg: 0 };
      const rate = parseFloat(document.getElementById('sell-rate').value) || 0;
      const bagsInput = document.getElementById('sell-bags');
      const soldNetEl = document.getElementById('sell-sold-net-kg');

      let sellBags = meta.isEdit
        ? meta.availBags
        : (bagsInput ? parseInt(bagsInput.value, 10) : meta.availBags);

      if (isNaN(sellBags) || sellBags < 0) sellBags = 0;
      if (sellBags > meta.availBags) sellBags = meta.availBags;

      const unitKg = meta.unitKg || 50;
      const expectedBagsKg = (meta.initialWeighedKg > 0 && meta.availBags > 0)
        ? this.round2((sellBags / meta.availBags) * meta.initialWeighedKg)
        : this.calcNetKg(sellBags, unitKg);
      const defaultSoldKg = (!meta.isEdit && sellBags === meta.availBags && meta.currentNetKg > 0)
        ? meta.currentNetKg
        : (meta.currentNetKg > 0 && meta.availBags > 0 && !meta.isEdit ? this.round2((sellBags / meta.availBags) * meta.currentNetKg) : expectedBagsKg);

      if (soldNetEl && !this.sellNetKgManuallyEdited && !meta.isEdit) {
        soldNetEl.value = defaultSoldKg;
      }

      const sellKg = soldNetEl && soldNetEl.value !== '' ? (parseFloat(soldNetEl.value) || 0) : expectedBagsKg;
      const varianceKg = this.round2(sellKg - expectedBagsKg);
      const remBags = meta.isEdit ? 0 : Math.max(0, meta.availBags - sellBags);
      const remKg = this.calcNetKg(remBags, unitKg);
      const payable = Math.round(((sellKg * rate) / 100) * 100) / 100;

      document.getElementById('sell-buyer-amount').value =
        `₹ ${payable.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

      const varEl = document.getElementById('sell-variance-pill');
      if (varEl) {
        if (varianceKg === 0) {
          varEl.textContent = 'Exact Match (0 kg)';
          varEl.className = 'px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold whitespace-nowrap';
        } else if (varianceKg < 0) {
          varEl.textContent = `${varianceKg} kg Dry/Loss`;
          varEl.className = 'px-2 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-bold whitespace-nowrap';
        } else {
          varEl.textContent = `+${varianceKg} kg Moisture`;
          varEl.className = 'px-2 py-1 rounded-lg bg-cyan-100 text-cyan-900 border border-cyan-200 text-[11px] font-bold whitespace-nowrap';
        }
      }

      const remEl = document.getElementById('sell-remaining-preview');
      if (remEl) {
        const rightHtml = meta.isEdit
          ? `<span class="font-bold text-slate-600">Already Sold (${sellBags} Bags)</span>`
          : (remBags > 0
            ? `<span class="font-bold text-amber-700">Remaining in Stock: ${remBags} Bags (${remKg} kg Net)</span>`
            : `<span class="font-bold text-emerald-700">Full Lot Sale — 0 Bags left</span>`);
        remEl.innerHTML = `<span>Selling: <strong>${sellBags}</strong> Bags (${sellKg} kg Net • ${(sellKg / 100).toFixed(2)} Qtl)</span>${rightHtml}`;
      }

      const btn = document.getElementById('sell-submit-btn');
      if (btn) {
        btn.textContent = meta.isEdit
          ? 'Update Sale'
          : (remBags > 0 ? `Sell ${sellBags} of ${meta.availBags} Bags` : `Confirm Full Sale (${sellBags} Bags)`);
      }
    }

    handleSellSubmit(e) {
      e.preventDefault();
      const targetType = document.getElementById('sell-target-type').value;
      const targetId = document.getElementById('sell-target-id').value;
      const buyerId = document.getElementById('sell-buyer').value;
      const billNumber = document.getElementById('sell-bill-number').value.trim();
      const soldDateTime = document.getElementById('sell-datetime').value;
      const ratePerQtl = parseFloat(document.getElementById('sell-rate').value) || 0;
      const bagsEl = document.getElementById('sell-bags');

      if (!buyerId) {
        alert('Please select which APMC buyer purchased this stock.');
        return;
      }

      const buyerObj = this.state.masters.buyers.find(b => b.id === buyerId);
      let saleRecord = null;

      const soldNetEl = document.getElementById('sell-sold-net-kg');
      const manualSoldNetKg = soldNetEl && soldNetEl.value !== '' ? parseFloat(soldNetEl.value) : NaN;

      if (targetType === 'farmer') {
        const lot = this.state.inwardLots.find(l => l.lotId === targetId);
        if (!lot) return;

        const commObj = this.state.masters.commodities.find(c => c.id === lot.commodityId);
        const unitKg = lot.weighUnitKg || (commObj && commObj.unitKg) || 50;
        const isEdit = lot.status === 'Sold';

        if (isEdit) {
          const bags = lot.weighedBags || 0;
          const weighedKg = this.getLotWeighedNetKg(lot);
          const actualSoldKg = (!isNaN(manualSoldNetKg) && manualSoldNetKg > 0) ? this.round2(manualSoldNetKg) : (lot.soldNetKg > 0 ? lot.soldNetKg : weighedKg);
          const varianceKg = this.round2(actualSoldKg - weighedKg);
          const totalBuyerPayable = Math.round(((actualSoldKg * ratePerQtl) / 100) * 100) / 100;
          lot.initialWeighedNetKg = weighedKg;
          lot.soldNetKg = actualSoldKg;
          lot.currentNetKg = actualSoldKg;
          lot.weightVarianceKg = varianceKg;
          lot.buyerId = buyerId;
          lot.billNumber = billNumber;
          lot.ratePerQtl = ratePerQtl;
          lot.totalBuyerPayable = totalBuyerPayable;
          lot.soldDateTime = soldDateTime;

          const existingSale = this.state.sales.find(s => s.ownerType === 'farmer' && s.lotId === lot.lotId);
          if (existingSale) {
            existingSale.shopId = lot.currentShopId;
            existingSale.sourceType = lot.sourceType || 'farmer';
            existingSale.purchaseSource = lot.purchaseSource || '';
            existingSale.buyerId = buyerId;
            existingSale.billNumber = billNumber;
            existingSale.dateTime = soldDateTime;
            existingSale.soldBags = bags;
            existingSale.bagSizeKg = unitKg;
            existingSale.weighedNetKg = weighedKg;
            existingSale.soldNetKg = actualSoldKg;
            existingSale.weightVarianceKg = varianceKg;
            existingSale.weighedRatePerQtl = lot.weighedRatePerQtl || lot.purchaseRatePerQtl || 0;
            existingSale.residualLooseKg = lot.residualLooseKg || 0;
            existingSale.ratePerQtl = ratePerQtl;
            existingSale.totalBuyerPayable = totalBuyerPayable;
            saleRecord = existingSale;
          }
        } else {
          const availBags = this.getLotAvailableBags(lot.lotId);
          const sellBags = bagsEl ? parseInt(bagsEl.value, 10) : availBags;
          if (isNaN(sellBags) || sellBags < 1 || sellBags > availBags) {
            alert(`Please enter between 1 and ${availBags} bags to sell.`);
            return;
          }

          const origWeighedBags = lot.weighedBags || availBags;
          const parentWeighedKg = this.getLotWeighedNetKg(lot);
          const isPartialSplit = sellBags < availBags;
          const childWeighedKg = isPartialSplit && origWeighedBags > 0
            ? this.round2((sellBags / origWeighedBags) * parentWeighedKg)
            : parentWeighedKg;
          const actualSoldKg = (!isNaN(manualSoldNetKg) && manualSoldNetKg > 0) ? this.round2(manualSoldNetKg) : childWeighedKg;
          const varianceKg = this.round2(actualSoldKg - childWeighedKg);
          const totalBuyerPayable = Math.round(((actualSoldKg * ratePerQtl) / 100) * 100) / 100;

          if (isPartialSplit) {
            const soldLotId = this.getNextSplitLotId(lot.lotId, this.state.inwardLots, 'lotId', 'S');
            const origRaw = lot.unweighedBags || availBags;
            const origWeighed = lot.weighedBags || availBags;
            const rawMoved = Math.min(origRaw, Math.max(sellBags, Math.round((sellBags / Math.max(1, origWeighed)) * origRaw * 10) / 10));

            const soldChildLot = {
              lotId: soldLotId,
              parentLotId: lot.lotId,
              originShopId: lot.originShopId || lot.currentShopId,
              currentShopId: lot.currentShopId,
              sourceType: lot.sourceType || 'farmer',
              farmerId: lot.farmerId || '',
              purchaseSource: lot.purchaseSource || '',
              purchaseRatePerQtl: lot.purchaseRatePerQtl || 0,
              weighedRatePerQtl: lot.weighedRatePerQtl || lot.purchaseRatePerQtl || 0,
              commodityId: lot.commodityId,
              unweighedBags: rawMoved,
              arrivalDateTime: lot.arrivalDateTime,
              locationId: lot.locationId,
              status: 'Sold',
              weighedBags: sellBags,
              weighUnitKg: unitKg,
              initialWeighedNetKg: childWeighedKg,
              soldNetKg: actualSoldKg,
              currentNetKg: actualSoldKg,
              weightVarianceKg: varianceKg,
              residualLooseKg: 0,
              weighedDateTime: lot.weighedDateTime,
              buyerId,
              billNumber,
              ratePerQtl,
              totalBuyerPayable,
              soldDateTime,
              movementHistory: JSON.parse(JSON.stringify(lot.movementHistory || []))
            };

            lot.weighedBags = Math.max(0, origWeighed - sellBags);
            lot.unweighedBags = Math.max(lot.weighedBags, Math.round((origRaw - rawMoved) * 10) / 10);
            lot.initialWeighedNetKg = Math.max(0, this.round2(parentWeighedKg - childWeighedKg));
            if (lot.currentNetKg > 0) {
              lot.currentNetKg = Math.max(0, this.round2(lot.currentNetKg - childWeighedKg));
            }

            this.appendMovement(lot, {
              dateTime: soldDateTime,
              action: `Partial Sale (${sellBags} Bags -> ${soldLotId})`,
              fromShopId: lot.currentShopId,
              fromLocationId: lot.locationId,
              toShopId: lot.currentShopId,
              toLocationId: lot.locationId,
              bags: sellBags,
              refId: soldLotId,
              reason: `Sold ${sellBags} bags (${actualSoldKg} kg${varianceKg ? `, var ${varianceKg > 0 ? '+' : ''}${varianceKg}kg` : ''}) to ${buyerObj ? buyerObj.name : 'Buyer'}; ${lot.weighedBags} bags kept in stock`
            });
            this.appendMovement(soldChildLot, {
              dateTime: soldDateTime,
              action: 'Sold to Buyer (Partial Lot)',
              fromShopId: lot.currentShopId,
              fromLocationId: lot.locationId,
              toShopId: lot.currentShopId,
              toLocationId: lot.locationId,
              bags: sellBags,
              refId: soldLotId,
              reason: `Sold ${sellBags} of ${availBags} bags (${actualSoldKg} kg vs ${childWeighedKg} kg weighed) from ${lot.lotId} to ${buyerObj ? buyerObj.name : 'Buyer'}${billNumber ? ` (Bill #${billNumber})` : ''}`
            });

            this.state.inwardLots.unshift(soldChildLot);

            saleRecord = {
              id: this.generateId('sale'),
              ownerType: 'farmer',
              shopId: lot.currentShopId,
              sourceType: lot.sourceType || 'farmer',
              purchaseSource: lot.purchaseSource || '',
              lotId: soldLotId,
              parentLotId: lot.lotId,
              isSplitSale: true,
              farmerId: lot.farmerId || '',
              commodityId: lot.commodityId,
              buyerId,
              billNumber,
              dateTime: soldDateTime,
              soldBags: sellBags,
              bagSizeKg: unitKg,
              weighedNetKg: childWeighedKg,
              soldNetKg: actualSoldKg,
              weightVarianceKg: varianceKg,
              weighedRatePerQtl: lot.weighedRatePerQtl || lot.purchaseRatePerQtl || 0,
              residualLooseKg: 0,
              ratePerQtl,
              totalBuyerPayable
            };
            this.state.sales.unshift(saleRecord);
          } else {
            lot.status = 'Sold';
            lot.initialWeighedNetKg = parentWeighedKg;
            lot.soldNetKg = actualSoldKg;
            lot.currentNetKg = actualSoldKg;
            lot.weightVarianceKg = varianceKg;
            lot.buyerId = buyerId;
            lot.billNumber = billNumber;
            lot.ratePerQtl = ratePerQtl;
            lot.totalBuyerPayable = totalBuyerPayable;
            lot.soldDateTime = soldDateTime;
            this.appendMovement(lot, {
              dateTime: soldDateTime,
              action: 'Sold to Buyer',
              fromShopId: lot.currentShopId,
              fromLocationId: lot.locationId,
              toShopId: lot.currentShopId,
              toLocationId: lot.locationId,
              bags: sellBags,
              reason: `Sold ${actualSoldKg} kg (weighed ${parentWeighedKg} kg${varianceKg ? `, ${varianceKg > 0 ? '+' : ''}${varianceKg}kg` : ''}) to ${buyerObj ? buyerObj.name : 'Buyer'}${billNumber ? ` (Bill #${billNumber})` : ''}`
            });

            const existingSale = this.state.sales.find(s => s.ownerType === 'farmer' && s.lotId === lot.lotId);
            if (existingSale) {
              existingSale.shopId = lot.currentShopId;
              existingSale.sourceType = lot.sourceType || 'farmer';
              existingSale.purchaseSource = lot.purchaseSource || '';
              existingSale.buyerId = buyerId;
              existingSale.billNumber = billNumber;
              existingSale.dateTime = soldDateTime;
              existingSale.soldBags = sellBags;
              existingSale.bagSizeKg = unitKg;
              existingSale.weighedNetKg = parentWeighedKg;
              existingSale.soldNetKg = actualSoldKg;
              existingSale.weightVarianceKg = varianceKg;
              existingSale.weighedRatePerQtl = lot.weighedRatePerQtl || lot.purchaseRatePerQtl || 0;
              existingSale.residualLooseKg = lot.residualLooseKg || 0;
              existingSale.ratePerQtl = ratePerQtl;
              existingSale.totalBuyerPayable = totalBuyerPayable;
              saleRecord = existingSale;
            } else {
              saleRecord = {
                id: this.generateId('sale'),
                ownerType: 'farmer',
                shopId: lot.currentShopId,
                sourceType: lot.sourceType || 'farmer',
                purchaseSource: lot.purchaseSource || '',
                lotId: lot.lotId,
                farmerId: lot.farmerId || '',
                commodityId: lot.commodityId,
                buyerId,
                billNumber,
                dateTime: soldDateTime,
                soldBags: sellBags,
                bagSizeKg: unitKg,
                weighedNetKg: parentWeighedKg,
                soldNetKg: actualSoldKg,
                weightVarianceKg: varianceKg,
                weighedRatePerQtl: lot.weighedRatePerQtl || lot.purchaseRatePerQtl || 0,
                residualLooseKg: lot.residualLooseKg || 0,
                ratePerQtl,
                totalBuyerPayable
              };
              this.state.sales.unshift(saleRecord);
            }
          }
        }
      } else {
        const shopLot = (this.state.shopStockLots || []).find(sl => sl.id === targetId);
        if (!shopLot) return;

        const unitKg = shopLot.bagSizeKg || 50;
        const isEdit = shopLot.status === 'Sold';

        if (isEdit) {
          const bags = shopLot.bags;
          const weighedKg = shopLot.initialWeighedNetKg > 0 ? shopLot.initialWeighedNetKg : (shopLot.totalKg || this.calcNetKg(bags, unitKg));
          const actualSoldKg = (!isNaN(manualSoldNetKg) && manualSoldNetKg > 0) ? this.round2(manualSoldNetKg) : (shopLot.soldNetKg > 0 ? shopLot.soldNetKg : weighedKg);
          const varianceKg = this.round2(actualSoldKg - weighedKg);
          const totalBuyerPayable = Math.round(((actualSoldKg * ratePerQtl) / 100) * 100) / 100;
          shopLot.initialWeighedNetKg = weighedKg;
          shopLot.soldNetKg = actualSoldKg;
          shopLot.weightVarianceKg = varianceKg;
          shopLot.buyerId = buyerId;
          shopLot.billNumber = billNumber;
          shopLot.ratePerQtl = ratePerQtl;
          shopLot.totalBuyerPayable = totalBuyerPayable;
          shopLot.soldDateTime = soldDateTime;

          const existingSale = this.state.sales.find(s => s.ownerType === 'shop' && s.shopLotRefId === shopLot.id);
          if (existingSale) {
            existingSale.shopId = shopLot.shopId;
            existingSale.buyerId = buyerId;
            existingSale.billNumber = billNumber;
            existingSale.dateTime = soldDateTime;
            existingSale.weighedNetKg = weighedKg;
            existingSale.soldNetKg = actualSoldKg;
            existingSale.weightVarianceKg = varianceKg;
            existingSale.ratePerQtl = ratePerQtl;
            existingSale.totalBuyerPayable = totalBuyerPayable;
            saleRecord = existingSale;
          }
        } else {
          const availBags = shopLot.bags || 0;
          const sellBags = bagsEl ? parseInt(bagsEl.value, 10) : availBags;
          if (isNaN(sellBags) || sellBags < 1 || sellBags > availBags) {
            alert(`Please enter between 1 and ${availBags} bags to sell.`);
            return;
          }

          const parentWeighedKg = shopLot.initialWeighedNetKg > 0 ? shopLot.initialWeighedNetKg : (shopLot.totalKg || this.calcNetKg(availBags, unitKg));
          const isPartialSplit = sellBags < availBags;
          const weighedShareKg = isPartialSplit && availBags > 0
            ? this.round2((sellBags / availBags) * parentWeighedKg)
            : parentWeighedKg;
          const actualSoldKg = (!isNaN(manualSoldNetKg) && manualSoldNetKg > 0) ? this.round2(manualSoldNetKg) : weighedShareKg;
          const varianceKg = this.round2(actualSoldKg - weighedShareKg);
          const totalBuyerPayable = Math.round(((actualSoldKg * ratePerQtl) / 100) * 100) / 100;

          if (isPartialSplit) {
            const soldShopLotCode = this.getNextSplitLotId(shopLot.shopLotId, this.state.shopStockLots, 'shopLotId', 'S');
            const soldKg = this.calcNetKg(sellBags, unitKg);
            const remBags = availBags - sellBags;
            const remKg = this.calcNetKg(remBags, unitKg);

            const soldChildShopLot = {
              id: this.generateId('shoplot'),
              shopLotId: soldShopLotCode,
              parentShopLotId: shopLot.shopLotId,
              dateTime: shopLot.dateTime,
              shopId: shopLot.shopId,
              originShopId: shopLot.originShopId || shopLot.shopId,
              locationId: shopLot.locationId,
              commodityId: shopLot.commodityId,
              bags: sellBags,
              bagSizeKg: unitKg,
              totalKg: soldKg,
              initialWeighedNetKg: weighedShareKg,
              soldNetKg: actualSoldKg,
              weightVarianceKg: varianceKg,
              status: 'Sold',
              buyerId,
              billNumber,
              ratePerQtl,
              totalBuyerPayable,
              soldDateTime,
              movementHistory: JSON.parse(JSON.stringify(shopLot.movementHistory || []))
            };

            shopLot.bags = remBags;
            shopLot.totalKg = remKg;
            shopLot.initialWeighedNetKg = remKg;

            // Keep looseConversions split proportionally so pool accounting & deletion stay exact
            const origConv = (this.state.looseConversions || []).find(c => c.shopLotId === shopLot.shopLotId);
            if (origConv) {
              origConv.bagsConverted = remBags;
              origConv.kgUsed = remKg;
              this.state.looseConversions.unshift({
                id: this.generateId('conv'),
                dateTime: origConv.dateTime,
                commodityId: shopLot.commodityId,
                shopId: shopLot.shopId,
                bagsConverted: sellBags,
                bagSizeKg: unitKg,
                kgUsed: soldKg,
                shopLotId: soldShopLotCode
              });
            }

            this.appendMovement(shopLot, {
              dateTime: soldDateTime,
              action: `Partial Sale (${sellBags} Bags -> ${soldShopLotCode})`,
              fromShopId: shopLot.shopId,
              fromLocationId: shopLot.locationId,
              toShopId: shopLot.shopId,
              toLocationId: shopLot.locationId,
              bags: sellBags,
              refId: soldShopLotCode,
              reason: `Sold ${sellBags} bags (${actualSoldKg} kg); ${remBags} bags kept in stock`
            });
            this.appendMovement(soldChildShopLot, {
              dateTime: soldDateTime,
              action: 'Sold to Buyer (Partial Batch)',
              fromShopId: shopLot.shopId,
              fromLocationId: shopLot.locationId,
              toShopId: shopLot.shopId,
              toLocationId: shopLot.locationId,
              bags: sellBags,
              refId: soldShopLotCode,
              reason: `Sold ${sellBags} of ${availBags} bags (${actualSoldKg} kg) to ${buyerObj ? buyerObj.name : 'Buyer'}`
            });

            this.state.shopStockLots.unshift(soldChildShopLot);

            saleRecord = {
              id: this.generateId('sale_shop'),
              ownerType: 'shop',
              shopId: shopLot.shopId,
              shopLotRefId: soldChildShopLot.id,
              lotId: soldShopLotCode,
              parentLotId: shopLot.shopLotId,
              isSplitSale: true,
              farmerId: '',
              commodityId: shopLot.commodityId,
              buyerId,
              billNumber,
              dateTime: soldDateTime,
              soldBags: sellBags,
              bagSizeKg: unitKg,
              weighedNetKg: weighedShareKg,
              soldNetKg: actualSoldKg,
              weightVarianceKg: varianceKg,
              residualLooseKg: 0,
              ratePerQtl,
              totalBuyerPayable
            };
            this.state.sales.unshift(saleRecord);
          } else {
            shopLot.status = 'Sold';
            shopLot.initialWeighedNetKg = parentWeighedKg;
            shopLot.soldNetKg = actualSoldKg;
            shopLot.weightVarianceKg = varianceKg;
            shopLot.buyerId = buyerId;
            shopLot.billNumber = billNumber;
            shopLot.ratePerQtl = ratePerQtl;
            shopLot.totalBuyerPayable = totalBuyerPayable;
            shopLot.soldDateTime = soldDateTime;

            const existingSale = this.state.sales.find(s => s.ownerType === 'shop' && s.shopLotRefId === shopLot.id);
            if (existingSale) {
              existingSale.shopId = shopLot.shopId;
              existingSale.buyerId = buyerId;
              existingSale.billNumber = billNumber;
              existingSale.dateTime = soldDateTime;
              existingSale.weighedNetKg = parentWeighedKg;
              existingSale.soldNetKg = actualSoldKg;
              existingSale.weightVarianceKg = varianceKg;
              existingSale.ratePerQtl = ratePerQtl;
              existingSale.totalBuyerPayable = totalBuyerPayable;
              saleRecord = existingSale;
            } else {
              saleRecord = {
                id: this.generateId('sale_shop'),
                ownerType: 'shop',
                shopId: shopLot.shopId,
                shopLotRefId: shopLot.id,
                lotId: shopLot.shopLotId,
                farmerId: '',
                commodityId: shopLot.commodityId,
                buyerId,
                billNumber,
                dateTime: soldDateTime,
                soldBags: sellBags,
                bagSizeKg: unitKg,
                weighedNetKg: parentWeighedKg,
                soldNetKg: actualSoldKg,
                weightVarianceKg: varianceKg,
                residualLooseKg: 0,
                ratePerQtl,
                totalBuyerPayable
              };
              this.state.sales.unshift(saleRecord);
            }
          }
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
    // SHOP OWNER LOOSE STOCK CONVERSION TO BATCHES (USER-AUTHORIZED)
    // -------------------------------------------------------------
    convertLooseTo50KgBags(commodityId, convertAll = true) {
      return this.convertLooseToBatch(commodityId, convertAll ? null : false);
    }

    convertLooseToBatch(commodityId, forceAll = null) {
      if (!this.looseConvUnitPrefs) this.looseConvUnitPrefs = {};
      const unitKg = this.getSelectedLooseUnitKg(commodityId);
      if (!unitKg || unitKg <= 0) {
        alert('Please enter a valid weight per bag (kg).');
        return;
      }
      this.looseConvUnitPrefs[commodityId] = unitKg;

      const pool = this.getLoosePoolByCommodity()[commodityId];
      if (!pool || pool.availableKg <= 0) {
        alert('No unconverted loose stock available for this commodity.');
        return;
      }

      const maxConvertible = Math.floor((pool.availableKg + 1e-9) / unitKg);
      if (maxConvertible <= 0) {
        alert(`Unconverted loose stock is ${pool.availableKg} kg, which is less than 1 bag of ${unitKg} kg. Enter a custom bag weight ≤ ${pool.availableKg} kg.`);
        return;
      }

      const bagsInput = document.getElementById(`conv-bags-input-${commodityId}`);
      let bagsToConvert = forceAll === true
        ? maxConvertible
        : (bagsInput ? parseInt(bagsInput.value, 10) : maxConvertible);

      if (isNaN(bagsToConvert) || bagsToConvert <= 0 || bagsToConvert > maxConvertible) {
        alert(`Please enter between 1 and ${maxConvertible} bag(s) (@ ${unitKg} kg each).`);
        return;
      }

      const kgUsed = this.calcNetKg(bagsToConvert, unitKg);
      if (kgUsed > pool.availableKg + 1e-6) {
        alert(`Not enough loose stock (${kgUsed} kg needed, ${pool.availableKg} kg available).`);
        return;
      }

      const batchInput = document.getElementById(`conv-batch-id-${commodityId}`);
      const rawBatch = batchInput ? batchInput.value.trim() : '';
      const batchNumber = (rawBatch || this.getNextShopLotId(commodityId)).toUpperCase();
      if (this.isLotCodeTaken(batchNumber)) {
        alert(`Batch / Lot Number "${batchNumber}" already exists. Please enter a unique Batch / Lot Number.`);
        if (batchInput) batchInput.focus();
        return;
      }

      const notesInput = document.getElementById(`conv-notes-${commodityId}`);
      const notes = notesInput ? notesInput.value.trim() : '';
      const now = this.getLocalDatetimeNow();
      const batchId = this.generateId('lbatch');

      if (!this.state.looseConversions) this.state.looseConversions = [];
      if (!this.state.looseBatches) this.state.looseBatches = [];
      if (!this.state.shopStockLots) this.state.shopStockLots = [];

      this.state.looseConversions.unshift({
        id: this.generateId('conv'),
        dateTime: now,
        commodityId,
        batchId,
        shopId: 'SHOP_LOOSE_POOL',
        bagsConverted: bagsToConvert,
        bagSizeKg: unitKg,
        kgUsed,
        shopLotId: batchNumber
      });

      this.state.looseBatches.unshift({
        id: batchId,
        batchNumber,
        dateTime: now,
        commodityId,
        bags: bagsToConvert,
        originalBags: bagsToConvert,
        bagSizeKg: unitKg,
        totalKg: kgUsed,
        originalKg: kgUsed,
        status: 'In Loose Pool',
        notes,
        movementHistory: [{
          id: this.generateId('mv'),
          dateTime: now,
          action: 'Converted Loose to Batch',
          fromShopId: '',
          fromLocationId: '',
          toShopId: 'SHOP_LOOSE_POOL',
          toLocationId: '',
          bags: bagsToConvert,
          reason: `Converted ${kgUsed} kg Shop Owner loose stock into ${bagsToConvert} × ${unitKg} kg bag(s) (Batch ${batchNumber}) — kept in Shop Owner Loose Pool`,
          vehicleNo: '',
          notes
        }]
      });

      this.saveState();
      this.renderAll();
      this.showToast(`Created Batch ${batchNumber} (${bagsToConvert} × ${unitKg} kg = ${kgUsed} kg) in Shop Owner Loose Pool.`);
    }

    openEditLooseBatchModal(batchId) {
      const batch = (this.state.looseBatches || []).find(b => b.id === batchId);
      if (!batch || (batch.bags || 0) <= 0) return;

      const comm = this.state.masters.commodities.find(c => c.id === batch.commodityId) || { name: 'Unknown' };
      const pool = this.getLoosePoolByCommodity()[batch.commodityId];
      const maxAllowedKg = this.round2((pool ? pool.availableKg : 0) + (batch.totalKg || 0));

      document.getElementById('edit-lbatch-id').value = batch.id;
      document.getElementById('edit-lbatch-code').value = batch.batchNumber;
      document.getElementById('edit-lbatch-datetime').value = (batch.dateTime || this.getLocalDatetimeNow()).slice(0, 16);
      document.getElementById('edit-lbatch-comm').textContent = comm.name;
      document.getElementById('edit-lbatch-maxkg').textContent = `${maxAllowedKg} kg`;
      document.getElementById('edit-lbatch-bags').value = batch.bags;
      document.getElementById('edit-lbatch-bagsize').value = batch.bagSizeKg || 50;
      document.getElementById('edit-lbatch-notes').value = batch.notes || '';
      this.activeEditBatchMaxKg = maxAllowedKg;

      this.updateEditLooseBatchPreview();
      this.openModal('modal-edit-loose-batch');
    }

    updateEditLooseBatchPreview() {
      const bags = parseInt(document.getElementById('edit-lbatch-bags').value, 10) || 0;
      const bagSize = parseFloat(document.getElementById('edit-lbatch-bagsize').value) || 0;
      const totalKg = this.calcNetKg(bags, bagSize);
      const maxKg = this.activeEditBatchMaxKg || 0;
      const el = document.getElementById('edit-lbatch-preview');
      if (!el) return;
      if (bags <= 0 || bagSize <= 0) {
        el.textContent = 'Enter valid bags and weight per bag.';
        el.className = 'text-xs font-mono font-bold text-center p-2 rounded-xl bg-rose-50 text-rose-800 border border-rose-200';
      } else if (totalKg > maxKg + 1e-6) {
        el.textContent = `Total ${totalKg} kg exceeds available pool limit (${maxKg} kg)!`;
        el.className = 'text-xs font-mono font-bold text-center p-2 rounded-xl bg-rose-50 text-rose-800 border border-rose-200';
      } else {
        el.textContent = `Batch Weight: ${bags} × ${bagSize} kg = ${totalKg} kg (Pool remaining after save: ${this.round2(maxKg - totalKg)} kg)`;
        el.className = 'text-xs font-mono font-bold text-center p-2 rounded-xl bg-purple-50 text-purple-900 border border-purple-200';
      }
    }

    handleEditLooseBatchSubmit(e) {
      e.preventDefault();
      const id = document.getElementById('edit-lbatch-id').value;
      const batch = (this.state.looseBatches || []).find(b => b.id === id);
      if (!batch) return;

      const oldCode = batch.batchNumber;
      const newCode = document.getElementById('edit-lbatch-code').value.trim().toUpperCase();
      const dateTime = document.getElementById('edit-lbatch-datetime').value;
      const bags = parseInt(document.getElementById('edit-lbatch-bags').value, 10);
      const bagSizeKg = parseFloat(document.getElementById('edit-lbatch-bagsize').value);
      const notes = document.getElementById('edit-lbatch-notes').value.trim();

      if (!newCode || isNaN(bags) || bags <= 0 || isNaN(bagSizeKg) || bagSizeKg <= 0) {
        alert('Please enter a valid Batch / Lot Number, bag count, and bag weight.');
        return;
      }
      if (newCode !== oldCode && this.isLotCodeTaken(newCode, { ignoreBatchId: batch.id })) {
        alert(`Batch / Lot Number "${newCode}" already exists.`);
        return;
      }

      const pool = this.getLoosePoolByCommodity()[batch.commodityId];
      const maxAllowedKg = this.round2((pool ? pool.availableKg : 0) + (batch.totalKg || 0));
      const newTotalKg = this.calcNetKg(bags, bagSizeKg);
      if (newTotalKg > maxAllowedKg + 1e-6) {
        alert(`Total weight ${newTotalKg} kg exceeds available loose pool limit (${maxAllowedKg} kg).`);
        return;
      }

      const movedAlready = Math.max(0, (batch.originalBags || batch.bags) - batch.bags);
      batch.batchNumber = newCode;
      batch.dateTime = dateTime;
      batch.bags = bags;
      batch.bagSizeKg = bagSizeKg;
      batch.totalKg = newTotalKg;
      if (movedAlready === 0) {
        batch.originalBags = bags;
        batch.originalKg = newTotalKg;
      }
      batch.notes = notes;

      const conv = (this.state.looseConversions || []).find(c => c.batchId === batch.id || (!c.shopLotRefId && c.shopLotId === oldCode));
      if (conv) {
        conv.shopLotId = newCode;
        conv.dateTime = dateTime;
        conv.bagsConverted = bags;
        conv.bagSizeKg = bagSizeKg;
        conv.kgUsed = newTotalKg;
      }

      this.saveState();
      this.closeModal('modal-edit-loose-batch');
      this.renderAll();
      this.showToast(`Updated Batch ${newCode} (${bags} × ${bagSizeKg} kg = ${newTotalKg} kg).`);
    }

    deleteLooseBatch(batchId) {
      const batch = (this.state.looseBatches || []).find(b => b.id === batchId);
      if (!batch || (batch.bags || 0) <= 0) return;
      if (!confirm(`Unconvert & delete Batch "${batch.batchNumber}" (${batch.bags} bags, ${batch.totalKg} kg)? Its ${batch.totalKg} kg will return to Unconverted Loose Stock.`)) {
        return;
      }

      const unmovedKg = batch.totalKg || this.calcNetKg(batch.bags, batch.bagSizeKg || 50);
      const convIdx = (this.state.looseConversions || []).findIndex(c => c.batchId === batch.id || (!c.shopLotRefId && c.shopLotId === batch.batchNumber));
      if (convIdx >= 0) {
        const conv = this.state.looseConversions[convIdx];
        if ((conv.kgUsed || 0) <= unmovedKg + 0.01) {
          this.state.looseConversions.splice(convIdx, 1);
        } else {
          conv.kgUsed = Math.max(0, this.round2(conv.kgUsed - unmovedKg));
          conv.bagsConverted = Math.max(0, (conv.bagsConverted || 0) - batch.bags);
        }
      }

      const hadMovedShares = (batch.originalBags || batch.bags) > batch.bags;
      if (hadMovedShares) {
        batch.bags = 0;
        batch.totalKg = 0;
        batch.status = 'Transferred to Floor';
      } else {
        this.state.looseBatches = (this.state.looseBatches || []).filter(b => b.id !== batchId);
      }

      this.saveState();
      this.renderAll();
      this.showToast(`Returned ${unmovedKg} kg from Batch ${batch.batchNumber} to Unconverted Loose Stock.`);
    }

    deleteLooseBatchFromModal() {
      const id = document.getElementById('edit-lbatch-id').value;
      if (!id) return;
      this.closeModal('modal-edit-loose-batch');
      this.deleteLooseBatch(id);
    }

    deleteLoosePurchase(lpId) {
      const lp = (this.state.loosePurchases || []).find(item => item.id === lpId);
      if (!lp) return;
      const pool = this.getLoosePoolByCommodity()[lp.commodityId];
      if (pool && lp.kg > pool.availableKg + 0.01) {
        alert(`Cannot delete this ${lp.kg} kg loose entry because part of it has already been converted into batches (only ${pool.availableKg} kg unconverted remains). Unconvert/delete the batch first.`);
        return;
      }
      if (!confirm(`Delete loose purchase from "${lp.sellerName || 'Seller'}" (${lp.kg} kg)?`)) return;
      this.state.loosePurchases = (this.state.loosePurchases || []).filter(item => item.id !== lpId);
      this.saveState();
      this.renderAll();
    }

    // -------------------------------------------------------------
    // FULL ALL-COLUMN EDIT & DELETE (FARMER LOTS, SHOP LOTS, SALES)
    // -------------------------------------------------------------
    openEditLotModal(lotId) {
      const lot = this.state.inwardLots.find(l => l.lotId === lotId);
      if (!lot) return;

      this.populateEditLotDropdowns();

      document.getElementById('edit-lot-orig-id').value = lot.lotId;
      document.getElementById('edit-lot-id').value = lot.lotId;
      document.getElementById('edit-lot-datetime').value = (lot.arrivalDateTime || this.getLocalDatetimeNow()).slice(0, 16);
      document.getElementById('edit-lot-status').value = lot.status || 'Stored (Unweighed)';
      document.getElementById('edit-lot-shop').value = lot.currentShopId || ((this.state.masters.shops || [])[0] ? this.state.masters.shops[0].id : '');
      document.getElementById('edit-lot-source-type').value = lot.sourceType || (lot.farmerId ? 'farmer' : 'market');
      document.getElementById('edit-lot-farmer').value = lot.farmerId || '';
      document.getElementById('edit-lot-purchase-source').value = lot.purchaseSource || '';
      document.getElementById('edit-lot-purchase-rate').value = lot.purchaseRatePerQtl || '';
      document.getElementById('edit-lot-commodity').value = lot.commodityId || '';
      document.getElementById('edit-lot-raw-bags').value = lot.unweighedBags || 1;
      document.getElementById('edit-lot-location').value = lot.locationId || '';

      const comm = this.state.masters.commodities.find(c => c.id === lot.commodityId);
      const rawUnit = (lot.status === 'Weighed (Not Sold)' || lot.status === 'Sold') && lot.weighUnitKg
        ? lot.weighUnitKg
        : (comm && comm.unitKg === 100 ? 100 : 49);
      const unitSelect = document.getElementById('edit-lot-weigh-unit');
      const unitVal = String(rawUnit);
      if (unitSelect && !Array.from(unitSelect.options).some(o => o.value === unitVal)) {
        const opt = document.createElement('option');
        opt.value = unitVal;
        opt.textContent = `${unitVal} kg`;
        unitSelect.appendChild(opt);
      }
      document.getElementById('edit-lot-weigh-datetime').value = (lot.weighedDateTime || this.getLocalDatetimeNow()).slice(0, 16);
      unitSelect.value = unitVal;
      document.getElementById('edit-lot-weighed-bags').value = lot.weighedBags || 0;
      document.getElementById('edit-lot-loose-kg').value = lot.residualLooseKg || 0;
      const editWeighRateEl = document.getElementById('edit-lot-weigh-rate');
      if (editWeighRateEl) editWeighRateEl.value = lot.weighedRatePerQtl || lot.purchaseRatePerQtl || '';

      document.getElementById('edit-lot-buyer').value = lot.buyerId || '';
      document.getElementById('edit-lot-bill').value = lot.billNumber || '';
      document.getElementById('edit-lot-sold-datetime').value = (lot.soldDateTime || this.getLocalDatetimeNow()).slice(0, 16);
      document.getElementById('edit-lot-rate').value = lot.ratePerQtl || 0;
      const editSoldNetEl = document.getElementById('edit-lot-sold-net-kg');
      const curWeighedKg = this.getLotWeighedNetKg(lot);
      const curSoldKg = lot.soldNetKg > 0 ? this.round2(lot.soldNetKg) : 0;
      this.editLotOrigWeighedKg = curWeighedKg;
      this.editLotHasManualVariance = Boolean(curSoldKg > 0 && curWeighedKg > 0 && curSoldKg !== curWeighedKg);
      if (editSoldNetEl) editSoldNetEl.value = curSoldKg > 0 ? curSoldKg : '';

      this.toggleEditLotSections();
      this.openModal('modal-edit-lot');
    }

    handleEditLotWeighFieldsChange() {
      if (this.editLotHasManualVariance) return;
      const unitKg = parseFloat(document.getElementById('edit-lot-weigh-unit').value) || 49;
      const bags = parseInt(document.getElementById('edit-lot-weighed-bags').value, 10) || 0;
      const editSoldNetEl = document.getElementById('edit-lot-sold-net-kg');
      if (editSoldNetEl && editSoldNetEl.value !== '') {
        editSoldNetEl.value = this.calcNetKg(bags, unitKg);
      }
    }

    toggleEditLotSections() {
      const status = document.getElementById('edit-lot-status').value;
      const sourceType = document.getElementById('edit-lot-source-type').value || 'farmer';
      const farmerWrap = document.getElementById('edit-lot-farmer-wrap');
      const marketWrap = document.getElementById('edit-lot-market-wrap');
      const farmerEl = document.getElementById('edit-lot-farmer');
      const purchaseSourceEl = document.getElementById('edit-lot-purchase-source');
      const weighSec = document.getElementById('edit-lot-weigh-section');
      const saleSec = document.getElementById('edit-lot-sale-section');
      const buyerEl = document.getElementById('edit-lot-buyer');

      const isMarket = sourceType === 'market';
      if (farmerWrap) farmerWrap.classList.toggle('hidden', isMarket);
      if (marketWrap) marketWrap.classList.toggle('hidden', !isMarket);
      if (farmerEl) farmerEl.required = !isMarket;
      if (purchaseSourceEl) purchaseSourceEl.required = isMarket;

      const showWeigh = status === 'Weighed (Not Sold)' || status === 'Sold';
      const showSale = status === 'Sold';

      if (weighSec) weighSec.classList.toggle('hidden', !showWeigh);
      if (saleSec) saleSec.classList.toggle('hidden', !showSale);
      if (buyerEl) buyerEl.required = showSale;
    }

    handleEditLotSubmit(e) {
      e.preventDefault();
      const origLotId = document.getElementById('edit-lot-orig-id').value;
      const lot = this.state.inwardLots.find(l => l.lotId === origLotId);
      if (!lot) return;

      const newLotId = document.getElementById('edit-lot-id').value.trim().toUpperCase();
      if (!newLotId) {
        alert('Lot ID cannot be empty.');
        return;
      }
      if (newLotId !== origLotId && this.state.inwardLots.some(l => l.lotId === newLotId)) {
        alert(`Lot ID "${newLotId}" already exists.`);
        return;
      }

      const arrivalDateTime = document.getElementById('edit-lot-datetime').value;
      const status = document.getElementById('edit-lot-status').value;
      const currentShopId = document.getElementById('edit-lot-shop').value;
      const sourceType = document.getElementById('edit-lot-source-type').value || 'farmer';
      const farmerId = sourceType === 'farmer' ? document.getElementById('edit-lot-farmer').value : '';
      const purchaseSource = sourceType === 'market' ? document.getElementById('edit-lot-purchase-source').value.trim() : '';
      const purchaseRatePerQtl = sourceType === 'market' ? (parseFloat(document.getElementById('edit-lot-purchase-rate').value) || 0) : 0;
      const commodityId = document.getElementById('edit-lot-commodity').value;
      const unweighedBags = parseFloat(document.getElementById('edit-lot-raw-bags').value);
      const locationId = document.getElementById('edit-lot-location').value;

      if (!currentShopId || !commodityId || !locationId || isNaN(unweighedBags) || unweighedBags <= 0) {
        alert('Please fill all mandatory fields properly.');
        return;
      }
      if (sourceType === 'farmer' && !farmerId) {
        alert('Please select a Farmer.');
        return;
      }
      if (sourceType === 'market' && !purchaseSource) {
        alert('Please enter Bought From source for a Market Purchase.');
        return;
      }

      // Rename cascading references if Lot ID changed
      if (newLotId !== origLotId) {
        (this.state.outwardDispatches || []).forEach(o => {
          if (o.lotId === origLotId) o.lotId = newLotId;
        });
        (this.state.stockTransfers || []).forEach(t => {
          if (t.targetType === 'lot') {
            if (t.sourceLotId === origLotId) t.sourceLotId = newLotId;
            if (t.destLotId === origLotId) t.destLotId = newLotId;
          }
        });
        this.state.sales.forEach(s => {
          if (s.ownerType === 'farmer' && s.lotId === origLotId) s.lotId = newLotId;
        });
        lot.lotId = newLotId;
      }

      const shopOrLocChanged = lot.currentShopId !== currentShopId || lot.locationId !== locationId;
      const prevShopId = lot.currentShopId;
      const prevLocId = lot.locationId;

      lot.arrivalDateTime = arrivalDateTime;
      lot.currentShopId = currentShopId;
      if (!lot.originShopId) lot.originShopId = currentShopId;
      lot.sourceType = sourceType;
      lot.farmerId = farmerId;
      lot.purchaseSource = purchaseSource;
      lot.purchaseRatePerQtl = purchaseRatePerQtl;
      lot.commodityId = commodityId;
      lot.unweighedBags = unweighedBags;
      lot.locationId = locationId;
      lot.status = status;

      if (shopOrLocChanged) {
        this.appendMovement(lot, {
          dateTime: this.getLocalDatetimeNow(),
          action: 'Location Edited',
          fromShopId: prevShopId,
          fromLocationId: prevLocId,
          toShopId: currentShopId,
          toLocationId: locationId,
          bags: lot.weighedBags || lot.unweighedBags,
          reason: 'Updated via Edit Entry'
        });
      }

      // Keep outward metadata synced
      (this.state.outwardDispatches || []).forEach(o => {
        if (o.lotId === lot.lotId) {
          o.farmerId = farmerId;
          o.sourceType = sourceType;
          o.purchaseSource = purchaseSource;
          o.commodityId = commodityId;
          o.shopId = currentShopId;
        }
      });

      if (status === 'Stored (Unweighed)') {
        lot.weighedBags = 0;
        lot.residualLooseKg = 0;
        lot.weighedDateTime = '';
        lot.buyerId = '';
        lot.billNumber = '';
        lot.ratePerQtl = 0;
        lot.totalBuyerPayable = 0;
        lot.soldDateTime = '';
        this.state.sales = this.state.sales.filter(s => !(s.ownerType === 'farmer' && s.lotId === lot.lotId));
      } else {
        const unitKg = parseFloat(document.getElementById('edit-lot-weigh-unit').value) || 49;
        const weighedBags = parseInt(document.getElementById('edit-lot-weighed-bags').value, 10) || 0;
        const residualLooseKg = parseFloat(document.getElementById('edit-lot-loose-kg').value) || 0;
        const weighedDateTime = document.getElementById('edit-lot-weigh-datetime').value;
        const editWeighRateEl = document.getElementById('edit-lot-weigh-rate');
        const weighedRatePerQtl = editWeighRateEl && editWeighRateEl.value !== ''
          ? (parseFloat(editWeighRateEl.value) || 0)
          : (lot.weighedRatePerQtl || purchaseRatePerQtl || 0);
        const weighedNetKg = this.calcNetKg(weighedBags, unitKg);

        lot.weighUnitKg = unitKg;
        lot.weighedBags = weighedBags;
        lot.initialWeighedNetKg = weighedNetKg;
        lot.weighedRatePerQtl = weighedRatePerQtl;
        lot.residualLooseKg = residualLooseKg;
        lot.weighedDateTime = weighedDateTime;

        if (status === 'Weighed (Not Sold)') {
          lot.currentNetKg = weighedNetKg;
          lot.soldNetKg = 0;
          lot.weightVarianceKg = 0;
          lot.buyerId = '';
          lot.billNumber = '';
          lot.ratePerQtl = 0;
          lot.totalBuyerPayable = 0;
          lot.soldDateTime = '';
          this.state.sales = this.state.sales.filter(s => !(s.ownerType === 'farmer' && s.lotId === lot.lotId));
        } else {
          const buyerId = document.getElementById('edit-lot-buyer').value;
          if (!buyerId) {
            alert('Please select an APMC Buyer for a Sold lot.');
            return;
          }
          const billNumber = document.getElementById('edit-lot-bill').value.trim();
          const soldDateTime = document.getElementById('edit-lot-sold-datetime').value;
          const ratePerQtl = parseFloat(document.getElementById('edit-lot-rate').value) || 0;
          const editSoldNetEl = document.getElementById('edit-lot-sold-net-kg');
          const manualSoldKg = editSoldNetEl && editSoldNetEl.value !== '' ? parseFloat(editSoldNetEl.value) : NaN;
          const isUnchangedBaseline = !this.editLotHasManualVariance && !isNaN(manualSoldKg) && manualSoldKg === this.editLotOrigWeighedKg && weighedNetKg !== this.editLotOrigWeighedKg;
          const soldNetKg = (!isNaN(manualSoldKg) && manualSoldKg > 0 && !isUnchangedBaseline) ? this.round2(manualSoldKg) : weighedNetKg;
          const weightVarianceKg = this.round2(soldNetKg - weighedNetKg);
          const totalBuyerPayable = Math.round(((soldNetKg * ratePerQtl) / 100) * 100) / 100;

          lot.soldNetKg = soldNetKg;
          lot.currentNetKg = soldNetKg;
          lot.weightVarianceKg = weightVarianceKg;
          lot.buyerId = buyerId;
          lot.billNumber = billNumber;
          lot.soldDateTime = soldDateTime;
          lot.ratePerQtl = ratePerQtl;
          lot.totalBuyerPayable = totalBuyerPayable;

          const existingSale = this.state.sales.find(s => s.ownerType === 'farmer' && s.lotId === lot.lotId);
          if (existingSale) {
            existingSale.shopId = currentShopId;
            existingSale.sourceType = sourceType;
            existingSale.purchaseSource = purchaseSource;
            existingSale.farmerId = farmerId;
            existingSale.commodityId = commodityId;
            existingSale.buyerId = buyerId;
            existingSale.billNumber = billNumber;
            existingSale.dateTime = soldDateTime;
            existingSale.soldBags = weighedBags;
            existingSale.bagSizeKg = unitKg;
            existingSale.weighedNetKg = weighedNetKg;
            existingSale.soldNetKg = soldNetKg;
            existingSale.weightVarianceKg = weightVarianceKg;
            existingSale.weighedRatePerQtl = weighedRatePerQtl;
            existingSale.residualLooseKg = residualLooseKg;
            existingSale.ratePerQtl = ratePerQtl;
            existingSale.totalBuyerPayable = totalBuyerPayable;
          } else {
            this.state.sales.unshift({
              id: this.generateId('sale'),
              ownerType: 'farmer',
              shopId: currentShopId,
              sourceType,
              purchaseSource,
              lotId: lot.lotId,
              farmerId,
              commodityId,
              buyerId,
              billNumber,
              dateTime: soldDateTime,
              soldBags: weighedBags,
              bagSizeKg: unitKg,
              weighedNetKg,
              soldNetKg,
              weightVarianceKg,
              weighedRatePerQtl,
              residualLooseKg,
              ratePerQtl,
              totalBuyerPayable
            });
          }
        }
      }

      this.saveState();
      this.closeModal('modal-edit-lot');
      this.renderAll();
    }

    deleteLot(lotId, skipConfirm = false) {
      if (!skipConfirm && !confirm(`Delete lot "${lotId}" and any linked sale/outward/transfer records?`)) return false;
      const lot = this.state.inwardLots.find(l => l.lotId === lotId);
      if (lot && lot.convertedFromLoose) {
        this.state.looseConversions = (this.state.looseConversions || []).filter(c => c.shopLotId !== lotId);
      }
      this.state.inwardLots = this.state.inwardLots.filter(l => l.lotId !== lotId);
      this.state.sales = this.state.sales.filter(s => !(s.ownerType === 'farmer' && s.lotId === lotId));
      this.state.outwardDispatches = (this.state.outwardDispatches || []).filter(o => o.lotId !== lotId);
      this.state.stockTransfers = (this.state.stockTransfers || []).filter(t => !(t.targetType === 'lot' && (t.destLotId === lotId || t.sourceLotId === lotId)));
      this.saveState();
      this.renderAll();
      return true;
    }

    deleteLotFromModal() {
      const origLotId = document.getElementById('edit-lot-orig-id').value;
      if (!origLotId) return;
      if (this.deleteLot(origLotId)) {
        this.closeModal('modal-edit-lot');
      }
    }

    openEditShopLotModal(shopLotRecordId) {
      const sl = (this.state.shopStockLots || []).find(item => item.id === shopLotRecordId);
      if (!sl) return;

      this.populateEditShopLotDropdowns();

      document.getElementById('edit-shoplot-id').value = sl.id;
      document.getElementById('edit-shoplot-code').value = sl.shopLotId;
      document.getElementById('edit-shoplot-datetime').value = (sl.dateTime || this.getLocalDatetimeNow()).slice(0, 16);
      document.getElementById('edit-shoplot-commodity').value = sl.commodityId || '';
      document.getElementById('edit-shoplot-bags').value = sl.bags || 1;
      document.getElementById('edit-shoplot-bagsize').value = sl.bagSizeKg || 50;
      document.getElementById('edit-shoplot-shop').value = sl.shopId || ((this.state.masters.shops || [])[0] ? this.state.masters.shops[0].id : '');
      document.getElementById('edit-shoplot-location').value = sl.locationId || '';
      document.getElementById('edit-shoplot-status').value = sl.status || 'Weighed (Not Sold)';

      document.getElementById('edit-shoplot-buyer').value = sl.buyerId || '';
      document.getElementById('edit-shoplot-bill').value = sl.billNumber || '';
      document.getElementById('edit-shoplot-sold-datetime').value = (sl.soldDateTime || this.getLocalDatetimeNow()).slice(0, 16);
      document.getElementById('edit-shoplot-rate').value = sl.ratePerQtl || 0;
      const editSlSoldNetEl = document.getElementById('edit-shoplot-sold-net-kg');
      if (editSlSoldNetEl) editSlSoldNetEl.value = sl.soldNetKg > 0 ? sl.soldNetKg : '';

      this.toggleEditShopLotSaleSection();
      this.openModal('modal-edit-shoplot');
    }

    toggleEditShopLotSaleSection() {
      const status = document.getElementById('edit-shoplot-status').value;
      const saleSec = document.getElementById('edit-shoplot-sale-section');
      const buyerEl = document.getElementById('edit-shoplot-buyer');
      const showSale = status === 'Sold';
      if (saleSec) saleSec.classList.toggle('hidden', !showSale);
      if (buyerEl) buyerEl.required = showSale;
    }

    handleEditShopLotSubmit(e) {
      e.preventDefault();
      const id = document.getElementById('edit-shoplot-id').value;
      const sl = (this.state.shopStockLots || []).find(item => item.id === id);
      if (!sl) return;

      const oldShopLotId = sl.shopLotId;
      const newShopLotId = document.getElementById('edit-shoplot-code').value.trim().toUpperCase();
      const dateTime = document.getElementById('edit-shoplot-datetime').value;
      const commodityId = document.getElementById('edit-shoplot-commodity').value;
      const bags = parseInt(document.getElementById('edit-shoplot-bags').value, 10);
      const bagSizeKg = parseFloat(document.getElementById('edit-shoplot-bagsize').value) || 50;
      const totalKg = Math.round(bags * bagSizeKg * 100) / 100;
      const shopId = document.getElementById('edit-shoplot-shop').value;
      const locationId = document.getElementById('edit-shoplot-location').value;
      const status = document.getElementById('edit-shoplot-status').value;

      if (!newShopLotId || !commodityId || !shopId || isNaN(bags) || bags <= 0) {
        alert('Please fill all Shop Stock fields properly.');
        return;
      }

      if (newShopLotId !== oldShopLotId && this.isLotCodeTaken(newShopLotId, { ignoreShopLotId: sl.id })) {
        alert(`Lot / Batch ID "${newShopLotId}" already exists.`);
        return;
      }

      // Sync looseConversion & transfer records
      const conv = (this.state.looseConversions || []).find(c => c.shopLotRefId === sl.id || c.shopLotId === oldShopLotId);
      if (conv) {
        conv.shopLotId = newShopLotId;
        conv.shopLotRefId = sl.id;
        conv.dateTime = dateTime;
        conv.commodityId = commodityId;
        conv.shopId = shopId;
        conv.bagsConverted = bags;
        conv.bagSizeKg = bagSizeKg;
        conv.kgUsed = totalKg;
      }
      if (newShopLotId !== oldShopLotId) {
        (this.state.stockTransfers || []).forEach(t => {
          if (t.targetType === 'shop') {
            if (t.sourceLotId === oldShopLotId) t.sourceLotId = newShopLotId;
            if (t.destLotId === oldShopLotId) t.destLotId = newShopLotId;
          }
        });
      }

      const locChanged = sl.shopId !== shopId || sl.locationId !== locationId;
      const prevShop = sl.shopId;
      const prevLoc = sl.locationId;

      sl.shopLotId = newShopLotId;
      sl.dateTime = dateTime;
      sl.commodityId = commodityId;
      sl.shopId = shopId;
      if (!sl.originShopId) sl.originShopId = shopId;
      sl.locationId = locationId;
      sl.bags = bags;
      sl.bagSizeKg = bagSizeKg;
      sl.totalKg = totalKg;
      sl.status = status;

      if (locChanged) {
        this.appendMovement(sl, {
          dateTime: this.getLocalDatetimeNow(),
          action: 'Location Edited',
          fromShopId: prevShop,
          fromLocationId: prevLoc,
          toShopId: shopId,
          toLocationId: locationId,
          bags,
          reason: 'Updated via Edit Shop Lot'
        });
      }

      if (status === 'Weighed (Not Sold)') {
        sl.initialWeighedNetKg = totalKg;
        sl.soldNetKg = 0;
        sl.weightVarianceKg = 0;
        sl.buyerId = '';
        sl.billNumber = '';
        sl.ratePerQtl = 0;
        sl.totalBuyerPayable = 0;
        sl.soldDateTime = '';
        this.state.sales = this.state.sales.filter(s => !(s.ownerType === 'shop' && s.shopLotRefId === sl.id));
      } else {
        const buyerId = document.getElementById('edit-shoplot-buyer').value;
        if (!buyerId) {
          alert('Please select an APMC Buyer for a Sold lot.');
          return;
        }
        const billNumber = document.getElementById('edit-shoplot-bill').value.trim();
        const soldDateTime = document.getElementById('edit-shoplot-sold-datetime').value;
        const ratePerQtl = parseFloat(document.getElementById('edit-shoplot-rate').value) || 0;
        const editSlSoldNetEl = document.getElementById('edit-shoplot-sold-net-kg');
        const manualSoldKg = editSlSoldNetEl && editSlSoldNetEl.value !== '' ? parseFloat(editSlSoldNetEl.value) : NaN;
        const soldNetKg = (!isNaN(manualSoldKg) && manualSoldKg > 0) ? this.round2(manualSoldKg) : totalKg;
        const weightVarianceKg = this.round2(soldNetKg - totalKg);
        const totalBuyerPayable = Math.round(((soldNetKg * ratePerQtl) / 100) * 100) / 100;

        sl.initialWeighedNetKg = sl.initialWeighedNetKg > 0 ? sl.initialWeighedNetKg : totalKg;
        sl.soldNetKg = soldNetKg;
        sl.weightVarianceKg = weightVarianceKg;
        sl.buyerId = buyerId;
        sl.billNumber = billNumber;
        sl.soldDateTime = soldDateTime;
        sl.ratePerQtl = ratePerQtl;
        sl.totalBuyerPayable = totalBuyerPayable;

        const existingSale = this.state.sales.find(s => s.ownerType === 'shop' && s.shopLotRefId === sl.id);
        if (existingSale) {
          existingSale.shopId = shopId;
          existingSale.lotId = newShopLotId;
          existingSale.commodityId = commodityId;
          existingSale.buyerId = buyerId;
          existingSale.billNumber = billNumber;
          existingSale.dateTime = soldDateTime;
          existingSale.soldBags = bags;
          existingSale.bagSizeKg = bagSizeKg;
          existingSale.weighedNetKg = totalKg;
          existingSale.soldNetKg = soldNetKg;
          existingSale.weightVarianceKg = weightVarianceKg;
          existingSale.ratePerQtl = ratePerQtl;
          existingSale.totalBuyerPayable = totalBuyerPayable;
        } else {
          this.state.sales.unshift({
            id: this.generateId('sale_shop'),
            ownerType: 'shop',
            shopId,
            shopLotRefId: sl.id,
            lotId: newShopLotId,
            farmerId: '',
            commodityId,
            buyerId,
            billNumber,
            dateTime: soldDateTime,
            soldBags: bags,
            bagSizeKg,
            weighedNetKg: totalKg,
            soldNetKg,
            weightVarianceKg,
            residualLooseKg: 0,
            ratePerQtl,
            totalBuyerPayable
          });
        }
      }

      this.saveState();
      this.closeModal('modal-edit-shoplot');
      this.renderAll();
    }

    deleteShopLot(shopLotRecordId) {
      const sl = (this.state.shopStockLots || []).find(item => item.id === shopLotRecordId);
      if (!sl) return;
      if (!confirm(`Delete Shop Converted Lot "${sl.shopLotId}"? Its ${sl.totalKg} kg will return to the Shop Owner Loose Stock pool.`)) {
        return;
      }
      this.state.shopStockLots = this.state.shopStockLots.filter(item => item.id !== shopLotRecordId);
      this.state.looseConversions = (this.state.looseConversions || []).filter(c => !(c.shopLotRefId === sl.id || (!c.shopLotRefId && c.shopLotId === sl.shopLotId)));
      this.state.stockTransfers = (this.state.stockTransfers || []).filter(t => !(t.targetType === 'shop' && t.destLotId === sl.shopLotId));
      this.state.sales = this.state.sales.filter(s => !(s.ownerType === 'shop' && s.shopLotRefId === shopLotRecordId));
      this.saveState();
      this.renderAll();
    }

    deleteShopLotFromModal() {
      const id = document.getElementById('edit-shoplot-id').value;
      if (!id) return;
      this.closeModal('modal-edit-shoplot');
      this.deleteShopLot(id);
    }

    deleteSaleRecord(saleId) {
      const sale = this.state.sales.find(s => s.id === saleId);
      if (!sale) return;
      if (!confirm(`Delete this sale record (${sale.lotId})? The stock will return to "Weighed (Not Sold)" in Shop Stock.`)) {
        return;
      }

      if (sale.ownerType === 'farmer') {
        const lot = this.state.inwardLots.find(l => l.lotId === sale.lotId);
        if (lot) {
          lot.status = 'Weighed (Not Sold)';
          lot.soldNetKg = 0;
          lot.weightVarianceKg = 0;
          if (lot.initialWeighedNetKg > 0) lot.currentNetKg = lot.initialWeighedNetKg;
          lot.buyerId = '';
          lot.billNumber = '';
          lot.ratePerQtl = 0;
          lot.totalBuyerPayable = 0;
          lot.soldDateTime = '';
        }
      } else {
        const sl = (this.state.shopStockLots || []).find(item => item.id === sale.shopLotRefId);
        if (sl) {
          sl.status = 'Weighed (Not Sold)';
          sl.soldNetKg = 0;
          sl.weightVarianceKg = 0;
          sl.buyerId = '';
          sl.billNumber = '';
          sl.ratePerQtl = 0;
          sl.totalBuyerPayable = 0;
          sl.soldDateTime = '';
        }
      }

      this.state.sales = this.state.sales.filter(s => s.id !== saleId);
      this.saveState();
      this.renderAll();
    }

    // -------------------------------------------------------------
    // INTER-SHOP & GODOWN / WAREHOUSE TRANSFERS & MOVEMENT TRACKING
    // -------------------------------------------------------------
    getSelectableTransferItems(selectedRef = '') {
      const options = [];
      (this.state.looseBatches || []).forEach(b => {
        if ((b.bags || 0) > 0 || `batch::${b.id}` === selectedRef) {
          const comm = this.state.masters.commodities.find(c => c.id === b.commodityId) || { name: 'Unknown' };
          options.push({
            ref: `batch::${b.id}`,
            label: `${b.batchNumber} (Loose Pool Batch • ${comm.name}) — ${b.bags} × ${b.bagSizeKg}kg (${b.totalKg} kg)`
          });
        }
      });
      this.state.inwardLots.forEach(l => {
        const avail = this.getLotAvailableBags(l.lotId);
        if (avail > 0 || `lot::${l.lotId}` === selectedRef) {
          const owner = this.getOwnerDisplay(l);
          const comm = this.state.masters.commodities.find(c => c.id === l.commodityId) || { name: 'Unknown' };
          const shop = this.getShop(l.currentShopId);
          options.push({
            ref: `lot::${l.lotId}`,
            label: `${l.lotId} (${comm.name}) — ${owner.name} @ ${shop.shortName} [${avail} Bags • ${l.status}]`
          });
        }
      });
      (this.state.shopStockLots || []).forEach(sl => {
        if (sl.status === 'Weighed (Not Sold)' || `shop::${sl.id}` === selectedRef) {
          const comm = this.state.masters.commodities.find(c => c.id === sl.commodityId) || { name: 'Unknown' };
          const shop = this.getShop(sl.shopId);
          options.push({
            ref: `shop::${sl.id}`,
            label: `${sl.shopLotId} (${this.formatBagNetDesc(sl.bagSizeKg || 50)} Shop Floor • ${comm.name}) @ ${shop.shortName} [${sl.bags} Bags]`
          });
        }
      });
      return options;
    }

    openTransferModal(preselectedType = '', preselectedId = '') {
      const refVal = preselectedType && preselectedId ? `${preselectedType}::${preselectedId}` : '';
      const opts = this.getSelectableTransferItems(refVal);
      if (opts.length === 0) {
        alert('No active stock lots or loose batches available to transfer.');
        return;
      }

      const sel = document.getElementById('transfer-source-ref');
      sel.innerHTML = `<option value="" disabled ${!refVal ? 'selected' : ''}>-- Select Lot or Loose Batch to Move --</option>` +
        opts.map(o => `<option value="${o.ref}" ${o.ref === refVal ? 'selected' : ''}>${this.escape(o.label)}</option>`).join('');

      this.populateEntitySelect('transfer-to-shop', this.state.masters.shops || [], s => `${s.name} — ${s.city}`, '-- Select Destination Shop / Godown --');
      this.populateEntitySelect('transfer-to-location', this.state.masters.locations || [], l => l.name, '-- Select Shop Floor / Storage --');

      document.getElementById('transfer-datetime').value = this.getLocalDatetimeNow();
      document.getElementById('transfer-bags').value = '';
      const trNetEl = document.getElementById('transfer-net-kg');
      if (trNetEl) trNetEl.value = '';
      const trVarEl = document.getElementById('transfer-net-variance');
      if (trVarEl) trVarEl.textContent = '';
      const destLotEl = document.getElementById('transfer-dest-lot');
      if (destLotEl) destLotEl.value = '';
      this.transferDestLotManuallyEdited = false;
      document.getElementById('transfer-vehicle').value = '';
      document.getElementById('transfer-notes').value = '';
      document.getElementById('transfer-reason').value = preselectedType === 'batch'
        ? 'Move Converted Loose Batch to Shop Floor for Sale'
        : 'Better Rate in Destination APMC';

      this.handleTransferSourceSelect();
      this.openModal('modal-transfer');
    }

    handleTransferSourceSelect() {
      const ref = document.getElementById('transfer-source-ref').value;
      const infoBox = document.getElementById('transfer-source-info');
      const destLotWrap = document.getElementById('transfer-dest-lot-wrap');
      const destLotInput = document.getElementById('transfer-dest-lot');
      if (!ref || !ref.includes('::')) {
        this.activeTransferMeta = null;
        if (infoBox) infoBox.classList.add('hidden');
        if (destLotWrap) destLotWrap.classList.add('hidden');
        return;
      }

      const [tType, tId] = ref.split('::');
      let curShopId = '';
      let curLocId = '';
      let commId = '';
      let availBags = 0;
      let unitKg = 50;
      let currentNetKg = 0;
      let batchNumber = '';

      if (tType === 'batch') {
        const batch = (this.state.looseBatches || []).find(b => b.id === tId);
        if (!batch) return;
        curShopId = 'SHOP_LOOSE_POOL';
        curLocId = '';
        commId = batch.commodityId;
        availBags = batch.bags || 0;
        unitKg = batch.bagSizeKg || 50;
        currentNetKg = batch.totalKg || this.calcNetKg(availBags, unitKg);
        batchNumber = batch.batchNumber || '';
      } else if (tType === 'lot') {
        const lot = this.state.inwardLots.find(l => l.lotId === tId);
        if (!lot) return;
        const commObj = this.state.masters.commodities.find(c => c.id === lot.commodityId);
        curShopId = lot.currentShopId;
        curLocId = lot.locationId;
        commId = lot.commodityId;
        availBags = this.getLotAvailableBags(lot.lotId);
        unitKg = lot.weighUnitKg || (commObj && commObj.unitKg) || 50;
        currentNetKg = this.getLotCurrentNetKg(lot, availBags);
      } else {
        const sl = (this.state.shopStockLots || []).find(s => s.id === tId);
        if (!sl) return;
        curShopId = sl.shopId;
        curLocId = sl.locationId;
        commId = sl.commodityId;
        availBags = sl.bags || 0;
        unitKg = sl.bagSizeKg || 50;
        currentNetKg = sl.totalKg || this.calcNetKg(availBags, unitKg);
      }

      this.activeTransferMeta = { tType, tId, availBags, unitKg, currentNetKg, batchNumber };
      this.transferDestLotManuallyEdited = false;
      const shop = this.getShop(curShopId);
      const loc = curShopId === 'SHOP_LOOSE_POOL'
        ? { name: `Loose Pool Batch (${batchNumber})` }
        : (this.state.masters.locations.find(l => l.id === curLocId) || { name: 'Shop Floor' });
      const comm = this.state.masters.commodities.find(c => c.id === commId) || { name: 'Unknown' };

      document.getElementById('transfer-cur-shop').textContent = shop.shortName || shop.name;
      document.getElementById('transfer-cur-loc').textContent = loc.name;
      document.getElementById('transfer-cur-comm').textContent = comm.name;
      document.getElementById('transfer-cur-avail').textContent = tType === 'batch'
        ? `${availBags} Bags × ${unitKg}kg (${currentNetKg} kg)`
        : `${availBags} Bags (${currentNetKg} kg)`;

      const bagsInput = document.getElementById('transfer-bags');
      bagsInput.step = (tType === 'batch' || tType === 'shop') ? '1' : '0.5';
      bagsInput.min = (tType === 'batch' || tType === 'shop') ? '1' : '0.5';
      bagsInput.max = availBags;
      bagsInput.value = availBags;

      if (destLotWrap) destLotWrap.classList.toggle('hidden', tType !== 'batch');
      if (destLotInput) {
        destLotInput.required = tType === 'batch';
        if (tType === 'batch') {
          destLotInput.value = !this.isLotCodeTaken(batchNumber, { ignoreBatchId: tId })
            ? batchNumber
            : this.getUniqueSplitLotId(batchNumber, 'T');
        } else {
          destLotInput.value = '';
        }
      }

      this.handleTransferBagsChange();

      const destShopSel = document.getElementById('transfer-to-shop');
      const destLocSel = document.getElementById('transfer-to-location');
      if (tType === 'batch') {
        // Explicit user authorization: do not auto-pick a shop floor for loose pool batches
        if (destShopSel) destShopSel.value = '';
        if (destLocSel) destLocSel.value = '';
        document.getElementById('transfer-reason').value = 'Move Converted Loose Batch to Shop Floor for Sale';
      } else {
        const altShop = (this.state.masters.shops || []).find(s => s.id !== curShopId);
        if (destShopSel && altShop) destShopSel.value = altShop.id;
        if (destLocSel && destShopSel) {
          const dId = destShopSel.value;
          const prefLoc = dId === 'shop_pc' ? 'loc_pc_floor' : (dId === 'shop_gd' ? 'loc_main_godown' : 'loc_mc_floor');
          if (this.state.masters.locations.some(l => l.id === prefLoc)) {
            destLocSel.value = prefLoc;
          } else if (this.state.masters.locations.length > 0) {
            destLocSel.value = this.state.masters.locations[0].id;
          }
        }
      }

      if (infoBox) infoBox.classList.remove('hidden');
    }

    handleTransferBagsChange() {
      const meta = this.activeTransferMeta;
      const bags = parseFloat(document.getElementById('transfer-bags').value) || 0;
      const netEl = document.getElementById('transfer-net-kg');
      if (netEl && meta) {
        const expectedKg = (meta.availBags > 0 && meta.currentNetKg > 0)
          ? this.round2((bags / meta.availBags) * meta.currentNetKg)
          : this.calcNetKg(bags, meta.unitKg || 50);
        netEl.value = bags > 0 ? expectedKg : '';
      }
      if (meta && meta.tType === 'batch' && !this.transferDestLotManuallyEdited) {
        const destLotEl = document.getElementById('transfer-dest-lot');
        if (destLotEl) {
          const canReuseBatchNo = bags === meta.availBags && !this.isLotCodeTaken(meta.batchNumber, { ignoreBatchId: meta.tId });
          destLotEl.value = canReuseBatchNo ? meta.batchNumber : this.getUniqueSplitLotId(meta.batchNumber, 'T');
        }
      }
      this.updateTransferVariancePreview();
    }

    updateTransferVariancePreview() {
      const meta = this.activeTransferMeta;
      const varEl = document.getElementById('transfer-net-variance');
      if (!varEl || !meta) return;
      const bags = parseFloat(document.getElementById('transfer-bags').value) || 0;
      const expectedKg = (meta.availBags > 0 && meta.currentNetKg > 0)
        ? this.round2((bags / meta.availBags) * meta.currentNetKg)
        : this.calcNetKg(bags, meta.unitKg || 50);
      const netVal = document.getElementById('transfer-net-kg').value;
      const actualKg = netVal !== '' ? (parseFloat(netVal) || 0) : expectedKg;
      const diff = this.round2(actualKg - expectedKg);
      if (!bags) {
        varEl.textContent = '';
      } else if (diff === 0) {
        varEl.textContent = `Stored net: ${expectedKg} kg (${(expectedKg / 100).toFixed(2)} Qtl)`;
        varEl.className = 'block text-[10px] font-semibold text-slate-500 mt-0.5';
      } else if (diff < 0) {
        varEl.textContent = `Variance: ${diff} kg (vs ${expectedKg} kg)`;
        varEl.className = 'block text-[10px] font-bold text-amber-700 mt-0.5';
      } else {
        varEl.textContent = `Variance: +${diff} kg moisture (vs ${expectedKg} kg)`;
        varEl.className = 'block text-[10px] font-bold text-cyan-700 mt-0.5';
      }
    }

    handleTransferSubmit(e) {
      e.preventDefault();
      const ref = document.getElementById('transfer-source-ref').value;
      if (!ref || !ref.includes('::')) return;

      const [tType, tId] = ref.split('::');
      const toShopId = document.getElementById('transfer-to-shop').value;
      const toLocationId = document.getElementById('transfer-to-location').value;
      const bags = parseFloat(document.getElementById('transfer-bags').value);
      const netKgRaw = document.getElementById('transfer-net-kg') ? document.getElementById('transfer-net-kg').value : '';
      const netKgInput = netKgRaw !== '' ? parseFloat(netKgRaw) : NaN;
      const dateTime = document.getElementById('transfer-datetime').value;
      const vehicleNo = document.getElementById('transfer-vehicle').value.trim().toUpperCase();
      const reason = document.getElementById('transfer-reason').value;
      const notes = document.getElementById('transfer-notes').value.trim();

      if (!toShopId || !toLocationId || isNaN(bags) || bags <= 0) {
        alert('Please fill destination shop, storage location, and valid bags to transfer.');
        return;
      }

      const transferNo = this.getNextTransferNo();
      let transferRecord = null;

      if (tType === 'batch') {
        const batch = (this.state.looseBatches || []).find(b => b.id === tId);
        if (!batch) return;
        const avail = batch.bags || 0;
        if (bags > avail) {
          alert(`Cannot transfer ${bags} bags. Only ${avail} bags available in Batch ${batch.batchNumber}.`);
          return;
        }
        const intBags = Math.floor(bags);
        if (intBags <= 0 || intBags !== bags) {
          alert('Converted loose batches must be transferred in whole bags.');
          return;
        }

        const destLotEl = document.getElementById('transfer-dest-lot');
        const rawDestLot = destLotEl ? destLotEl.value.trim() : '';
        const defaultDest = intBags === avail && !this.isLotCodeTaken(batch.batchNumber, { ignoreBatchId: batch.id })
          ? batch.batchNumber
          : this.getUniqueSplitLotId(batch.batchNumber, 'T');
        const destLotId = (rawDestLot || defaultDest).toUpperCase();
        const isFullBatchOut = intBags === avail;
        if (this.isLotCodeTaken(destLotId, { ignoreBatchId: isFullBatchOut ? batch.id : '' })) {
          alert(`Shop Floor Lot / Batch Number "${destLotId}" already exists. Please enter a unique Lot / Batch Number.`);
          if (destLotEl) destLotEl.focus();
          return;
        }

        const unitSize = batch.bagSizeKg || 50;
        const expectedNetKg = avail > 0 && batch.totalKg > 0
          ? this.round2((intBags / avail) * batch.totalKg)
          : this.calcNetKg(intBags, unitSize);
        const movedNetKg = (!isNaN(netKgInput) && netKgInput > 0) ? this.round2(netKgInput) : expectedNetKg;
        const weightVarianceKg = this.round2(movedNetKg - expectedNetKg);
        const toShop = this.getShop(toShopId);
        const toLoc = this.state.masters.locations.find(l => l.id === toLocationId) || { name: 'Shop Floor' };
        const newSlId = this.generateId('shoplot');

        const newSl = {
          id: newSlId,
          shopLotId: destLotId,
          sourceBatchId: batch.id,
          sourceBatchNumber: batch.batchNumber,
          dateTime,
          convertedDateTime: batch.dateTime,
          shopId: toShopId,
          originShopId: 'SHOP_LOOSE_POOL',
          locationId: toLocationId,
          commodityId: batch.commodityId,
          bags: intBags,
          bagSizeKg: unitSize,
          initialWeighedNetKg: expectedNetKg,
          totalKg: movedNetKg,
          weightVarianceKg,
          status: 'Weighed (Not Sold)',
          buyerId: '',
          billNumber: '',
          ratePerQtl: 0,
          totalBuyerPayable: 0,
          soldDateTime: '',
          notes: notes || batch.notes || '',
          movementHistory: JSON.parse(JSON.stringify(batch.movementHistory || []))
        };

        this.appendMovement(newSl, {
          dateTime,
          action: 'Transferred to Shop Floor',
          fromShopId: 'SHOP_LOOSE_POOL',
          fromLocationId: '',
          toShopId,
          toLocationId,
          bags: intBags,
          reason: `${reason} (${movedNetKg} kg Net${weightVarianceKg ? `, ${weightVarianceKg > 0 ? '+' : ''}${weightVarianceKg}kg var` : ''})`,
          vehicleNo,
          refId: transferNo,
          notes
        });

        this.appendMovement(batch, {
          dateTime,
          action: intBags < avail ? `Moved ${intBags} Bags -> ${destLotId}` : `Transferred All to Floor (${destLotId})`,
          fromShopId: 'SHOP_LOOSE_POOL',
          fromLocationId: '',
          toShopId,
          toLocationId,
          bags: intBags,
          reason: `Shipped to ${toShop.shortName} — ${toLoc.name}`,
          vehicleNo,
          refId: transferNo,
          notes
        });

        batch.bags = Math.max(0, avail - intBags);
        batch.totalKg = batch.bags > 0 ? Math.max(0, this.round2((batch.totalKg || this.calcNetKg(avail, unitSize)) - expectedNetKg)) : 0;
        if (batch.bags <= 0) batch.status = 'Transferred to Floor';

        if (!this.state.looseConversions) this.state.looseConversions = [];
        const origConv = this.state.looseConversions.find(c => c.batchId === batch.id && !c.shopLotRefId)
          || this.state.looseConversions.find(c => !c.shopLotRefId && c.shopLotId === batch.batchNumber);
        if (origConv) {
          if (batch.bags <= 0) {
            origConv.batchId = batch.id;
            origConv.shopId = toShopId;
            origConv.shopLotId = destLotId;
            origConv.shopLotRefId = newSlId;
            origConv.bagsConverted = intBags;
            origConv.kgUsed = expectedNetKg;
          } else {
            origConv.bagsConverted = batch.bags;
            origConv.kgUsed = batch.totalKg;
            this.state.looseConversions.unshift({
              id: this.generateId('conv'),
              dateTime: batch.dateTime,
              commodityId: batch.commodityId,
              batchId: batch.id,
              shopId: toShopId,
              bagsConverted: intBags,
              bagSizeKg: unitSize,
              kgUsed: expectedNetKg,
              shopLotId: destLotId,
              shopLotRefId: newSlId
            });
          }
        }

        if (!this.state.shopStockLots) this.state.shopStockLots = [];
        this.state.shopStockLots.unshift(newSl);

        transferRecord = {
          id: this.generateId('trn'),
          transferNo,
          dateTime,
          targetType: 'shop',
          fromBatchId: batch.id,
          sourceLotId: batch.batchNumber,
          destLotId,
          isSplit: batch.bags > 0 || destLotId !== batch.batchNumber,
          commodityId: batch.commodityId,
          sourceType: 'shop',
          farmerId: '',
          purchaseSource: '',
          fromShopId: 'SHOP_LOOSE_POOL',
          fromLocationId: '',
          toShopId,
          toLocationId,
          bags: intBags,
          expectedNetKg,
          movedNetKg,
          weightVarianceKg,
          reason,
          vehicleNo,
          notes
        };
      } else if (tType === 'lot') {
        const lot = this.state.inwardLots.find(l => l.lotId === tId);
        if (!lot) return;
        const avail = this.getLotAvailableBags(lot.lotId);
        if (bags > avail) {
          alert(`Cannot transfer ${bags} bags. Only ${avail} bags available in ${lot.lotId}.`);
          return;
        }
        if (toShopId === lot.currentShopId && toLocationId === lot.locationId) {
          alert('Destination Shop and Storage Location must differ from current location.');
          return;
        }

        const fromShopId = lot.currentShopId;
        const fromLocationId = lot.locationId;
        const commObj = this.state.masters.commodities.find(c => c.id === lot.commodityId);
        const unitKg = lot.weighUnitKg || (commObj && commObj.unitKg) || 50;
        const baseTotalBags = (lot.status === 'Weighed (Not Sold)' || lot.status === 'Sold') && lot.weighedBags > 0
          ? lot.weighedBags
          : lot.unweighedBags;
        const expectedNetKg = this.getLotCurrentNetKg(lot, bags);
        const movedNetKg = (!isNaN(netKgInput) && netKgInput > 0) ? this.round2(netKgInput) : expectedNetKg;
        const weightVarianceKg = this.round2(movedNetKg - expectedNetKg);
        const parentInitialKg = this.getLotWeighedNetKg(lot);
        const isSplit = bags < avail || bags < baseTotalBags;

        let destLotId = lot.lotId;
        if (isSplit) {
          destLotId = this.getNextSplitLotId(lot.lotId, this.state.inwardLots, 'lotId');
          const childInitialKg = baseTotalBags > 0 ? this.round2((bags / baseTotalBags) * parentInitialKg) : movedNetKg;
          const childLot = {
            lotId: destLotId,
            parentLotId: lot.lotId,
            originShopId: lot.originShopId || fromShopId,
            currentShopId: toShopId,
            sourceType: lot.sourceType || 'farmer',
            farmerId: lot.farmerId || '',
            purchaseSource: lot.purchaseSource || '',
            purchaseRatePerQtl: lot.purchaseRatePerQtl || 0,
            weighedRatePerQtl: lot.weighedRatePerQtl || lot.purchaseRatePerQtl || 0,
            commodityId: lot.commodityId,
            unweighedBags: bags,
            arrivalDateTime: lot.arrivalDateTime,
            locationId: toLocationId,
            status: lot.status === 'Weighed (Not Sold)' ? 'Weighed (Not Sold)' : 'Stored (Unweighed)',
            weighedBags: lot.status === 'Weighed (Not Sold)' ? bags : 0,
            weighUnitKg: unitKg,
            initialWeighedNetKg: lot.status === 'Weighed (Not Sold)' ? childInitialKg : 0,
            currentNetKg: movedNetKg,
            residualLooseKg: 0,
            weighedDateTime: lot.status === 'Weighed (Not Sold)' ? lot.weighedDateTime : '',
            buyerId: '',
            billNumber: '',
            ratePerQtl: 0,
            totalBuyerPayable: 0,
            soldDateTime: '',
            movementHistory: JSON.parse(JSON.stringify(lot.movementHistory || []))
          };
          if (lot.status === 'Weighed (Not Sold)') {
            lot.weighedBags = Math.max(0, (lot.weighedBags || 0) - bags);
            lot.unweighedBags = Math.max(lot.weighedBags, (lot.unweighedBags || bags) - bags);
            lot.initialWeighedNetKg = Math.max(0, this.round2(parentInitialKg - childInitialKg));
          } else {
            lot.unweighedBags = Math.max(0, (lot.unweighedBags || 0) - bags);
          }
          if (lot.currentNetKg > 0) {
            lot.currentNetKg = Math.max(0, this.round2(lot.currentNetKg - expectedNetKg));
          }
          this.appendMovement(lot, {
            dateTime,
            action: `Split -> ${destLotId}`,
            fromShopId,
            fromLocationId,
            toShopId,
            toLocationId,
            bags,
            reason: `${reason} (${movedNetKg} kg Net${weightVarianceKg ? `, ${weightVarianceKg > 0 ? '+' : ''}${weightVarianceKg}kg var` : ''})`,
            vehicleNo,
            refId: transferNo,
            notes
          });
          this.appendMovement(childLot, {
            dateTime,
            action: 'Transferred In (Split)',
            fromShopId,
            fromLocationId,
            toShopId,
            toLocationId,
            bags,
            reason: `${reason} (${movedNetKg} kg Net${weightVarianceKg ? `, ${weightVarianceKg > 0 ? '+' : ''}${weightVarianceKg}kg var` : ''})`,
            vehicleNo,
            refId: transferNo,
            notes
          });
          this.state.inwardLots.unshift(childLot);
        } else {
          lot.currentShopId = toShopId;
          lot.locationId = toLocationId;
          lot.currentNetKg = movedNetKg;
          this.appendMovement(lot, {
            dateTime,
            action: 'Transferred',
            fromShopId,
            fromLocationId,
            toShopId,
            toLocationId,
            bags,
            reason: `${reason} (${movedNetKg} kg Net${weightVarianceKg ? `, ${weightVarianceKg > 0 ? '+' : ''}${weightVarianceKg}kg var` : ''})`,
            vehicleNo,
            refId: transferNo,
            notes
          });
        }

        transferRecord = {
          id: this.generateId('trn'),
          transferNo,
          dateTime,
          targetType: 'lot',
          sourceLotId: lot.lotId,
          destLotId,
          isSplit,
          commodityId: lot.commodityId,
          sourceType: lot.sourceType || 'farmer',
          farmerId: lot.farmerId || '',
          purchaseSource: lot.purchaseSource || '',
          fromShopId,
          fromLocationId,
          toShopId,
          toLocationId,
          bags,
          expectedNetKg,
          movedNetKg,
          weightVarianceKg,
          reason,
          vehicleNo,
          notes
        };
      } else {
        const sl = (this.state.shopStockLots || []).find(item => item.id === tId);
        if (!sl) return;
        const avail = sl.bags || 0;
        if (bags > avail) {
          alert(`Cannot transfer ${bags} bags. Only ${avail} bags available in ${sl.shopLotId}.`);
          return;
        }
        if (toShopId === sl.shopId && toLocationId === sl.locationId) {
          alert('Destination Shop and Storage Location must differ from current location.');
          return;
        }

        const intBags = Math.floor(bags);
        if (intBags <= 0 || intBags !== bags) {
          alert('Converted Shop Owner bags must be transferred in whole bags.');
          return;
        }

        const fromShopId = sl.shopId;
        const fromLocationId = sl.locationId;
        const unitSize = sl.bagSizeKg || 50;
        const expectedNetKg = avail > 0 && sl.totalKg > 0
          ? this.round2((intBags / avail) * sl.totalKg)
          : this.calcNetKg(intBags, unitSize);
        const movedNetKg = (!isNaN(netKgInput) && netKgInput > 0) ? this.round2(netKgInput) : expectedNetKg;
        const weightVarianceKg = this.round2(movedNetKg - expectedNetKg);
        const isSplit = intBags < avail;
        let destLotId = sl.shopLotId;

        if (isSplit) {
          destLotId = this.getUniqueSplitLotId(sl.shopLotId, 'T');
          const childSl = {
            id: this.generateId('shoplot'),
            shopLotId: destLotId,
            parentShopLotId: sl.shopLotId,
            sourceBatchId: sl.sourceBatchId || '',
            sourceBatchNumber: sl.sourceBatchNumber || '',
            dateTime: sl.dateTime,
            shopId: toShopId,
            originShopId: sl.originShopId || fromShopId,
            locationId: toLocationId,
            commodityId: sl.commodityId,
            bags: intBags,
            bagSizeKg: unitSize,
            initialWeighedNetKg: expectedNetKg,
            totalKg: movedNetKg,
            status: 'Weighed (Not Sold)',
            buyerId: '',
            billNumber: '',
            ratePerQtl: 0,
            totalBuyerPayable: 0,
            soldDateTime: '',
            movementHistory: JSON.parse(JSON.stringify(sl.movementHistory || []))
          };
          sl.bags = avail - intBags;
          sl.totalKg = Math.max(0, this.round2((sl.totalKg || this.calcNetKg(avail, unitSize)) - expectedNetKg));
          if (sl.initialWeighedNetKg > 0) {
            sl.initialWeighedNetKg = Math.max(0, this.round2(sl.initialWeighedNetKg - expectedNetKg));
          }

          const origConv = (this.state.looseConversions || []).find(c => c.shopLotRefId === sl.id || (!c.shopLotRefId && c.shopLotId === sl.shopLotId));
          if (origConv) {
            origConv.bagsConverted = sl.bags;
            origConv.kgUsed = Math.max(0, this.round2((origConv.kgUsed || expectedNetKg) - expectedNetKg));
            this.state.looseConversions.unshift({
              id: this.generateId('conv'),
              dateTime: origConv.dateTime,
              commodityId: sl.commodityId,
              batchId: sl.sourceBatchId || origConv.batchId || '',
              shopId: toShopId,
              bagsConverted: intBags,
              bagSizeKg: unitSize,
              kgUsed: expectedNetKg,
              shopLotId: destLotId,
              shopLotRefId: childSl.id
            });
          }

          this.appendMovement(sl, {
            dateTime,
            action: `Split -> ${destLotId}`,
            fromShopId,
            fromLocationId,
            toShopId,
            toLocationId,
            bags: intBags,
            reason: `${reason} (${movedNetKg} kg Net)`,
            vehicleNo,
            refId: transferNo,
            notes
          });
          this.appendMovement(childSl, {
            dateTime,
            action: 'Transferred In (Split)',
            fromShopId,
            fromLocationId,
            toShopId,
            toLocationId,
            bags: intBags,
            reason: `${reason} (${movedNetKg} kg Net)`,
            vehicleNo,
            refId: transferNo,
            notes
          });
          this.state.shopStockLots.unshift(childSl);
        } else {
          sl.shopId = toShopId;
          sl.locationId = toLocationId;
          if (!sl.initialWeighedNetKg) sl.initialWeighedNetKg = sl.totalKg || expectedNetKg;
          sl.totalKg = movedNetKg;
          this.appendMovement(sl, {
            dateTime,
            action: 'Transferred',
            fromShopId,
            fromLocationId,
            toShopId,
            toLocationId,
            bags: intBags,
            reason: `${reason} (${movedNetKg} kg Net)`,
            vehicleNo,
            refId: transferNo,
            notes
          });
        }

        transferRecord = {
          id: this.generateId('trn'),
          transferNo,
          dateTime,
          targetType: 'shop',
          sourceLotId: sl.shopLotId,
          destLotId,
          isSplit,
          commodityId: sl.commodityId,
          sourceType: 'shop',
          farmerId: '',
          purchaseSource: '',
          fromShopId,
          fromLocationId,
          toShopId,
          toLocationId,
          bags: intBags,
          expectedNetKg,
          movedNetKg,
          weightVarianceKg,
          reason,
          vehicleNo,
          notes
        };
      }

      if (!this.state.stockTransfers) this.state.stockTransfers = [];
      this.state.stockTransfers.unshift(transferRecord);
      this.saveState();
      this.closeModal('modal-transfer');
      this.renderAll();
      this.showTransferSlip(transferRecord);
    }

    showTransferSlipById(id) {
      const trn = (this.state.stockTransfers || []).find(t => t.id === id);
      if (trn) this.showTransferSlip(trn);
    }

    showTransferSlip(trn) {
      const fromShop = this.getShop(trn.fromShopId);
      const toShop = this.getShop(trn.toShopId);
      const fromLoc = this.state.masters.locations.find(l => l.id === trn.fromLocationId) || { name: 'Shop Floor' };
      const toLoc = this.state.masters.locations.find(l => l.id === trn.toLocationId) || { name: 'Shop Floor' };
      const comm = this.state.masters.commodities.find(c => c.id === trn.commodityId) || { name: 'Unknown' };
      const owner = trn.sourceType === 'shop'
        ? { name: 'SHOP OWNER (50kg Conv.)' }
        : this.getOwnerDisplay(trn);

      const html = `
        <div class="text-center pb-3 border-b border-dashed border-slate-300">
          <h2 class="text-base font-extrabold text-cyan-900">GTCO INTER-SHOP & GODOWN TRANSFER CHALLAN</h2>
          <p class="text-[11px] text-slate-500">MC Patil Traders (Sedam) ↔ Patil & Company (Kalaburagi) ↔ Godown</p>
          <div class="inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-100 text-cyan-900 border border-cyan-300">
            Transfer # ${this.escape(trn.transferNo)}
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2 text-[11px]">
          <div><strong class="text-slate-500">Lot ID:</strong> <span class="lot-badge">${this.escape(trn.destLotId)}</span> ${trn.isSplit ? `<span class="text-slate-400">(Split from ${this.escape(trn.sourceLotId)})</span>` : ''}</div>
          <div class="text-right"><strong class="text-slate-500">Transfer Date:</strong> ${this.formatDateTime(trn.dateTime)}</div>
          <div><strong class="text-slate-500">Commodity:</strong> ${this.escape(comm.name)}</div>
          <div class="text-right"><strong class="text-slate-500">Owner:</strong> ${this.escape(owner.name)}</div>
          <div class="p-2 rounded-lg bg-slate-100 border border-slate-200">
            <span class="block text-[10px] font-bold text-slate-500 uppercase">From Establishment</span>
            <strong class="text-slate-900">${this.escape(fromShop.name)}</strong>
            <span class="block text-[10px] text-slate-600">${this.escape(fromLoc.name)}</span>
          </div>
          <div class="p-2 rounded-lg bg-cyan-50 border border-cyan-200">
            <span class="block text-[10px] font-bold text-cyan-800 uppercase">To Current Location</span>
            <strong class="text-cyan-950">${this.escape(toShop.name)} (${this.escape(toShop.city)})</strong>
            <span class="block text-[10px] text-cyan-800">${this.escape(toLoc.name)}</span>
          </div>
        </div>
        <div class="my-2 p-3 bg-cyan-50 border border-cyan-200 rounded-xl text-center">
          <div class="text-[11px] font-bold text-cyan-900 uppercase">Quantity Moved</div>
          <div class="text-2xl font-extrabold text-cyan-950 font-mono">${trn.bags} Bags${trn.movedNetKg ? ` • ${trn.movedNetKg} kg Net` : ''}</div>
          ${trn.weightVarianceKg ? `<div class="text-[11px] font-bold ${trn.weightVarianceKg < 0 ? 'text-amber-700' : 'text-cyan-800'}">Weight Variance: ${trn.weightVarianceKg > 0 ? '+' : ''}${trn.weightVarianceKg} kg (Expected ${trn.expectedNetKg} kg)</div>` : ''}
          <div class="text-[11px] font-semibold text-slate-700 mt-0.5">Reason: ${this.escape(trn.reason)} ${trn.vehicleNo ? `• Vehicle: ${this.escape(trn.vehicleNo)}` : ''}</div>
        </div>
        ${trn.notes ? `<div class="p-2 rounded-lg bg-slate-100 text-[11px] text-slate-600"><strong>Notes:</strong> ${this.escape(trn.notes)}</div>` : ''}
      `;
      document.getElementById('transfer-slip-print-area').innerHTML = html;
      this.openModal('modal-transfer-slip');
    }

    openEditTransferModal(id) {
      const trn = (this.state.stockTransfers || []).find(t => t.id === id);
      if (!trn) return;

      const fromShopList = trn.fromShopId === 'SHOP_LOOSE_POOL'
        ? [{ id: 'SHOP_LOOSE_POOL', name: 'Shop Owner Loose Pool', city: 'Loose Pool' }, ...(this.state.masters.shops || [])]
        : (this.state.masters.shops || []);
      this.populateEntitySelect('edit-transfer-from-shop', fromShopList, s => `${s.name} (${s.city})`, '-- From --');
      this.populateEntitySelect('edit-transfer-to-shop', this.state.masters.shops || [], s => `${s.name} (${s.city})`, '-- To --');
      this.populateEntitySelect('edit-transfer-from-loc', this.state.masters.locations || [], l => l.name, '-- From Location --');
      this.populateEntitySelect('edit-transfer-to-loc', this.state.masters.locations || [], l => l.name, '-- To Location --');

      document.getElementById('edit-transfer-id').value = trn.id;
      document.getElementById('edit-transfer-no').value = trn.transferNo;
      document.getElementById('edit-transfer-datetime').value = (trn.dateTime || this.getLocalDatetimeNow()).slice(0, 16);
      document.getElementById('edit-transfer-from-shop').value = trn.fromShopId || '';
      document.getElementById('edit-transfer-to-shop').value = trn.toShopId || '';
      document.getElementById('edit-transfer-from-loc').value = trn.fromLocationId || '';
      document.getElementById('edit-transfer-to-loc').value = trn.toLocationId || '';
      document.getElementById('edit-transfer-bags').value = trn.bags || 1;
      const editTrNetEl = document.getElementById('edit-transfer-net-kg');
      if (editTrNetEl) editTrNetEl.value = trn.movedNetKg || '';
      document.getElementById('edit-transfer-vehicle').value = trn.vehicleNo || '';
      document.getElementById('edit-transfer-reason').value = trn.reason || '';
      document.getElementById('edit-transfer-notes').value = trn.notes || '';

      this.openModal('modal-edit-transfer');
    }

    handleEditTransferSubmit(e) {
      e.preventDefault();
      const id = document.getElementById('edit-transfer-id').value;
      const trn = (this.state.stockTransfers || []).find(t => t.id === id);
      if (!trn) return;

      const oldTransferNo = trn.transferNo;
      trn.transferNo = document.getElementById('edit-transfer-no').value.trim().toUpperCase() || oldTransferNo;
      trn.dateTime = document.getElementById('edit-transfer-datetime').value;
      trn.fromShopId = document.getElementById('edit-transfer-from-shop').value;
      trn.toShopId = document.getElementById('edit-transfer-to-shop').value;
      trn.fromLocationId = document.getElementById('edit-transfer-from-loc').value;
      trn.toLocationId = document.getElementById('edit-transfer-to-loc').value;
      trn.bags = parseFloat(document.getElementById('edit-transfer-bags').value) || trn.bags;
      const editTrNetEl = document.getElementById('edit-transfer-net-kg');
      if (editTrNetEl && editTrNetEl.value !== '') {
        trn.movedNetKg = this.round2(parseFloat(editTrNetEl.value) || 0);
        if (trn.expectedNetKg > 0) trn.weightVarianceKg = this.round2(trn.movedNetKg - trn.expectedNetKg);
      }
      trn.vehicleNo = document.getElementById('edit-transfer-vehicle').value.trim().toUpperCase();
      trn.reason = document.getElementById('edit-transfer-reason').value.trim();
      trn.notes = document.getElementById('edit-transfer-notes').value.trim();

      // Sync destination lot if this is its most recent transfer
      const targetList = trn.targetType === 'shop' ? (this.state.shopStockLots || []) : this.state.inwardLots;
      const idKey = trn.targetType === 'shop' ? 'shopLotId' : 'lotId';
      const destItem = targetList.find(item => item[idKey] === trn.destLotId);
      if (destItem) {
        const newerTrn = (this.state.stockTransfers || []).find(other =>
          other.id !== trn.id && other.targetType === trn.targetType && other.destLotId === trn.destLotId &&
          (other.dateTime || '') > (trn.dateTime || '')
        );
        if (!newerTrn) {
          if (trn.targetType === 'shop') {
            destItem.shopId = trn.toShopId;
          } else {
            destItem.currentShopId = trn.toShopId;
          }
          destItem.locationId = trn.toLocationId;
        }
        const mv = (destItem.movementHistory || []).find(m => m.refId === oldTransferNo);
        if (mv) {
          mv.refId = trn.transferNo;
          mv.dateTime = trn.dateTime;
          mv.fromShopId = trn.fromShopId;
          mv.toShopId = trn.toShopId;
          mv.fromLocationId = trn.fromLocationId;
          mv.toLocationId = trn.toLocationId;
          mv.bags = trn.bags;
          mv.reason = trn.reason;
          mv.vehicleNo = trn.vehicleNo;
          mv.notes = trn.notes;
        }
      }

      this.saveState();
      this.closeModal('modal-edit-transfer');
      this.renderAll();
    }

    deleteTransfer(id) {
      const trn = (this.state.stockTransfers || []).find(t => t.id === id);
      if (!trn) return;
      if (!confirm(`Delete transfer "${trn.transferNo}" (${trn.destLotId}: ${trn.bags} bags)?`)) return;

      if (trn.targetType === 'lot') {
        const destLot = this.state.inwardLots.find(l => l.lotId === trn.destLotId);
        if (trn.isSplit) {
          const srcLot = this.state.inwardLots.find(l => l.lotId === trn.sourceLotId);
          if (srcLot) {
            if (destLot && destLot.status === 'Weighed (Not Sold)' && srcLot.status === 'Weighed (Not Sold)') {
              srcLot.weighedBags = (srcLot.weighedBags || 0) + (trn.bags || 0);
              srcLot.unweighedBags = Math.max(srcLot.weighedBags, (srcLot.unweighedBags || 0) + (trn.bags || 0));
            } else {
              srcLot.unweighedBags = (srcLot.unweighedBags || 0) + (trn.bags || 0);
            }
            srcLot.movementHistory = (srcLot.movementHistory || []).filter(m => m.refId !== trn.transferNo);
          }
          if (destLot && destLot.status !== 'Sold') {
            this.state.inwardLots = this.state.inwardLots.filter(l => l.lotId !== trn.destLotId);
          }
        } else if (destLot) {
          destLot.currentShopId = trn.fromShopId;
          destLot.locationId = trn.fromLocationId;
          destLot.movementHistory = (destLot.movementHistory || []).filter(m => m.refId !== trn.transferNo);
        }
      } else if (trn.fromBatchId || trn.fromShopId === 'SHOP_LOOSE_POOL') {
        const destSl = (this.state.shopStockLots || []).find(s => s.shopLotId === trn.destLotId);
        if (destSl && destSl.status === 'Sold') {
          alert(`Cannot delete transfer "${trn.transferNo}" because lot "${destSl.shopLotId}" has already been sold.`);
          return;
        }
        const srcBatch = (this.state.looseBatches || []).find(b => b.id === trn.fromBatchId || b.batchNumber === trn.sourceLotId);
        const restoredBags = trn.bags || 0;
        const unitSize = (destSl && destSl.bagSizeKg) || (srcBatch && srcBatch.bagSizeKg) || 50;
        if (srcBatch) {
          srcBatch.bags = (srcBatch.bags || 0) + restoredBags;
          srcBatch.totalKg = this.calcNetKg(srcBatch.bags, srcBatch.bagSizeKg || unitSize);
          srcBatch.status = 'In Loose Pool';
          srcBatch.movementHistory = (srcBatch.movementHistory || []).filter(m => m.refId !== trn.transferNo);
        }
        if (destSl) {
          const destConvIdx = (this.state.looseConversions || []).findIndex(c => c.shopLotRefId === destSl.id || c.shopLotId === destSl.shopLotId);
          const batchConv = srcBatch ? (this.state.looseConversions || []).find(c => c.batchId === srcBatch.id && !c.shopLotRefId) : null;
          if (batchConv && destConvIdx >= 0) {
            batchConv.bagsConverted = srcBatch.bags;
            batchConv.kgUsed = srcBatch.totalKg;
            this.state.looseConversions.splice(destConvIdx, 1);
          } else if (destConvIdx >= 0 && srcBatch) {
            const dc = this.state.looseConversions[destConvIdx];
            delete dc.shopLotRefId;
            dc.batchId = srcBatch.id;
            dc.shopId = 'SHOP_LOOSE_POOL';
            dc.shopLotId = srcBatch.batchNumber;
            dc.bagsConverted = srcBatch.bags;
            dc.kgUsed = srcBatch.totalKg;
          } else if (srcBatch && !batchConv) {
            this.state.looseConversions.unshift({
              id: this.generateId('conv'),
              dateTime: srcBatch.dateTime,
              commodityId: srcBatch.commodityId,
              batchId: srcBatch.id,
              shopId: 'SHOP_LOOSE_POOL',
              bagsConverted: srcBatch.bags,
              bagSizeKg: srcBatch.bagSizeKg || unitSize,
              kgUsed: srcBatch.totalKg,
              shopLotId: srcBatch.batchNumber
            });
          }
          this.state.shopStockLots = (this.state.shopStockLots || []).filter(s => s.id !== destSl.id);
        } else if (srcBatch) {
          const batchConv = (this.state.looseConversions || []).find(c => c.batchId === srcBatch.id && !c.shopLotRefId);
          if (batchConv) {
            batchConv.bagsConverted = srcBatch.bags;
            batchConv.kgUsed = srcBatch.totalKg;
          } else {
            this.state.looseConversions.unshift({
              id: this.generateId('conv'),
              dateTime: srcBatch.dateTime,
              commodityId: srcBatch.commodityId,
              batchId: srcBatch.id,
              shopId: 'SHOP_LOOSE_POOL',
              bagsConverted: srcBatch.bags,
              bagSizeKg: srcBatch.bagSizeKg || unitSize,
              kgUsed: srcBatch.totalKg,
              shopLotId: srcBatch.batchNumber
            });
          }
        }
      } else {
        const destSl = (this.state.shopStockLots || []).find(s => s.shopLotId === trn.destLotId);
        if (trn.isSplit) {
          if (destSl && destSl.status === 'Sold') {
            alert(`Cannot delete transfer "${trn.transferNo}" because split lot "${destSl.shopLotId}" has already been sold.`);
            return;
          }
          const srcSl = (this.state.shopStockLots || []).find(s => s.shopLotId === trn.sourceLotId);
          if (srcSl) {
            srcSl.bags = (srcSl.bags || 0) + (trn.bags || 0);
            srcSl.totalKg = Math.round(srcSl.bags * (srcSl.bagSizeKg || 50) * 100) / 100;
            srcSl.movementHistory = (srcSl.movementHistory || []).filter(m => m.refId !== trn.transferNo);
          }
          if (destSl) {
            const destConvIdx = (this.state.looseConversions || []).findIndex(c => c.shopLotRefId === destSl.id || c.shopLotId === destSl.shopLotId);
            const srcConv = srcSl ? (this.state.looseConversions || []).find(c => c.shopLotRefId === srcSl.id || (!c.shopLotRefId && c.shopLotId === srcSl.shopLotId)) : null;
            if (srcConv && destConvIdx >= 0) {
              srcConv.bagsConverted = srcSl.bags;
              srcConv.kgUsed = srcSl.totalKg;
              this.state.looseConversions.splice(destConvIdx, 1);
            }
            this.state.shopStockLots = this.state.shopStockLots.filter(s => s.id !== destSl.id);
          }
        } else if (destSl) {
          destSl.shopId = trn.fromShopId;
          destSl.locationId = trn.fromLocationId;
          destSl.movementHistory = (destSl.movementHistory || []).filter(m => m.refId !== trn.transferNo);
        }
      }

      this.state.stockTransfers = this.state.stockTransfers.filter(t => t.id !== id);
      this.saveState();
      this.renderAll();
    }

    deleteTransferFromModal() {
      const id = document.getElementById('edit-transfer-id').value;
      if (!id) return;
      this.closeModal('modal-edit-transfer');
      this.deleteTransfer(id);
    }

    openMovementHistoryModal(targetType, id) {
      let item = null;
      let labelId = id;
      let curShopId = '';
      if (targetType === 'batch') {
        item = (this.state.looseBatches || []).find(b => b.id === id);
        if (!item) return;
        labelId = item.batchNumber;
        curShopId = 'SHOP_LOOSE_POOL';
      } else if (targetType === 'shop') {
        item = (this.state.shopStockLots || []).find(s => s.id === id);
        if (!item) return;
        labelId = item.shopLotId;
        curShopId = item.shopId;
      } else {
        item = this.state.inwardLots.find(l => l.lotId === id);
        if (!item) return;
        labelId = item.lotId;
        curShopId = item.currentShopId;
      }

      const curShop = this.getShop(curShopId);
      const curLoc = targetType === 'batch'
        ? { name: 'Not Moved to Floor Yet' }
        : (this.state.masters.locations.find(l => l.id === item.locationId) || { name: 'Shop Floor' });
      const comm = this.state.masters.commodities.find(c => c.id === item.commodityId) || { name: 'Unknown' };
      const owner = (targetType === 'batch' || targetType === 'shop')
        ? { name: 'SHOP OWNER (Loose Conv.)' }
        : this.getOwnerDisplay(item);

      document.getElementById('movement-modal-title').textContent = `Movement Trail: ${labelId} (${comm.name})`;
      document.getElementById('movement-modal-sub').innerHTML =
        `Current Location: <strong>${this.escape(curShop.name)} (${this.escape(curShop.city)})</strong> • ${this.escape(curLoc.name)} • Owner: <strong>${this.escape(owner.name)}</strong>`;

      const trail = item.movementHistory || [];
      const container = document.getElementById('movement-timeline-body');
      let html = '';

      // 1. Arrival / Conversion & Weighing Summary
      if (targetType === 'batch') {
        html += `
          <div class="p-3 rounded-2xl border border-purple-200 bg-purple-50/60 space-y-1">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-purple-900">Loose Pool Batch Summary: ${this.escape(labelId)}</div>
            <div class="text-xs text-slate-700">
              Converted: <strong>${item.originalBags || item.bags} × ${item.bagSizeKg} kg (${item.originalKg || item.totalKg} kg)</strong> on ${this.formatDateTime(item.dateTime)}
              • Remaining in Pool: <strong>${item.bags} Bags (${item.totalKg} kg)</strong>
            </div>
          </div>
        `;
      } else if (targetType === 'shop') {
        const bagsCount = item.bags || 0;
        const unitSize = item.bagSizeKg || 50;
        const netKg = item.totalKg || this.calcNetKg(bagsCount, unitSize);
        html += `
          <div class="p-3 rounded-2xl border border-amber-200 bg-amber-50/60 space-y-1">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-amber-900">Shop Floor Batch Summary: ${this.escape(labelId)}</div>
            <div class="text-xs text-slate-700">
              Packed: <strong>${bagsCount} Bags (${this.formatBagNetDesc(unitSize)} = ${netKg} kg Net)</strong>
              • Converted: ${this.formatDateTime(item.convertedDateTime || item.dateTime)}
            </div>
          </div>
        `;
      } else {
        const origBags = item.originalWeighedBags || item.weighedBags || item.unweighedBags || 0;
        const weighedKg = item.originalWeighedNetKg || item.initialWeighedNetKg || 0;
        const weighRate = item.weighedRatePerQtl || item.purchaseRatePerQtl || 0;
        html += `
          <div class="p-3 rounded-2xl border border-indigo-200 bg-indigo-50/50 space-y-1">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-indigo-900">Lot Summary: ${this.escape(labelId)}</div>
            <div class="text-xs text-slate-700">
              Inward: <strong>${item.unweighedBags || origBags} Bags</strong> (${this.formatDateTime(item.arrivalDateTime || item.dateTime)})
              ${item.weighedDateTime ? ` • Weighed: <strong>${origBags} Bags (${weighedKg} kg Net)</strong> on ${this.formatDateTime(item.weighedDateTime)}` : ''}
              ${weighRate > 0 ? ` • Weigh Rate: <strong>₹${weighRate}/Qtl</strong>` : ''}
            </div>
          </div>
        `;
      }

      if (trail.length === 0) {
        html += `<div class="p-4 text-center text-xs text-slate-400">No movement events recorded yet.</div>`;
      } else {
        html += trail.map((mv, idx) => {
          const toShop = mv.toShopId ? this.getShop(mv.toShopId) : null;
          const fromShop = mv.fromShopId ? this.getShop(mv.fromShopId) : null;
          const toLoc = mv.toLocationId ? this.state.masters.locations.find(l => l.id === mv.toLocationId) : null;
          const fromLoc = mv.fromLocationId ? this.state.masters.locations.find(l => l.id === mv.fromLocationId) : null;
          const isLast = idx === trail.length - 1;
          return `
            <div class="p-3 rounded-2xl border ${isLast ? 'border-cyan-300 bg-cyan-50/60' : 'border-slate-200 bg-slate-50'} space-y-1">
              <div class="flex items-center justify-between text-xs">
                <span class="font-extrabold ${isLast ? 'text-cyan-950' : 'text-slate-900'}">${idx + 1}. ${this.escape(mv.action)} ${mv.refId ? `(${this.escape(mv.refId)})` : ''}</span>
                <span class="text-[11px] font-mono text-slate-500">${this.formatDateTime(mv.dateTime)}</span>
              </div>
              <div class="text-xs text-slate-700">
                ${fromShop ? `<span>${this.escape(fromShop.shortName)}${fromLoc ? ` (${this.escape(fromLoc.name)})` : ''}</span> <span class="mx-1 font-bold text-cyan-700">→</span> ` : ''}
                ${toShop ? `<strong>${this.escape(toShop.shortName)}${toLoc ? ` — ${this.escape(toLoc.name)}` : ''}</strong>` : ''}
                ${mv.bags ? ` • <span class="font-mono font-bold">${mv.bags} Bags</span>` : ''}
              </div>
              ${mv.reason || mv.vehicleNo || mv.notes ? `<div class="text-[11px] text-slate-500">${this.escape(mv.reason || '')}${mv.vehicleNo ? ` • Truck: ${this.escape(mv.vehicleNo)}` : ''}${mv.notes ? ` • ${this.escape(mv.notes)}` : ''}</div>` : ''}
            </div>
          `;
        }).join('');
      }

      // 2. Sales History (Partial or Full) + Weight Difference
      const partialSales = Array.isArray(item.partialSales) ? item.partialSales : [];
      if (partialSales.length > 0 || item.status === 'Sold') {
        const salesHtml = partialSales.length > 0
          ? partialSales.map((p, idx) => `
              <div class="p-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 space-y-1">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-extrabold text-emerald-900">Sale Part ${idx + 1}: ${p.bags} Bags → ${this.escape(p.buyerName || 'Buyer')}</span>
                  <span class="text-[11px] font-mono text-slate-500">${this.formatDateTime(p.soldDateTime)}</span>
                </div>
                <div class="text-[11px] font-mono text-slate-700">
                  Bill #${this.escape(p.billNumber || '--')} • Sold ${p.soldNetKg} kg (Weighed ${p.weighedKg} kg${p.varianceKg ? `, Diff: ${p.varianceKg > 0 ? '+' : ''}${p.varianceKg} kg` : ', Exact'}) • Rate: ₹${p.ratePerQtl || 0}/Qtl
                </div>
              </div>
            `).join('')
          : `<div class="p-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 text-xs text-emerald-900 font-bold">Sold • Bill #${this.escape(item.billNumber || '--')} • Sold ${item.soldNetKg || item.currentNetKg || 0} kg (Weighed ${weighedKg} kg${item.weightVarianceKg ? `, Diff: ${item.weightVarianceKg > 0 ? '+' : ''}${item.weightVarianceKg} kg` : ''}) • ₹${item.ratePerQtl || 0}/Qtl</div>`;
        html += `<div class="pt-2 border-t border-slate-200 mt-2 space-y-2"><div class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">Sales &amp; Weight Difference History</div>${salesHtml}</div>`;
      }

      container.innerHTML = html;

      this.openModal('modal-movement-history');
    }

    // -------------------------------------------------------------
    // OUTWARD STOCK DISPATCH WORKFLOW (CREATE, EDIT, DELETE)
    // -------------------------------------------------------------
    populateOutwardLotOptions(selectedLotId = '', editingOutwardId = '') {
      const select = document.getElementById('outward-lot-id');
      const editingOutward = editingOutwardId ? (this.state.outwardDispatches || []).find(o => o.id === editingOutwardId) : null;

      const lotsWithStock = this.state.inwardLots.filter(l => {
        let avail = this.getLotAvailableBags(l.lotId);
        if (editingOutward && editingOutward.lotId === l.lotId) {
          avail += (parseFloat(editingOutward.bags) || 0);
        }
        return avail > 0 || l.lotId === selectedLotId;
      });

      if (lotsWithStock.length === 0) return false;

      select.innerHTML = `<option value="" disabled ${!selectedLotId ? 'selected' : ''}>-- Select Available Lot --</option>` +
        lotsWithStock.map(l => {
          const owner = this.getOwnerDisplay(l);
          const shop = this.getShop(l.currentShopId);
          const comm = this.state.masters.commodities.find(c => c.id === l.commodityId) || { name: 'Unknown' };
          let avail = this.getLotAvailableBags(l.lotId);
          if (editingOutward && editingOutward.lotId === l.lotId) {
            avail += (parseFloat(editingOutward.bags) || 0);
          }
          return `<option value="${l.lotId}" ${l.lotId === selectedLotId ? 'selected' : ''}>Lot ${l.lotId} [${shop.shortName}] - ${owner.name} (${comm.name}) - ${avail} Bags</option>`;
        }).join('');
      return true;
    }

    openNewOutwardModal(preselectedLotId = '') {
      document.getElementById('outward-edit-id').value = '';
      document.getElementById('outward-modal-title').textContent = 'Create Outward Stock Dispatch';

      if (!this.populateOutwardLotOptions(preselectedLotId, '')) {
        alert('No stock available in godown to dispatch. Record an Inward arrival first.');
        return;
      }

      document.getElementById('outward-gatepass').value = this.getNextGatePassNumber();
      document.getElementById('outward-datetime').value = this.getLocalDatetimeNow();
      document.getElementById('outward-bags').value = '';
      const outNetEl = document.getElementById('outward-net-kg');
      if (outNetEl) outNetEl.value = '';
      const outVarEl = document.getElementById('outward-net-variance');
      if (outVarEl) outVarEl.textContent = '';
      document.getElementById('outward-type').value = 'Buyer Delivery';
      document.getElementById('outward-receiver').value = '';
      document.getElementById('outward-vehicle').value = '';
      document.getElementById('outward-notes').value = '';

      this.handleOutwardLotSelect();
      this.openModal('modal-outward');
    }

    openEditOutwardModal(outwardId) {
      const o = (this.state.outwardDispatches || []).find(item => item.id === outwardId);
      if (!o) return;

      document.getElementById('outward-edit-id').value = o.id;
      document.getElementById('outward-modal-title').textContent = `Edit Outward Dispatch (${o.gatePassNo})`;

      this.populateOutwardLotOptions(o.lotId, o.id);

      document.getElementById('outward-gatepass').value = o.gatePassNo;
      document.getElementById('outward-datetime').value = (o.dateTime || this.getLocalDatetimeNow()).slice(0, 16);
      document.getElementById('outward-bags').value = o.bags;
      const outNetEl = document.getElementById('outward-net-kg');
      if (outNetEl) outNetEl.value = o.dispatchedNetKg > 0 ? o.dispatchedNetKg : '';
      document.getElementById('outward-type').value = o.type || 'Buyer Delivery';
      document.getElementById('outward-receiver').value = o.receiver || '';
      document.getElementById('outward-vehicle').value = o.vehicleNo || '';
      document.getElementById('outward-notes').value = o.notes || '';

      this.handleOutwardLotSelect();
      this.openModal('modal-outward');
    }

    handleOutwardLotSelect() {
      const lotId = document.getElementById('outward-lot-id').value;
      const editId = document.getElementById('outward-edit-id').value;
      const editingOutward = editId ? (this.state.outwardDispatches || []).find(o => o.id === editId) : null;

      const lot = this.state.inwardLots.find(l => l.lotId === lotId);
      const infoBox = document.getElementById('outward-lot-info-box');

      if (!lot) {
        this.activeOutwardMeta = null;
        if (infoBox) infoBox.classList.add('hidden');
        return;
      }

      const owner = this.getOwnerDisplay(lot);
      const comm = this.state.masters.commodities.find(c => c.id === lot.commodityId) || { name: 'Unknown', unitKg: 50 };
      const unitKg = lot.weighUnitKg || comm.unitKg || 50;
      let avail = this.getLotAvailableBags(lot.lotId);
      if (editingOutward && editingOutward.lotId === lot.lotId) {
        avail += (parseFloat(editingOutward.bags) || 0);
      }
      const curNetKg = this.getLotCurrentNetKg(lot, avail);
      this.activeOutwardMeta = { lotId: lot.lotId, availBags: avail, unitKg, currentNetKg: curNetKg };

      document.getElementById('outward-info-farmer').textContent = `${owner.name} (${this.getShop(lot.currentShopId).shortName})`;
      document.getElementById('outward-info-commodity').textContent = comm.name;
      document.getElementById('outward-info-available').textContent = `${avail} Bags (${curNetKg} kg)`;

      const bagsInput = document.getElementById('outward-bags');
      bagsInput.max = avail;
      bagsInput.placeholder = `Max ${avail} bags`;

      if (!editingOutward) {
        this.handleOutwardBagsChange();
      } else {
        this.updateOutwardVariancePreview();
      }

      if (infoBox) infoBox.classList.remove('hidden');
    }

    handleOutwardBagsChange() {
      const meta = this.activeOutwardMeta;
      const bags = parseFloat(document.getElementById('outward-bags').value) || 0;
      const netEl = document.getElementById('outward-net-kg');
      if (netEl && meta) {
        const expKg = meta.availBags > 0 && meta.currentNetKg > 0
          ? this.round2((bags / meta.availBags) * meta.currentNetKg)
          : this.calcNetKg(bags, meta.unitKg || 50);
        netEl.value = bags > 0 ? expKg : '';
      }
      this.updateOutwardVariancePreview();
    }

    updateOutwardVariancePreview() {
      const meta = this.activeOutwardMeta;
      const varEl = document.getElementById('outward-net-variance');
      if (!varEl || !meta) return;
      const bags = parseFloat(document.getElementById('outward-bags').value) || 0;
      const expKg = meta.availBags > 0 && meta.currentNetKg > 0
        ? this.round2((bags / meta.availBags) * meta.currentNetKg)
        : this.calcNetKg(bags, meta.unitKg || 50);
      const val = document.getElementById('outward-net-kg').value;
      const actKg = val !== '' ? (parseFloat(val) || 0) : expKg;
      const diff = this.round2(actKg - expKg);
      if (!bags) {
        varEl.textContent = '';
      } else if (diff === 0) {
        varEl.textContent = `Stored net: ${expKg} kg (${(expKg / 100).toFixed(2)} Qtl)`;
        varEl.className = 'block text-[10px] font-semibold text-slate-500 mt-0.5';
      } else if (diff < 0) {
        varEl.textContent = `Variance: ${diff} kg (vs ${expKg} kg)`;
        varEl.className = 'block text-[10px] font-bold text-amber-700 mt-0.5';
      } else {
        varEl.textContent = `Variance: +${diff} kg moisture (vs ${expKg} kg)`;
        varEl.className = 'block text-[10px] font-bold text-cyan-700 mt-0.5';
      }
    }

    handleOutwardSubmit(e) {
      e.preventDefault();
      const editId = document.getElementById('outward-edit-id').value;
      const lotId = document.getElementById('outward-lot-id').value;
      const lot = this.state.inwardLots.find(l => l.lotId === lotId);
      if (!lot) return;

      const editingOutward = editId ? (this.state.outwardDispatches || []).find(o => o.id === editId) : null;
      let avail = this.getLotAvailableBags(lotId);
      if (editingOutward && editingOutward.lotId === lotId) {
        avail += (parseFloat(editingOutward.bags) || 0);
      }

      const bags = parseFloat(document.getElementById('outward-bags').value);
      if (isNaN(bags) || bags <= 0) {
        alert('Please enter a valid number of outward bags.');
        return;
      }
      if (bags > avail) {
        alert(`Cannot dispatch ${bags} bags. Only ${avail} bags available in Lot ${lotId}.`);
        return;
      }

      const commObj = this.state.masters.commodities.find(c => c.id === lot.commodityId);
      const unitKg = lot.weighUnitKg || (commObj && commObj.unitKg) || 50;
      const expectedNetKg = this.getLotCurrentNetKg(lot, bags);
      const outNetRaw = document.getElementById('outward-net-kg') ? document.getElementById('outward-net-kg').value : '';
      const outNetParsed = outNetRaw !== '' ? parseFloat(outNetRaw) : NaN;
      const dispatchedNetKg = (!isNaN(outNetParsed) && outNetParsed > 0) ? this.round2(outNetParsed) : expectedNetKg;
      const weightVarianceKg = this.round2(dispatchedNetKg - expectedNetKg);

      const gatePassNo = document.getElementById('outward-gatepass').value.trim();
      const dateTime = document.getElementById('outward-datetime').value;
      const type = document.getElementById('outward-type').value;
      const receiver = document.getElementById('outward-receiver').value.trim();
      const vehicleNo = document.getElementById('outward-vehicle').value.trim();
      const notes = document.getElementById('outward-notes').value.trim();

      let savedRecord = null;
      if (editingOutward) {
        editingOutward.gatePassNo = gatePassNo;
        editingOutward.dateTime = dateTime;
        editingOutward.lotId = lotId;
        editingOutward.shopId = lot.currentShopId;
        editingOutward.sourceType = lot.sourceType || 'farmer';
        editingOutward.purchaseSource = lot.purchaseSource || '';
        editingOutward.farmerId = lot.farmerId || '';
        editingOutward.commodityId = lot.commodityId;
        editingOutward.bags = bags;
        editingOutward.bagSizeKg = unitKg;
        editingOutward.expectedNetKg = expectedNetKg;
        editingOutward.dispatchedNetKg = dispatchedNetKg;
        editingOutward.weightVarianceKg = weightVarianceKg;
        editingOutward.type = type;
        editingOutward.receiver = receiver;
        editingOutward.vehicleNo = vehicleNo;
        editingOutward.notes = notes;
        savedRecord = editingOutward;
      } else {
        savedRecord = {
          id: this.generateId('out'),
          gatePassNo,
          dateTime,
          lotId,
          shopId: lot.currentShopId,
          sourceType: lot.sourceType || 'farmer',
          purchaseSource: lot.purchaseSource || '',
          farmerId: lot.farmerId || '',
          commodityId: lot.commodityId,
          bags,
          bagSizeKg: unitKg,
          expectedNetKg,
          dispatchedNetKg,
          weightVarianceKg,
          type,
          receiver,
          vehicleNo,
          notes
        };
        if (!this.state.outwardDispatches) this.state.outwardDispatches = [];
        this.state.outwardDispatches.unshift(savedRecord);
        this.appendMovement(lot, {
          dateTime,
          action: 'Outward Dispatch',
          fromShopId: lot.currentShopId,
          fromLocationId: lot.locationId,
          toShopId: '',
          toLocationId: '',
          bags,
          reason: `${type} -> ${receiver} (${dispatchedNetKg} kg Net${weightVarianceKg ? `, ${weightVarianceKg > 0 ? '+' : ''}${weightVarianceKg}kg var` : ''})`,
          vehicleNo,
          refId: gatePassNo,
          notes
        });
      }

      this.saveState();
      this.closeModal('modal-outward');
      this.renderAll();
      if (!editingOutward) this.showOutwardSlip(savedRecord);
    }

    deleteOutward(outwardId) {
      const o = (this.state.outwardDispatches || []).find(item => item.id === outwardId);
      if (!o) return;
      if (!confirm(`Delete outward dispatch "${o.gatePassNo}" (${o.bags} bags)?`)) return;
      this.state.outwardDispatches = this.state.outwardDispatches.filter(item => item.id !== outwardId);
      this.saveState();
      this.renderAll();
    }

    showOutwardSlip(outward) {
      const owner = this.getOwnerDisplay(outward);
      const shop = this.getShop(outward.shopId);
      const comm = this.state.masters.commodities.find(c => c.id === outward.commodityId) || { name: 'Unknown' };

      const html = `
        <div class="text-center pb-3 border-b border-dashed border-slate-300">
          <h2 class="text-base font-extrabold text-amber-800">${this.escape(shop.name.toUpperCase())}</h2>
          <p class="text-[11px] text-slate-500">${this.escape(shop.city)} — Outward Gate Store & Godown</p>
          <div class="inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-100 text-amber-900 border border-amber-300">
            Official Outward Gate Pass / Delivery Challan
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2 text-[11px]">
          <div><strong class="text-slate-500">Gate Pass #:</strong> <span class="font-mono font-bold text-amber-800">${outward.gatePassNo}</span></div>
          <div class="text-right"><strong class="text-slate-500">Date:</strong> ${this.formatDateTime(outward.dateTime)}</div>
          <div><strong class="text-slate-500">Source Lot ID:</strong> <span class="lot-badge">${outward.lotId}</span></div>
          <div class="text-right"><strong class="text-slate-500">Dispatch Purpose:</strong> <span class="font-bold">${outward.type}</span></div>
          <div><strong class="text-slate-500">Owner / Source:</strong> <span class="font-bold">${this.escape(owner.name)}</span></div>
          <div class="text-right"><strong class="text-slate-500">Commodity:</strong> ${this.escape(comm.name)} (${comm.localName || comm.code})</div>
          <div><strong class="text-slate-500">Dispatched To:</strong> <span class="font-bold text-slate-900">${this.escape(outward.receiver)}</span></div>
          <div class="text-right"><strong class="text-slate-500">Vehicle / Truck #:</strong> <span class="font-mono font-bold uppercase">${this.escape(outward.vehicleNo)}</span></div>
        </div>

        <div class="my-3 p-3 bg-amber-50 border border-amber-200 rounded-xl text-center">
          <div class="text-[11px] font-bold text-amber-900 uppercase">Total Produce Dispatched</div>
          <div class="text-2xl font-extrabold text-amber-950 font-mono my-0.5">${outward.bags} Bags${outward.dispatchedNetKg ? ` • ${outward.dispatchedNetKg} kg Net` : ''}</div>
          ${outward.weightVarianceKg ? `<div class="text-[11px] font-bold ${outward.weightVarianceKg < 0 ? 'text-amber-800' : 'text-cyan-800'}">Weight Variance: ${outward.weightVarianceKg > 0 ? '+' : ''}${outward.weightVarianceKg} kg (Expected ${outward.expectedNetKg} kg)</div>` : ''}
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
      const owner = this.getOwnerDisplay(sale);
      const shop = this.getShop(sale.shopId);
      const buyer = this.state.masters.buyers.find(b => b.id === sale.buyerId) || { name: 'Not Assigned' };
      const comm = this.state.masters.commodities.find(c => c.id === sale.commodityId) || { name: 'Unknown', unitKg: 50 };
      const unitKg = sale.bagSizeKg || comm.unitKg || 50;
      const weighedKg = sale.weighedNetKg > 0 ? sale.weighedNetKg : this.calcNetKg(sale.soldBags, unitKg);
      const wholeKg = sale.soldNetKg > 0 ? sale.soldNetKg : weighedKg;
      const varianceKg = this.round2(wholeKg - weighedKg);
      const looseKg = sale.residualLooseKg || 0;
      const totalKg = Math.round((wholeKg + looseKg) * 100) / 100;

      const html = `
        <div class="text-center pb-3 border-b border-dashed border-slate-300">
          <h2 class="text-base font-extrabold text-brand-800">${this.escape(shop.name.toUpperCase())}</h2>
          <p class="text-[11px] text-slate-500">${this.escape(shop.city)} — Commission Agent & Commodity Merchant</p>
          <div class="inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-200 text-slate-800">
            Sauda Chitthi / APMC Sale & Bill Verification
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2 text-[11px]">
          <div><strong class="text-slate-500">Shop Bill No.:</strong> <span class="font-mono font-bold text-blue-700">${sale.billNumber ? this.escape(sale.billNumber) : 'BLANK (Not Entered)'}</span></div>
          <div class="text-right"><strong class="text-slate-500">Sale Date:</strong> ${this.formatDateTime(sale.dateTime)}</div>
          <div><strong class="text-slate-500">Sold To (Buyer):</strong> <span class="font-bold text-emerald-800">${this.escape(buyer.name)}</span></div>
          <div class="text-right"><strong class="text-slate-500">Lot ID:</strong> <span class="${isShopSale ? 'shop-lot-badge' : 'lot-badge'}">${this.escape(sale.lotId)}</span></div>
          <div><strong class="text-slate-500">Seller / Owner:</strong> <span class="font-bold">${this.escape(owner.name)}</span> ${owner.sub ? `(${this.escape(owner.sub)})` : ''}</div>
          <div class="text-right"><strong class="text-slate-500">Commodity:</strong> ${this.escape(comm.name)} (${comm.localName || comm.code})</div>
        </div>

        <table class="w-full text-left border-collapse text-[11px] my-2">
          <thead>
            <tr class="bg-slate-100 border-b border-slate-200 font-bold text-slate-700">
              <th class="p-1.5">Description</th>
              <th class="p-1.5 text-right">Bags (${this.formatBagNetDesc(unitKg)})</th>
              <th class="p-1.5 text-right">Weight</th>
              <th class="p-1.5 text-right">Rate/Qtl</th>
              <th class="p-1.5 text-right">Buyer Payable</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr>
              <td class="p-1.5 font-bold">
                Sold Whole Bags
                ${varianceKg ? `<div class="text-[10px] font-semibold ${varianceKg < 0 ? 'text-amber-700' : 'text-cyan-700'}">Weighed: ${weighedKg} kg → Variance: ${varianceKg > 0 ? '+' : ''}${varianceKg} kg</div>` : ''}
                ${sale.weighedRatePerQtl > 0 ? `<div class="text-[10px] text-slate-500">Rate @ Weigh: ₹ ${sale.weighedRatePerQtl}/Qtl</div>` : ''}
              </td>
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
      const shopEl = document.getElementById('filter-shop');
      this.filters.shopId = shopEl ? shopEl.value : '';
      this.filters.farmerId = document.getElementById('filter-farmer').value;
      this.filters.commodityId = document.getElementById('filter-commodity').value;
      const buyerEl = document.getElementById('filter-buyer');
      this.filters.buyerId = buyerEl ? buyerEl.value : '';
      this.filters.locationId = document.getElementById('filter-location').value;
      this.filters.status = document.getElementById('filter-status').value;

      const hasActive = Boolean(
        this.filters.text || this.filters.shopId || this.filters.farmerId || this.filters.commodityId ||
        this.filters.buyerId || this.filters.locationId || this.filters.status
      );
      const indicator = document.getElementById('active-filter-indicator');
      if (indicator) {
        indicator.classList.toggle('hidden', !hasActive);
      }

      this.renderAll();
    }

    selectShopFilter(shopId) {
      const shopEl = document.getElementById('filter-shop');
      if (shopEl) shopEl.value = shopId || '';
      this.handleFilterChange();
    }

    resetFilters() {
      document.getElementById('filter-search-text').value = '';
      const shopEl = document.getElementById('filter-shop');
      if (shopEl) shopEl.value = '';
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

      if (type === 'looseBatch') {
        if (f.commodityId && commodityId !== f.commodityId) return false;
        if (f.text) {
          const comm = this.state.masters.commodities.find(it => it.id === commodityId);
          const commName = comm ? `${comm.name} ${comm.localName || ''} ${comm.code}`.toLowerCase() : '';
          const batchStr = `${item.batchNumber || ''} ${item.notes || ''} loose pool shop owner`.toLowerCase();
          if (!commName.includes(f.text) && !batchStr.includes(f.text)) return false;
        }
        return true;
      }

      if (type === 'loosePurchase') {
        if (f.shopId && item.shopId !== f.shopId) return false;
        if (f.commodityId && commodityId !== f.commodityId) return false;
        if (f.locationId && item.locationId && item.locationId !== f.locationId) return false;
        if (f.buyerId) return false;
        if (f.farmerId && f.farmerId !== '__MARKET__') return false;
        if (f.text) {
          const comm = this.state.masters.commodities.find(it => it.id === commodityId);
          const commName = comm ? `${comm.name} ${comm.localName || ''} ${comm.code}`.toLowerCase() : '';
          const s = this.getShop(item.shopId);
          const shopText = `${s.name} ${s.city}`.toLowerCase();
          const sellerStr = `${item.sellerName || ''} loose purchase hamal shop owner`.toLowerCase();
          if (!commName.includes(f.text) && !shopText.includes(f.text) && !sellerStr.includes(f.text)) return false;
        }
        return true;
      }

      if (f.shopId) {
        if (type === 'lot') {
          if (item.currentShopId !== f.shopId) return false;
        } else if (type === 'transfer') {
          if (item.fromShopId !== f.shopId && item.toShopId !== f.shopId) return false;
        } else {
          if (item.shopId !== f.shopId) return false;
        }
      }

      if (f.farmerId) {
        if (f.farmerId === '__MARKET__') {
          if (item.sourceType !== 'market') return false;
        } else if (farmerId !== f.farmerId) {
          return false;
        }
      }
      if (f.commodityId && commodityId !== f.commodityId) return false;
      if (f.buyerId && buyerId !== f.buyerId) return false;

      if (type === 'lot') {
        if (f.locationId && item.locationId !== f.locationId) return false;
        if (f.status && item.status !== f.status) return false;
      } else if (type === 'shopLot') {
        if (f.locationId && item.locationId !== f.locationId) return false;
        if (f.status && item.status !== f.status) return false;
      }

      if (f.text) {
        const owner = this.getOwnerDisplay(item);
        const comm = this.state.masters.commodities.find(it => it.id === commodityId);
        const buyer = this.state.masters.buyers.find(it => it.id === buyerId);
        const commName = comm ? `${comm.name} ${comm.localName || ''} ${comm.code}`.toLowerCase() : '';
        const buyerName = buyer ? buyer.name.toLowerCase() : '';
        const lotId = (item.lotId || item.shopLotId || item.destLotId || item.sourceLotId || '').toLowerCase();
        const billNo = (item.billNumber || '').toLowerCase();

        const shopIds = type === 'transfer'
          ? [item.fromShopId, item.toShopId]
          : [type === 'lot' ? item.currentShopId : item.shopId, item.originShopId];
        const shopText = shopIds.filter(Boolean).map(sid => {
          const s = this.getShop(sid);
          return `${s.name} ${s.city} ${s.city && /kalaburagi/i.test(s.city) ? 'gulbarga' : ''}`;
        }).join(' ').toLowerCase();

        let extraMatch = shopText.includes(f.text);
        if (type === 'lot' || type === 'shopLot') {
          const loc = this.state.masters.locations.find(it => it.id === item.locationId);
          const locName = loc ? loc.name.toLowerCase() : '';
          extraMatch = extraMatch || locName.includes(f.text);
        } else if (type === 'outward') {
          const gatePass = (item.gatePassNo || '').toLowerCase();
          const vehicle = (item.vehicleNo || '').toLowerCase();
          const receiver = (item.receiver || '').toLowerCase();
          extraMatch = extraMatch || gatePass.includes(f.text) || vehicle.includes(f.text) || receiver.includes(f.text);
        } else if (type === 'transfer') {
          const trnNo = (item.transferNo || '').toLowerCase();
          const reason = (item.reason || '').toLowerCase();
          const vehicle = (item.vehicleNo || '').toLowerCase();
          const srcLot = (item.sourceLotId || '').toLowerCase();
          extraMatch = extraMatch || trnNo.includes(f.text) || reason.includes(f.text) || vehicle.includes(f.text) || srcLot.includes(f.text);
        }

        const ownerStr = `${owner.name} ${owner.sub} ${item.sourceType === 'market' ? 'market purchase own stock' : ''}`.toLowerCase();
        const matches = ownerStr.includes(f.text) || commName.includes(f.text) || buyerName.includes(f.text) ||
                        lotId.includes(f.text) || billNo.includes(f.text) || extraMatch;
        if (!matches) return false;
      }

      return true;
    }

    // -------------------------------------------------------------
    // RENDER FUNCTIONS
    // -------------------------------------------------------------
    renderAll() {
      this.renderShopSwitcher();
      this.renderKPIs();
      this.renderInwardTable();
      this.renderShopStockView();
      this.renderHealthView();
      this.renderTransfersView();
      this.renderOutwardTable();
      this.renderSalesTable();
      this.renderMasterFarmers();
      this.renderMasterCommodities();
      this.renderMasterLocations();
      this.renderMasterBuyers();
      this.renderMasterShops();
      this.initLucide();
    }

    renderShopSwitcher() {
      const container = document.getElementById('shop-switcher-bar');
      if (!container) return;

      const calcBagsForShop = (shopId = '') => {
        let rawBags = 0;
        let weighedBags = 0;
        this.state.inwardLots.forEach(l => {
          if (shopId && l.currentShopId !== shopId) return;
          const avail = this.getLotAvailableBags(l.lotId);
          if (l.status === 'Stored (Unweighed)') rawBags += avail;
          else if (l.status === 'Weighed (Not Sold)') weighedBags += avail;
        });
        (this.state.shopStockLots || []).forEach(sl => {
          if (shopId && sl.shopId !== shopId) return;
          if (sl.status === 'Weighed (Not Sold)') weighedBags += (sl.bags || 0);
        });
        return { total: rawBags + weighedBags, rawBags, weighedBags };
      };

      const allStats = calcBagsForShop('');
      const shops = this.state.masters.shops || [];

      const renderPill = (id, title, subtitle, stats, colorDot, accentCls) => {
        const isActive = (this.filters.shopId || '') === id;
        return `
          <button type="button" onclick="app.selectShopFilter('${id}')" id="shop-pill-${id || 'all'}"
            class="shop-pill text-left p-3.5 rounded-2xl border border-l-4 ${accentCls} bg-white ${isActive ? 'active border-brand-600 ring-2 ring-brand-500/20' : 'border-slate-200 hover:border-slate-300'} flex items-center justify-between gap-2 min-w-0">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="w-2.5 h-2.5 rounded-full ${colorDot} flex-shrink-0"></span>
                <span class="text-xs sm:text-sm font-extrabold text-slate-900 truncate">${this.escape(title)}</span>
              </div>
              <div class="text-[11px] text-slate-500 truncate mt-0.5">${this.escape(subtitle)}</div>
            </div>
            <div class="text-right flex-shrink-0">
              <div class="text-base font-extrabold font-mono ${isActive ? 'text-brand-800' : 'text-slate-900'}">${stats.total} <span class="text-[10px] font-sans font-semibold text-slate-500">Bags</span></div>
              <div class="text-[10px] text-slate-500 font-mono">${stats.rawBags} raw • ${stats.weighedBags} wgh</div>
            </div>
          </button>
        `;
      };

      let html = renderPill('', 'All Shops & Godown', 'Combined live view (Both Shops)', allStats, 'bg-slate-700', 'border-l-slate-600');
      shops.forEach(s => {
        const isKal = s.id === 'shop_pc' || /kalaburagi|gulbarga/i.test(s.city);
        const isGd = s.type === 'Godown' || s.type === 'Warehouse';
        const dot = isKal ? 'bg-indigo-600' : (isGd ? 'bg-amber-500' : 'bg-emerald-600');
        const accent = isKal ? 'border-l-indigo-500' : (isGd ? 'border-l-amber-500' : 'border-l-emerald-600');
        html += renderPill(s.id, s.name, s.city, calcBagsForShop(s.id), dot, accent);
      });

      container.innerHTML = html;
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
      let totalBatchedInPoolKg = 0;
      let totalBatchedInPoolBags = 0;
      let activeBatchesCount = 0;
      Object.values(pool).forEach(entry => {
        if (this.filters.commodityId && entry.commodityId !== this.filters.commodityId) return;
        totalLooseAvailableKg += entry.availableKg;
        totalBatchedInPoolKg += entry.inPoolBatchKg;
        totalBatchedInPoolBags += entry.inPoolBatchBags;
        activeBatchesCount += entry.inPoolBatchCount;
      });
      totalLooseAvailableKg = this.round2(totalLooseAvailableKg);
      totalBatchedInPoolKg = this.round2(totalBatchedInPoolKg);
      const totalLooseInPoolKg = this.round2(totalLooseAvailableKg + totalBatchedInPoolKg);

      document.getElementById('kpi-unweighed-bags').textContent = unweighedRawBags;
      document.getElementById('kpi-inward-total-sub').textContent = `${totalInwardBags} inward • ${totalOutwardBags} outward`;

      document.getElementById('kpi-weighed-unsold-bags').textContent = farmerWeighedUnsoldBags + shopConvertedUnsoldBags;
      document.getElementById('kpi-weighed-unsold-sub').textContent = `${farmerWeighedUnsoldBags} farmer + ${shopConvertedUnsoldBags} shop floor`;

      document.getElementById('kpi-sold-bags').textContent = totalSoldBags;
      document.getElementById('kpi-sold-bills-sub').textContent = `${filteredSales.length} commercial sale(s)`;

      document.getElementById('kpi-loose-kg').textContent = totalLooseInPoolKg;
      document.getElementById('kpi-loose-conv-sub').textContent = `${totalLooseAvailableKg} kg unconverted • ${totalBatchedInPoolKg} kg (${totalBatchedInPoolBags}b / ${activeBatchesCount} batch) in pool`;

      document.getElementById('badge-inward-count').textContent = this.state.inwardLots.length;
      document.getElementById('badge-shopstock-count').textContent =
        this.state.inwardLots.filter(l => l.status === 'Weighed (Not Sold)').length +
        (this.state.shopStockLots || []).filter(sl => sl.status === 'Weighed (Not Sold)').length +
        (this.state.looseBatches || []).filter(b => (b.bags || 0) > 0).length;
      const trnBadge = document.getElementById('badge-transfers-count');
      if (trnBadge) trnBadge.textContent = (this.state.stockTransfers || []).length;
      document.getElementById('badge-outward-count').textContent = (this.state.outwardDispatches || []).length;
      document.getElementById('badge-sales-count').textContent = this.state.sales.length;

      document.getElementById('badge-master-farmers').textContent = this.state.masters.farmers.length;
      document.getElementById('badge-master-commodities').textContent = this.state.masters.commodities.length;
      document.getElementById('badge-master-locations').textContent = this.state.masters.locations.length;
      document.getElementById('badge-master-buyers').textContent = this.state.masters.buyers.length;
      const shopsBadge = document.getElementById('badge-master-shops');
      if (shopsBadge) shopsBadge.textContent = (this.state.masters.shops || []).length;
    }

    renderInwardTable() {
      const tbody = document.getElementById('inward-table-body');
      const filtered = this.state.inwardLots.filter(l => this.matchesFilter(l, 'lot'));

      if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="11" class="text-center py-10 text-slate-400">No matching lots found across MC Patil Traders (Sedam), Patil and Company (Kalaburagi), or Godown.</td></tr>`;
        return;
      }

      tbody.innerHTML = filtered.map(lot => {
        const owner = this.getOwnerDisplay(lot);
        const comm = this.state.masters.commodities.find(c => c.id === lot.commodityId) || { name: 'Unknown', localName: '', unitKg: 50 };
        const loc = this.state.masters.locations.find(l => l.id === lot.locationId) || { name: 'Shop Floor' };
        const buyer = lot.buyerId ? (this.state.masters.buyers.find(b => b.id === lot.buyerId) || { name: 'Unknown Buyer' }) : null;

        const outwardBags = this.getLotOutwardBags(lot.lotId);
        const inStockBags = this.getLotAvailableBags(lot.lotId);
        const unitKg = lot.weighUnitKg || comm.unitKg || 50;
        const moveCount = (lot.movementHistory || []).length;

        // Current Shop & Location + Trail button
        const shopLocHtml = `
          <div class="flex flex-col items-start gap-0.5">
            ${this.getShopBadgeHtml(lot.currentShopId, lot.originShopId)}
            <span class="text-[11px] font-semibold text-slate-700">${this.escape(loc.name)}</span>
            <button type="button" onclick="app.openMovementHistoryModal('lot', '${lot.lotId}')" class="text-[10px] font-bold text-cyan-700 hover:underline inline-flex items-center gap-0.5">
              <i data-lucide="route" class="w-3 h-3"></i> ${moveCount} step(s)
            </button>
          </div>
        `;

        // Owner (Farmer deposit OR Market Purchase)
        const ownerHtml = owner.isMarket
          ? `<div>
              <span class="inline-flex items-center px-1.5 py-0.5 rounded bg-cyan-100 text-cyan-900 border border-cyan-200 text-[10px] font-extrabold uppercase">Market Buy</span>
              <span class="block font-bold text-slate-900 text-xs mt-0.5">${this.escape(lot.purchaseSource || 'Own Stock')}</span>
              ${owner.sub ? `<span class="block text-[10px] text-slate-500 font-mono">${this.escape(owner.sub)}</span>` : ''}
            </div>`
          : `<div class="font-bold text-slate-900">
              ${this.escape(owner.name)}
              ${owner.sub ? `<span class="block text-[10px] text-slate-400 font-normal">${this.escape(owner.sub)}</span>` : ''}
            </div>`;

        // Weighed (Not Sold)
        let weighedNotSoldHtml = `<span class="text-slate-300 text-xs">--</span>`;
        if (lot.status === 'Weighed (Not Sold)') {
          const curNetKg = this.getLotCurrentNetKg(lot);
          const initNetKg = this.getLotWeighedNetKg(lot);
          const weighRate = lot.weighedRatePerQtl || lot.purchaseRatePerQtl || 0;
          const moveVar = this.round2(curNetKg - initNetKg);
          const partialCount = Array.isArray(lot.partialSales) ? lot.partialSales.length : 0;
          const partialBagsSold = partialCount > 0 ? lot.partialSales.reduce((s, p) => s + (parseFloat(p.bags) || 0), 0) : 0;
          weighedNotSoldHtml = `
            <div class="inline-flex flex-col items-center">
              <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-900 border border-indigo-200">
                ${lot.weighedBags} Bags Left (${curNetKg} kg Net)
              </span>
              ${partialCount > 0 ? `<span class="text-[10px] text-amber-700 font-bold mt-0.5">${partialBagsSold} Bags Sold in ${partialCount} part(s)</span>` : ''}
              <span class="text-[10px] text-indigo-600 font-semibold mt-0.5">In Shop • ${this.formatBagNetDesc(unitKg)}${weighRate > 0 ? ` • ₹${weighRate}/Qtl` : ''}</span>
              ${moveVar ? this.formatVarianceBadgeHtml(moveVar) : ''}
            </div>
          `;
        }

        // Sold Status & Buyer (supports multi-part sales in the same row + overall gain/loss)
        let soldBuyerHtml = '';
        const partialList = Array.isArray(lot.partialSales) ? lot.partialSales : [];
        if (lot.status === 'Sold') {
          const weighedNetKg = lot.originalWeighedNetKg > 0 ? this.round2(lot.originalWeighedNetKg) : this.getLotWeighedNetKg(lot);
          const soldNetKg = lot.soldNetKg > 0 ? this.round2(lot.soldNetKg) : weighedNetKg;
          const varianceKg = this.round2(soldNetKg - weighedNetKg);
          const weighRate = lot.weighedRatePerQtl || lot.purchaseRatePerQtl || 0;
          const partsHtml = partialList.length > 1
            ? `<div class="mt-1 space-y-0.5 border-t border-emerald-100 pt-1">${partialList.map((p, idx) => `<div class="text-[10px] text-slate-600 font-mono">Part ${idx + 1}: ${p.bags}b → ${this.escape(p.buyerName || 'Buyer')} (Bill #${this.escape(p.billNumber || '')}, ${p.soldNetKg} kg)</div>`).join('')}</div>`
            : '';
          soldBuyerHtml = `
            <div class="flex flex-col gap-0.5">
              <span class="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800">
                <i data-lucide="check-circle-2" class="w-3.5 h-3.5 text-emerald-600"></i>
                ${partialList.length > 1 ? `Sold in ${partialList.length} Parts` : `Sold to: ${buyer ? this.escape(buyer.name) : 'Buyer'}`}
              </span>
              <span class="text-[10px] text-slate-600 font-mono">${lot.originalWeighedBags || lot.weighedBags} Bags (${soldNetKg} kg Sold vs ${weighedNetKg} kg wgh)${lot.residualLooseKg > 0 ? ` • +${lot.residualLooseKg}kg loose→Shop` : ''}</span>
              <div class="flex flex-wrap items-center gap-1">
                ${varianceKg ? this.formatVarianceBadgeHtml(varianceKg) : `<span class="text-[10px] text-emerald-700 font-semibold">Exact Weight (0 kg var)</span>`}
                ${weighRate > 0 ? `<span class="text-[10px] text-slate-500">Weigh ₹${weighRate} → Sell ₹${lot.ratePerQtl || 0}</span>` : ''}
              </div>
              ${partsHtml}
            </div>
          `;
        } else if (partialList.length > 0) {
          soldBuyerHtml = `
            <div class="flex flex-col gap-0.5">
              <span class="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800">
                <i data-lucide="clock" class="w-3.5 h-3.5 text-amber-600"></i>
                Partial Sale (${partialList.length})
              </span>
              ${partialList.map((p, idx) => `<div class="text-[10px] text-slate-600 font-mono">Part ${idx + 1}: ${p.bags}b → ${this.escape(p.buyerName || 'Buyer')} (#${this.escape(p.billNumber || '')}, ${p.soldNetKg} kg)</div>`).join('')}
            </div>
          `;
        } else if (lot.status === 'Weighed (Not Sold)') {
          soldBuyerHtml = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">Weighed — Not Sold</span>`;
        } else {
          soldBuyerHtml = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">Stored (Unweighed)</span>`;
        }

        // Shop Bill No.
        const billNumbers = partialList.length > 0
          ? partialList.map(p => p.billNumber).filter(Boolean).join(', ')
          : (lot.billNumber || '');
        const billHtml = (lot.status === 'Sold' || partialList.length > 0) && billNumbers
          ? this.renderBillCell(billNumbers, 'farmer', lot.lotId, 'inw')
          : `<span class="text-slate-300 text-xs">--</span>`;

        // Actions
        let actionHtml = '';
        if (lot.status === 'Stored (Unweighed)') {
          actionHtml += `
            <button onclick="app.openWeighModal('${lot.lotId}')" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition">
              <i data-lucide="scale" class="w-3 h-3"></i> Weigh
            </button>
          `;
          if (this.isPickMode && inStockBags > 0) {
            actionHtml += `
              <button onclick="app.redirectToBillingPortal('farmer', '${lot.lotId}')" title="Select for APMC Bill" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition">
                <i data-lucide="check-circle" class="w-3 h-3"></i> Select for Bill
              </button>
            `;
          }
        } else if (lot.status === 'Weighed (Not Sold)') {
          const sellBtnLabel = this.isPickMode ? 'Select for Bill' : 'Sell';
          actionHtml += `
            <button onclick="app.redirectToBillingPortal('farmer', '${lot.lotId}')" title="Sell &amp; Open APMC Billing Portal" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition">
              <i data-lucide="indian-rupee" class="w-3 h-3"></i> ${sellBtnLabel}
            </button>
          `;
        } else {
          actionHtml += `
            <button onclick="app.showInvoiceSlipByLot('${lot.lotId}')" title="Print / View Sale Slip" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 font-bold text-xs transition">
              <i data-lucide="receipt" class="w-3 h-3"></i>
            </button>
          `;
        }

        if (inStockBags > 0) {
          actionHtml += `
            <button onclick="app.openTransferModal('lot', '${lot.lotId}')" title="Transfer Between Shops / Godown" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs transition">
              <i data-lucide="arrow-left-right" class="w-3 h-3"></i>
            </button>
            <button onclick="app.openNewOutwardModal('${lot.lotId}')" title="Dispatch Outward" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs transition">
              <i data-lucide="truck" class="w-3 h-3"></i>
            </button>
          `;
        }

        actionHtml += `
          <button onclick="app.openEditLotModal('${lot.lotId}')" title="Edit All Columns" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition">
            <i data-lucide="edit-3" class="w-3 h-3"></i> Edit
          </button>
          <button onclick="app.deleteLot('${lot.lotId}')" title="Delete Entry" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs transition">
            <i data-lucide="trash-2" class="w-3 h-3"></i>
          </button>
        `;

        return `
          <tr class="hover:bg-slate-50/80 transition">
            <td class="py-3 px-3">
              <span class="lot-badge">${lot.lotId}</span>
              ${lot.parentLotId ? `<span class="block text-[10px] text-cyan-700 font-mono mt-0.5">from ${this.escape(lot.parentLotId)}</span>` : ''}
            </td>
            <td class="py-3 px-3 text-slate-600 text-xs whitespace-nowrap">${this.formatDate(lot.arrivalDateTime)}</td>
            <td class="py-3 px-3">${shopLocHtml}</td>
            <td class="py-3 px-3">${ownerHtml}</td>
            <td class="py-3 px-3 font-semibold text-slate-800">${this.escape(comm.name)} <span class="text-slate-400 text-xs">(${comm.localName || ''})</span></td>
            <td class="py-3 px-3 text-center font-bold font-mono text-slate-800">${lot.unweighedBags}</td>
            <td class="py-3 px-3 text-center bg-indigo-50/20">${weighedNotSoldHtml}</td>
            <td class="py-3 px-3 bg-emerald-50/20">${soldBuyerHtml}</td>
            <td class="py-3 px-3">${billHtml}</td>
            <td class="py-3 px-3 text-center text-xs font-mono">
              <span class="font-bold text-slate-800">${inStockBags} Bal</span>
              <span class="block text-[10px] text-slate-500">Out: ${outwardBags}</span>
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
        farmerWeighedBody.innerHTML = `<tr><td colspan="8" class="text-center py-8 text-slate-400 text-xs">No weighed stock waiting for sale right now. Weigh an inward lot and choose "Save as Weighed (Not Sold)" to keep it in Shop Stock.</td></tr>`;
      } else {
        farmerWeighedBody.innerHTML = weighedLots.map(lot => {
          const owner = this.getOwnerDisplay(lot);
          const comm = this.state.masters.commodities.find(c => c.id === lot.commodityId) || { name: 'Unknown' };
          const loc = this.state.masters.locations.find(l => l.id === lot.locationId) || { name: 'Shop Floor' };
          const unitKg = lot.weighUnitKg || 50;
          const netKg = this.getLotCurrentNetKg(lot);
          const initNetKg = this.getLotWeighedNetKg(lot);
          const weighRate = lot.weighedRatePerQtl || lot.purchaseRatePerQtl || 0;
          const moveVar = this.round2(netKg - initNetKg);
          const partialList = Array.isArray(lot.partialSales) ? lot.partialSales : [];
          const partialBagsSold = partialList.reduce((s, p) => s + (parseFloat(p && p.bags) || 0), 0);
          const partialBills = partialList.map(p => p && p.billNumber).filter(Boolean).join(', ');
          return `
            <tr class="hover:bg-indigo-50/30 transition">
              <td class="py-3 px-4"><button type="button" onclick="app.openMovementHistoryModal('lot', '${lot.lotId}')" title="View Full Lot History" class="lot-badge cursor-pointer hover:ring-2 hover:ring-brand-500 transition">${lot.lotId}</button></td>
              <td class="py-3 px-4 text-xs text-slate-600">${this.formatDateTime(lot.weighedDateTime)}</td>
              <td class="py-3 px-4 font-bold text-slate-900">
                ${this.escape(owner.name)}
                ${owner.sub ? `<span class="block text-[10px] font-normal text-slate-400">${this.escape(owner.sub)}</span>` : ''}
              </td>
              <td class="py-3 px-4 font-semibold">${this.escape(comm.name)}</td>
              <td class="py-3 px-4 text-center">
                <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-900 border border-indigo-200">
                  ${lot.weighedBags} Bags (${netKg} kg Net)
                </span>
                ${partialList.length > 0 ? `<span class="block text-[10px] text-amber-700 font-bold mt-0.5">${partialBagsSold} Bags Sold in ${partialList.length} part(s)${partialBills ? ` · Bill #${this.escape(partialBills)}` : ''}</span>` : ''}
                ${(unitKg === 49 || unitKg === 48.5 || weighRate > 0) ? `<span class="block text-[10px] text-indigo-700 font-semibold mt-0.5">${this.formatBagNetDesc(unitKg)}${weighRate > 0 ? ` • ₹${weighRate}/Qtl` : ''}</span>` : ''}
                ${moveVar ? this.formatVarianceBadgeHtml(moveVar) : ''}
              </td>
              <td class="py-3 px-4">
                ${this.getShopBadgeHtml(lot.currentShopId, lot.originShopId)}
                <span class="block text-[11px] text-slate-600 mt-0.5">${this.escape(loc.name)}</span>
              </td>
              <td class="py-3 px-4">
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${partialList.length > 0 ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-amber-100 text-amber-800 border-amber-200'} border">${partialList.length > 0 ? `Partial Sale (${partialList.length})` : 'Weighed — Not Sold'}</span>
                ${partialBills ? `<span class="block text-[10px] text-slate-600 font-mono mt-0.5">Bill #${this.escape(partialBills)}</span>` : ''}
              </td>
              <td class="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                <button onclick="app.openTransferModal('lot', '${lot.lotId}')" title="Transfer Between Shops / Godown" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs transition">
                  <i data-lucide="arrow-left-right" class="w-3.5 h-3.5"></i> Move
                </button>
                <button onclick="app.redirectToBillingPortal('farmer', '${lot.lotId}')" title="Sell &amp; Open APMC Billing Portal" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition">
                  <i data-lucide="indian-rupee" class="w-3.5 h-3.5"></i> ${this.isPickMode ? 'Select for Bill' : 'Sell'}
                </button>
                <button onclick="app.openEditLotModal('${lot.lotId}')" title="Edit All Columns" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition">
                  <i data-lucide="edit-3" class="w-3.5 h-3.5"></i> Edit
                </button>
                <button onclick="app.deleteLot('${lot.lotId}')" title="Delete Entry" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs transition">
                  <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                </button>
              </td>
            </tr>
          `;
        }).join('');
      }

      // Section B: Shop Owner Loose Stock Pool & Custom / Standard Bag Conversion
      const pool = this.getLoosePoolByCommodity();
      const convCardsContainer = document.getElementById('shop-loose-conversion-cards');
      const entries = Object.values(pool).filter(e => !this.filters.commodityId || e.commodityId === this.filters.commodityId);

      if (entries.length === 0) {
        convCardsContainer.innerHTML = `<div class="col-span-full text-center py-6 text-slate-400 text-xs border border-dashed border-slate-200 rounded-xl">No loose stock collected yet.</div>`;
      } else {
        const standardWeights = [49, 48.5, 50, 25, 30, 100];
        convCardsContainer.innerHTML = entries.map(entry => {
          const cid = entry.commodityId;
          const comm = this.state.masters.commodities.find(c => c.id === cid) || { name: 'Unknown', localName: '', code: 'GEN' };
          const unitKg = entry.targetUnitKg || 49;
          const isCustomMode = Boolean(this.looseConvCustomMode && this.looseConvCustomMode[cid]) || !standardWeights.includes(unitKg);
          const suggestedBatch = this.getNextShopLotId(cid);
          const maxBagsForUnit = entry.availableKg > 0 && unitKg > 0 ? Math.floor((entry.availableKg + 1e-9) / unitKg) : 0;
          const defaultBags = Math.max(1, maxBagsForUnit);
          const shopBreakdown = Object.entries(entry.shopKg || {})
            .filter(([, kg]) => kg > 0)
            .map(([sid, kg]) => `${this.getShop(sid).shortName}: ${this.round2(kg)} kg`)
            .join(' • ');

          return `
            <div class="p-4 rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/80 to-white space-y-3">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <span class="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">Shop Owner Loose Pool</span>
                  <h3 class="text-base font-extrabold text-slate-900 mt-1">${this.escape(comm.name)} <span class="text-xs font-semibold text-slate-500">(${this.escape(comm.localName || comm.code)})</span></h3>
                  ${shopBreakdown ? `<div class="text-[10px] text-slate-500 font-semibold mt-0.5">Collected at: ${this.escape(shopBreakdown)}</div>` : ''}
                </div>
                <div class="text-right flex-shrink-0">
                  <div class="text-xs text-slate-500">Unconverted Loose</div>
                  <div class="text-xl font-extrabold font-mono text-rose-700">${entry.availableKg} kg</div>
                </div>
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs bg-white p-2.5 rounded-xl border border-amber-100">
                <div>
                  <span class="block text-[10px] text-slate-400 font-bold uppercase">Collected</span>
                  <span class="font-mono font-bold text-slate-800">${entry.totalCollectedKg} kg</span>
                </div>
                <div>
                  <span class="block text-[10px] text-purple-500 font-bold uppercase">In Batches</span>
                  <span class="font-mono font-bold text-purple-800">${entry.inPoolBatchKg} kg <span class="text-[10px]">(${entry.inPoolBatchBags}b)</span></span>
                </div>
                <div>
                  <span class="block text-[10px] text-emerald-600 font-bold uppercase">Moved Floor</span>
                  <span class="font-mono font-bold text-emerald-700">${entry.movedToFloorKg} kg</span>
                </div>
                <div>
                  <span class="block text-[10px] text-indigo-500 font-bold uppercase">Packable</span>
                  <span id="conv-convertible-pill-${cid}" class="font-mono font-bold text-indigo-800">${entry.convertible50KgBags} Bag(s) @ ${unitKg}kg</span>
                </div>
              </div>

              ${entry.availableKg > 0 ? `
                <div class="p-3 rounded-xl bg-white border border-amber-200/90 space-y-2.5">
                  <div class="text-[11px] font-extrabold text-amber-950 uppercase tracking-wider flex flex-wrap items-center justify-between gap-1">
                    <span>Create Bag Batch (Stays in Loose Pool Until You Transfer)</span>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label for="conv-batch-id-${cid}" class="block text-[10px] font-bold text-slate-600 uppercase mb-1">Custom Batch / Lot No. *</label>
                      <input type="text" id="conv-batch-id-${cid}" value="${this.escape(suggestedBatch)}" oninput="app.updateLooseConvPreview('${cid}')"
                        placeholder="e.g. ${this.escape(suggestedBatch)} or BATCH-01"
                        class="w-full px-2.5 py-1.5 rounded-lg border border-purple-300 text-xs font-mono font-bold uppercase bg-purple-50/30 focus:bg-white text-slate-900">
                    </div>

                    <div>
                      <label for="conv-unit-select-${cid}" class="block text-[10px] font-bold text-slate-600 uppercase mb-1">Bag Weight (Standard or Custom) *</label>
                      <div class="flex items-center gap-1.5">
                        <select id="conv-unit-select-${cid}" onchange="app.handleLooseUnitSelectChange('${cid}')" class="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-amber-300 text-xs font-bold bg-white text-slate-800">
                          <option value="49" ${!isCustomMode && unitKg === 49 ? 'selected' : ''}>49 kg Net / 50 kg Bag (-1kg)</option>
                          <option value="48.5" ${!isCustomMode && unitKg === 48.5 ? 'selected' : ''}>48.5 kg Net / 50 kg Bag (-1.5kg)</option>
                          <option value="50" ${!isCustomMode && unitKg === 50 ? 'selected' : ''}>50 kg Flat / 50 kg Bag</option>
                          <option value="25" ${!isCustomMode && unitKg === 25 ? 'selected' : ''}>25 kg Bag</option>
                          <option value="30" ${!isCustomMode && unitKg === 30 ? 'selected' : ''}>30 kg Bag</option>
                          <option value="100" ${!isCustomMode && unitKg === 100 ? 'selected' : ''}>100 kg Quintal Bag</option>
                          <option value="custom" ${isCustomMode ? 'selected' : ''}>Custom Weight (kg)</option>
                        </select>
                        <div id="conv-custom-unit-wrap-${cid}" class="${isCustomMode ? 'flex items-center gap-1 flex-shrink-0' : 'hidden flex items-center gap-1 flex-shrink-0'}">
                          <input type="number" step="0.1" min="0.1" id="conv-custom-unit-${cid}" value="${unitKg}" oninput="app.handleLooseCustomUnitInput('${cid}')"
                            class="w-20 px-2 py-1.5 rounded-lg border border-amber-400 text-xs font-mono font-bold bg-white text-slate-900" placeholder="kg">
                          <span class="text-[10px] font-bold text-slate-500">kg</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label for="conv-bags-input-${cid}" class="block text-[10px] font-bold text-slate-600 uppercase mb-1">Number of Bags *</label>
                      <div class="flex items-center gap-1.5">
                        <input type="number" id="conv-bags-input-${cid}" min="1" step="1" value="${defaultBags}" oninput="app.updateLooseConvPreview('${cid}')"
                          class="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono font-bold text-center bg-white text-slate-900">
                        <button type="button" onclick="app.fillMaxLooseBags('${cid}')"
                          class="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-bold transition">
                          Max
                        </button>
                      </div>
                    </div>
                    <div>
                      <label for="conv-notes-${cid}" class="block text-[10px] font-bold text-slate-600 uppercase mb-1">Batch Notes (Optional)</label>
                      <input type="text" id="conv-notes-${cid}" placeholder="e.g. Cleaned & stitched"
                        class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white text-slate-900">
                    </div>
                  </div>

                  <div id="conv-live-preview-${cid}" class="text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900">
                    Ready to pack
                  </div>

                  <button type="button" onclick="app.convertLooseToBatch('${cid}')"
                    class="w-full px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold shadow-xs transition flex items-center justify-center gap-1.5">
                    <i data-lucide="package-plus" class="w-4 h-4"></i>
                    <span>Convert to Batch (Keep in Shop Owner Loose Pool)</span>
                  </button>
                </div>
              ` : `
                <div class="text-xs text-slate-500 font-semibold text-center py-2 bg-white rounded-xl border border-slate-200">
                  All collected loose stock (${entry.totalCollectedKg} kg) has been converted into batches. ${entry.inPoolBatchCount > 0 ? `Transfer your ${entry.inPoolBatchCount} waiting batch(es) below to your chosen shop floor.` : ''}
                </div>
              `}
            </div>
          `;
        }).join('');
        entries.forEach(entry => {
          if (entry.availableKg > 0) this.updateLooseConvPreview(entry.commodityId);
        });
      }

      // Step 1B: Converted Batches Waiting in Shop Owner Loose Pool (Not Yet Moved to Floor)
      const activeBatches = (this.state.looseBatches || []).filter(b => (b.bags || 0) > 0 && this.matchesFilter(b, 'looseBatch'));
      const batchesBody = document.getElementById('shop-loose-batches-body');
      const batchesPill = document.getElementById('shop-loose-batches-pill');
      const totalBatchBags = activeBatches.reduce((s, b) => s + (parseInt(b.bags, 10) || 0), 0);
      const totalBatchKg = this.round2(activeBatches.reduce((s, b) => s + (parseFloat(b.totalKg) || this.calcNetKg(b.bags, b.bagSizeKg || 50)), 0));
      if (batchesPill) batchesPill.textContent = `${activeBatches.length} Batch(es) (${totalBatchBags} Bags • ${totalBatchKg} kg)`;

      if (batchesBody) {
        if (activeBatches.length === 0) {
          batchesBody.innerHTML = `<tr><td colspan="6" class="text-center py-6 text-slate-400 text-xs">No converted batches currently waiting in Shop Owner Loose Pool.</td></tr>`;
        } else {
          batchesBody.innerHTML = activeBatches.map(b => {
            const comm = this.state.masters.commodities.find(c => c.id === b.commodityId) || { name: 'Unknown' };
            const bagSize = b.bagSizeKg || 50;
            const totalKg = b.totalKg || this.calcNetKg(b.bags, bagSize);
            const movedCount = Math.max(0, (b.originalBags || b.bags) - b.bags);
            return `
              <tr class="hover:bg-purple-50/30 transition">
                <td class="py-2.5 px-3">
                  <button type="button" onclick="app.openMovementHistoryModal('batch', '${b.id}')" title="View Batch History" class="shop-lot-badge cursor-pointer hover:ring-2 hover:ring-purple-500 transition">${this.escape(b.batchNumber)}</button>
                </td>
                <td class="py-2.5 px-3 text-xs text-slate-600">${this.formatDateTime(b.dateTime)}</td>
                <td class="py-2.5 px-3 font-semibold text-slate-800">${this.escape(comm.name)}</td>
                <td class="py-2.5 px-3 text-center">
                  <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-900 border border-purple-200 font-mono">
                    ${b.bags} Bag(s) × ${bagSize} kg = ${totalKg} kg
                  </span>
                  ${movedCount > 0 ? `<span class="block text-[10px] text-cyan-700 font-bold mt-0.5">${movedCount} of ${b.originalBags} bags already moved to floor</span>` : ''}
                  ${b.notes ? `<span class="block text-[10px] text-slate-500 mt-0.5">${this.escape(b.notes)}</span>` : ''}
                </td>
                <td class="py-2.5 px-3">
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200">In Shop Owner Loose Pool</span>
                  <span class="block text-[10px] text-slate-500 mt-0.5">Not moved to shop floor yet</span>
                </td>
                <td class="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
                  <button type="button" onclick="app.openTransferModal('batch', '${b.id}')" title="Transfer Batch to Desired Shop Floor"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs transition shadow-xs">
                    <i data-lucide="arrow-left-right" class="w-3.5 h-3.5"></i> Transfer to Floor
                  </button>
                  <button type="button" onclick="app.openEditLooseBatchModal('${b.id}')" title="Edit Batch"
                    class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition">
                    <i data-lucide="edit-3" class="w-3 h-3"></i> Edit
                  </button>
                  <button type="button" onclick="app.deleteLooseBatch('${b.id}')" title="Unconvert &amp; Return kg to Loose Pool"
                    class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs transition">
                    <i data-lucide="trash-2" class="w-3 h-3"></i>
                  </button>
                </td>
              </tr>
            `;
          }).join('');
        }
      }

      // Detailed Source Loose Stock Audit List (both Farmer/Market residual loose AND Direct Loose Purchases)
      const looseLots = this.state.inwardLots
        .filter(l => (parseFloat(l.residualLooseKg) || 0) > 0 && this.matchesFilter(l, 'lot'))
        .map(l => ({
          kind: 'lot',
          id: l.lotId,
          refBadge: l.lotId,
          dateTime: l.weighedDateTime || l.arrivalDateTime,
          shopId: l.currentShopId,
          ownerName: this.getOwnerDisplay(l).name,
          commodityId: l.commodityId,
          kg: parseFloat(l.residualLooseKg) || 0
        }));
      const looseBuys = (this.state.loosePurchases || [])
        .filter(lp => (parseFloat(lp.kg) || 0) > 0 && this.matchesFilter(lp, 'loosePurchase'))
        .map(lp => ({
          kind: 'loosePurchase',
          id: lp.id,
          refBadge: 'LOOSE-BUY',
          dateTime: lp.dateTime,
          shopId: lp.shopId,
          ownerName: `${lp.sellerName || 'Loose Seller'}${lp.ratePerQtl > 0 ? ` (@ ₹${lp.ratePerQtl}/Qtl)` : ''}`,
          commodityId: lp.commodityId,
          kg: parseFloat(lp.kg) || 0
        }));
      const sourceEntries = [...looseLots, ...looseBuys].sort((a, b) => String(b.dateTime || '').localeCompare(String(a.dateTime || '')));
      const sourceBody = document.getElementById('shop-loose-source-body');
      let sourceSum = 0;
      sourceEntries.forEach(item => { sourceSum += item.kg; });
      sourceSum = this.round2(sourceSum);
      document.getElementById('shop-loose-source-total-pill').textContent = `${sourceSum} kg Collected (Shop Owner)`;

      if (sourceEntries.length === 0) {
        sourceBody.innerHTML = `<tr><td colspan="7" class="text-center py-6 text-slate-400 text-xs">No loose stock entries found.</td></tr>`;
      } else {
        sourceBody.innerHTML = sourceEntries.map(item => {
          const comm = this.state.masters.commodities.find(c => c.id === item.commodityId) || { name: 'Unknown' };
          const actionBtn = item.kind === 'lot'
            ? `<button onclick="app.openEditLotModal('${item.id}')" title="Edit Lot &amp; Loose Weight" class="ml-2 p-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-600"><i data-lucide="edit-3" class="w-3 h-3"></i></button>`
            : `<button onclick="app.deleteLoosePurchase('${item.id}')" title="Delete Loose Purchase" class="ml-2 p-1 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700"><i data-lucide="trash-2" class="w-3 h-3"></i></button>`;
          return `
            <tr class="hover:bg-slate-50">
              <td class="py-2 px-3"><span class="${item.kind === 'lot' ? 'lot-badge' : 'shop-lot-badge'}">${this.escape(item.refBadge)}</span></td>
              <td class="py-2 px-3 text-slate-500">${this.formatDate(item.dateTime)}</td>
              <td class="py-2 px-3">${this.getShopBadgeHtml(item.shopId)}</td>
              <td class="py-2 px-3 text-slate-700 font-semibold">${this.escape(item.ownerName)}</td>
              <td class="py-2 px-3">${this.escape(comm.name)}</td>
              <td class="py-2 px-3 text-right"><span class="loose-badge">+ ${item.kg} kg</span></td>
              <td class="py-2 px-3 text-right font-bold text-amber-800">
                SHOP OWNER
                ${actionBtn}
              </td>
            </tr>
          `;
        }).join('');
      }

      // Section C: Shop Owner Converted Bags on Shop Floor
      const shopLots = (this.state.shopStockLots || []).filter(sl => this.matchesFilter(sl, 'shopLot'));
      const shopBody = document.getElementById('shop-converted-bags-body');
      const shopBadge = document.getElementById('shop-converted-badge');
      if (shopBadge) shopBadge.textContent = `${shopLots.length} Floor Batch(es)`;

      if (shopLots.length === 0) {
        shopBody.innerHTML = `<tr><td colspan="9" class="text-center py-8 text-slate-400 text-xs">No converted bags moved to a Shop Floor yet. Convert loose stock into a batch above, then click "Transfer to Floor" to move it onto your chosen shop floor.</td></tr>`;
      } else {
        shopBody.innerHTML = shopLots.map(sl => {
          const comm = this.state.masters.commodities.find(c => c.id === sl.commodityId) || { name: 'Unknown' };
          const loc = this.state.masters.locations.find(l => l.id === sl.locationId) || { name: 'Shop Floor' };
          const buyer = sl.buyerId ? (this.state.masters.buyers.find(b => b.id === sl.buyerId) || { name: 'Buyer' }) : null;

          const unitSize = sl.bagSizeKg || 50;
          const packedNetKg = (sl.totalKg && sl.totalKg > 0) ? sl.totalKg : this.calcNetKg(sl.bags, unitSize);
          const soldNetKg = sl.soldNetKg > 0 ? sl.soldNetKg : packedNetKg;
          const slVar = this.round2(soldNetKg - (sl.initialWeighedNetKg > 0 ? sl.initialWeighedNetKg : packedNetKg));
          const slPartial = Array.isArray(sl.partialSales) ? sl.partialSales : [];
          const slPartBills = slPartial.map(p => p && p.billNumber).filter(Boolean).join(', ');
          const slPartBags = slPartial.reduce((s, p) => s + (parseFloat(p && p.bags) || 0), 0);
          const weighedUnsoldCol = sl.status === 'Weighed (Not Sold)'
            ? `<div class="flex flex-col items-center gap-0.5"><span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-900 border border-indigo-200">${sl.bags} Bags (${this.formatBagNetDesc(unitSize)} = ${packedNetKg} kg Net)</span>${slPartial.length > 0 ? `<span class="text-[10px] text-amber-700 font-bold">${slPartBags} Bags Sold (${slPartial.length} part · Bill #${this.escape(slPartBills)})</span>` : ''}</div>`
            : `<span class="text-slate-300 text-xs">--</span>`;

          const soldBuyerCol = sl.status === 'Sold'
            ? `<div class="flex flex-col gap-0.5">
                <span class="inline-flex items-center gap-1 text-xs font-bold text-emerald-800">
                  <i data-lucide="check-circle-2" class="w-3.5 h-3.5 text-emerald-600"></i>
                  Sold to: ${buyer ? this.escape(buyer.name) : 'Buyer'}
                </span>
                <span class="text-[10px] text-slate-600 font-mono">${sl.bags} × ${this.formatBagNetDesc(unitSize)} (${soldNetKg} kg Sold${slVar ? ` vs ${packedNetKg} kg` : ''})</span>
                ${slVar ? this.formatVarianceBadgeHtml(slVar) : ''}
              </div>`
            : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">Weighed — Not Sold</span>`;

          const billCol = sl.status === 'Sold'
            ? this.renderBillCell(sl.billNumber || '', 'shop', sl.id, 'shl')
            : (slPartBills
              ? `<div class="text-[11px] font-mono font-bold text-amber-800">Part: #${this.escape(slPartBills)}</div>`
              : `<span class="text-slate-300 text-xs">--</span>`);

          const actionsCol = (sl.status === 'Weighed (Not Sold)'
            ? `<button onclick="app.openTransferModal('shop', '${sl.id}')" title="Move to Another Shop / Floor / Godown" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs transition">
                <i data-lucide="arrow-left-right" class="w-3 h-3"></i> Move
              </button>
              <button onclick="app.redirectToBillingPortal('shop', '${sl.id}')" title="Sell &amp; Open APMC Billing Portal" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition">
                <i data-lucide="indian-rupee" class="w-3 h-3"></i> ${this.isPickMode ? 'Select for Bill' : 'Sell'}
              </button> `
            : '') +
            `<button onclick="app.openEditShopLotModal('${sl.id}')" title="Edit All Columns" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition">
              <i data-lucide="edit-3" class="w-3 h-3"></i> Edit
            </button>
            <button onclick="app.deleteShopLot('${sl.id}')" title="Delete Converted Batch" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs transition">
              <i data-lucide="trash-2" class="w-3 h-3"></i>
            </button>`;

          return `
            <tr class="hover:bg-slate-50 transition">
              <td class="py-3 px-4"><button type="button" onclick="app.openMovementHistoryModal('shop', '${sl.id}')" title="View Full Batch History" class="shop-lot-badge cursor-pointer hover:ring-2 hover:ring-amber-500 transition">${this.escape(sl.shopLotId)}</button></td>
              <td class="py-3 px-4 text-xs text-slate-600">${this.formatDateTime(sl.dateTime)}</td>
              <td class="py-3 px-4">
                ${this.getShopBadgeHtml(sl.shopId, sl.originShopId)}
                <span class="block text-[11px] text-slate-600 mt-0.5">${this.escape(loc.name)}</span>
              </td>
              <td class="py-3 px-4 font-bold text-amber-900">SHOP OWNER <span class="block text-[10px] text-slate-400 font-normal">Converted Loose</span></td>
              <td class="py-3 px-4 font-semibold">${this.escape(comm.name)}</td>
              <td class="py-3 px-4 text-center bg-indigo-50/20">${weighedUnsoldCol}</td>
              <td class="py-3 px-4 bg-emerald-50/20">${soldBuyerCol}</td>
              <td class="py-3 px-4">${billCol}</td>
              <td class="py-3 px-4 text-right space-x-1 whitespace-nowrap">${actionsCol}</td>
            </tr>
          `;
        }).join('');
      }
    }

    renderTransfersView() {
      // Table 1: Active Current Location Matrix across both shops & godowns
      const locBody = document.getElementById('transfers-active-locations-body');
      if (locBody) {
        const activeRows = [];
        this.state.inwardLots.filter(l => this.matchesFilter(l, 'lot') && (this.getLotAvailableBags(l.lotId) > 0 || l.status !== 'Sold')).forEach(l => {
          activeRows.push({
            targetType: 'lot',
            refId: l.lotId,
            code: l.lotId,
            badgeCls: 'lot-badge',
            owner: this.getOwnerDisplay(l),
            commodityId: l.commodityId,
            originShopId: l.originShopId,
            currentShopId: l.currentShopId,
            locationId: l.locationId,
            bags: this.getLotAvailableBags(l.lotId),
            netKg: this.getLotCurrentNetKg(l, this.getLotAvailableBags(l.lotId)),
            status: l.status,
            trail: l.movementHistory || []
          });
        });
        (this.state.shopStockLots || []).filter(sl => this.matchesFilter(sl, 'shopLot') && sl.status === 'Weighed (Not Sold)').forEach(sl => {
          activeRows.push({
            targetType: 'shop',
            refId: sl.id,
            code: sl.shopLotId,
            badgeCls: 'shop-lot-badge',
            owner: { name: `SHOP OWNER (${this.formatBagNetDesc(sl.bagSizeKg || 50)})` },
            commodityId: sl.commodityId,
            originShopId: sl.originShopId,
            currentShopId: sl.shopId,
            locationId: sl.locationId,
            bags: sl.bags,
            netKg: sl.totalKg || this.calcNetKg(sl.bags, sl.bagSizeKg || 50),
            status: sl.status,
            trail: sl.movementHistory || []
          });
        });

        if (activeRows.length === 0) {
          locBody.innerHTML = `<tr><td colspan="9" class="text-center py-8 text-slate-400 text-xs">No active stock held right now across Sedam, Kalaburagi, or Godown.</td></tr>`;
        } else {
          locBody.innerHTML = activeRows.map(r => {
            const comm = this.state.masters.commodities.find(c => c.id === r.commodityId) || { name: 'Unknown' };
            const originShop = this.getShop(r.originShopId || r.currentShopId);
            const loc = this.state.masters.locations.find(l => l.id === r.locationId) || { name: 'Shop Floor' };
            const hops = [];
            r.trail.forEach(mv => {
              if (mv.toShopId) {
                const sName = this.getShop(mv.toShopId).shortName;
                if (hops[hops.length - 1] !== sName) hops.push(sName);
              }
            });
            const routeText = hops.length > 0 ? hops.join(' → ') : this.getShop(r.currentShopId).shortName;

            return `
              <tr class="hover:bg-cyan-50/20 transition">
                <td class="py-3 px-4"><span class="${r.badgeCls}">${this.escape(r.code)}</span></td>
                <td class="py-3 px-4 font-bold text-slate-900 text-xs">${this.escape(r.owner.name)}</td>
                <td class="py-3 px-4 font-semibold text-xs">${this.escape(comm.name)}</td>
                <td class="py-3 px-4 text-xs text-slate-600">${this.escape(originShop.shortName)}</td>
                <td class="py-3 px-4 bg-cyan-50/30">
                  ${this.getShopBadgeHtml(r.currentShopId)}
                  <span class="block text-[11px] font-semibold text-slate-700 mt-0.5">${this.escape(loc.name)}</span>
                </td>
                <td class="py-3 px-4 text-[11px] font-semibold text-cyan-900">${this.escape(routeText)}</td>
                <td class="py-3 px-4 text-center font-mono font-bold text-slate-900">${r.bags} <span class="block text-[10px] font-normal text-slate-500">${r.netKg} kg</span></td>
                <td class="py-3 px-4 text-xs"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">${this.escape(r.status)}</span></td>
                <td class="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                  <button onclick="app.openMovementHistoryModal('${r.targetType}', '${r.refId}')" class="px-2 py-1 rounded-lg border border-cyan-200 bg-cyan-50 hover:bg-cyan-100 text-cyan-800 text-xs font-bold inline-flex items-center gap-1">
                    <i data-lucide="route" class="w-3 h-3"></i> Path
                  </button>
                  <button onclick="app.openTransferModal('${r.targetType}', '${r.refId}')" class="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold inline-flex items-center gap-1">
                    <i data-lucide="arrow-left-right" class="w-3 h-3"></i> Transfer
                  </button>
                </td>
              </tr>
            `;
          }).join('');
        }
      }

      // Table 2: Transfer History Ledger
      const tbody = document.getElementById('transfers-table-body');
      if (!tbody) return;
      const transfers = (this.state.stockTransfers || []).filter(t => this.matchesFilter(t, 'transfer'));
      const badge = document.getElementById('transfers-history-badge');
      if (badge) badge.textContent = `${transfers.length} Transfer(s)`;

      if (transfers.length === 0) {
        tbody.innerHTML = `<tr><td colspan="10" class="text-center py-8 text-slate-400 text-xs">No stock transfers recorded yet. Click "+ Transfer" to move stock between MC Patil Traders (Sedam), Patil & Co. (Kalaburagi), and Godown/Warehouses.</td></tr>`;
        return;
      }

      tbody.innerHTML = transfers.map(t => {
        const comm = this.state.masters.commodities.find(c => c.id === t.commodityId) || { name: 'Unknown' };
        const fromShop = this.getShop(t.fromShopId);
        const toShop = this.getShop(t.toShopId);
        const fromLoc = this.state.masters.locations.find(l => l.id === t.fromLocationId) || { name: '' };
        const toLoc = this.state.masters.locations.find(l => l.id === t.toLocationId) || { name: '' };

        return `
          <tr class="hover:bg-slate-50/80 transition">
            <td class="py-3 px-3 font-mono font-bold text-cyan-800">${this.escape(t.transferNo)}</td>
            <td class="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">${this.formatDateTime(t.dateTime)}</td>
            <td class="py-3 px-3">
              <span class="lot-badge">${this.escape(t.destLotId)}</span>
              ${t.isSplit ? `<span class="block text-[10px] text-cyan-700 font-mono mt-0.5">split from ${this.escape(t.sourceLotId)}</span>` : ''}
            </td>
            <td class="py-3 px-3 font-semibold text-xs">${this.escape(comm.name)}</td>
            <td class="py-3 px-3 text-xs">
              <span class="font-bold text-slate-800 block">${this.escape(fromShop.shortName)}</span>
              <span class="text-[10px] text-slate-500">${this.escape(fromLoc.name)}</span>
            </td>
            <td class="py-3 px-3 text-xs">
              <span class="font-bold text-cyan-900 block">${this.escape(toShop.shortName)}</span>
              <span class="text-[10px] text-cyan-700">${this.escape(toLoc.name)}</span>
            </td>
            <td class="py-3 px-3 text-center font-mono font-bold text-cyan-800">
              ${t.bags} Bags
              ${t.movedNetKg ? `<span class="block text-[10px] font-normal text-slate-600">${t.movedNetKg} kg Net</span>` : ''}
              ${t.weightVarianceKg ? this.formatVarianceBadgeHtml(t.weightVarianceKg) : ''}
            </td>
            <td class="py-3 px-3 text-xs text-slate-700">${this.escape(t.reason)}</td>
            <td class="py-3 px-3 font-mono text-xs uppercase text-slate-700">${this.escape(t.vehicleNo || '--')}</td>
            <td class="py-3 px-3 text-right space-x-1 whitespace-nowrap">
              <button onclick="app.showTransferSlipById('${t.id}')" title="Print Transfer Challan" class="px-2 py-1 rounded-lg border border-cyan-200 bg-cyan-50 hover:bg-cyan-100 text-cyan-800 font-bold text-xs inline-flex items-center gap-1">
                <i data-lucide="receipt" class="w-3 h-3"></i> Slip
              </button>
              <button onclick="app.openEditTransferModal('${t.id}')" title="Edit All Columns" class="px-2 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs inline-flex items-center gap-1">
                <i data-lucide="edit-3" class="w-3 h-3"></i> Edit
              </button>
              <button onclick="app.deleteTransfer('${t.id}')" title="Delete Transfer" class="px-2 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs inline-flex items-center">
                <i data-lucide="trash-2" class="w-3 h-3"></i>
              </button>
            </td>
          </tr>
        `;
      }).join('');
    }

    renderOutwardTable() {
      const tbody = document.getElementById('outward-table-body');
      const filtered = (this.state.outwardDispatches || []).filter(o => this.matchesFilter(o, 'outward'));

      if (filtered.length === 0) {
        tbody.innerHTML = `
          <tr>
            <td colspan="10" class="text-center py-10 text-slate-400">
              <div class="flex flex-col items-center justify-center gap-2">
                <i data-lucide="truck" class="w-8 h-8 text-slate-300"></i>
                <p class="font-semibold text-xs">No outward dispatches recorded yet.</p>
                <p class="text-[11px] text-slate-400">Click "+ Outward" to dispatch bags from shop/godown to a buyer truck.</p>
              </div>
            </td>
          </tr>
        `;
        return;
      }

      tbody.innerHTML = filtered.map(o => {
        const owner = this.getOwnerDisplay(o);
        const comm = this.state.masters.commodities.find(c => c.id === o.commodityId) || { name: 'Unknown' };

        return `
          <tr class="hover:bg-slate-50/80 transition">
            <td class="py-3 px-4 font-mono font-bold text-amber-800">${o.gatePassNo}</td>
            <td class="py-3 px-4 text-slate-600 text-xs">${this.formatDateTime(o.dateTime)}</td>
            <td class="py-3 px-4">${this.getShopBadgeHtml(o.shopId)}</td>
            <td class="py-3 px-4"><span class="lot-badge">${o.lotId}</span></td>
            <td class="py-3 px-4">${this.escape(comm.name)}</td>
            <td class="py-3 px-4 font-bold text-slate-900">${this.escape(owner.name)}</td>
            <td class="py-3 px-4 text-center font-bold font-mono text-amber-700 text-sm">
              ${o.bags} Bags
              ${o.dispatchedNetKg ? `<span class="block text-[10px] font-normal text-slate-600">${o.dispatchedNetKg} kg Net</span>` : ''}
              ${o.weightVarianceKg ? this.formatVarianceBadgeHtml(o.weightVarianceKg) : ''}
            </td>
            <td class="py-3 px-4 font-semibold text-slate-800">${this.escape(o.receiver)}</td>
            <td class="py-3 px-4 font-mono font-bold uppercase text-slate-700">${this.escape(o.vehicleNo)}</td>
            <td class="py-3 px-4 text-right space-x-1 whitespace-nowrap">
              <button onclick='app.showOutwardSlipById("${o.id}")' class="px-2 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition inline-flex items-center gap-1">
                <i data-lucide="receipt" class="w-3 h-3"></i> Pass
              </button>
              <button onclick='app.openEditOutwardModal("${o.id}")' title="Edit All Columns" class="px-2 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition inline-flex items-center gap-1">
                <i data-lucide="edit-3" class="w-3 h-3"></i> Edit
              </button>
              <button onclick='app.deleteOutward("${o.id}")' title="Delete Outward" class="px-2 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs transition inline-flex items-center">
                <i data-lucide="trash-2" class="w-3 h-3"></i>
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
        tbody.innerHTML = `<tr><td colspan="10" class="text-center py-10 text-slate-400">No matching sales bills found.</td></tr>`;
        return;
      }

      tbody.innerHTML = filtered.map(s => {
        const isShop = s.ownerType === 'shop';
        const owner = this.getOwnerDisplay(s);
        const buyer = this.state.masters.buyers.find(b => b.id === s.buyerId) || { name: 'Unknown' };
        const comm = this.state.masters.commodities.find(c => c.id === s.commodityId) || { name: 'Unknown', unitKg: 50 };
        const unitKg = s.bagSizeKg || comm.unitKg || 50;
        const weighedKg = s.weighedNetKg > 0 ? s.weighedNetKg : this.calcNetKg(s.soldBags, unitKg);
        const wholeKg = s.soldNetKg > 0 ? s.soldNetKg : weighedKg;
        const varianceKg = this.round2(wholeKg - weighedKg);

        const editAction = isShop
          ? `app.openEditShopLotModal('${s.shopLotRefId}')`
          : `app.openEditLotModal('${s.lotId}')`;

        return `
          <tr class="hover:bg-slate-50/80 transition">
            <td class="py-3 px-4">${this.renderBillCell(s.billNumber || '', 'sale', s.id, 'sal')}</td>
            <td class="py-3 px-4 text-slate-600 text-xs whitespace-nowrap">${this.formatDate(s.dateTime)}</td>
            <td class="py-3 px-4">${this.getShopBadgeHtml(s.shopId)}</td>
            <td class="py-3 px-4 font-bold text-emerald-800">${this.escape(buyer.name)}</td>
            <td class="py-3 px-4"><span class="${isShop ? 'shop-lot-badge' : 'lot-badge'}">${this.escape(s.lotId)}</span></td>
            <td class="py-3 px-4 font-bold ${isShop ? 'text-amber-900' : (owner.isMarket ? 'text-cyan-900' : 'text-slate-900')}">
              ${this.escape(owner.name)} ${owner.sub ? `<span class="text-slate-400 text-xs font-normal">(${this.escape(owner.sub)})</span>` : ''}
            </td>
            <td class="py-3 px-4 font-semibold text-slate-800">${this.escape(comm.name)}</td>
            <td class="py-3 px-4 font-bold font-mono text-emerald-800">
              ${s.soldBags} Bags (${this.formatBagNetDesc(unitKg)})
              ${s.weighedRatePerQtl > 0 ? `<span class="block text-[10px] font-normal text-slate-500">Weigh ₹${s.weighedRatePerQtl} → Sell ₹${s.ratePerQtl || 0}/Qtl</span>` : ''}
            </td>
            <td class="py-3 px-4 font-mono text-xs text-slate-700">
              <strong>${wholeKg} kg Net</strong> (${(wholeKg / 100).toFixed(2)} Qtl)
              ${varianceKg ? `<span class="block mt-0.5 text-[10px] text-slate-500">Weighed: ${weighedKg} kg ${this.formatVarianceBadgeHtml(varianceKg)}</span>` : ''}
            </td>
            <td class="py-3 px-4 text-right space-x-1 whitespace-nowrap">
              <button onclick="${editAction}" title="Edit All Columns" class="px-2 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition inline-flex items-center gap-1">
                <i data-lucide="edit-3" class="w-3 h-3"></i> Edit
              </button>
              <button onclick='app.showInvoiceSlipBySaleId("${s.id}")' title="View / Print Slip" class="px-2 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 font-bold text-xs transition inline-flex items-center gap-1">
                <i data-lucide="receipt" class="w-3 h-3"></i> Slip
              </button>
              <button onclick='app.deleteSaleRecord("${s.id}")' title="Delete Sale" class="px-2 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs transition inline-flex items-center">
                <i data-lucide="trash-2" class="w-3 h-3"></i>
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

    renderMasterShops() {
      const tbody = document.getElementById('master-shops-table-body');
      if (!tbody) return;
      const shops = this.state.masters.shops || [];
      if (shops.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="text-center py-8 text-slate-400 text-xs">No shops or godowns defined yet.</td></tr>`;
        return;
      }
      tbody.innerHTML = shops.map(s => `
        <tr class="hover:bg-slate-50">
          <td class="py-2.5 px-4 font-bold text-slate-900">${this.escape(s.name)}</td>
          <td class="py-2.5 px-4 font-semibold text-blue-700">${this.escape(s.city || '--')}</td>
          <td class="py-2.5 px-4"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">${this.escape(s.type || 'Shop')}</span></td>
          <td class="py-2.5 px-4 text-right space-x-1">
            <button onclick="app.editShop('${s.id}')" class="p-1 text-slate-600 hover:text-brand-700" title="Edit"><i data-lucide="edit" class="w-3.5 h-3.5"></i></button>
            <button onclick="app.deleteShop('${s.id}')" class="p-1 text-slate-400 hover:text-rose-600" title="Delete"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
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

      // Sheet 1: Inward & Stock Lifecycle (Multi-Shop & Current Location)
      const inwardRows = this.state.inwardLots.map(l => {
        const owner = this.getOwnerDisplay(l);
        const shop = this.getShop(l.currentShopId);
        const originShop = this.getShop(l.originShopId || l.currentShopId);
        const comm = this.state.masters.commodities.find(c => c.id === l.commodityId) || { name: 'Unknown' };
        const loc = this.state.masters.locations.find(item => item.id === l.locationId) || { name: 'Unknown' };
        const buyer = l.buyerId ? (this.state.masters.buyers.find(b => b.id === l.buyerId) || { name: '' }) : { name: '' };
        const outwardBags = this.getLotOutwardBags(l.lotId);
        return {
          'Lot ID': l.lotId,
          'Current Shop / Yard': `${shop.name} (${shop.city})`,
          'Origin Shop / Yard': `${originShop.name} (${originShop.city})`,
          'Current Storage Location': loc.name,
          'Arrival Date': l.arrivalDateTime,
          'Source Type': l.sourceType === 'market' ? 'Market Purchase' : 'Farmer Deposit',
          'Owner / Farmer / Source': owner.name,
          'Purchase Rate / Village': owner.sub,
          'Commodity': comm.name,
          'Inward Raw Bags': l.unweighedBags,
          'Status': l.status,
          'Weighed (Not Sold) Bags': l.status === 'Weighed (Not Sold)' ? l.weighedBags : 0,
          'Sold Bags': l.status === 'Sold' ? l.weighedBags : 0,
          'Net Weight / Bag (kg)': l.weighUnitKg || comm.unitKg || 50,
          'At-Weighing Net Weight (kg)': (l.status === 'Weighed (Not Sold)' || l.status === 'Sold') ? this.getLotWeighedNetKg(l) : 0,
          'Rate @ Weighing (₹/Qtl)': l.weighedRatePerQtl || l.purchaseRatePerQtl || 0,
          'Actual / Sold Net Weight (kg)': l.status === 'Sold' ? (l.soldNetKg > 0 ? l.soldNetKg : this.getLotWeighedNetKg(l)) : ((l.status === 'Weighed (Not Sold)') ? this.getLotCurrentNetKg(l) : 0),
          'Weight Variance (kg)': l.status === 'Sold' ? (l.weightVarianceKg || 0) : 0,
          'Residual Loose (kg -> Shop Owner)': l.residualLooseKg || 0,
          'Sold To (Buyer)': buyer.name,
          'Shop Bill No.': l.billNumber || '',
          'Outward Dispatched': outwardBags,
          'In Store': this.getLotAvailableBags(l.lotId)
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(inwardRows.length ? inwardRows : [{ Info: 'Empty' }]), 'Inward_Stock_Ledger');

      // Sheet 2: Shop Stock (Converted Loose Bags on Shop Floor)
      const shopRows = (this.state.shopStockLots || []).map(sl => {
        const shop = this.getShop(sl.shopId);
        const loc = this.state.masters.locations.find(item => item.id === sl.locationId) || { name: 'Shop Floor' };
        const comm = this.state.masters.commodities.find(c => c.id === sl.commodityId) || { name: 'Unknown' };
        const buyer = sl.buyerId ? (this.state.masters.buyers.find(b => b.id === sl.buyerId) || { name: '' }) : { name: '' };
        return {
          'Shop Lot ID': sl.shopLotId,
          'Current Shop / Yard': `${shop.name} (${shop.city})`,
          'Storage Location': loc.name,
          'Date': sl.dateTime,
          'Owner': 'SHOP OWNER (Loose Conv.)',
          'Commodity': comm.name,
          'Bags': sl.bags,
          'Net kg / Bag': sl.bagSizeKg || 50,
          'Total Net kg': sl.totalKg,
          'Status': sl.status,
          'Sold To (Buyer)': buyer.name,
          'Shop Bill No.': sl.billNumber || ''
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(shopRows.length ? shopRows : [{ Info: 'No shop converted bags' }]), 'Shop_Converted_Floor_Stock');

      // Sheet 3: Inter-Shop & Godown Transfers
      const transferRows = (this.state.stockTransfers || []).map(t => {
        const fromShop = this.getShop(t.fromShopId);
        const toShop = this.getShop(t.toShopId);
        const fromLoc = this.state.masters.locations.find(l => l.id === t.fromLocationId) || { name: '' };
        const toLoc = this.state.masters.locations.find(l => l.id === t.toLocationId) || { name: '' };
        const comm = this.state.masters.commodities.find(c => c.id === t.commodityId) || { name: 'Unknown' };
        return {
          'Transfer #': t.transferNo,
          'Date & Time': t.dateTime,
          'Source Lot ID': t.sourceLotId,
          'Dest Lot ID': t.destLotId,
          'Commodity': comm.name,
          'From Shop': `${fromShop.name} (${fromShop.city})`,
          'From Location': fromLoc.name,
          'To Shop / Godown': `${toShop.name} (${toShop.city})`,
          'To Location / Warehouse': toLoc.name,
          'Bags Moved': t.bags,
          'Moved Net Weight (kg)': t.movedNetKg || 0,
          'Weight Variance (kg)': t.weightVarianceKg || 0,
          'Reason': t.reason,
          'Vehicle #': t.vehicleNo || '',
          'Notes': t.notes || ''
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(transferRows.length ? transferRows : [{ Info: 'No transfers recorded' }]), 'InterShop_Godown_Transfers');

      // Sheet 4: Shop Owner Loose Summary
      const poolRows = Object.values(this.getLoosePoolByCommodity()).map(entry => {
        const comm = this.state.masters.commodities.find(c => c.id === entry.commodityId) || { name: 'Unknown' };
        return {
          'Credited To': 'SHOP OWNER',
          'Commodity': comm.name,
          'Total Loose Collected (kg)': entry.totalCollectedKg,
          'Total Converted (kg)': entry.totalConvertedKg,
          'Batches in Loose Pool (kg)': entry.inPoolBatchKg,
          'Moved to Shop Floor (kg)': entry.movedToFloorKg,
          'Unconverted Loose Balance (kg)': entry.availableKg
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(poolRows.length ? poolRows : [{ Info: 'Empty' }]), 'Shop_Owner_Loose_Pool');

      // Sheet 5: Sales Ledger
      const salesRows = this.state.sales.map(s => {
        const shop = this.getShop(s.shopId);
        const owner = this.getOwnerDisplay(s);
        const buyer = this.state.masters.buyers.find(b => b.id === s.buyerId) || { name: 'Unknown' };
        const comm = this.state.masters.commodities.find(c => c.id === s.commodityId) || { name: 'Unknown' };
        return {
          'Shop Bill No.': s.billNumber || '',
          'Sale Date': s.dateTime,
          'Sold At Shop': `${shop.name} (${shop.city})`,
          'Sold To (Buyer)': buyer.name,
          'Lot ID': s.lotId,
          'Seller / Owner': owner.name,
          'Commodity': comm.name,
          'Sold Bags': s.soldBags,
          'Net Weight / Bag (kg)': s.bagSizeKg || 50,
          'At-Weighing Net Weight (kg)': s.weighedNetKg > 0 ? s.weighedNetKg : this.calcNetKg(s.soldBags, s.bagSizeKg || 50),
          'Actual Sold Net Weight (kg)': s.soldNetKg > 0 ? s.soldNetKg : this.calcNetKg(s.soldBags, s.bagSizeKg || 50),
          'Weight Variance (kg)': s.weightVarianceKg || 0,
          'Rate @ Weighing (₹/Qtl)': s.weighedRatePerQtl || 0,
          'Rate / Quintal': s.ratePerQtl,
          'Buyer Payable ₹': s.totalBuyerPayable
        };
      });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(salesRows.length ? salesRows : [{ Info: 'Empty' }]), 'Sales_Audit_Ledger');

      // Sheet 6: Outward Dispatches
      const outwardRows = (this.state.outwardDispatches || []).map(o => {
        const shop = this.getShop(o.shopId);
        const owner = this.getOwnerDisplay(o);
        const comm = this.state.masters.commodities.find(c => c.id === o.commodityId) || { name: 'Unknown' };
        return {
          'Gate Pass #': o.gatePassNo,
          'Date': o.dateTime,
          'Dispatched From Shop': `${shop.name} (${shop.city})`,
          'Lot ID': o.lotId,
          'Owner / Farmer': owner.name,
          'Commodity': comm.name,
          'Dispatched Bags': o.bags,
          'Dispatched Net Weight (kg)': o.dispatchedNetKg || 0,
          'Weight Variance (kg)': o.weightVarianceKg || 0,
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
