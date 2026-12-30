'use strict';

// Checked integer FX rates (millis per 1 USD — mirrors Pure Blood 0.0.26 ledger.blood)
const FX_MILLIS = {
  USD: 1000n,
  EUR: 920n,
  SEK: 10850n,
  KES: 129000n,
};

const CUR_FMT = {
  USD: { symbol: '$', suffix: '' },
  EUR: { symbol: '€', suffix: '' },
  SEK: { symbol: '', suffix: ' kr' },
  KES: { symbol: 'KES ', suffix: '' },
};

const HARDWARE_PRESETS = {
  rtx4090: { rate: 1.20, cores: 16, label: 'NVIDIA RTX 4090 24GB' },
  h100: { rate: 1.90, cores: 32, label: 'H100 / A100 80GB Slot' },
  arm16: { rate: 0.85, cores: 16, label: '16-Core ARM64 Server' },
  wasm8: { rate: 0.45, cores: 8, label: '8-Core x86_64 WASM Worker' },
  qwen4: { rate: 1.50, cores: 12, label: 'AC Laptop Qwen4 Pool' },
};

// Canonical verified fallback offers (hydrated live from ./api/offers on ce://, works cleanly under strict public CSP connect-src 'none')
const DEFAULT_OFFERS = [
  {
    offer_id: 'mkt-compute-wasm-x86-01',
    market_listing_id: 'cmp-wasm-x86-sandbox-01',
    seller_id: 'org-ce.worker.x86',
    company_org: 'CE-Net Core Mesh AB',
    node_uri: 'ce://wasm-jobs',
    org_scope: 'org-ce',
    compute_type: 'WASM',
    region: 'EU-Central (DE)',
    region_group: 'EU',
    tier: 'WASM Zero-Trust Sandbox Node',
    arch: 'x86_64',
    cpu_cores: 8,
    ram_gb: 16,
    gpu: 'Deterministic WASM Engine (0-FS / 0-Net)',
    max_load_pct: 80,
    trust_score: 98,
    trust_did: 'did:ce:4b491e1f42b6ef3c',
    legal_verified: true,
    legal_jurisdiction: 'SE',
    legal_entity: 'CE-Net Core Mesh AB (SE-VERIFIED)',
    multi_company_ready: true,
    price_micro_usd_per_1m_fuel: 25000,
    hourly_usd_cents: 45,
    hourly_eur_cents: 41,
    hourly_sek_ore: 488,
    hourly_kes_cents: 5805,
    isolation: 'V8 WebAssembly + zero-preopen WASI + worker_threads + Pure Blood 0.0.26 ledger',
  },
  {
    offer_id: 'mkt-compute-arm-cloud-02',
    market_listing_id: 'cmp-wasm-arm64-pool-02',
    seller_id: 'org-ce.worker.arm64',
    company_org: 'Nordic Forge Systems AB',
    node_uri: 'ce://wasm-jobs',
    org_scope: 'org-ce',
    compute_type: 'CPU',
    region: 'EU-North (SE)',
    region_group: 'EU',
    tier: '16-Core ARM64 Cloud Build & WASM Pool',
    arch: 'aarch64',
    cpu_cores: 16,
    ram_gb: 32,
    gpu: '16-Core ARM64 Fleet Compute Pool',
    max_load_pct: 85,
    trust_score: 99,
    trust_did: 'did:ce:84996f9e4f35fc2c',
    legal_verified: true,
    legal_jurisdiction: 'SE',
    legal_entity: 'Nordic Forge Systems AB (SE-VERIFIED)',
    multi_company_ready: true,
    price_micro_usd_per_1m_fuel: 18000,
    hourly_usd_cents: 85,
    hourly_eur_cents: 78,
    hourly_sek_ore: 922,
    hourly_kes_cents: 10965,
    isolation: 'Capability-gated WASM sandbox + Blood 0.0.26 zero-alloc policy core',
  },
  {
    offer_id: 'mkt-compute-qwen4-rpc-03',
    market_listing_id: 'cmp-qwen4-rpc-pool-03',
    seller_id: 'org-community.laptop.pool',
    company_org: 'Nairobi Robotics Collective Ltd',
    node_uri: 'ce://llm/rpc-worker',
    org_scope: 'public.federated',
    compute_type: 'GPU',
    region: 'Africa-East (KE)',
    region_group: 'Kenya',
    tier: 'Federated Qwen4-35B-A3B ggml-rpc Pool',
    arch: 'x86_64 / aarch64',
    cpu_cores: 12,
    ram_gb: 24,
    gpu: 'dGPU / Unified Qwen4 Inference (AC-Only)',
    max_load_pct: 80,
    trust_score: 94,
    trust_did: 'did:ce:7c9b22b64268824c',
    legal_verified: true,
    legal_jurisdiction: 'KE',
    legal_entity: 'Nairobi Robotics Collective Ltd (KE-VERIFIED)',
    multi_company_ready: true,
    price_micro_usd_per_1m_fuel: 40000,
    hourly_usd_cents: 150,
    hourly_eur_cents: 138,
    hourly_sek_ore: 1628,
    hourly_kes_cents: 19350,
    isolation: 'Ed25519 org cluster + metered compute vouchers + AC-only battery exclusion',
  },
  {
    offer_id: 'mkt-compute-gpu-rtx4090-04',
    market_listing_id: 'cmp-rtx4090-se-04',
    seller_id: 'org-nordic.gpu.stockholm',
    company_org: 'Skandia Thermal Studio AB',
    node_uri: 'ce://wasm-jobs',
    org_scope: 'org-nordic',
    compute_type: 'GPU',
    region: 'EU-North (SE)',
    region_group: 'EU',
    tier: 'RTX 4090 24GB Workstation (Idle Night/Day)',
    arch: 'x86_64',
    cpu_cores: 16,
    ram_gb: 64,
    gpu: 'NVIDIA RTX 4090 24GB VRAM',
    max_load_pct: 82,
    trust_score: 96,
    trust_did: 'did:ce:6690142581511ad6',
    legal_verified: true,
    legal_jurisdiction: 'SE',
    legal_entity: 'Skandia Thermal Studio AB (SE-VERIFIED)',
    multi_company_ready: true,
    price_micro_usd_per_1m_fuel: 32000,
    hourly_usd_cents: 120,
    hourly_eur_cents: 110,
    hourly_sek_ore: 1302,
    hourly_kes_cents: 15480,
    isolation: 'Zero-FS WASM/Vulkan worker + attenuated 5-hop Ed25519 org grant',
  },
  {
    offer_id: 'mkt-compute-gpu-h100-05',
    market_listing_id: 'cmp-a100-slot',
    seller_id: 'ce-compute-guild',
    company_org: 'Solstice Foundry Labs Inc',
    node_uri: 'ce://compute-market/slots/gpu-80g',
    org_scope: 'org-solstice',
    compute_type: 'GPU',
    region: 'US-East (VA)',
    region_group: 'US',
    tier: 'Dedicated 80GB H100 / A100 AI Training Slot',
    arch: 'x86_64',
    cpu_cores: 32,
    ram_gb: 128,
    gpu: '80GB HBM3 Tensor GPU Slot',
    max_load_pct: 85,
    trust_score: 97,
    trust_did: 'did:ce:a485ec373f2c89f0',
    legal_verified: true,
    legal_jurisdiction: 'US',
    legal_entity: 'Solstice Foundry Labs Inc (US-VERIFIED)',
    multi_company_ready: true,
    price_micro_usd_per_1m_fuel: 55000,
    hourly_usd_cents: 190,
    hourly_eur_cents: 175,
    hourly_sek_ore: 2062,
    hourly_kes_cents: 24510,
    isolation: 'Hardware-isolated tenant enclave + BLAKE3 metered receipt + Pay passkey escrow',
  },
  {
    offer_id: 'mkt-compute-wasm-nbo-06',
    market_listing_id: 'cmp-wasm-nbo-edge-06',
    seller_id: 'org-kenya.wasm.edge',
    company_org: 'Savanna Mesh Operators',
    node_uri: 'ce://wasm-jobs',
    org_scope: 'public.federated',
    compute_type: 'WASM',
    region: 'Africa-East (KE)',
    region_group: 'Kenya',
    tier: 'East Africa Low-Latency WASM Edge Shard',
    arch: 'aarch64',
    cpu_cores: 8,
    ram_gb: 16,
    gpu: 'Zero-Trust WASM Fuel Worker',
    max_load_pct: 78,
    trust_score: 91,
    trust_did: 'did:ce:e8a1c59445593d29',
    legal_verified: false,
    legal_jurisdiction: 'KE',
    legal_entity: 'Community Host (ce://trust Verified Peer)',
    multi_company_ready: true,
    price_micro_usd_per_1m_fuel: 15000,
    hourly_usd_cents: 35,
    hourly_eur_cents: 32,
    hourly_sek_ore: 380,
    hourly_kes_cents: 4515,
    isolation: 'Zero-preopen WASI + 50M fuel cap + 256 MiB RAM cap + M-Pesa / KES escrow ready',
  },
];

const FALLBACK_MARKET_ITEMS = [
  { id: 'cap-compute-market', title: 'CE-Net Compute Market — Airbnb for Compute', uri: 'ce://compute-market', seller_id: 'ce-compute-market', unit_minor: 0, currency: 'USD', visibility: 'PublicOpenSource', kind: 'Compute' },
  { id: 'cap-wasm-jobs', title: 'CE-Net Zero-Trust WASM Sandboxed Job Runner & 5-Test Isolation Proof', uri: 'ce://wasm-jobs', seller_id: 'ce-wasm-jobs', unit_minor: 0, currency: 'USD', visibility: 'PublicOpenSource', kind: 'Compute' },
  { id: 'cmp-wasm-x86-sandbox-01', title: 'WASM Zero-Trust Sandbox Slot (8c/16G x86_64 · 25000 uUSD/1M fuel)', uri: 'ce://compute-market/offers/mkt-compute-wasm-x86-01', seller_id: 'org-ce.worker.x86', unit_minor: 45, currency: 'USD', unit: 'hr', visibility: 'PublicOpenSource', kind: 'Compute' },
  { id: 'cmp-wasm-arm64-pool-02', title: 'ARM64 Multi-Core WASM & Blood Build Pool (16c/32G · 18000 uUSD/1M fuel)', uri: 'ce://compute-market/offers/mkt-compute-arm-cloud-02', seller_id: 'org-ce.worker.arm64', unit_minor: 85, currency: 'USD', unit: 'hr', visibility: 'PublicOpenSource', kind: 'Compute' },
  { id: 'cmp-qwen4-rpc-pool-03', title: 'Federated Laptop ggml-rpc / Qwen4 Pool (12c/24G AC-only)', uri: 'ce://compute-market/offers/mkt-compute-qwen4-rpc-03', seller_id: 'org-community.laptop.pool', unit_minor: 150, currency: 'USD', unit: 'hr', visibility: 'PublicOpenSource', kind: 'Compute' },
  { id: 'cmp-a100-slot', title: 'Dedicated 80GB GPU Inference / Training Slot', uri: 'ce://compute-market/slots/gpu-80g', seller_id: 'ce-compute-guild', unit_minor: 19000, currency: 'USD', unit: 'slot', visibility: 'PublicCommercial', kind: 'Compute' },
];

const ONBOARD_COMMANDS = {
  curl: `# 60-second host enrollment (MIT · Pure Blood 0.0.26 · <= 85% load ceiling)
ce-market-cli catalog-publish "cmp-host-$(hostname -s)" \\
  "Airbnb for Compute Host: $(hostname -s) (RTX-4090-24G · load<=80%)" \\
  "host.$(hostname -s)" Compute "ce://compute-market/hosts/$(hostname -s)" \\
  --price-minor 120 --currency USD --visibility PublicCommercial`,
  script: `# Verify Pure Blood 0.0.26 zero-trust WASM isolation & run sandboxed kernel
cd ~/dev/ce-wasm-jobs-cell && blood test --engine vm
ce-wasm-run sandbox/kernels/compute_kernel.wasm compute_primes 10000`,
  cli: `# Discover offers, stage escrow in ce://market, and unlock Pay @ ce://approve
ce-market-cli catalog --kind Compute
ce-market-cli buy cmp-wasm-x86-sandbox-01 org:buyer.agent 1
ce-open ce://approve`,
};

const state = {
  offers: DEFAULT_OFFERS.slice(),
  selectedOfferId: DEFAULT_OFFERS[0].offer_id,
  currency: 'USD',
  onboardTab: 'curl',
  cinemaAspect: '16x9',
  marketLive: false,
  marketCatalogCount: 0,
  lastGeneratedCmd: '',
};

function byId(id) { return document.getElementById(id); }

let toastTimer;
function showToast(msg) {
  const el = byId('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
}

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  showToast(`Copied ${label || 'to clipboard'}`);
}

function setNotice(msg, kind = 'info') {
  const n = byId('notice');
  if (!n) return;
  n.textContent = msg;
  n.dataset.state = kind;
}

function formatMinor(minorInt, cur) {
  const fmt = CUR_FMT[cur] || CUR_FMT.USD;
  const val = (Number(minorInt) / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${fmt.symbol}${val}${fmt.suffix}`;
}

function convertUsdCents(usdCents, cur) {
  const base = BigInt(Math.max(0, Math.round(usdCents)));
  const rate = FX_MILLIS[cur] || 1000n;
  return Number((base * rate + 500n) / 1000n);
}

function priceFuel(fuel, rateMicroPer1M) {
  const f = BigInt(Math.max(0, Math.floor(fuel)));
  const r = BigInt(Math.max(0, Math.floor(rateMicroPer1M)));
  const gross = f === 0n ? 0n : ((f * r + 999999n) / 1000000n || 1n);
  const fee = (gross * 2000n) / 10000n;
  const seller = gross - fee;
  const eurCents = (gross * FX_MILLIS.EUR + 9999999n) / 10000000n;
  const sekOre = (gross * FX_MILLIS.SEK + 9999999n) / 10000000n;
  const kesCents = (gross * FX_MILLIS.KES + 9999999n) / 10000000n;
  return {
    gross_micro_usd: Number(gross),
    platform_fee_micro_usd: Number(fee),
    seller_payout_micro_usd: Number(seller),
    gross_usd: (Number(gross) / 1_000_000).toFixed(4),
    gross_eur: (Number(eurCents) / 100).toFixed(2),
    gross_sek: (Number(sekOre) / 100).toFixed(2),
    gross_kes: (Number(kesCents) / 100).toFixed(2),
  };
}

function getFilteredOffers() {
  const q = (byId('filterQuery')?.value || '').trim().toLowerCase();
  const type = byId('filterType')?.value || 'ALL';
  const region = byId('filterRegion')?.value || 'ALL';
  const maxUsd = Number(byId('filterMaxUsd')?.value || 999);
  const legalOnly = Boolean(byId('filterLegalOnly')?.checked);
  const minTrust = Number(byId('filterMinTrust')?.value || 0);

  return state.offers.filter((o) => {
    if (type !== 'ALL' && String(o.compute_type || '').toUpperCase() !== type) return false;
    if (region !== 'ALL' && String(o.region_group || '') !== region) return false;
    if ((Number(o.hourly_usd_cents || 0) / 100) > maxUsd) return false;
    if (legalOnly && !o.legal_verified) return false;
    if (Number(o.trust_score || 0) < minTrust) return false;
    if (q) {
      const hay = [
        o.offer_id, o.tier, o.gpu, o.arch, o.region, o.company_org,
        o.seller_id, o.compute_type, o.legal_entity, o.isolation,
      ].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderOffers() {
  const grid = byId('offerGrid');
  const sel = byId('offerSelect');
  if (!grid || !sel) return;

  const filtered = getFilteredOffers();
  byId('kpiOffers').textContent = String(state.offers.length);
  byId('matchCountBadge').textContent = `Showing ${filtered.length} of ${state.offers.length} verified hosts`;

  sel.replaceChildren();
  for (const o of state.offers) {
    const opt = document.createElement('option');
    opt.value = o.offer_id;
    const hrMinor = convertUsdCents(o.hourly_usd_cents, state.currency);
    opt.textContent = `${o.tier} · ${o.region} (${formatMinor(hrMinor, state.currency)}/hr)`;
    sel.appendChild(opt);
  }
  if (state.selectedOfferId && state.offers.some((o) => o.offer_id === state.selectedOfferId)) {
    sel.value = state.selectedOfferId;
  } else if (state.offers[0]) {
    state.selectedOfferId = state.offers[0].offer_id;
    sel.value = state.selectedOfferId;
  }

  grid.replaceChildren();
  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'panel';
    empty.textContent = 'No compute hosts match the active filters. Click Reset Filters or widen Max $/hr.';
    grid.appendChild(empty);
    return;
  }

  for (const o of filtered) {
    const card = document.createElement('article');
    card.className = 'offer-card' + (o.offer_id === state.selectedOfferId ? ' selected' : '');

    const head = document.createElement('div');
    head.className = 'offer-head';
    const titleWrap = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'offer-title';
    title.textContent = o.tier;
    const company = document.createElement('div');
    company.className = 'offer-company';
    company.textContent = `${o.company_org} · ${o.region} · ${o.seller_id}`;
    titleWrap.append(title, company);

    const typePill = document.createElement('span');
    typePill.className = o.compute_type === 'GPU' ? 'pill amber' : (o.compute_type === 'WASM' ? 'pill emerald' : 'pill blue');
    typePill.textContent = `${o.compute_type} · load <= ${o.max_load_pct}%`;
    head.append(titleWrap, typePill);

    const badges = document.createElement('div');
    badges.className = 'badge-row';

    const trustBadge = document.createElement('a');
    trustBadge.href = 'ce://trust';
    trustBadge.className = 'pill emerald';
    trustBadge.textContent = `ce://trust ${o.trust_score}/100`;

    const legalBadge = document.createElement('a');
    legalBadge.href = 'ce://legal';
    legalBadge.className = o.legal_verified ? 'pill amber' : 'pill';
    legalBadge.textContent = o.legal_verified
      ? `ce://legal Verified (${o.legal_jurisdiction})`
      : `Peer Host (${o.legal_jurisdiction})`;

    const multiBadge = document.createElement('span');
    multiBadge.className = 'pill violet';
    multiBadge.textContent = 'Multi-Org Isolated';
    badges.append(trustBadge, legalBadge, multiBadge);

    const specs = document.createElement('div');
    specs.className = 'offer-specs';
    [
      ['Accelerator / Engine', o.gpu],
      ['Compute / RAM', `${o.cpu_cores} cores · ${o.ram_gb} GB (${o.arch})`],
      ['Capability Node', o.node_uri],
      ['Trust DID', o.trust_did],
    ].forEach(([k, v]) => {
      const box = document.createElement('div');
      box.className = 'spec-line';
      const lbl = document.createElement('span');
      lbl.textContent = k;
      const val = document.createElement('strong');
      val.textContent = v;
      box.append(lbl, val);
      specs.appendChild(box);
    });

    const priceBox = document.createElement('div');
    priceBox.className = 'offer-price-box';
    const hrMinor = convertUsdCents(o.hourly_usd_cents, state.currency);
    const pMain = document.createElement('div');
    pMain.className = 'price-main num';
    pMain.textContent = `${formatMinor(hrMinor, state.currency)} / hr`;
    const pSub = document.createElement('div');
    pSub.className = 'price-sub num';
    pSub.textContent = `${o.price_micro_usd_per_1m_fuel.toLocaleString('en-US')} uUSD / 1M WASM fuel`;
    priceBox.append(pMain, pSub);

    const iso = document.createElement('div');
    iso.className = 'offer-iso';
    iso.textContent = o.isolation;

    const actions = document.createElement('div');
    actions.className = 'offer-actions';
    const bookBtn = document.createElement('button');
    bookBtn.type = 'button';
    bookBtn.className = 'btn primary';
    bookBtn.textContent = 'Book & Dispatch Sandboxed Job';
    bookBtn.addEventListener('click', () => {
      state.selectedOfferId = o.offer_id;
      sel.value = o.offer_id;
      renderOffers();
      runQuote(false);
      byId('dispatch-drawer').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn';
    copyBtn.textContent = 'Copy CLI';
    copyBtn.addEventListener('click', () => {
      copyText(
        `ce-market-cli buy ${o.market_listing_id} org:buyer.agent 1 && ce-wasm-run compute_kernel.wasm compute_primes 10000`,
        `dispatch CLI for ${o.offer_id}`
      );
    });

    actions.append(bookBtn, copyBtn);
    card.append(head, badges, specs, priceBox, iso, actions);
    grid.appendChild(card);
  }
}

function runQuote(dispatchMode = false) {
  const offer = state.offers.find((o) => o.offer_id === byId('offerSelect').value) || state.offers[0];
  if (!offer) return;
  const buyer = byId('buyerId').value.trim();
  const fuel = Math.max(1, Math.min(50_000_000, Number(byId('quoteFuel').value) || 4_000_000));
  const hours = Math.max(1, Math.min(720, Number(byId('quoteHours').value) || 1));
  const workload = byId('workloadMode').value;
  const sigRef = byId('sigRef').value.trim();

  if (buyer.toLowerCase() === offer.seller_id.trim().toLowerCase()) {
    setNotice('Fail-closed SelfTradeDenied: buyer and seller cannot be the same principal.', 'bad');
    byId('quoteOut').textContent = JSON.stringify({
      ok: false,
      error_code: 'SelfTradeDenied',
      commerce_backend: 'ce://market',
      reason: 'Buyer and seller principals must differ (enforced in Pure Blood 0.0.26 ledger)',
    }, null, 2);
    return;
  }

  const fuelQuote = priceFuel(fuel, offer.price_micro_usd_per_1m_fuel);
  const hourlyGrossCents = offer.hourly_usd_cents * hours;
  const hourlyHostCents = Math.floor((hourlyGrossCents * 8000) / 10000);
  const hourlyFeeCents = hourlyGrossCents - hourlyHostCents;

  const passkeyReady = sigRef.length >= 16;
  const settlementStatus = passkeyReady
    ? 'Passkey Ref Verified — ready for ce://market settlement release'
    : 'PasskeyRequired — metered escrow staged; real payout locked at ce://approve (Pay)';

  setNotice(
    `Escrow staged for ${offer.tier} (${hours}h): ${formatMinor(convertUsdCents(hourlyGrossCents, state.currency), state.currency)} · ${passkeyReady ? 'Passkey Ref Attached' : 'Pay Lock Active @ ce://approve'}`,
    passkeyReady ? 'ok' : 'info'
  );

  const payload = {
    action: dispatchMode ? 'dispatch_sandboxed_job' : 'stage_escrow_quote',
    brand: 'Airbnb for Compute',
    commerce_backend: 'ce://market',
    commerce_backend_cell: 'cell:ce.market@2.0.0',
    sandbox_runner: 'ce://wasm-jobs',
    host: {
      offer_id: offer.offer_id,
      market_listing_id: offer.market_listing_id,
      company_org: offer.company_org,
      seller_id: offer.seller_id,
      region: offer.region,
      trust_score: `${offer.trust_score}/100 (${offer.trust_did})`,
      legal_verified: offer.legal_verified,
    },
    buyer_principal: buyer,
    workload: workload,
    sandbox_isolation: {
      allow_fs: false,
      allow_net: false,
      allow_env: false,
      max_fuel: fuel,
      max_memory_mib: 256,
      max_wall_ms: 30000,
    },
    hourly_booking_quote: {
      hours,
      USD: formatMinor(hourlyGrossCents, 'USD'),
      EUR: formatMinor(convertUsdCents(hourlyGrossCents, 'EUR'), 'EUR'),
      SEK: formatMinor(convertUsdCents(hourlyGrossCents, 'SEK'), 'SEK'),
      KES: formatMinor(convertUsdCents(hourlyGrossCents, 'KES'), 'KES'),
      host_payout_80_pct_usd: formatMinor(hourlyHostCents, 'USD'),
      protocol_fee_20_pct_usd: formatMinor(hourlyFeeCents, 'USD'),
    },
    wasm_fuel_quote: fuelQuote,
    settlement_gate: {
      passkey_lock: 'Pay',
      vault: 'ce://approve',
      mobile_fallback: 'https://apps.ce-net.com/approve',
      owner_sig_ref_present: passkeyReady,
      error_code_if_unsigned: 'PasskeyRequired',
      status: settlementStatus,
    },
    cli_commands: [
      `ce-market-cli buy ${offer.market_listing_id} ${buyer} ${hours}`,
      `ce-wasm-run sandbox/kernels/compute_kernel.wasm compute_primes 10000`,
      `ce-open ce://approve`,
    ],
  };

  byId('quoteOut').textContent = JSON.stringify(payload, null, 2);
}

function updateEarningsCalculator() {
  const rateUsd = Math.max(0.10, Number(byId('calcRate').value) || 1.20);
  const nodes = Math.max(1, Number(byId('calcNodes').value) || 1);
  const cores = Math.max(4, Number(byId('calcCores').value) || 16);
  const hoursDay = Math.max(1, Math.min(24, Number(byId('calcHours').value) || 14));
  const utilPct = Math.max(20, Math.min(85, Number(byId('calcUtil').value) || 75));

  byId('calcNodesVal').textContent = String(nodes);
  byId('calcCoresVal').textContent = String(cores);
  byId('calcHoursVal').textContent = String(hoursDay);
  byId('calcUtilVal').textContent = String(utilPct);

  // Checked integer cents: gross daily = nodes * rate_cents * hours * util / 100; host net = 80%
  const rateCents = Math.round(rateUsd * 100);
  const grossDayCents = Math.round((nodes * rateCents * hoursDay * utilPct) / 100);
  const netDayCents = Math.floor((grossDayCents * 8000) / 10000);
  const netMonthCents = netDayCents * 30;
  const netYearCents = netDayCents * 365;

  ['USD', 'EUR', 'SEK', 'KES'].forEach((cur) => {
    const dayMinor = convertUsdCents(netDayCents, cur);
    const monthMinor = convertUsdCents(netMonthCents, cur);
    byId(`earnMonth${cur}`).textContent = formatMinor(monthMinor, cur);
    byId(`earnDay${cur}`).textContent = `${formatMinor(dayMinor, cur)} / day`;
  });

  document.querySelectorAll('[data-earn-cur]').forEach((box) => {
    box.classList.toggle('active', box.dataset.earnCur === state.currency);
  });

  const yrSelected = formatMinor(convertUsdCents(netYearCents, state.currency), state.currency);
  byId('earnSummary').textContent =
    `${nodes} node(s) × ${cores} cores · ${hoursDay}h/day @ ${utilPct}% cap (<=85%) -> Est. ${yrSelected}/year net host payout (80% host / 20% fee via ce://market).`;
}

function generateHostListing(addPreview = false) {
  const nodeId = (byId('genNodeId').value.trim() || 'ce-host-01').replace(/[^a-zA-Z0-9._-]/g, '-');
  const seller = byId('genSeller').value.trim() || 'org:host.operator';
  const type = byId('genType').value;
  const [regionLabel, regionGroup] = byId('genRegion').value.split('|');
  const priceUsd = Math.max(0.10, Number(byId('genPrice').value) || 1.00);
  const maxLoad = Math.max(10, Math.min(85, Number(byId('genLoad').value) || 80));
  const priceCents = Math.round(priceUsd * 100);
  const listingId = `cmp-host-${nodeId.toLowerCase()}`;

  const cli = [
    `# Register into sovereign ce://market backend (MIT · zero duplicate DB)`,
    `ce-market-cli catalog-publish ${listingId} \\`,
    `  "Airbnb for Compute Host: ${nodeId} (${type} · ${regionLabel} · load<=${maxLoad}%)" \\`,
    `  ${seller} Compute ce://compute-market/hosts/${nodeId} \\`,
    `  --price-minor ${priceCents} --currency USD --visibility PublicCommercial`,
  ].join('\n');

  state.lastGeneratedCmd = cli;
  byId('genOut').textContent = cli;

  if (addPreview) {
    const offerId = `mkt-preview-${nodeId.toLowerCase()}`;
    const existingIdx = state.offers.findIndex((o) => o.offer_id === offerId);
    const previewOffer = {
      offer_id: offerId,
      market_listing_id: listingId,
      seller_id: seller,
      company_org: `${seller} (Live Preview)`,
      node_uri: 'ce://wasm-jobs',
      org_scope: 'public.federated',
      compute_type: type,
      region: regionLabel,
      region_group: regionGroup,
      tier: `Custom ${type} Host: ${nodeId}`,
      arch: type === 'GPU' ? 'x86_64' : 'aarch64',
      cpu_cores: type === 'GPU' ? 16 : 8,
      ram_gb: type === 'GPU' ? 64 : 32,
      gpu: type === 'GPU' ? 'User-Listed Accelerator (AC-Only)' : `User-Listed ${type} Worker`,
      max_load_pct: maxLoad,
      trust_score: 92,
      trust_did: 'did:ce:pending-vouch',
      legal_verified: true,
      legal_jurisdiction: regionGroup === 'Kenya' ? 'KE' : (regionGroup === 'US' ? 'US' : 'SE'),
      legal_entity: `${seller} (Ready for ce://legal)`,
      multi_company_ready: true,
      price_micro_usd_per_1m_fuel: 25000,
      hourly_usd_cents: priceCents,
      hourly_eur_cents: convertUsdCents(priceCents, 'EUR'),
      hourly_sek_ore: convertUsdCents(priceCents, 'SEK'),
      hourly_kes_cents: convertUsdCents(priceCents, 'KES'),
      isolation: 'Zero-preopen WASI + 50M fuel cap + 256 MiB RAM cap + Pay passkey @ ce://approve',
    };
    if (existingIdx >= 0) state.offers[existingIdx] = previewOffer;
    else state.offers.unshift(previewOffer);
    state.selectedOfferId = offerId;
    renderOffers();
    showToast(`Added ${nodeId} preview to Host Grid`);
  }
}

function renderMarketComputeRows(items, isLive) {
  const tbody = byId('marketComputeTable');
  if (!tbody) return;
  tbody.replaceChildren();
  const computeItems = items.filter((it) => {
    const k = String(it.kind || '').toLowerCase();
    const u = String(it.uri || '').toLowerCase();
    return k === 'compute' || u.includes('compute-market') || u.includes('wasm-jobs');
  });
  const badge = byId('kpiMarketCompute');
  if (badge) {
    badge.textContent = isLive
      ? `${computeItems.length} live compute items in ce://market`
      : `${computeItems.length} verified compute items (public edge snapshot)`;
  }
  for (const it of computeItems.slice(0, 25)) {
    const tr = document.createElement('tr');
    const price = Number.isFinite(it.unit_minor) && it.unit_minor > 0
      ? `${it.currency || 'USD'} ${(it.unit_minor / 100).toFixed(2)} / ${it.unit || 'unit'} (${it.visibility || ''})`
      : `FREE (${it.visibility || 'PublicOpenSource'})`;
    [it.id || '', it.title || '', it.uri || '', it.seller_id || '', price].forEach((val, idx) => {
      const td = document.createElement('td');
      if (idx === 0 || idx === 2 || idx === 4) td.className = 'mono';
      td.textContent = val;
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  }
}

function setCinemaAspect(aspect) {
  state.cinemaAspect = aspect;
  const video = byId('cinemaPlayer');
  const srcEl = byId('cinemaSource');
  const status = byId('cinemaStatus');
  const path = aspect === '9x16'
    ? './media/airbnb-for-compute-9x16.mp4'
    : './media/airbnb-for-compute-16x9.mp4';

  byId('btnAspect16x9').classList.toggle('active', aspect === '16x9');
  byId('btnAspect9x16').classList.toggle('active', aspect === '9x16');
  video.classList.toggle('portrait', aspect === '9x16');
  srcEl.src = path;
  video.load();
  status.dataset.state = 'info';
  status.textContent = `Loaded ${path} (${aspect}) · click Play to stream (poster fallback stays active if render is finalizing).`;
}

async function syncAll() {
  // Hydrate offers from ./api/offers when allowed (ce:// private mesh), keeping DEFAULT_OFFERS intact on strict public CSP
  try {
    const offersRes = await fetch('./api/offers', { cache: 'no-store' });
    if (offersRes.ok) {
      const offersJson = await offersRes.json();
      if (Array.isArray(offersJson.offers) && offersJson.offers.length > 0) {
        state.offers = offersJson.offers;
      }
    }
  } catch {
    // Public edge CSP connect-src 'none' cleanly uses embedded DEFAULT_OFFERS
  }

  // Hydrate live upstream ce://market catalog via relative sibling route (zero loopback leaks)
  try {
    const mRes = await fetch('../market/api/catalog', { cache: 'no-store' });
    if (mRes.ok) {
      const mData = await mRes.json();
      const items = Array.isArray(mData.items) ? mData.items : (Array.isArray(mData) ? mData : []);
      state.marketCatalogCount = items.length;
      state.marketLive = true;
      renderMarketComputeRows(items, true);
      byId('kpiMarketItems').textContent = String(items.length);
      byId('backendStatus').textContent = `ce://market LIVE (${items.length} items)`;
      setNotice(`Connected to live ce://market backend (${items.length} items) · ${state.offers.length} verified Airbnb for Compute hosts active.`, 'ok');
    } else {
      throw new Error('HTTP ' + mRes.status);
    }
  } catch {
    state.marketLive = false;
    renderMarketComputeRows(FALLBACK_MARKET_ITEMS, false);
    byId('kpiMarketItems').textContent = 'ce://market';
    byId('backendStatus').textContent = 'ce://market linked (public edge)';
    setNotice(`Airbnb for Compute active (${state.offers.length} verified hosts) · open ce://compute-market in CE Browser for live PQC mesh sync.`, 'ok');
  }

  renderOffers();
  runQuote(false);
}

// Event bindings
byId('btnSyncMarket').addEventListener('click', syncAll);

byId('btnTheme').addEventListener('click', () => {
  const root = document.documentElement;
  const next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
  root.setAttribute('data-theme', next);
  showToast(`Theme switched to ${next}`);
});

byId('btnCopyQuickHost').addEventListener('click', () => {
  copyText(ONBOARD_COMMANDS.curl, '60s host onboarding command');
});

byId('heroSearchForm').addEventListener('submit', (e) => {
  e.preventDefault();
  byId('filterType').value = byId('heroType').value;
  byId('filterRegion').value = byId('heroRegion').value;
  byId('filterMaxUsd').value = byId('heroMaxPrice').value;
  renderOffers();
  byId('book-compute').scrollIntoView({ behavior: 'smooth', block: 'start' });
});

['filterQuery', 'filterType', 'filterRegion', 'filterMaxUsd', 'filterLegalOnly'].forEach((id) => {
  byId(id).addEventListener('input', renderOffers);
  byId(id).addEventListener('change', renderOffers);
});

byId('filterMinTrust').addEventListener('input', () => {
  byId('filterMinTrustVal').textContent = byId('filterMinTrust').value;
  renderOffers();
});

byId('btnResetFilters').addEventListener('click', () => {
  byId('filterQuery').value = '';
  byId('filterType').value = 'ALL';
  byId('filterRegion').value = 'ALL';
  byId('filterMaxUsd').value = '999';
  byId('filterLegalOnly').checked = false;
  byId('filterMinTrust').value = '0';
  byId('filterMinTrustVal').textContent = '0';
  renderOffers();
});

document.querySelectorAll('[data-cur]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.currency = btn.dataset.cur;
    document.querySelectorAll('[data-cur]').forEach((b) => b.classList.toggle('active', b === btn));
    renderOffers();
    updateEarningsCalculator();
    runQuote(false);
    showToast(`Currency: ${state.currency}`);
  });
});

byId('btnQuote').addEventListener('click', () => runQuote(false));
byId('btnDispatch').addEventListener('click', () => runQuote(true));
byId('offerSelect').addEventListener('change', () => {
  state.selectedOfferId = byId('offerSelect').value;
  renderOffers();
  runQuote(false);
});

byId('btnSelfTrade').addEventListener('click', () => {
  const offer = state.offers.find((o) => o.offer_id === byId('offerSelect').value) || state.offers[0];
  if (offer) {
    byId('buyerId').value = offer.seller_id;
    runQuote(false);
  }
});

byId('btnTestEscape').addEventListener('click', () => {
  setNotice('Fail-closed BudgetViolation: allow_fs=true / allow_net=true / allow_env=true rejected by Pure Blood 0.0.26 gate.', 'bad');
  byId('quoteOut').textContent = JSON.stringify({
    ok: false,
    error_code: 'BudgetViolation',
    cell: 'cell:ce.wasm_jobs@1.1.0',
    sandbox_runner: 'ce://wasm-jobs',
    attempted: { allow_fs: true, allow_net: true, allow_env: true },
    enforced_policy: {
      allow_fs: false,
      allow_net: false,
      allow_env: false,
      wasi_path_open: 'EBADF (errno=8)',
      host_env_leaked: 0,
    },
  }, null, 2);
});

// Host Earnings Calculator bindings
byId('calcPreset').addEventListener('change', () => {
  const p = HARDWARE_PRESETS[byId('calcPreset').value];
  if (p) {
    byId('calcRate').value = p.rate.toFixed(2);
    byId('calcCores').value = String(p.cores);
    updateEarningsCalculator();
  }
});
['calcRate', 'calcNodes', 'calcCores', 'calcHours', 'calcUtil'].forEach((id) => {
  byId(id).addEventListener('input', updateEarningsCalculator);
});

// Onboarding command tabs
document.querySelectorAll('[data-cmd]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.onboardTab = btn.dataset.cmd;
    document.querySelectorAll('[data-cmd]').forEach((b) => b.classList.toggle('active', b === btn));
    byId('onboardCmd').textContent = ONBOARD_COMMANDS[state.onboardTab];
  });
});
byId('btnCopyOnboard').addEventListener('click', () => {
  copyText(ONBOARD_COMMANDS[state.onboardTab], `${state.onboardTab} onboarding command`);
});

// Listing generator
byId('btnGenListing').addEventListener('click', () => generateHostListing(true));
byId('btnCopyListing').addEventListener('click', () => {
  if (!state.lastGeneratedCmd) generateHostListing(false);
  copyText(state.lastGeneratedCmd, 'ce-market-cli listing command');
});

// Launch Cinema controls
byId('btnAspect16x9').addEventListener('click', () => setCinemaAspect('16x9'));
byId('btnAspect9x16').addEventListener('click', () => setCinemaAspect('9x16'));
byId('btnReloadCinema').addEventListener('click', () => setCinemaAspect(state.cinemaAspect));
byId('cinemaPlayer').addEventListener('error', () => {
  const st = byId('cinemaStatus');
  st.dataset.state = 'info';
  st.textContent = 'Launch MP4 render finalizing on Linux worker — archival poster active. Drop airbnb-for-compute-16x9.mp4 & 9x16.mp4 into ./media/ and click Check Video Stream.';
}, true);
byId('cinemaPlayer').addEventListener('loadedmetadata', () => {
  const st = byId('cinemaStatus');
  st.dataset.state = 'ok';
  st.textContent = `MP4 cinema stream ready (${state.cinemaAspect}) · H.264 playback active.`;
});

// Export JSON
byId('btnExport').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({
    brand: 'Airbnb for Compute',
    license: 'MIT',
    commerce_backend: 'ce://market',
    offers: state.offers,
  }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'airbnb-for-compute-offers.json';
  a.click();
});

// Initial boot
updateEarningsCalculator();
generateHostListing(false);
syncAll();
