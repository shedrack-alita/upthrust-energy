/*!
 * Upthrust Renewable Energy Nigeria Ltd
 * Appointment booking + payment receipt flow. Every submission is sent to the
 * company WhatsApp DM; receipts are uploaded to Cloudinary and sent as a link.
 */
(function () {
  "use strict";

  var UPTHRUST_CONFIG = {
    // Company WhatsApp number: international format, no "+" or spaces.
    // Same line as the contact page (assets/js/main.js). Keep both the same.
    whatsappNumber: "2348166667620",

    cloudinary: {
      // Cloud names are lowercase. Copy it from Cloudinary > Dashboard > "Cloud name".
      cloudName: "bgyqs177",
      // Must be an *Unsigned* preset (Settings > Upload > Upload presets).
      uploadPreset: "upthrust_unsigned",
    },

    // Company accounts shown in the payment popup (in this order)
    bankAccounts: [
      { bankName: "Zenith Bank", accountName: "Upthrust Renewable Nigerian Limited", accountNumber: "1228494017" },
      { bankName: "Moniepoint MFB", accountName: "Upthrust Renewable Nigerian Limited", accountNumber: "5015306016" },
    ],

    maxReceiptBytes: 5 * 1024 * 1024,
    allowedReceiptTypes: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
  };

  // Storage key used to hand a paid booking to the payment page
  var BOOKING_KEY = "upthrust_pending_booking";
  var BOOKING_TTL_MS = 48 * 60 * 60 * 1000; // a pending booking is kept for 48 hours

  /*
   * Paid bookings are kept in localStorage (survives new tabs and reloads) with
   * sessionStorage as a fallback, keyed by booking reference, until the receipt
   * is sent. Stale entries are cleaned up automatically.
   */
  function bookingStores() {
    var stores = [];
    try { stores.push(window.localStorage); } catch (e) { /* blocked */ }
    try { stores.push(window.sessionStorage); } catch (e) { /* blocked */ }
    return stores;
  }

  function readPending(store) {
    try {
      var all = JSON.parse(store.getItem(BOOKING_KEY) || "{}");
      return all && typeof all === "object" && !Array.isArray(all) ? all : {};
    } catch (e) {
      return {};
    }
  }

  function writePending(store, all) {
    try {
      var now = Date.now();
      Object.keys(all).forEach(function (k) {
        if (!all[k] || now - (all[k].savedAt || 0) > BOOKING_TTL_MS) delete all[k];
      });
      if (Object.keys(all).length) store.setItem(BOOKING_KEY, JSON.stringify(all));
      else store.removeItem(BOOKING_KEY);
      return true;
    } catch (e) {
      return false;
    }
  }

  function savePendingBooking(booking) {
    booking.savedAt = Date.now();
    var saved = false;
    bookingStores().forEach(function (store) {
      var all = readPending(store);
      all[booking.ref] = booking;
      if (writePending(store, all)) saved = true;
    });
    return saved;
  }

  function loadPendingBooking(ref) {
    if (!ref) return null;
    var stores = bookingStores();
    for (var i = 0; i < stores.length; i++) {
      var b = readPending(stores[i])[ref];
      if (b && Date.now() - (b.savedAt || 0) <= BOOKING_TTL_MS) return b;
    }
    return null;
  }

  function clearPendingBooking(ref) {
    bookingStores().forEach(function (store) {
      var all = readPending(store);
      delete all[ref];
      writePending(store, all);
    });
  }

  /* ---------- helpers ---------- */

  function $(id) {
    return document.getElementById(id);
  }

  function val(id) {
    var el = $(id);
    return el ? el.value.trim() : "";
  }

  // e.g. UPT-261215-4821: date part makes collisions between bookings unlikely
  function generateRefCode() {
    var d = new Date();
    var ymd =
      String(d.getFullYear()).slice(2) +
      String(d.getMonth() + 1).padStart(2, "0") +
      String(d.getDate()).padStart(2, "0");
    var rand = Math.floor(1000 + Math.random() * 9000);
    return "UPT-" + ymd + "-" + rand;
  }

  function localDateISO(d) {
    return (
      d.getFullYear() +
      "-" +
      String(d.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(d.getDate()).padStart(2, "0")
    );
  }

  function formatDate(iso) {
    if (!iso) return "";
    var parts = iso.split("-");
    var d = new Date(+parts[0], +parts[1] - 1, +parts[2]);
    return d.toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  }

  function formatNaira(amount) {
    var num = Number(amount);
    if (!isFinite(num) || num <= 0) return "₦0";
    return "₦" + num.toLocaleString("en-NG");
  }

  function buildWhatsAppUrl(text) {
    return "https://wa.me/" + UPTHRUST_CONFIG.whatsappNumber + "?text=" + encodeURIComponent(text);
  }

  /*
   * Browsers only allow a new tab while handling the click itself. After an
   * `await` (the receipt upload) window.open() is blocked as a popup, so open a
   * blank tab first and point it at WhatsApp once we know the message.
   */
  function openPendingTab() {
    var win = window.open("", "_blank");
    if (win) {
      try {
        win.opener = null;
        win.document.title = "Opening WhatsApp…";
        win.document.body.innerHTML =
          '<p style="font-family:sans-serif;padding:24px;color:#090f88">Uploading your receipt and opening WhatsApp…</p>';
      } catch (e) {
        /* cross-origin edge cases: ignore */
      }
    }
    return win;
  }

  function sendToWhatsApp(url, pendingWin) {
    if (pendingWin && !pendingWin.closed) {
      pendingWin.location.href = url;
      return;
    }
    var win = window.open(url, "_blank", "noopener");
    if (!win) window.location.href = url; // popup blocked: use this tab
  }

  function showNotice(el, text, isError) {
    if (!el) return;
    el.textContent = text;
    el.classList.toggle("error", !!isError);
    el.classList.remove("hidden");
  }

  // Bots fill every field; humans never see this one.
  function isBot(form) {
    var hp = form.querySelector(".hp-field input");
    return !!(hp && hp.value);
  }

  async function uploadReceiptToCloudinary(file, refCode) {
    var cloudName = UPTHRUST_CONFIG.cloudinary.cloudName.trim().toLowerCase();
    var uploadPreset = UPTHRUST_CONFIG.cloudinary.uploadPreset.trim();
    if (!cloudName || cloudName === "your_cloud_name") {
      throw new Error("Cloudinary cloud name is not set in upthrust-flow.js.");
    }

    var formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", uploadPreset);
    // No public_id: the preset's unguessable random ID keeps receipt URLs private.
    // The reference goes in a tag so receipts are searchable in the Media Library.
    formData.append("tags", "receipt," + refCode.replace(/[^A-Za-z0-9_-]/g, ""));

    var response = await fetch("https://api.cloudinary.com/v1_1/" + encodeURIComponent(cloudName) + "/auto/upload", {
      method: "POST",
      body: formData,
    });

    var data = {};
    try {
      data = await response.json();
    } catch (e) {
      /* non-JSON error body */
    }

    if (!response.ok) {
      var msg = (data && data.error && data.error.message) || "HTTP " + response.status;
      // Cloudinary answers "Unknown API key" when the cloud name doesn't exist
      // (or the preset isn't Unsigned). Say so in plain words for whoever debugs it.
      if (/unknown api key/i.test(msg)) {
        msg = 'Cloudinary cloud name "' + cloudName + '" not found, or upload preset "' + uploadPreset + '" is not Unsigned';
      }
      throw new Error(msg);
    }
    return data.secure_url;
  }

  /* ---------- booking page ---------- */

  function initBooking() {
    var form = $("bookingForm");
    if (!form) return;

    var dateInput = $("preferredDate");
    if (dateInput) dateInput.min = localDateISO(new Date());

    // ?service=... from service cards / CTAs preselects the service
    var params = new URLSearchParams(window.location.search);
    var presetService = params.get("service");
    if (presetService) {
      var sel = $("serviceType");
      for (var i = 0; i < sel.options.length; i++) {
        if (sel.options[i].value === presetService) sel.value = presetService;
      }
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (isBot(form)) return;

      var serviceSelect = $("serviceType");
      var selectedOpt = serviceSelect.options[serviceSelect.selectedIndex];
      var serviceName = serviceSelect.value;
      var serviceFee = Number((selectedOpt && selectedOpt.dataset.fee) || 0);

      var data = {
        fullName: val("fullName"),
        phone: val("phone"),
        email: val("email") || "Not provided",
        state: val("state"),
        address: val("address"),
        date: val("preferredDate"),
        time: val("preferredTime"),
        power: val("powerSetup") || "Not specified",
        notes: val("notes") || "None",
        estimate: val("systemEstimate"), // from the estimator / package cards
      };

      var bookingRef = generateRefCode();
      // Booking details shared by the WhatsApp booking message and, for paid
      // services, the payment confirmation message.
      var detailLines = [
        "*Name:* " + data.fullName,
        "*Phone:* " + data.phone,
        "*Email:* " + data.email,
        "*Service:* " + serviceName + (serviceFee > 0 ? " (" + formatNaira(serviceFee) + ")" : ""),
        "*Location:* " + data.address + ", " + data.state,
        "*Current Power Setup:* " + data.power,
        "*Preferred Date:* " + formatDate(data.date),
        "*Time Window:* " + data.time,
        "*Appliances / Notes:* " + data.notes,
      ];
      if (data.estimate) detailLines.push("*System Estimate:* " + data.estimate);

      // Paid service: no WhatsApp yet. Hand the booking to the payment page,
      // which sends booking + payment receipt together in one message.
      if (serviceFee > 0) {
        var stored = savePendingBooking({
          ref: bookingRef,
          service: serviceName,
          amount: serviceFee,
          name: data.fullName,
          phone: data.phone,
          lines: detailLines,
        });
        if (!stored) {
          // Browser storage is blocked (rare, e.g. some private modes): send the
          // booking now so it is never lost, then continue to payment.
          var fallback = ["*NEW APPOINTMENT BOOKING: UPTHRUST ENERGY*", "----------------------------------", "*Booking Ref:* " + bookingRef]
            .concat(detailLines, ["----------------------------------", "Payment to follow on the payment page."])
            .join("\n");
          sendToWhatsApp(buildWhatsAppUrl(fallback), null);
        }
        var payUrl = new URLSearchParams({ ref: bookingRef, service: serviceName, amount: String(serviceFee) });
        window.location.href = "make-payment.html?" + payUrl.toString();
        return;
      }

      var message = ["*NEW APPOINTMENT BOOKING: UPTHRUST ENERGY*", "----------------------------------", "*Booking Ref:* " + bookingRef]
        .concat(detailLines, ["----------------------------------", "Please confirm my appointment slot."])
        .join("\n");

      var waUrl = buildWhatsAppUrl(message);

      $("generatedRef").textContent = bookingRef;
      $("reopenWhatsAppBooking").href = waUrl;

      form.classList.add("hidden");
      var confirmBox = $("bookingConfirmation");
      confirmBox.classList.remove("hidden");
      confirmBox.scrollIntoView({ behavior: "smooth", block: "center" });

      sendToWhatsApp(waUrl, null);
    });
  }

  /* ---------- payment page ---------- */

  function initPayment() {
    var form = $("paymentRefForm");
    if (!form) return;

    // Pre-fill from booking page. Name/phone are deliberately NOT passed in the URL.
    var params = new URLSearchParams(window.location.search);
    var ref = params.get("ref");
    if (ref && /^[A-Za-z0-9-]{3,30}$/.test(ref)) $("referenceId").value = ref.toUpperCase();
    var amount = params.get("amount");
    if (amount && /^\d+$/.test(amount)) $("amountNaira").value = amount;
    var service = params.get("service");
    if (service) {
      var dropdown = $("paymentService");
      var key = service.toLowerCase();
      for (var i = 0; i < dropdown.options.length; i++) {
        var opt = dropdown.options[i];
        var match = (opt.dataset.match || "").toLowerCase();
        if (opt.value && (opt.value.toLowerCase() === key || (match && key.indexOf(match) !== -1))) {
          dropdown.value = opt.value;
          break;
        }
      }
    }

    // Booking handed over from book-appointment.html (paid services only)
    var booking = loadPendingBooking((ref || "").toUpperCase());
    if (booking) {
      $("payerName").value = booking.name || "";
      $("payerPhone").value = booking.phone || "";
      // Service and amount come from the booking: don't let them be changed
      $("paymentService").setAttribute("disabled", "");
      $("amountNaira").readOnly = true;
      $("referenceId").readOnly = true;
      var intro = $("paymentIntro");
      if (intro) {
        intro.textContent =
          "Your booking " + booking.ref + " for " + booking.service + " needs a payment of " + formatNaira(booking.amount) +
          ". Confirm the payer details below to see our account, then send your receipt. Your booking and receipt go to our team together on WhatsApp.";
      }
    }

    var current = null;
    var receipt = null;
    var statusBox = $("paymentStatus");

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (isBot(form)) return;

      var refVal = val("referenceId").toUpperCase();
      if (!refVal) {
        refVal = generateRefCode();
        $("referenceId").value = refVal;
      }

      current = {
        payerName: val("payerName"),
        payerPhone: val("payerPhone"),
        service: booking ? booking.service : val("paymentService"),
        amount: val("amountNaira"),
        ref: refVal,
      };

      // Bank details are only written into the page after Step 1 is completed.
      renderBankAccounts();
      $("amountDue").textContent = formatNaira(current.amount);
      $("narrationText").textContent = current.ref;
      $("displayPayRef").textContent = current.ref;

      $("lockedPlaceholder").classList.add("hidden");
      $("unlockedPlaceholder").classList.remove("hidden");
      openModal();
    });

    /* Step 2 lives in a modal that opens once Step 1 is complete */
    var modal = $("paymentModal");
    var lastFocus = null;

    function openModal() {
      lastFocus = document.activeElement;
      modal.classList.remove("hidden");
      document.body.classList.add("upt-modal-open");
      modal.querySelector(".upt-modal__dialog").focus();
    }

    function closeModal() {
      modal.classList.add("hidden");
      document.body.classList.remove("upt-modal-open");
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    modal.querySelectorAll("[data-close-modal]").forEach(function (el) {
      el.addEventListener("click", closeModal);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !modal.classList.contains("hidden")) closeModal();
    });
    $("reopenPaymentModal").addEventListener("click", function () {
      if (current) openModal();
    });

    /* Company accounts: one selectable card each, with its own Copy button.
       Bank details are only written into the page after Step 1 is completed. */
    var accountsBox = $("bankAccounts");

    function renderBankAccounts() {
      if (accountsBox.childElementCount) return; // already rendered
      UPTHRUST_CONFIG.bankAccounts.forEach(function (acct, i) {
        var card = document.createElement("label");
        card.className = "upt-account";
        card.innerHTML =
          '<input type="radio" name="paidAccount" class="upt-account__radio">' +
          '<span class="upt-account__check" aria-hidden="true"></span>' +
          '<span class="upt-account__body">' +
          '<span class="upt-account__bank"></span>' +
          '<span class="upt-account__name"></span>' +
          '<span class="upt-account__row"><span class="acct-number"></span>' +
          '<button type="button" class="copy-btn">Copy</button></span>' +
          "</span>";
        var radio = card.querySelector("input");
        radio.value = String(i);
        radio.setAttribute("aria-label", "I paid into " + acct.bankName + " " + acct.accountNumber);
        card.querySelector(".upt-account__bank").textContent = acct.bankName;
        card.querySelector(".upt-account__name").textContent = acct.accountName;
        card.querySelector(".acct-number").textContent = acct.accountNumber;
        var copyBtn = card.querySelector(".copy-btn");
        copyBtn.addEventListener("click", function (e) {
          e.preventDefault(); // don't toggle the radio when copying
          copyText(acct.accountNumber, copyBtn);
        });
        radio.addEventListener("change", function () {
          accountsBox.querySelectorAll(".upt-account").forEach(function (c) {
            c.classList.toggle("is-selected", c.querySelector("input").checked);
          });
          statusBox.classList.add("hidden");
        });
        accountsBox.appendChild(card);
      });
    }

    function copyText(text, btn) {
      var done = function () {
        btn.textContent = "Copied!";
        setTimeout(function () {
          btn.textContent = "Copy";
        }, 2000);
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(done, function () {
          window.prompt("Copy the account number:", text);
        });
      } else {
        window.prompt("Copy the account number:", text);
      }
    }

    function selectedAccount() {
      var checked = accountsBox.querySelector("input[name=paidAccount]:checked");
      return checked ? UPTHRUST_CONFIG.bankAccounts[Number(checked.value)] : null;
    }

    var input = $("receiptFile");
    var preview = $("filePreview");
    var previewUrl = null;

    input.addEventListener("change", function () {
      var file = input.files[0];
      preview.textContent = "";
      receipt = null;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (!file) return;

      if (UPTHRUST_CONFIG.allowedReceiptTypes.indexOf(file.type) === -1) {
        showNotice(statusBox, "Please choose a JPG, PNG, WEBP or PDF file.", true);
        input.value = "";
        return;
      }
      if (file.size > UPTHRUST_CONFIG.maxReceiptBytes) {
        showNotice(statusBox, "That file is larger than 5 MB. Please use a smaller screenshot or PDF.", true);
        input.value = "";
        return;
      }

      statusBox.classList.add("hidden");
      receipt = file;
      preview.textContent = "Selected: " + file.name + " (" + (file.size / 1024).toFixed(1) + " KB)";
      if (file.type.indexOf("image/") === 0) {
        previewUrl = URL.createObjectURL(file);
        var img = document.createElement("img");
        img.src = previewUrl;
        img.alt = "Receipt preview";
        preview.appendChild(img);
      }
    });

    var sendBtn = $("sendReceiptWhatsAppBtn");
    sendBtn.addEventListener("click", async function () {
      if (!current) {
        showNotice(statusBox, "Please complete Step 1 first.", true);
        return;
      }
      var paidTo = selectedAccount();
      if (!paidTo) {
        showNotice(statusBox, "Please tick the account you paid into (Zenith Bank or Moniepoint).", true);
        accountsBox.scrollIntoView({ block: "center" });
        return;
      }
      if (!receipt) {
        showNotice(statusBox, "Please select your payment receipt (image or PDF) before sending.", true);
        return;
      }

      // Must happen synchronously inside the click, before any await.
      var pendingWin = openPendingTab();

      var label = sendBtn.innerHTML;
      sendBtn.disabled = true;
      sendBtn.textContent = "Uploading receipt…";

      var receiptLine;
      var uploadError = null;
      try {
        var url = await uploadReceiptToCloudinary(receipt, current.ref);
        receiptLine = "*View Payment Receipt:* " + url;
      } catch (err) {
        console.error("Receipt upload failed:", err);
        uploadError = err;
        receiptLine = "*Receipt:* I will attach it in this chat (" + receipt.name + ")";
      }

      var divider = "----------------------------------";
      var paymentLines = [
        "*Payer Name:* " + current.payerName,
        "*Payer Phone:* " + current.payerPhone,
        "*Paid For:* " + current.service,
        "*Amount Paid:* " + formatNaira(current.amount),
        "*Paid Into:* " + paidTo.bankName + " " + paidTo.accountNumber + " (" + paidTo.accountName + ")",
        receiptLine,
      ];
      var message;
      if (booking) {
        // One message with the appointment and the payment together
        message = ["*NEW BOOKING + PAYMENT: UPTHRUST ENERGY*", divider, "*Booking Ref:* " + current.ref, divider, "*APPOINTMENT DETAILS*"]
          .concat(booking.lines, [divider, "*PAYMENT DETAILS*"], paymentLines, [divider, "Please confirm my appointment slot and payment."])
          .join("\n");
      } else {
        message = ["*PAYMENT CONFIRMATION: UPTHRUST ENERGY*", divider, "*Payment / Booking Ref:* " + current.ref]
          .concat(paymentLines, [divider, "Please confirm my payment."])
          .join("\n");
      }

      var waUrl = buildWhatsAppUrl(message);
      sendToWhatsApp(waUrl, pendingWin);
      if (booking) clearPendingBooking(booking.ref);
      $("reopenWhatsAppPayment").href = waUrl;
      $("reopenWhatsAppPayment").classList.remove("hidden");

      if (uploadError) {
        showNotice(
          statusBox,
          "We couldn't upload your receipt automatically (" +
            uploadError.message +
            "). WhatsApp has opened with your payment details. Please attach the receipt in the chat using the 📎 icon before sending.",
          true
        );
      } else {
        showNotice(statusBox, "Receipt uploaded. Press Send in WhatsApp to submit it to our accounts team.", false);
      }

      sendBtn.disabled = false;
      sendBtn.innerHTML = label;
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    initBooking();
    initPayment();
  });
})();
