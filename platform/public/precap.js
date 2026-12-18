/*! Precap loader. <script src="https://<precap>/precap.js" data-site="site_…" data-tour="…" async></script> */
(function () {
  "use strict";

  var script = document.currentScript;
  if (!script || window.Precap) {
    return;
  }

  var data = script.dataset;
  var app = new URL(script.src).origin;
  // `data-site` is the site id from the admin app; `data-tenant` is its old name.
  var tenant = (data.site || data.tenant || "").trim();
  // Default to the page's last path segment: /holidays/<slug>.
  var tour = (data.tour || location.pathname.split("/").filter(Boolean).pop() || "").trim();
  var withButton = data.button !== "none";
  var SEEN = "precap:seen";
  var frame = null;
  var button = null;
  var launcher = null;
  var info = null;
  var restoreOverflow = "";

  if (!/^[a-z0-9_-]+$/.test(tenant) || !/^[a-z0-9-]+$/i.test(tour)) {
    return;
  }

  function stored(key, value) {
    try {
      if (arguments.length > 1) {
        localStorage.setItem(key, value);
      }
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function track(event) {
    var detail = event.detail || {};
    var payload = { event: "precap", precap_action: event.action, tour_code: event.tourCode };
    Object.keys(detail).forEach(function (key) {
      payload[key] = detail[key];
    });
    (window.dataLayer = window.dataLayer || []).push(payload);
  }

  function preconnect() {
    if (document.querySelector('link[data-precap-preconnect]')) {
      return;
    }
    var link = document.createElement("link");
    link.rel = "preconnect";
    link.href = app;
    link.setAttribute("data-precap-preconnect", "");
    document.head.appendChild(link);
  }

  function close() {
    if (!frame) {
      return;
    }
    frame.remove();
    frame = null;
    document.documentElement.style.overflow = restoreOverflow;
    if (button) {
      launcher.hidden = false;
      button.focus();
    }
  }

  function open() {
    if (frame) {
      return;
    }
    var page = location.href.split("#")[0];
    frame = document.createElement("iframe");
    frame.src = app + "/embed/" + tenant + "/" + encodeURIComponent(tour) + "?page=" + encodeURIComponent(page);
    frame.title = info ? info.labels.title + ": " + info.name : "Precap";
    frame.allow = "clipboard-write";
    frame.setAttribute(
      "style",
      "position:fixed;inset:0;width:100%;height:100%;border:0;margin:0;padding:0;z-index:2147483000;background:transparent;color-scheme:normal",
    );
    restoreOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.appendChild(frame);
    frame.focus();
    if (launcher) {
      launcher.hidden = true;
    }
    stored(SEEN, "1");
  }

  window.addEventListener("message", function (event) {
    var message = event.data;
    if (!frame || event.origin !== app || event.source !== frame.contentWindow || !message || message.precap !== 1) {
      return;
    }
    if (message.type === "ready") {
      frame.focus();
    } else if (message.type === "close") {
      close();
    } else if (message.type === "event" && message.event) {
      track(message.event);
    } else if (message.type === "see_dates") {
      var section = message.sectionId || data.bookingSection;
      close();
      var target = section && document.getElementById(section);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  });

  function drawButton() {
    var host = document.createElement("div");
    host.setAttribute("data-precap", "");
    var root = host.attachShadow({ mode: "open" });
    var theme = info.theme || {};
    var ink = theme.ink || "#003747";
    var accent = theme.accent || "#ebd334";
    var radius = theme.radius || "25px";

    root.innerHTML =
      "<style>" +
      ":host{all:initial;position:fixed;right:0;top:50%;transform:translateY(-50%);z-index:2147482999;font-family:system-ui,sans-serif}:host([hidden]){display:none}" +
      "button{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10px;padding:6px 14px 6px 6px;border-radius:" + radius + " 0 0 " + radius + ";" +
      "background:" + ink + ";color:#fff;cursor:pointer;box-shadow:0 6px 24px rgb(0 0 0/25%);max-width:min(240px,70vw);transition:transform .2s}" +
      "button:hover{transform:translateX(-4px)}button:focus-visible{outline:3px solid " + accent + ";outline-offset:2px}" +
      ".photo{flex:none;width:44px;height:44px;border-radius:50%;background:" + accent + " center/cover no-repeat;border:2px solid " + accent + "}" +
      "b{display:block;font-size:15px;line-height:1.2}small{display:block;font-size:12px;opacity:.8;line-height:1.3}" +
      ".tip{position:absolute;right:100%;top:50%;transform:translateY(-50%);margin-right:10px;width:200px;padding:10px 12px;border-radius:10px;" +
      "background:#fff;color:#1f2937;font-size:13px;line-height:1.4;box-shadow:0 6px 24px rgb(0 0 0/20%)}" +
      "@media (max-width:600px){.text{display:none}button{padding:6px}.tip{display:none}}" +
      "@media (prefers-reduced-motion:reduce){button{transition:none}}" +
      "</style>" +
      '<button type="button" aria-haspopup="dialog"><span class="photo" aria-hidden="true"></span>' +
      '<span class="text" aria-hidden="true"><b></b><small></small></span></button>';

    var el = root.querySelector("button");
    el.setAttribute("aria-label", info.labels.title + ": explore " + info.name + " as a story");
    root.querySelector("b").textContent = info.labels.title;
    root.querySelector("small").textContent = info.labels.subtitle;
    if (info.thumbnail) {
      root.querySelector(".photo").style.backgroundImage = 'url("' + String(info.thumbnail).replace(/"/g, "%22") + '")';
    }
    el.addEventListener("click", open);
    el.addEventListener("pointerenter", preconnect);
    el.addEventListener("focus", preconnect);
    launcher = host;
    button = el;
    document.body.appendChild(host);

    if (!stored(SEEN)) {
      setTimeout(function () {
        if (frame) {
          return;
        }
        var tip = document.createElement("p");
        tip.className = "tip";
        tip.setAttribute("role", "status");
        tip.textContent = info.labels.tip;
        root.appendChild(tip);
        setTimeout(function () {
          tip.remove();
        }, 9000);
      }, 2500);
    }
  }

  // Hosts with their own button call Precap.open() once `ready` resolves.
  var ready = fetch(app + "/v1/tours/" + tenant + "/" + encodeURIComponent(tour) + "/launcher", { credentials: "omit" })
    .then(function (res) {
      return res.ok ? res.json() : null;
    })
    .then(function (json) {
      if (!json || !json.ready) {
        return false;
      }
      info = json;
      if (withButton) {
        if (document.body) {
          drawButton();
        } else {
          document.addEventListener("DOMContentLoaded", drawButton);
        }
      }
      return true;
    })
    .catch(function () {
      return false;
    });

  window.Precap = { open: open, close: close, ready: ready };
})();
