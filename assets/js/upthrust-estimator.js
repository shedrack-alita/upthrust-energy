/*!
 * Upthrust Renewable Energy Nigeria Ltd
 * Solar load estimator + package tiers (book-appointment.html).
 * Puts a one-line system summary in the booking form's #systemEstimate field,
 * which upthrust-flow.js adds to the WhatsApp booking message.
 */
(function () {
  "use strict";

  var SIZING = {
    powerFactor: 0.8, // W -> VA
    inverterHeadroom: 1.25, // room for motor start-up surges and future loads
    // Same steps as the packages, so the inverter shown always matches the package
    inverterSizesKva: [3.5, 5, 10, 15, 20, 30],
    nightShare: 0.5, // share of daily energy the battery must cover (evening + night)
    batteryDepthOfDischarge: 0.8, // usable share of a lithium battery
    batteryStepKwh: 2.5, // battery modules come in 2.5 kWh steps
    peakSunHours: 4.5, // typical for South-East Nigeria
    systemEfficiency: 0.8, // wiring, heat, inverter and charging losses
    panelWatts: 550,
  };

  var PACKAGES = [
    { maxKva: 3.5, name: "3.5 kVA Home Essentials" },
    { maxKva: 5, name: "5 kVA Hybrid" },
    { maxKva: Infinity, name: "10 kVA+ Commercial" },
  ];

  function $(id) {
    return document.getElementById(id);
  }

  function num(v) {
    var n = parseFloat(v);
    return isFinite(n) && n > 0 ? n : 0;
  }

  function fmt(n, dp) {
    return Number(n).toLocaleString("en-NG", { maximumFractionDigits: dp || 0 });
  }

  function packageFor(kva) {
    for (var i = 0; i < PACKAGES.length; i++) if (kva <= PACKAGES[i].maxKva) return PACKAGES[i].name;
    return PACKAGES[PACKAGES.length - 1].name;
  }

  function applianceName(row) {
    var custom = row.querySelector(".upt-custom-name");
    if (custom) return custom.value.trim() || "Other appliance";
    return row.querySelector(".upt-appl-name").firstChild.textContent.trim();
  }

  function estimate(rows) {
    var loadW = 0;
    var dailyWh = 0;
    var items = [];
    rows.forEach(function (row) {
      var watts = num(row.dataset.watts);
      var qty = Math.floor(num(row.querySelector(".upt-qty").value));
      var hours = Math.min(24, num(row.querySelector(".upt-hours").value));
      if (!qty || !watts) return; // skip unused rows and custom rows with no wattage yet
      loadW += watts * qty;
      dailyWh += watts * qty * hours;
      items.push(qty + " × " + applianceName(row) + (row.classList.contains("upt-appl-row--custom") ? " (" + watts + " W)" : ""));
    });
    if (!loadW) return null;

    var neededKva = (loadW / SIZING.powerFactor / 1000) * SIZING.inverterHeadroom;
    var kva = null;
    for (var i = 0; i < SIZING.inverterSizesKva.length; i++) {
      if (SIZING.inverterSizesKva[i] >= neededKva) {
        kva = SIZING.inverterSizesKva[i];
        break;
      }
    }

    var dailyKwh = dailyWh / 1000;
    var batteryKwh = (dailyKwh * SIZING.nightShare) / SIZING.batteryDepthOfDischarge;
    batteryKwh = Math.max(SIZING.batteryStepKwh, Math.ceil(batteryKwh / SIZING.batteryStepKwh) * SIZING.batteryStepKwh);

    var panelKwp = dailyKwh / (SIZING.peakSunHours * SIZING.systemEfficiency);
    var panelCount = Math.max(1, Math.ceil((panelKwp * 1000) / SIZING.panelWatts));

    return {
      loadW: loadW,
      dailyKwh: dailyKwh,
      kva: kva, // null = larger than the biggest standard size
      kvaLabel: kva ? kva + " kVA" : "30+ kVA (custom)",
      batteryKwh: batteryKwh,
      panelCount: panelCount,
      panelKwp: (panelCount * SIZING.panelWatts) / 1000,
      pkg: packageFor(kva || Infinity),
      items: items,
    };
  }

  document.addEventListener("DOMContentLoaded", function () {
    var root = $("estimator");
    if (!root) return;

    var customList = $("customAppliances");
    var template = $("customApplianceTemplate");

    // Re-read every time: clients can add and remove their own appliance rows
    function allRows() {
      return Array.prototype.slice.call(root.querySelectorAll(".upt-appl-list .upt-appl-row"));
    }

    function addCustomRow() {
      var row = template.content.firstElementChild.cloneNode(true);
      customList.appendChild(row);
      row.querySelector(".upt-custom-name").focus();
      render();
    }

    $("addCustomAppliance").addEventListener("click", addCustomRow);
    var fuelInput = $("fuelSpend");
    var current = null;

    function render() {
      var rows = allRows();
      current = estimate(rows);
      rows.forEach(function (row) {
        row.classList.toggle("is-active", num(row.querySelector(".upt-qty").value) > 0);
      });
      $("estEmpty").classList.toggle("hidden", !!current);
      $("estResult").classList.toggle("hidden", !current);
      if (!current) return;

      $("estPackage").textContent = current.pkg;
      $("estInverter").textContent = current.kvaLabel;
      $("estBattery").textContent = fmt(current.batteryKwh, 1) + " kWh";
      $("estPanels").textContent = current.panelCount + " × " + SIZING.panelWatts + " W (" + fmt(current.panelKwp, 1) + " kWp)";
      $("estLoad").textContent = fmt(current.loadW) + " W";
      $("estDaily").textContent = fmt(current.dailyKwh, 1) + " kWh";

      var monthlyFuel = num(fuelInput.value);
      $("estFuelRow").classList.toggle("hidden", !monthlyFuel);
      if (monthlyFuel) $("estFuel").textContent = "up to ₦" + fmt(monthlyFuel * 12) + " a year";
    }

    // Quantity steppers
    root.addEventListener("click", function (e) {
      var remove = e.target.closest(".upt-remove-appl");
      if (remove) {
        remove.closest(".upt-appl-row").remove();
        render();
        return;
      }
      var btn = e.target.closest(".upt-step");
      if (!btn) return;
      var input = btn.parentNode.querySelector(".upt-qty");
      var next = Math.max(0, Math.min(99, Math.floor(num(input.value)) + Number(btn.dataset.step)));
      input.value = next;
      render();
    });
    root.addEventListener("input", function (e) {
      if (e.target.matches(".upt-custom-w")) {
        e.target.closest(".upt-appl-row").dataset.watts = Math.min(20000, num(e.target.value));
      }
      if (e.target.matches(".upt-qty, .upt-hours, .upt-custom-w, .upt-custom-name, #fuelSpend")) render();
    });

    /* ---- hand the estimate to the booking form ---- */
    var hidden = $("systemEstimate");
    var chip = $("estimateChip");
    var serviceSelect = $("serviceType");

    // scrollIntoView() is swallowed by the theme's smooth-scroll script, so scroll
    // the window directly, leaving room for the sticky header.
    function scrollToForm() {
      var header = document.querySelector(".rts__main__header");
      var offset = (header ? header.offsetHeight : 0) + 20;
      var top = $("booking-form").getBoundingClientRect().top + window.pageYOffset - offset;
      window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    }

    function attach(summary, kva) {
      hidden.value = summary;
      $("estimateChipText").textContent = summary;
      chip.classList.remove("hidden");
      // Suggest a service only if the client hasn't picked one yet
      if (serviceSelect && !serviceSelect.value) {
        serviceSelect.value =
          kva && kva < 10 ? "Residential Solar & Inverter Installation" : "Commercial / Industrial Solar Project";
        serviceSelect.dispatchEvent(new Event("change"));
      }
      scrollToForm();
    }

    $("removeEstimateBtn").addEventListener("click", function () {
      hidden.value = "";
      chip.classList.add("hidden");
    });

    $("useEstimateBtn").addEventListener("click", function () {
      if (!current) return;
      var parts = [
        current.kvaLabel + " inverter",
        fmt(current.batteryKwh, 1) + " kWh battery",
        current.panelCount + " × " + SIZING.panelWatts + " W panels",
        "peak load " + fmt(current.loadW) + " W",
        fmt(current.dailyKwh, 1) + " kWh/day",
      ];
      var monthlyFuel = num(fuelInput.value);
      if (monthlyFuel) parts.push("current fuel spend ₦" + fmt(monthlyFuel) + "/month");
      var summary = current.pkg + " (" + parts.join(", ") + "). Appliances: " + current.items.join(", ");
      attach(summary, current.kva);
    });

    root.querySelectorAll(".upt-tier").forEach(function (card) {
      card.querySelector(".upt-tier__btn").addEventListener("click", function () {
        root.querySelectorAll(".upt-tier").forEach(function (c) {
          c.classList.toggle("is-selected", c === card);
        });
        attach("Package chosen: " + card.dataset.package, Number(card.dataset.kva));
      });
    });

    render();
  });
})();
