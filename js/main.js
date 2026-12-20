// Navbar Toggle (Mobile)
var MENU_BUTTON_TEXT = document.getElementById("hideNavbarButtonText");
var MENU_BUTTON = document.getElementById("navbarToggleButton");
var NAV_MENU = document.getElementById("navigationMenu");
var MAIN_CONTENT = document.getElementById("mainContent");

if (MENU_BUTTON && NAV_MENU && MENU_BUTTON_TEXT) {
  MENU_BUTTON.addEventListener("click", function () {
    if (NAV_MENU.style.display === "block") {
      MENU_BUTTON_TEXT.innerHTML = "Menu >";
      NAV_MENU.style.display = "none";
    } else {
      MENU_BUTTON_TEXT.innerHTML = "Hide >";
      NAV_MENU.style.display = "block";
    }
  });

  window.addEventListener("resize", function () {
    if (window.innerWidth > 750) {
      MENU_BUTTON_TEXT.innerHTML = "Hide >";
      NAV_MENU.style.display = "block";
    } else {
      MENU_BUTTON_TEXT.innerHTML = "Menu >";
      NAV_MENU.style.display = "none";
    }
  });
}

// Helper: Current Aero Theme Mode & Embedded Harmonia Sync
function getCurrentAeroTheme() {
  return document.body.classList.contains("theme-light") ? "light" : "dark";
}

function syncHarmoniaTheme(mode) {
  var frame = document.getElementById("harmoniaFrame");
  if (frame && frame.contentWindow && frame.getAttribute("src")) {
    try {
      frame.contentWindow.postMessage({ type: "aero-theme", mode: mode }, "*");
    } catch (err) {
      // Ignore cross-context posting errors
    }
  }
}

function ensureHarmoniaLoaded() {
  var frame = document.getElementById("harmoniaFrame");
  if (!frame) return;
  if (!frame.getAttribute("src")) {
    var base = frame.getAttribute("data-src") || "harmonization/index.html?embed=1";
    frame.setAttribute("src", base + "&theme=" + getCurrentAeroTheme());
  } else {
    syncHarmoniaTheme(getCurrentAeroTheme());
  }
}

// Single-Page View Switching & Smooth Scrolling (Keeps Music Playing)
(function initNavigationViews() {
  var homeView = document.getElementById("homeView");
  var frutigerView = document.getElementById("frutigerAeroView");
  var musicView = document.getElementById("musicView");
  var homeLogoLink = document.getElementById("homeLogoLink");

  function setActiveNav(anchor) {
    if (!anchor) return;
    document
      .querySelectorAll("#navigationMenu .active-nav-div")
      .forEach(function (el) {
        el.classList.remove("active-nav-div");
      });
    document
      .querySelectorAll("#navigationMenu a.nav-active")
      .forEach(function (el) {
        el.classList.remove("nav-active");
        el.classList.add("nav-inactive");
      });

    anchor.classList.remove("nav-inactive");
    anchor.classList.add("nav-active");
    if (anchor.parentElement) {
      anchor.parentElement.classList.add("active-nav-div");
    }
  }

  function collapseMobileNav() {
    if (window.innerWidth <= 750 && NAV_MENU && MENU_BUTTON_TEXT) {
      NAV_MENU.style.display = "none";
      MENU_BUTTON_TEXT.innerHTML = "Menu >";
    }
  }

  function hideAllViews() {
    if (homeView) homeView.hidden = true;
    if (frutigerView) frutigerView.hidden = true;
    if (musicView) musicView.hidden = true;
  }

  function showFrutigerAeroView() {
    hideAllViews();
    if (frutigerView) frutigerView.hidden = false;
    if (MAIN_CONTENT) {
      MAIN_CONTENT.scrollTo({ top: 0, behavior: "smooth" });
    }
    setActiveNav(
      document.querySelector('#navigationMenu a[href="#frutiger-aero"]')
    );
  }

  function showMusicView() {
    hideAllViews();
    if (musicView) musicView.hidden = false;
    if (MAIN_CONTENT) {
      MAIN_CONTENT.scrollTo({ top: 0, behavior: "smooth" });
    }
    setActiveNav(document.querySelector('#navigationMenu a[href="#music"]'));
    ensureHarmoniaLoaded();
  }

  function showHomeView(targetId, instant) {
    var wasHidden = homeView && homeView.hidden;
    hideAllViews();
    if (homeView) homeView.hidden = false;

    var behavior = instant || wasHidden ? "auto" : "smooth";
    if (!targetId || targetId === "#about") {
      if (MAIN_CONTENT) {
        MAIN_CONTENT.scrollTo({ top: 0, behavior: behavior });
      }
      setActiveNav(document.querySelector('#navigationMenu a[href="#about"]'));
      return;
    }

    var target = document.querySelector(targetId);
    if (target) {
      target.scrollIntoView({ behavior: behavior, block: "start" });
    }
    var navAnchor = document.querySelector(
      '#navigationMenu a[href="' + targetId + '"]'
    );
    if (navAnchor) {
      setActiveNav(navAnchor);
    }
  }

  var anchors = document.querySelectorAll('#navigationMenu a[href^="#"]');
  anchors.forEach(function (anchor) {
    anchor.addEventListener("click", function (e) {
      var targetId = this.getAttribute("href");
      if (!targetId || targetId === "#") return;
      e.preventDefault();

      if (targetId === "#frutiger-aero") {
        showFrutigerAeroView();
      } else if (targetId === "#music") {
        showMusicView();
      } else {
        showHomeView(targetId, false);
      }

      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, "", targetId);
      }

      collapseMobileNav();
    });
  });

  if (homeLogoLink && homeView) {
    homeLogoLink.addEventListener("click", function (e) {
      e.preventDefault();
      showHomeView("#about", false);
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, "", "#about");
      }
      collapseMobileNav();
    });
  }

  if (window.location.hash === "#frutiger-aero" && frutigerView) {
    showFrutigerAeroView();
  } else if (window.location.hash === "#music" && musicView) {
    showMusicView();
  } else if (window.location.hash && window.location.hash !== "#about") {
    showHomeView(window.location.hash, true);
  }
})();

// Dark / Light Glass Theme Toggle (Default: Dark)
(function initThemeSwitcher() {
  var STORAGE_KEY = "zzl_aero_theme";
  var darkBtn = document.getElementById("themeDarkBtn");
  var lightBtn = document.getElementById("themeLightBtn");

  if (!darkBtn || !lightBtn) return;

  function applyTheme(mode) {
    var isLight = mode === "light";
    var resolved = isLight ? "light" : "dark";
    document.body.classList.toggle("theme-light", isLight);

    darkBtn.classList.toggle("is-active", !isLight);
    darkBtn.classList.toggle("is-inactive", isLight);
    darkBtn.setAttribute("aria-pressed", !isLight ? "true" : "false");

    lightBtn.classList.toggle("is-active", isLight);
    lightBtn.classList.toggle("is-inactive", !isLight);
    lightBtn.setAttribute("aria-pressed", isLight ? "true" : "false");

    try {
      localStorage.setItem(STORAGE_KEY, resolved);
    } catch (err) {
      // Ignore storage access errors
    }

    syncHarmoniaTheme(resolved);
  }

  var initialMode = "dark";
  try {
    var saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") {
      initialMode = saved;
    }
  } catch (err) {
    // Ignore storage access errors
  }

  applyTheme(initialMode);

  darkBtn.addEventListener("click", function () {
    applyTheme("dark");
  });

  lightBtn.addEventListener("click", function () {
    applyTheme("light");
  });
})();

// Floating Music Player (Default OFF, Play / Pause + Prev / Next + Volume)
(function initMusicPlayer() {
  var PLAYLIST = [
    {
      title: "LEASE",
      artist: "阿保剛",
      src: "music/阿保剛 - LEASE.mp3",
    },
    {
      title: "aquatic ambience",
      artist: "Scizzie",
      src: "music/Scizzie - aquatic ambience.mp3",
    },
    {
      title: "Wii U Mii Maker Lofi",
      artist: "Lordict",
      src: "music/Lordict - New Look Wii U Mii Maker Lofi Mix.mp3",
    },
  ];

  var audio = document.getElementById("background-music");
  var panel = document.getElementById("musicPanel");
  var toggleBtn = document.getElementById("navSoundToggle");
  var prevBtn = document.getElementById("musicPrevBtn");
  var nextBtn = document.getElementById("musicNextBtn");
  var trackBox = document.getElementById("musicTrackTitle");
  var trackNameEl = document.getElementById("musicTrackName");
  var artistNameEl = document.getElementById("musicArtistName");
  var trackIndexEl = document.getElementById("musicTrackIndex");
  var noteIconEl = document.getElementById("musicNoteIcon");
  var statusPillEl = document.getElementById("musicStatusPill");
  var volumeSlider = document.getElementById("musicVolumeSlider");

  if (!audio || !toggleBtn) return;

  var currentIndex = 0;
  var trackLoaded = false;
  audio.volume = volumeSlider ? parseFloat(volumeSlider.value) : 0.45;
  audio.loop = false;

  function pauseEmbeddedHarmonia() {
    var frame = document.getElementById("harmoniaFrame");
    if (frame && frame.contentWindow && frame.getAttribute("src")) {
      try {
        frame.contentWindow.postMessage({ type: "harmonia-pause" }, "*");
      } catch (err) {}
    }
  }

  function renderTrackInfo() {
    var track = PLAYLIST[currentIndex];
    if (trackNameEl) trackNameEl.textContent = track.title;
    if (artistNameEl) artistNameEl.textContent = track.artist;
    if (trackIndexEl) {
      trackIndexEl.textContent = currentIndex + 1 + "/" + PLAYLIST.length;
    }
    if (trackBox) {
      trackBox.title = track.title + " — " + track.artist;
    }
  }

  function renderPlayState(isPlaying) {
    toggleBtn.textContent = isPlaying ? "❚❚ Pause" : "▶ Play";
    toggleBtn.setAttribute("aria-pressed", isPlaying ? "true" : "false");
    toggleBtn.classList.toggle("is-on", isPlaying);
    toggleBtn.classList.toggle("is-off", !isPlaying);
    if (panel) panel.classList.toggle("is-playing", isPlaying);
    if (statusPillEl) statusPillEl.textContent = isPlaying ? "ON" : "OFF";
    if (noteIconEl) noteIconEl.textContent = isPlaying ? "♫" : "♪";
  }

  function loadTrack(index, shouldPlay) {
    currentIndex = (index + PLAYLIST.length) % PLAYLIST.length;
    var track = PLAYLIST[currentIndex];
    var encodedSrc = encodeURI(track.src);
    if (audio.getAttribute("src") !== encodedSrc || !trackLoaded) {
      audio.setAttribute("src", encodedSrc);
      audio.load();
      trackLoaded = true;
    }
    renderTrackInfo();

    if (shouldPlay) {
      pauseEmbeddedHarmonia();
      var playPromise = audio.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(function () {
            renderPlayState(true);
          })
          .catch(function () {
            renderPlayState(false);
          });
      }
    }
  }

  toggleBtn.addEventListener("click", function () {
    if (!trackLoaded) {
      loadTrack(currentIndex, true);
      return;
    }
    if (audio.paused) {
      pauseEmbeddedHarmonia();
      var playPromise = audio.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(function () {
            renderPlayState(true);
          })
          .catch(function () {
            renderPlayState(false);
          });
      }
    } else {
      audio.pause();
      renderPlayState(false);
    }
  });

  if (prevBtn) {
    prevBtn.addEventListener("click", function () {
      loadTrack(currentIndex - 1, true);
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener("click", function () {
      loadTrack(currentIndex + 1, true);
    });
  }

  if (volumeSlider) {
    volumeSlider.addEventListener("input", function () {
      audio.volume = parseFloat(this.value);
    });
  }

  audio.addEventListener("play", function () {
    renderPlayState(true);
  });

  audio.addEventListener("pause", function () {
    renderPlayState(false);
  });

  audio.addEventListener("ended", function () {
    loadTrack(currentIndex + 1, true);
  });

  // Listen to Embedded Harmonia iframe messages (auto-resize + pause BGM when Harmonia plays)
  window.addEventListener("message", function (ev) {
    if (!ev || !ev.data) return;
    if (ev.data.type === "harmonia-height" && typeof ev.data.height === "number") {
      var frame = document.getElementById("harmoniaFrame");
      if (frame && ev.data.height > 400) {
        frame.style.height = Math.ceil(ev.data.height + 16) + "px";
      }
    } else if (ev.data.type === "harmonia-playing") {
      if (!audio.paused) {
        audio.pause();
        renderPlayState(false);
      }
    }
  });

  renderTrackInfo();
  renderPlayState(false);
})();

// Email Button & Inline Email Copy
(function initEmailCopy() {
  var EMAIL = "zhaoziliang@ruc.edu.cn";

  function copyEmail(onSuccess) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(EMAIL)
        .then(onSuccess)
        .catch(function () {
          fallbackCopy(onSuccess);
        });
    } else {
      fallbackCopy(onSuccess);
    }
  }

  function fallbackCopy(onSuccess) {
    var input = document.createElement("textarea");
    input.value = EMAIL;
    input.style.position = "fixed";
    input.style.opacity = "0";
    document.body.appendChild(input);
    input.select();
    try {
      document.execCommand("copy");
      onSuccess();
    } catch (err) {
      window.location.href = "mailto:" + EMAIL;
    }
    document.body.removeChild(input);
  }

  var emailBtn = document.getElementById("emailCopyBtn");
  var emailBtnLabel = document.getElementById("emailBtnLabel");
  if (emailBtn && emailBtnLabel) {
    var defaultLabel = emailBtnLabel.textContent;
    var btnTimer = null;
    emailBtn.addEventListener("click", function () {
      copyEmail(function () {
        emailBtnLabel.textContent = "Copied!";
        clearTimeout(btnTimer);
        btnTimer = setTimeout(function () {
          emailBtnLabel.textContent = defaultLabel;
        }, 1800);
      });
    });
  }

  document.querySelectorAll(".email-inline").forEach(function (el) {
    var origText = el.textContent;
    var timer = null;
    el.addEventListener("click", function () {
      copyEmail(function () {
        el.textContent = "Copied: " + EMAIL;
        clearTimeout(timer);
        timer = setTimeout(function () {
          el.textContent = origText;
        }, 1800);
      });
    });
  });
})();
