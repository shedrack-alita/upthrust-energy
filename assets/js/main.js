/*!
 * Upthrust Renewable Energy Nigeria Ltd - site interactions
 * Handles: preloader, sticky nav, mobile offcanvas menu, scroll reveal,
 * animated stat counters, sliders, lightbox/video popups, back-to-top,
 * and the WhatsApp contact form + newsletter form.
 */
(function () {
  "use strict";

  var WHATSAPP_NUMBER = "2348166667620";

  document.addEventListener("DOMContentLoaded", function () {
    initBgImages();
    initScrollReveal();
    initCounters();
    initStickyHeader();
    initOffcanvasMenu();
    initBackToTop();
    initAccordionIcons();
    initSliders();
    initPopups();
    initTextAnime();
    initContactForm();
    initNewsletterForm();
  });

  window.addEventListener("load", function () {
    window.setTimeout(function () {
      document.documentElement.classList.add("loaded");
    }, 300);
  });

  /* Background images driven by data-bg-src */
  function initBgImages() {
    document.querySelectorAll("[data-bg-src]").forEach(function (el) {
      var src = el.getAttribute("data-bg-src");
      if (src) {
        el.style.backgroundImage = "url(" + src + ")";
      }
    });
  }

  /* WOW.js-style scroll reveal for elements marked with .wow (animate.css) */
  function initScrollReveal() {
    var items = document.querySelectorAll(".wow");
    if (!items.length) return;

    if (!("IntersectionObserver" in window)) {
      items.forEach(function (el) {
        el.style.visibility = "visible";
        el.classList.add("animated");
      });
      return;
    }

    var observer = new IntersectionObserver(
      function (entries, obs) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var el = entry.target;
          var delay = el.getAttribute("data-wow-delay");
          var duration = el.getAttribute("data-wow-duration");
          if (delay) el.style.animationDelay = delay;
          if (duration) el.style.animationDuration = duration;
          el.style.visibility = "visible";
          el.classList.add("animated");
          obs.unobserve(el);
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -50px 0px" }
    );

    items.forEach(function (el) {
      observer.observe(el);
    });
  }

  /* Animate odometer counters once their section scrolls into view */
  function initCounters() {
    var counters = document.querySelectorAll(".odometer");
    if (!counters.length) return;

    if (!("IntersectionObserver" in window)) {
      counters.forEach(function (el) {
        el.innerHTML = el.getAttribute("data-count") || el.textContent;
      });
      return;
    }

    var observer = new IntersectionObserver(
      function (entries, obs) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var el = entry.target;
          el.innerHTML = el.getAttribute("data-count") || el.textContent;
          obs.unobserve(el);
        });
      },
      { threshold: 0.6 }
    );

    counters.forEach(function (el) {
      observer.observe(el);
    });
  }

  /* Toggle a sticky class on the header after scrolling past the top */
  function initStickyHeader() {
    var header = document.querySelector(".rts__main__header");
    if (!header) return;

    function onScroll() {
      if (window.scrollY > 80) {
        header.classList.add("is__sticky");
      } else {
        header.classList.remove("is__sticky");
      }
    }

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* Mobile offcanvas menu: open/close + clone the main nav + dropdown toggles */
  function initOffcanvasMenu() {
    var offcanvas = document.querySelector(".rts__offcanvas");
    var overlay = document.querySelector(".rts__offcanvas__overlay");
    var openTriggers = document.querySelectorAll(".offcanvas-toggle");
    var closeTrigger = document.querySelector(".rts__offcanvas__toggle__close");
    var mainMenu = document.querySelector(".rts__main__menu nav > ul");
    var mobileMenuHost = document.querySelector(".rts__offcanvas__mobile__menu nav");

    if (mainMenu && mobileMenuHost) {
      var clone = mainMenu.cloneNode(true);
      mobileMenuHost.innerHTML = "";
      mobileMenuHost.appendChild(clone);

      clone.querySelectorAll("li.has-dropdown > a").forEach(function (link) {
        var chevron = document.createElement("span");
        chevron.className = "chevron";
        chevron.innerHTML = '<i class="fa-solid fa-plus"></i>';
        link.appendChild(chevron);
        link.addEventListener("click", function (e) {
          e.preventDefault();
          link.parentElement.classList.toggle("active");
        });
      });
    }

    if (!offcanvas) return;

    function open() {
      offcanvas.classList.add("active");
      if (overlay) overlay.classList.add("active");
      document.body.style.overflow = "hidden";
    }

    function close() {
      offcanvas.classList.remove("active");
      if (overlay) overlay.classList.remove("active");
      document.body.style.overflow = "";
    }

    openTriggers.forEach(function (btn) {
      btn.addEventListener("click", open);
    });
    if (closeTrigger) closeTrigger.addEventListener("click", close);
    if (overlay) overlay.addEventListener("click", close);
  }

  /* Back to top button */
  function initBackToTop() {
    var btn = document.getElementById("rts-back-to-top");
    if (!btn) return;

    window.addEventListener(
      "scroll",
      function () {
        btn.classList.toggle("show", window.scrollY > 400);
      },
      { passive: true }
    );

    btn.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  /* Bootstrap handles the collapse itself; this just keeps chevrons rotated correctly on load */
  function initAccordionIcons() {
    document.querySelectorAll(".accordion-collapse.show").forEach(function (panel) {
      var button = document.querySelector('[data-bs-target="#' + panel.id + '"]');
      if (button) button.classList.remove("collapsed");
    });
  }

  /* Swiper slider instances, guarded so missing containers on a given page are simply skipped */
  function initSliders() {
    if (typeof Swiper === "undefined") return;

    // Homepage: about image slider
    if (document.querySelector(".about-slide-image")) {
      new Swiper(".about-slide-image", {
        loop: true,
        autoplay: { delay: 4000, disableOnInteraction: false },
        pagination: { el: ".about-dot-pagination", clickable: true },
      });
    }

    // Homepage: project slider
    if (document.querySelector(".project__sliders-2")) {
      new Swiper(".project__sliders-2", {
        loop: true,
        spaceBetween: 24,
        autoplay: { delay: 4500, disableOnInteraction: false },
        slidesPerView: 1.1,
        breakpoints: {
          576: { slidesPerView: 1.4 },
          992: { slidesPerView: 2.3 },
          1400: { slidesPerView: 3 },
        },
      });
    }

    // Homepage: testimonial slider (three-column style)
    if (document.querySelector(".testi__slider__three")) {
      new Swiper(".testi__slider__three", {
        loop: true,
        spaceBetween: 24,
        autoplay: { delay: 5000, disableOnInteraction: false },
        slidesPerView: 1,
        breakpoints: {
          768: { slidesPerView: 2 },
          1200: { slidesPerView: 3 },
        },
        pagination: { el: ".testimonials__pagination .rts-dot-pagination", clickable: true },
        navigation: {
          nextEl: ".testimonials__nav .rts-btn-next",
          prevEl: ".testimonials__nav .rts-btn-prev",
        },
      });
    }

    // Homepage + about: team slider
    if (document.querySelector(".team__item__slide")) {
      new Swiper(".team__item__slide", {
        loop: true,
        spaceBetween: 24,
        slidesPerView: 1.2,
        autoplay: { delay: 4000, disableOnInteraction: false },
        breakpoints: {
          576: { slidesPerView: 2 },
          992: { slidesPerView: 3 },
        },
        navigation: {
          nextEl: ".team-nav-area .rts-btn-next",
          prevEl: ".team-nav-area .rts-btn-prev",
        },
      });
    }

    // about.html: brand/partner logo strip (if present)
    if (document.querySelector(".brand__slider")) {
      new Swiper(".brand__slider", {
        loop: true,
        spaceBetween: 40,
        slidesPerView: 2,
        autoplay: { delay: 2500, disableOnInteraction: false },
        breakpoints: {
          576: { slidesPerView: 3 },
          992: { slidesPerView: 5 },
        },
      });
    }

    // gallery.html: photo gallery slider (if present)
    if (document.querySelector(".gallery__slider")) {
      new Swiper(".gallery__slider", {
        loop: true,
        spaceBetween: 20,
        slidesPerView: 1.1,
        autoplay: { delay: 3500, disableOnInteraction: false },
        breakpoints: {
          576: { slidesPerView: 2 },
          992: { slidesPerView: 3 },
        },
      });
    }

    // about.html: testimonial slider
    if (document.querySelector(".testi__slider")) {
      new Swiper(".testi__slider", {
        loop: true,
        spaceBetween: 24,
        slidesPerView: 1,
        autoplay: { delay: 5000, disableOnInteraction: false },
        breakpoints: {
          768: { slidesPerView: 2 },
        },
        pagination: { el: ".testi__slider .rts-dot-pagination", clickable: true },
        navigation: {
          nextEl: ".test__btn .rts-btn-next",
          prevEl: ".test__btn .rts-btn-prev",
        },
      });
    }
  }

  /* Magnific Popup: hero video + project gallery lightbox */
  function initPopups() {
    if (typeof jQuery === "undefined" || !jQuery.fn.magnificPopup) return;

    if (jQuery(".popup-video").length) {
      jQuery(".popup-video").magnificPopup({ type: "iframe" });
    }
    if (jQuery(".popup-image").length) {
      jQuery(".popup-image").magnificPopup({
        type: "image",
        gallery: { enabled: true },
      });
    }
  }

  /* GSAP heading text reveal, best-effort: skipped silently if the plugins are unavailable */
  function initTextAnime() {
    try {
      if (typeof gsap === "undefined" || typeof SplitText === "undefined") return;
      gsap.registerPlugin(SplitText, ScrollTrigger);

      document.querySelectorAll(".rts-text-anime").forEach(function (el) {
        var split = new SplitText(el, { type: "words,chars", wordsClass: "word", charsClass: "char" });
        gsap.set(el, { opacity: 1 });
        gsap.from(split.chars, {
          yPercent: 120,
          opacity: 0,
          duration: 0.6,
          stagger: 0.015,
          ease: "power2.out",
          scrollTrigger: { trigger: el, start: "top 88%" },
        });
      });
    } catch (err) {
      /* Non-critical animation enhancement; fail silently */
    }
  }

  /* Contact form submits straight to WhatsApp instead of a server */
  function initContactForm() {
    var form = document.querySelector(".contact__form-wrapper");
    if (!form) return;

    var feedback = document.getElementById("form-messages");

    form.addEventListener("submit", function (e) {
      e.preventDefault();

      var fname = (form.querySelector("#fname") || {}).value || "";
      var lname = (form.querySelector("#lname") || {}).value || "";
      var email = (form.querySelector("#email") || {}).value || "";
      var message = (form.querySelector("#message") || {}).value || "";
      var fullName = (fname + " " + lname).trim();

      if (!fullName || !email.trim() || !message.trim()) {
        if (feedback) {
          feedback.innerHTML = '<p class="text-danger mb-0">Please fill in your name, email, and message.</p>';
        }
        return;
      }

      var lines = [
        "New enquiry from the Upthrust Renewable Energy website:",
        "Name: " + fullName,
        "Email: " + email.trim(),
        "Message: " + message.trim(),
      ];
      var waUrl = "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent(lines.join("\n"));

      window.open(waUrl, "_blank", "noopener");

      if (feedback) {
        feedback.innerHTML =
          '<p class="text-success mb-0">Thanks, ' +
          fname +
          '! WhatsApp should open in a new tab so you can send your message. If it didn\'t, <a href="' +
          waUrl +
          '" target="_blank" rel="noopener">tap here</a>.</p>';
      }
      form.reset();
    });
  }

  /* Footer newsletter form: no backend, just acknowledge the submission */
  function initNewsletterForm() {
    document.querySelectorAll("form.subs").forEach(function (form) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var input = form.querySelector('input[type="email"]');
        if (input && input.value.trim()) {
          form.innerHTML = '<p class="text-white mb-0">Thanks for subscribing — watch out for updates from Upthrust.</p>';
        }
      });
    });
  }
})();
