(() => {
  // Condicional para navegadores sin soporte nativo de Popover API
  if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
    const polyfill = document.createElement("script");
    polyfill.type = "module";
    polyfill.src = "https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js";
    document.head.appendChild(polyfill);
  }

const liveAnnouncer = document.getElementById("live-announcer");
const toastRegion = document.getElementById("toast-region");
const motionReducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

function announce(message) {
  if (!liveAnnouncer) return;
  liveAnnouncer.textContent = "";
  window.setTimeout(() => {
    liveAnnouncer.textContent = message;
  }, 20);
}

// Toast discreto con pausa invisible cuando la pestaña está oculta (Sonner pattern)
function showToast(message, durationMs = 2600) {
  if (!toastRegion) return;
  const toast = document.createElement("div");
  toast.className = "toast-item";
  toast.textContent = message;
  toastRegion.replaceChildren(toast);

  if (!motionReducedQuery.matches) {
    window.requestAnimationFrame(() => {
      toast.classList.add("is-visible");
    });
  } else {
    toast.classList.add("is-visible");
  }

  let remaining = durationMs;
  let startedAt = Date.now();
  let timerId = 0;

  const dismiss = () => {
    document.removeEventListener("visibilitychange", onVisibility);
    toast.classList.remove("is-visible");
    window.setTimeout(() => {
      toast.remove();
    }, motionReducedQuery.matches ? 0 : 180);
  };

  const startTimer = () => {
    startedAt = Date.now();
    timerId = window.setTimeout(dismiss, remaining);
  };

  const onVisibility = () => {
    if (document.hidden) {
      window.clearTimeout(timerId);
      remaining = Math.max(400, remaining - (Date.now() - startedAt));
    } else {
      startTimer();
    }
  };

  document.addEventListener("visibilitychange", onVisibility);
  if (!document.hidden) startTimer();
}

/* ==========================================================================
   1. Navegación responsive basada en medición real (modern-web-guidance)
   ========================================================================== */

const siteHeader = document.getElementById("site-header");
const headerInner = siteHeader?.querySelector(".header-inner");
const siteMenu = document.getElementById("site-menu");

if (siteHeader && headerInner && siteMenu) {
  let lastHeaderWidth = 0;
  let isCurrentlyWide = false;
  let measureRaf = 0;

  const updateNavigationLayout = (force = false) => {
    const currentWidth = headerInner.getBoundingClientRect().width;
    if (!force && !isCurrentlyWide && currentWidth <= lastHeaderWidth) {
      lastHeaderWidth = currentWidth;
      return;
    }
    lastHeaderWidth = currentWidth;

    const wasOpen =
      !isCurrentlyWide && siteMenu.matches(":popover-open");

    siteHeader.classList.add("is-measuring", "is-wide");
    siteMenu.removeAttribute("popover");

    const fitsInline = headerInner.scrollWidth <= headerInner.clientWidth + 1;
    isCurrentlyWide = fitsInline;

    if (fitsInline) {
      siteHeader.classList.add("is-wide");
      siteMenu.removeAttribute("popover");
    } else {
      siteHeader.classList.remove("is-wide");
      siteMenu.setAttribute("popover", "auto");
      if (wasOpen && typeof siteMenu.showPopover === "function") {
        try {
          siteMenu.showPopover();
        } catch {
          // Ignorar si ya está abierto o en transición
        }
      }
    }

    window.cancelAnimationFrame(measureRaf);
    measureRaf = window.requestAnimationFrame(() => {
      siteHeader.classList.remove("is-measuring");
    });
  };

  const navObserver = new ResizeObserver(() => updateNavigationLayout(false));
  navObserver.observe(siteHeader);
  navObserver.observe(siteMenu);

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => updateNavigationLayout(true));
  }
  updateNavigationLayout(true);

  // Cerrar el popover al seleccionar un enlace o acción en modo colapsado
  siteMenu.addEventListener("click", (event) => {
    const target = event.target.closest("a, button");
    if (!target || isCurrentlyWide) return;
    if (typeof siteMenu.hidePopover === "function" && siteMenu.matches(":popover-open")) {
      siteMenu.hidePopover();
    }
  });

  // Resaltar sección activa con aria-current="page"
  const navLinks = Array.from(siteMenu.querySelectorAll('a[href^="#"]'));
  const sectionTargets = navLinks
    .map((link) => {
      const id = link.getAttribute("href")?.slice(1);
      const section = id ? document.getElementById(id) : null;
      return section ? { link, section } : null;
    })
    .filter(Boolean);

  if (sectionTargets.length > 0 && "IntersectionObserver" in window) {
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length === 0) return;

        const topSection = visible[0].target;
        for (const item of sectionTargets) {
          if (item.section === topSection) {
            item.link.setAttribute("aria-current", "page");
          } else {
            item.link.removeAttribute("aria-current");
          }
        }
      },
      { rootMargin: "-28% 0px -58% 0px", threshold: [0.05, 0.25, 0.5] }
    );

    for (const item of sectionTargets) {
      sectionObserver.observe(item.section);
    }
  }
}

/* ==========================================================================
   2. Monitor neurofisiológico en <canvas> (PESS, PEM, EMG)
   ========================================================================== */

const monitorCanvas = document.getElementById("neuro-monitor");
const toggleMonitorBtn = document.getElementById("toggle-monitor");
const monitorStatus = document.getElementById("monitor-status");

if (monitorCanvas && toggleMonitorBtn && monitorStatus) {
  const ctx = monitorCanvas.getContext("2d");
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let isRunning = !prefersReducedMotion.matches;
  let phase = 0;
  let rafId = 0;
  let lastTimestamp = 0;

  const syncMonitorUI = () => {
    if (isRunning) {
      monitorStatus.classList.remove("is-paused");
      monitorStatus.textContent = "Activo";
      toggleMonitorBtn.textContent = "Pausar trazado";
    } else {
      monitorStatus.classList.add("is-paused");
      monitorStatus.textContent = "En pausa";
      toggleMonitorBtn.textContent = "Reanudar trazado";
    }
  };

  // Formas de onda fisiológicamente plausibles para cada modalidad
  const pessWave = (u) => {
    // Complejo cortical N20/P25 periódico con línea basal serena
    const cycle = ((u % 1) + 1) % 1;
    const n20 = -1.15 * Math.exp(-Math.pow((cycle - 0.24) / 0.032, 2));
    const p25 = 0.95 * Math.exp(-Math.pow((cycle - 0.31) / 0.038, 2));
    const n35 = -0.35 * Math.exp(-Math.pow((cycle - 0.41) / 0.048, 2));
    return (n20 + p25 + n35) * 11 + Math.sin(u * Math.PI * 4) * 0.7;
  };

  const pemWave = (u) => {
    // Potencial evocado motor polifásico en ráfagas limpias
    const cycle = ((u % 1) + 1) % 1;
    const env = Math.exp(-Math.pow((cycle - 0.52) / 0.055, 2));
    const burst = Math.sin((cycle - 0.52) * 95) * env * 13;
    return burst + Math.sin(u * Math.PI * 2) * 0.5;
  };

  const emgWave = (u) => {
    // EMG libre de base tranquila sin descargas neurotónicas anómalas
    return (
      Math.sin(u * 29) * 1.1 +
      Math.sin(u * 67 + 1.4) * 0.75 +
      Math.sin(u * 113 + 0.6) * 0.45
    );
  };

  const drawFrame = () => {
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = monitorCanvas.getBoundingClientRect();
    const width = Math.max(300, Math.round(rect.width));
    const height = Math.max(112, Math.round(rect.height));

    if (monitorCanvas.width !== width * dpr || monitorCanvas.height !== height * dpr) {
      monitorCanvas.width = width * dpr;
      monitorCanvas.height = height * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Fondo oscuro clínico
    ctx.fillStyle = "#0b243b";
    ctx.fillRect(0, 0, width, height);

    // Grilla calibrada discreta
    ctx.strokeStyle = "rgba(127, 200, 232, 0.11)";
    ctx.lineWidth = 1;
    const cols = 10;
    const rows = 6;
    for (let i = 1; i < cols; i += 1) {
      const x = Math.round((width / cols) * i) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let j = 1; j < rows; j += 1) {
      const y = Math.round((height / rows) * j) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const channels = [
      { y: height * 0.24, color: "#7FC8E8", fn: pessWave, freq: 2.3 },
      { y: height * 0.54, color: "#A4CAE9", fn: pemWave, freq: 1.7 },
      { y: height * 0.82, color: "#3E8CC0", fn: emgWave, freq: 1.4 }
    ];

    for (const ch of channels) {
      ctx.strokeStyle = ch.color;
      ctx.lineWidth = 1.6;
      ctx.lineJoin = "round";
      ctx.beginPath();

      const steps = Math.max(160, Math.floor(width / 2));
      for (let i = 0; i <= steps; i += 1) {
        const px = (i / steps) * width;
        const u = (i / steps) * ch.freq - phase * 0.35;
        const py = ch.y + ch.fn(u);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    ctx.restore();
  };

  const loop = (timestamp) => {
    if (!isRunning || document.hidden) return;
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;
    phase += dt;
    drawFrame();
    rafId = window.requestAnimationFrame(loop);
  };

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      window.cancelAnimationFrame(rafId);
    } else if (isRunning) {
      lastTimestamp = 0;
      rafId = window.requestAnimationFrame(loop);
    }
  });

  toggleMonitorBtn.addEventListener("click", () => {
    isRunning = !isRunning;
    lastTimestamp = 0;
    syncMonitorUI();
    if (isRunning) {
      rafId = window.requestAnimationFrame(loop);
      announce("Trazado neurofisiológico reanudado");
    } else {
      window.cancelAnimationFrame(rafId);
      drawFrame();
      announce("Trazado neurofisiológico en pausa");
    }
  });

  prefersReducedMotion.addEventListener("change", (event) => {
    if (event.matches) {
      isRunning = false;
      window.cancelAnimationFrame(rafId);
      syncMonitorUI();
      drawFrame();
    }
  });

  syncMonitorUI();
  drawFrame();
  if (isRunning) {
    rafId = window.requestAnimationFrame(loop);
  }

  const canvasResizeObserver = new ResizeObserver(() => drawFrame());
  canvasResizeObserver.observe(monitorCanvas);
}

/* ==========================================================================
   3. Selector interactivo de sedes y socios fundadores
   ========================================================================== */

const HUB_DATA = {
  leon: {
    stateId: "gua",
    city: "León, Guanajuato",
    region: "Cobertura Bajío y Centro del país",
    role: "Presidente del Consejo",
    doctor: "Dr. Eleazar Reynaldo Olvera Meza",
    summary:
      "Médico especialista en neurofisiología clínica. Coordina atención intraoperatoria y estudios de electrodiagnóstico desde León hacia hospitales del Bajío y centro de México.",
    cta: "Coordinar en León",
    routes: ["guadalajara-leon", "leon-merida"]
  },
  guadalajara: {
    stateId: "jal",
    city: "Guadalajara, Jalisco",
    region: "Cobertura Occidente del país",
    role: "Secretario del Consejo",
    doctor: "Dr. Abraham Sprague Castro",
    summary:
      "Médico especialista en neurofisiología clínica. Encabeza la cobertura quirúrgica y de electrodiagnóstico en Guadalajara y la región occidente de México.",
    cta: "Coordinar en Guadalajara",
    routes: ["guadalajara-leon", "guadalajara-merida"]
  },
  merida: {
    stateId: "yuc",
    city: "Mérida, Yucatán",
    region: "Oficinas matriz · Península, Sureste y cobertura nacional",
    role: "Tesorero del Consejo",
    doctor: "Dr. Roberto Carlos Pech Argüelles",
    summary:
      "Médico especialista en neurofisiología clínica en las oficinas matriz de Neurosafe (Calle 33-A #472 / 472-F, Centro, 97000 Mérida, Yuc.). Coordina procedimientos en Yucatán y traslados en toda la República.",
    cta: "Coordinar en Mérida",
    routes: ["leon-merida", "guadalajara-merida"]
  }
};

const hubDetailEl = document.getElementById("hub-detail");
const hubCityEl = document.getElementById("hub-city");
const hubRegionEl = document.getElementById("hub-region");
const hubRoleEl = document.getElementById("hub-role");
const hubDoctorEl = document.getElementById("hub-doctor");
const hubSummaryEl = document.getElementById("hub-summary");
const hubCtaEl = document.getElementById("hub-cta");

const mapNodes = Array.from(document.querySelectorAll(".map-node[data-hub]"));
const mapStates = Array.from(document.querySelectorAll(".map-land-hub[data-state]"));
const founderCards = Array.from(document.querySelectorAll(".founder-card[data-hub]"));
const conductionLines = Array.from(document.querySelectorAll(".conduction-line[data-route]"));
let hubSwitchTimer = 0;

function applyHubContent(data) {
  if (hubCityEl) hubCityEl.textContent = data.city;
  if (hubRegionEl) hubRegionEl.textContent = data.region;
  if (hubRoleEl) hubRoleEl.textContent = data.role;
  if (hubDoctorEl) hubDoctorEl.textContent = data.doctor;
  if (hubSummaryEl) hubSummaryEl.textContent = data.summary;
  if (hubCtaEl) {
    hubCtaEl.textContent = data.cta;
    hubCtaEl.dataset.city = data.city;
  }
}

function selectHub(hubKey, shouldAnnounce = true, instant = false) {
  const data = HUB_DATA[hubKey];
  if (!data) return;

  for (const node of mapNodes) {
    const active = node.dataset.hub === hubKey;
    node.classList.toggle("is-active", active);
    node.setAttribute("aria-pressed", String(active));
  }

  for (const state of mapStates) {
    state.classList.toggle("is-active-state", state.dataset.state === data.stateId);
  }

  for (const card of founderCards) {
    const active = card.dataset.hub === hubKey;
    card.classList.toggle("is-active", active);
    card.setAttribute("aria-pressed", String(active));
  }

  for (const line of conductionLines) {
    const highlighted = data.routes.includes(line.dataset.route || "");
    line.classList.toggle("is-highlighted", highlighted);
  }

  window.clearTimeout(hubSwitchTimer);
  if (instant || motionReducedQuery.matches || !hubDetailEl) {
    hubDetailEl?.classList.remove("is-switching");
    applyHubContent(data);
  } else {
    hubDetailEl.classList.add("is-switching");
    hubSwitchTimer = window.setTimeout(() => {
      applyHubContent(data);
      hubDetailEl.classList.remove("is-switching");
    }, 110);
  }

  if (shouldAnnounce) {
    announce(`Sede seleccionada: ${data.city}, ${data.doctor}`);
  }
}

for (const card of founderCards) {
  card.addEventListener("click", (event) => {
    // Sin transición en activación por teclado (detail === 0)
    selectHub(card.dataset.hub || "leon", true, event.detail === 0);
  });
}

for (const node of mapNodes) {
  node.addEventListener("click", (event) => {
    selectHub(node.dataset.hub || "leon", true, event.detail === 0);
  });
  node.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      selectHub(node.dataset.hub || "leon", true, true);
    }
  });
}

/* ==========================================================================
   4. Copiado rápido al portapapeles
   ========================================================================== */

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const helper = document.createElement("textarea");
  helper.value = text;
  helper.setAttribute("readonly", "");
  helper.style.position = "fixed";
  helper.style.opacity = "0";
  document.body.appendChild(helper);
  helper.select();
  const ok = document.execCommand("copy");
  helper.remove();
  return ok;
}

for (const btn of document.querySelectorAll("[data-copy]")) {
  const originalLabel = btn.textContent || "Copiar";
  let resetTimer = 0;

  btn.addEventListener("click", async () => {
    const value = btn.getAttribute("data-copy") || "";
    const label = btn.getAttribute("data-copy-label") || "Dato";
    try {
      await copyText(value);
      btn.textContent = `${label} copiado`;
      showToast(`${label} copiado al portapapeles`);
      announce(`${label} copiado al portapapeles: ${value}`);
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        btn.textContent = originalLabel;
      }, 2200);
    } catch {
      announce(`No se pudo copiar automáticamente. Dato: ${value}`);
    }
  });
}

/* ==========================================================================
   5. Diálogo nativo de coordinación quirúrgica
   ========================================================================== */

const contactDialog = document.getElementById("dialog-contacto");
const closeDialogBtn = document.getElementById("close-dialog");
const contactForm = document.getElementById("contact-form");
const formFeedback = document.getElementById("form-feedback");
const copyRequestBtn = document.getElementById("copy-request-btn");
const cityInput = document.getElementById("field-city");

if (contactDialog) {
  for (const trigger of document.querySelectorAll("[data-open-contact]")) {
    trigger.addEventListener("click", () => {
      const presetCity = trigger.getAttribute("data-city");
      if (cityInput && presetCity) {
        cityInput.value = presetCity;
      }
      if (formFeedback) formFeedback.textContent = "";
      if (typeof contactDialog.showModal === "function") {
        contactDialog.showModal();
      } else {
        contactDialog.setAttribute("open", "");
      }
    });
  }

  closeDialogBtn?.addEventListener("click", () => {
    contactDialog.close();
  });

  // Fallback de light-dismiss si closedby="any" no es soportado
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    contactDialog.addEventListener("click", (event) => {
      if (event.target === contactDialog) {
        contactDialog.close();
      }
    });
  }
}

function buildRequestSummary() {
  if (!contactForm) return "";
  const data = new FormData(contactForm);
  return [
    "Solicitud de coordinación — Neurosafe",
    `Médico o coordinador: ${String(data.get("name") || "").trim()}`,
    `Hospital o institución: ${String(data.get("hospital") || "").trim()}`,
    `Ciudad: ${String(data.get("city") || "").trim()}`,
    `Contacto: ${String(data.get("contact") || "").trim()}`,
    `Tipo de servicio: ${String(data.get("service") || "").trim()}`,
    `Notas: ${String(data.get("notes") || "Sin notas adicionales").trim()}`
  ].join("\n");
}

if (contactForm && formFeedback) {
  contactForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!contactForm.reportValidity()) return;

    const service = String(new FormData(contactForm).get("service") || "Neuromonitoreo");
    const city = String(new FormData(contactForm).get("city") || "");
    const subject = `Coordinación ${service}${city ? ` — ${city}` : ""}`;
    const body = buildRequestSummary();

    const mailtoUrl = `mailto:administracion@neurosafemx.com?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`;

    formFeedback.textContent =
      "Abriendo borrador de correo para administracion@neurosafemx.com.";
    announce("Abriendo borrador de correo para coordinación con Neurosafe.");
    window.location.href = mailtoUrl;
  });

  copyRequestBtn?.addEventListener("click", async () => {
    if (!contactForm.reportValidity()) return;
    const summary = buildRequestSummary();
    try {
      await copyText(summary);
      formFeedback.textContent =
        "Solicitud copiada al portapapeles. Puede enviarla por correo o WhatsApp al +52 999 167 8579.";
      showToast("Solicitud copiada al portapapeles");
      announce("Solicitud de coordinación copiada al portapapeles.");
    } catch {
      formFeedback.textContent =
        "No fue posible copiar automáticamente; utilice el borrador de correo.";
    }
  });
}

/* ==========================================================================
   6. Revelación sutil de fotografía editorial al entrar al viewport
   ========================================================================== */

const editorialFigures = Array.from(document.querySelectorAll(".editorial-figure"));
if (editorialFigures.length > 0 && "IntersectionObserver" in window && !motionReducedQuery.matches) {
  for (const fig of editorialFigures) {
    if (fig.getBoundingClientRect().top > window.innerHeight * 0.9) {
      fig.classList.add("will-reveal");
    }
  }
  const figObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-revealed");
          figObserver.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.15 }
  );
  for (const fig of editorialFigures) {
    if (fig.classList.contains("will-reveal")) {
      figObserver.observe(fig);
    }
  }
}
})();
